# 클립보드 건네기 — 윈도우에서 떼기 (install.ps1 이 만든 것만 지워요. 기록은 %USERPROFILE%\.clip-handoff 에 남아요)
$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$cu = [Microsoft.Win32.Registry]::CurrentUser
$run = $cu.OpenSubKey('Software\Microsoft\Windows\CurrentVersion\Run', $true)
if ($run) { $run.DeleteValue('ClipHandoff', $false); $run.Close() }
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Programs')) '클립보드 건네기.lnk') -Force
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -like "*$(Join-Path $root 'server.js')*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like "*$(Join-Path $root 'windows\hotkey.ps1')*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Remove-Item -LiteralPath (Join-Path $env:LOCALAPPDATA 'ClipHandoff') -Recurse -Force
Write-Host '자동 실행과 시작 메뉴 바로 가기를 지웠어요. 기록을 지우려면 %USERPROFILE%\.clip-handoff 폴더를 지우세요.' -ForegroundColor Green
