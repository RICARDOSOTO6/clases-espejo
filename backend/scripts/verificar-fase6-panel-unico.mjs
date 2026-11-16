/**
 * Comprobación de navegador del bloque 6.7: el enlace antiguo y el panel único.
 *
 * Con una cuenta de la red:
 *  1. `/panel/docente-solitario` **redirige** a `/panel` (los enlaces guardados y
 *     los correos ya enviados siguen funcionando);
 *  2. el panel abre con la señal nueva (`perteneceALaComunidad`), trae el menú
 *     completo de docente y no pinta bandera;
 *  3. la consola queda limpia.
 *
 *   node backend/scripts/verificar-fase6-panel-unico.mjs
 */
const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3001';
const CUENTA = { correo: 'luisa.fase67@prueba.mx', password: 'PracticaSegura12' };

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const resultados = [];
const anotar = (caso, obtenido, ok, nota = '') =>
  resultados.push({ caso, obtenido: String(obtenido), ok, nota });

const sesion = await (
  await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(CUENTA),
  })
).json();
if (!sesion.access_token) {
  console.error('login falló', sesion);
  process.exit(2);
}
anotar(
  'el payload dice que pertenece a la Comunidad',
  `perteneceALaComunidad=${sesion.usuario?.perteneceALaComunidad}`,
  sesion.usuario?.perteneceALaComunidad === true,
);
anotar(
  'el payload ya no obliga al frontend a leer docenteIndependiente',
  `docenteIndependiente=${sesion.usuario?.docenteIndependiente}`,
  sesion.usuario?.docenteIndependiente === true,
);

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

await enviar('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
await enviar('Page.navigate', { url: `${BASE}/login` });
await dormir(1500);
await enviar('Runtime.evaluate', {
  expression: `localStorage.setItem('access_token', ${JSON.stringify(sesion.access_token)}); localStorage.setItem('usuario', JSON.stringify(${JSON.stringify(sesion.usuario)}));`,
});

// 1. El enlace antiguo redirige.
errores = [];
await enviar('Page.navigate', { url: `${BASE}/panel/docente-solitario` });
await dormir(4500);
const redireccion = await evaluar(`
  return {
    ruta: location.pathname,
    texto: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 120),
  };
`);
anotar(
  '/panel/docente-solitario redirige a /panel',
  `${redireccion?.ruta}`,
  redireccion?.ruta === '/panel',
);

// 2. El panel único con el menú del docente.
const panel = await evaluar(`
  const menu = Array.from(document.querySelectorAll('.sidebar-link')).map((n) => n.textContent.trim());
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return {
    menu,
    banderas: document.querySelectorAll('img.navbar-flag, img[src*="bandera"]').length,
    pertenencia: /Comunidad de Apoyo a Clases Espejo/.test(texto),
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
    anchoDocumento: document.documentElement.scrollWidth,
    anchoVentana: window.innerWidth,
  };
`);
const menu = panel?.menu ?? [];
anotar('el menú es el de cualquier docente', `${menu.length} entradas`, menu.length >= 6, menu.join(' | ').slice(0, 90));
anotar(
  'el menú trae «Mis materias»',
  menu.some((i) => /mis materias/i.test(i)) ? 'sí' : 'no',
  menu.some((i) => /mis materias/i.test(i)),
);
anotar(
  'no hay secciones de institución',
  menu.some((i) => /mi institución|docentes|materias de la institución/i.test(i)) ? 'las trae' : 'no las trae',
  !menu.some((i) => /mi institución|docentes de la institución/i.test(i)),
);
anotar('la pertenencia es la Comunidad', panel?.pertenencia ? 'sí' : 'no', panel?.pertenencia === true);
anotar('no hay bandera', `${panel?.banderas} imágenes`, (panel?.banderas ?? 0) === 0);
anotar('sin desbordamiento a 1366×900', `${panel?.anchoDocumento} ≤ ${panel?.anchoVentana}`, !panel?.desborda);
anotar('sin errores de consola', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== FASE 6.7 · PANEL ÚNICO Y ENLACES ANTIGUOS ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(50)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
