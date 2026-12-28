import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { canAddImage, draftsFromMedia, imageProblem, imagesChanged, imagesForSteps, imagesProblem, moveImage, toSaveImages } from "../src/staff/readingImageDraft.ts";
import { withoutTeacherImages } from "../supabase/functions/_shared/readingImageContract.ts";

// Board BD-6: the staff editor's picture rules (the server repeats every one of them).
const A = "11111111-2222-4333-8444-555555555555", B = "66666666-7777-4888-8999-aaaaaaaaaaaa", C = "99999999-7777-4888-8999-aaaaaaaaaaaa";
const entry = (id, stepId, extra = {}) => ({ id: `img-${id}`, imageId: id, stepId, alt: "Người ngồi thẳng lưng.", kind: "photo", rights: "teacher_confirmed", width: 800, height: 600, ...extra });
const draft = (imageId, stepId, extra = {}) => ({ imageId, stepId, alt: "Người ngồi thẳng lưng.", caption: "", kind: "photo", rights: true, width: 1, height: 1, ...extra });
const steps = [{ id: "step-1" }, { id: "step-2" }];

test("stored teacher pictures become cards; library media does not", () => {
  const got = draftsFromMedia({ media: [{ id: "cobra-photo-1", stepId: "step-1", alt: "x" }, entry(A, "step-2", { caption: "Chú thích" })] });
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].imageId, got[0].stepId, got[0].kind, got[0].rights, got[0].caption], [A, "step-2", "photo", true, "Chú thích"]);
  assert.deepEqual(withoutTeacherImages({ media: [{ id: "cobra-photo-1" }, entry(A, "step-2")], steps: [{ id: "step-2", mediaIds: ["cobra-photo-1", `img-${A}`] }] }).steps, [{ id: "step-2", mediaIds: ["cobra-photo-1"] }]);
});

test("a card is ready only with a described, kinded, rights-confirmed picture", () => {
  assert.equal(imageProblem(draft(A, "step-1")), "");
  assert.match(imageProblem(draft(A, "step-1", { alt: "ngắn" })), /mô tả hình/);
  assert.match(imageProblem(draft(A, "step-1", { kind: "" })), /ảnh chụp, tranh vẽ hay tạo bằng AI/);
  assert.match(imageProblem(draft(A, "step-1", { rights: false })), /quyền dùng/);
  assert.match(imageProblem(draft(A, "step-1", { alt: "Xem www.example.com ở đây" })), /liên kết/);
  assert.match(imagesProblem([draft(A, "step-1"), draft(B, "step-2", { kind: "" })], steps), /^Bước 2: /);
  assert.equal(imagesProblem([draft(A, "gone", { kind: "" })], steps), "");                    // a picture of a removed step is dropped, not blocking
});

test("limits: four per step, twelve per lesson", () => {
  const four = [1, 2, 3, 4].map(n => draft(`0000000${n}-2222-4333-8444-555555555555`, "step-1"));
  assert.equal(canAddImage(four, "step-1"), false);
  assert.equal(canAddImage(four, "step-2"), true);
  const twelve = Array.from({ length: 12 }, (_, n) => draft(`${String(n).padStart(8, "0")}-2222-4333-8444-555555555555`, `step-${(n % 3) + 1}`));
  assert.equal(canAddImage(twelve, "step-9"), false);
});

test("the save list is ordered by step, trimmed, and carries only what the server accepts", () => {
  const list = [draft(B, "step-2", { caption: "  Chú thích  ", alt: "  Hai bàn tay đặt trên đùi.  " }), draft(A, "step-1"), draft(C, "gone")];
  const out = toSaveImages(list, steps);
  assert.deepEqual(out.map(i => [i.imageId, i.stepId]), [[A, "step-1"], [B, "step-2"]]);
  assert.deepEqual(out[1], { imageId: B, stepId: "step-2", alt: "Hai bàn tay đặt trên đùi.", caption: "Chú thích", kind: "photo", rights: true });
  assert.deepEqual(Object.keys(out[0]).sort(), ["alt", "imageId", "kind", "rights", "stepId"]);
  assert.equal(imagesForSteps(list, steps).length, 2);
});

test("moving a picture stays inside its own step; change detection sees text, kind and removal", () => {
  const list = [draft(A, "step-1"), draft(B, "step-2"), draft(C, "step-1")];
  assert.deepEqual(moveImage(list, C, -1).map(i => i.imageId), [C, B, A]);
  assert.deepEqual(moveImage(list, A, -1).map(i => i.imageId), [A, B, C]);
  assert.deepEqual(moveImage(list, A, 1).map(i => i.imageId), [C, B, A]);
  assert.equal(imagesChanged(list, list.map(i => ({ ...i }))), false);
  assert.equal(imagesChanged(list, [{ ...list[0], kind: "ai" }, list[1], list[2]]), true);
  assert.equal(imagesChanged(list, list.slice(1)), true);
});

test("no library reading unit uses the teacher-picture id prefix", () => {
  const walk = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".json") ? [p] : []; });
  for (const file of walk(new URL("../content/yoga-library/units", import.meta.url).pathname)) {
    const unit = JSON.parse(readFileSync(file, "utf8"));
    for (const m of unit.media ?? []) assert.ok(!String(m.id).startsWith("img-") && !("imageId" in m), `${file}: ${m.id}`);
  }
});
