-- Fase 1 de afiliaciones múltiples.
--
-- Una solicitud directa necesita recordar desde qué afiliación se envió:
-- institución A, institución B o la Comunidad. Así la clase no depende de la
-- primera afiliación que devuelva una consulta.
--
-- Las solicitudes históricas no tenían este dato. Se rellena con la primera
-- afiliación activa del docente para conservar un contexto razonable; el valor
-- queda disponible para auditoría y no se usa para reescribir clases pasadas.

ALTER TABLE "SOLICITUD_COLABORACION"
  ADD COLUMN "docente_institucion_origen_id" INTEGER;

UPDATE "SOLICITUD_COLABORACION" AS s
SET "docente_institucion_origen_id" = primera."id"
FROM (
  SELECT DISTINCT ON (di."docente_id")
    di."docente_id",
    di."id"
  FROM "DOCENTE_INSTITUCION" AS di
  WHERE di."activo" = TRUE
  ORDER BY di."docente_id", di."id"
) AS primera
WHERE s."docente_solicitante_id" = primera."docente_id"
  AND s."docente_institucion_origen_id" IS NULL;

ALTER TABLE "SOLICITUD_COLABORACION"
  ADD CONSTRAINT "SOLICITUD_COLABORACION_docente_institucion_origen_id_fkey"
  FOREIGN KEY ("docente_institucion_origen_id")
  REFERENCES "DOCENTE_INSTITUCION"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;

CREATE INDEX "SOLICITUD_COLABORACION_docente_institucion_origen_idx"
  ON "SOLICITUD_COLABORACION"("docente_institucion_origen_id");
