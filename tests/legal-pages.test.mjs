// PL-02 (plans/done/2026-12-21-pl02-privacy-0-8.md): the public privacy and delete-account pages say what the app does.
// Static text checks on public/*.html. They guard facts verified against the code and migrations, not legal wording.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => fs.readFileSync(path.join(repo, "public", name), "utf8");
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

const privacy = read("privacy.html");
const privacyText = text(privacy);
const deletion = read("delete-account.html");
const deletionText = text(deletion);

test("privacy.html is version 0.8 and links to the terms", () => {
  assert.match(privacy, /Phiên bản 0\.8 · cập nhật \d{1,2}\/\d{1,2}\/20\d{2}/);
  assert.match(privacy, /href="\/terms\.html"/);
});

test("privacy.html describes in-app feedback with the limits the database enforces", () => {
  assert.match(privacyText, /Góp ý trong ứng dụng/);
  assert.match(privacyText, /1\.000 ký tự/);
  assert.match(privacyText, /12 tháng/);
  assert.match(privacyText, /không viết thông tin sức khỏe|đừng viết thông tin sức khỏe/i);
  // A guest's feedback is tied to nobody, so it cannot be found again to delete on its own.
  assert.match(privacyText, /chưa đăng nhập[^.]*không (?:gắn|thể)[^.]*/);
  assert.match(privacyText, /không xóa riêng được/);
});

test("privacy.html no longer claims an energy level, saved-lesson caps or measurement", () => {
  assert.doesNotMatch(privacyText, /mức năng lượng/i);
  assert.doesNotMatch(privacyText, /tối đa 200 bài/);
  assert.doesNotMatch(privacyText, /đo lường ẩn danh/i);
});

test("privacy.html names where the YouTube control script comes from and carries no draft markers", () => {
  assert.match(privacyText, /mã điều khiển phát[^.]*youtube\.com/);
  for (const [file, html] of [["privacy.html", privacy], ["delete-account.html", deletion]]) {
    assert.doesNotMatch(html, /CHƯA KIỂM|\{\{|\[\[/, `${file} still has a draft marker`);
  }
});

test("delete-account.html lists the account data that is deleted", () => {
  for (const item of [/Buổi tập/, /Bài đã lưu/, /Góp ý/]) assert.match(deletionText, item);
  assert.match(deletionText, /chưa đăng nhập[^.]*không/);
  assert.match(deletion, /href="\/privacy\.html"/);
});
