ALTER TABLE "archivos" ADD COLUMN "equipo" integer;--> statement-breakpoint
ALTER TABLE "compras" ADD COLUMN "equipo" integer;--> statement-breakpoint
ALTER TABLE "etapas" ADD COLUMN "equipo" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "obra_hitos" ADD COLUMN "equipo" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
DROP INDEX "etapas_obra_orden_uq";--> statement-breakpoint
CREATE UNIQUE INDEX "etapas_obra_orden_equipo_uq" ON "etapas" USING btree ("obra_id","orden","equipo");--> statement-breakpoint
ALTER TABLE "obra_hitos" DROP CONSTRAINT "obra_hitos_obra_id_clave_pk";--> statement-breakpoint
ALTER TABLE "obra_hitos" ADD CONSTRAINT "obra_hitos_obra_id_clave_equipo_pk" PRIMARY KEY("obra_id","clave","equipo");--> statement-breakpoint
ALTER TABLE "obras" ALTER COLUMN "fecha_inicio" DROP NOT NULL;--> statement-breakpoint
-- Obras con varios ascensores: desde Compras y fabricación (etapa 4) cada ascensor tiene sus etapas.
-- Hasta hoy la obra avanzaba en bloque, así que cada ascensor arranca con el mismo estado que tenía la obra.
INSERT INTO "etapas" ("obra_id", "orden", "equipo", "nombre", "estado", "fecha_prevista", "fecha_inicio", "fecha_fin", "notas")
SELECT e."obra_id", e."orden", g.n, e."nombre", e."estado", e."fecha_prevista", e."fecha_inicio", e."fecha_fin", e."notas"
FROM "etapas" e
JOIN "obras" o ON o."id" = e."obra_id"
CROSS JOIN LATERAL generate_series(2, o."cantidad_equipos") AS g(n)
WHERE e."equipo" = 1 AND e."orden" >= 4 AND o."cantidad_equipos" > 1;--> statement-breakpoint
-- Lo mismo con las fechas clave de esas etapas (compra, aprobación al proveedor, condiciones, entrega de materiales).
INSERT INTO "obra_hitos" ("obra_id", "clave", "equipo", "fecha")
SELECT h."obra_id", h."clave", g.n, h."fecha"
FROM "obra_hitos" h
JOIN "obras" o ON o."id" = h."obra_id"
CROSS JOIN LATERAL generate_series(2, o."cantidad_equipos") AS g(n)
WHERE h."equipo" = 1 AND h."clave" IN ('mail_compra', 'aprobacion_proveedor', 'condiciones_obra', 'materiales_entregados') AND o."cantidad_equipos" > 1;--> statement-breakpoint
-- Obras cargadas ya avanzadas sin fecha de inicio: el sistema les había puesto la fecha del día de carga.
-- Esa fecha no es real (cruzaba los plazos), así que queda vacía hasta que se cargue la verdadera.
UPDATE "obras" o SET "fecha_inicio" = NULL
WHERE o."fecha_inicio" = (o."created_at" AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
  AND EXISTS (
    SELECT 1 FROM "eventos" ev
    WHERE ev."obra_id" = o."id" AND ev."texto" ~ '^Obra cargada en la etapa [2-9]:'
  );
