; Стандартные белые страницы удаления заменяются страницами в стиле лаунчера.
!macroundef PAGE_INSTALL_MODE
!macro PAGE_INSTALL_MODE
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW un.osyProgress
!macroend
!macroundef MUI_UNPAGE_FINISH
!macro MUI_UNPAGE_FINISH
  UninstPage custom un.osyFinish
!macroend
; переменные отключённой страницы остаются без дела, это не ошибка
!pragma warning disable 6001
!pragma warning disable 6010
