/**
 * Concurrencia de aceptaciones (pendiente transversal P1 de la guía de cierre).
 *
 * Dos docentes se postulan a la misma publicación y el publicador **acepta las
 * dos a la vez**: tiene que ganar exactamente una y la otra responder 409, sin
 * que se creen dos clases espejo.
 *
 * Corre contra la base desechable del puerto 3003 (fase 1), así no deja nada en
 * la base de demostración.
 *
 *   node backend/scripts/verificar-concurrencia-aceptacion.mjs
 */
import { createRequire } from 'node:module';

const require = createRequire('C:/Users/ricar/Documents/ClasesEspejo/backend/');
const { PrismaClient } = require('./dist/generated/prisma/client');

const BASE = process.env.BASE_URL || 'http://localhost:3003';
process.env.DATABASE_URL = process.env.F1_DATABASE_URL || process.env.DATABASE_URL;
const prisma = new PrismaClient();

const resultados = [];
const anotar = (caso, obtenido, ok, nota = '') => resultados.push({ caso, obtenido: String(obtenido), ok, nota });

const pedir = async (metodo, ruta, token, cuerpo) => {
  const cabeceras = {};
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  if (cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json';
  const r = await fetch(`${BASE}${ruta}`, { method: metodo, headers: cabeceras, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  const texto = await r.text();
  let json = null;
  try {
    json = JSON.parse(texto);
  } catch {}
  return { estado: r.status, json };
};

const clave = 'ClaseEspejo2026!Doc';
const alta = async (correo, nombres) => {
  await pedir('POST', '/auth/registro-docente-solitario', null, {
    nombres,
    apellidoPaterno: 'Prueba',
    apellidoMaterno: 'Cierre',
    correo,
    pais: 'México',
    codigoPais: 'MX',
    materiaPrincipal: 'Historia',
    gradoAcademico: 'Maestría',
    especialidad: 'Historia',
    presentacion: '',
    password: clave,
    aceptaAviso: true,
  });
  await prisma.usuario.updateMany({ where: { correo }, data: { correoVerificado: true } });
  const login = await pedir('POST', '/auth/login', null, { correo, password: clave });
  return login.json?.access_token ?? null;
};

const tokenA = await alta('docente.a@f1.prueba', 'Ana');
const tokenB = await alta('docente.b@f1.prueba', 'Bruno');
const tokenC = await alta('docente.c@f1.prueba', 'Carla');
anotar('tres docentes con sesión', `${[tokenA, tokenB, tokenC].filter(Boolean).length} de 3`, !!tokenA && !!tokenB && !!tokenC);

const hoy = new Date();
const dia = (n) => new Date(hoy.getTime() + n * 86400_000).toISOString().slice(0, 10);

const creada = await pedir('POST', '/docente-solitario/clases', tokenA, {
  titulo: 'Clase para probar dos aceptaciones a la vez',
  materia: 'Historia',
  objetivo: 'Comprobar que dos aceptaciones simultáneas no crean dos clases espejo.',
  pais: 'México',
  nivelEducativo: 'Secundaria',
  fechaInicio: dia(20),
  fechaFin: dia(34),
  alumnosAproximados: 20,
  zonaHoraria: 'America/Mexico_City',
  sesiones: [{ titulo: 'Sesión única', fechaHora: new Date(hoy.getTime() + 21 * 86400_000).toISOString(), duracionMinutos: 60 }],
});
const publicada = await pedir('POST', `/docente-solitario/clases/${creada.json?.id}/publicar`, tokenA);
const enlace = publicada.json?.url ?? publicada.json?.enlace ?? '';
const tokenInvitacion = String(enlace).split('/unirse/')[1];
anotar('publicación con enlace privado', tokenInvitacion ? 'enlace sí' : 'sin enlace', !!tokenInvitacion);

const proyectosAntes = await prisma.proyectoClaseEspejo.count();
anotar('proyectos antes de las aceptaciones', proyectosAntes, true);

// Las dos aceptaciones, **en paralelo**.
const [aceptacionB, aceptacionC] = await Promise.all([
  pedir('POST', `/invitaciones-clase/${tokenInvitacion}/aceptar`, tokenB, {}),
  pedir('POST', `/invitaciones-clase/${tokenInvitacion}/aceptar`, tokenC, {}),
]);

const exitos = [aceptacionB, aceptacionC].filter((r) => r.estado === 201 || r.estado === 200);
const conflictos = [aceptacionB, aceptacionC].filter((r) => r.estado === 409 || r.estado === 410);
anotar(
  'gana exactamente una aceptación',
  `B=${aceptacionB.estado} · C=${aceptacionC.estado}`,
  exitos.length === 1,
);
anotar('la otra recibe un error claro (409 o 410)', conflictos.length === 1, conflictos.length === 1);

const proyectosDespues = await prisma.proyectoClaseEspejo.count();
anotar(
  'solo se crea una clase espejo',
  `${proyectosAntes} → ${proyectosDespues}`,
  proyectosDespues === proyectosAntes + 1,
  `${proyectosDespues - proyectosAntes} proyecto(s) nuevo(s)`,
);

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== CONCURRENCIA DE ACEPTACIONES (transversal) ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(44)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
await prisma.$disconnect();
process.exit(fallos.length === 0 ? 0 : 1);
