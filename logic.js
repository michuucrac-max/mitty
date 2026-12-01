import { joinVoiceChannel, getVoiceConnection } from "@discordjs/voice";
// =========================================================
// 📦 IMPORTACIONES
// =========================================================

import {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} from "discord.js";

import fs from "fs";

import {
    loadProfileFromGitHub,
    markProfileDirty
} from "./githubStorage.js";
import { saveEmbedTemplate } from "./embedStorage.js";
import { getSocialProfile, isFollowing } from "./socialFeatures.js";
import { getEconomyProfileSummary } from "./economyFeatures.js";

// =========================================================
// 📁 ARCHIVOS
// =========================================================

const INTERACTIONS_PATH = "./interactions.json";
const EXTERNAL_INTERACTIONS_PATH = "./external-interactions.json";
const PROFILE_PATH = "./profile.json";
const UTILITY_PATH = "./utility.json";
const embedDrafts = new Map();



function applyInteractionPlaceholders(template, guild, channel, member, target) {
    const values = {
        server: guild?.name || "",
        memberCount: String(guild?.memberCount ?? 0),
        channel: channel?.name ? "#" + channel.name : "",
        member: member ? "<@" + member.id + ">" : "",
        user: member ? "<@" + member.id + ">" : "",
        author: member?.username || "",
        target: target ? "<@" + target.id + ">" : "",
        targetName: target?.username || "",
        date: new Date().toLocaleDateString("es-CO"),
        time: new Date().toLocaleTimeString("es-CO", {hour:"2-digit",minute:"2-digit"})
    };
    return String(template || "").replace(/\{(server|memberCount|channel|member|user|author|target|targetName|date|time)\}/gi,(match,key)=>values[key] ?? match);
}

const HELP_PAGES = [
{title:"Inicio y perfiles",description:"**/help** — Abre esta guía. Elegí una sección y avanzá o retrocedé con las flechas.\n**/dashboard** — Abre el panel privado de configuración; requiere Gestionar servidor.\n**/profile [usuario]** — Muestra el perfil público por categorías: Resumen, Interacciones, Multimedia, Actividad y Economía. Incluye biografía, estado y seguidores.\n**/profile-customize** — Edita la biografía, estado, color, avatar y banner de tu perfil público.\n**/ping** — Comprueba la latencia de Molly y de Discord.\n**/invite [permisos]** — Genera un enlace para invitar a Molly; elegí permisos recomendados o administrador.\n**/imageurl [archivo]** — Devuelve el enlace directo de una imagen adjunta."},
{title:"Interacciones y multimedia",description:"Molly detecta automáticamente acciones como hug, kiss, pat, boop, poke, cuddle, wave y otras cuando aparecen en mensajes de otros bots con dos usuarios mencionados. Registra quién inició la acción, quién la recibió y qué bot la publicó.\\nLos datos se guardan en los perfiles y en external-interactions.json; la categoría **Interacciones** de /profile muestra los totales.\\n\\n**/voice join** — Hace que Molly se una a tu canal de voz. No reproduce audio.\\n**/voice leave** — Hace que Molly salga del canal de voz.\\n**/placeholders** — Lista las variables que pueden usarse en mensajes automáticos."},
{title:"Experiencia y niveles",description:"**/leaderboard** — Muestra la clasificación de XP del servidor.\n**/rankup set** — Configura el canal y el mensaje que se publica al subir de nivel. Admite texto o embed.\n**/rankup disable** — Desactiva los anuncios de nivel sin borrar las recompensas.\n**/rankup reward-add** — Entrega un rol al alcanzar un nivel.\n**/rankup reward-remove** — Quita una recompensa de nivel.\n**/rankup multiplier** — Activa un multiplicador de XP temporal de x1 a x10.\n**/rankup multiplier-off** — Vuelve a XP x1.\n**/rankup recover** — Recupera niveles leyendo los anuncios del bot anterior en un canal.\n\nTambién podés consultar tu nivel con m;rank y el ranking con m;top."},
{title:"Comunidad y mensajes automáticos",description:"**/community set** — Configura canales y mensajes de bienvenida, despedida, boosts y registros. Desde /dashboard → Comunidad también podés elegir embeds guardados con una lista. Podés usar texto o título y descripción de embed. Para mencionar un rol, elegilo en /dashboard → Comunidad y escribí {role} o @(rol).\n**/community status** — Muestra la configuración actual.\n**/community thoughts** — Configura los consejos aleatorios de Molly.\n**/alliance add** — Guarda una alianza con nombre, invitación HTTPS, descripción y un rol opcional para mencionar con {role} o @(rol).\n**/alliance remove** — Elimina una alianza por su nombre.\n**/alliance list** — Muestra las alianzas guardadas.\n**/alliance announce** — Publica una alianza en un canal.\n**/giveaway start** — Publica un sorteo con premio, duración y cantidad de ganadores.\n**/giveaway end** — Finaliza un sorteo usando el ID del mensaje.\n\nPara configurar todo de forma visual, abrí /dashboard → Comunidad."},
{title:"Seguridad y administración",description:"**/verification setup** — Configura el canal y los roles del CAPTCHA.\n**/verification disable** — Desactiva la verificación.\n**/verification status** — Consulta su estado.\n**/security** — Consulta Honeypot, anti-spam y permisos del canal protegido.\n**/molly-customize** — Cambia el nombre, avatar o banner de Molly solo en este servidor.\n**/security-config set** — Configura anti-spam, canal trampa, acción (ban o solo borrar) y días de historial que se eliminarán.\\n**/tickets setup** — Publica un panel de tickets con categorías, canales privados y registro de aperturas y cierres.\n**/tagrole set** — Elige el rol que se asigna a miembros con la etiqueta del servidor activa.\n**/tagrole disable** — Desactiva esa asignación automática.\n**/ban usuario [motivo]** — Banea a un miembro.\n**/unban usuario_id [motivo]** — Retira un baneo.\n**/purge cantidad** — Elimina entre 1 y 100 mensajes recientes.\n**/purgeall** — Limpia hasta 1000 mensajes del canal actual.\n**/interactionrole add** — Vincula una reacción de un mensaje con un rol.\n**/interactionrole remove** — Elimina esa vinculación.\n**/interactionrole list** — Lista las reglas configuradas.\n**/embed create** — Abre el creador visual de embeds. Usa **Guardar plantilla** para conservarlo y reutilizarlo desde /dashboard → Comunidad.\n**/embed edit mensaje** — Edita un embed publicado por Molly usando el ID del mensaje.\n**/embed delete mensaje** — Elimina un embed publicado por Molly.\n**/autoreact add** — Vincula una palabra o frase con un emoji automático.\n**/autoreact remove** — Elimina una autorreacción.\n**/autoreact list** — Lista las autorreacciones guardadas.\n**/security-config status** — Consulta los ajustes de seguridad.\n**/bump** — Consulta el estado del recordatorio de bump.\n**/updates subscribe** — Recibe novedades de Molly por mensaje privado.\n**/updates unsubscribe** — Cancela la suscripción a las novedades.\n**/updates publish** — Publica el borrador pendiente; solo los dos usuarios autorizados pueden usarlo.\n\nLos comandos administrativos requieren los permisos correspondientes."},
{title:"Economía de Molly",description:"**/economy** — Abre la guía de la economía.\n**/balance** — Consulta tus monedas.\n**/inventory** — Revisa tus objetos y herramientas.\n**/work [puesto]** — Hace un trabajo interactivo. Podés elegir Herrero, Panadero, Jardinero o Mensajero.\n**/mine** — Miná recursos; necesitás un pico.\n**/fish** — Pescá; necesitás una caña.\n**/gather** — Recolectá recursos; necesitás una bolsa.\n**/shop** — Abre la tienda.\n**/buy objeto** — Compra un objeto disponible.\n**/sell** — Ofrece objetos al vendedor.\n**/crime actividad** — Inicia una aventura ficticia del juego.\n**/daily** — Reclama la recompensa diaria.\n**/economy-top** — Muestra la clasificación de monedas.\n**/market view** — Consulta el mercado nocturno si está abierto.\n**/market channel** — Configura el canal de avisos del mercado."},
{title:"Comandos de usuario m;",description:"Estos comandos se escriben en el chat y usan el prefijo m;.\n**m;help** — Abre la ayuda.\n**m;afk [motivo]** — Activa tu estado AFK; se quita cuando volvés a hablar.\n**m;back** — Quita el estado AFK manualmente.\n**m;rank [@usuario]** — Consulta el nivel.\n**m;top** — Muestra el ranking de XP.\n**m;daily** — Reclama la recompensa diaria de XP.\n**m;tip** — Muestra un consejo de uso.\n**m;economy / m;balance / m;inventory** — Consulta la guía, saldo o inventario.\n**m;work [puesto]**, **m;mine**, **m;fish**, **m;gather** — Usa los trabajos y actividades.\n**m;shop**, **m;buy ID**, **m;sell ID** — Compra y vende objetos.\n**m;crime [actividad]**, **m;econ-daily**, **m;market**, **m;topmoney** — Aventuras, recompensa, mercado y ranking de monedas.\n\nAlgunos comandos pueden estar desactivados por la administración del servidor."}
];
function buildHelpEmbed(page = 0) {
 const index=Math.max(0,Math.min(HELP_PAGES.length-1,Number(page)||0));
 const current=HELP_PAGES[index];
 return new EmbedBuilder().setTitle("📖 Molly • "+current.title).setDescription(current.description).setColor(0xE8A8D8).setFooter({text:"Guía de Molly • Página "+(index+1)+" de "+HELP_PAGES.length});
}
function helpRows(userId,page=0) {
 const current=Math.max(0,Math.min(HELP_PAGES.length-1,Number(page)||0));
 const select=new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("molly_help_select:"+userId).setPlaceholder("Elegí una sección de la guía").addOptions(HELP_PAGES.map((item,index)=>({label:item.title,value:String(index),default:index===current}))));
 const navigation=new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId("molly_help_page:"+userId+":"+(current-1)).setLabel("Anterior").setEmoji("◀️").setStyle(ButtonStyle.Secondary).setDisabled(current===0),
  new ButtonBuilder().setCustomId("molly_help_page:"+userId+":"+(current+1)).setLabel("Siguiente").setEmoji("▶️").setStyle(ButtonStyle.Primary).setDisabled(current===HELP_PAGES.length-1)
 );
 return [select,navigation];
}
function buildDraftEmbed(draft) {
    const embed = new EmbedBuilder().setColor(Number.parseInt((draft.color || "E8A8D8").replace(/^#/, ""), 16) || 0xE8A8D8);
    if (draft.title) embed.setTitle(draft.title.slice(0, 256));
    if (draft.description) embed.setDescription(draft.description.slice(0, 4096));
    if (!draft.title && !draft.description) embed.setDescription("Usá los botones para completar tu embed.");
    if (draft.image) embed.setImage(draft.image);
    return embed;
}
function embedBuilderRows(userId) {
    return [
        new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("molly_embed:" + userId + ":title").setLabel("Título").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("molly_embed:" + userId + ":description").setLabel("Descripción").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("molly_embed:" + userId + ":color").setLabel("Color").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("molly_embed:" + userId + ":image").setLabel("Imagen").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("molly_embed:" + userId + ":linkbutton").setLabel("Añadir botón").setStyle(ButtonStyle.Primary)
        ),
        new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("molly_embed:" + userId + ":preview").setLabel("Vista previa").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("molly_embed:" + userId + ":save").setLabel("Guardar plantilla").setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId("molly_embed:" + userId + ":publish").setLabel("Publicar embed").setStyle(ButtonStyle.Success)
        )
    ];
}
function makeEmbedModal(userId, field) {
    const modal = new ModalBuilder().setCustomId("molly_embed_modal:" + userId + ":" + field)
        .setTitle(field === "save" ? "Guardar plantilla" : field === "linkbutton" ? "Añadir botón con enlace" : "Editar " + ({title:"título",description:"descripción",color:"color",image:"imagen"}[field] || field));
    if (field === "save") {
        modal.addComponents(new ActionRowBuilder().addComponents(
            new TextInputBuilder().setCustomId("name").setLabel("Nombre de la plantilla").setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(true)
        ));
    } else if (field === "linkbutton") {
        modal.addComponents(
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("label").setLabel("Texto del botón").setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(true)),
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("url").setLabel("Enlace HTTPS").setStyle(TextInputStyle.Short).setRequired(true))
        );
    } else {
        modal.addComponents(new ActionRowBuilder().addComponents(
            new TextInputBuilder().setCustomId("value")
                .setLabel(({title:"Título",description:"Descripción",color:"Color hexadecimal",image:"URL de imagen HTTPS"}[field] || "Contenido"))
                .setStyle(field === "description" ? TextInputStyle.Paragraph : TextInputStyle.Short)
                .setRequired(true)
                .setMaxLength(field === "description" ? 4000 : 500)
        ));
    }
    return modal;
}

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
    const tempPath = filePath + ".tmp";
    const backupPath = filePath + ".bak";
    try {
        const serialized = JSON.stringify(data, null, 4);
        fs.writeFileSync(tempPath, serialized, "utf8");
        if (fs.existsSync(filePath)) {
            const backupIsOld = !fs.existsSync(backupPath) ||
                Date.now() - fs.statSync(backupPath).mtimeMs > 24 * 60 * 60 * 1000;
            if (backupIsOld) fs.copyFileSync(filePath, backupPath);
        }
        fs.renameSync(tempPath, filePath);
        return true;
    } catch (error) {
        try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
        console.error(`[MOLLY] ❌ Error guardando ${filePath}:`, error);
        return false;
    }
}


// =========================================================
// ⚙️ CONFIGURACIONES
// =========================================================

let externalInteractionLog = loadJSON(EXTERNAL_INTERACTIONS_PATH, { events: [] });
const externalInteractionMessageIds = new Set();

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
    targetId,
    options = {}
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


    if (options.countGif !== false) {
        userProfile.gifs.sent++;
        targetProfile.gifs.received++;
    }


    saveProfiles();
}

export function recordExternalInteraction(message) {
    if (!message?.guild || !message.author?.bot || message.author.id === message.client?.user?.id) return false;
    if (externalInteractionMessageIds.has(message.id)) return false;
    const embedText = (message.embeds || []).map(embed =>
        [embed.title, embed.description, ...(embed.fields || []).flatMap(field => [field.name, field.value])]
            .filter(Boolean).join(" ")
    ).join(" ");
    const body = [message.content || "", embedText].join(" ").replace(/\s+/g, " ");
    const mentions = [...body.matchAll(/<@!?(\d{17,20})>/g)].map(match => match[1]);
    const uniqueMentions = [...new Set(mentions)];
    if (uniqueMentions.length < 2) return false;
    const actions = [
        ["hug", /\b(hug|hugs|hugged|abraza|abrazó|abrazar|abrazo)\b/i],
        ["kiss", /\b(kiss|kisses|kissed|besa|besó|besar|besito)\b/i],
        ["pat", /\b(pat|pats|patted|acaricia|acarició|acariciar)\b/i],
        ["boop", /\b(boop|boops|booped|boopea|boopeó)\b/i],
        ["poke", /\b(poke|pokes|poked|pokea|pokeó)\b/i],
        ["cuddle", /\b(cuddle|cuddles|cuddled|acurruca|acurrucó)\b/i],
        ["wave", /\b(wave|waves|waved|saluda|saludó)\b/i],
        ["highfive", /\b(high.?five|choca los cinco|chocó los cinco)\b/i],
        ["dance", /\b(dance|dances|danced|baila|bailó)\b/i],
        ["bonk", /\b(bonk|bonks|bonked|golpea|golpeó)\b/i],
        ["snuggle", /\b(snuggle|snuggles|snuggled)\b/i],
        ["spin", /\b(spin|spins|spun|gira|giró)\b/i],
        ["sleep", /\b(sleep|sleeps|slept|duerme|durmió)\b/i],
        ["nom", /\b(nom|noms|nommed|muerde|mordió)\b/i]
    ];
    const detected = actions.find(([, pattern]) => pattern.test(body));
    if (!detected) return false;
    const [action] = detected;
    const [actorId, targetId] = uniqueMentions;
    if (actorId === targetId) return false;
    registerInteraction(actorId, action, targetId, { countGif: false });
    externalInteractionMessageIds.add(message.id);
    externalInteractionLog.events ||= [];
    externalInteractionLog.events.push({
        messageId: message.id, guildId: message.guild.id, channelId: message.channel.id,
        sourceBotId: message.author.id, sourceBotName: message.author.username,
        actorId, targetId, action, createdAt: message.createdTimestamp || Date.now()
    });
    if (externalInteractionLog.events.length > 2000) externalInteractionLog.events.splice(0, externalInteractionLog.events.length - 2000);
    saveJSON(EXTERNAL_INTERACTIONS_PATH, externalInteractionLog);
    return true;
}

function interactionCounterFields(actorId, targetId, interactionName, actorName, targetName) {
    const actor = ensureProfile(actorId);
    const target = ensureProfile(targetId);
    const given = Number(actor.interactions?.given?.[interactionName]) || 0;
    const received = Number(target.interactions?.received?.[interactionName]) || 0;
    return [
        { name: "📤 " + actorName + " ha dado", value: "**" + given + "** " + interactionName, inline: true },
        { name: "📥 " + targetName + " ha recibido", value: "**" + received + "** " + interactionName, inline: true }
    ];
}

// XP por servidor: evita que los niveles se mezclen entre comunidades.
let rankupCallback = null;
export function setRankupCallback(callback) { rankupCallback = typeof callback === "function" ? callback : null; }

const xpCooldowns = new Map();
const XP_COOLDOWN_MS = 60_000;
export function xpNeeded(level) { return 100; }

function getXpMultiplier(guildId) {
    try {
        const config = JSON.parse(fs.readFileSync("./community-config.json", "utf8"));
        const settings = config.xpSettings?.[guildId] || {};
        const expiresAt = Number(settings.multiplierExpiresAt || 0);
        if (expiresAt && Date.now() >= expiresAt) return 1;
        return Math.min(10, Math.max(1, Number(settings.multiplier) || 1));
    } catch { return 1; }
}

function addXpToProfile(profile, guildId, amount, source) {
    const stats = profile.guildStats[guildId] ||= { xp: 0, level: 0, messages: 0 };
    const oldLevel = Number(stats.level) || 0;
    const gained = Math.max(0, Math.floor(amount * getXpMultiplier(guildId)));
    stats.xp = (Number(stats.xp) || 0) + gained;
    if (source === "message") stats.messages = (Number(stats.messages) || 0) + 1;
    while (stats.xp >= 100) {
        stats.xp -= 100;
        stats.level = (Number(stats.level) || 0) + 1;
    }
    saveProfiles();
    return { gained, oldLevel, level: stats.level, leveledUp: stats.level > oldLevel, levelsGained: stats.level - oldLevel, xp: stats.xp, next: 100 };
}

export function grantMessageXp(message) {
    if (!message.guild || message.author.bot || !message.content?.trim()) return null;
    const key = message.guild.id + ":" + message.author.id;
    const now = Date.now();
    if (now - (xpCooldowns.get(key) || 0) < XP_COOLDOWN_MS) return null;
    xpCooldowns.set(key, now);
    const profile = ensureProfile(message.author.id);
    profile.stats.messages = (Number(profile.stats.messages) || 0) + 1;
    return addXpToProfile(profile, message.guild.id, 12 + Math.floor(Math.random() * 11), "message");
}

export function grantVoiceXp(member) {
    if (!member?.guild || member.user?.bot || !member.voice?.channelId || member.voice.selfMute || member.voice.serverMute || member.voice.selfDeaf || member.voice.serverDeaf) return null;
    const profile = ensureProfile(member.id);
    return addXpToProfile(profile, member.guild.id, 5, "voice");
}

export function setAfkStatus(message, reason = "") {
    if (!message.guild) return false;
    const profile = ensureProfile(message.author.id);
    const stats = profile.guildStats[message.guild.id] ||= { xp: 0, level: 0, messages: 0 };
    stats.afk = { reason: String(reason || "No especificó un motivo").slice(0, 180), since: Date.now() };
    saveProfiles();
    return true;
}

export function clearAfkStatus(guildId, userId) {
    const profile = ensureProfile(userId);
    const stats = profile.guildStats[guildId];
    if (!stats?.afk) return null;
    const afk = stats.afk;
    delete stats.afk;
    saveProfiles();
    return afk;
}

export function getAfkStatus(guildId, userId) {
    return ensureProfile(userId).guildStats?.[guildId]?.afk || null;
}

export function claimDailyReward(guildId, userId) {
    const profile = ensureProfile(userId);
    const stats = profile.guildStats[guildId] ||= { xp: 0, level: 0, messages: 0 };
    const now = Date.now();
    const last = Number(stats.dailyClaimAt || 0);
    const cooldown = 24 * 60 * 60 * 1000;
    if (now - last < cooldown) return { claimed: false, remaining: cooldown - (now - last) };
    stats.dailyClaimAt = now;
    const result = addXpToProfile(profile, guildId, 50, "daily");
    return { claimed: true, ...result };
}

export function setGuildLevel(guildId, userId, level) {
    const profile = ensureProfile(userId);
    const stats = profile.guildStats[guildId] ||= { xp: 0, level: 0, messages: 0 };
    stats.level = Math.max(0, Math.min(10000, Math.floor(Number(level) || 0)));
    stats.xp = 0;
    saveProfiles();
    return stats.level;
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
    const config = utilityConfig.commands?.help;
    if (!config || !config.enabled) return;
    const sent = await message.reply({ embeds: [buildHelpEmbed("general")], components: helpRows(message.author.id, 0) });
    const deleteTime = config.deleteAfter ?? utilityConfig.settings?.deleteAfter ?? 300000;
    deleteAfter(sent, deleteTime);
    deleteAfter(message, deleteTime);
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

function profilePageEmbed(user, data, guildId, page = 0) {
    const social = getSocialProfile(user.id);
    const economy = guildId ? getEconomyProfileSummary(guildId, user.id) : { coins: 0, items: 0, jobs: 0, mined: 0, fished: 0, gathered: 0, adventures: 0, dailyClaims: 0, sold: 0 };
    const guildStats = data.guildStats?.[guildId] || { level: 0, xp: 0 };
    const pages = [
        { title: "Resumen", fields: [
            { name: "⭐ Stars", value: String(data.stars), inline: true },
            { name: "💭 Estado", value: social.status || "Disponible", inline: true },
            { name: "🏆 Nivel", value: String(guildStats.level || 0), inline: true },
            { name: "✨ XP", value: String(guildStats.xp || 0), inline: true },
            { name: "👥 Seguidores", value: String(social.followers), inline: true },
            { name: "➡️ Siguiendo", value: String(social.following), inline: true },
            { name: "📝 Biografía", value: social.bio || "Todavía no escribió una biografía.", inline: false }
        ]},
        { title: "Interacciones", fields: [
            { name: "📤 Interacciones dadas", value: String(getInteractionTotal(data.interactions.given)), inline: true },
            { name: "📥 Interacciones recibidas", value: String(getInteractionTotal(data.interactions.received)), inline: true },
            { name: "📤 Detalle", value: Object.entries(data.interactions.given || {}).filter(([,n]) => n > 0).map(([name,n]) => "• **"+name+"**: "+n).join("\n").slice(0,1000) || "Todavía no hay interacciones.", inline: false },
            { name: "📥 Detalle", value: Object.entries(data.interactions.received || {}).filter(([,n]) => n > 0).map(([name,n]) => "• **"+name+"**: "+n).join("\n").slice(0,1000) || "Todavía no hay interacciones.", inline: false }
        ]},
        { title: "Multimedia", fields: [
            { name: "🎞️ GIF enviados", value: String(data.gifs.sent), inline: true },
            { name: "🎞️ GIF recibidos", value: String(data.gifs.received), inline: true }
        ]},
        { title: "Actividad", fields: [
            { name: "💬 Mensajes", value: String(data.stats.messages), inline: true },
            { name: "⚙️ Comandos", value: String(data.stats.commands), inline: true },
            { name: "📝 Resúmenes", value: String(data.stats.summaries), inline: true }
        ]},
        { title: "Economía", fields: [
            { name: "🪙 Saldo", value: Number(economy.coins).toLocaleString("es-CO") + " monedas", inline: true },
            { name: "🎒 Objetos", value: String(economy.items), inline: true },
            { name: "🧰 Trabajos", value: String(economy.jobs), inline: true },
            { name: "⛏️ Minería", value: String(economy.mined), inline: true },
            { name: "🎣 Pesca", value: String(economy.fished), inline: true },
            { name: "🌿 Recolección", value: String(economy.gathered), inline: true },
            { name: "🧭 Aventuras", value: String(economy.adventures), inline: true },
            { name: "🎁 Recompensas diarias", value: String(economy.dailyClaims), inline: true },
            { name: "🤝 Ventas", value: String(economy.sold), inline: true }
        ]}
    ];
    const index = Math.max(0, Math.min(pages.length - 1, Number(page) || 0));
    const embed = new EmbedBuilder().setTitle("🐾 Perfil de " + user.username + " • " + pages[index].title)
        .setThumbnail(social.avatarUrl || user.displayAvatarURL({ size: 512 }))
        .addFields(pages[index].fields)
        .setColor(parseInt(social.color || "E8A8D8", 16))
        .setFooter({ text: "Molly • Categoría " + (index + 1) + " de " + pages.length });
    if (social.bannerUrl) embed.setImage(social.bannerUrl);
    return embed;
}
function profileRows(ownerId, targetId, page = 0) {
    const categories = ["Resumen","Interacciones","Multimedia","Actividad","Economía"];
    const options = categories.map((label,index) => ({ label, value: String(index), default: index === page }));
    const select = new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
        .setCustomId("molly_profile_select:"+ownerId+":"+targetId).setPlaceholder("Elegí una categoría del perfil").addOptions(options));
    const nav = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("molly_profile_page:"+ownerId+":"+targetId+":"+(page-1)).setLabel("Anterior").setStyle(ButtonStyle.Secondary).setDisabled(page <= 0),
        new ButtonBuilder().setCustomId("molly_profile_page:"+ownerId+":"+targetId+":"+(page+1)).setLabel("Siguiente").setStyle(ButtonStyle.Primary).setDisabled(page >= 4)
    );
    const actions = new ActionRowBuilder();
    if (ownerId !== targetId) actions.addComponents(
        new ButtonBuilder().setCustomId("molly_social_follow:"+targetId).setLabel(isFollowing(ownerId, targetId) ? "Dejar de seguir" : "Seguir").setStyle(isFollowing(ownerId, targetId) ? ButtonStyle.Secondary : ButtonStyle.Success)
    );
    if (ownerId === targetId) actions.addComponents(
        new ButtonBuilder().setCustomId("molly_social_edit").setLabel("Editar mi perfil").setStyle(ButtonStyle.Primary)
    );
    const connections = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("molly_social_list:followers:"+targetId).setLabel("Seguidores").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("molly_social_list:following:"+targetId).setLabel("Siguiendo").setStyle(ButtonStyle.Secondary)
    );
    return actions.components.length ? [select, nav, actions, connections] : [select, nav, connections];
}
async function profile(message, target) {
    const user = target || message.author;
    const data = ensureProfile(user.id);
    const guildId = message.guild?.id || "";
    const sent = await message.reply({ embeds: [profilePageEmbed(user, data, guildId, 0)], components: profileRows(message.author.id, user.id, 0) });
    deleteAfter(sent, 300000);
    deleteAfter(message, 300000);
}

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

    const actionText = applyInteractionPlaceholders(
        config.texts?.action || "interactuó con",
        message.guild, message.channel, message.author, target
    );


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
            .addFields(...interactionCounterFields(message.author.id, target.id, interactionName, message.author.username, target.username))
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


    if (normalized === "afk") {
        const reason = args.join(" ").trim();
        setAfkStatus(message, reason);
        await message.reply("🌙 Ahora apareces como AFK" + (reason ? ": " + reason : "."));
        return;
    }
    if (normalized === "daily" || normalized === "diario") {
        if (!message.guild) { await message.reply("Este comando solo funciona en un servidor."); return; }
        const result = claimDailyReward(message.guild.id, message.author.id);
        if (!result.claimed) { await message.reply("⏳ Ya reclamaste tu recompensa. Podrás volver a hacerlo <t:" + Math.ceil((Date.now() + result.remaining) / 1000) + ":R>."); return; }
        await message.reply("🎁 Recompensa diaria: **+" + result.gained + " XP**. Tu nivel actual es **" + result.level + "**.");
        if (result.leveledUp && rankupCallback && message.member) await rankupCallback(message.guild, message.member, result);
        return;
    }
    if (normalized === "rank" || normalized === "nivel" || normalized === "xp") {
        if (!message.guild) return;
        const target = message.mentions.users.first() || message.author;
        const data = ensureProfile(target.id).guildStats?.[message.guild.id] || { level: 0, xp: 0 };
        await message.reply({ embeds: [new EmbedBuilder().setColor(0xE8A8D8).setTitle("🏅 Rango de " + target.username).setDescription("Nivel **" + (data.level || 0) + "** · **" + (data.xp || 0) + "/100 XP**")] });
        return;
    }
    if (normalized === "top" || normalized === "leaderboard") {
        if (!message.guild) return;
        const rows = getGuildLeaderboard(message.guild.id, 10);
        await message.reply({ embeds: [new EmbedBuilder().setColor(0xE8A8D8).setTitle("🏆 Clasificación XP").setDescription(rows.length ? rows.map((x,i) => "**" + (i+1) + ".** <@" + x.userId + "> · Nivel **" + x.level + "** (" + x.xp + "/100 XP)").join("\\n") : "Todavía no hay datos de XP.")] });
        return;
    }

    if (normalized === "back" || normalized === "backafk" || normalized === "volver") {
        if (!message.guild) return;
        const afk = clearAfkStatus(message.guild.id, message.author.id);
        await message.reply(afk ? "👋 ¡Volviste! Ya no apareces como AFK." : "No estabas marcado como AFK.");
        return;
    }
    if (normalized === "tip" || normalized === "thought" || normalized === "consejo") {
        const tips = [
            "💡 Consejo: usa `m;afk [motivo]` para avisar que no estás disponible y `m;back` al regresar.",
            "💡 Consejo: usa `m;rank` para consultar tu nivel y `m;top` para ver la clasificación.",
            "💡 Consejo: no olvides reclamar tu recompensa diaria con `m;daily`.",
            "💡 Consejo: puedes consultar los comandos disponibles con `m;help`."
        ];
        await message.reply(tips[Math.floor(Math.random()*tips.length)]);
        return;
    }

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
                { name: "{user}", value: "Alias de {member}", inline: true },
                { name: "{alliance}", value: "Nombre de la alianza", inline: true },
                { name: "{allianceLink}", value: "Invitación de la alianza", inline: true },
                { name: "{target}", value: "Usuario objetivo de la interacción", inline: true },
                { name: "{targetName}", value: "Nombre del usuario objetivo", inline: true }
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
        await interaction.reply({ embeds: [buildHelpEmbed("general")], components: helpRows(user.id, 0), ephemeral: true });
        return true;
    }

    if (command === "profile") {
        const target = interaction.options.getUser("usuario") || user;
        const data = ensureProfile(target.id);
        await interaction.reply({ embeds: [profilePageEmbed(target, data, interaction.guildId || "", 0)], components: profileRows(user.id, target.id, 0) });
        return true;
    }

    if (command === "embed") {
        const subcommand = interaction.options.getSubcommand(false) || "create";
        if (subcommand === "create") {
            const draft = { title: "", description: "", color: "E8A8D8", image: "", buttons: [], guildId: interaction.guildId };
            embedDrafts.set(user.id, draft);
            await interaction.reply({
                content: "🧩 **Creador de embeds de Molly**\nElegí qué querés editar con los botones. La vista previa se actualiza acá mismo; después tocá **Publicar embed**.",
                embeds: [buildDraftEmbed(draft)],
                components: embedBuilderRows(user.id),
                ephemeral: true
            });
            return true;
        }
        const messageId = interaction.options.getString("mensaje", true).trim();
        if (!/^\d{17,20}$/.test(messageId) || !interaction.channel?.isTextBased()) {
            await interaction.reply({ content: "Pasame el ID de un mensaje válido de este canal.", ephemeral: true });
            return true;
        }
        let targetMessage;
        try { targetMessage = await interaction.channel.messages.fetch(messageId); }
        catch { await interaction.reply({ content: "No encontré ese mensaje en este canal.", ephemeral: true }); return true; }
        if (targetMessage.author.id !== interaction.client.user.id || !targetMessage.embeds.length) {
            await interaction.reply({ content: "Solo puedo editar o borrar embeds publicados por Molly.", ephemeral: true });
            return true;
        }
        if (subcommand === "delete") {
            await targetMessage.delete();
            await interaction.reply({ content: "🗑️ Listo, eliminé el embed.", ephemeral: true });
            return true;
        }
        const title = interaction.options.getString("titulo");
        const description = interaction.options.getString("descripcion");
        if (title === null && description === null) {
            await interaction.reply({ content: "Indicá un título o una descripción nueva para editar el embed.", ephemeral: true });
            return true;
        }
        const edited = EmbedBuilder.from(targetMessage.embeds[0]);
        if (title !== null) edited.setTitle(title.slice(0, 256));
        if (description !== null) edited.setDescription(description.slice(0, 4096));
        await targetMessage.edit({ embeds: [edited] });
        await interaction.reply({ content: "✏️ Embed actualizado.", ephemeral: true });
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
            .setDescription(`${found.config.emoji || "🐾"} **${user.username}** ${applyInteractionPlaceholders(found.config.texts?.action || "interactuó con", interaction.guild, interaction.channel, user, target)} **${target.username}**`)
            .addFields(...interactionCounterFields(user.id, target.id, found.name, user.username, target.username))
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

export async function handleEmbedModalSubmit(interaction) {
    if (!interaction.isModalSubmit() || !interaction.customId.startsWith("molly_embed_modal:")) return false;
    const [, ownerId, field] = interaction.customId.split(":");
    if (interaction.user.id !== ownerId) { await interaction.reply({ content: "Este creador no es tuyo.", ephemeral: true }); return true; }
    const draft = embedDrafts.get(ownerId);
    if (!draft) { await interaction.reply({ content: "La sesión venció. Abrí /embed create otra vez.", ephemeral: true }); return true; }
    if (field === "save") {
        const name = interaction.fields.getTextInputValue("name").trim();
        if (!draft.title && !draft.description && !draft.image) {
            await interaction.reply({ content: "Agregá un título, una descripción o una imagen antes de guardar la plantilla.", ephemeral: true });
            return true;
        }
        const saved = saveEmbedTemplate(interaction.guildId, name, draft);
        if (!saved) {
            await interaction.reply({ content: "No pude guardar la plantilla. Puede que ya hayas alcanzado el límite de 50 embeds guardados.", ephemeral: true });
            return true;
        }
        await interaction.update({ content: "✅ Plantilla **" + saved.name + "** guardada. Ya podés seleccionarla desde /dashboard → Comunidad.", embeds: [buildDraftEmbed(draft)], components: embedBuilderRows(ownerId) });
        return true;
    }
    if (field === "linkbutton") {
        const label = interaction.fields.getTextInputValue("label").trim();
        const url = interaction.fields.getTextInputValue("url").trim();
        try {
            const parsed = new URL(url);
            if (parsed.protocol !== "https:" || draft.buttons.length >= 5) throw new Error();
            draft.buttons.push({ label: label.slice(0, 80), url: parsed.toString() });
        } catch {
            await interaction.reply({ content: "El enlace debe ser HTTPS y podés agregar hasta cinco botones.", ephemeral: true });
            return true;
        }
    } else {
        const value = interaction.fields.getTextInputValue("value").trim();
        if (field === "title") draft.title = value;
        if (field === "description") draft.description = value;
        if (field === "color") {
            if (!/^#?[0-9a-fA-F]{6}$/.test(value)) { await interaction.reply({ content: "Usá un color hexadecimal de seis caracteres.", ephemeral: true }); return true; }
            draft.color = value.replace(/^#/, "");
        }
        if (field === "image") {
            try { const parsed = new URL(value); if (parsed.protocol !== "https:") throw new Error(); draft.image = parsed.toString(); }
            catch { await interaction.reply({ content: "La imagen necesita un enlace HTTP o HTTPS válido.", ephemeral: true }); return true; }
        }
    }
    await interaction.update({ content: "🧩 **Creador de embeds de Molly**\nLa vista previa ya está actualizada. Podés seguir editando o publicar.", embeds: [buildDraftEmbed(draft)], components: embedBuilderRows(ownerId) });
    return true;
}

export async function handleButton(
    interaction
) {

    if ((interaction.isButton() && interaction.customId.startsWith("molly_profile_page:")) ||
        (interaction.isStringSelectMenu() && interaction.customId.startsWith("molly_profile_select:"))) {
        const isSelect = interaction.isStringSelectMenu();
        const parts = interaction.customId.split(":");
        const ownerId = parts[1], targetId = parts[2];
        if (interaction.user.id !== ownerId) {
            await interaction.reply({ content: "Este perfil lo abrió otra persona. Ejecutá /profile para abrir el tuyo.", ephemeral: true });
            return;
        }
        const page = isSelect ? Number(interaction.values[0]) : Number(parts[3]);
        const safePage = Math.max(0, Math.min(4, Number.isFinite(page) ? page : 0));
        const target = await interaction.client.users.fetch(targetId).catch(() => null);
        if (!target) { await interaction.reply({ content: "No pude recuperar ese usuario.", ephemeral: true }); return; }
        const data = ensureProfile(targetId);
        await interaction.update({ embeds: [profilePageEmbed(target, data, interaction.guildId || "", safePage)], components: profileRows(ownerId, targetId, safePage) });
        return;
    }

    if ((interaction.isButton() && interaction.customId.startsWith("molly_help_page:")) ||
        (interaction.isStringSelectMenu() && interaction.customId.startsWith("molly_help_select:"))) {
        const isSelect = interaction.isStringSelectMenu();
        const parts = interaction.customId.split(":");
        const ownerId = parts[1];
        if (interaction.user.id !== ownerId) {
            await interaction.reply({ content: "Esta guía la abrió otra persona. Ejecutá /help para abrir la tuya.", ephemeral: true });
            return;
        }
        const page = isSelect ? Number(interaction.values[0]) : Number(parts[2]);
        const safePage = Math.max(0, Math.min(HELP_PAGES.length - 1, Number.isFinite(page) ? page : 0));
        await interaction.update({ embeds: [buildHelpEmbed(safePage)], components: helpRows(ownerId, safePage) });
        return;
    }

    if (interaction.isButton() && interaction.customId.startsWith("molly_embed:")) {
        const [, ownerId, action] = interaction.customId.split(":");
        if (interaction.user.id !== ownerId) { await interaction.reply({ content: "Este creador no es tuyo.", ephemeral: true }); return; }
        const draft = embedDrafts.get(ownerId);
        if (!draft) { await interaction.reply({ content: "La sesión venció. Abrí /embed create otra vez.", ephemeral: true }); return; }
        if (["title","description","color","image","linkbutton","save"].includes(action)) { await interaction.showModal(makeEmbedModal(ownerId, action)); return; }
        if (action === "preview") { await interaction.reply({ embeds: [buildDraftEmbed(draft)], ephemeral: true }); return; }
        if (action === "publish") {
            if (!draft.title && !draft.description) { await interaction.reply({ content: "Agregá al menos un título o una descripción antes de publicar.", ephemeral: true }); return; }
            const components = [];
            for (let index = 0; index < draft.buttons.length; index += 5) {
                components.push(new ActionRowBuilder().addComponents(...draft.buttons.slice(index, index + 5).map(item => new ButtonBuilder().setLabel(item.label).setStyle(ButtonStyle.Link).setURL(item.url))));
            }
            const publishedDraft = {
                ...draft,
                title: applyInteractionPlaceholders(draft.title, interaction.guild, interaction.channel, interaction.user, null),
                description: applyInteractionPlaceholders(draft.description, interaction.guild, interaction.channel, interaction.user, null)
            };
            await interaction.channel.send({ embeds: [buildDraftEmbed(publishedDraft)], components });
            embedDrafts.delete(ownerId);
            await interaction.update({ content: "✅ Embed publicado. ¡Quedó listo!", embeds: [], components: [] });
            return;
        }
    }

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
            .addFields(...interactionCounterFields(interaction.user.id, authorId, interactionName, interaction.user.username, "usuario original"))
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
