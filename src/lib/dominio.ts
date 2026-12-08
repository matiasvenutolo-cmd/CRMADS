// Etapas validadas con Gerardo (nov 2026) y ajustadas con Fabricio (dic 2026). Cada obra
// guarda su propia copia por orden; los nombres se actualizan por migración.
export const ETAPAS_OBRA = [
  'Contrato y pagos',
  'Replanteo',
  'Planos de proyecto',
  'Compras y fabricación',
  'Condiciones de inicio de obra',
  'Entrega de materiales en obra',
  'Montaje',
  'Pruebas y puesta en marcha',
  'Entrega final',
] as const

/** Orden de las etapas que tienen comportamiento propio. */
export const ETAPA = { pago: 1, replanteo: 2, planos: 3, compras: 4, civil: 5, entrega: 6, montaje: 7, pruebas: 8, final: 9 } as const

/** Qué fecha se pide al completar cada etapa. */
export const FECHA_DE_ETAPA: Record<number, string> = {
  1: 'Fecha',
  2: 'Fecha del replanteo',
  3: 'Aprobación de los planos por el cliente',
  4: 'Materiales listos',
  5: 'Fecha de la verificación',
  6: 'Fecha de entrega en obra',
  7: 'Fin del montaje',
  8: 'Fecha de puesta en marcha',
  9: 'Fecha de entrega final',
}

// ── La carpeta de la obra ──────────────────────────────────────────
// Lo que Fabricio guarda hoy en la carpeta física, etapa por etapa.

/** Documentos que lleva cada etapa (clave → nombre). */
export const DOCUMENTOS_ETAPA: Record<number, { clave: string; nombre: string }[]> = {
  1: [
    { clave: 'presupuesto_firmado', nombre: 'Presupuesto firmado por el cliente' },
    { clave: 'facturas', nombre: 'Facturas' },
    { clave: 'recibos', nombre: 'Recibos' },
    { clave: 'acuerdos', nombre: 'Acuerdos y otros' },
  ],
  2: [{ clave: 'replanteo', nombre: 'Replanteo' }],
  3: [
    { clave: 'planos_ads', nombre: 'Planos ADS enviados al cliente' },
    { clave: 'aprobacion_cliente', nombre: 'Aprobación del cliente' },
  ],
  4: [
    { clave: 'mail_compra', nombre: 'Mail de compra' },
    { clave: 'aprobacion_proveedor', nombre: 'Aprobación de planos al proveedor' },
    { clave: 'pedido', nombre: 'Pedido (detalle de materiales)' },
  ],
  5: [{ clave: 'mensajes_cliente', nombre: 'Mensajes con el cliente' }],
  6: [{ clave: 'remitos', nombre: 'Remitos' }],
  7: [
    { clave: 'planos_montaje', nombre: 'Planos definitivos del montaje' },
    { clave: 'fotos_problemas', nombre: 'Fotos de problemas en obra' },
  ],
  8: [{ clave: 'inspeccion', nombre: 'Inspección del equipo' }],
  9: [{ clave: 'acta_entrega', nombre: 'Acta de entrega' }],
}

/** Etapas con documentación delicada: se sube sólo con autorización. */
/** Fecha clave que coincide con el cierre de la etapa: al completarla se completa sola si estaba vacía. */
export const HITO_DE_CIERRE: Record<number, string> = { 2: 'replanteo', 3: 'planos_aprobados', 5: 'condiciones_obra', 6: 'materiales_entregados' }

export const ETAPAS_SENSIBLES = [ETAPA.pago]

export function nombreDocumento(etapa: number | null | undefined, clave: string | null | undefined) {
  if (!etapa || !clave) return null
  return DOCUMENTOS_ETAPA[etapa]?.find((d) => d.clave === clave)?.nombre ?? null
}

export type Responsable = 'ADS' | 'Cliente' | 'Proveedor'

/** Fechas clave de la obra: con ellas se ve de qué lado estuvo cada demora. */
export const HITOS: { clave: string; etapa: number; nombre: string; responsable: Responsable }[] = [
  { clave: 'replanteo', etapa: 2, nombre: 'Replanteo realizado', responsable: 'ADS' },
  { clave: 'planos_enviados', etapa: 3, nombre: 'Planos enviados al cliente', responsable: 'ADS' },
  { clave: 'planos_aprobados', etapa: 3, nombre: 'Aprobación del cliente', responsable: 'Cliente' },
  { clave: 'mail_compra', etapa: 4, nombre: 'Mail de compra al proveedor', responsable: 'ADS' },
  { clave: 'aprobacion_proveedor', etapa: 4, nombre: 'Aprobación de planos al proveedor', responsable: 'ADS' },
  { clave: 'condiciones_obra', etapa: 5, nombre: 'Obra en condiciones de inicio', responsable: 'Cliente' },
  { clave: 'materiales_entregados', etapa: 6, nombre: 'Materiales entregados en obra', responsable: 'Proveedor' },
]

/**
 * Tramos entre fechas clave y quién es responsable de cada uno.
 * Responde la pregunta de Fabricio: ¿el retraso fue nuestro, del cliente o del proveedor?
 */
export const TRAMOS: { desde: string; hasta: string; nombre: string; responsable: Responsable; soloSiPositivo?: boolean }[] = [
  { desde: 'inicio', hasta: 'replanteo', nombre: 'Replantear', responsable: 'ADS' },
  { desde: 'replanteo', hasta: 'planos_enviados', nombre: 'Hacer y enviar los planos', responsable: 'ADS' },
  { desde: 'planos_enviados', hasta: 'planos_aprobados', nombre: 'El cliente aprueba los planos', responsable: 'Cliente' },
  { desde: 'planos_aprobados', hasta: 'mail_compra', nombre: 'Comprar el kit', responsable: 'ADS' },
  { desde: 'mail_compra', hasta: 'aprobacion_proveedor', nombre: 'Aprobar los planos al proveedor', responsable: 'ADS' },
  { desde: 'aprobacion_proveedor', hasta: 'materiales_entregados', nombre: 'El proveedor entrega los materiales', responsable: 'Proveedor' },
  { desde: 'materiales_entregados', hasta: 'condiciones_obra', nombre: 'Esperar las condiciones de obra', responsable: 'Cliente', soloSiPositivo: true },
]

export const MEDIOS_PAGO = ['Transferencia', 'Efectivo', 'Cheque', 'Canje', 'Otro'] as const

export const MUNICIPAL = { no: 'No corresponde', si: 'A cargo de ADS' } as const

export const TIPOLOGIAS = [
  'Ascensor electromecánico',
  'Ascensor hidráulico',
  'Sin sala de máquinas',
  'Monta vehículos',
  'Monta camillas',
  'Montacargas',
  'Monta platos / papeles',
] as const

export const LOCALIDADES_SUGERIDAS = ['CABA', 'Lanús Oeste', 'Lanús Este', 'Banfield', 'Avellaneda', 'Lomas de Zamora', 'Quilmes', 'Villa Gesell', 'Mar del Plata', 'Pinamar']

export const ESTADOS_PRESUPUESTO = {
  borrador: { label: 'Borrador', color: 'var(--color-ink-3)' },
  enviado: { label: 'Enviado', color: 'var(--color-accent)' },
  negociacion: { label: 'En negociación', color: 'var(--color-teal)' },
  ganado: { label: 'Ganado', color: 'var(--color-ok)' },
  perdido: { label: 'Perdido', color: 'var(--color-bad)' },
} as const
export type EstadoPresupuesto = keyof typeof ESTADOS_PRESUPUESTO
export const ESTADOS_ACTIVOS: EstadoPresupuesto[] = ['borrador', 'enviado', 'negociacion']

export const MOTIVOS_PERDIDA = ['Precio', 'Plazo de entrega', 'Eligió otra empresa', 'Obra postergada o cancelada', 'Otro'] as const

export const TIPOS_CONTACTO = {
  nota: 'Nota',
  llamada: 'Llamada',
  whatsapp: 'WhatsApp',
  mail: 'Mail',
  visita: 'Visita',
} as const
export type TipoContacto = keyof typeof TIPOS_CONTACTO

export const MONEDAS = ['ARS', 'USD'] as const
export type Moneda = (typeof MONEDAS)[number]

export function codigoPresupuesto(numero: number) {
  return `P-${String(numero).padStart(4, '0')}`
}
/** Número interno de ADS si está cargado ("ADS 8608", "ADS 8608-B"); si no, el código del sistema. */
export function etiquetaPresupuesto(p: { numero: number; numeroAds?: string | null; version?: string | null }) {
  const sufijo = p.version ? `-${p.version}` : ''
  return p.numeroAds ? `ADS ${p.numeroAds}${sufijo}` : `${codigoPresupuesto(p.numero)}${sufijo}`
}

/** Letra de la versión siguiente: original → B → C… */
export function siguienteVersion(actual: string | null | undefined) {
  return actual ? String.fromCharCode(actual.charCodeAt(0) + 1) : 'B'
}

/** "ADS 8608", "ads-8608", "8608" → "8608". */
export function normalizarNumeroAds(v: string | null | undefined): string | null {
  const t = (v ?? '').trim().replace(/^ads[\s\-_.]*/i, '').trim()
  return t ? t.toUpperCase() : null
}

/** Busca un número ADS en el nombre de un archivo ("ADS 8608.xls" → "8608"). */
export function numeroAdsDeArchivo(nombre: string): string | null {
  const m = nombre.match(/ads[\s\-_.]*(\d{3,6})/i)
  return m ? m[1] : null
}

/** La velocidad se carga en m/s; si es sólo un número, se le agrega la unidad. */
export function velocidadLegible(v: string | null | undefined): string | null {
  if (!v) return null
  return /^\d+([.,]\d+)?$/.test(v.trim()) ? `${v.trim().replace('.', ',')} m/s` : v
}

export function codigoObra(numero: number) {
  return `O-${String(numero).padStart(4, '0')}`
}
