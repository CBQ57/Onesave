@echo off
setlocal
cd /d "%~dp0"
set "CSC=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" (echo .NET Framework 4.x x64 required. & exit /b 1)
if not exist dist mkdir dist
set "ARGS=/nologo /platform:x64 /optimize+ /codepage:65001 /r:System.Web.Extensions.dll /r:System.Web.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Xml.Linq.dll"
"%CSC%" %ARGS% /out:dist\Bridge.exe native\Bridge.cs native\Direct.cs native\Folder.cs native\Cancel.cs native\Version.cs || exit /b 1
"%CSC%" %ARGS% /target:winexe /out:dist\Onesave.exe native\Desktop.cs native\Folder.cs native\Version.cs || exit /b 1
"%CSC%" %ARGS% /target:winexe /out:dist\Onesave_6.0.0_Setup.exe ^
 /resource:dist\Bridge.exe,Bridge.exe /resource:dist\Onesave.exe,Onesave.exe ^
 /resource:extension\manifest.json,manifest.json /resource:extension\icon.png,icon.png ^
 /resource:extension\page.js,page.js /resource:extension\worker.js,worker.js ^
 /resource:extension\panel.html,panel.html /resource:extension\panel.js,panel.js /r:System.IO.Compression.dll native\Setup.cs native\Tools.cs native\Version.cs || exit /b 1
echo Built dist\Onesave_6.0.0_Setup.exe
