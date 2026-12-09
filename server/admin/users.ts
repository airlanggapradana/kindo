import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { deleteAdminStorageFiles, getAdminAuth, getAdminDb, hasAdminSdkCredentials } from './auth.ts';

function buildServerNakesDirectoryDoc(uid: string, data: Record<string, any>) {
  const doc: Record<string, unknown> = {
    uid,
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Tenaga Kesehatan',
    isVerified: Boolean(data.isVerified),
    updatedAt: FieldValue.serverTimestamp(),
  };
  for (const field of ['specialty', 'facility', 'province', 'regency', 'district', 'village', 'photoURL', 'avatar'] as const) {
    if (typeof data[field] === 'string' && data[field].trim()) {
      doc[field] = data[field].trim();
    }
  }
  if (data.practiceSchedule && typeof data.practiceSchedule === 'object') {
    doc.practiceSchedule = data.practiceSchedule;
  }
  return doc;
}

export interface UserDeletionSummary {
  children: number;
  results: number;
  messages: number;
  followUps: number;
  supportTickets: number;
  childTasks: number;
  childImmunizations: number;
  clinicalNotes: number;
  appointments: number;
  calls: number;
  storageFiles: number;
}

export async function deleteAllUserDerivedData(
  db: ReturnType<typeof getAdminDb>,
  targetUid: string,
  deleteFiles: (paths: string[]) => Promise<number> = deleteAdminStorageFiles,
): Promise<UserDeletionSummary> {
  const [
    childrenSnap,
    resultsSnap,
    sentSnap,
    recvSnap,
    followUpsSnap,
    ticketsSnap,
    tasksSnap,
    immunizationsSnap,
    clinicalNotesSnap,
    parentApptsSnap,
    nakesApptsSnap,
    callerCallsSnap,
    calleeCallsSnap,
  ] = await Promise.all([
    db.collection('childProfiles').where('userId', '==', targetUid).get(),
    db.collection('questionnaireResults').where('userId', '==', targetUid).get(),
    db.collection('messages').where('senderId', '==', targetUid).get(),
    db.collection('messages').where('receiverId', '==', targetUid).get(),
    db.collection('followUps').where('userId', '==', targetUid).get(),
    db.collection('supportTickets').where('userId', '==', targetUid).get(),
    db.collection('childTasks').where('userId', '==', targetUid).get(),
    db.collection('childImmunizations').where('userId', '==', targetUid).get(),
    db.collection('clinicalNotes').where('userId', '==', targetUid).get(),
    db.collection('appointments').where('parentId', '==', targetUid).get(),
    db.collection('appointments').where('nakesId', '==', targetUid).get(),
    db.collection('calls').where('callerId', '==', targetUid).get(),
    db.collection('calls').where('calleeId', '==', targetUid).get(),
  ]);

  const storagePaths = new Set<string>();
  for (const snap of [sentSnap, recvSnap]) {
    for (const d of snap.docs) {
      const p = d.data()?.attachmentPath;
      if (typeof p === 'string' && p.startsWith('consultations/')) {
        storagePaths.add(p);
      }
    }
  }

  const seenPaths = new Set<string>();
  const refsToDelete: FirebaseFirestore.DocumentReference[] = [];
  for (const snap of [
    childrenSnap,
    resultsSnap,
    sentSnap,
    recvSnap,
    followUpsSnap,
    ticketsSnap,
    tasksSnap,
    immunizationsSnap,
    clinicalNotesSnap,
    parentApptsSnap,
    nakesApptsSnap,
    callerCallsSnap,
    calleeCallsSnap,
  ]) {
    for (const d of snap.docs) {
      if (!seenPaths.has(d.ref.path)) {
        seenPaths.add(d.ref.path);
        refsToDelete.push(d.ref);
      }
    }
  }

  for (let i = 0; i < refsToDelete.length; i += 400) {
    const batch = db.batch();
    refsToDelete.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }

  const storageFiles = await deleteFiles(Array.from(storagePaths)).catch(() => 0);
  await db.collection('nakesDirectory').doc(targetUid).delete().catch(() => {});

  return {
    children: childrenSnap.size,
    results: resultsSnap.size,
    messages: sentSnap.size + recvSnap.size,
    followUps: followUpsSnap.size,
    supportTickets: ticketsSnap.size,
    childTasks: tasksSnap.size,
    childImmunizations: immunizationsSnap.size,
    clinicalNotes: clinicalNotesSnap.size,
    appointments: parentApptsSnap.size + nakesApptsSnap.size,
    calls: callerCallsSnap.size + calleeCallsSnap.size,
    storageFiles,
  };
}

export function mountAdminUserRoutes(router: Router) {
  // Atomic Nakes registration (fixes B-5, B-6, B-7, B-12)
  router.post('/nakes', async (req, res) => {
    if (!hasAdminSdkCredentials()) {
      res.status(501).json({
        code: 'ADMIN_SDK_UNAVAILABLE',
        error: 'Kredensial akun layanan Firebase Admin SDK belum dikonfigurasi di server.',
      });
      return;
    }

    const {
      name,
      sip,
      email,
      password,
      province,
      regency,
      district,
      village,
      provinceCode,
      regencyCode,
      districtCode,
      villageCode,
      sendResetLink,
    } = req.body ?? {};

    if (
      typeof name !== 'string' || !name.trim() ||
      typeof sip !== 'string' || !sip.trim() ||
      typeof email !== 'string' || !email.includes('@') ||
      typeof password !== 'string' || password.length < 6
    ) {
      res.status(400).json({ error: 'Data pendaftaran Nakes tidak lengkap atau tidak valid.' });
      return;
    }

    const auth = getAdminAuth();
    const db = getAdminDb();
    let createdUid: string | null = null;

    try {
      const userRecord = await auth.createUser({
        email: email.trim(),
        password,
        displayName: name.trim(),
      });
      createdUid = userRecord.uid;

      await db.collection('users').doc(createdUid).set({
        uid: createdUid,
        name: name.trim(),
        sip: sip.trim(),
        email: email.trim(),
        role: 'nakes',
        isVerified: true,
        verificationStatus: 'verified',
        verifiedAt: FieldValue.serverTimestamp(),
        verifiedBy: res.locals.uid,
        status: 'active',
        province: province || '',
        regency: regency || '',
        district: district || '',
        village: village || '',
        provinceCode: provinceCode || '',
        regencyCode: regencyCode || '',
        districtCode: districtCode || '',
        villageCode: villageCode || '',
        createdAt: new Date().toISOString(),
      });

      await db.collection('nakesDirectory').doc(createdUid).set(
        buildServerNakesDirectoryDoc(createdUid, {
          name: name.trim(),
          province: province || '',
          regency: regency || '',
          district: district || '',
          village: village || '',
          isVerified: true,
        }),
      );

      await db.collection('adminLogs').add({
        action: 'ADD_NAKES',
        adminId: res.locals.uid,
        targetUid: createdUid,
        targetEmail: email.trim(),
        targetType: 'user',
        details: { name: name.trim(), sip: sip.trim(), regency: regency || '', province: province || '' },
        timestamp: FieldValue.serverTimestamp(),
      });

      let resetLink: string | undefined;
      if (sendResetLink) {
        try {
          resetLink = await auth.generatePasswordResetLink(email.trim());
        } catch {
          // Non-fatal
        }
      }

      res.status(201).json({ uid: createdUid, email: email.trim(), resetLink });
    } catch (err: any) {
      if (createdUid) {
        await auth.deleteUser(createdUid).catch(() => {});
      }
      const message =
        err?.code === 'auth/email-already-exists'
          ? 'Email tersebut sudah terdaftar.'
          : 'Gagal mendaftarkan akun Nakes secara atomik.';
      res.status(err?.code === 'auth/email-already-exists' ? 409 : 500).json({ error: message });
    }
  });

  // Suspend user (EF-02 + EF-14 self-protection)
  router.post('/users/:uid/suspend', async (req, res) => {
    const targetUid = String(req.params.uid || '').trim();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (!targetUid || targetUid === res.locals.uid) {
      res.status(400).json({ error: 'Admin tidak dapat menonaktifkan akunnya sendiri.' });
      return;
    }
    if (!reason) {
      res.status(400).json({ error: 'Alasan penonaktifan wajib diisi.' });
      return;
    }
    if (!hasAdminSdkCredentials()) {
      res.status(501).json({
        code: 'ADMIN_SDK_UNAVAILABLE',
        error: 'Kredensial Firebase Admin SDK belum aktif di server.',
      });
      return;
    }

    try {
      const auth = getAdminAuth();
      const db = getAdminDb();
      const targetDoc = await db.collection('users').doc(targetUid).get();
      if (targetDoc.exists && targetDoc.data()?.role === 'admin') {
        res.status(403).json({ error: 'Akun admin tidak dapat dinonaktifkan.' });
        return;
      }

      const userRef = db.collection('users').doc(targetUid);
      await db.runTransaction(async transaction => {
        const profile = await transaction.get(userRef);
        if (profile.get('role') === 'admin') throw new Error('Admin account');
        transaction.update(userRef, {
          status: 'suspended',
          suspendedReason: reason,
          suspendedAt: FieldValue.serverTimestamp(),
          sessionsRevokedAt: Math.floor(Date.now() / 1000),
        });
      });
      await auth.updateUser(targetUid, { disabled: true });
      await auth.revokeRefreshTokens(targetUid);
      if (targetDoc.data()?.role === 'nakes') {
        await db.collection('nakesDirectory').doc(targetUid).delete().catch(() => {});
      }
      await db.collection('adminLogs').add({
        action: 'SUSPEND_USER',
        adminId: res.locals.uid,
        targetUid,
        targetEmail: targetDoc.data()?.email || '',
        targetType: 'user',
        details: { reason, enforcedInAuth: true },
        timestamp: FieldValue.serverTimestamp(),
      });

      res.json({ ok: true, enforcedInAuth: true });
    } catch {
      res.status(500).json({ error: 'Gagal menonaktifkan akun pengguna.' });
    }
  });

  // Reactivate user (EF-02)
  router.post('/users/:uid/reactivate', async (req, res) => {
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid) {
      res.status(400).json({ error: 'UID pengguna tidak valid.' });
      return;
    }
    if (!hasAdminSdkCredentials()) {
      res.status(501).json({
        code: 'ADMIN_SDK_UNAVAILABLE',
        error: 'Kredensial Firebase Admin SDK belum aktif di server.',
      });
      return;
    }

    try {
      const auth = getAdminAuth();
      const db = getAdminDb();
      const targetDoc = await db.collection('users').doc(targetUid).get();
      const deletedAccount = await db.collection('deletedAccounts').doc(targetUid).get();
      if (!targetDoc.exists || deletedAccount.exists) {
        res.status(404).json({ error: 'Akun pengguna tidak tersedia.' });
        return;
      }
      await auth.revokeRefreshTokens(targetUid);
      await auth.updateUser(targetUid, { disabled: false });
      await db.collection('users').doc(targetUid).update({
        status: 'active',
        suspendedReason: FieldValue.delete(),
        suspendedAt: FieldValue.delete(),
        sessionsRevokedAt: Math.floor(Date.now() / 1000),
      });
      if (targetDoc.data()?.role === 'nakes' && targetDoc.data()?.isVerified === true) {
        await db.collection('nakesDirectory').doc(targetUid).set(
          buildServerNakesDirectoryDoc(targetUid, targetDoc.data()!),
          { merge: true },
        );
      }
      await db.collection('adminLogs').add({
        action: 'REACTIVATE_USER',
        adminId: res.locals.uid,
        targetUid,
        targetEmail: targetDoc.data()?.email || '',
        targetType: 'user',
        details: { enforcedInAuth: true },
        timestamp: FieldValue.serverTimestamp(),
      });

      res.json({ ok: true, enforcedInAuth: true });
    } catch {
      res.status(500).json({ error: 'Gagal mengaktifkan kembali akun pengguna.' });
    }
  });

  // Password reset link generation (EF-02 / B-7)
  router.post('/users/:uid/password-reset', async (req, res) => {
    const targetUid = String(req.params.uid || '').trim();
    if (!hasAdminSdkCredentials()) {
      res.status(501).json({
        code: 'ADMIN_SDK_UNAVAILABLE',
        error: 'Kredensial Firebase Admin SDK belum aktif di server.',
      });
      return;
    }

    try {
      const auth = getAdminAuth();
      const userRecord = await auth.getUser(targetUid);
      if (!userRecord.email) {
        res.status(400).json({ error: 'Pengguna tidak memiliki alamat email.' });
        return;
      }
      const link = await auth.generatePasswordResetLink(userRecord.email);
      res.json({ ok: true, email: userRecord.email, resetLink: link });
    } catch {
      res.status(500).json({ error: 'Gagal membuat tautan reset kata sandi.' });
    }
  });

  // Execute UU PDP data deletion request (EF-15)
  router.post('/data-requests/:id/execute', async (req, res) => {
    const requestId = String(req.params.id || '').trim();
    if (!requestId) {
      res.status(400).json({ error: 'ID permintaan tidak valid.' });
      return;
    }
    if (!hasAdminSdkCredentials()) {
      res.status(501).json({
        code: 'ADMIN_SDK_UNAVAILABLE',
        error: 'Penghapusan data menyeluruh (Auth + turunan) memerlukan kredensial Firebase Admin SDK.',
      });
      return;
    }

    try {
      const db = getAdminDb();
      const auth = getAdminAuth();
      const reqRef = db.collection('dataRequests').doc(requestId);
      const reqSnap = await reqRef.get();
      if (!reqSnap.exists) {
        res.status(404).json({ error: 'Permintaan data tidak ditemukan.' });
        return;
      }
      const data = reqSnap.data()!;
      const targetUid = data.userId as string;

      if (targetUid === res.locals.uid) {
        res.status(400).json({ error: 'Admin tidak dapat menghapus akunnya sendiri.' });
        return;
      }

      if (data.type === 'deletion') {
        const profileRef = db.collection('users').doc(targetUid);
        const deletedRef = db.collection('deletedAccounts').doc(targetUid);
        await db.runTransaction(async transaction => {
          const profile = await transaction.get(profileRef);
          transaction.set(deletedRef, { deletedAt: FieldValue.serverTimestamp() });
          if (profile.exists) transaction.update(profileRef, { status: 'suspended' });
        });
        try {
          await auth.deleteUser(targetUid);
        } catch (error: any) {
          if (error?.code !== 'auth/user-not-found') throw error;
        }

        const deleted = await deleteAllUserDerivedData(db, targetUid);
        await profileRef.delete();

        await reqRef.update({
          status: 'completed',
          completedAt: FieldValue.serverTimestamp(),
          adminNote: `Dihapus otomatis: ${deleted.children} profil anak, ${deleted.results} hasil skrining, ${deleted.messages} pesan, ${deleted.followUps} tindak lanjut, ${deleted.supportTickets} tiket bantuan, ${deleted.childTasks} tugas anak, ${deleted.childImmunizations} catatan imunisasi, ${deleted.clinicalNotes} catatan SOAP, ${deleted.appointments} janji temu, ${deleted.calls} sesi panggilan, ${deleted.storageFiles} berkas lampiran.`,
        });

        await db.collection('adminLogs').add({
          action: 'DELETE_USER_DATA',
          adminId: res.locals.uid,
          targetUid,
          targetEmail: data.userEmail || '',
          targetType: 'data_request',
          details: {
            requestId,
            deletedChildren: deleted.children,
            deletedResults: deleted.results,
            deletedMessages: deleted.messages,
            deletedFollowUps: deleted.followUps,
            deletedSupportTickets: deleted.supportTickets,
            deletedChildTasks: deleted.childTasks,
            deletedChildImmunizations: deleted.childImmunizations,
            deletedClinicalNotes: deleted.clinicalNotes,
            deletedAppointments: deleted.appointments,
            deletedCalls: deleted.calls,
            deletedStorageFiles: deleted.storageFiles,
          },
          timestamp: FieldValue.serverTimestamp(),
        });

        res.json({
          ok: true,
          deleted,
        });
        return;
      }

      res.status(400).json({ error: 'Jenis permintaan ini ditangani dari antarmuka klien.' });
    } catch {
      res.status(500).json({ error: 'Gagal mengeksekusi permintaan penghapusan data.' });
    }
  });
}
