// Fail-closed preconditions of scripts/play-release.ps1 (completion plan 19/12, step B1).
// Static: the checks exist and run before the upload key, the password prompt and the export.
// Dynamic: -DryRun in a disposable synthetic Git repository (never this checkout), so it signs, builds and uploads nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const scriptPath = path.join(repo, "scripts", "play-release.ps1");
const source = fs.readFileSync(scriptPath, "utf8");
const buildBlock = source.slice(source.indexOf("if ($Build) {"));
const dryRunBlock = source.slice(source.indexOf("if ($DryRun) {"), source.indexOf("if ($Build) {"));

test("script is UTF-8 with BOM so Windows PowerShell 5.1 reads the Vietnamese messages", () => {
  assert.deepEqual([...fs.readFileSync(scriptPath).subarray(0, 3)], [0xef, 0xbb, 0xbf]);
});

test("every required precondition is present", () => {
  assert.match(source, /Invoke-Git @\("status", "--porcelain"\)/, "clean tree incl. untracked files");
  assert.doesNotMatch(source, /status", "--porcelain", "--untracked-files=no"/, "untracked files must count");
  assert.match(source, /"rev-parse", "--verify", "--quiet", "\$Commit\^\{commit\}"/, "HEAD equals -Commit");
  assert.match(source, /"merge-base", "--is-ancestor", "HEAD", "main"/, "commit contained in main");
  assert.match(source, /"run", "list", "--commit", \$full, "--workflow", "quality\.yml"/, "CI run on exactly this commit");
  assert.match(source, /conclusion -ne "success"/);
  assert.match(source, /status -ne "completed"/);
  assert.match(source, /Get-Command gh/, "missing gh fails closed");
  assert.match(source, /"auth", "status"/, "unauthenticated gh fails closed");
  assert.match(source, /RELEASE_LEDGER\.md/);
  assert.match(source, /"show", "\$\{lastCommit\}:android\/app\/build\.gradle"/, "Gradle value at the last released commit");
  assert.match(source, /\$VersionCode -le \$maxCode -or \$VersionCode -le \$gradleCode/);
  assert.match(source, /androidNextRelease/);
  assert.match(source, /\$VersionName -cne \$planned\.versionName/);
  assert.match(source, /Invoke-Native "npm" @\("run", "check:ios15"\)/);
  assert.match(source, /Cây vẫn sạch sau check:ios15/);
});

test("-Build runs the preconditions before the key, the password and the export, and archives the verified commit", () => {
  const pre = buildBlock.indexOf("Invoke-Preconditions");
  const stop = buildBlock.indexOf("if ($failed -gt 0) { throw");
  assert.ok(pre > 0 && stop > pre);
  for (const later of ["Test-Path $store", "Read-Host", "MCY_UPLOAD_STORE_PASSWORD = $plain", "archive", "android:release:bundle"]) {
    const at = buildBlock.indexOf(later);
    assert.ok(at > stop, `${later} must come after the precondition stop`);
  }
  assert.match(buildBlock, /git -C \$repo archive \$full /, "archive the verified commit, not a moving HEAD");
  assert.doesNotMatch(buildBlock, /archive HEAD/);
  assert.match(buildBlock, /skipCiCheck: /, "the skip is recorded in the evidence file");
  assert.match(buildBlock, /WARNING: CI was NOT checked/);
});

test("-DryRun touches no key, password, export or evidence file and exits before -Build", () => {
  assert.ok(dryRunBlock.includes("Invoke-Preconditions"));
  assert.match(dryRunBlock, /exit 1 } else { exit 0 }/);
  for (const forbidden of ["Read-Host", "$store", "archive", "WriteAllLines", "android:release"]) assert.ok(!dryRunBlock.includes(forbidden), forbidden);
  assert.ok(source.indexOf("if ($DryRun) {") < source.indexOf("if ($Build) {"));
});

test("the planned release in release-profile.json is well formed", () => {
  const profile = JSON.parse(fs.readFileSync(path.join(repo, "docs/release/release-profile.json"), "utf8"));
  const next = profile.androidNextRelease;
  assert.ok(Number.isInteger(next?.versionCode) && next.versionCode > 0);
  assert.match(next.versionName, /^\d+\.\d+\.\d+$/);
  const ledger = fs.readFileSync(path.join(repo, "docs/release/RELEASE_LEDGER.md"), "utf8");
  const codes = ledger.split("\n").filter((l) => /^\|\s*\d+\s*\|/.test(l)).map((l) => Number(l.split("|")[1]));
  assert.ok(next.versionCode > Math.max(...codes), "planned versionCode must exceed the ledger");
});

// ---- dynamic -DryRun in a synthetic repository ----
const shell = process.platform === "win32" ? "powershell.exe" : "pwsh";
const shellOk = spawnSync(shell, ["-NoProfile", "-Command", "exit 0"], { stdio: "ignore" }).status === 0;

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mcy-play-release-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", `safe.directory=${root}`, "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=" + (process.platform === "win32" ? "NUL" : "/dev/null"), "-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const write = (p, text) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), text); };
  const commit = (msg) => { git("add", "-A"); git("-c", "user.name=Synthetic", "-c", "user.email=synthetic@example.invalid", "commit", "--quiet", "-m", msg); return git("rev-parse", "HEAD"); };
  git("-c", "init.defaultBranch=main", "init", "--quiet");
  fs.mkdirSync(path.join(root, "scripts"));
  fs.copyFileSync(scriptPath, path.join(root, "scripts", "play-release.ps1"));
  write(".gitignore", "/mcy-*-preconditions.txt\n");
  write("android/app/build.gradle", 'versionCode Integer.parseInt(System.getenv("MCY_VERSION_CODE") ?: "1")\n');
  write("package.json", JSON.stringify({ name: "synthetic", private: true, scripts: { "check:ios15": "node -e \"process.exit(0)\"" } }));
  const released = commit("released");
  write("docs/release/RELEASE_LEDGER.md", `| versionCode | versionName | Ngày | Commit |\n|---|---|---|---|\n| 9 | 1.0.7 | 2026-11-15 | ${released} |\n`);
  write("docs/release/release-profile.json", JSON.stringify({ androidNextRelease: { versionCode: 10, versionName: "1.0.8" } }));
  const head = commit("candidate");
  const run = (...args) => {
    const r = spawnSync(shell, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(root, "scripts", "play-release.ps1"), "-DryRun", ...args], { cwd: root, encoding: "utf8", env: { ...process.env, GH_PROMPT_DISABLED: "1" }, timeout: 120000 });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  return { root, git, write, commit, head, run };
}
const line = (out, name) => out.split(/\r?\n/).find((l) => l.includes(` ${name}:`)) ?? "";
const noFilesWritten = (f) => { assert.equal(f.git("status", "--porcelain", "--ignored"), ""); };

test("dry run passes every check on a clean synthetic candidate, with CI skipped loudly", { skip: !shellOk && `${shell} not available` }, (t) => {
  const f = fixture(t);
  const r = f.run("-Commit", f.head, "-VersionCode", "10", "-VersionName", "1.0.8", "-SkipCiCheck");
  assert.equal(r.code, 0, r.out);
  for (const name of ["Cây làm việc sạch", "HEAD đúng commit đã báo", "Commit nằm trong main", "versionCode tăng", "Số hiệu khớp kế hoạch", "npm run check:ios15", "Cây vẫn sạch sau check:ios15"]) assert.match(line(r.out, name), /^PASS/, name);
  assert.match(line(r.out, "CI xanh trên commit"), /^BỎ QUA/);
  assert.match(r.out, /CẢNH BÁO: -SkipCiCheck/);
  assert.match(r.out, /KẾT QUẢ: ĐẠT/);
  noFilesWritten(f);
});

test("dry run fails closed when CI cannot be confirmed", { skip: !shellOk && `${shell} not available` }, (t) => {
  const f = fixture(t);
  const r = f.run("-Commit", f.head, "-VersionCode", "10", "-VersionName", "1.0.8");
  assert.equal(r.code, 1, r.out);
  assert.match(line(r.out, "CI xanh trên commit"), /^FAIL/);
  assert.match(r.out, /KẾT QUẢ: CHƯA ĐẠT/);
  noFilesWritten(f);
});

test("dry run fails on an untracked file, a missing or wrong commit, and a branch outside main", { skip: !shellOk && `${shell} not available` }, (t) => {
  const f = fixture(t);
  f.write("stray.txt", "untracked");
  let r = f.run("-Commit", f.head, "-VersionCode", "10", "-VersionName", "1.0.8", "-SkipCiCheck");
  assert.equal(r.code, 1);
  assert.match(line(r.out, "Cây làm việc sạch"), /^FAIL/);
  fs.rmSync(path.join(f.root, "stray.txt"));
  r = f.run("-VersionCode", "10", "-VersionName", "1.0.8", "-SkipCiCheck");
  assert.equal(r.code, 1);
  assert.match(line(r.out, "HEAD đúng commit đã báo"), /^FAIL/);
  f.git("switch", "--quiet", "-c", "side");
  f.write("side.txt", "side");
  const side = f.commit("side work");
  r = f.run("-Commit", side, "-VersionCode", "10", "-VersionName", "1.0.8", "-SkipCiCheck");
  assert.equal(r.code, 1);
  assert.match(line(r.out, "Commit nằm trong main"), /^FAIL/);
  r = f.run("-Commit", f.head, "-VersionCode", "10", "-VersionName", "1.0.8", "-SkipCiCheck");
  assert.match(line(r.out, "HEAD đúng commit đã báo"), /^FAIL/);
});

test("dry run fails on a non-increasing versionCode or a versionName that differs from the plan", { skip: !shellOk && `${shell} not available` }, (t) => {
  const f = fixture(t);
  let r = f.run("-Commit", f.head, "-VersionCode", "9", "-VersionName", "1.0.8", "-SkipCiCheck");
  assert.equal(r.code, 1);
  assert.match(line(r.out, "versionCode tăng"), /^FAIL/);
  r = f.run("-Commit", f.head, "-VersionCode", "10", "-VersionName", "1.0.9", "-SkipCiCheck");
  assert.equal(r.code, 1);
  assert.match(line(r.out, "Số hiệu khớp kế hoạch"), /^FAIL/);
});

test("dry run reports a red check:ios15 as FAIL", { skip: !shellOk && `${shell} not available` }, (t) => {
  const f = fixture(t);
  f.write("package.json", JSON.stringify({ name: "synthetic", private: true, scripts: { "check:ios15": "node -e \"process.exit(3)\"" } }));
  const head = f.commit("red gate");
  const r = f.run("-Commit", head, "-VersionCode", "10", "-VersionName", "1.0.8", "-SkipCiCheck");
  assert.equal(r.code, 1);
  assert.match(line(r.out, "npm run check:ios15"), /^FAIL/);
});
