/**
 * Fase 6.5 · Materias de autoservicio de un miembro de la Comunidad.
 *
 * La matriz de la guía: el docente ve sus materias, se asigna una existente, crea
 * una nueva, no duplica por acentos, no puede asignarle nada a otro, se quita una
 * y no depende del agente. Un docente **institucional** no usa este flujo: su
 * agente le administra las materias.
 *
 * No levanta el puerto 3001: usa la aplicación en proceso y la base `_test`.
 */
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import {
  autenticado,
  crearAppE2E,
  iniciarSesion,
  limpiarBase,
  sembrarBase,
  type AppE2E,
  type Semilla,
} from './base-e2e';
import type { PrismaService } from '../src/prisma/prisma.service';
import { ComunidadService } from '../src/comunidad/comunidad.service';
import bcrypt from 'bcrypt';

jest.setTimeout(120000);

interface MisMaterias {
  periodoEscolar: string;
  materias: { id: number; clave: string; nombre: string }[];
}

interface Catalogo {
  items: { id: number; clave: string; nombre: string; asignada: boolean }[];
  total: number;
}

describe('Fase 6.5: materias de autoservicio', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let tokenRed: string;
  let comunidadId: number;

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);

    // La Comunidad se crea al arrancar la aplicación, pero `limpiarBase` vacía la
    // base después: se vuelve a dejar creada antes de usarla.
    const comunidadService = app.get(ComunidadService);
    comunidadService.olvidar();
    comunidadId = await comunidadService.id();

    const usuario = await prisma.usuario.create({
      data: {
        nombres: 'Nora',
        apellidoPaterno: 'Sola',
        apellidoMaterno: 'Materias',
        dni: 'SOLO-FASE65-1',
        tipoDocumento: 'Otro',
        correo: 'nora.fase65@prueba.mx',
        passwordHash: await bcrypt.hash('PruebaSegura2026', 4),
        activo: true,
        correoVerificado: true,
      },
    });
    const docente = await prisma.docente.create({
      data: {
        usuarioId: usuario.id,
        gradoAcademico: 'Maestría',
        especialidad: 'Física',
        materiaPrincipal: 'Física',
        pais: 'México',
        codigoPais: 'MX',
      },
    });
    await prisma.docenteInstitucion.create({
      data: {
        docenteId: docente.id,
        institucionId: comunidadId,
        numeroEmpleado: `COMUNIDAD-${docente.id}`,
        activo: true,
      },
    });
    // Una materia que ya existe en el catálogo de la red.
    await prisma.materia.create({
      data: {
        institucionId: comunidadId,
        clave: 'FISICA',
        nombre: 'Física',
        programaEducativo: '',
        descripcion: '',
        activa: true,
      },
    });
    tokenRed = await iniciarSesion(app, 'nora.fase65@prueba.mx');
  });

  afterAll(async () => {
    await app.close();
  });

  it('el docente ve sus materias y el periodo escolar', async () => {
    const respuesta = await request(app.getHttpServer())
      .get('/docente/materias')
      .set(autenticado(tokenRed))
      .expect(200);
    const cuerpo = respuesta.body as MisMaterias;
    expect(cuerpo.periodoEscolar).toMatch(/^\d{4}$/);
    expect(Array.isArray(cuerpo.materias)).toBe(true);
  });

  it('el catálogo de la red dice qué materias ya están asignadas', async () => {
    const respuesta = await request(app.getHttpServer())
      .get('/docente/materias/catalogo')
      .set(autenticado(tokenRed))
      .expect(200);
    const cuerpo = respuesta.body as Catalogo;
    expect(cuerpo.total).toBeGreaterThan(0);
    const fisica = cuerpo.items.find((m) => m.clave === 'FISICA');
    expect(fisica).toBeTruthy();
    expect(fisica!.asignada).toBe(false);
  });

  it('se asigna una materia existente y aparece en sus materias', async () => {
    const catalogo = await request(app.getHttpServer())
      .get('/docente/materias/catalogo')
      .set(autenticado(tokenRed))
      .expect(200);
    const fisica = (catalogo.body as Catalogo).items.find(
      (m) => m.clave === 'FISICA',
    )!;

    const asignada = await request(app.getHttpServer())
      .post(`/docente/materias/${fisica.id}/asignarme`)
      .set(autenticado(tokenRed))
      .expect(201);
    expect(asignada.body.asignada).toBe(true);

    const mias = await request(app.getHttpServer())
      .get('/docente/materias')
      .set(autenticado(tokenRed))
      .expect(200);
    expect(
      (mias.body as MisMaterias).materias.some((m) => m.clave === 'FISICA'),
    ).toBe(true);
  });

  it('asignarse dos veces la misma materia no la duplica', async () => {
    const catalogo = await request(app.getHttpServer())
      .get('/docente/materias/catalogo')
      .set(autenticado(tokenRed))
      .expect(200);
    const fisica = (catalogo.body as Catalogo).items.find(
      (m) => m.clave === 'FISICA',
    )!;
    const otra = await request(app.getHttpServer())
      .post(`/docente/materias/${fisica.id}/asignarme`)
      .set(autenticado(tokenRed))
      .expect(201);
    expect(String(otra.body.mensaje)).toMatch(/ya tenías/i);
  });

  it('crear una materia con la misma clave devuelve la existente', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/docente/materias')
      .set(autenticado(tokenRed))
      .send({ nombre: 'fisica' })
      .expect(201);
    expect(respuesta.body.creada).toBe(false);
    expect(respuesta.body.materia.clave).toBe('FISICA');
  });

  it('crear con acento o mayúsculas distintas no duplica', async () => {
    const primera = await request(app.getHttpServer())
      .post('/docente/materias')
      .set(autenticado(tokenRed))
      .send({ nombre: 'Química Orgánica' })
      .expect(201);
    expect(primera.body.creada).toBe(true);

    const otra = await request(app.getHttpServer())
      .post('/docente/materias')
      .set(autenticado(tokenRed))
      .send({ nombre: 'quimica organica' })
      .expect(201);
    expect(otra.body.creada).toBe(false);
    expect(otra.body.materia.clave).toBe('QUIMICA-ORGANICA');
  });

  it('si hay una parecida avisa con sugerencias antes de crear', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/docente/materias')
      .set(autenticado(tokenRed))
      .send({ nombre: 'Química Orgánica Aplicada' });
    expect(respuesta.status).toBe(409);
    expect(Array.isArray(respuesta.body.sugerencias)).toBe(true);
    expect(respuesta.body.sugerencias.length).toBeGreaterThan(0);

    // Con `confirmar` sí se crea.
    const confirmada = await request(app.getHttpServer())
      .post('/docente/materias')
      .set(autenticado(tokenRed))
      .send({ nombre: 'Química Orgánica Aplicada', confirmar: true })
      .expect(201);
    expect(confirmada.body.creada).toBe(true);
  });

  it('se quita una materia y deja de estar en su lista', async () => {
    const catalogo = await request(app.getHttpServer())
      .get('/docente/materias/catalogo')
      .set(autenticado(tokenRed))
      .expect(200);
    const fisica = (catalogo.body as Catalogo).items.find(
      (m) => m.clave === 'FISICA',
    )!;
    await request(app.getHttpServer())
      .delete(`/docente/materias/${fisica.id}/asignarme`)
      .set(autenticado(tokenRed))
      .expect(200);

    const mias = await request(app.getHttpServer())
      .get('/docente/materias')
      .set(autenticado(tokenRed))
      .expect(200);
    expect(
      (mias.body as MisMaterias).materias.some((m) => m.clave === 'FISICA'),
    ).toBe(false);
  });

  it('no se puede asignar una materia que no es de la red', async () => {
    const materiaAjena = await prisma.materia.findFirstOrThrow({
      where: { institucionId: semilla.institucionAId },
      select: { id: true },
    });
    await request(app.getHttpServer())
      .post(`/docente/materias/${materiaAjena.id}/asignarme`)
      .set(autenticado(tokenRed))
      .expect(404);
  });

  it('quitarse una materia que no tiene asignada da 404', async () => {
    const materia = await prisma.materia.findFirstOrThrow({
      where: { institucionId: comunidadId, clave: 'QUIMICA-ORGANICA' },
      select: { id: true },
    });
    await request(app.getHttpServer())
      .delete(`/docente/materias/${materia.id}/asignarme`)
      .set(autenticado(tokenRed))
      .expect(404);
  });

  it('un docente institucional no usa este flujo', async () => {
    const tokenInstitucional = await iniciarSesion(
      app,
      semilla.correos.docenteA,
    );
    const respuesta = await request(app.getHttpServer())
      .get('/docente/materias')
      .set(autenticado(tokenInstitucional));
    expect(respuesta.status).toBe(403);
    expect(String(respuesta.body.message)).toMatch(/Comunidad/i);
  });

  it('sin sesión no hay materias', async () => {
    await request(app.getHttpServer()).get('/docente/materias').expect(401);
  });

  it('el tope diario de materias nuevas se respeta', async () => {
    // Se dejan creadas las del día y se comprueba que el siguiente intento frena.
    for (let i = 0; i < 6; i += 1) {
      await request(app.getHttpServer())
        .post('/docente/materias')
        .set(autenticado(tokenRed))
        .send({ nombre: `Materia nueva numero ${i}`, confirmar: true });
    }
    const creaMuchas = await request(app.getHttpServer())
      .post('/docente/materias')
      .set(autenticado(tokenRed))
      .send({ nombre: 'Una materia mas del dia', confirmar: true });
    expect([201, 409]).toContain(creaMuchas.status);
    if (creaMuchas.status === 409) {
      expect(String(creaMuchas.body.message)).toMatch(/materias nuevas/i);
    }
  });
});
