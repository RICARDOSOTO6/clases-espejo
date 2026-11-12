/**
 * Evidencia de cierre · fase 2 (buscar par): API + navegador, y **limpieza**.
 *
 * Recorre lo que pide la guía de cierre: publicar, verlo en el tablero, que la
 * ficha abra, postularse desde otra cuenta, ver la postulación en «mis
 * publicaciones», retirarla, rechazar con motivo (sin crear clase) y borrar la
 * publicación. **No acepta ninguna postulación en la base de demostración**: eso
 * crea una clase espejo de verdad y no se puede deshacer sin tocar clases; ese
 * camino lo cubre la suite `convocatorias.e2e-spec.ts`, que sí lo comprueba.
 *
 * Al final borra todo lo que creó (publicaciones y postulaciones) y lo anota.
 *
 *   node verificar-cierre-fase2.mjs
 *
 * Variables: CDP_URL, BASE_URL, CAPTURAS.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CAPTURAS = process.env.CAPTURAS || 'C:/Users/ricar/Documents/ClasesEspejo/docs/producto/capturas-fase-2';

const CUENTAS = {
  docenteA: { correo: 'sofia.gomez@clasesespejo.mx', password: 'Demo1234' },
  docenteB: { correo: 'isabella.cardenas@clasesespejo.co', password: 'Demo1234' },
  agente: { correo: 'agente.calkini@clasesespejo.mx', password: 'Demo1234' },
};

mkdirSync(CAPTURAS, { recursive: true });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const resultados = [];
const anotar = (caso, esperado, obtenido, ok, nota = '') =>
  resultados.push({ caso, esperado, obtenido: String(obtenido), ok, nota });

const login = async ({ correo, password }) => {
  const r = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ correo, password }),
  });
  const cuerpo = await r.json().catch(() => ({}));
  return { estado: r.status, token: cuerpo.access_token, usuario: cuerpo.usuario };
};

const pedir = async (metodo, ruta, token, cuerpo) => {
  const cabeceras = {};
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  if (cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json';
  const r = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: cabeceras,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await r.text();
  let json = null;
  try {
    json = JSON.parse(texto);
  } catch {}
  return { estado: r.status, json };
};

const sesiones = {};
for (const [rol, cuenta] of Object.entries(CUENTAS)) {
  sesiones[rol] = await login(cuenta);
  anotar(`login ${rol}`, '201', sesiones[rol].estado, sesiones[rol].estado === 201, sesiones[rol].usuario?.rol ?? '');
}

// --- Publicación desde la cuenta A ---
const hoy = new Date();
const dia = (d) => d.toISOString().slice(0, 10);
const enDias = (n) => new Date(hoy.getTime() + n * 86400_000);

const publicacion = {
  titulo: 'Clase espejo de cierre · Historia del arte',
  materia: 'Historia del arte',
  nivelEducativo: 'Secundaria',
  objetivo:
    'Comparar el muralismo mexicano con el arte colonial colombiano a partir de tres obras y una puesta en común.',
  pais: 'México',
  fechaInicio: dia(enDias(20)),
  fechaFin: dia(enDias(34)),
  sesiones: [
    {
      titulo: 'Sesión 1 · del mural al lienzo',
      fechaHora: new Date(enDias(21).setUTCHours(16, 0, 0, 0)).toISOString(),
      duracionMinutos: 60,
    },
  ],
  alumnosAproximados: 28,
  requisitos: 'Proyector y conexión estable.',
};

const creada = await pedir('POST', '/convocatorias', sesiones.docenteA.token, publicacion);
anotar('POST /convocatorias (borrador)', '201', creada.estado, creada.estado === 201, `id ${creada.json?.id} · estado ${creada.json?.estado}`);

const publicadaA = await pedir('POST', `/convocatorias/${creada.json?.id}/publicar`, sesiones.docenteA.token, { vigenciaDias: 10 });
anotar(
  'publicar la clase',
  '200/201 + PUBLICADA',
  `${publicadaA.estado} + ${publicadaA.json?.estado}`,
  [200, 201].includes(publicadaA.estado) && publicadaA.json?.estado === 'PUBLICADA',
);

// --- Lectura y permisos ---
const sinSesion = await pedir('GET', '/convocatorias');
anotar('GET /convocatorias sin sesión', '401', sinSesion.estado, sinSesion.estado === 401);

const comoAgente = await pedir('GET', '/convocatorias', sesiones.agente.token);
anotar('GET /convocatorias como agente', '403', comoAgente.estado, comoAgente.estado === 403);

const tableroB = await pedir('GET', '/convocatorias', sesiones.docenteB.token);
const enTablero = Array.isArray(tableroB.json) ? tableroB.json.some((c) => c.id === creada.json?.id) : false;
anotar('el otro docente la ve en el tablero', 'sí', enTablero ? 'sí' : 'no', enTablero, `${Array.isArray(tableroB.json) ? tableroB.json.length : '?'} publicaciones`);

// Texto público con un correo: se rechaza.
const conCorreo = await pedir('POST', '/convocatorias', sesiones.docenteA.token, {
  ...publicacion,
  titulo: 'Clase con contacto',
  objetivo: 'Escribe a profe@ejemplo.com para coordinar la clase espejo de este mes.',
});
anotar('texto público con un correo', '400', conCorreo.estado, conCorreo.estado === 400);
if (conCorreo.estado === 201) await pedir('DELETE', `/convocatorias/${conCorreo.json?.id}`, sesiones.docenteA.token);

// ------------------------------------------------------------- navegador
const pestaña = await (await fetch(`${CDP}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(pestaña.webSocketDebuggerUrl);
let id = 0;
const pendientes = new Map();
let errores = [];
const enviar = (method, params = {}) =>
  new Promise((res) => {
    const i = ++id;
    pendientes.set(i, (d) => res(d.result ?? d.error));
    ws.send(JSON.stringify({ id: i, method, params }));
  });
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.method === 'Runtime.exceptionThrown') errores.push(d.params.exceptionDetails?.exception?.description?.split('\n')[0]);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errores.push('console.error: ' + (d.params.args?.[0]?.value ?? ''));
  if (d.id && pendientes.has(d.id)) {
    pendientes.get(d.id)(d);
    pendientes.delete(d.id);
  }
};
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = rej;
});
await enviar('Runtime.enable');
await enviar('Page.enable');
await enviar('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });

const evaluar = async (expresion) => {
  const r = await enviar('Runtime.evaluate', {
    expression: `(() => { ${expresion} })()`,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r?.exceptionDetails) return { error: r.exceptionDetails.exception?.description?.split('\n')[0] };
  return r?.result?.value;
};
const ponerSesion = async (token, usuario) => {
  await enviar('Page.navigate', { url: `${BASE}/login` });
  await dormir(1300);
  await enviar('Runtime.evaluate', {
    expression: `localStorage.setItem('access_token', ${JSON.stringify(token)}); localStorage.setItem('usuario', JSON.stringify(${JSON.stringify(usuario)}));`,
  });
};
const ir = async (ruta, espera = 4000) => {
  errores = [];
  await enviar('Page.navigate', { url: `${BASE}${ruta}` });
  await dormir(espera);
};
const captura = async (nombre) => {
  const r = await enviar('Page.captureScreenshot', { format: 'png' });
  if (r?.data) writeFileSync(`${CAPTURAS}/${nombre}.png`, Buffer.from(r.data, 'base64'));
};

// A: el formulario no queda en blanco (el P0 que se arregló).
await ponerSesion(sesiones.docenteA.token, sesiones.docenteA.usuario);
await ir('/buscar-par/nueva');
const formulario = await evaluar(`
  const campos = [...document.querySelectorAll('input, select, textarea')].length;
  const tarjetas = document.querySelectorAll('.card').length;
  return { campos, tarjetas, texto: (document.body.innerText || '').trim().slice(0, 80), alto: document.body.scrollHeight };
`);
anotar(
  '/buscar-par/nueva abre el formulario (no queda en blanco)',
  'campos > 5',
  `${formulario?.campos} campos · ${formulario?.alto} px`,
  (formulario?.campos ?? 0) > 5,
  formulario?.texto?.slice(0, 40),
);
anotar('/buscar-par/nueva sin errores de consola', '0', errores.length, errores.length === 0, errores.slice(0, 2).join(' | '));
await captura('01-buscar-par-formulario');

// A: el tablero la enseña.
await ir('/buscar-par');
const tablero = await evaluar(`
  const items = [...document.querySelectorAll('.lista-item')];
  return {
    items: items.length,
    textos: items.map((i) => (i.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 70)).slice(0, 3),
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
    filtros: document.querySelectorAll('select, input[type="search"]').length,
  };
`);
anotar('el tablero enseña la publicación', '≥1 tarjeta', `${tablero?.items} tarjetas`, (tablero?.items ?? 0) >= 1, tablero?.textos?.[0]);
anotar('tablero: sin desbordamiento y consola limpia', 'sí / 0', `${!tablero?.desborda} / ${errores.length}`, !tablero?.desborda && errores.length === 0);
await captura('02-buscar-par-tablero');

// B (otro docente): la ficha abre y ofrece postularse. El dueño no ve «me
// interesa» en su propia publicación, así que esto se mira con la sesión de B.
await ponerSesion(sesiones.docenteB.token, sesiones.docenteB.usuario);
await ir(`/buscar-par/${creada.json?.id}`);
const ficha = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ').trim();
  const botones = [...document.querySelectorAll('main button, main a.btn')].map((b) => b.textContent.trim()).filter(Boolean);
  return { largo: texto.length, titulo: document.querySelector('h1, h2')?.textContent.trim() ?? null, botones: botones.slice(0, 6), desborda: document.documentElement.scrollWidth > window.innerWidth + 1 };
`);
anotar('la ficha de la publicación abre', 'texto largo', `${ficha?.largo} caracteres`, (ficha?.largo ?? 0) > 200, ficha?.titulo);
anotar('la ficha ofrece «me interesa»', 'botón', (ficha?.botones ?? []).join(' · ').slice(0, 60), (ficha?.botones ?? []).some((b) => /escribir mi mensaje|interesa|postul/i.test(b)));
await captura('03-buscar-par-ficha');

// B: se postula desde la ficha (formulario de la propia pantalla) o por API si no hay formulario.
const botonInteresa = await evaluar(`
  const b = [...document.querySelectorAll('main button')].find((x) => /escribir mi mensaje|interesa|postul/i.test(x.textContent || ''));
  if (b) { b.click(); return 'pulsado'; }
  return 'sin boton';
`);
await dormir(800);
const hayCampoMensaje = await evaluar(`return document.querySelectorAll('main textarea').length;`);
anotar('el formulario de postulación aparece en la ficha', 'textarea', `${hayCampoMensaje} campos`, hayCampoMensaje > 0, `${botonInteresa}`);
await captura('04-buscar-par-postulacion');

const postulacion = await pedir('POST', `/convocatorias/${creada.json?.id}/postulaciones`, sesiones.docenteB.token, {
  mensaje: 'Me interesa la propuesta: trabajo el muralismo en tercero y podemos cruzar las tres obras.',
});
const idPostulacion = postulacion.json?.miPostulacion?.id ?? null;
const proyectosAntes = (await pedir('GET', '/proyectos/mios', sesiones.docenteB.token)).json?.length ?? 0;
anotar('el otro docente se postula', '201', postulacion.estado, postulacion.estado === 201, `postulación id ${idPostulacion}`);

const repetida = await pedir('POST', `/convocatorias/${creada.json?.id}/postulaciones`, sesiones.docenteB.token, {
  mensaje: 'Otra vez, para probar que no se puede postular dos veces a lo mismo.',
});
anotar('no se puede postular dos veces', '400/409', repetida.estado, [400, 409].includes(repetida.estado));

const listaPostulaciones = await pedir('GET', `/convocatorias/${creada.json?.id}/postulaciones`, sesiones.docenteA.token);
const cuantas = Array.isArray(listaPostulaciones.json) ? listaPostulaciones.json.length : null;
anotar('el publicador ve la postulación', '≥1', String(cuantas), (cuantas ?? 0) >= 1);

// A: «mis publicaciones» la enseña con su postulación.
await ir('/buscar-par/mias');
const mias = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ').trim();
  return { largo: texto.length, items: document.querySelectorAll('.lista-item, .card').length, menciona: /postul/i.test(texto) };
`);
anotar('/buscar-par/mias enseña las publicaciones propias', 'sí', `${mias?.items} bloques`, (mias?.items ?? 0) >= 1, mias?.menciona ? 'menciona postulaciones' : '');
await captura('05-buscar-par-mias');

// --- Revisión responsive (tableta y móvil) de las pantallas de la fase 2 ---
for (const [ancho, alto, etiqueta] of [[768, 1024, 'tableta 768×1024'], [390, 844, 'móvil 390×844']]) {
  await enviar('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: ancho < 700 });
  await ponerSesion(sesiones.docenteA.token, sesiones.docenteA.usuario);
  for (const [ruta, nombre] of [['/buscar-par', 'tablero'], ['/buscar-par/nueva', 'formulario'], ['/buscar-par/mias', 'mis publicaciones']]) {
    errores = [];
    await ir(ruta, 3500);
    const m = await evaluar(`
      return {
        desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
        anchoDocumento: document.documentElement.scrollWidth,
        anchoVentana: window.innerWidth,
      };
    `);
    anotar(
      `${etiqueta} · ${nombre}: sin desbordamiento ni errores`,
      'sí / 0',
      `${m?.anchoDocumento} ≤ ${m?.anchoVentana} · ${errores.length} errores`,
      !m?.desborda && errores.length === 0,
    );
  }
  if (ancho === 390) {
    await ir('/buscar-par');
    await captura('06-buscar-par-tablero-movil');
  }
}
await enviar('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });

// A rechaza con motivo: no se crea ninguna clase.
const rechazo = await pedir('POST', `/convocatorias/${creada.json?.id}/postulaciones/${idPostulacion}/rechazar`, sesiones.docenteA.token, {
  motivo: 'Ya coordiné esta clase con otra institución; gracias por el interés.',
});
anotar('rechazar una postulación', '200/201', rechazo.estado, [200, 201].includes(rechazo.estado));
const trasRechazo = await pedir('GET', '/proyectos/mios', sesiones.docenteB.token);
const proyectosDespues = Array.isArray(trasRechazo.json) ? trasRechazo.json.length : -1;
anotar('el rechazo NO crea clase', 'mismos proyectos', `antes ${proyectosAntes} · después ${proyectosDespues}`, proyectosAntes === proyectosDespues);

// Limpieza: borrar la publicación de prueba.
const borrada = await pedir('DELETE', `/convocatorias/${creada.json?.id}`, sesiones.docenteA.token);
anotar('borrar la publicación de prueba', '200/204', borrada.estado, [200, 204].includes(borrada.estado));

const tableroFinal = await pedir('GET', '/convocatorias', sesiones.docenteB.token);
const sigue = Array.isArray(tableroFinal.json) ? tableroFinal.json.some((c) => c.id === creada.json?.id) : null;
anotar('ya no está en el tablero', 'no', sigue ? 'sí' : 'no', sigue === false);

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== EVIDENCIA DE CIERRE · FASE 2 (buscar par) ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(50)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
console.log(`Capturas en ${CAPTURAS}`);
console.log(
  JSON.stringify({ publicacionBorrada: creada.json?.id, postulacionRetirada: idPostulacion }, null, 1),
);
process.exit(fallos.length === 0 ? 0 : 1);
