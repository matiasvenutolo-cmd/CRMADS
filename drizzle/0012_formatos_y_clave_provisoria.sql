ALTER TABLE "usuarios" ADD COLUMN "debe_cambiar_password" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Formatos por tipo de equipo (pedido de Fabricio, 23/12): cada formato con su ficha y sus textos,
-- armados con los Word ADS-8659 (hidráulico), ADS-8649 (monta vehículos), ADS-8625 (monta platos).
-- Los textos de hidráulico dejan de compartirse con monta vehículos y monta platos.
UPDATE "cotizador_textos" SET "tipos" = ARRAY['hidraulico'] WHERE "tipos" @> ARRAY['hidraulico']::text[];
--> statement-breakpoint
-- Versiones repetidas que sólo cambiaban una tilde, una coma o un artículo.
DELETE FROM "cotizador_textos" WHERE left("id"::text, 8) IN ('aabfdca0','583f539f','830d5d9f','2d47a7eb','fdab66fa','4f70d6a9','e11e267d','814a95f3');
--> statement-breakpoint
-- Títulos cortos para elegir la versión sin leer todo el texto.
UPDATE "cotizador_textos" SET "variante" = v.titulo FROM (VALUES ('4e6efd60', $t$Botonera inoxidable (estándar)$t$), ('39070b35', $t$Botonera táctil de vidrio templado$t$), ('96cc3a48', $t$Botonera inoxidable, parada de emergencia opcional$t$), ('560a201a', $t$Con llave de parar opcional$t$), ('609acf9f', $t$Con llave de parar$t$), ('98dd0be5', $t$Cabina chapa con detalles inox 441$t$), ('14b94df4', $t$Cabina inox 430 completa$t$), ('38fdebfe', $t$Cabina inox 441 completa$t$), ('55e2ec34', $t$Cabina chapa con detalles inox 430$t$), ('c9220fa7', $t$Cabina chapa con detalles inox 441$t$), ('f6a79c4e', $t$Cabina inox 430 completa$t$), ('5a7e0556', $t$Panes de fundición$t$), ('46f313fa', $t$Panes de aglomerado$t$), ('c6640806', $t$Indicador alfanumérico$t$), ('db7a4cfa', $t$Indicador LCD color$t$), ('14466d76', $t$Coliza en contrapeso, ruedas en cabina$t$), ('1ed99b44', $t$Coliza autoalineable$t$), ('b344ccdf', $t$Certificación internacional (IRAM)$t$), ('069c8eb1', $t$Certificada RINA, fabricación ADSUR$t$), ('265c2ddf', $t$Certificada RINA$t$), ('534c57e2', $t$Progresivo$t$), ('4bb455bf', $t$Instantáneo$t$), ('6fdb56af', $t$Amortiguadores hidráulicos$t$), ('53abdd15', $t$A resortes$t$), ('03f741fb', $t$Inox 430 en todos los pisos$t$), ('8c219316', $t$Inox 441 en PB, epoxi en el resto$t$), ('45d94f3a', $t$Inox 441 en PB, epoxi alta resistencia en el resto$t$), ('0303a72f', $t$Inox 441 en todos los pisos$t$), ('1c3ac836', $t$Inox 441 en PB, epoxi en el resto$t$), ('ff66c5af', $t$LCD color en cabina y PB$t$), ('9258fe66', $t$Alfanumérico$t$)) AS v(id, titulo) WHERE left("cotizador_textos"."id"::text, 8) = v.id;
--> statement-breakpoint
UPDATE "cotizador_textos" SET "variante" = 'Texto estándar' WHERE left("id"::text, 8) NOT IN ('4e6efd60','39070b35','96cc3a48','560a201a','609acf9f','98dd0be5','14b94df4','38fdebfe','55e2ec34','c9220fa7','f6a79c4e','5a7e0556','46f313fa','c6640806','db7a4cfa','14466d76','1ed99b44','b344ccdf','069c8eb1','265c2ddf','534c57e2','4bb455bf','6fdb56af','53abdd15','03f741fb','8c219316','45d94f3a','0303a72f','1c3ac836','ff66c5af','9258fe66');
--> statement-breakpoint
INSERT INTO "cotizador_textos" ("grupo", "seccion", "tipos", "variante", "texto", "orden", "por_defecto") VALUES
('tecnica', $t$Nota$t$, ARRAY['hidraulico']::text[], $t$Relación 1:1 (hasta 3600 mm de recorrido)$t$, $t$*** El equipo hidráulico Relación 1:1 está preparado para salvar distancias no mayores a 3600 mm de recorrido. Si el recorrido fuese mayor, habrá que cotizar un equipo hidráulico Relación 2:1 el cual tiene un costo más elevado.$t$, 0, false),
('tecnica', $t$Nota$t$, ARRAY['monta_vehiculos']::text[], $t$Sin perforación ni encamisado$t$, $t$** En el presente presupuesto no se incluye perforación ni su correspondiente encamisado ni obra civil.$t$, 0, true),
('tecnica', $t$Cabina$t$, ARRAY['monta_vehiculos']::text[], $t$Monta coches, sin puerta en cabina$t$, $t$Tipo Monta coches. Panel del frente y fondo preparado para barrera multihaz (no lleva puerta en cabina). Panel Izquierdo y derecho en chapa de hierro doble decapada terminación pintura anti óxido calado para botonera aplicada. Paneles de 1500 mm de altura. Sin techo con artefactos embutidos en el bastidor. Piso de hierro antideslizante sobre plataforma de chapa plegada. Altura Interna cabina 2200 mm.

Incluye resistencia para central hidráulica y kit descenso por batería en caso de corte de suministro eléctrico.$t$, 1, true),
('tecnica', $t$Ubicación de la máquina$t$, ARRAY['monta_vehiculos']::text[], $t$Texto estándar$t$, $t$Al lado del pasadizo, a no más de 5 mts del pistón.$t$, 2, true),
('tecnica', $t$Artefactos de maniobra$t$, ARRAY['monta_vehiculos']::text[], $t$Dos botoneras en cabina$t$, $t$Dispositivo para operación desde la cabina y desde los pisos.

a) Botonera o Panel de Comando en la Cabina: En el interior de cabina habrá dos botoneras construidas en Acero Inoxidable, que contendrán un botón de micro movimiento con luz de registro para cada piso servido por el ascensor, Sistema Braille, llave para parada de emergencia, llave de iluminación de cabina y un botón conectado a una campanilla que sirva como señal de alarma. Terminación de la tapa acero inoxidable.

b) Botoneras de Llamadas exteriores en los pisos: En cada piso se proveerán botoneras exteriores de llamadas con un botón mecánico y Sistema Braille a micro movimiento. Cada botón tendrá su correspondiente luz de llamada registrada incorporada. Terminación de las tapas en acero inoxidable.$t$, 3, true),
('tecnica', $t$Señalización$t$, ARRAY['monta_vehiculos']::text[], $t$Alfanumérico en cabina y PB$t$, $t$a) En el coche: Se suministrarán un indicador del tipo ALFANUMÉRICO ubicado en la parte superior de cada botonera de cabina.

b) En la Planta Baja: Se suministrará y colocará un indicador del tipo ALFANUMÉRICO sobre dintel. Tapa terminada en acero inoxidable.$t$, 4, true),
('tecnica', $t$Sistema de protección de puertas$t$, ARRAY['monta_vehiculos']::text[], $t$Texto estándar$t$, $t$El sistema de protección de puertas se realizará por un detector Multirrayos, utilizando componentes electrónicos en estado sólido y rayos infrarrojos.

Al contrario de las tradicionales células fotoeléctricas, que dependen del uso complementario de zapatas protectoras, el detector Multirrayos monitorea la entrada de la cabina 9 veces por segundo.

Una malla de rayos infrarrojos, atravesados por toda la extensión de la puerta de cabina, impide su cerramiento en el caso que ocurra cualquier tipo de interrupción. La menor interferencia de cualquiera de sus rayos, sea a través de la mano de un niño o cualquier otro objeto que pueda interrumpir su flujo, hará que la puerta se abra nuevamente.

Sí cualquiera de los rayos infrarrojos fue interrumpido, el sistema lógico es automáticamente activado y las puertas reabiertas. Cuando las puertas estén totalmente desbloqueadas, volverán a cerrarse nuevamente.

El detector Multirrayos proporciona:

Menor número de paralizaciones provenientes de fallas técnicas debido a la ausencia de componentes electromecánicos.

Menor riesgo de que las puertas toquen a los pasajeros, pues su nueva abertura es procesada luego que uno de los rayos es interrumpido.

Mejor estética pues su instalación es hecha de tal manera que los pasajeros no la perciben.

Mayor vida útil debido a la ausencia de partes accesibles y de alta tecnología.$t$, 5, true),
('tecnica', $t$Puertas de pisos$t$, ARRAY['monta_vehiculos']::text[], $t$Portones provistos por el cliente$t$, $t$Provistas por el cliente para una luz libre de 2300 mm por 2.200 mm de altura.

Los portones automatizados provistos por el cliente deberán tener en cuenta los siguientes puntos:

Se deberá colocar un portón en cada acceso.

Por reglamentación todos los portones deberán ser iguales del tipo levadizo en una sola hoja con su correspondiente fotocélula / rayo de protección para cada uno.

El portón debe tener marco y una estructura robusta.

Debe tener un paso libre de ancho 2300 mm (al igual que la cabina) y una altura libre de 2200 mm.

Los portones tienen que instalarse al filo del pasadizo en cada acceso.

Los portones no están considerados dentro del pasadizo libre solicitado, por lo que, si la estructura del portón invade el hueco, se reducirá en igual medida la profundidad de cabina. En el caso que el portón sea levadizo el mismo no podrá invadir hacia el interior del pasadizo.

El sistema de accionamiento del portón debe tener una bornera con bornes común, abrir y cerrar. La automatización del sistema de accionamiento será comandada por las señales del control de maniobras propio del monta vehículos.

Para la fabricación del monta vehículo se deberá informar la tensión y la potencia de los motores de los portones para preveerlo en el cuadro de maniobras.

Ayuda de gremio con la gente de la automatización del portón para la vinculación final con el monta vehículos.$t$, 6, true);
--> statement-breakpoint
-- Fichas por formato. La del hidráulico conserva sus valores, en el orden del Word y con Cantidad y Número de entradas.
UPDATE "cotizador_config" SET "valor" = "valor" || $t${"monta_vehiculos": [{"campo": "Cantidad", "valor": ""}, {"campo": "Acceso", "valor": "Simple acceso."}, {"campo": "Número de paradas", "valor": ""}, {"campo": "Cantidad de accesos", "valor": ""}, {"campo": "Numeración", "valor": ""}, {"campo": "Recorrido útil", "valor": "A replantear."}, {"campo": "Dimensiones de pasadizo", "valor": "A replantear."}, {"campo": "Dimensiones de cabina aprox.", "valor": "Según desplome."}, {"campo": "Sobre recorrido requerido", "valor": "A replantear."}, {"campo": "Bajo recorrido requerido", "valor": "A replantear."}, {"campo": "Tipo de ascensor", "valor": "Hidráulico. Con Tablero Electrónico."}, {"campo": "Velocidad", "valor": "9,00 m.p.m."}, {"campo": "Maquinaria", "valor": "Pistón directo enterrado simple Relación 1:1 (**)"}, {"campo": "Carga útil", "valor": "2500 Kgs"}, {"campo": "Tensión", "valor": "3 x 380 V – 50 Hz. Con Neutro y puesta a tierra."}, {"campo": "Maniobra", "valor": "Selectiva, Colectiva en Descenso."}], "monta_platos": [{"campo": "Cantidad", "valor": ""}, {"campo": "Número de paradas", "valor": ""}, {"campo": "Dimensiones de pasadizo", "valor": "A replantear."}, {"campo": "Recorrido", "valor": "A replantear."}, {"campo": "Sobre recorrido requerido", "valor": "3000 mm.- A replantear."}, {"campo": "Bajo recorrido requerido", "valor": "No requiere. La apertura libre de puerta queda 1000 mm sobre el nivel del piso generando el bajo recorrido necesario.- A replantear."}, {"campo": "Velocidad", "valor": "12 m.p.m."}, {"campo": "Tracción", "valor": "Máquina a tambor de enrollamiento con motor trifásico."}, {"campo": "Tensión", "valor": "380 Volts (Trifásica)."}, {"campo": "Potencia", "valor": "2,00 HP"}, {"campo": "Carga útil", "valor": "150 Kg"}, {"campo": "Dimensiones de cabina", "valor": "750 x 750 x 1000 mm. A confirmar según replanteo y desplome del pasadizo."}, {"campo": "Terminación de cabina", "valor": "Acero Inoxidable AISI 441 con estante intermedio."}, {"campo": "Acceso a cabina", "valor": "Simple acceso. Sin puertas en cabina."}, {"campo": "Puertas exteriores", "valor": "Guillotinas de 2 hojas apertura vertical, una hacia arriba y otra hacia abajo auto balanceadas, acabado Acero Inoxidable AISI 441 con una apertura 750 x 1000 mm."}, {"campo": "Controles de llamada", "valor": "Se colocarán comandos de llamada y envío junto a la puerta exterior del elevador. Modelo ANTI VANDALICO."}, {"campo": "Sistema de seguridad", "valor": "Pulsadores de “Parada de emergencia” ubicados en las botoneras exteriores de llamada y envío, pueden accionarse manualmente a simple golpe. Su rearme es manual."}], "adicional": [], "monta_cargas": [{"campo": "Cantidad", "valor": ""}, {"campo": "Número de paradas", "valor": ""}, {"campo": "Dimensiones de pasadizo", "valor": "A replantear."}, {"campo": "Recorrido", "valor": "A replantear."}, {"campo": "Sobre recorrido requerido", "valor": "A replantear."}, {"campo": "Bajo recorrido requerido", "valor": "A replantear."}, {"campo": "Velocidad", "valor": ""}, {"campo": "Tracción", "valor": "Máquina a tambor de enrollamiento con motor trifásico."}, {"campo": "Tensión", "valor": "380 Volts (Trifásica)."}, {"campo": "Potencia", "valor": ""}, {"campo": "Carga útil", "valor": ""}, {"campo": "Dimensiones de cabina", "valor": ""}, {"campo": "Terminación de cabina", "valor": ""}, {"campo": "Acceso a cabina", "valor": "Simple acceso. Sin puertas en cabina."}, {"campo": "Puertas exteriores", "valor": ""}, {"campo": "Controles de llamada", "valor": "Se colocarán comandos de llamada y envío junto a la puerta exterior del elevador. Modelo ANTI VANDALICO."}, {"campo": "Sistema de seguridad", "valor": "Pulsadores de “Parada de emergencia” ubicados en las botoneras exteriores de llamada y envío, pueden accionarse manualmente a simple golpe. Su rearme es manual."}]}$t$::jsonb WHERE "clave" = 'ficha';
--> statement-breakpoint
UPDATE "cotizador_config" SET "valor" = jsonb_set("valor", '{hidraulico}', (
  SELECT jsonb_agg(coalesce((SELECT e FROM jsonb_array_elements("valor"->'hidraulico') e WHERE e->>'campo' = o.campo), jsonb_build_object('campo', o.campo, 'valor', '')) ORDER BY o.n)
  FROM unnest(ARRAY[$t$Cantidad$t$,$t$Número de paradas$t$,$t$Acceso a cabina$t$,$t$Número de entradas$t$,$t$Recorrido$t$,$t$Dimensiones de pasadizo$t$,$t$Sobre recorrido requerido$t$,$t$Bajo recorrido requerido$t$,$t$Dimensiones de cabina$t$,$t$Tipo de ascensor$t$,$t$Velocidad$t$,$t$Maquinaria$t$,$t$Central hidráulica y pistón$t$,$t$Carga útil$t$,$t$Tensión$t$,$t$Maniobra$t$]) WITH ORDINALITY AS o(campo, n)
)) WHERE "clave" = 'ficha';
--> statement-breakpoint
UPDATE "cotizador_config" SET "valor" = "valor" || '{"monta_cargas": 0.7695, "adicional": 1}'::jsonb WHERE "clave" = 'descuento_proveedor';
