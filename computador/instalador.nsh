; Para o Windows, "MENDES MTV" e "Mendes MTV" são o mesmo arquivo: ao atualizar, o atalho antigo ficaria com o nome antigo. Aqui ele é renomeado.
!macro acertarNome LINK
  FindFirst $R8 $R9 "${LINK}"
  FindClose $R8
  ${if} $R9 != ""
    StrCmpS $R9 "${SHORTCUT_NAME}.lnk" +3
    Rename "${LINK}" "${LINK}.novo"
    Rename "${LINK}.novo" "${LINK}"
  ${endIf}
  ClearErrors
!macroend
!macro customInstall
  !insertmacro acertarNome "$newDesktopLink"
  !insertmacro acertarNome "$newStartMenuLink"
  System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
!macroend
