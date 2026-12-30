; SM Voter Search installer: adds shortcuts that open the site in its own app window
Unicode true
!define NAME "SM Voter Search"
!define URL "https://sm-voter.up.railway.app/"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\SMVoter"
!include "MUI2.nsh"

Name "${NAME}"
OutFile "../../public/downloads/sm-voter-setup.exe"
InstallDir "$LOCALAPPDATA\SMVoter"
RequestExecutionLevel user
!define MUI_ICON "app.ico"
!define MUI_UNICON "app.ico"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION Launch
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Var Browser

Function FindBrowser
  SetRegView 64
  ReadRegStr $Browser HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" ""
  StrCmp $Browser "" 0 done
  ReadRegStr $Browser HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" ""
  StrCmp $Browser "" 0 done
  ReadRegStr $Browser HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" ""
  done:
FunctionEnd

Function Launch
  ExecShell "" "$SMPROGRAMS\${NAME}.lnk"
FunctionEnd

!macro Shortcut PATH
  StrCmp $Browser "" +3
    CreateShortcut "${PATH}" "$Browser" "--app=${URL}" "$INSTDIR\app.ico"
    Goto +2
    CreateShortcut "${PATH}" "${URL}" "" "$INSTDIR\app.ico"
!macroend

Section
  Call FindBrowser
  SetOutPath "$INSTDIR"
  File "app.ico"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  !insertmacro Shortcut "$SMPROGRAMS\${NAME}.lnk"
  !insertmacro Shortcut "$DESKTOP\${NAME}.lnk"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\app.ico"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\${NAME}.lnk"
  Delete "$DESKTOP\${NAME}.lnk"
  Delete "$INSTDIR\app.ico"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
SectionEnd
