import { calcular, formatoMoneda, type Cotizacion, type TipoEquipo } from './modelo'
import { montoEnLetras } from './letras'

export const SITIO_WEB = 'obras.ascensoresdelsur.com.ar'

// La redacción de cada formato, como en los Word de ADS (ADS-8663 electromecánico,
// ADS-8659 hidráulico, ADS-8649 monta vehículos, ADS-8625 monta platos, ADS-8662 adicional).
type Redaccion = {
  apertura: string
  tituloFicha: string | null
  precio: 'basico' | 'asciende' | 'simple'
  pago: string
  condiciones: boolean
  cierre: string
}
const CARTA = 'Tenemos el agrado de dirigirnos a Uds. para someter a vuestra consideración el siguiente presupuesto.'
const PROPUESTA = 'Nos dirigimos a Ud. a los efectos de ofrecerle nuestra propuesta según las siguientes características:'
const CIERRE_CARTA = 'Sin otro particular y quedando desde ya a vuestras gratas órdenes, aprovechamos la oportunidad para saludarlos muy cordialmente.'
const CIERRE_PROPUESTA = 'Sin otro particular y a la espera de una respuesta favorable, aprovechamos la oportunidad de saludarlos muy cordialmente.'
const REDACCION: Record<TipoEquipo, Redaccion> = {
  electromecanico: { apertura: CARTA, tituloFicha: 'Características técnicas', precio: 'basico', pago: 'Condiciones de pago', condiciones: true, cierre: CIERRE_CARTA },
  monta_vehiculos: { apertura: CARTA, tituloFicha: 'Características técnicas', precio: 'basico', pago: 'Condiciones de pago', condiciones: true, cierre: CIERRE_CARTA },
  hidraulico: { apertura: PROPUESTA, tituloFicha: null, precio: 'asciende', pago: 'Forma de pago', condiciones: true, cierre: CIERRE_PROPUESTA },
  monta_platos: { apertura: PROPUESTA, tituloFicha: null, precio: 'asciende', pago: 'Forma de pago', condiciones: true, cierre: CIERRE_PROPUESTA },
  monta_cargas: { apertura: PROPUESTA, tituloFicha: null, precio: 'asciende', pago: 'Forma de pago', condiciones: true, cierre: CIERRE_PROPUESTA },
  adicional: { apertura: 'Nos dirigimos a ustedes a los efectos de informarles el siguiente presupuesto:', tituloFicha: null, precio: 'simple', pago: 'Forma de pago', condiciones: false, cierre: CIERRE_CARTA },
}

/** Las secciones «Nota…» van como párrafo suelto, sin título (las aclaraciones con asteriscos). */
export const esNota = (titulo: string) => /^nota\b/i.test(titulo.trim())

// El documento para el cliente, como lista de bloques. Lo usan el Word y el PDF,
// así los dos salen iguales. Sigue la estructura de los presupuestos de ADS.

export type Bloque =
  | { t: 'titulo'; texto: string }
  | { t: 'parrafo'; texto: string; negrita?: boolean }
  | { t: 'ficha'; filas: [string, string][] }
  | { t: 'dato'; etiqueta: string; valor: string }
  | { t: 'precio'; texto: string; monto: string }
  | { t: 'web'; texto: string; sitio: string }
  | { t: 'salto' }

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

export function fechaCarta(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return y && m && d ? `${d} de ${MESES[m - 1]} de ${y}` : iso
}


/** Separa un texto en párrafos (las líneas en blanco de los Word originales). */
function parrafos(texto: string): string[] {
  return texto
    .split(/\n\s*\n|\n(?=\t|\s{2,}|[a-z]\)\s)/)
    .map((p) => p.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
}

export function armarDocumento(c: Cotizacion, info: { numero: string; cliente: string; iva: string }) {
  const r = calcular(c)
  const red = REDACCION[c.tipo] ?? REDACCION.electromecanico
  const moneda = c.moneda ?? 'USD'
  const plata = (v: number) => formatoMoneda(v, moneda)
  const enLetras = (v: number) => (moneda === 'ARS' ? `Pesos: ${montoEnLetras(v)}` : `Dólares Estadounidenses: ${montoEnLetras(v)}`)
  const b: Bloque[] = []
  b.push({ t: 'parrafo', texto: 'De nuestra mayor consideración:' })
  b.push({ t: 'parrafo', texto: red.apertura })

  const ficha = c.ficha.filter((f) => f.campo.trim() && f.valor.trim())
  if (ficha.length) {
    if (red.tituloFicha) b.push({ t: 'titulo', texto: red.tituloFicha })
    b.push({ t: 'ficha', filas: ficha.map((f) => [f.campo, f.valor]) })
  }

  for (const s of c.secciones.filter((s) => s.grupo === 'tecnica' && s.incluir && s.texto.trim())) {
    if (!esNota(s.titulo)) b.push({ t: 'titulo', texto: s.titulo })
    for (const p of parrafos(s.texto)) b.push({ t: 'parrafo', texto: p })
  }

  const porEquipo = r.cantidad > 1 ? ' por equipo' : ''
  if (red.precio === 'simple') {
    // El adicional es un precio único: no se habla de equipos.
    b.push({ t: 'titulo', texto: 'Precio' })
    b.push({ t: 'precio', texto: `Precio: ${plata(r.total)}.- + Impuestos (${enLetras(r.total)}).-`, monto: `${plata(r.total)} + impuestos` })
  } else {
    b.push({ t: 'titulo', texto: red.precio === 'basico' ? 'Precio básico' : 'Precio' })
    b.push({
      t: 'precio',
      texto:
        red.precio === 'basico'
          ? `ASCENSORES DEL SUR suministrará e instalará ${r.cantidad > 1 ? `los ${r.cantidad} equipos definidos` : 'el equipo definido'} en las Especificaciones Generales detalladas anteriormente por el precio básico de ${plata(r.unitario)}.-${porEquipo} + Impuestos (${enLetras(r.unitario)}).-`
          : `El total de este presupuesto asciende a la suma de ${plata(r.unitario)}.-${porEquipo} + Impuestos (${enLetras(r.unitario)}).-`,
      monto: `${plata(r.unitario)}${porEquipo} + impuestos`,
    })
  }
  if (r.cantidad > 1 && red.precio !== 'simple') b.push({ t: 'parrafo', texto: `Total por ${r.cantidad} equipos: ${plata(r.total)}.- + Impuestos (${enLetras(r.total)}).-`, negrita: true })
  if (red.precio !== 'simple') {
    b.push({ t: 'parrafo', texto: `El precio indicado en el presente presupuesto NO incluye IVA (${info.iva}) ni la correspondiente percepción por Ingresos Brutos.` })
    if (moneda === 'USD') b.push({ t: 'parrafo', texto: 'El monto indicado con anterioridad se tomará en pesos al cambio del día en que se efectúa el pago. Cotización Dólar Tipo Vendedor Banco de la Nación Argentina.' })
  }

  const alternativas = c.alternativas.filter((a) => a.concepto.trim())
  if (alternativas.length) {
    b.push({ t: 'titulo', texto: alternativas.length > 1 ? 'Precios opcionales' : 'Precio opcional' })
    for (const a of alternativas) b.push({ t: 'dato', etiqueta: a.concepto, valor: a.monto ? `${plata(a.monto)}.- + Impuestos` : '' })
  }

  b.push({ t: 'dato', etiqueta: red.pago, valor: c.condiciones.pago })
  if (red.condiciones) {
    b.push({ t: 'dato', etiqueta: 'Plazos de entrega', valor: c.condiciones.plazo })
    b.push({ t: 'dato', etiqueta: 'Validez de la oferta', valor: c.condiciones.validez })
  }
  b.push({ t: 'parrafo', texto: '' })
  b.push({ t: 'parrafo', texto: red.cierre })
  b.push({ t: 'web', texto: 'Conocé las obras que realizamos en ', sitio: SITIO_WEB })

  const generales = red.condiciones ? c.secciones.filter((s) => s.grupo === 'condiciones' && s.incluir && s.texto.trim()) : []
  if (generales.length) {
    b.push({ t: 'salto' })
    for (const s of generales) {
      b.push({ t: 'titulo', texto: s.titulo })
      for (const p of parrafos(s.texto)) b.push({ t: 'parrafo', texto: p })
    }
  }

  return {
    numero: info.numero,
    lugarFecha: `${c.encabezado.lugar || 'Lanús'}, ${fechaCarta(c.encabezado.fecha)}`,
    cliente: info.cliente,
    atencion: c.encabezado.atencion,
    referencia: c.encabezado.referencia,
    bloques: b,
  }
}
export type DocumentoCotizacion = ReturnType<typeof armarDocumento>
