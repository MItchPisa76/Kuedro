// The images uploaded to be printed on a figure (code.ts): made small, kept in this browser and on the server
// (/figures/images, SQLServer images-nt.js) for everyone. An image goes by its id, the start of the SHA-256 of its bytes.
import { jsonHeaders } from "../auth.js?v=966d3ed3c1";
import { DB_URL } from "../db.js?v=966d3ed3c1";
import { decodePrint } from "./code.js?v=966d3ed3c1";
const URL_IMAGES = DB_URL + "/figures/images";
const KEY = "kuedro.image.";
const SIDE_MAX = 512; // pixels of the longer side
const BYTES_MAX = 200_000; // the server takes 300,000
const TYPES = ["image/webp", "image/jpeg"]; // the first this browser writes; PNG in their place when it is small enough
const kept = new Map(); // also those the browser had no room for
function find(id) {
    if (kept.has(id))
        return kept.get(id);
    try {
        return JSON.parse(localStorage.getItem(KEY + id) ?? "null");
    }
    catch {
        return null;
    }
}
function keep(id, image) {
    kept.set(id, image);
    const write = () => localStorage.setItem(KEY + id, JSON.stringify(image));
    try {
        write();
    }
    catch {
        // no room: those of the server can be read again from there
        try {
            for (const key of Object.keys(localStorage))
                if (key.startsWith(KEY) && find(key.slice(KEY.length))?.sent)
                    localStorage.removeItem(key);
            write();
        }
        catch { /* only until the page is left */ }
    }
}
const open = (src) => new Promise((ok, no) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // so that a canvas with it can still be read
    img.onload = () => (img.naturalWidth ? ok(img) : no(new Error("empty image")));
    img.onerror = () => no(new Error("image not loaded"));
    img.src = src;
});
const loading = new Map();
/** The image with this id: the one kept here, else that of the server. */
export function loadPrintImage(id) {
    const there = loading.get(id);
    if (there)
        return there;
    const here = find(id), image = !here && DB_URL === "off" ? Promise.reject(new Error("no server")) : open(here?.data ?? `${URL_IMAGES}?id=${id}`);
    loading.set(id, image);
    image.catch(() => loading.delete(id)); // asked again the next time
    return image;
}
/** An image as a data: address, no larger than what is kept: PNG if it is small enough, else WebP, or JPEG when nothing in it is transparent. */
function shrink(img) {
    for (let side = SIDE_MAX; side >= 64; side = Math.round(side * 0.75)) {
        const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
        const g = canvas.getContext("2d");
        g.imageSmoothingQuality = "high";
        g.drawImage(img, 0, 0, canvas.width, canvas.height);
        const small = (data) => data.length * 0.75 <= BYTES_MAX;
        const png = canvas.toDataURL("image/png");
        if (small(png))
            return png;
        const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
        let solid = true;
        for (let i = 3; solid && i < data.length; i += 4)
            solid = data[i] === 255;
        for (const type of TYPES) {
            if (type === "image/jpeg" && !solid)
                continue;
            const other = canvas.toDataURL(type, 0.86);
            if (other.startsWith("data:" + type) && small(other))
                return other;
        }
    }
    throw new Error("image too large");
}
const bytesOf = (data) => Uint8Array.from(atob(data.slice(data.indexOf(",") + 1)), (c) => c.charCodeAt(0));
/** Takes an image chosen by the player: its id, kept here and still to be sent (sendPrintImage). It fails if the file is not an image. */
export async function addPrintImage(file) {
    const url = URL.createObjectURL(file);
    let data;
    try {
        data = shrink(await open(url));
    }
    finally {
        URL.revokeObjectURL(url);
    }
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytesOf(data)));
    const id = [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
    if (!find(id))
        keep(id, { data, sent: false });
    return id;
}
/** Sends an image kept here to the server; false if it did not take it. One that is not here is of the server already. */
export async function sendPrintImage(id) {
    const image = find(id);
    if (!image || image.sent)
        return true;
    if (DB_URL === "off")
        return false;
    try {
        const r = await fetch(URL_IMAGES, { method: "POST", headers: jsonHeaders(), body: JSON.stringify({ data: image.data }), signal: AbortSignal.timeout(30000) });
        if (!r.ok || (await r.json()).id !== id)
            return false;
        keep(id, { ...image, sent: true });
        return true;
    }
    catch {
        return false;
    }
}
/** Sends the images of a print (a code); false if one is not on the server. */
export async function sendPrintImages(code) {
    const ids = new Set((decodePrint(code) ?? []).map((p) => p.image).filter(Boolean));
    return (await Promise.all([...ids].map(sendPrintImage))).every(Boolean);
}
