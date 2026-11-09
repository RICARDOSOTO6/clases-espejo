# INFORME TÉCNICO DE DESPLIEGUE, CONFIGURACIÓN Y RESPALDO DE CLASES ESPEJO

**Proyecto:** Plataforma Clases Espejo
**Institución:** Instituto Tecnológico Superior de Calkiní (ITESCAM)
**Organización vinculada:** Comunidad de Apoyo para Clases Espejo (CACE)
**Servidor:** VPS Contabo
**Fecha de actualización:** 3 de noviembre de 2026
**Estado:** Aplicación desplegada y sistema de respaldos externos automatizado.

---

## 1. Introducción

El presente informe documenta las actividades realizadas para desplegar, configurar y asegurar la infraestructura de producción de la plataforma Clases Espejo.

El proyecto tiene como finalidad proporcionar una plataforma digital para facilitar la colaboración académica entre instituciones educativas mediante la organización y gestión de clases espejo.

Como parte de la implementación, se preparó un servidor virtual privado (VPS) con Ubuntu Server, se desplegó la aplicación desarrollada con NestJS, Angular, Prisma y PostgreSQL, y se configuraron los servicios necesarios para permitir su funcionamiento mediante HTTPS.

Posteriormente, se desarrolló y probó un mecanismo de respaldo de información que contempla tanto la base de datos como los archivos almacenados por la aplicación. Finalmente, se integró almacenamiento externo mediante OneDrive personal, utilizando Rclone y su módulo de cifrado Crypt.

El resultado es una infraestructura que permite mantener una copia local y otra externa de la información, con ejecución automática diaria.

## 2. Características de la infraestructura

### 2.1. Servidor virtual privado

Se contrató un servidor VPS mediante Contabo para alojar la aplicación y proporcionar un entorno de producción independiente.

| Componente | Configuración |
|---|---|
| Proveedor | Contabo |
| Identificador | vmi3721552 |
| Sistema operativo | Ubuntu Server 24.04.5 LTS |
| Arquitectura | x86_64 |
| Procesadores virtuales | 4 vCPU |
| Memoria RAM | 7.8 GiB |
| Almacenamiento | 96 GB |
| Dirección IPv4 | <IP_DEL_SERVIDOR> |
| Zona horaria | America/Mexico_City |

La administración inicial se realizó mediante SSH con privilegios administrativos.

### 2.2. Usuario de servicio

Se creó un usuario independiente denominado `clasesespejo`, encargado de ejecutar los procesos de la aplicación y los respaldos automáticos.

La utilización de este usuario permite separar las operaciones de la aplicación de las actividades administrativas del sistema.

Directorio principal: `/opt/clasesespejo`
Usuario: `clasesespejo`

## 3. Tecnologías utilizadas

| Tecnología | Función |
|---|---|
| Ubuntu Server 24.04.5 | Sistema operativo |
| Node.js 24 | Entorno de ejecución |
| NestJS 11 | Backend |
| Angular 21 | Frontend |
| Prisma 6.19.3 | ORM y administración de datos |
| PostgreSQL 17.11 | Sistema gestor de bases de datos |
| Nginx | Servidor web y proxy inverso |
| Certbot | Administración de certificados HTTPS |
| UFW | Firewall |
| systemd | Administración de servicios y tareas programadas |
| Rclone | Transferencia y sincronización de respaldos |
| OneDrive | Almacenamiento externo |
| Crypt de Rclone | Cifrado de archivos y nombres |

El código fuente se obtiene del repositorio `https://github.com/RICARDOSOTO6/clases-espejo.git`, rama `master`.

## 4. Despliegue de la aplicación

### 4.1. Estructura del proyecto

La aplicación se encuentra alojada en `/opt/clasesespejo/backend`. El frontend se integra dentro del directorio público del backend: `backend/public`.

La aplicación utiliza NestJS para proporcionar los servicios de backend y Angular para la interfaz de usuario.

### 4.2. Base de datos

Se instaló PostgreSQL 17.11 y se configuró una base de datos denominada `clasesconjuntas`. Se creó un rol independiente para la aplicación: `clasesespejo`.

La base de datos permanece escuchando únicamente en localhost, evitando exponer directamente el servicio PostgreSQL a Internet.

Se aplicaron satisfactoriamente las 39 migraciones existentes durante el despliegue.

### 4.3. Servicio de aplicación

Se configuró el servicio systemd `clasesespejo.service`, que permite iniciar y mantener la aplicación en funcionamiento sin necesidad de ejecutar manualmente el backend después de cada reinicio del servidor.

La aplicación escucha en `127.0.0.1:3000`.

## 5. Configuración de acceso y seguridad

### 5.1. Nginx

Se configuró Nginx como proxy inverso para recibir las solicitudes externas y dirigirlas hacia el backend. El puerto 3000 permanece restringido a conexiones locales.

### 5.2. HTTPS

Se configuró HTTPS mediante Certbot utilizando un certificado de corta duración para la dirección IPv4 pública.

También se configuraron:

- Renovación automática mediante un temporizador.
- Un mecanismo para recargar Nginx después de la renovación.
- Una prueba de renovación mediante `dry-run`, completada satisfactoriamente.

### 5.3. Firewall

Se configuró UFW con las siguientes reglas:

| Puerto | Servicio | Estado |
|---|---|---|
| 22 | SSH | Permitido |
| 80 | HTTP | Permitido |
| 443 | HTTPS | Permitido |
| 3000 | Backend | No expuesto públicamente |

Esta configuración reduce la superficie de exposición de los servicios internos.

### 5.4. Protección de credenciales

El archivo de variables de entorno se encuentra en `/opt/clasesespejo/backend/.env`. Se configuraron permisos restrictivos para evitar que otros usuarios del sistema puedan consultar las credenciales de conexión y otros valores sensibles.

## 6. Sistema de respaldos locales

### 6.1. Desarrollo del mecanismo

Se implementó el script `scripts/respaldo.js`, que utiliza `pg_dump` para generar una copia de la base de datos en formato PostgreSQL Custom. También copia el directorio de archivos almacenados por la aplicación: `backend/uploads`.

Cada respaldo contiene:

- `base.dump`: copia de la base de datos.
- `uploads/`: archivos almacenados por la plataforma.
- `respaldo.json`: información descriptiva del respaldo.

La ubicación predeterminada de los respaldos automáticos es `/var/backups/clasesespejo/`. Cada ejecución crea una carpeta independiente identificada mediante fecha y hora.

### 6.2. Exportación del piloto

También se utilizó el script `scripts/exportar-piloto.js`, que permite generar una exportación más completa, incluyendo:

- Base de datos.
- Archivos almacenados.
- Métricas de rendimiento.
- Archivos CSV agregados.
- Manifiesto SHA-256.
- Documento de instrucciones.
- Archivo comprimido opcional.

Se generó una exportación de prueba en `/root/piloto.tar.gz`, con 24 archivos y un tamaño aproximado de 184 KB.

El archivo de base de datos fue inspeccionado mediante `pg_restore --list`, identificándose 455 entradas en su tabla de contenido.

## 7. Pruebas de restauración

### 7.1. Restauración de PostgreSQL

Se ejecutó el script `scripts/probar-restauracion.js`. La prueba consistió en restaurar una copia de la base de datos en una base temporal independiente, sin reemplazar la base de producción.

Para realizar la prueba se concedió temporalmente el permiso `CREATEDB` al rol de la aplicación.

| Elemento | Resultado |
|---|---:|
| Tablas originales | 43 |
| Tablas restauradas | 43 |
| Filas originales | 47 |
| Filas restauradas | 47 |
| Diferencias detectadas | 0 |

La restauración terminó satisfactoriamente.

Posteriormente, se revocó el permiso temporal `CREATEDB`, comprobándose que el rol volvió a tener `rolcreatedb = false`.

### 7.2. Restauración de archivos

Se realizó una prueba independiente para comprobar la recuperación de los archivos del directorio `uploads`.

Se creó un archivo de prueba, se incluyó en un respaldo y posteriormente se copió a una carpeta independiente de recuperación.

Se compararon las huellas SHA-256 del archivo original y el recuperado. Los valores coincidieron exactamente:

`5e299f57cd8cfe628365830aaea0099c5bc624f4006d709c7f855eac698a8fcc`

Esto confirmó que el procedimiento de copia y recuperación de archivos funciona correctamente.

### 7.3. Copia externa del respaldo de prueba

Se generó el archivo `/root/respaldo-prueba-uploads.tar.gz`, que se descargó a un equipo Windows mediante SCP.

Se utilizó `Get-FileHash` en Windows para comparar la integridad de la transferencia con el SHA-256 calculado en el VPS. La transferencia se completó satisfactoriamente.

## 8. Integración con OneDrive y cifrado de respaldos

### 8.1. Selección del almacenamiento externo

Se evaluó utilizar una cuenta institucional de OneDrive, pero esta requería autorización administrativa.

Por este motivo se decidió utilizar una cuenta personal de OneDrive, que dispone de espacio suficiente para el almacenamiento externo previsto.

La transferencia se implementó mediante Rclone, evitando depender de una interfaz gráfica o de una sesión interactiva del usuario.

### 8.2. Configuración de Rclone

Se instaló Rclone en el VPS y se configuró el acceso a OneDrive mediante autenticación OAuth.

Debido a que el VPS no dispone de un navegador gráfico para completar la autorización, se realizó el procedimiento de autenticación desde un equipo Windows y posteriormente se trasladó el token de autorización al servidor.

Se creó el remoto `onedrive` y, posteriormente, una carpeta de almacenamiento: `ClasesEspejo-Privado`.

### 8.3. Implementación del cifrado Crypt

Para proteger la información almacenada en OneDrive se configuró un segundo remoto de Rclone: `onedrive-cifrado`, que utiliza el backend Crypt de Rclone.

Configuración aplicada:

- Cifrado estándar de nombres de archivos.
- Cifrado de nombres de directorios.
- Cifrado del contenido de los archivos.
- Contraseña de cifrado privada.

De esta manera, los archivos almacenados en OneDrive no conservan sus nombres originales ni su contenido legible.

La contraseña de cifrado y las credenciales OAuth se mantienen protegidas y no forman parte del código fuente del proyecto.

### 8.4. Prueba de cifrado y recuperación

Se creó un archivo de prueba y se transfirió mediante el remoto cifrado.

Posteriormente se consultó el almacenamiento original de OneDrive, comprobando que el nombre del archivo aparecía cifrado.

Se descargó nuevamente el archivo utilizando el remoto `onedrive-cifrado`. El contenido recuperado coincidió con el original.

Esto confirmó el funcionamiento de: autenticación, subida de archivos, cifrado de nombres, cifrado del contenido, descarga y descifrado.

### 8.5. Configuración segura para el usuario de servicio

Inicialmente, la configuración de Rclone se encontraba en el directorio personal de root.

Debido a que los respaldos automáticos se ejecutan mediante el usuario `clasesespejo`, se preparó una configuración independiente para dicho usuario.

Ruta utilizada por el proceso automático: `/opt/clasesespejo/.config/rclone/rclone.conf`.

Se establecieron permisos restrictivos:

- Directorio de configuración: propietario `clasesespejo`, permisos 700.
- Archivo de configuración: propietario `clasesespejo`, permisos 600.

También se preparó una copia protegida en `/etc/rclone/clasesespejo.conf`.

Se comprobó que el usuario de servicio puede acceder a OneDrive, subir archivos y recuperar su contenido sin errores de autorización.

## 9. Automatización de respaldos externos

### 9.1. Script de ejecución

Se modificó `scripts/respaldo-cron.sh`. El nuevo procedimiento realiza las siguientes operaciones:

1. Determina el directorio de almacenamiento local.
2. Genera una carpeta identificada mediante fecha y hora.
3. Ejecuta `npm run respaldo`.
4. Comprueba la existencia de `base.dump`, `uploads/` y `respaldo.json`.
5. Transfiere los archivos al remoto cifrado de OneDrive.
6. Ejecuta `rclone check` para comparar los archivos locales y remotos.
7. Registra el resultado de la operación.

El destino remoto utiliza la estructura `onedrive-cifrado:ClasesEspejo/FECHA`.

La configuración conserva los respaldos locales incluso cuando una operación externa falla, ya que la subida se ejecuta después de completar la copia local.

Se configuró el script para finalizar con error ante fallos, evitando registrar como exitoso un proceso incompleto.

### 9.2. Configuración de systemd

Se instalaron las unidades `clasesespejo-respaldo.service` y `clasesespejo-respaldo.timer`.

El servicio se ejecuta con:

- Usuario: `clasesespejo`
- Grupo: `clasesespejo`
- Directorio de trabajo: `/opt/clasesespejo/backend`

El temporizador utiliza:

- Ejecución diaria.
- Hora programada: 02:15.
- Retraso aleatorio máximo: 300 segundos.
- `Persistent=true`, para permitir recuperar ejecuciones omitidas mientras el temporizador estuvo inactivo.

### 9.3. Activación del temporizador

Se ejecutó `systemctl enable --now clasesespejo-respaldo.timer`. El sistema confirmó la activación mediante el estado `active (waiting)`.

La primera ejecución programada quedó establecida para el 4 de noviembre de 2026 a las 02:19:02 CST, debido al retraso aleatorio configurado.

### 9.4. Prueba de ejecución mediante systemd

Se inició manualmente el servicio para comprobar el funcionamiento completo del mecanismo automatizado.

Resultado: `code=exited, status=0/SUCCESS`.

El registro confirmó la creación del respaldo local, la transferencia a OneDrive y la comprobación posterior.

El respaldo generado durante esta prueba fue: `2026-11-03-1019`.

## 10. Resultados de la última prueba automatizada

La última ejecución registrada el 3 de noviembre de 2026 presentó los siguientes resultados:

| Operación | Resultado |
|---|---|
| Creación de respaldo local | Correcta |
| Exportación PostgreSQL | Correcta |
| Copia de uploads | Correcta |
| Creación de respaldo.json | Correcta |
| Transferencia a OneDrive | Correcta |
| Comparación mediante Rclone | 0 diferencias |
| Servicio systemd | SUCCESS |

El registro de Rclone presentó el siguiente aviso:

`No common hash found - not using a hash for checks`

También indicó:

- 0 diferencias encontradas.
- 3 hashes que no pudieron comprobarse.
- 3 archivos coincidentes.

Esto significa que Rclone pudo comparar los archivos mediante la información disponible, pero no realizó una comparación criptográfica completa mediante un algoritmo común entre los dos almacenamientos.

Por lo tanto, el resultado es satisfactorio para la prueba de transferencia, aunque todavía se considera necesario incorporar una comprobación SHA-256 independiente para fortalecer la verificación de los respaldos externos.

## 11. Estado actual de la infraestructura

| Componente | Estado |
|---|---|
| VPS Ubuntu | Operativo |
| Backend NestJS | Desplegado |
| Frontend Angular | Desplegado |
| PostgreSQL | Operativo |
| Prisma | Migraciones aplicadas |
| Nginx | Configurado |
| HTTPS | Configurado |
| Certbot | Renovación automática configurada |
| UFW | Configurado |
| Servicio de aplicación | Instalado |
| Respaldo PostgreSQL | Implementado |
| Respaldo de uploads | Implementado |
| Restauración PostgreSQL | Probada satisfactoriamente |
| Restauración de archivos | Probada satisfactoriamente |
| OneDrive | Conectado |
| Rclone Crypt | Configurado |
| Transferencia cifrada | Probada |
| Recuperación desde OneDrive | Probada con archivos de prueba |
| Respaldo externo automático | Implementado |
| Temporizador systemd | Activo |
| Ejecución manual desde systemd | Satisfactoria |

## 12. Mejoras pendientes

Aunque el sistema de respaldos ya se encuentra operativo, se identifican las siguientes mejoras para futuras etapas.

### 12.1. Verificación SHA-256 independiente

Implementar un manifiesto SHA-256 para cada respaldo, que permita comprobar individualmente la integridad de los archivos después de recuperarlos desde OneDrive.

### 12.2. Prueba periódica de recuperación externa

Implementar un procedimiento que descargue periódicamente un respaldo desde OneDrive hacia un directorio temporal y compruebe que los archivos puedan recuperarse correctamente.

### 12.3. Política de retención

Definir una política de conservación de respaldos diarios y semanales.

La eliminación de copias antiguas deberá realizarse únicamente después de comprobar que existen copias recientes recuperables. Actualmente no se ha habilitado la eliminación automática.

### 12.4. Actualización y mantenimiento de Rclone

Las versiones instaladas son diferentes:

- VPS: Rclone 1.60.1-DEV.
- Windows: Rclone 1.75.2.

Se recomienda revisar la actualización de la versión del servidor para mantener una instalación estable y facilitar el mantenimiento futuro.

### 12.5. Supervisión de los respaldos

Incorporar notificaciones cuando una ejecución falle, cuando OneDrive no esté disponible o cuando no se pueda verificar una copia.

## 13. Conclusión

El despliegue de la plataforma Clases Espejo permitió establecer una infraestructura de producción basada en tecnologías de código abierto y servicios independientes.

Se logró implementar el backend, frontend, sistema gestor de bases de datos, acceso HTTPS y mecanismos de seguridad a nivel de servidor.

Uno de los resultados más importantes fue el desarrollo y validación del sistema de respaldos. Se comprobó que es posible generar copias de la base de datos y archivos almacenados, restaurarlas en un entorno independiente y verificar la integridad de los archivos recuperados.

Posteriormente, se amplió el mecanismo mediante Rclone y OneDrive personal, incorporando cifrado de nombres y contenido para proteger la información almacenada externamente.

Finalmente, se automatizó el proceso mediante systemd, comprobando que el servicio puede generar un respaldo, transferirlo al almacenamiento externo y finalizar correctamente sin intervención manual.

La infraestructura cuenta actualmente con dos ubicaciones de respaldo: almacenamiento local en el VPS y almacenamiento externo cifrado en OneDrive.

Con estas implementaciones se estableció una base funcional para la continuidad operativa y recuperación de información de la plataforma Clases Espejo.

El trabajo futuro se concentrará en fortalecer la verificación criptográfica, automatizar las pruebas de recuperación y establecer políticas de retención y supervisión.

---

**Fin del informe técnico.**
