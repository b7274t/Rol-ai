# Contador de FPS y temperaturas (Xbox 360 con Peer Pressure, sin XDK)

Adaptación de [Xbox360FPSCounter](https://github.com/MrMcClean1/Xbox360FPSCounter) (MIT, commit `a665d9a`)
al compilador libre [xsdk](https://github.com/xenosworks/xsdk) (commit `6fc9217`).

**Estado: experimental. Compila con xsdk, pero nunca se ha ejecutado en una consola.** El original sí funciona compilado con el XDK
(según su autor); esta versión cambia el compilador y el formato de la DLL.

## Compilar (Linux o WSL)

    ./build.sh

Hace falta tener instalados texinfo, flex, bison, libgmp-dev, libmpfr-dev y libmpc-dev.
La primera vez compila el GCC de xsdk y descarga sus fuentes de ftp.gnu.org y sourceware.org.
Resultado: `out/fps_hello.xex`.

## Instalar

1. Copia `Hdd1:\PeerPressure\Dashboard\Data\Databases\content.db` de la consola al PC (por FTP).
2. `python3 tools/make_inis.py content.db` crea `out/sideload_all/` con un `.ini` por juego.
3. Para la primera prueba sube a `Hdd1:\PeerPressure\SideLoading\` solo `fps_hello.xex`, `fps.ini` y
   el `.ini` de **un** juego (`games.txt` dice cuál es cuál). Guarda tu partida antes.
4. Abre ese juego, espera 20 segundos y mantén LB + RB + cruceta abajo. Cada pulsación avanza:
   apagado, FPS, mín/media, gráfica, temperaturas.

## Si no aparece o se cuelga

Apaga la consola, borra el `.ini` y revisa estos archivos en `Hdd1:\`:

- No existe `fps_attach.txt`: la DLL no llegó a cargar (lo más probable es el formato de la DLL).
- Existe `fps_attach.txt` pero no `fps_diag.txt`: falló el hilo de trabajo.
- Existe `fps_diag.txt`: ahí están `patch` (3 = enganchado) y las temperaturas leídas.

## Qué cambia respecto al original

- `overlay/overlay.c`: sin XDK ni excepciones de Windows (las direcciones se validan con `MmIsAddressValid`).
- `xsdk/title_dll.patch`: xsdk aprende a generar una *title DLL* y a importar `HalSendSMCMessage`.
- `core/` y `tests/`: sin cambios. Prueba: `mkdir -p out && gcc -Icore tests/test_core.c core/fps_core.c -o out/t && out/t`
