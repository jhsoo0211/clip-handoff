# 클립보드 건네기 — 전역 단축키 하나 듣기 (server.js 가 숨겨서 실행해요)
# 준비되면 READY, 누를 때마다 HOTKEY 를 한 줄씩 내보내요
param([string]$Hotkey = 'Alt+Shift+C', [int]$ParentPid = 0)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ClipHotkey {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [StructLayout(LayoutKind.Sequential)] public struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam; public IntPtr lParam; public uint time; public POINT pt; }
  [DllImport("user32.dll", SetLastError = true)] public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);
  [DllImport("user32.dll")] public static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);
  // 서버(node)가 꺼지면 이 창도 같이 끝나요 (단축키를 붙잡고 남지 않게)
  public static void ExitWith(int pid) {
    try {
      var p = System.Diagnostics.Process.GetProcessById(pid);
      var t = new System.Threading.Thread(() => { try { p.WaitForExit(); } catch { } Environment.Exit(0); });
      t.IsBackground = true; t.Start();
    } catch { Environment.Exit(0); }
  }
  public static bool Wait() { MSG m; while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { if (m.message == 0x0312) return true; } return false; }
}
'@
$mods = 0; $vk = 0
foreach ($part in ($Hotkey -split '\+')) {
  $k = $part.Trim()
  if ($k -match '^(Ctrl|Control)$') { $mods = $mods -bor 2 }
  elseif ($k -eq 'Alt') { $mods = $mods -bor 1 }
  elseif ($k -eq 'Shift') { $mods = $mods -bor 4 }
  elseif ($k -eq 'Win') { $mods = $mods -bor 8 }
  elseif ($k -eq 'Space') { $vk = 0x20 }
  elseif ($k -match '^F([1-9]|1[0-2])$') { $vk = 0x6F + [int]$Matches[1] }
  elseif ($k -match '^[A-Za-z0-9]$') { $vk = [int][char]($k.ToUpper()) }
  else { [Console]::Error.WriteLine("알 수 없는 키: $k"); exit 3 }
}
if (-not $vk) { exit 3 }
if (-not [ClipHotkey]::RegisterHotKey([IntPtr]::Zero, 1, ($mods -bor 0x4000), $vk)) { [Console]::Error.WriteLine("$Hotkey 를 다른 프로그램이 쓰고 있어요"); exit 2 }
if ($ParentPid -gt 0) { [ClipHotkey]::ExitWith($ParentPid) }
'READY'
while ([ClipHotkey]::Wait()) { 'HOTKEY' }
