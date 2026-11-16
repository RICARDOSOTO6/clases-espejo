/**
 * Comprobación de navegador del bloque 6.2 (panel único de la Comunidad).
 *
 * Abre el panel con una cuenta de la red en el servidor de pruebas (`:3001`) y
 * mide, sin mirar a ojo: la etiqueta del rol, la pertenencia en la cabecera, que
 * **no** hay bandera, y las entradas del menú.
 *
 *   node backend/scripts/verificar-fase6-panel.mjs
 */
const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3001';
const CUENTA = { correo: 'nora.red@prueba.mx', password: 'PracticaSegura12' };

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
  if (r?.exceptionDetails) return { error: r.exceptionDetails.exception?.description?.split('\n')[0] };
  return r?.result?.value;
};

await enviar('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
await enviar('Page.navigate', { url: `${BASE}/login` });
await dormir(1500);
await enviar('Runtime.evaluate', {
  expression: `localStorage.setItem('access_token', ${JSON.stringify(sesion.access_token)}); localStorage.setItem('usuario', JSON.stringify(${JSON.stringify(sesion.usuario)}));`,
});

errores = [];
await enviar('Page.navigate', { url: `${BASE}/panel` });
await dormir(4500);

const panel = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ').trim();
  const menu = Array.from(document.querySelectorAll('.sidebar-link'))
    .map((n) => (n.textContent || '').trim())
    .filter(Boolean);
  return {
    texto,
    menu,
    banderas: document.querySelectorAll('img.navbar-flag, img[src*="bandera"], img[src*="flags"]').length,
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
    anchoDocumento: document.documentElement.scrollWidth,
    anchoVentana: window.innerWidth,
  };
`);

const texto = panel?.texto ?? '';
const menu = panel?.menu ?? [];
anotar('el panel abre sin errores de consola', `${errores.length} errores`, errores.length === 0, texto.slice(0, 60));
anotar('la cabecera dice «Docente»', menu.length ? 'ok' : 'sin menú', texto.includes('Docente'));
anotar(
  'la pertenencia es la Comunidad',
  texto.includes('Comunidad de Apoyo a Clases Espejo') ? 'visible' : 'no aparece',
  texto.includes('Comunidad de Apoyo a Clases Espejo'),
);
anotar('no hay bandera en la cabecera', `${panel?.banderas ?? '?'} imágenes de bandera`, (panel?.banderas ?? 0) === 0);
anotar('el menú trae Calendario', menu.some((i) => /calendario/i.test(i)) ? 'sí' : 'no', menu.some((i) => /calendario/i.test(i)));
anotar(
  'el menú trae Mis clases espejo',
  menu.some((i) => /clases espejo/i.test(i)) ? 'sí' : 'no',
  menu.some((i) => /clases espejo/i.test(i)),
);
anotar(
  'el menú NO trae secciones de institución',
  menu.some((i) => /mi institución|docentes|materias/i.test(i)) ? 'las trae' : 'no las trae',
  !menu.some((i) => /mi institución|docentes|materias/i.test(i)),
);
anotar(
  'sin desbordamiento a 1366×900',
  `${panel?.anchoDocumento} ≤ ${panel?.anchoVentana}`,
  !panel?.desborda,
);

// Móvil.
await enviar('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
errores = [];
await enviar('Page.navigate', { url: `${BASE}/panel` });
await dormir(4000);
const movil = await evaluar(`
  return {
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
    anchoDocumento: document.documentElement.scrollWidth,
    anchoVentana: window.innerWidth,
    texto: (document.body.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 80),
  };
`);
anotar(
  'móvil 390×844 sin desbordamiento ni errores',
  `${movil?.anchoDocumento} ≤ ${movil?.anchoVentana} · ${errores.length} errores`,
  !movil?.desborda && errores.length === 0,
  movil?.texto ?? '',
);

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== FASE 6.2 · PANEL DE LA COMUNIDAD ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(46)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
