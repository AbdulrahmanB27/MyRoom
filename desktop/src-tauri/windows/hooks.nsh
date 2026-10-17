; MyRoom's installer hooks (tauri.conf.json -> bundle.windows.nsis.installerHooks).
; The app makes a Task Scheduler task that starts it at sign-in (src/main.rs,
; "starting at sign-in"); uninstalling takes it away with the app.
!macro NSIS_HOOK_PREUNINSTALL
  nsExec::Exec 'schtasks /Delete /TN "MyRoom" /F'
!macroend
