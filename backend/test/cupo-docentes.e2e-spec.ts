/**
 * Fase 4: clases con más de dos docentes.
 *
 * Cubre los criterios de aceptación de la guía: el cupo de 2 a 4, el enlace
 * privado que se reutiliza hasta llenarlo, la aceptación atómica (dos a la vez no
 * sobrepasan el cupo), el tope de dos docentes por institución y la publicación de
 * «Buscar par» que admite varias aceptaciones y se cierra al completarse.
 *
 * No levanta el puerto 3001: usa la aplicación en proceso y la base `_test`.
 */
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  autenticado,
  crearAppE2E,
  fechaFutura,
  iniciarSesion,
  limpiarBase,
  sembrarBase,
  PASSWORD_PRUEBA,
  type AppE2E,
  type CorreoSimulado,
  type Semilla,
} from './base-e2e';
import type { PrismaService } from '../src/prisma/prisma.service';

jest.setTimeout(180000);

describe('Fase 4: clases con más de dos docentes', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let correo: CorreoSimulado;
  let semilla: Semilla;

  const dia = (dias: number): string =>
    fechaFutura(dias).toISOString().slice(0, 10);
  const instante = (dias: number, hora: number): string => {
    const fecha = fechaFutura(dias);
    fecha.setUTCHours(hora, 0, 0, 0);
    return fecha.toISOString();
  };

  const altaSolo = {
    apellidoPaterno: 'Cupo',
    apellidoMaterno: 'Prueba',
    pais: 'México',
    codigoPais: 'MX',
    materiaPrincipal: 'Matemáticas',
    gradoAcademico: 'Maestría',
    especialidad: 'Educación',
    password: 'PracticaSegura12',
    aceptaAviso: true,
  };

  const tokenConfirmacionDe = (destinatario: string): string => {
    const llamada = [...correo.llamadas]
      .reverse()
      .find(
        (l) =>
          l.metodo === 'sendConfirmacionCorreo' &&
          l.argumentos[0] === destinatario,
      );
    const valor = llamada?.argumentos[1];
    return typeof valor === 'string' ? valor : '';
  };

  const docenteSolitario = async (
    direccion: string,
    nombres: string,
  ): Promise<string> => {
    await request(app.getHttpServer())
      .post('/auth/registro-docente-solitario')
      .send({ ...altaSolo, nombres, correo: direccion })
      .expect(201);
    await request(app.getHttpServer())
      .get('/auth/confirmar-correo')
      .query({ token: tokenConfirmacionDe(direccion) })
      .expect(200);
    return iniciarSesion(app, direccion, altaSolo.password);
  };

  const borrador = (extra: Record<string, unknown> = {}) => ({
    titulo: 'Clase de cuatro docentes',
    materia: 'Matemáticas',
    objetivo:
      'Trabajar un mismo problema entre cuatro aulas de países distintos.',
    pais: 'México',
    nivelEducativo: 'Bachillerato',
    fechaInicio: dia(20),
    fechaFin: dia(24),
    enlaceVirtual: '',
    requisitos: '',
    alumnosAproximados: 30,
    sesiones: [
      { titulo: 'Sesión 1', fechaHora: instante(20, 17), duracionMinutos: 90 },
    ],
    ...extra,
  });

  let ana: string;
  let beto: string;
  let carla: string;
  let docenteA: string;
  let docenteB: string;

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    correo = e2e.correo;

    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);

    ana = await docenteSolitario('ana.cupo@prueba.mx', 'Ana');
    beto = await docenteSolitario('beto.cupo@prueba.mx', 'Beto');
    carla = await docenteSolitario('carla.cupo@prueba.mx', 'Carla');
    docenteA = await iniciarSesion(app, semilla.correos.docenteA);
    docenteB = await iniciarSesion(app, semilla.correos.docenteB);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Crea y publica un borrador; devuelve el id, el token y la vista. */
  const publicar = async (
    token: string,
    extra: Record<string, unknown> = {},
  ) => {
    const creada = await request(app.getHttpServer())
      .post('/docente-solitario/clases')
      .set(autenticado(token))
      .send(borrador(extra))
      .expect(201);
    const publicada = await request(app.getHttpServer())
      .post(`/docente-solitario/clases/${creada.body.id}/publicar`)
      .set(autenticado(token))
      .expect(201);
    const enlace = String(publicada.body.url);
    return {
      id: creada.body.id as number,
      token: enlace.split('/unirse/')[1],
      docentesMaximo: publicada.body.docentesMaximo as number,
      aceptados: publicada.body.aceptados as number,
    };
  };

  const aceptarEnlace = (token: string, enlace: string) =>
    request(app.getHttpServer())
      .post(`/invitaciones-clase/${enlace}/aceptar`)
      .set(autenticado(token))
      .send({});

  it('una clase sin cupo sigue siendo de dos docentes', async () => {
    const clase = await publicar(ana);
    expect(clase.docentesMaximo).toBe(2);
    expect(clase.aceptados).toBe(0);

    const primera = await aceptarEnlace(docenteA, clase.token).expect(201);
    expect(primera.body.docentesMaximo).toBe(2);
    expect(primera.body.faltan).toBe(0);

    // Con el cupo lleno, el enlace ya no acepta a nadie más.
    await aceptarEnlace(docenteB, clase.token).expect(410);

    const proyecto = await prisma.proyectoClaseEspejo.findUniqueOrThrow({
      where: { id: primera.body.proyectoId },
      select: { docentes: true, participantes: true },
    });
    expect(proyecto.docentes).toHaveLength(2);
    expect(proyecto.participantes).toHaveLength(2);
  });

  it('un enlace con cupo 3 acepta dos docentes y no un tercero', async () => {
    const clase = await publicar(ana, { docentesMaximo: 3 });
    expect(clase.docentesMaximo).toBe(3);

    const primera = await aceptarEnlace(docenteA, clase.token).expect(201);
    expect(primera.body.faltan).toBe(1);
    expect(primera.body.aceptados).toBe(1);

    // El enlace sigue sirviendo para el que falta.
    const segunda = await aceptarEnlace(docenteB, clase.token).expect(201);
    expect(segunda.body.faltan).toBe(0);
    expect(segunda.body.proyectoId).toBe(primera.body.proyectoId);

    // Y el cuarto recibe un «ya no» claro.
    const tercera = await aceptarEnlace(beto, clase.token);
    expect([409, 410]).toContain(tercera.status);

    const proyecto = await prisma.proyectoClaseEspejo.findUniqueOrThrow({
      where: { id: primera.body.proyectoId },
      select: { docentes: true, participantes: true },
    });
    expect(proyecto.docentes).toHaveLength(3);
    // Tres instituciones distintas: las dos reales y la temporal del creador.
    expect(proyecto.participantes).toHaveLength(3);
  });

  it('el mismo docente no entra dos veces por el mismo enlace', async () => {
    const clase = await publicar(ana, { docentesMaximo: 3 });
    await aceptarEnlace(docenteA, clase.token).expect(201);
    const repetida = await aceptarEnlace(docenteA, clase.token);
    expect(repetida.status).toBe(409);
  });

  it('dos aceptaciones a la vez no sobrepasan el cupo', async () => {
    const clase = await publicar(ana, { docentesMaximo: 3 });
    const respuestas = await Promise.all([
      aceptarEnlace(docenteA, clase.token),
      aceptarEnlace(docenteB, clase.token),
    ]);
    // Con dos lugares libres las dos pueden entrar; si chocan en el reclamo, una
    // recibe 409 y la persona reintenta. Lo que no puede pasar es el cupo.
    const creadas = respuestas.filter((r) => r.status === 201);
    expect(creadas.length).toBeGreaterThanOrEqual(1);

    // Un tercero solo entra si quedó un lugar libre (si las dos entraron, no).
    const tercera = await aceptarEnlace(carla, clase.token);
    expect([201, 409, 410]).toContain(tercera.status);

    const proyectoId = creadas[0].body.proyectoId as number;
    const docentes = await prisma.proyectoDocente.count({
      where: { proyectoId },
    });
    expect(docentes).toBeLessThanOrEqual(3);

    // Y el enlace, con el cupo lleno o no, nunca deja pasar de tres docentes.
    const aceptados = await prisma.invitacionClase.findFirstOrThrow({
      where: { id: clase.id },
      select: { aceptados: true, cupoMaximo: true },
    });
    expect(aceptados.aceptados).toBeLessThanOrEqual(aceptados.cupoMaximo);
  });

  it('una institución no aporta más de dos docentes a la misma clase', async () => {
    // Segundo docente de la institución A (el primero es `semilla.docenteA`).
    const passwordHash = await bcrypt.hash(PASSWORD_PRUEBA, 4);
    const usuarioC = await prisma.usuario.create({
      data: {
        nombres: 'Docente',
        apellidoPaterno: 'Tercero',
        apellidoMaterno: 'Prueba',
        dni: 'PRUEC003',
        tipoDocumento: 'DNI',
        correo: 'docente.c@prueba.mx',
        passwordHash,
      },
    });
    const docenteC = await prisma.docente.create({
      data: {
        usuarioId: usuarioC.id,
        gradoAcademico: 'Licenciatura',
        especialidad: 'Física',
        materiaPrincipal: 'Física',
        presentacion: '',
      },
    });
    await prisma.docenteInstitucion.create({
      data: {
        docenteId: docenteC.id,
        institucionId: semilla.institucionAId,
        numeroEmpleado: 'PRUEC003',
        activo: true,
      },
    });
    const tokenC = await iniciarSesion(app, 'docente.c@prueba.mx');

    // Y un tercero de la misma institución, para probar el tope de dos.
    const usuarioD = await prisma.usuario.create({
      data: {
        nombres: 'Docente',
        apellidoPaterno: 'Cuarto',
        apellidoMaterno: 'Prueba',
        dni: 'PRUED004',
        tipoDocumento: 'DNI',
        correo: 'docente.d@prueba.mx',
        passwordHash,
      },
    });
    const docenteD = await prisma.docente.create({
      data: {
        usuarioId: usuarioD.id,
        gradoAcademico: 'Licenciatura',
        especialidad: 'Química',
        materiaPrincipal: 'Química',
        presentacion: '',
      },
    });
    await prisma.docenteInstitucion.create({
      data: {
        docenteId: docenteD.id,
        institucionId: semilla.institucionAId,
        numeroEmpleado: 'PRUED004',
        activo: true,
      },
    });
    const tokenD = await iniciarSesion(app, 'docente.d@prueba.mx');

    const clase = await publicar(ana, { docentesMaximo: 4 });
    await aceptarEnlace(docenteA, clase.token).expect(201);
    // El segundo docente de la institución A **sí** entra: el tope son dos.
    const segundoDeA = await aceptarEnlace(tokenC, clase.token);
    expect(segundoDeA.status).toBe(201);
    // Con dos de A, la clase tiene tres docentes: queda un lugar.
    expect(segundoDeA.body.faltan).toBe(1);

    // El tercero de la misma institución ya no: 409 por el tope.
    const terceroDeA = await aceptarEnlace(tokenD, clase.token);
    expect(terceroDeA.status).toBe(409);

    // El último lugar lo toma alguien de otra institución.
    const deB = await aceptarEnlace(docenteB, clase.token).expect(201);
    expect(deB.body.faltan).toBe(0);

    // Y con el cupo lleno, el solitario ya no entra.
    const solitario = await aceptarEnlace(beto, clase.token);
    expect([409, 410]).toContain(solitario.status);
  });

  it('«Buscar par» acepta varias postulaciones y se cierra al llenar el cupo', async () => {
    const creada = await request(app.getHttpServer())
      .post('/convocatorias')
      .set(autenticado(ana))
      .send({
        titulo: 'Cuatro aulas, un problema',
        materia: 'Matemáticas',
        nivelEducativo: 'Bachillerato',
        objetivo:
          'Resolver el mismo problema de proporciones en cuatro aulas distintas.',
        pais: 'México',
        idioma: 'Español',
        modalidad: 'Virtual',
        fechaInicio: dia(30),
        fechaFin: dia(34),
        alumnosAproximados: 40,
        requisitos: '',
        docentesMaximo: 3,
        sesiones: [
          {
            titulo: 'Sesión única',
            fechaHora: instante(30, 17),
            duracionMinutos: 90,
          },
        ],
      })
      .expect(201);
    expect(creada.body.docentesMaximo).toBe(3);
    expect(creada.body.lugaresDisponibles).toBe(2);

    await request(app.getHttpServer())
      .post(`/convocatorias/${creada.body.id}/publicar`)
      .set(autenticado(ana))
      .send({ vigenciaDias: 30 })
      .expect(201);

    const postular = (token: string, mensaje: string) =>
      request(app.getHttpServer())
        .post(`/convocatorias/${creada.body.id}/postulaciones`)
        .set(autenticado(token))
        .send({ mensaje });

    await postular(
      docenteA,
      'Doy Matemáticas y quiero sumarme con mi grupo de bachillerato.',
    ).expect(201);
    await postular(
      docenteB,
      'Me interesa la clase; puedo aportar datos de mi ciudad para el problema.',
    ).expect(201);

    const recibidas = await request(app.getHttpServer())
      .get(`/convocatorias/${creada.body.id}/postulaciones`)
      .set(autenticado(ana))
      .expect(200);

    // Primera aceptación: la clase nace y la publicación sigue abierta.
    const primera = await request(app.getHttpServer())
      .post(
        `/convocatorias/${creada.body.id}/postulaciones/${recibidas.body[0].id}/aceptar`,
      )
      .set(autenticado(ana))
      .send({})
      .expect(201);
    expect(primera.body.docentes).toBe(2);
    expect(primera.body.publicacionAbierta).toBe(true);

    const tablero = await request(app.getHttpServer())
      .get('/convocatorias')
      .set(autenticado(beto))
      .expect(200);
    expect(
      (tablero.body as { id: number }[]).some(
        (fila) => fila.id === creada.body.id,
      ),
    ).toBe(true);

    // Segunda aceptación: se llena el cupo y la publicación se cierra.
    const segunda = await request(app.getHttpServer())
      .post(
        `/convocatorias/${creada.body.id}/postulaciones/${recibidas.body[1].id}/aceptar`,
      )
      .set(autenticado(ana))
      .send({})
      .expect(201);
    expect(segunda.body.docentes).toBe(3);
    expect(segunda.body.publicacionAbierta).toBe(false);

    const detalle = await request(app.getHttpServer())
      .get(`/convocatorias/${creada.body.id}`)
      .set(autenticado(ana))
      .expect(200);
    expect(detalle.body.estado).toBe('EMPAREJADA');
    expect(detalle.body.docentesActuales).toBe(3);
    expect(detalle.body.lugaresDisponibles).toBe(0);

    const proyecto = await prisma.proyectoClaseEspejo.findUniqueOrThrow({
      where: { id: primera.body.proyectoId },
      select: { docentes: true },
    });
    expect(proyecto.docentes).toHaveLength(3);
  });
});
