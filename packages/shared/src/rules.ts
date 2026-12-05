import type { RuleExpression } from './types';

type RuleContext = Record<string, unknown>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === '[object Object]';
}

/** 读取 a.b.0.c 形式的嵌套路径 */
export function getByPath(source: unknown, path: string): unknown {
  if (!path) {
    return source;
  }
  const segments = path.split('.');
  let current: unknown = source;
  for (const segment of segments) {
    if (current === null || current === undefined) {
      return undefined;
    }
    if (Array.isArray(current)) {
      const index = Number(segment);
      current = Number.isInteger(index) ? current[index] : undefined;
      continue;
    }
    if (typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

/** 按 a.b.c 路径写入值，自动创建中间对象 */
export function setByPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const segments = path.split('.');
  let current: Record<string, unknown> = target;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const segment = segments[i];
    const next = current[segment];
    if (!isPlainObject(next)) {
      current[segment] = {};
    }
    current = current[segment] as Record<string, unknown>;
  }
  current[segments[segments.length - 1]] = value;
}

export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === 'string') {
    return value.trim() === '';
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  if (isPlainObject(value)) {
    return Object.keys(value).length === 0;
  }
  return false;
}

function looseEqual(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }
  if (left === null || left === undefined || right === null || right === undefined) {
    return false;
  }
  // 表单值可能是字符串，规则中常写数字，这里做宽松比较
  return String(left) === String(right);
}

function resolveArgs(raw: unknown, context: RuleContext): unknown {
  if (Array.isArray(raw)) {
    return raw.map((item) => evaluateExpression(item, context));
  }
  return evaluateExpression(raw, context);
}

/**
 * 计算 JSON Logic 表达式的原始值。
 * 支持：var / missing / and / or / ! / == / != / === / !== / > / < / >= / <= / in / includes / empty / if
 */
export function evaluateExpression(rule: RuleExpression, context: RuleContext): unknown {
  if (rule === null || rule === undefined) {
    return null;
  }
  if (typeof rule !== 'object' || Array.isArray(rule)) {
    return rule;
  }
  if (!isPlainObject(rule)) {
    return rule;
  }

  const keys = Object.keys(rule);
  if (keys.length !== 1) {
    return rule;
  }

  const operator = keys[0];
  const raw = rule[operator];

  switch (operator) {
    case 'var': {
      if (Array.isArray(raw)) {
        const path = String(raw[0] ?? '');
        const fallback = raw.length > 1 ? evaluateExpression(raw[1], context) : undefined;
        const value = getByPath(context, path);
        return value === undefined ? fallback : value;
      }
      return getByPath(context, String(raw ?? ''));
    }
    case 'missing': {
      const paths = Array.isArray(raw) ? raw : [raw];
      return paths
        .map((item) => String(item))
        .filter((path) => isEmptyValue(getByPath(context, path)));
    }
    case 'and': {
      const args = Array.isArray(raw) ? raw : [raw];
      return args.every((item) => Boolean(evaluateExpression(item, context)));
    }
    case 'or': {
      const args = Array.isArray(raw) ? raw : [raw];
      return args.some((item) => Boolean(evaluateExpression(item, context)));
    }
    case '!':
    case 'not':
      return !Boolean(resolveArgs(raw, context));
    case '==':
    case 'eq': {
      const [left, right] = Array.isArray(raw) ? raw.map((item) => evaluateExpression(item, context)) : [];
      return looseEqual(left, right);
    }
    case '!=':
    case 'neq': {
      const [left, right] = Array.isArray(raw) ? raw.map((item) => evaluateExpression(item, context)) : [];
      return !looseEqual(left, right);
    }
    case '===': {
      const [left, right] = Array.isArray(raw) ? raw.map((item) => evaluateExpression(item, context)) : [];
      return left === right;
    }
    case '!==': {
      const [left, right] = Array.isArray(raw) ? raw.map((item) => evaluateExpression(item, context)) : [];
      return left !== right;
    }
    case '>':
    case '>=':
    case '<':
    case '<=': {
      const [left, right] = Array.isArray(raw) ? raw.map((item) => evaluateExpression(item, context)) : [];
      const a = Number(left);
      const b = Number(right);
      if (Number.isNaN(a) || Number.isNaN(b)) {
        return false;
      }
      if (operator === '>') return a > b;
      if (operator === '>=') return a >= b;
      if (operator === '<') return a < b;
      return a <= b;
    }
    case 'in': {
      const [needle, haystack] = Array.isArray(raw) ? raw.map((item) => evaluateExpression(item, context)) : [];
      return Array.isArray(haystack) ? haystack.some((item) => looseEqual(item, needle)) : false;
    }
    case 'includes': {
      const [haystack, needle] = Array.isArray(raw) ? raw.map((item) => evaluateExpression(item, context)) : [];
      if (typeof haystack === 'string') {
        return haystack.includes(String(needle ?? ''));
      }
      return Array.isArray(haystack) ? haystack.some((item) => looseEqual(item, needle)) : false;
    }
    case 'empty':
      return isEmptyValue(resolveArgs(raw, context));
    case 'if': {
      const args = Array.isArray(raw) ? raw : [raw];
      for (let i = 0; i < args.length - 1; i += 2) {
        if (Boolean(evaluateExpression(args[i], context))) {
          return evaluateExpression(args[i + 1], context);
        }
      }
      return args.length % 2 === 1 ? evaluateExpression(args[args.length - 1], context) : null;
    }
    default:
      return undefined;
  }
}

/** 条件表达式转布尔值，未配置规则时默认通过 */
export function evaluateRule(rule: RuleExpression, context: RuleContext): boolean {
  if (rule === null || rule === undefined || rule === '') {
    return true;
  }
  return Boolean(evaluateExpression(rule, context));
}
