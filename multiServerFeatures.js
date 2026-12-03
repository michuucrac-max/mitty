// =============================================================
// 🐾 MOLLY • MULTI-SERVER COMMUNITY FEATURES
// Each guild has an independent configuration and independent data.
// This module contains anonymous messages, exact-match auto replies,
// the community museum, automatic roles, persistent roles and suggestions.
// =============================================================

import fs from "node:fs";
import path from "node:path";
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder, StringSelectMenuBuilder, ModalBuilder,
  TextInputBuilder, TextInputStyle, EmbedBuilder, SlashCommandBuilder,
  ChannelType, PermissionFlagsBits
} from "discord.js";
import { getStoredJson, setStoredJson, isDatabaseReady } from "./database.js";

// =============================================================
// 🔧 GLOBAL SETTINGS
// =============================================================

// These are the project maintainers who receive suggestions by DM.
const PROGRAMMER_IDS = ["1427297946151551148", "1508212371439751261"];

// All settings are stored by guild ID. No channel, role or message is shared
// between servers. The file is created automatically on first use.
const DATA_PATH = path.resolve("./multi-server-community.json");
const DEFAULT_GUILD_CONFIG = {
  anonymous: { enabled: false, channelId: null },
  autoReplies: [],
  museum: { enabled: false, sourceChannelId: null, outputChannelId: null, emoji: "⭐", posts: {} },
  roles: { autoRoleIds: [], persistentRoleIds: [] },
  persistentMembers: {}
};

function loadLocalStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : { guilds: {} };
  } catch {
    return { guilds: {} };
  }
}
// Load the PostgreSQL snapshot before registering handlers. The local JSON file
// remains a rollback copy and a development fallback.
const store = isDatabaseReady()
  ? (await getStoredJson("multi-server-community.json", null) ?? loadLocalStore())
  : loadLocalStore();
store.guilds ||= {};

// =============================================================
// 💾 DATABASE HELPERS
// =============================================================

// Atomic writes prevent a partial JSON file if the process stops mid-save.
async function saveStore() {
  // PostgreSQL is authoritative when connected. Preserve an atomic local mirror.
  if (isDatabaseReady()) await setStoredJson("multi-server-community.json", store);
  const temporaryPath = DATA_PATH + ".tmp";
  try {
    fs.writeFileSync(temporaryPath, JSON.stringify(store, null, 2), "utf8");
    fs.renameSync(temporaryPath, DATA_PATH);
  } catch (error) {
    try { if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath); } catch {}
    console.error("[MOLLY] No se pudo guardar multi-server-community.json:", error);
    throw error;
  }
}

// Get or create the settings belonging to one specific Discord server.
function guildConfig(guildId) {
  store.guilds ||= {};
  store.guilds[guildId] ||= structuredClone(DEFAULT_GUILD_CONFIG);
  const data = store.guilds[guildId];
  data.anonymous ||= { enabled: false, channelId: null };
  data.autoReplies ||= [];
  data.museum ||= { enabled: false, sourceChannelId: null, outputChannelId: null, emoji: "⭐", posts: {} };
  data.museum.posts ||= {};
  data.roles ||= { autoRoleIds: [], persistentRoleIds: [] };
  data.roles.autoRoleIds ||= [];
  data.roles.persistentRoleIds ||= [];
  data.persistentMembers ||= {};
  return data;
}

const isAdmin = interaction => Boolean(
  interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
  interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)
);
const makeEmbed = (title, description) => new EmbedBuilder()
  .setColor(0xE8A8D8).setTitle(title).setDescription(description)
  .setFooter({ text: "Molly • Comunidad multi-servidor" });
const clip = (value, max = 1800) => String(value || "").slice(0, max);

// =============================================================
// 🧭 INTERACTIVE CONFIGURATION PANEL
// Administrators configure each module from this ephemeral panel.
// =============================================================

function panelPayload(guildId, page = "anonymous") {
  const data = guildConfig(guildId);
  const pageOptions = [
    { label: "Mensajes anónimos", value: "anonymous", emoji: "🕊️" },
    { label: "Respuestas automáticas", value: "autoreply", emoji: "💬" },
    { label: "Museo comunitario", value: "museum", emoji: "🏛️" },
    { label: "Autoroles y permroles", value: "roles", emoji: "🎭" },
    { label: "Sugerencias a programadores", value: "suggestions", emoji: "💡" }
  ];
  const selector = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId("molly_tools_page")
      .setPlaceholder("Elegí el módulo que querés configurar")
      .addOptions(pageOptions.map(option => ({ ...option, default: option.value === page })))
  );
  const rows = [selector];
  let description = "";

  if (page === "anonymous") {
    description = "**Mensajes anónimos**\nCanal: " + (data.anonymous.channelId ? "<#" + data.anonymous.channelId + ">" : "Sin configurar") +
      "\nEstado: **" + (data.anonymous.enabled ? "Activado" : "Desactivado") + "**\n\nLos miembros podrán usar /anonimo para publicar sin mostrar su identidad.";
    rows.push(new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder().setCustomId("molly_tools_anonymous_channel")
        .setPlaceholder("Elegí el canal de mensajes anónimos").setChannelTypes(ChannelType.GuildText)
    ));
    rows.push(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("molly_tools_toggle:anonymous")
        .setLabel(data.anonymous.enabled ? "Desactivar mensajes anónimos" : "Activar mensajes anónimos")
        .setEmoji(data.anonymous.enabled ? "🔕" : "🕊️")
        .setStyle(data.anonymous.enabled ? ButtonStyle.Danger : ButtonStyle.Success)
    ));
  } else if (page === "autoreply") {
    description = "**Respuestas automáticas exactas**\nReglas configuradas: **" + data.autoReplies.length + "**\n\nUna regla solo responde si el mensaje completo coincide con el disparador. No responde si la palabra aparece dentro de otra frase.\n\nEjemplo: `Que` → `so` ✓ · `Que pasa con los leopardos` → sin respuesta · `Queremos` → sin respuesta.";
    rows.push(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("molly_tools_autoreply_add").setLabel("Añadir regla").setEmoji("➕").setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId("molly_tools_autoreply_list").setLabel("Ver reglas").setEmoji("📋").setStyle(ButtonStyle.Secondary)
    ));
    if (data.autoReplies.length) {
      rows.push(new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder().setCustomId("molly_tools_autoreply_remove")
          .setPlaceholder("Seleccioná una regla para eliminar")
          .addOptions(data.autoReplies.slice(0, 25).map((rule, index) => ({
            label: clip(rule.trigger, 90), value: String(index),
            description: "Respuesta: " + clip(rule.response, 80)
          })))
      ));
    }
  } else if (page === "museum") {
    const museum = data.museum;
    description = "**Museo comunitario**\nCanal observado: " + (museum.sourceChannelId ? "<#" + museum.sourceChannelId + ">" : "Sin configurar") +
      "\nCanal de exposición: " + (museum.outputChannelId ? "<#" + museum.outputChannelId + ">" : "Sin configurar") +
      "\nReacción: " + museum.emoji + "\nEstado: **" + (museum.enabled ? "Activado" : "Desactivado") +
      "**\n\nCuando una publicación recibe la reacción elegida, Molly crea una ficha en el museo y actualiza el contador de estrellas.";
    rows.push(new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder().setCustomId("molly_tools_museum_source")
        .setPlaceholder("1 · Canal donde se publican los mensajes").setChannelTypes(ChannelType.GuildText)
    ));
    rows.push(new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder().setCustomId("molly_tools_museum_output")
        .setPlaceholder("2 · Canal donde se expondrán").setChannelTypes(ChannelType.GuildText)
    ));
    rows.push(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("molly_tools_museum_emoji").setLabel("Cambiar emoji").setEmoji("⭐").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("molly_tools_toggle:museum")
        .setLabel(museum.enabled ? "Desactivar museo" : "Activar museo")
        .setStyle(museum.enabled ? ButtonStyle.Danger : ButtonStyle.Success)
    ));
  } else if (page === "roles") {
    description = "**Autoroles y permroles**\nAutoroles: " + data.roles.autoRoleIds.length +
      "\nPermroles: " + data.roles.persistentRoleIds.length +
      "\n\nAutoroles se entregan cada vez que alguien entra. Permroles se guardan cuando alguien sale y se restauran al volver a entrar.";
    rows.push(new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder().setCustomId("molly_tools_roles_auto")
        .setPlaceholder("Elegí hasta 5 autoroles").setMinValues(0).setMaxValues(5)
    ));
    rows.push(new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder().setCustomId("molly_tools_roles_persistent")
        .setPlaceholder("Elegí hasta 5 permroles").setMinValues(0).setMaxValues(5)
    ));
  } else {
    description = "**Sugerencias para el equipo de Molly**\nLas sugerencias enviadas con /sugerencia se entregan por mensaje privado a los programadores configurados.\n\nNo se publica la sugerencia en el servidor automáticamente.";
  }

  return { embeds: [makeEmbed("🐾 Molly • Configuración de comunidad", description)], components: rows };
}

function editTextModal(customId, title, fields) {
  const modal = new ModalBuilder().setCustomId(customId).setTitle(title);
  for (const field of fields) {
    const input = new TextInputBuilder().setCustomId(field.id).setLabel(field.label)
      .setStyle(field.paragraph ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(field.required !== false).setMaxLength(field.max || 1800);
    if (field.value) input.setValue(clip(field.value, field.max || 1800));
    modal.addComponents(new ActionRowBuilder().addComponents(input));
  }
  return modal;
}

// =============================================================
// 🧾 SLASH COMMANDS
// The setup command is for administrators; anonymous posts and
// suggestions are available to regular members in their server.
// =============================================================

export const multiServerSlashCommands = [
  new SlashCommandBuilder().setName("community-setup")
    .setDescription("Configurar mensajes anónimos, respuestas, museo y roles")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("anonimo")
    .setDescription("Enviar un mensaje anónimo al canal configurado")
    .addStringOption(option => option.setName("mensaje").setDescription("Texto que querés publicar anónimamente").setMaxLength(1800).setRequired(true)),
  new SlashCommandBuilder().setName("sugerencia")
    .setDescription("Enviar una sugerencia al equipo de Molly")
    .addStringOption(option => option.setName("idea").setDescription("Tu sugerencia para Molly").setMaxLength(1800).setRequired(true))
].map(command => command.toJSON());

// =============================================================
// 🕊️ ANONYMOUS MESSAGES
// The sender is not included in the public message and is not saved.
// =============================================================

const anonymousCooldowns = new Map();
async function publishAnonymous(interaction) {
  const cooldownKey = interaction.guild.id + ":" + interaction.user.id;
  const lastSent = anonymousCooldowns.get(cooldownKey) || 0;
  if (Date.now() - lastSent < 30_000) {
    await interaction.reply({ content: "Esperá 30 segundos antes de enviar otro mensaje anónimo.", ephemeral: true });
    return;
  }
  const data = guildConfig(interaction.guild.id);
  if (!data.anonymous.enabled || !data.anonymous.channelId) {
    await interaction.reply({ content: "Los mensajes anónimos todavía no están configurados en este servidor.", ephemeral: true });
    return;
  }
  const channel = await interaction.guild.channels.fetch(data.anonymous.channelId).catch(() => null);
  if (!channel?.isTextBased()) {
    await interaction.reply({ content: "El canal de mensajes anónimos ya no existe. Avisale a un administrador.", ephemeral: true });
    return;
  }
  const body = clip(interaction.options.getString("mensaje", true).trim(), 1800);
  if (!body) {
    await interaction.reply({ content: "Escribí un mensaje antes de enviarlo.", ephemeral: true });
    return;
  }
  await channel.send({
    embeds: [makeEmbed("🕊️ Mensaje anónimo", body)],
    allowedMentions: { parse: [] }
  });
  anonymousCooldowns.set(cooldownKey, Date.now());
  await interaction.reply({ content: "✅ Tu mensaje anónimo fue publicado.", ephemeral: true });
}

// =============================================================
// 💡 SUGGESTIONS TO THE PROGRAMMERS
// Suggestions are sent privately to the configured maintainer IDs.
// The sender is identified to maintainers so they can ask follow-up questions.
// =============================================================

const suggestionCooldowns = new Map();
async function sendSuggestion(interaction) {
  const key = interaction.guild.id + ":" + interaction.user.id;
  const lastSent = suggestionCooldowns.get(key) || 0;
  if (Date.now() - lastSent < 5 * 60_000) {
    await interaction.reply({ content: "Podés enviar otra sugerencia dentro de unos minutos. ¡Gracias por la paciencia!", ephemeral: true });
    return;
  }
  const idea = clip(interaction.options.getString("idea", true).trim(), 1800);
  if (!idea) {
    await interaction.reply({ content: "Escribí tu idea antes de enviarla.", ephemeral: true });
    return;
  }
  const embed = makeEmbed("💡 Nueva sugerencia para Molly", idea)
    .addFields(
      { name: "Servidor", value: clip(interaction.guild.name, 100), inline: true },
      { name: "Propuesta por", value: interaction.user.tag + " (" + interaction.user.id + ")", inline: false }
    )
    .setTimestamp();
  let delivered = 0;
  for (const programmerId of PROGRAMMER_IDS) {
    const programmer = await interaction.client.users.fetch(programmerId).catch(() => null);
    if (programmer && await programmer.send({ embeds: [embed] }).then(() => true).catch(() => false)) delivered++;
  }
  if (!delivered) {
    await interaction.reply({ content: "No pude entregar la sugerencia al equipo en este momento. Intentá nuevamente más tarde.", ephemeral: true });
    return;
  }
  suggestionCooldowns.set(key, Date.now());
  await interaction.reply({ content: "✅ Tu sugerencia fue enviada al equipo de Molly. ¡Gracias por ayudar a mejorar el bot!", ephemeral: true });
}

// =============================================================
// 💬 EXACT-MATCH AUTO REPLIES
// Normalize case and outer whitespace, then compare the entire message.
// This deliberately does not match substrings or words inside sentences.
// =============================================================

function normalizeTrigger(value) {
  return String(value || "").normalize("NFKC").trim().toLocaleLowerCase("es");
}

export async function handleMultiServerMessage(message) {
  if (!message.guild || message.author.bot || !message.content?.trim()) return false;
  const data = guildConfig(message.guild.id);
  const normalizedMessage = normalizeTrigger(message.content);
  const rule = data.autoReplies.find(item => normalizeTrigger(item.trigger) === normalizedMessage);
  if (!rule) return false;
  await message.reply({
    content: clip(rule.response, 1800),
    allowedMentions: { parse: [] }
  }).catch(error => console.error("[MOLLY] No se pudo enviar una respuesta automática:", error.message));
  // Continue the normal message pipeline so XP, AFK and other modules still run.
  return false;
}

// =============================================================
// 🏛️ COMMUNITY MUSEUM
// Track one selected reaction per source post and update one summary
// message in the museum channel instead of creating duplicate entries.
// =============================================================

function reactionMatches(reaction, configuredEmoji) {
  const wanted = String(configuredEmoji || "⭐").trim();
  const actual = reaction.emoji.toString();
  if (actual === wanted) return true;
  if (reaction.emoji.name === wanted) return true;
  const custom = wanted.match(/^<a?:[^:]+:(\d+)>$/);
  return Boolean(custom && reaction.emoji.id === custom[1]);
}

async function updateMuseumPost(reaction) {
  const message = reaction.message;
  const guild = message.guild;
  if (!guild || message.author?.bot) return;
  const data = guildConfig(guild.id);
  const museum = data.museum;
  if (!museum.enabled || !museum.sourceChannelId || !museum.outputChannelId) return;
  if (message.channelId !== museum.sourceChannelId || !reactionMatches(reaction, museum.emoji)) return;

  const count = reaction.count || 0;
  const existing = museum.posts[message.id];
  const output = await guild.channels.fetch(museum.outputChannelId).catch(() => null);
  if (!output?.isTextBased()) return;

  // Remove the museum card if the selected reaction count returns to zero.
  if (count < 1) {
    if (existing?.messageId) await output.messages.delete(existing.messageId).catch(() => {});
    delete museum.posts[message.id];
    await saveStore();
    return;
  }

  const author = message.author;
  const description = clip(message.content || "[Publicación sin texto]", 3000);
  const card = new EmbedBuilder().setColor(0xE8A8D8).setTitle("🏛️ Museo comunitario")
    .setDescription(description)
    .addFields(
      { name: "Publicado por", value: clip(author?.tag || "Usuario", 100), inline: true },
      { name: "Reconocimientos", value: museum.emoji + " **" + count + "**", inline: true },
      { name: "Publicación original", value: "[Ver mensaje](" + message.url + ")" }
    )
    .setFooter({ text: guild.name + " • Museo de la comunidad" });

  let museumMessage = existing?.messageId ? await output.messages.fetch(existing.messageId).catch(() => null) : null;
  if (museumMessage) {
    await museumMessage.edit({ embeds: [card], allowedMentions: { parse: [] } }).catch(() => {});
  } else {
    museumMessage = await output.send({ embeds: [card], allowedMentions: { parse: [] } }).catch(() => null);
    if (museumMessage) museum.posts[message.id] = { messageId: museumMessage.id, channelId: output.id };
  }
  await saveStore();
}

export async function handleMuseumReactionAdd(reaction, user) {
  if (user?.bot) return;
  if (reaction.partial) reaction = await reaction.fetch().catch(() => null);
  if (!reaction?.message) return;
  if (reaction.message.partial) await reaction.message.fetch().catch(() => null);
  if (!reaction.message?.guild) return;
  await updateMuseumPost(reaction);
}
export async function handleMuseumReactionRemove(reaction, user) {
  if (user?.bot) return;
  if (reaction.partial) reaction = await reaction.fetch().catch(() => null);
  if (!reaction?.message) return;
  if (reaction.message.partial) await reaction.message.fetch().catch(() => null);
  if (!reaction.message?.guild) return;
  await updateMuseumPost(reaction);
}

// =============================================================
// 🎭 AUTOMATIC AND PERSISTENT ROLES
// Auto roles are assigned on every join. Persistent roles are stored
// before a member leaves and restored when that member rejoins.
// =============================================================

async function addConfiguredRoles(member, roleIds, reason) {
  const botMember = member.guild.members.me;
  if (!botMember?.permissions.has(PermissionFlagsBits.ManageRoles)) return;
  for (const roleId of [...new Set(roleIds || [])]) {
    const role = await member.guild.roles.fetch(roleId).catch(() => null);
    if (!role || role.managed || role.id === member.guild.id || role.position >= botMember.roles.highest.position) continue;
    if (!member.roles.cache.has(role.id)) await member.roles.add(role, reason).catch(error =>
      console.warn("[MOLLY] No se pudo asignar el rol " + role.id + " en " + member.guild.id + ":", error.message)
    );
  }
}

export async function handleMultiServerMemberAdd(member) {
  const data = guildConfig(member.guild.id);
  const savedRoles = data.persistentMembers[member.id] || [];
  await addConfiguredRoles(member, [...data.roles.autoRoleIds, ...savedRoles], "Autoroles y permroles de Molly");
  // Keep the persistent role record after a rejoin, so another departure is safe.
  if (savedRoles.length) await saveStore();
}

export async function handleMultiServerMemberRemove(member) {
  const data = guildConfig(member.guild.id);
  const persistentSet = new Set(data.roles.persistentRoleIds);
  const rolesToRestore = member.roles.cache.filter(role => persistentSet.has(role.id)).map(role => role.id);
  if (rolesToRestore.length) data.persistentMembers[member.id] = rolesToRestore;
  else if (!data.persistentMembers[member.id]) data.persistentMembers[member.id] = [];
  await saveStore();
}

// =============================================================
// 🧩 INTERACTION ROUTER
// Every configuration action checks Manage Server permission and
// always reads/writes settings using the interaction's guild ID.
// =============================================================

export async function handleMultiServerInteraction(interaction) {
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === "community-setup") {
      if (!interaction.guild || !isAdmin(interaction)) {
        await interaction.reply({ content: "Necesitás el permiso Gestionar servidor para configurar estos módulos.", ephemeral: true });
        return true;
      }
      await interaction.reply({ ...panelPayload(interaction.guild.id), ephemeral: true });
      return true;
    }
    if (interaction.commandName === "anonimo") {
      if (!interaction.guild) {
        await interaction.reply({ content: "Este comando solo funciona dentro de un servidor.", ephemeral: true });
        return true;
      }
      await publishAnonymous(interaction);
      return true;
    }
    if (interaction.commandName === "sugerencia") {
      if (!interaction.guild) {
        await interaction.reply({ content: "Este comando solo funciona dentro de un servidor.", ephemeral: true });
        return true;
      }
      await sendSuggestion(interaction);
      return true;
    }
  }

  // Main dashboard shortcut: open this module's own interactive sub-panel.
  if (interaction.isButton() && interaction.customId === "molly_dash_open_community_tools") {
    if (!interaction.guild || !isAdmin(interaction)) {
      await interaction.reply({ content: "Necesitás Gestionar servidor para abrir esta configuración.", ephemeral: true });
      return true;
    }
    await interaction.reply({ ...panelPayload(interaction.guild.id), ephemeral: true });
    return true;
  }

  if (!interaction.isButton() && !interaction.isStringSelectMenu() &&
      !interaction.isChannelSelectMenu() && !interaction.isRoleSelectMenu() &&
      !interaction.isModalSubmit()) return false;
  if (!interaction.customId.startsWith("molly_tools_")) return false;

  if (!interaction.guild || !isAdmin(interaction)) {
    await interaction.reply({ content: "Necesitás Gestionar servidor para modificar esta configuración.", ephemeral: true });
    return true;
  }
  const data = guildConfig(interaction.guild.id);

  if (interaction.isStringSelectMenu() && interaction.customId === "molly_tools_page") {
    await interaction.update(panelPayload(interaction.guild.id, interaction.values[0]));
    return true;
  }

  if (interaction.isChannelSelectMenu()) {
    const channelId = interaction.values[0];
    if (interaction.customId === "molly_tools_anonymous_channel") data.anonymous.channelId = channelId;
    else if (interaction.customId === "molly_tools_museum_source") data.museum.sourceChannelId = channelId;
    else if (interaction.customId === "molly_tools_museum_output") data.museum.outputChannelId = channelId;
    else return false;
    await saveStore();
    const page = interaction.customId.includes("museum") ? "museum" : "anonymous";
    await interaction.update(panelPayload(interaction.guild.id, page));
    return true;
  }

  if (interaction.isRoleSelectMenu()) {
    const roleIds = interaction.values;
    if (interaction.customId === "molly_tools_roles_auto") data.roles.autoRoleIds = roleIds;
    else if (interaction.customId === "molly_tools_roles_persistent") data.roles.persistentRoleIds = roleIds;
    else return false;
    await saveStore();
    await interaction.update(panelPayload(interaction.guild.id, "roles"));
    return true;
  }

  if (interaction.isButton() && interaction.customId.startsWith("molly_tools_toggle:")) {
    const feature = interaction.customId.split(":")[1];
    if (feature === "anonymous") data.anonymous.enabled = !data.anonymous.enabled;
    else if (feature === "museum") {
      if (!data.museum.sourceChannelId || !data.museum.outputChannelId) {
        await interaction.reply({ content: "Configurá primero el canal observado y el canal del museo.", ephemeral: true });
        return true;
      }
      data.museum.enabled = !data.museum.enabled;
    } else return false;
    await saveStore();
    await interaction.update(panelPayload(interaction.guild.id, feature));
    return true;
  }

  if (interaction.isButton() && interaction.customId === "molly_tools_autoreply_add") {
    await interaction.showModal(editTextModal("molly_tools_autoreply_modal", "Nueva respuesta automática", [
      { id: "trigger", label: "Mensaje exacto que activa la regla", max: 100 },
      { id: "response", label: "Respuesta de Molly", paragraph: true, max: 1800 }
    ]));
    return true;
  }

  if (interaction.isModalSubmit() && interaction.customId === "molly_tools_autoreply_modal") {
    const trigger = clip(interaction.fields.getTextInputValue("trigger").trim(), 100);
    const response = clip(interaction.fields.getTextInputValue("response").trim(), 1800);
    const normalized = normalizeTrigger(trigger);
    if (!normalized || !response || data.autoReplies.some(rule => normalizeTrigger(rule.trigger) === normalized)) {
      await interaction.reply({ content: "El disparador está vacío, la respuesta está vacía o esa regla ya existe.", ephemeral: true });
      return true;
    }
    data.autoReplies.push({ trigger, response, createdAt: Date.now() });
    await saveStore();
    await interaction.reply({ content: "✅ Regla añadida. Molly solo responderá cuando el mensaje completo sea **" + trigger + "**.", ephemeral: true });
    return true;
  }

  if (interaction.isButton() && interaction.customId === "molly_tools_autoreply_list") {
    const list = data.autoReplies.map((rule, index) => (index + 1) + ". **" + clip(rule.trigger, 100) + "** → " + clip(rule.response, 180)).join("\n");
    await interaction.reply({ content: list || "Todavía no hay reglas configuradas.", ephemeral: true });
    return true;
  }

  if (interaction.isStringSelectMenu() && interaction.customId === "molly_tools_autoreply_remove") {
    const index = Number(interaction.values[0]);
    if (!Number.isInteger(index) || !data.autoReplies[index]) {
      await interaction.reply({ content: "Esa regla ya no existe.", ephemeral: true });
      return true;
    }
    const [removed] = data.autoReplies.splice(index, 1);
    await saveStore();
    await interaction.update({ ...panelPayload(interaction.guild.id, "autoreply"), content: "🗑️ Regla eliminada: " + removed.trigger });
    return true;
  }

  if (interaction.isButton() && interaction.customId === "molly_tools_museum_emoji") {
    await interaction.showModal(editTextModal("molly_tools_museum_emoji_modal", "Emoji de reconocimiento", [
      { id: "emoji", label: "Emoji (por ejemplo ⭐ o <:estrella:123>)", max: 100, value: data.museum.emoji }
    ]));
    return true;
  }

  if (interaction.isModalSubmit() && interaction.customId === "molly_tools_museum_emoji_modal") {
    const emoji = interaction.fields.getTextInputValue("emoji").trim();
    if (!emoji || emoji.length > 100) {
      await interaction.reply({ content: "Ingresá un emoji válido.", ephemeral: true });
      return true;
    }
    data.museum.emoji = emoji;
    await saveStore();
    await interaction.reply({ content: "⭐ Emoji del museo actualizado a " + emoji + ".", ephemeral: true });
    return true;
  }

  return false;
}
