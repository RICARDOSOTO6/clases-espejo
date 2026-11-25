/**
 * Fase 6 · migración de datos: los docentes independientes pasan a la red.
 *
 * La migración de esquema (`20261114120000_fase6_comunidad_tipo`) crea la fila de
 * la **Comunidad de Apoyo a Clases Espejo** y añade `Institucion.tipo`, pero no
 * mueve datos: eso se hace aquí, a propósito, para poder comprobar antes qué va a
 * cambiar.
 *
 * Qué hace, en este orden y sin borrar nada:
 *
 * 1. Se asegura de que la red existe.
 * 2. Por cada docente con vínculo **activo** a una institución temporal:
 *    - le crea (o reactiva) el vínculo con la Comunidad;
 *    - **desactiva** el vínculo temporal, que se conserva para el historial.
 * 3. Por cada materia de esas instituciones que tenga asignaciones activas:
 *    - crea la materia canónica en el catálogo de la Comunidad (misma clave
 *      normalizada) si no existe;
 *    - **reasigna** la asignación activa a esa materia y al vínculo nuevo;
 *    - si el docente ya tenía esa materia en la red, no la duplica: avisa.
 * 4. No toca proyectos, solicitudes, invitaciones ni certificados: las clases
 *    históricas siguen mostrando sus instituciones originales.
 *
 * Es **idempotente**: repetirlo no duplica vínculos ni materias.
 *
 * Uso (desde backend/):
 *   node scripts/fase6-migrar-comunidad.mjs --dry-run    # solo dice qué haría
 *   node scripts/fase6-migrar-comunidad.mjs              # aplica
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';

// La base de resolución es `backend/` (el padre de este script), para que
// `./dist/...` y los paquetes de `node_modules` se resuelvan igual en Windows
// y en el servidor. Antes estaba escrita con la ruta absoluta de un portátil.
const require = createRequire(join(import.meta.dirname, '..', 'package.json'));
require('dotenv').config();
const { PrismaClient } = require('./dist/generated/prisma/client');
const { claveDeMateria, periodoEscolarActual } = require('./dist/src/common/docente-solitario');

const SECO = process.argv.includes('--dry-run');
const prisma = new PrismaClient();

const NOMBRE_COMUNIDAD = 'Comunidad de Apoyo a Clases Espejo';

const resumen = {
  modo: SECO ? 'dry-run (no escribe)' : 'aplicado',
  comunidadId: null,
  vinculosCreados: 0,
  vinculosReactivados: 0,
  vinculosTemporalesDesactivados: 0,
  materiasCreadas: 0,
  materiasReutilizadas: 0,
  asignacionesMovidas: 0,
  asignacionesDuplicadas: 0,
  avisos: [],
};

/** La red existe o se crea. */
async function asegurarComunidad() {
  const existente = await prisma.institucion.findFirst({
    where: { tipo: 'COMUNIDAD' },
    orderBy: { id: 'asc' },
  });
  if (existente) return existente;
  if (SECO) {
    resumen.avisos.push('La Comunidad no existe: se crearía al aplicar.');
    return { id: null, nombre: NOMBRE_COMUNIDAD };
  }
  const creada = await prisma.institucion.create({
    data: {
      nombre: NOMBRE_COMUNIDAD,
      pais: 'Internacional',
      codigoPais: '',
      activa: true,
      registroCompleto: true,
      esTemporal: false,
      tipo: 'COMUNIDAD',
      estadoCace: 'APROBADA',
    },
  });
  return creada;
}

/** Vínculo del docente con la red: se crea o se reactiva. */
async function vincularALaComunidad(docenteId, comunidadId) {
  const existente = await prisma.docenteInstitucion.findUnique({
    where: { docenteId_institucionId: { docenteId, institucionId: comunidadId } },
  });
  if (existente) {
    if (!existente.activo && !SECO) {
      await prisma.docenteInstitucion.update({
        where: { id: existente.id },
        data: { activo: true },
      });
      resumen.vinculosReactivados += 1;
    }
    return existente;
  }
  if (SECO) {
    resumen.vinculosCreados += 1;
    return { id: null, docenteId, institucionId: comunidadId };
  }
  const creado = await prisma.docenteInstitucion.create({
    data: {
      docenteId,
      institucionId: comunidadId,
      numeroEmpleado: `COMUNIDAD-${docenteId}`,
      activo: true,
    },
  });
  resumen.vinculosCreados += 1;
  return creado;
}

/** Materia canónica en el catálogo de la red. */
async function materiaDeLaRed(comunidadId, materia) {
  const clave = claveDeMateria(materia.nombre);
  const existente = await prisma.materia.findUnique({
    where: { institucionId_clave: { institucionId: comunidadId, clave } },
  });
  if (existente) {
    resumen.materiasReutilizadas += 1;
    return existente;
  }
  if (SECO) {
    resumen.materiasCreadas += 1;
    return { id: null, nombre: materia.nombre, clave };
  }
  const creada = await prisma.materia.create({
    data: {
      institucionId: comunidadId,
      clave,
      nombre: materia.nombre.trim(),
      programaEducativo: materia.programaEducativo ?? '',
      descripcion: materia.descripcion ?? '',
      activa: true,
    },
  });
  resumen.materiasCreadas += 1;
  return creada;
}

const comunidad = await asegurarComunidad();
resumen.comunidadId = comunidad.id ?? '(nueva)';

// --- 1. Vínculos: de la institución temporal a la red -----------------------
const vinculosTemporales = await prisma.docenteInstitucion.findMany({
  where: { activo: true, institucion: { esTemporal: true } },
  include: { docente: { select: { id: true } }, institucion: { select: { nombre: true } } },
  orderBy: { id: 'asc' },
});

for (const vinculo of vinculosTemporales) {
  const nuevo = SECO
    ? await vincularALaComunidad(vinculo.docenteId, comunidad.id ?? 0)
    : await vincularALaComunidad(vinculo.docenteId, comunidad.id);
  if (!SECO && vinculo.id && nuevo.id) {
    await prisma.docenteInstitucion.update({ where: { id: vinculo.id }, data: { activo: false } });
  }
  resumen.vinculosTemporalesDesactivados += 1;
  resumen.avisos.push(
    `docente ${vinculo.docenteId}: ${vinculo.institucion.nombre} → ${NOMBRE_COMUNIDAD}`,
  );
}

// --- 2. Materias y asignaciones activas -------------------------------------
// Ojo: no se filtra por `docenteInstitucion.activo` porque el paso anterior acaba
// de desactivar el vínculo temporal. La asignación sigue colgando de él y es la
// que hay que mover; se mira la materia, que es lo que dice de dónde viene.
const asignaciones = await prisma.asignacionDocente.findMany({
  where: {
    materia: { institucion: { esTemporal: true } },
  },
  include: {
    materia: true,
    docenteInstitucion: { select: { docenteId: true, id: true } },
  },
  orderBy: { id: 'asc' },
});

for (const asignacion of asignaciones) {
  const destino = await materiaDeLaRed(comunidad.id ?? 0, asignacion.materia);
  const vinculoNuevo = await prisma.docenteInstitucion.findUnique({
    where: {
      docenteId_institucionId: {
        docenteId: asignacion.docenteInstitucion.docenteId,
        institucionId: comunidad.id ?? 0,
      },
    },
  });

  const yaExiste =
    destino.id && vinculoNuevo
      ? await prisma.asignacionDocente.findUnique({
          where: {
            docenteInstitucionId_materiaId_periodoEscolar: {
              docenteInstitucionId: vinculoNuevo.id,
              materiaId: destino.id,
              periodoEscolar: asignacion.periodoEscolar || periodoEscolarActual(),
            },
          },
        })
      : null;

  if (yaExiste) {
    resumen.asignacionesDuplicadas += 1;
    resumen.avisos.push(
      `docente ${asignacion.docenteInstitucion.docenteId}: ya tenía «${destino.nombre}» en la red; la asignación antigua se deja como historial`,
    );
    continue;
  }

  if (!SECO && destino.id && vinculoNuevo) {
    await prisma.asignacionDocente.update({
      where: { id: asignacion.id },
      data: {
        materiaId: destino.id,
        docenteInstitucionId: vinculoNuevo.id,
        periodoEscolar: asignacion.periodoEscolar || periodoEscolarActual(),
      },
    });
  }
  resumen.asignacionesMovidas += 1;
}

console.log(JSON.stringify(resumen, null, 2));
await prisma.$disconnect();
