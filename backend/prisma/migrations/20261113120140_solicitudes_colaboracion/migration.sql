-- CreateTable
CREATE TABLE "SOLICITUD_COLABORACION" (
    "id" SERIAL NOT NULL,
    "solicitante_usuario_id" INTEGER NOT NULL,
    "docente_solicitante_id" INTEGER NOT NULL,
    "destino_tipo" TEXT NOT NULL,
    "institucion_destino_id" INTEGER,
    "docente_destino_id" INTEGER,
    "titulo" TEXT NOT NULL,
    "materia" TEXT NOT NULL,
    "nivel_educativo" TEXT NOT NULL,
    "objetivo" TEXT NOT NULL,
    "fecha_inicio" DATE,
    "fecha_fin" DATE,
    "mensaje" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'BORRADOR',
    "asignada_a_usuario_id" INTEGER,
    "motivo_rechazo" TEXT NOT NULL DEFAULT '',
    "institucion_notificada_en" TIMESTAMP(3),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enviada_en" TIMESTAMP(3),
    "resuelta_en" TIMESTAMP(3),
    "expira_en" TIMESTAMP(3),
    "proyecto_id" INTEGER,

    CONSTRAINT "SOLICITUD_COLABORACION_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SOLICITUD_COLABORACION_solicitante_usuario_id_estado_idx" ON "SOLICITUD_COLABORACION"("solicitante_usuario_id", "estado");

-- CreateIndex
CREATE INDEX "SOLICITUD_COLABORACION_institucion_destino_id_estado_idx" ON "SOLICITUD_COLABORACION"("institucion_destino_id", "estado");

-- CreateIndex
CREATE INDEX "SOLICITUD_COLABORACION_docente_destino_id_estado_idx" ON "SOLICITUD_COLABORACION"("docente_destino_id", "estado");

-- CreateIndex
CREATE INDEX "SOLICITUD_COLABORACION_asignada_a_usuario_id_estado_idx" ON "SOLICITUD_COLABORACION"("asignada_a_usuario_id", "estado");

-- AddForeignKey
ALTER TABLE "SOLICITUD_COLABORACION" ADD CONSTRAINT "SOLICITUD_COLABORACION_solicitante_usuario_id_fkey" FOREIGN KEY ("solicitante_usuario_id") REFERENCES "USUARIO"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SOLICITUD_COLABORACION" ADD CONSTRAINT "SOLICITUD_COLABORACION_docente_solicitante_id_fkey" FOREIGN KEY ("docente_solicitante_id") REFERENCES "DOCENTE"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SOLICITUD_COLABORACION" ADD CONSTRAINT "SOLICITUD_COLABORACION_institucion_destino_id_fkey" FOREIGN KEY ("institucion_destino_id") REFERENCES "INSTITUCION"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SOLICITUD_COLABORACION" ADD CONSTRAINT "SOLICITUD_COLABORACION_docente_destino_id_fkey" FOREIGN KEY ("docente_destino_id") REFERENCES "DOCENTE"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SOLICITUD_COLABORACION" ADD CONSTRAINT "SOLICITUD_COLABORACION_asignada_a_usuario_id_fkey" FOREIGN KEY ("asignada_a_usuario_id") REFERENCES "USUARIO"("id") ON DELETE SET NULL ON UPDATE CASCADE;
