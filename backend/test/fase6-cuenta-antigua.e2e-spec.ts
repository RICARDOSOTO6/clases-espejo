/**
 * Fase 6.8 · La cuenta antigua sigue funcionando.
 *
 * Reproduce el camino de la **fase 1**: dos docentes, cada uno con su institución
 * temporal, se encuentran por invitación privada. Después comprueba que la fase 6
 * no lo rompió: el acceso, la señal que lee el frontend, la participación (que no
 * se marca como red), la lista de alumnos (que sigue siendo de la institución) y
 * que ninguno de los dos aparece como miembro de la Comunidad.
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
import bcrypt from 'bcrypt';

jest.setTimeout(180000);

describe('Fase 6.8: la cuenta antigua (institución temporal) sigue funcionando', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let tokenA: string;
  let tokenB: string;
  let sesionA: {
    perteneceALaComunidad?: boolean;
    docenteIndependiente?: boolean;
  };
  let usuarioAId: number;
  let institucionAId: number;
  let proyectoId: number;

  const clave = 'PracticaSegura2026';
  const correos = {
    a: 'antigua.a.fase68@prueba.mx',
    b: 'antigua.b.fase68@prueba.mx',
  };

  /** Crea un docente con su institución **temporal**, como en la fase 1. */
  const antigua = async (correo: string, nombres: string, indice: number) => {
    const institucion = await prisma.institucion.create({
      data: {
        nombre: `Institución técnica ${indice}`,
        pais: 'México',
        codigoPais: 'MX',
        esTemporal: true,
        activa: true,
        estadoCace: 'APROBADA',
      },
      select: { id: true },
    });
    const usuario = await prisma.usuario.create({
      data: {
        nombres,
        apellidoPaterno: 'Antigua',
        apellidoMaterno: `Numero${indice}`,
        dni: `SOLO-FASE68-ANTIGUA-${indice}`,
        tipoDocumento: 'Otro',
        correo,
        passwordHash: await bcrypt.hash(clave, 4),
        activo: true,
        correoVerificado: true,
      },
      select: { id: true },
    });
    const docente = await prisma.docente.create({
      data: {
        usuarioId: usuario.id,
        gradoAcademico: 'Licenciatura',
        especialidad: 'Biología',
        materiaPrincipal: 'Biología',
        pais: 'México',
        codigoPais: 'MX',
      },
      select: { id: true },
    });
    const vinculo = await prisma.docenteInstitucion.create({
      data: {
        docenteId: docente.id,
        institucionId: institucion.id,
        numeroEmpleado: `TEMP-${indice}`,
        activo: true,
      },
      select: { id: true },
    });
    const materia = await prisma.materia.create({
      data: {
        institucionId: institucion.id,
        clave: 'BIOLOGIA',
        nombre: 'Biología',
        programaEducativo: '',
        descripcion: '',
        activa: true,
      },
      select: { id: true },
    });
    await prisma.asignacionDocente.create({
      data: {
        docenteInstitucionId: vinculo.id,
        materiaId: materia.id,
        periodoEscolar: '2026',
      },
    });
    return {
      usuarioId: usuario.id,
      docenteId: docente.id,
      institucionId: institucion.id,
      token: await iniciarSesion(app, correo, clave),
    };
  };

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);

    const a = await antigua(correos.a, 'Cuenta', 1);
    const b = await antigua(correos.b, 'Par', 2);
    usuarioAId = a.usuarioId;
    institucionAId = a.institucionId;
    tokenA = a.token;
    tokenB = b.token;

    // El encuentro de la fase 1: publicar e invitar.
    const clase = await request(app.getHttpServer())
      .post('/docente-solitario/clases')
      .set(autenticado(tokenA))
      .send({
        titulo: 'Clase de la cuenta antigua',
        materia: 'Biología',
        objetivo:
          'Comprobar que una cuenta anterior a la red sigue creando y viendo sus clases.',
        pais: 'México',
        nivelEducativo: 'Bachillerato',
        fechaInicio: fechaFutura(20).toISOString().slice(0, 10),
        fechaFin: fechaFutura(34).toISOString().slice(0, 10),
        alumnosAproximados: 15,
        zonaHoraria: 'America/Mexico_City',
        sesiones: [
          {
            titulo: 'Sesión',
            fechaHora: fechaFutura(21).toISOString(),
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

  it('la cuenta antigua entra y no la confunden con la red', async () => {
    const ingreso = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ correo: correos.a, password: clave })
      .expect(201);
    sesionA = ingreso.body.usuario as {
      perteneceALaComunidad?: boolean;
      docenteIndependiente?: boolean;
    };
    expect(sesionA.perteneceALaComunidad).toBe(false);
    // La señal antigua sigue diciendo lo mismo: no es una institución real.
    expect(sesionA.docenteIndependiente).toBe(true);
  });

  it('sigue viendo su clase de la fase 1', async () => {
    const mias = await request(app.getHttpServer())
      .get('/docente-solitario/clases')
      .set(autenticado(tokenA))
      .expect(200);
    expect(JSON.stringify(mias.body)).toContain('Clase de la cuenta antigua');
  });

  it('su participación no se marca como red', async () => {
    const participantes = await prisma.proyectoParticipante.findMany({
      where: { proyectoId },
      select: { esRed: true, institucionId: true, docenteInstitucionId: true },
    });
    expect(participantes).toHaveLength(2);
    expect(participantes.every((p) => p.esRed === false)).toBe(true);
    expect(participantes.some((p) => p.institucionId === institucionAId)).toBe(
      true,
    );
  });

  it('su lista de alumnos sigue siendo de la institución', async () => {
    await request(app.getHttpServer())
      .put(`/proyectos/${proyectoId}/listas-alumnos`)
      .set(autenticado(tokenA))
      .send({
        origen: 'PEGADO',
        declaraConsentimiento: true,
        alumnos: [{ nombre: 'Alumno de la cuenta antigua', correo: '' }],
      })
      .expect(200);

    const lista = await prisma.listaAlumnos.findFirstOrThrow({
      where: { proyectoId },
      select: { institucionId: true, docenteInstitucionId: true },
    });
    expect(lista.institucionId).toBe(institucionAId);
    // En una institución no hay dueño por docente: la lista es de la institución.
    expect(lista.docenteInstitucionId).toBeNull();
  });

  it('no aparece en el directorio como miembro de la red', async () => {
    const busqueda = await request(app.getHttpServer())
      .get('/docentes/directorio?texto=Cuenta')
      .set(autenticado(tokenA))
      .expect(200);
    const items = (busqueda.body as { items: { usuarioId: number }[] }).items;
    expect(items.some((fila) => fila.usuarioId === usuarioAId)).toBe(false);
    expect(semilla.correos.presidencia).toBeTruthy();
  });
});
