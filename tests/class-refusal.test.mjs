import assert from "node:assert/strict";
import test from "node:test";
import { classifyRefusal } from "../src/classes/classRefusal.ts";

// The learner app must tell "staff session needs two-step verification" apart from "no classes" (B10 follow-up, Owner 19/12).
test("the staff MFA gate answers map to mfa_required, never to denied", () => {
  assert.equal(classifyRefusal(403, "mfa_required"), "mfa_required");
  assert.equal(classifyRefusal(403, "mfa_enrollment_required"), "mfa_required");
});
test("a plain 403, 404, 401 or the old collaboration codes still mean no classes", () => {
  for (const [status, code] of [[403, ""], [403, "collaboration_access_denied"], [404, "collaboration_unavailable"], [401, ""], [400, "invalid_collaboration_request"], [409, "authentication_required"]]) {
    assert.equal(classifyRefusal(status, code), "denied", `${status} ${code}`);
  }
});
test("the MFA codes only count with 403; other failures stay unavailable (retryable)", () => {
  assert.equal(classifyRefusal(500, "mfa_required"), "unavailable");
  assert.equal(classifyRefusal(503, "collaboration_unavailable"), "unavailable");
  assert.equal(classifyRefusal(503, "staff_mfa_unavailable"), "unavailable");
  assert.equal(classifyRefusal(500, ""), "unavailable");
  assert.equal(classifyRefusal(429, ""), "unavailable");
});
