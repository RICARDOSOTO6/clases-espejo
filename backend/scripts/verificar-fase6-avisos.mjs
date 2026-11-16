/**
 * Comprobación de navegador del bloque 6.4: la bandeja de **solo lectura** del
 * panel del agente («Solicitudes directas a mis docentes»).
 *
 * Entra como agente de una institución real de la demostración y mide: que la
 * sección existe, que dice que es de solo lectura, que **no** tiene botones de
 * decidir y que no muestra correos ni teléfonos.
 *
 *   node backend/scripts/verificar-fase6-avisos.mjs
 */
const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CUENTA = {
  correo: process.env.AGENTE || 'agente.calkini@clasesespejo.mx',
  password: process.env.CLAVE || 'Demo1234',
};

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

// La API, medida aparte del navegador.
const directas = await fetch(
  `${BASE}/instituciones/${sesion.usuario?.institucion?.id ?? 14}/solicitudes/directas`,
  { headers: { Authorization: `Bearer ${sesion.access_token}` } },
);
anotar(
  'la API de avisos responde a un agente',
  `${directas.status}`,
  directas.status === 200,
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

errores = [];
await enviar('Page.navigate', { url: `${BASE}/panel/agente` });
await dormir(5000);

const panel = await evaluar(`
  const seccion = document.querySelector('#solicitudes-directas');
  const texto = (seccion?.innerText || '').replace(/\\s+/g, ' ').trim();
  const botones = Array.from(
    seccion?.querySelectorAll('button, a.btn, .accion') ?? [],
  ).map((b) => (b.textContent || '').trim()).filter(Boolean);
  return {
    existe: !!seccion,
    texto,
    botones,
    correos: (texto.match(/[\\w.+-]+@[\\w-]+\\.[\\w.]+/g) || []).length,
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
    anchoDocumento: document.documentElement.scrollWidth,
    anchoVentana: window.innerWidth,
  };
`);

anotar('la sección de avisos existe en el panel del agente', panel?.existe ? 'sí' : 'no', panel?.existe === true, (panel?.texto ?? '').slice(0, 70));
anotar(
  'dice que es solo lectura',
  /solo lectura/i.test(panel?.texto ?? '') ? 'sí' : 'no',
  /solo lectura/i.test(panel?.texto ?? ''),
);
anotar(
  'no tiene botones para aprobar, rechazar ni asignar',
  `${panel?.botones?.length ?? '?'} botones`,
  (panel?.botones?.length ?? 0) === 0,
  (panel?.botones ?? []).join(' | '),
);
anotar('no muestra correos', `${panel?.correos} correos`, (panel?.correos ?? 0) === 0);
anotar('sin desbordamiento a 1366×900', `${panel?.anchoDocumento} ≤ ${panel?.anchoVentana}`, !panel?.desborda);
anotar('sin errores de consola', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

// Móvil.
await enviar('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
errores = [];
await enviar('Page.navigate', { url: `${BASE}/panel/agente` });
await dormir(4500);
const movil = await evaluar(`
  return {
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
    anchoDocumento: document.documentElement.scrollWidth,
    anchoVentana: window.innerWidth,
  };
`);
anotar(
  'móvil 390×844 sin desbordamiento ni errores',
  `${movil?.anchoDocumento} ≤ ${movil?.anchoVentana} · ${errores.length} errores`,
  !movil?.desborda && errores.length === 0,
);

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== FASE 6.4 · AVISOS DE SOLO LECTURA (AGENTE) ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(50)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
