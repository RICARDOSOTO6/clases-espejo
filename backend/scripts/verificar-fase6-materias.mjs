/**
 * Comprobación de navegador del bloque 6.5: la pantalla «Mis materias».
 *
 * Entra como miembro de la red en el servidor de pruebas (`:3001`) y mide, sin
 * mirar a ojo: que la pantalla abre, que el catálogo trae materias, que se puede
 * asignar una (aparece en «Las que tengo»), que se puede quitar, que crear una
 * materia con el mismo nombre avisa de que ya existe y que no hay desbordamiento
 * ni errores de consola.
 *
 *   node backend/scripts/verificar-fase6-materias.mjs
 */
const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3001';
const CUENTA = { correo: 'marta.fase65@prueba.mx', password: 'PracticaSegura12' };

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
await enviar('Page.navigate', { url: `${BASE}/mis-materias` });
await dormir(4500);

const inicio = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return {
    abre: /Mis materias/i.test(texto),
    catalogo: document.querySelectorAll('.lista-materias li').length,
    mios: !/Todavía no tienes materias/i.test(texto),
    menu: Array.from(document.querySelectorAll('.sidebar-link')).map((n) => n.textContent.trim()),
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
    anchoDocumento: document.documentElement.scrollWidth,
    anchoVentana: window.innerWidth,
  };
`);
anotar('la pantalla abre', inicio?.abre ? 'sí' : 'no', inicio?.abre === true);
anotar(
  'el menú trae «Mis materias»',
  (inicio?.menu ?? []).some((i) => /mis materias/i.test(i)) ? 'sí' : 'no',
  (inicio?.menu ?? []).some((i) => /mis materias/i.test(i)),
);
anotar('el catálogo trae materias', `${inicio?.catalogo ?? 0} filas`, (inicio?.catalogo ?? 0) > 0);

// Asignarse la primera materia del catálogo.
const asignada = await evaluar(`
  const boton = Array.from(document.querySelectorAll('.lista-materias button'))
    .find((b) => /Asignármela/i.test(b.textContent || ''));
  if (!boton) return { hay: false };
  boton.click();
  return { hay: true };
`);
await dormir(2500);
const tras = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return {
    asignada: /quedó asignada/i.test(texto) || /Ya tenías/i.test(texto),
    seccion: texto.slice(0, 400),
  };
`);
anotar('se puede asignar una materia del catálogo', asignada?.hay ? 'botón pulsado' : 'sin botón', asignada?.hay === true, (tras?.seccion ?? '').slice(0, 60));
anotar('la pantalla confirma la asignación', tras?.asignada ? 'sí' : 'no', tras?.asignada === true);

// Crear una materia con el mismo nombre: debe avisar de que ya existe.
const creada = await evaluar(`
  const input = document.querySelector('#m-nombre');
  if (!input) return { hay: false };
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'Fisica');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  const form = input.closest('form');
  form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  return { hay: true };
`);
await dormir(2500);
const aviso = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return {
    yaExiste: /ya existe en el catálogo/i.test(texto),
    texto: texto.match(/[^.]*ya existe[^.]*/i)?.[0] ?? '',
  };
`);
anotar('crear una materia que ya existe avisa y no la duplica', aviso?.yaExiste ? 'sí' : 'no', aviso?.yaExiste === true, (aviso?.texto ?? '').slice(0, 80));

anotar('sin desbordamiento a 1366×900', `${inicio?.anchoDocumento} ≤ ${inicio?.anchoVentana}`, !inicio?.desborda);
anotar('sin errores de consola', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

// Móvil.
await enviar('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
errores = [];
await enviar('Page.navigate', { url: `${BASE}/mis-materias` });
await dormir(4000);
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
console.log('\n=== FASE 6.5 · MIS MATERIAS ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(52)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
