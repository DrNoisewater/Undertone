param([string]$case)
$ErrorActionPreference = 'Continue'
$url = 'https://github.com/DrNoisewater/Undertone/releases/download'
$new = if ($case -eq 'plain-1.4.2') { '1.4.2' } elseif ($case -eq 'plain-1.6.1') { '1.6.1' } else { '1.7.0' }
Write-Host "BEGIN $case (installer $new)"
curl.exe -sLo new.exe "$url/v$new/Undertone-Setup-$new.exe"
if ($case -in 'loose', 'uninstalled', 'uninstalled-silent') { curl.exe -sLo old.exe "$url/v1.4.0/Undertone-Setup-1.4.0.exe" }
if ($case -eq 'loose') {
  7z x old.exe -oC:\x -y | Out-Null
  7z x (Get-ChildItem C:\x -Recurse -Filter 'app-64.7z').FullName -oC:\OldUndertone -y | Out-Null
  Start-Process C:\OldUndertone\Undertone.exe; Start-Sleep 8
}
if ($case -like 'uninstalled*') {
  Start-Process .\old.exe -ArgumentList '/S' -Wait
  Start-Process (Get-ChildItem "$env:LOCALAPPDATA\Programs\undertone" -Filter 'Uninstall*.exe').FullName -ArgumentList '/S' -Wait; Start-Sleep 8
}
$p = if ($case -like '*silent') { Start-Process .\new.exe -ArgumentList '/S' -PassThru } else { Start-Process .\new.exe -PassThru }
$null = $p.Handle
$ok = $p.WaitForExit(75000)
Write-Host ("installer finished: {0}, exit code {1}" -f $ok, $p.ExitCode)
Start-Sleep 6
$reg = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Undertone*' }
Write-Host "installed version: $($reg.DisplayVersion) | files: $((Get-ChildItem "$env:LOCALAPPDATA\Programs\undertone" -Recurse -File -ErrorAction SilentlyContinue).Count) | start menu: $(Test-Path "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Undertone.lnk") | desktop: $(Test-Path "$([Environment]::GetFolderPath('Desktop'))\Undertone.lnk")"
Get-CimInstance Win32_Process -Filter "Name='Undertone.exe'" | Select-Object -Unique ExecutablePath | ForEach-Object { Write-Host "running: $($_.ExecutablePath)" }
Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Id = 1000, 1001; StartTime = (Get-Date).AddMinutes(-4) } -ErrorAction SilentlyContinue | Where-Object { $_.Message -match 'new.exe|old.exe|Undertone' } | ForEach-Object { Write-Host "crash report: $(($_.Message -split "`n" | Select-Object -First 9) -join ' / ')" }
