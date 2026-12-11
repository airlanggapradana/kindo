import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deleteKinarSession,
  deriveSessionTitle,
  filterKinarSessions,
  formatSessionMetaTime,
  groupKinarSessions,
  inferSessionTopic,
  loadKinarHistory,
  saveKinarHistory,
  upsertKinarSession,
  type StorageLike,
} from '../src/lib/kinarHistory.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('kinarHistory saves, loads, and isolates sessions per uid', () => {
  const storage = createMemoryStorage();
  const t1 = new Date(2026, 11, 11, 9, 20).getTime();

  const listA = upsertKinarSession(
    [],
    'sess-1',
    [
      { id: 'm1', role: 'user', content: 'Kapan jadwal skrining anak saya?', timestamp: '09:20' },
      { id: 'm2', role: 'assistant', content: 'Jadwal berikutnya usia 18 bulan.', timestamp: '09:20' },
    ],
    t1,
  );
  saveKinarHistory('user-a', listA, storage);

  const loadedA = loadKinarHistory('user-a', storage);
  const loadedB = loadKinarHistory('user-b', storage);

  assert.equal(loadedA.length, 1);
  assert.equal(loadedA[0].title, 'Kapan jadwal skrining anak saya?');
  assert.equal(loadedA[0].topic, 'schedule');
  assert.equal(loadedB.length, 0);
});

test('kinarHistory filters, groups by today vs earlier, and deletes cleanly', () => {
  const now = new Date(2026, 11, 11, 14, 0).getTime();
  const todayMorning = new Date(2026, 11, 11, 9, 20).getTime();
  const yesterday = new Date(2026, 11, 10, 16, 10).getTime();

  let sessions = upsertKinarSession(
    [],
    's-yesterday',
    [{ id: '1', role: 'user', content: 'Jadwal imunisasi campak & vit A', timestamp: '16:10' }],
    yesterday,
  );
  sessions = upsertKinarSession(
    sessions,
    's-today',
    [{ id: '2', role: 'user', content: 'Stimulasi motorik halus 18 bulan', timestamp: '09:20' }],
    todayMorning,
  );

  assert.equal(sessions[0].id, 's-today');
  assert.equal(sessions[0].topic, 'growth');
  assert.equal(sessions[1].topic, 'immunization');

  const grouped = groupKinarSessions(sessions, now);
  assert.equal(grouped.today.length, 1);
  assert.equal(grouped.earlier.length, 1);
  assert.equal(formatSessionMetaTime(todayMorning, 'id', now), '09:20 WIB');
  assert.equal(formatSessionMetaTime(yesterday, 'id', now), 'Kemarin');
  assert.equal(formatSessionMetaTime(yesterday, 'en', now), 'Yesterday');

  const filtered = filterKinarSessions(sessions, 'imunisasi');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 's-yesterday');

  const afterDelete = deleteKinarSession(sessions, 's-today');
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].id, 's-yesterday');
});

test('deriveSessionTitle truncates long prompts and inferSessionTopic detects voice', () => {
  const longPrompt =
    'Bagaimana cara menstimulasi kemampuan bicara anak usia 24 bulan agar kosakatanya cepat bertambah?';
  const title = deriveSessionTitle([{ role: 'user', content: longPrompt }]);
  assert.ok(title.endsWith('…'));
  assert.ok(title.length <= 42);

  const topic = inferSessionTopic([
    { role: 'user', content: 'Halo Kinar', viaVoice: true },
  ]);
  assert.equal(topic, 'voice');
});
