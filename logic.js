import { joinVoiceChannel, getVoiceConnection } from "@discordjs/voice";
// =========================================================
// 📦 IMPORTACIONES
// =========================================================

import {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} from "discord.js";

import fs from "fs";

import {
    loadProfileFromGitHub,
    markProfileDirty
} from "./githubStorage.js";

// =========================================================
// 📁 ARCHIVOS
// =========================================================

const INTERACTIONS_PATH = "./interactions.json";
const PROFILE_PATH = "./profile.json";
const UTILITY_PATH = "./utility.json";


// =========================================================
// 📄 CARGAR JSON
// =========================================================

function loadJSON(filePath, fallback = {}) {

    try {

        if (!fs.existsSync(filePath)) {
            return fallback;
        }

        return JSON.parse(
            fs.readFileSync(
                filePath,
                "utf8"
            )
        );

    } catch (error) {

        console.error(
            `[MOLLY] ❌ Error leyendo ${filePath}:`,
            error
        );

        return fallback;
    }
}


// =========================================================
// 💾 GUARDAR JSON
// =========================================================

function saveJSON(filePath, data) {

    try {

        fs.writeFileSync(
            filePath,
            JSON.stringify(
                data,
                null,
                4
            ),
            "utf8"
        );

        return true;

    } catch (error) {

        console.error(
            `[MOLLY] ❌ Error guardando ${filePath}:`,
            error
        );

        return false;
    }
}


// =========================================================
// ⚙️ CONFIGURACIONES
// =========================================================

let interactionsConfig =
    loadJSON(
        INTERACTIONS_PATH,
        {
            commands: {},
            settings: {}
        }
    );


let utilityConfig =
    loadJSON(
        UTILITY_PATH,
        {
            commands: {},
            settings: {}
        }
    );


// =========================================================
// 👤 DATOS DE USUARIOS
// =========================================================

let profiles =
    loadJSON(
        PROFILE_PATH,
        {
            users: {}
        }
    );


// =========================================================
// 🧱 PERFIL PREDETERMINADO
// =========================================================

function createDefaultProfile() {

    return {

        stars: 0,

        social: {
            status: "Soltero/a"
        },

        interactions: {

            given: {},

            received: {}
        },

        gifs: {

            sent: 0,

            received: 0
        },

        stats: {

            messages: 0,

            commands: 0,

            summaries: 0
        },

        guildStats: {}
    };
}


// =========================================================
// 🛡️ ASEGURAR PERFIL
// =========================================================

function ensureProfile(userId) {

    if (!profiles.users) {
        profiles.users = {};
    }


    if (!profiles.users[userId]) {

        profiles.users[userId] =
            createDefaultProfile();
    }


    const profile =
        profiles.users[userId];


    profile.stars ??= 0;


    profile.social ??= {};

    profile.social.status ??=
        "Soltero/a";


    profile.interactions ??= {};

    profile.interactions.given ??= {};

    profile.interactions.received ??= {};


    profile.gifs ??= {};

    profile.gifs.sent ??= 0;

    profile.gifs.received ??= 0;


    profile.stats ??= {};

    profile.stats.messages ??= 0;

    profile.stats.commands ??= 0;

    profile.stats.summaries ??= 0;
    profile.guildStats ??= {};

    return profile;
}


// =========================================================
// 💾 GUARDAR PERFILES
// =========================================================

function saveProfiles() {

    const saved =
        saveJSON(
            PROFILE_PATH,
            profiles
        );


    if (saved) {

        markProfileDirty();
    }


    return saved;
}


// =========================================================
// ☁️ RECUPERAR PERFILES DESDE GITHUB
// =========================================================

export async function initializeProfiles() {

    const remote =
        await loadProfileFromGitHub();


    if (!remote?.content) {

        console.log(
            "[MOLLY] 💾 Usando profile.json local."
        );

        return;
    }


    try {

        const remoteProfiles =
            JSON.parse(
                remote.content
            );


        if (
            remoteProfiles &&
            typeof remoteProfiles === "object"
        ) {

            profiles =
                remoteProfiles;


            saveJSON(
                PROFILE_PATH,
                profiles
            );


            console.log(
                "[MOLLY] ☁️ Perfil recuperado desde GitHub."
            );
        }

    } catch (error) {

        console.error(
            "[MOLLY] ❌ profile.json remoto inválido:",
            error
        );
    }
}


// =========================================================
// 👤 OBTENER PERFIL
// =========================================================

export function getProfile(userId) {

    return ensureProfile(userId);
}


// =========================================================
// 🔍 BUSCAR INTERACCIÓN
// =========================================================

export function findInteraction(commandName) {

    const commands =
        interactionsConfig.commands || {};


    const normalized =
        commandName.toLowerCase();


    if (commands[normalized]) {

        return {

            name: normalized,

            config:
                commands[normalized]
        };
    }


    for (
        const [name, config]
        of Object.entries(commands)
    ) {

        const aliases =
            config.aliases || [];


        if (
            aliases
                .map(
                    alias =>
                        alias.toLowerCase()
                )
                .includes(normalized)
        ) {

            return {

                name,

                config
            };
        }
    }


    return null;
}


// =========================================================
// 🔄 RECARGAR INTERACTIONS.JSON
// =========================================================

export function loadInteractions() {

    interactionsConfig =
        loadJSON(
            INTERACTIONS_PATH,
            {
                commands: {},
                settings: {}
            }
        );


    return interactionsConfig;
}


// =========================================================
// ➕ REGISTRAR INTERACCIÓN
// =========================================================

export function registerInteraction(
    userId,
    interactionName,
    targetId
) {

    const userProfile =
        ensureProfile(userId);


    const targetProfile =
        ensureProfile(targetId);


    userProfile
        .interactions
        .given[interactionName] ??= 0;


    userProfile
        .interactions
        .given[interactionName]++;


    targetProfile
        .interactions
        .received[interactionName] ??= 0;


    targetProfile
        .interactions
        .received[interactionName]++;


    userProfile.gifs.sent++;

    targetProfile.gifs.received++;


    saveProfiles();}

// XP por servidor: evita que los niveles se mezclen entre comunidades.
const xpCooldowns = new Map();
const XP_COOLDOWN_MS = 60_000;
export function xpNeeded(level) { return 100 + Math.max(0, Number(level) || 0) * 35; }

export function grantMessageXp(message) {
    if (!message.guild || message.author.bot || !message.content?.trim()) return null;
    const key = message.guild.id + ":" + message.author.id;
    const now = Date.now();
    if (now - (xpCooldowns.get(key) || 0) < XP_COOLDOWN_MS) return null;
    xpCooldowns.set(key, now);
    const profile = ensureProfile(message.author.id);
    const stats = profile.guildStats[message.guild.id] ||= { xp: 0, level: 0, messages: 0 };
    const oldLevel = Number(stats.level) || 0;
    const gained = 12 + Math.floor(Math.random() * 11);
    stats.xp = (Number(stats.xp) || 0) + gained;
    stats.messages = (Number(stats.messages) || 0) + 1;
    while (stats.xp >= xpNeeded(stats.level)) {
        stats.xp -= xpNeeded(stats.level);
        stats.level = (Number(stats.level) || 0) + 1;
    }
    profile.stats.messages = (Number(profile.stats.messages) || 0) + 1;
    saveProfiles();
    return { gained, level: stats.level, leveledUp: stats.level > oldLevel, xp: stats.xp, next: xpNeeded(stats.level) };
}

export function getGuildLeaderboard(guildId, limit = 10) {
    return Object.entries(profiles.users || {}).map(([userId, profile]) => ({ userId, ...(profile.guildStats?.[guildId] || {}) }))
        .filter(item => Number(item.level) > 0 || Number(item.xp) > 0)
        .sort((a, b) => (Number(b.level) - Number(a.level)) || (Number(b.xp) - Number(a.xp))).slice(0, limit);
}

// PARTE 2/3
// =========================================================


// =========================================================
// 🎞️ OBTENER GIF DE GIPHY
// =========================================================

async function getGif(search, interactionName = "") {
    const token = process.env.GIF_TOKEN || process.env.GIPHY_API_KEY;
    if (!token) {
        console.error("[MOLLY] Falta GIF_TOKEN; revisa la variable de entorno del hosting.");
        return null;
    }

    const actions = {
        hug:      { terms: /\b(hug|hugging|embrace)\b/i, avoid: /\b(kiss|slap|punch|kick)\b/i, queries: ["anime hug", "anime hugging", "anime embrace"] },
        pat:      { terms: /\b(headpat|head pat|patting|pats|pat)\b/i, avoid: /\b(slap|punch|kick|hit)\b/i, queries: ["anime headpat", "anime patting head", "anime pat"] },
        boop:     { terms: /\b(boop|nose boop)\b/i, avoid: /\b(kiss|slap|punch)\b/i, queries: ["anime boop", "anime nose boop"] },
        cuddle:   { terms: /\b(cuddle|cuddling|snuggle)\b/i, avoid: /\b(kiss|slap|punch)\b/i, queries: ["anime cuddle", "anime cuddling"] },
        poke:     { terms: /\b(poke|poking)\b/i, avoid: /\b(kiss|slap|punch|kick)\b/i, queries: ["anime poke", "anime poking"] },
        meow:     { terms: /\b(meow|meowing|cat)\b/i, avoid: /\b(kiss|slap|punch)\b/i, queries: ["anime meow", "anime cat meowing"] },
        wave:     { terms: /\b(wave|waving|hello)\b/i, avoid: /\b(kiss|slap|punch)\b/i, queries: ["anime waving", "anime wave hello"] },
        highfive: { terms: /\b(high.?five|highfive)\b/i, avoid: /\b(slap|punch|kick)\b/i, queries: ["anime high five", "anime highfive"] },
        dance:    { terms: /\b(dance|dancing)\b/i, avoid: /\b(kiss|slap|punch)\b/i, queries: ["anime dance", "anime dancing"] },
        happy:    { terms: /\b(happy|happiness|smile|excited)\b/i, avoid: /\b(sad|crying|angry)\b/i, queries: ["anime happy", "anime smiling"] },
        bonk:     { terms: /\b(bonk|bonking)\b/i, avoid: /\b(kiss|hug|cuddle)\b/i, queries: ["anime bonk", "anime bonking"] },
        snuggle:  { terms: /\b(snuggle|snuggling|cuddle)\b/i, avoid: /\b(kiss|slap|punch)\b/i, queries: ["anime snuggle", "anime snuggling"] },
        blep:     { terms: /\b(blep|tongue out)\b/i, avoid: /\b(kiss|slap|punch)\b/i, queries: ["anime blep", "anime tongue out"] },
        spin:     { terms: /\b(spin|spinning|twirl|twirling)\b/i, avoid: /\b(kiss|slap|punch)\b/i, queries: ["anime spin", "anime twirl"] },
        sleep:    { terms: /\b(sleep|sleeping|nap|napping)\b/i, avoid: /\b(kiss|slap|punch)\b/i, queries: ["anime sleeping", "anime nap"] },
        nom:      { terms: /\b(nom|eating|eat|snack)\b/i, avoid: /\b(kiss|slap|punch)\b/i, queries: ["anime nom", "anime eating"] }
    };

    const action = actions[String(interactionName).toLowerCase()];
    const queries = [...new Set([
        ...(action?.queries || []),
        search,
        `anime ${interactionName} gif`
    ].filter(Boolean))];

    try {
        for (const query of queries) {
            const url = new URL("https://api.giphy.com/v1/gifs/search");
            url.search = new URLSearchParams({
                api_key: token,
                q: query,
                rating: "g",
                limit: "50",
                lang: "en"
            }).toString();

            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 10000);
            let response;
            try {
                response = await fetch(url, {
                    method: "GET",
                    headers: { "User-Agent": "Molly Discord Bot/1.0" },
                    signal: controller.signal
                });
            } finally {
                clearTimeout(timeout);
            }

            if (!response.ok) {
                const error = new Error(`GIPHY respondió ${response.status}`);
                error.status = response.status;
                throw error;
            }

            const data = await response.json();
            const candidates = (data.data || []).map(item => {
                const tags = Array.isArray(item.tags) ? item.tags.join(" ") : "";
                const metadata = `${item.title || ""} ${item.slug || ""} ${tags}`.toLowerCase();
                const matches = action ? action.terms.test(metadata) : false;
                const excluded = action?.avoid?.test(metadata) || false;
                const imageUrl = item.images?.original?.url
                    || item.images?.downsized_large?.url
                    || item.images?.downsized?.url;
                return { imageUrl, metadata, matches, excluded };
            }).filter(item => item.imageUrl && !item.excluded);

            // Priorizar resultados etiquetados con la acción exacta. Si GIPHY no devuelve
            // etiquetas útiles, usar los resultados seguros de la búsqueda específica.
            const matched = candidates.filter(item => item.matches);
            const safeCandidates = matched.length ? matched : candidates;
            if (safeCandidates.length) {
                return safeCandidates[Math.floor(Math.random() * safeCandidates.length)].imageUrl;
            }
        }

        console.warn(`[MOLLY] GIPHY no devolvió un GIF etiquetado para la acción "${interactionName}".`);
        return null;
    } catch (error) {
        console.error("[MOLLY] Error obteniendo GIF de GIPHY:", error.message || error);
        return null;
    }
}

// =========================================================
// 🎯 OBTENER OBJETIVO DEL REPLY
// =========================================================

async function getTargetFromReply(message) {

    if (!message.reference?.messageId) {

        return null;
    }


    try {

        const replied =
            await message.channel.messages.fetch(
                message.reference.messageId
            );


        return replied.author;

    } catch {

        return null;
    }
}


// =========================================================
// 🧹 BORRAR MENSAJE DESPUÉS DE UN TIEMPO
// =========================================================

async function deleteAfter(
    message,
    time
) {

    if (!message) return;

    if (!time || time <= 0) return;


    setTimeout(
        async () => {

            try {

                await message.delete();

            } catch {}
        },
        time
    );
}


// =========================================================
// 📊 TOTAL DE INTERACCIONES
// =========================================================

function getInteractionTotal(data) {

    return Object.values(
        data || {}
    ).reduce(
        (total, value) =>
            total + Number(value || 0),
        0
    );
}


// =========================================================
// 📖 COMANDO HELP
// =========================================================

async function help(message) {

    const config =
        utilityConfig.commands?.help;


    if (
        !config ||
        !config.enabled
    ) {

        return;
    }


    const commands = [];


    // =====================================================
    // 🐾 INTERACCIONES
    // =====================================================

    for (
        const [name, command]
        of Object.entries(
            interactionsConfig.commands || {}
        )
    ) {

        if (!command.enabled) continue;


        commands.push(
            `${command.emoji || "🐾"} \`m;${name}\``
        );
    }


    // =====================================================
    // 📋 LISTA DE COMANDOS
    // =====================================================

    const embed =
        new EmbedBuilder()

            .setTitle(
                config.title ||
                "📖 Molly • Centro de Ayuda"
            )

            .setDescription(
                `${config.description || ""}\n\n` +
                commands.join("\n")
            );


    const sent =
        await message.reply({
            embeds: [embed]
        });


    const deleteTime =
        config.deleteAfter ??
        utilityConfig.settings?.deleteAfter ??
        300000;


    deleteAfter(
        sent,
        deleteTime
    );


    deleteAfter(
        message,
        deleteTime
    );
}


// =========================================================
// 📊 COMANDO INTERACTIONS
// =========================================================

async function interactions(
    message,
    target
) {

    const config =
        utilityConfig.commands?.interactions;


    if (
        !config ||
        !config.enabled
    ) {

        return;
    }


    const user =
        target ||
        message.author;


    const profileData =
        ensureProfile(
            user.id
        );


    const given =
        profileData
            .interactions
            .given || {};


    const received =
        profileData
            .interactions
            .received || {};


    // =====================================================
    // 📤 INTERACCIONES DADAS
    // =====================================================

    const givenLines =
        Object.entries(given)

            .filter(
                ([, count]) =>
                    Number(count) > 0
            )

            .map(
                ([name, count]) =>
                    `🐾 **${count}** de **${name}**`
            );


    // =====================================================
    // 📥 INTERACCIONES RECIBIDAS
    // =====================================================

    const receivedLines =
        Object.entries(received)

            .filter(
                ([, count]) =>
                    Number(count) > 0
            )

            .map(
                ([name, count]) =>
                    `🐾 **${count}** de **${name}**`
            );


    const givenText =
        givenLines.length
            ? givenLines.join("\n")
            : "Ninguna todavía.";


    const receivedText =
        receivedLines.length
            ? receivedLines.join("\n")
            : "Ninguna todavía.";


    // =====================================================
    // 📊 EMBED
    // =====================================================

    const embed =
        new EmbedBuilder()

            .setTitle(
                `${config.title || "📊 Estadísticas de Interacciones"} • ${user.username}`
            )

            .setThumbnail(
                user.displayAvatarURL({
                    size: 256
                })
            )

            .addFields(

                {
                    name: "📤 Ha dado",

                    value:
                        givenText,

                    inline: true
                },

                {
                    name: "📥 Ha recibido",

                    value:
                        receivedText,

                    inline: true
                },

                {
                    name: "📤 Total dadas",

                    value:
                        `${getInteractionTotal(given)}`,

                    inline: true
                },

                {
                    name: "📥 Total recibidas",

                    value:
                        `${getInteractionTotal(received)}`,

                    inline: true
                }
            );


    const sent =
        await message.reply({
            embeds: [embed]
        });


    const deleteTime =
        config.deleteAfter ??
        utilityConfig.settings?.deleteAfter ??
        300000;


    deleteAfter(
        sent,
        deleteTime
    );


    deleteAfter(
        message,
        deleteTime
    );
}


// =========================================================
// 👤 COMANDO PROFILE
// =========================================================

async function profile(
    message,
    target
) {

    const user =
        target ||
        message.author;


    const data =
        ensureProfile(
            user.id
        );


    const givenTotal =
        getInteractionTotal(
            data.interactions.given
        );


    const receivedTotal =
        getInteractionTotal(
            data.interactions.received
        );


    // =====================================================
    // 🪪 PERFIL
    // =====================================================

    const embed =
        new EmbedBuilder()

            .setTitle(
                `🐾 Perfil de ${user.username}`
            )

            .setThumbnail(
                user.displayAvatarURL({
                    size: 512
                })
            )

            .addFields(

                {
                    name: "⭐ Stars",

                    value:
                        `${data.stars}`,

                    inline: true
                },
                {
                    name: "⭐ Nivel",
                    value: String(data.guildStats?.[message.guild?.id]?.level ?? 0),
                    inline: true
                },
                {
                    name: "✨ XP",
                    value: String(data.guildStats?.[message.guild?.id]?.xp ?? 0),
                    inline: true
                },

                {
                    name: "💭 Estado",

                    value:
                        data.social.status,

                    inline: true
                },

                {
                    name: "📤 Interacciones dadas",

                    value:
                        `${givenTotal}`,

                    inline: true
                },

                {
                    name: "📥 Interacciones recibidas",

                    value:
                        `${receivedTotal}`,

                    inline: true
                },

                {
                    name: "🎞️ GIF enviados",

                    value:
                        `${data.gifs.sent}`,

                    inline: true
                },

                {
                    name: "🎞️ GIF recibidos",

                    value:
                        `${data.gifs.received}`,

                    inline: true
                },

                {
                    name: "💬 Mensajes",

                    value:
                        `${data.stats.messages}`,

                    inline: true
                },

                {
                    name: "⚙️ Comandos",

                    value:
                        `${data.stats.commands}`,

                    inline: true
                },

                {
                    name: "📝 Resúmenes",

                    value:
                        `${data.stats.summaries}`,

                    inline: true
                }
            );


    const sent =
        await message.reply({
            embeds: [embed]
        });


    deleteAfter(
        sent,
        300000
    );


    deleteAfter(
        message,
        300000
    );
}

// =========================================================
// 🐾 MOLLY • MOTOR UNIVERSAL
// PARTE 3/3
// =========================================================


// =========================================================
// 🐾 EJECUTAR INTERACCIÓN
// =========================================================

async function executeInteraction(
    message,
    interactionName,
    config,
    target
) {

    const settings =
        interactionsConfig.settings || {};


    if (!config.enabled) {
        return;
    }


    // =====================================================
    // 🎯 COMPROBAR REPLY
    // =====================================================

    if (
        settings.requireReply !== false &&
        !target
    ) {

        const reply =
            await message.reply(
                "🐾 Debes responder a un mensaje para usar esta interacción."
            );


        deleteAfter(
            reply,
            300000
        );

        return;
    }


    if (!target) {
        return;
    }


    // =====================================================
    // 🚫 EVITAR SELF
    // =====================================================

    if (
        settings.allowSelf === false &&
        target.id === message.author.id
    ) {

        const reply =
            await message.reply(
                "🐾 No puedes usar esta interacción contigo mismo."
            );


        deleteAfter(
            reply,
            300000
        );

        return;
    }


    // =====================================================
    // 🎞️ GIF
    // =====================================================

    const gif =
        await getGif(config.gif?.search || `anime ${interactionName}`, interactionName);


    if (!gif) {

        const reply =
            await message.reply(
                "🐾 No encontré un GIF para esta interacción."
            );


        deleteAfter(
            reply,
            300000
        );

        return;
    }


    // =====================================================
    // 📊 REGISTRAR ESTADÍSTICAS
    // =====================================================

    registerInteraction(
        message.author.id,
        interactionName,
        target.id
    );


    // =====================================================
    // 📝 TEXTO
    // =====================================================

    const actionText =
        config.texts?.action ||
        "interactuó con";


    const buttonText =
        config.texts?.button ||
        "🔄 Devolver";


    // =====================================================
    // 🖼️ EMBED
    // =====================================================

    const embed =
        new EmbedBuilder()

            .setDescription(
                `${config.emoji || "🐾"} **${message.author.username}** ${actionText} **${target.username}**`
            )

            .setImage(gif);


    // =====================================================
    // 🔘 BOTÓN DE RESPUESTA
    // =====================================================

    const button =
        new ButtonBuilder()

            .setCustomId(
                [
                    "molly",
                    "interaction",
                    interactionName,
                    message.author.id,
                    target.id,
                    Date.now()
                ].join("_")
            )

            .setLabel(
                buttonText
            )

            .setStyle(
                ButtonStyle.Secondary
            );


    const row =
        new ActionRowBuilder()
            .addComponents(button);


    // =====================================================
    // 📤 ENVIAR
    // =====================================================

    const sent =
        await message.channel.send({

            embeds: [
                embed
            ],

            components: [
                row
            ]
        });


    // =====================================================
    // 🧹 BORRAR EN 5 MINUTOS
    // =====================================================

    deleteAfter(
        sent,
        300000
    );


    deleteAfter(
        message,
        300000
    );
}


// =========================================================
// ⚙️ EJECUTAR COMANDO
// =========================================================

export async function handleCommand(
    message,
    commandName,
    args = []
) {

    const normalized =
        commandName.toLowerCase();


    // =====================================================
    // 📊 CONTAR COMANDO
    // =====================================================

    const authorProfile =
        ensureProfile(
            message.author.id
        );


    authorProfile.stats.commands++;


    saveProfiles();


    if (["imageurl", "imagen", "img"].includes(normalized)) {
        let imageUrl = message.attachments.find(item => item.contentType?.startsWith("image/"))?.url || null;
        if (!imageUrl && message.reference) {
            try {
                const replied = await message.fetchReference();
                imageUrl = replied.attachments.find(item => item.contentType?.startsWith("image/"))?.url
                    || replied.embeds.find(embed => embed.image?.url)?.image?.url
                    || replied.embeds.find(embed => embed.thumbnail?.url)?.thumbnail?.url
                    || null;
            } catch {}
        }
        if (!imageUrl) {
            await message.reply("📷 Adjuntá una imagen o respondé al mensaje que contiene la imagen y volvé a usar `m;imageurl`.");
        } else {
            await message.reply({ content: "🔗 Enlace directo de la imagen:\n" + imageUrl });
        }
        return;
    }

    if (["placeholders", "placeholder", "variables"].includes(normalized)) {
        const embed = new EmbedBuilder()
            .setTitle("🧩 Molly • Placeholders")
            .setDescription("Podés usar estas variables en mensajes automáticos y textos compatibles. Molly las reemplaza al enviar el mensaje.")
            .addFields(
                { name: "{server}", value: "Nombre del servidor", inline: true },
                { name: "{memberCount}", value: "Cantidad de miembros", inline: true },
                { name: "{channel}", value: "Canal donde se envía el mensaje", inline: true },
                { name: "{date}", value: "Fecha actual", inline: true },
                { name: "{time}", value: "Hora actual", inline: true },
                { name: "{role}", value: "Mención del rol configurado", inline: true },
                { name: "{member}", value: "Miembro relacionado con la acción", inline: true },
                { name: "{user}", value: "Alias de {member}", inline: true }
            )
            .setColor(0xE8A8D8)
            .setFooter({ text: "Molly • Ayuda de configuración" });
        await message.reply({ embeds: [embed] });
        return;
    }

    // =====================================================
    // 📖 HELP
    // =====================================================

    if (
        normalized === "help" ||
        normalized === "ayuda"
    ) {

        await help(message);

        return;
    }


    // =====================================================
    // 👤 PROFILE
    // =====================================================

    if (
        normalized === "profile" ||
        normalized === "perfil"
    ) {

        await profile(
            message,
            message.mentions.users.first() || null
        );

        return;
    }


    // =====================================================
    // 📊 INTERACTIONS
    // =====================================================

    if (
        normalized === "interactions" ||
        normalized === "stats" ||
        normalized === "estadisticas" ||
        normalized === "estadísticas"
    ) {

        await interactions(
            message,
            message.mentions.users.first() || null
        );

        return;
    }


    // =====================================================
    // 🐾 BUSCAR INTERACCIÓN
    // =====================================================

    const interaction =
        findInteraction(
            normalized
        );


    if (!interaction) {
        return;
    }


    // =====================================================
    // 🎯 OBTENER OBJETIVO
    // =====================================================

    const target =
        await getTargetFromReply(
            message
        );


    // =====================================================
    // 🐾 EJECUTAR
    // =====================================================

    await executeInteraction(
        message,
        interaction.name,
        interaction.config,
        target
    );
}



// =========================================================
// 🌐 COMANDOS SLASH
// =========================================================
export async function handleSlashCommand(interaction) {
    if (!interaction.isChatInputCommand()) return false;

    const command = interaction.commandName;
    const user = interaction.user;
    const authorProfile = ensureProfile(user.id);
    authorProfile.stats.commands++;
    saveProfiles();

    if (command === "placeholders") {
        const embed = new EmbedBuilder()
            .setTitle("🧩 Molly • Placeholders")
            .setDescription("Variables que podés usar en mensajes automáticos compatibles.")
            .addFields(
                { name: "{server}", value: "Nombre del servidor", inline: true },
                { name: "{memberCount}", value: "Cantidad de miembros", inline: true },
                { name: "{channel}", value: "Canal donde se envía", inline: true },
                { name: "{date}", value: "Fecha actual", inline: true },
                { name: "{time}", value: "Hora actual", inline: true },
                { name: "{role}", value: "Mención del rol configurado", inline: true },
                { name: "{member}", value: "Miembro relacionado", inline: true },
                { name: "{user}", value: "Alias de {member}", inline: true }
            ).setColor(0xE8A8D8);
        await interaction.reply({ embeds: [embed], ephemeral: true });
        return true;
    }
    if (command === "imageurl") {
        const attachment = interaction.options.getAttachment("archivo");
        const imageUrl = attachment?.contentType?.startsWith("image/") ? attachment.url : null;
        if (!imageUrl) {
            await interaction.reply({ content: "Adjuntá una imagen con el comando para obtener su enlace directo.", ephemeral: true });
        } else {
            await interaction.reply({ content: "🔗 " + imageUrl, ephemeral: true });
        }
        return true;
    }

    if (command === "voice") {
        if (!interaction.guild) { await interaction.reply({ content: "Este comando solo funciona en un servidor.", ephemeral: true }); return true; }
        const action = interaction.options.getSubcommand();
        if (action === "leave") {
            const connection = getVoiceConnection(interaction.guild.id);
            if (!connection) { await interaction.reply({ content: "No estoy conectada a ningún canal de voz.", ephemeral: true }); return true; }
            connection.destroy();
            await interaction.reply({ content: "👋 Molly salió del canal de voz.", ephemeral: true });
            return true;
        }
        const guildMember = await interaction.guild.members.fetch(user.id);
        const memberChannel = guildMember.voice.channel;
        if (!memberChannel) { await interaction.reply({ content: "Primero entra a un canal de voz.", ephemeral: true }); return true; }
        const botMember = await interaction.guild.members.fetchMe();
        const permissions = memberChannel.permissionsFor(botMember);
        if (!permissions?.has(["Connect", "ViewChannel"])) { await interaction.reply({ content: "No tengo permiso para entrar a ese canal.", ephemeral: true }); return true; }
        joinVoiceChannel({ channelId: memberChannel.id, guildId: interaction.guild.id, adapterCreator: interaction.guild.voiceAdapterCreator, selfDeaf: true });
        await interaction.reply({ content: "🔊 Molly se unió a **" + memberChannel.name + "**. Por ahora puedo permanecer conectada; no reproduce audio.", ephemeral: true });
        return true;
    }
    if (command === "invite") {
        const permissions = interaction.options.getString("permisos") === "admin" ? "8" : "274878221376";
        const inviteUrl = interaction.client.generateInvite({ scopes: ["bot", "applications.commands"], permissions });
        await interaction.reply({ content: "🐾 ¡Invita a Molly a tu servidor!\\n" + inviteUrl, ephemeral: true });
        return true;
    }
    if (command === "leaderboard") {
        if (!interaction.guild) { await interaction.reply({ content: "Este comando solo funciona en servidores.", ephemeral: true }); return true; }
        const rows = getGuildLeaderboard(interaction.guild.id, 10);
        const description = rows.length ? rows.map((item, index) => "**" + (index + 1) + ".** <@" + item.userId + "> — Nivel **" + item.level + "** · " + item.xp + " XP").join("\n") : "Todavía no hay experiencia registrada en este servidor.";
        await interaction.reply({ embeds: [new EmbedBuilder().setTitle("🏆 Molly • Clasificación XP").setDescription(description).setColor(0xE8A8D8)], ephemeral: true });
        return true;
    }
    if (command === "ping") {
        await interaction.reply({ content: `🏓 Pong: ${Math.round(interaction.client.ws.ping)} ms`, ephemeral: true });
        return true;
    }

    if (command === "help") {
        const enabled = Object.entries(interactionsConfig.commands || {})
            .filter(([, item]) => item.enabled)
            .map(([name, item]) => `${item.emoji || "🐾"} ` + `/interact ${name}`);
        const embed = new EmbedBuilder()
            .setTitle(utilityConfig.commands?.help?.title || "📖 Molly • Centro de Ayuda")
            .setDescription("**Comandos principales**\n/help · /profile · /interactions · /ping\n/dashboard · /embed create · /security · /bump · /invite · /voice · /autoreact · /webpage · /placeholders · /imageurl\n\n**Interacciones**\n" + (enabled.join("\n") || "No hay interacciones activas."))
            .setColor(0xE8A8D8);
        await interaction.reply({ embeds: [embed], ephemeral: true });
        return true;
    }

    if (command === "profile" || command === "interactions") {
        const target = interaction.options.getUser("usuario") || user;
        const data = ensureProfile(target.id);
        const total = values => Object.values(values || {}).reduce((sum, value) => sum + Number(value || 0), 0);
        const embed = command === "profile"
            ? new EmbedBuilder().setTitle(`🐾 Perfil de ${target.username}`).setThumbnail(target.displayAvatarURL({ size: 512 })).addFields(
                { name: "⭐ Stars", value: String(data.stars), inline: true },
                { name: "⭐ Nivel", value: String(data.guildStats?.[interaction.guildId]?.level ?? 0), inline: true },
                { name: "✨ XP", value: String(data.guildStats?.[interaction.guildId]?.xp ?? 0), inline: true },
                { name: "💭 Estado", value: data.social.status, inline: true },
                { name: "📤 Interacciones dadas", value: String(total(data.interactions.given)), inline: true },
                { name: "📥 Interacciones recibidas", value: String(total(data.interactions.received)), inline: true },
                { name: "🎞️ GIF enviados", value: String(data.gifs.sent), inline: true },
                { name: "🎞️ GIF recibidos", value: String(data.gifs.received), inline: true },
                { name: "💬 Mensajes", value: String(data.stats.messages), inline: true },
                { name: "⚙️ Comandos", value: String(data.stats.commands), inline: true },
                { name: "📝 Resúmenes", value: String(data.stats.summaries), inline: true }
            ).setColor(0xE8A8D8)
            : new EmbedBuilder().setTitle(`📊 Interacciones • ${target.username}`).setThumbnail(target.displayAvatarURL({ size: 256 })).addFields(
                { name: "📤 Ha dado", value: Object.entries(data.interactions.given || {}).filter(([,n]) => n > 0).map(([name,n]) => `🐾 **${n}** de **${name}**`).join("\n") || "Ninguna todavía.", inline: true },
                { name: "📥 Ha recibido", value: Object.entries(data.interactions.received || {}).filter(([,n]) => n > 0).map(([name,n]) => `🐾 **${n}** de **${name}**`).join("\n") || "Ninguna todavía.", inline: true },
                { name: "Total dadas", value: String(total(data.interactions.given)), inline: true },
                { name: "Total recibidas", value: String(total(data.interactions.received)), inline: true }
            ).setColor(0xE8A8D8);
        await interaction.reply({ embeds: [embed] });
        return true;
    }

    if (command === "embed") {
        const subcommand = interaction.options.getSubcommand(false);
        if (subcommand && subcommand !== "create") {
            await interaction.reply({ content: "Usa /embed create para abrir el creador de embeds.", ephemeral: true });
            return true;
        }
        const title = interaction.options.getString("titulo", true);
        const description = interaction.options.getString("descripcion");
        const colorInput = interaction.options.getString("color");
        const imageInput = interaction.options.getString("imagen");
        const thumbnailInput = interaction.options.getString("miniatura");
        const author = interaction.options.getString("autor");
        const authorIconInput = interaction.options.getString("icono_autor");
        const footer = interaction.options.getString("pie");
        const footerIconInput = interaction.options.getString("icono_pie");
        const linkInput = interaction.options.getString("enlace");
        const fieldsInput = interaction.options.getString("campos");
        const timestamp = interaction.options.getBoolean("timestamp") ?? false;

        const parseHttpUrl = value => {
            if (!value) return null;
            try {
                const parsed = new URL(value);
                return ["http:", "https:"].includes(parsed.protocol) ? parsed.toString() : null;
            } catch {
                return null;
            }
        };
        const colorText = (colorInput || "#E8A8D8").replace(/^#/, "");
        if (!/^[0-9a-fA-F]{6}$/.test(colorText)) {
            await interaction.reply({ content: "El color debe ser hexadecimal, por ejemplo #E8A8D8.", ephemeral: true });
            return true;
        }

        const image = parseHttpUrl(imageInput);
        const thumbnail = parseHttpUrl(thumbnailInput);
        const authorIcon = parseHttpUrl(authorIconInput);
        const footerIcon = parseHttpUrl(footerIconInput);
        const link = parseHttpUrl(linkInput);
        if ([imageInput, thumbnailInput, authorIconInput, footerIconInput, linkInput].some(value => value && !parseHttpUrl(value))) {
            await interaction.reply({ content: "Uno de los enlaces no es válido. Usa una dirección HTTP o HTTPS.", ephemeral: true });
            return true;
        }

        const embed = new EmbedBuilder()
            .setTitle(title.slice(0, 256))
            .setColor(parseInt(colorText, 16));
        if (description) embed.setDescription(description.slice(0, 4096));
        if (link) embed.setURL(link);
        if (image) embed.setImage(image);
        if (thumbnail) embed.setThumbnail(thumbnail);
        if (author) embed.setAuthor({ name: author.slice(0, 256), ...(authorIcon ? { iconURL: authorIcon } : {}) });
        if (footer) embed.setFooter({ text: footer.slice(0, 2048), ...(footerIcon ? { iconURL: footerIcon } : {}) });
        if (timestamp) embed.setTimestamp();

        if (fieldsInput) {
            const fields = fieldsInput.split(/\r?\n/).filter(Boolean).slice(0, 25).map(line => {
                const [name, ...rest] = line.split("|").map(part => part.trim());
                const inline = /^(inline|true|sí|si)$/i.test(rest[1] || "");
                const value = rest[0] || "";
                return name && value ? { name: name.slice(0, 256), value: value.slice(0, 1024), inline } : null;
            }).filter(Boolean);
            if (fields.length) embed.addFields(fields);
        }

        await interaction.reply({ embeds: [embed] });
        return true;
    }

    if (command === "security") {
        const guild = interaction.guild;
        const embed = new EmbedBuilder().setTitle("🛡️ Molly • Seguridad")
            .setDescription(guild
                ? `Nivel de verificación: **${guild.verificationLevel}**\nFiltro de contenido explícito: **${guild.explicitContentFilter}**\nNivel MFA del servidor: **${guild.mfaLevel}**\nPermiso Gestionar servidor: **${interaction.memberPermissions?.has("ManageGuild") ? "Sí" : "No"}**`
                : "Este comando solo está disponible dentro de un servidor.")
            .setColor(0xE8A8D8);
        await interaction.reply({ embeds: [embed], ephemeral: true });
        return true;
    }

    if (command === "bump") {
        let state = {};
        let config = {};
        try { state = JSON.parse(fs.readFileSync("./community-state.json", "utf8")); } catch {}
        try { config = JSON.parse(fs.readFileSync("./community-config.json", "utf8")); } catch {}
        const last = Number(state.lastBumpAt || 0);
        const wait = Number(config.bump?.reminderMinutes || 120) * 60000;
        const remaining = last ? Math.max(0, last + wait - Date.now()) : null;
        const status = !last ? "Todavía no hay un bump registrado." : remaining > 0
            ? `Último bump: <t:${Math.floor(last / 1000)}:R>\nRecordatorio estimado: <t:${Math.floor((last + wait) / 1000)}:R>`
            : `Último bump: <t:${Math.floor(last / 1000)}:R>\nYa debería estar disponible el siguiente bump.`;
        await interaction.reply({ embeds: [new EmbedBuilder().setTitle("🔔 Molly • Bump").setDescription(status).setColor(0xE8A8D8)], ephemeral: true });
        return true;
    }

    if (command === "interact") {
        const action = interaction.options.getString("accion", true).toLowerCase();
        const target = interaction.options.getUser("usuario", true);
        const found = findInteraction(action);
        if (!found?.config?.enabled) {
            await interaction.reply({ content: "Esa interacción no está disponible.", ephemeral: true });
            return true;
        }
        if (target.id === user.id && interactionsConfig.settings?.allowSelf === false) {
            await interaction.reply({ content: "🐾 No puedes usar esta interacción contigo mismo.", ephemeral: true });
            return true;
        }
        await interaction.deferReply();
        const gif = await getGif(found.config.gif?.search || `anime ${found.name}`, found.name);
        if (!gif) {
            await interaction.editReply("🐾 No encontré un GIF adecuado para esta interacción.");
            return true;
        }
        registerInteraction(user.id, found.name, target.id);
        const embed = new EmbedBuilder()
            .setDescription(`${found.config.emoji || "🐾"} **${user.username}** ${found.config.texts?.action || "interactuó con"} **${target.username}**`)
            .setImage(gif);
        const button = new ButtonBuilder()
            .setCustomId(["molly","interaction",found.name,user.id,target.id,Date.now()].join("_"))
            .setLabel(found.config.texts?.button || "🔄 Devolver")
            .setStyle(ButtonStyle.Secondary);
        await interaction.editReply({ embeds: [embed], components: [new ActionRowBuilder().addComponents(button)] });
        return true;
    }

    return false;
}

// =========================================================
// 🔘 MANEJAR BOTONES
// =========================================================

export async function handleButton(
    interaction
) {

    const parts =
        interaction.customId.split("_");


    // =====================================================
    // 🔎 COMPROBAR BOTÓN MOLLY
    // =====================================================

    if (
        !["mitty", "molly"].includes(parts[0]) ||
        parts[1] !== "interaction"
    ) {

        return;
    }


    const interactionName =
        parts[2];


    const authorId =
        parts[3];


    const targetId =
        parts[4];


    const timestamp =
        Number(parts[5]);


    // =====================================================
    // ⏱️ EXPIRACIÓN
    // =====================================================

    const expiration =
        Number(
            interactionsConfig
                .settings
                ?.buttonExpiration
        ) || 120000;


    if (
        Date.now() - timestamp >
        expiration
    ) {

        await interaction.reply({

            content:
                "⏱️ Este botón ya expiró.",

            ephemeral: true
        });

        return;
    }


    // =====================================================
    // 🎯 SOLO EL DESTINATARIO
    // =====================================================

    if (
        interaction.user.id !== targetId
    ) {

        await interaction.reply({

            content:
                "🐾 Este botón no es para ti.",

            ephemeral: true
        });

        return;
    }


    // =====================================================
    // ⚙️ CONFIGURACIÓN
    // =====================================================

    const config =
        interactionsConfig
            .commands
            ?.[interactionName];


    if (
        !config ||
        !config.enabled
    ) {

        await interaction.reply({

            content:
                "❌ Esta interacción ya no está disponible.",

            ephemeral: true
        });

        return;
    }


    // =====================================================
    // 🎞️ GIF DE RESPUESTA
    // =====================================================

    const gif =
        await getGif(config.gif?.search || `anime ${interactionName}`, interactionName);


    if (!gif) {

        await interaction.reply({

            content:
                "🐾 No encontré un GIF para responder.",

            ephemeral: true
        });

        return;
    }


    // =====================================================
    // 📊 REGISTRAR RESPUESTA
    // =====================================================

    registerInteraction(
        interaction.user.id,
        interactionName,
        authorId
    );


    // =====================================================
    // 📝 TEXTO DE RESPUESTA
    // =====================================================

    const returnText =
        config.texts?.return ||
        "respondió a";


    // =====================================================
    // 🖼️ NUEVO EMBED
    // =====================================================

    const embed =
        new EmbedBuilder()

            .setDescription(
                `${config.emoji || "🐾"} **${interaction.user.username}** ${returnText} **<@${authorId}>**`
            )

            .setImage(gif);


    // =====================================================
    // 🔒 BOTÓN DESACTIVADO
    // =====================================================

    const disabledButton =
        new ButtonBuilder()

            .setCustomId(
                interaction.customId
            )

            .setLabel(
                config.texts?.button ||
                "🔄 Responder"
            )

            .setStyle(
                ButtonStyle.Secondary
            )

            .setDisabled(true);


    const row =
        new ActionRowBuilder()
            .addComponents(
                disabledButton
            );


    // =====================================================
    // ✏️ ACTUALIZAR MENSAJE
    // =====================================================

    try {

        await interaction.update({

            embeds: [
                embed
            ],

            components: [
                row
            ]
        });

    } catch (error) {

        console.error(
            "[MOLLY] ❌ Error actualizando interacción:",
            error
        );
    }
}


// =========================================================
// ☁️ GUARDADO AUTOMÁTICO
// =========================================================

const saveInterval =
    Number(
        process.env.SAVE_INTERVAL
    ) || 30000;


setInterval(
    async () => {

        try {

            const {
                flushProfileToGitHub
            } = await import(
                "./githubStorage.js"
            );


            await flushProfileToGitHub();

        } catch (error) {

            console.error(
                "[MOLLY] ❌ Error en guardado automático:",
                error
            );
        }

    },
    saveInterval
);


// =========================================================
// 📤 EXPORTACIONES
// =========================================================

export {
    saveProfiles
};
