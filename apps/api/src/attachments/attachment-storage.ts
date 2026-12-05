import { mkdirSync } from 'fs';
import { join } from 'path';

export function uploadRoot(): string {
  const dir = process.env.UPLOAD_DIR || join(process.cwd(), 'uploads');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function attachmentFilePath(filename: string): string {
  return join(uploadRoot(), filename);
}
