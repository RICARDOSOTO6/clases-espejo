/**
 * Fase 6.6 · Cupo, reportes y certificados de la red.
 *
 * Invariantes que se comprueban aquí:
 *
 * - **la red no bloquea el cupo**: tres integrantes de la Comunidad forman una
 *   clase (con la regla de «máximo dos por institución» se habría bloqueado el
 *   tercero, porque comparten la misma institución);
 * - el certificado de una clase de la red no lleva **país ni bandera** y usa el
 *   sello de la CACE;
 * - el reporte de la CACE **no cuenta la red como institución**;
 * - el cupo inválido se sigue rechazando.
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

describe('Fase 6.6: cupo, reportes y certificados de la red', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let comunidadId: number;
  let tokenA: string;
  let tokenB: string;
  let tokenC: string;
  let tokenPresidencia: string;
  const correos = {
    a: 'red.a.fase66@prueba.mx',
    b: 'red.b.fase66@prueba.mx',
    c: 'red.c.fase66@prueba.mx',
  };

  const dia = (dias: number) => fechaFutura(dias).toISOString().slice(0, 10);
  const instante = (dias: number, hora: number) => {
    const fecha = fechaFutura(dias);
    fecha.setUTCHours(hora, 0, 0, 0);
    return fecha.toISOString();
  };

  /** Crea un docente de la red con sesión y devuelve su token. */
  const crearMiembro = async (
    correo: string,
    nombres: string,
    indice: number,
  ) => {
    const usuario = await prisma.usuario.create({
      data: {
        nombres,
        apellidoPaterno: 'Red',
        apellidoMaterno: `Numero${indice}`,
        dni: `SOLO-FASE66-${indice}`,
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
        especialidad: 'Matemáticas',
        materiaPrincipal: 'Matemáticas',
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
    const materia = await prisma.materia.findFirst({
      where: { institucionId: comunidadId, clave: 'MATEMATICAS' },
    });
    const materiaId =
      materia?.id ??
      (
        await prisma.materia.create({
          data: {
            institucionId: comunidadId,
            clave: 'MATEMATICAS',
            nombre: 'Matemáticas',
            programaEducativo: '',
            descripcion: '',
            activa: true,
          },
        })
      ).id;
    await prisma.asignacionDocente.create({
      data: {
        docenteInstitucionId: vinculo.id,
        materiaId,
        periodoEscolar: '2026',
      },
    });
    return iniciarSesion(app, correo);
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

    tokenA = await crearMiembro(correos.a, 'Ana', 1);
    tokenB = await crearMiembro(correos.b, 'Beto', 2);
    tokenC = await crearMiembro(correos.c, 'Carla', 3);
    tokenPresidencia = await iniciarSesion(app, semilla.correos.presidencia);
  });

  afterAll(async () => {
    await app.close();
  });

  it('el cupo inválido se rechaza', async () => {
    await request(app.getHttpServer())
      .post('/convocatorias')
      .set(autenticado(tokenA))
      .send({
        titulo: 'Cupo imposible',
        materia: 'Matemáticas',
        nivelEducativo: 'Secundaria',
        objetivo: 'Comprobar que un cupo fuera de rango no se acepta.',
        pais: 'México',
        idioma: 'Español',
        modalidad: 'Virtual',
        fechaInicio: dia(20),
        fechaFin: dia(24),
        docentesMaximo: 9,
        sesiones: [
          {
            titulo: 'Sesión',
            fechaHora: instante(20, 17),
            duracionMinutos: 60,
          },
        ],
      })
      .expect(400);
  });

  it('tres integrantes de la red forman una clase: la red no bloquea el cupo', async () => {
    const creada = await request(app.getHttpServer())
      .post('/convocatorias')
      .set(autenticado(tokenA))
      .send({
        titulo: 'Clase de tres de la red',
        materia: 'Matemáticas',
        nivelEducativo: 'Secundaria',
        objetivo:
          'Comprobar que tres miembros de la Comunidad pueden compartir una clase espejo.',
        pais: 'México',
        idioma: 'Español',
        modalidad: 'Virtual',
        fechaInicio: dia(20),
        fechaFin: dia(24),
        docentesMaximo: 3,
        sesiones: [
          {
            titulo: 'Sesión',
            fechaHora: instante(20, 17),
            duracionMinutos: 60,
          },
        ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/convocatorias/${creada.body.id}/publicar`)
      .set(autenticado(tokenA))
      .send({ vigenciaDias: 30 })
      .expect(201);

    for (const token of [tokenB, tokenC]) {
      await request(app.getHttpServer())
        .post(`/convocatorias/${creada.body.id}/postulaciones`)
        .set(autenticado(token))
        .send({ mensaje: 'Me interesa compartir esta clase con ustedes.' })
        .expect(201);
    }

    // La API no devuelve el id de la postulación al postularse: se leen de la base
    // de la prueba, que es de quien escribe la prueba.
    const filas = await prisma.postulacionConvocatoria.findMany({
      where: { convocatoriaId: creada.body.id as number },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    const postulaciones = filas.map((fila) => fila.id);
    expect(postulaciones).toHaveLength(2);

    // Se acepta a los dos: la primera aceptación crea la clase con dos docentes y
    // la segunda suma el tercero. Antes de la fase 6 la segunda daba 409 porque
    // los dos son de la misma institución (la red).
    const primera = await request(app.getHttpServer())
      .post(
        `/convocatorias/${creada.body.id}/postulaciones/${postulaciones[0]}/aceptar`,
      )
      .set(autenticado(tokenA))
      .expect(201);
    expect(primera.body.proyectoId).toBeGreaterThan(0);

    const segunda = await request(app.getHttpServer())
      .post(
        `/convocatorias/${creada.body.id}/postulaciones/${postulaciones[1]}/aceptar`,
      )
      .set(autenticado(tokenA))
      .expect(201);
    expect(segunda.body.proyectoId).toBe(primera.body.proyectoId);

    const proyecto = await prisma.proyectoClaseEspejo.findUniqueOrThrow({
      where: { id: primera.body.proyectoId as number },
      select: {
        docentes: {
          select: {
            asignacionDocente: {
              select: {
                docenteInstitucion: { select: { institucionId: true } },
              },
            },
          },
        },
        participantes: {
          select: {
            institucionId: true,
            docenteInstitucionId: true,
            esRed: true,
          },
        },
      },
    });
    expect(proyecto.docentes).toHaveLength(3);
    // Fase 6.8: en la red el participante es la persona, así que hay **tres**
    // (uno por docente), todos marcados como red y cada uno con su docente.
    const deLaRed = proyecto.participantes.filter(
      (p) => p.institucionId === comunidadId,
    );
    expect(deLaRed).toHaveLength(3);
    expect(deLaRed.every((p) => p.esRed)).toBe(true);
    expect(new Set(deLaRed.map((p) => p.docenteInstitucionId)).size).toBe(3);
  });

  it('el certificado de una clase de la red no lleva país ni bandera', async () => {
    const proyecto = await prisma.proyectoClaseEspejo.findFirstOrThrow({
      where: { solicitud: { titulo: 'Clase de tres de la red' } },
      select: { id: true, participantes: { select: { institucionId: true } } },
    });

    // Lista de alumnos para poder emitir.
    const usuarioA = await prisma.usuario.findFirstOrThrow({
      where: { correo: correos.a },
      select: { id: true },
    });
    // Fase 6.8: en la red la lista es de cada docente, así que lleva dueño.
    const vinculoA = await prisma.docenteInstitucion.findFirstOrThrow({
      where: {
        institucionId: comunidadId,
        activo: true,
        docente: { usuario: { correo: correos.a } },
      },
      select: { id: true },
    });
    await prisma.listaAlumnos.create({
      data: {
        proyectoId: proyecto.id,
        institucionId: comunidadId,
        docenteInstitucionId: vinculoA.id,
        subidaPorUsuarioId: usuarioA.id,
        origen: 'PEGADO',
        consentimientoVersion: 'prueba-e2e',
        consentimientoEn: new Date(),
        alumnos: {
          create: {
            nombre: 'Alumno de la red',
            matricula: 'RED-1',
            orden: 1,
            incluido: true,
          },
        },
      },
    });
    await prisma.plantillaCertificado.create({
      data: {
        version: 1,
        activa: true,
        anchoPx: 2480,
        altoPx: 1748,
        campos: {},
        textosLegales: {},
        firmaNombre: 'Presidencia de Prueba',
      },
    });
    await prisma.proyectoClaseEspejo.update({
      where: { id: proyecto.id },
      data: { estado: 'FINALIZADO' },
    });

    const emision = await request(app.getHttpServer())
      .post(`/proyectos/${proyecto.id}/certificados/emitir`)
      .set(autenticado(tokenA))
      .send({})
      .expect(201);
    expect(emision.body.emitidos.length).toBeGreaterThan(0);

    const certificado = await prisma.certificado.findFirstOrThrow({
      where: { proyectoId: proyecto.id },
      select: { institucionesSnapshot: true },
    });
    const snapshot = JSON.stringify(certificado.institucionesSnapshot ?? {});
    // Sin país ni bandera de la red y con la etiqueta de independiente.
    expect(snapshot).toMatch(/Docente independiente/);
    expect(snapshot).not.toContain('"codigoPais":"MX"');
    expect(snapshot).not.toContain('Internacional');
  });

  it('el reporte de la CACE no cuenta la red como institución', async () => {
    const reporte = await request(app.getHttpServer())
      .get('/cace/desempeno')
      .set(autenticado(tokenPresidencia))
      .expect(200);
    const instituciones = (
      reporte.body as {
        instituciones: { id: number; nombre: string }[];
      }
    ).instituciones;
    expect(Array.isArray(instituciones)).toBe(true);
    expect(
      instituciones.some((fila) => /Comunidad de Apoyo/i.test(fila.nombre)),
    ).toBe(false);
    expect(instituciones.some((fila) => fila.id === comunidadId)).toBe(false);
  });
});
