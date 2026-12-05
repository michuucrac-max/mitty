import fs from "node:fs";
import path from "node:path";
import { getStoredJson, setStoredJson, isDatabaseReady } from "./database.js";
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle, SlashCommandBuilder
} from "discord.js";

const SOCIAL_PATH = path.resolve("./social-profiles.json");
const UPDATES_PATH = path.resolve("./updates-state.json");
const PACKAGE_PATH = path.resolve("./package.json");
const RELEASE_NOTES_PATH = path.resolve("./release-notes.json");

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch { return structuredClone(fallback); }
}
async function loadStoredJson(key, file, fallback) {
  let value = null;
  if (isDatabaseReady()) value = await getStoredJson(key, null);
  if (value === null) value = readJson(file, fallback);
  return value && typeof value === "object" ? value : structuredClone(fallback);
}
const storageKeys = new Map([
  [SOCIAL_PATH, "social-profiles.json"],
  [UPDATES_PATH, "updates-state.json"]
]);
const pendingWrites = new Map();
function writeJson(file, data) {
  const temp = file + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(temp, file);
  const key = storageKeys.get(file);
  if (!key || !isDatabaseReady()) return;
  const snapshot = structuredClone(data);
  const previous = pendingWrites.get(key) || Promise.resolve();
  const next = previous.catch(() => {}).then(() => setStoredJson(key, snapshot));
  pendingWrites.set(key, next);
  next.catch(error => console.error("[MOLLY][SOCIAL] No se pudo guardar " + key + " en PostgreSQL:", error.message));
}
export async function flushSocialStorage() {
  await Promise.all([...pendingWrites.values()]);
}

// Recarga el documento compartido antes de leer seguidores/seguidos.
// Evita servir una copia antigua cuando PostgreSQL ya contiene cambios recientes.
export async function refreshSocialStorage() {
  await flushSocialStorage();
  if (!isDatabaseReady()) return false;
  const stored = await getStoredJson("social-profiles.json", null);
  if (!stored || typeof stored !== "object" || !stored.users || typeof stored.users !== "object") return false;
  social = stored;
  social.users ||= {};
  social.followActivity = Array.isArray(social.followActivity) ? social.followActivity.slice(-100) : [];
  return true;
}
let social = await loadStoredJson("social-profiles.json", SOCIAL_PATH, { users: {} });
let updates = await loadStoredJson("updates-state.json", UPDATES_PATH, { lastNotifiedVersion: null, subscribers: [] });
social.users ||= {};
social.followActivity = Array.isArray(social.followActivity) ? social.followActivity.slice(-100) : [];
updates.subscribers ||= [];

function ensureSocial(userId) {
  social.users[userId] ||= { bio: "", status: "Disponible", color: "E8A8D8", backgroundColor: "120D1B", avatarUrl: "", bannerUrl: "", backgroundUrl: "", followers: [], following: [] };
  const p = social.users[userId];
  p.identity ||= {};
  p.identity.username = String(p.identity.username || "").slice(0, 80);
  p.identity.globalName = String(p.identity.globalName || p.identity.username || "").slice(0, 80);
  p.identity.avatarUrl = String(p.identity.avatarUrl || "").slice(0, 500);
  p.nameplate = p.nameplate && typeof p.nameplate === "object" ? p.nameplate : {};
  p.nameplate.text = String(p.nameplate.text || "").slice(0, 32);
  p.nameplate.color = /^[0-9a-f]{6}$/i.test(p.nameplate.color || "") ? p.nameplate.color.toUpperCase() : "E8A8D8";
  p.nameplate.particle = ["none","sparkles","hearts","stars","bubbles"].includes(p.nameplate.particle) ? p.nameplate.particle : "sparkles";
  p.nameplate.enabled = p.nameplate.enabled !== false;
  p.bio = String(p.bio || "").slice(0, 190);
  p.status = String(p.status || "Disponible").slice(0, 60);
  p.color = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color.slice(1) : (/^[0-9a-f]{6}$/i.test(p.color) ? p.color : "E8A8D8");
  p.backgroundColor = String(p.backgroundColor || "120D1B").replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(p.backgroundColor)) p.backgroundColor = "120D1B";
  p.backgroundUrl = String(p.backgroundUrl || "").trim();
  p.followers = Array.isArray(p.followers) ? p.followers : [];
  p.following = Array.isArray(p.following) ? p.following : [];
  p.updates = Array.isArray(p.updates) ? p.updates.slice(-20) : [];
  return p;
}
export function updateSocialIdentity(userId, identity = {}) {
  if (!/^\d{17,20}$/.test(String(userId || ""))) return false;
  const p = ensureSocial(String(userId));
  p.identity = {
    username: String(identity.username || p.identity.username || "").slice(0, 80),
    globalName: String(identity.globalName || identity.username || p.identity.globalName || "").slice(0, 80),
    avatarUrl: String(identity.avatarUrl || p.identity.avatarUrl || "").slice(0, 500)
  };
  writeJson(SOCIAL_PATH, social);
  return true;
}
export function getSocialIdentity(userId) {
  const p = ensureSocial(String(userId));
  return { ...(p.identity || {}) };
}
export function getSocialProfile(userId) {
  const p = ensureSocial(userId);
  return { bio: p.bio, status: p.status, color: p.color, backgroundColor: p.backgroundColor, backgroundTransparent: Boolean(p.backgroundTransparent), backgroundUrl: p.backgroundUrl, avatarUrl: p.avatarUrl, bannerUrl: p.bannerUrl, theme: p.theme || "rose", layout: p.layout || "classic",
    followers: p.followers.length, following: p.following.length, nameplate: { ...p.nameplate } };
}
export function updateSocialProfile(userId, fields = {}) {
  if (!/^\d{17,20}$/.test(String(userId || ""))) throw new Error("Perfil no válido.");
  const p = ensureSocial(userId);
  const bio = String(fields.bio ?? p.bio).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 190);
  const status = String(fields.status ?? p.status).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 60) || "Disponible";
  const color = String(fields.color ?? p.color).trim().replace(/^#/, "");
  const avatarUrl = String(fields.avatarUrl ?? p.avatarUrl ?? "").trim();
  const bannerUrl = String(fields.bannerUrl ?? p.bannerUrl ?? "").trim();
  const backgroundUrl = String(fields.backgroundUrl ?? p.backgroundUrl ?? "").trim();
  const backgroundColor = String(fields.backgroundColor ?? p.backgroundColor ?? "120D1B").trim().replace(/^#/, "");
  const nameplateText = String(fields.nameplateText ?? p.nameplate.text).replace(/[\\u0000-\\u001f\\u007f]/g, "").trim().slice(0, 32);
  const nameplateColor = String(fields.nameplateColor ?? p.nameplate.color).trim().replace(/^#/, "");
  const nameplateParticle = ["none","sparkles","hearts","stars","bubbles"].includes(String(fields.nameplateParticle ?? p.nameplate.particle)) ? String(fields.nameplateParticle ?? p.nameplate.particle) : "sparkles";
  const nameplateEnabled = fields.nameplateEnabled === undefined ? p.nameplate.enabled : Boolean(fields.nameplateEnabled);
  const theme = ["rose","lavender","midnight","mint"].includes(String(fields.theme ?? p.theme ?? "rose")) ? String(fields.theme ?? p.theme ?? "rose") : "rose";
  const layout = ["classic","centered","compact"].includes(String(fields.layout ?? p.layout ?? "classic")) ? String(fields.layout ?? p.layout ?? "classic") : "classic";
  if (!/^[0-9a-f]{6}$/i.test(color) || !/^[0-9a-f]{6}$/i.test(backgroundColor) || !/^[0-9a-f]{6}$/i.test(nameplateColor)) throw new Error("Los colores deben ser códigos hexadecimales de seis caracteres.");
  for (const url of [avatarUrl, bannerUrl, backgroundUrl]) { if (url) { let parsed; try { parsed = new URL(url); } catch { throw new Error("Las imágenes deben usar enlaces HTTPS válidos."); } if (parsed.protocol !== "https:") throw new Error("Las imágenes deben usar enlaces HTTPS válidos."); } }
  Object.assign(p, { bio, status, color: color.toUpperCase(), backgroundColor: backgroundColor.toUpperCase(), backgroundTransparent: fields.backgroundTransparent === undefined ? Boolean(p.backgroundTransparent) : Boolean(fields.backgroundTransparent), backgroundUrl, avatarUrl, bannerUrl, theme, layout, nameplate: { text: nameplateText, color: nameplateColor.toUpperCase(), particle: nameplateParticle, enabled: nameplateEnabled } });
  writeJson(SOCIAL_PATH, social);
  return getSocialProfile(userId);
}
export function getSocialFeed(userId, limit = 40) {
  const current = ensureSocial(userId);
  const allowed = new Set([String(userId), ...current.following]);
  return Object.entries(social.users).flatMap(([authorId, raw]) => !allowed.has(authorId) ? [] : (Array.isArray(raw.updates) ? raw.updates : []).map(item => ({ id: item.id, userId: authorId, text: item.text, createdAt: item.createdAt }))).sort((a,b) => Number(b.createdAt)-Number(a.createdAt)).slice(0, Math.max(1, Math.min(100, Number(limit)||40)));
}
export function getSocialSuggestions(userId, limit = 12) {
  const current = ensureSocial(userId); const excluded = new Set([String(userId), ...current.following]);
  return Object.entries(social.users).filter(([id]) => !excluded.has(id)).map(([id, raw]) => ({ userId:id, followers:Array.isArray(raw.followers)?raw.followers.length:0, status:String(raw.status||"Disponible").slice(0,60) })).sort((a,b)=>b.followers-a.followers).slice(0,Math.max(1,Math.min(30,Number(limit)||12)));
}
export function isFollowing(followerId, targetId) {
  return ensureSocial(targetId).followers.includes(followerId);
}
export function getSocialUpdates(userId) {
  return ensureSocial(userId).updates.slice(-20).reverse().map(item => ({ id: item.id, text: item.text, createdAt: item.createdAt }));
}
export function publishSocialUpdate(userId, text) {
  const value = String(text || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 280);
  if (value.length < 2) throw new Error("La actualización debe tener al menos 2 caracteres.");
  const p = ensureSocial(userId);
  const update = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), text: value, createdAt: Date.now() };
  p.updates.push(update);
  p.updates = p.updates.slice(-20);
  writeJson(SOCIAL_PATH, social);
  return { ...update, followers: p.followers.slice() };
}
export function getSocialConnections(userId, kind) {
  const p = ensureSocial(userId);
  return (kind === "following" ? p.following : p.followers).slice();
}
export function toggleFollow(followerId, targetId) {
  if (!followerId || !targetId || followerId === targetId) return false;
  const follower = ensureSocial(followerId), target = ensureSocial(targetId);
  if (target.followers.includes(followerId)) {
    target.followers = target.followers.filter(id => id !== followerId);
    follower.following = follower.following.filter(id => id !== targetId);
  } else {
    target.followers.push(followerId);
    follower.following.push(targetId);
    social.followActivity ||= [];
    social.followActivity.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), followerId: String(followerId), targetId: String(targetId), createdAt: Date.now() });
    social.followActivity = social.followActivity.slice(-100);
  }
  writeJson(SOCIAL_PATH, social);
  return target.followers.includes(followerId);
}
export function getSocialFollowActivity(userId, limit = 30) {
  const id = String(userId || "");
  const max = Math.max(1, Math.min(100, Number(limit) || 30));
  return (social.followActivity || []).filter(item => item.followerId === id || item.targetId === id).slice(-max).reverse().map(item => ({ ...item }));
}

export const socialSlashCommands = [
  new SlashCommandBuilder().setName("profile-customize").setDescription("Personalizar tu perfil público de Molly"),
  new SlashCommandBuilder().setName("molly-customize").setDescription("Personalizar el perfil de Molly en este servidor"),
  new SlashCommandBuilder().setName("updates").setDescription("Suscribirte a las novedades de Molly")
    .addSubcommand(s => s.setName("subscribe").setDescription("Recibir novedades de Molly por mensaje privado"))
    .addSubcommand(s => s.setName("unsubscribe").setDescription("Dejar de recibir novedades"))
];

function socialEditModal(userId) {
  const p = ensureSocial(userId);
  const modal = new ModalBuilder().setCustomId("molly_social_edit:" + userId).setTitle("Personalizar mi perfil");
  const fields = [
    ["bio", "Biografía (máx. 190 caracteres)", TextInputStyle.Paragraph, p.bio, false, 190],
    ["status", "Estado (máx. 60 caracteres)", TextInputStyle.Short, p.status, false, 60],
    ["color", "Color hexadecimal (ej. E8A8D8)", TextInputStyle.Short, p.color, false, 6],
    ["avatar", "URL HTTPS de imagen de perfil", TextInputStyle.Short, p.avatarUrl || "", false, 500],
    ["banner", "URL HTTPS de banner (GIF/MP4/WebM/MOV)", TextInputStyle.Short, p.bannerUrl || "", false, 500]
  ];
  for (const [id, label, style, value, required, max] of fields) {
    const input = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required).setMaxLength(max);
    if (String(value)) input.setValue(String(value).slice(0, max));
    modal.addComponents(new ActionRowBuilder().addComponents(input));
  }
  return modal;
}
function guildEditModal(field) {
  const labels = { nick: "Nombre de Molly en este servidor", avatar: "URL HTTPS del avatar", banner: "URL HTTPS del banner" };
  const modal = new ModalBuilder().setCustomId("molly_guild_profile_submit:" + field).setTitle(labels[field]);
  modal.addComponents(new ActionRowBuilder().addComponents(
    new TextInputBuilder().setCustomId("value").setLabel(field === "nick" ? "Nombre (vacío para restaurar)" : "URL HTTPS (vacío para quitar)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(field === "nick" ? 32 : 500)
  ));
  return modal;
}
async function downloadGuildImage(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new Error("Solo se permiten enlaces HTTPS.");
  const response = await fetch(parsed, { redirect: "error", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("No se pudo descargar la imagen.");
  const type = response.headers.get("content-type") || "";
  if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(type)) throw new Error("El enlace no apunta a una imagen compatible.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new Error("La imagen debe pesar menos de 8 MB.");
  return bytes;
}

export async function notifySubscribersOnNewRelease(client) {
  // La base puede inicializarse después de cargar este módulo; refrescar suscriptores al iniciar.
  if (isDatabaseReady()) {
    const storedUpdates = await getStoredJson("updates-state.json", null);
    if (storedUpdates && typeof storedUpdates === "object") {
      updates = { ...updates, ...storedUpdates };
      updates.subscribers = Array.isArray(updates.subscribers) ? updates.subscribers : [];
    }
  }
  const pkg = readJson(PACKAGE_PATH, { version: "0.0.0" });
  const version = String(pkg.version || "0.0.0");
  if (updates.lastNotifiedVersion === version) return false;

  const storedNotes = isDatabaseReady() ? await getStoredJson("release-notes.json", null) : null;
  const notes = storedNotes && typeof storedNotes === "object"
    ? storedNotes
    : readJson(RELEASE_NOTES_PATH, {});
  const release = notes[version] || {};
  const description = String(release.description || release.summary || "Molly recibió una nueva actualización.");
  const embed = new EmbedBuilder()
    .setColor(0xE8A8D8)
    .setTitle("🐾 Molly · " + String(release.title || "Novedades de Molly").slice(0, 240))
    .setDescription(description.slice(0, 4000))
    .addFields({ name: "📦 Versión", value: version, inline: true })
    .setFooter({ text: "Molly • Novedades oficiales" });

  // Guardar antes de enviar para evitar repetir avisos si el proceso se reinicia.
  updates.lastNotifiedVersion = version;
  writeJson(UPDATES_PATH, updates);
  await flushSocialStorage();

  const recipients = [...new Set(updates.subscribers)];
  for (let i = 0; i < recipients.length; i += 5) {
    await Promise.all(recipients.slice(i, i + 5).map(async id => {
      try {
        const subscriber = await client.users.fetch(id);
        await subscriber.send({ embeds: [embed] });
      } catch (error) {
        console.warn("[MOLLY][UPDATES] No se pudo notificar al suscriptor " + id + ":", error?.message || error);
      }
    }));
  }
  return true;
}

export async function handleSocialInteraction(interaction) {
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === "profile-customize") {
      await interaction.showModal(socialEditModal(interaction.user.id));
      return true;
    }
    if (interaction.commandName === "molly-customize") {
      if (!interaction.guild) {
        await interaction.reply({ content: "Este comando solo funciona dentro de un servidor.", ephemeral: true });
        return true;
      }
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("molly_guild_profile:nick").setLabel("Cambiar nombre").setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId("molly_guild_profile:avatar").setLabel("Cambiar avatar").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("molly_guild_profile:banner").setLabel("Cambiar banner").setStyle(ButtonStyle.Secondary)
      );
      await interaction.reply({ content: "🐾 **Personalización de Molly en este servidor**\nLos cambios solo afectan a este servidor. Se aplican mediante las opciones de perfil de miembro que ofrece Discord.", components: [row], ephemeral: true });
      return true;
    }
    if (interaction.commandName === "updates") {
      const action = interaction.options.getSubcommand();
      if (action === "subscribe") {
        if (!updates.subscribers.includes(interaction.user.id)) updates.subscribers.push(interaction.user.id);
        writeJson(UPDATES_PATH, updates);
        await interaction.reply({ content: "🔔 Te suscribiste a las novedades de Molly. Podés salir con /updates unsubscribe.", ephemeral: true });
        return true;
      }
      if (action === "unsubscribe") {
        updates.subscribers = updates.subscribers.filter(id => id !== interaction.user.id);
        writeJson(UPDATES_PATH, updates);
        await interaction.reply({ content: "🔕 Ya no recibirás novedades por mensaje privado.", ephemeral: true });
        return true;
      }

    }
  }

  if (interaction.isButton() && interaction.customId.startsWith("molly_social_list:")) {
    const [, kind, targetId] = interaction.customId.split(":");
    if (!["followers", "following"].includes(kind)) {
      await interaction.reply({ content: "Lista de perfiles desconocida.", ephemeral: true });
      return true;
    }
    const ids = getSocialConnections(targetId, kind);
    const names = await Promise.all(ids.slice(0, 30).map(async id => {
      const user = await interaction.client.users.fetch(id).catch(() => null);
      return user ? "• " + user.username + " (<@" + id + ">)" : null;
    }));
    const list = names.filter(Boolean);
    await interaction.reply({ content: (kind === "followers" ? "👥 **Seguidores**" : "➡️ **Siguiendo**") + "\n" + (list.join("\n") || "Todavía no hay perfiles en esta lista.") + (ids.length > 30 ? "\n…y " + (ids.length - 30) + " más." : ""), ephemeral: true });
    return true;
  }
  if (interaction.isButton() && interaction.customId.startsWith("molly_social_follow:")) {
    const targetId = interaction.customId.split(":")[1];
    if (targetId === interaction.user.id) {
      await interaction.reply({ content: "Ese es tu propio perfil.", ephemeral: true });
      return true;
    }
    const following = toggleFollow(interaction.user.id, targetId);
    await flushSocialStorage();
    await interaction.reply({ content: following ? "💗 Ahora seguís este perfil." : "Dejaste de seguir este perfil.", ephemeral: true });
    return true;
  }
  if (interaction.isButton() && interaction.customId === "molly_social_edit") {
    await interaction.showModal(socialEditModal(interaction.user.id));
    return true;
  }
  if (interaction.isButton() && interaction.customId.startsWith("molly_guild_profile:")) {
    if (!interaction.guild) {
      await interaction.reply({ content: "Este panel solo funciona en un servidor.", ephemeral: true });
      return true;
    }
    const field = interaction.customId.split(":")[1];
    const canManageGuild = interaction.memberPermissions?.has("ManageGuild");
    const canManageNicknames = interaction.memberPermissions?.has("ManageNicknames");
    if (field === "nick" ? (!canManageGuild && !canManageNicknames) : !canManageGuild) {
      await interaction.reply({ content: field === "nick" ? "Necesitás Gestionar apodos o Gestionar servidor." : "Necesitás Gestionar servidor para cambiar el avatar o banner.", ephemeral: true });
      return true;
    }
    await interaction.showModal(guildEditModal(field));
    return true;
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith("molly_social_edit:")) {
    const userId = interaction.customId.split(":")[1];
    if (userId !== interaction.user.id) {
      await interaction.reply({ content: "Este formulario no te pertenece.", ephemeral: true });
      return true;
    }
    const bio = interaction.fields.getTextInputValue("bio").trim();
    const status = interaction.fields.getTextInputValue("status").trim();
    const color = interaction.fields.getTextInputValue("color").trim().replace(/^#/, "");
    const avatar = interaction.fields.getTextInputValue("avatar").trim();
    const banner = interaction.fields.getTextInputValue("banner").trim();
    if (color && !/^[0-9a-f]{6}$/i.test(color)) {
      await interaction.reply({ content: "El color debe tener seis caracteres hexadecimales.", ephemeral: true });
      return true;
    }
    for (const url of [avatar, banner]) {
      if (url) { try { if (new URL(url).protocol !== "https:") throw new Error(); } catch { await interaction.reply({ content: "Las imágenes deben usar enlaces HTTPS válidos.", ephemeral: true }); return true; } }
    }
    try { updateSocialProfile(userId, { bio, status, color: color || "E8A8D8", avatarUrl: avatar, bannerUrl: banner }); await flushSocialStorage(); }
    catch (error) { await interaction.reply({ content: error.message, ephemeral: true }); return true; }
    await interaction.reply({ content: "✨ Tu perfil público fue actualizado y sincronizado con la web.", ephemeral: true });
    return true;
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith("molly_guild_profile_submit:")) {
    const field = interaction.customId.split(":")[1];
    const canManageGuild = interaction.memberPermissions?.has("ManageGuild");
    const canManageNicknames = interaction.memberPermissions?.has("ManageNicknames");
    if (!interaction.guild || (field === "nick" ? (!canManageGuild && !canManageNicknames) : !canManageGuild)) {
      await interaction.reply({ content: "No tenés permisos para modificar este elemento del perfil de Molly.", ephemeral: true });
      return true;
    }
    const value = interaction.fields.getTextInputValue("value").trim();
    try {
      if (field === "nick") {
        await interaction.guild.members.editMe({ nick: value || null, reason: "Personalización del perfil de Molly por servidor" });
      } else if (field === "avatar" || field === "banner") {
        const bytes = value ? await downloadGuildImage(value) : null;
        await interaction.guild.members.editMe({ [field]: bytes, reason: "Personalización del perfil de Molly por servidor" });
      } else {
        await interaction.reply({ content: "Opción de personalización desconocida.", ephemeral: true });
        return true;
      }
      await interaction.reply({ content: "✅ Perfil de Molly actualizado solo en **" + interaction.guild.name + "**.", ephemeral: true });
    } catch (error) {
      await interaction.reply({ content: "No pude aplicar el cambio: " + String(error.message || "Discord rechazó la solicitud").slice(0, 250), ephemeral: true });
    }
    return true;
  }
  return false;
}
