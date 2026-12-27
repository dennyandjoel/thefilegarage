// api.js
// All calls to the Spring Boot backend live here. The frontend never talks to Clipdrop directly.

//const API_BASE = ""; 
 const API_BASE = location.hostname === "localhost" || location.hostname === "127.0.0.1" || location.hostname === "thefilegarage.onrender.com"
  ? ""
  : "https://thefilegarage.onrender.com";// same-origin: Spring Boot serves both the frontend and /api/*

// Clipdrop's documented max handled resolution is 5000px on the long edge.
// Images are downscaled once at upload time (see photostudio.js) to this cap, so every
// downstream step — preflight scan, presets, background removal,
// export — works off that single resized copy. No separate full-res original
// is kept.
const CLIPDROP_MAX_LONG_EDGE = 5000;

function downscaleDataUrlIfNeeded(imageDataUrl, maxLongEdge) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const longEdge = Math.max(img.width, img.height);
            if (longEdge <= maxLongEdge) {
                resolve(imageDataUrl); // already small enough, skip re-encoding
                return;
            }
            const scale = maxLongEdge / longEdge;
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", 0.92));
        };
        img.onerror = () => resolve(imageDataUrl); // fall back to original on decode failure
        img.src = imageDataUrl;
    });
}

// FingerprintJS: stable per-browser hash, used server-side (with IP) as the
// rate-limit key. Loaded once, cached, reused for every request.
let _fpPromise = null;
async function getClientFingerprint() {
    if (_fpPromise) return _fpPromise;
    _fpPromise = (async () => {
        try {
            const fp = await FingerprintJS.load();
            const result = await fp.get();
            return result.visitorId;
        } catch (_) {
            return "unknown"; // FingerprintJS blocked/unavailable: backend still falls back to IP alone.
        }
    })();
    return _fpPromise;
}

function dataUrlToBlob(dataUrl) {
    const [header, base64] = dataUrl.split(",");
    const mime = (header.match(/:(.*?);/) || [])[1] || "image/png";
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
}

async function handleApiResponse(response) {
    if (response.ok) return response;
    let message = `Cloud AI request failed (HTTP ${response.status}).`;
    try {
        const body = await response.json();
        if (body && body.error) message = body.error;
    } catch (_) {
        // Keep the status-based message when the server does not return JSON.
    }
    if (response.status === 429) throw new ApiError(message, "rate_limited");
    if (response.status === 503) throw new ApiError(message, "missing_key");
    if (response.status >= 500) throw new ApiError(message, "upstream_error");
    throw new ApiError(message, "invalid_request");
}

async function toJpegBlob(dataUrl) {
    const fail = () => new ApiError("This image format could not be converted. Please upload a JPG or PNG.", "invalid_request");
    const img = new Image();
    img.src = dataUrl;
    try { await img.decode(); } catch (_) { throw fail(); }
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";   // JPEG has no alpha: transparent areas would turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.94));
    if (!blob) throw fail();
    return blob;
}

class ApiError extends Error {
    constructor(message, kind) {
        super(message);
        this.kind = kind;
    }
}

// Requests are keyed by the exact source data URL. Successful cutouts are kept
// as Blobs so each caller receives its own object URL. In-flight requests are
// shared before another backend request can be started for the same source.
// Slightly above ClipdropService's 90s response + 10s connect timeouts on the server side.
function emitRateLimit(remaining, limit) {
    const rem = Number(remaining);
    const lim = Number(limit);
    if (!Number.isFinite(rem) || !Number.isFinite(lim)) return;
    window.dispatchEvent(new CustomEvent("ps:ratelimit", { detail: { remaining: rem, limit: lim } }));
}

function emitRateLimitFromHeaders(headers) {
    if (!headers) return;
    const rem = headers.get("X-RateLimit-Remaining");
    const lim = headers.get("X-RateLimit-Limit");
    if (rem !== null && lim !== null) emitRateLimit(rem, lim);
}

async function fetchRateLimitStatus() {
    try {
        const response = await fetch(`${API_BASE}/api/rate-limit`, {
            method: "GET",
            headers: { "X-Client-Fp": await getClientFingerprint() }
        });
        if (!response.ok) return null;
        const body = await response.json();
        if (body && body.remaining !== undefined && body.limit !== undefined) {
            emitRateLimit(body.remaining, body.limit);
            return { remaining: Number(body.remaining), limit: Number(body.limit) };
        }
        emitRateLimitFromHeaders(response.headers);
        return null;
    } catch (_) {
        return null;
    }
}

const REMOVE_BG_TIMEOUT_MS = 95000;
const backgroundRemovalCache = new Map();
const backgroundRemovalInFlight = new Map();

async function removeBackgroundCloud(imageDataUrl) {
    if (backgroundRemovalCache.has(imageDataUrl)) {
        console.info("[Clipdrop] reused cached cutout");
        return URL.createObjectURL(backgroundRemovalCache.get(imageDataUrl));
    }

    if (backgroundRemovalInFlight.has(imageDataUrl)) {
        console.info("[Clipdrop] reused in-flight request");
        const blob = await backgroundRemovalInFlight.get(imageDataUrl);
        return URL.createObjectURL(blob);
    }

    console.info("[Clipdrop] new background-removal request");
    const requestPromise = (async () => {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            console.error("[Clipdrop] No internet connection (offline).");
            throw new ApiError("No internet connection. Please check your network and try again.", "network");
        }
        const formData = new FormData();
        const controller = new AbortController();
        let abortReason = null;
        const onOffline = () => { abortReason = "offline"; controller.abort(); };
        const timer = setTimeout(() => { abortReason = "timeout"; controller.abort(); }, REMOVE_BG_TIMEOUT_MS);
        window.addEventListener("offline", onOffline);
        let response;
        try {
            let blob = dataUrlToBlob(imageDataUrl);
            // Clipdrop gets real PNG or JPEG only; WebP and others are re-encoded.
            if (blob.type !== "image/png" && blob.type !== "image/jpeg") blob = await toJpegBlob(imageDataUrl);
            // Preserve the existing multipart field and filename format.
            const ext = blob.type === "image/png" ? "png" : "jpg";
            formData.append("image", blob, `upload.${ext}`);
            response = await fetch(`${API_BASE}/api/remove-background`, { method: "POST", body: formData, signal: controller.signal, headers: { "X-Client-Fp": await getClientFingerprint() } });
            emitRateLimitFromHeaders(response.headers);
            await handleApiResponse(response);
            return await response.blob();   // a dropped/blocked response body is caught below too
        } catch (err) {
            if (abortReason === "timeout") {
                console.error("[Clipdrop] Background removal timed out after 95s and was cancelled.");
                throw new ApiError("Background removal timed out. Please try again.", "timeout");
            }
            if (abortReason === "offline") {
                console.error("[Clipdrop] Internet connection lost during background removal.");
                throw new ApiError("Internet connection lost during request. Please reconnect and try again.", "network");
            }
            if (err instanceof ApiError) throw err;
            throw new ApiError("Could not reach the server. Check your connection and try again.", "network");
        } finally {
            clearTimeout(timer);
            window.removeEventListener("offline", onOffline);
        }
    })();

    backgroundRemovalInFlight.set(imageDataUrl, requestPromise);
    try {
        const blob = await requestPromise;
        backgroundRemovalCache.set(imageDataUrl, blob);
        return URL.createObjectURL(blob);
    } finally {
        if (backgroundRemovalInFlight.get(imageDataUrl) === requestPromise) {
            backgroundRemovalInFlight.delete(imageDataUrl);
        }
    }
}




