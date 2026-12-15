-- Reglas del asistente: la logica vive en el backend y esta tabla permite
-- activar, desactivar y ordenar cada regla sin recompilar el frontend.

CREATE TABLE "REGLA_ASISTENTE" (
    "id" SERIAL NOT NULL,
    "codigo" TEXT NOT NULL,
    "ambito" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "detalle" TEXT NOT NULL,
    "tono" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "REGLA_ASISTENTE_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "REGLA_ASISTENTE_codigo_key" ON "REGLA_ASISTENTE"("codigo");

CREATE INDEX "REGLA_ASISTENTE_ambito_activo_orden_idx" ON "REGLA_ASISTENTE"("ambito", "activo", "orden");