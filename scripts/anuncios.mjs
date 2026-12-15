// Ruta: scripts/anuncios.mjs
// Descarga el precio medio que piden hoy los anuncios (€/m²) del índice inmobiliario público de
// Fotocasa para cada municipio de la web (las páginas de provincia no dan la serie), y lo guarda en src/data/anuncios.json.
// Los datos oficiales de alquiler (SERPAVI) son de contratos declarados en 2024, muchos firmados
// años antes: sin este dato, el buscador decía que con 700 € «tienes opciones» en Valencia.
// Uso: node scripts/anuncios.mjs   (una petición por segundo; se ejecuta a mano cada mes)
import { readFile, writeFile } from 'node:fs/promises';

// 15-dic-2026: el aviso legal de Fotocasa prohíbe reutilizar su contenido sin autorización por escrito.
// No se ejecuta hasta tenerla (entonces, FOTOCASA_AUTORIZADO=1 node scripts/anuncios.mjs).
if (process.env.FOTOCASA_AUTORIZADO !== '1') {
  console.error('Sin autorización de Fotocasa: no se descargan sus precios.');
  process.exit(1);
}

const portales = JSON.parse(await readFile(new URL('../src/data/portales.json', import.meta.url), 'utf8'));
const DESTINO = new URL('../src/data/anuncios.json', import.meta.url);
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function extrae(html, ine) {
  const m = html.match(/<script type="application\/json" id="__initial_props__">([\s\S]*?)<\/script>/);
  if (!m) return null;
  const mun = JSON.parse(m[1]).municipality;
  // Comprueba que la página es del municipio que buscamos (Fotocasa quita el 0 inicial del código INE)
  if (!mun || String(mun.id).padStart(5, '0') !== ine || !mun.priceEvolution) return null;
  const ultimo = (serie) => {
    const s = (serie ?? []).filter((x) => Number.isFinite(x.meanPriceSqm) && x.meanPriceSqm > 0);
    if (!s.length) return null;
    const u = s.at(-1);
    const mes = `${u.period.slice(0, 4)}-${u.period.slice(4, 6)}`;
    const haceUnAnio = s.find((x) => x.period === `${Number(u.period.slice(0, 4)) - 1}${u.period.slice(4)}`);
    return { mes, m2: Math.round(u.meanPriceSqm * 100) / 100, m2Anterior: haceUnAnio ? Math.round(haceUnAnio.meanPriceSqm * 100) / 100 : null };
  };
  return { nombre: mun.name, slug: mun.slug, alquiler: ultimo(mun.priceEvolution.rent), compra: ultimo(mun.priceEvolution.sale) };
}

async function pagina(slug) {
  const url = `https://www.fotocasa.es/es/indice-precio-vivienda/${slug}/todas-las-zonas`;
  for (let intento = 0; intento < 2; intento++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'es-ES' }, signal: AbortSignal.timeout(30_000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      if (intento) console.warn(`  ${slug}: ${e.message}`);
      await espera(3000);
    }
  }
  return null;
}

/** El índice usa a veces «<slug>-capital» (Valencia, Madrid, Cáceres…). */
async function uno(ine, slug) {
  for (const s of [slug, `${slug}-capital`]) {
    const html = await pagina(s);
    const d = html && extrae(html, ine);
    if (d) return d;
    await espera(500);
  }
  return null;
}

const salida = {
  _nota: 'Precio medio que piden los anuncios (no es lo que se firma). Índice inmobiliario de Fotocasa, copiado de sus páginas públicas con scripts/anuncios.mjs.',
  fuente: 'Fotocasa · Índice inmobiliario',
  url: 'https://www.fotocasa.es/es/indice-precio-vivienda/espana/todas-las-zonas',
  descargado: new Date().toISOString().slice(0, 10),
  mes: null,
  municipios: {},
};
const meses = new Map();
const faltan = [];
for (const [ine, slug] of Object.entries(portales.fotocasa.municipios)) {
  const d = await uno(ine, slug);
  if (d?.alquiler || d?.compra) {
    salida.municipios[ine] = d;
    for (const x of [d.alquiler, d.compra]) if (x) meses.set(x.mes, (meses.get(x.mes) ?? 0) + 1);
  } else faltan.push(slug);
  await espera(700);
}
if (faltan.length) console.log(`Sin datos: ${faltan.join(', ')}`);
salida.mes = [...meses].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
console.log(`${Object.keys(salida.municipios).length} municipios (mes más común: ${salida.mes})`);
await writeFile(DESTINO, JSON.stringify(salida, null, 1) + '\n');
