import fs from 'node:fs/promises';
import path from 'node:path';

const QUESTIONS_FILE = path.resolve('src/data/questions.ts');
const OUT_DIR = path.resolve('public/illustrations/kpsp');

const src = await fs.readFile(QUESTIONS_FILE, 'utf8');
const urlRegex = /https:\/\/lh3\.googleusercontent\.com\/d\/([A-Za-z0-9_-]+)/g;

const idsByUrl = new Map();
const blocks = src.split(/\{\s*id:\s*"/).slice(1);
for (const block of blocks) {
  const qId = block.slice(0, block.indexOf('"'));
  const m = block.match(/imageUrl:\s*"(https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]+)"/);
  if (!m) continue;
  const url = m[1];
  if (!idsByUrl.has(url)) idsByUrl.set(url, qId);
}

console.log(`Found ${idsByUrl.size} unique external KPSP illustration URLs.`);
await fs.mkdir(OUT_DIR, { recursive: true });

let updatedSrc = src;
let downloaded = 0;
let failed = 0;

for (const [url, qId] of idsByUrl.entries()) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    const ext = contentType.includes('png')
      ? 'png'
      : contentType.includes('webp')
        ? 'webp'
        : contentType.includes('svg')
          ? 'svg'
          : 'jpg';
    const buf = Buffer.from(await res.arrayBuffer());
    const fileName = `${qId}.${ext}`;
    await fs.writeFile(path.join(OUT_DIR, fileName), buf);
    const localUrl = `/illustrations/kpsp/${fileName}`;
    updatedSrc = updatedSrc.split(url).join(localUrl);
    downloaded += 1;
    console.log(`  OK  ${qId} -> ${localUrl} (${buf.length} bytes)`);
  } catch (err) {
    failed += 1;
    console.error(`  ERR ${qId} (${url}): ${err?.message || err}`);
  }
}

if (downloaded > 0 && failed === 0) {
  await fs.writeFile(QUESTIONS_FILE, updatedSrc, 'utf8');
  console.log(`Updated ${QUESTIONS_FILE} with ${downloaded} local illustration URLs.`);
} else if (failed > 0) {
  console.error(`Failed ${failed} downloads; ${QUESTIONS_FILE} not modified.`);
  process.exitCode = 1;
}
