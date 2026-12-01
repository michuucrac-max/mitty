import fs from "node:fs";
import path from "node:path";
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType,
  EmbedBuilder, PermissionFlagsBits, StringSelectMenuBuilder
} from "discord.js";

const DATA_PATH = path.resolve("./tickets-state.json");
const DEFAULT_DATA = { guilds: {} };
let data;
try {
  const stored = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  data = { ...DEFAULT_DATA, ...stored, guilds: stored?.guilds && typeof stored.guilds === "object" ? stored.guilds : {} };
} catch {
  data = structuredClone(DEFAULT_DATA);
}
const openingTickets = new Set();

function save() {
  const temp = DATA_PATH + ".tmp";
  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(temp, DATA_PATH);
    return true;
  } catch (error) {
    try { if (fs.existsSync(temp)) fs.unlinkSync(temp); } catch {}
    console.error("[MOLLY] No se pudo guardar tickets-state.json:", error);
    return false;
  }
}

function settings(guildId) {
  data.guilds[guildId] ||= { open: {}, records: {} };
  const cfg = data.guilds[guildId];
  cfg.open ||= {};
  cfg.records ||= {};
  return cfg;
}

const CATEGORY_NAMES = {
  soporte: "Soporte general",
  reporte: "Reportar un usuario",
  consulta: "Consulta",
  otro: "Otro"
};

function ticketPanelEmbed() {
  return new EmbedBuilder()
    .setColor(0xE8A8D8)
    .setTitle("🎟️ Centro de soporte")
    .setDescription("Selecciona una categoría en la lista para abrir un ticket privado. El equipo de soporte podrá ayudarte dentro del canal creado.")
    .setFooter({ text: "Molly • Sistema de tickets" });
}

function panelRow() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("molly_ticket_open")
      .setPlaceholder("Selecciona el motivo del ticket")
      .addOptions(
        { label: "Soporte general", value: "soporte", description: "Necesito ayuda con algo", emoji: "💬" },
        { label: "Reportar un usuario", value: "reporte", description: "Informar sobre un problema", emoji: "🛡️" },
        { label: "Consulta", value: "consulta", description: "Tengo una pregunta", emoji: "❔" },
        { label: "Otro", value: "otro", description: "Otro tipo de solicitud", emoji: "📨" }
      )
  );
}

export const ticketsSlashCommands = [{
  name: "tickets",
  description: "Configurar y publicar el sistema de tickets",
  default_member_permissions: "32",
  options: [{
    type: 1,
    name: "setup",
    description: "Configurar y publicar el panel de tickets",
    options: [
      { type: 7, name: "canal_panel", description: "Canal donde se publicará el panel", required: true, channel_types: [0] },
      { type: 7, name: "categoria", description: "Categoría donde se crearán los tickets", required: false, channel_types: [4] },
      { type: 7, name: "canal_logs", description: "Canal donde se registrarán aperturas y cierres", required: false, channel_types: [0] },
      { type: 8, name: "rol_soporte", description: "Rol que podrá atender los tickets", required: false }
    ]
  }]
}];

async function sendTicketLog(guild, cfg, embed) {
  if (!cfg.logsChannelId) return;
  const logs = await guild.channels.fetch(cfg.logsChannelId).catch(() => null);
  if (logs?.isTextBased() && logs.guildId === guild.id) {
    await logs.send({ embeds: [embed] }).catch(error => {
      console.error("[MOLLY] No se pudo enviar el registro del ticket:", error);
    });
  }
}

async function openTicket(interaction, categoryKey) {
  const guild = interaction.guild;
  if (!guild || !CATEGORY_NAMES[categoryKey]) {
    await interaction.reply({ content: "La categoría seleccionada no es válida.", ephemeral: true });
    return;
  }

  const lockKey = guild.id + ":" + interaction.user.id;
  if (openingTickets.has(lockKey)) {
    await interaction.reply({ content: "Estoy preparando tu ticket. Espera un momento.", ephemeral: true });
    return;
  }
  openingTickets.add(lockKey);

  try {
    await interaction.deferReply({ ephemeral: true });
    const cfg = settings(guild.id);
    const existingId = cfg.open[interaction.user.id];
    if (existingId) {
      const existing = await guild.channels.fetch(existingId).catch(() => null);
      if (existing) {
        await interaction.editReply("Ya tienes un ticket abierto: " + existing);
        return;
      }
      delete cfg.open[interaction.user.id];
      save();
    }

    const botMember = await guild.members.fetchMe();
    if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
      await interaction.editReply("No tengo el permiso **Gestionar canales** para crear tickets. Pídele a un administrador que lo habilite.");
      return;
    }

    let parent = null;
    if (cfg.categoryId) {
      const candidate = await guild.channels.fetch(cfg.categoryId).catch(() => null);
      if (candidate?.type === ChannelType.GuildCategory) parent = candidate;
      else {
        cfg.categoryId = null;
        save();
      }
    }

    const overwrites = [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: interaction.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles,
          PermissionFlagsBits.EmbedLinks
        ]
      },
      {
        id: botMember.id,
        allow: [
          PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels
        ]
      }
    ];
    if (cfg.supportRoleId) {
      const supportRole = await guild.roles.fetch(cfg.supportRoleId).catch(() => null);
      if (supportRole) {
        overwrites.push({
          id: supportRole.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
        });
      } else {
        cfg.supportRoleId = null;
        save();
      }
    }

    const safeName = interaction.user.username.toLowerCase()
      .replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "")
      .slice(0, 18) || "usuario";
    const channel = await guild.channels.create({
      name: "ticket-" + safeName,
      type: ChannelType.GuildText,
      parent: parent?.id,
      topic: "Ticket de " + interaction.user.tag + " (" + interaction.user.id + ") · " + categoryKey,
      permissionOverwrites: overwrites,
      reason: "Ticket abierto por " + interaction.user.tag
    });

    const openedAt = Date.now();
    const closeRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("molly_ticket_close:" + channel.id)
        .setLabel("Cerrar ticket")
        .setEmoji("🔒")
        .setStyle(ButtonStyle.Danger)
    );

    try {
      await channel.send({
        content: "<@" + interaction.user.id + ">" + (cfg.supportRoleId ? " <@&" + cfg.supportRoleId + ">" : ""),
        embeds: [
          new EmbedBuilder()
            .setColor(0xE8A8D8)
            .setTitle("🎟️ " + CATEGORY_NAMES[categoryKey])
            .setDescription("Cuéntanos qué necesitas. El equipo de soporte atenderá tu solicitud aquí.")
            .addFields(
              { name: "Abierto por", value: "<@" + interaction.user.id + ">", inline: true },
              { name: "Categoría", value: CATEGORY_NAMES[categoryKey], inline: true }
            )
            .setTimestamp(new Date(openedAt))
        ],
        components: [closeRow],
        allowedMentions: {
          users: [interaction.user.id],
          roles: cfg.supportRoleId ? [cfg.supportRoleId] : []
        }
      });
    } catch (error) {
      await channel.delete("No se pudo inicializar el ticket").catch(() => {});
      throw error;
    }

    cfg.open[interaction.user.id] = channel.id;
    cfg.records[channel.id] = {
      userId: interaction.user.id,
      category: categoryKey,
      openedAt,
      status: "open"
    };
    save();

    await interaction.editReply("✅ Tu ticket está listo: " + channel);
    await sendTicketLog(
      guild,
      cfg,
      new EmbedBuilder()
        .setColor(0x8ED6A8)
        .setTitle("🎟️ Ticket abierto")
        .setDescription(
          "Canal: " + channel + "\nUsuario: <@" + interaction.user.id + ">\nCategoría: " + CATEGORY_NAMES[categoryKey]
        )
        .setTimestamp(new Date(openedAt))
    );
  } catch (error) {
    console.error("[MOLLY] Error creando ticket:", error);
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply("No pude crear tu ticket. Comprueba que Molly tenga permisos para ver el servidor, gestionar canales y enviar mensajes.").catch(() => {});
    } else {
      await interaction.reply({ content: "No pude crear tu ticket. Comprueba los permisos de Molly.", ephemeral: true }).catch(() => {});
    }
  } finally {
    openingTickets.delete(lockKey);
  }
}

async function closeTicket(interaction, channelId) {
  const channel = interaction.channel;
  if (!interaction.guild || !channel || channel.id !== channelId || !channel.name.startsWith("ticket-")) {
    await interaction.reply({ content: "Este botón no corresponde a un ticket abierto.", ephemeral: true });
    return;
  }

  const cfg = settings(interaction.guild.id);
  const record = cfg.records[channel.id];
  if (!record || record.status !== "open") {
    await interaction.reply({ content: "Este ticket ya está cerrado o no tiene un registro válido.", ephemeral: true });
    return;
  }

  const isOwner = record.userId === interaction.user.id;
  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  const isSupport = Boolean(cfg.supportRoleId && member?.roles?.cache?.has(cfg.supportRoleId));
  const isManager = interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);
  if (!isOwner && !isSupport && !isManager) {
    await interaction.reply({ content: "Solo quien abrió el ticket o el equipo de soporte puede cerrarlo.", ephemeral: true });
    return;
  }

  await interaction.deferReply({ ephemeral: true });
  try {
    await channel.permissionOverwrites.edit(record.userId, {
      ViewChannel: false,
      SendMessages: false
    });
    record.status = "closed";
    record.closedAt = Date.now();
    record.closedBy = interaction.user.id;
    if (cfg.open[record.userId] === channel.id) delete cfg.open[record.userId];
    save();

    const closedName = ("cerrado-" + channel.name.replace(/^ticket-/, "")).slice(0, 100);
    await channel.setName(closedName, "Ticket cerrado").catch(error => {
      console.error("[MOLLY] No se pudo renombrar el ticket cerrado:", error);
    });
    await interaction.editReply("🔒 Ticket cerrado. El canal se conservará como registro.");
    if (interaction.message) {
      await interaction.message.edit({ components: [] }).catch(() => {});
    }

    await sendTicketLog(
      interaction.guild,
      cfg,
      new EmbedBuilder()
        .setColor(0xE7A1A1)
        .setTitle("🔒 Ticket cerrado")
        .setDescription(
          "Canal: <#" + channel.id + ">\nAbierto por: <@" + record.userId + ">\nCerrado por: <@" + interaction.user.id + ">"
        )
        .addFields({
          name: "Duración",
          value: Math.max(1, Math.round((record.closedAt - record.openedAt) / 60000)) + " min",
          inline: true
        })
        .setTimestamp(new Date(record.closedAt))
    );
  } catch (error) {
    console.error("[MOLLY] Error cerrando ticket:", error);
    await interaction.editReply("No pude cerrar el ticket. Revisa los permisos de Molly y vuelve a intentarlo.").catch(() => {});
  }
}

export async function handleTicketsInteraction(interaction) {
  if (interaction.isChatInputCommand() && interaction.commandName === "tickets") {
    if (!interaction.guild || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({ content: "Necesitas el permiso **Gestionar servidor**.", ephemeral: true });
      return true;
    }

    await interaction.deferReply({ ephemeral: true });
    try {
      const panelChannel = interaction.options.getChannel("canal_panel", true);
      const category = interaction.options.getChannel("categoria");
      const logs = interaction.options.getChannel("canal_logs");
      const supportRole = interaction.options.getRole("rol_soporte");
      if (!panelChannel.isTextBased() || panelChannel.guildId !== interaction.guild.id) {
        await interaction.editReply("Selecciona un canal de texto de este servidor para publicar el panel.");
        return true;
      }
      if (category && (category.type !== ChannelType.GuildCategory || category.guildId !== interaction.guild.id)) {
        await interaction.editReply("La categoría debe pertenecer a este servidor.");
        return true;
      }
      if (logs && (!logs.isTextBased() || logs.guildId !== interaction.guild.id)) {
        await interaction.editReply("El canal de registros debe ser un canal de texto de este servidor.");
        return true;
      }
      if (supportRole && (supportRole.guild.id !== interaction.guild.id || supportRole.managed)) {
        await interaction.editReply("Selecciona un rol válido de este servidor.");
        return true;
      }

      const botMember = await interaction.guild.members.fetchMe();
      const panelPermissions = panelChannel.permissionsFor(botMember);
      if (!panelPermissions?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks
      ])) {
        await interaction.editReply("Necesito permisos para ver el canal, enviar mensajes e insertar enlaces en el canal del panel.");
        return true;
      }

      const panelMessage = await panelChannel.send({
        embeds: [ticketPanelEmbed()],
        components: [panelRow()]
      });
      const cfg = settings(interaction.guild.id);
      cfg.categoryId = category?.id || null;
      cfg.logsChannelId = logs?.id || null;
      cfg.supportRoleId = supportRole?.id || null;
      cfg.panelChannelId = panelChannel.id;
      cfg.panelMessageId = panelMessage.id;
      save();

      await interaction.editReply(
        "✅ Panel de tickets publicado en " + panelChannel +
        ". Categoría: " + (category ? category.name : "ninguna") +
        " · Logs: " + (logs ? logs.toString() : "sin configurar") +
        " · Rol de soporte: " + (supportRole ? supportRole.toString() : "sin configurar") + "."
      );
    } catch (error) {
      console.error("[MOLLY] Error configurando tickets:", error);
      await interaction.editReply("No pude publicar el panel de tickets. Revisa los permisos de Molly y vuelve a intentarlo.").catch(() => {});
    }
    return true;
  }

  if (interaction.isStringSelectMenu() && interaction.customId === "molly_ticket_open") {
    if (!interaction.guild) {
      await interaction.reply({ content: "Este panel solo funciona en un servidor.", ephemeral: true });
      return true;
    }
    await openTicket(interaction, interaction.values[0]);
    return true;
  }

  if (interaction.isButton() && interaction.customId.startsWith("molly_ticket_close:")) {
    await closeTicket(interaction, interaction.customId.split(":")[1]);
    return true;
  }

  return false;
}
