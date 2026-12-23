param([string]$case)
$ErrorActionPreference = 'Continue'
$url = 'https://github.com/DrNoisewater/Undertone/releases/download'
$dir = "$env:LOCALAPPDATA\Programs\undertone"
if ($case -like 'old*') { curl.exe -sLo setup.exe "$url/v1.7.0/Undertone-Setup-1.7.0.exe" } else { Move-Item (Get-ChildItem new -Recurse -Filter '*Setup*.exe').FullName setup.exe }
function Installed { Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Undertone*' } }
function State($what) {
  Write-Host "[$what] installed: $((Installed | ForEach-Object DisplayVersion) -join ', ') | start menu: $(Test-Path "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Undertone.lnk") | desktop: $(Test-Path "$([Environment]::GetFolderPath('Desktop'))\Undertone.lnk") | running: $((Get-CimInstance Win32_Process -Filter "Name='Undertone.exe'" | Select-Object -Unique -ExpandProperty ExecutablePath) -join ', ')"
}
function Install { $p = Start-Process .\setup.exe -PassThru; $null = $p.Handle; $done = $p.WaitForExit(80000); Start-Sleep 7; "finished $done, exit code $($p.ExitCode)" }
Write-Host "BEGIN $case"
if ($case -match 'rounds') {
  $crash = 0; $ok = 0
  foreach ($i in 1..12) {
    Get-ChildItem HKCU:\Software -ErrorAction SilentlyContinue | Where-Object { "$($_.GetValue('InstallLocation'))" -like '*undertone*' } | Remove-Item -Recurse -Force
    Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
    $p = Start-Process .\setup.exe -PassThru; $null = $p.Handle
    # The window only appears once the start-up code that crashes is behind it.
    for ($t = 0; $t -lt 150; $t++) { Start-Sleep -Milliseconds 200; $p.Refresh(); if ($p.HasExited -or $p.MainWindowHandle -ne 0) { break } }
    if ($p.HasExited) { $crash++; $code = $p.ExitCode } else { $ok++; taskkill /PID $p.Id /T /F 2>&1 | Out-Null }
    Start-Sleep -Milliseconds 500
  }
  Write-Host "first-time installs: $ok started, $crash crashed $code"
}
if ($case -match '^new-rounds') { Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue; Write-Host "full install: $(Install)"; State 'full install' }
if ($case -eq 'new-loose') {
  curl.exe -sLo old.exe "$url/v1.4.2/Undertone-Setup-1.4.2.exe"
  7z x old.exe -oC:\x -y | Out-Null; 7z x (Get-ChildItem C:\x -Recurse -Filter 'app-64.7z').FullName -oC:\OldUndertone -y | Out-Null
  Start-Process C:\OldUndertone\Undertone.exe -ArgumentList '--x'; Start-Sleep 8
  Write-Host "install with a loose old copy open: $(Install)"; State 'old copy still open'
  Get-CimInstance Win32_Process -Filter "Name='Undertone.exe'" | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep 2
  Start-Process "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Undertone.lnk"; Start-Sleep 8; State 'old copy closed, opened from the Start menu'
}
if ($case -eq 'new-upgrade') {
  curl.exe -sLo old.exe "$url/v1.7.0/Undertone-Setup-1.7.0.exe"
  Start-Process .\old.exe -ArgumentList '/S', '/D=C:\Custom\undertone' -Wait; State 'old version in its own folder'
  Write-Host "install over it: $(Install)"; State 'after'
}
