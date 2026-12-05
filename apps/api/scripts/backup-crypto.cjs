/**
 * 备份文件加密工具：AES-256-GCM + scrypt 派生密钥。
 * 通过环境变量 BACKUP_PASSPHRASE 启用，备份文件扩展名为 .json.enc。
 */
const crypto = require('crypto');

const MAGIC = Buffer.from('CRFBK1');

function deriveKey(passphrase, salt) {
  return crypto.scryptSync(passphrase, salt, 32);
}

function encryptBuffer(plainText, passphrase) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(passphrase, salt), iv);
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(plainText, 'utf8')),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, salt, iv, tag, encrypted]);
}

function decryptBuffer(payload, passphrase) {
  if (payload.subarray(0, MAGIC.length).compare(MAGIC) !== 0) {
    throw new Error('备份文件格式不正确或未加密');
  }
  const salt = payload.subarray(MAGIC.length, MAGIC.length + 16);
  const iv = payload.subarray(MAGIC.length + 16, MAGIC.length + 28);
  const tag = payload.subarray(MAGIC.length + 28, MAGIC.length + 44);
  const data = payload.subarray(MAGIC.length + 44);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    deriveKey(passphrase, salt),
    iv,
  );
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

module.exports = { encryptBuffer, decryptBuffer };
