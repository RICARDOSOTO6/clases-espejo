-- Fase 3 de afiliaciones múltiples: la postulación a «Buscar par» conserva
-- la afiliación con la que se envió, para que la clase no dependa de la primera
-- que devuelva una consulta.

ALTER TABLE "POSTULACION_CONVOCATORIA"
  ADD COLUMN "docente_institucion_id" INTEGER;

ALTER TABLE "POSTULACION_CONVOCATORIA"
  ADD CONSTRAINT "POSTULACION_CONVOCATORIA_docente_institucion_id_fkey"
  FOREIGN KEY ("docente_institucion_id")
  REFERENCES "DOCENTE_INSTITUCION"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;

CREATE INDEX "POSTULACION_CONVOCATORIA_docente_institucion_idx"
  ON "POSTULACION_CONVOCATORIA"("docente_institucion_id");
