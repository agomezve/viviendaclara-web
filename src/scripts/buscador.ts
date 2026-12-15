// Ruta: src/scripts/buscador.ts
// Buscador de la portada: con el presupuesto, calcula para qué da en el lugar elegido
// y abre la búsqueda con filtros en Idealista y Fotocasa.
import { euros, miles, decimal1, urlIdealista, urlFotocasa, type Operacion, type FiltrosPortal } from '../lib/calculos';
import { conectaLugar, leeDatos, numero, type OpcionLugar } from './lugar';
import type { EntradaBuscador, EntradaProvincia } from '../lib/datos';

type Lugar = (EntradaBuscador & { tipo: 'm' }) | (EntradaProvincia & { tipo: 'p' });

const raiz = document.querySelector<HTMLElement>('[data-buscador]');
if (raiz) iniciar(raiz);

function iniciar(raiz: HTMLElement) {
  const { municipios, provincias, superficie, mesAnuncios } = leeDatos<{
    municipios: EntradaBuscador[];
    provincias: EntradaProvincia[];
    superficie: number;
    mesAnuncios: string;
  }>('datos-buscador');

  const lugares = new Map<string, Lugar>();
  const opciones: OpcionLugar[] = [];
  for (const m of municipios) {
    lugares.set(`m:${m.s}`, { ...m, tipo: 'm' });
    opciones.push({ clave: `m:${m.s}`, nombre: m.n, detalle: m.p });
  }
  for (const p of provincias) {
    lugares.set(`p:${p.pc}`, { ...p, tipo: 'p' });
    opciones.push({ clave: `p:${p.pc}`, nombre: `Provincia de ${p.n}`, detalle: 'Toda la provincia' });
  }

  const $ = <T extends Element>(sel: string) => raiz.querySelector<T>(sel)!;
  const form = $<HTMLFormElement>('form');
  const inputLugar = $<HTMLInputElement>('[data-lugar]');
  const inputMax = $<HTMLInputElement>('[name="max"]');
  const sufijo = $<HTMLElement>('[data-sufijo]');
  const selDorm = $<HTMLSelectElement>('[name="dormitorios"]');
  const bloqueVivienda = raiz.querySelectorAll<HTMLElement>('[data-solo-vivienda]');
  const resultado = $<HTMLElement>('[data-resultado]');
  const aviso = $<HTMLElement>('[data-aviso]');

  let lugar: Lugar | null = null;

  const fijaLugar = conectaLugar(inputLugar, $<HTMLUListElement>('[data-sugerencias]'), opciones, (o) => {
    lugar = o ? lugares.get(o.clave) ?? null : null;
    actualiza();
  });

  const operacion = (): Operacion =>
    (form.querySelector<HTMLInputElement>('[name="operacion"]:checked')?.value as Operacion) ?? 'alquiler';

  function filtros(): FiltrosPortal {
    const max = numero(inputMax);
    const fd = new FormData(form);
    return {
      operacion: operacion(),
      max: Number.isFinite(max) && max > 0 ? max : undefined,
      dormitorios: Number(selDorm.value) || 0,
      ascensor: fd.has('ascensor'),
      garaje: fd.has('garaje'),
      terraza: fd.has('terraza'),
    };
  }

  function actualiza() {
    const op = operacion();
    sufijo.textContent = op === 'compra' ? '€' : '€/mes';
    inputMax.placeholder = op === 'compra' ? 'Ej.: 200000' : op === 'habitacion' ? 'Ej.: 400' : 'Ej.: 900';
    for (const el of bloqueVivienda) el.hidden = op === 'habitacion';
    guardaEnUrl();

    if (!lugar) {
      resultado.hidden = true;
      aviso.hidden = false;
      return;
    }
    aviso.hidden = true;
    resultado.hidden = false;
    pintaResultado(lugar, filtros());
  }

  function pintaResultado(l: Lugar, f: FiltrosPortal) {
    const nombre = l.tipo === 'm' ? l.n : `la provincia de ${l.n}`;
    const titulo = $<HTMLElement>('[data-r-titulo]');
    const cifra = $<HTMLElement>('[data-r-cifra]');
    const cifraTexto = $<HTMLElement>('[data-r-cifra-texto]');
    const detalle = $<HTMLElement>('[data-r-detalle]');
    const barra = $<HTMLElement>('[data-r-barra]');
    const fuente = $<HTMLElement>('[data-r-fuente]');
    const max = f.max;
    barra.hidden = true;
    cifra.parentElement!.hidden = false;

    if (f.operacion === 'habitacion') {
      titulo.textContent = `Habitaciones en ${nombre}${max ? ` hasta ${euros(max)} al mes` : ''}`;
      const ref = l.h[0];
      const ccaa = ref && ref[2] === 0;
      if (ref) {
        cifra.textContent = euros(ref[1]);
        cifraTexto.textContent = ccaa
          ? `piden de media los anuncios de habitaciones en la comunidad, según ${ref[0]}`
          : `piden de media los anuncios de habitaciones aquí, según ${ref[0]}`;
      } else cifra.parentElement!.hidden = true;
      const partes: string[] = [];
      if (l.h.length > 1) partes.push(`Según ${l.h[1][0]}, ${euros(l.h[1][1])} al mes.`);
      if (ccaa) partes.push(`No hay cifra propia para ${nombre}: es la media de toda la comunidad autónoma.`);
      if (max && ref) {
        if (max < ref[1] * 0.8) partes.push('Tu presupuesto está bastante por debajo de la media: busca en barrios más alejados o amplía el tope.');
        else if (max < ref[1]) partes.push('Tu presupuesto está algo por debajo de la media: hay opciones, pero menos.');
        else partes.push('Tu presupuesto llega a la media de los anuncios.');
      }
      if (l.aa2) partes.push(`Un piso entero de ${miles(l.sup ?? superficie)} m² sale por unos ${euros(l.aa2 * (l.sup ?? superficie))} al mes en los anuncios.`);
      else if (l.am) partes.push(`Un piso entero se alquilaba por una mediana de ${euros(l.am)} al mes en los contratos de 2024.`);
      partes.push('Abre las habitaciones disponibles con tu presupuesto en Idealista y Fotocasa.');
      detalle.textContent = partes.join(' ');
      fuente.textContent = ref
        ? `Habitaciones: informes de Fotocasa (julio de 2026) e idealista (2.º trimestre de 2026), con los precios que piden los anuncios.${l.aa2 ? ` Piso entero: índice de Fotocasa (${mesAnuncios}).` : l.am ? ' Piso entero: contratos de 2024 declarados a Hacienda (SERPAVI).' : ''}`
        : 'Alquiler mediano de un piso: contratos de 2024 declarados a Hacienda (SERPAVI, Ministerio de Vivienda).';
    } else if (f.operacion === 'alquiler') {
      titulo.textContent = `Alquilar en ${nombre}${max ? ` con ${euros(max)} al mes` : ''}`;
      const sup = l.sup ?? superficie;
      const contratos = l.am
        ? `En los contratos de 2024 declarados a Hacienda la mediana era de ${euros(l.am)} al mes (${decimal1(l.am2)} €/m²)${l.sup ? ` por ${miles(l.sup)} m²` : ''}.`
        : '';
      if (l.aa2) {
        // Lo que piden hoy los anuncios: es lo que te vas a encontrar al buscar.
        if (max) {
          cifra.textContent = `${miles(max / l.aa2)} m²`;
          cifraTexto.textContent = `es lo que te da tu presupuesto al precio que piden hoy los anuncios (${decimal1(l.aa2)} €/m² al mes)`;
        } else {
          cifra.textContent = euros(l.aa2 * sup);
          cifraTexto.textContent = `al mes piden de media los anuncios por un piso de ${miles(sup)} m²`;
        }
        const partes = [`Hoy los anuncios piden ${decimal1(l.aa2)} €/m² al mes: un piso de ${miles(sup)} m² sale por unos ${euros(l.aa2 * sup)}.`];
        if (max) partes.push(tamanoQueLlega(max / l.aa2));
        if (contratos) partes.push(`${contratos} Son más baratos porque muchos contratos tienen años: no es lo que vas a encontrar al buscar.`);
        detalle.textContent = partes.join(' ');
        fuente.textContent = `Anuncios: índice inmobiliario de Fotocasa (${mesAnuncios}).${l.am ? ' Contratos: SERPAVI 2024, Ministerio de Vivienda.' : ''}`;
      } else {
        // Sin precio de anuncios (provincias y pocos municipios): solo hay contratos de 2024, y se dice.
        if (max && l.am2) {
          cifra.textContent = `${miles(max / l.am2)} m²`;
          cifraTexto.textContent = 'es lo que daría tu presupuesto al precio mediano de los contratos de 2024; con los anuncios de hoy serán bastantes menos';
        } else {
          cifra.textContent = euros(l.am);
          cifraTexto.textContent = 'era el alquiler mediano de los contratos de 2024';
        }
        const partes = contratos ? [contratos] : [];
        if (max && l.a25 && l.a75 && l.am) {
          barra.hidden = false;
          pintaBarra(barra, max, l.a25, l.am, l.a75);
          if (max < l.a25) partes.push('Tu presupuesto no llega ni a lo que pagaba el 25 % más barato en 2024: hoy te costará mucho encontrar piso a ese precio.');
          else if (max < l.am) partes.push('Tu presupuesto está por debajo de la mediana de 2024: con los precios de hoy, la oferta será muy escasa.');
          else if (max < l.a75) partes.push('Tu presupuesto supera la mediana de 2024, pero los anuncios de hoy suelen pedir bastante más: compara en los portales antes de decidir.');
          else partes.push('Tu presupuesto supera lo que pagaban 3 de cada 4 inquilinos en 2024. Aun así, mira los anuncios: los precios han subido desde entonces.');
        }
        partes.push('Son contratos de 2024: los alquileres han subido desde entonces.');
        detalle.textContent = partes.join(' ');
        fuente.textContent = 'Contratos de alquiler de 2024 declarados a Hacienda (SERPAVI, Ministerio de Vivienda). Los anuncios de hoy suelen estar bastante por encima.';
      }
    } else {
      titulo.textContent = `Comprar en ${nombre}${max ? ` con ${euros(max)}` : ''}`;
      const m2 = l.ac2 ?? l.cm2;
      if (max && m2) {
        cifra.textContent = `${miles(max / m2)} m²`;
        cifraTexto.textContent = l.ac2
          ? `es lo que te da tu presupuesto al precio que piden hoy los anuncios (${euros(l.ac2)}/m²)`
          : 'es lo que te da tu presupuesto al valor tasado medio';
      } else {
        cifra.textContent = euros(m2 ? m2 * superficie : null);
        cifraTexto.textContent = l.ac2 ? `piden de media los anuncios por un piso de ${superficie} m²` : `se tasa de media un piso de ${superficie} m²`;
      }
      const partes: string[] = [];
      if (l.ac2) partes.push(`Los anuncios piden ${euros(l.ac2)} por m²: un piso de ${superficie} m² sale por unos ${euros(l.ac2 * superficie)}.`);
      if (l.cm2) {
        partes.push(`Los bancos lo tasan de media a ${euros(l.cm2)} por m².`);
        if (l.ac2 && l.ac2 > l.cm2 * 1.05)
          partes.push('Como la hipoteca se calcula sobre el menor de los dos (precio o tasación), si pagas el precio del anuncio tendrás que poner más ahorros de tu bolsillo.');
      }
      partes.push('Al presupuesto réstale los impuestos y gastos de la compra (alrededor del 10 % en segunda mano).');
      detalle.textContent = partes.join(' ');
      fuente.textContent = `${l.ac2 ? `Anuncios: índice inmobiliario de Fotocasa (${mesAnuncios}). ` : ''}Tasación: valor tasado medio de la vivienda libre del 2.º trimestre de 2026 (Ministerio de Vivienda).`;
    }

    // Enlaces a los portales
    const aId = $<HTMLAnchorElement>('[data-r-idealista]');
    const aFc = $<HTMLAnchorElement>('[data-r-fotocasa]');
    aId.href = urlIdealista(l.id, f);
    const fc = l.fc ? urlFotocasa(l.fc, f) : null;
    aFc.hidden = !fc;
    if (fc) aFc.href = fc;
    $<HTMLElement>('[data-r-extras]').hidden = f.operacion === 'habitacion' || !(f.ascensor || f.garaje || f.terraza);

    const ficha = $<HTMLAnchorElement>('[data-r-ficha]');
    ficha.href = l.tipo === 'm' ? `/vivienda/${l.s}` : `/provincia/${l.s}`;
    ficha.textContent = l.tipo === 'm' ? `Todos los datos de ${l.n}` : `Todos los datos de la provincia de ${l.n}`;
  }

  /** Qué tipo de piso cabe en esos metros. */
  function tamanoQueLlega(m2: number) {
    if (m2 < 30) return 'Con ese presupuesto no llega para un piso entero normal: mira habitaciones o municipios de alrededor.';
    if (m2 < 50) return 'Te llega para un estudio o un piso pequeño de 1 dormitorio.';
    if (m2 < 70) return 'Te llega para un piso de 1 o 2 dormitorios.';
    if (m2 < 95) return 'Te llega para un piso de 2 o 3 dormitorios de tamaño medio.';
    return 'Te llega para un piso amplio, de 3 dormitorios o más.';
  }

  /** Barra con el 25 %, la mediana y el 75 % de los alquileres y tu presupuesto encima. */
  function pintaBarra(barra: HTMLElement, max: number, p25: number, p50: number, p75: number) {
    const min = Math.min(p25 * 0.6, max);
    const top = Math.max(p75 * 1.4, max);
    const pos = (v: number) => `${(((v - min) / (top - min)) * 100).toFixed(1)}%`;
    barra.querySelector<HTMLElement>('[data-b-rango]')!.style.left = pos(p25);
    barra.querySelector<HTMLElement>('[data-b-rango]')!.style.right = `calc(100% - ${pos(p75)})`;
    barra.querySelector<HTMLElement>('[data-b-mediana]')!.style.left = pos(p50);
    barra.querySelector<HTMLElement>('[data-b-tu]')!.style.left = pos(max);
    barra.querySelector<HTMLElement>('[data-b-p25]')!.textContent = euros(p25);
    barra.querySelector<HTMLElement>('[data-b-p50]')!.textContent = euros(p50);
    barra.querySelector<HTMLElement>('[data-b-p75]')!.textContent = euros(p75);
  }

  function guardaEnUrl() {
    const f = filtros();
    if (!inputLugar.dataset.clave && !f.max) return;
    const p = new URLSearchParams();
    p.set('op', f.operacion);
    if (inputLugar.dataset.clave) p.set('lugar', inputLugar.dataset.clave);
    if (f.max) p.set('max', String(f.max));
    if (f.dormitorios) p.set('dorm', String(f.dormitorios));
    history.replaceState(null, '', `${location.pathname}?${p}`);
  }

  // Valores iniciales desde la URL (los enlaces de las otras herramientas los usan)
  const q = new URLSearchParams(location.search);
  const op = q.get('op');
  if (op) {
    const r = form.querySelector<HTMLInputElement>(`[name="operacion"][value="${CSS.escape(op)}"]`);
    if (r) r.checked = true;
  }
  if (q.get('max')) inputMax.value = q.get('max')!;
  if (q.get('dorm')) selDorm.value = q.get('dorm')!;
  if (q.get('lugar')) fijaLugar(q.get('lugar')!);

  form.addEventListener('input', (e) => {
    if (e.target !== inputLugar) actualiza();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!lugar) {
      inputLugar.focus();
      return;
    }
    actualiza();
    resultado.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  actualiza();
}
