import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNakesRecapDataset,
  buildRecapCsvContent,
  filterRecapRows,
  type RecapParentInput,
} from '../src/lib/nakesRecap.ts';

const sampleParents: RecapParentInput[] = [
  {
    uid: 'p-1',
    email: 'sari@example.com',
    role: 'orang_tua',
    name: 'Ibu Sari',
    regency: 'Sukoharjo',
    district: 'Kartasura',
    children: [
      {
        id: 'c-raka',
        userId: 'p-1',
        name: 'Raka Pratama',
        gender: 'Laki-laki',
        birthDate: '2025-06-01',
        ageInMonths: 18,
        weightKg: 8.2,
        heightCm: 75,
        headCircumferenceCm: 45,
        gestationalAgeWeeks: 35,
        growthHistory: [
          { month: 0, heightCm: 46, weightKg: 2.3, date: '2025-06-01', note: 'Lahir' },
          { month: 6, heightCm: 67.6, weightKg: 7.9, date: 'Bulan ke-6', isEstimated: true },
          { month: 18, heightCm: 75, weightKg: 8.2, date: '2026-11-20', note: 'Posyandu' },
        ],
        history: [
          {
            id: 'h-1',
            userId: 'p-1',
            profileId: 'c-raka',
            ageCategory: '18_bulan',
            answers: { q_18_1: 1, q_18_2: 1, q_18_3: 1, q_18_4: 1, q_18_5: 1, q_18_6: 0, q_18_7: 0, q_18_8: 0, q_18_9: 0, q_18_10: 0 },
            totalScore: 5,
            createdAt: '2026-11-20T08:00:00.000Z',
          },
          {
            id: 'h-0',
            userId: 'p-1',
            profileId: 'c-raka',
            ageCategory: '15_bulan',
            answers: { '15_1': 1, '15_2': 1, '15_3': 1, '15_4': 1, '15_5': 1, '15_6': 1, '15_7': 1, '15_8': 0, '15_9': 0, '15_10': 0 },
            totalScore: 7,
            createdAt: '2026-08-20T08:00:00.000Z',
          },
        ],
        immunizations: [
          {
            id: 'i-1',
            userId: 'p-1',
            profileId: 'c-raka',
            vaccineCode: 'HB0',
            category: 'dasar',
            administeredDate: '2025-06-01',
          },
        ],
        soapNotesCount: 2,
      },
    ],
  },
  {
    uid: 'p-2',
    email: 'andi@example.com',
    role: 'orang_tua',
    name: '=FORMULA(Budi)',
    regency: 'Surakarta',
    children: [
      {
        id: 'c-nadia',
        userId: 'p-2',
        name: 'Nadia Putri',
        gender: 'Perempuan',
        birthDate: '2025-01-01',
        ageInMonths: 23,
        weightKg: 11.5,
        heightCm: 85,
        history: [
          {
            id: 'h-2',
            userId: 'p-2',
            profileId: 'c-nadia',
            ageCategory: '21_bulan',
            answers: { '21_1': 1, '21_2': 1, '21_3': 1, '21_4': 1, '21_5': 1, '21_6': 1, '21_7': 1, '21_8': 1, '21_9': 1, '21_10': 0 },
            totalScore: 9,
            createdAt: '2026-11-10T08:00:00.000Z',
          },
        ],
        immunizations: [],
        soapNotesCount: 1,
      },
      {
        id: 'c-bima',
        userId: 'p-2',
        name: 'Bima',
        gender: 'Laki-laki',
        ageInMonths: 12,
        weightKg: 9.6,
        heightCm: 75.5,
        history: [],
        immunizations: [],
        soapNotesCount: 0,
      },
    ],
  },
];

test('buildNakesRecapDataset aggregates KPIs, sorts by clinical priority, and excludes estimated growth logs', () => {
  const ds = buildNakesRecapDataset(sampleParents, { 'p-1': 3 }, new Date('2026-12-01T00:00:00.000Z'));

  assert.equal(ds.summary.totalParents, 2);
  assert.equal(ds.summary.totalChildren, 3);
  assert.equal(ds.summary.totalScreenings, 3);
  assert.equal(ds.summary.totalGrowthRecords, 2); // estimated month-6 excluded
  assert.equal(ds.summary.totalSoapNotes, 3);
  assert.equal(ds.summary.totalUnreadMessages, 3);
  assert.equal(ds.summary.kpspPenyimpangan, 1);
  assert.equal(ds.summary.kpspMeragukan, 0);
  assert.equal(ds.summary.kpspSesuai, 1);
  assert.equal(ds.summary.kpspUnscreened, 1);
  assert.equal(ds.summary.prematureCount, 1);
  assert.equal(ds.summary.maleCount, 2);
  assert.equal(ds.summary.femaleCount, 1);
  assert.ok(ds.summary.nutritionRiskCount >= 1);
  assert.ok(ds.summary.immOverdueChildrenCount >= 1);

  // Sorted by clinical priority: Raka (5/10) -> Nadia (9/10) -> Bima (unscreened)
  assert.deepEqual(
    ds.rows.map((r) => r.childName),
    ['Raka Pratama', 'Nadia Putri', 'Bima'],
  );
  assert.equal(ds.rows[0].latestKpspUnmetCount, 5);
  assert.equal(ds.rows[0].isPremature, true);
});

test('filterRecapRows filters by status and search term accurately', () => {
  const ds = buildNakesRecapDataset(sampleParents, {}, new Date('2026-12-01T00:00:00.000Z'));

  assert.equal(filterRecapRows(ds.rows, 'penyimpangan', '').length, 1);
  assert.equal(filterRecapRows(ds.rows, 'sesuai', '').length, 1);
  assert.equal(filterRecapRows(ds.rows, 'unscreened', '').length, 1);
  assert.equal(filterRecapRows(ds.rows, 'nutrition_risk', '').length, ds.summary.nutritionRiskCount);
  assert.equal(filterRecapRows(ds.rows, 'imm_overdue', '').length, ds.summary.immOverdueChildrenCount);
  assert.deepEqual(
    filterRecapRows(ds.rows, 'all', 'sukoharjo').map((r) => r.childName),
    ['Raka Pratama'],
  );
});

test('buildRecapCsvContent includes UTF-8 BOM and neutralizes formula injection', () => {
  const ds = buildNakesRecapDataset(sampleParents, {}, new Date('2026-12-01T00:00:00.000Z'));
  const csv = buildRecapCsvContent(ds.rows);

  assert.ok(csv.startsWith('\uFEFFNo,Nama Orang Tua,'));
  assert.ok(csv.includes('Raka Pratama'));
  assert.ok(csv.includes("'=FORMULA(Budi)"));
  assert.ok(!csv.includes(',=FORMULA(Budi),'));
});
