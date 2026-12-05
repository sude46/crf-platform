/** 统一密码强度规则：至少 10 位，包含大小写字母和数字。 */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,64}$/;
export const PASSWORD_RULE_MESSAGE =
  '密码至少 10 位，且必须包含大写字母、小写字母和数字';
