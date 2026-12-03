import crypto from "node:crypto";
import { getStoredJson, setStoredJson, isDatabaseReady } from "./database.js";

const STORE_KEY = "molly-spotify-connection";
const SPOTIFY_API = "https://api.spotify.com/v1";
let currentTrack = null;
let pollTimer = null;
let accessToken = null;
let accessTokenExpiresAt = 0;
let polling = false;

function spotifyConfig() {
  return {
    clientId: process.env.SPOTIFY_CLIENT_ID,
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
    redirectUri: process.env.SPOTIFY_REDIRECT_URI
  };
}

function encryptionKey() {
  const secret = process.env.WEB_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("WEB_SESSION_SECRET no está configurada correctamente.");
  return crypto.scryptSync(secret, "molly-spotify-refresh-token-v1", 32);
}

function encryptToken(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return {
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: encrypted.toString("base64")
  };
}

function decryptToken(payload) {
  if (!payload?.iv || !payload?.tag || !payload?.data) throw new Error("No hay un refresh token Spotify válido guardado.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(payload.iv, "base64"));
  decipher.setAuthTag(Buffer.from(payload.tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(payload.data, "base64")),
    decipher.final()
  ]).toString("utf8");
}

function basicAuth(clientId, clientSecret) {
  return "Basic " + Buffer.from(clientId + ":" + clientSecret).toString("base64");
}

export function isSpotifyConfigured() {
  const config = spotifyConfig();
  return Boolean(config.clientId && config.clientSecret && config.redirectUri && process.env.WEB_SESSION_SECRET?.length >= 32);
}

export function getSpotifyCurrentTrack() {
  return currentTrack;
}

export async function getSpotifyConnectionStatus() {
  if (!isDatabaseReady()) return { configured: isSpotifyConfigured(), connected: false };
  const saved = await getStoredJson(STORE_KEY, null);
  return { configured: isSpotifyConfigured(), connected: Boolean(saved?.refreshToken), connectedAt: saved?.connectedAt || null };
}

export async function exchangeSpotifyCode(code) {
  const config = spotifyConfig();
  if (!isSpotifyConfigured()) throw new Error("Faltan las variables de Spotify o WEB_SESSION_SECRET.");
  if (!isDatabaseReady()) throw new Error("PostgreSQL no está disponible para guardar la conexión Spotify.");

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: basicAuth(config.clientId, config.clientSecret),
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: config.redirectUri
    })
  });
  if (!response.ok) throw new Error("Spotify rechazó la autorización (HTTP " + response.status + ").");
  const data = await response.json();
  if (!data.refresh_token || !data.access_token) throw new Error("Spotify no devolvió los tokens necesarios.");
  await setStoredJson(STORE_KEY, {
    refreshToken: encryptToken(data.refresh_token),
    connectedAt: Date.now(),
    scope: data.scope || "user-read-currently-playing"
  });
  accessToken = data.access_token;
  accessTokenExpiresAt = Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000;
  currentTrack = null;
  return true;
}

async function getAccessToken() {
  if (accessToken && accessTokenExpiresAt > Date.now() + 60_000) return accessToken;
  if (!isDatabaseReady()) return null;
  const config = spotifyConfig();
  if (!isSpotifyConfigured()) return null;

  const saved = await getStoredJson(STORE_KEY, null);
  if (!saved?.refreshToken) return null;
  const refreshToken = decryptToken(saved.refreshToken);
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: basicAuth(config.clientId, config.clientSecret),
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken })
  });
  if (!response.ok) {
    if (response.status === 400 || response.status === 401) {
      accessToken = null;
      accessTokenExpiresAt = 0;
    }
    throw new Error("No se pudo renovar el acceso Spotify (HTTP " + response.status + ").");
  }
  const data = await response.json();
  if (!data.access_token) throw new Error("Spotify no devolvió un nuevo access token.");
  accessToken = data.access_token;
  accessTokenExpiresAt = Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000;
  if (data.refresh_token) {
    await setStoredJson(STORE_KEY, {
      ...saved,
      refreshToken: encryptToken(data.refresh_token),
      refreshedAt: Date.now()
    });
  }
  return accessToken;
}

function normalizeTrack(item) {
  if (!item || item.type !== "track" || !item.name) return null;
  const artists = Array.isArray(item.artists) ? item.artists.map(artist => artist.name).filter(Boolean) : [];
  if (!artists.length) return null;
  return {
    name: String(item.name).slice(0, 90),
    artists: artists.join(", ").slice(0, 90)
  };
}

async function pollSpotify(client) {
  if (polling || !client?.user) return;
  polling = true;
  try {
    let token = await getAccessToken();
    if (!token) {
      currentTrack = null;
      return;
    }

    let response = await fetch(SPOTIFY_API + "/me/player/currently-playing", {
      headers: { Authorization: "Bearer " + token }
    });
    if (response.status === 401) {
      accessToken = null;
      accessTokenExpiresAt = 0;
      token = await getAccessToken();
      if (!token) {
        currentTrack = null;
        return;
      }
      response = await fetch(SPOTIFY_API + "/me/player/currently-playing", {
        headers: { Authorization: "Bearer " + token }
      });
    }

    if (response.status === 204) {
      currentTrack = null;
      return;
    }
    if (response.status === 429) return;
    if (!response.ok) {
      let detail = "";
      try { detail = (await response.text()).slice(0, 500); } catch {}
      const error = new Error("Spotify API respondió HTTP " + response.status + (detail ? " — " + detail : ""));
      error.status = response.status;
      throw error;
    }
    const data = await response.json();
    currentTrack = data.is_playing ? normalizeTrack(data.item) : null;
  } catch (error) {
    console.error("[MOLLY][SPOTIFY] No se pudo actualizar la canción:", error.message);
    if (/refresh token|No hay un refresh token/i.test(error.message)) currentTrack = null;
  } finally {
    polling = false;
  }
}

export function startSpotifyPresence(client) {
  if (pollTimer) clearInterval(pollTimer);
  if (!isSpotifyConfigured()) {
    console.warn("[MOLLY][SPOTIFY] Integración sin configurar; se mantiene la rotación habitual.");
    return;
  }
  const poll = () => pollSpotify(client);
  poll();
  pollTimer = setInterval(poll, 45_000);
  pollTimer.unref?.();
  console.log("[MOLLY][SPOTIFY] Consulta de reproducción iniciada.");
}
