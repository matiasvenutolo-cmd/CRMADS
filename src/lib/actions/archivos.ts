'use server'

import { eq } from 'drizzle-orm'
import { del } from '@vercel/blob'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db/client'
import { archivos, presupuestos } from '@/lib/db/schema'
import { DOCUMENTOS_ETAPA, ETAPAS_OBRA, nombreDocumento, numeroAdsDeArchivo } from '@/lib/dominio'
import { requerirEdicion } from '@/lib/session'
import { registrarEvento, type Resultado } from './comun'

export type ArchivoSubido = { nombre: string; pathname: string; thumbPathname?: string | null; contentType: string; tamano: number }

export async function registrarArchivos(destino: { presupuestoId?: string; obraId?: string }, lista: ArchivoSubido[], carpeta?: { etapa: number; documento?: string; equipo?: number }): Promise<Resultado> {
  const u = await requerirEdicion()
  const etapa = carpeta && destino.obraId && DOCUMENTOS_ETAPA[carpeta.etapa] ? carpeta.etapa : null
  const categoria = etapa && carpeta?.documento && DOCUMENTOS_ETAPA[etapa].some((d) => d.clave === carpeta.documento) ? carpeta.documento : null
  if (!destino.presupuestoId && !destino.obraId) return { ok: false, error: 'Falta el destino del archivo.' }
  if (!lista.length) return { ok: true }
  await db.transaction(async (tx) => {
    await tx.insert(archivos).values(
      lista.map((a) => ({
        presupuestoId: destino.presupuestoId ?? null,
        obraId: destino.obraId ?? null,
        nombre: a.nombre.slice(0, 200),
        etapaOrden: etapa,
        categoria,
        equipo: etapa && carpeta?.equipo && carpeta.equipo >= 1 ? carpeta.equipo : null,
        pathname: a.pathname,
        thumbPathname: a.thumbPathname ?? null,
        contentType: a.contentType,
        tamano: a.tamano,
        usuarioId: u.id,
      }))
    )
    if (destino.presupuestoId) {
      const p = await tx.query.presupuestos.findFirst({ where: eq(presupuestos.id, destino.presupuestoId), columns: { numeroAds: true } })
      const numeros = [...new Set(lista.map((a) => numeroAdsDeArchivo(a.nombre)).filter((n): n is string => Boolean(n)))]
      if (p && !p.numeroAds && numeros.length === 1) {
        await tx.update(presupuestos).set({ numeroAds: numeros[0] }).where(eq(presupuestos.id, destino.presupuestoId))
        await registrarEvento(tx, { presupuestoId: destino.presupuestoId, tipo: 'sistema', texto: `N° ADS ${numeros[0]}, tomado del nombre del archivo`, usuarioId: u.id })
      }
    }
    const fotos = lista.filter((a) => a.contentType.startsWith('image/')).length
    const docs = lista.length - fotos
    const partes = [fotos && `${fotos} foto${fotos > 1 ? 's' : ''}`, docs && `${docs} archivo${docs > 1 ? 's' : ''}`].filter(Boolean)
    const donde = etapa ? ` a ${ETAPAS_OBRA[etapa - 1]}${carpeta?.equipo ? ` (Asc ${carpeta.equipo})` : ''}${categoria ? ` (${nombreDocumento(etapa, categoria)})` : ''}` : ''
    await registrarEvento(tx, { ...destino, tipo: 'archivo', texto: `Se subieron ${partes.join(' y ')}${donde}: ${lista.map((a) => a.nombre).join(', ')}`, usuarioId: u.id })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function eliminarArchivo(id: string): Promise<Resultado> {
  const u = await requerirEdicion()
  const a = await db.query.archivos.findFirst({ where: eq(archivos.id, id) })
  if (!a) return { ok: false, error: 'No existe el archivo.' }
  await del([a.pathname, ...(a.thumbPathname ? [a.thumbPathname] : [])])
  await db.delete(archivos).where(eq(archivos.id, id))
  await registrarEvento(db, { presupuestoId: a.presupuestoId, obraId: a.obraId, tipo: 'archivo', texto: `Se eliminó ${a.nombre}`, usuarioId: u.id })
  revalidatePath('/', 'layout')
  return { ok: true }
}
