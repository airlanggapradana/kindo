import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enhanceChatMarkdown,
  isSafeHref,
  splitMarkdownBlocks,
} from '../src/lib/chatRichText.ts';

test('enhanceChatMarkdown formats plain-text bulleted KINDO capability replies into bold rich lists', () => {
  const raw = [
    'Halo! Saya Kinar, asisten AI di KINDO. Saya siap membantu Anda seputar aplikasi KINDO dalam beberapa hal berikut:',
    '',
    '- Panduan Fitur & Penggunaan KINDO: Membantu menjelaskan cara membuat profil anak dan mengisi skrining KPSP.',
    '- Informasi & Persiapan Skrining KPSP: Menyampaikan informasi formulir KPSP.',
  ].join('\n');

  const enhanced = enhanceChatMarkdown(raw);
  assert.match(enhanced, /- \*\*Panduan Fitur & Penggunaan KINDO:\*\* Membantu menjelaskan/);
  assert.match(enhanced, /- \*\*Informasi & Persiapan Skrining KPSP:\*\* Menyampaikan informasi/);
});

test('enhanceChatMarkdown converts deterministic screening summaries with sub-bullets and callouts', () => {
  const raw = [
    'Hasil skrining KPSP terakhir untuk Michael William (4 bulan):',
    '- Tanggal & Formulir: 08 November 2026 (KPSP 3 Bulan)',
    '- Skor & Status: 1/10 — Kemungkinan Penyimpangan',
    '- Butir yang dijawab "Tidak" (9 butir):',
    '  • [Gerak Kasar] Apakah bayi dapat mengangkat kepala?',
    '- Catatan penting: Segera konsultasi ke Dokter Spesialis Anak atau Puskesmas terdekat.',
  ].join('\n');

  const enhanced = enhanceChatMarkdown(raw);
  assert.match(enhanced, /^\*\*Hasil skrining KPSP terakhir untuk Michael William \(4 bulan\):\*\*/);
  assert.match(enhanced, /- \*\*Tanggal & Formulir:\*\* 08 November 2026/);
  assert.match(enhanced, /  - \[Gerak Kasar\] Apakah bayi dapat mengangkat kepala\?/);
  assert.match(enhanced, /> \*\*Catatan penting:\*\* Segera konsultasi/);
});

test('enhanceChatMarkdown auto-links bare URLs, styles app routes, and preserves code fences', () => {
  const raw = [
    'Akses situs https://kindo.fun dan buka /auth/login untuk masuk.',
    '```ts',
    'const url = "https://example.com";',
    '```',
  ].join('\n');

  const enhanced = enhanceChatMarkdown(raw);
  assert.match(enhanced, /\[kindo\.fun\]\(https:\/\/kindo\.fun\)/);
  assert.match(enhanced, /`\/auth\/login`/);
  assert.match(enhanced, /const url = "https:\/\/example\.com";/);
});

test('splitMarkdownBlocks separates pipe tables cleanly from surrounding markdown', () => {
  const md = [
    '### Ringkasan Skor KPSP',
    '',
    '| Skor | Kategori |',
    '| --- | --- |',
    '| 9–10 | Perkembangan Sesuai Usia |',
    '| 7–8 | Perkembangan Meragukan |',
    '',
    '> **Tips:** Lakukan skrining rutin setiap 3 bulan.',
  ].join('\n');

  const blocks = splitMarkdownBlocks(md);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, 'markdown');
  assert.equal(blocks[1].type, 'table');
  if (blocks[1].type === 'table') {
    assert.deepEqual(blocks[1].headers, ['Skor', 'Kategori']);
    assert.equal(blocks[1].rows.length, 2);
  }
  assert.equal(blocks[2].type, 'markdown');
});

test('isSafeHref permits safe protocols and blocks javascript URLs', () => {
  assert.equal(isSafeHref('https://kindo.fun'), true);
  assert.equal(isSafeHref('tel:119'), true);
  assert.equal(isSafeHref('/auth/login'), true);
  assert.equal(isSafeHref('javascript:alert(1)'), false);
  assert.equal(isSafeHref('data:text/html,hi'), false);
});
