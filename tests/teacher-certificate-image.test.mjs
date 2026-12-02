import assert from 'node:assert/strict';
import test from 'node:test';
import { certificateImageMaxEdge, fittedSize } from '../src/staff/certificateImage.ts';

// Slice C3 (Owner 2/12): a certificate picture is scaled so the long edge is at most 1600 px before it is re-encoded in the teacher's browser.
// This pins the size rule only; the re-encoding (and so the EXIF drop) needs a browser and is covered by teacher-certificates-public.spec.ts.
test('an image that already fits keeps its size', () => {
  assert.deepEqual(fittedSize(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fittedSize(certificateImageMaxEdge, 10), { width: certificateImageMaxEdge, height: 10 });
});

test('a larger image is scaled so the long edge is the maximum and the shape is kept', () => {
  assert.deepEqual(fittedSize(3200, 2400), { width: 1600, height: 1200 });
  assert.deepEqual(fittedSize(2400, 3200), { width: 1200, height: 1600 });
  assert.deepEqual(fittedSize(4000, 4000), { width: 1600, height: 1600 });
});

test('a very thin image never collapses to zero', () => {
  const size = fittedSize(100000, 1);
  assert.equal(size.width, 1600);
  assert.equal(size.height, 1);
});
