; Установщик OsyLauncher: тот же пейзаж, цвета и плоские кнопки, что и в лаунчере.
; Картинки рисует build\tools\art. Размеры ниже заданы для масштаба 100 %.

ManifestDPIAware true

!define /ifndef OSY_DATA ".osylauncher"   ; миры, сборки, настройки
!define /ifndef OSY_PROFILE "osylauncher" ; данные окна (userData)

!define OSY_BASE "2b2d31"
!define OSY_TEXT "eceae4"
!define OSY_MUTED "a9aaa8"
!define OSY_GREEN "86b84f"
!define OSY_GREEN_EDGE "5c7f36"
!define OSY_INK "14160f"
!define OSY_RED "b5412e"
!define OSY_RED_EDGE "7c2a1d"
!define OSY_GREY "44464c"
!define OSY_GREY_EDGE "33353a"

Var osyScale
Var osyDlg
Var osyHead
Var osyPlay
Var osyBody
Var osySmall
Var osyCheck
Var osyNote
!ifdef BUILD_UNINSTALLER
  Var osyWipe
  !define OSY_UN "un."
  !define MUI_CUSTOMFUNCTION_UNGUIINIT un.osyGuiInit
!else
  Var osyPath
  Var osyDesktop
  Var osyRun
  !define OSY_UN ""
  !define MUI_CUSTOMFUNCTION_GUIINIT osyGuiInit
!endif

; ---------- помощники ----------
!macro osyPx OUT VALUE
  IntOp ${OUT} ${VALUE} * $osyScale
  IntOp ${OUT} ${OUT} / 100
!macroend
!define Px "!insertmacro osyPx"

; Надпись. Результат — на вершине стека.
!macro osyLabel X Y W H TEXT FONT COLOR
  ${Px} $R1 ${X}
  ${Px} $R2 ${Y}
  ${Px} $R3 ${W}
  ${Px} $R4 ${H}
  ${NSD_CreateLabel} $R1 $R2 $R3 $R4 "${TEXT}"
  Pop $R0
  SendMessage $R0 ${WM_SETFONT} ${FONT} 1
  SetCtlColors $R0 "${COLOR}" "${OSY_BASE}"
  Push $R0
!macroend
!define OsyLabel "!insertmacro osyLabel"

; Плоская кнопка с тёмной нижней гранью, как в лаунчере.
!macro osyButton X Y W H TEXT FONT COLOR BACK EDGE CLICK
  ${Px} $R1 ${X}
  ${Px} $R2 ${Y}
  ${Px} $R3 ${W}
  ${Px} $R4 ${H}
  ${Px} $R5 4
  IntOp $R6 $R2 + $R4
  ${NSD_CreateLabel} $R1 $R2 $R3 $R4 "${TEXT}"
  Pop $R0
  ${NSD_AddStyle} $R0 0x301 ; SS_CENTER | SS_CENTERIMAGE | SS_NOTIFY
  SendMessage $R0 ${WM_SETFONT} ${FONT} 1
  SetCtlColors $R0 "${COLOR}" "${BACK}"
  ${NSD_OnClick} $R0 ${CLICK}
  ${NSD_CreateLabel} $R1 $R6 $R3 $R5 ""
  Pop $R0
  SetCtlColors $R0 "" "${EDGE}"
!macroend
!define OsyButton "!insertmacro osyButton"

!macro osyHide ID
  GetDlgItem $R0 $HWNDPARENT ${ID}
  ShowWindow $R0 ${SW_HIDE}
!macroend

!macro osyLang LANG TERMS INSTALL UPDATE NEWTEXT OLDTEXT FOLDER CHANGE DESKTOP BTN BTNUP ACCEPT WORK WAIT DONE DONETEXT PLAY CLOSE
  LangString osyTerms ${LANG} "${TERMS}"
  LangString osyInstall ${LANG} "${INSTALL}"
  LangString osyUpdate ${LANG} "${UPDATE}"
  LangString osyNewText ${LANG} "${NEWTEXT}"
  LangString osyOldText ${LANG} "${OLDTEXT}"
  LangString osyFolder ${LANG} "${FOLDER}"
  LangString osyChange ${LANG} "${CHANGE}"
  LangString osyDesk ${LANG} "${DESKTOP}"
  LangString osyBtn ${LANG} "${BTN}"
  LangString osyBtnUp ${LANG} "${BTNUP}"
  LangString osyAccept ${LANG} "${ACCEPT}"
  LangString osyWork ${LANG} "${WORK}"
  LangString osyWait ${LANG} "${WAIT}"
  LangString osyDone ${LANG} "${DONE}"
  LangString osyDoneText ${LANG} "${DONETEXT}"
  LangString osyPlayBtn ${LANG} "${PLAY}"
  LangString osyClose ${LANG} "${CLOSE}"
!macroend
!macro osyUnLang LANG TITLE WIPE KEEP CHECK BTN CANCEL WORK WAIT DONE GONE KEPT BUSY CLOSE
  LangString osyUnTitle ${LANG} "${TITLE}"
  LangString osyUnWipe ${LANG} "${WIPE}"
  LangString osyUnKeep ${LANG} "${KEEP}"
  LangString osyUnCheck ${LANG} "${CHECK}"
  LangString osyUnBtn ${LANG} "${BTN}"
  LangString osyUnCancel ${LANG} "${CANCEL}"
  LangString osyWork ${LANG} "${WORK}"
  LangString osyWait ${LANG} "${WAIT}"
  LangString osyUnDone ${LANG} "${DONE}"
  LangString osyUnGone ${LANG} "${GONE}"
  LangString osyUnKept ${LANG} "${KEPT}"
  LangString osyUnBusy ${LANG} "${BUSY}"
  LangString osyClose ${LANG} "${CLOSE}"
!macroend

!macro osyArt NAME
  ${if} $osyScale >= 200
    StrCpy $osyScale 200
    File "/oname=$PLUGINSDIR\osy-art.bmp" "${BUILD_RESOURCES_DIR}\installer\${NAME}-200.bmp"
  ${elseif} $osyScale >= 150
    StrCpy $osyScale 150
    File "/oname=$PLUGINSDIR\osy-art.bmp" "${BUILD_RESOURCES_DIR}\installer\${NAME}-150.bmp"
  ${elseif} $osyScale >= 125
    StrCpy $osyScale 125
    File "/oname=$PLUGINSDIR\osy-art.bmp" "${BUILD_RESOURCES_DIR}\installer\${NAME}-125.bmp"
  ${else}
    StrCpy $osyScale 100
    File "/oname=$PLUGINSDIR\osy-art.bmp" "${BUILD_RESOURCES_DIR}\installer\${NAME}-100.bmp"
  ${endif}
!macroend

; ---------- страницы ----------
!ifndef BUILD_UNINSTALLER
  ; Выбор «для всех / для меня» не показываем: лаунчер ставится для текущего пользователя.
  !macro customInstallMode
    ${if} $hasPerMachineInstallation == "1"
    ${andIf} $hasPerUserInstallation == "0"
      StrCpy $isForceMachineInstall "1"
    ${else}
      StrCpy $isForceCurrentInstall "1"
    ${endif}
  !macroend
  !macro customPageAfterChangeDir
    Page custom osyStart
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW osyProgress
  !macroend
  !macro customFinishPage
    Page custom osyFinish osyFinishLeave
  !macroend
  !macro customInstall
    ${if} $osyDesktop == "0"
      WinShell::UninstShortcut "$newDesktopLink"
      Delete "$newDesktopLink"
    ${endif}
    SetAutoClose true
  !macroend
!else
  !macro customUnWelcomePage
    UninstPage custom un.osyStart
    !include "${BUILD_RESOURCES_DIR}\installer\uninstall-pages.nsh"
  !macroend
  !macro customUnInstall
    ; При обновлении старая версия удаляется с ключом --updated: данные игрока не трогаем.
    ${ifNot} ${isUpdated}
      ; пустая папка программы держится, пока она текущая
      SetOutPath "$TEMP"
      RMDir "$INSTDIR"
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.osy.launcher"
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.${PRODUCT_NAME}"
      ${if} $osyWipe == "1"
        Call un.osyWipeData
      ${endif}
    ${endif}
    SetAutoClose true
  !macroend
!endif

; ---------- код ----------
!macro customHeader
  Caption "${PRODUCT_NAME}"
  UninstallCaption "${PRODUCT_NAME}"

  Function ${OSY_UN}osyGuiInit
    InitPluginsDir
    StrCpy $osyScale 96
    System::Call 'user32::GetDpiForWindow(p $HWNDPARENT) i.r0'
    ${if} $0 > 96
      StrCpy $osyScale $0
    ${endif}
    IntOp $osyScale $osyScale * 100
    IntOp $osyScale $osyScale / 96
    !ifdef BUILD_UNINSTALLER
      !insertmacro osyArt remove
    !else
      !insertmacro osyArt install
    !endif

    !insertmacro osyHide 1028
    !insertmacro osyHide 1034
    !insertmacro osyHide 1035
    !insertmacro osyHide 1036
    !insertmacro osyHide 1037
    !insertmacro osyHide 1038
    !insertmacro osyHide 1039
    !insertmacro osyHide 1045
    !insertmacro osyHide 1046
    !insertmacro osyHide 1256
    Call ${OSY_UN}osyHideButtons

    SetCtlColors $HWNDPARENT "" "${OSY_BASE}"
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i 0x00252220, i 4)'

    ; рамка окна = размер окна минус его содержимое
    System::Call '*(i,i,i,i)p.r9'
    System::Call 'user32::GetWindowRect(p $HWNDPARENT, p r9)'
    System::Call '*$9(i.r1,i.r2,i.r3,i.r4)'
    IntOp $3 $3 - $1
    IntOp $4 $4 - $2
    System::Call 'user32::GetClientRect(p $HWNDPARENT, p r9)'
    System::Call '*$9(i,i,i.r5,i.r6)'
    System::Free $9
    ${Px} $7 720
    ${Px} $8 480
    IntOp $3 $3 - $5
    IntOp $3 $3 + $7
    IntOp $4 $4 - $6
    IntOp $4 $4 + $8
    System::Call 'user32::GetSystemMetrics(i 0) i.r1'
    System::Call 'user32::GetSystemMetrics(i 1) i.r2'
    IntOp $1 $1 - $3
    IntOp $1 $1 / 2
    IntOp $2 $2 - $4
    IntOp $2 $2 / 2
    System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r1, i r2, i r3, i r4, i 0x14)'

    ; пейзаж сверху, содержимое страниц под ним
    ${Px} $5 264
    ${Px} $6 216
    System::Call 'user32::CreateWindowEx(i 0, w "STATIC", w "", i 0x5000000E, i 0, i 0, i r7, i r5, p $HWNDPARENT, p 1300, p 0, p 0) p.r1'
    System::Call 'user32::LoadImage(p 0, w "$PLUGINSDIR\osy-art.bmp", i 0, i 0, i 0, i 0x10) p.r2'
    SendMessage $1 0x172 0 $2
    GetDlgItem $1 $HWNDPARENT 1018
    System::Call 'user32::SetWindowPos(p r1, p 0, i 0, i r5, i r7, i r6, i 0x14)'

    CreateFont $osyHead "Bahnschrift" 18 600
    CreateFont $osyPlay "Bahnschrift" 14 600
    CreateFont $osyBody "Segoe UI" 10 400
    CreateFont $osySmall "Segoe UI" 9 400
  FunctionEnd

  Function ${OSY_UN}osyHideButtons
    !insertmacro osyHide 1
    !insertmacro osyHide 2
    !insertmacro osyHide 3
  FunctionEnd

  Function ${OSY_UN}osyPage
    nsDialogs::Create 1018
    Pop $osyDlg
    SetCtlColors $osyDlg "" "${OSY_BASE}"
    Call ${OSY_UN}osyHideButtons
  FunctionEnd

  Function ${OSY_UN}osyNext
    Pop $0
    SendMessage $HWNDPARENT ${WM_COMMAND} 1 0
  FunctionEnd

  ; Ход установки: заголовок, подпись и зелёная полоса.
  Function ${OSY_UN}osyProgress
    Call ${OSY_UN}osyHideButtons
    FindWindow $osyDlg "#32770" "" $HWNDPARENT
    ${Px} $5 264
    ${Px} $6 216
    ${Px} $7 720
    System::Call 'user32::SetWindowPos(p $osyDlg, p 0, i 0, i r5, i r7, i r6, i 0x14)'
    SetCtlColors $osyDlg "" "${OSY_BASE}"
    GetDlgItem $1 $osyDlg 1016
    ShowWindow $1 ${SW_HIDE}
    GetDlgItem $1 $osyDlg 1027
    ShowWindow $1 ${SW_HIDE}
    GetDlgItem $1 $osyDlg 1006
    ShowWindow $1 ${SW_HIDE}

    ${Px} $1 32
    ${Px} $2 18
    ${Px} $3 656
    ${Px} $4 38
    System::Call 'user32::CreateWindowEx(i 0, w "STATIC", w "$(osyWork)", i 0x50000000, i r1, i r2, i r3, i r4, p $osyDlg, p 1301, p 0, p 0) p.r0'
    SendMessage $0 ${WM_SETFONT} $osyHead 1
    SetCtlColors $0 "${OSY_TEXT}" "${OSY_BASE}"
    ${Px} $2 58
    ${Px} $4 24
    System::Call 'user32::CreateWindowEx(i 0, w "STATIC", w "$(osyWait)", i 0x50000000, i r1, i r2, i r3, i r4, p $osyDlg, p 1302, p 0, p 0) p.r0'
    SendMessage $0 ${WM_SETFONT} $osyBody 1
    SetCtlColors $0 "${OSY_MUTED}" "${OSY_BASE}"

    GetDlgItem $0 $osyDlg 1004
    System::Call 'uxtheme::SetWindowTheme(p r0, w " ", w " ")'
    System::Call 'user32::SetWindowLong(p r0, i -20, i 0)'
    System::Call 'user32::GetWindowLong(p r0, i -16) i.r8'
    IntOp $8 $8 & 0xFF7FFFFF ; без рамки
    System::Call 'user32::SetWindowLong(p r0, i -16, i r8)'
    ${Px} $2 104
    ${Px} $4 14
    System::Call 'user32::SetWindowPos(p r0, p 0, i r1, i r2, i r3, i r4, i 0x34)'
    SendMessage $0 0x409 0 0x004FB886
    SendMessage $0 0x2001 0 0x00232120
  FunctionEnd

  !ifndef BUILD_UNINSTALLER
    Function osyStart
      ${if} ${isUpdated}
        Abort
      ${endif}
      Call osyPage
      StrCpy $osyDesktop "1"
      ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
        ${OsyLabel} 32 14 400 38 "$(osyUpdate)" $osyHead ${OSY_TEXT}
        Pop $0
        ${OsyLabel} 32 54 400 42 "$(osyOldText)" $osyBody ${OSY_MUTED}
        Pop $0
        ${OsyButton} 472 18 216 54 "$(osyBtnUp)" $osyPlay ${OSY_INK} ${OSY_GREEN} ${OSY_GREEN_EDGE} osyNext
      ${else}
        ${OsyLabel} 32 14 400 38 "$(osyInstall)" $osyHead ${OSY_TEXT}
        Pop $0
        ${OsyLabel} 32 54 400 42 "$(osyNewText)" $osyBody ${OSY_MUTED}
        Pop $0
        ${OsyButton} 472 18 216 54 "$(osyBtn)" $osyPlay ${OSY_INK} ${OSY_GREEN} ${OSY_GREEN_EDGE} osyNext
      ${endif}

      ${OsyLabel} 32 108 400 20 "" $osySmall ${OSY_TEXT}
      Pop $osyPath
      ${NSD_AddStyle} $osyPath 0x8000 ; SS_PATHELLIPSIS
      SendMessage $osyPath ${WM_SETTEXT} 0 "STR:$INSTDIR"
      ${OsyLabel} 32 129 160 20 "$(osyChange)" $osySmall ${OSY_GREEN}
      Pop $0
      ${NSD_OnClick} $0 osyBrowse

      Call osyCheckbox
      ${NSD_OnClick} $osyCheck osyToggle
      ${NSD_OnClick} $osyNote osyToggle
      SendMessage $osyNote ${WM_SETTEXT} 0 "STR:$(osyDesk)"

      ${OsyLabel} 472 90 216 40 "$(osyAccept)" $osySmall ${OSY_MUTED}
      Pop $0
      ${NSD_AddStyle} $0 0x1
      ${NSD_OnClick} $0 osyOpenTerms
      nsDialogs::Show
    FunctionEnd

    Function osyBrowse
      Pop $0
      nsDialogs::SelectFolderDialog "$(osyFolder)" "$INSTDIR"
      Pop $0
      ${if} $0 == "error"
        Return
      ${endif}
      ; Лаунчер всегда живёт в своей папке: при удалении она стирается целиком.
      StrLen $1 "\${APP_FILENAME}"
      StrCpy $2 $0 "" -$1
      ${if} $2 != "\${APP_FILENAME}"
        StrCpy $3 $0 1 -1
        ${if} $3 == "\"
          StrCpy $0 $0 -1
        ${endif}
        StrCpy $0 "$0\${APP_FILENAME}"
      ${endif}
      StrCpy $INSTDIR $0
      SendMessage $osyPath ${WM_SETTEXT} 0 "STR:$INSTDIR"
    FunctionEnd

    Function osyToggle
      Pop $0
      ${if} $osyDesktop == "1"
        StrCpy $osyDesktop "0"
        SetCtlColors $osyCheck "${OSY_INK}" "${OSY_GREY}"
        SendMessage $osyCheck ${WM_SETTEXT} 0 "STR:"
      ${else}
        StrCpy $osyDesktop "1"
        SetCtlColors $osyCheck "${OSY_INK}" "${OSY_GREEN}"
        SendMessage $osyCheck ${WM_SETTEXT} 0 "STR:✓"
      ${endif}
      System::Call 'user32::InvalidateRect(p $osyCheck, p 0, i 1)'
    FunctionEnd

    Function osyOpenTerms
      Pop $0
      SetOutPath $PLUGINSDIR
      File "${BUILD_RESOURCES_DIR}\terms\*.txt"
      ExecShell "open" "$PLUGINSDIR\license_$(osyTerms).txt"
    FunctionEnd

    Function osyFinish
      Call osyPage
      StrCpy $osyRun "1"
      ${OsyLabel} 32 18 400 38 "$(osyDone)" $osyHead ${OSY_TEXT}
      Pop $0
      ${OsyLabel} 32 58 400 46 "$(osyDoneText)" $osyBody ${OSY_MUTED}
      Pop $0
      ${OsyLabel} 32 112 400 20 "$(osyTg)" $osySmall ${OSY_GREEN}
      Pop $0
      ${NSD_AddStyle} $0 0x100 ; SS_NOTIFY
      ${NSD_OnClick} $0 osyOpenTg
      ${OsyButton} 472 18 216 54 "$(osyPlayBtn)" $osyPlay ${OSY_INK} ${OSY_GREEN} ${OSY_GREEN_EDGE} osyNext
      ${OsyButton} 472 92 216 36 "$(osyClose)" $osyBody ${OSY_TEXT} ${OSY_GREY} ${OSY_GREY_EDGE} osyQuit
      nsDialogs::Show
    FunctionEnd
    Function osyOpenTg
      Pop $0
      ExecShell "open" "https://t.me/osylauncher"
    FunctionEnd
    Function osyQuit
      Pop $0
      StrCpy $osyRun "0"
      SendMessage $HWNDPARENT ${WM_COMMAND} 1 0
    FunctionEnd
    Function osyFinishLeave
      ${if} $osyRun == "1"
        HideWindow
        ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
      ${endif}
    FunctionEnd
  !else
    Function un.osyStart
      ; Запуск с ключами деинсталляции без окна сюда не попадает: данные тогда остаются.
      Call un.osyPage
      StrCpy $osyWipe "1"
      ${OsyLabel} 32 14 400 38 "$(osyUnTitle)" $osyHead ${OSY_TEXT}
      Pop $0
      ${OsyLabel} 32 54 416 84 "$(osyUnWipe)" $osyBody ${OSY_MUTED}
      Pop $osyDlg
      ${OsyButton} 472 18 216 54 "$(osyUnBtn)" $osyPlay ffffff ${OSY_RED} ${OSY_RED_EDGE} un.osyNext
      ${OsyButton} 472 92 216 36 "$(osyUnCancel)" $osyBody ${OSY_TEXT} ${OSY_GREY} ${OSY_GREY_EDGE} un.osyCancel
      Call un.osyCheckbox
      ${NSD_OnClick} $osyCheck un.osyToggle
      ${NSD_OnClick} $osyNote un.osyToggle
      SendMessage $osyNote ${WM_SETTEXT} 0 "STR:$(osyUnCheck)"
      nsDialogs::Show
    FunctionEnd
    Function un.osyCancel
      Pop $0
      SendMessage $HWNDPARENT ${WM_COMMAND} 2 0
    FunctionEnd
    Function un.osyToggle
      Pop $0
      ${if} $osyWipe == "1"
        StrCpy $osyWipe "0"
        SetCtlColors $osyCheck "${OSY_INK}" "${OSY_GREY}"
        SendMessage $osyCheck ${WM_SETTEXT} 0 "STR:"
        SendMessage $osyDlg ${WM_SETTEXT} 0 "STR:$(osyUnKeep)"
      ${else}
        StrCpy $osyWipe "1"
        SetCtlColors $osyCheck "${OSY_INK}" "${OSY_GREEN}"
        SendMessage $osyCheck ${WM_SETTEXT} 0 "STR:✓"
        SendMessage $osyDlg ${WM_SETTEXT} 0 "STR:$(osyUnWipe)"
      ${endif}
      System::Call 'user32::InvalidateRect(p $osyCheck, p 0, i 1)'
    FunctionEnd

    Function un.osyRemoveDir
      ; rd, в отличие от RMDir /r, не заходит по ссылкам в чужие папки и понимает длинные пути.
      Exch $R0
      ${if} ${FileExists} "$R0\*.*"
        osyAgain:
        nsExec::Exec '"$SYSDIR\cmd.exe" /c rd /s /q "\\?\$R0"'
        Pop $R1
        ${if} ${FileExists} "$R0\*.*"
          MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(osyUnBusy)$\r$\n$\r$\n$R0" /SD IDCANCEL IDRETRY osyAgain
          StrCpy $osyWipe "busy"
        ${endif}
      ${endif}
      Pop $R0
    FunctionEnd
    Function un.osyWipeData
      SetShellVarContext current
      ; Лаунчер хранит данные в ProgramData, если в имени пользователя есть не латинские буквы.
      StrCpy $R2 "$APPDATA"
      StrLen $R3 "$APPDATA"
      IntOp $R3 $R3 + 1
      System::Call 'kernel32::WideCharToMultiByte(i 65001, i 0, w "$APPDATA", i -1, p 0, i 0, p 0, p 0) i.R4'
      ${if} $R4 != $R3
        ReadEnvStr $R2 "ProgramData"
        ${if} $R2 == ""
          StrCpy $R2 "C:\Users\Public"
        ${endif}
      ${endif}
      Push "$R2\${OSY_DATA}"
      Call un.osyRemoveDir
      Push "$APPDATA\${OSY_PROFILE}"
      Call un.osyRemoveDir
    FunctionEnd

    Function un.osyFinish
      Call un.osyPage
      ${OsyLabel} 32 18 400 38 "$(osyUnDone)" $osyHead ${OSY_TEXT}
      Pop $0
      ${if} $osyWipe == "1"
        ${OsyLabel} 32 58 416 46 "$(osyUnGone)" $osyBody ${OSY_MUTED}
      ${else}
        ${OsyLabel} 32 58 416 46 "$(osyUnKept)" $osyBody ${OSY_MUTED}
      ${endif}
      Pop $0
      ${OsyButton} 472 18 216 54 "$(osyClose)" $osyPlay ${OSY_INK} ${OSY_GREEN} ${OSY_GREEN_EDGE} un.osyNext
      nsDialogs::Show
    FunctionEnd
  !endif

  Function ${OSY_UN}osyCheckbox
    ${OsyLabel} 32 168 20 20 "✓" $osySmall ${OSY_INK}
    Pop $osyCheck
    ${NSD_AddStyle} $osyCheck 0x201
    SetCtlColors $osyCheck "${OSY_INK}" "${OSY_GREEN}"
    ${OsyLabel} 62 168 380 22 "" $osyBody ${OSY_TEXT}
    Pop $osyNote
  FunctionEnd

  !ifndef BUILD_UNINSTALLER
    !insertmacro osyLang ${LANG_RUSSIAN} ru "Установить лаунчер" "Обновить лаунчер" "Лаунчер встанет за минуту. Сам Minecraft скачается при первом запуске." "Миры, сборки, скины и настройки останутся на месте." "Папка для лаунчера" "Выбрать другую папку" "Ярлык на рабочем столе" "Установить" "Обновить" "Нажимая кнопку, вы принимаете условия. Прочитать" "Устанавливаю" "Обычно это занимает меньше минуты." "Всё готово" "Лаунчер установлен. Создайте сборку и заходите в мир." "Играть" "Закрыть"
    !insertmacro osyLang ${LANG_ENGLISH} en "Install the launcher" "Update the launcher" "It takes about a minute. Minecraft itself downloads on first launch." "Your worlds, builds, skins and settings stay in place." "Launcher folder" "Choose another folder" "Desktop shortcut" "Install" "Update" "By continuing you accept the terms. Read them" "Installing" "This usually takes less than a minute." "All set" "The launcher is installed. Create a build and jump in." "Play" "Close"
    !insertmacro osyLang ${LANG_GERMAN} en "Launcher installieren" "Launcher aktualisieren" "Das dauert etwa eine Minute. Minecraft wird beim ersten Start geladen." "Welten, Profile, Skins und Einstellungen bleiben erhalten." "Ordner für den Launcher" "Anderen Ordner wählen" "Verknüpfung auf dem Desktop" "Installieren" "Aktualisieren" "Mit dem Klick akzeptieren Sie die Bedingungen. Lesen" "Installation läuft" "Das dauert meist weniger als eine Minute." "Fertig" "Der Launcher ist installiert." "Spielen" "Schließen"
    !insertmacro osyLang ${LANG_SPANISHINTERNATIONAL} en "Instalar el launcher" "Actualizar el launcher" "Tarda cerca de un minuto. Minecraft se descarga en el primer inicio." "Tus mundos, perfiles, skins y ajustes se conservan." "Carpeta del launcher" "Elegir otra carpeta" "Acceso directo en el escritorio" "Instalar" "Actualizar" "Al continuar aceptas las condiciones. Leer" "Instalando" "Suele tardar menos de un minuto." "Todo listo" "El launcher está instalado." "Jugar" "Cerrar"
    !insertmacro osyLang ${LANG_FRENCH} en "Installer le launcher" "Mettre à jour le launcher" "Cela prend environ une minute. Minecraft se télécharge au premier lancement." "Vos mondes, profils, skins et réglages sont conservés." "Dossier du launcher" "Choisir un autre dossier" "Raccourci sur le bureau" "Installer" "Mettre à jour" "En continuant, vous acceptez les conditions. Lire" "Installation" "Cela prend généralement moins d’une minute." "C’est prêt" "Le launcher est installé." "Jouer" "Fermer"
    LangString osyTg ${LANG_RUSSIAN} "Новости и обратная связь: t.me/osylauncher"
    LangString osyTg ${LANG_ENGLISH} "News and feedback: t.me/osylauncher"
    LangString osyTg ${LANG_GERMAN} "Neuigkeiten und Feedback: t.me/osylauncher"
    LangString osyTg ${LANG_SPANISHINTERNATIONAL} "Noticias y comentarios: t.me/osylauncher"
    LangString osyTg ${LANG_FRENCH} "Actualités et retours : t.me/osylauncher"
    LangString osyTg ${LANG_POLISH} "Nowości i opinie: t.me/osylauncher"
    !insertmacro osyLang ${LANG_POLISH} en "Zainstaluj launcher" "Zaktualizuj launcher" "To zajmie około minuty. Minecraft pobierze się przy pierwszym uruchomieniu." "Światy, profile, skiny i ustawienia pozostaną." "Folder launchera" "Wybierz inny folder" "Skrót na pulpicie" "Zainstaluj" "Zaktualizuj" "Kontynuując, akceptujesz warunki. Przeczytaj" "Instalowanie" "Zwykle trwa to mniej niż minutę." "Gotowe" "Launcher jest zainstalowany." "Graj" "Zamknij"
  !else
    !insertmacro osyUnLang ${LANG_RUSSIAN} "Удалить лаунчер?" "Вместе с лаунчером удалятся все миры, сборки, моды, скриншоты, скины и профиль. Вернуть их будет нельзя." "Лаунчер удалится, а миры, сборки и настройки останутся для следующей установки." "Удалить миры и все данные" "Удалить" "Отмена" "Удаляю" "Убираю файлы лаунчера." "Лаунчер удалён" "Миры, сборки и настройки тоже удалены. Следующая установка начнётся с чистого листа." "Миры и настройки остались на компьютере." "Часть файлов занята. Закройте Minecraft и нажмите «Повтор»." "Закрыть"
    !insertmacro osyUnLang ${LANG_ENGLISH} "Remove the launcher?" "All worlds, builds, mods, screenshots, skins and your profile will be deleted too. This cannot be undone." "The launcher will be removed. Your worlds, builds and settings will stay for the next install." "Delete worlds and all data" "Remove" "Cancel" "Removing" "Cleaning up launcher files." "Launcher removed" "Worlds, builds and settings are deleted too. The next install starts fresh." "Your worlds and settings are still on this computer." "Some files are in use. Close Minecraft and press Retry." "Close"
    !insertmacro osyUnLang ${LANG_GERMAN} "Launcher entfernen?" "Alle Welten, Profile, Mods, Screenshots und Skins werden ebenfalls gelöscht. Das lässt sich nicht rückgängig machen." "Der Launcher wird entfernt. Welten, Profile und Einstellungen bleiben erhalten." "Welten und alle Daten löschen" "Entfernen" "Abbrechen" "Wird entfernt" "Dateien werden gelöscht." "Launcher entfernt" "Welten, Profile und Einstellungen wurden ebenfalls gelöscht." "Welten und Einstellungen sind noch auf dem Computer." "Einige Dateien werden verwendet. Schließen Sie Minecraft und versuchen Sie es erneut." "Schließen"
    !insertmacro osyUnLang ${LANG_SPANISHINTERNATIONAL} "¿Eliminar el launcher?" "También se eliminarán todos los mundos, perfiles, mods, capturas y skins. No se puede deshacer." "Se eliminará el launcher. Los mundos, perfiles y ajustes se conservarán." "Eliminar mundos y todos los datos" "Eliminar" "Cancelar" "Eliminando" "Borrando los archivos del launcher." "Launcher eliminado" "También se eliminaron los mundos, perfiles y ajustes." "Tus mundos y ajustes siguen en el equipo." "Algunos archivos están en uso. Cierra Minecraft y pulsa Reintentar." "Cerrar"
    !insertmacro osyUnLang ${LANG_FRENCH} "Supprimer le launcher ?" "Tous les mondes, profils, mods, captures et skins seront aussi supprimés. Cette action est définitive." "Le launcher sera supprimé. Vos mondes, profils et réglages seront conservés." "Supprimer les mondes et toutes les données" "Supprimer" "Annuler" "Suppression" "Suppression des fichiers du launcher." "Launcher supprimé" "Les mondes, profils et réglages ont aussi été supprimés." "Vos mondes et réglages sont toujours sur l’ordinateur." "Certains fichiers sont utilisés. Fermez Minecraft et réessayez." "Fermer"
    !insertmacro osyUnLang ${LANG_POLISH} "Usunąć launcher?" "Usunięte zostaną też wszystkie światy, profile, mody, zrzuty ekranu i skiny. Tego nie można cofnąć." "Launcher zostanie usunięty. Światy, profile i ustawienia pozostaną." "Usuń światy i wszystkie dane" "Usuń" "Anuluj" "Usuwanie" "Usuwanie plików launchera." "Launcher usunięty" "Światy, profile i ustawienia także usunięto." "Światy i ustawienia pozostały na komputerze." "Niektóre pliki są w użyciu. Zamknij Minecraft i ponów próbę." "Zamknij"
  !endif
!macroend
