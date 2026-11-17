; MyRoom's installer hooks (tauri.conf.json -> bundle.windows.nsis.installerHooks).
; The app makes a Task Scheduler task that starts it at sign-in (src/main.rs,
; "starting at sign-in"); uninstalling takes it away with the app. So do the
; two things reminders tell Windows (src/reminders.rs, `register`): the name
; and icon its notifications carry, and the myroom: link their clicks arrive by.
!macro NSIS_HOOK_PREUNINSTALL
  nsExec::Exec 'schtasks /Delete /TN "MyRoom" /F'
  DeleteRegKey HKCU "Software\Classes\AppUserModelId\com.myroom.companion"
  DeleteRegKey HKCU "Software\Classes\myroom"
!macroend
