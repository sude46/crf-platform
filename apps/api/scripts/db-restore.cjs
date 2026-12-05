/**
 * 数据库恢复脚本：读取备份目录中的 EJSON 文件，覆盖对应集合。
 * 用法：pnpm db:restore <备份目录> --yes
 * 未指定目录时使用 backups/ 下最新的备份。--yes 为必填确认参数。
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { decryptBuffer } = require('./backup-crypto.cjs');

const EJSON = mongoose.mongo.BSON.EJSON;
const uri =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/crf_platform';
const passphrase = process.env.BACKUP_PASSPHRASE || '';

function latestBackupDir() {
  const root = path.resolve(__dirname, '../../../backups');
  if (!fs.existsSync(root)) {
    return '';
  }
  const dirs = fs
    .readdirSync(root)
    .map((name) => path.join(root, name))
    .filter((item) => fs.statSync(item).isDirectory())
    .sort();
  return dirs.length > 0 ? dirs[dirs.length - 1] : '';
}

async function main() {
  const args = process.argv.slice(2).filter((item) => item !== '--yes');
  const confirmed = process.argv.includes('--yes');
  if (!confirmed) {
    console.error('恢复会覆盖现有数据。确认请追加 --yes 参数。');
    process.exit(1);
  }

  const targetDir = args[0] ? path.resolve(args[0]) : latestBackupDir();
  const manifestPath = path.join(targetDir, 'manifest.json');
  if (!targetDir || !fs.existsSync(manifestPath)) {
    console.error('未找到备份目录或 manifest.json，请指定正确的备份路径。');
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.encrypted && !passphrase) {
    console.error(
      '该备份已加密，请设置 BACKUP_PASSPHRASE 环境变量后重试。',
    );
    process.exit(1);
  }
  console.log(`准备恢复备份：${targetDir}`);
  console.log(`来源数据库：${manifest.database}，创建于 ${manifest.createdAt}`);

  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  for (const item of manifest.collections) {
    const plainFile = path.join(targetDir, `${item.name}.json`);
    const encryptedFile = path.join(targetDir, `${item.name}.json.enc`);
    const file = manifest.encrypted ? encryptedFile : plainFile;
    if (!fs.existsSync(file)) {
      console.warn(`跳过缺失文件：${path.basename(file)}`);
      continue;
    }
    const raw = fs.readFileSync(file);
    const text = manifest.encrypted
      ? decryptBuffer(raw, passphrase)
      : raw.toString('utf8');
    const documents = EJSON.parse(text, { relaxed: false });
    const collection = db.collection(item.name);
    await collection.deleteMany({});
    if (documents.length > 0) {
      const batchSize = 500;
      for (let index = 0; index < documents.length; index += batchSize) {
        await collection.insertMany(documents.slice(index, index + batchSize));
      }
    }
    console.log(`已恢复 ${item.name}：${documents.length} 条`);
  }

  await mongoose.disconnect();
  console.log('恢复完成。');
}

main().catch(async (error) => {
  console.error('恢复失败：', error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
