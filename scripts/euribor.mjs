// Ruta: scripts/euribor.mjs
// Descarga el Euríbor a 12 meses (media mensual) del Banco Central Europeo y lo guarda en
// src/data/euribor.json para la calculadora de hipoteca. Si la API falla, se conserva el último
// dato guardado y el build sigue.
import { readFile, writeFile } from 'node:fs/promises';

const API =
  'https://data-api.ecb.europa.eu/service/data/FM/M.U2.EUR.RT.MM.EURIBOR1YD_.HSTA?lastNObservations=13&format=csvdata';
const DESTINO = new URL('../src/data/euribor.json', import.meta.url);
// Tipo medio de las hipotecas nuevas para comprar vivienda en España (BCE, datos del Banco de España).
// Es el tipo por defecto de «¿Cuánto puedo pagar?»: el Euríbor solo no es lo que cobra un banco.
const API_HIPOTECAS =
  'https://data-api.ecb.europa.eu/service/data/MIR/M.ES.B.A2C.A.R.A.2250.EUR.N?lastNObservations=1&format=csvdata';

async function hipotecasNuevas() {
  const res = await fetch(API_HIPOTECAS, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const [cab, fila] = (await res.text()).trim().split(/\r?\n/).map((l) => l.split(','));
  const mes = fila?.[cab.indexOf('TIME_PERIOD')];
  const valor = Number(fila?.[cab.indexOf('OBS_VALUE')]);
  if (!/^\d{4}-\d{2}$/.test(mes ?? '') || !Number.isFinite(valor)) throw new Error('Respuesta sin datos');
  return {
    valor,
    mes,
    fuente: 'Banco Central Europeo · Tipo de interés de los préstamos nuevos para compra de vivienda en España',
    url: 'https://data.ecb.europa.eu/data/datasets/MIR/MIR.M.ES.B.A2C.A.R.A.2250.EUR.N',
  };
}

async function descargar() {
  const res = await fetch(API, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const lineas = (await res.text()).trim().split(/\r?\n/);
  const cab = lineas.shift().split(',');
  const iPeriodo = cab.indexOf('TIME_PERIOD');
  const iValor = cab.indexOf('OBS_VALUE');
  const serie = lineas
    .map((l) => l.split(','))
    .map((c) => ({ mes: c[iPeriodo], valor: Number(c[iValor]) }))
    .filter((d) => /^\d{4}-\d{2}$/.test(d.mes) && Number.isFinite(d.valor))
    .sort((a, b) => a.mes.localeCompare(b.mes));
  if (serie.length === 0) throw new Error('Respuesta sin datos');
  return serie;
}

const previoJson = JSON.parse((await readFile(DESTINO, 'utf8').catch(() => 'null')) ?? 'null');
let hipotecas = previoJson?.hipotecasNuevas ?? null;
try {
  hipotecas = await hipotecasNuevas();
  console.log(`Hipotecas nuevas ${hipotecas.mes}: ${hipotecas.valor} %`);
} catch (err) {
  console.warn(`No se pudo descargar el tipo de las hipotecas nuevas (${err.message}); se usa el último guardado.`);
}

try {
  const serie = await descargar();
  const ultimo = serie.at(-1);
  const datos = {
    valor: Math.round(ultimo.valor * 1000) / 1000,
    mes: ultimo.mes,
    serie: serie.map((d) => ({ mes: d.mes, valor: Math.round(d.valor * 1000) / 1000 })),
    fuente: 'Banco Central Europeo · Euríbor a 1 año, media mensual',
    url: 'https://data.ecb.europa.eu/data/datasets/FM/FM.M.U2.EUR.RT.MM.EURIBOR1YD_.HSTA',
    descargado: new Date().toISOString(),
    hipotecasNuevas: hipotecas,
  };
  await writeFile(DESTINO, JSON.stringify(datos, null, 1) + '\n');
  console.log(`Euríbor ${datos.mes}: ${datos.valor} %`);
} catch (err) {
  const previo = await readFile(DESTINO, 'utf8').catch(() => null);
  if (!previo) {
    console.error(`No se pudo descargar el Euríbor y no hay copia guardada: ${err.message}`);
    process.exit(1);
  }
  console.warn(`No se pudo descargar el Euríbor (${err.message}); se usa el último guardado.`);
  if (hipotecas && !previoJson.hipotecasNuevas) await writeFile(DESTINO, JSON.stringify({ ...previoJson, hipotecasNuevas: hipotecas }, null, 1) + '\n');
}
