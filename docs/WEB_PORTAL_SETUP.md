# Configuración del portal web de Molly

El portal utiliza OAuth2 oficial de Discord. No compartas el Client Secret ni el secreto de sesión en mensajes, capturas o repositorios.

## 1. Crear OAuth2 en Discord

En Discord Developer Portal, abre la aplicación de Molly y entra en **OAuth2**.

Agrega esta Redirect URI exacta:

`https://mitty-stoz.onrender.com/auth/discord/callback`

El portal solicita los scopes `identify` y `guilds`. No necesita permisos de bot adicionales para iniciar sesión.

## 2. Variables de entorno en Render

En el servicio de Molly, abre Environment y configura:

| Variable | Valor |
| --- | --- |
| `DISCORD_CLIENT_ID` | Application ID de la aplicación de Molly |
| `DISCORD_CLIENT_SECRET` | Client Secret de OAuth2 |
| `DISCORD_REDIRECT_URI` | `https://mitty-stoz.onrender.com/auth/discord/callback` |
| `WEB_SESSION_SECRET` | Una cadena aleatoria privada de al menos 32 caracteres |

Genera `WEB_SESSION_SECRET` con un gestor de contraseñas o un generador criptográfico. No reutilices el token del bot y no lo publiques.

La base de datos PostgreSQL se conecta mediante `DATABASE_URL`. Molly puede usar Neon sin cambiar el motor ni el formato de almacenamiento: configura la cadena de conexión de Neon como `DATABASE_URL` en Render. Para el servicio en producción, usa la cadena pooled de Neon (host con `-pooler`) y conserva `sslmode=require`.

## 3. Rutas

- `/dashboard`: inicio de sesión y panel de administración.
- `/servers`: directorio público Molly Servers.
- `/auth/discord`: inicio de OAuth2.
- `/auth/discord/callback`: retorno de Discord.

## 4. Permisos

El dashboard solo muestra servidores donde Molly está instalada y la cuenta autenticada tiene **Gestionar servidor** o **Administrador**. Las rutas de escritura vuelven a comprobar los permisos del miembro en Discord.

El registro de una ficha pública permite editar descripción, invitación, sitio web, banner HTTPS y etiquetas. Los servidores que ya no tengan a Molly instalada dejan de aparecer en el directorio.

## 5. Bumps

Los bumps desde la web y desde Discord comparten un cooldown de dos horas por servidor. En Discord se usa el prefijo configurado seguido de `bump` (por defecto, `m;bump`). Primero hay que registrar el servidor en Molly Servers.

## Alcance actual del dashboard

La primera versión web administra Chat Revival y el recordatorio de bump, además del perfil público de Molly Servers. Algunas opciones de Chat Revival y bump siguen siendo compartidas en la configuración actual del bot; el canal de Chat Revival se guarda por servidor. Las demás secciones del dashboard de Discord se irán migrando por módulos para que la web edite las mismas configuraciones, sin duplicar datos.

## Migración de PostgreSQL de Render a Neon

Molly utiliza PostgreSQL estándar y el mismo esquema de documentos JSONB, por lo que no necesita cambiar los módulos que leen y guardan datos. Para conservar los datos existentes:

1. Crea un proyecto y una base de datos en Neon. En **Connect**, copia la cadena de conexión directa (sin `-pooler`) para la migración. Neon requiere SSL.
2. Antes de cambiar el servicio, conserva la URL actual de la base PostgreSQL de Render. No la publiques ni la envíes por chat.
3. En una terminal local, define temporalmente `RENDER_DATABASE_URL` con la URL antigua y `NEON_DATABASE_URL` con la URL directa de Neon.
4. Ejecuta `npm run migrate:neon`. El script copia `molly_json_store` y `molly_migrations` sin borrar el origen ni sobrescribir claves que ya existan en el destino. Comprueba los recuentos que muestra al finalizar.
5. En Render → servicio de Molly → Environment, cambia `DATABASE_URL` por la cadena pooled de Neon (host con `-pooler`). Guarda y despliega/reinicia el servicio.
6. Comprueba que los registros de inicio indiquen que PostgreSQL se conectó y verifica perfiles, Social, dashboard y sesiones. Mantén la base antigua sin borrar hasta confirmar que todo funciona.

No pongas las cadenas de conexión en archivos del repositorio, capturas ni mensajes. Si Neon está vacío, la migración inicial de Molly también puede importar los JSON locales que existan, pero no reemplaza la copia de la base Render; por eso se debe ejecutar el script antes del cambio.
