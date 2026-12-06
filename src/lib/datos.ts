// Ruta: src/lib/datos.ts
// Acceso tipado a los datos oficiales (los genera scripts/datos/actualizar_datos.py y scripts/euribor.mjs).
import municipiosJson from '../data/municipios.json';
import provinciasJson from '../data/provincias.json';
import comunidadesJson from '../data/comunidades.json';
import fuentesJson from '../data/fuentes.json';
import euriborJson from '../data/euribor.json';
import portalesJson from '../data/portales.json';
import impuestosJson from '../data/impuestos.json';
import habitacionesJson from '../data/habitaciones.json';
import anunciosJson from '../data/anuncios.json';
import type { ReglaITP } from './calculos';

export interface Alquiler {
  m2: number;
  m2P25: number | null;
  m2P75: number | null;
  mes: number | null;
  mesP25: number | null;
  mesP75: number | null;
  superficie: number | null;
  viviendas: number | null;
}

export interface CompraMunicipio {
  m2: number | null;
  m2Nueva: number | null;
  m2Usada: number | null;
  tasaciones: number | null;
}

export interface Municipio {
  ine: string;
  nombre: string;
  slug: string;
  provincia: string;
  ccaa: string;
  compra: CompraMunicipio;
  alquiler: Alquiler | null;
  rentaHogar: number | null;
  esfuerzoCompraAnios: number | null;
  esfuerzoAlquilerPct: number | null;
}

export interface CompraProvincia {
  m2: number | null;
  variacionAnual: number | null;
  serie: Record<string, number | null>;
}

export interface Provincia {
  codigo: string;
  nombre: string;
  slug: string;
  ccaa: string;
  compra: CompraProvincia;
  alquiler: Alquiler | null;
  municipios: string[];
}

export interface Comunidad {
  codigo: string;
  nombre: string;
  compra: CompraProvincia | null;
  alquiler: Alquiler | null;
}

export const MUNICIPIOS = municipiosJson as Municipio[];
export const PROVINCIAS = provinciasJson as Provincia[];
export const COMUNIDADES = comunidadesJson as Comunidad[];
export const FUENTES = fuentesJson;
export const EURIBOR = euriborJson as { valor: number; mes: string; serie: { mes: string; valor: number }[]; fuente: string; url: string; hipotecasNuevas?: { valor: number; mes: string; fuente: string; url: string } };
/** Tipo medio de las hipotecas nuevas en España (BCE). Si falta, Euríbor + 1 punto como aproximación prudente. */
export const TIPO_HIPOTECAS = EURIBOR.hipotecasNuevas ?? { valor: Math.round((EURIBOR.valor + 1) * 100) / 100, mes: EURIBOR.mes, fuente: EURIBOR.fuente, url: EURIBOR.url };
export const IMPUESTOS = impuestosJson as unknown as {
  revisado: string;
  fuente: { nombre: string; url: string };
  ivaViviendaNueva: number;
  comunidades: Record<
    string,
    { itp?: ReglaITP; ajd?: number; foral?: string; enlaces?: [string, string][]; nuevaSinIva?: string; nuevaEnlace?: string }
  >;
};

const PORTALES = portalesJson as unknown as {
  idealista: { municipios: Record<string, string>; provincias: Record<string, string> };
  fotocasa?: { municipios: Record<string, string>; provincias: Record<string, string> };
};

/** Superficie de referencia para comparar precios de compra (m²). */
export const SUPERFICIE_REFERENCIA = 80;

const porSlug = new Map(MUNICIPIOS.map((m) => [m.slug, m]));
const provPorCodigo = new Map(PROVINCIAS.map((p) => [p.codigo, p]));
const provPorSlug = new Map(PROVINCIAS.map((p) => [p.slug, p]));
const ccaaPorCodigo = new Map(COMUNIDADES.map((c) => [c.codigo, c]));

export const municipio = (slug: string) => porSlug.get(slug);
export const provincia = (codigo: string) => provPorCodigo.get(codigo)!;
export const provinciaPorSlug = (slug: string) => provPorSlug.get(slug);
export const comunidad = (codigo: string) => ccaaPorCodigo.get(codigo)!;

export function municipiosDe(codigoProvincia: string): Municipio[] {
  return MUNICIPIOS.filter((m) => m.provincia === codigoProvincia);
}

/** «2026-T2» → «2.º trimestre de 2026». */
export function trimestreLegible(t: string): string {
  const [a, q] = t.split('-T');
  return `${q}.º trimestre de ${a}`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** «2026-09» → «septiembre de 2026». */
export function mesLegible(m: string): string {
  const [a, mm] = m.split('-');
  return `${MESES[Number(mm) - 1]} de ${a}`;
}

/** Ubicaciones de los portales para un municipio (o su provincia si el portal no lo tiene). */
export function ubicacionesPortales(m: Municipio | undefined, codigoProvincia: string) {
  return {
    idealista: (m && PORTALES.idealista.municipios[m.ine]) || PORTALES.idealista.provincias[codigoProvincia],
    fotocasa: (m && PORTALES.fotocasa?.municipios[m.ine]) || PORTALES.fotocasa?.provincias[codigoProvincia] || null,
  };
}

/** Datos mínimos de cada municipio para los buscadores del navegador. */
// ─── Precios de los anuncios de hoy (índice de Fotocasa) ───────────────────
// Lo que piden los anuncios ahora. Los datos oficiales (SERPAVI, valor tasado) llegan con retraso
// y, en alquiler, recogen contratos antiguos: para saber qué te encontrarás al buscar, mandan los anuncios.

type PrecioAnuncio = { mes: string; m2: number; m2Anterior?: number | null };
export const ANUNCIOS = anunciosJson as unknown as {
  fuente: string;
  url: string;
  descargado: string;
  mes: string;
  municipios: Record<string, { nombre: string; slug: string; alquiler?: PrecioAnuncio | null; compra?: PrecioAnuncio | null }>;
};

export function anuncios(ine: string) {
  return ANUNCIOS.municipios[ine] ?? null;
}

/** «noviembre de 2026» a partir de «2026-11». */
export function mesAnuncios(mes = ANUNCIOS.mes) {
  return mesLegible(mes);
}

export function indiceBuscador() {
  return MUNICIPIOS.map((m) => {
    const u = ubicacionesPortales(m, m.provincia);
    return {
      s: m.slug,
      n: m.nombre,
      p: provincia(m.provincia).nombre,
      pc: m.provincia,
      c: m.ccaa,
      cm2: m.compra.m2,
      am2: m.alquiler?.m2 ?? null,
      am: m.alquiler?.mes ?? null,
      a25: m.alquiler?.mesP25 ?? null,
      a75: m.alquiler?.mesP75 ?? null,
      sup: m.alquiler?.superficie ?? null,
      aa2: anuncios(m.ine)?.alquiler?.m2 ?? null,
      ac2: anuncios(m.ine)?.compra?.m2 ?? null,
      r: m.rentaHogar,
      id: u.idealista,
      fc: u.fotocasa,
      h: precioHabitacion(m.ine, m.ccaa).map((x) => [x.fuente, x.mes, x.ambito === 'municipio' ? 1 : 0] as [string, number, number]),
    };
  });
}

export type EntradaBuscador = ReturnType<typeof indiceBuscador>[number];

/** Provincias para el buscador (cuando el municipio no está en la lista). */
export function indiceProvincias() {
  return PROVINCIAS.map((p) => {
    const u = ubicacionesPortales(undefined, p.codigo);
    return {
      s: p.slug,
      n: p.nombre,
      c: p.ccaa,
      pc: p.codigo,
      cm2: p.compra.m2,
      am2: p.alquiler?.m2 ?? null,
      am: p.alquiler?.mes ?? null,
      a25: p.alquiler?.mesP25 ?? null,
      a75: p.alquiler?.mesP75 ?? null,
      sup: p.alquiler?.superficie ?? null,
      aa2: null as number | null,
      ac2: null as number | null,
      id: u.idealista,
      fc: u.fotocasa,
      h: precioHabitacion(null, p.ccaa).map((x) => [x.fuente, x.mes, 0] as [string, number, number]),
    };
  });
}

export type EntradaProvincia = ReturnType<typeof indiceProvincias>[number];

// ─── Precio de las habitaciones (informes de los portales) ─────────────────

export const HABITACIONES = habitacionesJson as unknown as {
  revisado: string;
  fotocasa: {
    fuente: string;
    estudio: string;
    periodo: string;
    periodoAnterior: string;
    publicado: string;
    url: string;
    pdf: string;
    nota: string;
    espana: { mes: number; anterior: number; variacion: number };
    ccaa: Record<string, { mes: number; anterior: number; variacion: number }>;
    municipios: Record<string, { nombre: string; slug: string; mes: number; anterior: number | null; variacion: number | null }>;
    otros: { nombre: string; provincia: string; mes: number; anterior: number | null; variacion: number | null }[];
    distritos: Record<'madrid' | 'barcelona', { nombre: string; mes: number; anterior: number; variacion: number }[]>;
  };
  idealista: {
    fuente: string;
    periodo: string;
    publicado: string;
    url: string;
    espana: { mes: number; variacion: number };
    municipios: Record<string, { nombre: string; slug: string; mes: number }>;
  };
};

export interface PrecioHabitacion {
  fuente: 'Fotocasa' | 'idealista';
  ambito: 'municipio' | 'comunidad';
  mes: number;
  periodo: string;
  url: string;
}

/** Precio de una habitación según los informes: el del municipio si sale, si no el de la comunidad (solo Fotocasa lo da). */
export function precioHabitacion(ine: string | null, ccaa: string): PrecioHabitacion[] {
  const fc = HABITACIONES.fotocasa;
  const id = HABITACIONES.idealista;
  const r: PrecioHabitacion[] = [];
  const fm = ine ? fc.municipios[ine] : undefined;
  if (fm) r.push({ fuente: 'Fotocasa', ambito: 'municipio', mes: fm.mes, periodo: fc.periodo, url: fc.url });
  const im = ine ? id.municipios[ine] : undefined;
  if (im) r.push({ fuente: 'idealista', ambito: 'municipio', mes: im.mes, periodo: id.periodo, url: id.url });
  if (!r.length && fc.ccaa[ccaa]) r.push({ fuente: 'Fotocasa', ambito: 'comunidad', mes: fc.ccaa[ccaa].mes, periodo: fc.periodo, url: fc.url });
  return r;
}
