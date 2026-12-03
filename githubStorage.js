// =========================================================
// ☁️ MOLLY • SISTEMA DE GUARDADO EN GITHUB
// =========================================================

import fs from "fs";
import crypto from "node:crypto";


// =========================================================
// ⚙️ CONFIGURACIÓN
// =========================================================

const PROFILE_PATH = "./profile.json";

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

const GITHUB_OWNER =
    process.env.GITHUB_OWNER || "michuucrac-max";

const GITHUB_REPO =
    process.env.GITHUB_REPO || "molly";

const GITHUB_BRANCH =
    process.env.GITHUB_BRANCH || "main";

const GITHUB_API =
    "https://api.github.com";

const FILE_PATH =
    "profile.json";

let dirty = false;
let syncing = false;
let profileRevision = 0;


// =========================================================
// 📡 HEADERS
// =========================================================

function getHeaders() {

    return {
        "Accept":
            "application/vnd.github+json",

        "Authorization":
            `Bearer ${GITHUB_TOKEN}`,

        "X-GitHub-Api-Version":
            "2022-11-28",

        "Content-Type":
            "application/json"
    };
}


// =========================================================
// 🔗 URL DEL ARCHIVO
// =========================================================

function getFileUrl() {

    return (
        `${GITHUB_API}/repos/` +
        `${GITHUB_OWNER}/` +
        `${GITHUB_REPO}/contents/` +
        `${FILE_PATH}`
    );
}


// =========================================================
// ☁️ DESCARGAR PROFILE.JSON DESDE GITHUB
// =========================================================

export async function loadProfileFromGitHub() {

    if (!GITHUB_TOKEN) {

        console.warn(
            "[MOLLY] ⚠️ GITHUB_TOKEN no configurado."
        );

        return null;
    }

    try {

        const response = await fetch(
            `${getFileUrl()}?ref=${encodeURIComponent(
                GITHUB_BRANCH
            )}`,
            {
                method: "GET",
                headers: getHeaders()
            }
        );


        if (response.status === 404) {

            console.log(
                "[MOLLY] ☁️ profile.json todavía no existe en GitHub."
            );

            return null;
        }


        if (!response.ok) {

            const text =
                await response.text();

            throw new Error(
                `GitHub GET ${response.status}: ${text}`
            );
        }


        const data =
            await response.json();


        const content =
            Buffer.from(
                data.content.replace(/\n/g, ""),
                "base64"
            ).toString("utf8");


        console.log(
            "[MOLLY] ☁️ profile.json descargado desde GitHub."
        );


        return {
            content,
            sha: data.sha
        };

    } catch (error) {

        console.error(
            "[MOLLY] ❌ Error leyendo profile.json desde GitHub:",
            error
        );

        return null;
    }
}


// =========================================================
// 💾 MARCAR DATOS COMO MODIFICADOS
// =========================================================

export function markProfileDirty() {
    dirty = true;
    profileRevision++;
}


// =========================================================
// ❓ COMPROBAR SI HAY CAMBIOS
// =========================================================

export function isProfileDirty() {

    return dirty;
}


// =========================================================
// ☁️ SUBIR PROFILE.JSON A GITHUB
// =========================================================

export async function flushProfileToGitHub() {

    if (!GITHUB_TOKEN) {
        return false;
    }

    if (!dirty) {
        return false;
    }

    if (syncing) {
        return false;
    }

    syncing = true;
    const revisionAtStart = profileRevision;

    try {

        if (!fs.existsSync(PROFILE_PATH)) {

            console.warn(
                "[MOLLY] ⚠️ No existe profile.json."
            );

            return false;
        }


        const content =
            fs.readFileSync(
                PROFILE_PATH,
                "utf8"
            );


        // =================================================
        // 🔎 OBTENER SHA ACTUAL
        // =================================================

        const remote =
            await loadProfileFromGitHub();


        // =================================================
        // 📦 DATOS PARA GITHUB
        // =================================================

        const body = {

            message:
                "💾 Mitty: actualización de perfiles",

            content:
                Buffer.from(
                    content,
                    "utf8"
                ).toString("base64"),

            branch:
                GITHUB_BRANCH
        };


        // =================================================
        // 🔐 SHA DEL ARCHIVO EXISTENTE
        // =================================================

        if (remote?.sha) {

            body.sha =
                remote.sha;
        }


        // =================================================
        // ☁️ SUBIR ARCHIVO
        // =================================================

        const response =
            await fetch(
                getFileUrl(),
                {
                    method: "PUT",

                    headers:
                        getHeaders(),

                    body:
                        JSON.stringify(body)
                }
            );


        if (!response.ok) {

            const text =
                await response.text();

            throw new Error(
                `GitHub PUT ${response.status}: ${text}`
            );
        }


        dirty = profileRevision !== revisionAtStart;


        console.log(
            "[MOLLY] ☁️✅ profile.json guardado en GitHub."
        );


        return true;

    } catch (error) {

        console.error(
            "[MOLLY] ❌ Error guardando profile.json en GitHub:",
            error
        );

        return false;

    } finally {

        syncing = false;
    }
}


// =========================================================
// 🚨 GUARDADO FORZADO
// =========================================================

export function forceProfileSave() {

    dirty = true;
}


// =========================================================
// 🖼️ SUBIR IMÁGENES A UN ALOJAMIENTO PÚBLICO PERMANENTE
// =========================================================

export async function uploadImageToGitHub(buffer, contentType = "image/png") {
    if (!GITHUB_TOKEN) {
        throw new Error("El almacenamiento permanente no está configurado: falta GITHUB_TOKEN.");
    }
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new Error("La imagen está vacía o no se pudo descargar.");
    }
    const mimeToExtension = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp",
        "image/gif": "gif",
        "image/avif": "avif"
    };
    const normalizedType = String(contentType || "").split(";")[0].trim().toLowerCase();
    const extension = mimeToExtension[normalizedType];
    if (!extension) {
        throw new Error("Formato no compatible. Usa PNG, JPG, WEBP, GIF o AVIF.");
    }
    if (buffer.length > 7 * 1024 * 1024) {
        throw new Error("La imagen supera el límite de 7 MB. Comprímela y vuelve a intentarlo.");
    }

    const fileName = Date.now() + "-" + crypto.randomUUID() + "." + extension;
    const filePath = "assets/images/" + fileName;
    const apiPath = filePath.split("/").map(encodeURIComponent).join("/");
    const endpoint = `${GITHUB_API}/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${apiPath}`;
    const response = await fetch(endpoint, {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify({
            message: "Molly: guardar imagen permanente",
            content: buffer.toString("base64"),
            branch: GITHUB_BRANCH
        })
    });
    if (!response.ok) {
        const detail = (await response.text()).slice(0, 500);
        throw new Error(`No se pudo guardar la imagen en GitHub (HTTP ${response.status}): ${detail}`);
    }
    return `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${GITHUB_BRANCH}/${filePath}`;
}
