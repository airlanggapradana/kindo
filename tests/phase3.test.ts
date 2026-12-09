import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFileSize,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_OR_PDF_BYTES,
  normalizeMimeType,
  sanitizeStorageFileName,
  validateChatAttachment,
} from '../src/lib/chatMedia.ts';
import {
  canTransitionAppointmentStatus,
  DEFAULT_PRACTICE_SCHEDULE,
  formatPracticeSchedule,
  generateTimeSlots,
  isDateMatchingPracticeDays,
  resolveIceServers,
} from '../src/lib/teleconsultation.ts';

test('validateChatAttachment enforces allowed MIME types and size limits', () => {
  // Valid JPEG, PNG, PDF, and WebM voice note
  const jpg = validateChatAttachment({ name: 'kms.jpg', type: 'image/jpeg', size: 120_000 });
  assert.equal(jpg.ok, true);
  assert.equal(jpg.type, 'image');

  const pdf = validateChatAttachment({ name: 'hasil.pdf', type: 'application/pdf', size: 1_500_000 });
  assert.equal(pdf.ok, true);
  assert.equal(pdf.type, 'pdf');

  const opus = validateChatAttachment({ name: 'voice.webm', type: 'audio/webm;codecs=opus', size: 450_000 });
  assert.equal(opus.ok, true);
  assert.equal(opus.type, 'audio');
  assert.equal(opus.normalizedMime, 'audio/webm');

  // Oversized image / audio rejected
  const hugeImg = validateChatAttachment({ name: 'big.png', type: 'image/png', size: MAX_IMAGE_OR_PDF_BYTES + 1 });
  assert.equal(hugeImg.ok, false);

  const hugeAudio = validateChatAttachment({ name: 'long.webm', type: 'audio/webm', size: MAX_AUDIO_BYTES + 1 });
  assert.equal(hugeAudio.ok, false);

  // Disallowed executable / HTML MIME rejected
  const script = validateChatAttachment({ name: 'evil.html', type: 'text/html', size: 512 });
  assert.equal(script.ok, false);

  // Empty file rejected
  const empty = validateChatAttachment({ name: 'empty.pdf', type: 'application/pdf', size: 0 });
  assert.equal(empty.ok, false);
});

test('sanitizeStorageFileName, normalizeMimeType, and formatFileSize format cleanly', () => {
  assert.equal(normalizeMimeType('Audio/OGG; codecs=opus'), 'audio/ogg');
  assert.equal(sanitizeStorageFileName('Foto KMS Anak (12 bln)!.jpg'), 'Foto_KMS_Anak_12_bln_.jpg');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.0 MB');
});

test('teleconsultation practice schedule formats hours, generates slots, and matches weekdays', () => {
  assert.equal(formatPracticeSchedule(DEFAULT_PRACTICE_SCHEDULE, false), 'Senin - Jumat, 08:00 - 15:00 WIB');
  assert.equal(formatPracticeSchedule(DEFAULT_PRACTICE_SCHEDULE, true), 'Mon - Fri, 08:00 - 15:00 WIB');

  const slots = generateTimeSlots({
    days: ['Sen', 'Rab'],
    startTime: '08:00',
    endTime: '10:00',
    slotMinutes: 30,
  });
  assert.deepEqual(slots, ['08:00', '08:30', '09:00', '09:30']);

  // 2026-12-07 is Monday (Sen), 2026-12-06 is Sunday (Min)
  assert.equal(isDateMatchingPracticeDays('2026-12-07', DEFAULT_PRACTICE_SCHEDULE), true);
  assert.equal(isDateMatchingPracticeDays('2026-12-06', DEFAULT_PRACTICE_SCHEDULE), false);
});

test('canTransitionAppointmentStatus enforces role-based state machine', () => {
  assert.equal(canTransitionAppointmentStatus('orang_tua', 'pending', 'cancelled'), true);
  assert.equal(canTransitionAppointmentStatus('orang_tua', 'pending', 'confirmed'), false);
  assert.equal(canTransitionAppointmentStatus('orang_tua', 'completed', 'cancelled'), false);

  assert.equal(canTransitionAppointmentStatus('nakes', 'pending', 'confirmed'), true);
  assert.equal(canTransitionAppointmentStatus('nakes', 'confirmed', 'completed'), true);
  assert.equal(canTransitionAppointmentStatus('nakes', 'pending', 'completed'), false);
  assert.equal(canTransitionAppointmentStatus('nakes', 'cancelled', 'confirmed'), false);
});

test('resolveIceServers falls back to STUN defaults and accepts valid TURN JSON override', () => {
  const defaults = resolveIceServers();
  assert.ok(defaults.length >= 2);

  const custom = resolveIceServers('[{"urls":"turn:turn.example.com:3478","username":"u","credential":"p"}]');
  assert.equal(custom.length, 1);
  assert.equal(custom[0].urls, 'turn:turn.example.com:3478');

  const malformed = resolveIceServers('not-json');
  assert.equal(malformed.length, defaults.length);
});
