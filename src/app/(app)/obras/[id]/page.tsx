import type { Metadata } from 'next'
import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getObra } from '@/lib/data/obras'
import { DOCUMENTOS_ETAPA, ETAPA, HITOS, MUNICIPAL, codigoObra, etiquetaPresupuesto, velocidadLegible, type Responsable } from '@/lib/dominio'
import { calcularPlazos } from '@/lib/plazos'
import { archivoDeEquipo, cantidadDeEquipos, esComun, etapasDeLaObra, hitosDeEquipo, vistaEquipo } from '@/lib/equipos'
import { cn } from '@/lib/utils'
import { dinero } from '@/lib/formato'
import { diferenciaDias, fechaCorta, hoyISO } from '@/lib/fechas'
import { PageHead, Codigo } from '@/components/comun/page-head'
import { Surface, SurfaceHeader } from '@/components/ui/surface'
import { Bitacora } from '@/components/comun/bitacora'
import { Composer } from '@/components/comun/composer'
import { Archivos } from '@/components/comun/archivos'
import { ContactoRapido } from '@/components/comun/contacto-rapido'
import { Recorrido } from '@/components/obra/recorrido'
import { EtapaActual } from '@/components/obra/etapa-actual'
import { EtapaDetalle, TONO_RESPONSABLE } from '@/components/obra/etapa-detalle'
import { Compras } from '@/components/obra/compras'
import { FormaDePago } from '@/components/obra/forma-de-pago'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const o = await getObra((await params).id)
  return { title: o ? `${o.direccion} · ${codigoObra(o.numero)}` : 'Obra' }
}

export default async function ObraPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ asc?: string }> }) {
  const { id } = await params
  const { asc } = await searchParams
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const o = await getObra(id)
  if (!o) notFound()
  const hoy = hoyISO()

  // Obras con varios ascensores: desde Compras cada uno tiene sus etapas; se ve uno por vez (?asc=N).
  const nEquipos = cantidadDeEquipos(o.etapas)
  const equipo = Math.min(Math.max(Number(asc) || 1, 1), nEquipos)
  const etapasVista = vistaEquipo(o.etapas, equipo)
  const hitos = hitosDeEquipo(o.hitos, equipo)
  const resumenVista = o.resumen.equipos[equipo - 1] ?? o.resumen
  const consulta = nEquipos > 1 ? `asc=${equipo}&` : ''

  const historial = o.historial.map((h) => ({ ...h, origen: h.obraId ? undefined : 'presupuesto' }))
  const etapaActual = o.resumen.equipos.reduce((m, r) => Math.max(m, r.actual?.orden ?? 99), 0)
  const sueltos = o.adjuntos.filter((a) => !a.etapaOrden)
  const verCompras = o.compras.length > 0 || etapaActual >= ETAPA.replanteo
  const plazos = calcularPlazos(o.fechaInicio, hitos, hoy, etapasVista.filter((e) => e.estado === 'completa').map((e) => e.orden))
  const pedidos = o.compras.filter((c) => c.numeroPedido || c.entregaPrevista)
  // Entrega de materiales de cada ascensor (la compra sin ascensor es de toda la obra: se mira el 1).
  const entregadosDe = (k: number) => o.hitos.find((h) => h.clave === 'materiales_entregados' && h.equipo === k)?.fecha ?? null
  const entregas = Array.from({ length: nEquipos }, (_, i) => ({ equipo: i + 1, fecha: entregadosDe(i + 1) })).filter((e) => e.fecha)
  const entregados = entregas.length > 0
  const etiquetaAsc = (k: number | null) => (nEquipos > 1 && k ? `Asc ${k} · ` : '')
  const desvio = o.fechaFin && o.fechaFinEstimada ? diferenciaDias(o.fechaFinEstimada, o.fechaFin) : null
  const municipal = o.municipal === 'si' ? (o.fechaMunicipal ? `Aprobada el ${fechaCorta(o.fechaMunicipal)}` : 'A cargo de ADS · en trámite') : o.municipal === 'no' ? MUNICIPAL.no : null

  const ficha = [
    ['Tipología', o.tipologia],
    ['Equipos', String(o.cantidadEquipos)],
    ['Carga', o.cargaKg ? `${o.cargaKg} kg` : null],
    ['Paradas', o.paradas ? String(o.paradas) : null],
    ['Velocidad', velocidadLegible(o.velocidad)],
    ['Inicio de obra', o.fechaInicio ? fechaCorta(o.fechaInicio) : null],
    ['Plazo pedido por el cliente', o.fechaFinEstimada ? fechaCorta(o.fechaFinEstimada) : null],
    ['Entrega real', o.fechaFin ? `${fechaCorta(o.fechaFin)}${desvio != null ? (desvio <= 0 ? ' · en plazo' : ` · ${desvio} días tarde`) : ''}` : null],
    ['Montador', o.montador],
    ['Aprobación municipal', municipal],
  ].filter((f): f is [string, string] => Boolean(f[1]))

  return (
    <div>
      <PageHead
        volver={{ href: '/obras', label: 'Obras' }}
        antetitulo={
          <>
            <Link href={`/clientes/${o.cliente.id}`} className="font-medium text-ink-2 hover:text-ink hover:underline">
              {o.cliente.nombre}
            </Link>
            <span aria-hidden>·</span>
            <Codigo>{codigoObra(o.numero)}</Codigo>
            {o.presupuesto && (
              <>
                <span aria-hidden>·</span>
                <Link href={`/presupuestos/${o.presupuesto.id}`} className="hover:text-ink hover:underline">
                  desde <span className="font-mono text-[12px]">{etiquetaPresupuesto(o.presupuesto)}</span>
                </Link>
              </>
            )}
          </>
        }
        titulo={
          <>
            {o.direccion}
            {o.localidad && <span className="text-ink-3">, {o.localidad}</span>}
          </>
        }
        descripcion={
          (pedidos.length > 0 || o.montador || entregados) && (
            <div className="mt-1 flex flex-wrap gap-2">
              {pedidos.map((c) => (
                <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-1 text-[13px] text-ink-2">
                  {etiquetaAsc(c.equipo)}
                  {c.numeroPedido ? (
                    <>
                      Pedido {c.proveedor} <span className="font-mono font-semibold text-ink">N° {c.numeroPedido}</span>
                    </>
                  ) : (
                    c.proveedor
                  )}
                  {c.entregaPrevista && !entregadosDe(c.equipo ?? 1) && (
                    <>
                      <span aria-hidden className="text-ink-3">·</span> entrega en obra <span className="font-semibold text-ink">{fechaCorta(c.entregaPrevista)}</span>
                    </>
                  )}
                </span>
              ))}
              {entregas.map((e) => (
                <span key={e.equipo} className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-1 text-[13px] text-ink-2">
                  {etiquetaAsc(e.equipo)}Materiales entregados <span className="font-semibold text-ink">{fechaCorta(e.fecha)}</span>
                </span>
              ))}
              {o.montador && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-1 text-[13px] text-ink-2">
                  Montador <span className="font-semibold text-ink">{o.montador}</span>
                </span>
              )}
            </div>
          )
        }
      />

      <Suspense>
        <EtapaDetalle obraId={o.id} etapas={etapasVista} hitos={hitos} archivos={o.adjuntos} montador={o.montador} montadores={o.montadores} hoy={hoy} equipo={equipo} nEquipos={nEquipos} />
      </Suspense>

      {nEquipos > 1 && (
        <nav aria-label="Ascensores de la obra" className="mb-3 flex flex-wrap gap-2">
          {o.resumen.equipos.map((r) => (
            <Link
              key={r.equipo}
              href={r.equipo === 1 ? `/obras/${o.id}` : `?asc=${r.equipo}`}
              scroll={false}
              aria-current={r.equipo === equipo ? 'page' : undefined}
              className={cn(
                'flex min-w-[150px] flex-col rounded-control border px-3.5 py-2 transition-colors',
                r.equipo === equipo ? 'border-ink bg-ink text-white' : 'border-line-strong bg-surface text-ink hover:border-ink/40'
              )}
            >
              <span className="text-[14px] font-semibold">Ascensor {r.equipo}</span>
              <span className={cn('text-[12.5px]', r.equipo === equipo ? 'text-white/70' : 'text-ink-3')}>
                {r.actual ? `${String(r.actual.orden).padStart(2, '0')} · ${r.actual.nombre}` : 'Entregado'}
              </span>
            </Link>
          ))}
        </nav>
      )}

      <EtapaActual obra={o} etapas={etapasVista} hoy={hoy} montadores={o.montadores} equipo={equipo} nEquipos={nEquipos} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="order-2 flex flex-col gap-5 lg:order-none">
          <Surface>
            <SurfaceHeader titulo={nEquipos > 1 ? `Recorrido · Ascensor ${equipo}` : 'Recorrido de la obra'} accion={<span className="text-[12.5px] text-ink-3">{resumenVista.completas} de {resumenVista.total}</span>} />
            <div className="px-4 py-2.5">
              <Recorrido obraId={o.id} etapas={etapasVista} hoy={hoy} consulta={consulta} />
            </div>
          </Surface>
          <Surface>
            <SurfaceHeader titulo="Ficha técnica" />
            <dl className="divide-y divide-line">
              {ficha.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-5 py-2.5 text-[13.5px]">
                  <dt className="text-ink-3">{k}</dt>
                  <dd className="text-right font-medium text-ink">{v}</dd>
                </div>
              ))}
              {o.presupuesto?.monto != null && (
                <div className="flex justify-between gap-4 px-5 py-2.5 text-[13.5px]">
                  <dt className="text-ink-3">Monto presupuestado</dt>
                  <dd className="tabular text-right font-medium text-ink">{dinero(o.presupuesto.monto, o.presupuesto.moneda)}</dd>
                </div>
              )}
            </dl>
          </Surface>
          <Surface>
            <SurfaceHeader titulo="Cliente" />
            <div className="px-5 py-4">
              <p className="text-[15px] font-medium text-ink">{o.cliente.nombre}</p>
              {o.cliente.contacto && <p className="text-[13.5px] text-ink-2">{o.cliente.contacto}</p>}
              <ContactoRapido telefono={o.cliente.telefono} email={o.cliente.email} />
            </div>
          </Surface>
        </aside>

        <div className="order-1 flex min-w-0 flex-col gap-8 lg:order-none">
          <section>
            <h2 className="mb-3 font-serif text-[24px] text-ink">Forma de pago</h2>
            <Surface className="p-4">
              <FormaDePago obraId={o.id} pagos={o.pagos} etapas={etapasDeLaObra(o.etapas)} hoy={hoy} presupuestado={o.presupuesto ? { monto: o.presupuesto.monto, moneda: o.presupuesto.moneda } : null} />
            </Surface>
          </section>
          {verCompras && (
            <section>
              <h2 className="mb-3 font-serif text-[24px] text-ink">Compras de materiales</h2>
              <Surface className="p-4">
                <Compras obraId={o.id} compras={o.compras} proveedores={o.proveedores} hoy={hoy} nEquipos={nEquipos} />
              </Surface>
            </section>
          )}
          <section>
            <h2 className="mb-1 font-serif text-[24px] text-ink">Carpeta de la obra</h2>
            <p className="mb-3 text-[13.5px] text-ink-3">
              Tocá una etapa para ver o cargar sus fechas, comentarios y documentos.
              {nEquipos > 1 && ` Las etapas 1 a 3 son de toda la obra; desde la 4 se ven las del Ascensor ${equipo}.`}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {etapasVista.map((e) => {
                const propios = o.adjuntos.filter((a) => archivoDeEquipo(a, e.orden, equipo))
                const n = propios.length
                const tipos = DOCUMENTOS_ETAPA[e.orden]?.length ?? 0
                const conDoc = DOCUMENTOS_ETAPA[e.orden]?.filter((d) => propios.some((a) => a.categoria === d.clave)).length ?? 0
                const fechas = HITOS.filter((h) => h.etapa === e.orden)
                const fechasOk = fechas.filter((h) => hitos[h.clave]).length
                return (
                  <Link
                    key={e.id}
                    href={`?${consulta}etapa=${e.orden}`}
                    scroll={false}
                    className="group flex items-start gap-3 rounded-surface border border-line bg-surface p-3.5 shadow-surface transition-colors hover:border-ink/25"
                  >
                    <span
                      className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-[8px] border font-mono text-[12px]',
                        e.estado === 'completa' ? 'border-brand bg-brand text-white' : e.estado === 'en_curso' ? 'border-accent bg-accent text-white' : 'border-line-strong text-ink-3'
                      )}
                    >
                      {String(e.orden).padStart(2, '0')}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-medium leading-snug text-ink group-hover:text-accent">
                        {e.nombre}
                        {nEquipos > 1 && !esComun(e.orden) && <span className="ml-1.5 text-[12px] font-normal text-ink-3">Asc {equipo}</span>}
                      </span>
                      <span className="mt-0.5 block text-[12.5px] text-ink-3">
                        {[n ? `${n} archivo${n > 1 ? 's' : ''} · ${conDoc}/${tipos} documentos` : 'Sin archivos', fechas.length > 0 && `${fechasOk}/${fechas.length} fechas`, e.notas && 'con comentario']
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </Link>
                )
              })}
            </div>
          </section>
          {plazos.cargadas > 0 && (
            <section>
              <h2 className="mb-1 font-serif text-[24px] text-ink">Plazos y responsables{nEquipos > 1 && <span className="text-ink-3"> · Ascensor {equipo}</span>}</h2>
              <p className="mb-3 text-[13.5px] text-ink-3">Días entre las fechas clave cargadas en cada etapa: de qué lado estuvo cada demora.</p>
              <Surface className="p-4">
                <div className="mb-4 grid grid-cols-3 gap-2">
                  {(Object.keys(plazos.totales) as Responsable[]).map((r) => (
                    <div key={r} className="rounded-control border border-line px-3 py-2.5">
                      <p className={cn('text-[12.5px] font-medium', TONO_RESPONSABLE[r])}>{r}</p>
                      <p className="tabular font-serif text-[26px] leading-tight text-ink">
                        {plazos.totales[r]} <span className="text-[14px] text-ink-3">días</span>
                      </p>
                    </div>
                  ))}
                </div>
                <ul className="divide-y divide-line text-[13.5px]">
                  {plazos.tramos.map((t) => (
                    <li key={t.hasta} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="text-ink">{t.nombre}</span>
                        <span className={cn('ml-1.5 text-[12px] font-medium', TONO_RESPONSABLE[t.responsable])}>{t.responsable}</span>
                        {t.desdeFecha && t.hastaFecha && (
                          <span className="block text-[12px] text-ink-3">
                            {fechaCorta(t.desdeFecha)} → {fechaCorta(t.hastaFecha)}
                          </span>
                        )}
                      </span>
                      <span className={cn('tabular shrink-0 text-right', t.dias == null ? 'text-ink-3' : t.revisar ? 'font-medium text-bad' : t.enCurso ? 'font-medium text-warn' : 'font-medium text-ink')}>
                        {t.dias == null ? 'Faltan fechas' : t.revisar ? 'Revisar fechas' : t.enCurso ? `${t.dias} días y corriendo` : `${t.dias} días`}
                      </span>
                    </li>
                  ))}
                </ul>
              </Surface>
            </section>
          )}
          <section>
            <h2 className="mb-3 font-serif text-[24px] text-ink">Otras fotos y archivos</h2>
            <Surface className="p-4">
              <Archivos destino={{ obraId: o.id }} archivos={sueltos} />
            </Surface>
          </section>
          <section>
            <h2 className="mb-3 font-serif text-[24px] text-ink">Bitácora</h2>
            <div className="mb-6">
              <Composer destino={{ obraId: o.id }} hoy={hoy} />
            </div>
            <Bitacora items={historial} />
          </section>
          {o.notas && (
            <Surface>
              <SurfaceHeader titulo="Notas" />
              <p className="whitespace-pre-line px-5 py-4 text-[14px] leading-relaxed text-ink-2">{o.notas}</p>
            </Surface>
          )}
        </div>
      </div>
    </div>
  )
}
