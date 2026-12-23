; MyRoom's installer hooks (tauri.conf.json -> bundle.windows.nsis.installerHooks).
; The app makes a Task Scheduler task that starts it at sign-in (src/main.rs,
; "starting at sign-in"); uninstalling takes it away with the app. So do the
; two things reminders tell Windows (src/reminders.rs, `register`): the name
; and icon its notifications carry, and the myroom: link their clicks arrive by.
;
; The options page offers the 3D rooms and online connections separately.

!include nsDialogs.nsh
!include LogicLib.nsh

; ---- what to install ---------------------------------------------------------
; The 3D rooms (Study Loft 3D, Pine Cabin 3D, Seaside Studio 3D) are files of
; their own under dist\wallpapers\<room>-3d - a model, its light at three hours
; and three pictures each, about 8 MB together - so they can be left out. The
; setup asks on a page of its own, ticked unless it was unticked the last time;
; left out, their folders are not kept, and the app offers and shows only the
; rooms that are there (src/features/room/installedRooms.ts).
;
; The choice is kept beside the app's own registry entries, for the next setup
; to start from - one that shows no pages (/S) or only its progress (/P) asks
; nothing and does what was chosen before. Tauri's uninstaller keeps that key
; through an update and removes it with "Delete the application data".
; (This file is read before Tauri's template declares its pages and its own
; registry key, which is why the page comes first and the key is spelt out.)
!ifndef MYROOM_CHOICES_KEY
  !define MYROOM_CHOICES_KEY "Software\myroom\MyRoom"
!endif

Var Rooms3D          ; "1": install them. "0": leave them out. "": not settled yet.
Var Rooms3DCheckbox
Var Online
Var OnlineCheckbox

Function LoadOnline
  ${If} $Online == ""
    ReadRegStr $Online HKCU "${MYROOM_CHOICES_KEY}" "Online"
    ${If} $Online != "0"
      StrCpy $Online "1"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function LoadRooms3D
  ${If} $Rooms3D == ""
    ReadRegStr $Rooms3D HKCU "${MYROOM_CHOICES_KEY}" "Rooms3D"
    ${If} $Rooms3D != "0"
      StrCpy $Rooms3D "1"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function ChoicesPage
  Call LoadRooms3D
  Call LoadOnline
  ; A setup that only shows its progress asks nothing.
  ClearErrors
  ${GetOptions} $CMDLINE "/P" $0
  ${IfNot} ${Errors}
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Choose what to install" "MyRoom can leave out what you will not use."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateCheckbox} 0 4u 100% 12u "3D rooms"
  Pop $Rooms3DCheckbox
  ${If} $Rooms3D == "1"
    ${NSD_Check} $Rooms3DCheckbox
  ${EndIf}
  ${NSD_CreateLabel} 12u 20u -12u 44u "Study Loft 3D, Pine Cabin 3D and Seaside Studio 3D: wallpapers with real depth, whose objects are your modules. About 8 MB.$\r$\n$\r$\nLeft out, they are not in the room editor's Wallpaper list. Run this setup again to add them."
  Pop $0
  ${NSD_CreateCheckbox} 0 72u 100% 12u "Online connections"
  Pop $OnlineCheckbox
  ${If} $Online == "1"
    ${NSD_Check} $OnlineCheckbox
  ${EndIf}
  ${NSD_CreateLabel} 12u 88u -12u 38u "Install support for calendar, task and creator services. Connections start off. Turn them on in Settings and choose which accounts to connect. You can run setup again to add this option."
  Pop $0
  nsDialogs::Show
FunctionEnd

Function ChoicesPageLeave
  ${NSD_GetState} $OnlineCheckbox $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $Online "1"
  ${Else}
    StrCpy $Online "0"
  ${EndIf}
  ${NSD_GetState} $Rooms3DCheckbox $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $Rooms3D "1"
  ${Else}
    StrCpy $Rooms3D "0"
  ${EndIf}
FunctionEnd

Page custom ChoicesPage ChoicesPageLeave

; ---- the program file, let go of ----------------------------------------------
; Windows can hold a program's file for most of a minute after the program has gone
; (a virus scanner looking at it, a busy PC), and a setup that shows nothing passes
; over a file it cannot write: new pages, old program. So wait until it can be
; written, two minutes at most. After that a silent setup stops, with everything as
; it was; one with a window goes on, and NSIS asks there whether to try again.
!ifndef MYROOM_WAIT_TRIES
  !define MYROOM_WAIT_TRIES 240 ; half a second each
!endif

!macro WaitUntilWritable file
  Push $R8
  Push $R9
  StrCpy $R8 0
  ${DoWhile} ${FileExists} "${file}"
    ClearErrors
    FileOpen $R9 "${file}" a
    ${IfNot} ${Errors}
      FileClose $R9
      ${ExitDo}
    ${EndIf}
    IntOp $R8 $R8 + 1
    ${If} $R8 >= ${MYROOM_WAIT_TRIES}
      ${If} ${Silent}
        SetErrorLevel 2
        Abort
      ${EndIf}
      ${ExitDo}
    ${EndIf}
    Sleep 500
  ${Loop}
  ClearErrors
  Pop $R9
  Pop $R8
!macroend

!macro NSIS_HOOK_PREINSTALL
  ; Every build names its files anew, and an install over an older one leaves that one's
  ; behind. (Not under a running app: Tauri closes it anyway, a line later.)
  !insertmacro CheckIfAppIsRunning "${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  !insertmacro WaitUntilWritable "$INSTDIR\${MAINBINARYNAME}.exe"
  RMDir /r "$INSTDIR\dist\assets"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Tauri has copied every file by now: take away what was not wanted, and remember the choice.
  Call LoadOnline
  WriteRegStr HKCU "${MYROOM_CHOICES_KEY}" "Online" $Online
  ${If} $Online == "0"
    Delete "$INSTDIR\online.json"
    ; Reinstalling the optional definitions must never restore consent.
    Delete "$LOCALAPPDATA\MyRoom\online\enabled"
  ${EndIf}
  Call LoadRooms3D
  WriteRegStr HKCU "${MYROOM_CHOICES_KEY}" "Rooms3D" $Rooms3D
  ${If} $Rooms3D == "0"
    Push $0
    Push $1
    ClearErrors
    FindFirst $0 $1 "$INSTDIR\dist\wallpapers\*-3d"
    ${DoWhile} $1 != ""
      RMDir /r "$INSTDIR\dist\wallpapers\$1"
      ClearErrors
      FindNext $0 $1
      ${If} ${Errors}
        StrCpy $1 ""
      ${EndIf}
    ${Loop}
    ${If} $0 != ""
      FindClose $0
    ${EndIf}
    Pop $1
    Pop $0
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  nsExec::Exec 'schtasks /Delete /TN "MyRoom" /F'
  DeleteRegKey HKCU "Software\Classes\AppUserModelId\com.myroom.companion"
  DeleteRegKey HKCU "Software\Classes\myroom"
!macroend
