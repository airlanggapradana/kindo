import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSmartReminders } from '../src/lib/reminders.ts';
import {
  buildLongitudinalTrendReport,
  computeDomainScoresFromQna,
  sanitizeGrowthTrend,
  sanitizePreviousScreenings,
} from '../src/lib/trendAnalysis.ts';
import { searchCuratedPuskesmasDirectory } from '../server/puskesmasDirectory.ts';
import { chunkKnowledgeDocument } from '../server/admin/rusdi.ts';

test('buildSmartReminders flags 14-day Meragukan re-screen, overdue vaccines, unread messages, and appointments', () => {
  const now = new Date('2026-12-09T09:00:00Z');
  const reminders = buildSmartReminders({
    children: [
      {
        id: 'c1',
        name: 'Bima',
        birthDate: '2026-03-01', // ~9 months old
        ageInMonths: 9,
        heightCm: 71,
        weightKg: 8.6,
        gender: 'Laki-laki',
      },
    ],
    screenings: [
      {
        id: 's1',
        userId: 'u1',
        profileId: 'c1',
        ageCategory: '9_bulan',
        answers: {},
        totalScore: 8, // Meragukan -> due in 14 days (2026-12-08 -> overdue by 1 day!)
        createdAt: '2026-11-24T08:00:00Z',
      },
    ],
    immunizations: [],
    appointments: [
      {
        id: 'a1',
        parentId: 'u1',
        nakesId: 'n1',
        nakesName: 'Bidan Sari',
        scheduledDate: '2026-12-10',
        timeSlot: '09:00',
        mode: 'video',
        topic: 'Evaluasi motorik',
        status: 'confirmed',
      },
    ],
    unreadMessagesCount: 2,
    now,
  });

  const categories = new Set(reminders.map((r) => r.category));
  assert.equal(categories.has('chat'), true);
  assert.equal(categories.has('kpsp'), true);
  assert.equal(categories.has('immunization'), true);
  assert.equal(categories.has('appointment'), true);
  // Urgent items sort before soon/info
  assert.equal(reminders[0].priority, 'urgent');
});

test('buildLongitudinalTrendReport compares scores, domains, and growth across screenings', () => {
  const currentQna = [
    { kategori: 'Bicara dan Bahasa', jawaban: 'Iya' },
    { kategori: 'Bicara dan Bahasa', jawaban: 'Iya' },
    { kategori: 'Bicara dan Bahasa', jawaban: 'Iya' },
    { kategori: 'Gerak Kasar', jawaban: 'Iya' },
    { kategori: 'Gerak Kasar', jawaban: 'Tidak' },
  ];
  const currentDomains = computeDomainScoresFromQna(currentQna);

  const prev = sanitizePreviousScreenings([
    {
      ageCategory: '12_bulan',
      date: '2026-09-01',
      totalScore: 7,
      domainScores: {
        'Bicara dan Bahasa': { passed: 1, total: 3 },
        'Gerak Kasar': { passed: 2, total: 2 },
      },
    },
  ]);

  const growth = sanitizeGrowthTrend({
    latestWeightKg: 10.4,
    latestHeightCm: 79.5,
    deltaWeightKg: 0.8,
    deltaHeightCm: 3.2,
    pointsCount: 3,
  });

  const report = buildLongitudinalTrendReport({
    currentScore: 9,
    currentDomains,
    previousScreenings: prev,
    growthTrend: growth,
  });

  assert.equal(report.hasTrend, true);
  assert.equal(report.direction, 'improving');
  assert.equal(report.scoreDelta, 2);
  assert.ok(report.markdownId.includes('Bicara dan Bahasa'));
  assert.ok(report.markdownId.includes('+2 poin'));
  assert.ok(report.markdownEn.includes('+2 point'));
  assert.ok(report.promptBlock.includes('12 bulan'));
});

test('searchCuratedPuskesmasDirectory finds nearest curated facilities by coordinates or query', () => {
  const nearSolo = searchCuratedPuskesmasDirectory({
    lat: -7.556,
    lng: 110.771,
    radiusMeters: 20000,
    limit: 5,
  });
  assert.ok(nearSolo.length >= 3);
  assert.equal(nearSolo[0].dataSource, 'kemenkes_directory');
  assert.ok(nearSolo[0].distanceMeters <= nearSolo[1].distanceMeters);

  const byText = searchCuratedPuskesmasDirectory({ query: 'Bandung' });
  assert.equal(byText.length, 1);
  assert.equal(byText[0].regency, 'Kota Bandung');
});

test('chunkKnowledgeDocument splits long knowledge documents with overlap deterministically', () => {
  const longText = Array.from({ length: 12 }, (_, i) => `Paragraf ${i + 1}: ` + 'Informasi panduan tumbuh kembang anak KINDO. '.repeat(6)).join('\n\n');
  const chunks = chunkKnowledgeDocument({
    id: 'doc_test',
    title: 'Panduan Uji',
    answer: longText,
    keywords: ['panduan'],
    action: 'open_dashboard',
    sourceFile: 'test.md',
  });
  assert.ok(chunks.length >= 2);
  assert.equal(chunks[0].ordinal, 0);
  assert.ok(chunks[0].content.startsWith('Panduan Uji\n'));
});
