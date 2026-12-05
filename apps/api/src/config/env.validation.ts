/**
 * 启动时环境变量校验：缺少或不安全的配置直接拒绝启动，避免带病运行。
 */
export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const secret = String(config.JWT_SECRET ?? '');
  const nodeEnv = String(config.NODE_ENV ?? 'development');
  const isProduction = nodeEnv === 'production';

  if (!secret) {
    throw new Error('JWT_SECRET 未配置');
  }
  // 生产环境必须使用高强度密钥，拒绝示例默认值。
  if (
    isProduction &&
    (secret.length < 32 ||
      secret.includes('dev-only') ||
      secret.includes('replace-with'))
  ) {
    throw new Error(
      '生产环境 JWT_SECRET 强度不足：至少 32 个字符，且不能使用示例默认值',
    );
  }
  if (!isProduction && (secret.includes('dev-only') || secret.includes('replace-with'))) {
    console.warn(
      '[安全提示] 当前使用开发默认 JWT_SECRET，仅限本地调试；生产部署必须设置独立密钥。',
    );
  }

  const mongoUri = String(config.MONGODB_URI ?? '');
  if (!mongoUri) {
    throw new Error('MONGODB_URI 未配置');
  }

  return config;
}
