import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessChildAnthropometry,
  calculateBmiForAge,
  calculateHeadCircumferenceForAge,
  calculateHeightForAge,
  calculateWeightForAge,
  calculateWeightForHeight,
  computeLmsZScore,
  getWhoSdBands,
  isEstimatedGrowthRecord,
} from '../src/lib/whoGrowth.ts';
import { computeChildAgeInMonths, formatChildAgeLabel } from '../src/lib/childAge.ts';
import {
  IMMUNIZATION_SCHEDULE,
  evaluateImmunizationStatus,
  summarizeImmunizationProgress,
} from '../src/data/immunizationSchedule.ts';
import type { ImmunizationRecord } from '../src/types.ts';

test('WHO LMS Z-score engine computes median 0 and classifies Permenkes nutritional bands', () => {
  // Exact WHO median for 12-month boy weight (~9.648 kg) -> z near 0, normal
  const normalWfa = calculateWeightForAge(9.648, 12, 'Laki-laki');
  assert.ok(Math.abs(normalWfa.zScore) < 0.05);
  assert.equal(normalWfa.tone, 'normal');

  // Severely underweight 12-month boy (6.5 kg) -> z < -3
  const severeWfa = calculateWeightForAge(6.5, 12, 'Laki-laki');
  assert.ok(severeWfa.zScore < -3);
  assert.equal(severeWfa.tone, 'danger');

  // Stunted 24-month girl (78.0 cm; median ~85.7 cm) -> z < -2
  const stuntedHfa = calculateHeightForAge(78.0, 24, 'Perempuan');
  assert.ok(stuntedHfa.zScore < -2);
  assert.ok(stuntedHfa.tone === 'warning' || stuntedHfa.tone === 'danger');

  // Weight-for-height normal & wasted
  const normalWfh = calculateWeightForHeight(12.2, 87, 'Laki-laki');
  assert.ok(normalWfh !== null);
  assert.equal(normalWfh.tone, 'normal');
  const wastedWfh = calculateWeightForHeight(9.0, 87, 'Laki-laki');
  assert.ok(wastedWfh !== null);
  assert.ok(wastedWfh.zScore < -2);

  // Head circumference normal & macrocephaly
  const normalHc = calculateHeadCircumferenceForAge(46.1, 12, 'Laki-laki');
  assert.ok(normalHc !== null);
  assert.equal(normalHc.tone, 'normal');
  const macroHc = calculateHeadCircumferenceForAge(51.0, 12, 'Laki-laki');
  assert.ok(macroHc !== null);
  assert.ok(macroHc.zScore > 2);
  assert.ok(macroHc.tone === 'warning' || macroHc.tone === 'danger');

  // Full 4-indicator anthropometry assessment with universal values & normal ranges
  const full = assessChildAnthropometry({
    gender: 'Perempuan',
    month: 18,
    weightKg: 10.2,
    heightCm: 80.7,
    headCircumferenceCm: 46.2,
  });
  assert.equal(full.wfa.tone, 'normal');
  assert.equal(full.lhfa.tone, 'normal');
  assert.equal(full.wflh?.tone, 'normal');
  assert.equal(full.hcfa?.tone, 'normal');

  assert.equal(full.wfa.actualValue, 10.2);
  assert.equal(full.wfa.unit, 'kg');
  assert.ok(full.wfa.normalMin <= 10.2 && 10.2 <= full.wfa.normalMax);

  assert.equal(full.lhfa.actualValue, 80.7);
  assert.equal(full.lhfa.unit, 'cm');
  assert.ok(full.lhfa.normalMin <= 80.7 && 80.7 <= full.lhfa.normalMax);

  assert.equal(full.wflh?.actualValue, 10.2);
  assert.equal(full.wflh?.unit, 'kg');
  assert.ok(full.wflh && full.wflh.normalMin <= 10.2 && 10.2 <= full.wflh.normalMax);

  assert.equal(full.hcfa?.actualValue, 46.2);
  assert.equal(full.hcfa?.unit, 'cm');
  assert.ok(full.hcfa && full.hcfa.normalMin <= 46.2 && 46.2 <= full.hcfa.normalMax);
  assert.ok(!/\bSD\b/.test(macroHc.labelId));
  assert.ok(!/\bSD\b/.test(macroHc.labelEn));

  // BMI-for-Age (IMT/U) in universal kg/m² units for 0–60 mo and >60 mo
  assert.ok(full.bmifa !== null);
  assert.equal(full.bmifa?.tone, 'normal');
  assert.equal(full.bmifa?.unit, 'kg/m²');
  assert.ok(full.bmifa && full.bmifa.normalMin <= full.bmifa.actualValue && full.bmifa.actualValue <= full.bmifa.normalMax);

  const highBmiToddler = calculateBmiForAge(15, 76, 12, 'Laki-laki');
  assert.ok(highBmiToddler !== null);
  assert.equal(highBmiToddler?.tone, 'danger');
  assert.equal(highBmiToddler?.labelId, 'Obesitas');

  const normalBmiOlder = calculateBmiForAge(20.5, 116, 72, 'Laki-laki');
  assert.ok(normalBmiOlder !== null);
  assert.equal(normalBmiOlder?.tone, 'normal');
  assert.equal(normalBmiOlder?.unit, 'kg/m²');
});

test('getWhoSdBands returns monotonically ordered -3SD..-2SD..0SD..+2SD..+3SD curves', () => {
  for (const metric of ['weight', 'height', 'head'] as const) {
    const bands = getWhoSdBands(24, 'Laki-laki', metric);
    assert.ok(bands.sd3neg < bands.sd2neg);
    assert.ok(bands.sd2neg < bands.median);
    assert.ok(bands.median < bands.sd2pos);
    assert.ok(bands.sd2pos < bands.sd3pos);
  }
  // LMS tail continuity for |z| > 3
  const extremeHigh = computeLmsZScore(22, 0.1, 10, 0.12);
  assert.ok(extremeHigh > 3);
});

test('isEstimatedGrowthRecord detects explicit flag and legacy fabricated notes', () => {
  assert.equal(isEstimatedGrowthRecord({ date: '2026-01-01', isEstimated: true }), true);
  assert.equal(isEstimatedGrowthRecord({ date: '2026-01-01', isEstimated: false }), false);
  assert.equal(isEstimatedGrowthRecord({ note: 'Data Lahir (Standar WHO)', date: 'Bulan ke-0' }), true);
  assert.equal(isEstimatedGrowthRecord({ note: 'Standar WHO', date: 'Bulan ke-3' }), true);
  assert.equal(isEstimatedGrowthRecord({ date: '2026-05-10', note: 'Posyandu rutin' }), false);
});

test('computeChildAgeInMonths computes dynamic age from birthDate and falls back safely', () => {
  const ref = new Date('2026-06-15T00:00:00Z');
  assert.equal(computeChildAgeInMonths({ birthDate: '2025-06-15', ageInMonths: 1 }, ref), 12);
  assert.equal(computeChildAgeInMonths({ birthDate: '2024-01-15', ageInMonths: 5 }, ref), 29);
  assert.equal(computeChildAgeInMonths({ birthDate: '', ageInMonths: 14 }, ref), 14);
  assert.equal(computeChildAgeInMonths({ birthDate: 'invalid-date', ageInMonths: 9 }, ref), 9);

  assert.equal(formatChildAgeLabel(10, false), '10 bln');
  assert.equal(formatChildAgeLabel(24, false), '2 thn');
  assert.equal(formatChildAgeLabel(26, true), '2 yr 2 mo');
});

test('immunization schedule evaluation & progress summary classify completed, due_now, overdue, and upcoming', () => {
  assert.ok(IMMUNIZATION_SCHEDULE.length >= 25);
  const hb0 = IMMUNIZATION_SCHEDULE.find((i) => i.code === 'HB0')!;
  const mr1 = IMMUNIZATION_SCHEDULE.find((i) => i.code === 'MR1')!;
  const mr2 = IMMUNIZATION_SCHEDULE.find((i) => i.code === 'MR2')!;

  const recHb0: ImmunizationRecord = {
    id: 'c1_HB0',
    userId: 'u1',
    profileId: 'c1',
    vaccineCode: 'HB0',
    vaccineName: 'Hepatitis B (HB-0)',
    category: 'dasar',
    administeredDate: '2025-09-01',
  };

  assert.equal(evaluateImmunizationStatus(hb0, 9, recHb0), 'completed');
  assert.equal(evaluateImmunizationStatus(hb0, 9, null), 'overdue');
  assert.equal(evaluateImmunizationStatus(mr1, 9, null), 'due_now');
  assert.equal(evaluateImmunizationStatus(mr2, 9, null), 'upcoming');

  const records = new Map<string, ImmunizationRecord>([['HB0', recHb0]]);
  const summary = summarizeImmunizationProgress(9, records);
  assert.equal(summary.completed, 1);
  assert.ok(summary.overdue > 0);
  assert.ok(summary.dueNow >= 2); // MR1 + IPV2 + VIT_A_BLUE
  assert.ok(summary.upcoming > 0);
  assert.equal(summary.total, IMMUNIZATION_SCHEDULE.length);
});
