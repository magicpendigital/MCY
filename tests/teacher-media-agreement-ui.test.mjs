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
const FILES = ["src/staff/TeacherAgreementScreen.tsx", "src/staff/TeacherAgreementCard.tsx", "src/staff/TeacherAgreementText.tsx", "src/staff/TeacherAgreementNotices.tsx", "src/staff/teacherAgreementApi.ts", "src/staff/teacher-agreement.css"];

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

test("the support address stays the literal placeholder and no real address is written", () => {
  const all = FILES.map(read).join("\n");
  assert.ok(all.includes("[email hỗ trợ]"));
  assert.ok(!/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/.test(all), "no email address in the new sources");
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
  for (const file of ["src/staff/TeacherContentPanel.tsx", "src/staff/TeacherHome.tsx"]) {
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

test("the withdraw-A copy promises nothing the server does not do yet", () => {
  const card = read("src/staff/TeacherAgreementCard.tsx");
  assert.ok(!card.includes("sẽ được gỡ khỏi ứng dụng"));
  assert.ok(!card.includes("chưa soạn hoặc xuất bản được"));
  assert.ok(!card.includes("Bạn chưa soạn hoặc xuất bản"));
});
