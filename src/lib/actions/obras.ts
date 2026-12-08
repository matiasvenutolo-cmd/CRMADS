'use server'

import { and, asc, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db/client'
import { clientes, etapas, obraHitos, obras } from '@/lib/db/schema'
import { requerirEdicion } from '@/lib/session'
import { ETAPA, ETAPAS_OBRA, HITO_DE_CIERRE, HITOS, MUNICIPAL, TIPOS_CONTACTO, type TipoContacto } from '@/lib/dominio'
import { fechaCorta, hoyISO } from '@/lib/fechas'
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
      cantidadEquipos: enteroOpcional(i.cantidadEquipos) || 1,
      cargaKg: enteroOpcional(i.cargaKg),
      paradas: enteroOpcional(i.paradas),
      velocidad: textoLimpio(i.velocidad),
      fechaInicio: fechaOpcional(i.fechaInicio) ?? hoyISO(),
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
    await tx.insert(etapas).values(
      ETAPAS_OBRA.map((nombre, i) => ({
        obraId: o.id,
        orden: i + 1,
        nombre,
        estado: i + 1 < actual ? 'completa' : i + 1 === actual ? 'en_curso' : 'pendiente',
      }))
    )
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
    await registrarEvento(tx, { obraId: id, tipo: 'sistema', texto: 'Datos de la obra editados', usuarioId: u.id })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function completarEtapa(obraId: string, etapaId: string, fecha: string, nota: string): Promise<Resultado<{ terminada: boolean }>> {
  const u = await requerirEdicion()
  const f = fechaOpcional(fecha) ?? hoyISO()
  const lista = await db.select().from(etapas).where(eq(etapas.obraId, obraId)).orderBy(asc(etapas.orden))
  const etapa = lista.find((e) => e.id === etapaId)
  if (!etapa || etapa.estado !== 'en_curso') return { ok: false, error: 'Esa etapa no está en curso.' }
  const siguiente = lista.find((e) => e.orden === etapa.orden + 1)
  const extra = textoLimpio(nota)

  await db.transaction(async (tx) => {
    await tx.update(etapas).set({ estado: 'completa', fechaFin: f }).where(eq(etapas.id, etapa.id))
    const cierre = HITO_DE_CIERRE[etapa.orden]
    if (cierre) await tx.insert(obraHitos).values({ obraId, clave: cierre, fecha: f }).onConflictDoNothing()
    if (siguiente) {
      await tx.update(etapas).set({ estado: 'en_curso', fechaInicio: f }).where(eq(etapas.id, siguiente.id))
    } else {
      await tx.update(obras).set({ estado: 'terminada', fechaFin: f, updatedAt: new Date() }).where(eq(obras.id, obraId))
    }
    await tx.update(obras).set({ updatedAt: new Date() }).where(eq(obras.id, obraId))
    await registrarEvento(tx, {
      obraId,
      tipo: 'etapa',
      texto: `Etapa ${etapa.orden} completa: ${etapa.nombre}${siguiente ? ` · sigue ${siguiente.nombre}` : ' · obra terminada'}${extra ? `. ${extra}` : ''}`,
      usuarioId: u.id,
    })
  })
  revalidatePath('/', 'layout')
  return { ok: true, data: { terminada: !siguiente } }
}

/** Deshace el último avance (por si se completó una etapa por error). */
export async function volverEtapa(obraId: string): Promise<Resultado> {
  const u = await requerirEdicion()
  const lista = await db.select().from(etapas).where(eq(etapas.obraId, obraId)).orderBy(asc(etapas.orden))
  const enCurso = lista.find((e) => e.estado === 'en_curso')
  const ultimaCompleta = [...lista].reverse().find((e) => e.estado === 'completa')
  if (!ultimaCompleta) return { ok: false, error: 'No hay etapas para volver atrás.' }

  await db.transaction(async (tx) => {
    if (enCurso) await tx.update(etapas).set({ estado: 'pendiente', fechaInicio: null }).where(eq(etapas.id, enCurso.id))
    await tx.update(etapas).set({ estado: 'en_curso', fechaFin: null }).where(eq(etapas.id, ultimaCompleta.id))
    await tx.update(obras).set({ estado: 'en_curso', fechaFin: null, updatedAt: new Date() }).where(eq(obras.id, obraId))
    await registrarEvento(tx, { obraId, tipo: 'etapa', texto: `Se volvió a la etapa ${ultimaCompleta.orden}: ${ultimaCompleta.nombre}`, usuarioId: u.id })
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

/** Ubica la obra en una etapa (para obras cargadas en la etapa equivocada). */
export async function fijarEtapaActual(obraId: string, orden: number): Promise<Resultado> {
  const u = await requerirEdicion()
  const lista = await db.select().from(etapas).where(eq(etapas.obraId, obraId)).orderBy(asc(etapas.orden))
  const destino = lista.find((e) => e.orden === orden)
  if (!destino) return { ok: false, error: 'Etapa no válida.' }
  const anterior = lista.find((e) => e.estado === 'en_curso')
  if (anterior?.orden === orden) return { ok: true }

  await db.transaction(async (tx) => {
    for (const e of lista) {
      if (e.orden < orden && e.estado !== 'completa') await tx.update(etapas).set({ estado: 'completa' }).where(eq(etapas.id, e.id))
      if (e.orden === orden) await tx.update(etapas).set({ estado: 'en_curso', fechaFin: null }).where(eq(etapas.id, e.id))
      if (e.orden > orden && e.estado !== 'pendiente') await tx.update(etapas).set({ estado: 'pendiente', fechaInicio: null, fechaFin: null }).where(eq(etapas.id, e.id))
    }
    await tx.update(obras).set({ estado: 'en_curso', fechaFin: null, updatedAt: new Date() }).where(eq(obras.id, obraId))
    await registrarEvento(tx, { obraId, tipo: 'etapa', texto: `Etapa actual cambiada a ${orden}: ${destino.nombre}`, usuarioId: u.id })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Condiciones de inicio de obra: cada verificación queda registrada; si está ok, se completa la etapa. */
export async function verificarObraCivil(obraId: string, fecha: string, ok: boolean, nota: string): Promise<Resultado<{ terminada: boolean }>> {
  const u = await requerirEdicion()
  const f = fechaOpcional(fecha) ?? hoyISO()
  const etapa = await db.query.etapas.findFirst({ where: and(eq(etapas.obraId, obraId), eq(etapas.orden, ETAPA.civil)) })
  if (!etapa || etapa.estado !== 'en_curso') return { ok: false, error: 'La obra no está en la etapa de condiciones de inicio.' }
  const extra = textoLimpio(nota)
  await registrarEvento(db, { obraId, tipo: 'verificacion', texto: `Condiciones de inicio verificadas el ${fechaCorta(f)}: ${ok ? 'la obra está en condiciones' : 'todavía no está en condiciones'}${extra ? `. ${extra}` : ''}`, usuarioId: u.id })
  if (ok) {
    // La fecha en que el cliente dejó la obra en condiciones es una fecha clave (plazos y responsables).
    await db
      .insert(obraHitos)
      .values({ obraId, clave: 'condiciones_obra', fecha: f })
      .onConflictDoUpdate({ target: [obraHitos.obraId, obraHitos.clave], set: { fecha: f, updatedAt: new Date() } })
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
 * Carpeta de cada etapa: estado, fechas reales, comentario y fechas clave.
 * Se puede editar cualquier etapa, en cualquier orden (pedido de Fabricio, dic 2026).
 * Después se ordena el resto: la primera etapa no completa queda «en curso».
 */
export async function guardarEtapa(obraId: string, orden: number, input: EtapaInput): Promise<Resultado> {
  const u = await requerirEdicion()
  const lista = await db.select().from(etapas).where(eq(etapas.obraId, obraId)).orderBy(asc(etapas.orden))
  const etapa = lista.find((e) => e.orden === orden)
  if (!etapa) return { ok: false, error: 'No existe la etapa.' }
  if (!['pendiente', 'en_curso', 'completa'].includes(input.estado)) return { ok: false, error: 'Estado no válido.' }
  const hoy = hoyISO()
  const inicio = fechaOpcional(input.fechaInicio)
  const fin = input.estado === 'completa' ? fechaOpcional(input.fechaFin) ?? hoy : null
  if (fin && fin > hoy) return { ok: false, error: 'La fecha de fin no puede ser futura.' }
  if (inicio && fin && inicio > fin) return { ok: false, error: 'El inicio no puede ser posterior al fin.' }
  const validas = HITOS.filter((h) => h.etapa === orden)
  const hitos = validas.map((h) => ({ ...h, fecha: fechaOpcional(input.hitos?.[h.clave]) ?? (fin && HITO_DE_CIERRE[orden] === h.clave ? fin : null) }))
  if (hitos.some((h) => h.fecha && h.fecha > hoy)) return { ok: false, error: 'Las fechas clave no pueden ser futuras.' }
  const notas = textoLimpio(input.notas)

  await db.transaction(async (tx) => {
    await tx.update(etapas).set({ estado: input.estado, fechaInicio: inicio, fechaFin: fin, notas }).where(eq(etapas.id, etapa.id))
    for (const h of hitos) {
      if (h.fecha) {
        await tx
          .insert(obraHitos)
          .values({ obraId, clave: h.clave, fecha: h.fecha })
          .onConflictDoUpdate({ target: [obraHitos.obraId, obraHitos.clave], set: { fecha: h.fecha, updatedAt: new Date() } })
      } else {
        await tx.delete(obraHitos).where(and(eq(obraHitos.obraId, obraId), eq(obraHitos.clave, h.clave)))
      }
    }
    const nuevos = lista.map((e) => (e.id === etapa.id ? { ...e, estado: input.estado, fechaFin: fin } : e))
    await normalizar(tx, obraId, nuevos, input.estado === 'en_curso' ? orden : null)

    const cambios = [
      etapa.estado !== input.estado && (input.estado === 'completa' ? `completa el ${fechaCorta(fin)}` : input.estado === 'en_curso' ? 'en curso' : 'pendiente'),
      etapa.estado === input.estado && input.estado === 'completa' && etapa.fechaFin !== fin && `fin corregido al ${fechaCorta(fin)}`,
      etapa.fechaInicio !== inicio && (inicio ? `inicio el ${fechaCorta(inicio)}` : 'sin fecha de inicio'),
      (etapa.notas ?? null) !== notas && (notas ? `comentario: ${notas}` : 'sin comentario'),
      ...hitos.map((h) => h.fecha && `${h.nombre.toLowerCase()} el ${fechaCorta(h.fecha)}`),
    ].filter(Boolean)
    await registrarEvento(tx, { obraId, tipo: 'etapa', texto: `${etapa.nombre}: ${cambios.join(' · ') || 'sin cambios'}`, usuarioId: u.id })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/** Deja una sola etapa en curso (la elegida o la primera no completa) y el estado de la obra al día. */
async function normalizar(tx: Tx, obraId: string, lista: { id: string; orden: number; estado: string; fechaFin: string | null }[], elegida: number | null) {
  const actual = elegida ?? lista.find((e) => e.estado !== 'completa')?.orden ?? null
  for (const e of lista) {
    if (e.orden === actual) {
      if (e.estado !== 'en_curso') await tx.update(etapas).set({ estado: 'en_curso', fechaFin: null }).where(eq(etapas.id, e.id))
    } else if (e.estado === 'en_curso') {
      await tx.update(etapas).set({ estado: e.fechaFin ? 'completa' : 'pendiente' }).where(eq(etapas.id, e.id))
    }
  }
  if (actual == null) {
    const fin = lista.map((e) => e.fechaFin).filter(Boolean).sort().at(-1) ?? hoyISO()
    await tx.update(obras).set({ estado: 'terminada', fechaFin: fin, updatedAt: new Date() }).where(eq(obras.id, obraId))
  } else {
    await tx.update(obras).set({ estado: 'en_curso', fechaFin: null, updatedAt: new Date() }).where(eq(obras.id, obraId))
  }
}

/** Montaje: fecha de inicio (la de la etapa) y montador a cargo. */
export async function fijarMontaje(obraId: string, datos: { inicio: string; montador: string }): Promise<Resultado> {
  const u = await requerirEdicion()
  const inicio = fechaOpcional(datos.inicio)
  const montador = textoLimpio(datos.montador)
  await db.transaction(async (tx) => {
    await tx.update(etapas).set({ fechaInicio: inicio }).where(and(eq(etapas.obraId, obraId), eq(etapas.orden, ETAPA.montaje)))
    await tx.update(obras).set({ montador, updatedAt: new Date() }).where(eq(obras.id, obraId))
    const partes = [inicio && `inicio el ${fechaCorta(inicio)}`, montador && `montador: ${montador}`].filter(Boolean)
    await registrarEvento(tx, { obraId, tipo: 'sistema', texto: `Montaje: ${partes.join(' · ') || 'sin datos'}`, usuarioId: u.id })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}
