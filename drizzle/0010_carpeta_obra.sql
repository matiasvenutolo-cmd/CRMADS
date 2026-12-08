CREATE TABLE "obra_hitos" (
	"obra_id" uuid NOT NULL,
	"clave" text NOT NULL,
	"fecha" date NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "obra_hitos_obra_id_clave_pk" PRIMARY KEY("obra_id","clave")
);
--> statement-breakpoint
ALTER TABLE "archivos" ADD COLUMN "etapa_orden" integer;--> statement-breakpoint
ALTER TABLE "compras" ADD COLUMN "numero_pedido" text;--> statement-breakpoint
ALTER TABLE "etapas" ADD COLUMN "notas" text;--> statement-breakpoint
ALTER TABLE "obra_hitos" ADD CONSTRAINT "obra_hitos_obra_id_obras_id_fk" FOREIGN KEY ("obra_id") REFERENCES "public"."obras"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Nombres sugeridos por Fabricio (dic 2026).
UPDATE "etapas" SET "nombre" = 'Contrato y pagos' WHERE "orden" = 1 AND "nombre" = 'Forma de pago';--> statement-breakpoint
UPDATE "etapas" SET "nombre" = 'Condiciones de inicio de obra' WHERE "orden" = 5 AND "nombre" = 'Obra civil';--> statement-breakpoint
-- Los archivos que ya estaban en «Planos» y «Acta» pasan a su etapa y tipo de documento.
UPDATE "archivos" SET "etapa_orden" = 2, "categoria" = 'replanteo' WHERE "categoria" = 'planos' AND "nombre" ILIKE '%replanteo%';--> statement-breakpoint
UPDATE "archivos" SET "etapa_orden" = 3, "categoria" = 'aprobacion_cliente' WHERE "categoria" = 'planos' AND "nombre" ILIKE '%aprobaci%';--> statement-breakpoint
UPDATE "archivos" SET "etapa_orden" = 3, "categoria" = 'planos_ads' WHERE "categoria" = 'planos';--> statement-breakpoint
UPDATE "archivos" SET "etapa_orden" = 9, "categoria" = 'acta_entrega' WHERE "categoria" = 'acta';--> statement-breakpoint
-- La fecha de envío de planos pasa a ser una fecha clave.
INSERT INTO "obra_hitos" ("obra_id", "clave", "fecha") SELECT "id", 'planos_enviados', "planos_enviados" FROM "obras" WHERE "planos_enviados" IS NOT NULL ON CONFLICT DO NOTHING;
