/**
 * Limpieza de materias basura del catálogo de la red (base de demostración).
 *
 * Qué hace, y por qué así:
 *
 * 1. **«Clase espejo» (id 57)** la creó el fallo de la fase 7: una propuesta a la red
 *    sin materia destino se guardaba con ese nombre, y al aceptarse quedó como
 *    materia del docente. Está **usada** por una clase en curso, así que no se borra:
 *    se **renombra** con la materia que de verdad es (el tema del título de la clase).
 * 2. **«ii» (id 52)** y **«Matemáticas»/MATEM-TICAS (id 54)** no las usa ninguna clase
 *    ni solicitud: se borran con su asignación. La segunda es un duplicado de
 *    «Matematicas»/MATEMATICAS (id 55), que se queda.
 *
 * Uso:
 *   node .verif/limpiar-materias.mjs            # solo enseña el inventario
 *   node .verif/limpiar-materias.mjs --apply    # aplica los cambios
 */
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');

const requireBackend = createRequire('C:/Users/ricar/Documents/ClasesEspejo/backend/');
requireBackend('dotenv').config({ path: 'C:/Users/ricar/Documents/ClasesEspejo/backend/.env' });

const { PrismaClient } = requireBackend('./dist/generated/prisma/client');
const prisma = new PrismaClient();
const aplicar = process.argv.includes('--apply');

const NOMBRE_NUEVO = 'Metodologías Ágiles de Software';
const CLAVE_NUEVA = 'METODOLOGIAS-AGILES-DE-SOFTWARE';
const BORRAR = [52, 54];

async function inventario(etiqueta) {
  const filas = await prisma.$queryRawUnsafe(`
    SELECT m.id, m.nombre, m.clave,
           (SELECT count(*) FROM "ASIGNACION_DOCENTE" a WHERE a.materia_id = m.id) AS asignaciones,
           (SELECT count(*) FROM "SOLICITUD_CLASE_ESPEJO" s WHERE s.materia_destino_id = m.id) AS como_destino
    FROM "MATERIA" m
    JOIN "INSTITUCION" i ON i.id = m.institucion_id
    WHERE i.tipo = 'COMUNIDAD'
    ORDER BY m.id
  `);
  console.log(`\n--- catálogo de la red (${etiqueta}) ---`);
  for (const f of filas) {
    console.log(
      `  id ${String(f.id).padStart(3)} · ${f.nombre.padEnd(30)} · clave ${String(f.clave).padEnd(32)} · asignaciones ${f.asignaciones} · como destino ${f.como_destino}`,
    );
  }
  return filas;
}

async function usosDeLaAsignacion(asignacionId) {
  const [enClases, enSolicitudes] = await Promise.all([
    prisma.proyectoDocente.count({ where: { asignacionDocenteId: asignacionId } }),
    prisma.solicitudClaseEspejo.count({
      where: {
        OR: [
          { asignacionOrigenId: asignacionId },
          { asignacionDestinoId: asignacionId },
        ],
      },
    }),
  ]);
  return enClases + enSolicitudes;
}

(async () => {
  await inventario('antes');

  // 1. Renombrar la materia del fallo.
  const claseEspejo = await prisma.materia.findUnique({ where: { id: 57 } });
  if (!claseEspejo) {
    console.log('\nLa materia 57 ya no existe: nada que renombrar.');
  } else if (claseEspejo.nombre === NOMBRE_NUEVO) {
    console.log(`\nLa materia 57 ya se llama «${NOMBRE_NUEVO}».`);
  } else {
    const repetida = await prisma.materia.findFirst({
      where: { institucionId: claseEspejo.institucionId, clave: CLAVE_NUEVA },
    });
    console.log(
      `\nRenombrar materia 57: «${claseEspejo.nombre}» → «${NOMBRE_NUEVO}» (clave ${CLAVE_NUEVA})` +
        (repetida ? ' · ¡ya existe otra con esa clave, se aborta!' : ''),
    );
    if (repetida) process.exit(1);
    if (aplicar) {
      await prisma.materia.update({
        where: { id: 57 },
        data: { nombre: NOMBRE_NUEVO, clave: CLAVE_NUEVA },
      });
      console.log('  hecho.');
    }
  }

  // 2. Borrar las materias que nadie usa (con su asignación).
  for (const materiaId of BORRAR) {
    const materia = await prisma.materia.findUnique({ where: { id: materiaId } });
    if (!materia) {
      console.log(`\nLa materia ${materiaId} ya no existe.`);
      continue;
    }
    const asignaciones = await prisma.asignacionDocente.findMany({
      where: { materiaId },
      select: { id: true },
    });
    let usadas = 0;
    for (const asignacion of asignaciones) {
      usadas += await usosDeLaAsignacion(asignacion.id);
    }
    const comoDestino = await prisma.solicitudClaseEspejo.count({
      where: { materiaDestinoId: materiaId },
    });
    console.log(
      `\nBorrar materia ${materiaId} («${materia.nombre}»): ${asignaciones.length} asignación(es), ` +
        `${usadas} uso(s) en clases o solicitudes, ${comoDestino} como materia destino`,
    );
    if (usadas > 0 || comoDestino > 0) {
      console.log('  ¡está en uso! no se borra: hay que decidir a qué materia se mueve.');
      continue;
    }
    if (aplicar) {
      await prisma.$transaction([
        prisma.asignacionDocente.deleteMany({ where: { materiaId } }),
        prisma.materia.delete({ where: { id: materiaId } }),
      ]);
      console.log('  hecho.');
    }
  }

  await inventario(aplicar ? 'después' : 'sin cambios (usa --apply)');

  // 3. La clase que usaba la materia renombrada sigue entera.
  const clase = await prisma.solicitudClaseEspejo.findFirst({
    where: { materiaDestinoId: 57 },
    select: {
      id: true,
      titulo: true,
      estado: true,
      materiaDestino: { select: { nombre: true, clave: true } },
      proyecto: { select: { id: true, estado: true } },
    },
  });
  if (clase) {
    console.log(
      `\nClase ${clase.id} «${clase.titulo}» · ${clase.estado} · materia destino ` +
        `«${clase.materiaDestino?.nombre ?? 'sin materia'}» (${clase.materiaDestino?.clave ?? '-'}) · ` +
        `proyecto ${clase.proyecto?.id ?? '-'} (${clase.proyecto?.estado ?? '-'})`,
    );
  } else {
    console.log('\nNinguna clase usa la materia 57 como destino.');
  }

  // 4. La asignación que quedó de la materia renombrada sigue viva.
  const asignacion = await prisma.asignacionDocente.findFirst({
    where: { materiaId: 57 },
    select: {
      id: true,
      materia: { select: { nombre: true } },
      docenteInstitucion: { select: { docente: { select: { usuario: { select: { correo: true } } } } } },
    },
  });
  if (asignacion) {
    console.log(
      `Asignación ${asignacion.id} de ${asignacion.docenteInstitucion.docente.usuario.correo} ` +
        `→ «${asignacion.materia.nombre}»`,
    );
  }

  await prisma.$disconnect();
})().catch(async (error) => {
  console.error('ERROR:', error.message);
  await prisma.$disconnect();
  process.exit(1);
});
