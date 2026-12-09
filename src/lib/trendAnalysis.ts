export interface DomainScoreCount {
  passed: number;
  total: number;
}

export interface PreviousScreeningTrendItem {
  ageCategory: string;
  date: string;
  totalScore: number;
  domainScores?: Record<string, DomainScoreCount>;
}

export interface GrowthTrendSummary {
  latestWeightKg?: number;
  latestHeightCm?: number;
  deltaWeightKg?: number;
  deltaHeightCm?: number;
  pointsCount: number;
}

export interface LongitudinalTrendReport {
  hasTrend: boolean;
  direction: 'improving' | 'stable' | 'declining' | 'baseline';
  scoreDelta: number | null;
  highlightsId: string[];
  highlightsEn: string[];
  promptBlock: string;
  markdownId: string;
  markdownEn: string;
}

export function computeDomainScoresFromQna(
  qna: Array<{ kategori: string; jawaban: string }>,
): Record<string, DomainScoreCount> {
  const out: Record<string, DomainScoreCount> = {};
  for (const item of qna) {
    const key = item.kategori || 'Umum';
    if (!out[key]) out[key] = { passed: 0, total: 0 };
    out[key].total += 1;
    if (item.jawaban === 'Iya' || item.jawaban === 'Yes') {
      out[key].passed += 1;
    }
  }
  return out;
}

export function sanitizePreviousScreenings(raw: unknown): PreviousScreeningTrendItem[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: PreviousScreeningTrendItem[] = [];
  for (const entry of raw.slice(0, 3)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.ageCategory !== 'string' || typeof item.totalScore !== 'number') continue;
    const score = Math.max(0, Math.min(10, Math.round(item.totalScore)));
    const date = typeof item.date === 'string' ? item.date.slice(0, 20) : '';
    const domainScores: Record<string, DomainScoreCount> = {};
    if (item.domainScores && typeof item.domainScores === 'object') {
      for (const [k, v] of Object.entries(item.domainScores as Record<string, any>)) {
        if (v && typeof v.passed === 'number' && typeof v.total === 'number' && v.total > 0) {
          domainScores[k.slice(0, 60)] = {
            passed: Math.max(0, Math.min(10, Math.round(v.passed))),
            total: Math.max(1, Math.min(10, Math.round(v.total))),
          };
        }
      }
    }
    cleaned.push({
      ageCategory: item.ageCategory.slice(0, 30),
      date,
      totalScore: score,
      domainScores: Object.keys(domainScores).length ? domainScores : undefined,
    });
  }
  return cleaned;
}

export function sanitizeGrowthTrend(raw: unknown): GrowthTrendSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Record<string, unknown>;
  const pointsCount = typeof g.pointsCount === 'number' && Number.isFinite(g.pointsCount) ? Math.max(0, Math.round(g.pointsCount)) : 0;
  if (pointsCount <= 0) return null;
  const numOrUndef = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(2) : undefined);
  return {
    latestWeightKg: numOrUndef(g.latestWeightKg),
    latestHeightCm: numOrUndef(g.latestHeightCm),
    deltaWeightKg: numOrUndef(g.deltaWeightKg),
    deltaHeightCm: numOrUndef(g.deltaHeightCm),
    pointsCount,
  };
}

/**
 * Compares the current KPSP screening & anthropometry against up to 3 prior sessions
 * to produce longitudinal highlights for both Gemini prompting and local fallback output.
 */
export function buildLongitudinalTrendReport(params: {
  currentScore: number;
  currentDomains: Record<string, DomainScoreCount>;
  previousScreenings: PreviousScreeningTrendItem[];
  growthTrend?: GrowthTrendSummary | null;
}): LongitudinalTrendReport {
  const prevList = params.previousScreenings;
  const lastPrev = prevList[0];
  const growth = params.growthTrend || null;

  if (!lastPrev && !growth) {
    return {
      hasTrend: false,
      direction: 'baseline',
      scoreDelta: null,
      highlightsId: [],
      highlightsEn: [],
      promptBlock: '',
      markdownId: '',
      markdownEn: '',
    };
  }

  const highlightsId: string[] = [];
  const highlightsEn: string[] = [];
  let direction: LongitudinalTrendReport['direction'] = 'baseline';
  let scoreDelta: number | null = null;

  if (lastPrev) {
    scoreDelta = params.currentScore - lastPrev.totalScore;
    direction = scoreDelta > 0 ? 'improving' : scoreDelta < 0 ? 'declining' : 'stable';
    const prevAge = lastPrev.ageCategory.replace(/_/g, ' ');
    const dateTag = lastPrev.date ? ` (${lastPrev.date})` : '';

    if (scoreDelta > 0) {
      highlightsId.push(
        `Skor total KPSP meningkat **+${scoreDelta} poin** dibanding skrining sebelumnya pada ${prevAge}${dateTag} (${lastPrev.totalScore}/10 → ${params.currentScore}/10).`,
      );
      highlightsEn.push(
        `Total KPSP score improved by **+${scoreDelta} point(s)** compared to the prior ${prevAge}${dateTag} screening (${lastPrev.totalScore}/10 → ${params.currentScore}/10).`,
      );
    } else if (scoreDelta < 0) {
      highlightsId.push(
        `Skor total KPSP turun **${scoreDelta} poin** dibanding skrining sebelumnya pada ${prevAge}${dateTag} (${lastPrev.totalScore}/10 → ${params.currentScore}/10); perlu perhatian dan stimulasi terarah.`,
      );
      highlightsEn.push(
        `Total KPSP score shifted by **${scoreDelta} point(s)** compared to the prior ${prevAge}${dateTag} screening (${lastPrev.totalScore}/10 → ${params.currentScore}/10); targeted stimulation is recommended.`,
      );
    } else {
      highlightsId.push(
        `Skor total KPSP konsisten pada **${params.currentScore}/10** dibanding skrining sebelumnya (${prevAge}${dateTag}).`,
      );
      highlightsEn.push(
        `Total KPSP score remained consistent at **${params.currentScore}/10** compared to the prior screening (${prevAge}${dateTag}).`,
      );
    }

    // Domain-by-domain comparison
    if (lastPrev.domainScores) {
      for (const [domain, cur] of Object.entries(params.currentDomains)) {
        const prevDom = lastPrev.domainScores[domain];
        if (!prevDom || prevDom.total <= 0 || cur.total <= 0) continue;
        const prevRatio = prevDom.passed / prevDom.total;
        const curRatio = cur.passed / cur.total;
        if (curRatio > prevRatio + 0.05) {
          highlightsId.push(
            `Aspek **${domain}** meningkat dari ${prevDom.passed}/${prevDom.total} menjadi **${cur.passed}/${cur.total}**.`,
          );
          highlightsEn.push(
            `**${domain}** domain progressed from ${prevDom.passed}/${prevDom.total} to **${cur.passed}/${cur.total}**.`,
          );
        } else if (curRatio < prevRatio - 0.05) {
          highlightsId.push(
            `Aspek **${domain}** perlu penguatan ulang (${prevDom.passed}/${prevDom.total} → ${cur.passed}/${cur.total}).`,
          );
          highlightsEn.push(
            `**${domain}** domain needs renewed focus (${prevDom.passed}/${prevDom.total} → ${cur.passed}/${cur.total}).`,
          );
        }
      }
    }
  }

  if (growth && growth.pointsCount >= 2) {
    const partsId: string[] = [];
    const partsEn: string[] = [];
    if (typeof growth.deltaWeightKg === 'number') {
      const sign = growth.deltaWeightKg >= 0 ? '+' : '';
      partsId.push(`berat badan ${sign}${growth.deltaWeightKg} kg (terkini ${growth.latestWeightKg ?? '-'} kg)`);
      partsEn.push(`weight ${sign}${growth.deltaWeightKg} kg (latest ${growth.latestWeightKg ?? '-'} kg)`);
    }
    if (typeof growth.deltaHeightCm === 'number') {
      const sign = growth.deltaHeightCm >= 0 ? '+' : '';
      partsId.push(`tinggi badan ${sign}${growth.deltaHeightCm} cm (terkini ${growth.latestHeightCm ?? '-'} cm)`);
      partsEn.push(`height ${sign}${growth.deltaHeightCm} cm (latest ${growth.latestHeightCm ?? '-'} cm)`);
    }
    if (partsId.length) {
      highlightsId.push(`Tren antropometri (${growth.pointsCount} pengukuran nyata): ${partsId.join(', ')}.`);
      highlightsEn.push(`Anthropometry trend (${growth.pointsCount} real measurements): ${partsEn.join(', ')}.`);
    }
  }

  const promptLines: string[] = [];
  if (prevList.length > 0) {
    promptLines.push('Riwayat 2-3 skrining KPSP sebelumnya (terbaru terlebih dahulu):');
    for (const p of prevList) {
      const domText = p.domainScores
        ? Object.entries(p.domainScores)
            .map(([k, v]) => `${k}: ${v.passed}/${v.total}`)
            .join(', ')
        : '';
      promptLines.push(
        `- ${p.date || 'Sebelumnya'} (${p.ageCategory.replace(/_/g, ' ')}): Skor ${p.totalScore}/10${domText ? ` [${domText}]` : ''}`,
      );
    }
  }
  if (highlightsId.length > 0) {
    promptLines.push('Ringkasan perubahan lintas waktu:');
    highlightsId.forEach((h) => promptLines.push(`- ${h.replace(/\*\*/g, '')}`));
  }

  const markdownId = highlightsId.length
    ? `\n\n### 📈 Tren Perkembangan Lintas Waktu\n\n${highlightsId.map((h) => `- ${h}`).join('\n')}`
    : '';
  const markdownEn = highlightsEn.length
    ? `\n\n### 📈 Longitudinal Progress Trend\n\n${highlightsEn.map((h) => `- ${h}`).join('\n')}`
    : '';

  return {
    hasTrend: highlightsId.length > 0,
    direction,
    scoreDelta,
    highlightsId,
    highlightsEn,
    promptBlock: promptLines.join('\n'),
    markdownId,
    markdownEn,
  };
}
