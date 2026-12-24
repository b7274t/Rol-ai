#!/bin/bash
mkdir -p salida
adb install -r app-prueba.apk || exit 1
adb logcat -c
export PATH="$PATH:$HOME/.maestro/bin"
(cd salida && maestro test ../pruebas/recorrido.yaml > maestro.txt 2>&1); fin=$?
adb exec-out screencap -p > salida/99-final.png
adb logcat -d -v time ReactNativeJS:V ReactNative:W AndroidRuntime:E ExpoSpeechRecognition:V TextToSpeech:W SpeechRecognizer:V ActivityManager:W '*:S' | tail -400 > salida/logcat.txt
# El sonido que de verdad reprodujo la app, según Android
adb shell dumpsys audio | grep -E 'AudioTrack|CONTENT_TYPE_SPEECH|player piid' | tail -40 > salida/parlante.txt
find . "$HOME/.maestro" -name '[01][0-9]*-*.png' -not -path './salida/*' -exec cp {} salida/ \;
cp /tmp/falso.txt salida/ 2>/dev/null
echo "maestro=$fin" >> salida/maestro.txt
exit 0
