Option Explicit

' WScript is a Windows GUI host, so launching the Node worker creates no console window.
If WScript.Arguments.Count <> 2 Then WScript.Quit 2

Dim shell, command, quote
Set shell = CreateObject("WScript.Shell")
quote = Chr(34)
command = quote & WScript.Arguments(0) & quote & " " & quote & WScript.Arguments(1) & quote
WScript.Quit shell.Run(command, 0, True)
