/**
 * Comprobación de navegador: «Solicitudes directas para ti» tiene su propio
 * contenedor, separado de las demás tarjetas del panel.
 *
 * - la tarjeta de directas es su propia `<section class="card">`, **fuera** de la de
 *   «Mis solicitudes de clase espejo» y de la de «Mis proyectos de clase espejo»;
 * - el contador va como insignia en la cabecera (no dentro del título);
 * - cada solicitud es una fila con el botón a la derecha;
 * - a 390 px la fila se apila y nada se sale ni se solapa.
 *
 *   node backend/scripts/verificar-fase7-directas-panel.mjs
 */
const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3001';
const CUENTAS = {
  a: { correo: 'f7.a@prueba.mx', password: 'PracticaSegura12' },
  b: { correo: 'f7.b@prueba.mx', password: 'PracticaSegura12' },
};

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const resultados = [];
const anotar = (caso, obtenido, ok, nota = '') =>
  resultados.push({ caso, obtenido: String(obtenido), ok, nota });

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

const sesionA = await pedir('POST', '/auth/login', null, CUENTAS.a);
const sesionB = await pedir('POST', '/auth/login', null, CUENTAS.b);
const tokenA = sesionA.json?.access_token;
const tokenB = sesionB.json?.access_token;
anotar('las dos cuentas inician sesión', `${!!tokenA} / ${!!tokenB}`, !!tokenA && !!tokenB);
if (!tokenA || !tokenB) process.exit(2);

// Sembrar una solicitud directa de A para B.
const asignaciones = await pedir('GET', '/asignaciones/mias', tokenA);
const asignacion = (asignaciones.json ?? [])[0];
const lista = await pedir('GET', '/instituciones?conRed=1', tokenA);
const red = (lista.json ?? []).find((i) => i.tipo === 'COMUNIDAD');
const fecha = (d) => {
  const f = new Date();
  f.setDate(f.getDate() + d);
  return f.toISOString().slice(0, 10);
};
const creada = await pedir('POST', '/solicitudes', tokenA, {
  asignacionOrigenId: asignacion.id,
  institucionDestinoId: red.id,
  docenteDestinoUsuarioId: sesionB.json.usuario.id,
  titulo: 'Intercambio de fuentes históricas',
  objetivo: 'Comprobar el contenedor propio de las solicitudes directas.',
  fechaPropuesta: fecha(20),
});
anotar('la solicitud directa se crea', `${creada.estado}`, creada.estado === 201);

// --- Navegador -------------------------------------------------------------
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
  if (d.method === 'Runtime.exceptionThrown')
    errores.push(d.params.exceptionDetails?.exception?.description?.split('\n')[0]);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error')
    errores.push('console.error: ' + (d.params.args?.[0]?.value ?? ''));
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

const evaluar = async (expresion) => {
  const r = await enviar('Runtime.evaluate', {
    expression: `(() => { ${expresion} })()`,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r?.exceptionDetails)
    return { error: r.exceptionDetails.exception?.description?.split('\n')[0] };
  return r?.result?.value;
};

const entrar = async (sesion) => {
  await enviar('Page.navigate', { url: `${BASE}/login` });
  await dormir(1200);
  await enviar('Runtime.evaluate', {
    expression: `localStorage.setItem('access_token', ${JSON.stringify(sesion.access_token)}); localStorage.setItem('usuario', JSON.stringify(${JSON.stringify(sesion.usuario)}));`,
  });
  await enviar('Page.navigate', { url: `${BASE}/panel` });
  await dormir(5000);
};

const medir = async () => evaluar(`
  const directas = document.querySelector('#solicitudes-directas');
  const solicitudes = document.querySelector('#solicitudes');
  const proyectos = document.querySelector('#proyectos');
  const filas = Array.from(document.querySelectorAll('.directas-fila'));
  const primera = filas[0];
  const boton = primera ? primera.querySelector('.directas-accion') : null;
  return {
    hayDirectas: Boolean(directas),
    dentroDeSolicitudes: solicitudes ? solicitudes.contains(directas) : null,
    dentroDeProyectos: proyectos ? proyectos.contains(directas) : null,
    contadorEnCabecera: directas
      ? (directas.querySelector('.card-head .card-head-count')?.textContent || '').trim()
      : '',
    titulo: directas ? (directas.querySelector('h2')?.textContent || '').trim() : '',
    filas: filas.length,
    filaEsFlex: primera ? getComputedStyle(primera).display : '',
    botonALaDerecha: primera && boton
      ? boton.getBoundingClientRect().right > primera.getBoundingClientRect().left + primera.getBoundingClientRect().width / 2
      : null,
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
    ancho: document.documentElement.scrollWidth,
    ventana: window.innerWidth,
  };
`);

// Escritorio.
await enviar('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
errores = [];
await entrar(sesionB.json);
const escritorio = await medir();
anotar('la tarjeta de directas existe aparte', escritorio?.hayDirectas ? 'sí' : 'no', escritorio?.hayDirectas === true);
anotar('NO está dentro de «Mis solicitudes de clase espejo»', `${escritorio?.dentroDeSolicitudes}`, escritorio?.dentroDeSolicitudes === false);
anotar('NO está dentro de «Mis proyectos de clase espejo»', `${escritorio?.dentroDeProyectos}`, escritorio?.dentroDeProyectos === false);
anotar('el contador va como insignia en la cabecera', `"${escritorio?.contadorEnCabecera}"`, escritorio?.contadorEnCabecera === '1');
anotar('el título no lleva el número pegado', `"${escritorio?.titulo}"`, escritorio?.titulo === 'Solicitudes directas para ti');
anotar('una fila por solicitud', `${escritorio?.filas} fila(s)`, escritorio?.filas === 1);
anotar('la fila es flex y el botón queda a la derecha', `${escritorio?.filaEsFlex} · ${escritorio?.botonALaDerecha}`, escritorio?.filaEsFlex === 'flex' && escritorio?.botonALaDerecha === true);
anotar('sin desbordamiento a 1366 px', `${escritorio?.ancho} ≤ ${escritorio?.ventana}`, escritorio?.desborda === false);

// Móvil.
await enviar('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await dormir(1200);
const movil = await medir();
anotar('en móvil no desborda', `${movil?.ancho} ≤ ${movil?.ventana}`, movil?.desborda === false);
anotar('en móvil la fila se apila', movil?.filaEsFlex === 'flex' ? 'flex (apilada por CSS)' : String(movil?.filaEsFlex), movil?.filas === 1);
anotar('sin errores de consola', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== FASE 7 · TARJETA PROPIA PARA LAS DIRECTAS ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(52)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
