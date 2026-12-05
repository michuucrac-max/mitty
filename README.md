# Molly

**Molly** es un bot de Discord con sitio web y dashboard para administrar comunidades: reúne moderación, herramientas sociales, tickets, formularios, experiencia por servidor, economía interactiva, perfiles públicos y Radio Molly.

> Una compañera para tu servidor: configurable, práctica y con personalidad propia.

## ✨ Funciones principales

- **Comunidad:** mensajes de bienvenida, despedida y boosts, registros, pruebas de eventos desde /community-test y ambos dashboards, placeholders ampliados, recordatorios de bump y reactivación del chat.
- **Experiencia y niveles:** XP independiente por servidor, rangos, recompensas por nivel, multiplicadores temporales y clasificación dentro de cada comunidad.
- **Herramientas de administración:** panel de configuración, embeds, autorreacciones, verificación CAPTCHA, anti-spam, canal trampa, moderación, sorteos y roles por reacción.
- **Economía:** trabajos interactivos, minería, pesca, recolección, tienda, inventario, venta de objetos, recompensas especiales y mercado nocturno.
- **Comandos de usuario:** sistema de prefijo `m;` para las funciones que corresponden a los miembros.
- **Formularios y postulaciones:** creador desde el dashboard con hasta 40 preguntas y dos modalidades: formulario por mensajes privados de Discord o formulario web independiente estilo Google Forms. Las respuestas se guardan por servidor y pueden revisarse desde `/apply`.
- **Invitaciones:** atribución de invitaciones cuando Discord permite identificar el código usado, estadísticas de entradas/salidas y mensajes con placeholders mediante `/invites`.
- **Logros y mascotas:** recompensas por participación que aparecen en la categoría «Logros y mascotas» del perfil. Los perfiles públicos admiten banners y fondos animados GIF, además de vídeos MP4, WebM y MOV mediante enlaces HTTPS directos.
- **Social y moderación web:** reportes de publicaciones, eliminación de contenido y comentarios, publicaciones destacadas y registro de auditoría. Los desarrolladores verificados asignan moderadores por ID desde Social; la insignia **Moderador** concede permisos avanzados sin dar acceso a la administración del equipo.

## 🧭 Panel de administración

Abrí `/dashboard` en tu servidor para acceder al panel privado de Molly. Es la interfaz principal para administrar las funciones del servidor: comunidad, XP y rangos, seguridad, herramientas, tickets, economía y disponibilidad de comandos Slash. Los selectores permiten elegir canales, roles y embeds; los botones abren formularios o aplican cambios. Las vistas previas de bienvenida, bienvenida privada, despedida, boost y registros se envían con /community-test evento:<tipo> o con Probar evento en el dashboard web; solo utilizan la cuenta del administrador como miembro de ejemplo y no alteran roles ni membresías. El sistema de tickets se administra desde `/dashboard → Tickets` o con `/tickets`, que abre el editor privado. Incluye configuración de canales, roles, tipos, embeds, asignación de responsables y valoración de la atención.

La configuración de comandos se aplica por servidor. Los comandos esenciales del panel y de ayuda permanecen disponibles para que no pierdas el acceso a la administración.

El panel requiere el permiso **Gestionar servidor**.

## 📝 Creador de formularios

Desde `/dashboard → Comunidad → Creador de formularios` podés definir el título, la descripción, hasta 40 preguntas y el canal donde se publica el panel.

- **Formulario en Discord:** la persona inicia desde el botón del panel y Molly le envía las preguntas por mensaje privado.
- **Formulario web:** se abre una página independiente para completar y enviar las respuestas, con una experiencia inspirada en Google Forms.
- **Ambos:** el panel ofrece las dos formas de responder. El formulario web se publica en `/apply/<ID del servidor>`.
- Las respuestas se almacenan asociadas al servidor y se pueden gestionar con las herramientas de postulaciones de Molly. El envío por DM requiere que la persona permita mensajes directos de Molly.

## 🎞️ Banners y fondos multimedia

Desde la personalización del perfil se pueden usar imágenes PNG, JPG, WebP y GIF, así como vídeos MP4, WebM o MOV alojados en una URL HTTPS pública y directa. En la web, los vídeos se muestran como elementos multimedia en bucle y sin sonido. En los perfiles de Discord, Molly conserva las imágenes en el embed y comparte los enlaces de vídeo para que Discord genere su vista previa nativa cuando el proveedor lo permita.

## 🏅 Insignias oficiales del equipo

Los perfiles autorizados del equipo pueden mostrar las insignias **Verificado**, **Desarrollador**, **Seguridad** y **Trabajador de Molly**, definidas en `developers.json`. La insignia **Moderador** es independiente: solo los desarrolladores verificados pueden asignarla o retirarla desde `Social → Centro de moderación`; se guarda en PostgreSQL y habilita las herramientas avanzadas de moderación social.

## 🔊 Sonidos y Radio Molly

Los sonidos de botones, cambios de controles y avisos de estado se reproducen mediante Web Audio. Las preferencias de sonido y música se pueden ajustar desde la personalización del sitio. La ganancia de los efectos de interfaz está reforzada para que se distingan mejor de la música ambiental.

## 📄 Términos, privacidad y cookies

- [Términos de servicio](https://mitty-stoz.onrender.com/terms)
- [Política de privacidad y cookies](https://mitty-stoz.onrender.com/privacy)

La política explica las cookies técnicas de sesión, el almacenamiento local de preferencias, el inicio de sesión con Discord, los datos de las funciones y los servicios externos. El aviso de cookies del sitio enlaza ambos documentos.

## 💬 Sistemas de comandos

Molly mantiene dos sistemas separados:

| Sistema | Uso |
| --- | --- |
| Slash | Comandos que empiezan con `/` y aparecen en Discord. |
| Prefijo | Comandos de usuario que empiezan con `m;`. |

Algunos ejemplos del sistema de prefijo:

- `m;afk [motivo]` — activa el estado AFK.
- `m;back` — quita el estado AFK.
- `m;rank [@usuario]` — consulta un nivel.
- `m;top` — muestra la clasificación de experiencia.
- `m;work` — inicia un trabajo.
- `m;inventory` — consulta el inventario.
- `m;shop` — muestra la tienda.

La lista de comandos puede variar según las funciones habilitadas y la versión instalada.

## 🚀 Instalación

### Requisitos

- Node.js 20 o superior.
- Una aplicación y un bot creados en el [Portal de desarrolladores de Discord](https://discord.com/developers/applications).
- Permisos y acceso al servidor donde quieras instalar Molly.

### 1. Cloná el repositorio

```bash
git clone https://github.com/michuucrac-max/molly
cd molly
```

### 2. Instalá las dependencias

```bash
npm install
```

### 3. Configurá las variables de entorno

Creá un archivo `.env` en la carpeta principal:

```env
TOKEN=TOKEN_DE_TU_BOT
PORT=3000
OWNER_ID=ID_DEL_PROPIETARIO
GIF_TOKEN=TOKEN_DEL_PROVEEDOR_DE_GIFS
GITHUB_TOKEN=TOKEN_DE_GITHUB_OPCIONAL
MOLLY_IMAGE_CHANNEL_ID=ID_DEL_CANAL_PRIVADO_DE_IMAGENES
DATABASE_URL=URL_POOLED_DE_PRISMA_POSTGRES
```

- `TOKEN` es obligatorio.
- `PORT` es opcional; por defecto se usa el puerto `3000`.
- `OWNER_ID` y `GIF_TOKEN` se usan si las funciones correspondientes están configuradas.
- `GITHUB_TOKEN` es opcional y se utiliza exclusivamente para la sincronización de perfiles con GitHub.
- `MOLLY_IMAGE_CHANNEL_ID` es obligatorio para `/imageurl`: ID de un canal privado donde Molly tenga permisos para ver el canal, enviar mensajes y adjuntar archivos. Las imágenes se almacenan como adjuntos de Discord; no se suben a GitHub.
- `DATABASE_URL` debe contener la URL de conexión pooled de Prisma Postgres configurada como variable de entorno en el hosting. Molly verifica la conexión al iniciar y expone su estado en `/health`. La capa PostgreSQL está preparada, pero los módulos JSON existentes deben migrarse al adaptador para que sus cambios cotidianos queden guardados en la base de datos.

**Importante:** no subas el archivo `.env` ni compartas tus tokens. Si un token se filtra, regeneralo desde el servicio correspondiente.

### 4. Invitá a Molly

Desde el Portal de desarrolladores, generá un enlace OAuth2 para instalar el bot en tu servidor. Concedé únicamente los permisos que necesite para las funciones que vayas a utilizar. Algunas funciones —como administrar roles, moderar miembros o publicar embeds— requieren permisos específicos y una jerarquía de roles correcta.

### 5. Iniciá el bot

```bash
npm start
```

Para desarrollo:

```bash
npm run dev
```

## ⚙️ Configuración y datos

Los archivos JSON de la raíz guardan configuración y datos locales de las funciones. Entre ellos:

| Archivo | Uso |
| --- | --- |
| `community-config.json` | Ajustes de comunidad, panel, seguridad y configuración por servidor. |
| `community-state.json` | Estado de recordatorios y eventos de comunidad. |
| `economy-config.json` | Parámetros de la economía. |
| `economy-items.json` | Catálogo de objetos y herramientas. |
| `economy-state.json` | Estado local de la economía. |
| `profile.json` | Datos de perfiles y progresión. |
| `social-profiles.json` | Biografías, apariencia y relaciones de seguimiento. |
| `updates-state.json` | Borradores de novedades y suscripciones voluntarias. |
| `release-notes.json` | Resúmenes públicos que se convierten en borradores al actualizar la versión. |
| `interactions.json` | Configuración heredada de interacciones. |
| `external-interactions.json` | Registro persistente de interacciones detectadas en mensajes de otros bots. |
| `tickets-state.json` | Configuración y estado de los tickets abiertos y cerrados. |
| `community-engagement.json` | Cuestionarios, respuestas, estadísticas de invitaciones y logros/mascotas. |
| `status.json` | Estados rotativos de Molly. |

No borres estos archivos mientras el bot esté funcionando. Si vas a modificar datos manualmente, hacé primero una copia de seguridad y respetá la estructura JSON.

**Persistencia:** los archivos JSON se guardan en el entorno donde se ejecuta Molly. Si el hosting utiliza almacenamiento efímero, configurá un volumen persistente o una estrategia de copias de seguridad. La sincronización de perfiles con GitHub no implica que todos los archivos de la economía y la comunidad se sincronicen automáticamente. La conexión PostgreSQL ya está preparada mediante `database.js`; la migración de cada módulo JSON se realiza por etapas y no debe considerarse completa hasta que ese módulo use el adaptador.

## 📨 Mensajes automáticos y placeholders

Desde `/dashboard → Comunidad` podés elegir por separado los canales de bienvenida, despedida, boosts y registros. También podés seleccionar un rol para cada evento y editar el mensaje como texto o como embed.

En el texto, título, descripción y pie de los embeds podés usar estas variables (las que requieren un miembro solo se rellenan cuando el evento incluye a esa persona):

| Placeholder | Qué muestra |
| --- | --- |
| `{server}` | Nombre del servidor. |
| `{member}` o `{user}` | Mención del miembro relacionado. |
| `{username}` | Nombre de usuario. |
| `{userId}` | ID del miembro. |
| `{role}` o `@(rol)` | Mención del rol elegido en el dashboard. |
| `{memberCount}` | Cantidad de miembros. |
| `{serverName}` / `{serverId}` | Nombre e ID del servidor. |
| `{serverIcon}` | URL del icono del servidor. |
| `{displayName}` / `{globalName}` | Nombre visible y nombre global de Discord. |
| `{avatar}` | URL del avatar del miembro. |
| `{channelId}` | ID del canal del evento. |
| `{accountCreated}` / `{accountAgeDays}` | Fecha de creación y antigüedad de la cuenta en días. |
| `{joinedAt}` / `{serverJoinAgeDays}` | Fecha y antigüedad de entrada al servidor. |
| `{serverCreatedAt}` / `{serverAgeDays}` | Fecha de creación y antigüedad del servidor. |
| `{year}` / `{month}` / `{timestamp}` | Año, mes y marca de tiempo Unix actual. |
| `{serverName}` / `{serverId}` | Nombre e ID del servidor. |
| `{serverIcon}` | URL del icono del servidor. |
| `{displayName}` / `{globalName}` | Nombre visible y nombre global de Discord. |
| `{avatar}` | URL del avatar del miembro. |
| `{channelId}` | ID del canal del evento. |
| `{accountCreated}` / `{accountAgeDays}` | Fecha de creación y antigüedad de la cuenta en días. |
| `{joinedAt}` / `{serverJoinAgeDays}` | Fecha y antigüedad de entrada al servidor. |
| `{serverCreatedAt}` / `{serverAgeDays}` | Fecha de creación y antigüedad del servidor. |
| `{year}` / `{month}` / `{timestamp}` | Año, mes y marca de tiempo Unix actual. |
| `{channel}` | Canal donde se publica el mensaje. |
| `{date}` y `{time}` | Fecha y hora actuales. |
| `{alliance}` y `{allianceLink}` | Nombre e invitación de una alianza. |
| `{level}`, `{xp}` y `{nextLevel}` | Datos de progresión en mensajes de rankup compatibles. |
| `{ticketNumber}`, `{ticketType}` y `{ticketDescription}` | Número, tipo y descripción del ticket en su embed inicial. |

Ejemplo de bienvenida:

```text
¡Bienvenido/a {member} a {server}! {role}
```

Para las alianzas, la descripción también admite `{alliance}` y `{allianceLink}`. Al crear una alianza desde el dashboard, podés indicar opcionalmente el ID del rol que se mencionará con `{role}` o `@(rol)`.

## 📝 Postulaciones, invitaciones y logros

- `/apply editar` abre un editor privado con botones para agregar preguntas sin límite, cambiar título y descripción, quitar la última pregunta o limpiar la lista. Elegí el canal desde `/dashboard → Comunidad → Formularios`.\n- `/apply publicar` publica el anuncio con el botón **📝 Iniciar formulario**. Al pulsarlo, Molly contacta a la persona por mensaje directo y le envía cada pregunta de a una; las respuestas se guardan hasta completar el formulario.\n- `/apply revisar` permite aceptar o rechazar las postulaciones pendientes. Cada envío conserva una copia de las preguntas utilizadas, aunque luego se edite el formulario.
- Las respuestas se guardan por servidor en `community-engagement.json`. Un usuario no puede enviar otra postulación mientras tenga una pendiente.
- `/invites configurar` activa el seguimiento y configura el canal y los mensajes de entrada/salida. Placeholders: `{member}`, `{username}`, `{userId}`, `{server}`, `{inviter}`, `{inviterId}`, `{inviteCode}`, `{inviteUses}`, `{inviterInvites}`, `{joins}` y `{leaves}`. `/invites estado` muestra estadísticas.
- Para atribuir invitaciones, Molly necesita el intent privilegiado **Server Members Intent**, el intent de invitaciones habilitado en el código y permiso **Gestionar servidor** para consultar invitaciones. Si Discord no permite comparar los usos o se usa un enlace de vanity, el invitador puede figurar como desconocido; Molly no inventa atribuciones.
- Los logros se desbloquean con la participación y entregan mascotas representadas por emojis. Se muestran en la nueva categoría **Logros y mascotas** del perfil. Los contadores se guardan en `community-engagement.json`.

## 🌐 Comprobación de estado

Molly incluye dos rutas HTTP:

- `/` — respuesta sencilla para comprobar que el servidor web está activo.
- `/health` — devuelve el estado de conexión de Discord y el tiempo de actividad en formato JSON.

Estas rutas pueden utilizarse desde un monitor externo o un servicio de hosting compatible con comprobaciones HTTP.

## 🏡 Servidores configurados

El proyecto contempla estos servidores de trabajo:

- Servidor principal: `1570198645440127119`.
- Servidor de pruebas: `156700653173880422`.

Para añadir o quitar servidores autorizados, revisá la configuración de comunidad y la lista de servidores utilizada por el proyecto.

## 🧩 Estructura del proyecto

- `index.js` — punto de entrada, cliente de Discord y servidor HTTP.
- `logic.js` — lógica principal de comandos, perfiles, XP e interacciones.
- `communityFeatures.js` — dashboard y herramientas de comunidad.
- `economyFeatures.js` — módulo independiente de economía.
- `githubStorage.js` — sincronización de perfiles con GitHub.
- `engagementFeatures.js` — cuestionarios, seguimiento de invitaciones y logros.
- `*.json` — configuración, catálogos y datos persistidos.

## 🛠️ Solución de problemas

**Molly no inicia**
- Comprobá que estés usando Node.js 20 o superior.
- Revisá que `TOKEN` esté definido correctamente.
- Ejecutá `npm install` y comprobá los mensajes de error de la consola.

**No aparecen los comandos Slash**
- Esperá a que Molly termine de iniciar y sincronizar los comandos del servidor.
- Comprobá que la aplicación esté instalada en ese servidor y tenga los permisos necesarios.
- Revisá la consola por si Discord rechazó el registro de algún comando.

**Una función no puede asignar un rol**
- Asegurate de que Molly tenga permiso para administrar roles.
- Subí el rol de Molly por encima del rol que debe asignar.

**Los datos desaparecen al reiniciar**
- Verificá que el hosting conserve los archivos JSON entre despliegues.
- Usá almacenamiento persistente o copias de seguridad programadas.

## 📄 Licencia

Este proyecto se distribuye bajo la licencia MIT. Consultá el archivo de licencia del repositorio para ver sus condiciones.

---

**Molly** · Hecha para comunidades que quieren compartir, jugar y crecer juntas.

## Biblioteca de embeds y perfiles interactivos

- En `/embed create`, usa **Guardar plantilla** para guardar el diseño con un nombre. Las plantillas se guardan por servidor en `saved-embeds.json` (hasta 50 por servidor).
- En `/dashboard → Comunidad`, selecciona el tipo de evento y luego **Usar embed guardado** para elegir una plantilla para bienvenida, despedida o boosts. En `/dashboard → Tickets` también podés asignar una plantilla al panel y otra al mensaje inicial del ticket. Las plantillas admiten los placeholders compatibles con cada sistema.
- Los perfiles `/profile` y `m;profile` ahora tienen categorías desplegables: Resumen, Interacciones, Multimedia, Actividad y Economía, con navegación Anterior/Siguiente.
- La biblioteca de embeds usa almacenamiento local. El hosting debe conservar `saved-embeds.json` entre reinicios para mantener las plantillas.


## Perfiles sociales y personalización por servidor

- `/profile` muestra cinco categorías: resumen, interacciones, multimedia, actividad y economía.
- `/profile-customize` permite editar la biografía, el estado, el color, el avatar y el banner del perfil público de Molly. Los cambios se guardan por usuario.
- En los perfiles públicos se muestran los seguidores y las cuentas seguidas. El botón **Seguir / Dejar de seguir** permite gestionar la relación desde el perfil.
- `/molly-customize` permite a miembros con **Gestionar apodos** o **Gestionar servidor** cambiar el apodo de Molly; para cambiar el avatar o banner se requiere **Gestionar servidor**. Los cambios afectan únicamente al servidor actual. Discord puede rechazar una imagen si el formato, tamaño o las condiciones de la cuenta no son compatibles.

Los datos sociales se guardan en `social-profiles.json`. Conservá este archivo en el almacenamiento persistente del hosting.

## Novedades y borradores automáticos

La ventana de novedades mantiene fijado el aviso histórico **«Mitty ahora es Molly»** en cada actualización, para que el cambio de identidad siga visible como parte de la historia del proyecto.

- Cuando Molly inicia con una versión nueva de `package.json`, crea automáticamente un borrador en `updates-state.json`.
- El texto público de cada versión se prepara en `release-notes.json`, con resumen y lista de cambios; si las notas se agregan después de crear el borrador, Molly actualiza el borrador pendiente sin duplicarlo.
- `/updates preview` muestra el borrador completo de forma privada antes de publicarlo.
- `/updates subscribe` y `/updates unsubscribe` permiten activar o desactivar los avisos por mensaje privado.
- `/updates publish` publica el borrador detallado a las personas suscritas y está restringido a los IDs autorizados en el código.

**Privacidad y anti-spam:** los avisos privados se envían únicamente a quienes se suscribieron. No se hacen envíos masivos no solicitados a todos los miembros de todos los servidores. Los borradores no incluyen tokens, datos de configuración privada ni información sensible.

Conservá `updates-state.json` para no duplicar borradores ni perder suscripciones. Cada lanzamiento debe incrementar la versión y añadir su resumen público a `release-notes.json`.

## Honeypot y estado de seguridad

- Configurá Honeypot y anti-spam desde `/dashboard → Seguridad y moderación`: canal protegido, acción (ban o solo borrar), días de historial, límite y timeout anti-spam. `/security-config set` sigue disponible como alternativa.
- Al activar el Honeypot, Molly publica un aviso fijo dentro del canal protegido: no se debe escribir allí y los mensajes provocan un baneo automático (si la acción configurada es `ban`).
- El aviso incluye un contador de usuarios baneados que se actualiza cada vez que Molly aplica un baneo correctamente. La persona atrapada no recibe una advertencia antes del baneo.
- La acción se puede configurar como `ban` o `delete` (solo eliminar). También se puede elegir cuántos días de historial se eliminan al banear, entre 0 y 7.
- Los miembros con permisos de moderación (`Gestionar mensajes` o `Administrador`) están exentos.
- El mismo panel permite configurar CAPTCHA: canal, rol principal, rol temporal, rol final, duración del rol temporal, vigencia del código e intentos permitidos. También permite activar el sistema y publicar su panel.\n- `/verification setup` y `/security-config set` siguen disponibles como alternativas.\n- `/security` informa la acción seleccionada y comprueba los permisos de lectura del canal, borrado de mensajes y baneo.

Para el baneo automático, Molly necesita **Banear miembros**. Para borrar el mensaje necesita **Ver canal**, **Leer historial** y **Gestionar mensajes**.

## Sistema de tickets

- Configurá el sistema desde `/dashboard → Tickets`: canal del panel, categoría de Discord, canal de registros, hasta cinco roles de soporte, formato del nombre, embeds guardados y tipos de solicitud.
- Los tipos predeterminados son Alianzas, Afiliaciones, Reportes, Otro, Pedir rol y Reclamar recompensa. Sus nombres, descripciones y emojis se pueden editar desde el dashboard.
- Al terminar los cambios, pulsa **Publicar / actualizar panel** para publicar el panel o actualizar el existente.
- Los miembros seleccionan un tipo y completan un formulario con la descripción. Molly crea un canal privado, permite un ticket abierto por usuario y menciona los roles de soporte configurados.
- El botón **Cerrar ticket** bloquea el acceso de quien lo abrió, renombra el canal y registra la apertura y el cierre. Los canales cerrados se conservan como historial.
- Los embeds del panel y del ticket pueden usar plantillas guardadas. El embed inicial admite `{ticketNumber}`, `{ticketType}` y `{ticketDescription}`, además de las variables generales compatibles.
- `/tickets setup` y `/tickets tipos` siguen disponibles como alternativa. La configuración requiere **Gestionar servidor**. Para crear canales y ajustar permisos, Molly necesita **Gestionar canales** y permisos de lectura y envío.

## Moderación: purge y purgeall

- `/purge cantidad` elimina de 1 a 100 mensajes recientes del canal actual.
- `/purgeall` recorre hasta 1000 mensajes y elimina los que tengan menos de 14 días.
- Discord no permite eliminar mensajes antiguos en bloque; los mensajes de más de 14 días se conservan y se indican en el resultado.
- Ambos comandos requieren **Gestionar mensajes** para quien los ejecuta y los permisos correspondientes para Molly.

## Registro automático de interacciones

- Se retiraron los comandos `/interact` y `/interactions`; Molly ya no genera interacciones propias.
- Molly detecta acciones publicadas por otros bots cuando el mensaje o embed incluye dos menciones de usuarios y una acción reconocible (por ejemplo, hug, kiss, pat, boop, poke, cuddle, wave, dance o bonk).
- La primera mención se registra como quien inicia la acción y la segunda como quien la recibe. Los contadores se guardan en los perfiles.
- Cada evento detectado también queda registrado en `external-interactions.json`, junto con el bot de origen, el servidor, el canal y el mensaje.


## Documentación web

La documentación estática del proyecto se encuentra en la carpeta `docs/`. Para publicarla, activa GitHub Pages desde **Settings → Pages** y selecciona la rama `main` con la carpeta `/docs`.


## 🌐 Idiomas y estilo de Molly

Molly mantiene una interfaz en español argentino (con voseo y expresiones rioplatenses como «elegí», «podés» y «revisá»).

## 🎟️ Mejoras del sistema de tickets

- El equipo de soporte puede usar **🙋 Tomar ticket** para asignarse una solicitud. La asignación queda guardada y se refleja en el registro.
- Al cerrar un ticket, Molly envía al solicitante una encuesta privada de satisfacción del 1 al 5, si tiene habilitados los mensajes directos.
- El dashboard muestra cantidad de tickets abiertos y cerrados, además de la valoración media cuando existen respuestas.
- No se generan transcripciones HTML ni archivos de transcripción.


## 🌐 Comunidad multi-servidor

Molly ya no limita las funciones de comunidad a una lista fija de servidores. Los comandos se sincronizan para los servidores a los que está conectada y los nuevos módulos guardan sus ajustes por ID de servidor en `multi-server-community.json`.

### Módulos nuevos

- `/community-setup`: abre el panel interactivo para configurar los módulos de cada servidor.
- `/anonimo`: publica un mensaje en el canal anónimo configurado. El autor no se muestra ni se guarda en el registro del módulo.
- Respuestas automáticas exactas: se activan únicamente cuando el mensaje completo coincide con el disparador. Por ejemplo, `Que` puede responder `so`, pero no `Que pasa con los leopardos` ni `Queremos`.
- Museo comunitario: observa un canal, cuenta el emoji elegido y actualiza una ficha en otro canal con el total de reacciones.
- Autoroles: asigna los roles configurados cuando alguien entra.
- Permroles: guarda los roles marcados como persistentes cuando un miembro sale y los restaura cuando vuelve.
- `/sugerencia`: envía ideas por mensaje privado al equipo de desarrollo.

### Permisos y privacidad

La configuración requiere el permiso **Gestionar servidor**. Los datos se separan por servidor. Molly necesita **Gestionar roles** y una posición de rol superior a los roles que deba asignar. Para el museo necesita acceso de lectura al canal observado y permisos para publicar y administrar sus mensajes en el canal de exposición.


## Pruebas de eventos y AutoMod

La configuración de bienvenida, despedida y boosts se comparte entre el dashboard de Discord y el dashboard web. Las pruebas deben ejecutarse desde el panel del servidor seleccionado y enviar una vista previa controlada del evento, sin modificar roles ni simular una entrada o salida real. El permiso **Gestionar servidor** es necesario para administrar estas opciones.

AutoMod combina las reglas nativas de Discord (que se configuran en Ajustes del servidor → AutoMod y pueden registrarse en un canal desde Molly) con los controles propios de Molly: Honeypot, límite de frecuencia, menciones, enlaces y mensajes repetidos. Ajustá los límites gradualmente y probá en un canal privado antes de habilitar medidas automáticas más estrictas.

El creador de formularios permite definir hasta 40 preguntas, título, descripción y modalidad Discord/web/ambas. Las respuestas quedan separadas por servidor y conservan una copia de las preguntas utilizadas al momento del envío.


### Pruebas y constructor de encuestas

- /community-test evento:<tipo> envía una vista previa de bienvenida pública, bienvenida privada, despedida, boost o registros. También existe el botón Probar evento en el dashboard web. Ambas vías utilizan el servidor seleccionado y la configuración guardada. La vista previa no simula entradas/salidas reales ni modifica roles.
- El constructor de formularios incluye vista previa en vivo, contador de caracteres, duplicación y reordenamiento de preguntas. Admite hasta 40 preguntas y conserva la modalidad Discord/web/ambas.
