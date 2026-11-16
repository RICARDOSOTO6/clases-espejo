-- Fase 6.8 · Una lista por docente en la clase de la red.
--
-- Hasta aquí, el participante y la lista de alumnos de una clase eran **por
-- institución**. En una clase entre miembros de la Comunidad eso dejaba una sola
-- lista compartida y un solo participante, con dos problemas: los dos docentes
-- editaban los mismos alumnos y el certificado perdía de quién era cada uno.
--
-- Ahora la red se cuenta **por persona**:
--   * la unicidad del participante es por institución para las instituciones
--     reales, y por docente para la red;
--   * la lista de alumnos tiene dueño (`docente_institucion_id`) en la red y
--     sigue siendo de la institución en las clases institucionales.
--
-- Las clases que ya existen **no se tocan**: conservan su participante y su lista
-- como estaban.

-- 1. Participantes -----------------------------------------------------------
ALTER TABLE "PROYECTO_PARTICIPANTE"
  ADD COLUMN "es_red" BOOLEAN NOT NULL DEFAULT false;

-- Los participantes que ya son de la red se marcan como tales.
UPDATE "PROYECTO_PARTICIPANTE" AS p
SET "es_red" = true
FROM "INSTITUCION" AS i
WHERE i."id" = p."institucion_id" AND i."tipo" = 'COMUNIDAD';

DROP INDEX "proyecto_participante_institucion_unica";

CREATE UNIQUE INDEX "proyecto_participante_institucion_unica"
  ON "PROYECTO_PARTICIPANTE" ("proyecto_id", "institucion_id")
  WHERE "es_red" = false;

CREATE UNIQUE INDEX "proyecto_participante_persona_unica"
  ON "PROYECTO_PARTICIPANTE" ("proyecto_id", "docente_institucion_id")
  WHERE "es_red" = true;

-- 2. Listas de alumnos -------------------------------------------------------
ALTER TABLE "LISTA_ALUMNOS"
  ADD COLUMN "docente_institucion_id" INTEGER;

DROP INDEX "LISTA_ALUMNOS_proyecto_id_institucion_id_key";

CREATE UNIQUE INDEX "LISTA_ALUMNOS_proyecto_id_institucion_id_key"
  ON "LISTA_ALUMNOS" ("proyecto_id", "institucion_id")
  WHERE "docente_institucion_id" IS NULL;

CREATE UNIQUE INDEX "LISTA_ALUMNOS_proyecto_id_docente_institucion_id_key"
  ON "LISTA_ALUMNOS" ("proyecto_id", "docente_institucion_id")
  WHERE "docente_institucion_id" IS NOT NULL;

CREATE INDEX "LISTA_ALUMNOS_docente_institucion_id_idx"
  ON "LISTA_ALUMNOS" ("docente_institucion_id");

ALTER TABLE "LISTA_ALUMNOS"
  ADD CONSTRAINT "LISTA_ALUMNOS_docente_institucion_id_fkey"
  FOREIGN KEY ("docente_institucion_id") REFERENCES "DOCENTE_INSTITUCION"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
