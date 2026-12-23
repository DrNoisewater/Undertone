param([string]$from)
$ErrorActionPreference = 'Continue'
Add-Type @"
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public class D {
 delegate bool P(IntPtr h, IntPtr l);
 [DllImport("user32.dll")] static extern bool EnumWindows(P p, IntPtr l);
 [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, P p, IntPtr l);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
 [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
 [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr h, int id);
 static string T(IntPtr h) { var s = new StringBuilder(500); GetWindowText(h, s, 500); return s.ToString(); }
 // Message boxes have an OK button (id 1) and a text label (id 0xFFFF); the installer's own progress window does not.
 public static string[] ClickOk() { var r = new List<string>(); EnumWindows((h, l) => { var c = new StringBuilder(50); GetClassName(h, c, 50);
  if (IsWindowVisible(h) && c.ToString() == "#32770" && T(h).Contains("Undertone")) { var label = GetDlgItem(h, 0xFFFF);
   if (label != IntPtr.Zero) { r.Add(T(h) + ": " + T(label)); PostMessage(h, 0x111, (IntPtr)1, IntPtr.Zero); } } return true; }, IntPtr.Zero); return r.ToArray(); }
}
"@
function State($what) {
  $reg = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Undertone*' }
  $run = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'Undertone.exe' -and $_.CommandLine -notmatch '--type=' }
  Write-Host "[$what] installed: $(($reg | ForEach-Object DisplayVersion) -join ', ') | running: $(($run | ForEach-Object { $_.ExecutablePath + ' started ' + $_.CreationDate.ToString('HH:mm:ss') }) -join ', ')"
}
Write-Host "BEGIN from $from"
$url = 'https://github.com/DrNoisewater/Undertone/releases/download'
curl.exe -sLo old.exe "$url/v$from/Undertone-Setup-$from.exe"
curl.exe -sLo new.exe "$url/v1.7.0/Undertone-Setup-1.7.0.exe"
Start-Process .\old.exe -ArgumentList '/S' -Wait
$exe = (Get-ChildItem "$env:LOCALAPPDATA\Programs" -Filter Undertone.exe -Recurse | Select-Object -First 1).FullName
Start-Process $exe; Start-Sleep 8
State 'old version running'
# Double-click the installer, as a person would, and press OK on any question.
$setup = Start-Process .\new.exe -PassThru
for ($i = 0; $i -lt 150 -and -not $setup.HasExited; $i++) { [D]::ClickOk() | ForEach-Object { Write-Host "dialog: $_" }; Start-Sleep -Milliseconds 500 }
Write-Host "installer finished: $($setup.HasExited), exit code $($setup.ExitCode)"
Start-Sleep 8
State 'after installing 1.7.0'
Get-Process Undertone -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2
Start-Process $exe -ArgumentList '--inspect=9229'; Start-Sleep 12
node lab/menu.mjs
