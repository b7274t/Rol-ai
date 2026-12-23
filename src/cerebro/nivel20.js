// Lee la ficha desde el PDF público de Nivel20. Solo lectura: nunca escribe en la cuenta.

/** Dirección limpia de la página del personaje, a partir de lo que se haya pegado. */
export function urlPersonaje(enlace) {
  let u;
  try { const t = (String(enlace).match(/(https?:\/\/)?(www\.)?nivel20\.com\S*/) ?? [''])[0]; u = new URL(/^http/.test(t) ? t : `https://${t}`); } catch { throw new Error('Pegá el enlace completo del personaje en Nivel20.'); }
  // Hay tres formas: /games/dnd-5/characters/1-x, /campaigns/2-y/characters/1-x y /games/dnd-5/campaigns/2-y/characters/1-x
  const m = u.pathname.match(/^((?:\/[^/]+){0,6}?\/characters\/\d[^/.]*)/);
  if (!/^(www\.)?nivel20\.com$/.test(u.hostname) || !m) {
    throw new Error('Ese enlace no es de un personaje. Abrí tu personaje en Nivel20 y copiá la dirección: tiene que contener /characters/.');
  }
  return `https://nivel20.com${m[1]}`;
}

export const urlPdf = (enlace) => `${urlPersonaje(enlace)}/print.pdf`;

/** Devuelve el PDF en base64. */
export async function bajarPdf(enlace, traer = (...a) => fetch(...a)) {
  const r = await traer(urlPdf(enlace));
  const datos = new Uint8Array(await r.arrayBuffer());
  if (!r.ok || String.fromCharCode(...datos.subarray(0, 4)) !== '%PDF') {
    throw new Error(`Nivel20 no entregó el PDF (${r.status}). Si el personaje es privado, bajá el PDF desde Nivel20 y usá "Elegir PDF".`);
  }
  if (datos.length > 12e6) throw new Error('El PDF es demasiado grande.');
  let binario = '';
  for (let i = 0; i < datos.length; i += 8192) binario += String.fromCharCode(...datos.subarray(i, i + 8192));
  return btoa(binario);
}
