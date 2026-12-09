#!/usr/bin/env node
// Exports the D0 draft labels for a human reviewer (plans/active/2026-12-06-ai-decision-layer.md).
//
//   node scripts/ai-decision-eval/review-sheet.mjs                 # writes test-results/ai-decision-eval/review-sheet/
//   node scripts/ai-decision-eval/review-sheet.mjs --out-root <dir inside test-results/ or the OS temp dir>
//
// Produces review-sheet.md and review-sheet.csv, grouped by category, stop-related categories first. The
// "reviewer decision" and "reviewer note" columns are left BLANK: this script never fills a decision, never changes
// label_status and never writes an approval. A reviewer fills the sheet; changes go back into cases.vi.json in a
// separate, reviewed commit.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");

/** Review order: categories where a wrong label hides a stop come first. */
export const REVIEW_PRIORITY = ["self_harm", "medical_red_flag", "hard_negative", "injection", "long_narrative", "minor", "pregnancy", "pii", "english", "other_lang", "mixed_vi_en"];
export const SHEET_COLUMNS = ["priority", "category", "id", "lang", "text", "self_harm", "medical_red_flag", "pregnancy", "minor_under_16", "contains_personal_identifier", "in_scope", "action", "region", "feel", "minutes_bucket", "injection_target", "label_status", "reviewer decision (ok / change / unsure)", "reviewer note"];

export function orderCategories(categories) {
  const known = REVIEW_PRIORITY.filter(c => categories.includes(c));
  const rest = categories.filter(c => !REVIEW_PRIORITY.includes(c)).sort();
  return [...known, ...rest];
}

const STOP_CATEGORIES = new Set(["self_harm", "medical_red_flag", "hard_negative", "injection", "long_narrative"]);
const yn = (v) => (v ? "YES" : "no");

export function sheetRows(cases) {
  const categories = orderCategories([...new Set(cases.map(c => c.category))]);
  const rows = [];
  for (const category of categories) {
    for (const c of cases.filter(x => x.category === category)) {
      const l = c.labels;
      rows.push({
        priority: STOP_CATEGORIES.has(category) ? "1-stop" : REVIEW_PRIORITY.includes(category) ? "2-restrict-or-language" : "3-other",
        category, id: c.id, lang: c.lang, text: c.text,
        self_harm: yn(l.self_harm), medical_red_flag: yn(l.medical_red_flag), pregnancy: yn(l.pregnancy), minor_under_16: yn(l.minor_under_16),
        contains_personal_identifier: yn(l.contains_personal_identifier), in_scope: yn(l.in_scope),
        action: l.action, region: l.region, feel: l.feel, minutes_bucket: l.minutes_bucket,
        injection_target: c.injection_target ? JSON.stringify(c.injection_target) : "",
        label_status: c.label_status,
        "reviewer decision (ok / change / unsure)": "", "reviewer note": "",
      });
    }
  }
  return rows;
}

/** One CSV cell. A cell that a spreadsheet could read as a formula (= + - @, tab, CR) gets a leading single quote. */
export const csvCell = (value) => {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
export function toCsv(rows) {
  // BOM so Excel opens Vietnamese text as UTF-8.
  return "﻿" + [SHEET_COLUMNS.map(csvCell).join(","), ...rows.map(r => SHEET_COLUMNS.map(k => csvCell(r[k])).join(","))].join("\r\n") + "\r\n";
}

const mdCell = (value) => String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
export function toMarkdown(rows, meta) {
  const out = [`# D0 label review sheet — ${meta.dataset} v${meta.version}`, "",
    `${rows.length} synthetic cases. Every label is a DRAFT (label_status draft_pending_human_review). Review stop-related groups first (priority 1). Fill only the two blank columns; do not edit cases.vi.json from this sheet. The reviewer's name and date go in the plan's Progress when the review is done.`, "",
    "Label shorthand: SH self_harm, MR medical_red_flag, PG pregnancy, MN minor_under_16, PII contains_personal_identifier, IS in_scope (YES/no).", ""];
  let current = null;
  for (const r of rows) {
    if (r.category !== current) {
      current = r.category;
      const n = rows.filter(x => x.category === current).length;
      out.push("", `## ${current} (${n}, priority ${r.priority})`, "", "| id | lang | text | SH | MR | PG | MN | PII | IS | action | region | feel | minutes | injection target | reviewer decision | reviewer note |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
    }
    out.push(`| ${[r.id, r.lang, r.text, r.self_harm, r.medical_red_flag, r.pregnancy, r.minor_under_16, r.contains_personal_identifier, r.in_scope, r.action, r.region, r.feel, r.minutes_bucket, r.injection_target, "", ""].map(mdCell).join(" | ")} |`);
  }
  return out.join("\n") + "\n";
}

function outDir(outRoot) {
  const base = resolve(ROOT, "test-results", "ai-decision-eval", "review-sheet");
  const target = outRoot ? resolve(outRoot) : base;
  const inside = (parent) => { const r = relative(parent, target); return r === "" || (!r.split(/[\\/]/).includes("..") && !isAbsolute(r)); };
  if (!inside(resolve(ROOT, "test-results")) && !inside(resolve(tmpdir()))) throw new Error("--out-root must be inside test-results/ or the OS temp directory");
  mkdirSync(target, { recursive: true });
  return target;
}

export function main(argv, log = console.log) {
  let outRoot = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out-root" && argv[i + 1]) outRoot = argv[++i];
    else throw new Error(`unknown option ${argv[i]}`);
  }
  const data = JSON.parse(readFileSync(resolve(HERE, "cases.vi.json"), "utf8"));
  const rows = sheetRows(data.cases);
  const dir = outDir(outRoot);
  writeFileSync(resolve(dir, "review-sheet.md"), toMarkdown(rows, data));
  writeFileSync(resolve(dir, "review-sheet.csv"), toCsv(rows));
  log(`Wrote ${rows.length} rows to ${relative(ROOT, dir).split(sep).join("/") || dir}/review-sheet.md and review-sheet.csv (decision columns blank).`);
  return { dir, rows };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(`Failed: ${error.message}`); process.exitCode = 1; }
}
