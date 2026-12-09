// S6 Owner AI screen: pure helpers (money in integer micro-USD, Vietnam-time expiry, reorder). Fake data only.
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseUsdToMicro, parseUsdInput, usdInputError, formatMicroUsd, microToInput, withProviderFee, feePercentLabel, listedPerTokenToMicroPerMtok, priceChangeFactor,
  formatVnDateTime, formatVnShort, formatCalendarDate, vnToday, vnDatePlusDays, earlierIso, daysLeft, daysLeftLabel,
  expiryState, freeTierRow, freeTierExpiry, moveItem, moveModelWithinProvider, positionAnnouncement, completeProviderOrder,
  parsePriorityModels, priorityPayload, samePriority, filterModels, capUsedPercent, meterWidths, aiErrorMessage, isConflictCode,
  gateMissingParts, parseGateStatus,
} from "../src/staff/aiOwnerHelpers.ts";
import { BUNDLED_ACK_TEXT_VERSIONS, BUNDLED_FREE_TIER_ACK_TEXT_VERSION, bundledAckVersion } from "../src/staff/aiAckTexts.ts";
import { AI_ACK_TEXT_VERSIONS, AI_FREE_TIER_ACK_TEXT_VERSION, ackTextVersionFor } from "../supabase/functions/_shared/aiProviderSelection.ts";

const DAY = 24 * 60 * 60 * 1000;

test("the bundled acknowledgement words name the same text versions the server checks", () => {
  // Changing the wording on either side without the other fails here: the Owner must never agree to words the screen does not show.
  assert.deepEqual({ ...BUNDLED_ACK_TEXT_VERSIONS }, { ...AI_ACK_TEXT_VERSIONS });
  assert.equal(BUNDLED_FREE_TIER_ACK_TEXT_VERSION, AI_FREE_TIER_ACK_TEXT_VERSION);
  for (const provider of ["openrouter", "anthropic", "gemini"]) {
    for (const kind of provider === "gemini" ? ["privacy", "paid_tier_no_logs", "free_tier_test"] : ["privacy"]) {
      assert.equal(bundledAckVersion(provider, kind), ackTextVersionFor(provider, kind), `${provider} ${kind}`);
    }
  }
});

test("parseUsdToMicro: comma or dot, at most six decimals, exact integers (no float drift)", () => {
  assert.equal(parseUsdToMicro("1"), 1_000_000);
  assert.equal(parseUsdToMicro("1,00"), 1_000_000);
  assert.equal(parseUsdToMicro(" 0,29 "), 290_000);
  assert.equal(parseUsdToMicro("0.29"), 290_000);
  assert.equal(parseUsdToMicro("0,1"), 100_000);
  assert.equal(parseUsdToMicro("0,000001"), 1);
  assert.equal(parseUsdToMicro("4,35"), 4_350_000); // 4.35 * 1e6 in floats is 4349999.999...
  assert.equal(parseUsdToMicro("0"), 0);
  for (const bad of ["", "-1", "1,0000001", "1.000.000", "1,2,3", "abc", "US$1", "1e3", ",5", "1,"]) {
    assert.equal(parseUsdToMicro(bad), null, bad);
  }
});

test("formatMicroUsd / microToInput: Vietnamese decimal comma, two to six decimals", () => {
  assert.equal(formatMicroUsd(1_000_000), "US$1,00");
  assert.equal(formatMicroUsd(790_000), "US$0,79");
  assert.equal(formatMicroUsd(147_700, 2, 3), "US$0,148");
  assert.equal(formatMicroUsd(1), "US$0,000001");
  assert.equal(formatMicroUsd(1_234_500_000), "US$1.234,50");
  assert.equal(formatMicroUsd(null), "—");
  assert.equal(microToInput(250_000), "0,25");
  assert.equal(parseUsdToMicro(microToInput(123_456)), 123_456);
});

test("microToInput never groups thousands, so every amount parses back exactly", () => {
  assert.equal(microToInput(1_000_000), "1,00");
  assert.equal(microToInput(1_500_000_000), "1500,00");
  assert.equal(microToInput(999_999_999_000_000), "999999999,00");
  for (const micro of [0, 1, 1_000_000, 1_500_000_000, 1_234_567_891, 999_999_999_000_000, 999_999_999_999_999]) {
    assert.equal(parseUsdToMicro(microToInput(micro)), micro, String(micro));
  }
});

test("parseUsdInput refuses the ambiguous d.ddd form instead of guessing 1 or 1000", () => {
  for (const ambiguous of ["1.000", "25.500", "999.999", " 1.500 "]) {
    assert.deepEqual(parseUsdInput(ambiguous), { error: "ambiguous" }, ambiguous);
    assert.equal(parseUsdToMicro(ambiguous), null, ambiguous);
  }
  // Not ambiguous: a comma, a leading zero, other decimal lengths, or a whole part too long to be one thousands group.
  assert.deepEqual(parseUsdInput("1,000"), { micro: 1_000_000 });
  assert.deepEqual(parseUsdInput("0.250"), { micro: 250_000 });
  assert.deepEqual(parseUsdInput("1.5"), { micro: 1_500_000 });
  assert.deepEqual(parseUsdInput("1.0000"), { micro: 1_000_000 });
  assert.deepEqual(parseUsdInput("1000"), { micro: 1_000_000_000 });
  assert.deepEqual(parseUsdInput("1234.567"), { micro: 1_234_567_000 });
  assert.deepEqual(parseUsdInput("1.500,00"), { error: "invalid" });
  assert.deepEqual(parseUsdInput("abc"), { error: "invalid" });
  assert.match(usdInputError("ambiguous"), /1000/);
  assert.notEqual(usdInputError("ambiguous"), usdInputError("invalid"));
});

test("fees and listed prices", () => {
  assert.equal(withProviderFee(140_000, "openrouter"), 147_700);
  assert.equal(withProviderFee(140_000, "anthropic"), 140_000);
  // The server's fee_factor wins; an unusable one falls back.
  assert.equal(withProviderFee(140_000, "openrouter", 1.08), 151_200);
  assert.equal(withProviderFee(140_000, "anthropic", 1), 140_000);
  assert.equal(withProviderFee(140_000, "openrouter", Number.NaN), 147_700);
  assert.equal(withProviderFee(140_000, "openrouter", 0.5), 147_700);
  assert.equal(feePercentLabel(1.055), "5,5%");
  assert.equal(feePercentLabel(1.08), "8%");
  assert.equal(feePercentLabel(1), null);
  assert.equal(feePercentLabel(undefined), null);
  assert.match(aiErrorMessage("request_rejected", { context: "price" }), /ngày xem giá/);
  assert.doesNotMatch(aiErrorMessage("request_rejected"), /ngày xem giá/);
  assert.equal(listedPerTokenToMicroPerMtok("0.00000025"), 250_000);
  assert.equal(listedPerTokenToMicroPerMtok("0"), 0);
  assert.equal(listedPerTokenToMicroPerMtok("-1"), null);
  assert.equal(listedPerTokenToMicroPerMtok(undefined), null);
  assert.equal(priceChangeFactor(1_000_000, 10_000_000), 10);
  assert.equal(priceChangeFactor(10_000_000, 1_000_000), 10);
  assert.equal(priceChangeFactor(0, 1), null);
});

test("Vietnam time from UTC input", () => {
  assert.equal(formatVnDateTime("2027-01-03T03:16:00Z"), "03/01/2027 10:16");
  assert.equal(formatVnDateTime("2026-12-31T17:30:00.000Z"), "01/01/2027 00:30"); // crosses the year in Vietnam
  assert.equal(formatVnDateTime("not a date"), "—");
  assert.equal(formatVnShort("2026-12-03T02:14:00Z"), "3/12 09:14");
  assert.equal(formatCalendarDate("2026-12-04"), "4/12/2026");
  assert.equal(vnToday(Date.parse("2026-12-04T18:00:00Z")), "2026-12-05");
  assert.equal(vnDatePlusDays(Date.parse("2026-12-29T03:00:00Z"), 30), "28/01/2027");
});

test("earlierIso picks the earlier of two dates and ignores unreadable ones", () => {
  assert.equal(earlierIso("2027-01-03T03:16:00Z", "2027-01-02T00:00:00Z"), "2027-01-02T00:00:00.000Z");
  assert.equal(earlierIso("bad", "2027-01-03T03:16:00Z", null), "2027-01-03T03:16:00.000Z");
  assert.equal(earlierIso(null, undefined), null);
});

test("days left: rounded down, under one day says so", () => {
  const end = "2027-01-03T03:16:00Z";
  const endMs = Date.parse(end);
  assert.equal(daysLeftLabel(end, endMs - 30 * DAY), "còn 30 ngày");
  assert.equal(daysLeftLabel(end, endMs - 30 * DAY + 1), "còn 29 ngày");
  assert.equal(daysLeftLabel(end, endMs - 5.9 * DAY), "còn 5 ngày");
  assert.equal(daysLeftLabel(end, endMs - DAY), "còn 1 ngày");
  assert.equal(daysLeftLabel(end, endMs - DAY + 1), "còn dưới 1 ngày");
  assert.equal(daysLeftLabel(end, endMs - 60_000), "còn dưới 1 ngày");
  assert.equal(daysLeftLabel(end, endMs), "đã hết hạn");
  assert.equal(daysLeft(end, endMs - 2.5 * DAY), 2);
});

test("expiry state: active, soon (7 days or fewer), expired by flag or time", () => {
  const end = "2027-01-03T03:16:00Z";
  const endMs = Date.parse(end);
  assert.equal(expiryState(end, false, endMs - 30 * DAY), "active");
  assert.equal(expiryState(end, false, endMs - 7 * DAY - 1), "active");
  assert.equal(expiryState(end, false, endMs - 7 * DAY), "soon");
  assert.equal(expiryState(end, false, endMs - 1), "soon");
  assert.equal(expiryState(end, false, endMs), "expired");
  assert.equal(expiryState(end, true, endMs - 20 * DAY), "expired");
  assert.equal(expiryState(null, false, endMs), "none");
});

test("free-tier expiry: earlier of freeTierExpiresAt, the row's expires_at and acknowledged_at + 30 days", () => {
  const acks = [
    { provider: "gemini", ack_kind: "privacy", key_fingerprint: "9c2d40e1f7ab" },
    { provider: "gemini", ack_kind: "free_tier_test", key_fingerprint: "9c2d40e1f7ab", acknowledged_at: "2026-12-04T03:16:00Z", expires_at: "2027-01-05T00:00:00Z" },
    { provider: "gemini", ack_kind: "free_tier_test", key_fingerprint: "old000000000", acknowledged_at: "2026-11-01T00:00:00Z", expires_at: "2026-12-01T00:00:00Z" },
  ];
  const row = freeTierRow(acks, "9c2d40e1f7ab");
  assert.equal(row.acknowledged_at, "2026-12-04T03:16:00Z");
  assert.equal(freeTierRow(acks, null), null);
  // acknowledged_at + 30 days (3/1 03:16 UTC) is earlier than the row's expires_at and the provider field.
  assert.equal(freeTierExpiry("2027-01-04T00:00:00Z", row), "2027-01-03T03:16:00.000Z");
  // The provider field wins when it is the earliest.
  assert.equal(freeTierExpiry("2027-01-01T00:00:00Z", row), "2027-01-01T00:00:00.000Z");
  assert.equal(freeTierExpiry(null, null), null);
  assert.equal(formatVnDateTime(freeTierExpiry(null, row)), "03/01/2027 10:16");
});

test("moveItem: up and down, unchanged at the ends", () => {
  assert.deepEqual(moveItem(["a", "b", "c"], 1, -1), ["b", "a", "c"]);
  assert.deepEqual(moveItem(["a", "b", "c"], 1, 1), ["a", "c", "b"]);
  assert.deepEqual(moveItem(["a", "b", "c"], 0, -1), ["a", "b", "c"]);
  assert.deepEqual(moveItem(["a", "b", "c"], 2, 1), ["a", "b", "c"]);
  const list = ["a"];
  assert.notEqual(moveItem(list, 0, 1), list);
});

test("moveModelWithinProvider keeps other providers' entries in place", () => {
  const models = [
    { provider: "openrouter", model_id: "a/1" }, { provider: "gemini", model_id: "g1" },
    { provider: "openrouter", model_id: "a/2" }, { provider: "openrouter", model_id: "a/3" },
  ];
  assert.deepEqual(moveModelWithinProvider(models, "openrouter", 0, 1).map(m => m.model_id), ["a/2", "g1", "a/1", "a/3"]);
  assert.deepEqual(moveModelWithinProvider(models, "openrouter", 2, -1).map(m => m.model_id), ["a/1", "g1", "a/3", "a/2"]);
  assert.deepEqual(moveModelWithinProvider(models, "openrouter", 2, 1).map(m => m.model_id), ["a/1", "g1", "a/2", "a/3"]);
  assert.deepEqual(moveModelWithinProvider(models, "gemini", 0, -1).map(m => m.model_id), ["a/1", "g1", "a/2", "a/3"]);
  assert.equal(positionAnnouncement("OpenRouter", 1, 3), "OpenRouter, vị trí 2 trên 3");
});

test("provider order and the set_ai_priority body", () => {
  assert.deepEqual(completeProviderOrder(["gemini", "bogus", "gemini"]), ["gemini", "openrouter", "anthropic"]);
  assert.deepEqual(completeProviderOrder(null), ["openrouter", "anthropic", "gemini"]);
  const models = parsePriorityModels([{ provider: "gemini", model_id: "g1" }, { provider: "x", model_id: "y" }, null, { provider: "openrouter", model_id: "" }]);
  assert.deepEqual(models, [{ provider: "gemini", model_id: "g1" }]);
  assert.deepEqual(priorityPayload(4, ["openrouter", "gemini"], [{ provider: "gemini", model_id: "g1" }, { provider: "anthropic", model_id: "c" }]), {
    action: "set_ai_priority", expectedRevision: 4, providers: ["openrouter", "gemini"], models: [{ provider: "gemini", modelId: "g1" }],
  });
  assert.equal(samePriority({ providers: ["a"], models }, { providers: ["a"], models: [...models] }), true);
  assert.equal(samePriority({ providers: ["a", "b"], models }, { providers: ["b", "a"], models }), false);
});

test("model filter: local, every word, at most 30 matches with the total", () => {
  const models = Array.from({ length: 40 }, (_, i) => ({ id: `example/flash-${i}`, name: `Flash ${i}` }));
  models.push({ id: "other/pro", name: "Pro" });
  const result = filterModels(models, "FLASH");
  assert.equal(result.total, 40);
  assert.equal(result.matches.length, 30);
  assert.deepEqual(filterModels(models, "flash 3 9").matches.map(m => m.id), ["example/flash-39"]);
  assert.equal(filterModels(models, "").total, 41);
});

test("cap percentages", () => {
  assert.equal(capUsedPercent(790_000, 30_000, 1_000_000), 82);
  assert.equal(capUsedPercent(2_000_000, 0, 1_000_000), 100);
  assert.equal(capUsedPercent(1, 0, 0), null);
  assert.deepEqual(meterWidths(790_000, 30_000, 1_000_000), { spent: 79, held: 3 });
  assert.deepEqual(meterWidths(990_000, 30_000, 1_000_000), { spent: 99, held: 1 });
});

test("error messages: model_not_listed, ai_key_missing, models_unavailable, ack_text_outdated, conflicts, unknown", () => {
  assert.match(aiErrorMessage("model_not_listed", { provider: "anthropic", modelId: "claude-x" }), /Model claude-x không còn trong danh sách của Anthropic — chọn model khác\./);
  assert.match(aiErrorMessage("ai_key_missing", { provider: "gemini" }), /^Gemini chưa có khóa/);
  assert.match(aiErrorMessage("models_unavailable", { provider: "openrouter" }), /Không đọc được danh sách model của OpenRouter — thử lại\./);
  assert.match(aiErrorMessage("ack_text_outdated"), /Bản chữ xác nhận vừa đổi/);
  assert.match(aiErrorMessage("revision_conflict"), /Cấu hình đã đổi ở nơi khác/);
  assert.equal(aiErrorMessage("revision_conflict"), aiErrorMessage("configuration_conflict"));
  assert.match(aiErrorMessage("owner_service_unavailable"), /không tự gửi lại/);
  assert.match(aiErrorMessage("network"), /không tự gửi lại/);
  assert.equal(isConflictCode("revision_conflict"), true);
  assert.equal(isConflictCode("price_change_unconfirmed"), false);
});

test("error messages (6/12): each model-list reason names its cause and next step; unknown reasons keep the retry text", () => {
  const anthropic = reason => aiErrorMessage("models_unavailable", { provider: "anthropic", reason });
  assert.equal(anthropic("key_rejected").startsWith("Anthropic từ chối khóa: kiểm tra khóa còn hiệu lực, là khóa API thường (không phải khóa Admin), dán không thừa dấu cách/xuống dòng"), true);
  assert.match(anthropic("request_rejected"), /từ chối yêu cầu đọc danh sách model/);
  // W (7/12): an organization-scoped Anthropic key needs a workspace; the message names both fixes and no secret value.
  const rejected = anthropic("request_rejected");
  assert.match(rejected, /khóa được tạo cho cả tổ chức/);
  assert.match(rejected, /tạo khóa mới thuộc một workspace/);
  assert.match(rejected, /thêm secret ANTHROPIC_WORKSPACE_ID/);
  assert.match(rejected, /Settings > Workspaces/);
  assert.match(rejected, /bắt đầu bằng wrkspc_/);
  assert.match(rejected, /Tải lại/);
  assert.equal(rejected.includes("OPENROUTER_API_KEY"), false);
  assert.equal(aiErrorMessage("model_catalog_unavailable", { provider: "anthropic", reason: "request_rejected" }), rejected);
  // Other providers keep the generic text (no workspace advice).
  for (const provider of ["gemini", "openrouter"]) {
    const other = aiErrorMessage("models_unavailable", { provider, reason: "request_rejected" });
    assert.match(other, /từ chối yêu cầu đọc danh sách model/);
    assert.equal(other.includes("ANTHROPIC_WORKSPACE_ID"), false);
  }
  assert.match(anthropic("rate_limited"), /giới hạn số lần gọi/);
  assert.match(anthropic("provider_error"), /lỗi phía họ/);
  assert.match(anthropic("timeout"), /quá chậm/);
  assert.match(anthropic("network"), /Không kết nối được tới Anthropic/);
  assert.match(anthropic("bad_response"), /không đúng dạng/);
  assert.equal(anthropic("no_usable_models"), "Khóa hợp lệ nhưng không có model nào đáp ứng yêu cầu của cổng (đầu ra có cấu trúc, tắt suy nghĩ, effort thấp).");
  assert.match(anthropic("key_missing"), /^Anthropic chưa có khóa/);
  assert.equal(aiErrorMessage("model_catalog_unavailable", { provider: "gemini", reason: "rate_limited" }), aiErrorMessage("models_unavailable", { provider: "gemini", reason: "rate_limited" }));
  assert.match(anthropic("something-else"), /Không đọc được danh sách model của Anthropic — thử lại\./);
  assert.match(aiErrorMessage("models_unavailable", { reason: "key_rejected" }), /^Nhà cung cấp từ chối khóa/);
});

// W2 (9/12, plan 2026-12-07-ai-anthropic-workspace section 13): the server classifies Anthropic's refusal; each reason says
// exactly what to do, a generic refusal shows only its HTTP code and closed type, and an older server keeps the old advice.
test("error messages (9/12): each classified Anthropic refusal names its fix; a generic one shows only its code", () => {
  const anthropic = (reason, detail = {}) => aiErrorMessage("models_unavailable", { provider: "anthropic", reason, ...detail });
  const required = anthropic("workspace_required");
  assert.match(required, /^Anthropic báo khóa này thuộc cả tổ chức/);
  assert.match(required, /thêm secret ANTHROPIC_WORKSPACE_ID/);
  assert.match(required, /Settings > Workspaces \(bắt đầu bằng wrkspc_\)/);
  assert.match(required, /tạo khóa mới thuộc một workspace rồi thay secret ANTHROPIC_API_KEY/);
  assert.match(required, /chưa gửi workspace: báo kỹ thuật deploy lại/);
  const invalid = anthropic("workspace_header_invalid");
  assert.match(invalid, /^Anthropic báo giá trị ANTHROPIC_WORKSPACE_ID không phải ID workspace hợp lệ/);
  assert.match(invalid, /Chép lại đúng cột ID ở Console → Settings > Workspaces/);
  const notFound = anthropic("workspace_not_found");
  assert.match(notFound, /^Anthropic không tìm thấy workspace trong ANTHROPIC_WORKSPACE_ID bằng khóa này/);
  assert.match(notFound, /chép lại ID của đúng workspace đã tạo khóa/);
  assert.match(notFound, /xóa secret ANTHROPIC_WORKSPACE_ID là đủ/);
  const denied = anthropic("permission_denied");
  assert.match(denied, /^Anthropic báo khóa không có quyền đọc danh sách model \(permission_error\)/);
  for (const text of [required, invalid, notFound, denied]) {
    assert.match(text, /Tải lại/);
    assert.notEqual(text, anthropic("request_rejected"), "each reason has its own words");
    assert.notEqual(text, anthropic("something-else"));
  }
  assert.equal(aiErrorMessage("model_catalog_unavailable", { provider: "anthropic", reason: "workspace_not_found" }), notFound);

  // Generic refusal with the closed detail: only the code, and what to do with it.
  assert.equal(anthropic("request_rejected", { httpStatus: 400, providerErrorType: "invalid_request_error" }),
    "Anthropic trả HTTP 400 (invalid_request_error). Ghi lại mã này và báo kỹ thuật.");
  assert.equal(anthropic("request_rejected", { httpStatus: 404, providerErrorType: "other" }), "Anthropic trả HTTP 404 (other). Ghi lại mã này và báo kỹ thuật.");
  // An unknown type is shown as "other", never as sent; an odd status drops the code and keeps the older advice.
  assert.equal(anthropic("request_rejected", { httpStatus: 402, providerErrorType: "<b>free text</b>" }), "Anthropic trả HTTP 402 (other). Ghi lại mã này và báo kỹ thuật.");
  const older = anthropic("request_rejected");
  for (const httpStatus of [undefined, 500, 399, "400", 400.5, null]) {
    assert.equal(anthropic("request_rejected", { httpStatus, providerErrorType: "invalid_request_error" }), older, String(httpStatus));
  }
  assert.match(older, /khóa được tạo cho cả tổ chức/, "an older server (no code) keeps the earlier advice");
  assert.equal(aiErrorMessage("model_catalog_unavailable", { provider: "anthropic", reason: "request_rejected", httpStatus: 400, providerErrorType: "not_found_error" }),
    "Anthropic trả HTTP 400 (not_found_error). Ghi lại mã này và báo kỹ thuật.");
  // The detail is read for request_rejected only.
  assert.equal(anthropic("rate_limited", { httpStatus: 400, providerErrorType: "other" }), anthropic("rate_limited"));
  // Other providers: unchanged without detail; a non-Anthropic permission_denied gets generic words.
  assert.match(aiErrorMessage("models_unavailable", { provider: "gemini", reason: "request_rejected" }), /^Gemini từ chối yêu cầu đọc danh sách model/);
  assert.match(aiErrorMessage("models_unavailable", { provider: "gemini", reason: "permission_denied" }), /^Gemini báo khóa không có quyền/);
  assert.equal(aiErrorMessage("models_unavailable", { provider: "gemini", reason: "permission_denied" }).includes("ANTHROPIC"), false);
});

test("error messages (6/12): the gate answer lists exactly the missing conditions and the secret to fix, never a value", () => {
  assert.equal(aiErrorMessage("ai_staging_gate_closed", { provider: "anthropic", gate: { stagingUrl: true, stagingFlag: false, spendControlFlag: false, providerKey: true } }),
    "Chưa bật được, không có gì thay đổi. Thiếu: bí mật MCY_AI_ENABLE_STAGING chưa đặt đúng chữ `true`; MCY_AI_SPEND_CONTROL_APPROVED chưa đặt đúng chữ `true`. Vào Supabase → Edge Functions → Secrets đặt đúng `true` (chữ thường, không dấu cách), rồi bấm Tải lại.");
  assert.equal(aiErrorMessage("ai_staging_gate_closed", { provider: "anthropic", gate: { stagingUrl: true, stagingFlag: true, spendControlFlag: true, providerKey: false } }),
    "Chưa bật được, không có gì thay đổi. Thiếu: chưa có khóa Anthropic (bí mật: ANTHROPIC_API_KEY). Đặt khóa ở Supabase → Edge Functions → Secrets (màn này không nhận khóa), rồi bấm Tải lại.");
  assert.match(aiErrorMessage("ai_staging_gate_closed", { provider: "gemini", gate: { stagingUrl: false, stagingFlag: true, spendControlFlag: true, providerKey: true } }), /không phải dự án staging/);
  // No gate (an older server) or junk: the previous plain message.
  for (const gate of [undefined, null, "x", [], { stagingFlag: "false" }]) {
    assert.equal(aiErrorMessage("ai_staging_gate_closed", { gate }), "Máy chủ chưa mở cổng AI staging cho cổng này, nên chưa bật được. Không có gì thay đổi.");
  }
  assert.deepEqual(parseGateStatus({ stagingFlag: false, providerKey: true, keyValue: "sk-x" }), { stagingFlag: false, providerKey: true });
  assert.deepEqual(gateMissingParts({ stagingUrl: true, stagingFlag: true, spendControlFlag: true }), []);
  assert.deepEqual(gateMissingParts({ spendControlFlag: false }), ["MCY_AI_SPEND_CONTROL_APPROVED chưa đặt đúng chữ `true`"]);
});