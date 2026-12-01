import fs from "node:fs";
import path from "node:path";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  PermissionFlagsBits,
  REST,
  Routes
} from "discord.js";

const CONFIG_PATH = path.resolve("./community-config.json");
const STATE_PATH = path.resolve("./community-state.json");
const DEFAULT_CONFIG = {
  guildId: "1570198645440127119",
  guildIds: ["1570198645440127119", "1567006531738804224"],
  chatRevival: { enabled: true, roleId: "1570462906192232591", inactiveMinutes: 90,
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
let config = readJson(CONFIG_PATH, DEFAULT_CONFIG);
config.autoReactions ||= {};
let state = readJson(STATE_PATH, DEFAULT_STATE);
let revivalInterval;

function readJson(file, fallback) {
  try { return { ...fallback, ...JSON.parse(fs.readFileSync(file, "utf8")) }; }
  catch { return structuredClone(fallback); }
}
function saveConfig() { fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2)); }
function saveState() { fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2)); }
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
      bumpReminderSentFor: legacy.bumpReminderSentFor ?? null
    };
  }
  return state.guilds[guildId];
}
function applyPlaceholders(template, guild, channel, extra = {}) {
  const now = new Date();
  const values = {
    server: guild?.name || "este servidor",
    memberCount: String(guild?.memberCount ?? 0),
    channel: channel?.name ? "#" + channel.name : "este canal",
    date: now.toLocaleDateString("es-CO"),
    time: now.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" }),
    role: extra.role || "",
    member: extra.member || "",
    user: extra.member || ""
  };
  return String(template || "").replace(/\{(server|memberCount|channel|date|time|role|member|user)\}/gi, (match, key) => values[key] ?? match);
}

function isAdmin(member) {
  return Boolean(member?.permissions?.has(PermissionFlagsBits.ManageGuild));
}
function dashboardEmbed(section = "general") {
  const common = { color: 0xE8A8D8, footer: { text: "Molly • Panel de administración" } };
  const pages = {
    general: ["General", "Configuración principal de Molly. Selecciona una sección para administrar sus funciones."],
    revival: ["Chat Revival", `Estado: **${config.chatRevival.enabled ? "Activado" : "Desactivado"}**\nInactividad: **${config.chatRevival.inactiveMinutes} minutos**\nRol: <@&${config.chatRevival.roleId}>\nCanal: se toma del último mensaje del servidor.`],
    bump: ["Bump", `Estado: **${config.bump.enabled ? "Activado" : "Desactivado"}**\nRecordatorio: **${config.bump.reminderMinutes} minutos** después de un bump confirmado.\nBot verificado: <@${config.bump.botId}>`],
    interactions: ["Interactions", "Las interacciones existentes siguen gestionándose desde interactions.json. No se modifican sus estadísticas ni perfiles."],
    security: ["Security", "El panel está limitado a miembros con el permiso **Gestionar servidor**. Las respuestas del panel son privadas."],
    appearance: ["Appearance", "Tema: rosa pastel y lavanda. Los cambios de apariencia no alteran los mensajes ni los perfiles."]
  };
  const [title, description] = pages[section] || pages.general;
  return new EmbedBuilder().setTitle(`🐾 Molly • ${title}`).setDescription(description).setColor(common.color).setFooter(common.footer);
}
function dashboardRows() {
  const pages = [["general","General"],["revival","Chat Revival"],["bump","Bump"],["interactions","Interactions"],["security","Security"],["appearance","Appearance"]];
  const navRows = [
    new ActionRowBuilder().addComponents(...pages.slice(0, 5).map(([key,label]) => new ButtonBuilder().setCustomId(`molly_dash_page:${key}`).setLabel(label).setStyle(ButtonStyle.Secondary))),
    new ActionRowBuilder().addComponents(...pages.slice(5).map(([key,label]) => new ButtonBuilder().setCustomId(`molly_dash_page:${key}`).setLabel(label).setStyle(ButtonStyle.Secondary)))
  ];
  const toggles = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("molly_dash_toggle:revival").setLabel(`Chat Revival: ${config.chatRevival.enabled ? "ON" : "OFF"}`).setStyle(config.chatRevival.enabled ? ButtonStyle.Success : ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("molly_dash_toggle:bump").setLabel(`Bump: ${config.bump.enabled ? "ON" : "OFF"}`).setStyle(config.bump.enabled ? ButtonStyle.Success : ButtonStyle.Danger)
  );
  return [...navRows, toggles];
}

export async function registerDashboard(client) {
  const guildIds = configuredGuildIds();
  if (!guildIds.length || !process.env.TOKEN) return;
  try {
    const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);
    const commands = [{"name":"help","description":"Mostrar la ayuda y los comandos de Molly"},{"name":"config","description":"Abrir la configuración de Molly","default_member_permissions":"32"},{"name":"dashboard","description":"Abrir el panel de administración de Molly","default_member_permissions":"32"},{"name":"embed","description":"Crear un embed personalizado con todas sus opciones","default_member_permissions":"8192","options":[{"type":1,"name":"create","description":"Abrir el creador de embeds","options":[{"type":3,"name":"titulo","description":"Título del embed","required":true},{"type":3,"name":"descripcion","description":"Descripción del embed","required":false},{"type":3,"name":"color","description":"Color hexadecimal, por ejemplo #E8A8D8","required":false},{"type":3,"name":"enlace","description":"Enlace del título (HTTP o HTTPS)","required":false},{"type":3,"name":"imagen","description":"URL de la imagen principal","required":false},{"type":3,"name":"miniatura","description":"URL de la miniatura","required":false},{"type":3,"name":"autor","description":"Nombre del autor","required":false},{"type":3,"name":"icono_autor","description":"URL del icono del autor","required":false},{"type":3,"name":"pie","description":"Texto del pie de página","required":false},{"type":3,"name":"icono_pie","description":"URL del icono del pie","required":false},{"type":3,"name":"campos","description":"Un campo por línea: Nombre | Valor | inline","required":false},{"type":5,"name":"timestamp","description":"Añadir fecha y hora actuales","required":false}]}]},{"name":"autoreact","description":"Administrar autorreacciones automáticas","default_member_permissions":"32","options":[{"type":1,"name":"add","description":"Añadir una autorreacción","options":[{"type":3,"name":"palabra","description":"Texto que debe aparecer en el mensaje","required":true},{"type":3,"name":"emoji","description":"Emoji que Molly debe reaccionar","required":true}]},{"type":1,"name":"remove","description":"Eliminar una autorreacción","options":[{"type":3,"name":"palabra","description":"Texto que quieres eliminar","required":true}]},{"type":1,"name":"list","description":"Ver las autorreacciones configuradas"}]},{"name":"security","description":"Consultar el estado de seguridad del servidor","default_member_permissions":"32"},{"name":"bump","description":"Consultar el estado del recordatorio de bump"},{"name":"profile","description":"Consultar un perfil","options":[{"type":6,"name":"usuario","description":"Usuario que quieres consultar","required":false}]},{"name":"interactions","description":"Consultar estadísticas de interacciones","options":[{"type":6,"name":"usuario","description":"Usuario que quieres consultar","required":false}]},{"name":"voice","description":"Conectar Molly a un canal de voz","options":[{"type":1,"name":"join","description":"Unirse a tu canal de voz"},{"type":1,"name":"leave","description":"Salir del canal de voz"}]},{"name":"invite","description":"Obtener el enlace para invitar a Molly","options":[{"type":3,"name":"permisos","description":"Permisos que quieres conceder","required":false,"choices":[{"name":"Recomendados","value":"basic"},{"name":"Administrador","value":"admin"}]}]},{"name":"leaderboard","description":"Ver la clasificación de experiencia del servidor"},{"name":"ping","description":"Comprobar la latencia de Molly"},{"name":"interact","description":"Usar una interacción con otro miembro","options":[{"type":3,"name":"accion","description":"Tipo de interacción","required":true,"choices":[{"name":"hug","value":"hug"},{"name":"pat","value":"pat"},{"name":"boop","value":"boop"},{"name":"cuddle","value":"cuddle"},{"name":"poke","value":"poke"},{"name":"meow","value":"meow"},{"name":"wave","value":"wave"},{"name":"highfive","value":"highfive"},{"name":"dance","value":"dance"},{"name":"happy","value":"happy"},{"name":"bonk","value":"bonk"},{"name":"snuggle","value":"snuggle"},{"name":"blep","value":"blep"},{"name":"spin","value":"spin"},{"name":"sleep","value":"sleep"},{"name":"nom","value":"nom"}]},{"type":6,"name":"usuario","description":"Usuario objetivo","required":true}]}];
    // Quitar registros globales antiguos; los comandos activos se publican en el servidor.
    await rest.put(Routes.applicationCommands(client.user.id), { body: [] });
    // Publicar la misma lista de comandos en cada servidor autorizado.
    for (const guildId of guildIds) {
      try {
        await rest.put(Routes.applicationGuildCommands(client.user.id, guildId), { body: commands });
        console.log(`[MOLLY] Slash sincronizados en ${guildId}: ` + commands.map(command => "/" + command.name).join(", "));
      } catch (error) {
        console.error(`[MOLLY] No se pudieron sincronizar los comandos en ${guildId}:`, error);
      }
    }
  } catch (error) {
    console.error("[MOLLY] No se pudieron sincronizar los comandos slash:", error);
  }
}

export function startCommunityFeatures(client) {
  if (revivalInterval) clearInterval(revivalInterval);
  revivalInterval = setInterval(async () => {
    for (const guildId of configuredGuildIds()) {
      const guildState = getGuildState(guildId);
      if (config.chatRevival.enabled && guildState.lastActivityAt && guildState.lastActivityChannelId) {
        const activityAt = Number(guildState.lastActivityAt);
        const dueAt = activityAt + config.chatRevival.inactiveMinutes * 60_000;
        if (Date.now() >= dueAt && guildState.revivalSentForActivityAt !== activityAt) {
          try {
            const channel = await client.channels.fetch(guildState.lastActivityChannelId);
            if (channel?.isTextBased()) {
              const guild = channel.guild;
              const roleId = guild?.roles?.cache?.has(config.chatRevival.roleId) ? config.chatRevival.roleId : null;
              const roleMention = roleId ? `<@&${roleId}>` : "";
              await channel.send({
                content: applyPlaceholders(config.chatRevival.message, guild, channel, { role: roleMention }).trim(),
                allowedMentions: { roles: roleId ? [roleId] : [] }
              });
              guildState.revivalSentForActivityAt = activityAt;
              saveState();
            }
          } catch (error) { console.error(`[MOLLY] Error enviando Chat Revival en ${guildId}:`, error); }
        }
      }
      await checkBumpReminder(client, guildId, guildState);
    }
  }, 30_000);
}

export async function handleCommunityMessage(message) {
  if (!message.guild || !configuredGuildIds().includes(message.guild.id) || message.author.bot) return;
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
  if (!message.guild || !configuredGuildIds().includes(message.guild.id) || message.author.id !== config.bump.botId) return false;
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

export async function handleDashboardInteraction(interaction) {
  if (interaction.isChatInputCommand() && ["dashboard", "config"].includes(interaction.commandName)) {
    if (!isAdmin(interaction.member)) {
      await interaction.reply({ content: "No tienes permiso para usar este panel.", ephemeral: true });
      return true;
    }
    await interaction.reply({ embeds: [dashboardEmbed()], components: dashboardRows(), ephemeral: true });
    return true;
  }
  if (!interaction.isButton() || !interaction.customId.startsWith("mitty_dash_") && !interaction.customId.startsWith("molly_dash_")) return false;
  if (!isAdmin(interaction.member)) {
    await interaction.reply({ content: "No tienes permiso para modificar este panel.", ephemeral: true });
    return true;
  }
  if (interaction.customId.startsWith("molly_dash_page:")) {
    const page = interaction.customId.split(":")[1];
    await interaction.update({ embeds: [dashboardEmbed(page)], components: dashboardRows() });
    return true;
  }
  if (interaction.customId.startsWith("molly_dash_toggle:")) {
    const feature = interaction.customId.split(":")[1];
    if (feature === "revival") config.chatRevival.enabled = !config.chatRevival.enabled;
    if (feature === "bump") config.bump.enabled = !config.bump.enabled;
    saveConfig();
    await interaction.update({ embeds: [dashboardEmbed(feature)], components: dashboardRows() });
    return true;
  }
  return false;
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

export function getCommunityConfig() { return structuredClone(config); }
