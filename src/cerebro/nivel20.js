// Lee la ficha desde el PDF público de Nivel20. Solo lectura: nunca escribe en la cuenta.
export function urlPdf(enlace) {
  let u;
  try { u = new URL(String(enlace).trim()); } catch { throw new Error('Pegá el enlace completo del personaje en Nivel20.'); }
  const m = u.pathname.match(/^\/games\/([\w-]+)\/characters\/([\w-]+)/);
  if (u.protocol !== 'https:' || !['nivel20.com', 'www.nivel20.com'].includes(u.hostname) || !m) {
    throw new Error('El enlace tiene que ser de un personaje de nivel20.com (…/characters/…).');
  }
  return `https://nivel20.com/games/${m[1]}/characters/${m[2]}/print.pdf`;
}

/** Devuelve el PDF en base64. */
export async function bajarPdf(enlace, traer = (...a) => fetch(...a)) {
  const r = await traer(urlPdf(enlace));
  const datos = new Uint8Array(await r.arrayBuffer());
  if (!r.ok || String.fromCharCode(...datos.subarray(0, 4)) !== '%PDF') {
    throw new Error('Nivel20 no devolvió el PDF. Revisá que el personaje sea público.');
  }
  if (datos.length > 12e6) throw new Error('El PDF es demasiado grande.');
  let binario = '';
  for (let i = 0; i < datos.length; i += 8192) binario += String.fromCharCode(...datos.subarray(i, i + 8192));
  return btoa(binario);
}
