import { evaluateRule } from './rules';
import type { FieldSchema, FlatField, SectionSchema, StageKey } from './types';

function createFieldDefault(field: FieldSchema): unknown {
  if (field.defaultValue !== undefined) {
    return field.defaultValue;
  }
  if (field.type === 'group') {
    return createGroupDefaults(field.fields ?? []);
  }
  if (field.type === 'repeatGroup') {
    return [];
  }
  if (field.type === 'checkbox') {
    return [];
  }
  return null;
}

function createGroupDefaults(fields: FieldSchema[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of fields) {
    result[field.key] = createFieldDefault(field);
  }
  return result;
}

/** 根据模板生成空数据结构，保证表单首次渲染时字段齐全 */
export function createEmptyData(sections: SectionSchema[]): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const section of sections) {
    if (section.repeatable) {
      data[section.key] = [];
      continue;
    }
    data[section.key] = createGroupDefaults(section.fields);
  }
  return data;
}

export function isFieldVisible(field: FieldSchema, data: Record<string, unknown>): boolean {
  if (field.archived) {
    return false;
  }
  if (field.visibleWhen === undefined) {
    return true;
  }
  return evaluateRule(field.visibleWhen, data);
}

/** 扁平化字段路径，供数据列表动态列使用 */
export function flattenFields(sections: SectionSchema[]): FlatField[] {
  const result: FlatField[] = [];

  const walk = (
    fields: FieldSchema[],
    section: SectionSchema,
    prefix: string,
  ): void => {
    for (const field of fields) {
      if (field.archived) {
        continue;
      }
      const path = prefix ? `${prefix}.${field.key}` : field.key;
      if (field.type === 'group') {
        walk(field.fields ?? [], section, path);
        continue;
      }
      if (field.type === 'repeatGroup') {
        continue;
      }
      result.push({
        path,
        label: field.label,
        type: field.type,
        sectionKey: section.key,
        sectionTitle: section.title,
        unit: field.unit,
        options: field.options,
        archived: field.archived,
      });
    }
  };

  for (const section of sections) {
    if (section.repeatable) {
      continue;
    }
    walk(section.fields, section, section.key);
  }

  return result;
}

function deepMerge(
  base: Record<string, unknown>,
  source: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(source)) {
    const baseValue = result[key];
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      baseValue &&
      typeof baseValue === 'object' &&
      !Array.isArray(baseValue)
    ) {
      result[key] = deepMerge(
        baseValue as Record<string, unknown>,
        value as Record<string, unknown>,
      );
    } else {
      result[key] = value;
    }
  }
  return result;
}

/**
 * 读时合并：以当前模板补全缺失字段，保留历史数据中的已有值。
 * 旧记录新增字段会得到默认值/空值，原有数据不受影响。
 */
export function mergeWithSchema(
  sections: SectionSchema[],
  data: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  return deepMerge(createEmptyData(sections), data ?? {});
}

export function getSectionsForStage(
  sections: SectionSchema[],
  stage: StageKey,
): SectionSchema[] {
  return sections.filter((section) => section.stageScope.includes(stage));
}
