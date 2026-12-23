import { ETAPA, ETAPAS_OBRA, HITOS } from '@/lib/dominio'

/**
 * Obras con varios ascensores (pedido de Fabricio, dic 2026): el contrato, el replanteo y los planos son
 * de toda la obra; desde Compras y fabricación cada ascensor avanza por su cuenta (pedido, entrega, montaje).
 * Las etapas comunes se guardan una sola vez, en el equipo 1.
 */
export const ETAPA_SEPARA = ETAPA.compras

export const esComun = (orden: number) => orden < ETAPA_SEPARA

/** En qué equipo se guarda una etapa (o la fecha clave de una etapa) de un ascensor. */
export const equipoDeEtapa = (orden: number, equipo: number) => (esComun(orden) ? 1 : equipo)

export const etapaDeHito = (clave: string) => HITOS.find((h) => h.clave === clave)?.etapa ?? 0

type ConEquipo = { orden: number; equipo: number }

/** Cantidad de ascensores con etapas propias. */
export function cantidadDeEquipos(lista: { equipo: number }[]) {
  return lista.reduce((m, e) => Math.max(m, e.equipo), 1)
}

/** Las 9 etapas tal como las recorre un ascensor: las comunes más las suyas. */
export function vistaEquipo<T extends ConEquipo>(lista: T[], equipo: number): T[] {
  return lista.filter((e) => e.equipo === equipoDeEtapa(e.orden, equipo)).sort((a, b) => a.orden - b.orden)
}

/** Fechas clave de un ascensor: las de las etapas comunes más las suyas. */
export function hitosDeEquipo(filas: { clave: string; fecha: string; equipo: number }[], equipo: number): Record<string, string> {
  return Object.fromEntries(filas.filter((h) => h.equipo === equipoDeEtapa(etapaDeHito(h.clave), equipo)).map((h) => [h.clave, h.fecha]))
}

/** Archivos de una etapa vistos desde un ascensor (los que no tienen ascensor son de toda la obra). */
export function archivoDeEquipo(a: { etapaOrden: number | null; equipo: number | null }, orden: number, equipo: number) {
  return a.etapaOrden === orden && (esComun(orden) || a.equipo == null || a.equipo === equipo)
}

/**
 * Una fila por etapa para toda la obra: completa cuando todos los ascensores la completaron
 * (con la fecha del último), en curso si algún ascensor está en ella. La usan los pagos «al completar una etapa».
 */
export function etapasDeLaObra<T extends ConEquipo & { estado: string; fechaFin: string | null }>(lista: T[]): T[] {
  const porOrden = new Map<number, T[]>()
  for (const e of lista) porOrden.set(e.orden, [...(porOrden.get(e.orden) ?? []), e])
  return [...porOrden.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, filas]) => {
      const completa = filas.every((e) => e.estado === 'completa')
      const estado = completa ? 'completa' : filas.some((e) => e.estado === 'en_curso') ? 'en_curso' : filas.some((e) => e.estado === 'completa') ? 'en_curso' : 'pendiente'
      const fechaFin = completa ? (filas.map((e) => e.fechaFin).filter(Boolean).sort().at(-1) ?? null) : null
      return { ...filas[0], estado, fechaFin }
    })
}

/** Filas de etapas para una obra nueva: las comunes una vez y las de cada ascensor por equipo. */
export function filasNuevas(obraId: string, cantidad: number, actual: number, inicio?: string | null) {
  const n = Math.max(1, cantidad)
  return ETAPAS_OBRA.flatMap((nombre, i) => {
    const orden = i + 1
    const equipos = esComun(orden) ? [1] : Array.from({ length: n }, (_, k) => k + 1)
    return equipos.map((equipo) => ({
      obraId,
      orden,
      equipo,
      nombre,
      estado: orden < actual ? 'completa' : orden === actual ? 'en_curso' : 'pendiente',
      fechaInicio: orden === 1 && actual === 1 ? (inicio ?? null) : null,
    }))
  })
}
