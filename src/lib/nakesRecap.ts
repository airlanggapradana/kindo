import dayjs from 'dayjs';
import 'dayjs/locale/id';
import { computeChildAgeInMonths, formatChildAgeLabel } from './childAge';
import { assessChildAnthropometry, isEstimatedGrowthRecord } from './whoGrowth';
import {
  IMMUNIZATION_SCHEDULE,
  evaluateImmunizationStatus,
  summarizeImmunizationProgress,
} from '../data/immunizationSchedule';
import { QUESTIONS_DATA } from '../data/questions';
import type {
  AgeCategory,
  ChildProfile,
  ImmunizationRecord,
  QuestionnaireResult,
  UserProfile,
} from '../types';

export interface RecapChildInput extends ChildProfile {
  history: QuestionnaireResult[];
  immunizations: ImmunizationRecord[];
  soapNotesCount: number;
}

export interface RecapParentInput extends UserProfile {
  children: RecapChildInput[];
}

export type RecapKpspKey = 'penyimpangan' | 'meragukan' | 'sesuai' | 'unscreened';

export type RecapFilterKey =
  | 'all'
  | 'penyimpangan'
  | 'meragukan'
  | 'sesuai'
  | 'unscreened'
  | 'nutrition_risk'
  | 'imm_overdue';

export interface NakesRecapRow {
  rowKey: string;
  parent: RecapParentInput;
  child: RecapChildInput;
  parentUid: string;
  parentName: string;
  parentEmail: string;
  province: string;
  regency: string;
  district: string;
  village: string;
  locationLabel: string;
  unreadMessages: number;
  childId: string;
  childName: string;
  gender: 'Laki-laki' | 'Perempuan';
  birthDate: string;
  ageMonths: number;
  ageLabelId: string;
  ageLabelEn: string;
  weightKg: number;
  heightCm: number;
  headCircumferenceCm: number | null;
  birthWeightKg: number | null;
  birthHeightCm: number | null;
  gestationalAgeWeeks: number | null;
  isPremature: boolean;
  growthRecordCount: number;
  wfaLabel: string;
  wfaZScore: number | null;
  wfaTone: string;
  lhfaLabel: string;
  lhfaZScore: number | null;
  lhfaTone: string;
  wflhLabel: string;
  wflhZScore: number | null;
  hcfaLabel: string;
  hcfaZScore: number | null;
  bmifaLabel: string;
  bmifaZScore: number | null;
  hasNutritionRisk: boolean;
  kpspKey: RecapKpspKey;
  kpspStatusLabelId: string;
  kpspStatusLabelEn: string;
  latestKpspScore: number | null;
  latestKpspDate: string;
  latestKpspDateIso: string;
  latestKpspAgeCategory: string;
  latestKpspUnmetCount: number;
  screeningCount: number;
  immEligibleCompleted: number;
  immEligibleTotal: number;
  immTotalCompleted: number;
  immOverdueCount: number;
  immDueNowCount: number;
  immOverdueNames: string[];
  immDueNowNames: string[];
  soapNotesCount: number;
  lastMonitoredDateIso: string;
  lastMonitoredLabelId: string;
  lastMonitoredLabelEn: string;
}

export interface NakesRecapSummary {
  totalParents: number;
  parentsWithChildren: number;
  parentsWithoutChildren: number;
  totalChildren: number;
  totalScreenings: number;
  totalGrowthRecords: number;
  totalSoapNotes: number;
  totalUnreadMessages: number;
  kpspPenyimpangan: number;
  kpspMeragukan: number;
  kpspSesuai: number;
  kpspUnscreened: number;
  nutritionRiskCount: number;
  stuntingRiskCount: number;
  underweightRiskCount: number;
  immCompleteForAgeCount: number;
  immOverdueChildrenCount: number;
  immDueNowChildrenCount: number;
  prematureCount: number;
  maleCount: number;
  femaleCount: number;
}

export interface NakesRecapDataset {
  rows: NakesRecapRow[];
  summary: NakesRecapSummary;
  generatedAtIso: string;
}

function formatAgeCategory(ageCategory?: string): string {
  if (!ageCategory) return '-';
  const match = String(ageCategory).match(/\d+/);
  return match ? `${match[0]} bln` : String(ageCategory).replace(/_/g, ' ');
}

function countUnmetItems(result: QuestionnaireResult | null): number {
  if (!result) return 0;
  const qs = QUESTIONS_DATA[result.ageCategory as AgeCategory] ?? [];
  if (qs.length > 0 && result.answers && qs.some((q) => q.id in result.answers)) {
    return qs.reduce((acc, q) => acc + (Number(result.answers[q.id] ?? 0) > 0 ? 0 : 1), 0);
  }
  return Math.max(0, 10 - (Number.isFinite(result.totalScore) ? result.totalScore : 0));
}

function pickLastMonitored(child: RecapChildInput): { iso: string; id: string; en: string } {
  const candidates: number[] = [];
  const latestScreening = child.history?.[0]?.createdAt;
  if (latestScreening) {
    const ts = dayjs(latestScreening).valueOf();
    if (!Number.isNaN(ts)) candidates.push(ts);
  }
  for (const g of child.growthHistory ?? []) {
    if (isEstimatedGrowthRecord(g)) continue;
    if (g.date) {
      const ts = dayjs(g.date).valueOf();
      if (!Number.isNaN(ts)) candidates.push(ts);
    }
  }
  if (!candidates.length) {
    return { iso: '', id: 'Belum ada data', en: 'No data yet' };
  }
  const latest = dayjs(Math.max(...candidates));
  return {
    iso: latest.toISOString(),
    id: latest.locale('id').format('DD MMM YYYY'),
    en: latest.locale('en').format('DD MMM YYYY'),
  };
}

export function buildNakesRecapDataset(
  parents: RecapParentInput[],
  unreadCountsBySender: Record<string, number> = {},
  now: Date = new Date(),
): NakesRecapDataset {
  const rows: NakesRecapRow[] = [];
  let parentsWithChildren = 0;
  let totalScreenings = 0;
  let totalGrowthRecords = 0;
  let totalSoapNotes = 0;
  let totalUnreadMessages = 0;
  let kpspPenyimpangan = 0;
  let kpspMeragukan = 0;
  let kpspSesuai = 0;
  let kpspUnscreened = 0;
  let nutritionRiskCount = 0;
  let stuntingRiskCount = 0;
  let underweightRiskCount = 0;
  let immCompleteForAgeCount = 0;
  let immOverdueChildrenCount = 0;
  let immDueNowChildrenCount = 0;
  let prematureCount = 0;
  let maleCount = 0;
  let femaleCount = 0;

  for (const parent of parents) {
    const unread = unreadCountsBySender[parent.uid] || 0;
    totalUnreadMessages += unread;

    if (parent.children.length > 0) {
      parentsWithChildren += 1;
    }

    const parentName = parent.name?.trim() || parent.email.split('@')[0];
    const locationParts = [parent.district, parent.regency || parent.province].filter(Boolean);
    const locationLabel = locationParts.join(', ') || '-';

    for (const child of parent.children) {
      const ageMonths = computeChildAgeInMonths(child, now);
      const gender: 'Laki-laki' | 'Perempuan' =
        child.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki';
      if (gender === 'Perempuan') femaleCount += 1;
      else maleCount += 1;

      const weightKg = Number(child.weightKg ?? 0);
      const heightCm = Number(child.heightCm ?? 0);
      const headCircumferenceCm =
        child.headCircumferenceCm != null && child.headCircumferenceCm > 0
          ? Number(child.headCircumferenceCm)
          : null;
      const gestationalAgeWeeks =
        child.gestationalAgeWeeks != null ? Number(child.gestationalAgeWeeks) : null;
      const isPremature = gestationalAgeWeeks != null && gestationalAgeWeeks < 37;
      if (isPremature) prematureCount += 1;

      const realGrowth = (child.growthHistory ?? []).filter((g) => !isEstimatedGrowthRecord(g));
      const growthRecordCount = realGrowth.length;
      totalGrowthRecords += growthRecordCount;

      const anthro = assessChildAnthropometry({
        month: ageMonths,
        gender,
        weightKg,
        heightCm,
        headCircumferenceCm: headCircumferenceCm ?? undefined,
      });

      const isRiskTone = (tone?: string) => tone === 'warning' || tone === 'danger';
      const hasNutritionRisk =
        isRiskTone(anthro.wfa?.tone) ||
        isRiskTone(anthro.lhfa?.tone) ||
        isRiskTone(anthro.wflh?.tone) ||
        isRiskTone(anthro.hcfa?.tone) ||
        isRiskTone(anthro.bmifa?.tone);
      if (hasNutritionRisk) nutritionRiskCount += 1;
      if (isRiskTone(anthro.lhfa?.tone)) stuntingRiskCount += 1;
      if (isRiskTone(anthro.wfa?.tone)) underweightRiskCount += 1;

      const screenings = child.history ?? [];
      totalScreenings += screenings.length;
      const latest = screenings[0] ?? null;

      let kpspKey: RecapKpspKey = 'unscreened';
      let kpspStatusLabelId = 'Belum Skrining';
      let kpspStatusLabelEn = 'Not Screened';
      if (latest) {
        if (latest.totalScore < 7) {
          kpspKey = 'penyimpangan';
          kpspStatusLabelId = 'Penyimpangan';
          kpspStatusLabelEn = 'Deviation';
          kpspPenyimpangan += 1;
        } else if (latest.totalScore < 9) {
          kpspKey = 'meragukan';
          kpspStatusLabelId = 'Meragukan';
          kpspStatusLabelEn = 'Doubtful';
          kpspMeragukan += 1;
        } else {
          kpspKey = 'sesuai';
          kpspStatusLabelId = 'Sesuai Usia';
          kpspStatusLabelEn = 'Appropriate';
          kpspSesuai += 1;
        }
      } else {
        kpspUnscreened += 1;
      }

      const immByCode = new Map<string, ImmunizationRecord>();
      for (const rec of child.immunizations ?? []) {
        if (rec.vaccineCode) immByCode.set(rec.vaccineCode, rec);
      }
      const immSummary = summarizeImmunizationProgress(ageMonths, immByCode);
      const immOverdueNames: string[] = [];
      const immDueNowNames: string[] = [];
      for (const item of IMMUNIZATION_SCHEDULE) {
        const status = evaluateImmunizationStatus(item, ageMonths, immByCode.get(item.code) ?? null);
        if (status === 'overdue') immOverdueNames.push(item.nameId);
        else if (status === 'due_now') immDueNowNames.push(item.nameId);
      }
      if (immSummary.overdue > 0) immOverdueChildrenCount += 1;
      if (immSummary.dueNow > 0) immDueNowChildrenCount += 1;
      if (immSummary.overdue === 0 && immSummary.dueNow === 0) immCompleteForAgeCount += 1;

      const soapCount = Number(child.soapNotesCount ?? 0);
      totalSoapNotes += soapCount;

      const lastMon = pickLastMonitored(child);

      rows.push({
        rowKey: `${parent.uid}::${child.id || child.name}`,
        parent,
        child,
        parentUid: parent.uid,
        parentName,
        parentEmail: parent.email,
        province: parent.province || '',
        regency: parent.regency || '',
        district: parent.district || '',
        village: parent.village || '',
        locationLabel,
        unreadMessages: unread,
        childId: child.id || '',
        childName: child.name,
        gender,
        birthDate: child.birthDate || '',
        ageMonths,
        ageLabelId: formatChildAgeLabel(ageMonths, false),
        ageLabelEn: formatChildAgeLabel(ageMonths, true),
        weightKg,
        heightCm,
        headCircumferenceCm,
        birthWeightKg: child.birthWeightKg != null ? Number(child.birthWeightKg) : null,
        birthHeightCm: child.birthHeightCm != null ? Number(child.birthHeightCm) : null,
        gestationalAgeWeeks,
        isPremature,
        growthRecordCount,
        wfaLabel: anthro.wfa?.labelId || '-',
        wfaZScore: anthro.wfa?.zScore ?? null,
        wfaTone: anthro.wfa?.tone || 'normal',
        lhfaLabel: anthro.lhfa?.labelId || '-',
        lhfaZScore: anthro.lhfa?.zScore ?? null,
        lhfaTone: anthro.lhfa?.tone || 'normal',
        wflhLabel: anthro.wflh?.labelId || '-',
        wflhZScore: anthro.wflh?.zScore ?? null,
        hcfaLabel: anthro.hcfa?.labelId || '-',
        hcfaZScore: anthro.hcfa?.zScore ?? null,
        bmifaLabel: anthro.bmifa?.labelId || '-',
        bmifaZScore: anthro.bmifa?.zScore ?? null,
        hasNutritionRisk,
        kpspKey,
        kpspStatusLabelId,
        kpspStatusLabelEn,
        latestKpspScore: latest ? latest.totalScore : null,
        latestKpspDate: latest ? dayjs(latest.createdAt).locale('id').format('DD MMM YYYY') : '-',
        latestKpspDateIso: latest?.createdAt || '',
        latestKpspAgeCategory: latest ? formatAgeCategory(latest.ageCategory) : '-',
        latestKpspUnmetCount: countUnmetItems(latest),
        screeningCount: screenings.length,
        immEligibleCompleted: immSummary.eligibleCompleted,
        immEligibleTotal: immSummary.eligibleTotal,
        immTotalCompleted: immSummary.completed,
        immOverdueCount: immSummary.overdue,
        immDueNowCount: immSummary.dueNow,
        immOverdueNames,
        immDueNowNames,
        soapNotesCount: soapCount,
        lastMonitoredDateIso: lastMon.iso,
        lastMonitoredLabelId: lastMon.id,
        lastMonitoredLabelEn: lastMon.en,
      });
    }
  }

  // Sort by clinical priority: lowest KPSP score first, then nutrition risk, then overdue immunization
  rows.sort((a, b) => {
    const sa = a.latestKpspScore ?? 11;
    const sb = b.latestKpspScore ?? 11;
    if (sa !== sb) return sa - sb;
    if (a.hasNutritionRisk !== b.hasNutritionRisk) return a.hasNutritionRisk ? -1 : 1;
    if (a.immOverdueCount !== b.immOverdueCount) return b.immOverdueCount - a.immOverdueCount;
    return a.childName.localeCompare(b.childName, 'id');
  });

  return {
    rows,
    summary: {
      totalParents: parents.length,
      parentsWithChildren,
      parentsWithoutChildren: parents.length - parentsWithChildren,
      totalChildren: rows.length,
      totalScreenings,
      totalGrowthRecords,
      totalSoapNotes,
      totalUnreadMessages,
      kpspPenyimpangan,
      kpspMeragukan,
      kpspSesuai,
      kpspUnscreened,
      nutritionRiskCount,
      stuntingRiskCount,
      underweightRiskCount,
      immCompleteForAgeCount,
      immOverdueChildrenCount,
      immDueNowChildrenCount,
      prematureCount,
      maleCount,
      femaleCount,
    },
    generatedAtIso: now.toISOString(),
  };
}

export function filterRecapRows(
  rows: NakesRecapRow[],
  filter: RecapFilterKey,
  searchTerm: string,
): NakesRecapRow[] {
  const q = searchTerm.trim().toLowerCase();
  return rows.filter((row) => {
    if (filter === 'penyimpangan' && row.kpspKey !== 'penyimpangan') return false;
    if (filter === 'meragukan' && row.kpspKey !== 'meragukan') return false;
    if (filter === 'sesuai' && row.kpspKey !== 'sesuai') return false;
    if (filter === 'unscreened' && row.kpspKey !== 'unscreened') return false;
    if (filter === 'nutrition_risk' && !row.hasNutritionRisk) return false;
    if (filter === 'imm_overdue' && row.immOverdueCount === 0) return false;

    if (!q) return true;
    return (
      row.childName.toLowerCase().includes(q) ||
      row.parentName.toLowerCase().includes(q) ||
      row.parentEmail.toLowerCase().includes(q) ||
      row.locationLabel.toLowerCase().includes(q) ||
      row.kpspStatusLabelId.toLowerCase().includes(q) ||
      row.wfaLabel.toLowerCase().includes(q) ||
      row.lhfaLabel.toLowerCase().includes(q)
    );
  });
}

// ── Export Helpers (CSV, Excel, PDF) ──────────────────────────────────────────

export const RECAP_EXPORT_HEADERS = [
  'No',
  'Nama Orang Tua',
  'Email Orang Tua',
  'Wilayah',
  'Nama Anak',
  'Jenis Kelamin',
  'Tgl Lahir',
  'Usia (bln)',
  'Prematur',
  'BB (kg)',
  'TB (cm)',
  'LK (cm)',
  'Status BB/U',
  'Z-Score BB/U',
  'Status TB/U',
  'Z-Score TB/U',
  'Status BB/TB',
  'Status LK/U',
  'Skor KPSP Terakhir',
  'Status KPSP',
  'Tgl KPSP Terakhir',
  'Formulir KPSP',
  'Butir Tidak',
  'Total Riwayat KPSP',
  'Imunisasi Sesuai Usia',
  'Imunisasi Terlambat',
  'Daftar Vaksin Terlambat',
  'Catatan SOAP',
  'Pesan Belum Dibaca',
  'Riwayat Ukur Nyata',
  'Pemantauan Terakhir',
];

function fmtZ(z: number | null): string {
  if (z == null || !Number.isFinite(z)) return '-';
  return `${z > 0 ? '+' : ''}${z.toFixed(2)}`;
}

export function buildRecapExportMatrix(rows: NakesRecapRow[]): Array<Array<string | number>> {
  return rows.map((row, idx) => [
    idx + 1,
    row.parentName,
    row.parentEmail,
    row.locationLabel,
    row.childName,
    row.gender,
    row.birthDate || '-',
    row.ageMonths,
    row.isPremature ? `Ya (${row.gestationalAgeWeeks} mgg)` : 'Tidak',
    row.weightKg,
    row.heightCm,
    row.headCircumferenceCm ?? '-',
    row.wfaLabel,
    fmtZ(row.wfaZScore),
    row.lhfaLabel,
    fmtZ(row.lhfaZScore),
    row.wflhLabel,
    row.hcfaLabel,
    row.latestKpspScore != null ? `${row.latestKpspScore}/10` : '-',
    row.kpspStatusLabelId,
    row.latestKpspDate,
    row.latestKpspAgeCategory,
    row.latestKpspScore != null ? row.latestKpspUnmetCount : '-',
    row.screeningCount,
    `${row.immEligibleCompleted}/${row.immEligibleTotal}`,
    row.immOverdueCount,
    row.immOverdueNames.join('; ') || '-',
    row.soapNotesCount,
    row.unreadMessages,
    row.growthRecordCount,
    row.lastMonitoredLabelId,
  ]);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  let str = value == null ? '' : String(value);
  // Mitigate spreadsheet formula injection when opening untrusted user names/notes
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildRecapCsvContent(rows: NakesRecapRow[]): string {
  const matrix = buildRecapExportMatrix(rows);
  const lines = [
    RECAP_EXPORT_HEADERS.map(escapeCsvCell).join(','),
    ...matrix.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  // Defer cleanup so Chromium/Edge/Safari finish reading the Blob stream before revocation
  window.setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 15_000);
}

type WorkbookConstructor = new () => import('exceljs').Workbook;
type JsPdfConstructor = typeof import('jspdf').jsPDF;

function resolveExcelJsWorkbook(mod: unknown): WorkbookConstructor | null {
  const m = mod as Record<string, any> | null | undefined;
  const candidate =
    m?.Workbook ||
    m?.default?.Workbook ||
    m?.default?.default?.Workbook ||
    (typeof globalThis !== 'undefined' ? (globalThis as Record<string, any>).ExcelJS?.Workbook : undefined);
  return typeof candidate === 'function' ? (candidate as WorkbookConstructor) : null;
}

function resolveJsPdfCtor(mod: unknown): JsPdfConstructor | null {
  const m = mod as Record<string, any> | null | undefined;
  const candidate =
    m?.jsPDF ||
    (typeof m?.default === 'function' ? m.default : m?.default?.jsPDF) ||
    (typeof m?.default?.default === 'function' ? m.default.default : m?.default?.default?.jsPDF);
  return typeof candidate === 'function' ? (candidate as JsPdfConstructor) : null;
}

function pdfSafeText(value: unknown): string {
  return String(value ?? '-')
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/\u2022/g, '|')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\r\n\t]+/g, ' ')
    .trim() || '-';
}

export function downloadRecapCsv(rows: NakesRecapRow[], filenamePrefix = 'rekap-pasien-kindo'): void {
  const csv = buildRecapCsvContent(rows);
  const stamp = dayjs().format('YYYY-MM-DD');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `${filenamePrefix}-${stamp}.csv`);
}

export async function downloadRecapExcel(
  dataset: NakesRecapDataset,
  rows: NakesRecapRow[],
  nakesProfile: UserProfile,
): Promise<void> {
  const excelMod = await import('exceljs');
  const WorkbookCtor = resolveExcelJsWorkbook(excelMod);
  if (!WorkbookCtor) {
    throw new Error('Modul ExcelJS tidak dapat dimuat.');
  }
  const workbook = new WorkbookCtor();
  workbook.creator = 'KINDO';
  workbook.created = new Date();

  // Sheet 1: Ringkasan KPI
  const kpiSheet = workbook.addWorksheet('Ringkasan KPI');
  kpiSheet.columns = [
    { header: 'Indikator', key: 'label', width: 38 },
    { header: 'Nilai', key: 'value', width: 22 },
  ];
  const headerFill = {
    type: 'pattern' as const,
    pattern: 'solid' as const,
    fgColor: { argb: 'FF0F766E' },
  };
  const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };

  kpiSheet.getRow(1).eachCell((cell) => {
    cell.fill = headerFill;
    cell.font = headerFont;
  });

  const s = dataset.summary;
  const kpiRows: Array<[string, string | number]> = [
    ['Tenaga Kesehatan', nakesProfile.name || nakesProfile.email || '-'],
    ['Nomor SIP', nakesProfile.sip || '-'],
    ['Wilayah Layanan', nakesProfile.regency || nakesProfile.province || '-'],
    ['Tanggal Rekapan', dayjs(dataset.generatedAtIso).locale('id').format('DD MMMM YYYY HH:mm')],
    ['Total Keluarga / Orang Tua Dampingan', s.totalParents],
    ['Total Profil Anak', s.totalChildren],
    ['Anak Laki-laki / Perempuan', `${s.maleCount} / ${s.femaleCount}`],
    ['KPSP Penyimpangan (< 7)', s.kpspPenyimpangan],
    ['KPSP Meragukan (7-8)', s.kpspMeragukan],
    ['KPSP Sesuai Usia (9-10)', s.kpspSesuai],
    ['Belum Skrining KPSP', s.kpspUnscreened],
    ['Anak dengan Risiko Gizi WHO', s.nutritionRiskCount],
    ['Risiko Perawakan Pendek (TB/U)', s.stuntingRiskCount],
    ['Risiko Berat Kurang/Lebih (BB/U)', s.underweightRiskCount],
    ['Anak Imunisasi Lengkap Sesuai Usia', s.immCompleteForAgeCount],
    ['Anak dengan Imunisasi Terlambat', s.immOverdueChildrenCount],
    ['Anak dengan Imunisasi Jatuh Tempo', s.immDueNowChildrenCount],
    ['Total Riwayat Skrining KPSP', s.totalScreenings],
    ['Total Catatan Pengukuran Nyata', s.totalGrowthRecords],
    ['Total Catatan Klinis SOAP', s.totalSoapNotes],
    ['Pesan Masuk Belum Dibaca', s.totalUnreadMessages],
  ];
  kpiRows.forEach(([label, value]) => kpiSheet.addRow({ label, value }));

  // Sheet 2: Rekap Semua Pasien
  const dataSheet = workbook.addWorksheet('Rekap Semua Pasien', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  dataSheet.addRow(RECAP_EXPORT_HEADERS);
  dataSheet.getRow(1).eachCell((cell) => {
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  dataSheet.getRow(1).height = 28;

  const matrix = buildRecapExportMatrix(rows);
  matrix.forEach((row) => dataSheet.addRow(row));

  // Auto-size columns reasonably
  RECAP_EXPORT_HEADERS.forEach((header, idx) => {
    const col = dataSheet.getColumn(idx + 1);
    col.width = Math.min(34, Math.max(12, header.length + 4));
  });

  const rawBuffer: unknown = await workbook.xlsx.writeBuffer();
  const payload =
    rawBuffer instanceof ArrayBuffer
      ? new Uint8Array(rawBuffer)
      : ArrayBuffer.isView(rawBuffer)
        ? new Uint8Array(rawBuffer.buffer as ArrayBuffer, rawBuffer.byteOffset, rawBuffer.byteLength)
        : new Uint8Array(rawBuffer as ArrayBuffer);
  const blob = new Blob([payload], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `rekap-pasien-kindo-${dayjs().format('YYYY-MM-DD')}.xlsx`);
}

export async function downloadRecapPdf(
  dataset: NakesRecapDataset,
  rows: NakesRecapRow[],
  nakesProfile: UserProfile,
): Promise<void> {
  const jspdfMod = await import('jspdf');
  const JsPdfCtor = resolveJsPdfCtor(jspdfMod);
  if (!JsPdfCtor) {
    throw new Error('Modul jsPDF tidak dapat dimuat.');
  }
  const pdf = new JsPdfCtor({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 32;
  const contentW = pageW - margin * 2;
  const s = dataset.summary;

  // Header Banner
  pdf.setFillColor(15, 118, 110);
  pdf.rect(0, 0, pageW, 64, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(16);
  pdf.text(pdfSafeText('Rekapan Data Pasien Dampingan - KINDO'), margin, 30);
  pdf.setFontSize(9.5);
  const metaText = pdfSafeText(
    `Nakes: ${nakesProfile.name || nakesProfile.email || '-'}  |  SIP: ${nakesProfile.sip || '-'}  |  Wilayah: ${nakesProfile.regency || nakesProfile.province || '-'}  |  Dicetak: ${dayjs(dataset.generatedAtIso).locale('id').format('DD MMM YYYY HH:mm')}`,
  );
  pdf.text(pdf.splitTextToSize(metaText, contentW)[0] || metaText, margin, 48);

  // KPI strip (wrapped so it never clips on A4 landscape)
  let y = 84;
  pdf.setTextColor(15, 23, 42);
  pdf.setFontSize(9);
  const kpiSummary = pdfSafeText(
    [
      `Keluarga: ${s.totalParents}`,
      `Anak: ${s.totalChildren}`,
      `Penyimpangan (<7): ${s.kpspPenyimpangan}`,
      `Meragukan (7-8): ${s.kpspMeragukan}`,
      `Sesuai (9-10): ${s.kpspSesuai}`,
      `Belum Skrining: ${s.kpspUnscreened}`,
      `Risiko Gizi WHO: ${s.nutritionRiskCount}`,
      `Imunisasi Terlambat: ${s.immOverdueChildrenCount}`,
      `SOAP: ${s.totalSoapNotes}`,
    ].join('  |  '),
  );
  const kpiLines = pdf.splitTextToSize(kpiSummary, contentW) as string[];
  pdf.text(kpiLines, margin, y);
  y += kpiLines.length * 13 + 8;

  // Table columns (landscape A4 ~ 778pt usable width)
  const cols: Array<{ label: string; width: number }> = [
    { label: 'No', width: 24 },
    { label: 'Anak', width: 100 },
    { label: 'Orang Tua', width: 96 },
    { label: 'Wilayah', width: 78 },
    { label: 'Usia', width: 42 },
    { label: 'BB/TB/LK', width: 76 },
    { label: 'BB/U (WHO)', width: 80 },
    { label: 'TB/U (WHO)', width: 78 },
    { label: 'KPSP', width: 82 },
    { label: 'Imunisasi', width: 66 },
    { label: 'SOAP', width: 32 },
    { label: 'Update', width: 54 },
  ];
  const scale = contentW / cols.reduce((acc, c) => acc + c.width, 0);
  cols.forEach((c) => {
    c.width *= scale;
  });

  const drawTableHeader = () => {
    pdf.setFillColor(230, 244, 241);
    pdf.rect(margin, y, contentW, 20, 'F');
    pdf.setTextColor(15, 118, 110);
    pdf.setFontSize(8);
    let x = margin + 4;
    cols.forEach((col) => {
      pdf.text(pdfSafeText(col.label), x, y + 13);
      x += col.width;
    });
    y += 22;
  };

  drawTableHeader();
  pdf.setFontSize(7.5);
  pdf.setTextColor(30, 41, 59);

  rows.forEach((row, idx) => {
    if (y > pageH - 46) {
      pdf.addPage();
      y = 36;
      drawTableHeader();
      pdf.setFontSize(7.5);
      pdf.setTextColor(30, 41, 59);
    }

    if (idx % 2 === 1) {
      pdf.setFillColor(248, 250, 252);
      pdf.rect(margin, y - 2, contentW, 18, 'F');
    }

    const cells = [
      String(idx + 1),
      row.childName,
      row.parentName,
      row.regency || row.locationLabel,
      `${row.ageMonths} bln`,
      `${row.weightKg}kg/${row.heightCm}cm${row.headCircumferenceCm ? `/${row.headCircumferenceCm}` : ''}`,
      `${row.wfaLabel} (${fmtZ(row.wfaZScore)})`,
      `${row.lhfaLabel} (${fmtZ(row.lhfaZScore)})`,
      row.latestKpspScore != null ? `${row.latestKpspScore}/10 ${row.kpspStatusLabelId}` : 'Belum skrining',
      `${row.immEligibleCompleted}/${row.immEligibleTotal}${row.immOverdueCount > 0 ? ` (${row.immOverdueCount} telat)` : ''}`,
      String(row.soapNotesCount),
      row.lastMonitoredLabelId,
    ];

    let x = margin + 4;
    cells.forEach((rawText, cIdx) => {
      const safe = pdfSafeText(rawText);
      const clipped = (pdf.splitTextToSize(safe, cols[cIdx].width - 6) as string[])[0] || '-';
      pdf.text(clipped, x, y + 10);
      x += cols[cIdx].width;
    });
    y += 18;
  });

  if (rows.length === 0) {
    pdf.text('Tidak ada data pasien yang sesuai filter.', margin + 4, y + 14);
  }

  // Footer page numbers
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`Halaman ${p} dari ${totalPages}`, pageW - margin - 72, pageH - 18);
  }

  const blob = pdf.output('blob');
  triggerBlobDownload(blob, `rekap-pasien-kindo-${dayjs().format('YYYY-MM-DD')}.pdf`);
}
