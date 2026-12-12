import {createHash} from 'node:crypto';
import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const manifestPath = resolve(root, 'scripts/shared-manifest.json');
const updateManifest = process.argv.includes('--update-manifest');

const hashFile = file =>
  createHash('sha256').update(readFileSync(resolve(root, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex');

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

if (updateManifest) {
  const missing = [];
  const nextFiles = {};
  for (const file of Object.keys(manifest.files)) {
    try {
      nextFiles[file] = hashFile(file);
    } catch (err) {
      if (err?.code === 'ENOENT') missing.push(file);
      else throw err;
    }
  }
  if (missing.length) {
    console.error('Cannot update scripts/shared-manifest.json; missing tracked files:\n  ' + missing.join('\n  '));
    process.exit(1);
  }
  manifest.files = nextFiles;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`Updated scripts/shared-manifest.json (${Object.keys(nextFiles).length} files).`);
  process.exit(0);
}

for (const dir of ['public']) {
  const dirPath = resolve(root, dir);
  for (const file of readdirSync(dirPath)) {
    if (file.endsWith('.js')) execFileSync(process.execPath, ['--check', join(dirPath, file)], {stdio: 'inherit'});
  }
}

const mismatches = [];
for (const [file, expected] of Object.entries(manifest.files)) {
  try {
    const actual = hashFile(file);
    if (actual !== expected) mismatches.push(`${file} (expected ${expected.slice(0, 12)}, got ${actual.slice(0, 12)})`);
  } catch (err) {
    if (err?.code === 'ENOENT') mismatches.push(`${file} (missing)`);
    else throw err;
  }
}
if (mismatches.length) {
  console.error('Shared core manifest drift detected. Sync changes with the twin studio and run `node scripts/check.mjs --update-manifest`:\n  ' + mismatches.join('\n  '));
  process.exit(1);
}
