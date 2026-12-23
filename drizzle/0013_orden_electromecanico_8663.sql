-- Electromecánico según el Word ADS-8663 (diciembre 2026, el formato que ADS tiene definido).
-- Se suma la sección «Bastidor de coche y contrapeso», que no estaba en el catálogo.
INSERT INTO "cotizador_textos" ("grupo", "seccion", "tipos", "variante", "texto", "orden", "por_defecto") VALUES
('tecnica', 'Bastidor de coche y contrapeso', ARRAY['electromecanico']::text[], 'Texto estándar', $t$Construidos con perfiles laminados de resistencia acorde a las cargas a soportar.$t$, 9, true),
('tecnica', 'Cabina', ARRAY['electromecanico']::text[], 'Cabina inox 441 completa, altura 2300', $t$Se proveerá una cabina provista de los siguientes elementos:

Construida en chapa de hierro doble decapada revestida completamente en Acero Inoxidable AISI 441.

Preparada en paño del fondo parte superior para recibir espejo de seguridad (provisto y colocado por el Cliente).

Altura Interna de Techo Cabina: 2.300 mm

Puerta corrediza automática, Marca WITTUR, unilateral de DOS hojas construida en chapa de hierro y revestida en acero inoxidable.

Cielorraso en chapa hierro con detalles con bandejas en Acero Inoxidable preparado para iluminación tecnología led.

Incluye kit a batería de alarma y luz de emergencia.$t$, 23, false);
--> statement-breakpoint
-- El orden de las secciones, como en el Word: puertas, protección y pesador antes que plataforma y cabina.
UPDATE "cotizador_textos" SET "orden" = o.orden FROM (VALUES
  ('Guías de coche y contrapeso', 1), ('Paragolpes de coche y contrapeso', 2), ('Máquina de tracción', 3), ('Equipo de frecuencia variable', 4),
  ('Control de maniobras', 5), ('Lector de posicion', 6), ('Interruptores de seguridad', 7), ('Dispositivos de inspeccion', 8),
  ('Bastidor de coche y contrapeso', 9), ('Paracaídas', 10), ('Regulador de velocidad', 11), ('Contrapeso', 12), ('Cadena compensación', 13),
  ('Guiadores de coche y contrapeso', 14), ('Cables de suspension', 15), ('Cable del regulador', 16), ('Artefactos de maniobra', 17),
  ('Señalización', 18), ('Puerta de cabina', 19), ('Puertas de pisos', 20), ('Sistema de proteccion de puertas', 21),
  ('Pesador de carga', 22), ('Plataforma', 23), ('Cabina', 24), ('Instalación electrica', 25)
) AS o(seccion, orden) WHERE "cotizador_textos"."seccion" = o.seccion AND "cotizador_textos"."tipos" = ARRAY['electromecanico']::text[];
--> statement-breakpoint
-- Ficha: los nombres de los campos como en el Word.
UPDATE "cotizador_config" SET "valor" = jsonb_set("valor", '{electromecanico}', (
  SELECT jsonb_agg(
    CASE e->>'campo'
      WHEN 'Sobre recorrido' THEN jsonb_build_object('campo', 'Medidas sobre recorrido requeridas', 'valor', e->>'valor')
      WHEN 'Bajo recorrido' THEN jsonb_build_object('campo', 'Medidas bajo recorrido requeridas', 'valor', e->>'valor')
      WHEN 'Cantidad de entradas' THEN jsonb_build_object('campo', 'Cantidad de entradas', 'valor', 'Simple acceso.')
      ELSE e
    END ORDER BY n)
  FROM jsonb_array_elements("valor"->'electromecanico') WITH ORDINALITY AS x(e, n)
)) WHERE "clave" = 'ficha';
