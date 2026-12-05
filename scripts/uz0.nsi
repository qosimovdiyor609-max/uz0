Unicode true
!include "MUI2.nsh"
Name "uz0"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Yordamchi"
RequestExecutionLevel user
SetCompressor /SOLID zlib
BrandingText "uz0 ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "uz0"
VIAddVersionKey "FileDescription" "uz0 Desktop Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Komiljon Xamidjonov"

!define MUI_ICON "..\src\personal_agent\desktop\a01-app.ico"
!define MUI_UNICON "..\src\personal_agent\desktop\a01-app.ico"
!define MUI_WELCOMEPAGE_TITLE "uz0’ni o‘rnatish"
!define MUI_WELCOMEPAGE_TEXT "O‘rnatishdan keyin uz0’ni oching. Ilova ovoz va hisoblarni ulash bo‘yicha yo‘l ko‘rsatadi."
!define MUI_FINISHPAGE_TITLE "uz0 o‘rnatildi"
!define MUI_FINISHPAGE_TEXT "uz0’ni oching. Birinchi ishga tushirish uchun internet kerak."
!define MUI_FINISHPAGE_RUN "$INSTDIR\uz0.exe"
!define MUI_FINISHPAGE_RUN_TEXT "uz0’ni ochish"
!define MUI_ABORTWARNING

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "${PAYLOAD}\*"
  Delete "$SMPROGRAMS\Yordamchi.lnk"
  Delete "$SMPROGRAMS\AgentOS.lnk"
  CreateShortcut "$SMPROGRAMS\uz0.lnk" "$INSTDIR\uz0.exe" "" "$INSTDIR\src\personal_agent\desktop\a01-app.ico"
  System::Call 'shell32::SHChangeNotify(i 0x2000, i 5, w "$INSTDIR\uz0.exe", p 0)'
  System::Call 'shell32::SHChangeNotify(i 0x2000, i 5, w "$INSTDIR\src\personal_agent\desktop\a01-app.ico", p 0)'
  System::Call 'shell32::SHChangeNotify(i 0x2000, i 5, w "$SMPROGRAMS\uz0.lnk", p 0)'
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Yordamchi" "DisplayName" "uz0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Yordamchi" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Yordamchi" "DisplayIcon" "$INSTDIR\uz0.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Yordamchi" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Yordamchi" "NoModify" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\uz0.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Yordamchi"
  Delete "$INSTDIR\Dockerfile"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\pyproject.toml"
  Delete "$INSTDIR\uv.lock"
  Delete "$INSTDIR\uz0.exe"
  RMDir /r "$INSTDIR\src"
  RMDir /r "$INSTDIR\docs"
  RMDir /r "$INSTDIR\scripts"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
