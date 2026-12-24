import assert from "node:assert/strict";
import test from "node:test";
import { reflectionNotice } from "../src/app/reflectionNotice.ts";

// D1-3b (board approved by the Owner 24/12/2026): the line on the pain screen after "Khó chịu hơn" says only what is true.
const guest = { guest: true, devicePersistent: true, eligible: false, status: "local", queued: false };
const account = { guest: false, devicePersistent: true, eligible: true, status: "pending", queued: true };

test("a guest: on this device, or temporary when the device blocks storage", () => {
  assert.equal(reflectionNotice(guest), "device");
  assert.equal(reflectionNotice({ ...guest, devicePersistent: false }), "session");
});

test("an account: 'in the account' only once the server accepted the row", () => {
  assert.equal(reflectionNotice(account), "queued");
  assert.equal(reflectionNotice({ ...account, status: "saved", queued: false }), "account");
});

test("a row that is waiting nowhere is never said to be waiting on this device", () => {
  assert.equal(reflectionNotice({ ...account, queued: false }), "session");
});

test("no consent, a refusal by the server, or an account that is not ready: no line at all", () => {
  assert.equal(reflectionNotice({ ...account, eligible: false, status: "local", queued: false }), null);
  assert.equal(reflectionNotice({ ...account, status: "local", queued: false }), null);
  assert.equal(reflectionNotice({ ...account, eligible: false }), null);
});
