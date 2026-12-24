// Teacher media agreement screens (plan plans/active/2026-12-20-teacher-media-agreement.md, step 4; boards TM1-TM7, Owner 21/12/2026).
// Offline checks of what the browser spec cannot say cheaply: the invite email carries the one approved line in the approved place,
// the screens take their text from the shared contract (no second copy that could drift), the support address is still the placeholder,
// and the new sources use nothing iOS 15.0 lacks. The screens themselves are exercised in tests/teacher-media-agreement.spec.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { teacherInviteEmailHtml, teacherInviteEmailText, TEACHER_INVITE_AGREEMENT_LINE } from "../supabase/functions/_shared/teacherInviteEmail.ts";
import { TEACHER_MEDIA_AGREEMENT_TEXT } from "../supabase/functions/_shared/teacherMediaAgreementContract.ts";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const FILES = ["src/staff/TeacherAgreementScreen.tsx", "src/staff/TeacherAgreementCard.tsx", "src/staff/TeacherAgreementText.tsx", "src/staff/TeacherAgreementNotices.tsx", "src/staff/teacherAgreementApi.ts", "src/staff/teacher-agreement.css",
  "src/staff/TeacherAgreementHolder.tsx", "src/staff/TeacherWithdrawalList.tsx", "src/staff/teacherAgreementCopy.ts"];

test("the invite email has the approved line once, after the three steps and before the button, in both versions", () => {
  assert.equal(TEACHER_INVITE_AGREEMENT_LINE, "Trước bước 3, trang giảng viên sẽ hỏi bạn có đồng ý cho Một chút yoga dùng hình ảnh của bạn hay không. Bạn đọc và chọn trên trang đó; thư này không hỏi và không cần bạn trả lời.");
  // Without the server switch (the default, and the fail-closed answer) the line is absent from both versions.
  for (const off of [undefined, {}, { agreementNotice: false }]) {
    assert.equal(teacherInviteEmailText(off).includes(TEACHER_INVITE_AGREEMENT_LINE), false);
    assert.equal(teacherInviteEmailHtml(off).includes(TEACHER_INVITE_AGREEMENT_LINE), false);
  }
  const text = teacherInviteEmailText({ agreementNotice: true });
  assert.equal(text.split(TEACHER_INVITE_AGREEMENT_LINE).length, 2);
  assert.ok(text.indexOf("3. ") < text.indexOf(TEACHER_INVITE_AGREEMENT_LINE));
  assert.ok(text.indexOf(TEACHER_INVITE_AGREEMENT_LINE) < text.indexOf("Mở trang giảng viên: "));
  const html = teacherInviteEmailHtml({ agreementNotice: true });
  assert.equal(html.split(TEACHER_INVITE_AGREEMENT_LINE).length, 2);
  assert.ok(html.indexOf("Hệ thống tự nhận lời mời") < html.indexOf(TEACHER_INVITE_AGREEMENT_LINE));
  assert.ok(html.indexOf(TEACHER_INVITE_AGREEMENT_LINE) < html.indexOf(">Mở trang giảng viên</a>"));
  assert.ok(!/(?:mailto:|@[a-z0-9-]+\.[a-z]{2,})/i.test(text.replace("noreply", "")), "no address in the email text");
});

test("the screens read their words from the shared contract and keep none of their own copy of it", () => {
  const screen = read("src/staff/TeacherAgreementScreen.tsx") + read("src/staff/TeacherAgreementCard.tsx") + read("src/staff/TeacherAgreementText.tsx");
  assert.match(screen, /teacherMediaAgreementContract/);
  for (const line of [TEACHER_MEDIA_AGREEMENT_TEXT.title, TEACHER_MEDIA_AGREEMENT_TEXT.intro, TEACHER_MEDIA_AGREEMENT_TEXT.partA.heading, TEACHER_MEDIA_AGREEMENT_TEXT.partB.heading,
    ...TEACHER_MEDIA_AGREEMENT_TEXT.partA.paragraphs, ...TEACHER_MEDIA_AGREEMENT_TEXT.partB.paragraphs, ...TEACHER_MEDIA_AGREEMENT_TEXT.common]) {
    assert.ok(!screen.includes(line), `the screen must not retype: ${line.slice(0, 40)}`);
  }
});

test("the support address is the public contact address of the public pages and no other address is written", () => {
  const all = FILES.map(read).join("\n");
  const PUBLIC = "magicpendigital@gmail.com";
  assert.ok(all.includes(PUBLIC));
  assert.ok(read("public/privacy.html").includes(PUBLIC), "the same address must be the one already on the public pages");
  const found = all.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/g) || [];
  assert.ok(found.every((x) => x === PUBLIC), "no other email address in the new sources");
});

test("the new sources use nothing iOS 15.0 lacks (INC-001)", () => {
  for (const file of FILES) {
    const source = read(file);
    for (const [name, pattern] of [["randomUUID", /crypto\.randomUUID/], [".at(", /\.at\(/], ["structuredClone", /structuredClone/], ["findLast", /findLast/], ["toSorted", /toSorted/],
      ["AbortSignal.timeout", /AbortSignal\.timeout/], ["showModal", /showModal/], ["inert", /\binert\b(?!-)/], ["lookbehind", /\(\?<[=!]/], [":has(", /:has\(/], ["@container", /@container/], ["color-mix", /color-mix/], ["dvh", /\d(?:d|s|l)vh/]]) {
      assert.ok(!pattern.test(source), `${file} uses ${name}`);
    }
  }
  const css = read("src/staff/teacher-agreement.css").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const match of css.matchAll(/([^{}]+)\{/g)) {
    const selectors = match[1].split(",").map(part => part.trim());
    if (selectors.some(part => part.includes(":focus-visible"))) assert.ok(selectors.every(part => part.includes(":focus-visible")), `:focus-visible must not share a rule with other selectors (iOS 15.0-15.3 drop the whole rule): ${match[1].trim()}`);
  }
});

test("a write carries a request id made by the compat helper, never a raw random UUID", () => {
  assert.match(read("src/staff/TeacherAgreementScreen.tsx"), /newId\(\)/);
  assert.match(read("src/staff/TeacherAgreementCard.tsx"), /newId\(\)/);
});

test("a control switched off by the read-only mode never uses the native disabled attribute, so its reason stays reachable", () => {
  for (const file of ["src/staff/TeacherContentPanel.tsx", "src/staff/TeacherHome.tsx", "src/staff/TeacherProfilePanel.tsx", "src/staff/TeacherCertificates.tsx",
    "src/staff/LiveSessionsPanel.tsx", "src/staff/LiveProposalsTeacherPanel.tsx"]) {
    const source = read(file);
    assert.ok(!/(?<![-\w])disabled=\{(?:readOnly\b|[^}]*\|\|\s*readOnly\b)/.test(source), `${file}: use readOnlyProps (aria-disabled + aria-describedby), not disabled={... readOnly}`);
    assert.match(source, /readOnlyProps\(readOnly, (?:"tma-why-|WHY)/);
  }
  const notices = read("src/staff/TeacherAgreementNotices.tsx");
  assert.match(notices, /"aria-disabled": "true", "aria-describedby": reasonId/);
});

test("the status read has a deadline from the compat helper and the page shows a retry notice for a failed read", () => {
  const api = read("src/staff/teacherAgreementApi.ts");
  assert.match(api, /timeoutSignal\(/);
  assert.match(api, /AGREEMENT_STATUS_TIMEOUT_MS/);
  const page = read("src/staff/teacher.tsx");
  assert.match(page, /AgreementProblemNotice/);
  assert.match(page, /agreementReadIsQuiet/);
});

// TM10 (Owner approved 21/12/2026). Before the Edge guard, "Bạn chưa soạn hoặc xuất bản được" was not true and was kept out; the guard now
// refuses those writes (409 media_agreement_required), and the board brings that sentence back word for word. Removal is still never promised:
// the Owner decides lesson by lesson (N1), and "vẫn giữ nguyên" is never said after a withdrawal (N2).
test("the withdraw-A copy is the TM10 text: N1 first, no promise of removal, no 'vẫn giữ nguyên' after a withdrawal", () => {
  const card = read("src/staff/TeacherAgreementCard.tsx");
  assert.ok(card.includes("<p>Owner sẽ xem và quyết định việc gỡ từng bài học đã hiện cho học viên. Bài nào chưa được gỡ thì vẫn hiện cho đến khi Owner quyết.</p>"));
  assert.ok(card.includes("<p>Bạn chưa soạn hoặc xuất bản được cho đến khi đồng ý lại. Rút phần A cũng là rút phần B.</p>"));
  assert.ok(card.indexOf("Owner sẽ xem và quyết định việc gỡ từng bài học") < card.indexOf("Bạn chưa soạn hoặc xuất bản được"));
  assert.ok(!card.includes("sẽ được gỡ khỏi ứng dụng"));
  assert.ok(!card.includes("Bạn đang rút sự đồng ý để Một chút yoga dùng"));
  const notices = read("src/staff/TeacherAgreementNotices.tsx");
  const n2 = "Bạn đã rút phần A của thỏa thuận hình ảnh, nên việc viết bài và xuất bản đã dừng. Owner sẽ xem và quyết định việc gỡ từng bài đã hiện cho học viên. Việc viết bài và xuất bản mở lại khi bạn đồng ý phần A lại.";
  assert.ok(notices.includes(n2));
  assert.ok(!n2.includes("vẫn giữ nguyên"));
  assert.match(notices, /withdrawn\s*\?\s*"Bạn đã rút phần A/);
});

test("every teacher write maps 409 media_agreement_required to the approved reason, never a generic error", async () => {
  const { READ_ONLY_REASON } = await import("../src/staff/teacherAgreementCopy.ts");
  assert.equal(READ_ONLY_REASON, "Mở lại khi bạn đồng ý phần A.");
  for (const file of ["src/staff/TeacherContentPanel.tsx", "src/staff/TeacherProfilePanel.tsx", "src/staff/TeacherPortrait.tsx", "src/staff/TeacherCertificates.tsx",
    "src/staff/TeacherCertificatePublic.tsx", "src/staff/liveClassesStaff.ts", "src/staff/liveProposalsStaff.ts"]) {
    assert.match(read(file), /media_agreement_required: READ_ONLY_REASON/, `${file} maps the guard code`);
  }
  const { liveErrorView } = await import("../src/staff/liveClassesStaff.ts");
  const live = liveErrorView("media_agreement_required", { online: true, role: "teacher", scope: "session" });
  assert.deepEqual([live.message, live.reload, live.forbidden, live.unavailable], [READ_ONLY_REASON, false, false, false]);   // stays in the dialog, typed data kept
  const { proposalErrorView } = await import("../src/staff/liveProposalsStaff.ts");
  const proposal = proposalErrorView("media_agreement_required", { online: true, role: "teacher" });
  assert.deepEqual([proposal.message, proposal.reload, proposal.forbidden, proposal.off], [READ_ONLY_REASON, false, false, false]);
  // The teacher draft save and the shared control-plane hook announce the refusal so the page reads the status again.
  assert.match(read("src/staff/teacher.tsx"), /messageFor\(cause, true\)/);
  assert.match(read("src/staff/useControlPlane.ts"), /announceAgreementRequired\(code\)/);
  assert.match(read("src/staff/TeacherContentPanel.tsx"), /announceAgreementRequired\(code\)/);
  assert.match(read("src/staff/TeacherProfilePanel.tsx"), /announceAgreementRequired\(code\)/);
});

test("the holder page offers no agreement and no teaching menu; the outcome list shows results, never reasons", () => {
  const holder = read("src/staff/TeacherAgreementHolder.tsx");
  assert.ok(holder.includes("Thỏa thuận hình ảnh của bạn"));
  assert.ok(!/Đồng ý|navItem|teacher-sidebar/.test(holder.replace(/\/\/.*$/gm, "")), "no Đồng ý and no teaching menu on the holder page");
  assert.match(holder, /holder onLine=/);
  const list = read("src/staff/TeacherWithdrawalList.tsx");
  assert.ok(!/reason|owner_note|note\b/.test(list.replace(/\/\/.*$/gm, "").replace(/ReadOnlyReason/g, "")), "the list never reads a reason");
  const api = read("src/staff/teacherAgreementApi.ts");
  assert.match(api, /action: "list_my_withdrawal_items"/);
});
