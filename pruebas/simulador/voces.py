"""Convierte lo que dice la gente en audio, con una voz por persona y ruido de mesa, y devuelve lo que entiende un
reconocedor de verdad: para cada frase, una lista de palabras con el segundo en que se oyeron.
Entrada (stdin): [{"quien": "Lucas", "texto": "..."}]. MODELOS: carpeta con los modelos de k2-fsa/sherpa-onnx (ver LEEME)."""
import glob, hashlib, json, os, sys, wave
import numpy as np
import sherpa_onnx as so

MODELOS, SALIDA = os.environ["MODELOS"], sys.argv[1]
VOZ = {"Lucas": "vits-piper-es_ES-davefx-medium", "Ana": "vits-piper-es_AR-daniela-high", "Tomi": "vits-piper-es_MX-ald-medium"}
RUIDO = float(os.environ.get("RUIDO", "0.012"))  # murmullo de fondo; 0 es un cuarto en silencio
os.makedirs(SALIDA, exist_ok=True)

def voz(nombre):
    d = f"{MODELOS}/{nombre}"
    return so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=2, vits=so.OfflineTtsVitsModelConfig(
        model=glob.glob(f"{d}/*.onnx")[0], tokens=f"{d}/tokens.txt", data_dir=f"{d}/espeak-ng-data"))))

o = f"{MODELOS}/sherpa-onnx-streaming-zipformer-es-kroko-2025-08-06"
oido = so.OnlineRecognizer.from_transducer(tokens=f"{o}/tokens.txt", encoder=f"{o}/encoder.onnx", decoder=f"{o}/decoder.onnx", joiner=f"{o}/joiner.onnx", num_threads=2)
voces, salida = {}, []
for x in json.load(sys.stdin):
    v = VOZ[x["quien"]]
    clave = f"{SALIDA}/{hashlib.sha1(f'{v}|{x['texto']}|{RUIDO}'.encode()).hexdigest()[:16]}"
    if not os.path.exists(clave + ".json"):
        voces[v] = voces.get(v) or voz(v)
        a = voces[v].generate(x["texto"], sid=0, speed=1.1)
        s = np.array(a.samples, dtype=np.float32)
        azar = np.random.default_rng(len(x["texto"]))
        grave = np.convolve(azar.normal(0, 1, len(s)), np.ones(12) / 12, "same")
        s = np.clip(s * 0.6 + grave.astype(np.float32) * RUIDO * 3, -1, 1)
        with wave.open(clave + ".wav", "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(a.sample_rate); w.writeframes((s * 32767).astype("<i2").tobytes())
        f = oido.create_stream()
        f.accept_waveform(a.sample_rate, np.concatenate([np.zeros(a.sample_rate // 2, np.float32), s, np.zeros(a.sample_rate * 3, np.float32)])); f.input_finished()
        while oido.is_ready(f): oido.decode_stream(f)
        palabras = []
        for t, seg in zip(oido.tokens(f), oido.timestamps(f)):
            if t[:1] in (" ", "\u2581") or not palabras: palabras.append({"p": "", "t": 0})
            palabras[-1]["p"] += t.strip(" \u2581"); palabras[-1]["t"] = round(max(0.1, seg - 0.25), 2)
        json.dump([p for p in palabras if p["p"]], open(clave + ".json", "w"))
    salida.append(json.load(open(clave + ".json")))
json.dump(salida, sys.stdout)
