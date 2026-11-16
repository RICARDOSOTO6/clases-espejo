/**
 * Comprobación de navegador de los dos fallos reportados al simular clases.
 *
 * 1. El **docente de la red ve** en su panel la solicitud directa que le llegan
 *    (antes no la veía en ningún sitio del panel).
 * 2. El **agente** de la institución destino ve la propuesta que le manda un
 *    docente de la red (nace aprobada por el origen, porque la red no tiene agente).
 * 3. El buscador de docentes es una **lista colapsable**.
 *
 *   node backend/scripts/verificar-fase7-bandejas.mjs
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
anotar('las dos cuentas de la red inician sesión', `${!!tokenA} / ${!!tokenB}`, !!tokenA && !!tokenB);
if (!tokenA || !tokenB) {
  console.log(JSON.stringify(resultados, null, 1));
  process.exit(2);
}

// --- Sembrar: una propuesta de A para B, y otra de A a una institución real ---
const asignaciones = await pedir('GET', '/asignaciones/mias', tokenA);
const asignacion = (asignaciones.json ?? [])[0];
const lista = await pedir('GET', '/instituciones?conRed=1', tokenA);
const red = (lista.json ?? []).find((i) => i.tipo === 'COMUNIDAD');
const real = (lista.json ?? []).find((i) => i.tipo !== 'COMUNIDAD');
const fecha = (dias) => {
  const f = new Date();
  f.setDate(f.getDate() + dias);
  return f.toISOString().slice(0, 10);
};

const directa = await pedir('POST', '/solicitudes', tokenA, {
  asignacionOrigenId: asignacion.id,
  institucionDestinoId: red.id,
  docenteDestinoUsuarioId: sesionB.json.usuario.id,
  titulo: 'Clase para revisar la bandeja',
  objetivo: 'Comprobar que el docente de la red ve la solicitud que le llega.',
  fechaPropuesta: fecha(20),
});
anotar('la propuesta directa se crea', `${directa.estado}`, directa.estado === 201);

const aInstitucion = await pedir('POST', '/solicitudes', tokenA, {
  asignacionOrigenId: asignacion.id,
  institucionDestinoId: real.id,
  titulo: 'Propuesta de la red a una institución',
  objetivo: 'Comprobar que la institución destino ve la propuesta de la red.',
  fechaPropuesta: fecha(21),
});
anotar(
  'la propuesta a una institución nace aprobada por el origen',
  `${aInstitucion.estado} · ${aInstitucion.json?.estado ?? ''}`,
  aInstitucion.estado === 201 && aInstitucion.json?.estado === 'APROBADA_POR_ORIGEN',
);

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

const entrarComo = async (sesion) => {
  await enviar('Page.navigate', { url: `${BASE}/login` });
  await dormir(1200);
  await enviar('Runtime.evaluate', {
    expression: `localStorage.setItem('access_token', ${JSON.stringify(sesion.access_token)}); localStorage.setItem('usuario', JSON.stringify(${JSON.stringify(sesion.usuario)}));`,
  });
};

// 1. B (destinatario) ve la solicitud directa en su panel.
errores = [];
await entrarComo(sesionB.json);
await enviar('Page.navigate', { url: `${BASE}/panel` });
await dormir(5000);
const panelB = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return {
    bloque: /Solicitudes directas para ti/.test(texto),
    titulo: /Clase para revisar la bandeja/.test(texto),
    responder: Array.from(document.querySelectorAll('a')).some((a) => /Responder/.test(a.textContent)),
  };
`);
anotar('el docente de la red ve el bloque de solicitudes directas', panelB?.bloque ? 'sí' : 'no', panelB?.bloque === true);
anotar('el bloque trae la solicitud que le llegó', panelB?.titulo ? 'sí' : 'no', panelB?.titulo === true);
anotar('y un botón para responderla', panelB?.responder ? 'sí' : 'no', panelB?.responder === true);
anotar('sin errores de consola (destinatario)', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

// 2. A ve el buscador de docentes como lista colapsable.
errores = [];
await entrarComo(sesionA.json);
await enviar('Page.navigate', { url: `${BASE}/panel` });
await dormir(4500);
await evaluar(`
  const boton = Array.from(document.querySelectorAll('a.btn, button.btn'))
    .find((b) => /Nueva solicitud/.test(b.textContent));
  if (boton) boton.click();
  return true;
`);
await dormir(2500);
const colapsable = await evaluar(`
  const select = document.querySelector('#s-destino');
  if (!select) return { error: 'sin selector' };
  const indice = Array.from(select.options).findIndex((o) => /Comunidad/i.test(o.textContent));
  select.selectedIndex = indice;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return { indice };
`);
await dormir(2500);
const lista_ = await evaluar(`
  const detalles = document.querySelector('details.lista-docentes');
  const opciones = document.querySelectorAll('details.docente-opcion').length;
  const botonesSueltos = document.querySelectorAll('.resultados-docente > li > button').length;
  return {
    hayDetalles: Boolean(detalles),
    abierto: detalles ? detalles.open : null,
    opciones,
    botonesSueltos,
    etiqueta: detalles ? detalles.querySelector('summary').textContent.trim() : '',
  };
`);
anotar('el buscador de docentes es una lista colapsable', lista_?.hayDetalles ? 'sí' : 'no', lista_?.hayDetalles === true);
anotar('empieza cerrada', lista_?.abierto === false ? 'cerrada' : String(lista_?.abierto), lista_?.abierto === false);
anotar('cada docente es una opción colapsable', `${lista_?.opciones} opción(es)`, (lista_?.opciones ?? 0) >= 1);
anotar('ya no hay botones sueltos en la lista', `${lista_?.botonesSueltos}`, lista_?.botonesSueltos === 0);
anotar('sin errores de consola (quien propone)', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== FASE 7 · BANDEJAS Y LISTA COLAPSABLE ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(52)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
