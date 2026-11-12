/**
 * Evidencia de cierre · fase 3 (anuncios), por API.
 *
 * Recorre la matriz de permisos con las cuatro cuentas documentadas y crea dos
 * anuncios de prueba publicados (uno ALTA y otro BAJA) para que el navegador
 * pueda comprobar la banda y la rotación. **Todo lo que crea se anota al final**
 * para poder borrarlo: este script no deja datos en la base.
 *
 *   node cierre-fase3-api.mjs
 *
 * Variables: BASE_URL (por defecto http://localhost:3000), IMAGEN.
 */
import { readFileSync } from 'node:fs';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const IMAGEN = process.env.IMAGEN || 'C:/Users/ricar/Documents/ClasesEspejo/.verif/anuncio-prueba-16x9.png';

const CUENTAS = {
  presidencia: { correo: 'antiniosotobeh@gmail.com', password: 'CaceDemo2026!' },
  secretariaCace: { correo: 'secretaria.cace@clasesespejo.mx', password: 'SecretariaCace2026!' },
  docente: { correo: 'sofia.gomez@clasesespejo.mx', password: 'Demo1234' },
  agente: { correo: 'agente.calkini@clasesespejo.mx', password: 'Demo1234' },
  secretariaInstitucion: { correo: 'antoniosotobeh@gmail.com', password: 'Demo1234' },
};

const resultados = [];
const anotar = (caso, esperado, obtenido, ok, nota = '') =>
  resultados.push({ caso, esperado, obtenido, ok, nota });

async function login({ correo, password }) {
  const r = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ correo, password }),
  });
  const cuerpo = await r.json().catch(() => ({}));
  return { estado: r.status, token: cuerpo.access_token, usuario: cuerpo.usuario, cuerpo };
}

async function pedir(metodo, ruta, token, cuerpo, tipo = 'json') {
  const cabeceras = {};
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  let payload;
  if (tipo === 'json' && cuerpo !== undefined) {
    cabeceras['Content-Type'] = 'application/json';
    payload = JSON.stringify(cuerpo);
  }
  if (tipo === 'form' && cuerpo) payload = cuerpo;
  const r = await fetch(`${BASE}${ruta}`, { method: metodo, headers: cabeceras, body: payload });
  const texto = await r.text();
  let json = null;
  try {
    json = JSON.parse(texto);
  } catch {
    /* no es JSON */
  }
  return { estado: r.status, json, texto };
}

async function subirImagen(token) {
  const datos = new FormData();
  const buffer = readFileSync(IMAGEN);
  datos.append('imagen', new Blob([buffer], { type: 'image/png' }), 'anuncio-cierre.png');
  const r = await fetch(`${BASE}/cace/anuncios/imagen`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: datos,
  });
  const json = await r.json().catch(() => ({}));
  return { estado: r.status, imagenUrl: json.imagenUrl };
}

function datosDe(titulo, prioridad, imagenUrl, resumen) {
  const ahora = Date.now();
  return {
    titulo,
    resumen,
    contenido: 'Texto de la verificación de cierre. Se borra al terminar.',
    imagenUrl,
    imagenAlt: 'Cartel de prueba de la verificación de cierre',
    enlaceUrl: 'https://clasesespejo.mx',
    prioridad,
    iniciaEn: new Date(ahora - 60_000).toISOString(),
    terminaEn: new Date(ahora + 3 * 86400_000).toISOString(),
  };
}

const sesiones = {};
for (const [rol, cuenta] of Object.entries(CUENTAS)) {
  const r = await login(cuenta);
  sesiones[rol] = r;
  anotar(
    `login ${rol}`,
    '201',
    String(r.estado),
    r.estado === 201,
    r.usuario?.rol ?? r.cuerpo?.message ?? '',
  );
}

// --- Lectura: cualquier usuario con sesión ---
const sinSesion = await pedir('GET', '/anuncios');
anotar('GET /anuncios sin sesión', '401', String(sinSesion.estado), sinSesion.estado === 401);

for (const rol of ['docente', 'agente', 'secretariaInstitucion', 'secretariaCace', 'presidencia']) {
  const token = sesiones[rol]?.token;
  if (!token) continue;
  const r = await pedir('GET', '/anuncios', token);
  anotar(
    `GET /anuncios como ${rol}`,
    '200',
    String(r.estado),
    r.estado === 200,
    Array.isArray(r.json) ? `${r.json.length} vigentes` : '',
  );
}

// --- Administración: solo la CACE ---
for (const rol of ['docente', 'agente', 'secretariaInstitucion']) {
  const token = sesiones[rol]?.token;
  if (!token) continue;
  const lista = await pedir('GET', '/cace/anuncios', token);
  anotar(`GET /cace/anuncios como ${rol}`, '403', String(lista.estado), lista.estado === 403);
  const crea = await pedir('POST', '/cace/anuncios', token, datosDe('x', 'BAJA', '/anuncios-imagenes/x.png', 'y'));
  anotar(`POST /cace/anuncios como ${rol}`, '403', String(crea.estado), crea.estado === 403);
}

const listaPresidencia = await pedir('GET', '/cace/anuncios', sesiones.presidencia.token);
anotar('GET /cace/anuncios como presidencia', '200', String(listaPresidencia.estado), listaPresidencia.estado === 200);
const listaSecretaria = await pedir('GET', '/cace/anuncios', sesiones.secretariaCace.token);
anotar('GET /cace/anuncios como secretaría CACE', '200', String(listaSecretaria.estado), listaSecretaria.estado === 200);

// --- Alta como secretaría (criterio P0 de la guía) ---
const imagenSecretaria = await subirImagen(sesiones.secretariaCace.token);
anotar('POST /cace/anuncios/imagen como secretaría', '201', String(imagenSecretaria.estado), imagenSecretaria.estado === 201);

const creadoSecretaria = await pedir(
  'POST',
  '/cace/anuncios',
  sesiones.secretariaCace.token,
  datosDe(
    'Anuncio de la secretaría (cierre fase 3)',
    'ALTA',
    imagenSecretaria.imagenUrl,
    'Creado por la secretaría de la CACE para la verificación de cierre.',
  ),
);
anotar(
  'POST /cace/anuncios como secretaría → BORRADOR',
  '201 + BORRADOR',
  `${creadoSecretaria.estado} + ${creadoSecretaria.json?.estado}`,
  creadoSecretaria.estado === 201 && creadoSecretaria.json?.estado === 'BORRADOR',
  `id ${creadoSecretaria.json?.id} · creadoPor ${creadoSecretaria.json?.creadoPor}`,
);

const publicadoSecretaria = await pedir(
  'POST',
  `/cace/anuncios/${creadoSecretaria.json?.id}/publicar`,
  sesiones.secretariaCace.token,
);
anotar(
  'publicar como secretaría',
  '201 + PUBLICADO',
  `${publicadoSecretaria.estado} + ${publicadoSecretaria.json?.estado}`,
  publicadoSecretaria.estado === 201 && publicadoSecretaria.json?.estado === 'PUBLICADO',
);

// --- Segundo anuncio (prioridad BAJA) para probar orden y rotación ---
const imagenPresidencia = await subirImagen(sesiones.presidencia.token);
const creadoBaja = await pedir(
  'POST',
  '/cace/anuncios',
  sesiones.presidencia.token,
  datosDe(
    'Segundo anuncio de prueba (prioridad baja)',
    'BAJA',
    imagenPresidencia.imagenUrl,
    'Anuncio de prioridad baja para comprobar el orden del tablero y la rotación.',
  ),
);
await pedir('POST', `/cace/anuncios/${creadoBaja.json?.id}/publicar`, sesiones.presidencia.token);

const vigentes = await pedir('GET', '/anuncios', sesiones.docente.token);
const prioridades = Array.isArray(vigentes.json) ? vigentes.json.map((a) => a.prioridad) : [];
anotar(
  'orden del tablero (ALTA antes que BAJA)',
  'ALTA primero',
  prioridades.join(' > '),
  prioridades[0] === 'ALTA' && prioridades.includes('BAJA'),
);

// --- Casos negativos de validación ---
const imagenValida = imagenPresidencia.imagenUrl;
const negativos = [
  ['título corto', { titulo: 'Hola' }, '400'],
  ['fin antes del inicio', { iniciaEn: new Date(Date.now() + 86400_000).toISOString(), terminaEn: new Date().toISOString() }, '400'],
  ['enlace no http', { enlaceUrl: 'javascript:alert(1)' }, '400'],
  ['HTML en el texto', { contenido: '<b>negrita</b>' }, '400'],
  ['imagen ajena', { imagenUrl: 'https://otro.sitio/x.png' }, '400'],
  ['prioridad inventada', { prioridad: 'URGENTE' }, '400'],
];
for (const [nombre, cambio, esperado] of negativos) {
  const cuerpo = { ...datosDe('Título de prueba válido', 'BAJA', imagenValida, 'Resumen suficientemente largo para pasar la validación.'), ...cambio };
  const r = await pedir('POST', '/cace/anuncios', sesiones.presidencia.token, cuerpo);
  anotar(`validación: ${nombre}`, esperado, String(r.estado), String(r.estado) === esperado);
}

// --- Resumen ---
const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== MATRIZ DE PERMISOS Y FLUJO (fase 3) ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK  ' : 'FALLA'} | ${r.caso.padEnd(46)} | esperado ${String(r.esperado).padEnd(14)} | obtenido ${String(r.obtenido).padEnd(14)} ${r.nota ? '| ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
console.log(
  JSON.stringify(
    {
      anunciosCreadosParaBorrar: [creadoSecretaria.json?.id, creadoBaja.json?.id].filter(Boolean),
      imagenesParaBorrar: [imagenSecretaria.imagenUrl, imagenPresidencia.imagenUrl].filter(Boolean),
    },
    null,
    1,
  ),
);
process.exit(fallos.length === 0 ? 0 : 1);
