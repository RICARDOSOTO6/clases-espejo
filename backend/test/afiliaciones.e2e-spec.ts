/**
 * Afiliaciones múltiples (fases 1 y 2).
 *
 * Comprueba tres cosas que antes no se podían hacer:
 *
 * - una cuenta existente acepta una invitación de otra institución sin crear
 *   otro usuario;
 * - una solicitud directa guarda la afiliación de origen y la usa al crear la
 *   clase;
 * - salir de una institución desactiva la afiliación, pero no borra las clases
 *   históricas ni permite quedarse sin ninguna afiliación.
 *
 * Usa la aplicación en proceso y la base `_test`, igual que el resto de e2e.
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
import { PrismaService } from '../src/prisma/prisma.service';
import { ComunidadService } from '../src/comunidad/comunidad.service';

jest.setTimeout(120000);

interface AfiliacionPerfil {
  id: number;
  activo: boolean;
  institucion: { id: number; nombre: string; tipo: string };
}

interface PerfilPrueba {
  docente: { instituciones: AfiliacionPerfil[] } | null;
}

describe('Afiliaciones múltiples (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let tokenAgenteA: string;
  let tokenAgenteB: string;
  let tokenDocenteA: string;
  let tokenDocenteB: string;
  let comunidadId: number;

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);
    const comunidad = app.get(ComunidadService);
    comunidad.olvidar();
    comunidadId = (await comunidad.asegurar()).id;

    tokenAgenteA = await iniciarSesion(app, semilla.correos.agenteA);
    tokenAgenteB = await iniciarSesion(app, semilla.correos.agenteB);
    tokenDocenteA = await iniciarSesion(app, semilla.correos.docenteA);
    tokenDocenteB = await iniciarSesion(app, semilla.correos.docenteB);
  });

  afterAll(async () => {
    await app.close();
  });

  const invitar = async (
    tokenAgente: string,
    correo: string,
    numeroEmpleado: string,
  ): Promise<string> => {
    const respuesta = await request(app.getHttpServer())
      .post('/agentes/invitar-docente')
      .set(autenticado(tokenAgente))
      .send({ correo, numeroEmpleado })
      .expect(201);

    const enlace = respuesta.body.enlace as string;
    const token = new URL(enlace).searchParams.get('token');
    expect(token).toBeTruthy();
    return token!;
  };

  const perfil = async (token: string): Promise<PerfilPrueba> => {
    const respuesta = await request(app.getHttpServer())
      .get('/usuarios/me')
      .set(autenticado(token))
      .expect(200);
    return respuesta.body as PerfilPrueba;
  };

  const afiliacionA = async (token: string): Promise<AfiliacionPerfil> => {
    const datos = await perfil(token);
    const fila = datos.docente?.instituciones.find(
      (item) => item.activo && item.institucion.id === semilla.institucionAId,
    );
    expect(fila).toBeTruthy();
    return fila!;
  };

  const afiliacionB = async (token: string): Promise<AfiliacionPerfil> => {
    const datos = await perfil(token);
    const fila = datos.docente?.instituciones.find(
      (item) => item.activo && item.institucion.id === semilla.institucionBId,
    );
    expect(fila).toBeTruthy();
    return fila!;
  };

  const afiliacionComunidad = async (
    token: string,
  ): Promise<AfiliacionPerfil | undefined> => {
    const datos = await perfil(token);
    return datos.docente?.instituciones.find(
      (item) => item.activo && item.institucion.tipo === 'COMUNIDAD',
    );
  };

  it('un docente existente acepta una invitación sin crear otra cuenta', async () => {
    const usuariosAntes = await prisma.usuario.count({
      where: { correo: semilla.correos.docenteB },
    });
    const token = await invitar(
      tokenAgenteA,
      semilla.correos.docenteB,
      'EXT-DOCENTE-B',
    );

    // La invitación es de A y la cuenta es de B: no puede reclamarla otra
    // persona aunque tenga sesión.
    await request(app.getHttpServer())
      .post('/auth/invitaciones/vincular')
      .set(autenticado(tokenDocenteA))
      .send({ token })
      .expect(403);

    const respuesta = await request(app.getHttpServer())
      .post('/auth/invitaciones/vincular')
      .set(autenticado(tokenDocenteB))
      .send({ token })
      .expect(201);

    expect(respuesta.body.institucion).toBeTruthy();
    expect(
      await prisma.usuario.count({
        where: { correo: semilla.correos.docenteB },
      }),
    ).toBe(usuariosAntes);

    const datos = await perfil(tokenDocenteB);
    const activas =
      datos.docente?.instituciones.filter((fila) => fila.activo) ?? [];
    expect(activas.map((fila) => fila.institucion.id).sort()).toEqual(
      [semilla.institucionAId, semilla.institucionBId].sort(),
    );
  });

  it('la solicitud directa conserva la afiliación de origen y la clase la usa', async () => {
    // Docente A también se afilia a B para tener dos contextos posibles.
    const tokenInvitacionA = await invitar(
      tokenAgenteB,
      semilla.correos.docenteA,
      'EXT-DOCENTE-A',
    );
    await request(app.getHttpServer())
      .post('/auth/invitaciones/vincular')
      .set(autenticado(tokenDocenteA))
      .send({ token: tokenInvitacionA })
      .expect(201);

    const origenA = await afiliacionA(tokenDocenteA);
    const destinoB = await afiliacionB(tokenDocenteB);

    const creada = await request(app.getHttpServer())
      .post('/solicitudes-colaboracion')
      .set(autenticado(tokenDocenteA))
      .send({
        destinoTipo: 'DOCENTE',
        docenteDestinoUsuarioId: semilla.usuarioDocenteB,
        docenteInstitucionOrigenId: origenA.id,
        titulo: 'Clase con afiliación explícita',
        materia: 'Matemáticas',
        nivelEducativo: 'Bachillerato',
        objetivo: 'Comprobar que la clase conserva la afiliación de origen.',
        mensaje: 'Esta solicitud se envía desde una afiliación concreta.',
      })
      .expect(201);

    const guardada = await prisma.solicitudColaboracion.findUniqueOrThrow({
      where: { id: creada.body.id as number },
      select: { docenteInstitucionOrigenId: true },
    });
    expect(guardada.docenteInstitucionOrigenId).toBe(origenA.id);

    const detalle = await request(app.getHttpServer())
      .get(`/solicitudes-colaboracion/${creada.body.id}`)
      .set(autenticado(tokenDocenteA))
      .expect(200);
    expect(detalle.body.solicitante.institucion).toBe(
      origenA.institucion.nombre,
    );

    // Docente B tiene dos afiliaciones: el backend no debe elegir una al azar.
    await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${creada.body.id}/aceptar`)
      .set(autenticado(tokenDocenteB))
      .send({})
      .expect(400);

    const clase = await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${creada.body.id}/aceptar`)
      .set(autenticado(tokenDocenteB))
      .send({ docenteInstitucionId: destinoB.id })
      .expect(201);

    const participantes = await prisma.proyectoParticipante.findMany({
      where: { proyectoId: clase.body.proyectoId as number },
      select: { docenteInstitucionId: true, institucionId: true },
    });
    const ids = participantes.map((fila) => fila.docenteInstitucionId);
    expect(ids).toEqual(expect.arrayContaining([origenA.id, destinoB.id]));
  });

  it('Buscar par publica con la afiliación elegida', async () => {
    const origenB = await afiliacionB(tokenDocenteA);

    const creada = await request(app.getHttpServer())
      .post('/convocatorias')
      .set(autenticado(tokenDocenteA))
      .send({
        docenteInstitucionId: origenB.id,
        titulo: 'Publicación con contexto explícito',
        materia: 'Matemáticas',
        nivelEducativo: 'Bachillerato',
        objetivo:
          'Comprobar que la publicación conserva la institución elegida por el docente.',
        pais: 'México',
        idioma: 'Español',
        modalidad: 'Virtual',
        fechaInicio: '2027-03-01',
        fechaFin: '2027-03-15',
        alumnosAproximados: 25,
        requisitos: '',
        docentesMaximo: 2,
        sesiones: [
          {
            titulo: 'Sesión 1',
            fechaHora: '2027-03-02T17:00:00.000Z',
            duracionMinutos: 60,
          },
        ],
      })
      .expect(201);

    const guardada = await prisma.convocatoriaClase.findUniqueOrThrow({
      where: { id: creada.body.id as number },
      select: { institucionId: true },
    });
    expect(guardada.institucionId).toBe(semilla.institucionBId);
  });

  it('una postulación conserva la afiliación con la que se envió', async () => {
    const origenB = await afiliacionB(tokenDocenteB);
    const publicacion = await request(app.getHttpServer())
      .post('/convocatorias')
      .set(autenticado(tokenDocenteB))
      .send({
        docenteInstitucionId: origenB.id,
        titulo: 'Publicación para postulación con contexto',
        materia: 'Ciencias',
        nivelEducativo: 'Bachillerato',
        objetivo:
          'Comprobar que la postulación conserva la afiliación elegida al enviarla.',
        pais: 'México',
        idioma: 'Español',
        modalidad: 'Virtual',
        fechaInicio: '2027-04-01',
        fechaFin: '2027-04-15',
        alumnosAproximados: 20,
        requisitos: '',
        docentesMaximo: 2,
        sesiones: [
          {
            titulo: 'Sesión única',
            fechaHora: '2027-04-02T17:00:00.000Z',
            duracionMinutos: 60,
          },
        ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/convocatorias/${publicacion.body.id}/publicar`)
      .set(autenticado(tokenDocenteB))
      .send({ vigenciaDias: 30 })
      .expect(201);

    const afiliacionPostulante = await afiliacionA(tokenDocenteA);
    await request(app.getHttpServer())
      .post(`/convocatorias/${publicacion.body.id}/postulaciones`)
      .set(autenticado(tokenDocenteA))
      .send({
        mensaje:
          'Me interesa participar en esta clase y puedo aportar mi grupo de ciencias.',
        docenteInstitucionId: afiliacionPostulante.id,
      })
      .expect(201);

    const postulacion = await prisma.postulacionConvocatoria.findFirstOrThrow({
      where: {
        convocatoriaId: publicacion.body.id as number,
        solicitanteUsuarioId: semilla.usuarioDocenteA,
      },
    });
    expect(postulacion.docenteInstitucionId).toBe(afiliacionPostulante.id);

    const aceptada = await request(app.getHttpServer())
      .post(
        `/convocatorias/${publicacion.body.id}/postulaciones/${postulacion.id}/aceptar`,
      )
      .set(autenticado(tokenDocenteB))
      .expect(201);

    const participantes = await prisma.proyectoParticipante.findMany({
      where: { proyectoId: aceptada.body.proyectoId as number },
      select: { docenteInstitucionId: true },
    });
    expect(participantes.map((fila) => fila.docenteInstitucionId)).toEqual(
      expect.arrayContaining([origenB.id, afiliacionPostulante.id]),
    );
  });

  it('un docente con institución puede unirse a la Comunidad sin perderla', async () => {
    expect(await afiliacionComunidad(tokenDocenteA)).toBeUndefined();

    const respuesta = await request(app.getHttpServer())
      .post('/usuarios/me/afiliaciones/comunidad')
      .set(autenticado(tokenDocenteA))
      .expect(201);
    expect(respuesta.body.yaPertenecias).toBe(false);
    expect(respuesta.body.institucion).toBeTruthy();

    const comunidad = await afiliacionComunidad(tokenDocenteA);
    expect(comunidad?.institucion.id).toBe(comunidadId);
    expect(
      (await perfil(tokenDocenteA)).docente?.instituciones.filter(
        (fila) => fila.activo,
      ),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          institucion: expect.objectContaining({ id: comunidadId }),
        }),
      ]),
    );

    // Es idempotente: volver a pulsar no duplica ni falla.
    const repetida = await request(app.getHttpServer())
      .post('/usuarios/me/afiliaciones/comunidad')
      .set(autenticado(tokenDocenteA))
      .expect(201);
    expect(repetida.body.yaPertenecias).toBe(true);
  });

  it('salir de una institución conserva el historial y no permite quedarse sin afiliación', async () => {
    const origenA = await afiliacionA(tokenDocenteA);
    const origenB = await afiliacionB(tokenDocenteA);
    const comunidad = await afiliacionComunidad(tokenDocenteA);
    expect(comunidad).toBeTruthy();

    await request(app.getHttpServer())
      .delete(`/usuarios/me/afiliaciones/${origenA.id}`)
      .set(autenticado(tokenDocenteA))
      .expect(200);

    // La clase histórica sigue apuntando a la afiliación desactivada.
    const historica = await prisma.proyectoParticipante.count({
      where: { docenteInstitucionId: origenA.id },
    });
    expect(historica).toBeGreaterThan(0);

    await request(app.getHttpServer())
      .delete(`/usuarios/me/afiliaciones/${origenB.id}`)
      .set(autenticado(tokenDocenteA))
      .expect(200);

    // La Comunidad es ahora la última afiliación: no se puede dejar.
    await request(app.getHttpServer())
      .delete(`/usuarios/me/afiliaciones/${comunidad!.id}`)
      .set(autenticado(tokenDocenteA))
      .expect(400);
  });
});
