# Fase 0 · Ruta del docente solitario

**Estado:** alcance cerrado para inicio de desarrollo  
**Fecha:** 2026-11-10  
**Objetivo:** permitir que un docente sin institución use la plataforma, cree una clase y se empareje con otro docente mediante una URL privada, sin intervención de la CACE.

## 1. Principio de diseño

La institución deja de ser un requisito para acceder a la plataforma. Durante esta fase se mantiene una **institución técnica temporal** detrás del docente solitario para reutilizar el flujo actual de clases, listas y certificados, pero el docente no la ve ni la administra.

La ruta institucional existente no se modifica.

## 2. Rutas de acceso

### Ruta institucional

Se conserva el flujo actual:

- agente/administrador;
- docentes;
- institución;
- aprobación de la CACE;
- clases y certificados institucionales.

### Ruta docente solitario

Nueva ruta directa:

- registro propio;
- confirmación de correo;
- perfil mínimo;
- sin agente;
- sin institución visible;
- sin aprobación previa de la CACE;
- acceso al panel de docente.

## 3. Perfil del docente solitario

Datos mínimos:

- nombre y apellidos;
- correo;
- país;
- materia o área;
- presentación breve;
- contraseña.

El sistema crea internamente:

- una institución temporal e invisible;
- el vínculo del docente con esa institución;
- el logo de la CACE en esa institución técnica;
- el rol `DOCENTE`, sin `AGENTE`.

La institución temporal:

- no aparece en el directorio público;
- no aparece como destino de clases normales;
- no se puede administrar desde el panel de agente;
- no requiere logo propio;
- usa el logo de la CACE;
- queda marcada para auditoría interna.

## 4. Clase y emparejamiento

### Creación

El docente solitario crea un borrador de clase con:

- título;
- materia o tema;
- objetivo;
- país;
- fechas;
- número de sesiones;
- fechas y horarios de cada sesión;
- requisitos o preferencias.

### Invitación por URL

Al publicar el borrador, la plataforma genera una URL privada.

- La URL contiene un token único.
- Es de un solo uso.
- Tiene caducidad.
- Puede revocarse.
- No aparece en listados públicos.
- No permite buscar ni descubrir otras clases.

### Unión del segundo docente

El segundo docente:

1. abre la URL;
2. inicia sesión o se registra;
3. confirma su correo si es nuevo;
4. acepta la invitación;
5. queda vinculado a la misma clase.

La clase se crea cuando ambos docentes están vinculados.

### Límites de esta fase

- Exactamente dos docentes por clase.
- Se permiten varias sesiones.
- No se permite un tercer docente todavía.
- No se permite iniciar la clase con un solo docente.
- No hay estudiantes con cuenta.

La estructura se diseñará para admitir más docentes después, pero la interfaz de esta fase solo permitirá dos.

## 5. Certificados

Los certificados son para los **alumnos**.

Cada docente carga su lista de alumnos y el sistema emite los certificados al cerrar la clase.

Reglas:

- el emisor es la CACE;
- si un docente no tiene institución, en el espacio institucional se usa el logo de la CACE;
- no se inventa una institución;
- el certificado puede identificar al docente como «Docente independiente»;
- la CACE conserva la información de la clase y del docente;
- no se emiten certificados hasta que la clase esté cerrada;
- la CACE puede auditar, suspender o anular certificados.

Para evitar duplicar el logo cuando ambos docentes son solitarios, se usará un solo sello de la CACE como aval institucional y los nombres de ambos docentes en el certificado. La implementación exacta del diseño se validará antes de emitir el primer certificado real.

## 6. Interacción

El docente solitario puede hacer lo mismo que un docente institucional en la clase:

- crear y editar el borrador mientras no esté publicada;
- invitar por URL;
- aceptar la invitación;
- gestionar sesiones;
- subir materiales y evidencias;
- coordinar la planificación;
- cargar la lista de alumnos;
- cerrar la clase;
- descargar certificados.

No tiene acceso a:

- administración de instituciones;
- gestión de agentes;
- reportes institucionales;
- catálogo de instituciones;
- funciones de la CACE;
- anuncios.

## 7. Permisos y seguridad

- El registro exige confirmación de correo.
- El docente solitario solo puede ver sus clases y las clases a las que fue invitado.
- La URL de invitación no puede reutilizarse.
- La URL caduca y puede revocarse.
- El docente no puede invitar a un tercer docente en esta fase.
- La CACE puede ver y suspender cuentas o clases.
- No se eliminan cuentas con historial: se desactivan o archivan.
- No se exponen correos ni datos personales en las URLs.

## 8. Fuera de alcance

No se implementará en esta fase:

- tablón de anuncios;
- publicación pública de clases;
- búsqueda de pares en un directorio;
- más de dos docentes por clase;
- cuentas de estudiantes;
- eliminación del rol de agente;
- conversión completa de instituciones en opcionales;
- cuentas de mantenimiento;
- verificación de identidad avanzada.

## 9. Criterios de aceptación

La fase 1 se considera terminada cuando se cumplan estos casos:

1. Un docente sin institución puede registrarse sin intervención de la CACE.
2. Puede confirmar su correo e iniciar sesión con rol `DOCENTE`.
3. No ve funciones de agente ni de administración institucional.
4. Puede crear una clase con varias sesiones.
5. Puede compartir una URL privada.
6. Un segundo docente puede registrarse o entrar con esa URL y aceptar.
7. La clase queda con exactamente dos docentes.
8. Ambos pueden cargar su lista de alumnos.
9. Al cerrar la clase se emiten certificados para alumnos.
10. El certificado usa el logo de la CACE para el docente sin institución.
11. La institución temporal no aparece en el directorio.
12. La ruta institucional existente sigue funcionando.
13. La URL no se puede reutilizar ni usar después de vencer.
14. Hay pruebas automatizadas y una prueba manual completa con dos cuentas.

## 10. Decisiones tomadas

- Dos rutas de acceso: institucional y docente solitario.
- La ruta institucional no se modifica.
- El docente solitario no pasa por agente.
- La CACE no crea cuentas ni empareja docentes.
- El emparejamiento es por URL privada, no por catálogo público.
- La clase tiene mínimo dos docentes.
- En esta fase hay exactamente dos docentes.
- Se permiten varias sesiones.
- No hay cuentas de estudiantes.
- Los certificados son para alumnos.
- El logo de la CACE sustituye al logo institucional cuando no hay institución.
- No hay anuncios en esta fase.
- La institución técnica es invisible y se usa solo para compatibilidad.

## 11. Supuestos y riesgos

- La CACE acepta que el certificado diga «Docente independiente» o use el sello CACE.
- El correo de confirmación funciona de forma fiable.
- El docente objetivo puede completar el registro con ayuda mínima.
- La clase puede reutilizar el flujo actual de sesiones y listas.
- La institución temporal debe quedar correctamente oculta en todos los listados.
- La migración de datos debe probarse con respaldo previo.
- Si se necesita más de dos docentes o publicación pública antes de cerrar la fase, el alcance cambia.

## 12. Plan de trabajo

| Semana | Trabajo |
|---|---|
| 1 | Modelo de datos, institución temporal y migración |
| 2 | Registro, confirmación y perfil del docente |
| 3 | Clase, sesiones y URL privada |
| 4 | Unión del segundo docente y flujo completo |
| 5 | Listas, cierre y certificados con CACE |
| 6 | Seguridad, pruebas completas y estabilización |

La fase se entrega cuando pasan los criterios de aceptación, no cuando se termina el calendario.

## 13. Siguiente fase

Después de validar esta ruta:

- publicación de clases para buscar pares;
- tablón de anuncios;
- más de dos docentes;
- instituciones opcionales y agente como administrador no obligatorio.
