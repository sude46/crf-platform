/**
 * 数据库备份脚本：导出全部集合为 EJSON 文件，保留 ObjectId、日期等类型。
 * 用法：pnpm db:backup
 * 可通过环境变量 MONGODB_URI 覆盖连接串，默认本机 crf_platform。
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { encryptBuffer } = require('./backup-crypto.cjs');

const EJSON = mongoose.mongo.BSON.EJSON;
const uri =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/crf_platform';
const passphrase = process.env.BACKUP_PASSPHRASE || '';
const dbName = new URL(uri).pathname.replace(/^\//, '') || 'crf_platform';
const stamp = new Date()
  .toISOString()
  .replace(/[-:T]/g, '')
  .slice(0, 14);
const targetDir = path.resolve(__dirname, '../../../backups', stamp);

async function main() {
  fs.mkdirSync(targetDir, { recursive: true });
  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const collections = await db
    .listCollections({}, { nameOnly: true })
    .toArray();
  const manifest = {
    database: dbName,
    createdAt: new Date().toISOString(),
    uri,
    encrypted: Boolean(passphrase),
    collections: [],
  };

  if (!passphrase) {
    console.warn(
      '[安全提示] 未设置 BACKUP_PASSPHRASE，备份将以明文保存，生产环境请务必设置。',
    );
  }

  for (const { name } of collections) {
    if (name.startsWith('system.')) {
      continue;
    }
    const documents = await db.collection(name).find({}).toArray();
    const text = EJSON.stringify(documents, undefined, 0, { relaxed: false });
    if (passphrase) {
      fs.writeFileSync(
        path.join(targetDir, `${name}.json.enc`),
        encryptBuffer(text, passphrase),
      );
    } else {
      fs.writeFileSync(path.join(targetDir, `${name}.json`), text, 'utf8');
    }
    manifest.collections.push({ name, count: documents.length });
    console.log(`已导出 ${name}：${documents.length} 条`);
  }

  fs.writeFileSync(
    path.join(targetDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8',
  );
  await mongoose.disconnect();
  console.log(`备份完成：${targetDir}`);
}

main().catch(async (error) => {
  console.error('备份失败：', error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
