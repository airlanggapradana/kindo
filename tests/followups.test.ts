import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { followUpsRouter } from '../server/followups.ts';
import { deleteAllUserDerivedData } from '../server/admin/users.ts';

function createFakeAdminDb(initialDocs: Record<string, Record<string, any>>) {
  const store = new Map<string, Record<string, any>>(
    Object.entries(initialDocs).map(([k, v]) => [k, { ...v }]),
  );

  const makeRef = (path: string) => ({
    path,
    id: path.split('/').pop()!,
    async get() {
      const data = store.get(path);
      return {
        exists: data !== undefined,
        id: path.split('/').pop()!,
        ref: makeRef(path),
        data: () => (data ? { ...data } : undefined),
      };
    },
    async set(data: Record<string, any>, opts?: { merge?: boolean }) {
      if (opts?.merge && store.has(path)) {
        store.set(path, { ...store.get(path)!, ...data });
      } else {
        store.set(path, { ...data });
      }
    },
    async update(data: Record<string, any>) {
      if (!store.has(path)) throw new Error(`Missing doc: ${path}`);
      store.set(path, { ...store.get(path)!, ...data });
    },
    async delete() {
      store.delete(path);
    },
  });

  const makeQuery = (colName: string, filters: Array<{ field: string; value: any }> = []) => ({
    where(field: string, _op: string, value: any) {
      return makeQuery(colName, [...filters, { field, value }]);
    },
    async get() {
      const docs = [...store.entries()]
        .filter(([path, data]) => {
          if (!path.startsWith(`${colName}/`)) return false;
          return filters.every((f) => data[f.field] === f.value);
        })
        .map(([path, data]) => ({
          id: path.split('/').pop()!,
          ref: makeRef(path),
          data: () => ({ ...data }),
        }));
      return { docs, size: docs.length, empty: docs.length === 0 };
    },
  });

  const db = {
    collection(colName: string) {
      return {
        doc: (id: string) => makeRef(`${colName}/${id}`),
        where: (field: string, op: string, value: any) => makeQuery(colName, [{ field, value }]),
      };
    },
    batch() {
      const ops: Array<() => void> = [];
      return {
        delete(ref: { path: string }) {
          ops.push(() => store.delete(ref.path));
        },
        update(ref: { path: string }, data: Record<string, any>) {
          ops.push(() => {
            const prev = store.get(ref.path) || {};
            store.set(ref.path, { ...prev, ...data });
          });
        },
        async commit() {
          ops.forEach((fn) => fn());
        },
      };
    },
  };

  return { db: db as any, store };
}

test('followUpsRouter automatically enqueues high-risk (<7) screenings and marks consulted on care-pair chat', async () => {
  const { db, store } = createFakeAdminDb({
    'users/parent1': { uid: 'parent1', role: 'orang_tua', approvedNakesId: 'nakes1' },
    'users/parent2': { uid: 'parent2', role: 'orang_tua' },
    'users/nakes1': { uid: 'nakes1', role: 'nakes', isVerified: true },
    'questionnaireResults/res_low': { userId: 'parent1', profileId: 'child1', totalScore: 5 },
    'questionnaireResults/res_ok': { userId: 'parent1', profileId: 'child1', totalScore: 9 },
    'questionnaireResults/res_unassigned': { userId: 'parent2', profileId: 'child2', totalScore: 4 },
  });

  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    res.locals.uid = String(req.headers['x-uid'] || 'parent1');
    next();
  });
  app.use(
    '/api/follow-ups',
    followUpsRouter({
      hasCredentials: () => true,
      getDb: () => db,
      serverTimestamp: () => 'NOW',
    }),
  );

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${(server.address() as any).port}/api/follow-ups`;

    // Normal score is not queued
    const okRes = await fetch(`${base}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-uid': 'parent1' },
      body: JSON.stringify({ resultId: 'res_ok', profileId: 'child1', totalScore: 9 }),
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(await okRes.json(), { ok: true, queued: false });
    assert.equal(store.has('followUps/res_ok'), false);

    // High-risk score with approved nakes -> assigned_pending
    const riskRes = await fetch(`${base}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-uid': 'parent1' },
      body: JSON.stringify({ resultId: 'res_low', profileId: 'child1', totalScore: 5 }),
    });
    assert.equal(riskRes.status, 200);
    assert.deepEqual(await riskRes.json(), { ok: true, queued: true, status: 'assigned_pending' });
    assert.equal(store.get('followUps/res_low')?.status, 'assigned_pending');

    // High-risk score without approved nakes -> unassigned
    const unassignedRes = await fetch(`${base}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-uid': 'parent2' },
      body: JSON.stringify({ resultId: 'res_unassigned', profileId: 'child2', totalScore: 4 }),
    });
    assert.equal(unassignedRes.status, 200);
    assert.deepEqual(await unassignedRes.json(), { ok: true, queued: true, status: 'unassigned' });

    // Foreign user cannot enqueue someone else's result
    const forgedRes = await fetch(`${base}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-uid': 'parent2' },
      body: JSON.stringify({ resultId: 'res_low', profileId: 'child1', totalScore: 5 }),
    });
    assert.equal(forgedRes.status, 403);

    // Care-pair message transitions assigned_pending -> consulted
    const consultedRes = await fetch(`${base}/mark-consulted`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-uid': 'parent1' },
      body: JSON.stringify({ peerUid: 'nakes1' }),
    });
    assert.equal(consultedRes.status, 200);
    assert.deepEqual(await consultedRes.json(), { ok: true, updated: 1 });
    assert.equal(store.get('followUps/res_low')?.status, 'consulted');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('deleteAllUserDerivedData removes children, results, messages, followUps, supportTickets, childTasks, childImmunizations, clinicalNotes, appointments, calls, storage files, and nakesDirectory', async () => {
  const { db, store } = createFakeAdminDb({
    'childProfiles/c1': { userId: 'u1', name: 'Anak 1' },
    'childProfiles/c2': { userId: 'u2', name: 'Anak Lain' },
    'questionnaireResults/r1': { userId: 'u1', totalScore: 6 },
    'messages/m1': { senderId: 'u1', receiverId: 'nakes1', text: 'hi', attachmentPath: 'consultations/nakes1_u1/u1/123_kms.jpg' },
    'messages/m2': { senderId: 'nakes1', receiverId: 'u1', text: 'hello' },
    'followUps/r1': { userId: 'u1', status: 'assigned_pending' },
    'supportTickets/t1': { userId: 'u1', subject: 'Bantuan' },
    'childTasks/task1': { userId: 'u1', profileId: 'c1', title: 'Latihan' },
    'childImmunizations/c1_BCG': { userId: 'u1', profileId: 'c1', vaccineCode: 'BCG' },
    'clinicalNotes/note1': { userId: 'u1', profileId: 'c1', nakesId: 'nakes1', assessment: 'Baik', plan: 'Lanjut' },
    'appointments/appt1': { parentId: 'u1', nakesId: 'nakes1', status: 'pending' },
    'calls/call1': { callerId: 'u1', calleeId: 'nakes1', status: 'ended' },
    'nakesDirectory/u1': { uid: 'u1', name: 'Nakes U1', isVerified: true },
  });

  const deletedStoragePaths: string[] = [];
  const summary = await deleteAllUserDerivedData(db, 'u1', async (paths) => {
    deletedStoragePaths.push(...paths);
    return paths.length;
  });
  assert.deepEqual(summary, {
    children: 1,
    results: 1,
    messages: 2,
    followUps: 1,
    supportTickets: 1,
    childTasks: 1,
    childImmunizations: 1,
    clinicalNotes: 1,
    appointments: 1,
    calls: 1,
    storageFiles: 1,
  });
  assert.deepEqual(deletedStoragePaths, ['consultations/nakes1_u1/u1/123_kms.jpg']);

  assert.equal(store.has('childProfiles/c1'), false);
  assert.equal(store.has('questionnaireResults/r1'), false);
  assert.equal(store.has('messages/m1'), false);
  assert.equal(store.has('messages/m2'), false);
  assert.equal(store.has('followUps/r1'), false);
  assert.equal(store.has('supportTickets/t1'), false);
  assert.equal(store.has('childTasks/task1'), false);
  assert.equal(store.has('childImmunizations/c1_BCG'), false);
  assert.equal(store.has('clinicalNotes/note1'), false);
  assert.equal(store.has('appointments/appt1'), false);
  assert.equal(store.has('calls/call1'), false);
  assert.equal(store.has('nakesDirectory/u1'), false);
  // Other users' data remains intact
  assert.equal(store.has('childProfiles/c2'), true);
});
