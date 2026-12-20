// B10 staff MFA screens (board 2026-12-19-staff-mfa-design.html): the pure helpers of src/staff/staffMfa.ts and static checks of the
// screens and their wiring. Fixtures only: a real TOTP set-up, a real verify and the rendered screens on iOS 15 are not proven here.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  announceStaffMfa, classifyVerifyError, COMPROMISE_RESET_NOTE, DEVICE_LIST_CHANGED, DEVICE_LIST_FAILED, factorDay, gateStep, groupSecret,
  isStaffMfaCode, lostDeviceMessage, nextFactorName, normalizeCode, pickFactor, readResetLog, readStaffMfaStatus, resetConfirmed,
  resetConsequence, resetDoneMessage, resetErrorMessage, resetLogLine, resetReasons, sameFactorIds, STAFF_MFA_EVENT, stepForCode,
  uiBackoffSeconds, verifiedTotpChoices, verifyMessages, vnStamp, WRONG_DEVICE_HINT,
} from '../src/staff/staffMfa.ts';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const status = (over = {}) => ({ mfa: { enrolled: 0, aal: 'aal1', role: 'teacher', required: true, verified: false, reset: false, ...over } });

test('status shape: only a well-formed answer is used; anything else lets the server decide', () => {
  assert.deepEqual(readStaffMfaStatus(status()), { enrolled: 0, aal: 'aal1', role: 'teacher', required: true, verified: false, reset: false });
  assert.equal(readStaffMfaStatus(status({ reset: undefined })).reset, false);
  for (const bad of [null, {}, { mfa: [] }, status({ enrolled: -1 }), status({ enrolled: 1.5 }), status({ aal: 'aal3' }), status({ role: 'admin' }), status({ required: 'true' }), status({ verified: 1 })]) {
    assert.equal(readStaffMfaStatus(bad), null, JSON.stringify(bad));
  }
});

test('which screen: clear when off, verified or unknown; challenge with a device; set-up (or after-reset set-up) without one', () => {
  const s = over => readStaffMfaStatus(status(over));
  assert.equal(gateStep(null), 'clear');
  assert.equal(gateStep(s({ required: false })), 'clear');
  assert.equal(gateStep(s({ verified: true, aal: 'aal2', enrolled: 1 })), 'clear');
  assert.equal(gateStep(s({ enrolled: 2 })), 'challenge');
  assert.equal(gateStep(s({ enrolled: 1, aal: 'aal2', reset: true })), 'challenge', 'an aal2 token older than a reset still needs a fresh code');
  assert.equal(gateStep(s({})), 'enroll');
  assert.equal(gateStep(s({ reset: true })), 'reset-enroll');
  assert.equal(stepForCode('mfa_required'), 'challenge');
  assert.equal(stepForCode('mfa_enrollment_required'), 'enroll');
  assert.equal(isStaffMfaCode('mfa_required') && isStaffMfaCode('mfa_enrollment_required'), true);
  assert.equal(isStaffMfaCode('owner_access_required'), false);
});

test('a refusal is announced to the open screen; other codes are not', () => {
  const seen = [];
  const target = new EventTarget();
  globalThis.window = target;
  target.addEventListener(STAFF_MFA_EVENT, event => seen.push(event.detail.code));
  try {
    announceStaffMfa('mfa_required');
    announceStaffMfa('owner_access_required');
    announceStaffMfa('');
    announceStaffMfa('mfa_enrollment_required');
  } finally { delete globalThis.window; }
  assert.deepEqual(seen, ['mfa_required', 'mfa_enrollment_required']);
  assert.doesNotThrow(() => announceStaffMfa('mfa_required'), 'no window (server render, tests): nothing happens');
});

test('code box and manual key', () => {
  assert.equal(normalizeCode('123 456'), '123456');
  assert.equal(normalizeCode('12-34-56-78'), '123456');
  assert.equal(normalizeCode('abc'), '');
  assert.equal(groupSecret('abcdefghijklmnop'), 'ABCD EFGH IJKL MNOP');
  assert.equal(groupSecret('ABCD EFGH IJ'), 'ABCD EFGH IJ');
});

test('verify errors: wrong, then the clock hint from the second miss, a pause (never a lock), network keeps the code unused', () => {
  const failed = { name: 'AuthApiError', status: 422, code: 'mfa_verification_failed' };
  assert.equal(classifyVerifyError(failed, 1), 'wrong');
  assert.equal(classifyVerifyError(failed, 2), 'expired');
  assert.equal(classifyVerifyError({ status: 400, code: 'mfa_challenge_expired' }, 1), 'expired');
  assert.equal(classifyVerifyError({ status: 429, code: 'over_request_rate_limit' }, 1), 'locked');
  assert.equal(classifyVerifyError({ status: 403, code: 'mfa_verification_rejected' }, 1), 'locked');
  assert.equal(classifyVerifyError({ name: 'AuthRetryableFetchError', status: 0 }, 1), 'network');
  assert.equal(classifyVerifyError(new TypeError('Failed to fetch'), 1), 'network');
  assert.equal(classifyVerifyError({ status: 422, code: 'mfa_totp_verify_not_enabled' }, 1), 'wrong', 'a disabled verifier answers 422 as well; the message stays honest');
  assert.equal(classifyVerifyError({ status: 500 }, 1), 'unavailable');
  // B11 finding 5: nothing MCY builds enforces a 15-minute pause (it depends on Supabase's own limits, unverified), so no fixed time.
  assert.match(verifyMessages.locked, /thử lại sau ít phút/);
  assert.doesNotMatch(verifyMessages.locked, /15 phút/);
  assert.doesNotMatch(verifyMessages.locked, /vĩnh viễn|khóa tài khoản/);
  assert.match(verifyMessages.network, /chưa bị dùng/);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(uiBackoffSeconds), [0, 0, 0, 5, 15, 60, 60]);
});

test('lost device and reset copy: no code or key, the self-reset rule in words, typed confirmation', () => {
  assert.equal(lostDeviceMessage('teacher'), 'Tôi mất thiết bị xác minh 2 bước, nhờ Owner đặt lại.');
  assert.equal(lostDeviceMessage('owner'), 'Tôi mất thiết bị xác minh 2 bước, nhờ Owner dự phòng đặt lại.');
  assert.deepEqual(resetReasons.map(r => r.id), ['lost_device', 'changed_device', 'suspected_compromise']);
  for (const typed of ['ĐẶT LẠI', ' đặt  lại ', 'ĐẶT LẠI'.normalize('NFD'), 'Đặt Lại']) assert.equal(resetConfirmed(typed), true, typed);
  for (const typed of ['DAT LAI', 'ĐẶT', 'ĐẶT LẠI!', '']) assert.equal(resetConfirmed(typed), false, typed);
  assert.match(resetErrorMessage('staff_mfa_self_reset'), /Owner dự phòng/);
  assert.match(resetErrorMessage('staff_mfa_reset_limit'), /10 lần/);
  assert.match(resetErrorMessage('mfa_required'), /chưa xác minh bước 2/);
  assert.match(resetErrorMessage('whatever'), /Chưa đặt lại được/);
});

test('log lines use roster names and Vietnam time; unknown ids stay anonymous', () => {
  assert.equal(vnStamp('2026-12-19T07:05:00Z'), '19/12/2026 14:05');
  assert.equal(vnStamp('nope'), '—');
  assert.equal(factorDay('2026-12-19T20:00:00Z'), '20/12/2026');
  const items = readResetLog({ items: [
    { id: 'r1', actor_id: 'o', target_id: 't1', reason: 'lost_device', status: 'completed', created_at: '2026-12-19T07:05:00Z', finished_at: '2026-12-19T07:05:02Z' },
    { id: 'r2', target_id: null, reason: 'suspected_compromise', status: 'failed', created_at: '2026-12-19T08:00:00Z', finished_at: null },
    { bad: true },
  ] });
  assert.equal(items.length, 2);
  const names = { t1: 'Giáo viên Ví dụ A' };
  const name = id => (id && names[id]) || 'một tài khoản nhân sự';
  assert.equal(resetLogLine(items[0], name), '19/12/2026 14:05 · Owner đặt lại cho Giáo viên Ví dụ A · lý do: mất thiết bị');
  assert.equal(resetLogLine(items[1], name), '19/12/2026 15:00 · Owner đặt lại cho một tài khoản nhân sự · lý do: nghi ngờ bị lộ · chưa xong');
  const line = status => resetLogLine({ ...items[0], status }, name);
  assert.match(line('partial'), / · chưa xong, đã gỡ một phần thiết bị$/);
  assert.match(line('unknown'), / · chưa rõ kết quả, hãy kiểm tra lại thiết bị của người này$/);
  assert.match(line('started'), / · đang xử lý$/);
  assert.equal(readResetLog({}), null);
  assert.equal(items[0].late_factors_removed, 0);
  assert.equal(resetLogLine({ ...items[0], late_factors_removed: 2 }, name), '19/12/2026 14:05 · Owner đặt lại cho Giáo viên Ví dụ A · lý do: mất thiết bị · đã gỡ thêm 2 thiết bị đăng ký muộn');
  assert.equal(resetLogLine({ ...items[0], late_factors_removed: 0 }, name), resetLogLine(items[0], name));
  assert.match(resetLogLine({ ...items[0], status: 'partial', late_factors_removed: 1 }, name), / · chưa xong, đã gỡ một phần thiết bị · đã gỡ thêm 1 thiết bị đăng ký muộn$/);
  assert.equal(readResetLog({ items: [{ id: 'x', reason: 'lost_device', status: 'completed', created_at: '2026-12-19T07:05:00Z', late_factors_removed: 'many' }] })[0].late_factors_removed, 0);
  assert.equal(readResetLog({ items: [{ id: 'x', reason: 'lost_device', status: 'completed', created_at: '2026-12-19T07:05:00Z' }] })[0].late_factors_removed, 0);
  assert.equal(nextFactorName([]), 'Ứng dụng xác thực 1');
  assert.equal(nextFactorName(['Ứng dụng xác thực 1', null]), 'Ứng dụng xác thực 2');
});

test('sign-in with several devices: every verified authenticator is offered, oldest first, with a readable name', () => {
  const totp = [
    { id: 'f-b', friendly_name: 'Ứng dụng xác thực 2', status: 'verified', factor_type: 'totp', created_at: '2026-12-19T09:00:00Z' },
    { id: 'f-x', friendly_name: 'Dở dang', status: 'unverified', factor_type: 'totp', created_at: '2026-12-19T10:00:00Z' },
    { id: 'f-a', friendly_name: 'Ứng dụng xác thực 1', status: 'verified', factor_type: 'totp', created_at: '2026-12-19T01:00:00Z' },
    { id: 'f-c', friendly_name: '', status: 'verified', factor_type: 'totp', created_at: '2026-12-20T01:00:00Z' },
    { id: 'f-p', friendly_name: 'Điện thoại', status: 'verified', factor_type: 'phone', created_at: '2026-12-20T02:00:00Z' },
  ];
  assert.deepEqual(verifiedTotpChoices(totp), [
    { id: 'f-a', label: 'Ứng dụng xác thực 1', day: '19/12/2026' },
    { id: 'f-b', label: 'Ứng dụng xác thực 2', day: '19/12/2026' },
    { id: 'f-c', label: 'Ứng dụng xác thực 3', day: '20/12/2026' },
  ]);
  assert.deepEqual(verifiedTotpChoices(null), []);
  assert.match(WRONG_DEVICE_HINT, /đúng thiết bị/);
});

test('the secret stays in page memory: no log, storage, analytics or error report in the MFA screens', async () => {
  for (const file of ['src/staff/StaffMfaGate.tsx', 'src/staff/staffMfa.ts']) {
    const source = (await read(file)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // code, not the comments that state the rule
    for (const banned of [/console\./, /localStorage/, /sessionStorage/, /indexedDB/, /sendBeacon/, /trackEvent|mcy-measure|analytics/i, /JSON\.stringify\([^)]*(secret|uri|qr)/i]) {
      assert.doesNotMatch(source, banned, `${file}: ${banned}`);
    }
  }
  const gate = await read('src/staff/StaffMfaGate.tsx');
  assert.match(gate, /autoComplete="one-time-code"/);
  assert.match(gate, /inputMode="numeric"/);
  assert.match(gate, /role="alert"/);
  assert.match(gate, /hoặc ứng dụng tương tự/);
  assert.doesNotMatch(gate, /15 phút/);
  assert.match(gate, /<fieldset className="smfa-reasons smfa-choose-device">/, 'several devices: a radio group, not the first one silently');
  assert.doesNotMatch(gate, /totp\?\.\[0\]/);
  assert.doesNotMatch(gate, /backup code|mã dự phòng tự làm/i);
});

test('wiring: both workspaces read nothing before the gate, refusals reopen it, the learner app never loads it', async () => {
  const teacher = await read('src/staff/teacher.tsx');
  assert.match(teacher, /if \(!mfaCleared\) \{ setAccessState\("unknown"\); return; \}/);
  assert.match(teacher, /\[sessionUserId, mfaCleared, workspaceLoad\]/);
  assert.match(teacher, /session && mfaCleared && <main className="teacher-main">/);
  assert.match(teacher, /announceStaffMfa\(code\)/);
  assert.match(teacher, /<StaffMfaDevices key=/);
  const owner = await read('src/staff/owner.tsx');
  assert.match(owner, /!sessionUserId \|\| !backendConfigured \|\| !mfaCleared/);
  assert.match(owner, /session && mfaCleared && <main className="owner-main">/);
  assert.match(await read('src/staff/useControlPlane.ts'), /announceStaffMfa\(code\)/);
  const roster = await read('src/staff/TeacherRosterPanel.tsx');
  assert.match(roster, /StaffMfaResetDialog/);
  assert.match(roster, /t\.role_active && <button/);
  for (const file of ['src/staff/teacher.tsx', 'src/staff/owner.tsx', 'src/staff/TeacherRosterPanel.tsx']) {
    assert.doesNotMatch(await read(file), /import\s+[^;]*from\s+"\.\/StaffMfaGate"/, `${file} loads the MFA screens lazily`);
  }
  const learner = [];
  const walk = async dir => {
    for (const entry of await readdir(new URL(`../${dir}`, import.meta.url), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) { if (rel !== 'src/staff') await walk(rel); } else if (/\.(tsx?|css)$/.test(entry.name)) learner.push(rel);
    }
  };
  await walk('src');
  for (const file of learner) assert.doesNotMatch(await read(file), /staffMfa|StaffMfaGate|staff-mfa/, `${file} (outside src/staff) must not reach the MFA screens`);
});

test('the MFA stylesheet keeps iOS 15 and the 375px column', async () => {
  const css = (await read('src/staff/staff-mfa.css')).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const banned of [/:has\(/, /@container/, /@layer/, /color-mix/, /\b\d+d?v[hw]\b|dvh|svh|lvh/, /\binert\b/, /&[\s.:]/]) assert.doesNotMatch(css, banned, String(banned));
  assert.match(css, /\.smfa-page \{[^}]*max-width: 440px/);
  assert.match(css, /min-height: 44px/);
  assert.match(css, /\.smfa-field input \{[^}]*font-size: 16px/);
});

test('round-2 finding 5: the device used for a code is the one chosen, or the only one; a changed list asks again, never the oldest', () => {
  const a = { id: 'f-a', label: 'Ứng dụng xác thực 1', day: '19/12/2026' };
  const b = { id: 'f-b', label: 'Ứng dụng xác thực 2', day: '19/12/2026' };
  const c = { id: 'f-c', label: 'Ứng dụng xác thực 3', day: '20/12/2026' };
  assert.deepEqual(pickFactor([a, b], 'f-b'), { id: 'f-b' });
  assert.deepEqual(pickFactor([a], null), { id: 'f-a' }, 'one device: nothing to choose');
  assert.deepEqual(pickFactor([a], 'f-b'), { id: 'f-a' }, 'the chosen one was removed and only one is left: that one shows the code');
  assert.deepEqual(pickFactor([a, c], 'f-b'), { problem: 'choose' }, 'same count, different devices: ask, do not use the oldest');
  assert.deepEqual(pickFactor([a, b], null), { problem: 'choose' }, 'several devices and none chosen (the list read failed on open)');
  assert.deepEqual(pickFactor([], 'f-a'), { problem: 'none' });
  assert.equal(sameFactorIds([a, b], [a, b]), true);
  assert.equal(sameFactorIds([a, b], [a, c]), false, 'ids, not counts');
  assert.equal(sameFactorIds([a, b], [b, a]), true, 'order does not matter');
  assert.equal(sameFactorIds([a], [a, b]), false);
  assert.match(DEVICE_LIST_FAILED, /Chưa đọc được danh sách thiết bị/);
  assert.match(DEVICE_LIST_CHANGED, /chọn/);
});

test('round-2 findings 1 and 4: reset copy is honest about what a reset does and does not end', () => {
  for (const who of ['teacher', 'owner']) {
    const text = resetConsequence(who);
    assert.doesNotMatch(text, /đăng xuất khỏi mọi thiết bị/, 'existing access tokens live until they expire');
    assert.match(text, /bị chặn trong workspace ngay/);
    assert.match(text, /khoảng 1 giờ/);
    assert.match(text, /thiết lập lại thiết bị xác thực/);
  }
  assert.match(resetConsequence('owner'), /^Owner này/);
  assert.match(resetConsequence('teacher'), /^Giáo viên này/);
  // Suspected compromise: the reset alone does not remove someone who knows the password or reads the mailbox.
  assert.match(COMPROMISE_RESET_NOTE, /mật khẩu/);
  assert.match(COMPROMISE_RESET_NOTE, /email/);
  assert.match(COMPROMISE_RESET_NOTE, /chưa chặn được/);
  assert.match(resetErrorMessage('staff_mfa_reset_unchecked'), /đặt lại thêm một lần/);
  assert.doesNotMatch(resetErrorMessage('staff_mfa_reset_in_progress'), /hai phút/, 'the stale rule now waits seven minutes');
  assert.equal(resetDoneMessage('2026-12-19T07:05:00Z', 0), 'Đã đặt lại. Đã ghi nhật ký lúc 19/12/2026 14:05.');
  assert.match(resetDoneMessage('2026-12-19T07:05:00Z', 1), /thiết bị mới được thêm trong lúc đặt lại/);
  assert.match(resetDoneMessage('2026-12-19T07:05:00Z', 1), /mật khẩu/);
});

test('round-2 finding 5: the device chooser blocks a submit it cannot place and keeps the wrong-device hint inside the alert', async () => {
  const gate = await read('src/staff/StaffMfaGate.tsx');
  assert.doesNotMatch(gate, /found\.find\(choice => choice\.id === chosen\) \?\? found\[0\]/, 'no silent fall back to the oldest device');
  assert.doesNotMatch(gate, /found\.length !== choices\.length/, 're-sync compares ids, not counts');
  assert.match(gate, /pickFactor\(/);
  assert.match(gate, /sameFactorIds\(/);
  assert.match(gate, /<Problem problem=\{attempts\.problem\} wait=\{attempts\.wait\} hint=/, 'the hint is passed into the alert region');
  assert.match(gate, /COMPROMISE_RESET_NOTE/);
  assert.match(gate, /resetConsequence\(who\)/);
});
