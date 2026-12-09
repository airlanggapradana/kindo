import { before, beforeEach, after, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, collection, query, where, or, and, getDocs, serverTimestamp, orderBy } from 'firebase/firestore';

let environment;
const db = (uid, signInProvider = 'password', authTime) =>
  environment.authenticatedContext(uid, {
    firebase: { sign_in_provider: signInProvider },
    ...(authTime === undefined ? {} : { auth_time: authTime }),
  }).firestore();
const user = (uid, role, extra = {}) => ({ uid, role, name: uid, email: `${uid}@test.invalid`, ...extra });
before(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:18095').split(':');
  environment = await initializeTestEnvironment({ projectId: 'demo-kindo', firestore: { host, port: Number(port), rules: await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
});
beforeEach(async () => {
  await environment.clearFirestore();
  await environment.withSecurityRulesDisabled(async context => {
    const store = context.firestore();
    const fixtures = {
      'users/parent1': user('parent1','orang_tua',{ assignedNakesId:'nakes1', approvedNakesId:'nakes1' }),
      'users/parent2': user('parent2','orang_tua',{ assignedNakesId:'nakes2', approvedNakesId:'nakes2' }),
      'users/unassigned': user('unassigned','orang_tua',{ assignedNakesId:'nakes1' }),
      'deletedAccounts/deleted': { deletedAt: new Date() },
      'users/nakes1': user('nakes1','nakes',{ isVerified:true }),
      'users/nakes2': user('nakes2','nakes',{ isVerified:true }),
      'users/pending': user('pending','nakes',{ isVerified:false }),
      'users/admin': user('admin','admin'),
      'childProfiles/child1': { userId:'parent1',name:'Test Child',ageInMonths:12,heightCm:70,weightKg:8,gender:'Perempuan',updatedAt:new Date() },
      'childProfiles/child2': { userId:'parent2',name:'Other Child',ageInMonths:12,heightCm:70,weightKg:8,gender:'Perempuan',updatedAt:new Date() },
      'childProfiles/child3': { userId:'unassigned',name:'Unassigned Child',ageInMonths:12,heightCm:70,weightKg:8,gender:'Perempuan',updatedAt:new Date() },
      'questionnaireResults/result1': { userId:'parent1',profileId:'child1',ageCategory:'3_bulan',answers:{},totalScore:9,createdAt:new Date() },
      'messages/message1': { chatId:'nakes1_parent1',senderId:'parent1',receiverId:'nakes1',text:'Test message',read:false,createdAt:new Date() },
    };
    await Promise.all(Object.entries(fixtures).map(([path,value]) => setDoc(doc(store,path),value)));
  });
});
after(async () => { await environment?.cleanup(); });

test('anonymous cannot read health records', () => assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(),'childProfiles/child1'))));
test('parent can read own child', () => assertSucceeds(getDoc(doc(db('parent1'),'childProfiles/child1'))));
test('Google can use the same UID and the removed bridge custom session is denied', async () => {
  await assertSucceeds(getDoc(doc(db('parent1', 'google.com'), 'childProfiles/child1')));
  await assertFails(getDoc(doc(db('parent1', 'custom'), 'childProfiles/child1')));
});
test('parent cannot read another child', () => assertFails(getDoc(doc(db('parent2'),'childProfiles/child1'))));
test('assigned verified nakes can read child and screening', async () => { await assertSucceeds(getDoc(doc(db('nakes1'),'childProfiles/child1'))); await assertSucceeds(getDoc(doc(db('nakes1'),'questionnaireResults/result1'))); });
test('unassigned verified nakes cannot read child', () => assertFails(getDoc(doc(db('nakes2'),'childProfiles/child1'))));
test('clinician child query must be limited to assigned parent IDs', async () => { await assertSucceeds(getDocs(query(collection(db('nakes1'),'childProfiles'),where('userId','in',['parent1'])))); await assertFails(getDocs(collection(db('nakes1'),'childProfiles'))); });
test('unverified nakes cannot read child', () => assertFails(getDoc(doc(db('pending'),'childProfiles/child1'))));
test('administrator can list health records', () => assertSucceeds(getDocs(collection(db('admin'),'childProfiles'))));
test('owner cannot escalate role or verification', async () => { await assertFails(updateDoc(doc(db('parent1'),'users/parent1'),{role:'admin'})); await assertFails(updateDoc(doc(db('pending'),'users/pending'),{isVerified:true})); });
test('owner cannot change UID or assign a clinician unilaterally', async () => { await assertFails(updateDoc(doc(db('parent1'),'users/parent1'),{uid:'admin'})); await assertFails(updateDoc(doc(db('parent1'),'users/parent1'),{assignedNakesId:'nakes2'})); });
test('new user can create parent profile but not administrator', async () => { await assertSucceeds(setDoc(doc(db('newparent'),'users/newparent'),user('newparent','orang_tua'))); await assertFails(setDoc(doc(db('newadmin'),'users/newadmin'),user('newadmin','admin'))); });
test('new nakes cannot self-verify', () => assertFails(setDoc(doc(db('newnakes'),'users/newnakes'),user('newnakes','nakes',{isVerified:true}))));
test('owner can update own presence but not another user presence', async () => { await assertSucceeds(updateDoc(doc(db('parent1'),'users/parent1'),{isOnline:true,lastActive:serverTimestamp()})); await assertFails(updateDoc(doc(db('parent1'),'users/parent2'),{isOnline:true})); });
test('legacy assignments need admin approval before the clinician can read screening data', async () => {
  const child = doc(db('nakes1'), 'childProfiles/child3');
  await assertFails(getDoc(child));
  await assertFails(updateDoc(doc(db('nakes1'), 'users/unassigned'), { approvedNakesId:'nakes1' }));
  await assertFails(updateDoc(doc(db('unassigned'), 'users/unassigned'), { approvedNakesId:'nakes1' }));
  await assertSucceeds(updateDoc(doc(db('admin'), 'users/unassigned'), { approvedNakesId:'nakes1' }));
  await assertSucceeds(getDoc(child));
});
test('a deleted account cannot recreate a profile with its old identity', () =>
  assertFails(setDoc(doc(db('deleted'), 'users/deleted'), user('deleted', 'orang_tua'))));
test('parent cannot read other parent profile', () => assertFails(getDoc(doc(db('parent1'),'users/parent2'))));
test('clinician can list only their approved parents', async () => {
  const users = collection(db('nakes1'), 'users');
  await assertSucceeds(getDocs(query(users, where('role','==','orang_tua'), where('approvedNakesId','==','nakes1'))));
  await assertFails(getDocs(query(users, where('role','==','orang_tua'))));
});
test('only participants can read a message', async () => { await assertSucceeds(getDoc(doc(db('parent1'),'messages/message1'))); await assertFails(getDoc(doc(db('parent2'),'messages/message1'))); });
test('chat query constrained to participant is permitted', () => assertSucceeds(getDocs(query(collection(db('parent1'),'messages'),and(where('chatId','==','nakes1_parent1'),or(where('senderId','==','parent1'),where('receiverId','==','parent1'))),orderBy('createdAt','asc')))));
test('messages cannot forge sender or contact unassigned clinician', async () => {
  const data={chatId:'nakes1_parent1',senderId:'parent1',receiverId:'nakes1',text:'hello',createdAt:serverTimestamp(),read:false};
  await assertSucceeds(setDoc(doc(db('parent1'),'messages/new1'),data));
  await assertFails(setDoc(doc(db('parent2'),'messages/new2'),data));
  await assertFails(setDoc(doc(db('parent2'),'messages/new3'),{...data,senderId:'parent2',chatId:'nakes1_parent2'}));
});
test('only receiver can mark a message read; text is immutable', async () => { await assertFails(updateDoc(doc(db('parent1'),'messages/message1'),{read:true})); await assertSucceeds(updateDoc(doc(db('nakes1'),'messages/message1'),{read:true})); await assertFails(updateDoc(doc(db('nakes1'),'messages/message1'),{text:'changed'})); });
test('parent can save result only for own child', async () => {
  const data={userId:'parent1',profileId:'child1',ageCategory:'3_bulan',answers:Object.fromEntries(Array.from({length:10},(_,i)=>[`q_3_${i+1}`,1])),totalScore:10,createdAt:serverTimestamp()};
  await assertSucceeds(setDoc(doc(db('parent1'),'questionnaireResults/new1'),data));
  await assertFails(setDoc(doc(db('parent1'),'questionnaireResults/new2'),{...data,profileId:'child2'}));
});
test('clinician cannot overwrite patient measurements', () => assertFails(updateDoc(doc(db('nakes1'),'childProfiles/child1'),{weightKg:50,updatedAt:serverTimestamp()})));

test('announcements can be read by signed-in users but only written by admin', async () => {
  const payload = { title:'Info Posyandu', body:'Jadwal bulan ini', level:'info', startsAt:'2026-01-01T00:00:00Z', endsAt:'2026-12-31T00:00:00Z', createdBy:'admin' };
  await assertSucceeds(setDoc(doc(db('admin'),'announcements/ann1'), payload));
  await assertFails(setDoc(doc(db('parent1'),'announcements/ann2'), { ...payload, createdBy:'parent1' }));
  await assertSucceeds(getDoc(doc(db('parent1'),'announcements/ann1')));
});

test('supportTickets and dataRequests restrict access to owner or admin', async () => {
  await assertSucceeds(setDoc(doc(db('parent1'),'supportTickets/t1'), { userId:'parent1', subject:'Bantuan', message:'Detail masalah', status:'open' }));
  await assertFails(getDoc(doc(db('parent2'),'supportTickets/t1')));
  await assertSucceeds(getDoc(doc(db('admin'),'supportTickets/t1')));
  await assertFails(updateDoc(doc(db('parent1'),'supportTickets/t1'), { status:'resolved' }));
  await assertSucceeds(updateDoc(doc(db('admin'),'supportTickets/t1'), { status:'resolved' }));

  await assertSucceeds(setDoc(doc(db('parent1'),'dataRequests/dr1'), { userId:'parent1', type:'export', status:'pending' }));
  await assertFails(getDoc(doc(db('parent2'),'dataRequests/dr1')));
  await assertSucceeds(getDoc(doc(db('admin'),'dataRequests/dr1')));
});

test('single admin cannot suspend or demote themselves in Firestore rules', async () => {
  await assertFails(updateDoc(doc(db('admin'),'users/admin'), { status:'suspended' }));
  await assertFails(updateDoc(doc(db('admin'),'users/admin'), { role:'orang_tua' }));
  await assertSucceeds(updateDoc(doc(db('admin'),'users/parent1'), { status:'suspended' }));
});

test('suspension blocks profile, child data, chat, and support access for an existing session', async () => {
  const parent = db('parent1');
  await assertSucceeds(updateDoc(doc(db('admin'), 'users/parent1'), { status:'suspended' }));
  await assertFails(getDoc(doc(parent, 'users/parent1')));
  await assertFails(getDoc(doc(parent, 'childProfiles/child1')));
  await assertFails(getDoc(doc(parent, 'messages/message1')));
  await assertFails(setDoc(doc(parent, 'supportTickets/t2'), { userId:'parent1', subject:'Bantuan', message:'Detail masalah', status:'open' }));
});

test('a reactivated account must use a new session', async () => {
  await assertSucceeds(updateDoc(doc(db('admin'), 'users/parent1'), { status: 'active', sessionsRevokedAt: 1000 }));
  const oldSession = db('parent1', 'password', 500);
  const newSession = db('parent1', 'password', 2000);
  await assertFails(getDoc(doc(oldSession, 'childProfiles/child1')));
  await assertSucceeds(getDoc(doc(newSession, 'childProfiles/child1')));
});

test('content overrides are readable by signed-in users and writable only by admin', async () => {
  await assertSucceeds(setDoc(doc(db('admin'),'content/sesuai'), { title:'Test', status:'published', version:1 }));
  await assertFails(setDoc(doc(db('parent1'),'content/sesuai'), { title:'Hack', status:'published', version:2 }));
  await assertSucceeds(getDoc(doc(db('parent1'),'content/sesuai')));
});

test('parents cannot read private nakes user documents (email/SIP), only sanitized nakesDirectory', async () => {
  await assertFails(getDoc(doc(db('parent1'), 'users/nakes1')));
  await assertSucceeds(setDoc(doc(db('admin'), 'nakesDirectory/nakes1'), {
    uid: 'nakes1',
    name: 'Dr. Nakes Satu',
    regency: 'Surakarta',
    isVerified: true,
    isOnline: true,
  }));
  await assertSucceeds(getDoc(doc(db('parent1'), 'nakesDirectory/nakes1')));
  await assertFails(setDoc(doc(db('admin'), 'nakesDirectory/nakes2'), {
    uid: 'nakes2',
    name: 'Dr. Leak',
    email: 'leak@test.invalid',
    sip: 'SIP-SECRET',
    isVerified: true,
  }));
  await assertSucceeds(setDoc(doc(db('nakes1'), 'nakesDirectory/nakes1'), {
    uid: 'nakes1',
    name: 'Dr. Nakes Satu',
    isVerified: true,
    isOnline: false,
  }));
  await assertFails(setDoc(doc(db('parent1'), 'nakesDirectory/nakes1'), {
    uid: 'nakes1',
    name: 'Spoofed',
    isVerified: true,
  }));
});

test('childTasks restrict writes to parent owner and allow read by approved nakes', async () => {
  const taskPayload = {
    userId: 'parent1',
    profileId: 'child1',
    title: 'Latih duduk mandiri',
    description: 'Lakukan 10 menit per hari',
    category: 'gerak_kasar',
    frequency: 'harian',
    source: 'auto_kpsp',
    completed: false,
    updatedAt: serverTimestamp(),
  };
  await assertSucceeds(setDoc(doc(db('parent1'), 'childTasks/task1'), taskPayload));
  await assertFails(setDoc(doc(db('parent1'), 'childTasks/task_foreign'), { ...taskPayload, profileId: 'child2' }));
  await assertSucceeds(getDoc(doc(db('nakes1'), 'childTasks/task1')));
  await assertFails(getDoc(doc(db('nakes2'), 'childTasks/task1')));
  await assertFails(getDoc(doc(db('parent2'), 'childTasks/task1')));
});

test('parent can enqueue followUps only for own high-risk (<7) screening result', async () => {
  await environment.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'questionnaireResults/risk1'), {
      userId: 'parent1',
      profileId: 'child1',
      ageCategory: '12_bulan',
      answers: {},
      totalScore: 5,
      createdAt: new Date(),
    });
  });
  await assertSucceeds(setDoc(doc(db('parent1'), 'followUps/risk1'), {
    resultId: 'risk1',
    userId: 'parent1',
    profileId: 'child1',
    assignedNakesId: 'nakes1',
    status: 'assigned_pending',
    lastActionAt: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(db('parent1'), 'followUps/result1'), {
    resultId: 'result1',
    userId: 'parent1',
    profileId: 'child1',
    status: 'unassigned',
    lastActionAt: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(db('parent2'), 'followUps/risk1'), {
    resultId: 'risk1',
    userId: 'parent2',
    profileId: 'child2',
    status: 'unassigned',
    lastActionAt: serverTimestamp(),
  }));
});

test('childImmunizations allows owner CRUD and approved nakes read only', async () => {
  const immPayload = {
    userId: 'parent1',
    profileId: 'child1',
    vaccineCode: 'BCG',
    vaccineName: 'BCG',
    category: 'dasar',
    administeredDate: '2026-02-10',
    facility: 'Puskesmas Melati',
    updatedAt: serverTimestamp(),
  };
  await assertSucceeds(setDoc(doc(db('parent1'), 'childImmunizations/child1_BCG'), immPayload));
  await assertFails(setDoc(doc(db('parent1'), 'childImmunizations/foreign_BCG'), { ...immPayload, profileId: 'child2' }));
  await assertSucceeds(getDoc(doc(db('nakes1'), 'childImmunizations/child1_BCG')));
  await assertFails(getDoc(doc(db('nakes2'), 'childImmunizations/child1_BCG')));
  await assertFails(getDoc(doc(db('parent2'), 'childImmunizations/child1_BCG')));
});

test('Phase 3: calls, clinicalNotes, and appointments enforce strict carePair isolation', async () => {
  // WebRTC call signaling allowed only between carePair
  await assertSucceeds(setDoc(doc(db('parent1'), 'calls/call1'), {
    chatId: 'nakes1_parent1',
    callerId: 'parent1',
    calleeId: 'nakes1',
    type: 'video',
    status: 'ringing',
  }));
  await assertFails(setDoc(doc(db('parent1'), 'calls/call_unapproved'), {
    chatId: 'nakes2_parent1',
    callerId: 'parent1',
    calleeId: 'nakes2',
    type: 'audio',
    status: 'ringing',
  }));
  await assertSucceeds(getDoc(doc(db('nakes1'), 'calls/call1')));
  await assertFails(getDoc(doc(db('nakes2'), 'calls/call1')));

  // SOAP clinicalNotes: assigned nakes creates; parent reads only when sharedWithParent == true
  await assertSucceeds(setDoc(doc(db('nakes1'), 'clinicalNotes/note_shared'), {
    userId: 'parent1',
    profileId: 'child1',
    childName: 'Anak 1',
    nakesId: 'nakes1',
    nakesName: 'Bidan A',
    subjective: 'Nafsu makan baik',
    objective: 'BB 9.5 kg',
    assessment: 'Tumbuh kembang sesuai',
    plan: 'Lanjutkan stimulasi harian',
    sharedWithParent: true,
  }));
  await assertSucceeds(setDoc(doc(db('nakes1'), 'clinicalNotes/note_private'), {
    userId: 'parent1',
    profileId: 'child1',
    childName: 'Anak 1',
    nakesId: 'nakes1',
    nakesName: 'Bidan A',
    assessment: 'Evaluasi internal',
    plan: 'Pantau bulan depan',
    sharedWithParent: false,
  }));
  await assertSucceeds(getDoc(doc(db('parent1'), 'clinicalNotes/note_shared')));
  await assertFails(getDoc(doc(db('parent1'), 'clinicalNotes/note_private')));
  await assertFails(getDoc(doc(db('nakes2'), 'clinicalNotes/note_shared')));

  // Appointments: parent books with assigned nakes; assigned nakes confirms
  await assertSucceeds(setDoc(doc(db('parent1'), 'appointments/appt1'), {
    parentId: 'parent1',
    nakesId: 'nakes1',
    scheduledDate: '2026-12-15',
    timeSlot: '09:00',
    mode: 'video',
    topic: 'Evaluasi KPSP',
    status: 'pending',
  }));
  await assertFails(setDoc(doc(db('parent1'), 'appointments/appt_foreign'), {
    parentId: 'parent1',
    nakesId: 'nakes2',
    scheduledDate: '2026-12-15',
    timeSlot: '09:00',
    mode: 'chat',
    topic: 'Test',
    status: 'pending',
  }));
});
