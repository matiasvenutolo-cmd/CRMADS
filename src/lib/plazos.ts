import { HITOS, TRAMOS, type Responsable } from '@/lib/dominio'
import { diferenciaDias } from '@/lib/fechas'

export type Tramo = (typeof TRAMOS)[number] & { dias: number | null; enCurso: boolean; revisar: boolean; desdeFecha: string | null; hastaFecha: string | null }

/**
 * Días de cada tramo entre fechas clave y total por responsable.
 * Un tramo sin fecha de cierre cuenta hasta hoy sólo si ninguna fecha posterior está cargada (es el que está corriendo).
 */
export function calcularPlazos(inicioObra: string | null, hitos: Record<string, string>, hoy: string, etapasCompletas: number[] = []) {
  const fecha = (clave: string) => (clave === 'inicio' ? inicioObra : hitos[clave] ?? null)
  const tramos: Tramo[] = TRAMOS.map((t, i) => {
    const desde = fecha(t.desde)
    const hasta = fecha(t.hasta)
    let dias: number | null = null
    let enCurso = false
    if (desde && hasta) dias = diferenciaDias(desde, hasta)
    else if (desde && !hasta && !TRAMOS.slice(i + 1).some((o) => fecha(o.hasta)) && !etapasCompletas.includes(HITOS.find((h) => h.clave === t.hasta)?.etapa ?? 0)) {
      dias = diferenciaDias(desde, hoy)
      enCurso = true
    }
    if (dias != null && t.soloSiPositivo) dias = Math.max(dias, 0)
    // Fechas cruzadas (por ejemplo, la obra se cargó con fecha de inicio posterior al replanteo): no se suman.
    const revisar = dias != null && dias < 0
    return { ...t, dias, enCurso, revisar, desdeFecha: desde, hastaFecha: hasta }
  })
  const totales: Record<Responsable, number> = { ADS: 0, Cliente: 0, Proveedor: 0 }
  for (const t of tramos) if (t.dias != null && t.dias > 0 && !t.revisar) totales[t.responsable] += t.dias
  const cargadas = HITOS.filter((h) => hitos[h.clave]).length
  return { tramos, totales, cargadas }
}
