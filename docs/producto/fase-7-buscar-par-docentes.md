# Fase 7 · Buscar par como directorio de docentes

**Estado:** implementado y verificado el 17 de noviembre de 2026  
**Depende de:** fase 6 (red, directorio y solicitudes dirigidas)

## Qué cambió

`/buscar-par` deja de ser un tablero para publicar clases y pasa a ser un
**directorio de docentes**.

La pantalla ahora:

- muestra a los docentes activos en tarjetas;
- deja buscar por nombre, materia o institución;
- muestra la afinidad como sugerencia, no como filtro;
- permite elegir a una persona y abrir una **solicitud dirigida**;
- abre el formulario de **Nueva solicitud en un modal**, con el docente
  precargado;
- usa el mismo servicio y las mismas reglas de solicitudes directas;
- toma los colores del tema de la CACE (`--accent`, `--accent-soft`, `--accent-texto`), así que el cambio de personalización también cambia las tarjetas;
- no publica correos ni teléfonos.

## Lo que se retiró de la experiencia

- El botón **Publicar una clase**.
- La entrada **Mis publicaciones**.
- El formulario de publicación desde Buscar par.
- Las tarjetas de clases publicadas en esa pantalla.

Las rutas antiguas se conservan como redirección:

```text
/buscar-par/nueva  → /buscar-par
/buscar-par/mias   → /buscar-par
```

El backend de convocatorias y los datos históricos no se borraron. Las clases
antiguas siguen teniendo su detalle por URL, pero ya no hay una vía nueva para
publicarlas desde Buscar par.

## Flujo de la tarjeta

```text
Buscar par
  → tarjeta de docente
  → Solicitar colaboración
  → modal Nueva solicitud con el destino ya elegido
  → enviar solicitud
  → /solicitudes?enviada=1
```

La tarjeta no crea nada por sí sola: abre el modal **Nueva solicitud** y deja el
destinatario precargado. El envío usa el flujo de solicitudes directas existente,
no el formulario institucional antiguo.

## Implementación

| Pieza | Cambio |
|---|---|
| `DirectorioDocentesComponent` | Tarjetas, filtros, paginación y modal de alta. |
| `DirectorioService` | Se reutiliza el endpoint existente `/docentes/directorio`. |
| `ModalComponent` | Formulario de Nueva solicitud estilizado y accesible. |
| `app.routes.ts` | `/solicitudes/nueva` queda como redirección; el alta vive en el modal. |
| `SolicitudesColaboracionService` | Mismo servicio y mismas reglas para crear la solicitud. |
| `Modal` | La materia se elige entre las del docente; si solo hay una, se precarga. El nivel educativo ya no se pregunta. |
| `/solicitudes` | Recibe `enviada=1` y muestra el aviso de éxito. |

## Verificación

| Qué | Resultado |
|---|---|
| Frontend: `tsc`, `ngc`, lint y build | limpios |
| Frontend: pruebas | **61 pruebas**, 15 archivos |
| Backend: lint y build | limpios |
| Backend: suite completa | **283 pruebas**, 40 archivos |
| Directorio API | Responde con docentes activos y sin datos de contacto |
| Rutas antiguas | Redirigen a `/buscar-par` |

No se modificó el modelo de datos ni se borraron clases históricas.

## Limitaciones

- No hay todavía una pantalla de perfil público ampliada; la tarjeta muestra
  nombre, pertenencia, materias y afinidad.
- Las publicaciones históricas conservan su detalle, pero no se ofrece el flujo
  de publicación desde Buscar par.
- El mercado de propuestas sigue fuera de esta fase.
