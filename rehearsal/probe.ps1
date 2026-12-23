Add-Type @"
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public class W {
 delegate bool P(IntPtr h, IntPtr l);
 [DllImport("user32.dll")] static extern bool EnumWindows(P p, IntPtr l);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
 [StructLayout(LayoutKind.Sequential)] struct L { public uint s, t; }
 [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref L l);
 public static uint Idle() { var l = new L(); l.s = 8; GetLastInputInfo(ref l); return ((uint)Environment.TickCount - l.t) / 1000; }
 public static string[] Visible(int[] pids) { var r = new List<string>(); EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p);
  if (IsWindowVisible(h) && Array.IndexOf(pids, (int)p) >= 0) { var s = new StringBuilder(200); GetWindowText(h, s, 200); r.Add(s.ToString()); } return true; }, IntPtr.Zero); return r.ToArray(); }
}
"@
$exe = Get-ChildItem "$env:LOCALAPPDATA\Programs" -Filter Undertone.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
$entry = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Undertone*' } | Select-Object -First 1
$procs = @(Get-Process Undertone -ErrorAction SilentlyContinue)
if ($args[0] -eq 'close') { $procs | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [void]$_.CloseMainWindow() } }
[pscustomobject]@{ exe = "$($exe.FullName)"; version = "$($entry.DisplayVersion)"; running = $procs.Count
 visible = @([W]::Visible([int[]]@($procs | ForEach-Object Id))); idle = [W]::Idle(); record = Test-Path "$env:APPDATA\Undertone\update-attempt.json" } | ConvertTo-Json -Compress
