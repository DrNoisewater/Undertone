; electron-builder picks this file up by its name.
;
; On a first install, electron-builder 26.8.1 looks up the per-user programs folder by reading far more
; memory than Windows returned. That can crash the installer at once, with no message and nothing installed.
; It skips the lookup when an install location is already recorded, so record the usual one first.
; Existing installs keep the folder they have.
!macro preInit
  !ifndef BUILD_UNINSTALLER
    Push $0
    ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${if} $0 == ""
      WriteRegStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "$LocalAppData\Programs\${APP_FILENAME}"
    ${endif}
    Pop $0
  !endif
!macroend
