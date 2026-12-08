import type { ImmunizationCategory, ImmunizationRecord } from '../types';

export interface ImmunizationScheduleItem {
  code: string;
  nameId: string;
  nameEn: string;
  category: ImmunizationCategory;
  targetAgeLabelId: string;
  targetAgeLabelEn: string;
  /** Earliest recommended month to receive this dose/supplement */
  minRecommendedMonth: number;
  /** Latest month within the standard window before considered overdue / catch-up */
  maxRecommendedMonth: number;
  /** Short clinical benefit description */
  protectionId: string;
  protectionEn: string;
  /** Route or administration note */
  routeId: string;
  routeEn: string;
}

export type ImmunizationStatus = 'completed' | 'overdue' | 'due_now' | 'upcoming';

/**
 * Official Indonesian National Immunization Schedule (Kemenkes RI / Buku KIA)
 * plus routine Vitamin A supplementation (Feb/Aug) & preventive deworming.
 */
export const IMMUNIZATION_SCHEDULE: ImmunizationScheduleItem[] = [
  // --- IMUNISASI DASAR (0 - 9 BULAN) ---
  {
    code: 'HB0',
    nameId: 'Hepatitis B (HB-0)',
    nameEn: 'Hepatitis B (HB-0)',
    category: 'dasar',
    targetAgeLabelId: '0 bulan (<24 jam lahir)',
    targetAgeLabelEn: 'Birth (<24 hours)',
    minRecommendedMonth: 0,
    maxRecommendedMonth: 0,
    protectionId: 'Mencegah penularan Hepatitis B sejak lahir.',
    protectionEn: 'Prevents early Hepatitis B viral transmission at birth.',
    routeId: 'Suntikan intramuskular paha kanan',
    routeEn: 'Intramuscular injection (right thigh)',
  },
  {
    code: 'BCG',
    nameId: 'BCG',
    nameEn: 'BCG',
    category: 'dasar',
    targetAgeLabelId: '0–1 bulan',
    targetAgeLabelEn: '0–1 month',
    minRecommendedMonth: 0,
    maxRecommendedMonth: 1,
    protectionId: 'Melindungi dari Tuberkulosis (TB) berat dan meningitis TB.',
    protectionEn: 'Protects against severe Tuberculosis and TB meningitis.',
    routeId: 'Suntikan intrakutan lengan atas kanan',
    routeEn: 'Intradermal injection (right upper arm)',
  },
  {
    code: 'OPV1',
    nameId: 'Polio Tetes 1 (OPV-1)',
    nameEn: 'Oral Polio 1 (OPV-1)',
    category: 'dasar',
    targetAgeLabelId: '1 bulan',
    targetAgeLabelEn: '1 month',
    minRecommendedMonth: 0,
    maxRecommendedMonth: 1,
    protectionId: 'Mencegah penyakit Polio yang menyebabkan kelumpuhan.',
    protectionEn: 'Protects against paralytic poliomyelitis.',
    routeId: 'Tetes mulut (oral)',
    routeEn: 'Oral drops',
  },
  {
    code: 'DPT_HB_HIB_1',
    nameId: 'DPT-HB-Hib 1',
    nameEn: 'DPT-HB-Hib 1 (Pentavalent)',
    category: 'dasar',
    targetAgeLabelId: '2 bulan',
    targetAgeLabelEn: '2 months',
    minRecommendedMonth: 2,
    maxRecommendedMonth: 2,
    protectionId: 'Melindungi dari Difteri, Pertusis, Tetanus, Hepatitis B, dan Hib.',
    protectionEn: 'Protects against Diphtheria, Pertussis, Tetanus, Hepatitis B & Hib.',
    routeId: 'Suntikan intramuskular',
    routeEn: 'Intramuscular injection',
  },
  {
    code: 'OPV2',
    nameId: 'Polio Tetes 2 (OPV-2)',
    nameEn: 'Oral Polio 2 (OPV-2)',
    category: 'dasar',
    targetAgeLabelId: '2 bulan',
    targetAgeLabelEn: '2 months',
    minRecommendedMonth: 2,
    maxRecommendedMonth: 2,
    protectionId: 'Dosis ke-2 perlindungan Polio saluran cerna.',
    protectionEn: 'Second oral dose for mucosal Polio protection.',
    routeId: 'Tetes mulut (oral)',
    routeEn: 'Oral drops',
  },
  {
    code: 'PCV1',
    nameId: 'PCV 1 (Pneumokokus)',
    nameEn: 'PCV 1 (Pneumococcal)',
    category: 'dasar',
    targetAgeLabelId: '2 bulan',
    targetAgeLabelEn: '2 months',
    minRecommendedMonth: 2,
    maxRecommendedMonth: 2,
    protectionId: 'Mencegah radang paru (pneumonia) dan meningitis pneumokokus.',
    protectionEn: 'Prevents pneumococcal pneumonia and meningitis.',
    routeId: 'Suntikan intramuskular paha kiri',
    routeEn: 'Intramuscular injection (left thigh)',
  },
  {
    code: 'RV1',
    nameId: 'Rotavirus 1 (RV-1)',
    nameEn: 'Rotavirus 1 (RV-1)',
    category: 'dasar',
    targetAgeLabelId: '2 bulan',
    targetAgeLabelEn: '2 months',
    minRecommendedMonth: 2,
    maxRecommendedMonth: 2,
    protectionId: 'Mencegah diare berat akibat infeksi Rotavirus.',
    protectionEn: 'Prevents severe Rotavirus gastroenteritis.',
    routeId: 'Tetes mulut (oral)',
    routeEn: 'Oral drops',
  },
  {
    code: 'DPT_HB_HIB_2',
    nameId: 'DPT-HB-Hib 2',
    nameEn: 'DPT-HB-Hib 2 (Pentavalent)',
    category: 'dasar',
    targetAgeLabelId: '3 bulan',
    targetAgeLabelEn: '3 months',
    minRecommendedMonth: 3,
    maxRecommendedMonth: 3,
    protectionId: 'Dosis ke-2 perlindungan Difteri, Pertusis, Tetanus, Hep B & Hib.',
    protectionEn: 'Second dose for Diphtheria, Pertussis, Tetanus, Hep B & Hib.',
    routeId: 'Suntikan intramuskular',
    routeEn: 'Intramuscular injection',
  },
  {
    code: 'OPV3',
    nameId: 'Polio Tetes 3 (OPV-3)',
    nameEn: 'Oral Polio 3 (OPV-3)',
    category: 'dasar',
    targetAgeLabelId: '3 bulan',
    targetAgeLabelEn: '3 months',
    minRecommendedMonth: 3,
    maxRecommendedMonth: 3,
    protectionId: 'Dosis ke-3 perlindungan Polio oral.',
    protectionEn: 'Third oral Polio dose.',
    routeId: 'Tetes mulut (oral)',
    routeEn: 'Oral drops',
  },
  {
    code: 'PCV2',
    nameId: 'PCV 2 (Pneumokokus)',
    nameEn: 'PCV 2 (Pneumococcal)',
    category: 'dasar',
    targetAgeLabelId: '3 bulan',
    targetAgeLabelEn: '3 months',
    minRecommendedMonth: 3,
    maxRecommendedMonth: 3,
    protectionId: 'Dosis ke-2 perlindungan pneumonia pneumokokus.',
    protectionEn: 'Second Pneumococcal dose.',
    routeId: 'Suntikan intramuskular',
    routeEn: 'Intramuscular injection',
  },
  {
    code: 'RV2',
    nameId: 'Rotavirus 2 (RV-2)',
    nameEn: 'Rotavirus 2 (RV-2)',
    category: 'dasar',
    targetAgeLabelId: '3 bulan',
    targetAgeLabelEn: '3 months',
    minRecommendedMonth: 3,
    maxRecommendedMonth: 3,
    protectionId: 'Dosis ke-2 perlindungan diare berat Rotavirus.',
    protectionEn: 'Second Rotavirus oral dose.',
    routeId: 'Tetes mulut (oral)',
    routeEn: 'Oral drops',
  },
  {
    code: 'DPT_HB_HIB_3',
    nameId: 'DPT-HB-Hib 3',
    nameEn: 'DPT-HB-Hib 3 (Pentavalent)',
    category: 'dasar',
    targetAgeLabelId: '4 bulan',
    targetAgeLabelEn: '4 months',
    minRecommendedMonth: 4,
    maxRecommendedMonth: 4,
    protectionId: 'Melengkapi seri dasar Difteri, Pertusis, Tetanus, Hep B & Hib.',
    protectionEn: 'Completes primary Pentavalent series.',
    routeId: 'Suntikan intramuskular',
    routeEn: 'Intramuscular injection',
  },
  {
    code: 'OPV4',
    nameId: 'Polio Tetes 4 (OPV-4)',
    nameEn: 'Oral Polio 4 (OPV-4)',
    category: 'dasar',
    targetAgeLabelId: '4 bulan',
    targetAgeLabelEn: '4 months',
    minRecommendedMonth: 4,
    maxRecommendedMonth: 4,
    protectionId: 'Melengkapi seri dasar Polio tetes.',
    protectionEn: 'Completes primary oral Polio series.',
    routeId: 'Tetes mulut (oral)',
    routeEn: 'Oral drops',
  },
  {
    code: 'IPV1',
    nameId: 'Polio Suntik 1 (IPV-1)',
    nameEn: 'Inactivated Polio 1 (IPV-1)',
    category: 'dasar',
    targetAgeLabelId: '4 bulan',
    targetAgeLabelEn: '4 months',
    minRecommendedMonth: 4,
    maxRecommendedMonth: 5,
    protectionId: 'Perlindungan sistemik terhadap semua tipe virus Polio.',
    protectionEn: 'Systemic protection against all Polio serotypes.',
    routeId: 'Suntikan intramuskular',
    routeEn: 'Intramuscular injection',
  },
  {
    code: 'RV3',
    nameId: 'Rotavirus 3 (RV-3)',
    nameEn: 'Rotavirus 3 (RV-3)',
    category: 'dasar',
    targetAgeLabelId: '4 bulan',
    targetAgeLabelEn: '4 months',
    minRecommendedMonth: 4,
    maxRecommendedMonth: 5,
    protectionId: 'Melengkapi seri vaksin Rotavirus pentavalen.',
    protectionEn: 'Completes Rotavirus oral vaccine series.',
    routeId: 'Tetes mulut (oral)',
    routeEn: 'Oral drops',
  },
  {
    code: 'MR1',
    nameId: 'Campak-Rubela 1 (MR-1)',
    nameEn: 'Measles-Rubella 1 (MR-1)',
    category: 'dasar',
    targetAgeLabelId: '9 bulan',
    targetAgeLabelEn: '9 months',
    minRecommendedMonth: 9,
    maxRecommendedMonth: 10,
    protectionId: 'Melindungi dari Campak dan Rubela (campak Jerman).',
    protectionEn: 'Protects against Measles and Rubella.',
    routeId: 'Suntikan subkutan lengan kiri atas',
    routeEn: 'Subcutaneous injection (left upper arm)',
  },
  {
    code: 'IPV2',
    nameId: 'Polio Suntik 2 (IPV-2)',
    nameEn: 'Inactivated Polio 2 (IPV-2)',
    category: 'dasar',
    targetAgeLabelId: '9 bulan',
    targetAgeLabelEn: '9 months',
    minRecommendedMonth: 9,
    maxRecommendedMonth: 10,
    protectionId: 'Penguatan kekebalan sistemik Polio dosis ke-2.',
    protectionEn: 'Second inactivated Polio dose for optimal immunity.',
    routeId: 'Suntikan intramuskular',
    routeEn: 'Intramuscular injection',
  },

  // --- IMUNISASI LANJUTAN / BOOSTER (12 - 18 BULAN) ---
  {
    code: 'PCV3',
    nameId: 'PCV 3 (Booster Pneumokokus)',
    nameEn: 'PCV 3 (Pneumococcal Booster)',
    category: 'lanjutan',
    targetAgeLabelId: '12 bulan',
    targetAgeLabelEn: '12 months',
    minRecommendedMonth: 12,
    maxRecommendedMonth: 15,
    protectionId: 'Dosis penguat (booster) untuk perlindungan jangka panjang Pneumokokus.',
    protectionEn: 'Booster dose for long-term Pneumococcal immunity.',
    routeId: 'Suntikan intramuskular',
    routeEn: 'Intramuscular injection',
  },
  {
    code: 'DPT_HB_HIB_4',
    nameId: 'DPT-HB-Hib Lanjutan (Booster)',
    nameEn: 'DPT-HB-Hib Booster',
    category: 'lanjutan',
    targetAgeLabelId: '18 bulan',
    targetAgeLabelEn: '18 months',
    minRecommendedMonth: 18,
    maxRecommendedMonth: 23,
    protectionId: 'Booster penting menjaga kekebalan Difteri, Pertusis, Tetanus, Hep B & Hib.',
    protectionEn: 'Key toddler booster for Diphtheria, Pertussis, Tetanus, Hep B & Hib.',
    routeId: 'Suntikan intramuskular',
    routeEn: 'Intramuscular injection',
  },
  {
    code: 'MR2',
    nameId: 'Campak-Rubela Lanjutan (MR-2)',
    nameEn: 'Measles-Rubella Booster (MR-2)',
    category: 'lanjutan',
    targetAgeLabelId: '18 bulan',
    targetAgeLabelEn: '18 months',
    minRecommendedMonth: 18,
    maxRecommendedMonth: 23,
    protectionId: 'Dosis ke-2 memastikan proteksi jangka panjang Campak & Rubela.',
    protectionEn: 'Second dose ensuring durable Measles-Rubella protection.',
    routeId: 'Suntikan subkutan',
    routeEn: 'Subcutaneous injection',
  },

  // --- VITAMIN A & OBAT CACING (PROGRAM POSYANDU / KEMENKES) ---
  {
    code: 'VIT_A_BLUE',
    nameId: 'Vitamin A Kapsul Biru (100.000 IU)',
    nameEn: 'Vitamin A Blue Capsule (100,000 IU)',
    category: 'vitamin_obat',
    targetAgeLabelId: '6–11 bulan (Feb / Agt)',
    targetAgeLabelEn: '6–11 months (Feb / Aug)',
    minRecommendedMonth: 6,
    maxRecommendedMonth: 11,
    protectionId: 'Menjaga kesehatan mata, daya tahan tubuh, dan pertumbuhan bayi.',
    protectionEn: 'Supports vision, immune health, and infant growth.',
    routeId: 'Tetes kapsul lunak (Posyandu / Puskesmas)',
    routeEn: 'Oral soft-capsule drops (Posyandu / Puskesmas)',
  },
  {
    code: 'VIT_A_RED_1',
    nameId: 'Vitamin A Kapsul Merah Thn ke-2 (200.000 IU)',
    nameEn: 'Vitamin A Red Capsule Yr 2 (200,000 IU)',
    category: 'vitamin_obat',
    targetAgeLabelId: '12–23 bulan (Feb & Agt)',
    targetAgeLabelEn: '12–23 months (Feb & Aug)',
    minRecommendedMonth: 12,
    maxRecommendedMonth: 23,
    protectionId: 'Suplementasi rutin 2× setahun untuk imunitas & cegah infeksi berat.',
    protectionEn: 'Biannual supplementation for immunity and infection prevention.',
    routeId: 'Tetes kapsul lunak (Februari & Agustus)',
    routeEn: 'Oral soft-capsule drops (Feb & Aug)',
  },
  {
    code: 'DEWORM_12',
    nameId: 'Obat Cacing Usia 1–2 Thn (Albendazole 200 mg)',
    nameEn: 'Deworming 1–2 Yr (Albendazole 200 mg)',
    category: 'vitamin_obat',
    targetAgeLabelId: '12–23 bulan',
    targetAgeLabelEn: '12–23 months',
    minRecommendedMonth: 12,
    maxRecommendedMonth: 23,
    protectionId: 'Mencegah kecacingan yang mengganggu penyerapan gizi dan memicu anemia.',
    protectionEn: 'Prevents soil-transmitted helminthiasis that impairs nutrition.',
    routeId: 'Oral (setengah tablet 400 mg / sesuai anjuran Nakes)',
    routeEn: 'Oral (half 400 mg tablet / per clinician guidance)',
  },
  {
    code: 'VIT_A_RED_2',
    nameId: 'Vitamin A Kapsul Merah Thn ke-3 (200.000 IU)',
    nameEn: 'Vitamin A Red Capsule Yr 3 (200,000 IU)',
    category: 'vitamin_obat',
    targetAgeLabelId: '24–35 bulan (Feb & Agt)',
    targetAgeLabelEn: '24–35 months (Feb & Aug)',
    minRecommendedMonth: 24,
    maxRecommendedMonth: 35,
    protectionId: 'Suplementasi rutin 2× setahun di Posyandu/Puskesmas.',
    protectionEn: 'Biannual Vitamin A supplementation at Posyandu/Puskesmas.',
    routeId: 'Tetes kapsul lunak (Februari & Agustus)',
    routeEn: 'Oral soft-capsule drops (Feb & Aug)',
  },
  {
    code: 'DEWORM_24',
    nameId: 'Obat Cacing Usia 2–3 Thn (Albendazole 400 mg)',
    nameEn: 'Deworming 2–3 Yr (Albendazole 400 mg)',
    category: 'vitamin_obat',
    targetAgeLabelId: '24–35 bulan',
    targetAgeLabelEn: '24–35 months',
    minRecommendedMonth: 24,
    maxRecommendedMonth: 35,
    protectionId: 'Pencegahan kecacingan rutin 1–2× setahun untuk dukung berat badan optimal.',
    protectionEn: 'Routine preventive deworming supporting healthy weight gain.',
    routeId: 'Oral (1 tablet kunyah 400 mg)',
    routeEn: 'Oral (one 400 mg chewable tablet)',
  },
  {
    code: 'VIT_A_RED_3',
    nameId: 'Vitamin A Kapsul Merah Thn ke-4 (200.000 IU)',
    nameEn: 'Vitamin A Red Capsule Yr 4 (200,000 IU)',
    category: 'vitamin_obat',
    targetAgeLabelId: '36–47 bulan (Feb & Agt)',
    targetAgeLabelEn: '36–47 months (Feb & Aug)',
    minRecommendedMonth: 36,
    maxRecommendedMonth: 47,
    protectionId: 'Suplementasi rutin Vitamin A untuk anak prasekolah.',
    protectionEn: 'Routine Vitamin A supplementation for preschoolers.',
    routeId: 'Tetes kapsul lunak (Februari & Agustus)',
    routeEn: 'Oral soft-capsule drops (Feb & Aug)',
  },
  {
    code: 'DEWORM_36',
    nameId: 'Obat Cacing Usia 3–4 Thn (Albendazole 400 mg)',
    nameEn: 'Deworming 3–4 Yr (Albendazole 400 mg)',
    category: 'vitamin_obat',
    targetAgeLabelId: '36–47 bulan',
    targetAgeLabelEn: '36–47 months',
    minRecommendedMonth: 36,
    maxRecommendedMonth: 47,
    protectionId: 'Pencegahan kecacingan rutin tahunan anak usia prasekolah.',
    protectionEn: 'Annual preventive deworming for preschool-aged children.',
    routeId: 'Oral (1 tablet kunyah 400 mg)',
    routeEn: 'Oral (one 400 mg chewable tablet)',
  },
  {
    code: 'VIT_A_RED_4',
    nameId: 'Vitamin A Kapsul Merah Thn ke-5 (200.000 IU)',
    nameEn: 'Vitamin A Red Capsule Yr 5 (200,000 IU)',
    category: 'vitamin_obat',
    targetAgeLabelId: '48–59 bulan (Feb & Agt)',
    targetAgeLabelEn: '48–59 months (Feb & Aug)',
    minRecommendedMonth: 48,
    maxRecommendedMonth: 59,
    protectionId: 'Melengkapi program suplementasi Vitamin A balita hingga usia 5 tahun.',
    protectionEn: 'Completes under-five Vitamin A supplementation program.',
    routeId: 'Tetes kapsul lunak (Februari & Agustus)',
    routeEn: 'Oral soft-capsule drops (Feb & Aug)',
  },
  {
    code: 'DEWORM_48',
    nameId: 'Obat Cacing Usia 4–5 Thn (Albendazole 400 mg)',
    nameEn: 'Deworming 4–5 Yr (Albendazole 400 mg)',
    category: 'vitamin_obat',
    targetAgeLabelId: '48–59 bulan',
    targetAgeLabelEn: '48–59 months',
    minRecommendedMonth: 48,
    maxRecommendedMonth: 59,
    protectionId: 'Pencegahan kecacingan rutin menjelang usia sekolah.',
    protectionEn: 'Routine preventive deworming before school entry.',
    routeId: 'Oral (1 tablet kunyah 400 mg)',
    routeEn: 'Oral (one 400 mg chewable tablet)',
  },
];

export function evaluateImmunizationStatus(
  item: ImmunizationScheduleItem,
  childAgeMonths: number,
  record?: ImmunizationRecord | null,
): ImmunizationStatus {
  if (record && record.administeredDate) {
    return 'completed';
  }
  const age = Math.max(0, Math.floor(childAgeMonths));
  if (age > item.maxRecommendedMonth) {
    return 'overdue';
  }
  if (age >= item.minRecommendedMonth) {
    return 'due_now';
  }
  return 'upcoming';
}

export interface ImmunizationSummary {
  total: number;
  completed: number;
  dueNow: number;
  overdue: number;
  upcoming: number;
  eligibleTotal: number;
  eligibleCompleted: number;
  completionPct: number;
}

export function summarizeImmunizationProgress(
  childAgeMonths: number,
  recordsByCode: Map<string, ImmunizationRecord>,
  items: ImmunizationScheduleItem[] = IMMUNIZATION_SCHEDULE,
): ImmunizationSummary {
  let completed = 0;
  let dueNow = 0;
  let overdue = 0;
  let upcoming = 0;
  let eligibleTotal = 0;
  let eligibleCompleted = 0;

  for (const item of items) {
    const rec = recordsByCode.get(item.code) ?? null;
    const status = evaluateImmunizationStatus(item, childAgeMonths, rec);
    if (status === 'completed') completed += 1;
    else if (status === 'due_now') dueNow += 1;
    else if (status === 'overdue') overdue += 1;
    else upcoming += 1;

    if (item.minRecommendedMonth <= Math.max(0, childAgeMonths) || status === 'completed') {
      eligibleTotal += 1;
      if (status === 'completed') eligibleCompleted += 1;
    }
  }

  const completionPct =
    eligibleTotal > 0 ? Math.round((eligibleCompleted / eligibleTotal) * 100) : 0;

  return {
    total: items.length,
    completed,
    dueNow,
    overdue,
    upcoming,
    eligibleTotal,
    eligibleCompleted,
    completionPct,
  };
}
