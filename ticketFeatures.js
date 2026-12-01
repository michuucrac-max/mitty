import fs from "node:fs";
import path from "node:path";
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType,
  EmbedBuilder, PermissionFlagsBits, StringSelectMenuBuilder
} from "discord.js";

const DATA_PATH = path.resolve("./tickets-state.json");
const DEFAULT_DATA = { guilds: {} };
let data;
try { data = { ...DEFAULT_DATA, ...JSON.parse(fs.readFileSync(DATA_PATH, "utf8")) }; }
catch { data = structuredClone(DEFAULT_DATA); }
function save() {
  const temp = DATA_PATH + ".tmp";
  try { fs.writeFileSync(temp, JSON.stringify(data, null, 2)); fs.renameSync(temp, DATA_PATH); }
  catch (error) { console.error("[MOLLY] No se pudo guardar tickets-state.json:", error); }
}
function settings(guildId) { data.guilds[guildId] ||= { open: {} }; data.guilds[guildId].open ||= {}; return data.guilds[guildId]; }
function ticketPanelEmbed() {
  return new EmbedBuilder().setColor(0xE8A8D8).setTitle("🎟️ Centro de soporte")
    .setDescription("Selecciona una categoría en la lista para abrir un ticket privado. El equipo de soporte podrá ayudarte dentro del canal creado.")
    .setFooter({ text: "Molly • Sistema de tickets" });
}
function panelRow() {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId("molly_ticket_open").setPlaceholder("Selecciona el motivo del ticket")
    .addOptions(
      { label: "Soporte general", value: "soporte", description: "Necesito ayuda con algo", emoji: "💬" },
      { label: "Reportar un usuario", value: "reporte", description: "Informar sobre un problema", emoji: "🛡️" },
      { label: "Consulta", value: "consulta", description: "Tengo una pregunta", emoji: "❔" },
      { label: "Otro", value: "otro", description: "Otro tipo de solicitud", emoji: "📨" }
    ));
}
export const ticketsSlashCommands = [{
  name: "tickets", description: "Configurar y publicar el sistema de tickets", default_member_permissions: "32",
  options: [{
    type: 1, name: "setup", description: "Configurar y publicar el panel de tickets",
    options: [
      { type: 7, name: "canal_panel", description: "Canal donde se publicará el panel", required: true, channel_types: [0] },
      { type: 7, name: "categoria", description: "Categoría donde se crearán los tickets", required: false, channel_types: [4] },
      { type: 7, name: "canal_logs", description: "Canal donde se registrarán aperturas y cierres", required: false, channel_types: [0] },
      { type: 8, name: "rol_soporte", description: "Rol que podrá atender los tickets", required: false }
    ]
  }]
}];

async function openTicket(interaction, categoryKey) {
  const guild = interaction.guild;
  const cfg = settings(guild.id);
  const existingId = cfg.open[interaction.user.id];
  if (existingId) {
    const existing = await guild.channels.fetch(existingId).catch(() => null);
    if (existing) { await interaction.reply({ content: "Ya tienes un ticket abierto: " + existing, ephemeral: true }); return; }
    delete cfg.open[interaction.user.id];
  }
  const botMember = await guild.members.fetchMe();
  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks] },
    { id: botMember.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] }
  ];
  if (cfg.supportRoleId) overwrites.push({ id: cfg.supportRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
  const safeName = interaction.user.username.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").slice(0, 18) || "usuario";
  const channel = await guild.channels.create({
    name: "ticket-" + safeName,
    type: ChannelType.GuildText,
    parent: cfg.categoryId || undefined,
    topic: "Ticket de " + interaction.user.tag + " (" + interaction.user.id + ") · " + categoryKey,
    permissionOverwrites: overwrites,
    reason: "Ticket abierto por " + interaction.user.tag
  });
  cfg.open[interaction.user.id] = channel.id;
  const openedAt = Date.now();
  cfg.records ||= {};
  cfg.records[channel.id] = { userId: interaction.user.id, category: categoryKey, openedAt, status: "open" };
  save();
  const closeRow = new ActionRowBuilder().addComponents(new ButtonBuilder()
    .setCustomId("molly_ticket_close:" + channel.id).setLabel("Cerrar ticket").setEmoji("🔒").setStyle(ButtonStyle.Danger));
  const categoryNames = { soporte: "Soporte general", reporte: "Reporte de usuario", consulta: "Consulta", otro: "Otro" };
  await channel.send({
    content: "<@" + interaction.user.id + ">" + (cfg.supportRoleId ? " <@&" + cfg.supportRoleId + ">" : ""),
    embeds: [new EmbedBuilder().setColor(0xE8A8D8).setTitle("🎟️ " + (categoryNames[categoryKey] || "Ticket"))
      .setDescription("Cuéntanos qué necesitas. El equipo de soporte atenderá tu solicitud aquí.")
      .addFields({ name: "Abierto por", value: "<@" + interaction.user.id + ">", inline: true },
        { name: "Categoría", value: categoryNames[categoryKey] || categoryKey, inline: true })
      .setTimestamp(new Date(openedAt))],
    components: [closeRow],
    allowedMentions: { users: [interaction.user.id], roles: cfg.supportRoleId ? [cfg.supportRoleId] : [] }
  });
  await interaction.reply({ content: "✅ Tu ticket está listo: " + channel, ephemeral: true });
  const logs = cfg.logsChannelId ? await guild.channels.fetch(cfg.logsChannelId).catch(() => null) : null;
  if (logs?.isTextBased()) await logs.send({ embeds: [new EmbedBuilder().setColor(0x8ED6A8).setTitle("🎟️ Ticket abierto")
    .setDescription("Canal: " + channel + "\nUsuario: <@" + interaction.user.id + ">\nCategoría: " + (categoryNames[categoryKey] || categoryKey))
    .setTimestamp(new Date(openedAt))] }).catch(() => {});
}
async function closeTicket(interaction, channelId) {
  const channel = interaction.channel;
  if (!channel || channel.id !== channelId || !channel.name.startsWith("ticket-")) {
    await interaction.reply({ content: "Este botón no corresponde a un canal de ticket.", ephemeral: true }); return;
  }
  const cfg = settings(interaction.guild.id);
  const record = cfg.records?.[channel.id];
  if (!record) { await interaction.reply({ content: "No encontré el registro de este ticket.", ephemeral: true }); return; }
  const isOwner = record.userId === interaction.user.id;
  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  const isSupport = Boolean(cfg.supportRoleId && member?.roles?.cache?.has(cfg.supportRoleId));
  const isManager = interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);
  if (!isOwner && !isSupport && !isManager) {
    await interaction.reply({ content: "Solo quien abrió el ticket o el equipo de soporte puede cerrarlo.", ephemeral: true }); return;
  }
  await interaction.deferReply();
  await channel.permissionOverwrites.edit(record.userId, { ViewChannel: false, SendMessages: false }).catch(() => {});
  record.status = "closed"; record.closedAt = Date.now(); record.closedBy = interaction.user.id;
  if (cfg.open[record.userId] === channel.id) delete cfg.open[record.userId];
  save();
  await channel.setName(("cerrado-" + channel.name).slice(0, 100)).catch(() => {});
  await interaction.editReply("🔒 Ticket cerrado. El canal se conservará como registro.");
  const logs = cfg.logsChannelId ? await interaction.guild.channels.fetch(cfg.logsChannelId).catch(() => null) : null;
  if (logs?.isTextBased()) await logs.send({ embeds: [new EmbedBuilder().setColor(0xE7A1A1).setTitle("🔒 Ticket cerrado")
    .setDescription("Canal: <#" + channel.id + ">\nAbierto por: <@" + record.userId + ">\nCerrado por: <@" + interaction.user.id + ">")
    .addFields({ name: "Duración", value: Math.max(1, Math.round((record.closedAt - record.openedAt) / 60000)) + " min", inline: true })
    .setTimestamp(new Date(record.closedAt))] }).catch(() => {});
}
export async function handleTicketsInteraction(interaction) {
  if (interaction.isChatInputCommand() && interaction.commandName === "tickets") {
    if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({ content: "Necesitas el permiso Gestionar servidor.", ephemeral: true }); return true;
    }
    const panelChannel = interaction.options.getChannel("canal_panel", true);
    const category = interaction.options.getChannel("categoria");
    const logs = interaction.options.getChannel("canal_logs");
    const supportRole = interaction.options.getRole("rol_soporte");
    const cfg = settings(interaction.guild.id);
    cfg.categoryId = category?.id || null;
    cfg.logsChannelId = logs?.id || null;
    cfg.supportRoleId = supportRole?.id || null;
    const panelMessage = await panelChannel.send({ embeds: [ticketPanelEmbed()], components: [panelRow()] });
    cfg.panelChannelId = panelChannel.id; cfg.panelMessageId = panelMessage.id;
    save();
    await interaction.reply({ content: "✅ Panel de tickets publicado en " + panelChannel + ". Categoría: " + (category ? category.name : "ninguna") + " · Logs: " + (logs ? logs.toString() : "sin configurar") + " · Rol de soporte: " + (supportRole ? supportRole.toString() : "sin configurar") + ".", ephemeral: true });
    return true;
  }
  if (interaction.isStringSelectMenu() && interaction.customId === "molly_ticket_open") {
    if (!interaction.guild) { await interaction.reply({ content: "Este panel solo funciona en un servidor.", ephemeral: true }); return true; }
    await openTicket(interaction, interaction.values[0]); return true;
  }
  if (interaction.isButton() && interaction.customId.startsWith("molly_ticket_close:")) {
    await closeTicket(interaction, interaction.customId.split(":")[1]); return true;
  }
  return false;
}
