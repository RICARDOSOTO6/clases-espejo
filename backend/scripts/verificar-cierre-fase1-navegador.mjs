/**
 * Evidencia de navegador de la fase 1 (docente sin institución), en el servidor
 * desechable del puerto 3003: panel solitario, formulario de clase y ficha de la
 * clase, a 1366×900 y a 390×844, midiendo desbordamiento y errores de consola.
 *
 *   node backend/scripts/verificar-cierre-fase1-navegador.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3003';
const DESTINO = process.env.CAPTURAS || 'C:/Users/ricar/Documents/ClasesEspejo/docs/producto/capturas-fase-1';
const CUENTA = { correo: 'docente.a@f1.prueba', password: 'ClaseEspejo2026!Doc' };

mkdirSync(DESTINO, { recursive: true });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const resultados = [];
const anotar = (caso, obtenido, ok, nota = '') => resultados.push({ caso, obtenido: String(obtenido), ok, nota });

const login = await (
  await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(CUENTA),
  })
).json();
if (!login.access_token) {
  console.error('login falló', login);
  process.exit(2);
}

const clases = await (
  await fetch(`${BASE}/docente-solitario/clases`, {
    headers: { Authorization: `Bearer ${login.access_token}` },
  })
).json();
const claseId = (Array.isArray(clases) ? clases[0]?.id : clases?.clases?.[0]?.id) ?? null;
anotar('la cuenta tiene su clase', claseId ? `id ${claseId}` : 'sin clase', !!claseId);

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

const evaluar = async (expresion) => {
  const r = await enviar('Runtime.evaluate', {
    expression: `(() => { ${expresion} })()`,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r?.exceptionDetails) return { error: r.exceptionDetails.exception?.description?.split('\n')[0] };
  return r?.result?.value;
};
const ir = async (ruta, espera = 4000) => {
  errores = [];
  await enviar('Page.navigate', { url: `${BASE}${ruta}` });
  await dormir(espera);
};
const captura = async (nombre) => {
  const r = await enviar('Page.captureScreenshot', { format: 'png' });
  if (r?.data) writeFileSync(`${DESTINO}/${nombre}.png`, Buffer.from(r.data, 'base64'));
};

// Sesión en el origen de la aplicación.
await enviar('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
await ir('/login', 1400);
await enviar('Runtime.evaluate', {
  expression: `localStorage.setItem('access_token', ${JSON.stringify(login.access_token)}); localStorage.setItem('usuario', JSON.stringify(${JSON.stringify(login.usuario)}));`,
});

const rutas = [
  ['/panel/docente-solitario', 'panel del docente independiente', '01-panel-docente-independiente'],
  ['/clases/nueva', 'formulario de clase', '02-clase-nueva'],
  ...(claseId ? [[`/clases/${claseId}`, 'ficha de la clase', '03-clase']] : []),
];

for (const [ancho, alto, etiqueta] of [[1366, 900, 'escritorio 1366×900'], [390, 844, 'móvil 390×844']]) {
  await enviar('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: ancho < 700 });
  for (const [ruta, nombre, archivo] of rutas) {
    await ir(ruta);
    const m = await evaluar(`
      return {
        desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
        anchoDocumento: document.documentElement.scrollWidth,
        anchoVentana: window.innerWidth,
        texto: (document.body.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 70),
        campos: document.querySelectorAll('input, select, textarea').length,
        botones: document.querySelectorAll('button, a.btn').length,
      };
    `);
    anotar(
      `${etiqueta} · ${nombre}: sin desbordamiento ni errores`,
      `${m?.anchoDocumento} ≤ ${m?.anchoVentana} · ${errores.length} errores`,
      !m?.desborda && errores.length === 0,
      `${m?.campos ?? 0} campos · ${m?.botones ?? 0} botones · ${m?.texto?.slice(0, 45) ?? ''}`,
    );
    if (ancho === 1366) await captura(`${archivo}-escritorio`);
    if (ancho === 390) await captura(`${archivo}-movil`);
  }
}

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== NAVEGADOR · FASE 1 (docente sin institución) ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(58)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
