-- Tablón de anuncios de la CACE (fase 3).
--
-- Un anuncio es global (no cuelga de ninguna institución) y su estado guardado
-- solo puede ser BORRADOR, PUBLICADO, PAUSADO o ARCHIVADO: el estado VENCIDO se
-- calcula al leer con `termina_en`, así que no hay ninguna columna ni tarea que
-- lo mantenga al día.

CREATE TABLE "ANUNCIO_CACE" (
    "id" SERIAL NOT NULL,
    "titulo" TEXT NOT NULL,
    "resumen" TEXT NOT NULL,
    "contenido" TEXT NOT NULL DEFAULT '',
    "imagen_url" TEXT NOT NULL,
    "imagen_alt" TEXT NOT NULL,
    "enlace_url" TEXT NOT NULL DEFAULT '',
    "prioridad" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'BORRADOR',
    "inicia_en" TIMESTAMP(3) NOT NULL,
    "termina_en" TIMESTAMP(3) NOT NULL,
    "publicado_en" TIMESTAMP(3),
    "pausado_en" TIMESTAMP(3),
    "archivado_en" TIMESTAMP(3),
    "creado_por_usuario_id" INTEGER NOT NULL,
    "publicado_por_usuario_id" INTEGER,
    "pausado_por_usuario_id" INTEGER,
    "archivado_por_usuario_id" INTEGER,
    "actualizado_por_id" INTEGER,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ANUNCIO_CACE_pkey" PRIMARY KEY ("id")
);

-- La consulta de vigentes: estado publicado + dentro de la ventana de fechas.
CREATE INDEX "ANUNCIO_CACE_estado_inicia_en_termina_en_idx"
    ON "ANUNCIO_CACE"("estado", "inicia_en", "termina_en");
CREATE INDEX "ANUNCIO_CACE_prioridad_idx" ON "ANUNCIO_CACE"("prioridad");
CREATE INDEX "ANUNCIO_CACE_creado_por_usuario_id_idx"
    ON "ANUNCIO_CACE"("creado_por_usuario_id");
