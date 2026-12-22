import { mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root, validate } from './project.mjs';
import { standalone } from './bundle.mjs';

export async function buildProject(directory = root) {
  const { files, stats } = await validate(directory);
  const html = await standalone(files);
  const dist = join(directory, 'dist');
  await mkdir(dist, { recursive: true });
  const output = join(dist, 'Campaign-RFI-FA.html');
  const temp = output + '.' + process.pid + '.tmp';
  try {
    await writeFile(temp, html);
    await rename(temp, output);
  } finally {
    await rm(temp, { force: true });
  }
  return { output, stats };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(await buildProject());
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
