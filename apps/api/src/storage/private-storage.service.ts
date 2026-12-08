import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { loadEnv } from '../common/config/env';

/**
 * Private document storage (PRD 7.8). Development writes to a local directory outside the web
 * root; production will use a private S3-compatible bucket behind the same interface.
 * Nothing here is ever reachable by a public URL: files are streamed by the API after a permission check.
 */
@Injectable()
export class PrivateStorageService {
  private readonly root = path.resolve(loadEnv().PRIVATE_STORAGE_DIR);

  async put(prefix: string, data: Buffer): Promise<string> {
    const key = `${prefix}/${randomUUID()}`;
    const file = this.resolve(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data, { mode: 0o600 });
    return key;
  }

  read(key: string): Readable {
    return createReadStream(this.resolve(key));
  }

  private resolve(key: string) {
    const file = path.resolve(this.root, key);
    if (!file.startsWith(this.root + path.sep)) throw new Error('Invalid storage key');
    return file;
  }
}
