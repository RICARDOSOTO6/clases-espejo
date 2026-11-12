/**
 * Evidencia de cierre · fase 1 (docente sin institución), de punta a punta.
 *
 * Corre **contra una base desechable** (`clasesconjuntas_f1_test`) en el puerto
 * 3003, no contra la base de demostración: crear una clase con lista, cierre y
 * certificado deja datos que no se pueden borrar sin tocar clases.
 *
 * Recorre: alta pública del docente → clase publicada con enlace privado → otra
 * cuenta acepta el enlace → lista de alumnos desde el **Excel de plantilla** →
 * cierre de la clase → emisión del certificado → descarga del PDF y
 * verificación pública del folio.
 *
 *   F1_DATABASE_URL="postgresql://..." node backend/scripts/verificar-cierre-fase1.mjs
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire('C:/Users/ricar/Documents/ClasesEspejo/backend/');
const { PrismaClient } = require('./dist/generated/prisma/client');

const BASE = process.env.BASE_URL || 'http://localhost:3003';
const PLANTILLA = process.env.PLANTILLA || 'C:/Users/ricar/Documents/ClasesEspejo/backend/plantillas/plantilla-lista-alumnos.xlsx';

process.env.DATABASE_URL = process.env.F1_DATABASE_URL || process.env.DATABASE_URL;
const prisma = new PrismaClient();

const resultados = [];
const anotar = (caso, esperado, obtenido, ok, nota = '') =>
  resultados.push({ caso, esperado, obtenido: String(obtenido), ok, nota });

const pedir = async (metodo, ruta, token, cuerpo, binario = false) => {
  const cabeceras = {};
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  let payload;
  if (cuerpo instanceof FormData) payload = cuerpo;
  else if (cuerpo !== undefined) {
    cabeceras['Content-Type'] = 'application/json';
    payload = JSON.stringify(cuerpo);
  }
  const r = await fetch(`${BASE}${ruta}`, { method: metodo, headers: cabeceras, body: payload });
  if (binario) {
    const buffer = Buffer.from(await r.arrayBuffer());
    return { estado: r.status, buffer, tipo: r.headers.get('content-type') };
  }
  const texto = await r.text();
  let json = null;
  try {
    json = JSON.parse(texto);
  } catch {}
  return { estado: r.status, json, texto };
};

const clave = 'ClaseEspejo2026!Doc';
const docentes = [
  { correo: 'docente.a@f1.prueba', nombres: 'Ana', apellidoPaterno: 'Ríos', apellidoMaterno: 'Luna' },
  { correo: 'docente.b@f1.prueba', nombres: 'Bruno', apellidoPaterno: 'Sáez', apellidoMaterno: 'Paz' },
];

// ---------------------------------------------------------------- alta pública
for (const docente of docentes) {
  const alta = await pedir('POST', '/auth/registro-docente-solitario', null, {
    ...docente,
    correo: docente.correo,
    pais: 'México',
    codigoPais: 'MX',
    materiaPrincipal: 'Historia',
    gradoAcademico: 'Maestría',
    especialidad: 'Historia del arte',
    presentacion: '',
    password: clave,
    aceptaAviso: true,
  });
  anotar("alta pública de " + docente.correo, "201 (o 409 si ya existía)", alta.estado, alta.estado === 201 || alta.estado === 409, alta.json?.mensaje?.slice(0, 60) ?? "");
}

// El enlace de confirmación va al buzón; aquí se marca el correo como
// confirmado para poder seguir (en la evidencia de correo del acta consta el
// envío real y la recepción pendiente de confirmar por la persona).
const confirmados = await prisma.usuario.updateMany({
  where: { correo: { in: docentes.map((d) => d.correo) } },
  data: { correoVerificado: true },
});
anotar('correo marcado como confirmado (atajo documentado)', '2', confirmados.count, confirmados.count === 2);

const sesiones = {};
for (const docente of docentes) {
  const r = await pedir('POST', '/auth/login', null, { correo: docente.correo, password: clave });
  sesiones[docente.correo] = r.json?.access_token;
  anotar(`login de ${docente.correo}`, '201', r.estado, r.estado === 201, r.json?.usuario?.rol ?? '');
}

const [correoA, correoB] = docentes.map((d) => d.correo);
const tokenA = sesiones[correoA];
const tokenB = sesiones[correoB];

// ---------------------------------------------------------------- clase solitaria
const hoy = new Date();
const dia = (n) => new Date(hoy.getTime() + n * 86400_000).toISOString().slice(0, 10);
const clase = await pedir('POST', '/docente-solitario/clases', tokenA, {
  titulo: 'Taller de muralismo y arte colonial',
  materia: 'Historia',
  objetivo: 'Comparar el muralismo mexicano con el arte colonial colombiano en tres obras y una puesta en común.',
  pais: 'México',
  nivelEducativo: 'Secundaria',
  fechaInicio: dia(15),
  fechaFin: dia(29),
  alumnosAproximados: 25,
  requisitos: 'Proyector',
  zonaHoraria: 'America/Mexico_City',
  sesiones: [
    { titulo: 'Sesión única', fechaHora: new Date(hoy.getTime() + 16 * 86400_000).toISOString(), duracionMinutos: 60 },
  ],
});
anotar('crear la clase solitaria', '201', clase.estado, clase.estado === 201, `id ${clase.json?.id}`);

const publicada = await pedir('POST', `/docente-solitario/clases/${clase.json?.id}/publicar`, tokenA);
const enlace = publicada.json?.url ?? publicada.json?.enlace ?? null;
const token = enlace ? String(enlace).split('/unirse/')[1] : null;
anotar('publicar y obtener el enlace privado', '201 + enlace', `${publicada.estado} · ${enlace ? 'enlace sí' : 'sin enlace'}`, publicada.estado === 201 && !!token);

const vistaB = await pedir('GET', `/invitaciones-clase/${token}`, tokenB);
anotar('la otra cuenta abre el enlace privado', '200', vistaB.estado, vistaB.estado === 200, vistaB.json?.titulo ?? '');

const aceptada = await pedir('POST', `/invitaciones-clase/${token}/aceptar`, tokenB, {});
const proyectoId = aceptada.json?.proyectoId ?? aceptada.json?.proyecto?.id ?? null;
anotar('la otra cuenta acepta y se crea la clase con dos', '201 + proyecto', `${aceptada.estado} · proyecto ${proyectoId}`, aceptada.estado === 201 && !!proyectoId);

const deNuevo = await pedir('GET', `/invitaciones-clase/${token}`, tokenB);
anotar('el enlace ya usado no se puede reutilizar', '400/404/409/410', deNuevo.estado, [400, 404, 409, 410].includes(deNuevo.estado));

// ---------------------------------------------------------------- lista desde Excel
// La plantilla viene **vacía** a propósito (su hoja «Alumnos» solo trae la
// cabecera): se comprueba que se rechaza con un mensaje claro y luego se sube
// una lista real escrita sobre esa misma plantilla.
const crudo = readFileSync(PLANTILLA);
const vacia = new FormData();
vacia.append('archivo', new Blob([crudo], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'plantilla-lista-alumnos.xlsx');
const rechazoVacia = await pedir('POST', `/proyectos/${proyectoId}/listas-alumnos/previsualizar`, tokenA, vacia);
anotar('la plantilla vacía se rechaza con un mensaje claro', '400', rechazoVacia.estado, rechazoVacia.estado === 400, rechazoVacia.json?.message?.slice(0, 60) ?? '');

const ExcelJS = require('exceljs');
const libro = new ExcelJS.Workbook();
await libro.xlsx.load(readFileSync(PLANTILLA));
const hoja = libro.getWorksheet('Alumnos') ?? libro.worksheets[0];
const alumnos = [
  ['Ana Lucía Ramírez Pech', '2023-0145', 'ana.ramirez@f1.prueba'],
  ['José Manuel Uc Dzul', '2023-0188', 'jose.uc@f1.prueba'],
  ['María Fernanda Canul Ek', '', 'maria.canul@f1.prueba'],
];
alumnos.forEach((fila, i) => {
  // Celda a celda: asignar el array de la fila desplaza las columnas y la
  // columna de los nombres queda vacía (el servidor lo rechaza, con razón).
  fila.forEach((valor, columna) => {
    hoja.getCell(i + 2, columna + 1).value = valor;
  });
});
const rellena = await libro.xlsx.writeBuffer();

const archivo = Buffer.from(rellena);
const datos = new FormData();
datos.append('archivo', new Blob([archivo], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'lista-alumnos-cierre.xlsx');
const previo = await pedir('POST', `/proyectos/${proyectoId}/listas-alumnos/previsualizar`, tokenA, datos);
const filas = Array.isArray(previo.json?.filas) ? previo.json.filas : null;
anotar(
  'previsualizar la lista con la plantilla .xlsx rellenada',
  '200/201 + filas',
  `${previo.estado} · ${filas ? filas.length : '?'} filas`,
  [200, 201].includes(previo.estado) && (filas?.length ?? 0) > 0,
  filas?.[0]?.nombre ?? '',
);

if (filas && filas.length > 0) {
  const guardada = await pedir('PUT', `/proyectos/${proyectoId}/listas-alumnos`, tokenA, {
    origen: 'EXCEL',
    declaraConsentimiento: true,
    alumnos: filas.map((f) => ({
      nombre: f.nombre,
      matricula: f.matricula ?? '',
      correo: f.correo ?? '',
    })),
  });
  anotar(
    'guardar la lista',
    '200/201',
    guardada.estado,
    [200, 201].includes(guardada.estado),
    JSON.stringify(guardada.json)?.slice(0, 70),
  );
}

// ---------------------------------------------------------------- evaluación final
const sesionesClase = await pedir('GET', `/proyectos/${proyectoId}/sesiones`, tokenA);
const sesionesLista = Array.isArray(sesionesClase.json) ? sesionesClase.json : (sesionesClase.json?.sesiones ?? []);
const sesionId = sesionesLista[0]?.id ?? null;
anotar('la clase tiene sus sesiones', '≥1', `${sesionesLista.length} sesiones`, sesionesLista.length > 0);

const reporte = await pedir('PUT', `/proyectos/${proyectoId}/sesiones/${sesionId}/reporte`, tokenA, {
  desarrolloClase: 'Se compararon las tres obras y cada equipo expuso su conclusión.',
  totalAsistentes: 24,
  incidencias: 'Sin incidencias.',
  acuerdosSiguienteSesion: 'Queda pendiente el mural colectivo, que se hace en la clase de cada institución.',
});
anotar('guardar el reporte de la sesión', '200/201', reporte.estado, [200, 201].includes(reporte.estado));

const reportes = await pedir('GET', `/proyectos/${proyectoId}/reportes-clase`, tokenA);
const listaReportes = Array.isArray(reportes.json) ? reportes.json : (reportes.json?.reportes ?? []);
const reporteId = listaReportes[0]?.id ?? null;
anotar('el reporte queda pendiente de confirmar', '≥1', `${listaReportes.length} reportes`, !!reporteId);

if (reporteId) {
  const confirmadoB = await pedir('POST', `/proyectos/${proyectoId}/reportes-clase/${reporteId}/confirmar`, tokenB, {
    observaciones: 'Conforme con el reporte de la sesión.',
  });
  anotar('la otra docente confirma el reporte', '200/201', confirmadoB.estado, [200, 201].includes(confirmadoB.estado));

  // El cierre pide el reporte confirmado **por los docentes** (los dos).
  const confirmadoA = await pedir('POST', `/proyectos/${proyectoId}/reportes-clase/${reporteId}/confirmar`, tokenA, {
    observaciones: 'Conforme con lo que reportó la sesión.',
  });
  anotar('el creador confirma el reporte', '200/201', confirmadoA.estado, [200, 201].includes(confirmadoA.estado), JSON.stringify(confirmadoA.json)?.slice(0, 60));
}

const evaluacion = await pedir('POST', `/proyectos/${proyectoId}/evaluaciones`, tokenA, {
  instrumento: 'Rúbrica de la puesta en común',
  resultado: 'Satisfactorio',
  observaciones: 'Los alumnos compararon las tres obras y expusieron sus conclusiones.',
});
anotar('registrar la evaluación final', '201', evaluacion.estado, evaluacion.estado === 201, JSON.stringify(evaluacion.json)?.slice(0, 70));

// ---------------------------------------------------------------- cierre
const cierre = await pedir('POST', `/proyectos/${proyectoId}/cerrar`, tokenA, {});
anotar('cerrar la clase', '200/201', cierre.estado, [200, 201].includes(cierre.estado), JSON.stringify(cierre.json)?.slice(0, 90));

// ---------------------------------------------------------------- certificados
const emision = await pedir('POST', `/proyectos/${proyectoId}/certificados/emitir`, tokenA, {});
const emitidos = emision.json?.certificados ?? emision.json?.creados ?? null;
anotar('emitir los certificados', '200/201', emision.estado, [200, 201].includes(emision.estado), JSON.stringify(emision.json)?.slice(0, 90));

const certificados = await pedir('GET', `/proyectos/${proyectoId}/certificados`, tokenA);
const lista = Array.isArray(certificados.json) ? certificados.json : (certificados.json?.certificados ?? []);
const primero = lista[0] ?? null;
anotar('los certificados aparecen con su folio', '≥1', `${lista.length} certificados`, !!primero, primero?.folio ?? '');

if (primero?.id) {
  const pdf = await pedir('GET', `/proyectos/${proyectoId}/certificados/${primero.id}/pdf`, tokenA, undefined, true);
  const esPdf = pdf.buffer?.subarray(0, 5).toString('latin1') === '%PDF-';
  anotar('descargar el PDF del certificado', 'application/pdf + %PDF', `${pdf.estado} · ${pdf.tipo} · ${esPdf ? 'firma %PDF sí' : 'sin firma'}`, pdf.estado === 200 && esPdf, `${pdf.buffer?.length ?? 0} bytes`);
}

if (primero?.folio) {
  const verificacion = await pedir('GET', `/verificar/${primero.folio}`, null);
  const estadoVerificacion = verificacion.json?.estado ?? null;
  anotar(
    'el folio se verifica sin sesión',
    '200 + VALIDO',
    `${verificacion.estado} · ${estadoVerificacion}`,
    verificacion.estado === 200 && estadoVerificacion === 'VALIDO',
    verificacion.json?.certificado?.alumno ?? '',
  );
}

const fallos = resultados.filter((r) => !r.ok);
console.log('\n=== EVIDENCIA DE CIERRE · FASE 1 (docente sin institución) ===');
for (const r of resultados) {
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} | ${r.caso.padEnd(52)} | ${r.obtenido}${r.nota ? ' | ' + r.nota : ''}`);
}
console.log(`\n${resultados.length} comprobaciones · ${fallos.length} fallos`);
await prisma.$disconnect();
process.exit(fallos.length === 0 ? 0 : 1);
