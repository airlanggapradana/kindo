import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb, hasAdminSdkCredentials } from './admin/auth.ts';
import { rateLimit } from './http.ts';

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;

export interface FollowUpRouterDeps {
  hasCredentials?: () => boolean;
  getDb?: () => ReturnType<typeof getAdminDb>;
  serverTimestamp?: () => unknown;
}

export function followUpsRouter(deps: FollowUpRouterDeps = {}) {
  const router = Router();
  const hasCreds = deps.hasCredentials ?? hasAdminSdkCredentials;
  const getDb = deps.getDb ?? getAdminDb;
  const timestamp = deps.serverTimestamp ?? (() => FieldValue.serverTimestamp());

  router.use(rateLimit(30, 300, { scope: 'followups' }));

  // Auto-enqueue high-risk screening (< 7) into followUps/{resultId}
  router.post('/sync', async (req, res) => {
    const uid = res.locals.uid as string | undefined;
    if (!uid) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }

    const { resultId, profileId, totalScore } = req.body ?? {};
    if (
      typeof resultId !== 'string' || !VALID_ID.test(resultId) ||
      typeof profileId !== 'string' || !VALID_ID.test(profileId) ||
      typeof totalScore !== 'number' || !Number.isInteger(totalScore) || totalScore < 0 || totalScore > 10
    ) {
      res.status(400).json({ error: 'Data skrining tindak lanjut tidak valid.' });
      return;
    }

    if (totalScore >= 7) {
      res.json({ ok: true, queued: false });
      return;
    }

    if (!hasCreds()) {
      res.json({ ok: true, queued: false, fallbackToClient: true });
      return;
    }

    try {
      const db = getDb();
      const [resultSnap, userSnap, existingFollowUpSnap] = await Promise.all([
        db.collection('questionnaireResults').doc(resultId).get(),
        db.collection('users').doc(uid).get(),
        db.collection('followUps').doc(resultId).get(),
      ]);

      if (!resultSnap.exists) {
        res.status(404).json({ error: 'Hasil skrining tidak ditemukan.' });
        return;
      }

      const resultData = resultSnap.data()!;
      if (resultData.userId !== uid || resultData.profileId !== profileId) {
        res.status(403).json({ error: 'Akses ke hasil skrining ditolak.' });
        return;
      }

      const persistedScore = Number(resultData.totalScore);
      if (!Number.isFinite(persistedScore) || persistedScore >= 7) {
        res.json({ ok: true, queued: false });
        return;
      }

      if (existingFollowUpSnap.exists && existingFollowUpSnap.data()?.status === 'resolved') {
        res.json({ ok: true, queued: true, status: 'resolved' });
        return;
      }

      const approvedNakesId = (userSnap.exists ? userSnap.data()?.approvedNakesId : null) ?? null;
      const status = approvedNakesId ? 'assigned_pending' : 'unassigned';

      await db.collection('followUps').doc(resultId).set(
        {
          resultId,
          userId: uid,
          profileId,
          assignedNakesId: approvedNakesId,
          status,
          lastActionAt: timestamp(),
          updatedBy: 'system',
        },
        { merge: true },
      );

      res.json({ ok: true, queued: true, status });
    } catch {
      res.status(503).json({ error: 'Antrean tindak lanjut belum dapat disinkronkan.', fallbackToClient: true });
    }
  });

  // Metadata-only transition: assigned_pending -> consulted when care pair chats
  router.post('/mark-consulted', async (req, res) => {
    const uid = res.locals.uid as string | undefined;
    if (!uid) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }

    const peerUid = typeof req.body?.peerUid === 'string' ? req.body.peerUid.trim() : '';
    if (!peerUid || !VALID_ID.test(peerUid) || peerUid === uid) {
      res.status(400).json({ error: 'Partner konsultasi tidak valid.' });
      return;
    }

    if (!hasCreds()) {
      res.json({ ok: true, updated: 0, skipped: 'ADMIN_SDK_UNAVAILABLE' });
      return;
    }

    try {
      const db = getDb();
      const [actorSnap, peerSnap] = await Promise.all([
        db.collection('users').doc(uid).get(),
        db.collection('users').doc(peerUid).get(),
      ]);

      if (!actorSnap.exists || !peerSnap.exists) {
        res.json({ ok: true, updated: 0 });
        return;
      }

      const actor = actorSnap.data()!;
      const peer = peerSnap.data()!;

      let parentId: string | null = null;
      let nakesId: string | null = null;

      if (actor.role === 'orang_tua' && peer.role === 'nakes' && peer.isVerified === true && actor.approvedNakesId === peerUid) {
        parentId = uid;
        nakesId = peerUid;
      } else if (actor.role === 'nakes' && actor.isVerified === true && peer.role === 'orang_tua' && peer.approvedNakesId === uid) {
        parentId = peerUid;
        nakesId = uid;
      }

      if (!parentId || !nakesId) {
        res.json({ ok: true, updated: 0 });
        return;
      }

      const pendingSnap = await db
        .collection('followUps')
        .where('userId', '==', parentId)
        .where('status', '==', 'assigned_pending')
        .get();

      if (pendingSnap.empty) {
        res.json({ ok: true, updated: 0 });
        return;
      }

      const batch = db.batch();
      let updated = 0;
      pendingSnap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (!data.assignedNakesId || data.assignedNakesId === nakesId) {
          batch.update(docSnap.ref, {
            status: 'consulted',
            assignedNakesId: nakesId,
            lastActionAt: timestamp(),
            updatedBy: 'system',
          });
          updated += 1;
        }
      });

      if (updated > 0) {
        await batch.commit();
      }

      res.json({ ok: true, updated });
    } catch {
      res.status(503).json({ error: 'Status tindak lanjut belum dapat diperbarui.' });
    }
  });

  return router;
}
