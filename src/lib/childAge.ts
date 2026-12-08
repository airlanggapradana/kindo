import { differenceInMonths, isValid, parseISO } from 'date-fns';
import type { ChildProfile } from '../types';

/**
 * Computes the child's current chronological age in completed months from `birthDate`
 * whenever available, falling back to the stored `ageInMonths`.
 */
export function computeChildAgeInMonths(
  profile: Pick<ChildProfile, 'birthDate' | 'ageInMonths'>,
  referenceDate: Date = new Date(),
): number {
  if (profile.birthDate) {
    const parsed = parseISO(profile.birthDate);
    if (isValid(parsed) && parsed.getTime() <= referenceDate.getTime()) {
      const months = differenceInMonths(referenceDate, parsed);
      return Math.max(0, Math.min(240, months));
    }
  }
  return Math.max(0, Math.min(240, Math.round(profile.ageInMonths || 0)));
}

/**
 * Formats age neatly in Indonesian or English (e.g., "18 bln" or "2 thn 3 bln").
 */
export function formatChildAgeLabel(months: number, isEn: boolean): string {
  const safe = Math.max(0, Math.round(months));
  if (safe < 24) {
    return `${safe} ${isEn ? 'mo' : 'bln'}`;
  }
  const years = Math.floor(safe / 12);
  const rem = safe % 12;
  if (rem === 0) {
    return `${years} ${isEn ? 'yr' : 'thn'}`;
  }
  return `${years} ${isEn ? 'yr' : 'thn'} ${rem} ${isEn ? 'mo' : 'bln'}`;
}
