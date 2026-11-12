/**
 * Evidencia de cierre · fase 3, en navegador de verdad (protocolo de DevTools).
 *
 * Mide, no mira: rotación a 6 s, pausa al pasar el ratón, detalle expandible,
 * banda solo en el inicio, ausencia de desbordamiento horizontal y consola
 * limpia en las tres medidas que pide la guía de cierre (1366×900, 768×1024,
 * 390×844). Guarda capturas en `.verif/capturas-cierre/`.
 *
 *   node cierre-fase3-navegador.mjs
 *
 * Variables: CDP_URL, BASE_URL, CORREO, PASSWORD.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CORREO = process.env.CORREO || 'antiniosotobeh@gmail.com';
const PASSWORD = process.env.PASSWORD || 'CaceDemo2026!';
const CAPTURAS = process.env.CAPTURAS || 'C:/Users/ricar/Documents/ClasesEspejo/.verif/capturas-cierre';

mkdirSync(CAPTURAS, { recursive: true });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const resultados = [];
const anotar = (caso, esperado, obtenido, ok, nota = '') =>
  resultados.push({ caso, esperado, obtenido: String(obtenido), ok, nota });

// Sesión por API: la aplicación la lee de localStorage al arrancar.
const login = await (
  await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ correo: CORREO, password: PASSWORD }),
  })
).json();
if (!login.access_token) {
  console.error('No se pudo iniciar sesión:', login);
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
  if (d.method === 'Runtime.exceptionThrown') {
    errores.push(d.params.exceptionDetails?.exception?.description?.split('\n')[0] || 'excepcion');
  }
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
    errores.push('console.error: ' + (d.params.args?.[0]?.value ?? ''));
  }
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

const medida = async (ancho, alto) => {
  await enviar('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: ancho < 700 });
};

const ir = async (ruta, espera = 3500) => {
  errores = [];
  await enviar('Page.navigate', { url: `${BASE}${ruta}` });
  await dormir(espera);
};

const captura = async (nombre) => {
  const r = await enviar('Page.captureScreenshot', { format: 'png' });
  if (r?.data) writeFileSync(`${CAPTURAS}/${nombre}.png`, Buffer.from(r.data, 'base64'));
};

// Sesión puesta en el origen de la aplicación.
await medida(1366, 900);
await ir('/login', 1500);
await enviar('Runtime.evaluate', {
  expression: `localStorage.setItem('access_token', ${JSON.stringify(login.access_token)}); localStorage.setItem('usuario', JSON.stringify(${JSON.stringify(login.usuario)}));`,
});

// ---------------------------------------------------------------- escritorio
await ir('/panel');
const estadoBanda = await evaluar(`
  const banda = document.querySelector('.banda');
  const contador = document.querySelector('.banda-contador')?.textContent.trim() ?? null;
  const titulo = document.querySelector('.banda-titulo')?.textContent.trim() ?? null;
  const boton = document.querySelector('.banda-detalle-boton')?.textContent.trim() ?? null;
  return {
    hayBanda: !!banda,
    alto: banda ? Math.round(banda.getBoundingClientRect().height) : 0,
    contador, titulo, boton,
    imagenCargada: document.querySelector('.banda-imagen') ? (document.querySelector('.banda-imagen').complete && document.querySelector('.banda-imagen').naturalWidth > 0) : null,
    alt: document.querySelector('.banda-imagen')?.getAttribute('alt') ?? null,
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
    anchoDocumento: document.documentElement.scrollWidth,
    anchoVentana: window.innerWidth,
    bajoCabecera: banda ? banda.getBoundingClientRect().top >= document.querySelector('.navbar').getBoundingClientRect().bottom - 1 : null,
  };
`);
anotar('banda en el inicio (escritorio)', 'visible', estadoBanda.hayBanda ? `sí, ${estadoBanda.alto} px` : 'no', !!estadoBanda.hayBanda, `contador: ${estadoBanda.contador}`);
anotar('banda: imagen con texto alternativo', 'cargada + alt', `${estadoBanda.imagenCargada} / ${estadoBanda.alt ? 'sí' : 'no'}`, estadoBanda.imagenCargada === true && !!estadoBanda.alt);
anotar('banda: sin desbordamiento horizontal', 'ancho ≤ ventana', `${estadoBanda.anchoDocumento} ≤ ${estadoBanda.anchoVentana}`, !estadoBanda.desborda);
anotar('banda: queda bajo la cabecera', 'sí', String(estadoBanda.bajoCabecera), estadoBanda.bajoCabecera === true);
await captura('01-panel-escritorio-banda');

// Rotación: título a los 0 s y a los 6,6 s.
const tituloA = estadoBanda.titulo;
await dormir(6600);
const tituloB = await evaluar(`return document.querySelector('.banda-titulo')?.textContent.trim() ?? null;`);
anotar('rotación automática a 6 s', 'el título cambia', `"${tituloA}" → "${tituloB}"`, !!tituloA && !!tituloB && tituloA !== tituloB);

// Pausa al pasar el ratón.
const caja = await evaluar(`
  const b = document.querySelector('.banda');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
`);
if (caja) {
  await enviar('Input.dispatchMouseEvent', { type: 'mouseMoved', x: caja.x, y: caja.y });
  const antes = await evaluar(`return document.querySelector('.banda-titulo')?.textContent.trim() ?? null;`);
  await dormir(7000);
  const despues = await evaluar(`return document.querySelector('.banda-titulo')?.textContent.trim() ?? null;`);
  anotar('la rotación se pausa con el ratón encima', 'no cambia', `"${antes}" → "${despues}"`, antes === despues);
  await enviar('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 400 });
  await dormir(500);
}

// Detalle expandible.
const detalle = await evaluar(`
  const boton = document.querySelector('.banda-detalle-boton');
  if (!boton) return null;
  const antes = !!document.querySelector('.banda-detalle');
  boton.click();
  return new Promise((r) => setTimeout(() => {
    const caja = document.querySelector('.banda-detalle');
    r({
      antes,
      despues: !!caja,
      texto: caja?.innerText.trim().slice(0, 90) ?? null,
      etiqueta: document.querySelector('.banda-detalle-boton')?.textContent.trim(),
      aria: document.querySelector('.banda-detalle-boton')?.getAttribute('aria-expanded'),
    });
  }, 350));
`);
anotar('detalle expandible de la banda', 'abre con texto', `abierto: ${detalle?.despues} · "${detalle?.texto}"`, detalle?.despues === true && !!detalle?.texto);
anotar('el botón cambia a «Ver menos» y aria-expanded', 'Ver menos + true', `${detalle?.etiqueta} / ${detalle?.aria}`, detalle?.etiqueta === 'Ver menos' && detalle?.aria === 'true');
await captura('02-panel-escritorio-detalle');
anotar('consola sin errores al abrir el detalle', '0 errores', errores.length, errores.length === 0, errores.slice(0, 2).join(' | '));

// Teclado: los controles de la banda son alcanzables.
const teclado = await evaluar(`
  const foco = [];
  const banda = document.querySelector('.banda');
  if (!banda) return { foco };
  for (const el of banda.querySelectorAll('button, a[href]')) {
    el.focus();
    foco.push({ etiqueta: (el.textContent || '').trim().slice(0, 24), enfocado: document.activeElement === el });
  }
  return { foco, cuantos: banda.querySelectorAll('button, a[href]').length };
`);
anotar('controles de la banda alcanzables con el teclado', 'todos enfocables', `${teclado?.foco?.filter((f) => f.enfocado).length} de ${teclado?.cuantos}`, (teclado?.foco ?? []).every((f) => f.enfocado));

// La banda NO se repite en secciones internas.
for (const [ruta, nombre] of [
  ['/anuncios', 'tablero de anuncios'],
  ['/panel/personalizacion', 'personalización de la CACE'],
  ['/panel/cace/anuncios', 'panel de anuncios'],
  ['/buscar-par', 'tablero buscar par'],
]) {
  await ir(ruta);
  const hay = await evaluar(`return !!document.querySelector('.banda');`);
  anotar(`sin banda en ${nombre} (${ruta})`, 'no aparece', hay ? 'aparece' : 'no aparece', hay === false);
}

// Tablero de anuncios: fichas, detalle y enlaces.
await ir('/anuncios');
const tablero = await evaluar(`
  return {
    principal: document.querySelectorAll('.anuncio-principal').length,
    tarjetas: document.querySelectorAll('.anuncio-tarjeta').length,
    filtros: [...document.querySelectorAll('.anuncios-filtro')].map((b) => b.textContent.trim().replace(/\\s+/g, ' ')),
    verMas: [...document.querySelectorAll('button')].map((b) => b.textContent.trim()).filter((t) => /ver más|ver menos/i.test(t)).slice(0, 3),
    detalle: document.querySelectorAll('.anuncio-principal-texto, .anuncio-tarjeta-texto, .anuncio-detalle').length,
    externos: [...document.querySelectorAll('a[target="_blank"]')].map((a) => ({ href: a.getAttribute('href'), rel: a.getAttribute('rel') })),
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
`);
anotar('tablero: hay ficha principal y tarjetas', '≥1 principal', `principal ${tablero?.principal} · tarjetas ${tablero?.tarjetas}`, (tablero?.principal ?? 0) >= 1, `filtros: ${tablero?.filtros?.length}`);
anotar('tablero: enlaces externos con noopener', 'rel presente', JSON.stringify(tablero?.externos ?? []).slice(0, 80), (tablero?.externos ?? []).every((e) => (e.rel ?? '').includes('noopener')));
anotar('tablero: sin desbordamiento horizontal', 'sí', String(!tablero?.desborda), !tablero?.desborda);
anotar('tablero: consola sin errores', '0', errores.length, errores.length === 0, errores.slice(0, 2).join(' | '));
await captura('03-tablero-anuncios-escritorio');

// Panel de la CACE: lista, filtros y botón de alta.
await ir('/panel/cace/anuncios');
const panel = await evaluar(`
  return {
    url: location.pathname,
    botonNuevo: !!document.querySelector('.panel-anuncios-cabecera button'),
    filtros: [...document.querySelectorAll('.panel-anuncios-filtro')].map((b) => b.textContent.trim().replace(/\\s+/g, ' ')),
    filas: document.querySelectorAll('.anuncio-fila').length,
    acciones: [...document.querySelectorAll('.anuncio-fila button')].map((b) => b.textContent.trim()).slice(0, 8),
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
`);
anotar('panel CACE: botón «Nuevo anuncio» y filtros', 'sí', `${panel?.botonNuevo} · ${panel?.filtros?.length} filtros`, panel?.botonNuevo === true);
anotar('panel CACE: sin desbordamiento horizontal', 'sí', String(!panel?.desborda), !panel?.desborda);
await captura('04-panel-cace-anuncios-escritorio');

// ---------------------------------------------------------------- tableta
await medida(768, 1024);
for (const [ruta, nombre] of [
  ['/panel', 'inicio con banda'],
  ['/anuncios', 'tablero'],
  ['/panel/cace/anuncios', 'panel de la CACE'],
]) {
  await ir(ruta);
  const m = await evaluar(`
    return {
      desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
      anchoDocumento: document.documentElement.scrollWidth,
      anchoVentana: window.innerWidth,
      banda: !!document.querySelector('.banda'),
    };
  `);
  anotar(`tableta 768×1024 · ${nombre}: sin desbordamiento`, 'sí', `${m?.anchoDocumento} ≤ ${m?.anchoVentana}`, !m?.desborda);
  if (ruta === '/panel') await captura('05-panel-tableta');
}

// ---------------------------------------------------------------- móvil
await medida(390, 844);
for (const [ruta, nombre] of [
  ['/panel', 'inicio con banda'],
  ['/anuncios', 'tablero'],
  ['/panel/cace/anuncios', 'panel de la CACE'],
  ['/buscar-par', 'buscar par'],
]) {
  errores = [];
  await ir(ruta);
  const m = await evaluar(`
    const banda = document.querySelector('.banda');
    return {
      desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
      anchoDocumento: document.documentElement.scrollWidth,
      anchoVentana: window.innerWidth,
      banda: !!banda,
      altoBanda: banda ? Math.round(banda.getBoundingClientRect().height) : 0,
      botonesVisibles: [...document.querySelectorAll('button, a.banda-accion')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).length,
    };
  `);
  anotar(`móvil 390×844 · ${nombre}: sin desbordamiento`, 'sí', `${m?.anchoDocumento} ≤ ${m?.anchoVentana}`, !m?.desborda, m?.banda ? `banda ${m.altoBanda} px` : '');
  anotar(`móvil 390×844 · ${nombre}: consola sin errores`, '0', errores.length, errores.length === 0, errores.slice(0, 2).join(' | '));
  if (ruta === '/panel') await captura('06-panel-movil');
  if (ruta === '/anuncios') await captura('07-tablero-movil');
  if (ruta === '/panel/cace/anuncios') await captura('08-panel-cace-movil');
}

// ---------------------------------------------------------------- resumen
const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== EVIDENCIA DE NAVEGADOR (fase 3) ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(52)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
console.log(`Capturas en ${CAPTURAS}`);

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}
process.exit(fallos.length === 0 ? 0 : 1);
