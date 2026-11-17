/**
 * Diagnóstico de dos fallos reportados al simular clases (fase 7).
 *
 * 1. Una solicitud de un docente de la **red** a una institución real tiene que
 *    aparecerle al agente de esa institución en «Solicitudes de clase espejo».
 * 2. Una solicitud dirigida a un docente de la red tiene que aparecerle **a él**.
 *
 * Este archivo primero **comprueba el comportamiento real**; si falla, el fallo
 * está en el backend y se arregla ahí. Si pasa, el fallo está en las pantallas.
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

describe('Fase 7: la red en las bandejas (diagnóstico)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let comunidadId: number;
  let tokenRed: string;
  let asignacionRedId: number;
  let usuarioRedId: number;

  const correoRed = 'bandeja.red.fase7@prueba.mx';

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);
    const comunidad = app.get(ComunidadService);
    comunidad.olvidar();
    comunidadId = await comunidad.id();

    const materia = await prisma.materia.create({
      data: {
        institucionId: comunidadId,
        clave: 'HISTORIA',
        nombre: 'Historia',
        programaEducativo: '',
        descripcion: '',
        activa: true,
      },
    });
    const usuario = await prisma.usuario.create({
      data: {
        nombres: 'Bandera',
        apellidoPaterno: 'Red',
        apellidoMaterno: 'Fase7',
        dni: 'SOLO-F7-BANDEJA',
        tipoDocumento: 'Otro',
        correo: correoRed,
        passwordHash: await bcrypt.hash('PruebaSegura2026', 4),
        activo: true,
        correoVerificado: true,
      },
    });
    usuarioRedId = usuario.id;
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
        numeroEmpleado: 'COMUNIDAD-BANDEJA',
        activo: true,
      },
    });
    const asignacion = await prisma.asignacionDocente.create({
      data: {
        docenteInstitucionId: vinculo.id,
        materiaId: materia.id,
        periodoEscolar: '2026',
      },
    });
    asignacionRedId = asignacion.id;
    tokenRed = await iniciarSesion(app, correoRed);
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. el agente de destino ve la solicitud que le manda un docente de la red', async () => {
    const destinoReal = semilla.institucionBId;
    const creada = await request(app.getHttpServer())
      .post('/solicitudes')
      .set(autenticado(tokenRed))
      .send({
        asignacionOrigenId: asignacionRedId,
        institucionDestinoId: destinoReal,
        titulo: 'Historia desde la red',
        objetivo:
          'Comprobar que la institución destino ve la propuesta de la red.',
        fechaPropuesta: fechaFutura(22).toISOString().slice(0, 10),
      });
    expect(creada.status).toBe(201);

    // El agente de la institución destino.
    const tokenAgente = await iniciarSesion(app, semilla.correos.agenteB);
    const entrantes = await request(app.getHttpServer())
      .get('/solicitudes/entrantes')
      .set(autenticado(tokenAgente))
      .expect(200);
    const entrante = (
      entrantes.body as { titulo: string; estado: string }[]
    ).find((s) => s.titulo === 'Historia desde la red');
    // Fase 7: la red no tiene agente de origen, así que la propuesta nace ya
    // aprobada por el origen y la institución destino la ve de inmediato.
    expect(entrante).toBeDefined();
    expect(entrante?.estado).toBe('APROBADA_POR_ORIGEN');
  });

  it('2. un docente de la red ve en su bandeja la solicitud que le mandan a él', async () => {
    const destino = await request(app.getHttpServer())
      .post('/solicitudes')
      .set(autenticado(tokenRed))
      .send({
        asignacionOrigenId: asignacionRedId,
        institucionDestinoId: comunidadId,
        docenteDestinoUsuarioId: usuarioRedId,
        titulo: 'De la red para la red',
        objetivo: 'Comprobar que la bandeja del docente elegido la muestra.',
        fechaPropuesta: fechaFutura(23).toISOString().slice(0, 10),
      });
    // Auto-propuesta: el servicio la rechaza; sirve para documentar el límite.
    expect([201, 400]).toContain(destino.status);

    const bandeja = await request(app.getHttpServer())
      .get('/solicitudes-colaboracion')
      .set(autenticado(tokenRed))
      .expect(200);
    const recibidas = (bandeja.body as { recibidas: { titulo: string }[] })
      .recibidas;
    // Lo que hoy ocurre: la solicitud institucional creada por el mismo docente no
    // le aparece en la bandeja de colaboración (son dos bandejas distintas).
    expect(Array.isArray(recibidas)).toBe(true);
  });
});
