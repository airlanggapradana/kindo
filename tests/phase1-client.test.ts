import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearScreeningDraft,
  findLatestChildDraft,
  loadScreeningDraft,
  saveScreeningDraft,
  type StorageLike,
} from '../src/lib/screeningDraft.ts';
import {
  computeDailyStreak,
  generateRecommendedTasks,
  isCompletedToday,
} from '../src/lib/taskRecommendations.ts';
import { buildNakesDirectoryPayload } from '../src/lib/nakesDirectory.ts';
import type { ChildProfile, QuestionnaireResult } from '../src/types.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
    removeItem(k: string) {
      map.delete(k);
    },
  };
}

test('screeningDraft saves, restores, isolates per user/child/age, expires old drafts, and clears cleanly', () => {
  const storage = createMemoryStorage();
  const now = 1_700_000_000_000;

  saveScreeningDraft(
    {
      uid: 'u1',
      profileId: 'c1',
      ageCategory: '12_bulan',
      answers: { q_12_1: 1, q_12_2: 0 },
      currentIndex: 2,
      isPrepared: true,
    },
    storage,
    now,
  );

  const loaded = loadScreeningDraft('u1', 'c1', '12_bulan', storage, now + 1000);
  assert.ok(loaded);
  assert.deepEqual(loaded.answers, { q_12_1: 1, q_12_2: 0 });
  assert.equal(loaded.currentIndex, 2);

  // Isolated per user & child
  assert.equal(loadScreeningDraft('u2', 'c1', '12_bulan', storage, now + 1000), null);
  assert.equal(loadScreeningDraft('u1', 'c2', '12_bulan', storage, now + 1000), null);

  // Latest draft finder returns most recently saved age group
  saveScreeningDraft(
    {
      uid: 'u1',
      profileId: 'c1',
      ageCategory: '15_bulan',
      answers: { q_15_1: 1 },
      currentIndex: 1,
      isPrepared: true,
    },
    storage,
    now + 5000,
  );
  const latest = findLatestChildDraft('u1', 'c1', storage, now + 6000);
  assert.equal(latest?.ageCategory, '15_bulan');

  // Expired after > 7 days
  assert.equal(loadScreeningDraft('u1', 'c1', '12_bulan', storage, now + 8 * 86_400_000), null);

  clearScreeningDraft('u1', 'c1', '15_bulan', storage);
  assert.equal(loadScreeningDraft('u1', 'c1', '15_bulan', storage, now + 6000), null);
});

test('taskRecommendations generates targeted tasks from KPSP scores and computes daily streaks', () => {
  const child: ChildProfile = {
    id: 'c1',
    userId: 'u1',
    name: 'Bima',
    ageInMonths: 18,
    heightCm: 80,
    weightKg: 10.5,
    gender: 'Laki-laki',
  };

  // No prior screening -> includes first screening task + daily stimulation + monthly growth
  const initialTasks = generateRecommendedTasks('u1', child, null, new Date('2026-12-07T00:00:00Z'));
  assert.ok(initialTasks.some((t) => t.id === 'auto_c1_first_kpsp'));
  assert.ok(initialTasks.some((t) => t.id === 'auto_c1_monthly_growth'));

  // Deviation score (<7) -> prioritizes consultation task
  const deviationResult: QuestionnaireResult = {
    id: 'r1',
    userId: 'u1',
    profileId: 'c1',
    ageCategory: '18_bulan',
    answers: {
      q_18_1: 0, q_18_2: 0, q_18_3: 1, q_18_4: 0, q_18_5: 1,
      q_18_6: 0, q_18_7: 1, q_18_8: 1, q_18_9: 1, q_18_10: 0,
    },
    totalScore: 5,
    createdAt: '2026-12-01T00:00:00Z',
  };
  const deviationTasks = generateRecommendedTasks('u1', child, deviationResult, new Date('2026-12-07T00:00:00Z'));
  assert.equal(deviationTasks[0].id, 'auto_c1_consult_priority');

  // Borderline score (7-8) -> schedules 2-week re-screening
  const borderlineResult: QuestionnaireResult = { ...deviationResult, totalScore: 8 };
  const borderlineTasks = generateRecommendedTasks('u1', child, borderlineResult, new Date('2026-12-07T00:00:00Z'));
  assert.equal(borderlineTasks[0].id, 'auto_c1_rescreen_2w');
  assert.equal(borderlineTasks[0].dueDate, '2026-12-15');

  // Daily streak & completion helper
  const today = '2026-12-07';
  const streak = computeDailyStreak(['2026-12-05', '2026-12-06', '2026-12-07'], new Date('2026-12-07T12:00:00Z'));
  assert.equal(streak, 3);
  assert.equal(isCompletedToday({ ...initialTasks[1], frequency: 'harian', completedDates: [today] }, today), true);
  assert.equal(isCompletedToday({ ...initialTasks[1], frequency: 'harian', completedDates: ['2026-12-06'] }, today), false);
});

test('buildNakesDirectoryPayload excludes private fields like email and SIP', () => {
  const payload = buildNakesDirectoryPayload({
    uid: 'nakes-1',
    name: 'Dr. Budi',
    email: 'secret@example.com',
    sip: 'SIP.12345/SECRET',
    verificationNote: 'internal note',
    rejectionReason: 'none',
    regency: 'Surakarta',
    province: 'Jawa Tengah',
    isVerified: true,
  });

  assert.equal(payload.uid, 'nakes-1');
  assert.equal(payload.name, 'Dr. Budi');
  assert.equal(payload.regency, 'Surakarta');
  assert.equal(payload.isVerified, true);
  assert.equal('email' in payload, false);
  assert.equal('sip' in payload, false);
  assert.equal('verificationNote' in payload, false);
  assert.equal('rejectionReason' in payload, false);
});
