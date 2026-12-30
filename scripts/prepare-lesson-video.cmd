@echo off
if "%~1"=="" (
  echo Video faylni shu fayl ustiga sudrab olib keling.
  pause
  exit /b 1
)
node "%~dp0prepare-lesson-video.cjs" "%~1" "%~dpn1-izdosh-hls"
pause
