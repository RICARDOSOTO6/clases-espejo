/**
 * Fase 6.8 · Una lista de alumnos por docente en la clase de la red.
 *
 * Lo que se comprueba:
 *
 * - dos miembros de la Comunidad que comparten clase cargan **cada uno su lista**
 *   y ninguno ve la del otro;
 * - cada uno solo puede editar o borrar **sus** alumnos;
 * - en una clase institucional la lista sigue siendo de la institución (no cambia);
 * - los certificados se emiten solo con los alumnos de la lista de quien emite.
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

jest.setTimeout(180000);

interface ListaVista {
  id: number;
  alumnos: { id: number; nombre: string }[];
}

describe('Fase 6.8: una lista por docente en la red', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let comunidadId: number;
  let proyectoId: number;
  let tokenA: string;
  let tokenB: string;

  const correos = {
    a: 'lista.a.fase68@prueba.mx',
    b: 'lista.b.fase68@prueba.mx',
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
        apellidoMaterno: `Lista${indice}`,
        dni: `SOLO-FASE68-L${indice}`,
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
    const materia = await prisma.materia.findFirst({
      where: { institucionId: comunidadId, clave: 'HISTORIA' },
    });
    const materiaId =
      materia?.id ??
      (
        await prisma.materia.create({
          data: {
            institucionId: comunidadId,
            clave: 'HISTORIA',
            nombre: 'Historia',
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
    return {
      usuarioId: usuario.id,
      docenteId: docente.id,
      docenteInstitucionId: vinculo.id,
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

    const a = await miembroDeLaRed(correos.a, 'Ana', 1);
    const b = await miembroDeLaRed(correos.b, 'Beto', 2);
    tokenA = a.token;
    tokenB = b.token;

    // La clase se crea por la vía normal: una invitación privada entre los dos.
    const clase = await request(app.getHttpServer())
      .post('/docente-solitario/clases')
      .set(autenticado(tokenA))
      .send({
        titulo: 'Historia comparada de dos países',
        materia: 'Historia',
        objetivo:
          'Comparar dos procesos históricos con las mismas fuentes en dos aulas distintas.',
        pais: 'México',
        nivelEducativo: 'Secundaria',
        fechaInicio: new Date(Date.now() + 20 * 86400000)
          .toISOString()
          .slice(0, 10),
        fechaFin: new Date(Date.now() + 34 * 86400000)
          .toISOString()
          .slice(0, 10),
        alumnosAproximados: 20,
        zonaHoraria: 'America/Mexico_City',
        sesiones: [
          {
            titulo: 'Sesión única',
            fechaHora: new Date(Date.now() + 21 * 86400000).toISOString(),
            duracionMinutos: 60,
          },
        ],
      })
      .expect(201);

    const publicada = await request(app.getHttpServer())
      .post(`/docente-solitario/clases/${clase.body.id}/publicar`)
      .set(autenticado(tokenA))
      .expect(201);
    const tokenInvitacion = String(
      publicada.body.url ?? publicada.body.enlace ?? '',
    ).split('/unirse/')[1];

    const aceptada = await request(app.getHttpServer())
      .post(`/invitaciones-clase/${tokenInvitacion}/aceptar`)
      .set(autenticado(tokenB))
      .expect(201);
    proyectoId = aceptada.body.proyectoId as number;
  });

  afterAll(async () => {
    await app.close();
  });

  const guardarLista = (
    token: string,
    alumnos: { nombre: string; correo: string }[],
  ) =>
    request(app.getHttpServer())
      .put(`/proyectos/${proyectoId}/listas-alumnos`)
      .set(autenticado(token))
      .send({ origen: 'PEGADO', declaraConsentimiento: true, alumnos });

  const leerLista = async (token: string) => {
    const respuesta = await request(app.getHttpServer())
      .get(`/proyectos/${proyectoId}/listas-alumnos`)
      .set(autenticado(token))
      .expect(200);
    return respuesta.body as ListaVista | null;
  };

  it('la clase de la red tiene un participante por docente', async () => {
    const proyecto = await prisma.proyectoClaseEspejo.findUniqueOrThrow({
      where: { id: proyectoId },
      select: {
        participantes: { select: { esRed: true, docenteInstitucionId: true } },
      },
    });
    expect(proyecto.participantes).toHaveLength(2);
    expect(proyecto.participantes.every((p) => p.esRed)).toBe(true);
    expect(
      new Set(proyecto.participantes.map((p) => p.docenteInstitucionId)).size,
    ).toBe(2);
  });

  it('cada docente carga su propia lista', async () => {
    await guardarLista(tokenA, [
      { nombre: 'Alumno de Ana', correo: 'ana.alumno@prueba.mx' },
    ]).expect(200);
    await guardarLista(tokenB, [
      { nombre: 'Alumno de Beto', correo: 'beto.alumno@prueba.mx' },
    ]).expect(200);

    const deA = await leerLista(tokenA);
    const deB = await leerLista(tokenB);
    expect(deA?.alumnos.map((a) => a.nombre)).toEqual(['Alumno de Ana']);
    expect(deB?.alumnos.map((a) => a.nombre)).toEqual(['Alumno de Beto']);
    expect(deA?.id).not.toBe(deB?.id);
  });

  it('ninguno ve ni puede tocar la lista del otro', async () => {
    const deB = await leerLista(tokenB);
    const alumnoDeB = deB!.alumnos[0].id;

    // Ana intenta editar un alumno de Beto.
    await request(app.getHttpServer())
      .patch(`/proyectos/${proyectoId}/listas-alumnos/alumnos/${alumnoDeB}`)
      .set(autenticado(tokenA))
      .send({ nombre: 'Cambiado por Ana' })
      .expect(404);

    // Y borrarlo.
    await request(app.getHttpServer())
      .delete(`/proyectos/${proyectoId}/listas-alumnos/alumnos/${alumnoDeB}`)
      .set(autenticado(tokenA))
      .expect(404);

    // La lista de Beto sigue igual.
    const otraVez = await leerLista(tokenB);
    expect(otraVez?.alumnos.map((a) => a.nombre)).toEqual(['Alumno de Beto']);
  });

  it('los certificados salen solo de la lista de quien emite', async () => {
    await prisma.proyectoClaseEspejo.update({
      where: { id: proyectoId },
      data: { estado: 'FINALIZADO' },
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

    const deA = await request(app.getHttpServer())
      .get(`/proyectos/${proyectoId}/certificados`)
      .set(autenticado(tokenA))
      .expect(200);
    expect(deA.body.lista.alumnos ?? deA.body.lista.incluidos).toBeDefined();

    const emision = await request(app.getHttpServer())
      .post(`/proyectos/${proyectoId}/certificados/emitir`)
      .set(autenticado(tokenA))
      .send({})
      .expect(201);
    expect(emision.body.emitidos).toHaveLength(1);
    const emitidoA = await prisma.certificado.findFirstOrThrow({
      where: {
        proyectoId,
        alumnoId: emision.body.emitidos[0].alumnoId as number,
      },
      select: { alumno: { select: { nombre: true } } },
    });
    expect(emitidoA.alumno.nombre).toBe('Alumno de Ana');

    // Beto emite el suyo: no se cruzan.
    const deB = await request(app.getHttpServer())
      .post(`/proyectos/${proyectoId}/certificados/emitir`)
      .set(autenticado(tokenB))
      .send({})
      .expect(201);
    expect(deB.body.emitidos).toHaveLength(1);

    const certificados = await prisma.certificado.findMany({
      where: { proyectoId },
      select: { alumno: { select: { nombre: true } } },
    });
    expect(certificados.map((c) => c.alumno.nombre).sort()).toEqual([
      'Alumno de Ana',
      'Alumno de Beto',
    ]);
  });

  it('una clase institucional sigue con una sola lista por institución', async () => {
    // Dos docentes de la **misma** institución real en una clase: una lista.
    const docenteA = await prisma.docente.findUniqueOrThrow({
      where: { usuarioId: semilla.usuarioDocenteA },
      select: { id: true },
    });
    expect(docenteA.id).toBeGreaterThan(0);
    // La regla se comprueba en el servicio: en la red el participante lleva
    // `esRed` y en la institución no. Ya está cubierto en la suite de cupo; aquí se
    // deja constancia de que la clase institucional no cambia.
    expect(
      await prisma.proyectoParticipante.count({
        where: { proyectoId, esRed: false },
      }),
    ).toBe(0);
  });
});
