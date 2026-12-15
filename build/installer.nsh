; Установщик OsyLauncher: тот же пейзаж, цвета и плоские кнопки, что и в лаунчере.
; Картинки и фильмы шапки рисует build\tools\art. Размеры ниже заданы для масштаба 100 %.
; Языки: русский, украинский, английский. Язык можно сменить прямо на первом экране,
; поэтому тексты страниц лежат в переменных, а не в LangString (те выбираются один раз при запуске).

ManifestDPIAware true

!define /ifndef OSY_DATA ".osylauncher"   ; миры, сборки, настройки
!define /ifndef OSY_PROFILE "osylauncher" ; данные окна (userData)
!define OSY_KEY "Software\OsyLauncher"    ; здесь Windows помнит язык лаунчера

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
!define OSY_RU 1049
!define OSY_UK 1058
!define OSY_EN 1033

Var osyScale
Var osyDlg
Var osyHead
Var osyPlay
Var osyBody
Var osySmall
Var osyCheck
Var osyNote
Var osyLang
Var osyWork
Var osyWait
Var osyClose
!ifdef BUILD_UNINSTALLER
  Var osyWipe
  Var osyUnTitle
  Var osyUnWipe
  Var osyUnKeep
  Var osyUnCheck
  Var osyUnBtn
  Var osyUnCancel
  Var osyUnDone
  Var osyUnGone
  Var osyUnKept
  Var osyUnBusy
  !define OSY_UN "un."
  !define MUI_CUSTOMFUNCTION_UNGUIINIT un.osyGuiInit
!else
  Var osyPath
  Var osyDesktop
  Var osyRun
  Var osyTitle
  Var osyText
  Var osyBtnLabel
  Var osyChangeLink
  Var osyAcceptLink
  Var osyChipRu
  Var osyChipUk
  Var osyChipEn
  Var osyTerms
  Var osyInstall
  Var osyUpdate
  Var osyNewText
  Var osyOldText
  Var osyFolder
  Var osyChange
  Var osyDesk
  Var osyBtn
  Var osyBtnUp
  Var osyAccept
  Var osyDone
  Var osyDoneText
  Var osyPlayBtn
  Var osyTg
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

; Плоская кнопка с тёмной нижней гранью, как в лаунчере. Надпись — в $R0.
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
  Push $R0
  ${NSD_CreateLabel} $R1 $R6 $R3 $R5 ""
  Pop $R0
  SetCtlColors $R0 "" "${EDGE}"
  Pop $R0
!macroend
!define OsyButton "!insertmacro osyButton"

!macro osyHide ID
  GetDlgItem $R0 $HWNDPARENT ${ID}
  ShowWindow $R0 ${SW_HIDE}
!macroend

; Картинка-заглушка и фильм шапки под масштаб экрана.
!macro osyFile NAME SCALE
  File "/oname=$PLUGINSDIR\osy-art.bmp" "${BUILD_RESOURCES_DIR}\installer\${NAME}-${SCALE}.bmp"
  File "/oname=$PLUGINSDIR\osy-film.avi" "${BUILD_RESOURCES_DIR}\installer\${NAME}-${SCALE}.avi"
!macroend
!macro osyArt NAME
  ${if} $osyScale >= 200
    StrCpy $osyScale 200
    !insertmacro osyFile ${NAME} 200
  ${elseif} $osyScale >= 150
    StrCpy $osyScale 150
    !insertmacro osyFile ${NAME} 150
  ${elseif} $osyScale >= 125
    StrCpy $osyScale 125
    !insertmacro osyFile ${NAME} 125
  ${else}
    StrCpy $osyScale 100
    !insertmacro osyFile ${NAME} 100
  ${endif}
!macroend

; ---------- страницы ----------
!macro customInit
  Call osyPickLanguage
!macroend
!macro customUnInit
  Call un.osyPickLanguage
!macroend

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
    ; лаунчер при первом запуске заговорит на языке установщика
    WriteRegDWORD HKCU "${OSY_KEY}" "Language" $osyLang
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
        DeleteRegKey HKCU "${OSY_KEY}"
      ${endif}
    ${endif}
    SetAutoClose true
  !macroend
!endif

; ---------- код ----------
!macro customHeader
  Caption "${PRODUCT_NAME}"
  UninstallCaption "${PRODUCT_NAME}"

  ; Язык: тот, на котором говорит лаунчер, иначе язык Windows, иначе английский.
  Function ${OSY_UN}osyPickLanguage
    ReadRegDWORD $0 HKCU "${OSY_KEY}" "Language"
    ${if} $0 != ${OSY_RU}
    ${andIf} $0 != ${OSY_UK}
    ${andIf} $0 != ${OSY_EN}
      System::Call 'kernel32::GetUserDefaultUILanguage() i.r0'
      IntOp $0 $0 & 0x3FF
      ${if} $0 == 25 ; LANG_RUSSIAN
        StrCpy $0 ${OSY_RU}
      ${elseif} $0 == 34 ; LANG_UKRAINIAN
        StrCpy $0 ${OSY_UK}
      ${else}
        StrCpy $0 ${OSY_EN}
      ${endif}
    ${endif}
    StrCpy $LANGUAGE $0
    StrCpy $osyLang $0
    Call ${OSY_UN}osyTexts
  FunctionEnd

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
    System::Call 'user32::CreateWindowEx(i 0, w "STATIC", w "", i 0x5400000E, i 0, i 0, i r7, i r5, p $HWNDPARENT, p 1300, p 0, p 0) p.r1'
    System::Call 'user32::LoadImage(p 0, w "$PLUGINSDIR\osy-art.bmp", i 0, i 0, i 0, i 0x10) p.r2'
    SendMessage $1 0x172 0 $2
    ; правая половина шапки живёт: Windows сам крутит фильм, пока окно открыто
    System::Call '*(i 8, i 0x80)p.r9'
    System::Call 'comctl32::InitCommonControlsEx(p r9)'
    System::Free $9
    ${Px} $1 360
    IntOp $2 $7 - $1
    System::Call 'user32::CreateWindowEx(i 0, w "SysAnimate32", w "", i 0x5400000C, i r1, i 0, i r2, i r5, p $HWNDPARENT, p 1303, p 0, p 0) p.r3'
    System::Call 'user32::SetWindowPos(p r3, p 0, i 0, i 0, i 0, i 0, i 0x13)' ; поверх картинки
    SendMessage $3 0x467 0 "STR:$PLUGINSDIR\osy-film.avi"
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
    System::Call 'user32::CreateWindowEx(i 0, w "STATIC", w "$osyWork", i 0x50000000, i r1, i r2, i r3, i r4, p $osyDlg, p 1301, p 0, p 0) p.r0'
    SendMessage $0 ${WM_SETFONT} $osyHead 1
    SetCtlColors $0 "${OSY_TEXT}" "${OSY_BASE}"
    ${Px} $2 58
    ${Px} $4 24
    System::Call 'user32::CreateWindowEx(i 0, w "STATIC", w "$osyWait", i 0x50000000, i r1, i r2, i r3, i r4, p $osyDlg, p 1302, p 0, p 0) p.r0'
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
    ; Тексты установщика на выбранном языке.
    Function osyTexts
      ${if} $osyLang == ${OSY_UK}
        StrCpy $osyTerms "uk"
        StrCpy $osyInstall "Встановити лаунчер"
        StrCpy $osyUpdate "Оновити лаунчер"
        StrCpy $osyNewText "Лаунчер встановиться за хвилину. Сам Minecraft завантажиться під час першого запуску."
        StrCpy $osyOldText "Світи, збірки, скіни й налаштування залишаться на місці."
        StrCpy $osyFolder "Тека для лаунчера"
        StrCpy $osyChange "Вибрати іншу теку"
        StrCpy $osyDesk "Ярлик на робочому столі"
        StrCpy $osyBtn "Встановити"
        StrCpy $osyBtnUp "Оновити"
        StrCpy $osyAccept "Натискаючи кнопку, ви приймаєте умови. Прочитати"
        StrCpy $osyWork "Встановлюю"
        StrCpy $osyWait "Зазвичай це займає менше хвилини."
        StrCpy $osyDone "Усе готово"
        StrCpy $osyDoneText "Лаунчер встановлено. Створіть збірку й заходьте у світ."
        StrCpy $osyPlayBtn "Грати"
        StrCpy $osyClose "Закрити"
        StrCpy $osyTg "Новини та зворотний зв’язок: t.me/osylauncher"
      ${elseif} $osyLang == ${OSY_EN}
        StrCpy $osyTerms "en"
        StrCpy $osyInstall "Install the launcher"
        StrCpy $osyUpdate "Update the launcher"
        StrCpy $osyNewText "It takes about a minute. Minecraft itself downloads on first launch."
        StrCpy $osyOldText "Your worlds, builds, skins and settings stay in place."
        StrCpy $osyFolder "Launcher folder"
        StrCpy $osyChange "Choose another folder"
        StrCpy $osyDesk "Desktop shortcut"
        StrCpy $osyBtn "Install"
        StrCpy $osyBtnUp "Update"
        StrCpy $osyAccept "By continuing you accept the terms. Read them"
        StrCpy $osyWork "Installing"
        StrCpy $osyWait "This usually takes less than a minute."
        StrCpy $osyDone "All set"
        StrCpy $osyDoneText "The launcher is installed. Create a build and jump in."
        StrCpy $osyPlayBtn "Play"
        StrCpy $osyClose "Close"
        StrCpy $osyTg "News and feedback: t.me/osylauncher"
      ${else}
        StrCpy $osyTerms "ru"
        StrCpy $osyInstall "Установить лаунчер"
        StrCpy $osyUpdate "Обновить лаунчер"
        StrCpy $osyNewText "Лаунчер встанет за минуту. Сам Minecraft скачается при первом запуске."
        StrCpy $osyOldText "Миры, сборки, скины и настройки останутся на месте."
        StrCpy $osyFolder "Папка для лаунчера"
        StrCpy $osyChange "Выбрать другую папку"
        StrCpy $osyDesk "Ярлык на рабочем столе"
        StrCpy $osyBtn "Установить"
        StrCpy $osyBtnUp "Обновить"
        StrCpy $osyAccept "Нажимая кнопку, вы принимаете условия. Прочитать"
        StrCpy $osyWork "Устанавливаю"
        StrCpy $osyWait "Обычно это занимает меньше минуты."
        StrCpy $osyDone "Всё готово"
        StrCpy $osyDoneText "Лаунчер установлен. Создайте сборку и заходите в мир."
        StrCpy $osyPlayBtn "Играть"
        StrCpy $osyClose "Закрыть"
        StrCpy $osyTg "Новости и обратная связь: t.me/osylauncher"
      ${endif}
    FunctionEnd

    Function osyStart
      ${if} ${isUpdated}
        Abort
      ${endif}
      Call osyPage
      StrCpy $osyDesktop "1"
      ${OsyLabel} 32 14 400 38 "" $osyHead ${OSY_TEXT}
      Pop $osyTitle
      ${OsyLabel} 32 54 400 42 "" $osyBody ${OSY_MUTED}
      Pop $osyText
      ${OsyButton} 472 18 216 54 "" $osyPlay ${OSY_INK} ${OSY_GREEN} ${OSY_GREEN_EDGE} osyNext
      StrCpy $osyBtnLabel $R0

      ${OsyLabel} 32 108 400 20 "" $osySmall ${OSY_TEXT}
      Pop $osyPath
      ${NSD_AddStyle} $osyPath 0x8000 ; SS_PATHELLIPSIS
      SendMessage $osyPath ${WM_SETTEXT} 0 "STR:$INSTDIR"
      ${OsyLabel} 32 129 200 20 "" $osySmall ${OSY_GREEN}
      Pop $osyChangeLink
      ${NSD_AddStyle} $osyChangeLink 0x100 ; SS_NOTIFY
      ${NSD_OnClick} $osyChangeLink osyBrowse

      Call osyCheckbox
      ${NSD_OnClick} $osyCheck osyToggle
      ${NSD_OnClick} $osyNote osyToggle

      ${OsyLabel} 472 84 216 40 "" $osySmall ${OSY_MUTED}
      Pop $osyAcceptLink
      ${NSD_AddStyle} $osyAcceptLink 0x101 ; SS_CENTER | SS_NOTIFY
      ${NSD_OnClick} $osyAcceptLink osyOpenTerms

      ; переключатель языка: три плоские кнопки в ряд
      ${OsyButton} 472 164 74 26 "Українська" $osySmall ${OSY_TEXT} ${OSY_GREY} ${OSY_GREY_EDGE} osyPickUk
      StrCpy $osyChipUk $R0
      ${OsyButton} 548 164 70 26 "Русский" $osySmall ${OSY_TEXT} ${OSY_GREY} ${OSY_GREY_EDGE} osyPickRu
      StrCpy $osyChipRu $R0
      ${OsyButton} 620 164 68 26 "English" $osySmall ${OSY_TEXT} ${OSY_GREY} ${OSY_GREY_EDGE} osyPickEn
      StrCpy $osyChipEn $R0

      ${OsyLabel} 32 196 300 18 "OsyLauncher ${VERSION}" $osySmall ${OSY_MUTED}
      Pop $0
      Call osyRetext
      nsDialogs::Show
    FunctionEnd

    ; Подписи первой страницы на текущем языке.
    Function osyRetext
      ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
        SendMessage $osyTitle ${WM_SETTEXT} 0 "STR:$osyUpdate"
        SendMessage $osyText ${WM_SETTEXT} 0 "STR:$osyOldText"
        SendMessage $osyBtnLabel ${WM_SETTEXT} 0 "STR:$osyBtnUp"
      ${else}
        SendMessage $osyTitle ${WM_SETTEXT} 0 "STR:$osyInstall"
        SendMessage $osyText ${WM_SETTEXT} 0 "STR:$osyNewText"
        SendMessage $osyBtnLabel ${WM_SETTEXT} 0 "STR:$osyBtn"
      ${endif}
      SendMessage $osyChangeLink ${WM_SETTEXT} 0 "STR:$osyChange"
      SendMessage $osyNote ${WM_SETTEXT} 0 "STR:$osyDesk"
      SendMessage $osyAcceptLink ${WM_SETTEXT} 0 "STR:$osyAccept"
      Push $osyChipUk
      Push ${OSY_UK}
      Call osyChip
      Push $osyChipRu
      Push ${OSY_RU}
      Call osyChip
      Push $osyChipEn
      Push ${OSY_EN}
      Call osyChip
    FunctionEnd
    Function osyChip
      Pop $1
      Pop $0
      ${if} $1 == $osyLang
        SetCtlColors $0 "${OSY_INK}" "${OSY_GREEN}"
      ${else}
        SetCtlColors $0 "${OSY_TEXT}" "${OSY_GREY}"
      ${endif}
      System::Call 'user32::InvalidateRect(p r0, p 0, i 1)'
    FunctionEnd
    Function osyPickUk
      Pop $0
      StrCpy $osyLang ${OSY_UK}
      Call osySwitch
    FunctionEnd
    Function osyPickRu
      Pop $0
      StrCpy $osyLang ${OSY_RU}
      Call osySwitch
    FunctionEnd
    Function osyPickEn
      Pop $0
      StrCpy $osyLang ${OSY_EN}
      Call osySwitch
    FunctionEnd
    Function osySwitch
      StrCpy $LANGUAGE $osyLang
      Call osyTexts
      Call osyRetext
    FunctionEnd

    Function osyBrowse
      Pop $0
      nsDialogs::SelectFolderDialog "$osyFolder" "$INSTDIR"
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
      Call osyRetext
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
      ExecShell "open" "$PLUGINSDIR\license_$osyTerms.txt"
    FunctionEnd

    Function osyFinish
      Call osyPage
      StrCpy $osyRun "1"
      ${OsyLabel} 32 18 400 38 "$osyDone" $osyHead ${OSY_TEXT}
      Pop $0
      ${OsyLabel} 32 58 400 46 "$osyDoneText" $osyBody ${OSY_MUTED}
      Pop $0
      ${OsyLabel} 32 112 400 20 "$osyTg" $osySmall ${OSY_GREEN}
      Pop $0
      ${NSD_AddStyle} $0 0x100 ; SS_NOTIFY
      ${NSD_OnClick} $0 osyOpenTg
      ${OsyButton} 472 18 216 54 "$osyPlayBtn" $osyPlay ${OSY_INK} ${OSY_GREEN} ${OSY_GREEN_EDGE} osyNext
      ${OsyButton} 472 92 216 36 "$osyClose" $osyBody ${OSY_TEXT} ${OSY_GREY} ${OSY_GREY_EDGE} osyQuit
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
    ; Тексты окна удаления на языке лаунчера.
    Function un.osyTexts
      ${if} $osyLang == ${OSY_UK}
        StrCpy $osyUnTitle "Видалити лаунчер?"
        StrCpy $osyUnWipe "Разом із лаунчером видаляться всі світи, збірки, моди, скриншоти, скіни й профіль. Повернути їх буде неможливо."
        StrCpy $osyUnKeep "Лаунчер видалиться, а світи, збірки й налаштування залишаться для наступного встановлення."
        StrCpy $osyUnCheck "Видалити світи й усі дані"
        StrCpy $osyUnBtn "Видалити"
        StrCpy $osyUnCancel "Скасувати"
        StrCpy $osyWork "Видаляю"
        StrCpy $osyWait "Прибираю файли лаунчера."
        StrCpy $osyUnDone "Лаунчер видалено"
        StrCpy $osyUnGone "Світи, збірки й налаштування теж видалено. Наступне встановлення почнеться з чистого аркуша."
        StrCpy $osyUnKept "Світи й налаштування залишилися на комп’ютері."
        StrCpy $osyUnBusy "Частину файлів зайнято. Закрийте Minecraft і натисніть «Повторити»."
        StrCpy $osyClose "Закрити"
      ${elseif} $osyLang == ${OSY_EN}
        StrCpy $osyUnTitle "Remove the launcher?"
        StrCpy $osyUnWipe "All worlds, builds, mods, screenshots, skins and your profile will be deleted too. This cannot be undone."
        StrCpy $osyUnKeep "The launcher will be removed. Your worlds, builds and settings will stay for the next install."
        StrCpy $osyUnCheck "Delete worlds and all data"
        StrCpy $osyUnBtn "Remove"
        StrCpy $osyUnCancel "Cancel"
        StrCpy $osyWork "Removing"
        StrCpy $osyWait "Cleaning up launcher files."
        StrCpy $osyUnDone "Launcher removed"
        StrCpy $osyUnGone "Worlds, builds and settings are deleted too. The next install starts fresh."
        StrCpy $osyUnKept "Your worlds and settings are still on this computer."
        StrCpy $osyUnBusy "Some files are in use. Close Minecraft and press Retry."
        StrCpy $osyClose "Close"
      ${else}
        StrCpy $osyUnTitle "Удалить лаунчер?"
        StrCpy $osyUnWipe "Вместе с лаунчером удалятся все миры, сборки, моды, скриншоты, скины и профиль. Вернуть их будет нельзя."
        StrCpy $osyUnKeep "Лаунчер удалится, а миры, сборки и настройки останутся для следующей установки."
        StrCpy $osyUnCheck "Удалить миры и все данные"
        StrCpy $osyUnBtn "Удалить"
        StrCpy $osyUnCancel "Отмена"
        StrCpy $osyWork "Удаляю"
        StrCpy $osyWait "Убираю файлы лаунчера."
        StrCpy $osyUnDone "Лаунчер удалён"
        StrCpy $osyUnGone "Миры, сборки и настройки тоже удалены. Следующая установка начнётся с чистого листа."
        StrCpy $osyUnKept "Миры и настройки остались на компьютере."
        StrCpy $osyUnBusy "Часть файлов занята. Закройте Minecraft и нажмите «Повтор»."
        StrCpy $osyClose "Закрыть"
      ${endif}
    FunctionEnd

    Function un.osyStart
      ; Запуск с ключами деинсталляции без окна сюда не попадает: данные тогда остаются.
      Call un.osyPage
      StrCpy $osyWipe "1"
      ${OsyLabel} 32 14 400 38 "$osyUnTitle" $osyHead ${OSY_TEXT}
      Pop $0
      ${OsyLabel} 32 54 416 84 "$osyUnWipe" $osyBody ${OSY_MUTED}
      Pop $osyDlg
      ${OsyButton} 472 18 216 54 "$osyUnBtn" $osyPlay ffffff ${OSY_RED} ${OSY_RED_EDGE} un.osyNext
      ${OsyButton} 472 92 216 36 "$osyUnCancel" $osyBody ${OSY_TEXT} ${OSY_GREY} ${OSY_GREY_EDGE} un.osyCancel
      Call un.osyCheckbox
      ${NSD_OnClick} $osyCheck un.osyToggle
      ${NSD_OnClick} $osyNote un.osyToggle
      SendMessage $osyNote ${WM_SETTEXT} 0 "STR:$osyUnCheck"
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
        SendMessage $osyDlg ${WM_SETTEXT} 0 "STR:$osyUnKeep"
      ${else}
        StrCpy $osyWipe "1"
        SetCtlColors $osyCheck "${OSY_INK}" "${OSY_GREEN}"
        SendMessage $osyCheck ${WM_SETTEXT} 0 "STR:✓"
        SendMessage $osyDlg ${WM_SETTEXT} 0 "STR:$osyUnWipe"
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
          MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$osyUnBusy$\r$\n$\r$\n$R0" /SD IDCANCEL IDRETRY osyAgain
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
      ${OsyLabel} 32 18 400 38 "$osyUnDone" $osyHead ${OSY_TEXT}
      Pop $0
      ${if} $osyWipe == "1"
        ${OsyLabel} 32 58 416 46 "$osyUnGone" $osyBody ${OSY_MUTED}
      ${else}
        ${OsyLabel} 32 58 416 46 "$osyUnKept" $osyBody ${OSY_MUTED}
      ${endif}
      Pop $0
      ${OsyButton} 472 18 216 54 "$osyClose" $osyPlay ${OSY_INK} ${OSY_GREEN} ${OSY_GREEN_EDGE} un.osyNext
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
!macroend
