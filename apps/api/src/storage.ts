import path from 'node:path';
import { config } from './config.ts';

export function storagePath(userId: string, versionId: string) {
  return path.join(config.uploadDir, userId, versionId);
}
