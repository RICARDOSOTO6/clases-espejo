-- DropIndex
DROP INDEX "DOCENTE_INSTITUCION_docente_id_idx";

-- AlterTable
ALTER TABLE "DOCENTE" ADD COLUMN     "materia_principal" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "presentacion" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "INSTITUCION" ADD COLUMN     "es_temporal" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SESION" ADD COLUMN     "duracion_minutos" INTEGER NOT NULL DEFAULT 60;

-- CreateTable
CREATE TABLE "INVITACION_CLASE" (
    "id" SERIAL NOT NULL,
    "creador_usuario_id" INTEGER NOT NULL,
    "docente_creador_id" INTEGER NOT NULL,
    "token_hash" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'BORRADOR',
    "expira_en" TIMESTAMP(3),
    "usada_en" TIMESTAMP(3),
    "revocada_en" TIMESTAMP(3),
    "invitado_usuario_id" INTEGER,
    "titulo" TEXT NOT NULL,
    "materia" TEXT NOT NULL,
    "objetivo" TEXT NOT NULL,
    "pais" TEXT NOT NULL DEFAULT '',
    "nivelEducativo" TEXT NOT NULL DEFAULT '',
    "fecha_inicio" DATE NOT NULL,
    "fecha_fin" DATE NOT NULL,
    "enlace_virtual" TEXT NOT NULL DEFAULT '',
    "requisitos" TEXT NOT NULL DEFAULT '',
    "alumnos_aproximados" INTEGER NOT NULL DEFAULT 0,
    "zona_horaria" TEXT NOT NULL DEFAULT '',
    "sesiones_json" JSONB NOT NULL,
    "materia_creador_id" INTEGER,
    "asignacion_creador_id" INTEGER,
    "solicitud_id" INTEGER,
    "proyecto_id" INTEGER,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "INVITACION_CLASE_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "INVITACION_CLASE_token_hash_key" ON "INVITACION_CLASE"("token_hash");

-- CreateIndex
CREATE INDEX "INVITACION_CLASE_creador_usuario_id_estado_idx" ON "INVITACION_CLASE"("creador_usuario_id", "estado");

-- CreateIndex
CREATE INDEX "INVITACION_CLASE_docente_creador_id_idx" ON "INVITACION_CLASE"("docente_creador_id");

-- CreateIndex
CREATE INDEX "INVITACION_CLASE_estado_expira_en_idx" ON "INVITACION_CLASE"("estado", "expira_en");

-- AddForeignKey
ALTER TABLE "INVITACION_CLASE" ADD CONSTRAINT "INVITACION_CLASE_creador_usuario_id_fkey" FOREIGN KEY ("creador_usuario_id") REFERENCES "USUARIO"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVITACION_CLASE" ADD CONSTRAINT "INVITACION_CLASE_docente_creador_id_fkey" FOREIGN KEY ("docente_creador_id") REFERENCES "DOCENTE"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
