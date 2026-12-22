; Runs before the files are deleted. An update also passes through here, and must keep everything connected.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --clean-up'
  ${EndIf}
!macroend
