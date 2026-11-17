/**
 * Fase 7 · Un solo formulario de solicitud, con la red entre los destinos.
 *
 * Lo que se comprueba:
 *
 * - `GET /instituciones?conRed=1` incluye la **red de la CACE** y no la mete en la
 *   lista normal (sin el parámetro no aparece);
 * - una institución real sigue recibiendo la propuesta y **su agente asigna** al
 *   docente (el flujo de siempre, sin tocar);
 * - al pedirle una clase a la **red** hay que elegir al docente, y la propuesta le
 *   llega a él como solicitud **directa** (la red no asigna a nadie);
 * - pedirla a la red **sin** docente se rechaza con un mensaje que lo explica.
 *
 * No levanta el puerto 3001: usa la aplicación en proceso y la base `_test`.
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

describe('Fase 7: la red entre los destinos del formulario de solicitud', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let comunidadId: number;
  let tokenRed: string;
  let tokenDestino: string;
  let usuarioDestinoId: number;
  let asignacionOrigenId: number;

  const correos = {
    red: 'nueva.red.fase7@prueba.mx',
    destino: 'nueva.destino.fase7@prueba.mx',
  };

  const miembroDeLaRed = async (
    correo: string,
    nombres: string,
    indice: number,
  ) => {
    const usuario = await prisma.usuario.create({
      data: {
        nombres,
        apellidoPaterno: 'Red',
        apellidoMaterno: `Fase7${indice}`,
        dni: `SOLO-FASE7-${indice}`,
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
        numeroEmpleado: `COMUNIDAD-${docente.id}`,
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
    const comunidadService = app.get(ComunidadService);
    comunidadService.olvidar();
    comunidadId = await comunidadService.id();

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

    const red = await miembroDeLaRed(correos.red, 'Quien', 1);
    const destino = await miembroDeLaRed(correos.destino, 'Destino', 2);
    tokenRed = red.token;
    asignacionOrigenId = red.asignacionId;
    tokenDestino = destino.token;
    usuarioDestinoId = destino.usuarioId;
  });

  afterAll(async () => {
    await app.close();
  });

  it('la lista normal no trae la red; con «conRed» sí', async () => {
    const sinRed = await request(app.getHttpServer())
      .get('/instituciones')
      .set(autenticado(tokenRed))
      .expect(200);
    const conRed = await request(app.getHttpServer())
      .get('/instituciones?conRed=1')
      .set(autenticado(tokenRed))
      .expect(200);

    const nombresSin = (sinRed.body as { nombre: string }[]).map(
      (i) => i.nombre,
    );
    const conRedLista = conRed.body as {
      id: number;
      nombre: string;
      tipo?: string;
      pais: string;
      codigoPais: string;
    }[];
    expect(nombresSin.some((n) => /Comunidad de Apoyo/i.test(n))).toBe(false);
    const red = conRedLista.find((i) => i.id === comunidadId);
    expect(red).toBeDefined();
    expect(red?.tipo).toBe('COMUNIDAD');
    // Sin país ni bandera: la red no tiene ninguna de las dos.
    expect(red?.pais).toBe('');
    expect(red?.codigoPais).toBe('');
  });

  it('pedirle una clase a la red sin elegir docente se rechaza con explicación', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/solicitudes')
      .set(autenticado(tokenRed))
      .send({
        asignacionOrigenId,
        institucionDestinoId: comunidadId,
        titulo: 'Historia comparada',
        objetivo: 'Comparar dos procesos históricos con las mismas fuentes.',
        fechaPropuesta: fechaFutura(20).toISOString().slice(0, 10),
      })
      .expect(400);
    expect(String(respuesta.body.message)).toMatch(/elegir al docente/i);
  });

  it('elegir la red y el docente crea una solicitud directa para él', async () => {
    const fecha = fechaFutura(20).toISOString().slice(0, 10);
    await request(app.getHttpServer())
      .post('/solicitudes')
      .set(autenticado(tokenRed))
      .send({
        asignacionOrigenId,
        institucionDestinoId: comunidadId,
        docenteDestinoUsuarioId: usuarioDestinoId,
        titulo: 'Historia comparada',
        objetivo: 'Comparar dos procesos históricos con las mismas fuentes.',
        fechaPropuesta: fecha,
      })
      .expect(201);

    // Llega a la bandeja del docente elegido como solicitud directa.
    const bandeja = await request(app.getHttpServer())
      .get('/solicitudes-colaboracion')
      .set(autenticado(tokenDestino))
      .expect(200);
    const recibidas = (
      bandeja.body as { recibidas: { titulo: string; destinoTipo: string }[] }
    ).recibidas;
    expect(recibidas.some((s) => s.titulo === 'Historia comparada')).toBe(true);
    expect(recibidas.every((s) => s.destinoTipo === 'DOCENTE')).toBe(true);
  });

  it('una institución real sigue recibiendo la propuesta para asignar', async () => {
    // El docente de una institución real propone a otra institución real: no se
    // convierte en directa, la decide el agente del destino.
    const tokenInstitucional = await iniciarSesion(
      app,
      semilla.correos.docenteA,
    );
    const asignaciones = await request(app.getHttpServer())
      .get('/asignaciones/mias')
      .set(autenticado(tokenInstitucional))
      .expect(200);
    const primera = (asignaciones.body as { id: number }[])[0];
    expect(primera).toBeDefined();

    const destinoReal = semilla.institucionBId;
    const respuesta = await request(app.getHttpServer())
      .post('/solicitudes')
      .set(autenticado(tokenInstitucional))
      .send({
        asignacionOrigenId: primera.id,
        institucionDestinoId: destinoReal,
        titulo: 'Clase entre instituciones',
        objetivo:
          'Comprobar que el flujo institucional no cambió con la fase 7.',
        fechaPropuesta: fechaFutura(25).toISOString().slice(0, 10),
      });
    expect(respuesta.status).toBe(201);
    expect(respuesta.body.estado).toBe('PENDIENTE');
    expect(respuesta.body.asignacionDestinoId).toBeNull();
  });
});
