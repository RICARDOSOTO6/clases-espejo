-- CreateTable
CREATE TABLE "CONVOCATORIA_CLASE" (
    "id" SERIAL NOT NULL,
    "docente_creador_id" INTEGER NOT NULL,
    "creador_usuario_id" INTEGER NOT NULL,
    "institucion_id" INTEGER,
    "titulo" TEXT NOT NULL,
    "materia" TEXT NOT NULL,
    "nivel_educativo" TEXT NOT NULL,
    "objetivo" TEXT NOT NULL,
    "pais" TEXT NOT NULL,
    "idioma" TEXT NOT NULL DEFAULT '',
    "modalidad" TEXT NOT NULL DEFAULT '',
    "fecha_inicio" DATE NOT NULL,
    "fecha_fin" DATE NOT NULL,
    "sesiones_json" JSONB NOT NULL,
    "alumnos_aproximados" INTEGER NOT NULL DEFAULT 0,
    "requisitos" TEXT NOT NULL DEFAULT '',
    "estado" TEXT NOT NULL DEFAULT 'BORRADOR',
    "publicada_en" TIMESTAMP(3),
    "expira_en" TIMESTAMP(3),
    "cerrada_en" TIMESTAMP(3),
    "oculta" BOOLEAN NOT NULL DEFAULT false,
    "oculta_en" TIMESTAMP(3),
    "oculta_por_usuario_id" INTEGER,
    "motivo_oculta" TEXT NOT NULL DEFAULT '',
    "solicitud_id" INTEGER,
    "proyecto_id" INTEGER,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CONVOCATORIA_CLASE_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "POSTULACION_CONVOCATORIA" (
    "id" SERIAL NOT NULL,
    "convocatoria_id" INTEGER NOT NULL,
    "docente_solicitante_id" INTEGER NOT NULL,
    "solicitante_usuario_id" INTEGER NOT NULL,
    "mensaje" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ENVIADA',
    "motivo" TEXT NOT NULL DEFAULT '',
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resuelta_en" TIMESTAMP(3),

    CONSTRAINT "POSTULACION_CONVOCATORIA_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CONVOCATORIA_CLASE_estado_expira_en_idx" ON "CONVOCATORIA_CLASE"("estado", "expira_en");

-- CreateIndex
CREATE INDEX "CONVOCATORIA_CLASE_docente_creador_id_estado_idx" ON "CONVOCATORIA_CLASE"("docente_creador_id", "estado");

-- CreateIndex
CREATE INDEX "CONVOCATORIA_CLASE_pais_materia_idx" ON "CONVOCATORIA_CLASE"("pais", "materia");

-- CreateIndex
CREATE INDEX "POSTULACION_CONVOCATORIA_convocatoria_id_estado_idx" ON "POSTULACION_CONVOCATORIA"("convocatoria_id", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "postulacion_convocatoria_unica" ON "POSTULACION_CONVOCATORIA"("convocatoria_id", "docente_solicitante_id");

-- AddForeignKey
ALTER TABLE "CONVOCATORIA_CLASE" ADD CONSTRAINT "CONVOCATORIA_CLASE_docente_creador_id_fkey" FOREIGN KEY ("docente_creador_id") REFERENCES "DOCENTE"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CONVOCATORIA_CLASE" ADD CONSTRAINT "CONVOCATORIA_CLASE_creador_usuario_id_fkey" FOREIGN KEY ("creador_usuario_id") REFERENCES "USUARIO"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CONVOCATORIA_CLASE" ADD CONSTRAINT "CONVOCATORIA_CLASE_institucion_id_fkey" FOREIGN KEY ("institucion_id") REFERENCES "INSTITUCION"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CONVOCATORIA_CLASE" ADD CONSTRAINT "CONVOCATORIA_CLASE_oculta_por_usuario_id_fkey" FOREIGN KEY ("oculta_por_usuario_id") REFERENCES "USUARIO"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "POSTULACION_CONVOCATORIA" ADD CONSTRAINT "POSTULACION_CONVOCATORIA_convocatoria_id_fkey" FOREIGN KEY ("convocatoria_id") REFERENCES "CONVOCATORIA_CLASE"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "POSTULACION_CONVOCATORIA" ADD CONSTRAINT "POSTULACION_CONVOCATORIA_docente_solicitante_id_fkey" FOREIGN KEY ("docente_solicitante_id") REFERENCES "DOCENTE"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "POSTULACION_CONVOCATORIA" ADD CONSTRAINT "POSTULACION_CONVOCATORIA_solicitante_usuario_id_fkey" FOREIGN KEY ("solicitante_usuario_id") REFERENCES "USUARIO"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
