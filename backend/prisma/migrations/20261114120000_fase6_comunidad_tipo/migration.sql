-- Fase 6 · La Comunidad de Apoyo a Clases Espejo como red de docentes.
--
-- 1. La institución gana un **tipo** explícito. Las filas que ya existen son
--    instituciones reales (`INSTITUCION`), que es el valor por defecto: la
--    migración no cambia ninguna fila anterior.
-- 2. Se crea la fila única de la red. Su `pais` es un valor interno que la
--    interfaz no muestra y `codigo_pais` queda vacío, así que nunca se pinta una
--    bandera. No tiene agente ni secretaría, y no se ofrece como destino.
--
-- Las instituciones **temporales** (`es_temporal`) no se tocan: son el registro
-- histórico de las altas anteriores y siguen ahí para el historial.

ALTER TABLE "INSTITUCION"
  ADD COLUMN "tipo" TEXT NOT NULL DEFAULT 'INSTITUCION';

CREATE INDEX "INSTITUCION_tipo_idx" ON "INSTITUCION"("tipo");

INSERT INTO "INSTITUCION" (
    "nombre",
    "pais",
    "codigo_pais",
    "estado",
    "ciudad",
    "telefono",
    "correo_institucional",
    "direccion",
    "activa",
    "registro_completo",
    "es_temporal",
    "tipo",
    "estado_cace",
    "motivo_cace"
)
SELECT
    'Comunidad de Apoyo a Clases Espejo',
    'Internacional',
    '',
    '',
    '',
    '',
    '',
    '',
    true,
    true,
    false,
    'COMUNIDAD',
    'APROBADA',
    ''
WHERE NOT EXISTS (
    SELECT 1 FROM "INSTITUCION" WHERE "tipo" = 'COMUNIDAD'
);
