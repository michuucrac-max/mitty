import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { getProfile } from "./logic.js";
import { getGlobalEconomyProfile, getGlobalEconomyLeaderboard } from "./economyFeatures.js";
import { getSocialProfile, getSocialUpdates, getSocialFeed, getSocialSuggestions, getSocialConnections, getSocialFollowActivity, updateSocialProfile, updateSocialIdentity, getSocialIdentity, isFollowing, toggleFollow, publishSocialUpdate, flushSocialStorage, refreshSocialStorage } from "./socialFeatures.js";
import { getEngagementProfile } from "./engagementFeatures.js";
import { PermissionFlagsBits, ChannelType, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";
import { getStoredJson, setStoredJson, isDatabaseReady } from "./database.js";
import { updateWebCommunitySettings, getWebGuildEventSettings, updateWebGuildEventSettings, applyCommunityPlaceholders, sendCommunityEventTest } from "./communityFeatures.js";
import { getSavedEmbeds, saveEmbedTemplate } from "./embedStorage.js";
import { getTicketDashboardSettings, updateTicketDashboardSettings, publishTicketDashboardPanel } from "./ticketFeatures.js";
import { getWebApplicationForm, getWebApplicationSettings, updateWebApplicationForm, publishWebApplicationPanel, flushEngagementStorage, submitWebApplication } from "./engagementFeatures.js";

const SESSION_KEY = "molly-web-sessions.json";
const DIRECTORY_KEY = "molly-server-directory.json";
const METRICS_KEY = "molly-server-metrics.json";
const FANARTS_KEY = "molly-fanarts.json";
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
const BUMP_COOLDOWN = 2 * 60 * 60 * 1000;
let sessionCache = null;
let directoryCache = null;
let metricsCache = null;
let fanartsCache = null;
let sessionWrite = Promise.resolve();
let directoryWrite = Promise.resolve();
let portalClient = null;
const publicFormRate = new Map();
const socialUpdateRate = new Map();

function isVerifiedDeveloperProfile(userId) {
  try {
    const config = JSON.parse(readFileSync(new URL("./developers.json", import.meta.url), "utf8"));
    return (config.developers || []).find(item => String(item.id) === String(userId) && item.verified === true) || null;
  } catch { return false; }
}

const snowflake = value => typeof value === "string" && /^\d{17,20}$/.test(value);
const safeText = (value, max) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
const safeMultilineText = (value, max) => String(value ?? "")
  .replace(/\r\n?/g, "\n")
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
  .replace(/\t/g, "  ")
  .trim()
  .slice(0, max);
const hash = value => crypto.createHmac("sha256", process.env.WEB_SESSION_SECRET || "unconfigured").update(value).digest("hex");
const randomToken = () => crypto.randomBytes(32).toString("base64url");

async function loadSessions() {
  if (!isDatabaseReady()) throw new Error("PostgreSQL no está disponible para recuperar la sesión.");
  const stored = await getStoredJson(SESSION_KEY, {});
  sessionCache = stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  return sessionCache;
}
async function saveSessions() {
  if (!isDatabaseReady()) throw new Error("PostgreSQL no está disponible para guardar la sesión.");
  const snapshot = structuredClone(sessionCache || {});
  sessionWrite = sessionWrite.catch(() => {}).then(() => setStoredJson(SESSION_KEY, snapshot));
  await sessionWrite;
  return true;
}
async function loadDirectory() {
  if (directoryCache) return directoryCache;
  directoryCache = isDatabaseReady() ? await getStoredJson(DIRECTORY_KEY, { servers: {} }) : { servers: {} };
  if (!directoryCache || typeof directoryCache !== "object" || !directoryCache.servers) directoryCache = { servers: {} };
  return directoryCache;
}
async function saveDirectory() {
  const snapshot = structuredClone(directoryCache || { servers: {} });
  directoryWrite = directoryWrite.catch(() => {}).then(() => setStoredJson(DIRECTORY_KEY, snapshot));
  return directoryWrite;
}
function cookieValue(req, name) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (key === name) {
      try { return decodeURIComponent(part.slice(index + 1)); }
      catch { return null; }
    }
  }
  return null;
}
function appendCookie(res, value) {
  const current = res.getHeader("Set-Cookie");
  const cookies = current ? (Array.isArray(current) ? current : [current]) : [];
  res.setHeader("Set-Cookie", [...cookies, value]);
}
async function loadMetrics() {
  if (metricsCache) return metricsCache;
  metricsCache = await getStoredJson(METRICS_KEY, { guilds: {} });
  if (!metricsCache || typeof metricsCache !== "object" || !metricsCache.guilds) metricsCache = { guilds: {} };
  return metricsCache;
}
async function saveMetrics() {
  if (!isDatabaseReady()) return;
  await setStoredJson(METRICS_KEY, metricsCache || { guilds: {} });
}
function utcDay(timestamp = Date.now()) { return new Date(timestamp).toISOString().slice(0, 10); }
async function addMetric(guildId, type, amount = 1) {
  if (!snowflake(String(guildId)) || !["messages","joins","leaves","bumps"].includes(type) || !isDatabaseReady()) return;
  const data = await loadMetrics();
  const guild = data.guilds[String(guildId)] ||= { days: {}, firstTrackedAt: Date.now() };
  const day = guild.days[utcDay()] ||= { messages: 0, joins: 0, leaves: 0, bumps: 0 };
  day[type] = Math.max(0, Number(day[type]) || 0) + Math.max(0, Number(amount) || 0);
  guild.lastUpdatedAt = Date.now();
  await saveMetrics();
}
async function loadFanarts() {
  if (fanartsCache) return fanartsCache;
  fanartsCache = await getStoredJson(FANARTS_KEY, { items: {} });
  if (!fanartsCache || typeof fanartsCache !== "object" || !fanartsCache.items) fanartsCache = { items: {} };
  return fanartsCache;
}
async function saveFanarts() {
  if (!isDatabaseReady()) throw new Error("La base de datos no está disponible.");
  await setStoredJson(FANARTS_KEY, fanartsCache || { items: {} });
}
function isMollyDeveloper(userId) {
  try {
    const data = JSON.parse(readFileSync(new URL("./developers.json", import.meta.url), "utf8"));
    return Array.isArray(data.developers) && data.developers.some(item => String(item.id) === String(userId) && item.verified === true);
  } catch { return false; }
}

function setSessionCookie(res, token, secure) {
  res.cookie("molly_session", token, {
    httpOnly: true,
    secure: Boolean(secure),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL
  });
}
function clearSessionCookie(res, secure) {
  res.clearCookie("molly_session", {
    httpOnly: true,
    secure: Boolean(secure),
    sameSite: "lax",
    path: "/"
  });
}
async function getSession(req) {
  const token = cookieValue(req, "molly_session");
  if (!token || token.length > 128) return null;
  const sessions = await loadSessions();
  const key = hash(token);
  const session = sessions[key];
  if (!session || Number(session.expiresAt) < Date.now()) {
    if (session) { delete sessions[key]; await saveSessions().catch(() => {}); }
    return null;
  }
  return { ...session, token, key };
}
function secureRequest(req) {
  return req.secure || String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
}
function requireCsrf(req, res, session) {
  const supplied = req.get("x-csrf-token") || req.body?.csrfToken;
  if (!supplied || supplied.length > 128 || supplied !== session.csrfToken) {
    res.status(403).json({ error: "Validación de seguridad fallida. Recargá la página." });
    return false;
  }
  return true;
}
async function requireSession(req, res, next) {
  try {
    const session = await getSession(req);
    if (!session) return res.status(401).json({ error: "Tu sesión terminó. Volvé a conectar Discord para continuar." });
    req.mollySession = session;
    next();
  } catch (error) {
    console.error("[MOLLY][SESSION][ERROR]", { path: req.path, message: error.message, databaseReady: isDatabaseReady() });
    res.status(503).json({ error: "Oops, parece que hubo un pequeño problema. Intentá de nuevo en unos segundos." });
  }
}
function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    globalName: user.globalName || user.username,
    avatar: user.avatar,
    avatarUrl: user.avatar
      ? "https://cdn.discordapp.com/avatars/" + user.id + "/" + user.avatar + ".png?size=128"
      : "https://cdn.discordapp.com/embed/avatars/0.png"
  };
}
function avatarUrl(user) {
  return user.avatar
    ? "https://cdn.discordapp.com/avatars/" + user.id + "/" + user.avatar + ".png?size=128"
    : "https://cdn.discordapp.com/embed/avatars/0.png";
}
function userCanManageGuild(guildInfo) {
  try {
    const permissions = BigInt(guildInfo.permissions || "0");
    return guildInfo.owner === true || (permissions & 0x8n) === 0x8n || (permissions & 0x20n) === 0x20n;
  } catch { return false; }
}
async function authorizeGuild(client, session, guildId) {
  if (!snowflake(guildId) || !(session.managedGuildIds || []).includes(String(guildId))) return null;
  return client.guilds.cache.get(String(guildId)) || null;
}
function validInvite(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "discord.gg" || url.hostname === "www.discord.gg" || url.hostname === "discord.com" || url.hostname === "www.discord.com") && (url.hostname.includes("discord.gg") || url.pathname.startsWith("/invite/"));
  } catch { return false; }
}
function validHttps(value) {
  if (!value) return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

export function mountWebPortal(app, client) {
  portalClient = client;
  // /api/public-release se sirve desde index.js y lee package.json + release-notes.json.
  app.get("/my-profile", async (req, res) => {
    try {
      const session = await getSession(req);
      if (!session?.user?.id) return res.redirect("/auth/discord");
      return res.redirect("/profile/" + encodeURIComponent(session.user.id));
    } catch { return res.redirect("/auth/discord"); }
  });
  app.get("/economy", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.sendFile("economy.html", { root: "public" });
  });
  app.get("/api/economy/leaderboard", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    try {
      const entries = getGlobalEconomyLeaderboard(20);
      const leaderboard = await Promise.all(entries.map(async entry => {
        try {
          const user = await client.users.fetch(entry.userId);
          return { userId: entry.userId, name: user.globalName || user.username, avatarUrl: user.displayAvatarURL({ size: 96, extension: "png" }), coins: entry.coins };
        } catch { return { userId: entry.userId, name: "Usuario de Discord", avatarUrl: null, coins: entry.coins }; }
      }));
      return res.json({ leaderboard, global: true });
    } catch (error) {
      console.error("[MOLLY][ECONOMY][LEADERBOARD]", error.message);
      return res.status(503).json({ error: "No se pudo cargar la clasificación global." });
    }
  });
  app.get("/social", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.sendFile("social.html", { root: "public" });
  });
  app.get("/api/social/feed", requireSession, async (req, res) => {
    try {
      await refreshSocialStorage();
      const userId = String(req.mollySession.user.id);
      const entries = getSocialFeed(userId, 50);
      const suggestions = getSocialSuggestions(userId, 12);
      const ids = [...new Set([...entries.map(item => item.userId), ...suggestions.map(item => item.userId)])];
      const users = new Map();
      await Promise.all(ids.map(async id => { try { const user = await client.users.fetch(id); users.set(id, { id, name: user.globalName || user.username, username: user.username, avatarUrl: getSocialProfile(id).avatarUrl || user.displayAvatarURL({ size: 128, extension: "png" }) }); } catch {} }));
      const feed = entries.filter(item => users.has(item.userId)).map(item => ({ ...item, author: users.get(item.userId) }));
      const discover = suggestions.filter(item => users.has(item.userId)).map(item => ({ ...item, ...users.get(item.userId) }));
      res.setHeader("Cache-Control", "no-store, private");
      return res.json({ feed, discover, viewer: { id: userId, name: req.mollySession.user.globalName || req.mollySession.user.username, avatarUrl: req.mollySession.user.avatarUrl || "" } });
    } catch (error) { console.error("[MOLLY][SOCIAL][FEED]", error.message); return res.status(503).json({ error: "No se pudo cargar Social." }); }
  });
  app.post("/api/profiles/:userId/customize", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const userId = String(req.params.userId);
    if (!snowflake(userId) || userId !== String(req.mollySession.user.id)) return res.status(403).json({ error: "Solo podés editar tu propio perfil." });
    try {
      const profile = updateSocialProfile(userId, { bio: safeMultilineText(req.body?.bio, 190), status: safeText(req.body?.status, 60), color: safeText(req.body?.color, 7), avatarUrl: safeText(req.body?.avatarUrl, 500), bannerUrl: safeText(req.body?.bannerUrl, 500), backgroundColor: safeText(req.body?.backgroundColor, 7), backgroundTransparent: req.body?.backgroundTransparent === true, backgroundUrl: safeText(req.body?.backgroundUrl, 500), theme: safeText(req.body?.theme, 20), layout: safeText(req.body?.layout, 20), nameplateText: safeText(req.body?.nameplateText, 32), nameplateColor: safeText(req.body?.nameplateColor, 7), nameplateParticle: safeText(req.body?.nameplateParticle, 20), nameplateEnabled: req.body?.nameplateEnabled !== false });
      await flushSocialStorage();
      return res.json({ ok: true, profile });
    } catch (error) { return res.status(400).json({ error: error.message || "No se pudo guardar el perfil." }); }
  });
  app.get("/profile/:userId", (req, res) => {
    if (!snowflake(String(req.params.userId))) return res.status(404).send("Perfil no encontrado.");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.sendFile("profile.html", { root: "public" });
  });
  app.get("/api/profiles/:userId", async (req, res) => {
    const userId = String(req.params.userId);
    if (!snowflake(userId)) return res.status(404).json({ error: "Perfil no encontrado." });
    try {
      await refreshSocialStorage();
      const user = await client.users.fetch(userId);
      let viewerId = "";
      try { viewerId = (await getSession(req))?.user?.id || ""; } catch {}
      const profile = getSocialProfile(userId);
      const legacy = getProfile(userId);
      const profileStats = {
        stars: Number(legacy.stars) || 0,
        interactions: {
          given: Object.entries(legacy.interactions?.given || {}).filter(([, count]) => Number(count) > 0).map(([name, count]) => ({ name, count: Number(count) || 0 })),
          received: Object.entries(legacy.interactions?.received || {}).filter(([, count]) => Number(count) > 0).map(([name, count]) => ({ name, count: Number(count) || 0 }))
        },
        gifs: { sent: Number(legacy.gifs?.sent) || 0, received: Number(legacy.gifs?.received) || 0 },
        activity: {
          messages: Number(legacy.stats?.messages) || 0,
          commands: Number(legacy.stats?.commands) || 0,
          summaries: Number(legacy.stats?.summaries) || 0
        }
      };
      const engagementRows = [...client.guilds.cache.keys()].map(guildId => getEngagementProfile(guildId, userId));
      const achievements = new Map();
      const pets = new Set();
      for (const item of engagementRows) {
        for (const achievement of item.achievements || []) achievements.set(String(achievement.id || achievement.label), { id: achievement.id || achievement.label, label: achievement.label, emoji: achievement.emoji || "🏅" });
        for (const pet of item.pets || []) pets.add(String(pet));
      }
      const engagement = {
        messages: engagementRows.reduce((sum, item) => sum + (Number(item.messages) || 0), 0),
        commands: engagementRows.reduce((sum, item) => sum + (Number(item.commands) || 0), 0),
        achievements: [...achievements.values()],
        pets: [...pets]
      };
      const community = await loadCommunity();
      const publicBadges = [...(isVerifiedDeveloperProfile(user.id)?.badges || [])];
      if (community.moderatorIds.includes(String(user.id))) publicBadges.push("moderator");
      return res.json({
        user: { id: user.id, username: user.username, globalName: user.globalName || user.username, avatarUrl: user.displayAvatarURL({ size: 256, extension: "png" }), badges: [...new Set(publicBadges)] },
        profile, profileStats, engagement, economy: getGlobalEconomyProfile(userId),
        updates: getSocialUpdates(userId), authenticated: Boolean(viewerId), isOwner: viewerId === userId,
        following: Boolean(viewerId && viewerId !== userId && isFollowing(viewerId, userId))
      });
    } catch { return res.status(404).json({ error: "No se pudo encontrar este perfil de Discord." }); }
  });
  app.post("/api/profiles/:userId/follow", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const userId = String(req.params.userId), followerId = String(req.mollySession.user.id);
    if (!snowflake(userId) || userId === followerId) return res.status(400).json({ error: "No podés seguir ese perfil." });
    try {
      await refreshSocialStorage();
      await client.users.fetch(userId);
    } catch { return res.status(404).json({ error: "Ese perfil no está disponible." }); }
    updateSocialIdentity(followerId, {
      username: req.mollySession.user.username,
      globalName: req.mollySession.user.globalName || req.mollySession.user.username,
      avatarUrl: req.mollySession.user.avatarUrl || ""
    });
    const following = toggleFollow(followerId, userId);
    await flushSocialStorage();
    return res.json({ ok: true, following, profile: getSocialProfile(userId) });
  });
  app.get("/api/profiles/:userId/follow-activity", async (req, res) => {
    const userId = String(req.params.userId);
    if (!snowflake(userId)) return res.status(400).json({ error: "Perfil no válido." });
    try {
      await refreshSocialStorage();
      const events = getSocialFollowActivity(userId, 30);
      const ids = [...new Set(events.flatMap(event => [event.followerId, event.targetId]))];
      const users = {};
      await Promise.all(ids.map(async id => {
        try {
          const user = await client.users.fetch(id);
          const saved = getSocialIdentity(id);
          const resolvedAvatar = getSocialProfile(id).avatarUrl || saved.avatarUrl || user.displayAvatarURL({ size: 128, extension: "png" });
          updateSocialIdentity(id, { username: user.username, globalName: user.globalName || user.username, avatarUrl: resolvedAvatar });
          users[id] = { id, username: user.username, globalName: user.globalName || user.username, avatarUrl: resolvedAvatar };
        } catch {}
      }));
      return res.json({ events: events.filter(event => users[event.followerId] && users[event.targetId]).map(event => ({ ...event, follower: users[event.followerId], target: users[event.targetId] })) });
    } catch { return res.status(503).json({ error: "No se pudo cargar la actividad de seguimiento." }); }
  });
  app.get("/api/profiles/:userId/connections", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const userId = String(req.params.userId), kind = String(req.query.kind || "");
    if (!snowflake(userId) || !["followers", "following"].includes(kind)) return res.status(400).json({ error: "Lista de perfiles no válida." });
    try {
      await refreshSocialStorage();
      const ids = getSocialConnections(userId, kind).slice().reverse().slice(0, 100);
      // Si el visitante actual forma parte de la lista, aprovechar su sesión OAuth
      // para completar la identidad guardada incluso para seguimientos antiguos.
      try {
        const session = await getSession(req);
        const viewer = session?.user;
        if (viewer?.id) {
          updateSocialIdentity(String(viewer.id), {
            username: viewer.username,
            globalName: viewer.globalName || viewer.username,
            avatarUrl: viewer.avatarUrl || ""
          });
          await flushSocialStorage();
        }
      } catch {}
      const users = await Promise.all(ids.map(async id => {
        const saved = getSocialIdentity(id);
        try {
          const user = await client.users.fetch(id);
          const resolvedAvatar = getSocialProfile(id).avatarUrl || saved.avatarUrl || user.displayAvatarURL({ size: 128, extension: "png" });
          updateSocialIdentity(id, {
            username: user.username,
            globalName: user.globalName || user.username,
            avatarUrl: resolvedAvatar
          });
          return { id, username: user.username, globalName: user.globalName || user.username, avatarUrl: resolvedAvatar, nameplate: getSocialProfile(id).nameplate };
        } catch {
          if (saved.username || saved.globalName) return { id, username: saved.username || "Usuario", globalName: saved.globalName || saved.username || "Usuario", avatarUrl: saved.avatarUrl || getSocialProfile(id).avatarUrl || "", nameplate: getSocialProfile(id).nameplate };
          return { id, username: "Usuario de Discord", globalName: "Usuario de Discord", avatarUrl: getSocialProfile(id).avatarUrl || "", nameplate: getSocialProfile(id).nameplate };
        }
      }));
      return res.json({ kind, users: users.filter(Boolean), total: getSocialConnections(userId, kind).length });
    } catch { return res.status(503).json({ error: "No se pudo cargar la lista de perfiles." }); }
  });
  app.post("/api/profiles/:userId/updates", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const userId = String(req.params.userId);
    if (!snowflake(userId) || userId !== String(req.mollySession.user.id)) return res.status(403).json({ error: "Solo podés publicar novedades en tu propio perfil." });
    const now = Date.now(), previous = socialUpdateRate.get(userId) || [];
    const recent = previous.filter(time => now - time < 60 * 60 * 1000);
    if (recent.length >= 3) return res.status(429).json({ error: "Podés publicar hasta 3 novedades por hora." });
    let update;
    try { update = publishSocialUpdate(userId, safeText(req.body?.text, 280)); await flushSocialStorage(); }
    catch (error) { return res.status(400).json({ error: error.message }); }
    recent.push(now); socialUpdateRate.set(userId, recent);
    let sent = 0, failed = 0;
    const recipients = [...new Set(update.followers)].filter(id => id !== userId);
    const publicBaseUrl = String(process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");
    for (let i = 0; i < recipients.length; i += 5) {
      const batch = recipients.slice(i, i + 5);
      const results = await Promise.all(batch.map(async id => {
        try {
          const follower = await client.users.fetch(id);
          const message = "💌 **Nueva actualización de " + safeText(req.mollySession.user.globalName || req.mollySession.user.username, 80) + "**\n\n" + update.text + (publicBaseUrl ? "\n\nVer perfil: " + publicBaseUrl + "/profile/" + userId : "");
          await follower.send({ content: message, allowedMentions: { parse: [] } });
          return true;
        } catch { return false; }
      }));
      sent += results.filter(Boolean).length; failed += results.length - results.filter(Boolean).length;
    }
    return res.status(201).json({ ok: true, update: { id: update.id, text: update.text, createdAt: update.createdAt }, notifications: { sent, failed } });
  });
  app.get("/api/dashboard/:guildId/forms", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No podés administrar este servidor." });
    return res.json({ form: getWebApplicationSettings(guild.id) });
  });
  app.put("/api/dashboard/:guildId/forms", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No podés administrar este servidor." });
    if (!requireCsrf(req, res, req.mollySession)) return;
    const channelId = safeText(req.body?.channelId, 20);
    if (channelId) {
      if (!snowflake(channelId)) return res.status(400).json({ error: "El ID del canal no es válido." });
      const channel = await guild.channels.fetch(channelId).catch(() => null);
      if (!channel?.isTextBased() || channel.guildId !== guild.id) return res.status(400).json({ error: "Elegí un canal de texto de este servidor." });
    }
    try {
      const form = updateWebApplicationForm(guild.id, {
        title: req.body?.title,
        description: req.body?.description,
        questions: req.body?.questions,
        channelId,
        mode: req.body?.mode,
        enabled: Array.isArray(req.body?.questions) ? req.body.questions.length > 0 : undefined
      });
      await flushEngagementStorage();
      return res.json({ ok: true, form });
    } catch (error) { return res.status(400).json({ error: error.message || "No se pudo guardar el formulario." }); }
  });
  app.post("/api/dashboard/:guildId/forms/publish", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No podés administrar este servidor." });
    if (!requireCsrf(req, res, req.mollySession)) return;
    try {
      const published = await publishWebApplicationPanel(client, guild.id);
      return res.json({ ok: true, ...published });
    } catch (error) { return res.status(400).json({ error: error.message || "No se pudo publicar el formulario." }); }
  });
  app.get("/apply/:guildId", (req, res) => {
    if (!snowflake(String(req.params.guildId))) return res.status(404).send("Cuestionario no encontrado.");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.sendFile("apply.html", { root: "public" });
  });
  app.get("/api/public-forms/:guildId", (req, res) => {
    if (!snowflake(String(req.params.guildId))) return res.status(404).json({ error: "Este cuestionario no está disponible." });
    const form = getWebApplicationForm(String(req.params.guildId));
    if (!form) return res.status(404).json({ error: "Este cuestionario no está disponible." });
    res.setHeader("Cache-Control", "no-store, private");
    return res.json({ form });
  });
  app.post("/api/public-forms/:guildId/responses", async (req, res) => {
    if (!snowflake(String(req.params.guildId))) return res.status(404).json({ error: "Este cuestionario no está disponible." });
    const key = String(req.ip || req.socket?.remoteAddress || "unknown");
    const now = Date.now();
    const recent = (publicFormRate.get(key) || []).filter(time => now - time < 15 * 60 * 1000);
    if (recent.length >= 10) return res.status(429).json({ error: "Se alcanzó el límite temporal de respuestas. Intentá más tarde." });
    recent.push(now); publicFormRate.set(key, recent);
    const result = await submitWebApplication(String(req.params.guildId), String(req.body?.respondentId || ""), String(req.body?.name || ""), req.body?.answers);
    if (!result.ok) return res.status(result.status || 400).json({ error: result.error });
    const stored = await getStoredJson("community-engagement.json", {});
    const appData = stored?.guilds?.[String(req.params.guildId)]?.application;
    const channel = appData?.channelId ? await client.channels.fetch(appData.channelId).catch(() => null) : null;
    if (channel?.isTextBased()) await channel.send({ content: "📝 Se recibió una nueva respuesta web para **" + safeText(appData.title || "Cuestionario", 120) + "**. El equipo puede revisarla con /apply revisar." }).catch(() => {});
    return res.status(201).json({ ok: true, message: "¡Respuesta enviada correctamente!" });
  });
  app.get("/dashboard", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.sendFile("dashboard.html", { root: "public" });
  });
  app.get("/preferences", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.sendFile("preferences.html", { root: "public" });
  });
  app.get("/help", (_req, res) => res.redirect("/info#administracion"));
  app.get("/info", (_req, res) => res.sendFile("help.html", { root: "public" }));
  app.get("/terms", (_req, res) => res.sendFile("terms.html", { root: "public" }));
  app.get("/privacy", (_req, res) => res.sendFile("privacy.html", { root: "public" }));
  app.get("/donate", (_req, res) => res.sendFile("donate.html", { root: "public" }));
  app.get("/servers", (_req, res) => res.sendFile("servers.html", { root: "public" }));
  app.get("/fanarts", (_req, res) => res.sendFile("fanarts.html", { root: "public" }));
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  const redirectUri = process.env.DISCORD_REDIRECT_URI;
  const sessionSecret = process.env.WEB_SESSION_SECRET;
  const oauthConfigured = Boolean(clientId && clientSecret && redirectUri && sessionSecret && sessionSecret.length >= 32);

  app.get("/auth/discord", (req, res) => {
    console.info("[MOLLY][OAUTH] Inicio solicitado", { configured: oauthConfigured, redirectConfigured: Boolean(redirectUri), secure: secureRequest(req), host: req.get("host") });
    if (!oauthConfigured) {
      console.error("[MOLLY][OAUTH][CONFIG] Faltan variables: " + ["DISCORD_CLIENT_ID","DISCORD_CLIENT_SECRET","DISCORD_REDIRECT_URI","WEB_SESSION_SECRET"].filter((key) => !process.env[key] || (key === "WEB_SESSION_SECRET" && process.env[key].length < 32)).join(", "));
      return res.status(503).send("El inicio de sesión todavía no está configurado. Revisá las variables OAuth de Discord en Render.");
    }
    const state = randomToken();
    res.setHeader("Set-Cookie", "molly_oauth_state=" + encodeURIComponent(state) + "; Path=/auth/discord; HttpOnly; SameSite=Lax; Max-Age=600" + (secureRequest(req) ? "; Secure" : ""));
    const params = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code", scope: "identify guilds", state, prompt: "consent" });
    res.redirect("https://discord.com/oauth2/authorize?" + params.toString());
  });

  app.get("/auth/discord/callback", async (req, res) => {
    if (!oauthConfigured) return res.status(503).send("OAuth de Discord no configurado.");
    const { code, state, error } = req.query;
    const expectedState = cookieValue(req, "molly_oauth_state");
    res.append("Set-Cookie", "molly_oauth_state=; Path=/auth/discord; HttpOnly; SameSite=Lax; Max-Age=0" + (secureRequest(req) ? "; Secure" : ""));
    console.info("[MOLLY][OAUTH] Callback recibido", { hasCode: Boolean(code), hasState: Boolean(state), hasStateCookie: Boolean(expectedState), discordError: Boolean(error), secure: secureRequest(req) });
    if (error || !code || !state || !expectedState || String(state) !== expectedState) {
      console.error("[MOLLY][OAUTH][STATE] Callback rechazado", { discordError: error || null, hasCode: Boolean(code), hasState: Boolean(state), hasStateCookie: Boolean(expectedState), stateMatches: Boolean(state && expectedState && String(state) === expectedState) });
      return res.redirect("/dashboard?login=state_error");
    }
    let oauthStage = "token_exchange";
    try {
      const tokenResponse = await fetch("https://discord.com/api/v10/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "authorization_code", code: String(code), redirect_uri: redirectUri })
      });
      if (!tokenResponse.ok) {
        const details = await tokenResponse.text().catch(() => "");
        throw new Error("Discord token endpoint HTTP " + tokenResponse.status + (details ? ": " + details.slice(0, 350) : ""));
      }
      const tokenData = await tokenResponse.json();
      if (!tokenData.access_token) throw new Error("Discord respondió sin access_token.");
      oauthStage = "discord_user_and_guilds"; 
      const headers = { Authorization: "Bearer " + tokenData.access_token };
      const [userResponse, guildResponse] = await Promise.all([
        fetch("https://discord.com/api/v10/users/@me", { headers }),
        fetch("https://discord.com/api/v10/users/@me/guilds", { headers })
      ]);
      if (!userResponse.ok || !guildResponse.ok) throw new Error("Discord API user HTTP " + userResponse.status + "; guilds HTTP " + guildResponse.status);
      const user = await userResponse.json();
      const guilds = await guildResponse.json();
      oauthStage = "database_session_save";
      const managedGuilds = guilds.filter(userCanManageGuild).map(g => String(g.id));
      if (!isDatabaseReady()) throw new Error("La base de datos no está disponible para guardar tu sesión. Revisá DATABASE_URL en Render.");
      const rawSession = randomToken();
      const sessions = await loadSessions();
      sessions[hash(rawSession)] = {
        user: publicUser(user),
        managedGuildIds: managedGuilds,
        managedGuilds: guilds.filter(userCanManageGuild).map(g => ({ id: String(g.id), name: String(g.name || "Servidor sin nombre"), icon: g.icon || null, owner: g.owner === true })),
        csrfToken: randomToken(),
        createdAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL
      };
      for (const [key, value] of Object.entries(sessions)) if (Number(value.expiresAt) < Date.now()) delete sessions[key];
      await saveSessions();
      console.info("[MOLLY][OAUTH] Sesión persistida", { userId: user.id, managedGuilds: managedGuilds.length, sessionCount: Object.keys(sessions).length });
      setSessionCookie(res, rawSession, secureRequest(req));
      console.info("[MOLLY][OAUTH] Inicio completado; redirigiendo al dashboard", { secureCookie: secureRequest(req) });
      res.redirect("/dashboard?login=success");
    } catch (error) {
      console.error("[MOLLY][OAUTH][ERROR] Falló OAuth", { stage: oauthStage, name: error.name, message: error.message, databaseReady: isDatabaseReady() });
      res.redirect("/dashboard?login=error&stage=" + encodeURIComponent(oauthStage));
    }
  });

  app.get("/api/preferences", requireSession, async (req, res) => {
    try {
      const preferences = await getStoredJson("molly-web-preferences-" + req.mollySession.user.id, {});
      res.setHeader("Cache-Control", "no-store, private");
      res.json({
        accent: /^#[0-9a-fA-F]{6}$/.test(preferences.accent || "") ? preferences.accent : "#ff9ed2",
        theme: preferences.theme === "light" ? "light" : "dark",
        animation: ["seasonal", "snow", "petals", "sparkles", "none"].includes(preferences.animation) ? preferences.animation : "seasonal",
        buttonAnimation: ["none", "pulse", "bounce", "glow"].includes(preferences.buttonAnimation) ? preferences.buttonAnimation : "glow",
        optimization: preferences.optimization === true,
        layout: ["default","compact","wide","centered","classic","secret"].includes(preferences.layout) ? preferences.layout : "default",
        background: ["seasonal","special","solid"].includes(preferences.background) ? preferences.background : "seasonal",
        particles: ["seasonal","soft","rgb","none"].includes(preferences.particles) ? preferences.particles : "seasonal",
        ticker: preferences.ticker !== false,
        visualStyle: ["default","minimal","rgb","programmer","symbolic"].includes(preferences.visualStyle) ? preferences.visualStyle : "default",
        programLanguage: ["javascript","python","cpp"].includes(preferences.programLanguage) ? preferences.programLanguage : "javascript",
        buttonSounds: preferences.buttonSounds !== false,
        keySounds: preferences.keySounds === true,
        seasonMusic: preferences.seasonMusic === true,
        soundVolume: Math.max(0, Math.min(1, Number(preferences.soundVolume ?? 0.55))),
        secretReward: preferences.secretReward === true
      });
    } catch (error) {
      console.error("[MOLLY][WEB][PREFERENCES][ERROR]", { userId: req.mollySession?.user?.id || null, name: error.name, message: error.message });
      res.status(500).json({ error: "No se pudieron cargar tus preferencias." });
    }
  });

  app.put("/api/preferences", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    if (!isDatabaseReady()) return res.status(503).json({ error: "La base de datos no está disponible." });
    const accent = String(req.body?.accent || "");
    const theme = String(req.body?.theme || "dark");
    const animation = String(req.body?.animation || "seasonal");
    const optimization = req.body?.optimization === true;
    const buttonAnimation = String(req.body?.buttonAnimation || "glow");
    if (!/^#[0-9a-fA-F]{6}$/.test(accent)) return res.status(400).json({ error: "Elegí un color hexadecimal válido." });
    if (!["dark", "light"].includes(theme)) return res.status(400).json({ error: "El tema seleccionado no es válido." });
    if (!["seasonal", "snow", "petals", "sparkles", "none"].includes(animation)) return res.status(400).json({ error: "La animación seleccionada no es válida." });
    if (!["none", "pulse", "bounce", "glow"].includes(buttonAnimation)) return res.status(400).json({ error: "La animación de botón no es válida." });
    const layout = String(req.body?.layout || "default");
    const background = String(req.body?.background || "seasonal");
    const particles = String(req.body?.particles || "seasonal");
    const ticker = req.body?.ticker !== false;
    const visualStyle = String(req.body?.visualStyle || "default");
    const programLanguage = String(req.body?.programLanguage || "javascript");
    const buttonSounds = req.body?.buttonSounds !== false;
    const keySounds = req.body?.keySounds === true;
    const seasonMusic = req.body?.seasonMusic === true;
    const soundVolume = Math.max(0, Math.min(1, Number(req.body?.soundVolume ?? 0.55)));
    const secretReward = req.body?.secretReward === true;
    if (!["default","compact","wide","centered","classic","small","large","secret"].includes(layout)) return res.status(400).json({ error: "La organización seleccionada no es válida." });
    if (!["seasonal","special","solid"].includes(background)) return res.status(400).json({ error: "El fondo seleccionado no es válido." });
    if (!["seasonal","soft","rgb","none"].includes(particles)) return res.status(400).json({ error: "El estilo de partículas no es válido." });
    if (!["default","minimal","rgb","programmer","symbolic"].includes(visualStyle)) return res.status(400).json({ error: "El estilo visual seleccionado no es válido." });
    if (!["javascript","python","cpp"].includes(programLanguage)) return res.status(400).json({ error: "El lenguaje del estilo programador no es válido." });
    const preferenceKey = "molly-web-preferences-" + req.mollySession.user.id;
    const existingPreferences = await getStoredJson(preferenceKey, {});
    const hasSecretReward = existingPreferences.secretReward === true;
    if ((layout === "secret" || background === "special" || particles === "rgb") && !hasSecretReward) return res.status(403).json({ error: "Esta opción todavía no está desbloqueada." });
    await setStoredJson(preferenceKey, { accent, theme, animation, buttonAnimation, optimization, layout, background, particles, ticker, visualStyle, programLanguage, buttonSounds, keySounds, seasonMusic, soundVolume, secretReward: hasSecretReward, updatedAt: Date.now() });
    res.json({ ok: true, accent, theme, animation, buttonAnimation, optimization, layout, background, particles, ticker, visualStyle, programLanguage, buttonSounds, keySounds, seasonMusic, soundVolume, secretReward: hasSecretReward });
  });

  app.post("/api/preferences/claim-secret-reward", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    if (!isDatabaseReady()) return res.status(503).json({ error: "La base de datos no está disponible." });
    const key = "molly-web-preferences-" + req.mollySession.user.id;
    const preferences = await getStoredJson(key, {});
    await setStoredJson(key, { ...preferences, secretReward: true, updatedAt: Date.now() });
    res.json({ ok: true, secretReward: true });
  });

  app.get("/api/auth/me", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    try {
      const hasCookie = Boolean(cookieValue(req, "molly_session"));
      const session = await getSession(req);
      console.info("[MOLLY][AUTH][ME]", {
        hasSessionCookie: hasCookie,
        authenticated: Boolean(session),
        userId: session?.user?.id || null,
        managedGuilds: session?.managedGuildIds?.length || 0,
        databaseReady: isDatabaseReady()
      });
      if (!session) return res.json({ authenticated: false });
      return res.json({ authenticated: true, user: session.user, csrfToken: session.csrfToken });
    } catch (error) {
      console.error("[MOLLY][AUTH][ME][ERROR]", { name: error.name, message: error.message, databaseReady: isDatabaseReady() });
      return res.status(503).json({ authenticated: false, error: "No pudimos recuperar tu sesión. Intentá recargar en unos segundos." });
    }
  });

  app.post("/api/auth/logout", async (req, res) => {
    try {
      const session = await getSession(req);
      if (session) {
        if (!requireCsrf(req, res, session)) return;
        const sessions = await loadSessions();
        delete sessions[session.key];
        await saveSessions();
      }
      clearSessionCookie(res, secureRequest(req));
      return res.json({ ok: true });
    } catch (error) {
      console.error("[MOLLY][AUTH][LOGOUT][ERROR]", { name: error.name, message: error.message });
      clearSessionCookie(res, secureRequest(req));
      return res.status(503).json({ error: "No pudimos cerrar la sesión en el servidor. Volvé a intentarlo." });
    }
  });

  app.get("/api/dashboard/guilds", requireSession, async (req, res) => {
    const userId = req.mollySession?.user?.id || null;
    try {
      const session = req.mollySession || {};
      const legacyIds = Array.isArray(session.managedGuildIds) ? session.managedGuildIds : [];
      const metadata = Array.isArray(session.managedGuilds) ? session.managedGuilds : [];
      const byId = new Map(metadata.map(item => [String(item.id), item]));
      for (const id of legacyIds) if (!byId.has(String(id))) byId.set(String(id), { id: String(id), name: "Servidor · " + String(id).slice(-4), icon: null, nameUnavailable: true });
      const allowed = [...byId.values()].filter(item => snowflake(String(item.id)));
      console.info("[MOLLY][DASHBOARD][GUILDS] Solicitud", {
        userId, allowedCount: allowed.length,
        botReady: Boolean(client?.isReady?.()),
        cachedGuilds: client?.guilds?.cache?.size ?? null
      });
      if (!client?.guilds?.cache) {
        return res.status(503).json({ error: "Molly todavía está conectándose a Discord. Esperá unos segundos y recargá el dashboard." });
      }
      const guilds = [];
      for (const item of allowed) {
        const guildId = String(item.id);
        let guild = client.guilds.cache.get(guildId) || null;
        if (!guild && client.isReady?.()) {
          try { guild = await client.guilds.fetch(guildId, { force: true }); }
          catch (fetchError) {
            console.info("[MOLLY][DASHBOARD][GUILDS][NOT_INSTALLED]", { guildId, code: fetchError.code || null });
          }
        }
        const icon = guild?.icon
          ? guild.iconURL({ size: 128 })
          : item.icon ? "https://cdn.discordapp.com/icons/" + guildId + "/" + item.icon + ".png?size=128" : null;
        const clientId = process.env.DISCORD_CLIENT_ID || client.user?.id;
        const invitePermissions =
          PermissionFlagsBits.ViewChannel |
          PermissionFlagsBits.SendMessages |
          PermissionFlagsBits.EmbedLinks |
          PermissionFlagsBits.ReadMessageHistory |
          PermissionFlagsBits.AttachFiles |
          PermissionFlagsBits.ManageChannels |
          PermissionFlagsBits.ManageMessages |
          PermissionFlagsBits.ManageRoles |
          PermissionFlagsBits.KickMembers |
          PermissionFlagsBits.BanMembers |
          PermissionFlagsBits.ModerateMembers;
        const inviteUrl = clientId
          ? "https://discord.com/oauth2/authorize?" + new URLSearchParams({
              client_id: clientId,
              scope: "bot applications.commands",
              permissions: String(invitePermissions),
            }).toString()
          : null;
        guilds.push({
          id: guildId,
          name: String(guild?.name || (item.nameUnavailable ? item.name : item.name) || ("Servidor · " + guildId.slice(-4))),
          nameUnavailable: Boolean(!guild?.name && item.nameUnavailable),
          icon: icon || "https://cdn.discordapp.com/embed/avatars/" + (Number(guildId.slice(-1)) % 6) + ".png",
          memberCount: Number.isFinite(guild?.memberCount) ? guild.memberCount : 0,
          installed: Boolean(guild),
          inviteUrl
        });
      }
      console.info("[MOLLY][DASHBOARD][GUILDS] Resultado", {
        userId, returnedCount: guilds.length,
        installedCount: guilds.filter(g => g.installed).length,
        inviteCount: guilds.filter(g => !g.installed).length
      });
      res.setHeader("Cache-Control", "no-store, private");
      return res.json({
        guilds,
        diagnostics: {
          discordAuthorizedCount: allowed.length,
          botAvailableCount: guilds.filter(g => g.installed).length,
          unavailableCount: guilds.filter(g => !g.installed).length
        }
      });
    } catch (error) {
      console.error("[MOLLY][DASHBOARD][GUILDS][ERROR]", {
        name: error.name, message: error.message, stack: error.stack, userId
      });
      return res.status(500).json({ error: "Error interno al preparar la lista de servidores. Revisá los registros [MOLLY][DASHBOARD][GUILDS][ERROR] en Render." });
    }
  });

  app.get("/api/dashboard/:guildId/overview", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No podés administrar este servidor." });
    try {
      const member = await guild.members.fetch(req.mollySession.user.id).catch(() => null);
      if (!member) return res.status(403).json({ error: "No pudimos consultar tu miembro en este servidor." });
      const profile = getProfile(req.mollySession.user.id);
      const rank = profile?.guildStats?.[guild.id] || { level: 0, xp: 0 };
      const metrics = await loadMetrics();
      const guildMetrics = metrics.guilds[guild.id] || { days: {}, firstTrackedAt: Date.now() };
      const today = new Date();
      const series = [];
      for (let offset = 13; offset >= 0; offset--) {
        const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
        const key = date.toISOString().slice(0, 10);
        series.push({ date: key, ...(guildMetrics.days[key] || { messages: 0, joins: 0, leaves: 0, bumps: 0 }) });
      }
      return res.json({
        guild: { id: guild.id, name: guild.name, icon: guild.iconURL({ size: 256 }), ownerId: guild.ownerId, createdAt: guild.createdTimestamp, memberCount: guild.memberCount, channelCount: guild.channels.cache.size, roleCount: guild.roles.cache.size, boostCount: guild.premiumSubscriptionCount || 0, verificationLevel: guild.verificationLevel },
        user: { id: member.id, username: member.user.globalName || member.user.username, avatar: member.displayAvatarURL({ size: 128 }), level: Number(rank.level) || 0, xp: Number(rank.xp) || 0, highestRole: member.roles.highest?.name || "@everyone", highestRoleColor: member.roles.highest?.hexColor || "#99aab5", joinedAt: member.joinedTimestamp || null },
        metrics: series, firstTrackedAt: guildMetrics.firstTrackedAt || null,
        statsNotice: "Las estadísticas históricas comienzan a recopilarse desde que se activa esta versión. Los días anteriores pueden aparecer en cero."
      });
    } catch (error) {
      console.error("[MOLLY][DASHBOARD][OVERVIEW][ERROR]", { guildId: guild.id, message: error.message });
      return res.status(500).json({ error: "No se pudo cargar la información del servidor." });
    }
  });

  app.get("/api/dashboard/:guildId/settings", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No tenés permisos de administración o Molly no está en ese servidor." });
    const config = await getStoredJson("community-config.json", {});
    res.json({
      guild: { id: guild.id, name: guild.name },
      chatRevival: {
        enabled: config.chatRevival?.enabled !== false,
        channelId: config.chatRevival?.channelIds?.[guild.id] || "",
        roleId: config.chatRevival?.roleId || "",
        inactiveMinutes: Number(config.chatRevival?.inactiveMinutes) || 90,
        message: config.chatRevival?.message || ""
      },
      bump: {
        enabled: config.bump?.enabled !== false,
        reminderMinutes: Number(config.bump?.reminderMinutes) || 120,
        message: config.bump?.message || ""
      }
    });
  });

  app.put("/api/dashboard/:guildId/settings", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No tenés permisos de administración o Molly no está en ese servidor." });
    if (!isDatabaseReady()) return res.status(503).json({ error: "La base de datos no está disponible." });
    const body = req.body || {};
    const config = await getStoredJson("community-config.json", {});
    config.chatRevival ||= {}; config.chatRevival.channelIds ||= {}; config.bump ||= {};
    const channelId = String(body.chatRevival?.channelId || "");
    const roleId = String(body.chatRevival?.roleId || "");
    if (channelId) {
      if (!snowflake(channelId)) return res.status(400).json({ error: "El ID del canal no es válido." });
      const channel = await guild.channels.fetch(channelId).catch(() => null);
      if (!channel || !channel.isTextBased() || channel.type === ChannelType.GuildVoice) return res.status(400).json({ error: "Elegí un canal de texto de este servidor." });
    }
    if (roleId) {
      if (!snowflake(roleId) || !await guild.roles.fetch(roleId).catch(() => null)) return res.status(400).json({ error: "El rol no pertenece a este servidor." });
    }
    const revival = body.chatRevival || {};
    const bump = body.bump || {};
    const minutes = Number(revival.inactiveMinutes);
    const bumpMinutes = Number(bump.reminderMinutes);
    if (revival.inactiveMinutes !== undefined && (!Number.isInteger(minutes) || minutes < 10 || minutes > 10080)) return res.status(400).json({ error: "La inactividad debe estar entre 10 y 10080 minutos." });
    if (bump.reminderMinutes !== undefined && (!Number.isInteger(bumpMinutes) || bumpMinutes < 15 || bumpMinutes > 10080)) return res.status(400).json({ error: "El recordatorio debe estar entre 15 y 10080 minutos." });
    if (revival.message !== undefined) config.chatRevival.message = safeMultilineText(revival.message, 500);
    if (revival.enabled !== undefined) config.chatRevival.enabled = Boolean(revival.enabled);
    if (revival.inactiveMinutes !== undefined) config.chatRevival.inactiveMinutes = minutes;
    if (channelId) config.chatRevival.channelIds[guild.id] = channelId; else if (revival.channelId === "") delete config.chatRevival.channelIds[guild.id];
    if (roleId) config.chatRevival.roleId = roleId;
    if (bump.enabled !== undefined) config.bump.enabled = Boolean(bump.enabled);
    if (bump.reminderMinutes !== undefined) config.bump.reminderMinutes = bumpMinutes;
    if (bump.message !== undefined) config.bump.message = safeMultilineText(bump.message, 500);
    await updateWebCommunitySettings(guild.id, { chatRevival: revival, bump });
    res.json({ ok: true, message: "Configuración guardada." });
  });

  app.get("/api/dashboard/:guildId/embeds", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "Molly debe estar instalada y necesitás permisos de administración." });
    return res.json({ embeds: getSavedEmbeds(guild.id) });
  });

  app.post("/api/dashboard/:guildId/embeds", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "Molly debe estar instalada y necesitás permisos de administración." });
    const body = req.body || {};
    const name = safeText(body.name, 80);
    const color = String(body.color || "E8A8D8").replace(/^#/, "");
    const image = safeText(body.image, 1000);
    const thumbnail = safeText(body.thumbnail, 1000);
    const footer = safeText(body.footer, 2048);
    const rawButtons = Array.isArray(body.buttons) ? body.buttons : [];
    if (!name) return res.status(400).json({ error: "Poné un nombre para guardar el embed." });
    if (!/^[0-9a-fA-F]{6}$/.test(color)) return res.status(400).json({ error: "El color debe ser hexadecimal." });
    if ([image, thumbnail].some(url => url && !validHttps(url))) return res.status(400).json({ error: "Las imágenes deben utilizar HTTPS." });
    if (rawButtons.length > 5) return res.status(400).json({ error: "Cada embed puede tener hasta 5 botones." });
    const buttons = [];
    for (const [index, item] of rawButtons.entries()) {
      const action = String(item?.action || "channel");
      const style = String(item?.style || "primary");
      const label = safeText(item?.label || "Abrir", 80);
      if (!label || !["channel", "url", "ephemeral_embed", "ephemeral_embeds", "message", "dm"].includes(action) || !["primary", "secondary", "success"].includes(style)) return res.status(400).json({ error: "Revisá la configuración de uno de los botones." });
      const button = { id: String(index), label, action, style, channelId: "", url: "", embedId: "", embedIds: [], message: "" };
      if (action === "channel") {
        button.channelId = String(item.channelId || "");
        const target = snowflake(button.channelId) ? await guild.channels.fetch(button.channelId).catch(() => null) : null;
        if (!target || !target.isTextBased() || target.type === ChannelType.GuildVoice) return res.status(400).json({ error: "Uno de los botones apunta a un canal no válido de este servidor." });
      } else if (action === "url") {
        button.url = safeText(item.url, 1000);
        if (!validHttps(button.url)) return res.status(400).json({ error: "Los botones web necesitan una URL HTTPS válida." });
      } else if (action === "message" || action === "dm") {
        button.message = safeMultilineText(item.message, 1900);
        if (!button.message) return res.status(400).json({ error: "Escribí el mensaje que enviará este botón." });
      } else if (action === "ephemeral_embed") {
        button.embedId = String(item.embedId || "");
        if (!getSavedEmbeds(guild.id).some(embed => embed.id === button.embedId)) return res.status(400).json({ error: "Elegí un embed guardado para la respuesta privada." });
      } else {
        button.embedIds = Array.isArray(item.embedIds) ? item.embedIds.map(String).slice(0, 10) : [];
        if (!button.embedIds.length || button.embedIds.some(id => !getSavedEmbeds(guild.id).some(embed => embed.id === id))) return res.status(400).json({ error: "Elegí uno o varios embeds guardados para la respuesta privada." });
      }
      buttons.push(button);
    }
    const saved = saveEmbedTemplate(guild.id, name, { title: safeText(body.title, 256), description: safeMultilineText(body.description, 4096), color, image, thumbnail, footer, buttons });
    if (!saved) return res.status(400).json({ error: "No se pudo guardar. Puede que hayas alcanzado el límite de 50 embeds." });
    return res.json({ ok: true, embed: saved, embeds: getSavedEmbeds(guild.id) });
  });

  app.post("/api/dashboard/:guildId/embeds/:embedId/send", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "Molly debe estar instalada y necesitás permisos de administración." });
    const saved = getSavedEmbeds(guild.id).find(item => item.id === req.params.embedId);
    if (!saved) return res.status(404).json({ error: "No encontré ese embed guardado." });
    const channelId = String(req.body?.channelId || "");
    if (!snowflake(channelId)) return res.status(400).json({ error: "Indicá un ID de canal válido." });
    const channel = await guild.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased() || channel.type === ChannelType.GuildVoice) return res.status(400).json({ error: "Elegí un canal de texto de este servidor." });
    const bot = await guild.members.fetchMe();
    if (!channel.permissionsFor(bot)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) return res.status(403).json({ error: "Molly no tiene permisos para publicar embeds en ese canal." });
    const embed = new EmbedBuilder().setColor(Number.parseInt(saved.color || "E8A8D8", 16) || 0xE8A8D8);
    if (saved.title) embed.setTitle(applyCommunityPlaceholders(saved.title, guild, channel).slice(0, 256));
    if (saved.description) embed.setDescription(applyCommunityPlaceholders(saved.description, guild, channel).slice(0, 4096));
    if (saved.image) embed.setImage(saved.image);
    if (saved.thumbnail) embed.setThumbnail(saved.thumbnail);
    if (saved.footer) embed.setFooter({ text: applyCommunityPlaceholders(saved.footer, guild, channel).slice(0, 2048) });
    const rows = [];
    if (Array.isArray(saved.buttons) && saved.buttons.length) {
      const row = new ActionRowBuilder();
      for (const [index, item] of saved.buttons.slice(0, 5).entries()) {
        const styles = { primary: ButtonStyle.Primary, secondary: ButtonStyle.Secondary, success: ButtonStyle.Success };
        const button = new ButtonBuilder().setLabel(item.label || "Abrir");
        if (item.action === "url") button.setStyle(ButtonStyle.Link).setURL(item.url);
        else if (item.action === "channel") button.setStyle(ButtonStyle.Link).setURL("https://discord.com/channels/" + guild.id + "/" + item.channelId);
        else button.setStyle(styles[item.style] || ButtonStyle.Primary).setCustomId("molly:embed:" + saved.id + ":" + index);
        row.addComponents(button);
      }
      rows.push(row);
    }
    await channel.send({ embeds: [embed], components: rows, allowedMentions: { parse: [] } });
    return res.json({ ok: true, channelId: channel.id });
  });

  app.get("/api/dashboard/:guildId/tickets", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "Molly debe estar instalada y necesitás permisos de administración." });
    return res.json(getTicketDashboardSettings(guild.id));
  });

  app.put("/api/dashboard/:guildId/tickets", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "Molly debe estar instalada y necesitás permisos de administración." });
    const body = req.body || {}, patch = {};
    for (const key of ["panelChannelId", "logsChannelId"]) {
      if (body[key] === undefined) continue;
      const id = String(body[key] || "");
      if (id) { if (!snowflake(id)) return res.status(400).json({ error: "El ID del canal no es válido." }); const ch = await guild.channels.fetch(id).catch(() => null); if (!ch?.isTextBased() || ch.type === ChannelType.GuildVoice) return res.status(400).json({ error: "Elegí un canal de texto de este servidor." }); }
      patch[key] = id;
    }
    if (body.categoryId !== undefined) { const id = String(body.categoryId || ""); if (id) { if (!snowflake(id)) return res.status(400).json({ error: "El ID de categoría no es válido." }); const ch = await guild.channels.fetch(id).catch(() => null); if (ch?.type !== ChannelType.GuildCategory) return res.status(400).json({ error: "Elegí una categoría de este servidor." }); } patch.categoryId = id; }
    if (body.supportRoleIds !== undefined) { if (!Array.isArray(body.supportRoleIds) || body.supportRoleIds.length > 5) return res.status(400).json({ error: "Podés elegir hasta 5 roles de soporte." }); for (const id of body.supportRoleIds) if (!snowflake(String(id)) || !await guild.roles.fetch(String(id)).catch(() => null)) return res.status(400).json({ error: "Uno de los roles no pertenece a este servidor." }); patch.supportRoleIds = body.supportRoleIds; }
    if (body.nameFormat !== undefined) { if (!["number", "username", "number_username", "ticket_de_username"].includes(body.nameFormat)) return res.status(400).json({ error: "El formato de nombre no es válido." }); patch.nameFormat = body.nameFormat; }
    for (const key of ["panelEmbedKey", "ticketEmbedKey"]) if (body[key] !== undefined) { const id = String(body[key] || ""); if (id && !getSavedEmbeds(guild.id).some(item => item.id === id)) return res.status(400).json({ error: "No encontré uno de los embeds seleccionados." }); patch[key] = id; }
    if (body.types !== undefined) { if (!body.types || typeof body.types !== "object" || Array.isArray(body.types)) return res.status(400).json({ error: "Los tipos de tickets no son válidos." }); patch.types = body.types; }
    try { return res.json({ ok: true, settings: await updateTicketDashboardSettings(guild.id, patch) }); }
    catch (error) { console.error("[MOLLY][DASHBOARD][TICKETS][ERROR]", { guildId: guild.id, message: error.message }); return res.status(500).json({ error: error.message || "No se pudo guardar la configuración de tickets." }); }
  });

  app.post("/api/dashboard/:guildId/tickets/publish", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "Molly debe estar instalada y necesitás permisos de administración." });
    try { return res.json({ ok: true, panel: await publishTicketDashboardPanel(guild) }); }
    catch (error) { return res.status(400).json({ error: error.message || "No se pudo publicar el panel de tickets." }); }
  });
  app.get("/api/dashboard/:guildId/welcome", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "Molly debe estar instalada y necesitás permisos de administración." });
    res.setHeader("Cache-Control", "no-store, private");
    return res.json(getWebGuildEventSettings(guild.id));
  });

  app.put("/api/dashboard/:guildId/welcome", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "Molly debe estar instalada y necesitás permisos de administración." });
    if (!isDatabaseReady()) return res.status(503).json({ error: "La base de datos no está disponible." });
    const body = req.body || {};
    const patch = {};
    if (body.welcomeMode !== undefined) {
      if (!["public", "private", "both"].includes(body.welcomeMode)) return res.status(400).json({ error: "La modalidad de bienvenida no es válida." });
      patch.welcomeMode = body.welcomeMode;
    }
    if (body.welcomeChannelId !== undefined) {
      const id = String(body.welcomeChannelId || "");
      if (id) {
        if (!snowflake(id)) return res.status(400).json({ error: "El ID del canal no es válido." });
        const channel = await guild.channels.fetch(id).catch(() => null);
        if (!channel?.isTextBased() || channel.type === ChannelType.GuildVoice) return res.status(400).json({ error: "Elegí un canal de texto de este servidor." });
      }
      patch.welcomeChannelId = id;
    }
    if (body.welcomeRoleId !== undefined) {
      const id = String(body.welcomeRoleId || "");
      if (id && (!snowflake(id) || !await guild.roles.fetch(id).catch(() => null))) return res.status(400).json({ error: "El rol no pertenece a este servidor." });
      patch.welcomeRoleId = id;
    }
    for (const [key, max] of [["welcomeMessage", 1800], ["welcomeDmMessage", 1800], ["welcomeEmbedTitle", 256], ["welcomeEmbedDescription", 4096], ["welcomeEmbedImage", 1000]]) {
      if (body[key] !== undefined) patch[key] = safeText(body[key], max);
    }
    if (body.welcomeEmbedColor !== undefined) {
      const color = String(body.welcomeEmbedColor).replace(/^#/, "");
      if (!/^[0-9a-fA-F]{6}$/.test(color)) return res.status(400).json({ error: "El color del embed debe ser hexadecimal." });
      patch.welcomeEmbedColor = color;
    }
    if (patch.welcomeEmbedImage && !validHttps(patch.welcomeEmbedImage)) return res.status(400).json({ error: "La imagen debe utilizar un enlace HTTPS." });
    try {
      const settings = await updateWebGuildEventSettings(guild.id, patch);
      return res.json({ ok: true, settings });
    } catch (error) {
      console.error("[MOLLY][DASHBOARD][WELCOME][ERROR]", { guildId: guild.id, message: error.message });
      return res.status(500).json({ error: "No se pudo guardar la configuración de bienvenida." });
    }
  });
  app.get("/api/dashboard/:guildId/community", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No podés administrar este servidor ahora." });
    res.setHeader("Cache-Control", "no-store, private");
    return res.json(getWebGuildEventSettings(guild.id));
  });

  app.put("/api/dashboard/:guildId/community", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No podés administrar este servidor ahora." });
    if (!isDatabaseReady()) return res.status(503).json({ error: "No pudimos guardar los cambios. Intentá de nuevo en un momento." });
    const body = req.body || {}, patch = {};
    const channelKeys = ["welcomeChannelId", "goodbyeChannelId", "boostChannelId", "logChannelId"];
    const roleKeys = ["welcomeRoleId", "goodbyeRoleId", "boostRoleId"];
    for (const key of channelKeys) {
      if (body[key] === undefined) continue;
      const id = String(body[key] || "");
      if (id) {
        if (!snowflake(id)) return res.status(400).json({ error: "Revisá el canal seleccionado." });
        const ch = await guild.channels.fetch(id).catch(() => null);
        if (!ch?.isTextBased() || ch.type === ChannelType.GuildVoice) return res.status(400).json({ error: "Elegí un canal de texto de este servidor." });
      }
      patch[key] = id;
    }
    for (const key of roleKeys) {
      if (body[key] === undefined) continue;
      const id = String(body[key] || "");
      if (id && (!snowflake(id) || !await guild.roles.fetch(id).catch(() => null))) return res.status(400).json({ error: "Uno de los roles seleccionados no pertenece a este servidor." });
      patch[key] = id;
    }
    if (body.welcomeMode !== undefined) {
      if (!["public", "private", "both"].includes(body.welcomeMode)) return res.status(400).json({ error: "Elegí una modalidad de bienvenida válida." });
      patch.welcomeMode = body.welcomeMode;
    }
    const textKeys = ["welcomeMessage","welcomeDmMessage","welcomeEmbedTitle","welcomeEmbedDescription","welcomeDmEmbedTitle","welcomeDmEmbedDescription","goodbyeMessage","goodbyeEmbedTitle","goodbyeEmbedDescription","boostMessage","boostEmbedTitle","boostEmbedDescription"];
    for (const key of textKeys) if (body[key] !== undefined) { const max = key.toLowerCase().includes("description") ? 4096 : key.toLowerCase().includes("title") ? 256 : 1800; patch[key] = key.toLowerCase().includes("title") ? safeText(body[key], max) : safeMultilineText(body[key], max); }
    const imageKeys = ["welcomeEmbedImage","welcomeDmEmbedImage","goodbyeEmbedImage","boostEmbedImage"];
    for (const key of imageKeys) if (body[key] !== undefined) {
      const value = safeText(body[key], 1000);
      if (value && !validHttps(value)) return res.status(400).json({ error: "Las imágenes deben tener un enlace HTTPS." });
      patch[key] = value;
    }
    const colorKeys = ["welcomeEmbedColor","welcomeDmEmbedColor","goodbyeEmbedColor","boostEmbedColor"];
    for (const key of colorKeys) if (body[key] !== undefined) {
      const value = String(body[key]).replace(/^#/, "");
      if (!/^[0-9a-fA-F]{6}$/.test(value)) return res.status(400).json({ error: "Revisá el color del embed." });
      patch[key] = value;
    }
    const templateKeys = ["welcomeEmbedTemplateId","welcomeDmEmbedTemplateId","goodbyeEmbedTemplateId","boostEmbedTemplateId"];
    for (const key of templateKeys) if (body[key] !== undefined) {
      const value = String(body[key] || "");
      if (value && !getSavedEmbeds(guild.id).some(item => item.id === value)) return res.status(400).json({ error: "No encontramos una de las plantillas seleccionadas." });
      patch[key] = value;
    }
    try {
      const settings = await updateWebGuildEventSettings(guild.id, patch);
      return res.json({ ok: true, settings });
    } catch (error) {
      console.error("[MOLLY][DASHBOARD][COMMUNITY][ERROR]", { guildId: guild.id, message: error.message });
      return res.status(500).json({ error: "Oops, no pudimos guardar esos cambios. Intentá de nuevo." });
    }
  });



  app.post("/api/dashboard/:guildId/community/test", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No podés administrar este servidor ahora." });
    const event = String(req.body?.event || "");
    if (!["welcome", "welcomeDm", "goodbye", "boost", "logs"].includes(event)) return res.status(400).json({ error: "Seleccioná un evento válido." });
    try {
      const message = await sendCommunityEventTest(client, guild.id, event, req.mollySession.user.id);
      return res.json({ ok: true, message });
    } catch (error) {
      return res.status(400).json({ error: safeText(error.message || "No se pudo enviar la prueba.", 500) });
    }
  });

  // Comunidad pública de Molly: publicaciones, comentarios, reacciones y moderación.
  const COMMUNITY_KEY = "molly-community-feed-v1";
  let communityCache = null;
  let communityWrite = Promise.resolve();
  const communityRate = new Map();
  async function loadCommunity() {
    if (communityCache) return communityCache;
    const stored = await getStoredJson(COMMUNITY_KEY, { posts: {}, reports: [], moderationLog: [], moderatorIds: [] });
    communityCache = stored && typeof stored === "object" && stored.posts && typeof stored.posts === "object" ? stored : { posts: {}, reports: [], moderationLog: [], moderatorIds: [] };
    communityCache.reports = Array.isArray(communityCache.reports) ? communityCache.reports : [];
    communityCache.moderationLog = Array.isArray(communityCache.moderationLog) ? communityCache.moderationLog : [];
    communityCache.moderatorIds = [...new Set((Array.isArray(communityCache.moderatorIds) ? communityCache.moderatorIds : []).map(String).filter(snowflake))];
    return communityCache;
  }
  async function saveCommunity() {
    if (!isDatabaseReady()) throw new Error("La base de datos no está disponible.");
    const snapshot = structuredClone(communityCache || { posts: {} });
    communityWrite = communityWrite.catch(() => {}).then(() => setStoredJson(COMMUNITY_KEY, snapshot));
    await communityWrite;
  }
  async function isCommunityModerator(userId) {
    if (!userId) return false;
    const id = String(userId);
    if (isMollyDeveloper(id) || id === String(process.env.OWNER_ID || "")) return true;
    const data = await loadCommunity();
    return data.moderatorIds.includes(id);
  }
  function purgeExpiredCommunity(data) {
    const now = Date.now();
    let changed = false;
    for (const [id, post] of Object.entries(data.posts || {})) {
      if (post.deletedAt || now >= (Number(post.expiresAt) || Number(post.createdAt) + 86400000)) { delete data.posts[id]; changed = true; continue; }
      const before = (post.comments || []).length;
      post.comments = (post.comments || []).filter(comment => !comment.deletedAt && now < (Number(comment.expiresAt) || Number(comment.createdAt) + 86400000));
      if (post.comments.length !== before) changed = true;
    }
    return changed;
  }
  function socialAttachments(raw) {
    if (!Array.isArray(raw)) return [];
    if (raw.length > 5) throw new Error("Podés adjuntar hasta 5 archivos por publicación.");
    let total = 0;
    return raw.map(item => {
      const name = safeText(item?.name || "archivo", 100);
      const type = String(item?.type || "").toLowerCase();
      const data = String(item?.data || "");
      if (!/^(image\/(png|jpeg|webp|gif)|audio\/(mpeg|mp4|ogg|wav|webm)|video\/(mp4|webm)|application\/pdf|text\/plain)$/.test(type)) throw new Error("Tipo de archivo no compatible.");
      const match = data.match(/^data:([a-z0-9.+/-]+);base64,([a-z0-9+/=]+)$/i);
      if (!match || match[1].toLowerCase() !== type) throw new Error("Uno de los archivos adjuntos no es válido.");
      total += match[2].length;
      if (total > 7 * 1024 * 1024) throw new Error("El total de archivos no puede superar 5 MB.");
      return { name, type, data, size: Math.floor(match[2].length * 0.75) };
    });
  }
  function recordCommunityModeration(data, moderatorId, action, targetId, details = {}) {
    data.moderationLog ||= [];
    data.moderationLog.push({ id: crypto.randomUUID(), moderatorId: String(moderatorId), action, targetId: String(targetId), details, createdAt: Date.now() });
    if (data.moderationLog.length > 500) data.moderationLog.splice(0, data.moderationLog.length - 500);
  }
  function communityLimit(userId, action, max, windowMs) {
    const key = String(userId) + ":" + action;
    const now = Date.now();
    const recent = (communityRate.get(key) || []).filter(time => now - time < windowMs);
    if (recent.length >= max) return false;
    recent.push(now);
    communityRate.set(key, recent);
    return true;
  }
  function publicCommunityPost(post, viewerId = "") {
    const comments = Array.isArray(post.comments) ? post.comments : [];
    const reactions = post.reactions && typeof post.reactions === "object" ? post.reactions : {};
    return {
      id: post.id, text: post.text, category: post.category, pinned: post.pinned === true,
      attachments: Array.isArray(post.attachments) ? post.attachments : [], expiresAt: Number(post.expiresAt) || (Number(post.createdAt) + 86400000),
      author: post.author ? { ...post.author, id: post.authorId, avatarUrl: getSocialProfile(post.authorId).avatarUrl || post.author.avatarUrl } : null, authorId: post.authorId, createdAt: post.createdAt,
      reactionCount: Object.keys(reactions).length, reacted: Boolean(viewerId && reactions[viewerId]),
      comments: comments.filter(comment => !comment.deletedAt && Date.now() < (Number(comment.expiresAt) || (Number(comment.createdAt) + 86400000))).slice(-30).map(comment => ({ id: comment.id, text: comment.text, attachments: Array.isArray(comment.attachments) ? comment.attachments : [], author: comment.author ? { ...comment.author, id: comment.authorId, avatarUrl: getSocialProfile(comment.authorId).avatarUrl || comment.author.avatarUrl } : null, authorId: comment.authorId, createdAt: comment.createdAt }))
    };
  }
  app.get("/community", (_req, res) => res.redirect(301, "/social"));
  app.get("/api/community/posts", async (req, res) => {
    try {
      const data = await loadCommunity();
      if (purgeExpiredCommunity(data)) await saveCommunity();
      let viewerId = "";
      try { viewerId = (await getSession(req))?.user?.id || ""; } catch {}
      const posts = Object.values(data.posts).filter(post => !post.deletedAt && Date.now() < (Number(post.expiresAt) || (Number(post.createdAt) + 86400000)))
        .sort((a,b) => Number(b.pinned)-Number(a.pinned) || Number(b.createdAt)-Number(a.createdAt))
        .slice(0, 80).map(post => publicCommunityPost(post, viewerId));
      res.setHeader("Cache-Control", "no-store");
      const restriction = viewerId ? (data.socialRestrictions || []).find(item => item.userId === String(viewerId) && (item.type === "ban" || Number(item.until) > Date.now())) : null;
      return res.json({ posts, authenticated: Boolean(viewerId), viewerId, canModerate: await isCommunityModerator(viewerId), canManageModerators: isMollyDeveloper(viewerId), restriction: restriction ? { type: restriction.type, reason: restriction.reason, until: restriction.until || null } : null });
    } catch (error) {
      console.error("[MOLLY][COMMUNITY][READ]", error.message);
      return res.status(503).json({ error: "No se pudo cargar Comunidad. Intentá nuevamente." });
    }
  });
  app.post("/api/community/posts", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    if (!isDatabaseReady()) return res.status(503).json({ error: "La base de datos no está disponible." });
    const text = safeText(req.body?.text, 1200);
    const category = String(req.body?.category || "general");
    let attachments = [];
    try { attachments = socialAttachments(req.body?.attachments); } catch (error) { return res.status(400).json({ error: error.message }); }
    if (text.length < 2 && !attachments.length) return res.status(400).json({ error: "Escribí un mensaje o adjuntá un archivo." });
    if (!["general","updates","help","ideas"].includes(category)) return res.status(400).json({ error: "Elegí una categoría válida." });
    const userId = req.mollySession.user.id;
    const communityState = await loadCommunity();
    const restriction = (communityState.socialRestrictions || []).find(item => item.userId === String(userId) && (item.type === "ban" || Number(item.until) > Date.now()));
    if (restriction) return res.status(403).json({ error: restriction.type === "ban" ? "No tenés permitido usar Social por ahora." : "Tu acceso a Social está suspendido hasta " + new Date(restriction.until).toLocaleString("es-CO") + "." });
    if (!communityLimit(userId, "post", 8, 60 * 60 * 1000)) return res.status(429).json({ error: "Llegaste al límite temporal de publicaciones. Probá más tarde." });
    try {
      const data = await loadCommunity();
      const id = crypto.randomUUID();
      data.posts[id] = {
        id, text, category, authorId: userId,
        author: { ...publicUser(req.mollySession.user), avatarUrl: avatarUrl(req.mollySession.user) },
        createdAt: Date.now(), expiresAt: Date.now() + 86400000, attachments, pinned: false, comments: [], reactions: {}
      };
      await saveCommunity();
      return res.status(201).json({ ok: true, post: publicCommunityPost(data.posts[id], userId) });
    } catch (error) {
      console.error("[MOLLY][COMMUNITY][POST]", error.message);
      return res.status(503).json({ error: "No se pudo publicar. Intentá nuevamente." });
    }
  });
  app.post("/api/community/posts/:id/comments", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const text = safeText(req.body?.text, 500);
    if (text.length < 1) return res.status(400).json({ error: "Escribí un comentario." });
    const userId = req.mollySession.user.id;
    const communityState = await loadCommunity();
    const restriction = (communityState.socialRestrictions || []).find(item => item.userId === String(userId) && (item.type === "ban" || Number(item.until) > Date.now()));
    if (restriction) return res.status(403).json({ error: restriction.type === "ban" ? "No tenés permitido usar Social por ahora." : "Tu acceso a Social está suspendido hasta " + new Date(restriction.until).toLocaleString("es-CO") + "." });
    if (!communityLimit(userId, "comment", 30, 60 * 60 * 1000)) return res.status(429).json({ error: "Estás comentando muy rápido. Probá más tarde." });
    try {
      const data = await loadCommunity();
      const post = data.posts[String(req.params.id)];
      if (!post || post.deletedAt || Date.now() >= (Number(post.expiresAt) || Number(post.createdAt) + 86400000)) return res.status(404).json({ error: "La publicación ya no está disponible." });
      post.comments ||= [];
      if (post.comments.length >= 300) return res.status(400).json({ error: "Esta publicación alcanzó el límite de comentarios." });
      const comment = { id: crypto.randomUUID(), text, expiresAt: Date.now() + 86400000, authorId: userId, author: { ...publicUser(req.mollySession.user), avatarUrl: avatarUrl(req.mollySession.user) }, createdAt: Date.now() };
      post.comments.push(comment);
      await saveCommunity();
      return res.status(201).json({ ok: true, comment: { ...comment } });
    } catch (error) {
      console.error("[MOLLY][COMMUNITY][COMMENT]", error.message);
      return res.status(503).json({ error: "No se pudo guardar el comentario." });
    }
  });
  app.post("/api/community/posts/:id/report", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const userId = String(req.mollySession.user.id);
    const reason = safeText(req.body?.reason, 240);
    if (reason.length < 3) return res.status(400).json({ error: "Contanos brevemente qué debería revisar el equipo." });
    if (!communityLimit(userId, "report", 5, 60 * 60 * 1000)) return res.status(429).json({ error: "Alcanzaste el límite temporal de reportes." });
    try {
      const data = await loadCommunity();
      const post = data.posts[String(req.params.id)];
      if (!post || post.deletedAt || Date.now() >= (Number(post.expiresAt) || Number(post.createdAt) + 86400000)) return res.status(404).json({ error: "La publicación ya no está disponible." });
      if (String(post.authorId) === userId) return res.status(400).json({ error: "No podés reportar tu propia publicación." });
      data.reports ||= [];
      if (data.reports.some(item => item.postId === post.id && item.reporterId === userId && !item.resolvedAt)) return res.status(409).json({ error: "Ya enviaste un reporte sobre esta publicación." });
      const report = { id: crypto.randomUUID(), postId: post.id, reporterId: userId, reason, status: "open", createdAt: Date.now() };
      data.reports.push(report);
      await saveCommunity();
      return res.status(201).json({ ok: true, message: "Reporte enviado al equipo de moderación." });
    } catch (error) {
      console.error("[MOLLY][COMMUNITY][REPORT]", error.message);
      return res.status(503).json({ error: "No se pudo enviar el reporte." });
    }
  });
  app.get("/api/community/moderation/reports", requireSession, async (req, res) => {
    if (!await isCommunityModerator(req.mollySession.user.id)) return res.status(403).json({ error: "No tenés permisos de moderación." });
    try {
      const data = await loadCommunity();
      const reports = (data.reports || []).filter(item => !item.resolvedAt).sort((a,b) => Number(b.createdAt)-Number(a.createdAt)).slice(0,100).map(item => {
        const post = data.posts[item.postId];
        return { ...item, postText: post?.text || "Publicación eliminada", postAuthorId: post?.authorId || "", postDeleted: Boolean(post?.deletedAt) };
      });
      return res.json({ reports, moderationLog: (data.moderationLog || []).slice(-50).reverse() });
    } catch (error) {
      console.error("[MOLLY][COMMUNITY][MODERATION][READ]", error.message);
      return res.status(503).json({ error: "No se pudieron cargar los reportes." });
    }
  });
  app.get("/api/community/moderation/moderators", requireSession, async (req, res) => {
    if (!isMollyDeveloper(req.mollySession.user.id)) return res.status(403).json({ error: "Solo los desarrolladores de Molly pueden administrar los moderadores." });
    try {
      const data = await loadCommunity();
      const moderators = await Promise.all(data.moderatorIds.map(async id => {
        try {
          const user = await client.users.fetch(id);
          return { id, username: user.username, globalName: user.globalName || user.username, avatarUrl: user.displayAvatarURL({ size: 64, extension: "png" }) };
        } catch { return { id, username: "Usuario de Discord", globalName: "Usuario de Discord", avatarUrl: null }; }
      }));
      return res.json({ moderators });
    } catch (error) {
      console.error("[MOLLY][COMMUNITY][MODERATORS][READ]", error.message);
      return res.status(503).json({ error: "No se pudo cargar la lista de moderadores." });
    }
  });
  app.post("/api/community/moderation/moderators", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const developerId = String(req.mollySession.user.id);
    if (!isMollyDeveloper(developerId)) return res.status(403).json({ error: "Solo los desarrolladores de Molly pueden asignar insignias de moderador." });
    const targetId = String(req.body?.userId || "").trim();
    const action = String(req.body?.action || "");
    if (!snowflake(targetId)) return res.status(400).json({ error: "Ingresá un ID de usuario de Discord válido." });
    if (!["add", "remove"].includes(action)) return res.status(400).json({ error: "La acción de moderación no es válida." });
    if (isMollyDeveloper(targetId) || targetId === String(process.env.OWNER_ID || "")) {
      return res.status(400).json({ error: "Esta cuenta ya tiene permisos superiores y no necesita la insignia de moderador." });
    }
    if (action === "add" && !await client.users.fetch(targetId).catch(() => null)) {
      return res.status(404).json({ error: "No encontramos esa cuenta de Discord. Revisá el ID." });
    }
    try {
      const data = await loadCommunity();
      const current = new Set(data.moderatorIds);
      if (action === "add") {
        if (current.has(targetId)) return res.status(409).json({ error: "Esa persona ya tiene la insignia de moderador." });
        if (current.size >= 100) return res.status(400).json({ error: "Se alcanzó el máximo de 100 moderadores." });
        current.add(targetId);
      } else {
        if (!current.has(targetId)) return res.status(404).json({ error: "Ese usuario no tiene la insignia de moderador." });
        current.delete(targetId);
      }
      data.moderatorIds = [...current];
      recordCommunityModeration(data, developerId, action === "add" ? "grant_moderator" : "revoke_moderator", targetId);
      await saveCommunity();
      return res.json({ ok: true, action, moderatorIds: data.moderatorIds });
    } catch (error) {
      console.error("[MOLLY][COMMUNITY][MODERATORS][WRITE]", error.message);
      return res.status(503).json({ error: "No se pudo actualizar el equipo de moderación." });
    }
  });
  app.get("/api/community/moderation/announcements", requireSession, async (req, res) => {
    if (!await isCommunityModerator(req.mollySession.user.id)) return res.status(403).json({ error: "No tenés permisos de administración." });
    const data = await loadCommunity();
    return res.json({ announcements: (data.socialAnnouncements || []).slice().sort((a,b) => Number(b.createdAt)-Number(a.createdAt)).slice(0,50) });
  });
  app.post("/api/community/moderation/announcements", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const authorId = String(req.mollySession.user.id);
    if (!await isCommunityModerator(authorId)) return res.status(403).json({ error: "Solo administradores pueden publicar novedades internas." });
    const title = safeText(req.body?.title, 100), text = safeMultilineText(req.body?.text, 1200);
    if (!title || !text) return res.status(400).json({ error: "Completá el título y el contenido de la novedad." });
    const data = await loadCommunity(); data.socialAnnouncements ||= [];
    data.socialAnnouncements.push({ id: crypto.randomUUID(), title, text, authorId, author: safeText(req.mollySession.user.globalName || req.mollySession.user.username, 80), createdAt: Date.now() });
    data.socialAnnouncements = data.socialAnnouncements.slice(-100);
    recordCommunityModeration(data, authorId, "publish_social_announcement", data.socialAnnouncements.at(-1).id);
    await saveCommunity();
    return res.status(201).json({ ok: true });
  });
  app.get("/api/community/moderation/users", requireSession, async (req, res) => {
    if (!await isCommunityModerator(req.mollySession.user.id)) return res.status(403).json({ error: "No tenés permisos de moderación." });
    const data = await loadCommunity();
    const restrictions = (data.socialRestrictions || []).slice().sort((a,b) => Number(b.createdAt)-Number(a.createdAt)).slice(0,200);
    const users = await Promise.all(restrictions.map(async item => {
      try { const user = await client.users.fetch(item.userId); return { ...item, username: user.username, globalName: user.globalName || user.username, avatarUrl: user.displayAvatarURL({size:64,extension:"png"}) }; }
      catch { return { ...item, username: "Usuario de Discord", globalName: "Usuario de Discord", avatarUrl: null }; }
    }));
    return res.json({ restrictions: users });
  });
  app.post("/api/community/moderation/users", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const moderatorId = String(req.mollySession.user.id);
    if (!await isCommunityModerator(moderatorId)) return res.status(403).json({ error: "No tenés permisos de moderación." });
    const userId = String(req.body?.userId || "").trim(), action = String(req.body?.action || "");
    const reason = safeText(req.body?.reason || "Sin motivo indicado", 240);
    if (!snowflake(userId) || userId === moderatorId) return res.status(400).json({ error: "ID de usuario no válido." });
    if (!["ban", "suspend", "unsuspend", "unban"].includes(action)) return res.status(400).json({ error: "Acción no válida." });
    const durationHours = Number(req.body?.durationHours || 24);
    if (action === "suspend" && (!Number.isInteger(durationHours) || durationHours < 1 || durationHours > 8760)) return res.status(400).json({ error: "La suspensión debe durar entre 1 hora y 1 año." });
    try {
      const data = await loadCommunity(); data.socialRestrictions ||= [];
      data.socialRestrictions = data.socialRestrictions.filter(item => item.userId !== userId);
      if (action === "ban" || action === "suspend") data.socialRestrictions.push({ userId, type: action, reason, until: action === "suspend" ? Date.now() + durationHours * 3600000 : null, moderatorId, createdAt: Date.now() });
      recordCommunityModeration(data, moderatorId, "social_" + action, userId, { reason, durationHours: action === "suspend" ? durationHours : null });
      await saveCommunity(); return res.json({ ok: true, action });
    } catch { return res.status(503).json({ error: "No se pudo guardar la medida de moderación." }); }
  });
  app.post("/api/community/moderation/reports/:id/resolve", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const moderatorId = String(req.mollySession.user.id);
    if (!await isCommunityModerator(moderatorId)) return res.status(403).json({ error: "No tenés permisos de moderación." });
    try {
      const data = await loadCommunity();
      const report = (data.reports || []).find(item => item.id === String(req.params.id) && !item.resolvedAt);
      if (!report) return res.status(404).json({ error: "El reporte ya no está disponible." });
      const action = req.body?.action === "remove_post" ? "remove_post" : "dismiss";
      if (action === "remove_post") {
        const post = data.posts[report.postId];
        if (post && !post.deletedAt) { post.deletedAt = Date.now(); post.deletedBy = moderatorId; }
      }
      report.resolvedAt = Date.now();
      report.resolvedBy = moderatorId;
      report.resolution = action;
      recordCommunityModeration(data, moderatorId, action, report.postId, { reportId: report.id });
      await saveCommunity();
      return res.json({ ok: true, resolution: action });
    } catch (error) {
      console.error("[MOLLY][COMMUNITY][MODERATION][RESOLVE]", error.message);
      return res.status(503).json({ error: "No se pudo completar la acción de moderación." });
    }
  });
  app.delete("/api/community/posts/:id/comments/:commentId", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const moderatorId = String(req.mollySession.user.id);
    try {
      const data = await loadCommunity();
      const post = data.posts[String(req.params.id)];
      if (!post || post.deletedAt) return res.status(404).json({ error: "La publicación no está disponible." });
      const comment = (post.comments || []).find(item => item.id === String(req.params.commentId));
      if (!comment) return res.status(404).json({ error: "El comentario no existe." });
      if (String(comment.authorId) !== moderatorId && !(await isCommunityModerator(moderatorId))) return res.status(403).json({ error: "Solo quien escribió el comentario o el equipo de moderación puede eliminarlo." });
      comment.deletedAt = Date.now();
      comment.deletedBy = moderatorId;
      recordCommunityModeration(data, moderatorId, "delete_comment", comment.id, { postId: post.id });
      await saveCommunity();
      return res.json({ ok: true });
    } catch (error) {
      console.error("[MOLLY][COMMUNITY][COMMENT][DELETE]", error.message);
      return res.status(503).json({ error: "No se pudo eliminar el comentario." });
    }
  });
  app.post("/api/community/posts/:id/react", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    try {
      const data = await loadCommunity();
      const post = data.posts[String(req.params.id)];
      if (!post || post.deletedAt) return res.status(404).json({ error: "La publicación ya no está disponible." });
      post.reactions ||= {};
      const userId = req.mollySession.user.id;
      if (post.reactions[userId]) delete post.reactions[userId]; else post.reactions[userId] = "like";
      await saveCommunity();
      return res.json({ ok: true, reacted: Boolean(post.reactions[userId]), reactionCount: Object.keys(post.reactions).length });
    } catch (error) {
      console.error("[MOLLY][COMMUNITY][REACTION]", error.message);
      return res.status(503).json({ error: "No se pudo guardar la reacción." });
    }
  });
  app.delete("/api/community/posts/:id", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const data = await loadCommunity();
    const post = data.posts[String(req.params.id)];
    if (!post || post.deletedAt) return res.status(404).json({ error: "La publicación no existe." });
    const moderator = await isCommunityModerator(req.mollySession.user.id);
    if (post.authorId !== req.mollySession.user.id && !moderator) return res.status(403).json({ error: "Solo quien publicó o el equipo de Molly puede eliminar esto." });
    post.deletedAt = Date.now();
    post.deletedBy = req.mollySession.user.id;
    recordCommunityModeration(data, req.mollySession.user.id, "delete_post", post.id, { authorId: post.authorId });
    await saveCommunity();
    return res.json({ ok: true });
  });
  app.post("/api/community/posts/:id/pin", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    if (!await isCommunityModerator(req.mollySession.user.id)) return res.status(403).json({ error: "Solo el equipo de moderación puede destacar anuncios." });
    const data = await loadCommunity();
    const post = data.posts[String(req.params.id)];
    if (!post || post.deletedAt) return res.status(404).json({ error: "La publicación no existe." });
    post.pinned = !post.pinned;
    post.pinnedAt = post.pinned ? Date.now() : null;
    recordCommunityModeration(data, req.mollySession.user.id, post.pinned ? "pin_post" : "unpin_post", post.id);
    await saveCommunity();
    return res.json({ ok: true, pinned: post.pinned });
  });

  app.get("/api/fanarts", async (_req, res) => {
    const data = await loadFanarts();
    const items = Object.values(data.items).filter(item => item.status === "approved").map(item => ({ id: item.id, image: item.image, title: item.title, authorName: item.authorName, authorId: item.authorId, likes: Number(item.likes) || 0, dislikes: Number(item.dislikes) || 0, createdAt: item.createdAt, featured: false }));
    items.sort((a,b) => (b.likes-a.likes) || (a.dislikes-b.dislikes) || (b.createdAt-a.createdAt));
    if (items[0]) items[0].featured = true;
    res.setHeader("Cache-Control", "public, max-age=30");
    res.json({ fanarts: items, featured: items[0] || null });
  });

  app.post("/api/fanarts", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const title = safeText(req.body?.title || "Fanart de Molly", 80);
    const mime = String(req.body?.mime || "").toLowerCase();
    const raw = String(req.body?.imageData || "");
    const match = raw.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([a-z0-9+/=]+)$/i);
    if (!match || match[1].toLowerCase() !== mime || raw.length > 8_500_000) return res.status(400).json({ error: "Subí una imagen PNG, JPG, WEBP o GIF de hasta 6 MB." });
    const buffer = Buffer.from(match[2], "base64");
    if (!buffer.length || buffer.length > 6 * 1024 * 1024) return res.status(400).json({ error: "La imagen supera el límite de 6 MB." });
    const existingFanarts = await loadFanarts();
    const recentUploads = Object.values(existingFanarts.items).filter(item => item.authorId === req.mollySession.user.id && Date.now() - Number(item.createdAt || 0) < 24 * 60 * 60 * 1000).length;
    if (recentUploads >= 3) return res.status(429).json({ error: "Podés enviar hasta 3 fanarts cada 24 horas." });
    const storageId = process.env.MOLLY_IMAGE_CHANNEL_ID;
    if (!storageId) return res.status(503).json({ error: "El almacenamiento de imágenes todavía no está configurado." });
    try {
      const channel = await client.channels.fetch(storageId);
      if (!channel?.isTextBased?.()) return res.status(503).json({ error: "El canal de almacenamiento no está disponible." });
      const ext = { "image/png":"png", "image/jpeg":"jpg", "image/webp":"webp", "image/gif":"gif" }[mime];
      const fileName = "fanart-" + Date.now() + "-" + req.mollySession.user.id.slice(-5) + "." + ext;
      const message = await channel.send({ content: "🎨 Fanart enviado para revisión · " + req.mollySession.user.id, files: [{ attachment: buffer, name: fileName }] });
      const attachment = message.attachments.first();
      if (!attachment?.url) throw new Error("Discord no devolvió el archivo.");
      const data = await loadFanarts();
      const id = crypto.randomUUID();
      data.items[id] = { id, title, image: attachment.url.split("?")[0], authorId: req.mollySession.user.id, authorName: safeText(req.mollySession.user.globalName || req.mollySession.user.username, 64), likes: 0, dislikes: 0, votes: {}, status: "pending", createdAt: Date.now(), storageMessageId: message.id };
      await saveFanarts();
      return res.status(201).json({ ok: true, message: "¡Fanart enviado! Aparecerá públicamente después de la revisión." });
    } catch (error) {
      console.error("[MOLLY][FANART][UPLOAD][ERROR]", { message: error.message });
      return res.status(503).json({ error: "No se pudo guardar el fanart. Revisá el almacenamiento de imágenes." });
    }
  });

  app.post("/api/fanarts/:id/vote", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const type = String(req.body?.type || "");
    if (!["like","dislike"].includes(type)) return res.status(400).json({ error: "Voto no válido." });
    const data = await loadFanarts();
    const item = data.items[String(req.params.id)];
    if (!item || item.status !== "approved") return res.status(404).json({ error: "Ese fanart no está disponible." });
    const userId = req.mollySession.user.id;
    if (item.authorId === userId) return res.status(403).json({ error: "No podés votar tu propio fanart." });
    const previous = item.votes?.[userId];
    if (previous) return res.status(409).json({ error: "Solo podés votar una vez cada fanart." });
    item.votes ||= {};
    item.votes[userId] = type;
    if (type === "like") item.likes = (Number(item.likes)||0)+1;
    else item.dislikes = (Number(item.dislikes)||0)+1;
    await saveFanarts();
    return res.json({ ok: true, likes: item.likes, dislikes: item.dislikes });
  });

  app.get("/api/fanarts/moderation", requireSession, async (req, res) => {
    if (!isMollyDeveloper(req.mollySession.user.id)) return res.status(403).json({ error: "Solo el equipo de Molly puede moderar fanarts." });
    const data = await loadFanarts();
    return res.json({ pending: Object.values(data.items).filter(item => item.status === "pending") });
  });
  app.post("/api/fanarts/:id/moderate", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    if (!isMollyDeveloper(req.mollySession.user.id)) return res.status(403).json({ error: "Solo el equipo de Molly puede moderar fanarts." });
    const status = String(req.body?.status || "");
    if (!["approved","rejected"].includes(status)) return res.status(400).json({ error: "Estado no válido." });
    const data = await loadFanarts();
    const item = data.items[String(req.params.id)];
    if (!item) return res.status(404).json({ error: "No se encontró el fanart." });
    item.status = status;
    item.moderatedAt = Date.now();
    item.moderatedBy = req.mollySession.user.id;
    await saveFanarts();
    return res.json({ ok: true });
  });

  app.get("/api/servers/:guildId/bump-status", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No podés administrar este servidor ahora." });
    const directory = await loadDirectory();
    const item = directory.servers[guild.id];
    const lastBumpAt = Number(item?.lastBumpAt) || 0;
    const remainingMs = lastBumpAt ? Math.max(0, BUMP_COOLDOWN - (Date.now() - lastBumpAt)) : 0;
    return res.json({ registered: Boolean(item?.verifiedAt), bumpCount: Number(item?.bumpCount) || 0, lastBumpAt: lastBumpAt || null, remainingMs, nextBumpAt: lastBumpAt ? lastBumpAt + BUMP_COOLDOWN : null });
  });

  app.get("/api/servers", async (_req, res) => {
    const directory = await loadDirectory();
    const servers = Object.values(directory.servers).filter(item => item.verifiedAt && client.guilds.cache.has(item.guildId)).map(item => {
      const guild = client.guilds.cache.get(item.guildId);
      return {
        id: guild.id, name: guild.name, icon: guild.iconURL({ size: 128 }) || "https://cdn.discordapp.com/embed/avatars/" + (Number(guild.id.slice(-1)) % 6) + ".png",
        memberCount: guild.memberCount, description: item.description,
        invite: item.invite, tags: item.tags, category: item.category || "community", language: item.language || "es", website: item.website,
        banner: item.banner, bumpCount: item.bumpCount || 0, lastBumpAt: item.lastBumpAt || null, verifiedAt: item.verifiedAt || null
      };
    });
    servers.sort((a, b) => Number(b.lastBumpAt || 0) - Number(a.lastBumpAt || 0));
    res.json({ servers });
  });

  app.post("/api/servers/register", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, String(req.body?.guildId || ""));
    if (!guild) return res.status(403).json({ error: "No tenés permisos para registrar ese servidor, o Molly no está allí." });
    const directory = await loadDirectory();
    const current = directory.servers[guild.id] || {};
    const alreadyRegistered = Boolean(current.verifiedAt);
    directory.servers[guild.id] = {
      guildId: guild.id, ownerId: guild.ownerId,
      description: current.description || "¡Bienvenidos a nuestra comunidad!",
      invite: current.invite || "", tags: current.tags || [], category: current.category || "community", language: current.language || "es",
      website: current.website || "", banner: current.banner || "",
      bumpCount: current.bumpCount || 0, lastBumpAt: current.lastBumpAt || null,
      verifiedAt: current.verifiedAt || Date.now()
    };
    await saveDirectory();
    res.json({ ok: true, alreadyRegistered, server: { id: guild.id, name: guild.name } });
  });

  app.get("/api/servers/:guildId/manage", requireSession, async (req, res) => {
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No tenés permisos para administrar este servidor." });
    const directory = await loadDirectory();
    const item = directory.servers[guild.id];
    if (!item) return res.status(404).json({ error: "El servidor todavía no está registrado." });
    res.json({ description: item.description, invite: item.invite, website: item.website, banner: item.banner, tags: item.tags || [], category: item.category || "community", language: item.language || "es" });
  });

  app.put("/api/servers/:guildId", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No tenés permisos para editar este servidor." });
    const directory = await loadDirectory();
    const item = directory.servers[guild.id];
    if (!item) return res.status(404).json({ error: "Primero registrá este servidor en el directorio." });
    const body = req.body || {};
    const description = safeText(body.description, 500);
    const invite = safeText(body.invite, 250);
    const website = safeText(body.website, 250);
    const banner = safeText(body.banner, 500);
    const tags = Array.isArray(body.tags) ? body.tags.slice(0, 5).map(x => safeText(x, 24)).filter(Boolean) : [];
    const category = safeText(body.category || "community", 32).toLowerCase();
    const language = safeText(body.language || "es", 12).toLowerCase();
    const allowedCategories = ["community","gaming","anime","art","music","education","technology","roleplay","social","support","other"];
    if (!allowedCategories.includes(category)) return res.status(400).json({ error: "Elegí una categoría válida." });
    if (!/^[a-z]{2,3}(-[a-z]{2})?$/.test(language)) return res.status(400).json({ error: "El idioma debe ser un código corto, por ejemplo es o en." });
    if (invite && !validInvite(invite)) return res.status(400).json({ error: "La invitación debe ser un enlace oficial de Discord." });
    if (!validHttps(website) || !validHttps(banner)) return res.status(400).json({ error: "Los enlaces deben utilizar HTTPS." });
    if (banner && !/^https:\/\//i.test(banner)) return res.status(400).json({ error: "El banner debe usar HTTPS." });
    item.description = description;
    item.invite = invite;
    item.website = website;
    item.banner = banner;
    item.tags = [...new Set(tags)];
    item.category = category;
    item.language = language;
    await saveDirectory();
    res.json({ ok: true });
  });

  app.post("/api/servers/:guildId/bump", requireSession, async (req, res) => {
    if (!requireCsrf(req, res, req.mollySession)) return;
    const guild = await authorizeGuild(client, req.mollySession, req.params.guildId);
    if (!guild) return res.status(403).json({ error: "No podés hacer bump de este servidor desde esta cuenta." });
    const directory = await loadDirectory();
    const item = directory.servers[guild.id];
    if (!item || !item.verifiedAt) return res.status(404).json({ error: "Primero registrá este servidor en Molly Servers." });
    const result = await recordServerBump(guild.id, req.mollySession.user.id, "web");
    if (!result.ok && result.remainingMs) return res.status(429).json({ error: "Este servidor ya hizo bump. Podés volver a hacerlo en " + Math.ceil(result.remainingMs / 60000) + " minutos.", remainingMs: result.remainingMs });
    if (!result.ok) return res.status(503).json({ error: "Oops, no pudimos registrar el bump. Intentá de nuevo." });
    res.json({ ok: true, nextBumpAt: result.nextBumpAt });
  });
}

export async function recordServerMetric(guildId, type, amount = 1) { await addMetric(guildId, type, amount); }

export async function recordServerBump(guildId, userId, source = "discord") {
  if (!isDatabaseReady()) return { ok: false, error: "database_unavailable" };
  if (!snowflake(String(guildId))) return { ok: false, error: "invalid_guild" };
  const guild = portalClient?.guilds?.cache?.get(String(guildId));
  if (!guild) return { ok: false, error: "bot_not_in_server" };
  const directory = await loadDirectory();
  const item = directory.servers[String(guildId)];
  if (!item || !item.verifiedAt) return { ok: false, error: "not_registered" };
  const now = Date.now();
  const last = Number(item.lastBumpAt) || 0;
  const remainingMs = BUMP_COOLDOWN - (now - last);
  if (remainingMs > 0) return { ok: false, remainingMs };
  item.lastBumpAt = now;
  item.bumpCount = (Number(item.bumpCount) || 0) + 1;
  item.lastBumpSource = source === "web" ? "web" : "discord";
  item.lastBumpedBy = String(userId || "");
  await saveDirectory();
  await addMetric(guildId, "bumps", 1);
  return { ok: true, nextBumpAt: now + BUMP_COOLDOWN };
}
