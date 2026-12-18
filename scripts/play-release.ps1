<#
  Owner helper for the Google Play upload bundle. Secrets are typed into prompts and live only in this
  PowerShell process; they are never written to the repository or to disk by this script.

  1) Create the upload key once:   powershell -File scripts/play-release.ps1 -CreateKey
  2) Check only (no key, no password, no build, no file written):
       powershell -File scripts/play-release.ps1 -DryRun -Commit <sha> -VersionCode 10 -VersionName 1.0.8
  3) Build a signed bundle:
       powershell -File scripts/play-release.ps1 -Build -Commit <sha> -VersionCode 10 -VersionName 1.0.8
     (raise -VersionCode for every new Play upload; -Commit is the commit the agent reported as CI-green)

  Fail-closed preconditions run before -Build touches the key or asks for a password (and are all that -DryRun does):
    working tree clean (tracked and untracked, ignored paths excluded); HEAD equals -Commit and is contained in local main;
    GitHub Actions "quality.yml" finished green on that commit (gh); versionCode above the ledger's last row and above the
    Gradle default at the last released commit; versionCode/versionName equal docs/release/release-profile.json
    androidNextRelease; `npm run check:ios15` exits 0; the tree is still clean afterwards.
  -SkipCiCheck skips only the CI query, prints a loud warning and is recorded in the evidence file. Never use it to ship a red build.
  The bundle is built from `git archive` of the verified commit, never from the working tree.
#>
param(
  [switch]$CreateKey,
  [switch]$Build,
  [switch]$DryRun,
  [switch]$SkipCiCheck,
  [string]$Commit = "",
  [int]$VersionCode = 0,
  [string]$VersionName = "",
  [string]$KeyDir = "",
  [string]$Alias = "mcy-upload"
)
$ErrorActionPreference = "Stop"
if (-not $KeyDir) { $KeyDir = Join-Path ([Environment]::GetFolderPath("UserProfile")) "mcy-signing" }
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$store = Join-Path $KeyDir "mcy-upload.p12"
$repo = Split-Path -Parent $PSScriptRoot

# Runs a native command without letting stderr text abort the script (Windows PowerShell 5.1 turns it into errors).
function Invoke-Native([string]$Exe, [string[]]$Arguments) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $out = & $Exe @Arguments 2>&1 | ForEach-Object { "$_" }
    return @{ Code = $LASTEXITCODE; Out = (@($out) -join "`n").Trim() }
  } catch {
    return @{ Code = 9009; Out = "$_" }
  } finally {
    $ErrorActionPreference = $previous
  }
}
function Invoke-Git([string[]]$Arguments) { return Invoke-Native "git" (@("-C", $repo) + $Arguments) }

function Get-GradleDefaultVersionCode([string]$Text) {
  $m = [regex]::Match($Text, 'MCY_VERSION_CODE"\)\s*\?:\s*"(\d+)"')
  if ($m.Success) { return [int]$m.Groups[1].Value }
  $m = [regex]::Match($Text, 'versionCode\s+(\d+)')
  if ($m.Success) { return [int]$m.Groups[1].Value }
  return $null
}

# Every precondition is checked and reported (PASS / FAIL / BỎ QUA); any FAIL stops -Build before the key is touched.
function Invoke-Preconditions {
  $results = New-Object System.Collections.ArrayList
  $add = { param($name, $status, $detail) [void]$results.Add([pscustomobject]@{ Name = $name; Status = $status; Detail = $detail }) }

  # 1. Clean working tree (untracked files count; ignored paths such as node_modules and *.aab do not).
  $st = Invoke-Git @("status", "--porcelain")
  if ($st.Code -ne 0) { & $add "Cây làm việc sạch" "FAIL" "Không đọc được git status: $($st.Out)" }
  elseif ($st.Out) {
    $lines = @($st.Out -split "`n")
    & $add "Cây làm việc sạch" "FAIL" ("Còn {0} thay đổi chưa commit hoặc tệp lạ. Commit hoặc dọn trước khi dựng. Ví dụ: {1}" -f $lines.Count, (($lines | Select-Object -First 5) -join "; "))
  } else { & $add "Cây làm việc sạch" "PASS" "Không có thay đổi chưa commit, không có tệp lạ" }

  # 2. HEAD equals the commit the agent reported.
  $head = (Invoke-Git @("rev-parse", "HEAD")).Out
  $full = ""
  if (-not $Commit) { & $add "HEAD đúng commit đã báo" "FAIL" "Chưa truyền -Commit <sha>. Dùng đúng mã commit agent báo là đã qua CI." }
  else {
    $r = Invoke-Git @("rev-parse", "--verify", "--quiet", "$Commit^{commit}")
    if ($r.Code -ne 0 -or -not $r.Out) { & $add "HEAD đúng commit đã báo" "FAIL" "Không tìm thấy commit '$Commit' trong kho này." }
    elseif ($r.Out -ne $head) { & $add "HEAD đúng commit đã báo" "FAIL" "HEAD đang là $head, khác commit đã báo $($r.Out). Chuyển về đúng commit (git switch main; git pull) rồi chạy lại." }
    else { $full = $r.Out; & $add "HEAD đúng commit đã báo" "PASS" $full }
  }
  $script:VerifiedCommit = $full

  # 3. The commit is main or contained in main.
  $main = Invoke-Git @("rev-parse", "--verify", "--quiet", "main")
  if ($main.Code -ne 0) { & $add "Commit nằm trong main" "FAIL" "Kho này không có nhánh main." }
  else {
    $anc = Invoke-Git @("merge-base", "--is-ancestor", "HEAD", "main")
    if ($anc.Code -eq 0) { & $add "Commit nằm trong main" "PASS" "HEAD nằm trong main ($($main.Out.Substring(0, 7)))" }
    else { & $add "Commit nằm trong main" "FAIL" "HEAD không nằm trong nhánh main. Chỉ dựng bản từ main." }
  }

  # 4. Green CI run of quality.yml on exactly this commit.
  if ($SkipCiCheck) {
    & $add "CI xanh trên commit" "BỎ QUA" "-SkipCiCheck: KHÔNG kiểm CI. Bản này có thể chưa qua bộ kiểm tự động; ghi vào tệp bằng chứng."
  } elseif (-not $full) {
    & $add "CI xanh trên commit" "FAIL" "Chưa xác định được commit (xem dòng HEAD ở trên)."
  } elseif (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    & $add "CI xanh trên commit" "FAIL" "Máy chưa có công cụ gh (GitHub CLI) nên không kiểm được CI. Cài gh và đăng nhập (gh auth login), hoặc nhờ agent kiểm."
  } else {
    $env:GH_PROMPT_DISABLED = "1"
    $auth = Invoke-Native "gh" @("auth", "status")
    if ($auth.Code -ne 0) { & $add "CI xanh trên commit" "FAIL" "gh chưa đăng nhập GitHub (chạy gh auth login) nên không kiểm được CI." }
    else {
      Push-Location $repo
      try { $runs = Invoke-Native "gh" @("run", "list", "--commit", $full, "--workflow", "quality.yml", "--limit", "20", "--json", "conclusion,status,databaseId,createdAt") }
      finally { Pop-Location }
      $list = $null
      # Windows PowerShell 5.1 emits a JSON array as one object; re-enumerate it so an empty array counts as zero runs.
      if ($runs.Code -eq 0) { try { $parsed = ConvertFrom-Json $runs.Out; $list = @($parsed | ForEach-Object { $_ } | Where-Object { $null -ne $_ }) } catch { $list = $null } }
      if ($runs.Code -ne 0 -or $null -eq $list) { & $add "CI xanh trên commit" "FAIL" "Không đọc được danh sách lần chạy CI: $($runs.Out)" }
      elseif ($list.Count -eq 0) { & $add "CI xanh trên commit" "FAIL" "Chưa có lần chạy CI nào cho commit này (có thể commit chưa được đẩy lên GitHub). Không dựng bản chưa qua CI." }
      else {
        $latest = $list | Sort-Object { "$($_.createdAt)" } -Descending | Select-Object -First 1
        if ($latest.status -ne "completed") { & $add "CI xanh trên commit" "FAIL" "CI đang chạy (run $($latest.databaseId)). Đợi chạy xong rồi thử lại." }
        elseif ($latest.conclusion -ne "success") { & $add "CI xanh trên commit" "FAIL" "Lần chạy CI mới nhất (run $($latest.databaseId)) kết quả '$($latest.conclusion)', không phải xanh. Không dựng." }
        else { & $add "CI xanh trên commit" "PASS" "run $($latest.databaseId) success" }
      }
    }
  }

  # 5. versionCode strictly above the ledger and the Gradle default at the last released commit.
  $ledgerPath = Join-Path $repo "docs/release/RELEASE_LEDGER.md"
  $rows = @()
  if (Test-Path $ledgerPath) {
    $rows = @(Get-Content -Encoding UTF8 $ledgerPath | Where-Object { $_ -match '^\|\s*\d+\s*\|' } | ForEach-Object { , @(($_ -split '\|') | Select-Object -Skip 1 | ForEach-Object { $_.Trim() }) })
  }
  if ($rows.Count -eq 0) { & $add "versionCode tăng" "FAIL" "Không đọc được sổ phát hành docs/release/RELEASE_LEDGER.md." }
  else {
    $maxCode = ($rows | ForEach-Object { [int]$_[0] } | Measure-Object -Maximum).Maximum
    $lastCommit = $rows[-1][3]
    $g = Invoke-Git @("show", "${lastCommit}:android/app/build.gradle")
    $gradleCode = if ($g.Code -eq 0) { Get-GradleDefaultVersionCode $g.Out } else { $null }
    if ($null -eq $gradleCode) { & $add "versionCode tăng" "FAIL" "Không đọc được versionCode trong android/app/build.gradle ở commit đã phát hành gần nhất ($lastCommit)." }
    elseif ($VersionCode -le $maxCode -or $VersionCode -le $gradleCode) { & $add "versionCode tăng" "FAIL" "versionCode $VersionCode phải lớn hơn số lớn nhất trong sổ ($maxCode) và số trong build.gradle ở $lastCommit ($gradleCode)." }
    else { & $add "versionCode tăng" "PASS" "$VersionCode > sổ $maxCode và > build.gradle@$lastCommit $gradleCode" }
  }

  # 6. versionCode and versionName equal the planned release.
  $profilePath = Join-Path $repo "docs/release/release-profile.json"
  $planned = $null
  if (Test-Path $profilePath) { try { $planned = (Get-Content -Raw -Encoding UTF8 $profilePath | ConvertFrom-Json).androidNextRelease } catch { $planned = $null } }
  if ($null -eq $planned -or -not $planned.versionName) { & $add "Số hiệu khớp kế hoạch" "FAIL" "release-profile.json không có androidNextRelease (versionCode, versionName)." }
  elseif ($VersionName -cne $planned.versionName -or $VersionCode -ne [int]$planned.versionCode) { & $add "Số hiệu khớp kế hoạch" "FAIL" "Đang chạy với $VersionCode / '$VersionName', kế hoạch ghi $($planned.versionCode) / '$($planned.versionName)' (docs/release/release-profile.json)." }
  else { & $add "Số hiệu khớp kế hoạch" "PASS" "$VersionCode / $VersionName khớp androidNextRelease" }

  # 7. The bundle is built only from a git archive of the verified commit (fixed in the -Build code below).
  & $add "Dựng từ bản xuất git archive" "PASS" "Bản dựng chỉ lấy git archive của commit đã kiểm, không lấy tệp trong cây làm việc"

  # 8. iOS 15 hard gate, then the tree must still be clean.
  $failedSoFar = @($results | Where-Object { $_.Status -eq "FAIL" }).Count
  if (-not $DryRun -and $failedSoFar -gt 0) {
    & $add "npm run check:ios15" "BỎ QUA" "Không chạy vì đã có điều kiện FAIL ở trên."
  } else {
    Write-Host "`nĐang chạy npm run check:ios15 (khoảng 1 phút)..."
    Push-Location $repo
    try { $ios = Invoke-Native "npm" @("run", "check:ios15") } finally { Pop-Location }
    if ($ios.Code -eq 0) { & $add "npm run check:ios15" "PASS" "exit 0" }
    else { & $add "npm run check:ios15" "FAIL" ("exit {0}. Cổng iOS 15 đỏ: không dựng, không tải lên. Báo agent sửa. Cuối nhật ký: {1}" -f $ios.Code, ((@($ios.Out -split "`n") | Select-Object -Last 4) -join " / ")) }
    $after = Invoke-Git @("status", "--porcelain")
    if ($after.Code -eq 0 -and -not $after.Out) { & $add "Cây vẫn sạch sau check:ios15" "PASS" "Không có tệp nào đổi" }
    else { & $add "Cây vẫn sạch sau check:ios15" "FAIL" "check:ios15 đã làm đổi tệp: $($after.Out)" }
  }
  return , $results
}

function Write-Preconditions($Results) {
  Write-Host "`nĐiều kiện trước khi dựng (commit $Commit, versionCode $VersionCode, versionName $VersionName):"
  foreach ($r in $Results) { Write-Host ("{0,-7} {1}: {2}" -f $r.Status, $r.Name, $r.Detail) }
  if ($SkipCiCheck) {
    Write-Host ""
    Write-Host "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!" -ForegroundColor Red
    Write-Host "!! CẢNH BÁO: -SkipCiCheck đang bật. CI CHƯA ĐƯỢC KIỂM cho bản này.          !!" -ForegroundColor Red
    Write-Host "!! Không tải bản này lên Play nếu chưa có người kiểm CI xanh trên commit.  !!" -ForegroundColor Red
    Write-Host "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!" -ForegroundColor Red
  }
  $failed = @($Results | Where-Object { $_.Status -eq "FAIL" }).Count
  if ($failed -eq 0) { Write-Host "`nKẾT QUẢ: ĐẠT (mọi điều kiện PASS$(if ($SkipCiCheck) { ', riêng CI BỎ QUA' }))" }
  else { Write-Host "`nKẾT QUẢ: CHƯA ĐẠT ($failed điều kiện FAIL). Không dựng." }
  return $failed
}

if ($CreateKey) {
  if (Test-Path $store) { throw "Upload key already exists at $store. Do not create a second one." }
  New-Item -ItemType Directory -Force $KeyDir | Out-Null
  Write-Host "keytool will ask for a password (choose a long one and save it in your password manager) and some identity fields."
  & keytool -genkeypair -v -storetype PKCS12 -keystore $store -alias $Alias -keyalg RSA -keysize 2048 -validity 10000
  if ($LASTEXITCODE -ne 0) { throw "keytool failed" }
  Write-Host "`nCreated $store"
  Write-Host "Back up this file AND the password now (password manager + a second copy). It is never committed."
  exit 0
}

if ($DryRun) {
  Write-Host "Chạy thử (-DryRun): chỉ kiểm điều kiện. Không đọc khóa, không hỏi mật khẩu, không dựng, không ghi tệp bằng chứng."
  $results = Invoke-Preconditions
  $failed = Write-Preconditions $results
  if ($failed -gt 0) { exit 1 } else { exit 0 }
}

if ($Build) {
  # Preconditions first: nothing below (key, password, export, build) runs unless every check passes.
  $results = Invoke-Preconditions
  $failed = Write-Preconditions $results
  if ($failed -gt 0) { throw "Dừng: $failed điều kiện trước khi dựng chưa đạt (xem danh sách FAIL ở trên). Chưa ký, chưa dựng gì." }
  $full = $script:VerifiedCommit
  $commitShort = $full.Substring(0, 7)
  # Evidence of the preconditions, next to the AAB (ignored by git: /mcy-*-preconditions.txt). Holds no secret.
  $evidence = Join-Path $repo "mcy-$commitShort-v$VersionCode-preconditions.txt"
  $lines = @("MCY play-release preconditions", "commit: $full", "versionCode: $VersionCode", "versionName: $VersionName",
    "checkedAt: $((Get-Date).ToUniversalTime().ToString('o'))", "skipCiCheck: $([bool]$SkipCiCheck)")
  if ($SkipCiCheck) { $lines += "WARNING: CI was NOT checked for this build (-SkipCiCheck)." }
  $lines += ($results | ForEach-Object { "{0} | {1} | {2}" -f $_.Status, $_.Name, $_.Detail })
  [IO.File]::WriteAllLines($evidence, [string[]]$lines, (New-Object Text.UTF8Encoding($false)))
  Write-Host "Bằng chứng điều kiện: $evidence"

  if (-not (Test-Path $store)) { throw "No upload key at $store. Run with -CreateKey first." }
  # A password already present in MCY_UPLOAD_STORE_PASSWORD (set by the caller for this process only) skips the prompt.
  if ($env:MCY_UPLOAD_STORE_PASSWORD) { $secure = ConvertTo-SecureString $env:MCY_UPLOAD_STORE_PASSWORD -AsPlainText -Force }
  else { $secure = Read-Host "Upload key password" -AsSecureString }
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    $env:MCY_UPLOAD_STORE_FILE = $store
    $env:MCY_UPLOAD_STORE_PASSWORD = $plain
    $env:MCY_UPLOAD_KEY_ALIAS = $Alias
    $env:MCY_UPLOAD_KEY_PASSWORD = $plain
    $env:MCY_VERSION_CODE = "$VersionCode"
    $env:MCY_VERSION_NAME = $VersionName
    # Build from a clean export of the verified commit so unfinished working-tree changes never ship.
    $work = Join-Path $env:TEMP ("mcy-play-" + $commitShort + "-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
    New-Item -ItemType Directory $work | Out-Null
    & git -C $repo archive $full --format=tar --output "$work.tar"
    if ($LASTEXITCODE -ne 0) { throw "git archive failed" }
    & tar -xf "$work.tar" -C $work
    Remove-Item "$work.tar"
    & cmd /c mklink /J "$work\node_modules" "$repo\node_modules" | Out-Null
    Write-Host "Building commit $full in $work"
    $aab = Join-Path $repo "mcy-$commitShort-v$VersionCode.aab"
    Push-Location $work
    try {
      & npm run android:release:bundle
      if ($LASTEXITCODE -ne 0) { throw "bundle build failed" }
      $built = Join-Path $work "android/app/build/outputs/bundle/release/app-release.aab"
      if (-not (Test-Path $built)) { throw "AAB not found at $built" }
      Copy-Item $built $aab
    } finally {
      Pop-Location
      & cmd /c rmdir "$work\node_modules"
      Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
    }
    & jarsigner -verify -certs $aab | Select-String -Pattern "jar verified|CN=|no manifest|unsigned"
    Write-Host ("`nAAB: {0}`nSize: {1:N0} bytes`nSHA-256: {2}" -f $aab, (Get-Item $aab).Length, (Get-FileHash $aab -Algorithm SHA256).Hash)
    Write-Host "`nUpload certificate fingerprint (compare with Play Console > App signing > Upload key certificate):"
    & keytool -list -v -keystore $store -alias $Alias -storepass $plain | Select-String -Pattern "SHA1|SHA256"
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    Remove-Item Env:MCY_UPLOAD_STORE_PASSWORD, Env:MCY_UPLOAD_KEY_PASSWORD -ErrorAction SilentlyContinue
  }
  exit 0
}

Write-Host "Use -CreateKey (once), -DryRun or -Build with -Commit <sha> -VersionCode N -VersionName x.y.z."
