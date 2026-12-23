'use client'

import { useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Lock } from 'lucide-react'
import { Panel } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Field, Input, Textarea } from '@/components/ui/field'
import { useToast } from '@/components/ui/toast'
import { Segmentado } from '@/components/forms/segmentado'
import { Archivos } from '@/components/comun/archivos'
import { usePuedeEditar } from '@/components/shell/permisos'
import { fijarMontaje, guardarEtapa, type EtapaInput } from '@/lib/actions/obras'
import { DOCUMENTOS_ETAPA, ETAPA, ETAPAS_SENSIBLES, HITOS, type Responsable } from '@/lib/dominio'
import type { Archivo, Etapa } from '@/lib/db/schema'
import { archivoDeEquipo, esComun } from '@/lib/equipos'

const ESTADOS = [
  { valor: 'pendiente' as const, label: 'Pendiente' },
  { valor: 'en_curso' as const, label: 'En curso' },
  { valor: 'completa' as const, label: 'Completa' },
]

export const TONO_RESPONSABLE: Record<Responsable, string> = {
  ADS: 'text-accent',
  Cliente: 'text-warn',
  Proveedor: 'text-ink-2',
}

/**
 * La carpeta de una etapa: se abre con ?etapa=N desde el recorrido o desde «Carpeta de la obra».
 * Cualquier etapa, en cualquier estado: así se cargan obras que ya venían avanzadas.
 */
type Props = {
  obraId: string
  etapas: Etapa[]
  hitos: Record<string, string>
  archivos: Archivo[]
  montador: string | null
  montadores: string[]
  hoy: string
  equipo: number
  nEquipos: number
}

export function EtapaDetalle(props: Props) {
  const params = useSearchParams()
  const orden = Number(params.get('etapa')) || null
  const etapa = props.etapas.find((e) => e.orden === orden)
  // La key reinicia el formulario al abrir cada etapa (y no en cada refresh, para no pisar lo que se está escribiendo).
  return etapa ? <Carpeta key={etapa.id} etapa={etapa} {...props} /> : null
}

function Carpeta({ etapa, obraId, etapas, hitos, archivos, montador, montadores, hoy, equipo, nEquipos }: Props & { etapa: Etapa }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const toast = useToast()
  const puedeEditar = usePuedeEditar()
  const [pendiente, start] = useTransition()
  const [f, setF] = useState<Required<EtapaInput>>(() => ({
    estado: etapa.estado as EtapaInput['estado'],
    fechaInicio: etapa.fechaInicio ?? '',
    fechaFin: etapa.fechaFin ?? '',
    notas: etapa.notas ?? '',
    hitos: Object.fromEntries(HITOS.filter((h) => h.etapa === etapa.orden).map((h) => [h.clave, hitos[h.clave] ?? ''])),
  }))
  const [nombreMontador, setNombreMontador] = useState(montador ?? '')
  const [error, setError] = useState<string>()

  function cerrar() {
    const p = new URLSearchParams(params)
    p.delete('etapa')
    router.replace(p.size ? `${pathname}?${p}` : pathname, { scroll: false })
  }

  function guardar() {
    setError(undefined)
    start(async () => {
      const r = await guardarEtapa(obraId, etapa.orden, f, equipo)
      if (!r.ok) return setError(r.error)
      if (etapa.orden === ETAPA.montaje && nombreMontador.trim() !== (montador ?? '')) {
        const m = await fijarMontaje(obraId, { inicio: f.fechaInicio, montador: nombreMontador, equipo })
        if (!m.ok) return setError(m.error)
      }
      toast(`${etapa.nombre}: guardado`)
      cerrar()
      router.refresh()
    })
  }

  const docs = DOCUMENTOS_ETAPA[etapa.orden] ?? []
  const propios = archivos.filter((a) => archivoDeEquipo(a, etapa.orden, equipo))
  const propia = nEquipos > 1 && !esComun(etapa.orden)
  const final = etapa.orden === ETAPA.final
  const sinTipo = propios.filter((a) => !docs.some((d) => d.clave === a.categoria))
  const hitosEtapa = HITOS.filter((h) => h.etapa === etapa.orden)

  return (
    <Panel
      abierto
      onCerrar={cerrar}
      variante="hoja"
      titulo={propia ? `${etapa.nombre} · Ascensor ${equipo}` : etapa.nombre}
      descripcion={`Etapa ${etapa.orden} de ${etapas.length}${nEquipos > 1 ? (propia ? ` · sólo del Ascensor ${equipo}` : ' · común a todos los ascensores') : ''}`}
      pie={
        puedeEditar ? (
          <>
            {error && <p className="mr-auto text-[13px] text-bad">{error}</p>}
            <Button variante="ghost" onClick={cerrar}>
              Cancelar
            </Button>
            <Button variante="primary" onClick={guardar} cargando={pendiente}>
              Guardar
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-7">
        <fieldset disabled={!puedeEditar} className="flex min-w-0 flex-col gap-4">
          <Field label="Estado">
            <Segmentado etiqueta="Estado de la etapa" valor={f.estado} onChange={(estado) => setF({ ...f, estado, fechaFin: estado === 'completa' && final ? f.fechaFin || hoy : f.fechaFin })} opciones={ESTADOS} className="w-full" />
          </Field>
          {final && f.estado === 'completa' && (
            <Field label={propia ? `Fecha de entrega del Ascensor ${equipo}` : 'Fecha de entrega final'} htmlFor="ed-fin" hint="Es la fecha de terminación de la obra.">
              <Input id="ed-fin" type="date" value={f.fechaFin} max={hoy} onChange={(e) => setF({ ...f, fechaFin: e.target.value })} className="w-48" />
            </Field>
          )}

          {etapa.orden === ETAPA.montaje && (
            <Field label="Montador" htmlFor="ed-mont">
              <Input id="ed-mont" list="ed-montadores" value={nombreMontador} onChange={(e) => setNombreMontador(e.target.value)} />
              <datalist id="ed-montadores">
                {montadores.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Field>
          )}

          {hitosEtapa.length > 0 && (
            <div className="rounded-control border border-line bg-subtle/60 p-3.5">
              <p className="kicker mb-3">Fechas clave · para ver de dónde viene cada demora</p>
              <div className="flex flex-col gap-3">
                {hitosEtapa.map((h) => (
                  <div key={h.clave} className="flex items-center justify-between gap-3">
                    <label htmlFor={`ed-h-${h.clave}`} className="text-[13.5px] text-ink-2">
                      {h.nombre}
                      <span className={`ml-1.5 text-[12px] font-medium ${TONO_RESPONSABLE[h.responsable]}`}>{h.responsable}</span>
                    </label>
                    <Input
                      id={`ed-h-${h.clave}`}
                      type="date"
                      max={hoy}
                      value={f.hitos[h.clave] ?? ''}
                      onChange={(e) => setF({ ...f, hitos: { ...f.hitos, [h.clave]: e.target.value } })}
                      className="w-44 shrink-0"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <Field label="Comentario de la etapa" htmlFor="ed-notas">
            <Textarea id="ed-notas" rows={2} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder={puedeEditar ? 'Opcional' : ''} />
          </Field>
        </fieldset>

        <div className="flex flex-col gap-5">
          <h3 className="font-serif text-[19px] text-ink">Documentos</h3>
          {(ETAPAS_SENSIBLES as readonly number[]).includes(etapa.orden) && (
            <p className="flex items-start gap-2 rounded-control bg-warn-soft px-3 py-2.5 text-[13px] text-warn">
              <Lock className="mt-0.5 size-3.5 shrink-0" />
              Documentación delicada: subila sólo con autorización.
            </p>
          )}
          {docs.map((d) => (
            <div key={d.clave}>
              <p className="mb-2 text-[13.5px] font-medium text-ink-2">{d.nombre}</p>
              <Archivos destino={{ obraId }} archivos={propios.filter((a) => a.categoria === d.clave)} carpeta={{ etapa: etapa.orden, documento: d.clave, equipo: propia ? equipo : undefined }} compacto />
            </div>
          ))}
          {sinTipo.length > 0 && (
            <div>
              <p className="mb-2 text-[13.5px] font-medium text-ink-2">Otros</p>
              <Archivos destino={{ obraId }} archivos={sinTipo} carpeta={{ etapa: etapa.orden, equipo: propia ? equipo : undefined }} compacto />
            </div>
          )}
        </div>
      </div>
    </Panel>
  )
}
