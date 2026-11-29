# CI 전용 — GitHub 윈도우 서버에서 설치·클립보드 읽기/쓰기·단축키·로컬 서버·제거를 실제로 해 보고 결과를 표로 남겨요.
# 클립보드 코드는 app.js 안의 PowerShell(PS_CLIP·PS_WATCH)을 그대로 꺼내서 앱이 하는 방식 그대로 돌려요.
# 실행: powershell -NoProfile -ExecutionPolicy Bypass -File windows\ci-check.ps1
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
$base = 'http://127.0.0.1:4180'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$results = New-Object System.Collections.ArrayList
function Check([string]$name, [scriptblock]$body, [switch]$Soft) {
  try {
    $msg = ((& $body) | Out-String).Trim() -replace '[\x00-\x1f]+', ' '
    [void]$results.Add([pscustomobject]@{ Name = $name; Ok = $true; Soft = [bool]$Soft; Msg = $msg })
    Write-Host "PASS  $name  $msg"
  } catch {
    $em = $_.Exception.Message -replace '[\x00-\x1f]+', ' '
    [void]$results.Add([pscustomobject]@{ Name = $name; Ok = $false; Soft = [bool]$Soft; Msg = $em })
    Write-Host ("{0}  {1}  — {2}" -f $(if ($Soft) { 'WARN' } else { 'FAIL' }), $name, $em)
  }
}
function Wait-Until([scriptblock]$cond, [int]$sec = 20) {
  $t = [DateTime]::Now.AddSeconds($sec)
  while ([DateTime]::Now -lt $t) { try { $r = & $cond; if ($r) { return $r } } catch {} ; Start-Sleep -Milliseconds 400 }
  return $null
}
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

# ---- 0) app.js 안의 PowerShell을 앱처럼 임시 폴더에 꺼내기 (BOM 붙여서)
$dir = Join-Path ([IO.Path]::GetTempPath()) '건네기 테스트'
Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$js = [IO.File]::ReadAllText((Join-Path $root 'app.js'), $utf8)
function Pull([string]$const) {
  $m = [regex]::Match($js, "const $const = String\.raw``([\s\S]*?)``;")
  if (-not $m.Success) { throw "app.js에서 $const 를 찾지 못했어요" }
  return $m.Groups[1].Value
}
[IO.File]::WriteAllText((Join-Path $dir 'clip.ps1'), [char]0xFEFF + (Pull 'PS_CLIP'), $utf8)
[IO.File]::WriteAllText((Join-Path $dir 'watch.ps1'), [char]0xFEFF + (Pull 'PS_WATCH'), $utf8)
function Clip([string]$op) {
  Remove-Item -LiteralPath (Join-Path $dir 'out.json') -Force -ErrorAction SilentlyContinue
  Push-Location -LiteralPath $dir
  try { $o = cmd /c "powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -STA -File clip.ps1 -Op $op" 2>&1 | Out-String } finally { Pop-Location }
  $j = Join-Path $dir 'out.json'
  if (-not (Test-Path -LiteralPath $j)) { throw "out.json 없음: $o" }
  $r = [IO.File]::ReadAllText($j, $utf8) | ConvertFrom-Json
  if (-not $r.ok) { throw "clip.ps1 $op 실패: $($r.error)" }
  return $r
}
function Clean { foreach ($n in 'in.txt', 'in.html', 'in.png', 'in.lst', 'out.txt', 'out.html', 'out.png') { Remove-Item -LiteralPath (Join-Path $dir $n) -Force -ErrorAction SilentlyContinue } }

# ---- 1) 스크립트 문법·BOM
Check '스크립트 문법 (Windows PowerShell 5.1)' {
  $bad = @(); $n = 0
  $files = @(Get-ChildItem -LiteralPath (Join-Path $root 'windows') -Filter *.ps1) + @(Get-Item -LiteralPath (Join-Path $dir 'clip.ps1'), (Join-Path $dir 'watch.ps1'))
  foreach ($f in $files) {
    $n++
    $errs = $null; [void][System.Management.Automation.Language.Parser]::ParseFile($f.FullName, [ref]$null, [ref]$errs)
    if ($errs) { $bad += "$($f.Name): $($errs[0].Message)" }
    $b = [IO.File]::ReadAllBytes($f.FullName)
    if (-not ($b.Length -gt 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF)) { $bad += "$($f.Name): UTF-8 BOM 없음" }
  }
  if ($bad) { throw ($bad -join ' / ') }
  "${n}개 파일 (app.js 안의 clip.ps1·watch.ps1 포함)"
}

# ---- 2) 클립보드: 앱이 쓰는 그대로
$text = "안녕 클립보드 ✓ 한글·emoji 🍊`r`n둘째 줄"
Check '글 넣기 → 다른 앱에서 보임 (Get-Clipboard)' {
  Clean; [IO.File]::WriteAllText((Join-Path $dir 'in.txt'), $text, $utf8)
  Clip 'text' | Out-Null
  $g = (Get-Clipboard -Raw)
  if ($g -ne $text) { throw "다르게 들어갔어요: [$g]" }
  '같아요'
}
Check '글 읽기 (다른 앱이 복사한 것)' {
  Clean; Set-Clipboard -Value '메모장에서 복사한 글'
  $r = Clip 'get'
  $t = [IO.File]::ReadAllText((Join-Path $dir $r.text), $utf8)
  if ($t -ne '메모장에서 복사한 글') { throw "읽은 글: [$t]" }
  $t
}
Check '서식 있는 글 (HTML) 넣고 읽기' {
  Clean
  [IO.File]::WriteAllText((Join-Path $dir 'in.txt'), '굵은 글', $utf8)
  [IO.File]::WriteAllText((Join-Path $dir 'in.html'), '<b>굵은 글</b>', $utf8)
  Clip 'text' | Out-Null
  $r = Clip 'get'
  if (-not $r.html) { throw 'HTML이 없어요' }
  $h = [IO.File]::ReadAllText((Join-Path $dir $r.html), $utf8)
  if ($h -notmatch '<b>굵은 글</b>') { throw "HTML: $h" }
  'HTML 그대로'
}
Check '사진 넣고 읽기 (PNG)' {
  Clean
  $bmp = New-Object System.Drawing.Bitmap 120, 80; $g = [System.Drawing.Graphics]::FromImage($bmp); $g.Clear([System.Drawing.Color]::SeaGreen); $g.Dispose(); $bmp.Save((Join-Path $dir 'in.png'), [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
  Clip 'image' | Out-Null
  $r = Clip 'get'
  if (-not $r.image) { throw '사진이 없어요' }
  $im = [System.Drawing.Image]::FromFile((Join-Path $dir $r.image)); $wh = "$($im.Width)×$($im.Height)"; $im.Dispose()
  if ($wh -ne '120×80') { throw "크기 $wh" }
  $wh
}
Check '파일 넣기 → 탐색기에 붙여넣을 수 있음 (FileDrop)' {
  Clean
  $a = Join-Path $dir '받은 파일 1.txt'; $b = Join-Path $dir '사진 2.png'
  [IO.File]::WriteAllText($a, 'x', $utf8); Copy-Item -LiteralPath (Join-Path $dir 'out.png') -Destination $b -ErrorAction SilentlyContinue; if (-not (Test-Path -LiteralPath $b)) { [IO.File]::WriteAllText($b, 'y', $utf8) }
  [IO.File]::WriteAllLines((Join-Path $dir 'in.lst'), [string[]]@($a, $b), $utf8)
  Clip 'files' | Out-Null
  $drop = @([System.Windows.Forms.Clipboard]::GetFileDropList())
  if ($drop.Count -ne 2 -or $drop[0] -ne $a) { throw "파일 목록: $($drop -join ', ')" }
  $r = Clip 'get'
  if (@($r.files).Count -ne 2) { throw "읽은 파일 수 $(@($r.files).Count)" }
  "$($drop.Count)개"
}
Check '복사 감지 (watch.ps1)' {
  $out = Join-Path $dir 'w.out'; $err = Join-Path $dir 'w.err'
  $p = Start-Process powershell.exe -ArgumentList @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', "`"$(Join-Path $dir 'watch.ps1')`"") -RedirectStandardOutput $out -RedirectStandardError $err -WindowStyle Hidden -PassThru
  try {
    if (-not (Wait-Until { (Get-Content -LiteralPath $out -Raw -ErrorAction SilentlyContinue) -match '^R ' } 15)) { throw ("시작 줄(R)이 없어요: " + (Get-Content -LiteralPath $err -Raw -ErrorAction SilentlyContinue)) }
    Set-Clipboard -Value ('바뀜 ' + [DateTime]::Now.Ticks)
    if (-not (Wait-Until { (Get-Content -LiteralPath $out -Raw -ErrorAction SilentlyContinue) -match "`nC " } 6)) { throw '바뀐 줄(C)이 없어요' }
  } finally { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
  'R → C'
}
Check '단축키 스크립트 단독 실행 (READY)' {
  $out = Join-Path $dir 'hk.out'; $err = Join-Path $dir 'hk.err'
  $p = Start-Process powershell.exe -ArgumentList @('-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', "`"$(Join-Path $root 'windows\hotkey.ps1')`"", '-Hotkey', 'Alt+Shift+F11') -RedirectStandardOutput $out -RedirectStandardError $err -WindowStyle Hidden -PassThru
  $ok = Wait-Until { (Get-Content -LiteralPath $out -Raw -ErrorAction SilentlyContinue) -match 'READY' } 15
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  if (-not $ok) { throw ('READY가 안 나왔어요: ' + (Get-Content -LiteralPath $err -Raw -ErrorAction SilentlyContinue)) }
  'READY'
}

# ---- 3) 설치 → 서버 → PC 기능 API
Check '설치 (windows-setup.bat)' {
  Push-Location -LiteralPath $root
  try { $o = cmd /c 'windows-setup.bat < nul' 2>&1 | Out-String } finally { Pop-Location }
  if ($LASTEXITCODE -ne 0) { throw "종료 코드 $LASTEXITCODE`n$o" }
  '종료 코드 0'
}
Check '로그인할 때 켜기 (Run)' { $v = (Get-ItemProperty -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run').ClipHandoff; if ($v -notmatch 'background\.vbs') { throw "값: $v" }; $v }
Check '시작 메뉴 바로 가기' { $l = Join-Path ([Environment]::GetFolderPath('Programs')) '클립보드 건네기.lnk'; if (-not (Test-Path -LiteralPath $l)) { throw '없어요' }; $l }
Check '로컬 서버가 켜짐' {
  $r = Wait-Until { Invoke-RestMethod "$base/api/ping" -TimeoutSec 2 } 30
  if (-not $r -or $r.app -ne 'clip-handoff') { throw '4180에서 응답이 없어요' }
  'clip-handoff'
}
$token = $null
Check 'PC 화면에만 PC 기능 열쇠가 들어 있음' {
  $html = (Invoke-WebRequest -UseBasicParsing "$base/").Content
  $m = [regex]::Match($html, 'window\.__CLIP_LOCAL=(\{.*?\});')
  if (-not $m.Success) { throw '설정 줄이 없어요' }
  $cfg = $m.Groups[1].Value | ConvertFrom-Json
  if (-not $cfg.desk -or -not $cfg.token) { throw 'desk/token 없음' }
  if ($cfg.os.platform -ne 'win32') { throw "platform $($cfg.os.platform)" }
  $script:token = $cfg.token
  "platform $($cfg.os.platform)"
}
Check '앱과 같은 길로 클립보드 읽기 (서버 exec → clip.ps1)' {
  if (-not $token) { throw '열쇠 없음' }
  Set-Clipboard -Value '서버로 읽기'
  Remove-Item -LiteralPath (Join-Path $dir 'out.json') -Force -ErrorAction SilentlyContinue
  $body = @{ cmd = 'powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -STA -File clip.ps1 -Op get'; opts = @{ cwd = $dir; timeout = 30000 } } | ConvertTo-Json -Compress
  $r = Invoke-RestMethod -Method Post -Uri "$base/api/desk/exec" -Headers @{ 'X-Clip-Token' = $token } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body))
  if ($r.code -ne 0) { throw "exec 코드 $($r.code): $($r.stderr)" }
  $o = [IO.File]::ReadAllText((Join-Path $dir 'out.json'), $utf8) | ConvertFrom-Json
  $t = [IO.File]::ReadAllText((Join-Path $dir $o.text), $utf8)
  if ($t -ne '서버로 읽기') { throw "읽은 글 [$t]" }
  $t
}
Check '서버로 단축키 등록 (Alt+Shift+C)' {
  if (-not $token) { throw '열쇠 없음' }
  $r = Invoke-RestMethod -Method Post -Uri "$base/api/desk/hotkey" -Headers @{ 'X-Clip-Token' = $token } -ContentType 'application/json' -Body (@{ accel = 'Alt+Shift+C'; c = 'ci' } | ConvertTo-Json -Compress)
  if (-not $r.ok) { throw '등록 실패' }
  'ok'
}
Check '열쇠 없이는 PC 기능을 못 씀' {
  try { Invoke-RestMethod -Method Post -Uri "$base/api/desk/exec" -ContentType 'application/json' -Body '{"cmd":"whoami"}' | Out-Null; throw '막히지 않았어요' }
  catch { if ($_.Exception.Message -match '막히지') { throw } }
  '403'
}

Check '서버를 끄면 단축키 듣기도 끝남' {
  $n = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -like "*$(Join-Path $root 'server.js')*" })
  if (-not $n.Count) { throw '서버가 없어요' }
  $before = @(Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*hotkey.ps1*' }).Count
  $n | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  $gone = Wait-Until { -not @(Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*hotkey.ps1*' }).Count } 10
  if (-not $gone) { throw 'hotkey.ps1이 남아서 단축키를 붙잡고 있어요' }
  "단축키 창 ${before}개 → 0"
}

# ---- 4) 제거
Check '제거 (uninstall.ps1)' {
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'windows\uninstall.ps1') | Out-Null
  if ((Get-ItemProperty -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run').ClipHandoff) { throw '자동 실행이 남았어요' }
  if (Test-Path -LiteralPath (Join-Path ([Environment]::GetFolderPath('Programs')) '클립보드 건네기.lnk')) { throw '바로 가기가 남았어요' }
  $gone = Wait-Until { try { Invoke-RestMethod "$base/api/ping" -TimeoutSec 1 | Out-Null; $false } catch { $true } } 10
  if (-not $gone) { throw '서버가 남았어요' }
  '깨끗해요'
}

# ---- 결과
$hard = @($results | Where-Object { -not $_.Ok -and -not $_.Soft })
$md = "### 클립보드 건네기 — 윈도우 검사`n`n| | 항목 | 결과 |`n|---|---|---|`n"
foreach ($r in $results) { $md += "| $(if ($r.Ok) { '✅' } elseif ($r.Soft) { '⚠️' } else { '❌' }) | $($r.Name) | $(($r.Msg -replace '\|', '/' -replace "`r?`n", ' ')) |`n" }
$md += "`n$([Environment]::OSVersion.VersionString) · PowerShell $($PSVersionTable.PSVersion) · node $(& node --version)`n"
if ($env:GITHUB_STEP_SUMMARY) { [IO.File]::AppendAllText($env:GITHUB_STEP_SUMMARY, $md, $utf8) }
Write-Host $md
if ($hard.Count) { exit 1 }
