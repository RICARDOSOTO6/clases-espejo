-- Fase 6 · el país del docente pasa a ser un dato de la persona.
--
-- Antes de la fase 6, el país de un docente sin institución vivía en su
-- institución técnica temporal. Al desaparecer esa institución para las altas
-- nuevas, el dato tiene que vivir en el docente: la Comunidad no tiene país ni
-- bandera.
--
-- Para no perder el dato de las cuentas que ya existen, se copia el país de la
-- institución temporal que hoy tienen vinculada. Las instituciones temporales se
-- quedan como están (son el historial).

ALTER TABLE "DOCENTE"
  ADD COLUMN "pais" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "codigo_pais" TEXT NOT NULL DEFAULT '';

UPDATE "DOCENTE" AS d
SET "pais" = i."pais",
    "codigo_pais" = i."codigo_pais"
FROM "DOCENTE_INSTITUCION" AS di
JOIN "INSTITUCION" AS i ON i."id" = di."institucion_id"
WHERE di."docente_id" = d."id"
  AND i."es_temporal" = true
  AND d."pais" = '';
