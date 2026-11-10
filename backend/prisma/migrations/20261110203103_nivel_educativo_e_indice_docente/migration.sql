/*
  Warnings:

  - You are about to drop the column `nivelEducativo` on the `INVITACION_CLASE` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "INVITACION_CLASE" DROP COLUMN "nivelEducativo",
ADD COLUMN     "nivel_educativo" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "DOCENTE_INSTITUCION_docente_id_idx" ON "DOCENTE_INSTITUCION"("docente_id");
