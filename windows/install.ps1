# 클립보드 건네기 — 윈도우에 붙이기 (관리자 권한 필요 없음, 내 계정에만)
#  · 로그인하면 숨어서 켜지고, PC용 창을 작게 열어 둬요 (단축키·받은 것 자동 복사가 늘 동작)
#  · 시작 메뉴에 "클립보드 건네기" 바로 가기
# 실행: powershell -ExecutionPolicy Bypass -File windows\install.ps1 [-NoStartup]
param([switch]$NoStartup)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$server = Join-Path $root 'server.js'
$icon = Join-Path $PSScriptRoot 'icon.ico'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { Write-Host 'Node.js가 필요해요. https://nodejs.org 에서 LTS를 설치한 뒤 다시 실행하세요.' -ForegroundColor Red; exit 1 }
$major = [int](((& $node --version) -replace '^v', '') -split '\.')[0]
if ($major -lt 18) { Write-Host "Node.js 18 이상이 필요해요 (지금 $major)." -ForegroundColor Red; exit 1 }

$dir = Join-Path $env:LOCALAPPDATA 'ClipHandoff'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
# 아이콘은 설치 폴더로 복사해서 써요 (앱 폴더 경로에 한글이 있어도 바로 가기가 깨지지 않게)
Copy-Item -LiteralPath $icon -Destination (Join-Path $dir 'icon.ico') -Force
$icon = Join-Path $dir 'icon.ico'
function Write-Vbs($name, $extra) {
  $body = @"
Set sh = CreateObject("WScript.Shell")
sh.Run """$node"" ""$server""$extra", 0, False
"@
  Set-Content -LiteralPath (Join-Path $dir $name) -Value $body -Encoding Unicode
}
Write-Vbs 'background.vbs' ' --background'
Write-Vbs 'open.vbs' ''

$cu = [Microsoft.Win32.Registry]::CurrentUser
$run = $cu.CreateSubKey('Software\Microsoft\Windows\CurrentVersion\Run')
if ($NoStartup) { $run.DeleteValue('ClipHandoff', $false) } else { $run.SetValue('ClipHandoff', "wscript.exe `"$(Join-Path $dir 'background.vbs')`"") }
$run.Close()

$lnk = Join-Path ([Environment]::GetFolderPath('Programs')) '클립보드 건네기.lnk'
$sh = New-Object -ComObject WScript.Shell
# WSH 바로 가기는 한글 파일 이름을 못 쓰는 PC가 있어서, 영문 이름으로 저장한 뒤 옮겨요
$tmpLnk = Join-Path $dir 'cliphandoff-shortcut.lnk'
$s = $sh.CreateShortcut($tmpLnk)
$s.TargetPath = 'wscript.exe'
$s.Arguments = "`"$(Join-Path $dir 'open.vbs')`""
$s.IconLocation = $icon
$s.Description = '클립보드 건네기 (로컬)'
$s.Save()
Move-Item -LiteralPath $tmpLnk -Destination $lnk -Force

Start-Process wscript.exe -ArgumentList "`"$(Join-Path $dir 'open.vbs')`""
Write-Host ''
Write-Host '설치했어요.' -ForegroundColor Green
Write-Host ' · 처음 켤 때 "Windows 보안 경고"가 뜨면 [개인 네트워크]에 체크하고 [허용]을 눌러 주세요 (아이패드가 이 PC에 붙으려면 필요해요)'
Write-Host ' · PC 창의 [아이패드·폰 연결]을 눌러 QR을 아이패드나 폰 카메라로 찍으세요'
Write-Host ' · 시작 메뉴 → 클립보드 건네기'
Write-Host ' · 지우려면: powershell -ExecutionPolicy Bypass -File windows\uninstall.ps1'
