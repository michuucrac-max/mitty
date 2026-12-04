import "./buttonStyle.js";
import "dotenv/config";

// =========================================================
// 🐾 MOLLY • INDEX.JS
// =========================================================

import {
    Client,
    GatewayIntentBits,
    ActivityType,
    Events,
    Partials,
    ChannelType,
    PermissionFlagsBits,
    EmbedBuilder
} from "discord.js";

import express from "express";
import { mountWebPortal, recordServerBump, recordServerMetric } from "./webPortal.js";
import { flushProfileToGitHub } from "./githubStorage.js";
import { closeDatabase } from "./database.js";
import { flushSocialStorage } from "./socialFeatures.js";
import { flushLogicStorage } from "./logic.js";
import { flushEmbedStorage } from "./embedStorage.js";
import { flushEngagementStorage } from "./engagementFeatures.js";
import { flushCommunityStorage } from "./communityFeatures.js";
import { initializeDatabase, isDatabaseReady, getStoredJson, setStoredJson } from "./database.js";
import { loadPrefixConfig, getGuildPrefix, handlePrefixSlash } from "./prefixConfig.js";
import { handleSocialInteraction, detectUpdateDraft } from "./socialFeatures.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import {
    handleCommand,
    handleSlashCommand,
    handleButton,
    initializeProfiles,
    grantMessageXp,
    grantVoiceXp,
    setRankupCallback,
    clearAfkStatus,
    getAfkStatus,
    handleEmbedModalSubmit,
    recordExternalInteraction,
    stopLogicBackgroundTasks
} from "./logic.js";

import { handleEconomyPrefix, handleEconomySlash, handleEconomyComponent, handleEconomyDashboardInteraction, startEconomyEvents, stopEconomyEvents } from "./economyFeatures.js";

import {
    registerDashboard,
    isSlashCommandEnabled,
    getBumpReminderStatus,
    startCommunityFeatures,
    handleCommunityMessage,
    handleBumpMessage,
    handleDashboardInteraction,
    handleAutoReactInteraction,
    handleVerificationInteraction,
    handleGuildMemberAdd,
    handleGuildMemberRemove,
    handleGuildMemberUpdate,
    sendRankupMessage,
    handleInteractionRoleReaction,
    handleAutoModerationAction,
    stopCommunityFeatures
} from "./communityFeatures.js";
import { handleTicketsInteraction, flushTicketStorage } from "./ticketFeatures.js";
import { handleEngagementDashboardInteraction } from "./engagementFeatures.js";
import { startEngagementTracking, handleEngagementInteraction, handleEngagementMemberAdd, handleEngagementMemberRemove, recordEngagement } from "./engagementFeatures.js";
import { handleServerToolsSlash, handleServerToolsMessage, handleServerToolsMemberAdd, handleServerToolsMemberRemove, handleServerToolsMemberUpdate, handleServerToolsBanChange, startServerTools, stopServerTools } from "./serverToolsFeatures.js";
// Multi-server community systems: anonymous messages, exact auto replies, museum and persistent roles.
import { handleMultiServerInteraction, handleMultiServerMessage, handleMultiServerMemberAdd, handleMultiServerMemberRemove, handleMuseumReactionAdd, handleMuseumReactionRemove } from "./multiServerFeatures.js";


// =========================================================
// 🔐 VARIABLES DE ENTORNO
// =========================================================

const TOKEN = process.env.TOKEN;
const PORT = Number(process.env.PORT) || 3000;
const OWNER_ID = process.env.OWNER_ID;
const GIF_TOKEN = process.env.GIF_TOKEN;
let voiceXpInterval = null;
let profileSyncInterval = null;


// =========================================================
// ❌ COMPROBACIÓN DEL TOKEN
// =========================================================

if (!TOKEN) {
    console.error("[MOLLY] ❌ Falta la variable de entorno TOKEN.");
    process.exit(1);
}


// =========================================================
// 📁 RUTAS DEL PROYECTO
// =========================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


// =========================================================
// 📊 STATUS.JSON
// =========================================================

const STATUS_PATH = path.join(__dirname, "status.json");

async function loadStatus() {
    try {
        const stored = isDatabaseReady() ? await getStoredJson("status.json", null) : null;
        if (stored && Array.isArray(stored.statuses)) return stored;
        if (!fs.existsSync(STATUS_PATH)) {
            console.warn("[MOLLY] ⚠️ No existe status.json.");

            return {
                interval: 30000,
                statuses: []
            };
        }

        const data = fs.readFileSync(
            STATUS_PATH,
            "utf8"
        );

        const status = JSON.parse(data);

        if (!Array.isArray(status.statuses)) {
            console.warn(
                "[MOLLY] ⚠️ status.json no contiene una lista válida de estados."
            );

            return {
                interval: 30000,
                statuses: []
            };
        }

        return status;

    } catch (error) {

        console.error(
            "[MOLLY] ❌ Error leyendo status.json:",
            error
        );

        return {
            interval: 30000,
            statuses: []
        };
    }
}

const statusConfig = await loadStatus();


// =========================================================
// 🔄 ROTACIÓN DE ESTADOS
// =========================================================

function startStatusRotation(client) {

    const statuses = statusConfig.statuses;

    if (!statuses.length) {
        console.warn(
            "[MOLLY] ⚠️ No hay estados configurados."
        );

        return;
    }

    let currentIndex = 0;

    function updateStatus() {

        const rawStatus = statuses[currentIndex];
        const status = typeof rawStatus === "string" ? { text: rawStatus, type: "Watching" } : rawStatus;
        const guildCount = client.guilds.cache.size;
        const memberCount = client.guilds.cache.reduce((sum, guild) => sum + (guild.memberCount || 0), 0);
        const text = String(status?.text || "")
            .replaceAll("{servers}", String(guildCount))
            .replaceAll("{members}", String(memberCount))
            .replaceAll("{users}", String(memberCount))
            .replaceAll("{uptime}", String(Math.floor(process.uptime() / 60)));

        if (!status || !text) {
            currentIndex++;

            if (currentIndex >= statuses.length) {
                currentIndex = 0;
            }

            return;
        }

        const activityType =
            ActivityType[status.type] ??
            ActivityType.Watching;

        client.user.setActivity(
            text,
            {
                type: activityType
            }
        );

        console.log(
            `[MOLLY] 🔄 Estado: ${status.type} ${text}`
        );

        currentIndex++;

        if (currentIndex >= statuses.length) {
            currentIndex = 0;
        }
    }

    // Mostrar el primer estado inmediatamente
    updateStatus();

    const interval =
        Number(statusConfig.interval) || 30000;

    setInterval(
        updateStatus,
        interval
    );
}


// =========================================================
// 🤖 CLIENTE DE DISCORD
// =========================================================

const client = new Client({

    intents: [

        GatewayIntentBits.Guilds,

        GatewayIntentBits.GuildMembers,

        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildInvites,

        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildModeration,
        // Discord-native AutoMod execution events.
        GatewayIntentBits.AutoModerationExecution,

        GatewayIntentBits.MessageContent,

        GatewayIntentBits.GuildMessageReactions

    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction]

});


// =========================================================
// 🌐 SERVIDOR EXPRESS
// =========================================================

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "10mb" }));

// Public website assets. Express serves public/index.html at /.
app.use(express.static(path.join(__dirname, "public"), {
    etag: true,
    maxAge: "1h",
    setHeaders(res, filePath) {
        const file = path.basename(filePath);
        if (["music-player.html", "music-player.js", "site-effects.js"].includes(file)) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
            res.setHeader("Pragma", "no-cache");
            res.setHeader("Expires", "0");
        }
    }
}));
mountWebPortal(app, client);

// Public status exposes only service availability, never secrets or internal diagnostics.
const PUBLIC_COMMANDS = [
    { name: "/help", description: "Abre la guía interactiva y explica las funciones de Molly." },
    { name: "/dashboard", description: "Abre el panel privado para administrar y personalizar el servidor." },
    { name: "/ping", description: "Muestra la latencia de Molly y su conexión con Discord." },
    { name: "/invite", description: "Genera un enlace para invitar a Molly a un servidor." },
    { name: "/profile", description: "Consulta el perfil, actividad e información pública de una persona." },
    { name: "/profile-customize", description: "Personaliza tu biografía, estado, avatar y banner del perfil." },
    { name: "/leaderboard", description: "Muestra la clasificación de experiencia del servidor." },
    { name: "/embed create", description: "Abre el editor visual para crear, previsualizar y publicar embeds." },
    { name: "/tickets", description: "Configura y publica el sistema de tickets con botones." },
    { name: "/verification setup", description: "Configura el sistema de verificación para nuevos miembros." },
    { name: "/security", description: "Consulta el estado de seguridad y los permisos del servidor." },
    { name: "/serverstatus", description: "Muestra estadísticas generales del servidor." },
    { name: "/bump", description: "Destaca el servidor en Molly Servers cuando esté disponible." },
    { name: "/imageurl", description: "Guarda una imagen adjunta en el canal privado y devuelve su enlace." }
];

app.get("/api/public-status", (_req, res) => {
    const ready = client.isReady();
    const online = ready && isDatabaseReady();
    const latencyMs = ready && Number.isFinite(client.ws.ping) ? Math.max(0, Math.round(client.ws.ping)) : null;
    const memberCount = ready
        ? client.guilds.cache.reduce((sum, guild) => sum + (Number(guild.memberCount) || 0), 0)
        : 0;
    const featuredCommand = PUBLIC_COMMANDS[Math.floor(Math.random() * PUBLIC_COMMANDS.length)];
    res.set("Cache-Control", "no-store, public");
    res.status(online ? 200 : 503).json({
        name: "Molly",
        status: online ? "online" : "starting",
        latencyMs,
        guildCount: ready ? client.guilds.cache.size : 0,
        memberCount,
        memberCountIsEstimate: true,
        uptimeSeconds: Math.floor(process.uptime()),
        avatarUrl: ready ? client.user.displayAvatarURL({ extension: "png", size: 256 }) : null,
        commandCount: PUBLIC_COMMANDS.length,
        commands: PUBLIC_COMMANDS,
        featuredCommand
    });
});

// Public release information drives the one-time update announcement in the website.
app.get("/api/public-release", (_req, res) => {
    try {
        const packageData = JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8"));
        const releases = JSON.parse(fs.readFileSync(path.join(__dirname, "release-notes.json"), "utf8"));
        const version = String(packageData.version || "0.0.0");
        const release = releases[version] || {};
        res.setHeader("Cache-Control", "no-store, public");
        res.json({
            version,
            title: String(release.title || "Molly se ha actualizado"),
            description: String(release.description || "Hay mejoras nuevas disponibles en Molly.")
        });
    } catch (error) {
        console.error("[MOLLY][RELEASE][PUBLIC]", error.message);
        res.status(503).json({ error: "Novedades no disponibles." });
    }
});

// The developer list is allowlisted in developers.json; visitors cannot self-assign badges.
app.get("/api/developers", async (_req, res) => {
    try {
        const configPath = path.join(__dirname, "developers.json");
        const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
        const developers = await Promise.all((config.developers || []).map(async developer => {
            let name = "Desarrollador de Molly";
            let avatar = null;
            if (client.isReady()) {
                try {
                    const user = await client.users.fetch(String(developer.id));
                    name = user.globalName || user.username;
                    avatar = user.displayAvatarURL({ extension: "png", size: 128 });
                } catch {
                    // Keep the verified entry visible even if Discord lookup is temporarily unavailable.
                }
            }
            return { name, avatar, badges: Array.isArray(developer.badges) ? developer.badges.filter(badge => ["verified","developer","security","molly-worker"].includes(badge)) : ["verified","developer"] };
        }));
        res.set("Cache-Control", "public, max-age=300");
        res.json({ developers });
    } catch (error) {
        console.error("[MOLLY] Error cargando el equipo público:", error);
        res.status(500).json({ error: "No se pudo cargar el equipo." });
    }
});

// Liveness: always returns 200 while the HTTP process is responding.
app.get("/health", (_req, res) => {
    res.status(200).json({
        name: "Molly",
        status: "alive",
        discord: client.isReady() ? "connected" : "starting",
        database: isDatabaseReady() ? "connected" : "starting",
        uptime: Math.floor(process.uptime())
    });
});

// Readiness: use this endpoint when you need to verify Discord and PostgreSQL.
app.get("/ready", (_req, res) => {
    const discordReady = client.isReady();
    const databaseReady = isDatabaseReady();
    const ready = discordReady && databaseReady;

    res.status(ready ? 200 : 503).json({
        name: "Molly",
        status: ready ? "ready" : "starting",
        discord: discordReady,
        database: databaseReady
    });
});

const httpServer = app.listen(PORT, () => {

    console.log(
        `[MOLLY] 🌐 Servidor activo en puerto ${PORT}`
    );

});


// =========================================================
// 🟢 BOT LISTO
// =========================================================


const MOLLY_INITIAL_SETUP_GUILD_ID = "1578155596480249927";
const MOLLY_INITIAL_SETUP_KEY = "molly-one-time-guild-setup-v1";

async function setupMollyInitialGuild(botClient) {
    if (!isDatabaseReady()) {
        console.warn("[MOLLY][GUILD-SETUP] PostgreSQL no está disponible; se pospone la configuración inicial.");
        return;
    }
    let saved = await getStoredJson(MOLLY_INITIAL_SETUP_KEY, {});
    if (saved?.completed === true && saved.guildId === MOLLY_INITIAL_SETUP_GUILD_ID) {
        console.log("[MOLLY][GUILD-SETUP] La configuración inicial ya fue completada; no se repetirá.");
        return;
    }
    const guild = await botClient.guilds.fetch(MOLLY_INITIAL_SETUP_GUILD_ID).catch(() => null);
    if (!guild) {
        console.warn("[MOLLY][GUILD-SETUP] Molly todavía no está en el servidor configurado. Se intentará de nuevo en el próximo inicio.");
        return;
    }
    const me = await guild.members.fetchMe().catch(() => null);
    const required = PermissionFlagsBits.ManageChannels | PermissionFlagsBits.ManageRoles | PermissionFlagsBits.ViewChannel | PermissionFlagsBits.SendMessages | PermissionFlagsBits.EmbedLinks;
    if (!me || !me.permissions.has(required)) {
        console.error("[MOLLY][GUILD-SETUP] Faltan permisos: Administrar canales, Administrar roles, Ver canales, Enviar mensajes e Insertar enlaces.");
        return;
    }
    saved = {
        ...saved,
        guildId: guild.id,
        roles: saved.roles || {},
        categories: saved.categories || {},
        channels: saved.channels || {},
        messages: saved.messages || {},
        startedAt: saved.startedAt || Date.now(),
        completed: false
    };
    const persist = async () => setStoredJson(MOLLY_INITIAL_SETUP_KEY, saved);
    try {
        await guild.roles.fetch();
        await guild.channels.fetch().catch(() => {});
        const roleSpecs = [
            { key: "team", name: "Molly Team", color: "#d98bd1", hoist: true },
            { key: "moderator", name: "Moderador", color: "#8b9cff", hoist: true },
            { key: "member", name: "Miembro", color: "#b99aff", hoist: false },
            { key: "updates", name: "Avisos", color: "#ff9ed2", hoist: false }
        ];
        for (const spec of roleSpecs) {
            let role = saved.roles[spec.key] ? await guild.roles.fetch(saved.roles[spec.key]).catch(() => null) : null;
            if (!role) role = guild.roles.cache.find(item => item.name === spec.name) || null;
            if (!role) role = await guild.roles.create({ name: spec.name, color: spec.color, hoist: spec.hoist, mentionable: false, permissions: [], reason: "Configuración inicial de Molly" });
            saved.roles[spec.key] = role.id;
            await persist();
        }

        const categories = [
            { key: "information", name: "♡ INFORMACIÓN" },
            { key: "community", name: "🌸 COMUNIDAD" },
            { key: "staff", name: "🛡️ EQUIPO" }
        ];
        for (const spec of categories) {
            let category = saved.categories[spec.key] ? await guild.channels.fetch(saved.categories[spec.key]).catch(() => null) : null;
            if (!category) category = guild.channels.cache.find(item => item.type === ChannelType.GuildCategory && item.name === spec.name) || null;
            if (!category) {
                const permissionOverwrites = spec.key === "staff" ? [
                    { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
                    { id: saved.roles.moderator, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
                    { id: saved.roles.team, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
                    { id: me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
                ] : [];
                category = await guild.channels.create({ name: spec.name, type: ChannelType.GuildCategory, permissionOverwrites, reason: "Organización inicial de Molly" });
            }
            saved.categories[spec.key] = category.id;
            await persist();
        }

        const channelSpecs = [
            { key: "welcome", name: "bienvenida", category: "information", topic: "Primeros pasos y bienvenida a la comunidad." },
            { key: "rules", name: "reglas", category: "information", topic: "Normas para mantener una comunidad agradable." },
            { key: "announcements", name: "anuncios", category: "information", topic: "Avisos importantes de la comunidad." },
            { key: "updates", name: "actualizaciones", category: "information", topic: "Novedades y mejoras de Molly." },
            { key: "general", name: "chat-general", category: "community", topic: "Conversá, compartí intereses y conocé a otras personas." },
            { key: "help", name: "ayuda", category: "community", topic: "Preguntas, dudas y ayuda entre miembros." },
            { key: "ideas", name: "sugerencias", category: "community", topic: "Ideas y propuestas para mejorar la comunidad." },
            { key: "fanarts", name: "fanarts", category: "community", topic: "Compartí ilustraciones y creaciones de la comunidad." },
            { key: "staffChat", name: "chat-equipo", category: "staff", topic: "Coordinación interna del equipo." },
            { key: "reports", name: "reportes", category: "staff", topic: "Seguimiento privado de reportes y moderación." },
            { key: "logs", name: "registro", category: "staff", topic: "Registro interno de actividad administrativa." }
        ];
        for (const spec of channelSpecs) {
            let channel = saved.channels[spec.key] ? await guild.channels.fetch(saved.channels[spec.key]).catch(() => null) : null;
            if (!channel) channel = guild.channels.cache.find(item => item.type === ChannelType.GuildText && item.name === spec.name && item.parentId === saved.categories[spec.category]) || null;
            if (!channel) channel = await guild.channels.create({
                name: spec.name,
                type: ChannelType.GuildText,
                parent: saved.categories[spec.category],
                ...(spec.category === "staff" ? { permissionOverwrites: [
                    { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
                    { id: saved.roles.moderator, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
                    { id: saved.roles.team, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
                    { id: me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
                ] } : {}),
                topic: spec.topic,
                reason: "Canales iniciales de Molly"
            });
            saved.channels[spec.key] = channel.id;
            await persist();
        }

        const imageBanner = "https://cdn.discordapp.com/attachments/1578097808995782769/1578103824646676520/molly-image-1796319670814.webp?ex=6b12fb37&is=6b11a9b7&hm=32f2d77cf03203570241c3c299966c53cf31b37add4f808d78f1390d2c26e901&";
        const imageCard = "https://cdn.discordapp.com/attachments/1578097808995782769/1578103654827696301/molly-image-1796319630563.webp?ex=6b12fb0f&is=6b11a98f&hm=350ab220ad444e0cb7712065a47932a4eeffc5286842e63bb843d715382b88be&";
        const messages = [
            { key: "welcome", channel: "welcome", title: "♡ ¡Bienvenidos!", description: "Este es un espacio para conversar, conocer gente, compartir intereses y pasar buenos momentos. Leé las reglas y presentate cuando quieras.", image: imageBanner },
            { key: "rules", channel: "rules", title: "📜 Reglas de la comunidad", description: "• Tratá a todas las personas con respeto.\n• Evitá el spam y las menciones innecesarias.\n• Publicá cada contenido en su canal correspondiente.\n• No compartas información privada de otras personas.\n• Seguí las indicaciones del equipo de moderación." },
            { key: "announcements", channel: "announcements", title: "🌸 Anuncios de la comunidad", description: "Este canal reúne avisos importantes, actividades y novedades de la comunidad.", image: imageCard },
            { key: "updates", channel: "updates", title: "✨ Actualizaciones de Molly", description: "Encontrá novedades, cambios y mejoras de Molly en la web oficial: https://mitty-stoz.onrender.com/info#novedades", image: imageBanner },
            { key: "general", channel: "general", title: "💬 ¡El chat está abierto!", description: "Compartí tus intereses, hablá de tus proyectos y conocé a las demás personas de la comunidad." },
            { key: "help", channel: "help", title: "🛟 ¿Necesitás ayuda?", description: "Contá qué estabas intentando hacer, qué esperabas que ocurriera y qué pasó. Así será más fácil ayudarte." },
            { key: "ideas", channel: "ideas", title: "💡 Sugerencias", description: "¿Tenés una idea para mejorar la comunidad? Compartila acá." },
            { key: "fanarts", channel: "fanarts", title: "🎨 Galería de la comunidad", description: "Compartí tus dibujos, diseños y creaciones. ¡Dale espacio al arte de la comunidad!" }
        ];
        for (const spec of messages) {
            if (saved.messages[spec.key]) continue;
            const channel = await guild.channels.fetch(saved.channels[spec.channel]).catch(() => null);
            if (!channel?.isTextBased()) continue;
            const embed = new EmbedBuilder().setColor(0xff9ed2).setTitle(spec.title).setDescription(spec.description).setFooter({ text: "Molly · Un mundo mejor para tu comunidad" }).setTimestamp();
            if (spec.image) embed.setImage(spec.image);
            const sent = await channel.send({ embeds: [embed] });
            saved.messages[spec.key] = sent.id;
            await persist();
        }

        saved.completed = true;
        saved.completedAt = Date.now();
        await persist();
        console.log("[MOLLY][GUILD-SETUP] Configuración inicial completada y guardada.", { guildId: guild.id, channels: Object.keys(saved.channels).length, roles: Object.keys(saved.roles).length });
    } catch (error) {
        saved.lastError = String(error?.message || error).slice(0, 500);
        await persist().catch(() => {});
        console.error("[MOLLY][GUILD-SETUP] La configuración no se completó; se conservaron los avances para continuar sin duplicar recursos.", error);
    }
}

client.once(
    Events.ClientReady,
    async readyClient => {

        console.log(
            `[MOLLY] 🐾 Conectado como ${readyClient.user.tag}`
        );

        // Initialize persistent PostgreSQL storage before starting feature services.
        await initializeDatabase();
        await setupMollyInitialGuild(readyClient);
        // Retire any old encrypted Spotify credentials left by the removed integration.
        await setStoredJson("molly-spotify-connection", null).catch(error => console.warn("[MOLLY] No se pudo limpiar la antigua conexión Spotify:", error.message));

        // =====================================================
        // 💾 CARGAR PERFILES
        // =====================================================

        try {

            await initializeProfiles();
            await loadPrefixConfig();

            console.log(
                "[MOLLY] 💾 Perfiles inicializados correctamente."
            );

        } catch (error) {

            console.error(
                "[MOLLY] ❌ Error inicializando perfiles:",
                error
            );

        }

        // =====================================================
        // 🔄 INICIAR ESTADOS
        // =====================================================

        startStatusRotation(readyClient);

        await detectUpdateDraft();
        await registerDashboard(readyClient);
        setRankupCallback(sendRankupMessage);
        startCommunityFeatures(readyClient);
        startEconomyEvents(readyClient);
        startServerTools(readyClient);
        await startEngagementTracking(readyClient);

        if (profileSyncInterval) clearInterval(profileSyncInterval);
        if (process.env.GITHUB_TOKEN) {
            profileSyncInterval = setInterval(() => {
                flushProfileToGitHub().catch(error => console.error("[MOLLY] Error sincronizando perfiles:", error));
            }, 60_000);
        }

        if (voiceXpInterval) clearInterval(voiceXpInterval);
        voiceXpInterval = setInterval(async () => {
            for (const guild of readyClient.guilds.cache.values()) {
                for (const member of guild.members.cache.values()) {
                    if (!member.user.bot && member.voice.channelId) {
                        try {
                            const xp = grantVoiceXp(member);
                            if (xp?.leveledUp) await sendRankupMessage(guild, member, xp);
                        } catch (error) { console.error("[MOLLY] Error otorgando XP de voz:", error); }
                    }
                }
            }
        }, 60_000);

    }
);


// =========================================================
// 💬 MENSAJES CON PREFIJO
// =========================================================

client.on(
    Events.MessageCreate,
    async message => {

        // Registrar interacciones publicadas por otros bots antes de ignorar sus mensajes.
        if (message.author.bot) {
            try { recordExternalInteraction(message); }
            catch (error) { console.error("[MOLLY] Error registrando interacción externa:", error); }
        }

        // Funciones de comunidad: actividad y confirmaciones de bump.
        try {
            // Exact-match automatic replies are processed independently for each server.
            const multiServerHandled = await handleMultiServerMessage(message);
            if (multiServerHandled) return;
            const serverToolsHandled = await handleServerToolsMessage(message);
            if (serverToolsHandled) return;
            const communityMessageHandled = await handleCommunityMessage(message);
            if (communityMessageHandled) return;
            await handleBumpMessage(message);
        } catch (error) {
            console.error("[MOLLY] Error en funciones de comunidad:", error);
        }

        if (!message.author.bot && message.guild) {
            try {
                recordServerMetric(message.guild.id, "messages").catch(error => console.error("[MOLLY] Error registrando estadística de mensajes:", error));
                recordEngagement(message.guild.id, message.author.id, "message");
                if (message.content.startsWith(getGuildPrefix(message.guild.id))) recordEngagement(message.guild.id, message.author.id, "command");
                const xp = grantMessageXp(message);
                if (xp?.leveledUp) {
                    await sendRankupMessage(message.guild, message.member || await message.guild.members.fetch(message.author.id), xp);
                }
            } catch (error) { console.error("[MOLLY] Error otorgando XP:", error); }
        }
        if (!message.author.bot && message.guild) {
            const activePrefix = getGuildPrefix(message.guild.id);
            const prefixCommand = message.content.startsWith(activePrefix) ? message.content.slice(activePrefix.length).trim().split(/\s+/)[0]?.toLowerCase() : "";
            if (["updates", "actualizaciones", "novedades"].includes(prefixCommand)) {
                try {
                    const packageData = JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8"));
                    const releases = JSON.parse(fs.readFileSync(path.join(__dirname, "release-notes.json"), "utf8"));
                    const version = String(packageData.version || "0.0.0");
                    const release = releases[version] || {};
                    const embed = new EmbedBuilder()
                        .setColor(0xff9ed2)
                        .setTitle("✨ " + String(release.title || "Novedades de Molly"))
                        .setDescription("**Versión " + version + "**\n" + String(release.description || "Hay mejoras nuevas disponibles en Molly.").slice(0, 3800))
                        .setFooter({ text: "Molly · Novedades oficiales" })
                        .setTimestamp();
                    await message.reply({ embeds: [embed] });
                } catch (error) {
                    console.error("[MOLLY][RELEASE][COMMAND]", error);
                    await message.reply("No pude cargar las novedades ahora. Intentá de nuevo en un momento.");
                }
                return;
            }
            if (prefixCommand === "recordatorio") {
                const status = getBumpReminderStatus(message.guild.id);
                const reply = !status.enabled
                    ? "Los recordatorios de bump están desactivados."
                    : !status.lastBumpAt
                        ? "Todavía no tengo un bump confirmado para este servidor."
                        : status.remainingMs > 0
                        ? "🔔 El próximo recordatorio llegará <t:" + Math.floor(status.dueAt / 1000) + ":R>."
                        : "🌷 Ya corresponde el recordatorio de bump. Si DISBOARD todavía no permite hacerlo, esperá a que confirme el próximo bump.";
                await message.reply(reply);
                return;
            }
            if (prefixCommand === "bump") {
                const result = await recordServerBump(message.guild.id, message.author.id, "discord");
                if (result.ok) {
                    await message.reply("🚀 ¡Bump realizado! Tu servidor quedó destacado en **Molly Servers**. Podés volver a hacerlo en 2 horas.");
                } else if (result.remainingMs) {
                    await message.reply("⏳ Este servidor ya hizo bump. Podés volver a hacerlo en " + Math.ceil(result.remainingMs / 60000) + " minutos.");
                } else if (result.error === "not_registered") {
                    await message.reply("🌷 Primero registrá este servidor en https://mitty-stoz.onrender.com/dashboard y después usá el bump.");
                } else {
                    await message.reply("Oops, no pude registrar el bump. Intentá de nuevo en un momento.");
                }
                return;
            }
            const previousAfk = ["afk","back","backafk","volver"].includes(prefixCommand) ? null : clearAfkStatus(message.guild.id, message.author.id);
            if (previousAfk) await message.reply("👋 ¡Bienvenido/a de vuelta! Tu estado AFK fue retirado.").catch(() => {});
            for (const user of message.mentions.users.values()) {
                if (user.bot || user.id === message.author.id) continue;
                const afk = getAfkStatus(message.guild.id, user.id);
                if (afk) {
                    const elapsed = Math.max(1, Math.floor((Date.now() - Number(afk.since || Date.now())) / 60000));
                    await message.reply("🌙 <@" + user.id + "> está AFK desde hace " + elapsed + " min. Motivo: " + afk.reason).catch(() => {});
                }
            }
        }

        // Economía: comandos propios, separados del sistema de lógica general.
        if (!message.author.bot && message.guild && message.content.startsWith(getGuildPrefix(message.guild.id))) {
            const economyContent = message.content.slice(getGuildPrefix(message.guild.id).length).trim().split(/\s+/);
            const economyCommand = (economyContent.shift() || "").toLowerCase();
            if (["prefix","prefijo"].includes(economyCommand)) { await message.reply("⚙️ Para cambiar el prefijo usa **/prefix**."); return; }
            try { if (await handleEconomyPrefix(message, economyCommand, economyContent)) return; }
            catch (error) { console.error("[MOLLY] Error en economía con prefijo:", error); await message.reply("❌ No pude completar esa acción económica.").catch(() => {}); return; }
        }

        // Ignorar otros bots para los comandos con prefijo.
        if (message.author.bot) return;

        const PREFIX = getGuildPrefix(message.guild?.id);
        if (!message.guild || !message.content.startsWith(PREFIX)) return;

        // =====================================================
        // ✂️ SEPARAR COMANDO Y ARGUMENTOS
        // =====================================================

        const content = message.content.slice(PREFIX.length).trim();

        if (!content) return;

        const parts =
            content.split(/\s+/);

        const commandName =
            parts.shift()?.toLowerCase();

        const args = parts;

        if (!commandName) return;
        if (["tickets", "ticket"].includes(commandName)) { await message.reply("🎟️ Para administrar tickets usa **/tickets**."); return; }
        if (["prefix", "prefijo"].includes(commandName)) { await message.reply("⚙️ Para administrar el prefijo usa **/prefix**."); return; }

        // =====================================================
        // ⚙️ EJECUTAR COMANDO
        // =====================================================

        try {

            await handleCommand(
                message,
                commandName,
                args
            );

        } catch (error) {

            console.error(
                "[MOLLY] ❌ Error ejecutando comando:",
                error
            );

        }

    }
);


client.on(Events.MessageReactionAdd, async (reaction, user) => {
    try { await handleInteractionRoleReaction(reaction, user, true); await handleMuseumReactionAdd(reaction, user); }
    catch (error) { console.error("[MOLLY] Error asignando interaction role:", error); }
});
client.on(Events.MessageReactionRemove, async (reaction, user) => {
    try { await handleInteractionRoleReaction(reaction, user, false); await handleMuseumReactionRemove(reaction, user); }
    catch (error) { console.error("[MOLLY] Error retirando interaction role:", error); }
});

client.on(Events.GuildMemberAdd, async member => {
    recordServerMetric(member.guild.id, "joins").catch(error => console.error("[MOLLY] Error registrando entrada:", error));
    try { await handleServerToolsMemberAdd(member); await handleGuildMemberAdd(member); await handleEngagementMemberAdd(member); await handleMultiServerMemberAdd(member); }
    catch (error) { console.error("[MOLLY] Error en bienvenida:", error); }
});
client.on(Events.GuildMemberRemove, async member => {
    recordServerMetric(member.guild.id, "leaves").catch(error => console.error("[MOLLY] Error registrando salida:", error));
    try { await handleServerToolsMemberRemove(member); await handleGuildMemberRemove(member); await handleEngagementMemberRemove(member); await handleMultiServerMemberRemove(member); }
    catch (error) { console.error("[MOLLY] Error en despedida:", error); }
});
client.on(Events.GuildBanAdd, async ban => {
    try { await handleServerToolsBanChange(ban.guild); } catch (error) { console.error("[MOLLY] Error actualizando contador de baneos:", error); }
});
client.on(Events.AutoModerationActionExecution, async execution => {
    try { await handleAutoModerationAction(execution); }
    catch (error) { console.error("[MOLLY] Error registrando una acción de AutoMod:", error); }
});

client.on(Events.GuildBanRemove, async ban => {
    try { await handleServerToolsBanChange(ban.guild); } catch (error) { console.error("[MOLLY] Error actualizando contador de baneos:", error); }
});
client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
    try { await handleServerToolsMemberUpdate(oldMember, newMember); await handleGuildMemberUpdate(oldMember, newMember); }
    catch (error) { console.error("[MOLLY] Error en roles de etiqueta/boost:", error); }
});

// =========================================================
// 🔘 INTERACCIONES DE DISCORD
// =========================================================

client.on(
    Events.InteractionCreate,
    async interaction => {

        try {
            if (interaction.isChatInputCommand() && ["bump", "recordatorio"].includes(interaction.commandName)) {
                if (!interaction.guild) {
                    await interaction.reply({ content: "Este comando funciona dentro de un servidor.", ephemeral: true });
                    return;
                }
                if (!isSlashCommandEnabled(interaction.guild.id, interaction.commandName)) {
                    await interaction.reply({ content: "Este comando está desactivado en este servidor.", ephemeral: true });
                    return;
                }
                if (interaction.commandName === "recordatorio") {
                    const status = getBumpReminderStatus(interaction.guild.id);
                    const reply = !status.enabled
                        ? "Los recordatorios de bump están desactivados."
                        : !status.lastBumpAt
                            ? "Todavía no tengo un bump confirmado para este servidor."
                            : status.remainingMs > 0
                            ? "🔔 El próximo recordatorio llegará <t:" + Math.floor(status.dueAt / 1000) + ":R>."
                            : "🌷 Ya corresponde el recordatorio de bump. Esperá la confirmación del servicio de bump para actualizarlo.";
                    await interaction.reply({ content: reply, ephemeral: true });
                    return;
                }
                const result = await recordServerBump(interaction.guild.id, interaction.user.id, "discord");
                if (result.ok) {
                    await interaction.reply({ content: "🚀 ¡Bump realizado! Tu servidor quedó destacado en **Molly Servers**. Podés volver a hacerlo en 2 horas.", ephemeral: true });
                } else if (result.remainingMs) {
                    await interaction.reply({ content: "⏳ Este servidor ya hizo bump. Podés volver a hacerlo en " + Math.ceil(result.remainingMs / 60000) + " minutos.", ephemeral: true });
                } else if (result.error === "not_registered") {
                    await interaction.reply({ content: "🌷 Primero registrá este servidor en https://mitty-stoz.onrender.com/dashboard y después usá el bump.", ephemeral: true });
                } else {
                    await interaction.reply({ content: "Oops, no pudimos registrar el bump. Intentá de nuevo en un momento.", ephemeral: true });
                }
                return;
            }
        } catch (error) {
            console.error("[MOLLY] Error en comando bump/recordatorio:", error);
            if (!interaction.replied && !interaction.deferred) await interaction.reply({ content: "Oops, parece que hubo algunos fallos. Intentá de nuevo.", ephemeral: true }).catch(() => {});
            return;
        }

        try {
            if (interaction.isChatInputCommand() && interaction.commandName !== "dashboard" &&
                !isSlashCommandEnabled(interaction.guildId, interaction.commandName)) {
                await interaction.reply({ content: "⚙️ Este comando está desactivado en este servidor. Un administrador puede activarlo desde /dashboard.", ephemeral: true });
                return;
            }
            if (interaction.isChatInputCommand() && interaction.guild) { try { recordEngagement(interaction.guild.id, interaction.user.id, "command"); } catch {} }
            const multiServerHandled = await handleMultiServerInteraction(interaction);
            if (multiServerHandled) return;
            const engagementHandled = await handleEngagementInteraction(interaction);
            if (engagementHandled) return;
            const engagementDashboardHandled = await handleEngagementDashboardInteraction(interaction);
            if (engagementDashboardHandled) return;
            const serverToolsHandled = await handleServerToolsSlash(interaction);
            if (serverToolsHandled) return;
            const ticketsHandled = await handleTicketsInteraction(interaction);
            if (ticketsHandled) return;
            const prefixHandled = await handlePrefixSlash(interaction);
            if (prefixHandled) return;
            const economyDashboardHandled = await handleEconomyDashboardInteraction(interaction);
            if (economyDashboardHandled) return;
            const socialHandled = await handleSocialInteraction(interaction);
            if (socialHandled) return;
            const embedModalHandled = await handleEmbedModalSubmit(interaction);
            if (embedModalHandled) return;
            const verificationHandled = await handleVerificationInteraction(interaction);
            if (verificationHandled) return;
            const autoReactHandled = await handleAutoReactInteraction(interaction);
            if (autoReactHandled) return;
            const handled = await handleDashboardInteraction(interaction);
            if (handled) return;
        } catch (error) {
            console.error("[MOLLY] Error en el dashboard:", error);
            if (!interaction.replied && !interaction.deferred) {
                await interaction.reply({ content: "No se pudo procesar esta acción del panel.", ephemeral: true }).catch(() => {});
            }
            return;
        }

        if (interaction.isChatInputCommand()) {
            try {
                const economyHandled = await handleEconomySlash(interaction);
                if (economyHandled) return;
                const handledSlash = await handleSlashCommand(interaction);
                if (handledSlash) return;
            } catch (error) {
                console.error("[MOLLY] Error ejecutando comando slash:", error);
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: "❌ Ocurrió un error al ejecutar este comando.", ephemeral: true }).catch(() => {});
                } else if (interaction.deferred) {
                    await interaction.editReply("❌ Ocurrió un error al ejecutar este comando.").catch(() => {});
                }
                return;
            }
        }

        // Menús y botones interactivos de la economía.
        try {
            if (await handleEconomyComponent(interaction)) return;
        } catch (error) {
            console.error("[MOLLY] Error en componente de economía:", error);
            if (!interaction.replied && !interaction.deferred) await interaction.reply({ content: "❌ No se pudo completar esta acción económica.", ephemeral: true }).catch(() => {});
            return;
        }

        // El resto del sistema existente sigue manejando sus botones.
        if (!(interaction.isButton() || interaction.isStringSelectMenu())) {
            return;
        }

        try {

            await handleButton(
                interaction
            );

        } catch (error) {

            console.error(
                "[MOLLY] ❌ Error manejando botón:",
                error
            );

            // =================================================
            // 🛡️ RESPUESTA DE SEGURIDAD
            // =================================================

            try {

                if (
                    interaction.replied ||
                    interaction.deferred
                ) {

                    await interaction.followUp({

                        content:
                            "❌ Ocurrió un error al procesar el botón.",

                        ephemeral: true

                    });

                } else {

                    await interaction.reply({

                        content:
                            "❌ Ocurrió un error al procesar el botón.",

                        ephemeral: true

                    });

                }

            } catch {
                // Discord ya pudo haber cerrado la interacción.
            }

        }

    }
);


// =========================================================
// 🔐 INICIAR SESIÓN
// =========================================================

let shutdownStarted = false;

async function gracefulShutdown(signal) {
    if (shutdownStarted) return;
    shutdownStarted = true;
    console.log(`[MOLLY] 🧹 Apagado ${signal}: guardando datos pendientes...`);

    if (profileSyncInterval) clearInterval(profileSyncInterval);
    if (voiceXpInterval) clearInterval(voiceXpInterval);

    // Detener los servicios periódicos únicamente durante el apagado.
    stopLogicBackgroundTasks();
    stopEconomyEvents();
    stopCommunityFeatures();
    stopServerTools();

    try { client.destroy(); } catch (error) {
        console.error("[MOLLY] Error cerrando Discord:", error);
    }

    const flushTasks = [
        ["perfiles e interacciones", flushLogicStorage],
        ["perfiles sociales y borradores", flushSocialStorage],
        ["embeds guardados", flushEmbedStorage],
        ["actividad de comunidad", flushEngagementStorage],
        ["configuración y estado de comunidad", flushCommunityStorage],
        ["tickets", flushTicketStorage],
        ["sincronización de perfil en GitHub", flushProfileToGitHub]
    ];

    const results = await Promise.allSettled(
        flushTasks.map(async ([name, flush]) => {
            await flush();
            console.log(`[MOLLY] 💾 ${name}: guardado finalizado.`);
        })
    );

    for (let i = 0; i < results.length; i++) {
        if (results[i].status === "rejected") {
            console.error(`[MOLLY] ❌ Error guardando ${flushTasks[i][0]}:`, results[i].reason);
        }
    }

    await new Promise(resolve => {
        if (!httpServer.listening) return resolve();
        httpServer.close(() => resolve());
    }).catch(() => {});

    try {
        await closeDatabase();
        console.log("[MOLLY] 🐾 PostgreSQL cerrado correctamente.");
    } catch (error) {
        console.error("[MOLLY] Error cerrando PostgreSQL:", error);
    }

    process.exit(results.some(result => result.status === "rejected") ? 1 : 0);
}

process.once("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.once("SIGINT", () => gracefulShutdown("SIGINT"));

client.login(TOKEN);


// =========================================================
// 📤 EXPORTACIONES
// =========================================================

export {
    client,
    OWNER_ID,
    GIF_TOKEN
};
