/**
 * WHO Child Growth Standards (2006) & Permenkes RI No. 2 Tahun 2020
 * LMS-based Z-Score engine & SD reference bands (-3 SD, -2 SD, 0 SD, +2 SD, +3 SD).
 *
 * Covers:
 * - BB/U  (Weight-for-Age, 0–72 months)
 * - TB/U  (Length/Height-for-Age, 0–72 months)
 * - BB/TB (Weight-for-Length/Height, 45–120 cm)
 * - LK/U  (Head Circumference-for-Age, 0–72 months)
 * - IMT/U (BMI-for-Age, 0–72 months)
 */

export type WhoGender = 'Laki-laki' | 'Perempuan';
export type WhoAgeMetric = 'weight' | 'height' | 'head';
export type WhoIndicator = 'bb_u' | 'tb_u' | 'bb_tb' | 'lk_u' | 'imt_u';
export type NutritionalTone = 'normal' | 'info' | 'warning' | 'danger';

interface LmsPoint {
  x: number; // month (0..72) or heightCm (45..120)
  L: number;
  M: number;
  S: number;
}

export interface WhoSdBands {
  sd3neg: number;
  sd2neg: number;
  sd1neg: number;
  median: number;
  sd1pos: number;
  sd2pos: number;
  sd3pos: number;
}

export interface NutritionalStatusResult {
  indicator: WhoIndicator;
  zScore: number;
  labelId: string;
  labelEn: string;
  tone: NutritionalTone;
  shortCode: string;
  actualValue: number;
  unit: 'kg' | 'cm' | 'kg/m²';
  normalMin: number;
  normalMax: number;
  medianValue: number;
}

// ── WHO LMS Reference Anchor Tables (Boys & Girls) ────────────────────────────
// Source: WHO Child Growth Standards (0–60 mo) + WHO 2007 Reference (61–72 mo)

const WFA_BOYS: LmsPoint[] = [
  { x: 0, L: 0.3487, M: 3.3464, S: 0.14602 },
  { x: 1, L: 0.2297, M: 4.4709, S: 0.13395 },
  { x: 2, L: 0.1970, M: 5.5675, S: 0.12385 },
  { x: 3, L: 0.1738, M: 6.3762, S: 0.11727 },
  { x: 4, L: 0.1553, M: 7.0023, S: 0.11316 },
  { x: 5, L: 0.1395, M: 7.5105, S: 0.11080 },
  { x: 6, L: 0.1257, M: 7.9340, S: 0.10958 },
  { x: 9, L: 0.0916, M: 8.9014, S: 0.10861 },
  { x: 12, L: 0.0637, M: 9.6479, S: 0.10878 },
  { x: 15, L: 0.0398, M: 10.3081, S: 0.10950 },
  { x: 18, L: 0.0185, M: 10.9385, S: 0.11044 },
  { x: 21, L: -0.0008, M: 11.5450, S: 0.11145 },
  { x: 24, L: -0.0186, M: 12.1515, S: 0.11245 },
  { x: 30, L: -0.0507, M: 13.3055, S: 0.11441 },
  { x: 36, L: -0.0793, M: 14.3429, S: 0.11655 },
  { x: 42, L: -0.1056, M: 15.3357, S: 0.11906 },
  { x: 48, L: -0.1302, M: 16.3489, S: 0.12202 },
  { x: 54, L: -0.1536, M: 17.3471, S: 0.12549 },
  { x: 60, L: -0.1759, M: 18.3366, S: 0.12945 },
  { x: 66, L: -0.1970, M: 19.4200, S: 0.13380 },
  { x: 72, L: -0.2170, M: 20.5100, S: 0.13840 },
];

const WFA_GIRLS: LmsPoint[] = [
  { x: 0, L: 0.3809, M: 3.2322, S: 0.14171 },
  { x: 1, L: 0.1714, M: 4.1873, S: 0.13724 },
  { x: 2, L: 0.0962, M: 5.1282, S: 0.13000 },
  { x: 3, L: 0.0402, M: 5.8458, S: 0.12619 },
  { x: 4, L: -0.0050, M: 6.4237, S: 0.12402 },
  { x: 5, L: -0.0430, M: 6.8985, S: 0.12274 },
  { x: 6, L: -0.0756, M: 7.2970, S: 0.12204 },
  { x: 9, L: -0.1518, M: 8.2254, S: 0.12136 },
  { x: 12, L: -0.2071, M: 8.9481, S: 0.12150 },
  { x: 15, L: -0.2494, M: 9.5993, S: 0.12205 },
  { x: 18, L: -0.2827, M: 10.2315, S: 0.12274 },
  { x: 21, L: -0.3095, M: 10.8534, S: 0.12352 },
  { x: 24, L: -0.3311, M: 11.4775, S: 0.12437 },
  { x: 30, L: -0.3638, M: 12.6902, S: 0.12659 },
  { x: 36, L: -0.3869, M: 13.8503, S: 0.12976 },
  { x: 42, L: -0.4041, M: 14.9598, S: 0.13380 },
  { x: 48, L: -0.4173, M: 16.0697, S: 0.13847 },
  { x: 54, L: -0.4275, M: 17.1621, S: 0.14362 },
  { x: 60, L: -0.4357, M: 18.2193, S: 0.14908 },
  { x: 66, L: -0.4410, M: 19.2200, S: 0.15440 },
  { x: 72, L: -0.4450, M: 20.2200, S: 0.15980 },
];

const LHFA_BOYS: LmsPoint[] = [
  { x: 0, L: 1, M: 49.8842, S: 0.03795 },
  { x: 1, L: 1, M: 54.7244, S: 0.03557 },
  { x: 2, L: 1, M: 58.4249, S: 0.03424 },
  { x: 3, L: 1, M: 61.4292, S: 0.03328 },
  { x: 4, L: 1, M: 63.8860, S: 0.03257 },
  { x: 5, L: 1, M: 65.9026, S: 0.03204 },
  { x: 6, L: 1, M: 67.6236, S: 0.03165 },
  { x: 9, L: 1, M: 71.9687, S: 0.03117 },
  { x: 12, L: 1, M: 75.7488, S: 0.03152 },
  { x: 15, L: 1, M: 79.1458, S: 0.03235 },
  { x: 18, L: 1, M: 82.2587, S: 0.03346 },
  { x: 21, L: 1, M: 85.1348, S: 0.03472 },
  { x: 24, L: 1, M: 87.1161, S: 0.03607 }, // standing height transition
  { x: 30, L: 1, M: 91.9327, S: 0.03795 },
  { x: 36, L: 1, M: 96.0835, S: 0.03940 },
  { x: 42, L: 1, M: 99.8895, S: 0.04057 },
  { x: 48, L: 1, M: 103.3273, S: 0.04155 },
  { x: 54, L: 1, M: 106.6678, S: 0.04242 },
  { x: 60, L: 1, M: 109.9638, S: 0.04321 },
  { x: 66, L: 1, M: 113.0000, S: 0.04380 },
  { x: 72, L: 1, M: 115.9500, S: 0.04430 },
];

const LHFA_GIRLS: LmsPoint[] = [
  { x: 0, L: 1, M: 49.1477, S: 0.03790 },
  { x: 1, L: 1, M: 53.6872, S: 0.03640 },
  { x: 2, L: 1, M: 57.0673, S: 0.03568 },
  { x: 3, L: 1, M: 59.8029, S: 0.03520 },
  { x: 4, L: 1, M: 62.0899, S: 0.03486 },
  { x: 5, L: 1, M: 64.0301, S: 0.03463 },
  { x: 6, L: 1, M: 65.7311, S: 0.03448 },
  { x: 9, L: 1, M: 70.1435, S: 0.03433 },
  { x: 12, L: 1, M: 74.0150, S: 0.03456 },
  { x: 15, L: 1, M: 77.5210, S: 0.03513 },
  { x: 18, L: 1, M: 80.7079, S: 0.03586 },
  { x: 21, L: 1, M: 83.6584, S: 0.03667 },
  { x: 24, L: 1, M: 85.7153, S: 0.03764 },
  { x: 30, L: 1, M: 90.7066, S: 0.03917 },
  { x: 36, L: 1, M: 95.0515, S: 0.04044 },
  { x: 42, L: 1, M: 99.0264, S: 0.04155 },
  { x: 48, L: 1, M: 102.7312, S: 0.04252 },
  { x: 54, L: 1, M: 106.1678, S: 0.04340 },
  { x: 60, L: 1, M: 109.4233, S: 0.04422 },
  { x: 66, L: 1, M: 112.3200, S: 0.04470 },
  { x: 72, L: 1, M: 115.1200, S: 0.04520 },
];

const HCFA_BOYS: LmsPoint[] = [
  { x: 0, L: 1, M: 34.4618, S: 0.03686 },
  { x: 1, L: 1, M: 37.2759, S: 0.03133 },
  { x: 2, L: 1, M: 39.1285, S: 0.02997 },
  { x: 3, L: 1, M: 40.5135, S: 0.02935 },
  { x: 4, L: 1, M: 41.6317, S: 0.02898 },
  { x: 5, L: 1, M: 42.5576, S: 0.02874 },
  { x: 6, L: 1, M: 43.3306, S: 0.02857 },
  { x: 9, L: 1, M: 45.0339, S: 0.02833 },
  { x: 12, L: 1, M: 46.0689, S: 0.02827 },
  { x: 15, L: 1, M: 46.8056, S: 0.02829 },
  { x: 18, L: 1, M: 47.3790, S: 0.02835 },
  { x: 24, L: 1, M: 48.2703, S: 0.02851 },
  { x: 30, L: 1, M: 48.9437, S: 0.02869 },
  { x: 36, L: 1, M: 49.4774, S: 0.02887 },
  { x: 48, L: 1, M: 50.2446, S: 0.02920 },
  { x: 60, L: 1, M: 50.7429, S: 0.02951 },
  { x: 72, L: 1, M: 51.2000, S: 0.02980 },
];

const HCFA_GIRLS: LmsPoint[] = [
  { x: 0, L: 1, M: 33.8787, S: 0.03496 },
  { x: 1, L: 1, M: 36.5463, S: 0.03198 },
  { x: 2, L: 1, M: 38.2521, S: 0.03106 },
  { x: 3, L: 1, M: 39.5328, S: 0.03057 },
  { x: 4, L: 1, M: 40.5817, S: 0.03024 },
  { x: 5, L: 1, M: 41.4547, S: 0.02998 },
  { x: 6, L: 1, M: 42.1995, S: 0.02978 },
  { x: 9, L: 1, M: 43.8290, S: 0.02935 },
  { x: 12, L: 1, M: 44.8986, S: 0.02906 },
  { x: 15, L: 1, M: 45.6762, S: 0.02886 },
  { x: 18, L: 1, M: 46.2775, S: 0.02871 },
  { x: 24, L: 1, M: 47.1778, S: 0.02850 },
  { x: 30, L: 1, M: 47.8824, S: 0.02837 },
  { x: 36, L: 1, M: 48.4648, S: 0.02829 },
  { x: 48, L: 1, M: 49.3359, S: 0.02824 },
  { x: 60, L: 1, M: 49.9412, S: 0.02825 },
  { x: 72, L: 1, M: 50.4200, S: 0.02830 },
];

// Weight-for-Length/Height (BB/TB) LMS anchors by height in cm (45–120 cm)
const WFLH_BOYS: LmsPoint[] = [
  { x: 45, L: -0.3521, M: 2.4410, S: 0.09182 },
  { x: 50, L: -0.3521, M: 3.3145, S: 0.08843 },
  { x: 55, L: -0.3521, M: 4.5458, S: 0.08615 },
  { x: 60, L: -0.3521, M: 5.9597, S: 0.08378 },
  { x: 65, L: -0.3521, M: 7.2672, S: 0.08198 },
  { x: 70, L: -0.3521, M: 8.4368, S: 0.08090 },
  { x: 75, L: -0.3521, M: 9.5279, S: 0.08036 },
  { x: 80, L: -0.3521, M: 10.5567, S: 0.08016 },
  { x: 85, L: -0.3521, M: 11.7176, S: 0.08017 },
  { x: 90, L: -0.3521, M: 12.8634, S: 0.08053 },
  { x: 95, L: -0.3521, M: 14.0706, S: 0.08135 },
  { x: 100, L: -0.3521, M: 15.3941, S: 0.08256 },
  { x: 105, L: -0.3521, M: 16.8299, S: 0.08415 },
  { x: 110, L: -0.3521, M: 18.4234, S: 0.08620 },
  { x: 115, L: -0.3521, M: 20.2328, S: 0.08882 },
  { x: 120, L: -0.3521, M: 22.3694, S: 0.09200 },
];

const WFLH_GIRLS: LmsPoint[] = [
  { x: 45, L: -0.3833, M: 2.4607, S: 0.09029 },
  { x: 50, L: -0.3833, M: 3.3622, S: 0.08857 },
  { x: 55, L: -0.3833, M: 4.5396, S: 0.08792 },
  { x: 60, L: -0.3833, M: 5.8473, S: 0.08716 },
  { x: 65, L: -0.3833, M: 7.0586, S: 0.08633 },
  { x: 70, L: -0.3833, M: 8.1704, S: 0.08568 },
  { x: 75, L: -0.3833, M: 9.2121, S: 0.08543 },
  { x: 80, L: -0.3833, M: 10.2202, S: 0.08564 },
  { x: 85, L: -0.3833, M: 11.4193, S: 0.08614 },
  { x: 90, L: -0.3833, M: 12.6373, S: 0.08700 },
  { x: 95, L: -0.3833, M: 13.8685, S: 0.08829 },
  { x: 100, L: -0.3833, M: 15.2063, S: 0.08998 },
  { x: 105, L: -0.3833, M: 16.6976, S: 0.09209 },
  { x: 110, L: -0.3833, M: 18.3951, S: 0.09472 },
  { x: 115, L: -0.3833, M: 20.3712, S: 0.09798 },
  { x: 120, L: -0.3833, M: 22.6400, S: 0.10180 },
];

// BMI-for-Age (IMT/U) LMS anchors by month (0–72 months: WHO 2006 0–60 mo + WHO 2007 61–72 mo)
const BMIFA_BOYS: LmsPoint[] = [
  { x: 0, L: -0.3053, M: 13.4069, S: 0.09560 },
  { x: 1, L: 0.2708, M: 14.9441, S: 0.09027 },
  { x: 2, L: 0.1118, M: 16.3195, S: 0.08677 },
  { x: 3, L: 0.0068, M: 16.8987, S: 0.08495 },
  { x: 4, L: -0.0727, M: 17.1579, S: 0.08378 },
  { x: 5, L: -0.1370, M: 17.2919, S: 0.08296 },
  { x: 6, L: -0.1913, M: 17.3422, S: 0.08234 },
  { x: 9, L: -0.3176, M: 17.1662, S: 0.08102 },
  { x: 12, L: -0.4068, M: 16.8375, S: 0.08010 },
  { x: 18, L: -0.5213, M: 16.2234, S: 0.07897 },
  { x: 24, L: -0.6187, M: 16.0189, S: 0.07785 },
  { x: 36, L: -0.3101, M: 15.5988, S: 0.07931 },
  { x: 48, L: -0.3622, M: 15.3326, S: 0.08238 },
  { x: 60, L: -0.6892, M: 15.1916, S: 0.08700 },
  { x: 66, L: -0.8554, M: 15.2645, S: 0.08516 },
  { x: 72, L: -0.9921, M: 15.3062, S: 0.08682 },
];

const BMIFA_GIRLS: LmsPoint[] = [
  { x: 0, L: -0.0631, M: 13.3363, S: 0.09272 },
  { x: 1, L: 0.3448, M: 14.5679, S: 0.09556 },
  { x: 2, L: 0.1749, M: 15.7679, S: 0.09371 },
  { x: 3, L: 0.0643, M: 16.3574, S: 0.09254 },
  { x: 4, L: -0.0191, M: 16.6703, S: 0.09166 },
  { x: 5, L: -0.0864, M: 16.8386, S: 0.09096 },
  { x: 6, L: -0.1429, M: 16.9083, S: 0.09036 },
  { x: 9, L: -0.2725, M: 16.7406, S: 0.08898 },
  { x: 12, L: -0.3809, M: 16.3541, S: 0.08801 },
  { x: 18, L: -0.5180, M: 15.7337, S: 0.08645 },
  { x: 24, L: -0.5684, M: 15.6881, S: 0.08454 },
  { x: 36, L: -0.5684, M: 15.3968, S: 0.08535 },
  { x: 48, L: -0.4908, M: 15.4187, S: 0.08940 },
  { x: 60, L: -0.5684, M: 15.2747, S: 0.09789 },
  { x: 66, L: -0.9780, M: 15.2464, S: 0.09920 },
  { x: 72, L: -1.0794, M: 15.2697, S: 0.10195 },
];

function interpolateLms(table: LmsPoint[], x: number): { L: number; M: number; S: number } {
  if (x <= table[0].x) return { L: table[0].L, M: table[0].M, S: table[0].S };
  const last = table[table.length - 1];
  if (x >= last.x) return { L: last.L, M: last.M, S: last.S };

  for (let i = 0; i < table.length - 1; i += 1) {
    const a = table[i];
    const b = table[i + 1];
    if (x >= a.x && x <= b.x) {
      const t = (x - a.x) / (b.x - a.x);
      return {
        L: a.L + (b.L - a.L) * t,
        M: a.M + (b.M - a.M) * t,
        S: a.S + (b.S - a.S) * t,
      };
    }
  }
  return { L: last.L, M: last.M, S: last.S };
}

function valueAtSd(L: number, M: number, S: number, sd: number): number {
  if (Math.abs(L) < 1e-7) {
    return M * Math.exp(S * sd);
  }
  const inner = 1 + L * S * sd;
  if (inner <= 0) return M * 0.4;
  return M * Math.pow(inner, 1 / L);
}

/**
 * Computes WHO Z-score with WHO 2006 restricted tail adjustment for |z| > 3.
 */
export function computeLmsZScore(value: number, L: number, M: number, S: number): number {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(M) || M <= 0 || !Number.isFinite(S) || S <= 0) {
    return 0;
  }
  const rawZ =
    Math.abs(L) < 1e-7
      ? Math.log(value / M) / S
      : (Math.pow(value / M, L) - 1) / (L * S);

  if (rawZ > 3) {
    const sd3pos = valueAtSd(L, M, S, 3);
    const sd2pos = valueAtSd(L, M, S, 2);
    const sd23pos = sd3pos - sd2pos;
    return sd23pos > 0 ? +(3 + (value - sd3pos) / sd23pos).toFixed(2) : +rawZ.toFixed(2);
  }
  if (rawZ < -3) {
    const sd3neg = valueAtSd(L, M, S, -3);
    const sd2neg = valueAtSd(L, M, S, -2);
    const sd23neg = sd2neg - sd3neg;
    return sd23neg > 0 ? +(-3 + (value - sd3neg) / sd23neg).toFixed(2) : +rawZ.toFixed(2);
  }
  return +rawZ.toFixed(2);
}

function getAgeTable(gender: WhoGender, metric: WhoAgeMetric): LmsPoint[] {
  const isBoy = gender === 'Laki-laki';
  if (metric === 'weight') return isBoy ? WFA_BOYS : WFA_GIRLS;
  if (metric === 'height') return isBoy ? LHFA_BOYS : LHFA_GIRLS;
  return isBoy ? HCFA_BOYS : HCFA_GIRLS;
}

export function getWhoSdBands(month: number, gender: WhoGender, metric: WhoAgeMetric): WhoSdBands {
  const clampedMonth = Math.max(0, Math.min(72, month));
  const { L, M, S } = interpolateLms(getAgeTable(gender, metric), clampedMonth);
  const round = (v: number) => +v.toFixed(1);
  return {
    sd3neg: round(valueAtSd(L, M, S, -3)),
    sd2neg: round(valueAtSd(L, M, S, -2)),
    sd1neg: round(valueAtSd(L, M, S, -1)),
    median: round(M),
    sd1pos: round(valueAtSd(L, M, S, 1)),
    sd2pos: round(valueAtSd(L, M, S, 2)),
    sd3pos: round(valueAtSd(L, M, S, 3)),
  };
}

function buildUniversalBounds(
  lms: { L: number; M: number; S: number },
  minSd: number,
  maxSd: number,
  actualValue: number,
  unit: 'kg' | 'cm' | 'kg/m²',
) {
  return {
    actualValue: +actualValue.toFixed(1),
    unit,
    normalMin: +valueAtSd(lms.L, lms.M, lms.S, minSd).toFixed(1),
    normalMax: +valueAtSd(lms.L, lms.M, lms.S, maxSd).toFixed(1),
    medianValue: +lms.M.toFixed(1),
  };
}

function classifyByThresholds(
  z: number,
  bands: Array<{ maxZ: number; labelId: string; labelEn: string; tone: NutritionalTone }>,
  fallback: { labelId: string; labelEn: string; tone: NutritionalTone },
): { labelId: string; labelEn: string; tone: NutritionalTone } {
  for (const band of bands) {
    if (z <= band.maxZ) return { labelId: band.labelId, labelEn: band.labelEn, tone: band.tone };
  }
  return fallback;
}

export function calculateWeightForAge(weightKg: number, month: number, gender: WhoGender): NutritionalStatusResult {
  const lms = interpolateLms(getAgeTable(gender, 'weight'), Math.max(0, Math.min(72, month)));
  const z = computeLmsZScore(weightKg, lms.L, lms.M, lms.S);
  const status = z < -3
    ? { labelId: 'Berat Badan Sangat Kurang', labelEn: 'Severely Underweight', tone: 'danger' as const }
    : z < -2
      ? { labelId: 'Berat Badan Kurang', labelEn: 'Underweight', tone: 'warning' as const }
      : classifyByThresholds(
          z,
          [{ maxZ: 1, labelId: 'Berat Badan Normal', labelEn: 'Normal Weight', tone: 'normal' }],
          { labelId: 'Risiko Berat Badan Lebih', labelEn: 'Risk of Overweight', tone: 'info' },
        );
  return {
    indicator: 'bb_u',
    zScore: z,
    shortCode: 'BB/U',
    ...status,
    ...buildUniversalBounds(lms, -2, 1, weightKg, 'kg'),
  };
}

export function calculateHeightForAge(heightCm: number, month: number, gender: WhoGender): NutritionalStatusResult {
  const lms = interpolateLms(getAgeTable(gender, 'height'), Math.max(0, Math.min(72, month)));
  const z = computeLmsZScore(heightCm, lms.L, lms.M, lms.S);
  const status = z < -3
    ? { labelId: 'Sangat Pendek (Severely Stunted)', labelEn: 'Severely Stunted', tone: 'danger' as const }
    : z < -2
      ? { labelId: 'Pendek (Stunted)', labelEn: 'Stunted', tone: 'warning' as const }
      : classifyByThresholds(
          z,
          [{ maxZ: 3, labelId: 'Tinggi Badan Normal', labelEn: 'Normal Height', tone: 'normal' }],
          { labelId: 'Tinggi', labelEn: 'Tall', tone: 'info' },
        );
  return {
    indicator: 'tb_u',
    zScore: z,
    shortCode: 'TB/U',
    ...status,
    ...buildUniversalBounds(lms, -2, 3, heightCm, 'cm'),
  };
}

export function calculateWeightForHeight(weightKg: number, heightCm: number, gender: WhoGender): NutritionalStatusResult | null {
  if (!Number.isFinite(heightCm) || heightCm < 45 || heightCm > 120) return null;
  const table = gender === 'Laki-laki' ? WFLH_BOYS : WFLH_GIRLS;
  const lms = interpolateLms(table, heightCm);
  const z = computeLmsZScore(weightKg, lms.L, lms.M, lms.S);
  const status = z < -3
    ? { labelId: 'Gizi Buruk (Severely Wasted)', labelEn: 'Severely Wasted', tone: 'danger' as const }
    : z < -2
      ? { labelId: 'Gizi Kurang (Wasted)', labelEn: 'Wasted', tone: 'warning' as const }
      : classifyByThresholds(
          z,
          [
            { maxZ: 1, labelId: 'Gizi Baik (Normal)', labelEn: 'Normal Nutrition', tone: 'normal' },
            { maxZ: 2, labelId: 'Berisiko Gizi Lebih', labelEn: 'Risk of Overweight', tone: 'info' },
            { maxZ: 3, labelId: 'Gizi Lebih (Overweight)', labelEn: 'Overweight', tone: 'warning' },
          ],
          { labelId: 'Obesitas', labelEn: 'Obese', tone: 'danger' },
        );
  return {
    indicator: 'bb_tb',
    zScore: z,
    shortCode: 'BB/TB',
    ...status,
    ...buildUniversalBounds(lms, -2, 1, weightKg, 'kg'),
  };
}

export function calculateHeadCircumferenceForAge(headCm: number, month: number, gender: WhoGender): NutritionalStatusResult | null {
  if (!Number.isFinite(headCm) || headCm <= 0) return null;
  const lms = interpolateLms(getAgeTable(gender, 'head'), Math.max(0, Math.min(72, month)));
  const z = computeLmsZScore(headCm, lms.L, lms.M, lms.S);
  const status = z < -3
    ? { labelId: 'Lingkar Kepala Sangat Kecil', labelEn: 'Severely Small Head Circ.', tone: 'danger' as const }
    : z < -2
      ? { labelId: 'Lingkar Kepala Di Bawah Normal', labelEn: 'Below Normal Head Circ.', tone: 'warning' as const }
      : classifyByThresholds(
          z,
          [
            { maxZ: 2, labelId: 'Lingkar Kepala Normal', labelEn: 'Normal Head Circ.', tone: 'normal' },
            { maxZ: 3, labelId: 'Lingkar Kepala Di Atas Normal', labelEn: 'Above Normal Head Circ.', tone: 'warning' },
          ],
          { labelId: 'Lingkar Kepala Sangat Besar', labelEn: 'Severely Large Head Circ.', tone: 'danger' },
        );
  return {
    indicator: 'lk_u',
    zScore: z,
    shortCode: 'LK/U',
    ...status,
    ...buildUniversalBounds(lms, -2, 2, headCm, 'cm'),
  };
}

export function calculateBmiForAge(
  weightKg: number,
  heightCm: number,
  month: number,
  gender: WhoGender,
): NutritionalStatusResult | null {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(heightCm) || heightCm <= 0) {
    return null;
  }
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  const clampedMonth = Math.max(0, Math.min(72, month));
  const table = gender === 'Laki-laki' ? BMIFA_BOYS : BMIFA_GIRLS;
  const lms = interpolateLms(table, clampedMonth);
  const z = computeLmsZScore(bmi, lms.L, lms.M, lms.S);

  // Permenkes RI No. 2/2020 differentiates >60 mo thresholds (+1..+2 Overweight, >+2 Obese)
  const over60 = clampedMonth > 60;
  const status = z < -3
    ? { labelId: 'Gizi Buruk', labelEn: 'Severely Thin', tone: 'danger' as const }
    : z < -2
      ? { labelId: 'Gizi Kurang', labelEn: 'Underweight / Thin', tone: 'warning' as const }
      : classifyByThresholds(
          z,
          over60
            ? [
                { maxZ: 1, labelId: 'Gizi Baik (Normal)', labelEn: 'Normal BMI', tone: 'normal' },
                { maxZ: 2, labelId: 'Gizi Lebih (Overweight)', labelEn: 'Overweight', tone: 'warning' },
              ]
            : [
                { maxZ: 1, labelId: 'Gizi Baik (Normal)', labelEn: 'Normal BMI', tone: 'normal' },
                { maxZ: 2, labelId: 'Berisiko Gizi Lebih', labelEn: 'Risk of Overweight', tone: 'info' },
                { maxZ: 3, labelId: 'Gizi Lebih (Overweight)', labelEn: 'Overweight', tone: 'warning' },
              ],
          { labelId: 'Obesitas', labelEn: 'Obese', tone: 'danger' },
        );

  return {
    indicator: 'imt_u',
    zScore: z,
    shortCode: 'IMT/U',
    ...status,
    ...buildUniversalBounds(lms, -2, 1, bmi, 'kg/m²'),
  };
}

export interface FullAnthropometryAssessment {
  wfa: NutritionalStatusResult;
  lhfa: NutritionalStatusResult;
  wflh: NutritionalStatusResult | null;
  hcfa: NutritionalStatusResult | null;
  bmifa: NutritionalStatusResult | null;
}

export function assessChildAnthropometry(params: {
  month: number;
  gender: WhoGender;
  weightKg: number;
  heightCm: number;
  headCircumferenceCm?: number;
}): FullAnthropometryAssessment {
  return {
    wfa: calculateWeightForAge(params.weightKg, params.month, params.gender),
    lhfa: calculateHeightForAge(params.heightCm, params.month, params.gender),
    wflh: calculateWeightForHeight(params.weightKg, params.heightCm, params.gender),
    hcfa:
      params.headCircumferenceCm && params.headCircumferenceCm > 0
        ? calculateHeadCircumferenceForAge(params.headCircumferenceCm, params.month, params.gender)
        : null,
    bmifa: calculateBmiForAge(params.weightKg, params.heightCm, params.month, params.gender),
  };
}

/**
 * Identifies legacy auto-interpolated baseline records that were previously
 * generated by `getInitialBaselineRecords` so real measurements stay clearly
 * distinguished from estimated WHO reference points.
 */
export function isEstimatedGrowthRecord(rec: { isEstimated?: boolean; note?: string; date?: string }): boolean {
  if (rec.isEstimated === true) return true;
  if (rec.isEstimated === false) return false;
  const note = (rec.note || '').trim().toLowerCase();
  if (note === 'standar who' || note === 'data lahir (standar who)') return true;
  if (rec.date && /^bulan ke-\d+$/i.test(rec.date.trim())) return true;
  return false;
}
