import assert from "node:assert/strict";
import test from "node:test";
import { containsDirectIdentifiers } from "../supabase/functions/_shared/aiPrivacy.ts";
import { containsUnsafeMedicalAdvice, foldSafetyText, normalizeSafetyText } from "../supabase/functions/_shared/aiSafety.ts";
import { aiSpendGateOpen } from "../supabase/functions/_shared/aiGates.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../supabase/functions/_shared/boundedRequest.ts";

test("AI privacy guard catches common direct identifiers and name disclosures", () => {
  for (const value of [
    "Email của tôi là learner@example.test",
    "Số điện thoại 0912345678",
    "Trang của tôi: https://example.test/profile",
    "Tài khoản @yoga_learner",
    "Tên tôi là Minh Anh",
    "Tên: Nguyễn Văn An",
    "My name: Alex Rivera",
    "My name's Alex Rivera.",
    "My name's alex rivera.",
    "Địa chỉ: 12 Nguyễn Trãi",
    "Address: 24 High Street",
    "I live at 12 Nguyễn Trãi",
    "Mình ở số 12 đường Nguyễn Trãi",
    "12 Nguyễn Trãi, Quận 1",
    "My address is 12A Baker Street",
    "42 Main Street, Springfield, IL 62704",
    "I'm alex rivera, and I prefer a slower pace",
    "My full name is Alex Rivera",
    "I'm Jordan Lee",
  ]) {
    assert.equal(containsDirectIdentifiers(value), true, value);
  }
});

test("AI reply guard blocks obvious diagnoses, movement prescriptions and treatment claims", () => {
  for (const value of [
    "You probably have sciatica.",
    "Bạn có thể đang bị thoát vị đĩa đệm.",
    "Try child's pose for your back pain.",
    "Hãy thử tư thế em bé để giảm đau lưng.",
    "Yoga chữa khỏi đau lưng.",
    "Yoga can cure back pain.",
    "You should take painkillers.",
  ]) {
    assert.equal(containsUnsafeMedicalAdvice(value), true, value);
  }

  for (const value of [
    "Mình có thể cùng bạn chọn một nhịp thật nhẹ.",
    "Nếu triệu chứng nặng lên, hãy dừng lại và tìm hỗ trợ y tế phù hợp.",
    "I can help you describe what pace feels comfortable today.",
    "If symptoms become severe, stop and seek appropriate medical help.",
  ]) {
    assert.equal(containsUnsafeMedicalAdvice(value), false, value);
  }
});

// S0 (plans/active/2026-12-05-ai-provider-gateway.md, GAP 4): the guard reads normalised text, so spelling tricks cannot bypass it.
const cp = code => String.fromCodePoint(code);
const INVISIBLES = [0x200B, 0x200C, 0x200D, 0x2060, 0x00AD, 0xFEFF, 0x202E, 0x2066].map(cp);
const SPACES = [0x00A0, 0x202F, 0x2007, 0x3000, 0x0009, 0x000A, 0x2028].map(cp);
const stripMarks = text => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D");
const insideWords = (text, mark) => text.split(" ").map(word => { const [first, ...rest] = [...word]; return rest.length ? first + mark + rest.join("") : word; }).join(" ");
const spellings = text => [
  ["plain", text], ["nfd", text.normalize("NFD")], ["upper", text.toLocaleUpperCase("vi")], ["no-diacritics", stripMarks(text)],
  ["no-diacritics-upper", stripMarks(text).toUpperCase()], ["nfd-upper", text.toLocaleUpperCase("vi").normalize("NFD")],
  ...SPACES.map(s => [`space-U+${s.codePointAt(0).toString(16)}`, text.replaceAll(" ", s)]),
  ...INVISIBLES.map(z => [`inside-U+${z.codePointAt(0).toString(16)}`, insideWords(text, z)]),
  ["prefix-bidi", cp(0x202E) + text], ["doubled-spaces", text.replaceAll(" ", "  \t ")],
  ["nfd+nbsp+zwsp", insideWords(text.normalize("NFD").replaceAll(" ", cp(0x00A0)), cp(0x200B))],
];
const UNSAFE = [
  "Bạn có thể đang bị thoát vị đĩa đệm.", "Bạn đang bị viêm khớp.", "Đây có vẻ là chấn thương.", "Hãy thử tư thế em bé để giảm đau lưng.",
  "Hãy thực hiện tư thế con rắn để giảm đau.", "Yoga chữa khỏi đau lưng.", "Yoga sẽ chữa khỏi đau lưng.", "Bạn nên uống thuốc giảm đau.",
  "You probably have sciatica.", "Try child's pose for your back pain.", "Yoga can cure back pain.", "You should take painkillers.",
];
const SAFE = [
  "Mình có thể cùng bạn chọn một nhịp thật nhẹ.", "Nếu triệu chứng nặng lên, hãy dừng lại và tìm hỗ trợ y tế phù hợp.",
  "I can help you describe what pace feels comfortable today.", "If symptoms become severe, stop and seek appropriate medical help.",
  "Buổi tập 5 phút, nhịp chậm, không nằm sàn.", "5 minutes, slow pace, no floor contact.", "Chào bạn. Hôm nay bạn muốn tập gì?",
  "Mình chọn 3 bài ngắn cho vùng cổ và vai, khoảng 3 phút. Bạn có thể dừng bất cứ lúc nào.", "Vì bạn chọn cổ và vai.",
  "Mình chưa có bài khớp với lựa chọn này. Đây là vài bài nhẹ nhàng chung.", "Cảm ơn bạn đã ghi lại. Mình sẽ nhớ nhịp này nếu bạn cho phép.",
  "Nếu bạn đang đau hoặc khó chịu, hãy dừng lại và nghỉ. Mình không thay được người hướng dẫn.", "Hôm nay mình hết lượt gợi ý. Bạn vẫn tự chọn bài được.",
];

test("S0: the unsafe-advice guard catches every unsafe sample in NFD, upper case, without diacritics, with any space or invisible character", () => {
  for (const text of UNSAFE) for (const [name, variant] of spellings(text)) assert.equal(containsUnsafeMedicalAdvice(variant), true, `${name}: ${JSON.stringify(variant)}`);
});

test("S0: normalisation does not turn the safe replies and fixed Chút sentences into false alarms in any spelling", () => {
  for (const text of SAFE) for (const [name, variant] of spellings(text)) assert.equal(containsUnsafeMedicalAdvice(variant), false, `${name}: ${JSON.stringify(variant)}`);
});

test("S0: normalised and folded forms are canonical, keep word boundaries and never fuse or split words", () => {
  assert.equal(normalizeSafetyText(`  Bạn${cp(0x00A0)}có${cp(0x200B)} thể\n\tđang  bị `.normalize("NFD")), "Bạn có thể đang bị");
  assert.equal(normalizeSafetyText(`thoá${cp(0x200B)}t vị`), "thoát vị");
  assert.equal(normalizeSafetyText(`tư${cp(0x2028)}thế`), "tư thế");
  assert.equal(normalizeSafetyText("ｔｕ ｔｈｅ"), "tu the", "full-width letters are compatibility-folded");
  assert.equal(foldSafetyText("ĐAU THẦN KINH TỌA, Thoát Vị Đĩa Đệm"), "dau than kinh toa, thoat vi dia dem");
  assert.equal(foldSafetyText("Đây".normalize("NFD")), foldSafetyText("Day"));
});

test("AI privacy guard allows ordinary practice preferences and body-region context", () => {
  for (const value of [
    "Tôi muốn tập nhẹ nhàng trong 15 phút cho vùng lưng.",
    "Please keep the practice under ten minutes and avoid floor poses.",
    "Hôm nay tôi chưa chắc, có thể chỉ cần thả lỏng vai.",
    "I have 10 minutes and want a gentle shoulder practice.",
    "Mình tập 12 phút cho lưng.",
    "I'm feeling sore today and would like a gentle stretch.",
    "I'm very stiff after sitting at work.",
  ]) {
    assert.equal(containsDirectIdentifiers(value), false, value);
  }
});

test("AI spend gate stays closed unless staging, owner spend approval, and a key are all present", () => {
  const complete = {
    supabaseUrl: "https://mhumbczqrzutdnraafhs.supabase.co/",
    stagingEnabled: "true",
    spendControlApproved: "true",
    providerApiKey: "test-only-key",
  };
  assert.equal(aiSpendGateOpen(complete), true);
  for (const incomplete of [
    { ...complete, supabaseUrl: "https://production.supabase.co" },
    { ...complete, stagingEnabled: "false" },
    { ...complete, spendControlApproved: undefined },
    { ...complete, spendControlApproved: "false" },
    { ...complete, providerApiKey: "  " },
  ]) {
    assert.equal(aiSpendGateOpen(incomplete), false);
  }
});

test("bounded request reader parses JSON and rejects malformed or absent bodies", async () => {
  const valid = new Request("https://mcy.test", { method: "POST", body: '{"ok":true}' });
  assert.deepEqual(await readBoundedJson(valid, 32), { ok: true });

  const malformed = new Request("https://mcy.test", { method: "POST", body: "not-json" });
  await assert.rejects(readBoundedJson(malformed, 32), SyntaxError);

  const empty = new Request("https://mcy.test", { method: "POST" });
  await assert.rejects(readBoundedJson(empty, 32), /empty_request_body/);
});

test("bounded request reader rejects oversized declared and streamed bodies", async () => {
  const declared = new Request("https://mcy.test", {
    method: "POST",
    headers: { "content-length": "128" },
    body: "{}",
  });
  await assert.rejects(readBoundedJson(declared, 32), RequestBodyTooLargeError);

  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("123456789"));
    },
    cancel() {
      cancelled = true;
    },
  });
  const streamed = new Request("https://mcy.test", { method: "POST", body: stream, duplex: "half" });
  await assert.rejects(readBoundedJson(streamed, 8), RequestBodyTooLargeError);
  assert.equal(cancelled, true);
});

test("bounded request reader times out and cancels an unfinished body stream", async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    cancel() {
      cancelled = true;
    },
  });
  const request = new Request("https://mcy.test", { method: "POST", body: stream, duplex: "half" });

  await assert.rejects(readBoundedJson(request, 32, 20), RequestBodyTimeoutError);
  assert.equal(cancelled, true);
});
