import 'server-only'
import { and, asc, desc, eq, ilike, inArray, isNotNull, or, sql } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { archivos, clientes, compras, pagos, etapas, eventos, obraHitos, obras, presupuestos, usuarios, type Etapa } from '@/lib/db/schema'
import { hoyISO } from '@/lib/fechas'
import { cantidadDeEquipos, vistaEquipo } from '@/lib/equipos'

export type FiltroObras = 'en_curso' | 'terminadas' | 'todas'

export type ResumenEquipo = { equipo: number; total: number; completas: number; actual: Etapa | null; atrasada: boolean }
/** El resumen de la obra es el del ascensor más atrasado (la obra termina cuando se entrega el último). */
export type ResumenEtapas = ResumenEquipo & { equipos: ResumenEquipo[]; avance: number }

function resumirEquipo(lista: Etapa[], equipo: number, hoy: string): ResumenEquipo {
  const ordenadas = vistaEquipo(lista, equipo)
  const actual = ordenadas.find((e) => e.estado === 'en_curso') ?? ordenadas.find((e) => e.estado === 'pendiente') ?? null
  return {
    equipo,
    total: ordenadas.length,
    completas: ordenadas.filter((e) => e.estado === 'completa').length,
    actual,
    atrasada: !!actual?.fechaPrevista && actual.fechaPrevista < hoy,
  }
}

export function resumirEtapas(lista: Etapa[], hoy = hoyISO()): ResumenEtapas {
  const equipos = Array.from({ length: cantidadDeEquipos(lista) }, (_, i) => resumirEquipo(lista, i + 1, hoy))
  // Avance para ordenar: etapa actual del ascensor más atrasado (terminada = 10).
  const avanceDe = (r: ResumenEquipo) => r.actual?.orden ?? 10
  const peor = equipos.reduce((a, b) => (avanceDe(b) < avanceDe(a) ? b : a))
  return { ...peor, atrasada: equipos.some((r) => r.atrasada), equipos, avance: avanceDe(peor) + equipos.reduce((s, r) => s + avanceDe(r), 0) / 100 }
}

export async function listarObras(filtro: FiltroObras, q?: string) {
  const condiciones = []
  if (filtro === 'en_curso') condiciones.push(eq(obras.estado, 'en_curso'))
  if (filtro === 'terminadas') condiciones.push(eq(obras.estado, 'terminada'))
  if (q?.trim()) {
    const like = `%${q.trim()}%`
    condiciones.push(or(ilike(clientes.nombre, like), ilike(obras.direccion, like), ilike(obras.localidad, like), sql`'O-' || lpad(${obras.numero}::text, 4, '0') ilike ${like}`))
  }

  const filas = await db
    .select({
      id: obras.id,
      numero: obras.numero,
      direccion: obras.direccion,
      localidad: obras.localidad,
      tipologia: obras.tipologia,
      cantidadEquipos: obras.cantidadEquipos,
      estado: obras.estado,
      fechaFinEstimada: obras.fechaFinEstimada,
      fechaFin: obras.fechaFin,
      clienteNombre: clientes.nombre,
    })
    .from(obras)
    .innerJoin(clientes, eq(clientes.id, obras.clienteId))
    .where(condiciones.length ? and(...condiciones) : undefined)
    .orderBy(desc(obras.createdAt))

  const todas = filas.length ? await db.select().from(etapas).where(inArray(etapas.obraId, filas.map((f) => f.id))).orderBy(asc(etapas.orden)) : []
  const hoy = hoyISO()
  return filas
    .map((f) => {
      const propias = todas.filter((e) => e.obraId === f.id)
      const resumen = resumirEtapas(propias, hoy)
      return { ...f, etapas: vistaEquipo(propias, resumen.equipo), resumen }
    })
    // En curso arriba, de la más cercana a terminar (etapa 9) a la que recién empieza; terminadas, la última entregada primero.
    .sort((a, b) => {
      const ta = a.estado === 'terminada' ? 1 : 0
      const tb = b.estado === 'terminada' ? 1 : 0
      if (ta !== tb) return ta - tb
      if (ta) return (b.fechaFin ?? '').localeCompare(a.fechaFin ?? '') || b.numero - a.numero
      return b.resumen.avance - a.resumen.avance || b.numero - a.numero
    })
}

export async function contarObras() {
  const filas = await db.select({ estado: obras.estado, n: sql<number>`count(*)::int` }).from(obras).groupBy(obras.estado)
  const por = Object.fromEntries(filas.map((f) => [f.estado, f.n])) as Record<string, number>
  return { en_curso: por.en_curso ?? 0, terminadas: por.terminada ?? 0, todas: filas.reduce((a, f) => a + f.n, 0) }
}

export async function getObra(id: string) {
  const o = await db.query.obras.findFirst({ where: eq(obras.id, id) })
  if (!o) return null
  const delPresupuesto = o.presupuestoId ? eq(eventos.presupuestoId, o.presupuestoId) : undefined
  const [cliente, listaEtapas, historial, adjuntos, presupuesto, listaCompras, proveedores, listaPagos, montadores, listaHitos] = await Promise.all([
    db.query.clientes.findFirst({ where: eq(clientes.id, o.clienteId) }),
    db.select().from(etapas).where(eq(etapas.obraId, id)).orderBy(asc(etapas.orden), asc(etapas.equipo)),
    db
      .select({ id: eventos.id, tipo: eventos.tipo, texto: eventos.texto, createdAt: eventos.createdAt, autor: usuarios.nombre, obraId: eventos.obraId })
      .from(eventos)
      .leftJoin(usuarios, eq(usuarios.id, eventos.usuarioId))
      .where(delPresupuesto ? or(eq(eventos.obraId, id), delPresupuesto) : eq(eventos.obraId, id))
      .orderBy(desc(eventos.createdAt)),
    db
      .select()
      .from(archivos)
      .where(o.presupuestoId ? or(eq(archivos.obraId, id), eq(archivos.presupuestoId, o.presupuestoId)) : eq(archivos.obraId, id))
      .orderBy(desc(archivos.createdAt)),
    o.presupuestoId ? db.query.presupuestos.findFirst({ where: eq(presupuestos.id, o.presupuestoId), columns: { id: true, numero: true, numeroAds: true, version: true, monto: true, moneda: true } }) : null,
    db.select().from(compras).where(eq(compras.obraId, id)).orderBy(asc(compras.createdAt)),
    db.selectDistinct({ proveedor: compras.proveedor }).from(compras).orderBy(asc(compras.proveedor)),
    db.select().from(pagos).where(eq(pagos.obraId, id)).orderBy(asc(pagos.createdAt)),
    db.selectDistinct({ montador: obras.montador }).from(obras).where(isNotNull(obras.montador)).orderBy(asc(obras.montador)),
    db.select({ clave: obraHitos.clave, fecha: obraHitos.fecha, equipo: obraHitos.equipo }).from(obraHitos).where(eq(obraHitos.obraId, id)),
  ])
  return { ...o, cliente: cliente!, etapas: listaEtapas, resumen: resumirEtapas(listaEtapas), historial, adjuntos, presupuesto: presupuesto ?? null, compras: listaCompras, proveedores: proveedores.map((p) => p.proveedor), pagos: listaPagos, montadores: montadores.map((m) => m.montador!), hitos: listaHitos }
}
