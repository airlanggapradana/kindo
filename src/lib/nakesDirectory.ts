import { serverTimestamp } from 'firebase/firestore';
import type { NakesDirectoryEntry, UserProfile } from '../types';

/**
 * Picks strictly non-sensitive public fields for the `nakesDirectory/{uid}`
 * collection. Never includes private fields such as `email`, `sip`,
 * `verificationNote`, `rejectionReason`, `status`, or `consents`.
 */
export function buildNakesDirectoryPayload(
  profile: Partial<UserProfile> & { uid: string },
  overrides: Partial<Pick<NakesDirectoryEntry, 'isVerified' | 'isOnline' | 'lastActive'>> = {},
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    uid: profile.uid,
    name: profile.name?.trim() || 'Tenaga Kesehatan',
    isVerified: overrides.isVerified ?? Boolean(profile.isVerified),
    updatedAt: serverTimestamp(),
  };

  if (profile.specialty) payload.specialty = profile.specialty;
  if (profile.facility) payload.facility = profile.facility;
  if (profile.practiceSchedule) payload.practiceSchedule = profile.practiceSchedule;
  if (profile.province) payload.province = profile.province;
  if (profile.regency) payload.regency = profile.regency;
  if (profile.district) payload.district = profile.district;
  if (profile.village) payload.village = profile.village;
  if (profile.photoURL) payload.photoURL = profile.photoURL;
  if (profile.avatar) payload.avatar = profile.avatar;

  if (typeof overrides.isOnline === 'boolean') {
    payload.isOnline = overrides.isOnline;
  } else if (typeof profile.isOnline === 'boolean') {
    payload.isOnline = profile.isOnline;
  }

  if (overrides.lastActive !== undefined) {
    payload.lastActive = overrides.lastActive;
  } else if (profile.lastActive !== undefined) {
    payload.lastActive = profile.lastActive;
  }

  return payload;
}
