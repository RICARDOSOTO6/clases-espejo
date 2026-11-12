# Clases Conjuntas

Plataforma web para crear y gestionar **clases espejo** entre instituciones educativas,
con la **CACE** como autoridad que aprueba instituciones y respalda los certificados.

| Quiero… | Empieza por |
|---|---|
| **Encontrar un documento** (notas, planes, informes, servidor) | [`docs/INDICE.md`](docs/INDICE.md) ← el índice |
| Trabajar en el código | [`AGENTS.md`](AGENTS.md) y [`docs/guias/trabajo-en-el-codigo.md`](docs/guias/trabajo-en-el-codigo.md) |
| Instalar o mantener el servidor | [`docs/servidor/README.md`](docs/servidor/README.md) |
| Escribir un informe | [`docs/informes/`](docs/informes/) |
| Saber qué se planeó y qué falta | [`docs/producto/plan-de-fases-pendientes.md`](docs/producto/plan-de-fases-pendientes.md) |
| Ver qué incluye el paquete de entrega | [`ENTREGA.md`](ENTREGA.md) |

## El proyecto en cuatro líneas

- **Backend**: NestJS 11 + Prisma 6 + PostgreSQL (base `ClasesconjuntasBD`).
- **Frontend**: Angular 21 **zoneless** (solo señales), servido **compilado** desde
  `backend/public`. Una sola URL: `:3000`, no hay servidor de cliente aparte.
- **Roles**: docente, agente, presidencia de la CACE y secretaría. El rol es
  **relacional** (fila en `AGENTE`, `DOCENTE` o `MIEMBRO_CACE`), nunca una columna.
- **El manual técnico completo** (instalación, API, modelo de datos, permisos) es
  [`docs/README.md`](docs/README.md). Es largo a propósito: no es un índice.

## Mapa rápido de carpetas

| Carpeta | Qué es |
|---|---|
| `backend/` | API NestJS, esquema y migraciones de Prisma |
| `frontend/` | Aplicación Angular (fuente) |
| `docs/` | **Todo lo escrito**: índice, manual, guías, planes, informes, servidor, tesis |
| `release/` | Salidas: zip de entrega, logs y capturas de simulación |
| `scripts/` | Utilidades del repositorio (empaquetado de entrega) |
| `docker-compose.yml`, `Dockerfile` | Despliegue con PostgreSQL en contenedores |

> Dos carpetas de `docs/` no se abren para trabajar: `docs/descarte/` (guías de
> despliegue antiguas) y `docs/archivo/` (restos que solo se conservan).
