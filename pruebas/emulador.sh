#!/bin/bash
mkdir -p salida
adb install -r app-prueba.apk || exit 1
adb logcat -c
export PATH="$PATH:$HOME/.maestro/bin"
(cd salida && maestro test ../pruebas/recorrido.yaml > maestro.txt 2>&1); fin=$?
adb exec-out screencap -p > salida/99-final.png
adb logcat -d -v time ReactNativeJS:V ReactNative:W AndroidRuntime:E ExpoSpeechRecognition:V TextToSpeech:W SpeechRecognizer:V ActivityManager:W '*:S' | tail -400 > salida/logcat.txt
cp /tmp/falso.txt salida/ 2>/dev/null
echo "maestro=$fin" >> salida/maestro.txt
exit 0
