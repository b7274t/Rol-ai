# Rol IA

Un jugador de D&D con IA para mesas presenciales. Es una app Android autónoma: sin servidor ni PC. Usa la capa gratuita de Gemini.

## Conseguir el APK desde el celular

1. Este proyecto tiene que estar en un repositorio de GitHub, en la rama `main`.
2. Cada cambio compila el APK solo (pestaña **Actions**, "Compilar APK").
3. Cuando termina, entrá a **Releases** y bajá `rol-ia.apk`.

Los repositorios públicos compilan gratis. Los privados tienen un cupo mensual gratuito de minutos.

El APK va firmado con la clave de pruebas de Expo: sirve para uso personal, no para publicar en Play Store.

## Primer uso

1. Tocá "Conseguir mi clave", creá una clave en Google AI Studio (sin tarjeta) y pegala. No actives la facturación en ese proyecto: así nunca puede cobrarte.
2. **Campaña:** cargá lo prohibido, las reglas, el DM y los jugadores.
3. **Ficha:** pedile a la IA que cree su personaje, hacelo vos paso a paso, o traé uno de Nivel20.
4. **Mesa:** tocá "Escuchar la mesa".

| Decís | Qué hace |
|---|---|
| "Vas vos, Kaelen" / "Kaelen, ¿qué hacés?" / "te toca, Kaelen" | Juega ya |
| "Kaelen, silencio" | Queda en pausa |
| "Kaelen, podés hablar" | Vuelve |
| "En esta mesa no hay artífices" | Lo toma como regla |

No hace falta decir una frase exacta: contesta si le hablan aunque el micrófono entienda mal su nombre, sigue la charla después de hablar, opina cuando el DM le pregunta al grupo y, con el micrófono prendido, hace algo por su cuenta si la mesa se queda callada. En **Campaña, Iniciativa propia** se elige cuánto: con "Solo si lo llaman" no se mete nunca.

Cuando le preguntan qué hace, describe su acción; cuando le hablan, contesta como el personaje. En la charla, lo que dice va entre comillas y lo que hace, más apagado.

En la mesa, el personaje piensa y habla con Gemini 4 Live, que empieza a contestar en medio segundo y en el plan gratuito no tiene un tope de pedidos por día publicado (sí de 65.000 tokens por minuto). Los modelos livianos, que dan 500 pedidos gratis por día cada uno, solo deciden si le toca hablar cuando no está claro, y contestan ellos si el modelo en vivo falla. Si se acaban, el personaje sigue jugando: contesta cuando le hablan, aunque se mete menos por su cuenta. Los grandes dan 20 pedidos por día cada uno: quedan de respaldo y para crear personajes y leer libros. Los cupos se renuevan a la medianoche de California, y Google puede cambiarlos.

Una regla se aplica directamente si en "Habla" está marcado el DM. Si no, pide confirmación en Campaña.

## Su historia y su voz

Al crear el personaje, la IA le inventa una historia propia y le elige una voz según su género, edad y carácter. A los que ya tenías se las da la primera vez que abrís la campaña. En **Ficha, Editar, Identidad** se cambian: hay 18 voces argentinas (femeninas, masculinas y neutras), se escuchan al tocarlas, y en "Cómo la actúa" escribís el tono, por ejemplo "ronca y lenta".

La voz es la del mismo modelo que piensa la respuesta, y empieza a sonar mientras la va armando. Si no hay señal o Google no contesta, esa frase la dice la voz del celular, que suena más robótica.

## El creador de personajes

Está en la pestaña Ficha y es compatible con quinta edición (reglas de 2014). La persona y la IA editan el mismo personaje, y la app calcula los números.

- **La hoja:** para jugar, en cinco pestañas: General, Tiradas, Conjuros, Rasgos y Equipo. Tocá un número en azul y tira el dado; lleva vida, espacios, usos, descansos y estados.
- **Cuando lo atacan:** decí el total y la app lo compara con su armadura; decí el daño y se lo descuenta. El daño que recibe lo tirás siempre vos.
- **Editar:** raza, clase o varias clases, niveles del 1 al 20, características, trasfondo, equipo y conjuros. Marca lo que falta decidir y no deja elegir lo prohibido en la campaña.
- **Más, Reglas:** buscador de conjuros, objetos, clases y reglas.
- **Más, Libros:** suma razas, clases, subclases, trasfondos, dotes, conjuros y objetos de un PDF tuyo (hasta 50 MB y 1000 páginas) o de un texto que pegues. Lo lee Gemini por partes: revisá lo que trajo antes de jugar.

Trae solo el contenido de las reglas libres (SRD 5.1): 9 razas, 12 clases con una subclase cada una, 319 conjuros, 458 objetos, un trasfondo más el personalizado y una dote. Lo demás de los manuales tiene derechos de autor: se suma cargando tus libros. No trae monstruos.

Esta obra incluye materiales extraídos del Documento de referencia del sistema 5.1 (“SRD 5.1”) de Wizards of the Coast LLC, que está disponible en https://dnd.wizards.com/es/resources/systems-reference-document. El SRD 5.1 tiene la licencia Creative Commons Atribución/Reconocimiento 4.0 Licencia Pública Internacional, que está disponible en https://creativecommons.org/licenses/by/4.0/legalcode.es.

## Límites

- Necesita internet. Si se agota el cupo gratuito de un modelo, pasa a otro; si se agotan todos, avisa.
- El texto de la mesa y lo que dice el personaje van a Gemini, y en el plan gratuito Google puede usarlo para mejorar sus productos. El audio lo transcribe el servicio de voz de Google. Avisale a la mesa.
- No distingue las voces solo: marcá quién habla, o dejá "Cualquiera".
- La escucha continua necesita Android 13 o más nuevo, con la app abierta y la pantalla prendida.
- De Nivel20 solo se lee: la app no cambia nada en tu cuenta. Una ficha importada se muestra tal cual, hasta que la pases al creador.
- Las campañas y los libros se guardan en el celular: si desinstalás la app, se borran.

## Dónde tocar

- Comandos de voz: `src/cerebro/comandos.js`
- Forma de jugar e iniciativa: `src/cerebro/jugador.js`
- Voces y cómo se actúan: `src/cerebro/voces.js`; la conexión: `src/cerebro/locutor.js`; el parlante de Android: `modules/parlante`
- Cálculo del personaje: `src/cerebro/hoja.js`; lo que hace cada rasgo en números: `src/cerebro/mecanicas.js`
- Textos de las reglas: `src/datos`, generados del PDF oficial con `herramientas/reglas.py`
- Lectura de libros: `src/cerebro/libros.js`
- Modelos de IA: `src/cerebro/gemini.js`
- Pruebas: `npm test`
- Partidas simuladas, con voces y medidas: `npm run simular` ([guía](pruebas/simulador/LEEME.md))
