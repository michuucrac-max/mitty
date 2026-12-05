import fs from "node:fs";
import { economySlashCommands } from "./economyFeatures.js";
import { socialSlashCommands } from "./socialFeatures.js";
import path from "node:path";
import { getStoredJson, setStoredJson, isDatabaseReady } from "./database.js";
import { randomInt } from "node:crypto";
import { setGuildLevel, setCommunityXpConfig } from "./logic.js";
import { getSavedEmbeds, getSavedEmbed } from "./embedStorage.js";
import { serverToolSlashCommands } from "./serverToolsFeatures.js";
import { ticketsSlashCommand, ticketDashboardRows } from "./ticketFeatures.js";
import { prefixSlashCommands, getGuildPrefix, saveGuildPrefix } from "./prefixConfig.js";
import { engagementSlashCommands, engagementDashboardRows } from "./engagementFeatures.js";
// Commands for the independent multi-server community modules.
import { multiServerSlashCommands } from "./multiServerFeatures.js";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  REST,
  Routes
} from "discord.js";

const CONFIG_PATH = path.resolve("./community-config.json");
const STATE_PATH = path.resolve("./community-state.json");
const DEFAULT_CONFIG = {
  guildId: "1570198645440127119",
  chatRevival: { enabled: true, roleId: "1570462906192232591", inactiveMinutes: 90, channelIds: {},
    message: "Mmmm, parece que este servidor está un poco tranquilo... ¡Necesitamos revivir el chat! {role}" },
  bump: { enabled: true, botId: "302050872383242240", reminderMinutes: 120,
    message: "¡Ya puedes volver a hacer bump en DISBOARD! Gracias por apoyar a Ellie's Wonderland." },
  dashboard: { enabled: true }
};
const DEFAULT_STATE = {
  guilds: {},
  lastActivityAt: null, lastActivityChannelId: null, revivalSentForActivityAt: null,
  lastBumpAt: null, lastBumpChannelId: null, bumpReminderSentFor: null
};
function readJson(file, fallback) {
  try { return { ...fallback, ...JSON.parse(fs.readFileSync(file, "utf8")) }; }
  catch { return structuredClone(fallback); }
}
async function loadCommunityDocument(key, file, fallback) {
  const stored = isDatabaseReady() ? await getStoredJson(key, null) : null;
  return stored && typeof stored === "object" ? { ...structuredClone(fallback), ...stored } : readJson(file, fallback);
}
let config = await loadCommunityDocument("community-config.json", CONFIG_PATH, DEFAULT_CONFIG);
config.chatRevival ||= {}; config.chatRevival.channelIds ||= {};
config.autoReactions ||= {};
config.verification ||= {};
config.serverTagRoles ||= {};
config.guildEvents ||= {};
config.security ||= {};
config.xpSettings ||= {};
setCommunityXpConfig(config);
config.rankRewards ||= {};
config.giveaways ||= {};
const verificationChallenges = new Map();
const spamWindows = new Map();

let state = await loadCommunityDocument("community-state.json", STATE_PATH, DEFAULT_STATE);
let revivalInterval;
const pendingCommunityWrites = new Map();
export async function flushCommunityStorage() {
  await Promise.all([...pendingCommunityWrites.values()]);
}
function atomicJsonWrite(file, data, key) {
  const temp = file + ".tmp";
  const backup = file + ".bak";
  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), "utf8");
    if (fs.existsSync(file) && (!fs.existsSync(backup) || Date.now() - fs.statSync(backup).mtimeMs > 86400000)) fs.copyFileSync(file, backup);
    fs.renameSync(temp, file);
    if (isDatabaseReady()) {
      const snapshot = structuredClone(data);
      const previous = pendingCommunityWrites.get(key) || Promise.resolve();
      const next = previous.catch(() => {}).then(() => setStoredJson(key, snapshot));
      pendingCommunityWrites.set(key, next);
      next.catch(error => console.error("[MOLLY][DB] Error guardando " + key + ":", error.message));
    }
  } catch (error) {
    try { if (fs.existsSync(temp)) fs.unlinkSync(temp); } catch {}
    console.error("[MOLLY] Error guardando base de datos:", error);
  }
}
function saveConfig() { setCommunityXpConfig(config); atomicJsonWrite(CONFIG_PATH, config, "community-config.json"); }

export function getWebCommunitySettings(guildId) {
  return {
    chatRevival: {
      enabled: config.chatRevival?.enabled !== false,
      channelId: config.chatRevival?.channelIds?.[String(guildId)] || "",
      roleId: config.chatRevival?.roleId || "",
      inactiveMinutes: Number(config.chatRevival?.inactiveMinutes) || 90,
      message: config.chatRevival?.message || ""
    },
    bump: {
      enabled: config.bump?.enabled !== false,
      reminderMinutes: Number(config.bump?.reminderMinutes) || 120,
      message: config.bump?.message || ""
    }
  };
}

export function getWebGuildEventSettings(guildId) {
  const settings = guildSettings("guildEvents", String(guildId));
  const keys = [
    "welcomeChannelId", "welcomeMessage", "welcomeRoleId", "welcomeEmbedTitle", "welcomeEmbedDescription", "welcomeEmbedColor", "welcomeEmbedImage", "welcomeEmbedTemplateId",
    "welcomeDmMessage", "welcomeDmEmbedTitle", "welcomeDmEmbedDescription", "welcomeDmEmbedColor", "welcomeDmEmbedImage", "welcomeDmEmbedTemplateId",
    "goodbyeChannelId", "goodbyeMessage", "goodbyeRoleId", "goodbyeEmbedTitle", "goodbyeEmbedDescription", "goodbyeEmbedColor", "goodbyeEmbedImage", "goodbyeEmbedTemplateId",
    "boostChannelId", "boostMessage", "boostRoleId", "boostEmbedTitle", "boostEmbedDescription", "boostEmbedColor", "boostEmbedImage", "boostEmbedTemplateId",
    "logChannelId"
  ];
  const result = {};
  for (const key of keys) result[key] = settings[key] ?? "";
  result.welcomeMode = ["public", "private", "both"].includes(settings.welcomeMode) ? settings.welcomeMode : "public";
  return result;
}

export async function updateWebGuildEventSettings(guildId, patch = {}) {
  const id = String(guildId);
  config.guildIds ||= [];
  if (!config.guildIds.includes(id)) config.guildIds.push(id);
  const settings = guildSettings("guildEvents", id);
  const allowed = [
    "welcomeChannelId", "welcomeMode", "welcomeMessage", "welcomeRoleId", "welcomeEmbedTitle", "welcomeEmbedDescription", "welcomeEmbedColor", "welcomeEmbedImage", "welcomeEmbedTemplateId",
    "welcomeDmMessage", "welcomeDmEmbedTitle", "welcomeDmEmbedDescription", "welcomeDmEmbedColor", "welcomeDmEmbedImage", "welcomeDmEmbedTemplateId",
    "goodbyeChannelId", "goodbyeMessage", "goodbyeRoleId", "goodbyeEmbedTitle", "goodbyeEmbedDescription", "goodbyeEmbedColor", "goodbyeEmbedImage", "goodbyeEmbedTemplateId",
    "boostChannelId", "boostMessage", "boostRoleId", "boostEmbedTitle", "boostEmbedDescription", "boostEmbedColor", "boostEmbedImage", "boostEmbedTemplateId",
    "logChannelId"
  ];
  for (const key of allowed) if (patch[key] !== undefined) settings[key] = patch[key];
  saveConfig();
  await flushCommunityStorage();
  return getWebGuildEventSettings(id);
}
export async function updateWebCommunitySettings(guildId, patch = {}) {
  const id = String(guildId);
  config.chatRevival ||= {};
  config.chatRevival.channelIds ||= {};
  config.bump ||= {};
  config.guildIds ||= [];
  if (!config.guildIds.includes(id)) config.guildIds.push(id);
  const revival = patch.chatRevival || {};
  const bump = patch.bump || {};
  if (revival.enabled !== undefined) config.chatRevival.enabled = Boolean(revival.enabled);
  if (revival.channelId !== undefined) {
    if (revival.channelId) config.chatRevival.channelIds[id] = String(revival.channelId);
    else delete config.chatRevival.channelIds[id];
  }
  if (revival.roleId !== undefined) { if (revival.roleId) config.chatRevival.roleId = String(revival.roleId); else delete config.chatRevival.roleId; }
  if (revival.inactiveMinutes !== undefined) config.chatRevival.inactiveMinutes = Number(revival.inactiveMinutes);
  if (revival.message !== undefined) config.chatRevival.message = String(revival.message);
  if (bump.enabled !== undefined) config.bump.enabled = Boolean(bump.enabled);
  if (bump.reminderMinutes !== undefined) config.bump.reminderMinutes = Number(bump.reminderMinutes);
  if (bump.message !== undefined) config.bump.message = String(bump.message);
  saveConfig();
  await flushCommunityStorage();
  return getWebCommunitySettings(id);
}
function saveState() { atomicJsonWrite(STATE_PATH, state, "community-state.json"); }
// Legacy IDs are used only to preserve old configuration migrations. Message
// handling is no longer restricted to an allowlist: every connected guild works.
function configuredGuildIds() {
  return [...new Set([...(Array.isArray(config.guildIds) ? config.guildIds : []), config.guildId].filter(Boolean).map(String))];
}
function getGuildState(guildId) {
  if (!state.guilds || typeof state.guilds !== "object") state.guilds = {};
  if (!state.guilds[guildId]) {
    const legacy = String(guildId) === String(config.guildId) ? state : {};
    state.guilds[guildId] = {
      lastActivityAt: legacy.lastActivityAt ?? null,
      lastActivityChannelId: legacy.lastActivityChannelId ?? null,
      revivalSentForActivityAt: legacy.revivalSentForActivityAt ?? null,
      lastBumpAt: legacy.lastBumpAt ?? null,
      lastBumpChannelId: legacy.lastBumpChannelId ?? null,
      bumpReminderSentFor: legacy.bumpReminderSentFor ?? null,
      roleTransitions: legacy.roleTransitions ?? {},
      honeypotBans: Number(legacy.honeypotBans) || 0
    };
  }
  return state.guilds[guildId];
}
export function applyCommunityPlaceholders(template, guild, channel, extra = {}) {
  const now = new Date();
  const member = extra.memberObject || extra.memberRef || null;
  const user = member?.user || member;
  const createdAt = user?.createdAt || (user?.createdTimestamp ? new Date(user.createdTimestamp) : null);
  const joinedAt = member?.joinedAt || (member?.joinedTimestamp ? new Date(member.joinedTimestamp) : null);
  const formatDate = value => value instanceof Date && !Number.isNaN(value.getTime()) ? value.toLocaleDateString("es-CO") : "";
  const daysSince = value => value instanceof Date && !Number.isNaN(value.getTime()) ? String(Math.max(0, Math.floor((now-value)/86400000))) : "";
  const values = {
    server: guild?.name || "este servidor", serverName: guild?.name || "este servidor",
    serverId: guild?.id || "", serverIcon: guild?.iconURL?.({size:256}) || "",
    memberCount: String(guild?.memberCount ?? 0), channel: channel?.name ? "#" + channel.name : "este canal",
    channelId: channel?.id || "", date: now.toLocaleDateString("es-CO"),
    time: now.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" }),
    year: String(now.getFullYear()), month: String(now.getMonth()+1), timestamp: String(Math.floor(now.getTime()/1000)),
    accountCreated: formatDate(createdAt), accountAgeDays: daysSince(createdAt),
    joinedAt: formatDate(joinedAt), serverJoinAgeDays: daysSince(joinedAt),
    serverCreatedAt: formatDate(guild?.createdAt), serverAgeDays: daysSince(guild?.createdAt),
    role: "", member: "", user: "", author: "", target: "", targetName: "",
    username: user?.username || "", globalName: user?.globalName || "",
    displayName: member?.displayName || user?.globalName || user?.username || "",
    userId: user?.id || member?.id || "", avatar: user?.displayAvatarURL?.({size:256}) || "",
    alliance: "", allianceLink: "", level: "", xp: "", nextLevel: "",
    ticketNumber: "", ticketType: "", ticketDescription: "",
    ...extra
  };
  delete values.memberObject; delete values.memberRef;
  const lookup = Object.fromEntries(Object.entries(values).map(([key, value]) => [key.toLowerCase(), value]));
  return String(template ?? "")
    .replace(/\{([a-z][a-z0-9_]*)\}/gi, (match, key) => {
      const value = lookup[String(key).toLowerCase()];
      return value === undefined || value === null ? match : String(value);
    })
    .replace(/@\(\s*rol\s*\)/gi, values.role || "");
}
const applyPlaceholders = applyCommunityPlaceholders;

function isAdmin(member) {
  return Boolean(member?.permissions?.has(PermissionFlagsBits.ManageGuild));
}
function dashboardEmbed(section = "general", guildId = null) {
  const common = { color: 0xE8A8D8, footer: { text: "Molly • Panel de administración" } };
  const pages = {
    general: ["General", "🌷 **Chat Revival:** "+(config.chatRevival.enabled?"Activado":"Desactivado")+" · "+config.chatRevival.inactiveMinutes+" min · Canal: "+(config.chatRevival.channelIds?.[guildId]?"<#"+config.chatRevival.channelIds[guildId]+">":"sin configurar")+" · Rol: "+(config.chatRevival.roleId?"<@&"+config.chatRevival.roleId+">":"sin configurar")+"\n🔔 **Bump:** "+(config.bump.enabled?"Activado":"Desactivado")+" · Recordatorio: "+config.bump.reminderMinutes+" min\nSelecciona un ajuste para editar intervalos, mensajes y avisos."],
    revival: ["Chat Revival", `🌷 Estado: **${config.chatRevival.enabled ? "Activado" : "Desactivado"}**\n⏱️ Inactividad: **${config.chatRevival.inactiveMinutes} minutos**\n🔔 Rol: ${config.chatRevival.roleId ? "<@&"+config.chatRevival.roleId+">" : "Sin configurar"}\n📨 Canal: ${config.chatRevival.channelIds?.[guildId] ? "<#"+config.chatRevival.channelIds[guildId]+">" : "Sin configurar"}\n\nElegí un canal fijo para que Molly publique allí los avisos.`],
    bump: ["Bump", `Estado: **${config.bump.enabled ? "Activado" : "Desactivado"}**\nRecordatorio: **${config.bump.reminderMinutes} minutos** después de un bump confirmado.\nBot verificado: <@${config.bump.botId}>`],
    community: ["Comunidad", (() => { const e=guildSettings("guildEvents",guildId); return "🌷 **Bienvenida:** "+(e.welcomeChannelId?"<#"+e.welcomeChannelId+">":"sin configurar")+" · Modalidad: "+({public:"Pública",private:"Privada",both:"Ambas"}[e.welcomeMode||"public"])+" · Rol: "+(e.welcomeRoleId?"<@&"+e.welcomeRoleId+">":"ninguno")+"\n**Despedida:** "+(e.goodbyeChannelId?"<#"+e.goodbyeChannelId+">":"sin configurar")+" · Rol: "+(e.goodbyeRoleId?"<@&"+e.goodbyeRoleId+">":"ninguno")+"\n**Boost:** "+(e.boostChannelId?"<#"+e.boostChannelId+">":"sin configurar")+" · Rol: "+(e.boostRoleId?"<@&"+e.boostRoleId+">":"ninguno")+"\n**Logs:** "+(e.logChannelId?"<#"+e.logChannelId+">":"sin configurar")+"\n\n**Formularios:** /apply editar · /apply publicar · /apply revisar\n**Invitaciones:** /invites configurar · /invites estado"; })()],
    xp: ["XP y rangos", (() => { const r=config.rankup?.[guildId], x=config.xpSettings?.[guildId], t=config.thoughts?.[guildId]; const active=x?.multiplierExpiresAt>Date.now(); return "**Canal rankup:** "+(r?.channelId?"<#"+r.channelId+">":"sin configurar")+"\n**Multiplicador:** x"+(active?(x.multiplier||1):1)+(active?" (temporal)":"")+"\n**Canal de consejos:** "+(t?.channelId?"<#"+t.channelId+">":"sin configurar"); })()],
    security: ["Seguridad", (() => { const v = config.verification?.[guildId], trap=config.security?.[guildId], tag=config.serverTagRoles?.[guildId]; const autoModLog=trap?.autoModLogChannelId; return "El panel está limitado a miembros con el permiso **Gestionar servidor**.\n\n**AutoMod nativo de Discord**\nRegistro de acciones: "+(autoModLog?"<#"+autoModLog+">":"sin configurar")+"\nMolly registra las acciones ejecutadas por las reglas nativas de AutoMod. Configurá las reglas desde Ajustes del servidor → AutoMod.\n\n**Verificación CAPTCHA**\nEstado: **" + (v?.enabled ? "Activada" : "Desactivada") + "**\nCanal: " + (v?.channelId ? "<#" + v.channelId + ">" : "Sin configurar") + "\nRol: " + (v?.roleId ? "<@&" + v.roleId + ">" : "Sin configurar") + "\n\n**Seguridad**\nCanal trampa: "+(trap?.trapChannelId?"<#"+trap.trapChannelId+">":"sin configurar")+"\nAnti-spam: "+(trap?.antiSpamEnabled===false?"desactivado":"activado")+"\nRol por etiqueta: "+(tag?"<@&"+tag+">":"sin configurar")+"\n\nEl CAPTCHA y otras opciones avanzadas también pueden configurarse con /verification y /security-config. AutoMod, contadores y estado del servidor: /automod, /counter y /serverstatus."; })()],
    tickets: ["Tickets", "Configura el canal del panel, la categoría donde se crearán los tickets, el canal de registros, los roles de soporte, el formato de los canales, los embeds guardados, el diseño visual de los embeds del panel y del ticket, y los tipos de solicitud."],
    economy: ["Economía", "Configura el mercado nocturno, su canal de anuncios y si puede aparecer."],
    community_plus: ["Comunidad avanzada", "Mensajes anónimos, respuestas automáticas exactas, museo comunitario, autoroles y permroles. Abrí el panel para configurar cada módulo por separado."],
    appearance: ["Apariencia", "Tema: rosa pastel y lavanda. Los cambios de apariencia no alteran los mensajes ni los perfiles."]
  };
  const [title, description] = pages[section] || pages.general;
  return new EmbedBuilder().setTitle(`🐾 Molly • ${title}`).setDescription(description).setColor(common.color).setFooter(common.footer);
}
function dashboardRows(guildId = null, category = "general", target = "welcome") {
  if ((category === "commands" || category === "commands2") && target === "welcome") target = "profile";
  const groups = {
    general: [["help","/help"],["profile","/profile"],["ping","/ping"],["invite","/invite"]],
    xp: [["rankup","/rankup"],["rankupdisable","Desactivar rankup"],["rewards","Añadir recompensa"],["rewardremove","Eliminar recompensa"],["multiplier","/rankup multiplier"],["multiplierOff","Desactivar multiplicador"],["recover","Recuperar niveles"],["leaderboard","/leaderboard"],["daily","m;daily"],["rank","m;rank"],["afk","m;afk"],["tip","m;tip"]],
    community: [["community","/community"],["allianceadd","Añadir alianza"],["allianceremove","Eliminar alianza"],["allianceannounce","Publicar alianza"],["alliancelist","Ver alianzas"],["interactionadd","Añadir interaction role"],["interactionremove","Eliminar interaction role"],["interactionlist","Ver interaction roles"],["giveawaystart","Crear sorteo"],["giveawayend","Finalizar sorteo"],["apply","/apply setup"],["invites","/invites configurar"]],
    security: [["verification","/verification"],["security-config","/security-config"],["automod","/automod"],["counter","/counter"],["counting","/counting"],["serverstatus","/serverstatus"],["tagrole","/tagrole"],["ban","/ban"],["unban","/unban"],["purge","/purge"],["purgeall","/purgeall"]],
    tools: [["embed","/embed"],["autoreact","/autoreact"],["automessage","/automessage"],["placeholders","/placeholders"],["dashboard","/dashboard"]],
    commands: [
      ["profile","/profile"],["voice","/voice"],["leaderboard","/leaderboard"],["imageurl","/imageurl"],["community","/community"],
      ["security","/security"],["bump","/bump"],["verification","/verification"],["security-config","/security-config"],["tagrole","/tagrole"],
      ["rankup","/rankup"],["alliance","/alliance"],["interactionrole","/interactionrole"],["ban","/ban"],["unban","/unban"],
      ["purge","/purge"],["purgeall","/purgeall"],["giveaway","/giveaway"],["embed","/embed"],["autoreact","/autoreact"],
      ["placeholders","/placeholders"],["automod","/automod"],["counter","/counter"],["counting","/counting"],["automessage","/automessage"]
    ],
    commands2: [
      ["serverstatus","/serverstatus"],["economy","/economy"],["balance","/balance"],["bag","/bag"],["work","/work"],
      ["mine","/mine"],["fish","/fish"],["gather","/gather"],["shop","/shop"],["buy","/buy"],
      ["sell","/sell"],["crime","/crime"],["daily","/daily"],["economy-top","/economy-top"],["market","/market"],
      ["wordgame","/wordgame"],["openbox","/openbox"]
    ]
  };
  const categorySelect = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId("molly_dash_category").setPlaceholder("1 · Elige una categoría")
      .addOptions([{label:"General",value:"general",emoji:"📚"},{label:"XP y rangos",value:"xp",emoji:"🏆"},{label:"Comunidad",value:"community",emoji:"🌷"},{label:"Seguridad y moderación",value:"security",emoji:"🛡️"},{label:"Herramientas",value:"tools",emoji:"🧩"},{label:"Tickets",value:"tickets",emoji:"🎟️"},{label:"Economía",value:"economy",emoji:"🪙"},{label:"Comunidad avanzada",value:"community_plus",emoji:"🪄"},{label:"Comandos Slash · 1",value:"commands",emoji:"⚙️"},{label:"Comandos Slash · 2",value:"commands2",emoji:"🧰"}])
  );
  const commandSelect = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId("molly_dash_commands:"+category).setPlaceholder("2 · Elige un comando")
      .addOptions((groups[category] || groups.general).map(([value,label]) => ({label, value, description:(category==="commands" || category==="commands2") ? "Administrar disponibilidad de este comando" : "Ver qué hace este comando"})))
  );
  const toggles = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("molly_dash_toggle:revival").setLabel(`Chat Revival: ${config.chatRevival.enabled ? "ON" : "OFF"}`).setStyle(config.chatRevival.enabled ? ButtonStyle.Success : ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("molly_dash_toggle:bump").setLabel(`Bump: ${config.bump.enabled ? "ON" : "OFF"}`).setStyle(config.bump.enabled ? ButtonStyle.Success : ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("molly_dash_toggle:verification").setLabel(`Verificación: ${config.verification?.[guildId]?.enabled ? "ON" : "OFF"}`).setStyle(config.verification?.[guildId]?.enabled ? ButtonStyle.Success : ButtonStyle.Danger)
  );
  if (category === "commands" || category === "commands2") {
    const commandName = target || "profile";
    const enabled = config.commandSettings?.[guildId]?.[commandName] !== false;
    const toggle = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("molly_dash_command_toggle:" + category + ":" + commandName)
        .setLabel((enabled ? "Desactivar " : "Activar ") + "/" + commandName)
        .setStyle(enabled ? ButtonStyle.Danger : ButtonStyle.Success)
        .setDisabled(["dashboard","help","ping","invite"].includes(commandName))
    );
    return [categorySelect, commandSelect, toggle];
  }
  if (category === "general") {
    const targetRow=new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("molly_dash_general_target")
      .setPlaceholder("2 · Ajustes generales").addOptions([{label:"Chat Revival",value:"revival",description:"Aviso por inactividad y rol de notificación"},{label:"Recordatorio",value:"bump",description:"Tiempo y mensaje del recordatorio"},{label:"Prefijo del servidor",value:"prefix",description:"Cambiar el prefijo de los comandos de usuario"}]));
    if(target==="revival"){
      const channelRow=new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId("molly_dash_revival_channel").setPlaceholder("3 · Canal fijo para revivir el chat").setChannelTypes(ChannelType.GuildText));
      const roleRow=new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId("molly_dash_general_role:revival").setPlaceholder("4 · Rol que recibirá el aviso"));
      const editRow=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_dash_general_edit:revival").setLabel("✏️ Editar intervalo y mensaje").setStyle(ButtonStyle.Primary));
      return [categorySelect,targetRow,channelRow,roleRow,editRow];
    }
    if(target==="bump"){
      const editRow=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_dash_general_edit:bump").setLabel("✏️ Editar recordatorio").setStyle(ButtonStyle.Primary));
      return [categorySelect,commandSelect,targetRow,editRow,toggles];
    }
    if(target==="prefix"){
      const editRow=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_dash_prefix_edit").setLabel("✏️ Cambiar prefijo").setStyle(ButtonStyle.Primary));
      return [categorySelect,targetRow,editRow];
    }
    return [categorySelect,commandSelect,targetRow,toggles];
  }
  if (category === "community_plus") {
    return [categorySelect, new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("molly_dash_open_community_tools")
        .setLabel("Abrir configuración de comunidad").setEmoji("🪄").setStyle(ButtonStyle.Primary)
    )];
  }
  if (category === "economy") {
    return [categorySelect,new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId("econ_dash_target").setPlaceholder("2 · Configurar economía")
      .addOptions([{label:"Canal de anuncios del mercado",value:"market_channel"},{label:"Activar o desactivar mercado",value:"market_toggle"}]))];
  }
  if (category === "tickets") {
    // El dashboard y /tickets usan el mismo editor y los mismos controles.
    return [categorySelect, ...ticketDashboardRows(guildId, target === "welcome" ? "panel" : target, "dashboard")];
  }
  if (category === "community" || category === "xp" || category === "security") {
    const targets = category === "community"
      ? [{label:"Canal de bienvenida",value:"welcome"},{label:"Modalidad de bienvenida",value:"welcome_mode"},{label:"Mensaje privado de bienvenida",value:"welcome_dm"},{label:"Canal de despedida",value:"goodbye"},{label:"Canal de boosts",value:"boost"},{label:"Canal de logs",value:"logs"},{label:"Rol para bienvenida",value:"welcome_role"},{label:"Rol para despedida",value:"goodbye_role"},{label:"Rol para boosts",value:"boost_role"},{label:"Usar embed guardado en bienvenida",value:"welcome_embed"},{label:"Usar embed guardado en bienvenida privada",value:"welcome_dm_embed"},{label:"Postulaciones / Apply",value:"apply"},{label:"Invitaciones",value:"invites"},{label:"Usar embed guardado en despedida",value:"goodbye_embed"},{label:"Usar embed guardado en boosts",value:"boost_embed"}]
      : category === "xp"
        ? [{label:"Canal de rankup",value:"rankup"},{label:"Canal de consejos",value:"thoughts"},{label:"Multiplicador XP",value:"multiplier"}]
        : [{label:"Canal trampa",value:"trap"},{label:"Acción Honeypot",value:"trap_action"},{label:"Días de historial al banear",value:"trap_days"},{label:"Ajustes CAPTCHA",value:"captcha_settings"},{label:"Canal CAPTCHA",value:"verification_channel"},{label:"Rol CAPTCHA",value:"verification_role"},{label:"Rol temporal CAPTCHA",value:"verification_temp_role"},{label:"Rol final CAPTCHA",value:"verification_final_role"},{label:"Duración del rol temporal",value:"verification_duration"},{label:"Rol por etiqueta",value:"tagrole_role"},{label:"Desactivar rol por etiqueta",value:"tagrole_disable"},{label:"Ajustes anti-spam",value:"antiSpam"},{label:"Registro de AutoMod nativo",value:"automod_logs"}];
    const targetRow = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder().setCustomId("molly_dash_channel_target").setPlaceholder("3 · Qué querés configurar").addOptions(targets)
    );
    if(target==="apply"||target==="invites")return [categorySelect,commandSelect,targetRow,...engagementDashboardRows(guildId,target)];
    if(target==="trap_action"){
      const current=config.security?.[guildId]?.trapAction||"ban";
      const row=new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("molly_dash_trap_action").setPlaceholder("Elegí qué debe hacer el Honeypot")
        .addOptions([{label:"Banear directamente",value:"ban",default:current==="ban"},{label:"Solo eliminar el mensaje",value:"delete",default:current==="delete"}]));
      return [categorySelect,commandSelect,targetRow,row];
    }
    if(target==="welcome_mode"){
      const current=guildSettings("guildEvents",guildId).welcomeMode||"public";
      const row=new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("molly_dash_welcome_mode").setPlaceholder("Elegí cómo se enviará la bienvenida").addOptions([{label:"Pública",value:"public",description:"Solo en el canal del servidor",emoji:"📢",default:current==="public"},{label:"Privada",value:"private",description:"Solo por mensaje directo",emoji:"✉️",default:current==="private"},{label:"Ambas",value:"both",description:"En el canal y por mensaje directo",emoji:"🌷",default:current==="both"}]));
      return [categorySelect,commandSelect,targetRow,row];
    }
    if(target==="welcome_dm"){
      const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_dash_edit_message:welcome_dm").setLabel("✏️ Editar mensaje privado y embed").setStyle(ButtonStyle.Primary));
      return [categorySelect,commandSelect,targetRow,row];
    }
    const roleTarget = ["welcome_role","goodbye_role","boost_role"].includes(target);
    if (["welcome_embed","welcome_dm_embed","goodbye_embed","boost_embed","apply","invites"].includes(target)) {
      const saved = getSavedEmbeds(guildId);
      const prefix = target === "welcome_dm_embed" ? "welcomeDm" : target.replace("_embed", "");
      const selectedId = guildSettings("guildEvents", guildId)[prefix + "EmbedTemplateId"] || "";
      const options = [{label:"Quitar embed guardado",value:"none",description:"Volver al mensaje o embed manual",default:!selectedId}];
      options.push(...saved.slice(0,24).map(item=>({
        label:item.name.slice(0,100),
        value:item.id,
        description:(item.title||item.description||"Plantilla guardada").slice(0,100),
        default:item.id===selectedId
      })));
      const row = new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
        .setCustomId("molly_dash_saved_embed:"+target).setPlaceholder(selectedId ? "Embed guardado seleccionado" : (saved.length?"Elegí un embed guardado":"No hay embeds guardados todavía"))
        .addOptions(options).setDisabled(!saved.length));
      return [categorySelect, commandSelect, targetRow, row];
    }
    const channelRow = new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder().setCustomId("molly_dash_channel:"+target).setPlaceholder("4 · Elegí el canal").setChannelTypes(ChannelType.GuildText).setDisabled(roleTarget || !["welcome","goodbye","boost","logs","rankup","thoughts","trap","verification_channel","automod_logs"].includes(target))
    );
    const eventRoleRow = new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder().setCustomId("molly_dash_event_role:"+target).setPlaceholder("4 · Elegí el rol que se mencionará").setDisabled(!roleTarget)
    );
    const canEditMessage = ["welcome","goodbye","boost","rankup","thoughts","multiplier","antiSpam","trap_days","captcha_settings"].includes(target);
    const editRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("molly_dash_edit_message:"+target).setLabel(["multiplier","thoughts","antiSpam","trap_days","captcha_settings"].includes(target)?"Editar ajustes":"Editar mensaje y embed").setStyle(ButtonStyle.Primary).setDisabled(!canEditMessage)
    );
    if (category === "security") {
      if (target === "automod_logs") return [categorySelect, commandSelect, targetRow, channelRow];
      if (target === "antiSpam") return [categorySelect, commandSelect, targetRow, channelRow, editRow];
      if (target === "verification_channel" || target === "verification_role") {
        const actionRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("molly_dash_toggle:verification").setLabel(`CAPTCHA: ${config.verification?.[guildId]?.enabled ? "ON" : "OFF"}`).setStyle(config.verification?.[guildId]?.enabled ? ButtonStyle.Success : ButtonStyle.Danger),
          new ButtonBuilder().setCustomId("molly_dash_publish_verification").setLabel("Publicar panel").setStyle(ButtonStyle.Primary)
        );
        const roleRow = new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId("molly_dash_role:verification").setPlaceholder("5 · Elegí el rol"));
        return [categorySelect, commandSelect, targetRow, target==="verification_role"?roleRow:channelRow, actionRow];
      }
      if (target === "verification_temp_role" || target === "verification_final_role") {
        const roleRow = new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId("molly_dash_role:"+(target==="verification_temp_role"?"verification_temp":"verification_final")).setPlaceholder("5 · Elegí el rol"));
        return [categorySelect, commandSelect, targetRow, roleRow];
      }
      if(target==="verification_duration"){
        const editRow=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_dash_edit_message:verification_duration").setLabel("Editar duración").setStyle(ButtonStyle.Primary));
        return [categorySelect,commandSelect,targetRow,editRow];
      }
      if (target === "tagrole_role") {
        const roleRow = new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId("molly_dash_role:tagrole").setPlaceholder("5 · Selecciona el rol"));
        return [categorySelect, commandSelect, targetRow, channelRow, roleRow];
      }
    return roleTarget ? [categorySelect, commandSelect, targetRow, eventRoleRow, editRow] : [categorySelect, commandSelect, targetRow, channelRow, editRow];
    }
    return roleTarget ? [categorySelect, commandSelect, targetRow, eventRoleRow, editRow] : [categorySelect, commandSelect, targetRow, channelRow, editRow];
  }
  return [categorySelect, commandSelect, toggles];
}

export async function registerDashboard(client) {
  // Publicar todos los comandos como GLOBALS para que aparezcan en todos
  // los servidores donde esté instalada Molly (la propagación puede tardar).
  // También limpiamos los registros antiguos por servidor para evitar duplicados.
  const guildIds = [...new Set([...configuredGuildIds(), ...client.guilds.cache.keys()].map(String))];
  if (!process.env.TOKEN) {
    console.error("[MOLLY] No se sincronizaron comandos: falta TOKEN.");
    return;
  }
  try {
    const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);
    const commands = [{"name":"help","description":"Mostrar la ayuda y los comandos de Molly"},{"name":"dashboard","description":"Abrir el panel de administración de Molly","default_member_permissions":"32"},{"name":"embed","description":"Crear un embed personalizado con todas sus opciones","default_member_permissions":"8192","options":[{"type":1,"name":"create","description":"Abrir el creador visual de embeds"},{"type":1,"name":"edit","description":"Editar un embed publicado por Molly","options":[{"type":3,"name":"mensaje","description":"ID del mensaje que contiene el embed","required":true},{"type":3,"name":"titulo","description":"Nuevo título","required":false},{"type":3,"name":"descripcion","description":"Nueva descripción","required":false}]},{"type":1,"name":"delete","description":"Eliminar un embed publicado por Molly","options":[{"type":3,"name":"mensaje","description":"ID del mensaje que contiene el embed","required":true}]}]},{"name":"autoreact","description":"Administrar autorreacciones automáticas","default_member_permissions":"32","options":[{"type":1,"name":"add","description":"Añadir una autorreacción","options":[{"type":3,"name":"palabra","description":"Texto que debe aparecer en el mensaje","required":true},{"type":3,"name":"emoji","description":"Emoji que Molly debe reaccionar","required":true}]},{"type":1,"name":"remove","description":"Eliminar una autorreacción","options":[{"type":3,"name":"palabra","description":"Texto que quieres eliminar","required":true}]},{"type":1,"name":"list","description":"Ver las autorreacciones configuradas"}]},{"name":"verification","description":"Alternativa para configurar CAPTCHA; usa /dashboard","default_member_permissions":"32","options":[{"type":1,"name":"setup","description":"Configurar el canal y el rol de verificación","options":[{"type":7,"name":"canal","description":"Canal público donde se verificará a los miembros","required":true,"channel_types":[0]},{"type":8,"name":"rol","description":"Rol que recibirá quien complete la verificación","required":true},{"type":8,"name":"rol_temporal","description":"Rol inicial temporal tras verificar","required":false},{"type":8,"name":"rol_final","description":"Rol que recibirá al terminar el tiempo","required":false},{"type":4,"name":"tiempo_minutos","description":"Duración del rol temporal en minutos","required":false,"min_value":1,"max_value":43200}]},{"type":1,"name":"disable","description":"Desactivar la verificación"},{"type":1,"name":"status","description":"Consultar la configuración de verificación"}]},{"name":"security","description":"Consultar el estado de seguridad del servidor","default_member_permissions":"32"},{"name":"recordatorio","description":"Consultar cuándo corresponde el próximo recordatorio de bump"},{"name":"bump","description":"Destacar este servidor en Molly Servers"},{"name":"profile","description":"Consultar un perfil","options":[{"type":6,"name":"usuario","description":"Usuario que quieres consultar","required":false}]},{"name":"voice","description":"Conectar Molly a un canal de voz","options":[{"type":1,"name":"join","description":"Unirse a tu canal de voz"},{"type":1,"name":"leave","description":"Salir del canal de voz"}]},{"name":"invite","description":"Obtener el enlace para invitar a Molly","options":[{"type":3,"name":"permisos","description":"Permisos que quieres conceder","required":false,"choices":[{"name":"Recomendados","value":"basic"},{"name":"Administrador","value":"admin"}]}]},{"name":"leaderboard","description":"Ver la clasificación de experiencia del servidor"},{"name":"ping","description":"Comprobar la latencia de Molly"},{"name":"placeholders","description":"Mostrar todos los placeholders disponibles"},{"name":"imageurl","description":"Subir una imagen a Molly y obtener un enlace público permanente","options":[{"type":11,"name":"archivo","description":"Imagen que se hará pública mediante un enlace permanente","required":true}]},{"name":"configurar","description":"Abrir paneles de configuración de Molly","default_member_permissions":"32","options":[{"type":1,"name":"bienvenida","description":"Configurar bienvenida, mensaje y roles"}]},{"name":"community","description":"Alternativa para configurar bienvenida, despedida, boosts y logs; usa /dashboard","default_member_permissions":"32","options":[{"type":1,"name":"set","description":"Configurar canales y mensajes","options":[{"type":7,"name":"bienvenida","description":"Canal de bienvenida","required":false,"channel_types":[0]},{"type":7,"name":"despedida","description":"Canal de despedida","required":false,"channel_types":[0]},{"type":7,"name":"boost","description":"Canal de boosts","required":false,"channel_types":[0]},{"type":7,"name":"logs","description":"Canal de registros","required":false,"channel_types":[0]},{"type":3,"name":"mensaje_bienvenida","description":"Mensaje de bienvenida","required":false},{"type":3,"name":"mensaje_despedida","description":"Mensaje de despedida","required":false},{"type":3,"name":"mensaje_boost","description":"Mensaje de boost","required":false},{"type":3,"name":"titulo_bienvenida","description":"Título del embed de bienvenida","required":false},{"type":3,"name":"descripcion_bienvenida","description":"Descripción del embed de bienvenida","required":false},{"type":3,"name":"titulo_despedida","description":"Título del embed de despedida","required":false},{"type":3,"name":"descripcion_despedida","description":"Descripción del embed de despedida","required":false},{"type":3,"name":"titulo_boost","description":"Título del embed de boost","required":false},{"type":3,"name":"descripcion_boost","description":"Descripción del embed de boost","required":false},{"type":3,"name":"plantilla_bienvenida","description":"Nombre exacto del embed guardado para bienvenida","required":false,"autocomplete":true},{"type":3,"name":"plantilla_bienvenida_privada","description":"Nombre exacto del embed guardado para bienvenida privada","required":false,"autocomplete":true},{"type":3,"name":"plantilla_despedida","description":"Nombre exacto del embed guardado para despedida","required":false,"autocomplete":true},{"type":3,"name":"plantilla_boost","description":"Nombre exacto del embed guardado para boosts","required":false,"autocomplete":true}]},{"type":1,"name":"thoughts","description":"Configurar consejos aleatorios de Molly (no cambia sus estados)","options":[{"type":7,"name":"canal","description":"Canal donde publicará los consejos","required":true,"channel_types":[0]},{"type":4,"name":"intervalo_minutos","description":"Tiempo entre consejos","required":true,"min_value":30,"max_value":10080},{"type":5,"name":"activar","description":"Activar o desactivar los consejos","required":true}]},{"type":1,"name":"status","description":"Ver la configuración de comunidad"}]},{"name":"community-test","description":"Enviar una vista previa de un evento de comunidad","default_member_permissions":"32","options":[{"type":3,"name":"evento","description":"Evento que quieres probar","required":true,"choices":[{"name":"Bienvenida","value":"welcome"},{"name":"Bienvenida privada","value":"welcomeDm"},{"name":"Despedida","value":"goodbye"},{"name":"Boost","value":"boost"},{"name":"Registros","value":"logs"}]}]},{"name":"security-config","description":"Alternativa para configurar Honeypot y anti-spam; usa /dashboard","default_member_permissions":"32","options":[{"type":1,"name":"set","description":"Configurar seguridad","options":[{"type":7,"name":"canal_trampa","description":"Canal que no debe usarse","required":false,"channel_types":[0]},{"type":3,"name":"accion_honeypot","description":"Acción al escribir en el canal trampa","required":false,"choices":[{"name":"Banear directamente","value":"ban"},{"name":"Solo eliminar el mensaje","value":"delete"}]},{"type":4,"name":"dias_historial","description":"Días de mensajes que se borrarán al banear (0 a 7)","required":false,"min_value":0,"max_value":7},{"type":5,"name":"anti_spam","description":"Activar o desactivar anti-spam","required":false},{"type":4,"name":"max_mensajes","description":"Mensajes por ventana de 6 segundos","required":false,"min_value":3,"max_value":20},{"type":4,"name":"timeout_minutos","description":"Duración del timeout anti-spam","required":false,"min_value":1,"max_value":1440}]},{"type":1,"name":"status","description":"Ver la configuración de seguridad"}]},{"name":"tagrole","description":"Configurar el rol automático por etiqueta de servidor","default_member_permissions":"32","options":[{"type":1,"name":"set","description":"Elegir el rol","options":[{"type":8,"name":"rol","description":"Rol que se asignará","required":true}]},{"type":1,"name":"disable","description":"Desactivar el rol automático"}]},{"name":"rankup","description":"Alternativa para configurar XP y rangos; usa /dashboard","default_member_permissions":"32","options":[{"type":1,"name":"set","description":"Configurar anuncio de rango","options":[{"type":7,"name":"canal","description":"Canal del anuncio","required":true,"channel_types":[0]},{"type":3,"name":"mensaje","description":"Mensaje con placeholders","required":true},{"type":3,"name":"titulo_embed","description":"Título opcional del embed","required":false},{"type":3,"name":"descripcion_embed","description":"Descripción opcional del embed","required":false}]},{"type":1,"name":"disable","description":"Desactivar anuncio de rango"},{"type":1,"name":"reward-add","description":"Añadir recompensa de rol a un nivel","options":[{"type":4,"name":"nivel","description":"Nivel que entrega el rol","required":true,"min_value":1,"max_value":10000},{"type":8,"name":"rol","description":"Rol que se entregará","required":true}]},{"type":1,"name":"reward-remove","description":"Eliminar recompensa de un nivel","options":[{"type":4,"name":"nivel","description":"Nivel de la recompensa","required":true,"min_value":1,"max_value":10000}]},{"type":1,"name":"multiplier","description":"Activar multiplicador temporal de XP","options":[{"type":4,"name":"valor","description":"Multiplicador de x1 a x10","required":true,"min_value":1,"max_value":10},{"type":4,"name":"duracion_minutos","description":"Duración en minutos","required":true,"min_value":1,"max_value":10080}]},{"type":1,"name":"multiplier-off","description":"Desactivar multiplicador y volver a x1"},{"type":1,"name":"recover","description":"Importar niveles anunciados por el bot anterior","options":[{"type":7,"name":"canal","description":"Canal donde el bot anterior publicaba los niveles","required":true,"channel_types":[0]}]}]},{"name":"alliance","description":"Administrar alianzas del servidor","default_member_permissions":"32","options":[{"type":1,"name":"add","description":"Añadir una alianza","options":[{"type":3,"name":"nombre","description":"Nombre","required":true},{"type":3,"name":"invitacion","description":"Enlace HTTPS","required":true},{"type":3,"name":"descripcion","description":"Descripción","required":false},{"type":8,"name":"rol","description":"Rol opcional para mencionar en el anuncio","required":false}]},{"type":1,"name":"remove","description":"Eliminar una alianza","options":[{"type":3,"name":"nombre","description":"Nombre","required":true}]},{"type":1,"name":"list","description":"Ver alianzas"},{"type":1,"name":"announce","description":"Publicar una alianza","options":[{"type":3,"name":"nombre","description":"Nombre","required":true},{"type":7,"name":"canal","description":"Canal","required":true,"channel_types":[0]}]}]},{"name":"interactionrole","description":"Configurar roles por reacción en un mensaje","default_member_permissions":"32","options":[{"type":1,"name":"add","description":"Vincular emoji y rol","options":[{"type":7,"name":"canal","description":"Canal del mensaje","required":true,"channel_types":[0]},{"type":3,"name":"mensaje","description":"ID del mensaje","required":true},{"type":3,"name":"emoji","description":"Emoji","required":true},{"type":8,"name":"rol","description":"Rol","required":true}]},{"type":1,"name":"remove","description":"Eliminar una regla","options":[{"type":3,"name":"mensaje","description":"ID del mensaje","required":true},{"type":3,"name":"emoji","description":"Emoji","required":true}]},{"type":1,"name":"list","description":"Ver reglas"}]},{"name":"ban","description":"Banear a un miembro del servidor","default_member_permissions":"4","options":[{"type":6,"name":"usuario","description":"Miembro que será baneado","required":true},{"type":3,"name":"motivo","description":"Motivo del baneo","required":false}]},{"name":"purge","description":"Eliminar una cantidad de mensajes recientes","default_member_permissions":"8192","options":[{"type":4,"name":"cantidad","description":"Cantidad de mensajes a eliminar (1 a 100)","required":true,"min_value":1,"max_value":100}]},{"name":"purgeall","description":"Limpiar hasta 1000 mensajes del canal actual","default_member_permissions":"8192"},{"name":"unban","description":"Retirar el baneo de un usuario","default_member_permissions":"4","options":[{"type":3,"name":"usuario_id","description":"ID del usuario","required":true},{"type":3,"name":"motivo","description":"Motivo","required":false}]},{"name":"giveaway","description":"Crear y administrar sorteos con botones","default_member_permissions":"32","options":[{"type":1,"name":"start","description":"Iniciar un sorteo","options":[{"type":7,"name":"canal","description":"Canal donde se publicará","required":true,"channel_types":[0]},{"type":3,"name":"premio","description":"Premio del sorteo","required":true},{"type":4,"name":"duracion_minutos","description":"Duración en minutos","required":true,"min_value":1,"max_value":10080},{"type":4,"name":"ganadores","description":"Cantidad de ganadores","required":false,"min_value":1,"max_value":10}]},{"type":1,"name":"end","description":"Finalizar un sorteo manualmente","options":[{"type":3,"name":"mensaje_id","description":"ID del mensaje del sorteo","required":true}]}]}];
    // Combinar los comandos activos, descartando alias antiguos y nombres duplicados.
    const allCommands = [...commands, ticketsSlashCommand, ...prefixSlashCommands, ...economySlashCommands, ...socialSlashCommands, ...serverToolSlashCommands, ...engagementSlashCommands, ...multiServerSlashCommands];
    const retiredCommands = new Set(["interact", "interactions"]);
    const seenCommandNames = new Set();
    const activeCommands = allCommands.filter(command => {
      const name = String(command?.name || "").toLowerCase();
      if (!name || retiredCommands.has(name) || seenCommandNames.has(name)) return false;
      seenCommandNames.add(name);
      return true;
    });
    // Discord can feature the first registered command in the application profile.
    // Put /dashboard first so members can discover the main administration panel.
    activeCommands.sort((a, b) => (a.name === "dashboard" ? -1 : b.name === "dashboard" ? 1 : 0));

    // Publicar la lista completa en el endpoint GLOBAL de Discord.
    // PUT reemplaza la lista global anterior y evita mantener versiones duplicadas.
    const globalRoute = Routes.applicationCommands(client.user.id);
    await rest.put(globalRoute, { body: activeCommands });
    const publishedGlobal = await rest.get(globalRoute);
    const missingGlobal = activeCommands.filter(command => !publishedGlobal.some(item => item.name === command.name));
    if (missingGlobal.length) {
      console.error("[MOLLY] Comandos globales que no quedaron publicados:", missingGlobal.map(item => item.name));
    }
    console.log("[MOLLY] Comandos GLOBAL sincronizados y verificados: " +
      publishedGlobal.map(command => `/${command.name}`).join(", "));

    // Retirar las copias por servidor que se publicaban antes.
    // Se limpian servidores actuales y los IDs heredados de configuración.
    for (const guildId of guildIds) {
      try {
        const guildRoute = Routes.applicationGuildCommands(client.user.id, guildId);
        await rest.put(guildRoute, { body: [] });
        console.log(`[MOLLY] Comandos locales retirados de ${guildId}; se usarán los globales.`);
      } catch (error) {
        // Si el bot ya no está en un servidor, Discord puede rechazar la limpieza.
        console.warn(`[MOLLY] No se pudieron retirar comandos locales de ${guildId}:`, error.message);
      }
    }
  } catch (error) {
    console.error("[MOLLY] No se pudieron sincronizar los comandos slash:", error);
  }
}


function guildSettings(bucket, guildId) {
  config[bucket][guildId] ||= {};
  return config[bucket][guildId];
}
async function publishHoneypotNotice(guild, settings) {
  if (!settings?.trapChannelId) return;
  const channel = await guild.channels.fetch(settings.trapChannelId).catch(() => null);
  if (!channel?.isTextBased()) return;
  const action = settings.trapAction || "ban";
  const description = action === "ban"
    ? "No escribas mensajes en este canal. Cualquier miembro sin permisos de moderación que envíe un mensaje aquí será baneado automáticamente."
    : "No escribas mensajes en este canal. Los mensajes enviados aquí serán eliminados automáticamente.";
  const embed = new EmbedBuilder().setColor(0xE7A1A1).setTitle("⚠️ Canal protegido por Honeypot")
    .setDescription(description)
    .addFields({ name: "Usuarios baneados", value: String(Number(getGuildState(guild.id).honeypotBans) || 0), inline: true })
    .setFooter({ text: "Molly • Seguridad del servidor" });
  let notice = null;
  if (settings.trapNoticeChannelId === channel.id && settings.trapNoticeMessageId) {
    notice = await channel.messages.fetch(settings.trapNoticeMessageId).catch(() => null);
  }
  if (notice) {
    await notice.edit({ embeds: [embed] }).catch(() => {});
  } else {
    notice = await channel.send({ embeds: [embed] }).catch(() => null);
    if (notice) {
      settings.trapNoticeChannelId = channel.id;
      settings.trapNoticeMessageId = notice.id;
      saveConfig();
    }
  }
}
async function refreshHoneypotNotice(guild, settings) {
  await publishHoneypotNotice(guild, settings);
}
// Receive Discord-native AutoMod executions and write a concise audit entry.
// The channel is configured independently for each guild from /dashboard.
export async function handleAutoModerationAction(execution) {
  const guild = execution.guild;
  if (!guild) return;
  const settings = guildSettings("security", guild.id);
  if (!settings.autoModLogChannelId) return;
  const channel = await guild.channels.fetch(settings.autoModLogChannelId).catch(() => null);
  if (!channel?.isTextBased()) return;
  const actionType = execution.action?.type ?? "desconocida";
  const actionNames = { 1: "Bloqueo de mensaje", 2: "Envío de alerta", 3: "Timeout", 4: "Bloqueo de interacción" };
  const fields = [
    { name: "Regla", value: String(execution.ruleName || execution.ruleId || "Regla de AutoMod").slice(0, 256), inline: true },
    { name: "Acción", value: actionNames[actionType] || String(actionType), inline: true },
    { name: "Usuario", value: execution.userId ? "<@" + execution.userId + "> (`" + execution.userId + "`)" : "No disponible", inline: false },
    { name: "Canal", value: execution.channelId ? "<#" + execution.channelId + ">" : "No disponible", inline: true }
  ];
  const embed = new EmbedBuilder().setColor(0xE8A8D8).setTitle("🛡️ AutoMod de Discord · Acción detectada")
    .setDescription("Discord ejecutó una acción de una regla nativa de AutoMod.")
    .addFields(fields).setTimestamp();
  if (execution.messageId && execution.channelId) embed.addFields({ name: "Mensaje", value: "[Abrir mensaje](https://discord.com/channels/" + guild.id + "/" + execution.channelId + "/" + execution.messageId + ")" });
  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(error => console.error("[MOLLY] No se pudo enviar el registro de AutoMod:", error.message));
}

async function sendConfiguredLog(guild, content) {
  const settings = guildSettings("guildEvents", guild.id);
  if (!settings.logChannelId) return;
  const channel = await guild.channels.fetch(settings.logChannelId).catch(() => null);
  if (channel?.isTextBased()) await channel.send({ content }).catch(() => {});
}
function buildSavedCommunityEmbed(template, guild, channel, member, roleId = null) {
  const rawColor = String(template?.color || "E8A8D8").replace(/^#/, "");
  const color = /^[0-9a-f]{6}$/i.test(rawColor) ? Number.parseInt(rawColor, 16) : 0xE8A8D8;
  const embed = new EmbedBuilder().setColor(color);
  if (template?.title) embed.setTitle(fillEventText(template.title, guild, channel, member, roleId).slice(0, 256));
  if (template?.description) embed.setDescription(fillEventText(template.description, guild, channel, member, roleId).slice(0, 4096));
  if (template?.image) embed.setImage(template.image);
  if (template?.thumbnail) embed.setThumbnail(template.thumbnail);
  if (template?.footer) embed.setFooter({ text: fillEventText(template.footer, guild, channel, member, roleId).slice(0, 2048) });
  return embed;
}
function buildSavedEmbedButtonRows(template, guildId) {
  const buttons = Array.isArray(template?.buttons) ? template.buttons.slice(0, 5) : [];
  if (!buttons.length) return [];
  const row = new ActionRowBuilder();
  for (const [index, item] of buttons.entries()) {
    const button = new ButtonBuilder().setLabel(String(item.label || "Abrir").slice(0, 80));
    if (item.action === "url") button.setStyle(ButtonStyle.Link).setURL(item.url);
    else if (item.action === "channel") button.setStyle(ButtonStyle.Link).setURL("https://discord.com/channels/" + guildId + "/" + item.channelId);
    else {
      const style = { primary: ButtonStyle.Primary, secondary: ButtonStyle.Secondary, success: ButtonStyle.Success };
      button.setStyle(style[item.style] || ButtonStyle.Primary).setCustomId("molly:embed:" + template.id + ":" + index);
    }
    row.addComponents(button);
  }
  return [row];
}
async function sendGuildEvent(channel, settings, prefix, fallback, guild, member, allowedUsers = []) {
  const title=settings[prefix+"EmbedTitle"]||"", description=settings[prefix+"EmbedDescription"]||"";
  const roleId=settings[prefix+"RoleId"];
  const templateId=settings[prefix+"EmbedTemplateId"];
  const savedTemplate=templateId?getSavedEmbed(guild.id,templateId):null;
  if(savedTemplate){
    const embed=buildSavedCommunityEmbed(savedTemplate,guild,channel,member,roleId);
    await channel.send({embeds:[embed],components:buildSavedEmbedButtonRows(savedTemplate,guild.id),allowedMentions:{users:allowedUsers,roles:roleId?[roleId]:[]}}).catch(()=>{});
    return;
  }
  if(title||description||settings[prefix+"EmbedImage"]){
    const rawColor=String(settings[prefix+"EmbedColor"]||"E8A8D8").replace(/^#/,"");
    const embed=new EmbedBuilder().setColor(/^[0-9a-f]{6}$/i.test(rawColor)?parseInt(rawColor,16):0xE8A8D8);
    if(title)embed.setTitle(fillEventText(title,guild,channel,member,roleId).slice(0,256));
    if(description)embed.setDescription(fillEventText(description,guild,channel,member,roleId).slice(0,4096));
    if(settings[prefix+"EmbedImage"])embed.setImage(settings[prefix+"EmbedImage"]);
    await channel.send({embeds:[embed],allowedMentions:{users:allowedUsers,roles:roleId?[roleId]:[]}}).catch(()=>{});
  }else{
    const template=settings[prefix+"Message"]||fallback;
    await channel.send({content:fillEventText(template,guild,channel,member,roleId),allowedMentions:{users:allowedUsers,roles:roleId?[roleId]:[]}}).catch(()=>{});
  }
}
function fillEventText(template, guild, channel, member, roleId = null) {
  return applyPlaceholders(template, guild, channel, {
    member: member ? "<@" + member.id + ">" : "",
    user: member ? "<@" + member.id + ">" : "",
    author: member?.user?.username || member?.username || "",
    username: member?.user?.username || member?.username || "",
    userId: member?.id || "",
    memberObject: member || null,
    role: roleId ? "<@&" + roleId + ">" : ""
  });
}

export async function sendCommunityEventTest(client, guildId, event, userId) {
  const guild = await client.guilds.fetch(String(guildId)).catch(() => null);
  if (!guild) throw new Error("No pude acceder al servidor seleccionado.");
  const member = await guild.members.fetch(String(userId)).catch(() => null);
  if (!member) throw new Error("No pude cargar tu miembro de prueba.");
  const settings = guildSettings("guildEvents", guild.id);
  if (event === "welcomeDm") {
    const content = fillEventText(settings.welcomeDmMessage || "¡Hola {member}! Esta es una vista previa privada.", guild, null, member).slice(0,1900);
    const saved = settings.welcomeDmEmbedTemplateId ? getSavedEmbed(guild.id, settings.welcomeDmEmbedTemplateId) : null;
    const payload = { content, allowedMentions: { users: [member.id] } };
    if (saved) payload.embeds = [buildSavedCommunityEmbed(saved, guild, null, member)];
    else if (settings.welcomeDmEmbedTitle || settings.welcomeDmEmbedDescription || settings.welcomeDmEmbedImage) {
      const raw = String(settings.welcomeDmEmbedColor || "E8A8D8").replace(/^#/, "");
      const embed = new EmbedBuilder().setColor(/^[0-9a-f]{6}$/i.test(raw) ? parseInt(raw,16) : 0xE8A8D8);
      if (settings.welcomeDmEmbedTitle) embed.setTitle(fillEventText(settings.welcomeDmEmbedTitle,guild,null,member).slice(0,256));
      if (settings.welcomeDmEmbedDescription) embed.setDescription(fillEventText(settings.welcomeDmEmbedDescription,guild,null,member).slice(0,4096));
      if (settings.welcomeDmEmbedImage) embed.setImage(settings.welcomeDmEmbedImage);
      payload.embeds = [embed];
    }
    await member.user.send(payload);
    return "Vista previa privada enviada por DM.";
  }
  if (event === "logs") {
    if (!settings.logChannelId) throw new Error("Primero configura el canal de registros.");
    const channel = await guild.channels.fetch(settings.logChannelId).catch(() => null);
    if (!channel?.isTextBased()) throw new Error("El canal de registros no está disponible.");
    await channel.send({ content: "🧪 Vista previa de registros de Molly · " + member.user.tag + " (" + member.id + ")", allowedMentions: { parse: [] } });
    return "Vista previa de registros enviada.";
  }
  const specs = {
    welcome: { channelId: settings.welcomeChannelId, prefix: "welcome", fallback: "👋 ¡Bienvenido/a {member} a {server}! Vista previa de bienvenida." },
    goodbye: { channelId: settings.goodbyeChannelId, prefix: "goodbye", fallback: "🌙 Hasta luego, {member}. Vista previa de despedida." },
    boost: { channelId: settings.boostChannelId, prefix: "boost", fallback: "💎 ¡Gracias {member} por impulsar {server}! Vista previa de boost." }
  };
  const spec = specs[event];
  if (!spec) throw new Error("Selecciona un evento válido.");
  if (!spec.channelId) throw new Error("Primero configura el canal de este evento.");
  const channel = await guild.channels.fetch(spec.channelId).catch(() => null);
  if (!channel?.isTextBased() || channel.guildId !== guild.id) throw new Error("El canal configurado no está disponible en este servidor.");
  await sendGuildEvent(channel, settings, spec.prefix, spec.fallback, guild, member, event === "goodbye" ? [] : [member.id]);
  return "Vista previa enviada en #" + channel.name + ".";
}

export async function handleGuildMemberAdd(member) {

  const primaryGuild = member.user?.primaryGuild || member.user?.primary_guild || null;
  const tagRoleId = config.serverTagRoles?.[member.guild.id];
  if (tagRoleId && primaryGuild?.identity_guild_id === member.guild.id && primaryGuild.identity_enabled === true) {
    const tagRole = await member.guild.roles.fetch(tagRoleId).catch(() => null);
    const botMember = member.guild.members.me;
    if (tagRole && botMember && tagRole.position < botMember.roles.highest.position && !member.roles.cache.has(tagRoleId)) {
      await member.roles.add(tagRole, "Ya tenía activa la etiqueta del servidor al entrar").catch(() => {});
    }
  }
  const settings = guildSettings("guildEvents", member.guild.id);
  const mode=settings.welcomeMode||"public";
  if (["public","both"].includes(mode) && settings.welcomeChannelId) {
    const channel = await member.guild.channels.fetch(settings.welcomeChannelId).catch(() => null);
    if (channel?.isTextBased()) await sendGuildEvent(channel,settings,"welcome","¡Bienvenido/a {member} a {server}!",member.guild,member,[member.id]);
  }
  if (["private","both"].includes(mode)) {
    const replace=value=>fillEventText(value,member.guild,null,member);
    const content=replace(settings.welcomeDmMessage||"¡Hola {member}! 🌷 Bienvenido/a a {server}. Nos alegra tenerte acá.").slice(0,1900);
    const savedDmEmbed=settings.welcomeDmEmbedTemplateId?getSavedEmbed(member.guild.id,settings.welcomeDmEmbedTemplateId):null;
    const payload={content,allowedMentions:{users:[member.id]}};
    if(savedDmEmbed){
      payload.embeds=[buildSavedCommunityEmbed(savedDmEmbed,member.guild,null,member)];
      payload.components=buildSavedEmbedButtonRows(savedDmEmbed,member.guild.id);
    }else{
      const title=settings.welcomeDmEmbedTitle||"",description=settings.welcomeDmEmbedDescription||"",image=settings.welcomeDmEmbedImage||"";
      if(title||description||image){
        const rawColor=String(settings.welcomeDmEmbedColor||"E8A8D8").replace(/^#/,"");
        const color=/^[0-9a-f]{6}$/i.test(rawColor)?Number.parseInt(rawColor,16):0xE8A8D8;
        const embed=new EmbedBuilder().setColor(color);
        if(title)embed.setTitle(replace(title).slice(0,256));
        if(description)embed.setDescription(replace(description).slice(0,4096));
        if(image)embed.setImage(image);
        payload.embeds=[embed];
      }
    }
    await member.user.send(payload).catch(()=>{});
  }
  await sendConfiguredLog(member.guild, "📥 Entró " + member.user.tag + " (" + member.id + ").");
}
export async function handleGuildMemberRemove(member) {

  const settings = guildSettings("guildEvents", member.guild.id);
  if (settings.goodbyeChannelId) {
    const channel = await member.guild.channels.fetch(settings.goodbyeChannelId).catch(() => null);
    if (channel?.isTextBased()) await sendGuildEvent(channel,settings,"goodbye","Hasta luego, {member}. ¡Gracias por formar parte de {server}!",member.guild,member,[]);
  }
  await sendConfiguredLog(member.guild, "📤 Salió " + member.user.tag + " (" + member.id + ").");
}
export async function handleGuildMemberUpdate(oldMember, newMember) {

  const before = oldMember.user?.primaryGuild || oldMember.user?.primary_guild || null;
  const after = newMember.user?.primaryGuild || newMember.user?.primary_guild || null;
  const roleId = config.serverTagRoles?.[newMember.guild.id];
  if (roleId && (after?.identity_guild_id === newMember.guild.id || before?.identity_guild_id === newMember.guild.id)) {
    const hadTag = before?.identity_guild_id === newMember.guild.id && before?.identity_enabled === true;
    const hasTag = after?.identity_enabled === true;
    if (hadTag !== hasTag) {
      const role = await newMember.guild.roles.fetch(roleId).catch(() => null);
      const botMember = newMember.guild.members.me;
      if (role && botMember && role.position < botMember.roles.highest.position) {
        if (hasTag && !newMember.roles.cache.has(roleId)) await newMember.roles.add(role, "Activó la etiqueta del servidor").catch(() => {});
        if (!hasTag && newMember.roles.cache.has(roleId)) await newMember.roles.remove(role, "Desactivó la etiqueta del servidor").catch(() => {});
      }
    }
  }
  const settings = guildSettings("guildEvents", newMember.guild.id);
  if (!oldMember.premiumSince && newMember.premiumSince) {
    if (settings.boostChannelId) {
      const channel = await newMember.guild.channels.fetch(settings.boostChannelId).catch(() => null);
      if (channel?.isTextBased()) await sendGuildEvent(channel,settings,"boost","¡Gracias {member} por impulsar {server}!",newMember.guild,newMember,[newMember.id]);
    }
    await sendConfiguredLog(newMember.guild, "🚀 " + newMember.user.tag + " impulsó el servidor.");
  } else if (oldMember.premiumSince && !newMember.premiumSince) {
    await sendConfiguredLog(newMember.guild, "↘️ " + newMember.user.tag + " dejó de impulsar el servidor.");
  }
}
async function processRoleTransitions(client, guildId) {
  const guildState = getGuildState(guildId);
  const transitions = guildState.roleTransitions || {};
  for (const [userId, task] of Object.entries(transitions)) {
    if (Date.now() < Number(task.dueAt)) continue;
    try {
      const guild = await client.guilds.fetch(guildId);
      const member = await guild.members.fetch(userId);
      if (task.removeRoleId) await member.roles.remove(task.removeRoleId, "Terminó el rol temporal");
      if (task.addRoleId) await member.roles.add(task.addRoleId, "Rol definitivo tras la verificación");
    } catch (error) {
      console.error("[MOLLY] No pude completar el cambio de rol temporal:", error.message);
    }
    delete transitions[userId];
    saveState();
  }
}
async function handleSecurityMessage(message) {
  const settings = guildSettings("security", message.guild.id);
  const authorMember = await message.guild.members.fetch(message.author.id).catch(() => null);
  if (authorMember?.permissions.has(PermissionFlagsBits.ManageMessages) || authorMember?.permissions.has(PermissionFlagsBits.Administrator)) return false;
  if (settings.trapChannelId === message.channel.id) {
    const deleteDays = Math.max(0, Math.min(7, Number(settings.banDeleteDays) || 0));
    const action = settings.trapAction || "ban";
    const deleted = await message.delete().then(() => true).catch(() => false);
    if (action === "ban") {
      const banned = await message.guild.members.ban(message.author.id, {
        deleteMessageSeconds: deleteDays * 86400,
        reason: "Honeypot: mensaje enviado en el canal reservado"
      }).then(() => true).catch(error => {
        console.error("[MOLLY] No pude aplicar el baneo del Honeypot:", error.message);
        return false;
      });
      if (banned) {
        const guildState = getGuildState(message.guild.id);
        guildState.honeypotBans = (Number(guildState.honeypotBans) || 0) + 1;
        saveState();
        await refreshHoneypotNotice(message.guild, settings);
      }
      await sendConfiguredLog(message.guild, "🚨 Honeypot: " + message.author.tag + " (" + message.author.id + ") escribió en <#" + message.channel.id + ">. Mensaje eliminado: " + (deleted ? "sí" : "no") + ". Baneo: " + (banned ? "aplicado" : "fallido") + ". Total baneados: " + (Number(getGuildState(message.guild.id).honeypotBans) || 0) + ". Historial eliminado: " + deleteDays + " días.");
    } else {
      await sendConfiguredLog(message.guild, "🚨 Honeypot: " + message.author.tag + " (" + message.author.id + ") escribió en <#" + message.channel.id + ">. Mensaje eliminado: " + (deleted ? "sí" : "no") + ". Acción configurada: solo eliminar.");
    }
    return true;
  }
  if (settings.antiSpamEnabled === false) return false;
  const key = message.guild.id + ":" + message.author.id;
  const now = Date.now();
  const recent = (spamWindows.get(key) || []).filter(time => now - time < 6000);
  recent.push(now);
  spamWindows.set(key, recent);
  if (spamWindows.size > 5000) {
    for (const [windowKey, entries] of spamWindows) {
      const isDuplicateWindow = windowKey.endsWith(":duplicate");
      const fresh = isDuplicateWindow
        ? entries.filter(entry => entry && now - Number(entry.time) < 12000)
        : entries.filter(time => now - Number(time) < 6000);
      if (fresh.length) spamWindows.set(windowKey, fresh); else spamWindows.delete(windowKey);
    }
  }
  const mentionSpam = message.mentions.users.size + message.mentions.roles.size >= Math.max(2, Number(settings.maxMentions) || 5);
  const linkCount = (message.content.match(/https?:\/\//gi) || []).length;
  const excessiveLinks = linkCount >= Math.max(2, Number(settings.maxLinks) || 5);
  const normalized = message.content.toLowerCase().replace(/\s+/g, " ").trim();
  const duplicateKey = key + ":duplicate";
  const previous = spamWindows.get(duplicateKey) || [];
  const duplicateTimes = previous.filter(entry => now - entry.time < 12000);
  duplicateTimes.push({ time: now, content: normalized.slice(0, 500) });
  spamWindows.set(duplicateKey, duplicateTimes);
  const duplicateSpam = normalized.length >= 8 && duplicateTimes.filter(entry => entry.content === normalized.slice(0, 500)).length >= Math.max(2, Number(settings.maxDuplicates) || 4);
  if (mentionSpam || excessiveLinks || duplicateSpam || recent.length >= Math.max(3, Number(settings.maxMessages) || 6)) {
    await message.delete().catch(() => {});
    const member = await message.guild.members.fetch(message.author.id).catch(() => null);
    if (member?.moderatable) await member.timeout(Math.max(1, Number(settings.timeoutMinutes) || 2) * 60_000, "AutoMod de Molly: comportamiento repetitivo o spam").catch(() => {});
    const reason = mentionSpam ? "menciones excesivas" : excessiveLinks ? "envío masivo de enlaces" : duplicateSpam ? "mensajes duplicados" : "frecuencia de mensajes";
    await sendConfiguredLog(message.guild, "🛡️ AutoMod de Molly: medida aplicada a " + message.author.tag + " por " + reason + ".");
    return true;
  }
  return false;
}

export function stopCommunityFeatures() { if (revivalInterval) clearInterval(revivalInterval); revivalInterval = null; }

export function startCommunityFeatures(client) {
  if (revivalInterval) clearInterval(revivalInterval);
  revivalInterval = setInterval(async () => {
    for (const guildId of configuredGuildIds()) {
      const guildState = getGuildState(guildId);
      if (config.chatRevival.enabled && guildState.lastActivityAt && config.chatRevival.channelIds?.[guildId]) {
        const activityAt = Number(guildState.lastActivityAt);
        const dueAt = activityAt + config.chatRevival.inactiveMinutes * 60_000;
        if (Date.now() >= dueAt && guildState.revivalSentForActivityAt !== activityAt) {
          try {
            const channel = await client.channels.fetch(config.chatRevival.channelIds[guildId]);
            if (channel?.isTextBased()) {
              const guild = channel.guild;
              const roleId = guild?.roles?.cache?.has(config.chatRevival.roleId) ? config.chatRevival.roleId : null;
              const roleMention = roleId ? `<@&${roleId}>` : "";
              await channel.send({
                content: "🌷 **¡Hora de revivir el chat!**\n" + applyPlaceholders(config.chatRevival.message, guild, channel, { role: roleMention }).trim(),
                allowedMentions: { roles: roleId ? [roleId] : [] }
              });
              guildState.revivalSentForActivityAt = activityAt;
              saveState();
            }
          } catch (error) { console.error(`[MOLLY] Error enviando Chat Revival en ${guildId}:`, error); }
        }
      }
      await checkBumpReminder(client, guildId, guildState);
      await processRoleTransitions(client, guildId);
      const thought=config.thoughts?.[guildId];
      if(thought?.enabled&&thought.channelId&&Date.now()-Number(thought.lastSentAt||0)>=Math.max(30,Number(thought.intervalMinutes)||180)*60000){
        const tips=[
          "💡 Consejo de Molly: usa `m;afk [motivo]` para avisar que no estás disponible y `m;back` cuando regreses.",
          "💡 ¿Cómo vas de experiencia? Compruébalo con `m;rank` o mira la clasificación con `m;top`.",
          "💡 No olvides reclamar tu recompensa diaria con `m;daily`.",
          "💡 Puedes ver consejos y comandos útiles cuando quieras con `m;tip`.",
          "💡 Consejo: usa `/profile` para consultar tu perfil y tus estadísticas."
        ];
        const channel=await client.channels.fetch(thought.channelId).catch(()=>null);
        if(channel?.isTextBased()){await channel.send(tips[randomInt(tips.length)]).catch(()=>{});thought.lastSentAt=Date.now();saveConfig();}
      }
      for (const giveaway of (config.giveaways?.[guildId] || []).filter(item => !item.ended && Date.now() >= item.endsAt)) {
        const guild = client.guilds.cache.get(guildId);
        if (guild) await finishGiveaway(guild, giveaway.messageId).catch(() => {});
      }
    }
  }, 30_000);
}

export async function handleCommunityMessage(message) {
  if (!message.guild || message.author.bot) return;
  if (await handleSecurityMessage(message)) return true;
  await handleVerificationMessage(message);
  const rules = config.autoReactions?.[message.guild.id] || [];
  for (const rule of rules) {
    if (rule.keyword && message.content.toLowerCase().includes(rule.keyword.toLowerCase())) {
      try { await message.react(rule.emoji); }
      catch (error) { console.error("[MOLLY] No pude aplicar autorreacción:", error.message); }
    }
  }
  const guildState = getGuildState(message.guild.id);
  guildState.lastActivityAt = Date.now();
  guildState.lastActivityChannelId = message.channel.id;
  guildState.revivalSentForActivityAt = null;
  saveState();
}

export async function handleBumpMessage(message) {
  if (!message.guild || message.author.id !== config.bump.botId) return false;
  const text = [message.content, ...message.embeds.map(embed => [embed.title, embed.description, ...(embed.fields || []).map(field => field.value)].filter(Boolean).join(" "))].join(" ").toLowerCase();
  const confirmed = /bump done|bump successful|successfully bumped|has been bumped|bump realizado|bump completado/.test(text);
  if (!confirmed) return false;
  const guildState = getGuildState(message.guild.id);
  guildState.lastBumpAt = Date.now();
  guildState.lastBumpChannelId = message.channel.id;
  guildState.bumpReminderSentFor = null;
  saveState();
  return true;
}

async function deleteVerificationPrompt(client, challenge) {
  if (!challenge?.dmChannelId || !challenge?.dmMessageId) return;
  try {
    const dm = await client.channels.fetch(challenge.dmChannelId);
    await dm?.messages?.delete(challenge.dmMessageId);
  } catch {}
}

function makeVerificationCode() {
  return String(randomInt(100000, 1000000));
}

async function handleVerificationMessage(message) {
  const settings = config.verification?.[message.guild.id];
  if (!settings?.enabled || message.channel.id !== settings.channelId) return;
  const challengeKey = message.guild.id + ":" + message.author.id;
  const challenge = verificationChallenges.get(challengeKey);
  if (!challenge || challenge.guildId !== message.guild.id || challenge.channelId !== message.channel.id) return;

  const submitted = message.content.trim();
  if (!/^\d{6}$/.test(submitted)) return;

  await message.delete().catch(() => {});
  if (Date.now() > challenge.expiresAt) {
    verificationChallenges.delete(challengeKey);
    await deleteVerificationPrompt(message.client, challenge);
    await message.channel.send({ content: `⌛ <@${message.author.id}>, tu código de verificación caducó. Pulsa **Verificarme** para generar otro.`, allowedMentions: { users: [message.author.id] } }).catch(() => {});
    return;
  }

  if (submitted !== challenge.code) {
    challenge.attemptsLeft -= 1;
    if (challenge.attemptsLeft <= 0) {
      verificationChallenges.delete(challengeKey);
      await deleteVerificationPrompt(message.client, challenge);
      await message.channel.send({ content: `❌ <@${message.author.id}>, agotaste los intentos. Pulsa **Verificarme** para comenzar de nuevo.`, allowedMentions: { users: [message.author.id] } }).catch(() => {});
    } else {
      await message.channel.send({ content: `❌ Código incorrecto. A <@${message.author.id}> le quedan ${challenge.attemptsLeft} intentos.`, allowedMentions: { users: [message.author.id] } }).catch(() => {});
    }
    return;
  }

  verificationChallenges.delete(challengeKey);
  await deleteVerificationPrompt(message.client, challenge);
  try {
    const member = await message.guild.members.fetch(message.author.id);
    const role = await message.guild.roles.fetch(settings.roleId);
    if (!role) throw new Error("El rol configurado ya no existe.");
    await member.roles.add(role, "Verificación CAPTCHA completada");
    if (settings.temporaryRoleId) {
      await member.roles.add(settings.temporaryRoleId, "Rol temporal tras verificar");
      const guildState = getGuildState(message.guild.id);
      guildState.roleTransitions ||= {};
      guildState.roleTransitions[member.id] = {
        dueAt: Date.now() + Math.max(1, Number(settings.temporaryMinutes) || 60) * 60_000,
        removeRoleId: settings.temporaryRoleId,
        addRoleId: settings.finalRoleId || null
      };
      saveState();
    } else if (settings.finalRoleId) {
      await member.roles.add(settings.finalRoleId, "Rol posterior a la verificación");
    }
    await message.channel.send({ content: `✅ <@${message.author.id}>, ¡verificación completada! Ya tienes el rol ${role}.`, allowedMentions: { users: [message.author.id], roles: [role.id] } });
  } catch (error) {
    console.error("[MOLLY] Error asignando el rol de verificación:", error);
    await message.channel.send({ content: `⚠️ <@${message.author.id}>, el código era correcto, pero no pude asignarte el rol. Avísale a un moderador.`, allowedMentions: { users: [message.author.id] } }).catch(() => {});
  }
}

export async function handleVerificationInteraction(interaction) {
  if (interaction.isChatInputCommand() && interaction.commandName === "verification") {
    if (!interaction.guild || !isAdmin(interaction.member)) {
      await interaction.reply({ content: "Necesitas el permiso Gestionar servidor para configurar la verificación.", ephemeral: true });
      return true;
    }
    const action = interaction.options.getSubcommand();
    if (action === "setup") {
      const channel = interaction.options.getChannel("canal", true);
      const role = interaction.options.getRole("rol", true);
      if (!channel.isTextBased() || !channel.guild || channel.guild.id !== interaction.guild.id) {
        await interaction.reply({ content: "Selecciona un canal de texto de este servidor.", ephemeral: true });
        return true;
      }
      if (role.id === interaction.guild.id || role.managed) {
        await interaction.reply({ content: "Ese rol no se puede asignar mediante la verificación.", ephemeral: true });
        return true;
      }
      config.verification[interaction.guild.id] = {
        enabled: true, channelId: channel.id, roleId: role.id, expiresSeconds: 300, maxAttempts: 5,
        temporaryRoleId: interaction.options.getRole("rol_temporal")?.id || null,
        finalRoleId: interaction.options.getRole("rol_final")?.id || null,
        temporaryMinutes: interaction.options.getInteger("tiempo_minutos") || 60
      };
      saveConfig();
      const panel = new EmbedBuilder()
        .setColor(0xE8A8D8)
        .setTitle("🔐 Verificación de Molly")
        .setDescription("Pulsa el botón para recibir por privado un código de un solo uso. Escribilo en este canal dentro de 5 minutos; tu mensaje se borrará automáticamente.");
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("molly_verify_start").setLabel("Verificarme").setStyle(ButtonStyle.Success).setEmoji("🔒")
      );
      await channel.send({ embeds: [panel], components: [row] });
      await interaction.reply({ content: `✅ Verificación activada en ${channel}. El rol asignado será ${role}.`, ephemeral: true });
      return true;
    }
    if (action === "disable") {
      if (config.verification[interaction.guild.id]) config.verification[interaction.guild.id].enabled = false;
      saveConfig();
      await interaction.reply({ content: "La verificación quedó desactivada.", ephemeral: true });
      return true;
    }
    const settings = config.verification[interaction.guild.id];
    await interaction.reply({
      content: settings?.enabled
        ? `✅ Activada\nCanal: <#${settings.channelId}>\nRol: <@&${settings.roleId}>\nCaducidad: 5 minutos\nIntentos: 5`
        : "La verificación no está configurada o está desactivada.",
      ephemeral: true
    });
    return true;
  }

  if (!interaction.isButton() || interaction.customId !== "molly_verify_start") return false;
  const guild = interaction.guild;
  const settings = guild && config.verification?.[guild.id];
  if (!guild || !settings?.enabled || interaction.channelId !== settings.channelId) {
    await interaction.reply({ content: "La verificación no está activa en este canal.", ephemeral: true });
    return true;
  }
  const member = await guild.members.fetch(interaction.user.id);
  if (member.roles.cache.has(settings.roleId)) {
    await interaction.reply({ content: "Ya tienes el rol de verificado.", ephemeral: true });
    return true;
  }
  const challengeKey = guild.id + ":" + interaction.user.id;
  const existing = verificationChallenges.get(challengeKey);
  if (existing && Date.now() < existing.expiresAt) {
    await interaction.reply({ content: "Ya tenés una verificación pendiente. Revisá tus mensajes privados y escribí el código en este canal.", ephemeral: true });
    return true;
  }
  const code = makeVerificationCode();
  const expiresAt = Date.now() + 5 * 60_000;
  let dm;
  let dmPrompt;
  try {
    dm = await interaction.user.createDM();
    dmPrompt = await dm.send("🔐 Tu código de verificación de Molly es: **" + code + "**\nEs de un solo uso, sirve durante 5 minutos y debés escribirlo en el canal <#" + interaction.channelId + "> del servidor **" + guild.name + "**. Tenés 5 intentos.");
  } catch {
    await interaction.reply({ content: "No pude mandarte un mensaje privado. Activá los mensajes directos para este servidor y volvé a tocar **Verificarme**.", ephemeral: true });
    return true;
  }
  verificationChallenges.set(challengeKey, {
    code, guildId: guild.id, channelId: interaction.channelId,
    dmChannelId: dm.id, dmMessageId: dmPrompt.id, expiresAt, attemptsLeft: 5
  });
  await interaction.reply({ content: "📩 Te mandé el código por mensaje privado. Escribí sus seis dígitos en este canal dentro de 5 minutos.", ephemeral: true });
  setTimeout(async () => {
    const current = verificationChallenges.get(challengeKey);
    if (current?.dmMessageId === dmPrompt.id && Date.now() >= current.expiresAt) {
      verificationChallenges.delete(challengeKey);
      await deleteVerificationPrompt(interaction.client, current);
    }
  }, 5 * 60_000 + 1000).unref?.();
  return true;
}

export async function handleAutoReactInteraction(interaction) {
  if (!interaction.isChatInputCommand() || interaction.commandName !== "autoreact") return false;
  if (!interaction.guild || !isAdmin(interaction.member)) {
    await interaction.reply({ content: "Necesitas el permiso Gestionar servidor para configurar autorreacciones.", ephemeral: true });
    return true;
  }
  const action = interaction.options.getSubcommand();
  const guildRules = config.autoReactions[interaction.guild.id] ||= [];
  if (action === "add") {
    const keyword = interaction.options.getString("palabra", true).trim().toLowerCase();
    const emoji = interaction.options.getString("emoji", true).trim();
    if (!keyword || keyword.length > 80 || !emoji || emoji.length > 100) { await interaction.reply({ content: "La palabra o el emoji no son válidos.", ephemeral: true }); return true; }
    if (guildRules.some(rule => rule.keyword === keyword)) { await interaction.reply({ content: "Esa palabra ya tiene una reacción configurada.", ephemeral: true }); return true; }
    guildRules.push({ keyword, emoji });
    saveConfig();
    await interaction.reply({ content: "✅ Autorreacción añadida: cuando un mensaje incluya **" + keyword + "**, Molly reaccionará con " + emoji + ".", ephemeral: true });
    return true;
  }
  if (action === "remove") {
    const keyword = interaction.options.getString("palabra", true).trim().toLowerCase();
    const before = guildRules.length;
    config.autoReactions[interaction.guild.id] = guildRules.filter(rule => rule.keyword !== keyword);
    saveConfig();
    await interaction.reply({ content: before === config.autoReactions[interaction.guild.id].length ? "No encontré esa palabra." : "🗑️ Autorreacción eliminada.", ephemeral: true });
    return true;
  }
  const description = guildRules.length ? guildRules.map(rule => "• **" + rule.keyword + "** → " + rule.emoji).join("\n") : "No hay autorreacciones configuradas.";
  await interaction.reply({ content: description, ephemeral: true });
  return true;
}

async function finishGiveaway(guild,messageId){
  const list=config.giveaways?.[guild.id]||[], giveaway=list.find(x=>x.messageId===messageId&&!x.ended);
  if(!giveaway)return null;
  giveaway.ended=true;saveConfig();
  const channel=await guild.channels.fetch(giveaway.channelId).catch(()=>null);
  const message=await channel?.messages.fetch(messageId).catch(()=>null);
  if(!message)return "El sorteo se cerró en la base de datos, pero no encontré su mensaje.";
  const entrants=[...new Set(giveaway.entrants||[])], winners=[];
  while(entrants.length&&winners.length<Math.min(giveaway.winners||1,entrants.length))winners.push(entrants.splice(randomInt(entrants.length),1)[0]);
  const embed=new EmbedBuilder().setColor(0xE8A8D8).setTitle("🎉 Sorteo finalizado: "+giveaway.prize)
    .setDescription(winners.length?"Ganador(es): "+winners.map(id=>"<@"+id+">").join(", ")+"\nParticipantes: **"+giveaway.entrants.length+"**":"No hubo participantes.\nParticipantes: **0**");
  await message.edit({embeds:[embed],components:[]});
  if(winners.length)await channel.send({content:"🎊 Felicidades "+winners.map(id=>"<@"+id+">").join(", ")+" — ganaste **"+giveaway.prize+"**.",allowedMentions:{users:winners}});
  return "Sorteo finalizado. Ganadores: "+(winners.map(id=>"<@"+id+">").join(", ")||"ninguno");
}


export async function handleDashboardInteraction(interaction) {

  if (interaction.isChatInputCommand() && interaction.commandName === "community-test") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitas Gestionar servidor para probar eventos.",ephemeral:true}); return true; }
    await interaction.deferReply({ephemeral:true});
    try {
      const result = await sendCommunityEventTest(interaction.client, interaction.guild.id, interaction.options.getString("evento", true), interaction.user.id);
      await interaction.editReply("🧪 " + result + " Se usó tu cuenta como miembro de prueba; no se modificaron roles ni membresías.");
    } catch (error) {
      await interaction.editReply("No se pudo enviar la prueba: " + String(error.message || "Error desconocido").slice(0,500));
    }
    return true;
  }

  if (interaction.isButton() && interaction.customId.startsWith("molly:embed:")) {
    const [, , templateId, rawIndex] = interaction.customId.split(":");
    const template = interaction.guildId ? getSavedEmbed(interaction.guildId, templateId) : null;
    const button = template?.buttons?.[Number(rawIndex)];
    if (!template || !button) {
      await interaction.reply({ content: "Esta acción ya no está disponible. El embed pudo haber sido actualizado.", ephemeral: true }).catch(() => {});
      return true;
    }
    if (button.action === "channel") {
      const target = interaction.guild?.channels?.cache?.get(button.channelId) || await interaction.guild?.channels?.fetch(button.channelId).catch(() => null);
      if (!target) await interaction.reply({ content: "No pude encontrar el canal configurado.", ephemeral: true });
      else await interaction.reply({ content: "📍 Podés ir al canal desde aquí: <#" + target.id + ">\nhttps://discord.com/channels/" + interaction.guildId + "/" + target.id, ephemeral: true });
      return true;
    }
    if (button.action === "message") {
      const content = String(button.message || "Esta acción está disponible.").slice(0, 1900);
      await interaction.reply({ content, ephemeral: true, allowedMentions: { parse: [] } });
      return true;
    }
    if (button.action === "dm") {
      const content = String(button.message || "¡Hola!").slice(0, 1900);
      try {
        await interaction.user.send({ content, allowedMentions: { parse: [] } });
        await interaction.reply({ content: "✉️ Te envié un mensaje privado.", ephemeral: true });
      } catch {
        await interaction.reply({ content: "No pude enviarte un mensaje privado. Revisá tus ajustes de privacidad.", ephemeral: true });
      }
      return true;
    }
    if (button.action === "ephemeral_embed") {
      const selected = getSavedEmbed(interaction.guildId, button.embedId);
      if (!selected) await interaction.reply({ content: "El embed privado ya no está disponible.", ephemeral: true });
      else await interaction.reply({ embeds: [buildSavedCommunityEmbed(selected, interaction.guild, interaction.channel, interaction.member)], ephemeral: true, allowedMentions: { parse: [] } });
      return true;
    }
    if (button.action === "ephemeral_embeds") {
      const selected = (button.embedIds || []).map(id => getSavedEmbed(interaction.guildId, id)).filter(Boolean).slice(0, 10);
      if (!selected.length) await interaction.reply({ content: "Los embeds privados ya no están disponibles.", ephemeral: true });
      else await interaction.reply({ embeds: selected.map(item => buildSavedCommunityEmbed(item, interaction.guild, interaction.channel, interaction.member)), ephemeral: true, allowedMentions: { parse: [] } });
      return true;
    }
    await interaction.reply({ content: "Esta acción no está configurada correctamente.", ephemeral: true });
    return true;
  }
  if (interaction.isAutocomplete() && interaction.commandName === "community") {
    if (!interaction.guildId) { await interaction.respond([]).catch(() => {}); return true; }
    const focused = interaction.options.getFocused(true);
    const supported = ["plantilla_bienvenida","plantilla_bienvenida_privada","plantilla_despedida","plantilla_boost"];
    if (!supported.includes(focused.name)) { await interaction.respond([]).catch(() => {}); return true; }
    const query = String(focused.value || "").trim().toLocaleLowerCase("es");
    const saved = getSavedEmbeds(interaction.guildId);
    const choices = saved
      .filter(item => !query || String(item.name || "").toLocaleLowerCase("es").includes(query))
      .slice(0, 24)
      .map(item => ({ name: String(item.name || "Embed guardado").slice(0, 100), value: String(item.id).slice(0, 100) }));
    if (!query || "quitar".includes(query) || "ninguno".includes(query)) choices.unshift({ name: "Quitar plantilla guardada", value: "none" });
    await interaction.respond(choices.slice(0, 25)).catch(() => {});
    return true;
  }

  if (interaction.isStringSelectMenu() && interaction.customId === "molly_dash_autoreact_action") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitas Gestionar servidor.",ephemeral:true}); return true; }
    const action=interaction.values[0], rules=config.autoReactions?.[interaction.guild.id]||[];
    if(action==="add"){
      const modal=new ModalBuilder().setCustomId("molly_dash_autoreact_add").setTitle("Añadir autorreacción");
      modal.addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("keyword").setLabel("Palabra o frase").setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(true)),
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("emoji").setLabel("Emoji de reacción").setStyle(TextInputStyle.Short).setMaxLength(100).setRequired(true))
      );
      await interaction.showModal(modal); return true;
    }
    if(action==="remove"){
      const options=rules.slice(0,25).map((rule,index)=>({label:String(rule.keyword).slice(0,100),value:String(index),description:String(rule.emoji||"Emoji configurado").slice(0,100)}));
      if(!options.length){await interaction.reply({content:"No hay autorreacciones para eliminar.",ephemeral:true});return true;}
      await interaction.update({embeds:[new EmbedBuilder().setColor(0xE8A8D8).setTitle("🧩 Molly • Eliminar autorreacción").setDescription("Selecciona la regla que quieres quitar.")],components:[new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("molly_dash_autoreact_remove").setPlaceholder("Selecciona una palabra").addOptions(options))]});
      return true;
    }
    const description=rules.length?rules.map(rule=>"• **"+rule.keyword+"** → "+rule.emoji).join("\n"):"No hay autorreacciones configuradas.";
    await interaction.reply({content:description,ephemeral:true}); return true;
  }
  if (interaction.isModalSubmit() && interaction.customId === "molly_dash_autoreact_add") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitas Gestionar servidor.",ephemeral:true}); return true; }
    const keyword=interaction.fields.getTextInputValue("keyword").trim().toLowerCase(), emoji=interaction.fields.getTextInputValue("emoji").trim();
    const rules=config.autoReactions[interaction.guild.id] ||= [];
    if(!keyword||!emoji||rules.some(rule=>rule.keyword===keyword)){await interaction.reply({content:"La palabra ya existe o los datos no son válidos.",ephemeral:true});return true;}
    rules.push({keyword,emoji});saveConfig();
    await interaction.reply({content:"✅ Autorreacción añadida: **"+keyword+"** → "+emoji,ephemeral:true});return true;
  }
  if (interaction.isStringSelectMenu() && interaction.customId === "molly_dash_autoreact_remove") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitas Gestionar servidor.",ephemeral:true}); return true; }
    const rules=config.autoReactions[interaction.guild.id]||[], index=Number(interaction.values[0]);
    if(!Number.isInteger(index)||!rules[index]){await interaction.reply({content:"Esa regla ya no existe.",ephemeral:true});return true;}
    const [removed]=rules.splice(index,1);saveConfig();
    await interaction.update({content:"🗑️ Autorreacción eliminada: **"+removed.keyword+"**.",embeds:[],components:[]});return true;
  }

  if (interaction.isChatInputCommand() && interaction.commandName === "security") {
    if (!interaction.guild) {
      await interaction.reply({ content: "Este comando solo funciona dentro de un servidor.", ephemeral: true });
      return true;
    }
    const settings = guildSettings("security", interaction.guild.id);
    const trap = settings.trapChannelId ? await interaction.guild.channels.fetch(settings.trapChannelId).catch(() => null) : null;
    const bot = await interaction.guild.members.fetchMe().catch(() => null);
    const perms = trap && bot ? trap.permissionsFor(bot) : null;
    const checks = [
      ["Ver canal", perms?.has(PermissionFlagsBits.ViewChannel)],
      ["Leer historial", perms?.has(PermissionFlagsBits.ReadMessageHistory)],
      ["Borrar mensajes", perms?.has(PermissionFlagsBits.ManageMessages)],
      ["Banear miembros", bot?.permissions?.has(PermissionFlagsBits.BanMembers)]
    ];
    const embed = new EmbedBuilder().setColor(0xE8A8D8).setTitle("🛡️ Molly · Estado de seguridad")
      .setDescription("**Canal trampa:** " + (trap ? "<#" + trap.id + ">" : "Sin configurar") +
        "\n**Usuarios baneados por Honeypot:** " + (Number(getGuildState(interaction.guild.id).honeypotBans) || 0) +
        "\n**Acción:** " + (settings.trapAction || "ban") +
        "\n**Historial eliminado:** " + (Number(settings.banDeleteDays) || 0) + " días" +
        "\n**Anti-spam:** " + (settings.antiSpamEnabled === false ? "Desactivado" : "Activado") +
        "\n**Límite:** " + (Number(settings.maxMessages) || 6) + " mensajes en 6 segundos" +
        "\n**Timeout anti-spam:** " + (Number(settings.timeoutMinutes) || 2) + " minutos")
      .addFields({ name: "Permisos para el canal trampa", value: trap ? checks.map(([name, ok]) => (ok ? "✅ " : "❌ ") + name).join("\n") : "Configura primero el canal trampa con /security-config set." });
    await interaction.reply({ embeds: [embed], ephemeral: true });
    return true;
  }

  if (interaction.isChannelSelectMenu() && interaction.customId === "molly_dash_interaction_channel") {
    const channelId=interaction.values[0];
    await interaction.update({content:"Ahora elegí el rol que se asignará con la reacción.",embeds:[],components:[new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId("molly_dash_interaction_role:"+channelId).setPlaceholder("Seleccioná un rol"))]});
    return true;
  }
  if (interaction.isRoleSelectMenu() && interaction.customId.startsWith("molly_dash_interaction_role:")) {
    const channelId=interaction.customId.split(":")[1], roleId=interaction.values[0];
    const role=await interaction.guild.roles.fetch(roleId).catch(()=>null),bot=interaction.guild.members.me;
    if(!role||role.managed||role.id===interaction.guild.id||!bot||role.position>=bot.roles.highest.position){await interaction.reply({content:"Ese rol no se puede asignar. Revisá la jerarquía de Molly.",ephemeral:true});return true;}
    const modal=new ModalBuilder().setCustomId("molly_dash_interaction_details:"+channelId+":"+roleId).setTitle("Detalles del interaction role");
    modal.addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("message").setLabel("ID del mensaje").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(20)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("emoji").setLabel("Emoji de reacción").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(50))
    );
    await interaction.showModal(modal);return true;
  }
  if (interaction.isChannelSelectMenu() && interaction.customId === "molly_dash_giveaway_channel") {
    const channelId=interaction.values[0];
    const modal=new ModalBuilder().setCustomId("molly_dash_giveaway_form:"+channelId).setTitle("Configurar sorteo");
    modal.addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("prize").setLabel("Premio").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(200)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("minutes").setLabel("Duración en minutos").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(5)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("winners").setLabel("Cantidad de ganadores").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(2))
    );
    await interaction.showModal(modal);return true;
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith("molly_dash_interaction_details:")) {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true}); return true; }
    const [,channelId,roleId]=interaction.customId.split(":");
    const channel=await interaction.guild.channels.fetch(channelId).catch(()=>null);
    const role=await interaction.guild.roles.fetch(roleId).catch(()=>null);
    const messageId=interaction.fields.getTextInputValue("message").trim(),emoji=interaction.fields.getTextInputValue("emoji").trim();
    if(!channel?.messages||!/^[0-9]{17,20}$/.test(messageId)||!role){await interaction.reply({content:"Revisá el mensaje y el canal seleccionados.",ephemeral:true});return true;}
    try{
      const target=await channel.messages.fetch(messageId);await target.react(emoji);
      config.interactionRoles ||= {};const rules=config.interactionRoles[interaction.guild.id] ||= [];
      rules.push({channelId,messageId,emoji,roleId});saveConfig();
      await interaction.reply({content:"✅ Interaction role creado en "+channel+" con "+role+".",ephemeral:true});
    }catch{await interaction.reply({content:"No pude encontrar el mensaje o agregar la reacción. Revisá el ID, el emoji y los permisos.",ephemeral:true});}
    return true;
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith("molly_dash_giveaway_form:")) {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true}); return true; }
    const channelId=interaction.customId.split(":")[1],channel=await interaction.guild.channels.fetch(channelId).catch(()=>null);
    const prize=interaction.fields.getTextInputValue("prize").trim(),minutes=Number(interaction.fields.getTextInputValue("minutes")),winners=Number(interaction.fields.getTextInputValue("winners"));
    if(!channel?.send||!prize||!Number.isInteger(minutes)||minutes<1||minutes>10080||!Number.isInteger(winners)||winners<1||winners>20){await interaction.reply({content:"Revisá el premio, la duración (1–10080 minutos) y los ganadores (1–20).",ephemeral:true});return true;}
    const endsAt=Date.now()+minutes*60000;
    const embed=new EmbedBuilder().setColor(0xE8A8D8).setTitle("🎉 Sorteo: "+prize.slice(0,200)).setDescription("Pulsa el botón para participar.\nGanadores: **"+winners+"**\nFinaliza: <t:"+Math.floor(endsAt/1000)+":R>\nParticipantes: **0**");
    const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_giveaway_join:pending").setLabel("Participar (0)").setEmoji("🎟️").setStyle(ButtonStyle.Success));
    const sent=await channel.send({embeds:[embed],components:[row]});row.components[0].setCustomId("molly_giveaway_join:"+sent.id);await sent.edit({components:[row]});
    config.giveaways ||= {};const list=config.giveaways[interaction.guild.id] ||= [];list.push({messageId:sent.id,channelId:channel.id,prize,endsAt,winners,entrants:[],ended:false});saveConfig();
    await interaction.reply({content:"🎉 Sorteo publicado en "+channel+".",ephemeral:true});return true;
  }

  if (interaction.isModalSubmit() && interaction.customId.startsWith("molly_dash_action:")) {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true}); return true; }
    const action=interaction.customId.split(":")[1], guildId=interaction.guild.id;
    const val=id=>{try{return interaction.fields.getTextInputValue(id).trim();}catch{return "";}};
    const num=id=>Number(val(id));
    if(action==="rewardAdd"||action==="rewardRemove"){
      const level=num("level");
      if(!Number.isInteger(level)||level<1||level>10000){await interaction.reply({content:"El nivel debe ser un número entero entre 1 y 10000.",ephemeral:true});return true;}
      config.rankRewards ||= {}; const rewards=config.rankRewards[guildId] ||= [];
      if(action==="rewardRemove"){config.rankRewards[guildId]=rewards.filter(x=>Number(x.level)!==level);saveConfig();await interaction.reply({content:"Recompensa del nivel "+level+" eliminada si existía.",ephemeral:true});return true;}
      const roleId=val("role"), role=await interaction.guild.roles.fetch(roleId).catch(()=>null), bot=interaction.guild.members.me;
      if(!role||role.managed||role.id===guildId||!bot||role.position>=bot.roles.highest.position){await interaction.reply({content:"No puedo asignar ese rol. Comprueba el ID y la jerarquía de Molly.",ephemeral:true});return true;}
      const existing=rewards.find(x=>Number(x.level)===level); if(existing)existing.roleId=role.id;else rewards.push({level,roleId:role.id});
      rewards.sort((a,b)=>a.level-b.level);saveConfig();await interaction.reply({content:"Recompensa guardada: nivel "+level+" → "+role,ephemeral:true});return true;
    }
    if(action==="recover"){
      const channelId=val("channel"),channel=await interaction.guild.channels.fetch(channelId).catch(()=>null);
      if(!channel?.messages){await interaction.reply({content:"No encontré un canal válido con ese ID.",ephemeral:true});return true;}
      const messages=await channel.messages.fetch({limit:100}).catch(()=>null);
      if(!messages){await interaction.reply({content:"No pude leer ese canal. Revisa permisos.",ephemeral:true});return true;}
      const imports=new Map();
      for(const oldMessage of messages.values()){
        if(!oldMessage.author.bot)continue;
        const body=[oldMessage.content,...oldMessage.embeds.map(e=>[e.title,e.description,...(e.fields||[]).map(x=>x.value)].join(" "))].join(" ");
        const match=body.match(/(?:level|nivel|rank|rango)\s*[:#-]?\s*(\d{1,5})/i);if(!match)continue;
        let user=oldMessage.mentions.users.first();
        if(!user&&oldMessage.reference?.messageId){const replied=await oldMessage.channel.messages.fetch(oldMessage.reference.messageId).catch(()=>null);user=replied?.author?.bot?null:replied?.author||null;}
        if(!user){const id=body.match(/<@!?(\d{17,20})>|\b(\d{17,20})\b/),uid=id?.[1]||id?.[2];if(uid)user=await interaction.client.users.fetch(uid).catch(()=>null);}
        if(user&&!user.bot)imports.set(user.id,Math.max(imports.get(user.id)||0,Number(match[1])));
      }
      let imported=0;
      for(const [userId,level] of imports){
        setGuildLevel(guildId,userId,level);imported++;
        const member=await interaction.guild.members.fetch(userId).catch(()=>null),bot=interaction.guild.members.me;
        if(member&&bot)for(const reward of (config.rankRewards?.[guildId]||[]).filter(x=>Number(x.level)<=level)){
          const role=await interaction.guild.roles.fetch(reward.roleId).catch(()=>null);
          if(role&&!role.managed&&role.position<bot.roles.highest.position&&!member.roles.cache.has(role.id))await member.roles.add(role,"Recompensa por nivel recuperado").catch(()=>{});
        }
      }
      config.rankupRecovery ||= {};config.rankupRecovery[guildId]={channelId:channel.id,lastImportedAt:Date.now()};saveConfig();
      await interaction.reply({content:"Recuperación terminada: "+imported+" perfiles actualizados desde hasta 100 mensajes.",ephemeral:true});return true;
    }
    if(action==="rankupDisable"){config.rankup ||= {};delete config.rankup[guildId];saveConfig();await interaction.reply({content:"Anuncios de rankup desactivados; las recompensas de nivel se mantienen.",ephemeral:true});return true;}
    if(action==="multiplierOff"){config.xpSettings ||= {};config.xpSettings[guildId]={multiplier:1,multiplierExpiresAt:0};saveConfig();await interaction.reply({content:"Multiplicador desactivado. XP vuelve a x1.",ephemeral:true});return true;}
    if(action==="allianceAnnounce"){
      const name=val("name").toLowerCase(),channel=await interaction.guild.channels.fetch(val("channel")).catch(()=>null),alliance=(config.alliances?.[guildId]||[]).find(x=>x.name.toLowerCase()===name);
      if(!alliance||!channel?.send){await interaction.reply({content:"No encontré la alianza o el canal indicado.",ephemeral:true});return true;}
      const desc=applyPlaceholders(alliance.description||"¡Conocé a nuestra comunidad aliada!",interaction.guild,channel,{alliance:alliance.name,allianceLink:alliance.invite,role:alliance.roleId?"<@&"+alliance.roleId+">":""});
      const embed=new EmbedBuilder().setColor(0xE8A8D8).setTitle("🤝 "+alliance.name).setDescription(desc).addFields({name:"Invitación",value:alliance.invite});
      await channel.send({embeds:[embed],allowedMentions:{roles:alliance.roleId?[alliance.roleId]:[]}});await interaction.reply({content:"Alianza publicada en "+channel+".",ephemeral:true});return true;
    }
    if(action==="allianceAdd"||action==="allianceRemove"){
      config.alliances ||= {};const list=config.alliances[guildId] ||= [],name=val("name").slice(0,80);
      if(action==="allianceRemove"){const before=list.length;config.alliances[guildId]=list.filter(x=>x.name.toLowerCase()!==name.toLowerCase());saveConfig();await interaction.reply({content:before===config.alliances[guildId].length?"No encontré esa alianza.":"Alianza eliminada.",ephemeral:true});return true;}
      const invite=val("invite"), roleInput=val("role").trim();try{const url=new URL(invite);if(url.protocol!=="https:"||list.some(x=>x.name.toLowerCase()===name.toLowerCase()))throw new Error();let roleId=null;if(roleInput){const role=await interaction.guild.roles.fetch(roleInput).catch(()=>null),bot=interaction.guild.members.me;if(!role||role.managed||role.id===guildId||!bot||role.position>=bot.roles.highest.position)throw new Error();roleId=role.id;}list.push({name,invite:url.toString(),description:val("description").slice(0,500),roleId});saveConfig();await interaction.reply({content:"Alianza añadida: "+name,ephemeral:true});}catch{await interaction.reply({content:"Usá un nombre único, un enlace HTTPS válido y, si agregaste un rol, comprobá su ID y jerarquía.",ephemeral:true});}return true;
    }
    if(action==="interactionList"){
      const rules=config.interactionRoles?.[guildId]||[];
      await interaction.reply({content:rules.length?rules.map(x=>"<#"+x.channelId+"> · "+x.messageId+" · "+x.emoji+" → <@&"+x.roleId+">").join("\n"):"No hay interaction roles configurados.",ephemeral:true});return true;
    }
    if(action==="allianceList"){
      const list=config.alliances?.[guildId]||[];
      await interaction.reply({content:list.length?list.map(x=>"• "+x.name+" — "+x.invite).join("\n"):"Todavía no hay alianzas.",ephemeral:true});return true;
    }
    if(action==="interactionAdd"||action==="interactionRemove"){
      config.interactionRoles ||= {};const rules=config.interactionRoles[guildId] ||= [],messageId=val("message"),emoji=val("emoji");
      if(action==="interactionRemove"){config.interactionRoles[guildId]=rules.filter(x=>!(x.messageId===messageId&&x.emoji===emoji));saveConfig();await interaction.reply({content:"Regla de reacción eliminada si existía.",ephemeral:true});return true;}
      const channel=await interaction.guild.channels.fetch(val("channel")).catch(()=>null),role=await interaction.guild.roles.fetch(val("role")).catch(()=>null),bot=interaction.guild.members.me;
      if(!channel?.messages||!/^\d{17,20}$/.test(messageId)||!role||role.managed||role.id===guildId||!bot||role.position>=bot.roles.highest.position){await interaction.reply({content:"Comprueba los IDs, el rol y la jerarquía de Molly.",ephemeral:true});return true;}
      try{const message=await channel.messages.fetch(messageId);await message.react(emoji);rules.push({channelId:channel.id,messageId,emoji,roleId:role.id});saveConfig();await interaction.reply({content:"Interaction role conectado a "+message.url+" con "+role+".",ephemeral:true});}catch{await interaction.reply({content:"No pude encontrar el mensaje o añadir esa reacción. Revisa permisos y emoji.",ephemeral:true});}return true;
    }
    if(action==="giveawayStart"){
      const channel=await interaction.guild.channels.fetch(val("channel")).catch(()=>null),prize=val("prize"),minutes=num("minutes"),winners=num("winners");
      if(!channel?.send||!prize||!Number.isInteger(minutes)||minutes<1||minutes>10080||!Number.isInteger(winners)||winners<1||winners>20){await interaction.reply({content:"Comprueba canal, premio, duración (1–10080 min) y ganadores (1–20).",ephemeral:true});return true;}
      const endsAt=Date.now()+minutes*60000,embed=new EmbedBuilder().setColor(0xE8A8D8).setTitle("🎉 Sorteo: "+prize.slice(0,200)).setDescription("Pulsa el botón para participar.\nGanadores: **"+winners+"**\nFinaliza: <t:"+Math.floor(endsAt/1000)+":R>\nParticipantes: **0**");
      const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_giveaway_join:pending").setLabel("Participar (0)").setEmoji("🎟️").setStyle(ButtonStyle.Success));
      const sent=await channel.send({embeds:[embed],components:[row]});row.components[0].setCustomId("molly_giveaway_join:"+sent.id);await sent.edit({components:[row]});
      config.giveaways ||= {};const list=config.giveaways[guildId] ||= [];list.push({messageId:sent.id,channelId:channel.id,prize,endsAt,winners,entrants:[],ended:false});saveConfig();
      await interaction.reply({content:"Sorteo publicado en "+channel+".",ephemeral:true});return true;
    }
    if(action==="giveawayEnd"){
      const result=await finishGiveaway(interaction.guild,val("message"));await interaction.reply({content:result||"No encontré ese sorteo activo.",ephemeral:true});return true;
    }
  }

  if (interaction.isModalSubmit() && interaction.customId === "molly_dash_message:welcome_dm") {
    const e=guildSettings("guildEvents",interaction.guild.id),message=interaction.fields.getTextInputValue("message").trim(),title=interaction.fields.getTextInputValue("title").trim(),description=interaction.fields.getTextInputValue("description").trim(),color=interaction.fields.getTextInputValue("color").trim().replace(/^#/,"")||"E8A8D8",image=interaction.fields.getTextInputValue("image").trim();
    if(!/^[0-9a-f]{6}$/i.test(color)){await interaction.reply({content:"El color debe tener seis caracteres hexadecimales.",ephemeral:true});return true;}
    if(image){try{if(new URL(image).protocol!=="https:")throw new Error();}catch{await interaction.reply({content:"La imagen debe usar una URL HTTPS válida.",ephemeral:true});return true;}}
    Object.assign(e,{welcomeDmMessage:message.slice(0,1800),welcomeDmEmbedTitle:title.slice(0,256),welcomeDmEmbedDescription:description.slice(0,1800),welcomeDmEmbedColor:color,welcomeDmEmbedImage:image});saveConfig();
    await interaction.reply({content:"✅ Bienvenida privada y su embed guardados.",ephemeral:true});return true;
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith("molly_dash_message:")) {
    if (!interaction.guild || !isAdmin(interaction.member)) {
      await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true}); return true;
    }
    const target=interaction.customId.split(":")[1];
    if (target==="multiplier") {
      const value=Number(interaction.fields.getTextInputValue("value")), minutes=Number(interaction.fields.getTextInputValue("minutes"));
      if(!Number.isInteger(value)||value<1||value>10||!Number.isInteger(minutes)||minutes<1||minutes>10080){await interaction.reply({content:"Usa un multiplicador entero de x1 a x10 y una duración de 1 a 10080 minutos.",ephemeral:true});return true;}
      config.xpSettings ||= {}; config.xpSettings[interaction.guild.id]={multiplier:value,multiplierExpiresAt:Date.now()+minutes*60000}; saveConfig();
      await interaction.reply({content:"✨ Multiplicador x"+value+" activado durante "+minutes+" minutos.",ephemeral:true}); return true;
    }
    if(target==="trap_days"){
      const days=Number(interaction.fields.getTextInputValue("days"));
      if(!Number.isInteger(days)||days<0||days>7){await interaction.reply({content:"Los días deben estar entre 0 y 7.",ephemeral:true});return true;}
      const settings=guildSettings("security",interaction.guild.id);settings.banDeleteDays=days;saveConfig();
      await refreshHoneypotNotice(interaction.guild,settings);
      await interaction.reply({content:"✅ Historial del Honeypot actualizado: "+days+" días.",ephemeral:true});return true;
    }
    if(target==="verification_duration"){
      const current=config.verification?.[interaction.guild.id]||{};
      modal.addComponents(addInput("minutes","Duración del rol temporal (1 a 43200 min)",current.temporaryMinutes||60,5));
      await interaction.showModal(modal); return true;
    }
    if(target==="captcha_settings"){
      const seconds=Number(interaction.fields.getTextInputValue("seconds")),attempts=Number(interaction.fields.getTextInputValue("attempts"));
      if(!Number.isInteger(seconds)||seconds<60||seconds>1800||!Number.isInteger(attempts)||attempts<1||attempts>10){await interaction.reply({content:"Usa una vigencia de 60 a 1800 segundos y entre 1 y 10 intentos.",ephemeral:true});return true;}
      config.verification ||= {};config.verification[interaction.guild.id] ||= {enabled:false};Object.assign(config.verification[interaction.guild.id],{expiresSeconds:seconds,maxAttempts:attempts});saveConfig();
      await interaction.reply({content:"✅ Ajustes CAPTCHA guardados.",ephemeral:true});return true;
    }
    if (target==="thoughts") {
      const interval=Number(interaction.fields.getTextInputValue("interval")), enabled=interaction.fields.getTextInputValue("enabled").trim().toLowerCase();
      if(!Number.isInteger(interval)||interval<30||interval>10080||!["true","false"].includes(enabled)){await interaction.reply({content:"El intervalo debe ser de 30 a 10080 minutos y activar debe ser true o false.",ephemeral:true});return true;}
      config.thoughts ||= {}; config.thoughts[interaction.guild.id] ||= {channelId:null,lastSentAt:0};
      Object.assign(config.thoughts[interaction.guild.id],{intervalMinutes:interval,enabled:enabled==="true"}); saveConfig();
      await interaction.reply({content:"🌷 Consejos "+(enabled==="true"?"activados":"desactivados")+" · intervalo: "+interval+" minutos.",ephemeral:true}); return true;
    }
    if (target==="antiSpam") {
      const max=Number(interaction.fields.getTextInputValue("max")), timeout=Number(interaction.fields.getTextInputValue("timeout")), enabled=interaction.fields.getTextInputValue("enabled").trim().toLowerCase();
      if(!Number.isInteger(max)||max<3||max>20||!Number.isInteger(timeout)||timeout<1||timeout>1440||!["true","false"].includes(enabled)){await interaction.reply({content:"Límite: 3–20 mensajes; timeout: 1–1440 minutos; activar: true o false.",ephemeral:true});return true;}
      const settings=guildSettings("security",interaction.guild.id); Object.assign(settings,{maxMessages:max,timeoutMinutes:timeout,antiSpamEnabled:enabled==="true"}); saveConfig();
      await interaction.reply({content:"🛡️ Ajustes anti-spam guardados.",ephemeral:true}); return true;
    }
    const message=interaction.fields.getTextInputValue("message").trim();
    const title=interaction.fields.getTextInputValue("title").trim();
    const description=interaction.fields.getTextInputValue("description").trim();
    const welcomeColor=target==="welcome"?interaction.fields.getTextInputValue("color").trim().replace(/^#/,""):"";
    const welcomeImage=target==="welcome"?interaction.fields.getTextInputValue("image").trim():"";
    if(target==="welcome"&&welcomeColor&&!/^[0-9a-f]{6}$/i.test(welcomeColor)){await interaction.reply({content:"El color debe tener seis caracteres hexadecimales.",ephemeral:true});return true;}
    if(target==="welcome"&&welcomeImage){try{if(new URL(welcomeImage).protocol!=="https:")throw new Error();}catch{await interaction.reply({content:"La imagen debe usar una URL HTTPS válida.",ephemeral:true});return true;}}
    if (target==="rankup") {
      config.rankup ||= {}; config.rankup[interaction.guild.id] ||= {};
      Object.assign(config.rankup[interaction.guild.id],{message:message.slice(0,1800),embedTitle:title.slice(0,256),embedDescription:description.slice(0,3500)});
    } else {
      const settings=guildSettings("guildEvents",interaction.guild.id);
      const keys={welcome:["welcomeMessage","welcomeEmbedTitle","welcomeEmbedDescription"],goodbye:["goodbyeMessage","goodbyeEmbedTitle","goodbyeEmbedDescription"],boost:["boostMessage","boostEmbedTitle","boostEmbedDescription"]}[target];
      if (!keys) { await interaction.reply({content:"Esta opción no permite editar mensajes.",ephemeral:true}); return true; }
      settings[keys[0]]=message.slice(0,1800); settings[keys[1]]=title.slice(0,256); settings[keys[2]]=description.slice(0,1800);
      if(target==="welcome"){settings.welcomeEmbedColor=welcomeColor||"E8A8D8";settings.welcomeEmbedImage=welcomeImage;}
    }
    saveConfig();
    await interaction.reply({content:"✅ Mensaje y embed guardados. Puedes seguir ajustando el canal desde el dashboard.",ephemeral:true});
    return true;
  }

  if (interaction.isChatInputCommand() && interaction.commandName === "configurar") {
    if (!interaction.guild || !isAdmin(interaction.member)) {
      await interaction.reply({ content: "Necesitás el permiso Gestionar servidor para configurar Molly.", ephemeral: true });
      return true;
    }
    if (interaction.options.getSubcommand() === "bienvenida") {
      const settings = guildSettings("guildEvents", interaction.guild.id);
      const channel = settings.welcomeChannelId ? "<#" + settings.welcomeChannelId + ">" : "Sin configurar";
      const mode = ({ public: "Pública", private: "Privada", both: "Pública y privada" })[settings.welcomeMode || "public"];
      const panel = new EmbedBuilder()
        .setColor(0xE8A8D8)
        .setTitle("🌷 Molly · Configuración de bienvenida")
        .setDescription("Configurá desde este panel cómo recibe Molly a los nuevos miembros. Los cambios se guardan en la configuración del servidor.")
        .addFields(
          { name: "Canal", value: channel, inline: true },
          { name: "Modalidad", value: mode, inline: true },
          { name: "Rol automático", value: settings.welcomeRoleId ? "<@&" + settings.welcomeRoleId + ">" : "Sin configurar", inline: true },
          { name: "Mensaje privado", value: settings.welcomeDmMessage ? "Personalizado" : "Mensaje predeterminado", inline: true }
        )
        .setFooter({ text: "Molly · Los controles son privados y solo para administradores." });
      await interaction.reply({
        embeds: [panel, dashboardEmbed("community", interaction.guild.id)],
        components: dashboardRows(interaction.guild.id, "community", "welcome"),
        ephemeral: true
      });
      return true;
    }
  }
  if (interaction.isChatInputCommand() && interaction.commandName === "community") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true}); return true; }
    const settings = guildSettings("guildEvents", interaction.guild.id);
    if (interaction.options.getSubcommand() === "thoughts") {
      const channel=interaction.options.getChannel("canal",true), interval=interaction.options.getInteger("intervalo_minutos",true), enabled=interaction.options.getBoolean("activar",true);
      config.thoughts ||= {}; config.thoughts[interaction.guild.id]={channelId:channel.id,intervalMinutes:interval,enabled,lastSentAt:config.thoughts[interaction.guild.id]?.lastSentAt||0};
      saveConfig();
      await interaction.reply({content:"Consejos aleatorios "+(enabled?"activados":"desactivados")+". Canal: "+channel+" · Intervalo: "+interval+" minutos. Esto no modifica los estados de Molly.",ephemeral:true});
    } else if (interaction.options.getSubcommand() === "set") {
      for (const [option,key] of [["bienvenida","welcomeChannelId"],["despedida","goodbyeChannelId"],["boost","boostChannelId"],["logs","logChannelId"]]) {
        const channel = interaction.options.getChannel(option);
        if (channel) settings[key] = channel.id;
      }
      for (const [option,key] of [["mensaje_bienvenida","welcomeMessage"],["mensaje_despedida","goodbyeMessage"],["mensaje_boost","boostMessage"],["titulo_bienvenida","welcomeEmbedTitle"],["descripcion_bienvenida","welcomeEmbedDescription"],["titulo_despedida","goodbyeEmbedTitle"],["descripcion_despedida","goodbyeEmbedDescription"],["titulo_boost","boostEmbedTitle"],["descripcion_boost","boostEmbedDescription"]]) {
        const value = interaction.options.getString(option);
        if (value !== null) settings[key] = value.slice(0, option.startsWith("titulo") ? 256 : 1800);
      }
      const templateOptions = [
        ["plantilla_bienvenida","welcomeEmbedTemplateId"],
        ["plantilla_bienvenida_privada","welcomeDmEmbedTemplateId"],
        ["plantilla_despedida","goodbyeEmbedTemplateId"],
        ["plantilla_boost","boostEmbedTemplateId"]
      ];
      const selectedTemplates = [];
      for (const [option,key] of templateOptions) {
        const requested = interaction.options.getString(option);
        if (requested === null) continue;
        const normalized = requested.trim().toLocaleLowerCase("es");
        if (["ninguno","ninguna","none","quitar"].includes(normalized)) {
          settings[key] = "";
          selectedTemplates.push(option.replaceAll("_"," ") + ": eliminado");
          continue;
        }
        const saved = getSavedEmbeds(interaction.guild.id);
        const template = saved.find(item =>
          String(item.id).toLocaleLowerCase("es") === normalized ||
          String(item.name).trim().toLocaleLowerCase("es") === normalized
        );
        if (!template) {
          const available = saved.slice(0,10).map(item => "• " + item.name).join("\n");
          await interaction.reply({
            content: "No encontré la plantilla **" + requested.slice(0,80) + "**. Escribí el nombre exacto o el ID de un embed guardado." +
              (available ? "\n\n**Plantillas disponibles:**\n" + available : "\n\nTodavía no hay embeds guardados en este servidor."),
            ephemeral: true
          });
          return true;
        }
        settings[key] = template.id;
        selectedTemplates.push(option.replaceAll("_"," ") + ": **" + template.name + "**");
      }
      saveConfig();
      const selectedInfo = selectedTemplates.length ? "\n\n**Plantillas vinculadas:**\n" + selectedTemplates.join("\n") : "";
      await interaction.reply({content:"✅ Configuración de comunidad guardada. Los embeds seleccionados se utilizarán en los próximos eventos. Placeholders: {server}, {member}, {username}, {userId}, {memberCount}, {channel}, {date}, {time}." + selectedInfo,ephemeral:true});
    } else {
      await interaction.reply({content:"Bienvenida: "+(settings.welcomeChannelId?"<#"+settings.welcomeChannelId+">":"sin configurar")+"\nDespedida: "+(settings.goodbyeChannelId?"<#"+settings.goodbyeChannelId+">":"sin configurar")+"\nBoost: "+(settings.boostChannelId?"<#"+settings.boostChannelId+">":"sin configurar")+"\nLogs: "+(settings.logChannelId?"<#"+settings.logChannelId+">":"sin configurar"),ephemeral:true});
    }
    return true;
  }
  if (interaction.isChatInputCommand() && interaction.commandName === "security-config") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true}); return true; }
    const settings = guildSettings("security", interaction.guild.id);
    if (interaction.options.getSubcommand() === "set") {
      const trap=interaction.options.getChannel("canal_trampa");
      const anti=interaction.options.getBoolean("anti_spam");
      const max=interaction.options.getInteger("max_mensajes");
      const timeout=interaction.options.getInteger("timeout_minutos");
      const trapAction=interaction.options.getString("accion_honeypot");
      const deleteDays=interaction.options.getInteger("dias_historial");
      const previousTrapId = settings.trapChannelId || null;
      const previousAction = settings.trapAction || "ban";
      if(trap) settings.trapChannelId=trap.id;
      if(anti!==null) settings.antiSpamEnabled=anti;
      if(max!==null) settings.maxMessages=max;
      if(timeout!==null) settings.timeoutMinutes=timeout;
      if(trapAction) settings.trapAction=trapAction;
      if(deleteDays!==null) settings.banDeleteDays=deleteDays;
      saveConfig();
      if (settings.trapChannelId && (trap || trapAction || settings.trapChannelId !== previousTrapId || (settings.trapAction || "ban") !== previousAction)) {
        await publishHoneypotNotice(interaction.guild, settings);
      }
      await interaction.reply({content:"🛡️ Configuración guardada. Honeypot: "+(settings.trapAction||"ban")+" · historial al banear: "+(settings.banDeleteDays||0)+" días · usuarios baneados: "+(Number(getGuildState(interaction.guild.id).honeypotBans)||0)+" · anti-spam: "+(settings.antiSpamEnabled===false?"desactivado":"activado")+".",ephemeral:true});
    } else {
      await interaction.reply({content:"Canal trampa: "+(settings.trapChannelId?"<#"+settings.trapChannelId+">":"sin configurar")+"\nAcción Honeypot: "+(settings.trapAction||"ban")+"\nHistorial eliminado al banear: "+(settings.banDeleteDays||0)+" días\nUsuarios baneados por Honeypot: "+(Number(getGuildState(interaction.guild.id).honeypotBans)||0)+"\nAnti-spam: "+(settings.antiSpamEnabled===false?"desactivado":"activado")+"\nLímite: "+(settings.maxMessages||6)+" mensajes cada 6 segundos.",ephemeral:true});
    }
    return true;
  }
  if (interaction.isChatInputCommand() && interaction.commandName === "tagrole") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true}); return true; }
    if(interaction.options.getSubcommand()==="disable") {
      delete config.serverTagRoles[interaction.guild.id]; saveConfig();
      await interaction.reply({content:"Rol automático de etiqueta desactivado.",ephemeral:true});
    } else {
      const role=interaction.options.getRole("rol",true);
      const botMember=interaction.guild.members.me;
      if(role.managed || role.id===interaction.guild.id || !botMember || role.position>=botMember.roles.highest.position) {
        await interaction.reply({content:"Ese rol no se puede asignar. Colocá el rol de Molly por encima.",ephemeral:true}); return true;
      }
      config.serverTagRoles[interaction.guild.id]=role.id; saveConfig();
      await interaction.reply({content:"✅ Se asignará "+role+" al activar la etiqueta del servidor y se retirará al quitarla.",ephemeral:true});
    }
    return true;
  }



  if (interaction.isChatInputCommand() && ["purge","purgeall"].includes(interaction.commandName)) {
    if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
      await interaction.reply({ content: "Necesitás el permiso Gestionar mensajes.", ephemeral: true });
      return true;
    }
    const channel = interaction.channel;
    const botMember = await interaction.guild.members.fetchMe().catch(() => null);
    const botPermissions = channel?.permissionsFor(botMember);
    if (!channel?.messages || !botPermissions?.has(PermissionFlagsBits.ViewChannel) || !botPermissions?.has(PermissionFlagsBits.ReadMessageHistory) || !botPermissions?.has(PermissionFlagsBits.ManageMessages)) {
      await interaction.reply({ content: "No tengo permisos para leer el historial y eliminar mensajes en este canal.", ephemeral: true });
      return true;
    }
    if (interaction.commandName === "purge") {
      const amount = interaction.options.getInteger("cantidad", true);
      const fetched = await channel.messages.fetch({ limit: amount }).catch(() => null);
      if (!fetched) {
        await interaction.reply({ content: "No pude leer los mensajes del canal.", ephemeral: true });
        return true;
      }
      const recent = fetched.filter(message => Date.now() - message.createdTimestamp < 14 * 86400_000);
      const oldCount = fetched.size - recent.size;
      let deleted = 0;
      if (recent.size === 1) {
        const single = recent.first();
        deleted = await single.delete().then(() => 1).catch(() => 0);
      } else if (recent.size > 1) {
        const result = await channel.bulkDelete(recent, true).catch(() => null);
        deleted = result?.size || 0;
      }
      await interaction.reply({ content: "🧹 Eliminé **" + deleted + "** mensajes." + (oldCount ? " No eliminé " + oldCount + " mensajes de más de 14 días porque Discord no permite borrarlos en bloque." : ""), ephemeral: true });
      return true;
    }
    await interaction.deferReply({ ephemeral: true });
    let before;
    let scanned = 0;
    let deleted = 0;
    let oldCount = 0;
    while (scanned < 1000) {
      const batch = await channel.messages.fetch({ limit: Math.min(100, 1000 - scanned), ...(before ? { before } : {}) }).catch(() => null);
      if (!batch?.size) break;
      scanned += batch.size;
      before = batch.last().id;
      const recent = batch.filter(message => Date.now() - message.createdTimestamp < 14 * 86400_000);
      oldCount += batch.size - recent.size;
      if (recent.size === 1) {
        const single = recent.first();
        deleted += await single.delete().then(() => 1).catch(() => 0);
      } else if (recent.size > 1) {
        const result = await channel.bulkDelete(recent, true).catch(() => null);
        deleted += result?.size || 0;
      }
      if (batch.size < 100) break;
    }
    await interaction.editReply("🧹 Purgeall terminado: **" + deleted + "** mensajes eliminados de hasta " + scanned + " revisados." + (oldCount ? " Se conservaron " + oldCount + " mensajes con más de 14 días por la limitación de Discord." : "") + (scanned >= 1000 ? " Se alcanzó el límite de seguridad de 1000 mensajes por ejecución." : ""));
    return true;
  }

  if (interaction.isChatInputCommand() && ["ban","unban"].includes(interaction.commandName)) {
    if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers)) {
      await interaction.reply({content:"Necesitás el permiso Banear miembros.",ephemeral:true}); return true;
    }
    const reason=interaction.options.getString("motivo")||"Sin motivo indicado";
    if(interaction.commandName==="ban") {
      const user=interaction.options.getUser("usuario",true);
      if(user.id===interaction.user.id || user.id===interaction.client.user.id) { await interaction.reply({content:"No podés banear esa cuenta.",ephemeral:true}); return true; }
      const target=await interaction.guild.members.fetch(user.id).catch(()=>null);
      const actor=interaction.member;
      if(target && actor.roles.highest.comparePositionTo(target.roles.highest)<=0 && interaction.guild.ownerId!==interaction.user.id) { await interaction.reply({content:"No podés banear a alguien con un rol igual o superior al tuyo.",ephemeral:true}); return true; }
      try {
        await interaction.guild.members.ban(user.id,{reason:"Por "+interaction.user.tag+": "+reason,deleteMessageSeconds:0});
        await interaction.reply({content:"🔨 "+user.tag+" fue baneado. Motivo: "+reason,ephemeral:true});
        await sendConfiguredLog(interaction.guild,"🔨 Baneo: "+user.tag+" ("+user.id+"). Responsable: "+interaction.user.tag+". Motivo: "+reason);
      } catch { await interaction.reply({content:"No pude aplicar el baneo. Revisá los permisos y la jerarquía de roles.",ephemeral:true}); }
    } else {
      const id=interaction.options.getString("usuario_id",true).trim();
      if(!/^\d{17,20}$/.test(id)){await interaction.reply({content:"El ID no es válido.",ephemeral:true});return true;}
      try {
        await interaction.guild.members.unban(id,"Por "+interaction.user.tag+": "+reason);
        await interaction.reply({content:"Se retiró el baneo de "+id+".",ephemeral:true});
        await sendConfiguredLog(interaction.guild,"♻️ Desbaneo: "+id+". Responsable: "+interaction.user.tag+". Motivo: "+reason);
      } catch { await interaction.reply({content:"No encontré un baneo para ese ID o no pude retirarlo.",ephemeral:true}); }
    }
    return true;
  }

  if (interaction.isChatInputCommand() && interaction.commandName === "rankup") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true}); return true; }
    const guildId=interaction.guild.id, action=interaction.options.getSubcommand();
    config.rankup ||= {}; config.rankRewards ||= {}; config.xpSettings ||= {};
    if(action==="disable"){delete config.rankup[guildId];saveConfig();await interaction.reply({content:"Anuncios de rankup desactivados. Las recompensas siguen activas.",ephemeral:true});}
    else if(action==="set"){
      const channel=interaction.options.getChannel("canal",true), message=interaction.options.getString("mensaje",true);
      config.rankup[guildId]={channelId:channel.id,message:message.slice(0,1800),embedTitle:interaction.options.getString("titulo_embed")?.slice(0,256)||"",embedDescription:interaction.options.getString("descripcion_embed")?.slice(0,3500)||""};
      saveConfig();await interaction.reply({content:"Rankup configurado. Placeholders en texto y embed: {server}, {member}, {level}, {xp}, {nextLevel}.",ephemeral:true});
    } else if(action==="reward-add"){
      const level=interaction.options.getInteger("nivel",true),role=interaction.options.getRole("rol",true),bot=interaction.guild.members.me;
      if(role.managed||role.id===guildId||!bot||role.position>=bot.roles.highest.position){await interaction.reply({content:"No puedo asignar ese rol. Revisa la jerarquía de Molly.",ephemeral:true});return true;}
      const list=config.rankRewards[guildId] ||= [], existing=list.find(x=>Number(x.level)===level);
      if(existing)existing.roleId=role.id;else list.push({level,roleId:role.id});list.sort((a,b)=>a.level-b.level);saveConfig();
      await interaction.reply({content:"Recompensa guardada: nivel **"+level+"** → "+role,ephemeral:true});
    } else if(action==="reward-remove"){
      const level=interaction.options.getInteger("nivel",true),list=config.rankRewards[guildId]||[];
      config.rankRewards[guildId]=list.filter(x=>Number(x.level)!==level);saveConfig();await interaction.reply({content:"Recompensa del nivel "+level+" eliminada si existía.",ephemeral:true});
    } else if(action==="multiplier"){
      const value=interaction.options.getInteger("valor",true),minutes=interaction.options.getInteger("duracion_minutos",true);
      config.xpSettings[guildId]={multiplier:value,multiplierExpiresAt:Date.now()+minutes*60000};saveConfig();
      await interaction.reply({content:"✨ Multiplicador **x"+value+"** activado durante **"+minutes+" minutos**. Luego vuelve a x1.",ephemeral:true});
    } else if(action==="multiplier-off"){
      config.xpSettings[guildId]={multiplier:1,multiplierExpiresAt:0};saveConfig();await interaction.reply({content:"Multiplicador desactivado. XP vuelve a x1.",ephemeral:true});
    } else if(action==="recover"){
      const channel=interaction.options.getChannel("canal",true),messages=await channel.messages.fetch({limit:100}).catch(()=>null);
      if(!messages){await interaction.reply({content:"No pude leer ese canal. Revisa permisos.",ephemeral:true});return true;}
      const imports=new Map();
      for(const oldMessage of messages.values()){
        if(!oldMessage.author.bot)continue;
        const text=[oldMessage.content,...oldMessage.embeds.map(e=>[e.title,e.description,...(e.fields||[]).map(x=>x.value)].join(" "))].join(" ");
        const match=text.match(/(?:level|nivel|rank|rango)\s*[:#-]?\s*(\d{1,5})/i);if(!match)continue;
        let target=oldMessage.mentions.users.first();
        if(!target&&oldMessage.reference?.messageId){const replied=await oldMessage.channel.messages.fetch(oldMessage.reference.messageId).catch(()=>null);target=replied?.author?.bot?null:replied?.author||null;}
        if(!target){const id=text.match(/<@!?(\d{17,20})>|\b(\d{17,20})\b/),userId=id?.[1]||id?.[2];if(userId)target=await interaction.client.users.fetch(userId).catch(()=>null);}
        if(target&&!target.bot){const level=Number(match[1]);imports.set(target.id,Math.max(imports.get(target.id)||0,level));}
      }
      let imported=0;
      for(const [userId,level] of imports){
        setGuildLevel(guildId,userId,level);imported++;
        const member=await interaction.guild.members.fetch(userId).catch(()=>null),bot=interaction.guild.members.me;
        if(member&&bot){
          for(const reward of (config.rankRewards?.[guildId]||[]).filter(x=>Number(x.level)<=level)){
            const role=await interaction.guild.roles.fetch(reward.roleId).catch(()=>null);
            if(role&&!role.managed&&role.position<bot.roles.highest.position&&!member.roles.cache.has(role.id))await member.roles.add(role,"Recompensa por nivel importado").catch(()=>{});
          }
        }
      }
      config.rankupRecovery ||= {};config.rankupRecovery[guildId]={channelId:channel.id,lastImportedAt:Date.now()};saveConfig();
      await interaction.reply({content:"Importación terminada: **"+imported+"** usuarios actualizados. Se revisaron hasta 100 mensajes del bot anterior y se conservó el nivel más alto de cada persona.",ephemeral:true});
    }
    return true;
  }
  if (interaction.isChatInputCommand() && interaction.commandName === "alliance") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true}); return true; }
    config.alliances ||= {}; const list=config.alliances[interaction.guild.id] ||= []; const action=interaction.options.getSubcommand();
    if(action==="add") {
      const name=interaction.options.getString("nombre",true).trim().slice(0,80); const invite=interaction.options.getString("invitacion",true).trim(); const role=interaction.options.getRole("rol");
      try { const url=new URL(invite); const bot=interaction.guild.members.me; if(url.protocol!=="https:" || list.some(x=>x.name.toLowerCase()===name.toLowerCase()) || (role && (role.managed || role.id===interaction.guild.id || !bot || role.position>=bot.roles.highest.position))) throw new Error(); list.push({name,invite:url.toString(),description:interaction.options.getString("descripcion")||"",roleId:role?.id||null}); saveConfig(); await interaction.reply({content:"Alianza añadida: "+name,ephemeral:true}); }
      catch { await interaction.reply({content:"El enlace debe ser HTTPS y el nombre no debe repetirse.",ephemeral:true}); }
    } else if(action==="remove") {
      const name=interaction.options.getString("nombre",true).toLowerCase(); const before=list.length; config.alliances[interaction.guild.id]=list.filter(x=>x.name.toLowerCase()!==name); saveConfig(); await interaction.reply({content:before===config.alliances[interaction.guild.id].length?"No encontré esa alianza.":"Alianza eliminada.",ephemeral:true});
    } else if(action==="announce") {
      const name=interaction.options.getString("nombre",true).toLowerCase(); const alliance=list.find(x=>x.name.toLowerCase()===name); const channel=interaction.options.getChannel("canal",true);
      if(!alliance){await interaction.reply({content:"No encontré esa alianza.",ephemeral:true});return true;}
      const allianceDescription=applyPlaceholders(alliance.description||"¡Conocé a nuestra comunidad aliada!",interaction.guild,channel,{alliance:alliance.name,allianceLink:alliance.invite,role:alliance.roleId?"<@&"+alliance.roleId+">":""});
      const embed=new EmbedBuilder().setColor(0xE8A8D8).setTitle("🤝 "+alliance.name).setDescription(allianceDescription).addFields({name:"Invitación",value:alliance.invite});
      await channel.send({embeds:[embed]}); await interaction.reply({content:"Alianza publicada en "+channel+".",ephemeral:true});
    } else { await interaction.reply({content:list.length?list.map(x=>"• "+x.name+" — "+x.invite).join("\n"):"Todavía no hay alianzas.",ephemeral:true}); }
    return true;
  }
  if (interaction.isChatInputCommand() && interaction.commandName === "giveaway") {
    if(!interaction.guild||!isAdmin(interaction.member)){await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true});return true;}
    config.giveaways ||= {}; const list=config.giveaways[interaction.guild.id] ||= [];
    if(interaction.options.getSubcommand()==="start"){
      const channel=interaction.options.getChannel("canal",true), prize=interaction.options.getString("premio",true);
      const minutes=interaction.options.getInteger("duracion_minutos",true), winners=interaction.options.getInteger("ganadores")||1;
      const endsAt=Date.now()+minutes*60000;
      const embed=new EmbedBuilder().setColor(0xE8A8D8).setTitle("🎉 Sorteo: "+prize).setDescription("Pulsa el botón para participar.\nGanadores: **"+winners+"**\nFinaliza: <t:"+Math.floor(endsAt/1000)+":R>\nParticipantes: **0**");
      const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_giveaway_join:pending").setLabel("Participar (0)").setEmoji("🎟️").setStyle(ButtonStyle.Success));
      const sent=await channel.send({embeds:[embed],components:[row]});
      row.components[0].setCustomId("molly_giveaway_join:"+sent.id); await sent.edit({components:[row]});
      list.push({messageId:sent.id,channelId:channel.id,prize,endsAt,winners,entrants:[],ended:false});saveConfig();
      await interaction.reply({content:"Sorteo publicado en "+channel+". ID: `"+sent.id+"`.",ephemeral:true});
    } else {
      const messageId=interaction.options.getString("mensaje_id",true), result=await finishGiveaway(interaction.guild,messageId);
      await interaction.reply({content:result||"No encontré ese sorteo activo.",ephemeral:true});
    }
    return true;
  }

  if (interaction.isChatInputCommand() && interaction.commandName === "interactionrole") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitás Gestionar servidor.",ephemeral:true}); return true; }
    config.interactionRoles ||= {}; const rules=config.interactionRoles[interaction.guild.id] ||= []; const action=interaction.options.getSubcommand();
    if(action==="add") {
      const channel=interaction.options.getChannel("canal",true); const messageId=interaction.options.getString("mensaje",true).trim(); const emoji=interaction.options.getString("emoji",true).trim(); const role=interaction.options.getRole("rol",true);
      if(!/^\d{17,20}$/.test(messageId)||role.managed||role.id===interaction.guild.id){await interaction.reply({content:"Revisá el ID del mensaje y el rol.",ephemeral:true});return true;}
      try { const target=await channel.messages.fetch(messageId); await target.react(emoji); rules.push({channelId:channel.id,messageId,emoji,roleId:role.id}); saveConfig(); await interaction.reply({content:"Reacción vinculada con "+role+".",ephemeral:true}); }
      catch { await interaction.reply({content:"No pude encontrar el mensaje o agregar esa reacción. Revisá permisos y emoji.",ephemeral:true}); }
    } else if(action==="remove") {
      const messageId=interaction.options.getString("mensaje",true); const emoji=interaction.options.getString("emoji",true); config.interactionRoles[interaction.guild.id]=rules.filter(x=>!(x.messageId===messageId&&x.emoji===emoji)); saveConfig(); await interaction.reply({content:"Regla eliminada si existía.",ephemeral:true});
    } else { await interaction.reply({content:rules.length?rules.map(x=>"<#"+x.channelId+"> · "+x.messageId+" · "+x.emoji+" → <@&"+x.roleId+">").join("\n"):"No hay interaction roles configurados.",ephemeral:true}); }
    return true;
  }

  if (interaction.isChatInputCommand() && interaction.commandName === "dashboard") {
    if (!isAdmin(interaction.member)) {
      await interaction.reply({ content: "No tienes permiso para usar este panel.", ephemeral: true });
      return true;
    }
    await interaction.reply({ embeds: [dashboardEmbed("general", interaction.guild.id)], components: dashboardRows(interaction.guild.id), ephemeral: true });
    return true;
  }
  if (interaction.isButton() && interaction.customId.startsWith("molly_giveaway_join:")) {
    const messageId=interaction.customId.split(":")[1],list=config.giveaways?.[interaction.guild?.id]||[];
    const giveaway=list.find(x=>x.messageId===messageId&&!x.ended);
    if(!giveaway||Date.now()>=giveaway.endsAt){await interaction.reply({content:"Este sorteo ya terminó.",ephemeral:true});return true;}
    if(giveaway.entrants.includes(interaction.user.id)){await interaction.reply({content:"Ya estás participando.",ephemeral:true});return true;}
    giveaway.entrants.push(interaction.user.id);saveConfig();
    const embed=EmbedBuilder.from(interaction.message.embeds[0]).setDescription("Pulsa el botón para participar.\nGanadores: **"+giveaway.winners+"**\nFinaliza: <t:"+Math.floor(giveaway.endsAt/1000)+":R>\nParticipantes: **"+giveaway.entrants.length+"**");
    const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_giveaway_join:"+messageId).setLabel("Participar ("+giveaway.entrants.length+")").setEmoji("🎟️").setStyle(ButtonStyle.Success));
    await interaction.update({embeds:[embed],components:[row]});return true;
  }
  if (!(interaction.isButton() || interaction.isChannelSelectMenu() || interaction.isRoleSelectMenu() || interaction.isStringSelectMenu() || interaction.isModalSubmit()) || !interaction.customId.startsWith("mitty_dash_") && !interaction.customId.startsWith("molly_dash_")) return false;
  if (!isAdmin(interaction.member)) {
    await interaction.reply({ content: "No tienes permiso para modificar este panel.", ephemeral: true });
    return true;
  }

  if (interaction.isButton() && interaction.customId === "molly_dash_prefix_edit") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({ content: "Necesitas Gestionar servidor.", ephemeral: true }); return true; }
    const modal = new ModalBuilder().setCustomId("molly_dash_prefix_save").setTitle("Cambiar prefijo del servidor");
    modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("prefix").setLabel("Nuevo prefijo (1 a 5 caracteres)").setStyle(TextInputStyle.Short).setMaxLength(5).setRequired(true).setValue(getGuildPrefix(interaction.guild.id))));
    await interaction.showModal(modal); return true;
  }
  if (interaction.isModalSubmit() && interaction.customId === "molly_dash_prefix_save") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({ content: "Necesitas Gestionar servidor.", ephemeral: true }); return true; }
    try {
      const result = await saveGuildPrefix(interaction.guild.id, interaction.fields.getTextInputValue("prefix"));
      await interaction.reply({ content: "✅ Prefijo actualizado a **" + result.prefix + "**." + (result.cloud ? " Guardado en GitHub." : " Guardado localmente."), ephemeral: true });
    } catch (error) { await interaction.reply({ content: "❌ " + error.message, ephemeral: true }); }
    return true;
  }
  if (interaction.isStringSelectMenu() && interaction.customId === "molly_dash_general_target") {
    const target=interaction.values[0];
    await interaction.update({embeds:[dashboardEmbed("general",interaction.guild.id)],components:dashboardRows(interaction.guild.id,"general",target)});return true;
  }
  if (interaction.isChannelSelectMenu() && interaction.customId === "molly_dash_revival_channel") {
    const channel=await interaction.guild.channels.fetch(interaction.values[0]).catch(()=>null);
    if(!channel || channel.type!==ChannelType.GuildText){await interaction.reply({content:"Elegí un canal de texto válido.",ephemeral:true});return true;}
    config.chatRevival.channelIds ||= {}; config.chatRevival.channelIds[interaction.guild.id]=channel.id; saveConfig();
    await interaction.update({embeds:[dashboardEmbed("general",interaction.guild.id)],components:dashboardRows(interaction.guild.id,"general","revival")});return true;
  }
  if (interaction.isRoleSelectMenu() && interaction.customId === "molly_dash_general_role:revival") {
    const role=await interaction.guild.roles.fetch(interaction.values[0]).catch(()=>null),bot=interaction.guild.members.me;
    if(!role||role.managed||role.id===interaction.guild.id||!bot||role.position>=bot.roles.highest.position){await interaction.reply({content:"Selecciona un rol válido que Molly pueda mencionar.",ephemeral:true});return true;}
    config.chatRevival.roleId=role.id;saveConfig();
    await interaction.update({embeds:[dashboardEmbed("general",interaction.guild.id)],components:dashboardRows(interaction.guild.id,"general","revival")});return true;
  }
  if (interaction.isButton() && interaction.customId.startsWith("molly_dash_general_edit:")) {
    const target=interaction.customId.split(":")[1],modal=new ModalBuilder().setCustomId("molly_dash_general_save:"+target).setTitle(target==="revival"?"Editar Chat Revival":"Editar recordatorio de Bump");
    const add=(id,label,value,max,style=TextInputStyle.Short)=>{const input=new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(true).setMaxLength(max);if(value!==undefined&&value!==null&&String(value)!=="")input.setValue(String(value).slice(0,max));return new ActionRowBuilder().addComponents(input);};
    if(target==="revival")modal.addComponents(add("minutes","Minutos de inactividad (15 a 1440)",config.chatRevival.inactiveMinutes||90,4),add("message","Mensaje con placeholders",config.chatRevival.message||"",1800,TextInputStyle.Paragraph));
    else if(target==="bump")modal.addComponents(add("minutes","Minutos tras el bump (30 a 1440)",config.bump.reminderMinutes||120,4),add("message","Mensaje del recordatorio",config.bump.message||"",1800,TextInputStyle.Paragraph),add("bot","ID del bot de bump",config.bump.botId||"",20));
    else {await interaction.reply({content:"Ajuste desconocido.",ephemeral:true});return true;}
    await interaction.showModal(modal);return true;
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith("molly_dash_general_save:")) {
    const target=interaction.customId.split(":")[1],minutes=Number(interaction.fields.getTextInputValue("minutes")),message=interaction.fields.getTextInputValue("message").trim();
    if(!Number.isInteger(minutes)||(target==="revival"?(minutes<15||minutes>1440):(minutes<30||minutes>1440))||!message){await interaction.reply({content:"Revisa el intervalo y el mensaje.",ephemeral:true});return true;}
    if(target==="revival"){config.chatRevival.inactiveMinutes=minutes;config.chatRevival.message=message.slice(0,1800);}
    else if(target==="bump"){
      const bot=interaction.fields.getTextInputValue("bot").trim();
      if(!/^\\d{17,20}$/.test(bot)){await interaction.reply({content:"El ID del bot de bump debe tener entre 17 y 20 dígitos.",ephemeral:true});return true;}
      config.bump.reminderMinutes=minutes;config.bump.message=message.slice(0,1800);config.bump.botId=bot;
    }else{await interaction.reply({content:"Ajuste desconocido.",ephemeral:true});return true;}
    saveConfig();await interaction.reply({content:"✅ Configuración guardada.",ephemeral:true});return true;
  }

  if (interaction.isButton() && interaction.customId === "molly_dash_edit_message:welcome_dm") {
    const e=guildSettings("guildEvents",interaction.guild.id),modal=new ModalBuilder().setCustomId("molly_dash_message:welcome_dm").setTitle("Editar bienvenida privada");
    const fields=[["message","Mensaje privado",e.welcomeDmMessage||"¡Hola {member}! 🌷 Bienvenido/a a {server}.",1800,TextInputStyle.Paragraph],["title","Título del embed",e.welcomeDmEmbedTitle||"",256,TextInputStyle.Short],["description","Descripción del embed",e.welcomeDmEmbedDescription||"",1800,TextInputStyle.Paragraph],["color","Color hexadecimal",e.welcomeDmEmbedColor||"E8A8D8",6,TextInputStyle.Short],["image","URL HTTPS de imagen",e.welcomeDmEmbedImage||"",500,TextInputStyle.Short]];
    for(const [id,label,value,max,style] of fields){const input=new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(false).setMaxLength(max);if(value)input.setValue(String(value).slice(0,max));modal.addComponents(new ActionRowBuilder().addComponents(input));}
    await interaction.showModal(modal);return true;
  }
  if (interaction.isButton() && interaction.customId.startsWith("molly_dash_edit_message:")) {
    const target=interaction.customId.split(":")[1];
    const modal=new ModalBuilder().setCustomId("molly_dash_message:"+target).setTitle("Editar configuración de Molly");
    const addInput=(id,label,value,max=20)=>{
      const input=new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(max);
      if(value!==undefined&&value!==null&&String(value)!=="")input.setValue(String(value).slice(0,max));
      return new ActionRowBuilder().addComponents(input);
    };
    if(target==="multiplier"){
      const current=config.xpSettings?.[interaction.guild.id]||{};
      modal.addComponents(addInput("value","Multiplicador (1 a 10)",current.multiplier||1),addInput("minutes","Duración en minutos",60));
      await interaction.showModal(modal); return true;
    }
    if(target==="thoughts"){
      const current=config.thoughts?.[interaction.guild.id]||{};
      modal.addComponents(addInput("interval","Intervalo en minutos",current.intervalMinutes||180),addInput("enabled","Activar (true o false)",current.enabled===false?"false":"true",5));
      await interaction.showModal(modal); return true;
    }
    if(target==="trap_days"){
      const current=config.security?.[interaction.guild.id]||{};
      modal.addComponents(addInput("days","Días de historial (0 a 7)",current.banDeleteDays??0,1));
      await interaction.showModal(modal); return true;
    }
    if(target==="verification_duration"){
      const minutes=Number(interaction.fields.getTextInputValue("minutes"));
      if(!Number.isInteger(minutes)||minutes<1||minutes>43200){await interaction.reply({content:"La duración debe estar entre 1 y 43200 minutos.",ephemeral:true});return true;}
      config.verification ||= {};config.verification[interaction.guild.id] ||= {enabled:false};config.verification[interaction.guild.id].temporaryMinutes=minutes;saveConfig();
      await interaction.reply({content:"✅ Duración del rol temporal actualizada.",ephemeral:true});return true;
    }
    if(target==="captcha_settings"){
      const current=config.verification?.[interaction.guild.id]||{};
      modal.addComponents(addInput("seconds","Vigencia del código en segundos (60 a 1800)",current.expiresSeconds||300,4),addInput("attempts","Intentos permitidos (1 a 10)",current.maxAttempts||5,2));
      await interaction.showModal(modal); return true;
    }
    if(target==="antiSpam"){
      const current=config.security?.[interaction.guild.id]||{};
      modal.addComponents(addInput("max","Mensajes por 6 segundos",current.maxMessages||6),addInput("timeout","Timeout en minutos",current.timeoutMinutes||2),addInput("enabled","Activar (true o false)",current.antiSpamEnabled===false?"false":"true",5));
      await interaction.showModal(modal); return true;
    }
    const existing=target==="rankup"?(config.rankup?.[interaction.guild.id]||{}):(()=>{
      const e=guildSettings("guildEvents",interaction.guild.id);
      const keys={welcome:["welcomeMessage","welcomeEmbedTitle","welcomeEmbedDescription"],goodbye:["goodbyeMessage","goodbyeEmbedTitle","goodbyeEmbedDescription"],boost:["boostMessage","boostEmbedTitle","boostEmbedDescription"]}[target]||[];
      return {message:e[keys[0]]||"",embedTitle:e[keys[1]]||"",embedDescription:e[keys[2]]||"",color:e.welcomeEmbedColor||"E8A8D8",image:e.welcomeEmbedImage||""};
    })();
    const addField=(id,label,value,max,style=TextInputStyle.Short)=>{
      const input=new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(false).setMaxLength(max);
      if(value) input.setValue(String(value).slice(0,max));
      return new ActionRowBuilder().addComponents(input);
    };
    modal.addComponents(
      addField("message","Mensaje normal (opcional)",existing.message||"",1800,TextInputStyle.Paragraph),
      addField("title","Título del embed (opcional)",existing.embedTitle||"",256),
      addField("description","Descripción del embed (opcional)",existing.embedDescription||"",1800,TextInputStyle.Paragraph)
    );
    if(target==="welcome")modal.addComponents(addField("color","Color hexadecimal del embed",existing.color||"E8A8D8",6),addField("image","URL HTTPS de imagen (opcional)",existing.image||"",500));
    await interaction.showModal(modal);
    return true;
  }
  if (interaction.isStringSelectMenu() && interaction.customId.startsWith("molly_dash_pick:")) {
    const action=interaction.customId.split(":")[1], value=interaction.values[0], guildId=interaction.guild.id;
    if(action==="allianceremove"){
      config.alliances ||= {};config.alliances[guildId]=(config.alliances[guildId]||[]).filter(item=>item.name!==value);saveConfig();
      await interaction.update({content:"🗑️ Alianza eliminada: **"+value+"**.",embeds:[],components:[]});return true;
    }
    if(action==="allianceannounce"){
      await interaction.update({content:"Elegí el canal donde querés publicar **"+value+"**.",embeds:[],components:[new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId("molly_dash_announce_channel:"+encodeURIComponent(value)).setPlaceholder("Seleccioná el canal de publicación").setChannelTypes(ChannelType.GuildText))]});return true;
    }
    if(action==="interactionremove"){
      const rules=config.interactionRoles?.[guildId]||[],index=Number(value);
      if(!Number.isInteger(index)||!rules[index]){await interaction.reply({content:"Esa regla ya no está disponible.",ephemeral:true});return true;}
      rules.splice(index,1);saveConfig();
      await interaction.update({content:"🗑️ Interaction role eliminado.",embeds:[],components:[]});return true;
    }
    if(action==="giveawayend"){
      const result=await finishGiveaway(interaction.guild,value);
      await interaction.update({content:result||"Ese sorteo ya no está activo.",embeds:[],components:[]});return true;
    }
  }
  if (interaction.isChannelSelectMenu() && interaction.customId.startsWith("molly_dash_announce_channel:")) {
    const name=decodeURIComponent(interaction.customId.split(":").slice(1).join(":"));
    const channel=await interaction.guild.channels.fetch(interaction.values[0]).catch(()=>null);
    const alliance=(config.alliances?.[interaction.guild.id]||[]).find(item=>item.name===name);
    if(!channel?.isTextBased()||!alliance){await interaction.reply({content:"No encontré el canal o la alianza seleccionada.",ephemeral:true});return true;}
    const desc=applyPlaceholders(alliance.description||"¡Conocé a nuestra comunidad aliada!",interaction.guild,channel,{alliance:alliance.name,allianceLink:alliance.invite,role:alliance.roleId?"<@&"+alliance.roleId+">":""});
    const embed=new EmbedBuilder().setColor(0xE8A8D8).setTitle("🤝 "+alliance.name).setDescription(desc).addFields({name:"Invitación",value:alliance.invite});
    await channel.send({embeds:[embed],allowedMentions:{roles:alliance.roleId?[alliance.roleId]:[]}});
    await interaction.update({content:"✅ Alianza **"+alliance.name+"** publicada en "+channel+".",embeds:[],components:[]});return true;
  }

  if (interaction.isStringSelectMenu() && interaction.customId === "molly_dash_trap_action") {
    if (!interaction.guild || !isAdmin(interaction.member)) { await interaction.reply({content:"Necesitas Gestionar servidor.",ephemeral:true}); return true; }
    const settings=guildSettings("security",interaction.guild.id);
    settings.trapAction=interaction.values[0];saveConfig();
    await refreshHoneypotNotice(interaction.guild,settings);
    await interaction.update({embeds:[dashboardEmbed("security",interaction.guild.id)],components:dashboardRows(interaction.guild.id,"security","trap_action")});return true;
  }
  if (interaction.isStringSelectMenu() && interaction.customId === "molly_dash_welcome_mode") {
    const mode=interaction.values[0];if(!["public","private","both"].includes(mode)){await interaction.reply({content:"Modalidad no válida.",ephemeral:true});return true;}
    const settings=guildSettings("guildEvents",interaction.guild.id);settings.welcomeMode=mode;saveConfig();
    await interaction.update({embeds:[dashboardEmbed("community",interaction.guild.id)],components:dashboardRows(interaction.guild.id,"community","welcome_mode")});return true;
  }
  if (interaction.isStringSelectMenu() && interaction.customId === "molly_dash_channel_target") {
    const target = interaction.values[0];
    if (target === "tagrole_disable") {
      delete config.serverTagRoles[interaction.guild.id]; saveConfig();
      await interaction.update({embeds:[dashboardEmbed("security",interaction.guild.id)],components:dashboardRows(interaction.guild.id,"security","tagrole_role")});
      return true;
    }
    const category = ["welcome","welcome_mode","welcome_dm","goodbye","boost","logs","welcome_role","goodbye_role","boost_role","welcome_embed","welcome_dm_embed","goodbye_embed","boost_embed"].includes(target) ? "community" : ["rankup","thoughts","multiplier"].includes(target) ? "xp" : "security";
    await interaction.update({embeds:[dashboardEmbed(category,interaction.guild.id)],components:dashboardRows(interaction.guild.id,category,target)});
    return true;
  }
  if (interaction.isStringSelectMenu() && interaction.customId.startsWith("molly_dash_saved_embed:")) {
    const target=interaction.customId.split(":")[1], value=interaction.values[0];
    const prefix=target==="welcome_dm_embed"?"welcomeDm":target.replace("_embed","");
    if (value !== "none" && !getSavedEmbed(interaction.guild.id, value)) {
      await interaction.reply({content:"Ese embed ya no está en la biblioteca. Volvé a abrir el selector y elegí uno guardado.",ephemeral:true});
      return true;
    }
    const settings=guildSettings("guildEvents",interaction.guild.id);
    settings[prefix+"EmbedTemplateId"]=value==="none"?"":value;
    saveConfig();
    await interaction.update({embeds:[dashboardEmbed("community",interaction.guild.id)],components:dashboardRows(interaction.guild.id,"community",target)});
    return true;
  }
  if (interaction.isChannelSelectMenu() && interaction.customId.startsWith("molly_dash_channel:")) {
    const target = interaction.customId.split(":")[1], channelId = interaction.values[0];
    const channel = await interaction.guild.channels.fetch(channelId).catch(()=>null);
    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.reply({ content: "Selecciona un canal de texto del servidor.", ephemeral: true });
      return true;
    }
    if (["welcome","goodbye","boost","logs"].includes(target)) {
      const settings = guildSettings("guildEvents", interaction.guild.id);
      const key = {welcome:"welcomeChannelId",goodbye:"goodbyeChannelId",boost:"boostChannelId",logs:"logChannelId"}[target];
      settings[key] = channelId;
    } else if (target === "rankup") {
      config.rankup ||= {}; config.rankup[interaction.guild.id] ||= {};
      config.rankup[interaction.guild.id].channelId = channelId;
    } else if (target === "thoughts") {
      config.thoughts ||= {}; config.thoughts[interaction.guild.id] ||= {intervalMinutes:180,enabled:true,lastSentAt:0};
      config.thoughts[interaction.guild.id].channelId = channelId;
    } else if (target === "trap") {
      const settings = guildSettings("security", interaction.guild.id);
      const previousTrapId = settings.trapChannelId || null;
      settings.trapChannelId = channelId;
      if (previousTrapId !== channelId) await publishHoneypotNotice(interaction.guild, settings);
    } else if (target === "automod_logs") {
      const settings = guildSettings("security", interaction.guild.id);
      settings.autoModLogChannelId = channelId;
    } else if (target === "verification_channel") {
      config.verification[interaction.guild.id] ||= {enabled:false,expiresSeconds:300,maxAttempts:5};
      config.verification[interaction.guild.id].channelId = channelId;
    } else {
      await interaction.reply({content:"Ese selector no corresponde a un canal.",ephemeral:true}); return true;
    }
    saveConfig();
    const category = ["welcome","goodbye","boost","logs","welcome_role","goodbye_role","boost_role","welcome_embed","goodbye_embed","boost_embed"].includes(target) ? "community" : ["rankup","thoughts","multiplier"].includes(target) ? "xp" : "security";
    await interaction.update({embeds:[dashboardEmbed(category,interaction.guild.id)],components:dashboardRows(interaction.guild.id,category,target)});
    return true;
  }
  if (interaction.isRoleSelectMenu() && interaction.customId.startsWith("molly_dash_event_role:")) {
    const target=interaction.customId.split(":")[1], roleId=interaction.values[0];
    const role=await interaction.guild.roles.fetch(roleId).catch(()=>null), bot=interaction.guild.members.me;
    if(!role || role.managed || role.id===interaction.guild.id || !bot || role.position>=bot.roles.highest.position){
      await interaction.reply({content:"Ese rol no se puede mencionar o Molly no tiene jerarquía suficiente.",ephemeral:true});return true;
    }
    const key={welcome_role:"welcomeRoleId",goodbye_role:"goodbyeRoleId",boost_role:"boostRoleId"}[target];
    if(!key){await interaction.reply({content:"Selector de rol no válido.",ephemeral:true});return true;}
    guildSettings("guildEvents",interaction.guild.id)[key]=roleId;saveConfig();
    await interaction.update({embeds:[dashboardEmbed("community",interaction.guild.id)],components:dashboardRows(interaction.guild.id,"community",target)});
    return true;
  }
  if (interaction.isRoleSelectMenu() && interaction.customId.startsWith("molly_dash_role:")) {
    const target = interaction.customId.split(":")[1], roleId = interaction.values[0];
    const role = await interaction.guild.roles.fetch(roleId).catch(()=>null), bot = interaction.guild.members.me;
    if (!role || role.managed || role.id === interaction.guild.id || !bot || role.position >= bot.roles.highest.position) {
      await interaction.reply({ content: "Ese rol no se puede asignar. Revisa la jerarquía de Molly.", ephemeral: true });
      return true;
    }
    if (target === "tagrole") config.serverTagRoles[interaction.guild.id] = roleId;
    else if(target==="verification_temp"||target==="verification_final"){
      config.verification[interaction.guild.id] ||= {enabled:false,expiresSeconds:300,maxAttempts:5};
      config.verification[interaction.guild.id][target==="verification_temp"?"temporaryRoleId":"finalRoleId"]=roleId;
    }
    else if (target === "verification") {
      config.verification[interaction.guild.id] ||= {enabled:false,expiresSeconds:300,maxAttempts:5};
      config.verification[interaction.guild.id].roleId = roleId;
    }
    saveConfig();
    const nextTarget=target==="verification"?"verification_role":target==="verification_temp"?"verification_temp_role":target==="verification_final"?"verification_final_role":"tagrole_role";
    await interaction.update({embeds:[dashboardEmbed("security",interaction.guild.id)],components:dashboardRows(interaction.guild.id,"security",nextTarget)});
    return true;
  }
  if (interaction.isButton() && interaction.customId === "molly_dash_publish_verification") {
    const settings = config.verification?.[interaction.guild.id];
    if (!settings?.enabled || !settings.channelId || !settings.roleId) {
      await interaction.reply({ content: "Configura el canal y el rol, y activa la verificación antes de publicar el panel.", ephemeral: true });
      return true;
    }
    const channel = await interaction.guild.channels.fetch(settings.channelId);
    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.reply({ content: "El canal configurado ya no existe o no es un canal de texto.", ephemeral: true });
      return true;
    }
    const panel = new EmbedBuilder()
      .setColor(0xE8A8D8)
      .setTitle("🔐 Verificación de Molly")
      .setDescription("Pulsa el botón para recibir por privado un código de un solo uso. Escribilo en este canal dentro de 5 minutos; tu mensaje se borrará automáticamente.");
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("molly_verify_start").setLabel("Verificarme").setStyle(ButtonStyle.Success).setEmoji("🔒")
    );
    await channel.send({ embeds: [panel], components: [row] });
    await interaction.reply({ content: `✅ Panel de verificación publicado en <#${channel.id}>.`, ephemeral: true });
    return true;
  }
  if (interaction.isStringSelectMenu() && interaction.customId === "molly_dash_category") {
    const category=interaction.values[0];
    const labels={general:"Comandos generales",xp:"Experiencia y rangos",community:"Funciones de comunidad",security:"Seguridad y moderación",tools:"Herramientas",tickets:"Sistema de tickets",economy:"Economía",commands:"Configuración de comandos Slash · 1",commands2:"Configuración de comandos Slash · 2"};
    const description = category === "commands" || category === "commands2"
      ? "Elegí un comando para activar o desactivar su uso en este servidor. Los cambios no afectan a los demás servidores."
      : category === "economy" ? "Configura el canal de anuncios y la disponibilidad del mercado nocturno."
      : category === "tickets" ? "Configura canales, roles, nombres, embeds y tipos de solicitud desde este panel."
      : "Selecciona una función para configurarla desde este panel. Los comandos Slash siguen disponibles como alternativa.";
    await interaction.update({embeds:[new EmbedBuilder().setColor(0xE8A8D8).setTitle("🐾 Molly • "+labels[category]).setDescription(description)],components:dashboardRows(interaction.guild.id,category)});
    return true;
  }
  if (interaction.isStringSelectMenu() && interaction.customId.startsWith("molly_dash_commands:")) {
    const command=interaction.values[0], category=interaction.customId.split(":")[1];
    if (category === "commands" || category === "commands2") {
      const enabled = config.commandSettings?.[interaction.guild.id]?.[command] !== false;
      const label = ["dashboard","help","ping","invite"].includes(command)
        ? "Este comando es esencial y no se puede desactivar."
        : "Estado actual: **" + (enabled ? "activado" : "desactivado") + "**. El cambio se aplica solo a este servidor.";
      await interaction.update({
        embeds:[new EmbedBuilder().setColor(0xE8A8D8).setTitle("⚙️ Molly • /" + command).setDescription(label)],
        components:dashboardRows(interaction.guild.id,category,command)
      });
      return true;
    }
    if (command === "autoreact") {
      const menu=new StringSelectMenuBuilder().setCustomId("molly_dash_autoreact_action").setPlaceholder("Elige una acción de autorreacciones")
        .addOptions([{label:"Añadir autorreacción",value:"add",description:"Asociar una palabra con un emoji"},{label:"Eliminar autorreacción",value:"remove",description:"Quitar una regla guardada"},{label:"Ver autorreacciones",value:"list",description:"Consultar las reglas del servidor"}]);
      await interaction.update({embeds:[new EmbedBuilder().setColor(0xE8A8D8).setTitle("🧩 Molly • Autorreacciones").setDescription("Administra las reacciones automáticas desde el dashboard.")],components:[new ActionRowBuilder().addComponents(menu)]});
      return true;
    }
    if (command === "interactionadd" || command === "giveawaystart") {
      const id=command==="interactionadd"?"molly_dash_interaction_channel":"molly_dash_giveaway_channel";
      const prompt=command==="interactionadd"?"Primero elegí el canal del mensaje.":"Elegí el canal donde se publicará el sorteo.";
      await interaction.update({embeds:[new EmbedBuilder().setColor(0xE8A8D8).setTitle("🌷 Molly • "+(command==="interactionadd"?"Crear interaction role":"Crear sorteo")).setDescription(prompt)],components:[new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId(id).setPlaceholder("Seleccioná un canal de texto").setChannelTypes(ChannelType.GuildText))]});
      return true;
    }
    if (["allianceremove","allianceannounce","interactionremove","giveawayend"].includes(command)) {
      const guildId=interaction.guild.id;
      let options=[];
      if(command==="allianceremove"||command==="allianceannounce"){
        options=(config.alliances?.[guildId]||[]).slice(0,25).map(item=>({label:item.name.slice(0,100),value:item.name,description:(item.invite||"Alianza guardada").slice(0,100)}));
      } else if(command==="interactionremove"){
        options=(config.interactionRoles?.[guildId]||[]).slice(0,25).map((item,index)=>({label:(item.emoji+" · "+item.roleId).slice(0,100),value:String(index),description:"Canal "+item.channelId+" · mensaje "+item.messageId}));
      } else {
        options=(config.giveaways?.[guildId]||[]).filter(item=>!item.ended).slice(0,25).map(item=>({label:(item.prize||"Sorteo").slice(0,100),value:item.messageId,description:"Finaliza "+new Date(item.endsAt).toLocaleString("es-CO")}));
      }
      if(!options.length){await interaction.reply({content:"Todavía no hay elementos guardados para seleccionar.",ephemeral:true});return true;}
      const menu=new StringSelectMenuBuilder().setCustomId("molly_dash_pick:"+command).setPlaceholder("Elegí un elemento de la lista").addOptions(options);
      await interaction.update({embeds:[new EmbedBuilder().setColor(0xE8A8D8).setTitle("🌷 Molly • "+({allianceremove:"Eliminar alianza",allianceannounce:"Publicar alianza",interactionremove:"Eliminar interaction role",giveawayend:"Finalizar sorteo"}[command])).setDescription("Seleccioná un elemento de la lista para continuar.")],components:[new ActionRowBuilder().addComponents(menu)]});
      return true;
    }
    const actionForms={
      rewards:["rewardAdd","Añadir recompensa",[{id:"level",label:"Nivel requerido",max:5},{id:"role",label:"ID del rol",max:20}]],
      rewardremove:["rewardRemove","Eliminar recompensa",[{id:"level",label:"Nivel a eliminar",max:5}]],
      recover:["recover","Recuperar niveles",[{id:"channel",label:"ID del canal antiguo",max:20}]],
      allianceadd:["allianceAdd","Añadir alianza",[{id:"name",label:"Nombre",max:80},{id:"invite",label:"Enlace HTTPS",max:300},{id:"description",label:"Descripción",max:500,paragraph:true},{id:"role",label:"ID del rol a mencionar (opcional)",max:20,required:false}]],
      allianceannounce:["allianceAnnounce","Publicar alianza",[{id:"name",label:"Nombre exacto de alianza",max:80},{id:"channel",label:"ID del canal",max:20}]],
      allianceremove:["allianceRemove","Eliminar alianza",[{id:"name",label:"Nombre exacto",max:80}]],
      interactionadd:["interactionAdd","Añadir interaction role",[{id:"channel",label:"ID del canal",max:20},{id:"message",label:"ID del mensaje",max:20},{id:"emoji",label:"Emoji",max:50},{id:"role",label:"ID del rol",max:20}]],
      interactionremove:["interactionRemove","Eliminar interaction role",[{id:"message",label:"ID del mensaje",max:20},{id:"emoji",label:"Emoji",max:50}]],
      giveawaystart:["giveawayStart","Crear sorteo",[{id:"channel",label:"ID del canal",max:20},{id:"prize",label:"Premio",max:200},{id:"minutes",label:"Duración en minutos",max:6},{id:"winners",label:"Número de ganadores",max:2}]],
      giveawayend:["giveawayEnd","Finalizar sorteo",[{id:"message",label:"ID del mensaje del sorteo",max:20}]]
    };
    const instantActions={rankupdisable:"rankupDisable",multiplierOff:"multiplierOff",alliancelist:"allianceList",interactionlist:"interactionList"};
    if(instantActions[command]){
      const action=instantActions[command],guildId=interaction.guild.id;
      if(action==="rankupDisable"){config.rankup ||= {};delete config.rankup[guildId];saveConfig();await interaction.reply({content:"Anuncios de rankup desactivados. Las recompensas siguen activas.",ephemeral:true});return true;}
      if(action==="multiplierOff"){config.xpSettings ||= {};config.xpSettings[guildId]={multiplier:1,multiplierExpiresAt:0};saveConfig();await interaction.reply({content:"Multiplicador desactivado; XP vuelve a x1.",ephemeral:true});return true;}
      if(action==="allianceList"){const list=config.alliances?.[guildId]||[];await interaction.reply({content:list.length?list.map(x=>"• "+x.name+" — "+x.invite).join("\n"):"Todavía no hay alianzas.",ephemeral:true});return true;}
      const rules=config.interactionRoles?.[guildId]||[];await interaction.reply({content:rules.length?rules.map(x=>"<#"+x.channelId+"> · "+x.messageId+" · "+x.emoji+" → <@&"+x.roleId+">").join("\n"):"No hay interaction roles configurados.",ephemeral:true});return true;
    }
    const form=actionForms[command];
    if(form){
      const modal=new ModalBuilder().setCustomId("molly_dash_action:"+form[0]).setTitle(form[1]);
      for(const field of form[2]){
        const input=new TextInputBuilder().setCustomId(field.id).setLabel(field.label).setStyle(field.paragraph?TextInputStyle.Paragraph:TextInputStyle.Short).setRequired(field.required !== false).setMaxLength(field.max);
        modal.addComponents(new ActionRowBuilder().addComponents(input));
      }
      await interaction.showModal(modal);return true;
    }
    const descriptions={
      help:"Muestra la ayuda de Molly.",profile:"Consulta tu perfil o el de otro usuario.",ping:"Comprueba la latencia.",invite:"Obtiene el enlace de invitación.",
      rankup:"Configura anuncios, recompensas de rol, multiplicadores temporales y recuperación de niveles.",rewards:"Abre el formulario para añadir una recompensa de nivel.",rewardremove:"Abre el formulario para eliminar una recompensa.",multiplier:"Activa XP x1 a x10 durante un tiempo.",recover:"Importa niveles desde mensajes del bot anterior.",leaderboard:"Muestra el top de XP.",daily:"m;daily — reclama XP diaria.",rank:"m;rank — consulta el nivel.",afk:"m;afk [motivo] — activa AFK; m;back lo desactiva.",tip:"m;tip — muestra un consejo con comandos útiles.",
      community:"Configura bienvenida, despedida, boosts y logs.",alliance:"Administra alianzas desde los formularios Añadir y Eliminar.",allianceadd:"Añade una alianza con nombre, invitación HTTPS y descripción.",allianceremove:"Elimina una alianza por su nombre exacto.",interactionrole:"Asigna roles mediante reacciones a un mensaje indicado por ID.",interactionadd:"Vincula un emoji y un rol a un mensaje.",interactionremove:"Elimina una regla por ID de mensaje y emoji.",giveaway:"Crea y finaliza sorteos con botones.",giveawaystart:"Crea un sorteo con canal, premio, duración y ganadores.",giveawayend:"Finaliza un sorteo usando el ID del mensaje.",
      verification:"Configura CAPTCHA.", "security-config":"Configura anti-spam y canal trampa.",tagrole:"Configura rol por etiqueta.",ban:"Banea un miembro.",unban:"Retira un baneo.",
      embed:"Crea y edita embeds.",autoreact:"Configura autorreacciones.",placeholders:"Lista los placeholders.",dashboard:"Abre este panel."
    };
    const text=descriptions[command]||"Comando de Molly.";
    await interaction.update({embeds:[new EmbedBuilder().setColor(0xE8A8D8).setTitle("🐾 Molly • "+command).setDescription(text+"\\n\\nPuedes ejecutar el comando directamente en Discord.")],components:dashboardRows(interaction.guild.id,category)});
    return true;
  }
  if (interaction.isButton() && interaction.customId.startsWith("molly_dash_command_toggle:")) {
    const [, category, commandName] = interaction.customId.split(":");
    if (["dashboard","help","ping","invite"].includes(commandName)) {
      await interaction.reply({content:"Este comando es esencial y no se puede desactivar desde el panel.",ephemeral:true});
      return true;
    }
    config.commandSettings ||= {};
    config.commandSettings[interaction.guild.id] ||= {};
    const nextEnabled = config.commandSettings[interaction.guild.id][commandName] === false;
    config.commandSettings[interaction.guild.id][commandName] = nextEnabled;
    saveConfig();
    await interaction.update({
      embeds:[new EmbedBuilder().setColor(0xE8A8D8).setTitle("⚙️ Molly • /" + commandName)
        .setDescription("Estado actual: **" + (nextEnabled ? "activado" : "desactivado") + "**. El cambio se aplica solo a este servidor.")],
      components:dashboardRows(interaction.guild.id,category,commandName)
    });
    return true;
  }
  if (interaction.customId.startsWith("molly_dash_page:")) {
    const page = interaction.customId.split(":")[1];
    await interaction.update({ embeds: [dashboardEmbed(page, interaction.guild.id)], components: dashboardRows(interaction.guild.id) });
    return true;
  }
  if (interaction.customId.startsWith("molly_dash_toggle:")) {
    const feature = interaction.customId.split(":")[1];
    if (feature === "revival") config.chatRevival.enabled = !config.chatRevival.enabled;
    if (feature === "bump") config.bump.enabled = !config.bump.enabled;
    if (feature === "tagroleDisable") {
      delete config.serverTagRoles[interaction.guild.id];
      saveConfig();
      await interaction.update({embeds:[dashboardEmbed("security",interaction.guild.id)],components:dashboardRows(interaction.guild.id,"security","tagrole_role")});
      return true;
    }
    if (feature === "verification") {
      const settings = config.verification?.[interaction.guild.id];
      if (!settings?.channelId || !settings?.roleId) {
        await interaction.reply({ content: "Primero selecciona un canal y un rol en la sección Security.", ephemeral: true });
        return true;
      }
      settings.enabled = !settings.enabled;
    }
    saveConfig();
    const activeCategory = feature === "verification" ? "security" : "general";
    await interaction.update({ embeds: [dashboardEmbed(feature, interaction.guild.id)], components: dashboardRows(interaction.guild.id, activeCategory, feature === "verification" ? "verification_channel" : "welcome") });
    return true;
  }
  return false;
}

export function getBumpReminderStatus(guildId) {
  const guildState = getGuildState(String(guildId));
  const lastBumpAt = Number(guildState.lastBumpAt) || 0;
  const reminderMinutes = Math.max(1, Number(config.bump?.reminderMinutes) || 120);
  const dueAt = lastBumpAt ? lastBumpAt + reminderMinutes * 60_000 : null;
  return { enabled: config.bump?.enabled !== false, lastBumpAt: lastBumpAt || null, reminderMinutes, dueAt, remainingMs: dueAt ? Math.max(0, dueAt - Date.now()) : null };
}

export async function checkBumpReminder(client, guildId, guildState = getGuildState(guildId)) {
  if (!config.bump.enabled || !guildState.lastBumpAt || !guildState.lastBumpChannelId) return;
  const dueAt = Number(guildState.lastBumpAt) + config.bump.reminderMinutes * 60_000;
  if (Date.now() < dueAt || guildState.bumpReminderSentFor === guildState.lastBumpAt) return;
  try {
    const channel = await client.channels.fetch(guildState.lastBumpChannelId);
    if (!channel?.isTextBased()) return;
    await channel.send(applyPlaceholders(config.bump.message, channel.guild, channel));
    guildState.bumpReminderSentFor = guildState.lastBumpAt;
    saveState();
  } catch (error) { console.error(`[MOLLY] Error enviando recordatorio de bump en ${guildId}:`, error); }
}

export function isSlashCommandEnabled(guildId, commandName) {
  if (!guildId || !commandName || commandName === "dashboard") return true;
  return config.commandSettings?.[guildId]?.[commandName] !== false;
}
export function getCommunityConfig() { return structuredClone(config); }




export async function sendRankupMessage(guild, member, xpResult) {
  if(!xpResult?.leveledUp)return;
  const oldLevel=Number(xpResult.oldLevel ?? (xpResult.level-xpResult.levelsGained))||0;
  const settings=config.rankup?.[guild.id];
  const channel=settings?.channelId?await guild.channels.fetch(settings.channelId).catch(()=>null):null;
  for(let level=oldLevel+1;level<=Number(xpResult.level);level++){
    for(const reward of (config.rankRewards?.[guild.id]||[]).filter(x=>Number(x.level)===level)){
      const role=await guild.roles.fetch(reward.roleId).catch(()=>null),bot=guild.members.me;
      if(role&&!role.managed&&bot&&role.position<bot.roles.highest.position&&!member.roles.cache.has(role.id))await member.roles.add(role,"Recompensa por alcanzar nivel "+level).catch(()=>{});
    }
    if(!channel?.isTextBased())continue;
    const extra={member:"<@"+member.id+">",username:member.user.username,userId:member.id,level:String(level),xp:String(xpResult.xp),nextLevel:String(xpResult.next)};
    const payload={allowedMentions:{users:[member.id]}};
    if(settings.embedTitle||settings.embedDescription){
      const embed=new EmbedBuilder().setColor(0xE8A8D8);
      if(settings.embedTitle)embed.setTitle(applyPlaceholders(settings.embedTitle,guild,channel,extra).slice(0,256));
      if(settings.embedDescription)embed.setDescription(applyPlaceholders(settings.embedDescription,guild,channel,extra).slice(0,4096));
      payload.embeds=[embed];
    }else payload.content=applyPlaceholders(settings.message,guild,channel,extra).slice(0,1900);
    await channel.send(payload).catch(()=>{});
  }
}
export async function handleInteractionRoleReaction(reaction,user,add) {
  if(user.bot)return; if(reaction.partial) await reaction.fetch().catch(()=>null);
  const message=reaction.message; if(!message.guild)return;
  const rules=config.interactionRoles?.[message.guild.id]||[];
  const emojiKey=reaction.emoji.id||reaction.emoji.name;
  const rule=rules.find(x=>x.messageId===message.id&&x.channelId===message.channelId&&(x.emoji===emojiKey||x.emoji===reaction.emoji.toString()));
  if(!rule)return;
  const member=await message.guild.members.fetch(user.id).catch(()=>null); if(!member)return;
  const role=await message.guild.roles.fetch(rule.roleId).catch(()=>null);
  const botMember=message.guild.members.me;
  if(!role||role.managed||!botMember||role.position>=botMember.roles.highest.position)return;
  if(add) await member.roles.add(role,"Interaction role reaction").catch(()=>{});
  else await member.roles.remove(role,"Interaction role reaction removed").catch(()=>{});
}
