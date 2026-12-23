param([string]$case)
$ErrorActionPreference = 'Continue'
$url = 'https://github.com/DrNoisewater/Undertone/releases/download'
$dir = "$env:LOCALAPPDATA\Programs\undertone"
if ($case -like 'old*') { curl.exe -sLo setup.exe "$url/v1.7.0/Undertone-Setup-1.7.0.exe" } else { gh run download $env:SETUP_RUN -n lab-setup -D new; Move-Item (Get-ChildItem new -Recurse -Filter '*Setup*.exe').FullName setup.exe }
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
if ($case -like 'loose*') {
  # As when double-clicked in Explorer: without the newer PowerShell's module path, which this script would pass on.
  $env:PSModulePath = [Environment]::GetEnvironmentVariable('PSModulePath', 'Machine')
  curl.exe -sLo old.exe "$url/v1.4.2/Undertone-Setup-1.4.2.exe"
  & "$env:ProgramFiles\7-Zip\7z.exe" x old.exe -oC:\x -y | Out-Null
  & "$env:ProgramFiles\7-Zip\7z.exe" x (Get-ChildItem C:\x -Recurse -Filter 'app-64.7z').FullName -oC:\OldUndertone -y | Out-Null
  Start-Process C:\OldUndertone\Undertone.exe; Start-Sleep 8
  $run = { "$((Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run').PSObject.Properties | Where-Object { "$($_.Value)" -match 'Undertone' } | ForEach-Object { $_.Name + ' = ' + $_.Value })" }
  Write-Host "sign-in entry with only the old copy: $(& $run)"
  $close = { Get-CimInstance Win32_Process -Filter "Name='Undertone.exe'" | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep 2 }
  if ($case -eq 'loose-quit-first') { & $close }
  $p = Start-Process .\setup.exe -PassThru; $null = $p.Handle; $done = $p.WaitForExit(45000)
  if (-not $done) {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp = New-Object Drawing.Bitmap $b.Width, $b.Height
    [Drawing.Graphics]::FromImage($bmp).CopyFromScreen(0, 0, 0, 0, $bmp.Size); $bmp.Save("$pwd\shot.png")
  }
  Start-Sleep 6; Write-Host "installer finished $done"; State 'after installing'
  & $close
  Start-Process "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Undertone.lnk"; Start-Sleep 8; State 'opened from the Start menu'
  Write-Host "sign-in entry now: $(& $run)"
}
if ($case -eq 'new-upgrade') {
  curl.exe -sLo old.exe "$url/v1.7.0/Undertone-Setup-1.7.0.exe"
  Start-Process .\old.exe -ArgumentList '/S', '/D=C:\Custom\undertone' -Wait; State 'old version in its own folder'
  Write-Host "install over it: $(Install)"; State 'after'
}
