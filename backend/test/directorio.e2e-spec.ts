/**
 * Fase 6.3 · Directorio de docentes y selección de destinatario.
 *
 * Lo que se comprueba es la matriz de la guía: se busca por nombre, por materia y
 * por institución; solo aparecen docentes activos, con el correo confirmado y con
 * vínculo activo; el solicitante nunca se ve a sí mismo; **no se filtra ningún
 * dato de contacto**; la afinidad es una etiqueta y no excluye a nadie; la red
 * aparece como pertenencia, no como institución.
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
import bcrypt from 'bcrypt';
import { ComunidadService } from '../src/comunidad/comunidad.service';

jest.setTimeout(120000);

interface FilaDirectorio {
  usuarioId: number;
  nombre: string;
  tipoPertenencia: 'COMUNIDAD' | 'INSTITUCION';
  institucion: { id: number; nombre: string; tipo: string } | null;
  materias: string[];
  afinidad: string;
}

interface PaginaDirectorio {
  items: FilaDirectorio[];
  total: number;
  pagina: number;
  tamanoPagina: number;
}

describe('Fase 6.3: directorio de docentes', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let tokenDocenteA: string;
  let tokenSolitario: string;

  const CLAVES_PERMITIDAS = [
    'usuarioId',
    'nombre',
    'tipoPertenencia',
    'institucion',
    'materias',
    'afinidad',
  ];

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);
    // La Comunidad se crea al arrancar la aplicación, pero limpiarBase vacía la
    // base después: se vuelve a dejar creada antes de usarla.
    const comunidadService = app.get(ComunidadService);
    comunidadService.olvidar();
    await comunidadService.asegurar();
    tokenDocenteA = await iniciarSesion(app, semilla.correos.docenteA);

    // Un miembro de la red, con su vínculo a la Comunidad y una materia.
    const passwordHash = await bcrypt.hash('PracticaSegura12', 4);
    const usuario = await prisma.usuario.create({
      data: {
        nombres: 'Nora',
        apellidoPaterno: 'Red',
        apellidoMaterno: 'Prueba',
        dni: 'SOLO-DIRECTORIO-1',
        tipoDocumento: 'Otro',
        correo: 'nora.directorio@prueba.mx',
        passwordHash,
        activo: true,
        correoVerificado: true,
      },
    });
    const comunidad = await prisma.institucion.findFirstOrThrow({
      where: { tipo: 'COMUNIDAD' },
      select: { id: true },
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
    const vinculo = await prisma.docenteInstitucion.create({
      data: {
        docenteId: docente.id,
        institucionId: comunidad.id,
        numeroEmpleado: `COMUNIDAD-${docente.id}`,
        activo: true,
      },
    });
    const materiaRed = await prisma.materia.create({
      data: {
        institucionId: comunidad.id,
        clave: 'FISICA',
        nombre: 'Física',
        programaEducativo: '',
        descripcion: '',
        activa: true,
      },
    });
    await prisma.asignacionDocente.create({
      data: {
        docenteInstitucionId: vinculo.id,
        materiaId: materiaRed.id,
        periodoEscolar: '2026',
      },
    });
    tokenSolitario = await iniciarSesion(
      app,
      'nora.directorio@prueba.mx',
      'PracticaSegura12',
    );
  });

  afterAll(async () => {
    await app.close();
  });

  const buscar = (token: string, query = '') =>
    request(app.getHttpServer())
      .get(`/docentes/directorio${query}`)
      .set(autenticado(token))
      .expect(200);

  it('sin sesión no hay directorio', async () => {
    await request(app.getHttpServer()).get('/docentes/directorio').expect(401);
  });

  it('busca por nombre y no se incluye a uno mismo', async () => {
    const respuesta = await buscar(tokenDocenteA, '?texto=Nora');
    const cuerpo = respuesta.body as PaginaDirectorio;
    expect(cuerpo.items.map((f) => f.nombre)).toContain('Nora Red Prueba');

    const propio = await buscar(tokenSolitario, '?texto=Nora');
    expect(
      (propio.body as PaginaDirectorio).items.some(
        (f) => f.nombre === 'Nora Red Prueba',
      ),
    ).toBe(false);
  });

  it('busca por materia y por institución', async () => {
    const porMateria = await buscar(tokenDocenteA, '?materia=Física');
    expect((porMateria.body as PaginaDirectorio).items.length).toBeGreaterThan(
      0,
    );

    const porInstitucion = await buscar(
      tokenDocenteA,
      `?institucionId=${semilla.institucionBId}`,
    );
    const items = (porInstitucion.body as PaginaDirectorio).items;
    expect(items.length).toBeGreaterThan(0);
    expect(
      items.every((f) => f.institucion?.id === semilla.institucionBId),
    ).toBe(true);
  });

  it('la red aparece como pertenencia, no como institución con bandera', async () => {
    const respuesta = await buscar(tokenDocenteA, '?texto=Nora');
    const fila = (respuesta.body as PaginaDirectorio).items.find(
      (f) => f.nombre === 'Nora Red Prueba',
    )!;
    expect(fila.tipoPertenencia).toBe('COMUNIDAD');
    expect(fila.institucion?.tipo).toBe('COMUNIDAD');
    expect(fila.institucion?.nombre).toBe('Comunidad de Apoyo a Clases Espejo');
  });

  it('la afinidad es una etiqueta y no excluye a nadie', async () => {
    // Docente B se llama «Docente Beta Prueba» y declara otra materia.
    const sinAfinidad = await buscar(tokenDocenteA, '?texto=Beta');
    const filas = (sinAfinidad.body as PaginaDirectorio).items;
    expect(filas.length).toBeGreaterThan(0);
    expect(['ALTA', 'MEDIA', 'BAJA', 'SIN_DATO']).toContain(filas[0].afinidad);

    // Aunque no haya afinidad, el docente se puede elegir: aparece en la lista.
    const todos = await buscar(tokenDocenteA);
    expect((todos.body as PaginaDirectorio).items.length).toBeGreaterThan(0);
  });

  it('no devuelve ningún dato de contacto', async () => {
    const respuesta = await buscar(tokenDocenteA);
    const cuerpo = respuesta.body as PaginaDirectorio;
    expect(cuerpo.items.length).toBeGreaterThan(0);
    const texto = JSON.stringify(cuerpo);
    expect(texto).not.toContain('@');
    expect(texto).not.toContain('dni');
    expect(texto).not.toContain('telefono');
    for (const fila of cuerpo.items) {
      expect(Object.keys(fila).sort()).toEqual([...CLAVES_PERMITIDAS].sort());
    }
  });

  it('un docente inactivo no aparece', async () => {
    const antes = (await buscar(tokenDocenteA)).body as PaginaDirectorio;
    await prisma.usuario.update({
      where: { id: semilla.usuarioDocenteB },
      data: { activo: false },
    });
    const despues = (await buscar(tokenDocenteA)).body as PaginaDirectorio;
    expect(despues.total).toBe(antes.total - 1);
    expect(
      despues.items.some((f) => f.usuarioId === semilla.usuarioDocenteB),
    ).toBe(false);
    await prisma.usuario.update({
      where: { id: semilla.usuarioDocenteB },
      data: { activo: true },
    });
  });

  it('un docente con el correo sin confirmar no aparece', async () => {
    await prisma.usuario.update({
      where: { id: semilla.usuarioDocenteB },
      data: { correoVerificado: false },
    });
    const respuesta = (await buscar(tokenDocenteA)).body as PaginaDirectorio;
    expect(
      respuesta.items.some((f) => f.usuarioId === semilla.usuarioDocenteB),
    ).toBe(false);
    await prisma.usuario.update({
      where: { id: semilla.usuarioDocenteB },
      data: { correoVerificado: true },
    });
  });

  it('pagina con tope y dice el total', async () => {
    const respuesta = (await buscar(tokenDocenteA, '?pagina=1'))
      .body as PaginaDirectorio;
    expect(respuesta.pagina).toBe(1);
    expect(respuesta.tamanoPagina).toBeGreaterThan(0);
    expect(respuesta.total).toBeGreaterThanOrEqual(respuesta.items.length);
  });

  it('una página inválida se rechaza', async () => {
    await request(app.getHttpServer())
      .get('/docentes/directorio?pagina=0')
      .set(autenticado(tokenDocenteA))
      .expect(400);
  });

  it('el directorio no cambia la creación de solicitudes: sigue validando el destino', async () => {
    const creada = await request(app.getHttpServer())
      .post('/solicitudes-colaboracion')
      .set(autenticado(tokenDocenteA))
      .send({
        destinoTipo: 'DOCENTE',
        docenteDestinoUsuarioId: semilla.usuarioDocenteA,
        titulo: 'Solicitud a uno mismo',
        materia: 'Matemáticas',
        nivelEducativo: 'Superior',
        objetivo:
          'Comprobar que el destino se valida otra vez al crear la solicitud.',
        mensaje: 'Mensaje suficientemente largo para pasar la validación.',
      })
      .expect(400);
    expect(creada.body).toBeTruthy();
  });
});
