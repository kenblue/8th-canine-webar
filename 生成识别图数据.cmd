@echo off
setlocal
cd /d "%~dp0"

if not exist ".image-target-tool\node_modules\.bin\image-target-cli.cmd" (
  echo Installing the official 8th Wall Image Target CLI...
  npm install --prefix .image-target-tool --include=optional --os=win32 --cpu=x64 @8thwall/image-target-cli@latest sharp@0.34.5 @img/sharp-win32-x64@0.34.5 @img/sharp-libvips-win32-x64@1.2.4
  if errorlevel 1 goto install_failed
)

call ".image-target-tool\node_modules\.bin\image-target-cli.cmd"
echo.
pause
exit /b

:install_failed
echo.
echo The image target tool could not be installed. Check the npm/network output above.
pause
exit /b 1
