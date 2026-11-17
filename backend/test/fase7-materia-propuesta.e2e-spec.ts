/**
 * Fase 7 · La materia de una propuesta a la red no inventa materias.
 *
 * Fallo reportado: en «Nueva solicitud», el selector «Materia de origen (tu
 * asignación)» mostraba algo que parecía una clase («Clase espejo»). Venía de que la
 * propuesta a la red se creaba con `materia: 'Clase espejo'` cuando no se elegía
 * materia destino; al aceptarla, el flujo la daba de alta como **materia** del
 * docente en la red, y aparecía en sus asignaciones.
 *
 * Lo que se comprueba aquí:
 *
 * - una propuesta a la red **sin** materia destino usa la materia de la asignación
 *   de origen (una materia de verdad);
 * - aceptarla **no** crea ninguna materia nueva en el catálogo de la red;
 * - el catálogo queda igual que antes de la propuesta.
 */
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import {
  autenticado,
  crearAppE2E,
  fechaFutura,
  iniciarSesion,
  limpiarBase,
  sembrarBase,
  type AppE2E,
  type Semilla,
} from './base-e2e';
import type { PrismaService } from '../src/prisma/prisma.service';
import { ComunidadService } from '../src/comunidad/comunidad.service';
import bcrypt from 'bcrypt';

jest.setTimeout(180000);

describe('Fase 7: la materia de una propuesta a la red', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let comunidadId: number;
  let tokenA: string;
  let tokenB: string;
  let asignacionAId: number;
  let usuarioBId: number;
  let materiasAntes: number;

  const correos = {
    a: 'materia.a.fase7@prueba.mx',
    b: 'materia.b.fase7@prueba.mx',
  };

  const miembro = async (correo: string, nombres: string, indice: number) => {
    const usuario = await prisma.usuario.create({
      data: {
        nombres,
        apellidoPaterno: 'Materia',
        apellidoMaterno: `Fase7${indice}`,
        dni: `SOLO-F7-MAT-${indice}`,
        tipoDocumento: 'Otro',
        correo,
        passwordHash: await bcrypt.hash('PruebaSegura2026', 4),
        activo: true,
        correoVerificado: true,
      },
    });
    const docente = await prisma.docente.create({
      data: {
        usuarioId: usuario.id,
        gradoAcademico: 'Maestría',
        especialidad: 'Historia',
        materiaPrincipal: 'Historia',
        pais: 'México',
        codigoPais: 'MX',
      },
    });
    const vinculo = await prisma.docenteInstitucion.create({
      data: {
        docenteId: docente.id,
        institucionId: comunidadId,
        numeroEmpleado: `COMUNIDAD-MAT-${docente.id}`,
        activo: true,
      },
    });
    const materia = await prisma.materia.findFirstOrThrow({
      where: { institucionId: comunidadId, clave: 'HISTORIA' },
    });
    const asignacion = await prisma.asignacionDocente.create({
      data: {
        docenteInstitucionId: vinculo.id,
        materiaId: materia.id,
        periodoEscolar: '2026',
      },
    });
    return {
      usuarioId: usuario.id,
      asignacionId: asignacion.id,
      token: await iniciarSesion(app, correo),
    };
  };

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);
    const comunidad = app.get(ComunidadService);
    comunidad.olvidar();
    comunidadId = await comunidad.id();

    await prisma.materia.create({
      data: {
        institucionId: comunidadId,
        clave: 'HISTORIA',
        nombre: 'Historia',
        programaEducativo: '',
        descripcion: '',
        activa: true,
      },
    });

    const a = await miembro(correos.a, 'Ana', 1);
    const b = await miembro(correos.b, 'Beto', 2);
    tokenA = a.token;
    asignacionAId = a.asignacionId;
    tokenB = b.token;
    usuarioBId = b.usuarioId;
    materiasAntes = await prisma.materia.count({
      where: { institucionId: comunidadId },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('la propuesta usa la materia de la asignación de origen', async () => {
    const creada = await request(app.getHttpServer())
      .post('/solicitudes')
      .set(autenticado(tokenA))
      .send({
        asignacionOrigenId: asignacionAId,
        institucionDestinoId: comunidadId,
        docenteDestinoUsuarioId: usuarioBId,
        titulo: 'Historia comparada',
        objetivo: 'Comprobar que la propuesta lleva la materia de verdad.',
        fechaPropuesta: fechaFutura(20).toISOString().slice(0, 10),
      })
      .expect(201);
    expect(creada.body.id).toBeGreaterThan(0);

    const fila = await prisma.solicitudColaboracion.findFirstOrThrow({
      where: {
        solicitanteUsuarioId:
          semilla.usuarioDocenteA > 0 ? undefined : undefined,
      },
      orderBy: { id: 'desc' },
      select: { materia: true, titulo: true },
    });
    expect(fila.titulo).toBe('Historia comparada');
    // Ni «Clase espejo» ni el título de la clase: la materia de la asignación.
    expect(fila.materia).toBe('Historia');
  });

  it('aceptarla no crea materias nuevas en el catálogo de la red', async () => {
    const bandeja = await request(app.getHttpServer())
      .get('/solicitudes-colaboracion')
      .set(autenticado(tokenB))
      .expect(200);
    const recibida = (
      bandeja.body as { recibidas: { id: number; titulo: string }[] }
    ).recibidas.find((s) => s.titulo === 'Historia comparada');
    expect(recibida).toBeDefined();

    const aceptada = await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${recibida!.id}/aceptar`)
      .set(autenticado(tokenB))
      .send({});
    // Aceptar puede pedir confirmación del origen; cualquiera de las dos respuestas
    // deja la solicitud en una etapa válida.
    expect([200, 201]).toContain(aceptada.status);

    const materiasDespues = await prisma.materia.count({
      where: { institucionId: comunidadId },
    });
    expect(materiasDespues).toBe(materiasAntes);

    // Y el docente no tiene ninguna asignación con una materia inventada.
    const inventadas = await prisma.asignacionDocente.count({
      where: {
        docenteInstitucion: { docenteId: { not: undefined } },
        materia: { nombre: { in: ['Clase espejo', 'clase espejo'] } },
      },
    });
    expect(inventadas).toBe(0);
  });
});
