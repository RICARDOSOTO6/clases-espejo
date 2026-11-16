/**
 * Comprobación de navegador del bloque 6.3: el buscador de docentes del formulario
 * de solicitudes.
 *
 * Entra como una docente real de la demostración, abre `/solicitudes`, elige
 * «A un docente» y mide: que **no** hay campo de número de usuario, que la
 * búsqueda trae resultados, que no aparece ningún correo y que se puede elegir a
 * alguien (queda seleccionado y el formulario ya no pide el id).
 *
 * No escribe nada: solo busca y deshace la selección.
 *
 *   node backend/scripts/verificar-fase6-directorio.mjs
 */
const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CUENTA = { correo: 'sofia.gomez@clasesespejo.mx', password: 'Demo1234' };
const TEXTO_BUSQUEDA = process.env.BUSQUEDA || 'a';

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
await enviar('Page.navigate', { url: `${BASE}/solicitudes` });
await dormir(4000);

// 1. ¿Sigue habiendo un campo de número de usuario?
const antes = await evaluar(`
  const numericos = Array.from(document.querySelectorAll('input[type="number"]')).length;
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return { numericos, pideNumero: /n[uú]mero de usuario/i.test(texto) };
`);
anotar(
  'ya no hay campo de número de usuario',
  `${antes?.numericos} campos numéricos`,
  antes?.numericos === 0 && antes?.pideNumero === false,
);

// 2. Cambiar el destino a «A un docente».
await evaluar(`
  const select = document.querySelector('#s-destino');
  if (!select) return false;
  select.value = 'DOCENTE';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
`);
await dormir(700);

const buscador = await evaluar(`
  const input = document.querySelector('#s-docente');
  if (!input) return { hay: false };
  input.value = ${JSON.stringify(TEXTO_BUSQUEDA)};
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return { hay: true, tipo: input.type, placeholder: input.placeholder };
`);
await dormir(2500);
anotar(
  'el destinatario se elige con un buscador',
  buscador?.hay ? `${buscador.tipo}` : 'no hay buscador',
  buscador?.hay === true && buscador?.tipo === 'search',
  buscador?.placeholder ?? '',
);

// 3. Resultados y privacidad.
const lista = await evaluar(`
  const items = Array.from(document.querySelectorAll('.resultados-docente li'));
  const texto = (document.body.innerText || '');
  return {
    total: items.length,
    primero: items[0]?.innerText?.replace(/\\s+/g, ' ').trim().slice(0, 90) ?? '',
    correos: (texto.match(/[\\w.+-]+@[\\w-]+\\.[\\w.]+/g) || []).length,
    etiquetasAfinidad: document.querySelectorAll('.etiqueta-afinidad').length,
  };
`);
anotar('la búsqueda devuelve docentes', `${lista?.total} resultados`, (lista?.total ?? 0) > 0, lista?.primero ?? '');
anotar('no se filtra ningún correo', `${lista?.correos} correos en la página`, (lista?.correos ?? 0) === 0);
anotar(
  'la afinidad se muestra como etiqueta',
  `${lista?.etiquetasAfinidad} etiquetas`,
  (lista?.etiquetasAfinidad ?? 0) > 0,
);

// 4. Elegir uno y comprobar que queda seleccionado.
const elegido = await evaluar(`
  const boton = document.querySelector('.resultados-docente li button');
  if (!boton) return { hay: false };
  const nombre = boton.querySelector('.resultado-nombre')?.innerText?.trim() ?? '';
  boton.click();
  return { hay: true, nombre };
`);
await dormir(900);
const seleccion = await evaluar(`
  const caja = document.querySelector('.docente-elegido');
  return {
    visible: !!caja,
    texto: caja?.innerText?.replace(/\\s+/g, ' ').trim().slice(0, 90) ?? '',
    resultados: document.querySelectorAll('.resultados-docente li').length,
  };
`);
anotar(
  'se puede elegir a un docente de la lista',
  seleccion?.visible ? 'seleccionado' : 'no queda seleccionado',
  seleccion?.visible === true,
  seleccion?.texto ?? elegido?.nombre ?? '',
);
anotar('la lista se cierra al elegir', `${seleccion?.resultados} resultados abiertos`, seleccion?.resultados === 0);

anotar('sin errores de consola', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

// 5. Móvil: que no desborde.
await enviar('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
errores = [];
await enviar('Page.navigate', { url: `${BASE}/solicitudes` });
await dormir(3500);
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
console.log('\n=== FASE 6.3 · BUSCADOR DE DOCENTES ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(46)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
