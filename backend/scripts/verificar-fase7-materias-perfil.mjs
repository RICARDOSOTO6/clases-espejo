/**
 * Comprobación de navegador: las materias del perfil son **solo** de la red.
 *
 * - un docente **de la red** abre «Mi perfil» y ve la sección «Materias»;
 * - un docente **con institución** abre «Mi perfil» y **no** la ve;
 * - la sección no saca tarjetas ni títulos grandes: se ve como una parte más del
 *   perfil (se comprueba que no hay `.card` dentro de la sección y que el título es
 *   un `h3`).
 *
 *   node backend/scripts/verificar-fase7-materias-perfil.mjs
 */
const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = process.env.BASE_URL || 'http://localhost:3001';
const CUENTAS = {
  red: { correo: 'f7.a@prueba.mx', password: 'PracticaSegura12' },
  institucion: { correo: 'f7.inst@prueba.mx', password: 'PracticaSegura12' },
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

const abrirPerfil = async (sesion) => {
  await enviar('Page.navigate', { url: `${BASE}/login` });
  await dormir(1200);
  await enviar('Runtime.evaluate', {
    expression: `localStorage.setItem('access_token', ${JSON.stringify(sesion.access_token)}); localStorage.setItem('usuario', JSON.stringify(${JSON.stringify(sesion.usuario)}));`,
  });
  errores = [];
  await enviar('Page.navigate', { url: `${BASE}/panel` });
  await dormir(5000);
  await evaluar(`
    const boton = Array.from(document.querySelectorAll('button, a'))
      .find((b) => /Mi perfil/.test(b.textContent || '') || /Mi perfil/.test(b.getAttribute('title') || ''));
    if (boton) boton.click();
    return true;
  `);
  await dormir(2500);
  return evaluar(`
    const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
    const seccion = document.querySelector('.materias');
    return {
      haySeccion: Boolean(seccion),
      titulo: seccion ? (seccion.querySelector('h3')?.textContent ?? '').trim() : '',
      tarjetas: seccion ? seccion.querySelectorAll('.card').length : 0,
      h2: seccion ? seccion.querySelectorAll('h2').length : 0,
      desplegables: seccion ? seccion.querySelectorAll('details').length : 0,
      desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
      texto,
    };
  `);
};

// --- Docente de la red: sí la ve ---
const sesionRed = await pedir('POST', '/auth/login', null, CUENTAS.red);
anotar('la cuenta de la red inicia sesión', `${sesionRed.estado}`, sesionRed.estado === 201);
const perfilRed = await abrirPerfil(sesionRed.json);
anotar('el docente de la red ve la sección de materias', perfilRed?.haySeccion ? 'sí' : 'no', perfilRed?.haySeccion === true);
anotar('el título es un h3 (no un h2 de tarjeta)', `"${perfilRed?.titulo}"`, perfilRed?.titulo === 'Materias');
anotar('no mete tarjetas dentro del perfil', `${perfilRed?.tarjetas} tarjetas`, perfilRed?.tarjetas === 0);
anotar('sin títulos h2 dentro de la sección', `${perfilRed?.h2}`, perfilRed?.h2 === 0);
anotar('lo secundario va plegado', `${perfilRed?.desplegables} desplegables`, (perfilRed?.desplegables ?? 0) >= 2);
anotar('sin desbordamiento a 1366×900', perfilRed?.desborda ? 'desborda' : 'no', perfilRed?.desborda === false);
anotar('sin errores de consola (red)', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

// --- Docente con institución: no la ve ---
const sesionInst = await pedir('POST', '/auth/login', null, CUENTAS.institucion);
if (sesionInst.estado === 201) {
  const perfilInst = await abrirPerfil(sesionInst.json);
  anotar('la cuenta con institución abre el perfil', perfilInst?.texto?.includes('Mi perfil') ? 'sí' : 'no', perfilInst?.texto?.includes('Mi perfil') === true);
  anotar('y NO ve la sección de materias', perfilInst?.haySeccion ? 'la ve' : 'no la ve', perfilInst?.haySeccion === false);
  anotar('sin errores de consola (institución)', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');
} else {
  anotar('la cuenta con institución inicia sesión', `no se pudo (${sesionInst.estado})`, false, 'cuenta de demostración no disponible en esta base');
}

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== FASE 7 · MATERIAS EN EL PERFIL (SOLO LA RED) ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(48)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
