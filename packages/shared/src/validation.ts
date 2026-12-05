import { evaluateRule, getByPath, isEmptyValue } from './rules';
import type { FieldError, FieldSchema, SectionSchema, StageKey } from './types';

function validateFieldValue(field: FieldSchema, value: unknown): string | null {
  if (isEmptyValue(value) || field.type === 'static' || field.type === 'computed') {
    return null;
  }

  const validators = field.validators ?? {};

  if (field.type === 'number') {
    const numeric = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(numeric)) {
      return '请输入有效数字';
    }
    if (validators.min !== undefined && numeric < validators.min) {
      return `不能小于 ${validators.min}`;
    }
    if (validators.max !== undefined && numeric > validators.max) {
      return `不能大于 ${validators.max}`;
    }
  }

  if (field.type === 'text' || field.type === 'textarea') {
    const text = String(value);
    if (validators.minLength !== undefined && text.length < validators.minLength) {
      return `至少输入 ${validators.minLength} 个字符`;
    }
    if (validators.maxLength !== undefined && text.length > validators.maxLength) {
      return `最多输入 ${validators.maxLength} 个字符`;
    }
    if (validators.regex) {
      try {
        if (!new RegExp(validators.regex).test(text)) {
          return '格式不符合要求';
        }
      } catch {
        return '字段正则配置有误';
      }
    }
  }

  if (field.type === 'date' || field.type === 'datetime') {
    if (Number.isNaN(Date.parse(String(value)))) {
      return '请输入有效日期';
    }
  }

  if (field.options?.length && (field.type === 'radio' || field.type === 'select')) {
    const allowed = field.options.some((option) => String(option.value) === String(value));
    if (!allowed) {
      return '选项不在允许范围内';
    }
  }

  if (field.type === 'checkbox' && field.options?.length) {
    const list = Array.isArray(value) ? value : [value];
    const invalid = list.some(
      (item) => !field.options?.some((option) => String(option.value) === String(item)),
    );
    if (invalid) {
      return '选项不在允许范围内';
    }
  }

  return null;
}

function validateField(
  field: FieldSchema,
  data: Record<string, unknown>,
  path: string,
  errors: FieldError[],
): void {
  if (field.archived) {
    return;
  }

  if (field.visibleWhen !== undefined && !evaluateRule(field.visibleWhen, data)) {
    return;
  }

  const value = getByPath(data, path);
  const required =
    field.required === true ||
    (field.requiredWhen !== undefined && evaluateRule(field.requiredWhen, data));

  if (field.type === 'group') {
    const groupValue = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
    for (const child of field.fields ?? []) {
      if (child.visibleWhen !== undefined && !evaluateRule(child.visibleWhen, data)) {
        continue;
      }
      validateField(child, data, `${path}.${child.key}`, errors);
    }
    if (required && isEmptyValue(groupValue)) {
      errors.push({ path, label: field.label, message: '请填写该分组' });
    }
    return;
  }

  if (field.type === 'repeatGroup') {
    const list = Array.isArray(value) ? value : [];
    if (required && list.length === 0) {
      errors.push({ path, label: field.label, message: '请至少添加一条记录' });
    }
    list.forEach((item, index) => {
      const itemContext =
        item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      for (const child of field.fields ?? []) {
        if (child.visibleWhen !== undefined && !evaluateRule(child.visibleWhen, itemContext)) {
          continue;
        }
        const errorStart = errors.length;
        validateField(child, itemContext, child.key, errors);
        for (let i = errorStart; i < errors.length; i += 1) {
          errors[i] = {
            ...errors[i],
            path: `${path}[${index}].${errors[i].path}`,
          };
        }
      }
    });
    return;
  }

  if (required && isEmptyValue(value)) {
    errors.push({ path, label: field.label, message: '该项为必填' });
    return;
  }

  const message = validateFieldValue(field, value);
  if (message) {
    errors.push({ path, label: field.label, message });
  }
}

/**
 * 校验整份提交数据。
 * 对可重复分组，子字段错误路径使用 字段路径[i].子字段 形式。
 */
export function validateSections(
  sections: SectionSchema[],
  data: Record<string, unknown>,
  stage?: StageKey,
): FieldError[] {
  const errors: FieldError[] = [];

  for (const section of sections) {
    if (stage && !section.stageScope.includes(stage)) {
      continue;
    }

    const sectionValue = data[section.key];

    if (section.repeatable) {
      const list = Array.isArray(sectionValue) ? sectionValue : [];
      list.forEach((item, index) => {
        const itemContext =
          item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        for (const field of section.fields) {
          if (field.visibleWhen !== undefined && !evaluateRule(field.visibleWhen, itemContext)) {
            continue;
          }
          const value = getByPath(itemContext, field.key);
          const required =
            field.required === true ||
            (field.requiredWhen !== undefined && evaluateRule(field.requiredWhen, itemContext));
          if (required && isEmptyValue(value)) {
            errors.push({
              path: `${section.key}[${index}].${field.key}`,
              label: field.label,
              message: '该项为必填',
            });
            continue;
          }
          const message = validateFieldValue(field, value);
          if (message) {
            errors.push({
              path: `${section.key}[${index}].${field.key}`,
              label: field.label,
              message,
            });
          }
        }
      });
      continue;
    }

    for (const field of section.fields) {
      validateField(field, data, `${section.key}.${field.key}`, errors);
    }
  }

  return errors;
}
