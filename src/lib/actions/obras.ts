'use server'

import { and, asc, eq, gt, inArray } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db/client'
import { archivos, clientes, compras, etapas, obraHitos, obras, type Etapa } from '@/lib/db/schema'
import { requerirEdicion } from '@/lib/session'
import { ETAPA, ETAPAS_OBRA, HITO_DE_CIERRE, HITOS, MUNICIPAL, TIPOS_CONTACTO, type TipoContacto } from '@/lib/dominio'
import { fechaCorta, hoyISO } from '@/lib/fechas'
import { cantidadDeEquipos, equipoDeEtapa, esComun, etapaDeHito, filasNuevas, vistaEquipo } from '@/lib/equipos'
import { enteroOpcional, fechaOpcional, registrarEvento, textoLimpio, type Resultado } from './comun'

export type ObraInput = {
  clienteId?: string
  clienteNuevo?: string
  direccion: string
  localidad?: string
  tipologia: string
  cantidadEquipos?: number | string
  cargaKg?: number | string
  paradas?: number | string
  velocidad?: string
  fechaInicio: string
  fechaFinEstimada?: string
  etapaActual?: number
  montador?: string
  municipal?: string
  fechaMunicipal?: string
  notas?: string
}

const MAX_EQUIPOS = 12

function validar(i: ObraInput) {
  const direccion = textoLimpio(i.direccion)
  const tipologia = textoLimpio(i.tipologia)
  if (!direccion) return { error: 'Falta la obra o dirección.' }
  if (!tipologia) return { error: 'Elegí la tipología.' }
  return {
    datos: {
      direccion,
      localidad: textoLimpio(i.localidad),
      tipologia,
      cantidadEquipos: Math.min(enteroOpcional(i.cantidadEquipos) || 1, MAX_EQUIPOS),
      cargaKg: enteroOpcional(i.cargaKg),
      paradas: enteroOpcional(i.paradas),
      velocidad: textoLimpio(i.velocidad),
      fechaInicio: fechaOpcional(i.fechaInicio),
      fechaFinEstimada: fechaOpcional(i.fechaFinEstimada),
      montador: textoLimpio(i.montador),
      municipal: i.municipal && i.municipal in MUNICIPAL ? i.municipal : null,
      fechaMunicipal: i.municipal === 'si' ? fechaOpcional(i.fechaMunicipal) : null,
      notas: textoLimpio(i.notas),
    },
  }
}

/** Alta directa: para cargar obras que ya estaban en curso antes del sistema. */
export async function crearObra(input: ObraInput): Promise<Resultado<{ id: string }>> {
  const u = await requerirEdicion()
  const v = validar(input)
  if ('error' in v) return { ok: false, error: v.error! }
  const nombreNuevo = textoLimpio(input.clienteNuevo)
  if (!input.clienteId && !nombreNuevo) return { ok: false, error: 'Elegí o creá el cliente.' }
  const actual = Math.min(Math.max(Number(input.etapaActual) || 1, 1), ETAPAS_OBRA.length)

  const id = await db.transaction(async (tx) => {
    let clienteId = input.clienteId
    if (!clienteId) {
      const [c] = await tx.insert(clientes).values({ nombre: nombreNuevo! }).returning({ id: clientes.id })
      clienteId = c.id
    }
    const [o] = await tx.insert(obras).values({ ...v.datos, clienteId }).returning({ id: obras.id })
    await tx.insert(etapas).values(filasNuevas(o.id, v.datos.cantidadEquipos, actual, v.datos.fechaInicio))
    await registrarEvento(tx, { obraId: o.id, tipo: 'sistema', texto: `Obra cargada en la etapa ${actual}: ${ETAPAS_OBRA[actual - 1]}`, usuarioId: u.id })
    return o.id
  })
  revalidatePath('/', 'layout')
  return { ok: true, data: { id } }
}

export async function editarObra(id: string, input: ObraInput): Promise<Resultado> {
  const u = await requerirEdicion()
  const v = validar(input)
  if ('error' in v) return { ok: false, error: v.error! }
  await db.transaction(async (tx) => {
    await tx.update(obras).set({ ...v.datos, updatedAt: new Date() }).where(eq(obras.id, id))
    const cambio = await ajustarEquipos(tx, id, v.datos.cantidadEquipos)
    await registrarEvento(tx, { obraId: id, tipo: 'sistema', texto: `Datos de la obra editados${cambio}`, usuarioId: u.id })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function etapasDe(tx: Tx | typeof db, obraId: string) {
  return tx.select().from(etapas).where(eq(etapas.obraId, obraId)).orderBy(asc(etapas.orden), asc(etapas.equipo))
}

/**
 * Cuando cambia la cantidad de ascensores: los nuevos arrancan como está el ascensor 1;
 * si se sacan, se borran sus etapas y fechas, y sus compras y archivos pasan a ser de toda la obra.
 */
async function ajustarEquipos(tx: Tx, obraId: string, cantidad: number) {
  const lista = await etapasDe(tx, obraId)
  const antes = cantidadDeEquipos(lista)
  if (antes === cantidad) return ''
  if (cantidad > antes) {
    const base = lista.filter((e) => e.equipo === 1 && !esComun(e.orden))
    const hitos = await tx.select().from(obraHitos).where(and(eq(obraHitos.obraId, obraId), eq(obraHitos.equipo, 1)))
    for (let k = antes + 1; k <= cantidad; k++) {
      await tx.insert(etapas).values(base.map(({ id: _id, ...e }) => ({ ...e, equipo: k })))
      const propios = hitos.filter((h) => !esComun(etapaDeHito(h.clave)))
      if (propios.length) await tx.insert(obraHitos).values(propios.map((h) => ({ obraId, clave: h.clave, fecha: h.fecha, equipo: k })))
    }
  } else {
    await tx.delete(etapas).where(and(eq(etapas.obraId, obraId), gt(etapas.equipo, cantidad)))
    await tx.delete(obraHitos).where(and(eq(obraHitos.obraId, obraId), gt(obraHitos.equipo, cantidad)))
    await tx.update(compras).set({ equipo: null }).where(and(eq(compras.obraId, obraId), gt(compras.equipo, cantidad)))
    await tx.update(archivos).set({ equipo: null }).where(and(eq(archivos.obraId, obraId), gt(archivos.equipo, cantidad)))
  }
  await normalizar(tx, obraId, await etapasDe(tx, obraId), null)
  return ` · ${cantidad} ${cantidad === 1 ? 'ascensor' : 'ascensores'} (antes ${antes})`
}

/** «Asc 2» en la bitácora cuando la obra tiene varios ascensores y la etapa es de uno solo. */
function sufijoEquipo(lista: Etapa[], orden: number, equipo: number) {
  return cantidadDeEquipos(lista) > 1 && !esComun(orden) ? ` (Asc ${equipo})` : ''
}

export async function completarEtapa(obraId: string, etapaId: string, fecha: string, nota: string): Promise<Resultado<{ terminada: boolean }>> {
  const u = await requerirEdicion()
  const f = fechaOpcional(fecha) ?? hoyISO()
  const lista = await etapasDe(db, obraId)
  const etapa = lista.find((e) => e.id === etapaId)
  if (!etapa || etapa.estado !== 'en_curso') return { ok: false, error: 'Esa etapa no está en curso.' }
  const extra = textoLimpio(nota)

  const terminada = await db.transaction(async (tx) => {
    await tx.update(etapas).set({ estado: 'completa', fechaFin: f }).where(eq(etapas.id, etapa.id))
    const cierre = HITO_DE_CIERRE[etapa.orden]
    if (cierre) await tx.insert(obraHitos).values({ obraId, clave: cierre, equipo: etapa.equipo, fecha: f }).onConflictDoNothing()
    // La etapa siguiente arranca ese día (si la completada es común, en todos los ascensores).
    const siguientes = lista.filter((e) => e.orden === etapa.orden + 1 && (esComun(etapa.orden) || e.equipo === etapa.equipo))
    if (siguientes.length) await tx.update(etapas).set({ fechaInicio: f }).where(inArray(etapas.id, siguientes.map((e) => e.id)))
    const terminada = await normalizar(tx, obraId, lista.map((e) => (e.id === etapa.id ? { ...e, estado: 'completa', fechaFin: f } : e)), null)
    const siguiente = siguientes[0]
    await registrarEvento(tx, {
      obraId,
      tipo: 'etapa',
      texto: `Etapa ${etapa.orden} completa${sufijoEquipo(lista, etapa.orden, etapa.equipo)}: ${etapa.nombre}${siguiente ? ` · sigue ${siguiente.nombre}` : terminada ? ' · obra terminada' : ''}${extra ? `. ${extra}` : ''}`,
      usuarioId: u.id,
    })
    return terminada
  })
  revalidatePath('/', 'layout')
  return { ok: true, data: { terminada } }
}

/** Deshace el último avance de un ascensor (por si se completó una etapa por error). */
export async function volverEtapa(obraId: string, equipo = 1): Promise<Resultado> {
  const u = await requerirEdicion()
  const lista = await etapasDe(db, obraId)
  const vista = vistaEquipo(lista, equipo)
  const enCurso = vista.find((e) => e.estado === 'en_curso')
  const ultimaCompleta = [...vista].reverse().find((e) => e.estado === 'completa')
  if (!ultimaCompleta) return { ok: false, error: 'No hay etapas para volver atrás.' }
  // Volver a una etapa común deja a todos los ascensores en ella: sólo si ninguno avanzó por su cuenta.
  const propiasAvanzadas = esComun(ultimaCompleta.orden) && lista.some((e) => !esComun(e.orden) && e.estado === 'completa')
  if (propiasAvanzadas) return { ok: false, error: 'Otro ascensor ya avanzó: corregilo desde la carpeta de cada etapa.' }

  await db.transaction(async (tx) => {
    const aPendiente = esComun(ultimaCompleta.orden) ? lista.filter((e) => e.estado === 'en_curso') : enCurso ? [enCurso] : []
    if (aPendiente.length) await tx.update(etapas).set({ estado: 'pendiente', fechaInicio: null }).where(inArray(etapas.id, aPendiente.map((e) => e.id)))
    await tx.update(etapas).set({ estado: 'en_curso', fechaFin: null }).where(eq(etapas.id, ultimaCompleta.id))
    await tx.update(obras).set({ estado: 'en_curso', fechaFin: null, updatedAt: new Date() }).where(eq(obras.id, obraId))
    await registrarEvento(tx, { obraId, tipo: 'etapa', texto: `Se volvió a la etapa ${ultimaCompleta.orden}${sufijoEquipo(lista, ultimaCompleta.orden, equipo)}: ${ultimaCompleta.nombre}`, usuarioId: u.id })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function fijarFechaPrevista(obraId: string, etapaId: string, fecha: string | null): Promise<Resultado> {
  const u = await requerirEdicion()
  const f = fechaOpcional(fecha)
  const [e] = await db
    .update(etapas)
    .set({ fechaPrevista: f })
    .where(and(eq(etapas.id, etapaId), eq(etapas.obraId, obraId)))
    .returning({ nombre: etapas.nombre })
  if (!e) return { ok: false, error: 'No existe la etapa.' }
  await registrarEvento(db, { obraId, tipo: 'sistema', texto: f ? `${e.nombre}: prevista para el ${fechaCorta(f)}` : `${e.nombre}: sin fecha prevista`, usuarioId: u.id })
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function registrarNotaObra(obraId: string, tipo: TipoContacto, texto: string): Promise<Resultado> {
  const u = await requerirEdicion()
  const limpio = textoLimpio(texto)
  if (!(tipo in TIPOS_CONTACTO)) return { ok: false, error: 'Tipo no válido.' }
  if (!limpio) return { ok: false, error: 'Escribí la nota.' }
  await registrarEvento(db, { obraId, tipo, texto: limpio, usuarioId: u.id })
  await db.update(obras).set({ updatedAt: new Date() }).where(eq(obras.id, obraId))
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Ubica un ascensor en una etapa (para obras cargadas en la etapa equivocada). Una etapa común aplica a todos. */
export async function fijarEtapaActual(obraId: string, orden: number, equipo = 1): Promise<Resultado> {
  const u = await requerirEdicion()
  const lista = await etapasDe(db, obraId)
  const vista = vistaEquipo(lista, equipo)
  const destino = vista.find((e) => e.orden === orden)
  if (!destino) return { ok: false, error: 'Etapa no válida.' }
  if (destino.estado === 'en_curso') return { ok: true }
  // Etapa común: todos los ascensores vuelven a ella. Etapa propia: sólo este ascensor.
  const afectadas = esComun(orden) ? lista : vista

  await db.transaction(async (tx) => {
    for (const e of afectadas) {
      if (e.orden < orden && e.estado !== 'completa') await tx.update(etapas).set({ estado: 'completa' }).where(eq(etapas.id, e.id))
      if (e.id === destino.id) await tx.update(etapas).set({ estado: 'en_curso', fechaFin: null }).where(eq(etapas.id, e.id))
      if (e.orden > orden && e.estado !== 'pendiente') await tx.update(etapas).set({ estado: 'pendiente', fechaInicio: null, fechaFin: null }).where(eq(etapas.id, e.id))
    }
    await normalizar(tx, obraId, await etapasDe(tx, obraId), null)
    await registrarEvento(tx, { obraId, tipo: 'etapa', texto: `Etapa actual cambiada a ${orden}${sufijoEquipo(lista, orden, equipo)}: ${destino.nombre}`, usuarioId: u.id })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Condiciones de inicio de obra: cada verificación queda registrada; si está ok, se completa la etapa. */
export async function verificarObraCivil(obraId: string, fecha: string, ok: boolean, nota: string, equipo = 1): Promise<Resultado<{ terminada: boolean }>> {
  const u = await requerirEdicion()
  const f = fechaOpcional(fecha) ?? hoyISO()
  const etapa = await db.query.etapas.findFirst({ where: and(eq(etapas.obraId, obraId), eq(etapas.orden, ETAPA.civil), eq(etapas.equipo, equipoDeEtapa(ETAPA.civil, equipo))) })
  if (!etapa || etapa.estado !== 'en_curso') return { ok: false, error: 'Ese ascensor no está en la etapa de condiciones de inicio.' }
  const extra = textoLimpio(nota)
  const lista = await etapasDe(db, obraId)
  await registrarEvento(db, { obraId, tipo: 'verificacion', texto: `Condiciones de inicio verificadas el ${fechaCorta(f)}${sufijoEquipo(lista, ETAPA.civil, etapa.equipo)}: ${ok ? 'la obra está en condiciones' : 'todavía no está en condiciones'}${extra ? `. ${extra}` : ''}`, usuarioId: u.id })
  if (ok) {
    // La fecha en que el cliente dejó la obra en condiciones es una fecha clave (plazos y responsables).
    await db
      .insert(obraHitos)
      .values({ obraId, clave: 'condiciones_obra', equipo: etapa.equipo, fecha: f })
      .onConflictDoUpdate({ target: [obraHitos.obraId, obraHitos.clave, obraHitos.equipo], set: { fecha: f, updatedAt: new Date() } })
    return completarEtapa(obraId, etapa.id, f, '')
  }
  await db.update(obras).set({ updatedAt: new Date() }).where(eq(obras.id, obraId))
  revalidatePath('/', 'layout')
  return { ok: true, data: { terminada: false } }
}

export type EtapaInput = {
  estado: 'pendiente' | 'en_curso' | 'completa'
  fechaInicio?: string
  fechaFin?: string
  notas?: string
  hitos?: Record<string, string>
}

/**
 * Carpeta de cada etapa: estado, comentario y fechas clave.
 * Se puede editar cualquier etapa, en cualquier orden (pedido de Fabricio, dic 2026).
 * Las fechas de inicio y fin de cada etapa ya no se piden (con las fechas clave alcanza):
 * sólo la Entrega final lleva su fecha, que es la de terminación de la obra.
 * Después se ordena el resto: la primera etapa no completa de cada ascensor queda «en curso».
 */
export async function guardarEtapa(obraId: string, orden: number, input: EtapaInput, equipo = 1): Promise<Resultado> {
  const u = await requerirEdicion()
  const lista = await etapasDe(db, obraId)
  const etapa = lista.find((e) => e.orden === orden && e.equipo === equipoDeEtapa(orden, equipo))
  if (!etapa) return { ok: false, error: 'No existe la etapa.' }
  if (!['pendiente', 'en_curso', 'completa'].includes(input.estado)) return { ok: false, error: 'Estado no válido.' }
  const hoy = hoyISO()
  const cierre = HITO_DE_CIERRE[orden]
  const completa = input.estado === 'completa'
  const fin = completa ? (fechaOpcional(input.fechaFin) ?? (cierre ? fechaOpcional(input.hitos?.[cierre]) : null) ?? (orden === ETAPA.final ? hoy : null)) : null
  if (fin && fin > hoy) return { ok: false, error: 'La fecha no puede ser futura.' }
  const validas = HITOS.filter((h) => h.etapa === orden)
  const hitos = validas.map((h) => ({ ...h, fecha: fechaOpcional(input.hitos?.[h.clave]) ?? (fin && cierre === h.clave ? fin : null) }))
  if (hitos.some((h) => h.fecha && h.fecha > hoy)) return { ok: false, error: 'Las fechas clave no pueden ser futuras.' }
  const notas = textoLimpio(input.notas)

  await db.transaction(async (tx) => {
    await tx.update(etapas).set({ estado: input.estado, fechaFin: fin, notas }).where(eq(etapas.id, etapa.id))
    for (const h of hitos) {
      if (h.fecha) {
        await tx
          .insert(obraHitos)
          .values({ obraId, clave: h.clave, equipo: etapa.equipo, fecha: h.fecha })
          .onConflictDoUpdate({ target: [obraHitos.obraId, obraHitos.clave, obraHitos.equipo], set: { fecha: h.fecha, updatedAt: new Date() } })
      } else {
        await tx.delete(obraHitos).where(and(eq(obraHitos.obraId, obraId), eq(obraHitos.clave, h.clave), eq(obraHitos.equipo, etapa.equipo)))
      }
    }
    const nuevos = lista.map((e) => (e.id === etapa.id ? { ...e, estado: input.estado, fechaFin: fin } : e))
    await normalizar(tx, obraId, nuevos, input.estado === 'en_curso' ? etapa : null)

    const cambios = [
      etapa.estado !== input.estado && (completa ? (fin ? `completa el ${fechaCorta(fin)}` : 'completa') : input.estado === 'en_curso' ? 'en curso' : 'pendiente'),
      etapa.estado === input.estado && completa && fin && etapa.fechaFin !== fin && `fecha corregida al ${fechaCorta(fin)}`,
      (etapa.notas ?? null) !== notas && (notas ? `comentario: ${notas}` : 'sin comentario'),
      ...hitos.map((h) => h.fecha && `${h.nombre.toLowerCase()} el ${fechaCorta(h.fecha)}`),
    ].filter(Boolean)
    await registrarEvento(tx, { obraId, tipo: 'etapa', texto: `${etapa.nombre}${sufijoEquipo(lista, orden, etapa.equipo)}: ${cambios.join(' · ') || 'sin cambios'}`, usuarioId: u.id })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}

type FilaEtapa = { id: string; orden: number; equipo: number; estado: string; fechaFin: string | null }

/**
 * Deja una sola etapa en curso por ascensor (la elegida o la primera no completa) y el estado de la obra al día.
 * La obra queda terminada cuando todos los ascensores completaron todas sus etapas. Devuelve si quedó terminada.
 */
async function normalizar(tx: Tx, obraId: string, lista: FilaEtapa[], elegida: { orden: number; equipo: number } | null) {
  const n = cantidadDeEquipos(lista)
  const enCurso = new Set<string>()
  let terminada = true
  for (let k = 1; k <= n; k++) {
    const vista = vistaEquipo(lista, k)
    const aplicaElegida = elegida && (esComun(elegida.orden) || elegida.equipo === k)
    const actual = (aplicaElegida ? vista.find((e) => e.orden === elegida.orden) : null) ?? vista.find((e) => e.estado !== 'completa')
    if (actual) {
      enCurso.add(actual.id)
      terminada = false
    }
  }
  for (const e of lista) {
    if (enCurso.has(e.id)) {
      if (e.estado !== 'en_curso') await tx.update(etapas).set({ estado: 'en_curso', fechaFin: null }).where(eq(etapas.id, e.id))
    } else if (e.estado === 'en_curso') {
      await tx.update(etapas).set({ estado: e.fechaFin ? 'completa' : 'pendiente' }).where(eq(etapas.id, e.id))
    }
  }
  if (terminada) {
    const fin = lista.map((e) => e.fechaFin).filter(Boolean).sort().at(-1) ?? hoyISO()
    await tx.update(obras).set({ estado: 'terminada', fechaFin: fin, updatedAt: new Date() }).where(eq(obras.id, obraId))
  } else {
    await tx.update(obras).set({ estado: 'en_curso', fechaFin: null, updatedAt: new Date() }).where(eq(obras.id, obraId))
  }
  return terminada
}

/** Montaje de un ascensor: fecha de inicio (la de la etapa) y montador a cargo (de toda la obra). */
export async function fijarMontaje(obraId: string, datos: { inicio: string; montador: string; equipo?: number }): Promise<Resultado> {
  const u = await requerirEdicion()
  const inicio = fechaOpcional(datos.inicio)
  const montador = textoLimpio(datos.montador)
  const equipo = datos.equipo ?? 1
  await db.transaction(async (tx) => {
    await tx.update(etapas).set({ fechaInicio: inicio }).where(and(eq(etapas.obraId, obraId), eq(etapas.orden, ETAPA.montaje), eq(etapas.equipo, equipo)))
    await tx.update(obras).set({ montador, updatedAt: new Date() }).where(eq(obras.id, obraId))
    const partes = [inicio && `inicio el ${fechaCorta(inicio)}`, montador && `montador: ${montador}`].filter(Boolean)
    await registrarEvento(tx, { obraId, tipo: 'sistema', texto: `Montaje${equipo > 1 ? ` (Asc ${equipo})` : ''}: ${partes.join(' · ') || 'sin datos'}`, usuarioId: u.id })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}

