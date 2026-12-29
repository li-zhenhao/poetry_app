; Windows 安装程序。只装给当前这个人用，不要管理员权限。由 build.mjs --win 调用。
; 卸载时只删程序；收藏和笔记在 %APPDATA%\诗库，留着，重装以后还在。
Unicode true
!include MUI2.nsh
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Shiku"
Name "诗库"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Shiku"
InstallDirRegKey HKCU "Software\Shiku" "Dir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ManifestDPIAware true
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=2052 ProductName "诗库"
VIAddVersionKey /LANG=2052 FileDescription "诗库安装程序"
VIAddVersionKey /LANG=2052 FileVersion "${VERSION}"
VIAddVersionKey /LANG=2052 ProductVersion "${VERSION}"
VIAddVersionKey /LANG=2052 LegalCopyright "诗库"
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_WELCOMEPAGE_TITLE "安装诗库"
!define MUI_WELCOMEPAGE_TEXT "诗库是一个离线的历代诗歌库。$\r$\n$\r$\n如果诗库正开着，请先关掉它。$\r$\n$\r$\n点“下一步”继续。"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Shiku.exe"
!define MUI_FINISHPAGE_RUN_TEXT "打开诗库"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

; 程序还开着就写不进去。试着改 exe 的名字，改不了就是开着
!macro CLOSED
  retry:
  IfFileExists "$INSTDIR\Shiku.exe" 0 ok
  ClearErrors
  Rename "$INSTDIR\Shiku.exe" "$INSTDIR\Shiku.old"
  IfErrors 0 back
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "诗库正开着，请先关掉它，再点“重试”。" /SD IDCANCEL IDRETRY retry
  Abort
  back:
  Rename "$INSTDIR\Shiku.old" "$INSTDIR\Shiku.exe"
  ok:
!macroend
; 只删自己装进去的东西，免得装在别的文件夹里时误删旁边的文件
!macro CLEAN
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\Shiku.exe"
  Delete "$INSTDIR\icudtl.dat"
  Delete "$INSTDIR\vk_swiftshader_icd.json"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\LICENSES.chromium.html"
  Delete "$INSTDIR\version"
!macroend

Section
  !insertmacro CLOSED
  IfFileExists "$INSTDIR\resources\app.asar" 0 fresh
  !insertmacro CLEAN
  fresh:
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\卸载诗库.exe"
  CreateShortcut "$SMPROGRAMS\诗库.lnk" "$INSTDIR\Shiku.exe"
  CreateShortcut "$DESKTOP\诗库.lnk" "$INSTDIR\Shiku.exe"
  WriteRegStr HKCU "Software\Shiku" "Dir" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "DisplayName" "诗库"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "诗库"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Shiku.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\卸载诗库.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\卸载诗库.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  SectionGetSize 0 $0
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" $0
SectionEnd

Section Uninstall
  !insertmacro CLOSED
  !insertmacro CLEAN
  Delete "$INSTDIR\卸载诗库.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\诗库.lnk"
  Delete "$DESKTOP\诗库.lnk"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\Shiku"
SectionEnd
