/**
 * Comprobación de navegador del bloque 6.8: **una lista por docente** en la clase
 * de la red.
 *
 * Siembra por API una clase entre dos miembros de la Comunidad, cada uno con su
 * lista, y luego abre la ficha de la clase como cada uno para comprobar, sin
 * mirar a ojo, que cada docente ve **solo sus** alumnos.
 *
 *   node backend/scripts/verificar-fase6-lista-por-docente.mjs
 */
const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3001';
const CUENTAS = {
  a: { correo: 'lista.a.ui@prueba.mx', password: 'PracticaSegura12' },
  b: { correo: 'lista.b.ui@prueba.mx', password: 'PracticaSegura12' },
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

const login = async (cuenta) => {
  const r = await pedir('POST', '/auth/login', null, cuenta);
  return r.json?.access_token ?? null;
};

const tokenA = await login(CUENTAS.a);
const tokenB = await login(CUENTAS.b);
anotar('las dos cuentas de la red tienen sesión', `${!!tokenA} / ${!!tokenB}`, !!tokenA && !!tokenB);
if (!tokenA || !tokenB) {
  console.log(JSON.stringify(resultados, null, 1));
  process.exit(2);
}

// --- La clase, creada por la vía normal (invitación privada) ----------------
const hoy = new Date();
const dia = (n) => new Date(hoy.getTime() + n * 86400000).toISOString().slice(0, 10);
const clase = await pedir('POST', '/docente-solitario/clases', tokenA, {
  titulo: 'Historia comparada para la revisión de cierre',
  materia: 'Historia',
  objetivo:
    'Comparar dos procesos históricos con las mismas fuentes en dos aulas distintas.',
  pais: 'México',
  nivelEducativo: 'Secundaria',
  fechaInicio: dia(20),
  fechaFin: dia(34),
  alumnosAproximados: 20,
  zonaHoraria: 'America/Mexico_City',
  sesiones: [
    { titulo: 'Sesión única', fechaHora: new Date(hoy.getTime() + 21 * 86400000).toISOString(), duracionMinutos: 60 },
  ],
});
const publicada = await pedir('POST', `/docente-solitario/clases/${clase.json?.id}/publicar`, tokenA);
const tokenInvitacion = String(publicada.json?.url ?? publicada.json?.enlace ?? '').split('/unirse/')[1];
const aceptada = await pedir('POST', `/invitaciones-clase/${tokenInvitacion}/aceptar`, tokenB, {});
const proyectoId = aceptada.json?.proyectoId;
anotar('clase de la red con dos docentes', `proyecto ${proyectoId}`, !!proyectoId);

// --- Cada docente sube su lista -------------------------------------------
const subir = (token, nombre) =>
  pedir('PUT', `/proyectos/${proyectoId}/listas-alumnos`, token, {
    origen: 'PEGADO',
    declaraConsentimiento: true,
    alumnos: [{ nombre, correo: '' }],
  });

const listaA = await subir(tokenA, 'Alumno de Ana');
const listaB = await subir(tokenB, 'Alumno de Beto');
anotar(
  'cada docente sube su propia lista',
  `${listaA.estado} / ${listaB.estado}`,
  listaA.estado === 200 && listaB.estado === 200,
);

const leer = async (token) => {
  const r = await pedir('GET', `/proyectos/${proyectoId}/listas-alumnos`, token);
  return (r.json?.alumnos ?? []).map((a) => a.nombre);
};
const deA = await leer(tokenA);
const deB = await leer(tokenB);
anotar('la lista de Ana tiene solo a su alumno', deA.join(', '), deA.length === 1 && deA[0] === 'Alumno de Ana');
anotar('la lista de Beto tiene solo a su alumno', deB.join(', '), deB.length === 1 && deB[0] === 'Alumno de Beto');

// --- En el navegador: cada uno ve la suya ---------------------------------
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
await enviar('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });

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

const abrirComo = async (sesion, correo) => {
  await enviar('Page.navigate', { url: `${BASE}/login` });
  await dormir(1500);
  await enviar('Runtime.evaluate', {
    expression: `localStorage.setItem('access_token', ${JSON.stringify(sesion.access_token)}); localStorage.setItem('usuario', JSON.stringify(${JSON.stringify(sesion.usuario)}));`,
  });
  errores = [];
  await enviar('Page.navigate', { url: `${BASE}/proyectos/${proyectoId}` });
  await dormir(5000);
  return evaluar(`
    const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
    return {
      texto,
      veSuAlumno: /Alumno de (Ana|Beto)/.test(texto),
      ana: /Alumno de Ana/.test(texto),
      beto: /Alumno de Beto/.test(texto),
      alumnos: (texto.match(/Alumno de \\w+/g) || []),
      desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
      anchoDocumento: document.documentElement.scrollWidth,
      anchoVentana: window.innerWidth,
    };
  `);
};

const sesionA = await pedir('POST', '/auth/login', null, CUENTAS.a);
const sesionB = await pedir('POST', '/auth/login', null, CUENTAS.b);
const vistaA = await abrirComo(sesionA.json, CUENTAS.a.correo);
anotar(
  'Ana ve su alumno en pantalla',
  (vistaA?.alumnos ?? []).join(', ') || 'ninguno',
  vistaA?.ana === true,
);
anotar('Ana no ve el alumno de Beto', vistaA?.beto ? 'lo ve' : 'no lo ve', vistaA?.beto === false);
anotar('sin desbordamiento a 1366×900 (Ana)', `${vistaA?.anchoDocumento} ≤ ${vistaA?.anchoVentana}`, !vistaA?.desborda);
anotar('sin errores de consola (Ana)', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

const vistaB = await abrirComo(sesionB.json, CUENTAS.b.correo);
anotar(
  'Beto ve su alumno en pantalla',
  (vistaB?.alumnos ?? []).join(', ') || 'ninguno',
  vistaB?.beto === true,
);
anotar('Beto no ve el alumno de Ana', vistaB?.ana ? 'lo ve' : 'no lo ve', vistaB?.ana === false);
anotar('sin errores de consola (Beto)', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== FASE 6.8 · UNA LISTA POR DOCENTE ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(46)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
