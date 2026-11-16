/**
 * Comprobación de navegador de la fase 7.
 *
 * Recorre, como un docente de la red, lo que cambió:
 *
 *  1. el panel tiene **un solo** botón para pedir clase («Nueva solicitud») y ya no
 *     están «Nueva clase» ni «Solicitar colaboración»;
 *  2. el formulario ofrece la **red de la CACE** entre los destinos;
 *  3. al elegir la red aparece el **buscador de docentes** y hay que elegir uno;
 *  4. sin docente no deja enviar (mensaje a la vista);
 *  5. con docente envía y la solicitud aparece en la bandeja del elegido;
 *  6. «Mi perfil» trae la sección de **materias** (unificadas con el perfil).
 *
 *   node backend/scripts/verificar-fase7-solicitud-unica.mjs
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

const ingreso = async (cuenta) => pedir('POST', '/auth/login', null, cuenta);
const sesionA = await ingreso(CUENTAS.a);
const sesionB = await ingreso(CUENTAS.b);
anotar(
  'las dos cuentas de la red inician sesión',
  `${sesionA.estado} / ${sesionB.estado}`,
  sesionA.estado === 201 && sesionB.estado === 201,
);

// --- La lista de destinos, por API (lo mismo que verá el formulario) --------
const lista = await pedir('GET', '/instituciones?conRed=1', sesionA.json.access_token);
const red = (lista.json ?? []).find((i) => i.tipo === 'COMUNIDAD');
anotar(
  'la red aparece entre los destinos',
  red ? `${red.nombre} (sin país: "${red.pais}")` : 'no aparece',
  Boolean(red) && red.pais === '' && red.codigoPais === '',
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
await enviar('Emulation.setDeviceMetricsOverride', {
  width: 1366,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});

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

await enviar('Page.navigate', { url: `${BASE}/login` });
await dormir(1500);
await enviar('Runtime.evaluate', {
  expression: `localStorage.setItem('access_token', ${JSON.stringify(sesionA.json.access_token)}); localStorage.setItem('usuario', JSON.stringify(${JSON.stringify(sesionA.json.usuario)}));`,
});

// 1. El panel.
errores = [];
await enviar('Page.navigate', { url: `${BASE}/panel` });
await dormir(5000);
const panel = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  const botones = Array.from(document.querySelectorAll('a.btn, button.btn')).map((b) => b.textContent.trim());
  return {
    nuevas: botones.filter((t) => /Nueva solicitud/.test(t)).length,
    nuevaClase: botones.filter((t) => /^Nueva clase$/.test(t)).length,
    solicitar: botones.filter((t) => /Solicitar colaboración/.test(t)).length,
    menu: Array.from(document.querySelectorAll('.sidebar-link')).map((n) => n.textContent.trim()),
    desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
`);
anotar('el panel tiene un solo «Nueva solicitud»', `${panel?.nuevas} botón(es)`, panel?.nuevas === 1);
anotar('ya no está «Nueva clase»', `${panel?.nuevaClase} botón(es)`, panel?.nuevaClase === 0);
anotar('ya no está «Solicitar colaboración»', `${panel?.solicitar} botón(es)`, panel?.solicitar === 0);
anotar(
  'el menú no tiene «Nueva clase» ni «Mis materias»',
  (panel?.menu ?? []).filter((m) => /nueva clase|mis materias/i.test(m)).length +
    ' entradas',
  (panel?.menu ?? []).every((m) => !/nueva clase|mis materias/i.test(m)),
);

// 2. El formulario: destino y buscador de docentes.
const abrirFormulario = async () => {
  const r = await evaluar(`
    const boton = Array.from(document.querySelectorAll('a.btn, button.btn'))
      .find((b) => /Nueva solicitud/.test(b.textContent));
    if (!boton) return { error: 'no hay botón' };
    boton.click();
    return { pulsado: true };
  `);
  await dormir(2500);
  return r;
};
await abrirFormulario();
const formulario = await evaluar(`
  const select = document.querySelector('#s-destino');
  if (!select) return { error: 'no hay selector de destino' };
  const opciones = Array.from(select.options).map((o) => o.textContent.trim());
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return {
    opciones,
    redEnLista: opciones.some((o) => /Comunidad de Apoyo/i.test(o)),
    buscadorVisible: Boolean(document.querySelector('#s-docente-red')),
    texto: texto.slice(0, 200),
  };
`);
anotar(
  'el selector de destino trae la red',
  (formulario?.opciones ?? []).find((o) => /Comunidad/i.test(o)) ?? 'no aparece',
  formulario?.redEnLista === true,
);
anotar(
  'el buscador de docentes está oculto hasta elegir la red',
  formulario?.buscadorVisible ? 'visible' : 'oculto',
  formulario?.buscadorVisible === false,
);

// 3. Elegir la red → aparece el buscador y se puede elegir al docente.
const elegirRed = await evaluar(`
  const select = document.querySelector('#s-destino');
  const indice = Array.from(select.options).findIndex((o) => /Comunidad/i.test(o.textContent));
  if (indice < 0) return { error: 'sin opción de red' };
  // Con [ngValue] el valor del DOM no es el número: se elige por índice.
  select.selectedIndex = indice;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return { indice };
`);
await dormir(2500);
const conRed = await evaluar(`
  const buscador = document.querySelector('#s-docente-red');
  const botones = Array.from(document.querySelectorAll('.resultados-docente button')).map((b) => b.textContent.trim());
  return { hayBuscador: Boolean(buscador), docentes: botones };
`);
anotar('al elegir la red aparece el buscador de docentes', conRed?.hayBuscador ? 'sí' : 'no', conRed?.hayBuscador === true);
anotar(
  'el buscador lista docentes de la red',
  (conRed?.docentes ?? []).join(' | ').slice(0, 60) || 'ninguno',
  (conRed?.docentes ?? []).length >= 1,
);

// 4. Enviar sin docente: avisa y no envía.
const llenar = async () => {
  await evaluar(`
    const set = (sel, valor) => {
      const el = document.querySelector(sel);
      if (!el) return;
      el.value = valor;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const origen = document.querySelector('#s-asignacion-origen, form select');
    if (origen && origen.options.length > 1) {
      origen.value = origen.options[1].value;
      origen.dispatchEvent(new Event('change', { bubbles: true }));
    }
    set('#s-titulo', 'Historia comparada');
    set('#s-objetivo', 'Comparar dos procesos históricos con las mismas fuentes.');
    const fecha = new Date(); fecha.setDate(fecha.getDate() + 20);
    set('#s-fecha', fecha.toISOString().slice(0, 10));
    return true;
  `);
  await dormir(800);
};
await llenar();
const sinDocente = await evaluar(`
  const boton = Array.from(document.querySelectorAll('form button[type=submit]')).pop();
  if (!boton) return { error: 'sin botón de guardar' };
  boton.click();
  return { pulsado: true };
`);
await dormir(1500);
const avisoSinDocente = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return { avisa: /la red no asigna a nadie/i.test(texto), sigueAbierto: Boolean(document.querySelector('#s-destino')) };
`);
anotar(
  'sin docente avisa y no cierra el formulario',
  avisoSinDocente?.avisa ? 'avisa' : 'no avisa',
  avisoSinDocente?.avisa === true && avisoSinDocente?.sigueAbierto === true,
);

// 5. Elegir docente y enviar.
const elegirDocente = await evaluar(`
  const boton = Array.from(document.querySelectorAll('.resultados-docente button'))
    .find((b) => !/Ana/.test(b.textContent));
  if (!boton) return { error: 'no hay docente para elegir' };
  boton.click();
  return { nombre: boton.textContent.trim() };
`);
await dormir(600);
const enviarConDocente = await evaluar(`
  const boton = Array.from(document.querySelectorAll('form button[type=submit]')).pop();
  if (!boton) return { error: 'sin botón de guardar' };
  boton.click();
  return { pulsado: true };
`);
await dormir(3000);
const trasEnviar = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return { cerrado: !document.querySelector('#s-destino'), texto: texto.slice(0, 160) };
`);
anotar('con docente el formulario se cierra', trasEnviar?.cerrado ? 'sí' : 'no', trasEnviar?.cerrado === true);

// La bandeja del docente elegido, por API.
const bandeja = await pedir('GET', '/solicitudes-colaboracion', sesionB.json.access_token);
const recibidas = bandeja.json?.recibidas ?? [];
anotar(
  'la solicitud llega a la bandeja del docente elegido',
  `${bandeja.estado} · ${recibidas.length} recibida(s)`,
  bandeja.estado === 200 && recibidas.some((s) => s.titulo === 'Historia comparada'),
);

// 6. Materias dentro del perfil.
errores = [];
await enviar('Page.navigate', { url: `${BASE}/panel` });
await dormir(4500);
const perfil = await evaluar(`
  const disparar = () => {
    const boton = Array.from(document.querySelectorAll('button, a'))
      .find((b) => /Mi perfil/.test(b.textContent || '') || /Mi perfil/.test(b.getAttribute('title') || ''));
    if (boton) { boton.click(); return true; }
    return false;
  };
  return { abierto: disparar() };
`);
await dormir(2500);
const materiasEnPerfil = await evaluar(`
  const texto = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return {
    tituloMaterias: /Tus materias/.test(texto),
    catalogo: /catálogo/i.test(texto),
    perfil: /Mi perfil/.test(texto),
    sinErrores: true,
  };
`);
anotar('«Mi perfil» abre con la sección de materias', materiasEnPerfil?.tituloMaterias ? 'sí' : 'no', materiasEnPerfil?.tituloMaterias === true);
anotar('la sección de materias trae el catálogo', materiasEnPerfil?.catalogo ? 'sí' : 'no', materiasEnPerfil?.catalogo === true);
anotar('sin errores de consola', `${errores.length} errores`, errores.length === 0, errores[0] ?? '');

try {
  await fetch(`${CDP}/json/close/${pestaña.id}`, { method: 'PUT' });
} catch {}
try {
  ws.close();
} catch {}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== FASE 7 · UN SOLO FORMULARIO Y MATERIAS EN EL PERFIL ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(52)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
process.exit(fallos.length === 0 ? 0 : 1);
