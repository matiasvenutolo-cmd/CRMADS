import 'server-only'
import path from 'node:path'
import { Document, Image, Link, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer'
import { SITIO_WEB, type DocumentoCotizacion } from './documento'

const AZUL = '#023D80'
const NARANJA = '#FAA61A'
const GRIS = '#5C6875'
const TINTA = '#23272B'
const LINEA = '#D8E0E7'

// El interlineado va en cada bloque del cuerpo y NO en la página: react-pdf 4.3 lo vuelve a multiplicar por el
// tamaño de letra en cada página para los textos con «render» (el número de página) y desde la página 11 falla.
// Va siempre junto con el tamaño de letra: si falta, la librería lo calcula sobre 18 pt.
const INTERLINEADO = 1.45
const CUERPO = { fontSize: 9.4, lineHeight: INTERLINEADO }

const s = StyleSheet.create({
  pagina: { paddingTop: 118, paddingBottom: 140, paddingHorizontal: 54, fontFamily: 'Helvetica', fontSize: 9.4, color: TINTA },
  // Encabezado y pie: las mismas imágenes que usan los Word de ADS.
  header: { position: 'absolute', top: 22, left: 54, right: 54 },
  membrete: { width: 487, height: 79.6 },
  // react-pdf no ubica bien «bottom» en elementos fijos: se posiciona desde arriba.
  footer: { position: 'absolute', top: 716, left: 54, right: 54 },
  pieLinea: { flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: GRIS, marginBottom: 4 },
  pieImagen: { position: 'absolute', top: 732, left: 77.5, width: 440, height: 101.2 },
  web: { ...CUERPO, marginTop: 4, marginBottom: 6, color: GRIS },
  webLink: { fontFamily: 'Helvetica-Bold', color: AZUL, textDecoration: 'none' },
  arriba: { ...CUERPO, flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  fecha: { color: GRIS },
  numeroCaja: { alignItems: 'flex-end' },
  numeroLabel: { fontSize: 7.5, color: GRIS, letterSpacing: 1, textTransform: 'uppercase' },
  numero: { fontFamily: 'Helvetica-Bold', fontSize: 15, color: AZUL, marginTop: 2 },
  senores: { color: GRIS },
  cliente: { fontFamily: 'Helvetica-Bold', fontSize: 11.5, marginTop: 1 },
  referencia: { ...CUERPO, marginTop: 14, marginBottom: 12, paddingLeft: 9, borderLeftWidth: 2.5, borderLeftColor: NARANJA },
  titulo: { lineHeight: INTERLINEADO, fontFamily: 'Helvetica-Bold', fontSize: 9.6, color: AZUL, letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 12, marginBottom: 4 },
  parrafo: { ...CUERPO, marginBottom: 5, textAlign: 'justify' },
  negrita: { fontFamily: 'Helvetica-Bold' },
  fila: { ...CUERPO, flexDirection: 'row', borderBottomWidth: 0.6, borderBottomColor: LINEA, paddingVertical: 3.2 },
  filaK: { width: '40%', fontFamily: 'Helvetica-Bold', fontSize: 8, color: GRIS, textTransform: 'uppercase', paddingRight: 8 },
  filaV: { width: '60%' },
  precio: { ...CUERPO, backgroundColor: '#E6EEF8', borderLeftWidth: 3, borderLeftColor: AZUL, padding: 9, marginBottom: 6 },
  precioMonto: { fontFamily: 'Helvetica-Bold', fontSize: 14, color: AZUL, marginBottom: 3 },
  dato: { ...CUERPO, flexDirection: 'row', marginTop: 5 },
  datoK: { fontFamily: 'Helvetica-Bold', color: AZUL, width: 130, fontSize: 8.6, textTransform: 'uppercase' },
  datoV: { flex: 1 },
})

function Documento({ doc }: { doc: DocumentoCotizacion }) {
  const encabezado = path.join(process.cwd(), 'public/logo/membrete-encabezado.png')
  const pie = path.join(process.cwd(), 'public/logo/membrete-pie.png')
  return (
    <Document title={`Presupuesto ${doc.numero}`} author="Ascensores del Sur">
      <Page size="A4" style={s.pagina}>
        <View style={s.header} fixed>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={encabezado} style={s.membrete} />
        </View>
        <View style={s.footer} fixed>
          <View style={s.pieLinea}>
            <Link src={`https://${SITIO_WEB}`} style={{ color: AZUL, textDecoration: 'none' }}>{SITIO_WEB}</Link>
            <Text render={({ pageNumber, totalPages }) => `Presupuesto ${doc.numero} · Página ${pageNumber} de ${totalPages}`} />
          </View>
        </View>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <Image src={pie} style={s.pieImagen} fixed />

        <View style={s.arriba}>
          <View>
            <Text style={s.fecha}>{doc.lugarFecha}</Text>
            <Text style={[s.senores, { marginTop: 14 }]}>Señores:</Text>
            <Text style={s.cliente}>{doc.cliente}</Text>
            {doc.atencion ? <Text>Atte. {doc.atencion}</Text> : null}
          </View>
          <View style={s.numeroCaja}>
            <Text style={s.numeroLabel}>Presupuesto Nº</Text>
            <Text style={s.numero}>{doc.numero}</Text>
          </View>
        </View>
        <View style={s.referencia}>
          <Text>
            <Text style={s.negrita}>Referencia: </Text>
            {doc.referencia}
          </Text>
        </View>

        {doc.bloques.map((b, i) => {
          if (b.t === 'titulo') return <Text key={i} style={s.titulo} minPresenceAhead={40}>{b.texto}</Text>
          if (b.t === 'parrafo') return <Text key={i} style={[s.parrafo, b.negrita ? s.negrita : {}]}>{b.texto}</Text>
          if (b.t === 'salto') return <View key={i} break />
          if (b.t === 'web')
            return (
              <Text key={i} style={s.web}>
                {b.texto}
                <Link src={`https://${b.sitio}`} style={s.webLink}>{b.sitio}</Link>
              </Text>
            )
          if (b.t === 'precio')
            return (
              <View key={i} style={s.precio} wrap={false}>
                <Text style={s.precioMonto}>{b.monto}</Text>
                <Text>{b.texto}</Text>
              </View>
            )
          if (b.t === 'dato')
            return (
              <View key={i} style={s.dato} wrap={false}>
                <Text style={s.datoK}>{b.etiqueta}</Text>
                <Text style={s.datoV}>{b.valor}</Text>
              </View>
            )
          return (
            <View key={i} style={{ marginBottom: 4 }}>
              {b.filas.map(([k, v], j) => (
                <View key={j} style={s.fila} wrap={false}>
                  <Text style={s.filaK}>{k}</Text>
                  <Text style={s.filaV}>{v}</Text>
                </View>
              ))}
            </View>
          )
        })}
      </Page>
    </Document>
  )
}

export function documentoPdf(doc: DocumentoCotizacion) {
  return renderToBuffer(<Documento doc={doc} />)
}
