# Simulador de partidas

Abre la app de verdad en un navegador, le pone un micrófono y un parlante simulados y sienta a una mesa a jugar: Lucas dirige, Ana juega a Tormund y Tomi a Pip. La gente habla, hace silencios, charla de otra cosa y **repite lo que la IA ignora**, como en una mesa real. Al final imprime la charla con tiempos y una tabla de medidas.

```bash
npm install --no-save react-dom@19.3.0 react-native-web@0.22.0 playwright && npx playwright install chromium

npm run simular                                 # IA simulada, 10 veces más rápido: unos 20 segundos y sin gastar cupo
GEMINI_API_KEY=... npm run simular              # Gemini de verdad, en tiempo real: unos 5 minutos
GEMINI_API_KEY=... npm run simular -- --libre=2 # partida inventada por Gemini, en tandas de 7 líneas de unos 2 minutos
npm run simular -- --partidas=combate           # solo algunas; están en partidas.mjs
npm run simular -- --app=../otra-copia          # mide otra versión de la app, para comparar
```

La clave se lee del entorno y no llega a la app ni a los resultados. Cada corrida con Gemini usa unos 30 pedidos de los modelos livianos y otros tantos turnos en vivo. La voz también es la de verdad: lo que dijo queda en un `.pcm` por partida (16 bits, 24000 Hz, mono).

## Examen corto

`GEMINI_API_KEY=... node pruebas/simulador/examen.mjs` le presenta 22 situaciones sueltas y revisa si describe, interpreta, canta la tirada o se calla cuando corresponde. Tarda unos dos minutos. `SIN_EVALUAR=1` lo toma como si se hubieran agotado los modelos livianos, y `ESCRITO=1`, sin el modelo en vivo. Si aparece "Se agotó por ahora el cupo", esperá un minuto y repetí esas con su letra, por ejemplo `examen.mjs n`.

## Con voces

`--voces` convierte cada frase en audio, con una voz por persona y ruido de fondo, y se la da a un reconocedor de voz real. Así aparecen los errores de verdad: "Bruma" llega como "gruma", "pluma" o "guluma".

```bash
python3 -m venv voz && voz/bin/pip install 'sherpa-onnx<2' numpy
mkdir modelos && cd modelos
for m in tts-models/vits-piper-es_AR-daniela-high tts-models/vits-piper-es_ES-davefx-medium tts-models/vits-piper-es_MX-ald-medium asr-models/sherpa-onnx-streaming-zipformer-es-kroko-2025-08-06; do
  curl -L https://github.com/k2-fsa/sherpa-onnx/releases/download/$m.tar.bz2 | tar xj
done
cd .. && MODELOS=modelos PYTHON=voz/bin/python npm run simular -- --voces
```

## Medidas

| Medida | Qué cuenta |
| --- | --- |
| llamadoPorNombre, leContestanSinNombrarlo | Veces que reaccionó a la primera cuando le hablaban |
| repetir, ignoradoDosVeces | Veces que hubo que repetirle, y que ni así contestó |
| demora, demoraMax | Segundos desde que terminan de hablarle hasta que empieza a hablar |
| situacionesDelGrupo | Preguntas o sucesos para todos en los que intervino. No hace falta que sean todos |
| huecosLargos | Silencios de más de 20 segundos en los que hizo algo por su cuenta |
| seMeteDondeNo | Charla ajena o turno de otro en los que se metió. Tiene que ser bajo |
| pisaAOtros | Veces que habló encima de alguien |
