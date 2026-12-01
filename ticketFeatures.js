import fs from "node:fs";
import path from "node:path";
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder,
  ModalBuilder, PermissionFlagsBits, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle
} from "discord.js";
import { getSavedEmbed, getSavedEmbeds } from "./embedStorage.js";

const FILE = path.resolve("./tickets-state.json");
const DEFAULT_TYPES = {
  alianzas: { label: "Alianzas", description: "Solicitar o conversar sobre una alianza", emoji: "🤝" },
  afiliaciones: { label: "Afiliaciones", description: "Consultas sobre afiliaciones", emoji: "🔗" },
  reportes: { label: "Reportes", description: "Reportar un usuario o una situación", emoji: "🛡️" },
  otro: { label: "Otro", description: "Cualquier otra solicitud", emoji: "📨" },
  pedir_rol: { label: "Pedir rol", description: "Solicitar un rol del servidor", emoji: "🏷️" },
  reclamar_recompensa: { label: "Reclamar recompensa", description: "Reclamar una recompensa pendiente", emoji: "🎁" }
};
const NAME_FORMATS = [
  { name: "ticket 001", value: "number" },
  { name: "(username)", value: "username" },
  { name: "ticket 001 (username)", value: "number_username" },
  { name: "ticket de (username)", value: "ticket_de_username" }
];
let data;
try {
  const stored = JSON.parse(fs.readFileSync(FILE, "utf8"));
  data = { guilds: stored?.guilds && typeof stored.guilds === "object" ? stored.guilds : {} };
} catch { data = { guilds: {} }; }
const opening = new Set();

function save() {
  const temp = FILE + ".tmp";
  try { fs.writeFileSync(temp, JSON.stringify(data, null, 2)); fs.renameSync(temp, FILE); return true; }
  catch (error) { try { if (fs.existsSync(temp)) fs.unlinkSync(temp); } catch {} console.error("[MOLLY] Error guardando tickets:", error); return false; }
}
function cfgFor(id) {
  data.guilds[id] ||= { open: {}, records: {}, types: structuredClone(DEFAULT_TYPES), ticketCounter: 0, supportRoleIds: [] };
  const cfg = data.guilds[id];
  cfg.open ||= {}; cfg.records ||= {};
  cfg.types = { ...structuredClone(DEFAULT_TYPES), ...(cfg.types || {}) };
  cfg.supportRoleIds = Array.isArray(cfg.supportRoleIds) ? cfg.supportRoleIds.map(String) : (cfg.supportRoleId ? [String(cfg.supportRoleId)] : []);
  cfg.ticketCounter = Number(cfg.ticketCounter) || 0;
  cfg.nameFormat ||= "number_username";
  return cfg;
}
function slug(s) {
  return String(s || "usuario").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "usuario";
}
function channelName(cfg, username, n) {
  const num = String(n).padStart(3, "0"), user = slug(username);
  if (cfg.nameFormat === "number") return "ticket-" + num;
  if (cfg.nameFormat === "username") return user;
  if (cfg.nameFormat === "ticket_de_username") return "ticket-de-" + user;
  return ("ticket-" + num + "-" + user).slice(0, 90);
}
function template(guildId, key) {
  if (!key) return null;
  return getSavedEmbed(guildId, key) || getSavedEmbeds(guildId).find(e => e.name.toLowerCase() === String(key).toLowerCase()) || null;
}
function makeEmbed(saved, title, description) {
  const embed = new EmbedBuilder()
    .setColor(Number.parseInt(String(saved?.color || "E8A8D8").replace(/^#/, ""), 16) || 0xE8A8D8)
    .setTitle(String(saved?.title || title).slice(0, 256))
    .setDescription(String(saved?.description || description).slice(0, 4096));
  if (saved?.image && /^https?:\/\//i.test(saved.image)) embed.setImage(saved.image);
  return embed;
}
function panelEmbed(guildId, cfg) {
  const saved = template(guildId, cfg.panelEmbedKey);
  return makeEmbed(saved, "🎟️ Centro de tickets", "Selecciona el tipo de solicitud. Después tendrás que describir brevemente tu situación para crear el ticket.")
    .setFooter({ text: saved ? "Molly • " + saved.name : "Molly • Sistema de tickets" });
}
function panelRow(cfg) {
  const options = Object.entries(cfg.types).filter(([, v]) => v?.enabled !== false).slice(0, 25).map(([key, v]) => ({
    label: String(v.label || key).slice(0, 100), value: key,
    description: String(v.description || "Abrir un ticket").slice(0, 100), emoji: v.emoji || "🎟️"
  }));
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId("molly_ticket_open").setPlaceholder("Selecciona el motivo del ticket")
    .addOptions(options.length ? options : [{ label: "Otro", value: "otro", description: "Otra solicitud" }]));
}
function rolesOf(cfg) { return [...new Set(cfg.supportRoleIds || [])].slice(0, 5); }
async function log(guild, cfg, embed) {
  if (!cfg.logsChannelId) return;
  const ch = await guild.channels.fetch(cfg.logsChannelId).catch(() => null);
  if (ch?.isTextBased()) await ch.send({ embeds: [embed] }).catch(e => console.error("[MOLLY] Error enviando log:", e));
}
function ticketEmbed(guildId, cfg, key, user, description, number, date) {
  const saved = template(guildId, cfg.ticketEmbedKey), type = cfg.types[key] || DEFAULT_TYPES.otro;
  const embed = makeEmbed(saved, "🎟️ " + type.label, "Tu solicitud fue recibida. El equipo correspondiente te atenderá aquí.");
  embed.addFields(
    { name: "Número", value: String(number).padStart(3, "0"), inline: true },
    { name: "Abierto por", value: "<@" + user.id + ">", inline: true },
    { name: "Tipo", value: String(type.label).slice(0, 256), inline: true },
    { name: "Información proporcionada", value: String(description || "Sin descripción").slice(0, 1024) }
  ).setTimestamp(new Date(date));
  if (saved) embed.setFooter({ text: "Molly • " + saved.name });
  return embed;
}
async function openTicket(interaction, key, description) {
  const guild = interaction.guild, cfg = cfgFor(guild.id), type = cfg.types[key];
  if (!type || type.enabled === false) { await interaction.reply({ content: "Ese tipo de ticket ya no está disponible.", ephemeral: true }); return; }
  const lock = guild.id + ":" + interaction.user.id;
  if (opening.has(lock)) { await interaction.reply({ content: "Estoy preparando tu ticket. Espera un momento.", ephemeral: true }); return; }
  opening.add(lock);
  try {
    await interaction.deferReply({ ephemeral: true });
    const existingId = cfg.open[interaction.user.id];
    if (existingId) {
      const existing = await guild.channels.fetch(existingId).catch(() => null);
      if (existing) { await interaction.editReply("Ya tienes un ticket abierto: " + existing); return; }
      delete cfg.open[interaction.user.id]; save();
    }
    const bot = await guild.members.fetchMe();
    if (!bot.permissions.has(PermissionFlagsBits.ManageChannels)) { await interaction.editReply("Molly necesita el permiso Gestionar canales."); return; }
    let parent = null;
    if (cfg.categoryId) {
      const candidate = await guild.channels.fetch(cfg.categoryId).catch(() => null);
      if (candidate?.type === ChannelType.GuildCategory) parent = candidate;
      else { cfg.categoryId = null; save(); }
    }
    const overwrites = [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks] },
      { id: bot.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] }
    ];
    const validRoles = [];
    for (const id of rolesOf(cfg)) {
      const role = await guild.roles.fetch(id).catch(() => null);
      if (!role || role.managed) continue;
      validRoles.push(role.id);
      overwrites.push({ id: role.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
    }
    if (validRoles.length !== rolesOf(cfg).length) { cfg.supportRoleIds = validRoles; save(); }

    cfg.ticketCounter++;
    const number = cfg.ticketCounter, openedAt = Date.now();
    const channel = await guild.channels.create({
      name: channelName(cfg, interaction.user.username, number), type: ChannelType.GuildText, parent: parent?.id,
      topic: "Ticket #" + String(number).padStart(3, "0") + " · " + interaction.user.tag + " (" + interaction.user.id + ") · " + type.label,
      permissionOverwrites: overwrites, reason: "Ticket abierto por " + interaction.user.tag
    });
    const closeRow = new ActionRowBuilder().addComponents(new ButtonBuilder()
      .setCustomId("molly_ticket_close:" + channel.id).setLabel("Cerrar ticket").setEmoji("🔒").setStyle(ButtonStyle.Danger));
    const mentions = validRoles.map(id => "<@&" + id + ">").join(" ");
    try {
      await channel.send({
        content: "<@" + interaction.user.id + ">" + (mentions ? " " + mentions : ""),
        embeds: [ticketEmbed(guild.id, cfg, key, interaction.user, description, number, openedAt)],
        components: [closeRow], allowedMentions: { users: [interaction.user.id], roles: validRoles }
      });
    } catch (e) { await channel.delete("No se pudo inicializar el ticket").catch(() => {}); throw e; }

    cfg.open[interaction.user.id] = channel.id;
    cfg.records[channel.id] = { userId: interaction.user.id, category: key, categoryLabel: type.label, description, number, openedAt, status: "open", roleIds: validRoles };
    save();
    await interaction.editReply("✅ Tu ticket está listo: " + channel);
    await log(guild, cfg, new EmbedBuilder().setColor(0x8ED6A8).setTitle("🎟️ Ticket abierto")
      .setDescription("Canal: " + channel + "\nUsuario: <@" + interaction.user.id + ">\nTipo: " + type.label)
      .addFields({ name: "Información", value: String(description).slice(0, 1024) }).setTimestamp(new Date(openedAt)));
  } catch (e) {
    console.error("[MOLLY] Error creando ticket:", e);
    await interaction.editReply("No pude crear tu ticket. Comprueba los permisos de Molly.").catch(() => {});
  } finally { opening.delete(lock); }
}
async function closeTicket(interaction, channelId) {
  const channel = interaction.channel;
  if (!interaction.guild || !channel || channel.id !== channelId) { await interaction.reply({ content: "Este botón no corresponde a un ticket.", ephemeral: true }); return; }
  const cfg = cfgFor(interaction.guild.id), record = cfg.records[channel.id];
  if (!record || record.status !== "open") { await interaction.reply({ content: "Este ticket ya está cerrado o no tiene un registro válido.", ephemeral: true }); return; }
  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  const allowed = record.userId === interaction.user.id || rolesOf(cfg).some(id => member?.roles.cache.has(id)) || interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);
  if (!allowed) { await interaction.reply({ content: "Solo quien abrió el ticket o el equipo autorizado puede cerrarlo.", ephemeral: true }); return; }
  await interaction.deferReply({ ephemeral: true });
  try {
    await channel.permissionOverwrites.edit(record.userId, { ViewChannel: false, SendMessages: false });
    record.status = "closed"; record.closedAt = Date.now(); record.closedBy = interaction.user.id;
    if (cfg.open[record.userId] === channel.id) delete cfg.open[record.userId];
    save();
    await channel.setName(("cerrado-" + channel.name).slice(0, 100), "Ticket cerrado").catch(() => {});
    await interaction.editReply("🔒 Ticket cerrado. El canal se conservará como registro.");
    if (interaction.message) await interaction.message.edit({ components: [] }).catch(() => {});
    await log(interaction.guild, cfg, new EmbedBuilder().setColor(0xE7A1A1).setTitle("🔒 Ticket cerrado")
      .setDescription("Canal: <#" + channel.id + ">\nAbierto por: <@" + record.userId + ">\nCerrado por: <@" + interaction.user.id + ">")
      .addFields({ name: "Tipo", value: String(record.categoryLabel || record.category || "—"), inline: true },
        { name: "Duración", value: Math.max(1, Math.round((record.closedAt - record.openedAt) / 60000)) + " min", inline: true })
      .setTimestamp(new Date(record.closedAt)));
  } catch (e) { console.error("[MOLLY] Error cerrando ticket:", e); await interaction.editReply("No pude cerrar el ticket. Revisa los permisos y vuelve a intentarlo.").catch(() => {}); }
}

const setupOptions = [
  { type: 7, name: "canal_panel", description: "Canal donde se publicará el panel", required: true, channel_types: [0] },
  { type: 7, name: "categoria", description: "Categoría donde se crearán los tickets", required: false, channel_types: [4] },
  { type: 7, name: "canal_logs", description: "Canal donde se registrarán aperturas y cierres", required: false, channel_types: [0] },
  ...[1,2,3,4,5].map(n => ({ type: 8, name: "rol_" + n, description: "Rol de atención " + n, required: false })),
  { type: 3, name: "formato_nombre", description: "Formato del nombre del canal", required: false, choices: NAME_FORMATS },
  { type: 3, name: "embed_panel", description: "Nombre o ID del embed guardado para el panel", required: false },
  { type: 3, name: "embed_ticket", description: "Nombre o ID del embed guardado dentro del ticket", required: false }
];
const typeFields = Object.entries(DEFAULT_TYPES).flatMap(([key, value]) => [
  { type: 3, name: key, description: "Nombre visible: " + value.label, required: false },
  { type: 3, name: "desc_" + key, description: "Descripción: " + value.label, required: false }
]);
export const ticketsSlashCommands = [{
  name: "tickets", description: "Configurar y personalizar el sistema de tickets", default_member_permissions: "32",
  options: [
    { type: 1, name: "setup", description: "Configurar y publicar el panel", options: setupOptions },
    { type: 1, name: "tipos", description: "Personalizar los tipos de solicitud", options: typeFields }
  ]
}];

async function setup(interaction) {
  const guild = interaction.guild, panel = interaction.options.getChannel("canal_panel", true);
  const category = interaction.options.getChannel("categoria"), logs = interaction.options.getChannel("canal_logs");
  const roles = [1,2,3,4,5].map(n => interaction.options.getRole("rol_" + n)).filter(Boolean);
  const format = interaction.options.getString("formato_nombre");
  const panelKey = interaction.options.getString("embed_panel"), ticketKey = interaction.options.getString("embed_ticket");
  if (!panel.isTextBased() || panel.guildId !== guild.id) { await interaction.editReply("Selecciona un canal de texto de este servidor."); return; }
  if (category && (category.type !== ChannelType.GuildCategory || category.guildId !== guild.id)) { await interaction.editReply("La categoría debe pertenecer a este servidor."); return; }
  if (logs && (!logs.isTextBased() || logs.guildId !== guild.id)) { await interaction.editReply("El canal de registros debe ser de este servidor."); return; }
  if (roles.some(r => r.guild.id !== guild.id || r.managed) || new Set(roles.map(r => r.id)).size !== roles.length) { await interaction.editReply("Comprueba que los roles sean válidos y no estén repetidos."); return; }
  const cfg = cfgFor(guild.id), bot = await guild.members.fetchMe();
  if (!panel.permissionsFor(bot)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) { await interaction.editReply("Necesito permisos para ver el canal, enviar mensajes e insertar enlaces."); return; }
  const savedPanel = panelKey ? template(guild.id, panelKey) : null, savedTicket = ticketKey ? template(guild.id, ticketKey) : null;
  if ((panelKey && !savedPanel) || (ticketKey && !savedTicket)) { await interaction.editReply("No encontré uno de los embeds guardados. Usa el nombre o ID exacto."); return; }
  cfg.categoryId = category?.id || null; cfg.logsChannelId = logs?.id || null;
  cfg.supportRoleIds = roles.map(r => r.id); cfg.supportRoleId = cfg.supportRoleIds[0] || null;
  if (format) cfg.nameFormat = format;
  cfg.panelEmbedKey = savedPanel?.id || null; cfg.ticketEmbedKey = savedTicket?.id || null; cfg.panelChannelId = panel.id;
  const msg = await panel.send({ embeds: [panelEmbed(guild.id, cfg)], components: [panelRow(cfg)] });
  cfg.panelMessageId = msg.id; save();
  await interaction.editReply("✅ Panel publicado en " + panel + ". Categoría: " + (category?.name || "ninguna") +
    " · Roles: " + (roles.length ? roles.map(r => r.toString()).join(", ") : "ninguno") +
    " · Nombre: " + (NAME_FORMATS.find(x => x.value === cfg.nameFormat)?.name || cfg.nameFormat) +
    " · Embed panel: " + (savedPanel?.name || "predeterminado") + " · Embed ticket: " + (savedTicket?.name || "predeterminado") + ".");
}
async function editTypes(interaction) {
  const cfg = cfgFor(interaction.guild.id); let changed = 0;
  for (const key of Object.keys(DEFAULT_TYPES)) {
    const label = interaction.options.getString(key), desc = interaction.options.getString("desc_" + key);
    if (label?.trim()) { cfg.types[key].label = label.trim().slice(0, 80); changed++; }
    if (desc?.trim()) { cfg.types[key].description = desc.trim().slice(0, 100); changed++; }
  }
  if (!changed) { await interaction.editReply("Indica al menos un nombre o descripción para modificar."); return; }
  save();
  await interaction.editReply("✅ Se actualizaron " + changed + " ajustes. Ejecuta de nuevo /tickets setup para publicar el panel actualizado.");
}

export async function handleTicketsInteraction(interaction) {
  if (interaction.isChatInputCommand() && interaction.commandName === "tickets") {
    if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({ content: "Necesitas el permiso Gestionar servidor.", ephemeral: true }); return true;
    }
    await interaction.deferReply({ ephemeral: true });
    try {
      if (interaction.options.getSubcommand() === "setup") await setup(interaction);
      else if (interaction.options.getSubcommand() === "tipos") await editTypes(interaction);
    } catch (e) { console.error("[MOLLY] Error configurando tickets:", e); await interaction.editReply("No pude actualizar los tickets. Revisa los permisos y vuelve a intentarlo.").catch(() => {}); }
    return true;
  }
  if (interaction.isStringSelectMenu() && interaction.customId === "molly_ticket_open") {
    if (!interaction.guild) { await interaction.reply({ content: "Este panel solo funciona en un servidor.", ephemeral: true }); return true; }
    const cfg = cfgFor(interaction.guild.id), key = interaction.values[0], item = cfg.types[key];
    if (!item || item.enabled === false) { await interaction.reply({ content: "Ese tipo de ticket no está disponible.", ephemeral: true }); return true; }
    const modal = new ModalBuilder().setCustomId("molly_ticket_description:" + key).setTitle(("Ticket: " + item.label).slice(0, 45))
      .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("description")
        .setLabel("Cuéntanos brevemente tu situación").setStyle(TextInputStyle.Paragraph)
        .setPlaceholder("Explica qué necesitas y añade los detalles importantes...").setMinLength(5).setMaxLength(1000).setRequired(true)));
    await interaction.showModal(modal); return true;
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith("molly_ticket_description:")) {
    if (!interaction.guild) { await interaction.reply({ content: "Este formulario solo funciona en un servidor.", ephemeral: true }); return true; }
    const key = interaction.customId.split(":")[1], description = interaction.fields.getTextInputValue("description").trim();
    if (description.length < 5) { await interaction.reply({ content: "Escribe un poco más sobre tu solicitud.", ephemeral: true }); return true; }
    await openTicket(interaction, key, description); return true;
  }
  if (interaction.isButton() && interaction.customId.startsWith("molly_ticket_close:")) {
    await closeTicket(interaction, interaction.customId.split(":")[1]); return true;
  }
  return false;
}
