import { readFile, realpath } from 'node:fs/promises';
import { join, relative, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent } from '../src/content.js';

export const root = fileURLToPath(new URL('../', import.meta.url));

export async function readSource(directory, file) {
  const base = await realpath(join(directory, 'content'));
  const path = await realpath(resolve(base, file));
  const local = relative(base, path);
  if (local.startsWith('..') || isAbsolute(local)) throw new Error('مسیر خارج از پوشهٔ محتواست');
  return readFile(path, 'utf8');
}

export function validate(directory = root) {
  return loadContent(file => readSource(directory, file));
}
