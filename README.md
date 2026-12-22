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
3. **Ficha:** traé el personaje de Nivel20 o dejá que se cree solo.
4. **Mesa:** tocá "Escuchar la mesa".

| Decís | Qué hace |
|---|---|
| "Vas vos, Kaelen" / "Kaelen, ¿qué hacés?" / "te toca, Kaelen" | Juega ya |
| "Kaelen, silencio" | Queda en pausa |
| "Kaelen, podés hablar" | Vuelve |
| "En esta mesa no hay artífices" | Lo toma como regla |

Una regla se aplica directamente si en "Habla" está marcado el DM. Si no, pide confirmación en Campaña.

## Límites

- Necesita internet. Si se agota el cupo gratuito de un modelo, pasa a otro; si se agotan todos, avisa.
- El texto de la mesa va a Gemini, y en el plan gratuito Google puede usarlo para mejorar sus productos. El audio lo transcribe el servicio de voz de Google. Avisale a la mesa.
- No distingue las voces solo: marcá quién habla, o dejá "Cualquiera".
- La escucha continua necesita Android 13 o más nuevo, con la app abierta y la pantalla prendida.
- Nivel20 es de solo lectura. La ficha que manda es la de la app.
- Las campañas se guardan en el celular: si desinstalás la app, se borran.

## Dónde tocar

- Comandos de voz: `src/cerebro/comandos.js`
- Forma de jugar e iniciativa: `src/cerebro/jugador.js`
- Modelos de IA: `src/cerebro/gemini.js`
- Pruebas: `npm test`
