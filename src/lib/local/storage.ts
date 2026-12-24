import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assertLocalRuntime } from './config';
const valid = /^[a-f0-9-]{36}\.(jpg|png|webp)$/;
export async function saveLocalImage(name: string, bytes: Uint8Array) {
  assertLocalRuntime();
  if (!valid.test(name)) throw new Error('Invalid local image name');
  const directory = path.resolve('.local', 'uploads');
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, name), bytes, { flag: 'wx' });
}
export async function readLocalImage(name: string) {
  assertLocalRuntime();
  if (!valid.test(name)) return null;
  try {
    return await readFile(path.resolve('.local', 'uploads', name));
  } catch {
    return null;
  }
}
