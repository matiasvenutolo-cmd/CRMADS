import 'server-only'
import path from 'node:path'
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer'
import { calcular, CATEGORIAS, formatoMoneda, redondear, TIPOS_EQUIPO, type Cotizacion } from './modelo'
import { fechaCarta } from './documento'

// Planilla de costos: cómo se llegó al precio, para revisarlo con Gerardo cuando el cliente
// pide descuento (lo que antes hacían imprimiendo el Excel). Es de uso interno.

const AZUL = '#023D80'
const NARANJA = '#FAA61A'
const GRIS = '#5C6875'
const TINTA = '#23272B'
const LINEA = '#D8E0E7'
const FONDO = '#F2F5F8'
const MAL = '#B42318'

const s = StyleSheet.create({
  pagina: { paddingTop: 34, paddingBottom: 44, paddingHorizontal: 40, fontFamily: 'Helvetica', fontSize: 8.8, color: TINTA, lineHeight: 1.35 },
  cabeza: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', borderBottomWidth: 1.5, borderBottomColor: NARANJA, paddingBottom: 10, marginBottom: 12 },
  logo: { width: 52, height: 29 },
  interno: { fontSize: 7.5, color: MAL, fontFamily: 'Helvetica-Bold', letterSpacing: 1, textTransform: 'uppercase', textAlign: 'right' },
  titulo: { fontFamily: 'Helvetica-Bold', fontSize: 15, color: AZUL },
  sub: { color: GRIS, marginTop: 2 },
  datos: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: FONDO, borderRadius: 4, padding: 8, marginBottom: 12 },
  dato: { width: '25%', paddingVertical: 2 },
  datoK: { fontSize: 6.8, color: GRIS, textTransform: 'uppercase', letterSpacing: 0.6 },
  datoV: { fontFamily: 'Helvetica-Bold', fontSize: 9 },
  seccion: { fontFamily: 'Helvetica-Bold', fontSize: 8.4, color: AZUL, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 8, marginBottom: 4 },
  th: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: TINTA, paddingBottom: 3, fontFamily: 'Helvetica-Bold', fontSize: 7, color: GRIS, textTransform: 'uppercase' },
  tr: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: LINEA, paddingVertical: 3 },
  cCat: { width: '17%', color: GRIS, fontSize: 7.6 },
  cItem: { width: '38%' },
  cNum: { width: '11%', textAlign: 'right' },
  cSub: { width: '14%', textAlign: 'right', fontFamily: 'Helvetica-Bold' },
  cMarca: { width: '9%', textAlign: 'center', fontSize: 7.2, color: GRIS },
  paso: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: LINEA },
  pasoFuerte: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: TINTA, fontFamily: 'Helvetica-Bold' },
  final: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: AZUL, color: 'white', padding: 7, borderRadius: 4, marginTop: 6, fontFamily: 'Helvetica-Bold', fontSize: 11 },
  dos: { flexDirection: 'row', gap: 16 },
  col: { flex: 1 },
  nota: { color: GRIS, fontSize: 7.4, marginTop: 4 },
  notas: { borderWidth: 0.8, borderColor: LINEA, borderRadius: 4, height: 70, marginTop: 4 },
  pie: { position: 'absolute', top: 806, left: 40, right: 40, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7, color: GRIS },
})

// Helvetica no tiene «→» (los fletes del catálogo lo usan).
const sinFlechas = (t: string) => t.replace(/\s*→\s*/g, ' > ')

const DESCUENTOS = [0, 3, 5, 7, 10, 12, 15]

function Planilla({ c, numero, cliente, obra }: { c: Cotizacion; numero: string; cliente: string; obra: string }) {
  const r = calcular(c)
  const plata = (v: number) => formatoMoneda(v, c.moneda ?? 'USD')
  const pct = (v: number) => `${Math.round(v * 1000) / 10}%`
  const factor = (c.actualizacion || 1) * (c.coeficiente || 1)
  const logo = path.join(process.cwd(), 'public/logo/ads-logo.png')
  return (
    <Document title={`Planilla de costos ${numero}`} author="Ascensores del Sur">
      <Page size="A4" style={s.pagina}>
        <View style={s.cabeza}>
          <View>
            <Text style={s.titulo}>Planilla de costos · {numero}</Text>
            <Text style={s.sub}>{cliente}{obra ? ` · ${obra}` : ''}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <Image src={logo} style={s.logo} />
            <Text style={[s.interno, { marginTop: 6 }]}>Uso interno · no enviar al cliente</Text>
          </View>
        </View>

        <View style={s.datos}>
          {[
            ['Formato', TIPOS_EQUIPO[c.tipo] ?? c.tipo],
            ['Equipos', String(r.cantidad)],
            ['Paradas', String(c.paradas)],
            ['Fecha', fechaCarta(c.encabezado.fecha)],
          ].map(([k, v]) => (
            <View key={k} style={s.dato}>
              <Text style={s.datoK}>{k}</Text>
              <Text style={s.datoV}>{v}</Text>
            </View>
          ))}
        </View>

        <Text style={s.seccion}>Costos por equipo</Text>
        <View style={s.th}>
          <Text style={s.cCat}>Rubro</Text>
          <Text style={s.cItem}>Ítem</Text>
          <Text style={s.cNum}>Cant.</Text>
          <Text style={s.cNum}>Unitario</Text>
          <Text style={s.cSub}>Subtotal</Text>
          <Text style={s.cMarca}>Margen</Text>
        </View>
        {c.tipo !== 'adicional' || c.base.precio ? (
          <View style={s.tr} wrap={false}>
            <Text style={s.cCat}>Precio de lista</Text>
            <Text style={s.cItem}>{sinFlechas(c.base.detalle) || 'Precio base de lista'} · desc. proveedor × {c.base.descuento}</Text>
            <Text style={s.cNum}>1</Text>
            <Text style={s.cNum}>{plata(c.base.precio)}</Text>
            <Text style={s.cSub}>{plata(r.base)}</Text>
            <Text style={s.cMarca}>sí</Text>
          </View>
        ) : null}
        {c.lineas.map((l) => (
          <View key={l.id} style={s.tr} wrap={false}>
            <Text style={s.cCat}>{CATEGORIAS[l.categoria]}</Text>
            <Text style={s.cItem}>{sinFlechas(l.nombre)}</Text>
            <Text style={s.cNum}>{l.cantidad}</Text>
            <Text style={s.cNum}>{plata(l.costo)}</Text>
            <Text style={s.cSub}>{plata(l.cantidad * l.costo)}</Text>
            <Text style={s.cMarca}>{l.sinMargen ? 'no' : 'sí'}</Text>
          </View>
        ))}

        <View style={[s.dos, { marginTop: 10 }]}>
          <View style={s.col}>
            <Text style={s.seccion}>Cómo se llega al precio</Text>
            <View style={s.paso}>
              <Text>Subtotal con margen</Text>
              <Text>{plata(r.subtotal)}</Text>
            </View>
            <View style={s.paso}>
              <Text>× Actualización {c.actualizacion} × Coeficiente {c.coeficiente}</Text>
              <Text>× {Math.round(factor * 10000) / 10000}</Text>
            </View>
            <View style={s.paso}>
              <Text>= Con coeficiente</Text>
              <Text>{plata(r.conCoeficiente)}</Text>
            </View>
            {r.sinMargen > 0 && (
              <View style={s.paso}>
                <Text>+ Sin margen (se suma al final)</Text>
                <Text>{plata(r.sinMargen)}</Text>
              </View>
            )}
            {c.descuentoComercial > 0 && (
              <View style={s.paso}>
                <Text>− Descuento comercial {c.descuentoComercial}%</Text>
                <Text>{plata(r.bruto * (c.descuentoComercial / 100))}</Text>
              </View>
            )}
            <View style={s.pasoFuerte}>
              <Text>Precio sugerido (redondeo a {c.redondeo})</Text>
              <Text>{plata(r.sugerido)}</Text>
            </View>
            <View style={s.final}>
              <Text>Precio por equipo{c.precioManual ? ' (final manual)' : ''}</Text>
              <Text>{plata(r.unitario)}</Text>
            </View>
            {r.cantidad > 1 && <Text style={[s.nota, { fontFamily: 'Helvetica-Bold', color: TINTA }]}>Total {r.cantidad} equipos: {plata(r.total)}</Text>}
          </View>

          <View style={s.col}>
            <Text style={s.seccion}>Resultado por equipo</Text>
            <View style={s.paso}>
              <Text>Costo total</Text>
              <Text>{plata(r.costo)}</Text>
            </View>
            <View style={s.paso}>
              <Text>Precio</Text>
              <Text>{plata(r.unitario)}</Text>
            </View>
            <View style={s.pasoFuerte}>
              <Text>Margen</Text>
              <Text style={r.margen < 0 ? { color: MAL } : {}}>
                {plata(r.margen)} · {pct(r.margenPct)}
              </Text>
            </View>
            {(Object.keys(CATEGORIAS) as (keyof typeof CATEGORIAS)[])
              .filter((k) => r.porCategoria[k])
              .map((k) => (
                <View key={k} style={s.paso}>
                  <Text style={{ color: GRIS }}>{CATEGORIAS[k]}</Text>
                  <Text style={{ color: GRIS }}>{plata(r.porCategoria[k])}</Text>
                </View>
              ))}
          </View>
        </View>

        <Text style={[s.seccion, { marginTop: 14 }]}>Si el cliente pide descuento</Text>
        <View style={s.th}>
          <Text style={{ width: '16%' }}>Descuento</Text>
          <Text style={{ width: '24%', textAlign: 'right' }}>Precio por equipo</Text>
          <Text style={{ width: '20%', textAlign: 'right' }}>Total</Text>
          <Text style={{ width: '22%', textAlign: 'right' }}>Margen</Text>
          <Text style={{ width: '18%', textAlign: 'right' }}>Margen %</Text>
        </View>
        {DESCUENTOS.map((d) => {
          const precio = redondear(r.unitario * (1 - d / 100), c.redondeo)
          const margen = precio - r.costo
          return (
            <View key={d} style={[s.tr, d === 0 ? { backgroundColor: FONDO } : {}]} wrap={false}>
              <Text style={{ width: '16%' }}>{d === 0 ? 'Sin descuento' : `${d}%`}</Text>
              <Text style={{ width: '24%', textAlign: 'right', fontFamily: 'Helvetica-Bold' }}>{plata(precio)}</Text>
              <Text style={{ width: '20%', textAlign: 'right' }}>{plata(precio * r.cantidad)}</Text>
              <Text style={{ width: '22%', textAlign: 'right', color: margen < 0 ? MAL : TINTA }}>{plata(margen)}</Text>
              <Text style={{ width: '18%', textAlign: 'right', color: margen < 0 ? MAL : TINTA }}>{precio > 0 ? pct(margen / precio) : '—'}</Text>
            </View>
          )
        })}
        <Text style={s.nota}>Descuentos calculados sobre el precio por equipo, con el mismo redondeo. El costo no cambia.</Text>

        <Text style={[s.seccion, { marginTop: 14 }]}>Notas de la revisión</Text>
        <View style={s.notas} />

        <View style={s.pie} fixed>
          <Text>Planilla de costos {numero} · uso interno</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
}

export function planillaCostosPdf(c: Cotizacion, info: { numero: string; cliente: string; obra: string }) {
  return renderToBuffer(<Planilla c={c} {...info} />)
}
