import assert from 'node:assert/strict';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';

// H3 (plan 2026-12-15): the PGlite rehearsals are not in CI, so the one place that says how to run them and what they last did
// must not go stale. This guard fails when a rehearsal file is added or removed without updating that page.
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const docPath = path.join(root, 'docs/quality/PGLITE_REHEARSALS.md');

test('the rehearsal page exists and carries the procedure', () => {
  assert.ok(existsSync(docPath), 'docs/quality/PGLITE_REHEARSALS.md is missing');
  const doc = readFileSync(docPath, 'utf8');
  for (const marker of ['MCY_PGLITE_MODULE_PATH', '@electric-sql/pglite', 'mcy-supabase-rollout', 'red-rehearsals']) {
    assert.ok(doc.includes(marker), `rehearsal page lost: ${marker}`);
  }
});

test('every tests/*-rehearsal.cjs is listed on the page, and every listed file exists', () => {
  const doc = readFileSync(docPath, 'utf8');
  const files = readdirSync(path.join(root, 'tests')).filter(name => name.endsWith('-rehearsal.cjs')).sort();
  assert.ok(files.length > 0);
  for (const name of files) assert.ok(doc.includes(`\`${name}\``), `docs/quality/PGLITE_REHEARSALS.md does not list ${name}`);
  const listed = [...doc.matchAll(/`([\w-]+-rehearsal\.cjs)`/g)].map(match => match[1]);
  for (const name of listed) assert.ok(files.includes(name), `the page lists ${name} but the file does not exist`);
});
