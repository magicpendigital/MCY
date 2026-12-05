// AI6 Bản A client rules (plans/active/2026-12-05-ai-free-tier-consent.md): who is asked, when the privacy card shows,
// status lines, local update after a choice, and the trial-ended note. Pure functions, fictional data, no network.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  FREE_TIER_COPY, FREE_TIER_NOTICE_TEXT, canGrantFreeTier, cardBodyText, cardStatusText, dismissEndedNote, endedText, formatViDate,
  shouldInviteFreeTier, showEndedNote, showFreeTierCard, withFreeTierChoice,
} from "../src/screens/account/aiFreeTier.ts";

const state = (mode, consent = "none", at = null, extra = {}) => ({
  mode, endsAt: mode === "on" ? "2026-12-31T00:00:00.000Z" : null, endedAt: mode === "ended" ? "2026-12-20T03:00:00.000Z" : null,
  consent: { state: consent, at }, policyVersion: "ai-free-tier-test-review-1.0", ...extra,
});
const memory = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };

test("first ask only for a signed-in pilot with test mode on, main AI consent current and no current answer", () => {
  const base = { signedIn: true, mainAiConsentCurrent: true };
  assert.equal(shouldInviteFreeTier({ ...base, freeTier: state("on") }), true);
  assert.equal(shouldInviteFreeTier({ ...base, freeTier: state("on", "stale", "2026-12-01T00:00:00.000Z") }), true, "an older text version asks again");
  for (const answered of ["granted", "declined", "withdrawn"]) {
    assert.equal(shouldInviteFreeTier({ ...base, freeTier: state("on", answered, "2026-12-01T00:00:00.000Z") }), false, answered);
  }
  assert.equal(shouldInviteFreeTier({ ...base, freeTier: null }), false, "not a pilot member: the server sends no test state");
  assert.equal(shouldInviteFreeTier({ ...base, freeTier: state("ended") }), false);
  assert.equal(shouldInviteFreeTier({ ...base, freeTier: state("none") }), false);
  assert.equal(shouldInviteFreeTier({ ...base, signedIn: false, freeTier: state("on") }), false);
  assert.equal(shouldInviteFreeTier({ ...base, mainAiConsentCurrent: false, freeTier: state("on") }), false);
});

test("privacy card: shown while test mode is on, or while a grant exists so it can always be withdrawn", () => {
  assert.equal(showFreeTierCard({ signedIn: true, freeTier: state("on") }), true);
  assert.equal(showFreeTierCard({ signedIn: true, freeTier: state("ended", "granted", "2026-12-02T00:00:00.000Z") }), true);
  assert.equal(showFreeTierCard({ signedIn: true, freeTier: state("ended", "declined", "2026-12-02T00:00:00.000Z") }), false);
  assert.equal(showFreeTierCard({ signedIn: true, freeTier: null }), false);
  assert.equal(canGrantFreeTier({ signedIn: true, mainAiConsentCurrent: true, freeTier: state("on", "withdrawn", "2026-12-02T00:00:00.000Z") }), true);
  assert.equal(canGrantFreeTier({ signedIn: true, mainAiConsentCurrent: false, freeTier: state("on") }), false);
  assert.equal(canGrantFreeTier({ signedIn: true, mainAiConsentCurrent: true, freeTier: state("ended") }), false);
});

test("privacy card paragraph: the Google free-service text only while test mode is on; a grant after the test shows none", () => {
  const at = "2026-12-02T00:00:00.000Z";
  assert.equal(cardBodyText(state("on", "granted", at)), FREE_TIER_COPY.cardGranted);
  assert.equal(cardBodyText(state("ended", "granted", at)), null, "the test ended: never claim Chút runs on Google's free service");
  assert.equal(cardBodyText(state("none", "granted", at)), null);
  assert.equal(cardBodyText(state("on")), FREE_TIER_COPY.cardOff);
  assert.equal(cardBodyText(state("on", "withdrawn", at)), FREE_TIER_COPY.cardOff);
});

test("status lines and dates are DD/MM/YYYY", () => {
  const local = new Date(2026, 11, 3, 9, 30).toISOString();
  assert.equal(formatViDate(local), "03/12/2026");
  assert.equal(formatViDate("not a date"), "");
  assert.equal(cardStatusText(state("on", "granted", local)), "Đã đồng ý ngày 03/12/2026");
  assert.equal(cardStatusText(state("on", "withdrawn", local)), "Chưa đồng ý · đã rút ngày 03/12/2026");
  assert.equal(cardStatusText(state("on", "declined", local)), "Chưa đồng ý");
  assert.match(endedText(local), /^Từ ngày 03\/12\/2026, Chút không còn dùng dịch vụ miễn phí của Google\./);
});

test("a saved choice updates the local state: grant, first decline, withdrawal", () => {
  const now = "2026-12-05T01:00:00.000Z";
  assert.deepEqual(withFreeTierChoice(state("on"), true, now).consent, { state: "granted", at: now });
  assert.deepEqual(withFreeTierChoice(state("on"), false, now).consent, { state: "declined", at: now });
  assert.deepEqual(withFreeTierChoice(state("on", "granted", now), false, now).consent, { state: "withdrawn", at: now });
});

test("trial-ended note: only for someone who answered, once per ended trial, survives blocked storage", () => {
  const store = memory();
  const ended = state("ended", "granted", "2026-12-02T00:00:00.000Z");
  assert.equal(showEndedNote("u1", ended, store), true);
  dismissEndedNote("u1", ended.endedAt, store);
  assert.equal(showEndedNote("u1", ended, store), false);
  assert.equal(showEndedNote("u2", ended, store), true, "per account");
  assert.equal(showEndedNote("u1", state("ended"), store), false, "never answered: nothing to tell");
  assert.equal(showEndedNote("u1", state("on", "granted", "2026-12-02T00:00:00.000Z"), store), false);
  const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  assert.equal(showEndedNote("u1", ended, blocked), true);
  assert.doesNotThrow(() => dismissEndedNote("u1", ended.endedAt, blocked));
});

test("copy is the Owner-approved Bản A text with Vietnamese diacritics, and no approval or draft labels", () => {
  const all = [...Object.values(FREE_TIER_COPY), ...Object.values(FREE_TIER_NOTICE_TEXT)].join("\n");
  assert.match(all, /Google có thể dùng nội dung được gửi để cải thiện sản phẩm của họ, và người của Google có thể đọc nội dung đó\./);
  assert.match(all, /Chút không gửi tên hay email của bạn\./);
  assert.doesNotMatch(all, /BẢN NHÁP|đã duyệt|Owner/i);
  assert.equal(FREE_TIER_NOTICE_TEXT.declined, "Không sao. Chút vẫn gợi ý như bình thường. Muốn thử, bạn bật ở Cá nhân › Quyền riêng tư.");
});

test("the all-purpose consent model never carries the free-tier purpose (a bulk save would revoke it)", () => {
  const source = readFileSync(new URL("../src/backend/learnerData.ts", import.meta.url), "utf8");
  const purposeType = source.slice(source.indexOf("export type ConsentPurpose"), source.indexOf(";", source.indexOf("export type ConsentPurpose")));
  assert.doesNotMatch(purposeType, /ai_free_tier_test/);
  assert.match(source, /export async function saveAiFreeTierConsentEvent/);
});
