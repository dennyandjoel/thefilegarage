/* studio-core.js
 * UI-agnostic photo engine: local biometric scan + heuristics, Clipdrop (cloud) background
 * removal / compositing, and the export pipeline. It never looks up page elements by id.
 * Everything page-specific goes through an adapter registered with StudioCore.configure():
 *
 *   getImage()            -> <img> holding the current photo               (required)
 *   hasPhoto()            -> bool, a usable photo is loaded
 *   getPreset()           -> active preset object or null (isCustom:true for manual sizing)
 *   getTarget()           -> { hex, label } required backdrop
 *   isCustomActive()      -> bool
 *   getCustomSize()       -> { width, height }
 *   getExportOptions()    -> { targetKB, format, bgLabel, stamp:{enabled,name,dateText} }
 *   isExportDisabled()    -> bool
 *   onStatus(type, {title, message, note})   type: info | success | warn | error
 *   onScanStart() / onScanSweepEnd() / onScanIdle()
 *   onScanComplete({faceDetected, bgReplaced, headTilt, glare, blockage})
 *   onBackgroundCheck({status, label})  status: scanning|awaiting|transparent|mixed|detected|match|mismatch|error
 *   onExportStart() -> token, onExportEncoded({finalKB}), onExportSuccess(info), onExportEnd(token)
 *
 * Engine state below is declared as plain top-level lets so the page layer (photostudio.js,
 * photostudio.js) can keep reading/writing it. Load order: presets.js, api.js, studio-core.js.
 * No Active Portal Requirements (spec panel) logic lives here.
 */
(function () {
let hooks = {};

const StudioCore = {
    configure(adapter) { hooks = Object.assign({}, adapter); return StudioCore; },
    image() { return hooks.getImage ? hooks.getImage() : null; },
    hasPhoto() {
        if (hooks.hasPhoto) return !!hooks.hasPhoto();
        const i = StudioCore.image();
        return !!(i && i.getAttribute("src"));
    },
    notify(type, payload) { if (hooks.onStatus) hooks.onStatus(type, payload); },
    isScanning() { return isPreflightScanning; },
    getFaceDetected() { return lastFaceDetectedResult; },
    getOriginalPhotoSrc() { return originalPhotoSrc; },
    getBaseImageSrc() { return baseImageSrc; },
    setPhotoSources(origSrc, baseSrc) {
        originalPhotoSrc = origSrc || null;
        baseImageSrc = baseSrc !== undefined ? baseSrc : originalPhotoSrc;
    },
    setBaseImageSrc(src) { baseImageSrc = src || null; },
    restoreBaseImage(src) {
        baseImageSrc = src || null;
    },
    cancelPendingBackdrop() { clipdropRequestSeq++; },
    resetEngineState() {
        clearClipdropCutoutCache();
        lastHeadTiltDeg = null;
        lastFaceDetectedResult = null;
        lastFaceLandmarks = null;
        lastHeadPose = null;
        lastFaceBox = null;
        isPreflightScanning = false;
    },
    clearPhoto() {
        StudioCore.resetEngineState();
        originalPhotoSrc = null;
        baseImageSrc = null;
    },
    get MAX_EXPORT_EDGE() { return MAX_EXPORT_EDGE; },
    get MAX_EXPORT_PIXELS() { return MAX_EXPORT_PIXELS; },
    analyzeImageBackground: (...args) => analyzeImageBackground(...args),
    triggerBiometricScan: (...args) => triggerBiometricScan(...args),
    loadImageAsync: (...args) => loadImageAsync(...args),
    applyClipdropOrLocalBgRemoval: (...args) => applyClipdropOrLocalBgRemoval(...args),
    dataUrlSizeKB: (...args) => dataUrlSizeKB(...args),
    quantizeCanvasForPng: (...args) => quantizeCanvasForPng(...args),
    canvasToBlobAsync: (...args) => canvasToBlobAsync(...args),
    parseAspectFromPreset: (...args) => parseAspectFromPreset(...args),
    runProcessImage: (...args) => runProcessImage(...args)
};

// ---- engine state ----

// Caches the transparent PNG Clipdrop returns for the CURRENT originalPhotoSrc, so that
// switching the Custom Sizing background color only recomposites locally instead of
// calling Clipdrop again. Invalidated whenever a new photo is uploaded or Reset runs.
let clipdropCutoutImg = null;

let clipdropCutoutForSrc = null;

let originalPhotoSrc = null; // Untouched upload data URL, preserved so bg color can be re-applied/changed


let lastHeadTiltDeg = null; // Cache last computed (simulated) head tilt so repeated scans stay consistent per image

let lastFaceDetectedResult = null; // Cache last scan's face-detected verdict, reused by refreshChecksForSelectionChange()

let isPreflightScanning = false;

let baseImageSrc = null; // Current best-quality image (post bg-replacement if applied) that live compression previews are generated FROM

let lastFaceBox = null; // Approximate detected face bounding box in normalized [0,1] coords, used to size the crop guide reflection of real content

let clipdropRequestSeq = 0;

function clearClipdropCutoutCache() {
    clipdropCutoutImg = null;
    clipdropCutoutForSrc = null;
    // Invalidate any older applyClipdropOrLocalBgRemoval continuation.
    clipdropRequestSeq++;
}


// ---- local AI model + face analysis ----

const AI_MODEL_CACHE_NAME = "borderpass-local-ai-models-v1";

const TASKS_VISION_ESM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs";

const MEDIAPIPE_WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm";

const FACE_LANDMARKER_MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// Downloads a model URL through the Cache Storage API (so re-visits and offline runs
// reuse the local copy instead of re-downloading) and returns an ArrayBuffer/Response.
async function fetchModelCached(url) {
    if ("caches" in window) {
        try {
            const cache = await caches.open(AI_MODEL_CACHE_NAME);
            let hit = await cache.match(url);
            if (!hit) {
                await cache.add(url);
                hit = await cache.match(url);
            }
            if (hit) return hit;
        } catch (_) { /* fall through to a direct (uncached) fetch below */ }
    }
    return fetch(url);
}

let taskVisionModule = null;

async function loadTasksVisionModule() {
    if (taskVisionModule) return taskVisionModule;
    taskVisionModule = await import(TASKS_VISION_ESM);
    return taskVisionModule;
}

// Face Landmarker: 478 landmarks (incl. irises) plus, critically, the per-face
// facialTransformationMatrix used below to derive true pitch/yaw/roll instead of the
// old skin-mass approximation.
let faceLandmarkerReady = null;

let faceLandmarkerModel = null;

// True when this browser can create a WebGL context at all (probed on a throw-away canvas).
function isWebGLAvailable() {
    try {
        const probe = document.createElement("canvas");
        return !!(probe.getContext("webgl2") || probe.getContext("webgl"));
    } catch (_) { return false; }
}

let faceLandmarkerKit = null; // { FaceLandmarker, FilesetResolver, modelBytes } kept for CPU re-initialisation

// Builds a landmarker on the given resolver. The model bytes are copied per call (slice) so a failed
// attempt can never leave a detached / consumed buffer behind for the retry.
function createFaceLandmarkerWith(resolver, delegate) {
    const { FaceLandmarker, modelBytes } = faceLandmarkerKit;
    return FaceLandmarker.createFromOptions(resolver, {
        baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate },
        ...(delegate === "GPU" ? { canvas: document.createElement("canvas") } : {}),   // explicit GL canvas for the GPU delegate only
        runningMode: "IMAGE",
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: true
    });
}

// Fresh FilesetResolver + CPU delegate; replaces the shared model so later scans use it too.
async function rebuildFaceLandmarkerCPU() {
    const resolver = await faceLandmarkerKit.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);
    faceLandmarkerModel = await createFaceLandmarkerWith(resolver, "CPU");
    faceLandmarkerReady = Promise.resolve(faceLandmarkerModel);
    return faceLandmarkerModel;
}

function initialiseFaceLandmarker() {
    if (faceLandmarkerReady) return faceLandmarkerReady;
    faceLandmarkerReady = (async () => {
        const { FaceLandmarker, FilesetResolver } = await loadTasksVisionModule();
        const modelBytes = new Uint8Array(await (await fetchModelCached(FACE_LANDMARKER_MODEL_URL)).arrayBuffer());
        faceLandmarkerKit = { FaceLandmarker, FilesetResolver, modelBytes };
        const filesetResolver = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);
        if (!isWebGLAvailable()) {
            // No WebGL at all: never attempt "GPU", so a failed GPU init cannot poison the WASM GL state.
            faceLandmarkerModel = await createFaceLandmarkerWith(filesetResolver, "CPU");
            return faceLandmarkerModel;
        }
        try {
            faceLandmarkerModel = await createFaceLandmarkerWith(filesetResolver, "GPU");
        } catch (gpuErr) {
            console.warn("Face landmarker GPU delegate unavailable, retrying on CPU:", gpuErr && gpuErr.message ? gpuErr.message.split("\n")[0] : gpuErr);
            const freshResolver = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);
            faceLandmarkerModel = await createFaceLandmarkerWith(freshResolver, "CPU");
        }
        return faceLandmarkerModel;
    })().catch((err) => { console.warn("Face landmarker unavailable, falling back to heuristic:", err); return null; });
    return faceLandmarkerReady;
}

let lastFaceLandmarks = null;

// Real head pose (degrees) decomposed from MediaPipe's facial transformation matrix.
// roll is what the old computeHeadTilt() approximated; yaw/pitch are new and feed the
// passport-alignment and gaze-estimation steps.
let lastHeadPose = null; // { pitch, yaw, roll } | null

// Decomposes a 4x4 column-major rotation matrix (as returned by Face Landmarker) into
// Tait-Bryan pitch/yaw/roll degrees.
function rotationMatrixToEulerDegrees(m) {
    // m is a flat 16-value column-major array; pull out the 3x3 rotation block.
    const r00 = m[0], r10 = m[1], r20 = m[2];
    const r11 = m[5], r21 = m[6];
    const r12 = m[9], r22 = m[10];
    const sy = Math.sqrt(r00 * r00 + r10 * r10);
    const singular = sy < 1e-6;
    let pitch, yaw, roll;
    if (!singular) {
        pitch = Math.atan2(r21, r22);
        yaw = Math.atan2(-r20, sy);
        roll = Math.atan2(r10, r00);
    } else {
        pitch = Math.atan2(-r12, r11);
        yaw = Math.atan2(-r20, sy);
        roll = 0;
    }
    const toDeg = (rad) => rad * (180 / Math.PI);
    return { pitch: toDeg(pitch), yaw: toDeg(yaw), roll: toDeg(roll) };
}

// Returns 'detected', 'none' (the model ran and found no face) or 'unavailable' (it could not run).
async function detectFaceMeshLandmarks() {
    const img = StudioCore.image();
    const model = await initialiseFaceLandmarker();
    lastFaceBox = null;
    lastFaceLandmarks = null;
    lastHeadPose = null;
    if (!model || !img.complete || !img.naturalWidth) return 'unavailable';
    let result, source = null;
    try {
        // Let the browser paint (laser/status badge) before the heavy, synchronous inference.
        await new Promise((resolve) => setTimeout(resolve, 0));
        // Face Landmarker resizes internally to ~256px, so feeding a multi-megapixel photo only
        // burns main-thread time on texture upload/copy. Downscale first; landmarks are
        // normalized [0,1] and head pose is resolution-independent, so results are unchanged.
        const DETECT_MAX = 640;
        const longSide = Math.max(img.naturalWidth, img.naturalHeight);
        source = img;
        if (longSide > DETECT_MAX) {
            const k = DETECT_MAX / longSide;
            const c = document.createElement("canvas");
            c.width = Math.max(1, Math.round(img.naturalWidth * k));
            c.height = Math.max(1, Math.round(img.naturalHeight * k));
            c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
            source = c;
        }
        result = model.detect(source);
    } catch (err) {
        const msg = String((err && err.message) || err);
        if (!source || !/activeTexture|webgl|gl context|texture/i.test(msg)) {
            console.warn("Face landmark detection failed:", err);
            return 'unavailable';
        }
        // WebGL / texture-bind failure: rebuild on CPU with a fresh resolver and feed raw ImageData (no texture bind).
        try {
            console.warn("Face landmarker hit a WebGL error, retrying on CPU with ImageData:", msg.split("\n")[0]);
            const cpuModel = await rebuildFaceLandmarkerCPU();
            const c = document.createElement("canvas");
            c.width = source.naturalWidth || source.width;
            c.height = source.naturalHeight || source.height;
            const ctx = c.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(source, 0, 0, c.width, c.height);
            result = cpuModel.detect(ctx.getImageData(0, 0, c.width, c.height));
        } catch (err2) {
            console.warn("Face landmark detection failed:", err2);
            return 'unavailable';
        }
    }
    const landmarks = result?.faceLandmarks?.[0];
    if (!landmarks || !landmarks.length) return 'none';
    lastFaceLandmarks = landmarks; // array of {x,y,z} normalized [0,1] — same shape the rest of the app already expects
    const matrix = result?.facialTransformationMatrixes?.[0]?.data;
    if (matrix) lastHeadPose = rotationMatrixToEulerDegrees(matrix);
    const xs = lastFaceLandmarks.map(p => p.x), ys = lastFaceLandmarks.map(p => p.y);
    lastFaceBox = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
    return 'detected';
}

// Shared skin-tone pixel test - was duplicated (and could drift out of sync) between
// runFaceHeuristicDetection() and computeHeadTilt(). One definition now, used by both.
function isSkinPixel(r, g, b) {
    return r > 90 && g > 40 && b > 20 &&
        (Math.max(r, g, b) - Math.min(r, g, b) > 15) &&
        Math.abs(r - g) > 14 && r > g && r > b;
}

// Largest 8-connected group of true cells in a size x size grid, as a list of {x, y}.
function largestCluster(cells, size) {
    const seen = new Uint8Array(cells.length);
    let best = [];
    for (let start = 0; start < cells.length; start++) {
        if (!cells[start] || seen[start]) continue;
        seen[start] = 1;
        const cluster = [], stack = [start];
        while (stack.length) {
            const i = stack.pop(), x = i % size, y = Math.floor(i / size);
            cluster.push({ x, y });
            for (let ny = Math.max(0, y - 1); ny <= Math.min(size - 1, y + 1); ny++) {
                for (let nx = Math.max(0, x - 1); nx <= Math.min(size - 1, x + 1); nx++) {
                    const n = ny * size + nx;
                    if (cells[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
                }
            }
        }
        if (cluster.length > best.length) best = cluster;
    }
    return best;
}

async function runFaceHeuristicDetection() {
    const img = StudioCore.image();
    const meshStatus = await detectFaceMeshLandmarks();
    if (meshStatus === 'detected') return true;
    if (meshStatus === 'none') return false; // the model checked the image: no skin-colour second guess
    return new Promise((resolve) => {
        if (!img.complete || img.naturalWidth === 0) {
            lastFaceBox = null;
            resolve(false);
            return;
        }
        try {
            const GRID = 24; // sample on a GRID x GRID cell grid so we can locate the face, not just count it
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
            canvas.width = GRID;
            canvas.height = GRID;
            ctx.drawImage(img, 0, 0, GRID, GRID);
            const imgData = ctx.getImageData(0, 0, GRID, GRID);
            const data = imgData.data;

            const skin = new Array(GRID * GRID);
            for (let i = 0; i < skin.length; i++) {
                skin[i] = isSkinPixel(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
            }
            const cluster = largestCluster(skin, GRID);
            const coverage = cluster.length / (GRID * GRID);
            let passed = false;

            if (cluster.length >= 6 && coverage > 0.05 && coverage < 0.65) {
                const xs = cluster.map(c => c.x), ys = cluster.map(c => c.y);
                const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
                const boxW = maxX - minX + 1, boxH = maxY - minY + 1;
                const aspect = boxW / boxH;

                // luminance variation inside the box: a face has features, a flat surface does not
                const luma = [];
                for (let y = minY; y <= maxY; y++) {
                    for (let x = minX; x <= maxX; x++) {
                        const i = (y * GRID + x) * 4;
                        luma.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
                    }
                }
                const mean = luma.reduce((sum, v) => sum + v, 0) / luma.length;
                const deviation = luma.reduce((sum, v) => sum + Math.abs(v - mean), 0) / luma.length;

                passed = boxW >= 3 && boxH >= 3 && aspect >= 0.45 && aspect <= 1.7 &&
                    cluster.length / (boxW * boxH) >= 0.35 && deviation > 8;
                if (passed) {
                    lastFaceBox = { minX: minX / GRID, maxX: (maxX + 1) / GRID, minY: minY / GRID, maxY: (maxY + 1) / GRID };
                }
            }
            if (!passed) lastFaceBox = null;
            resolve(passed);
        } catch (err) {
            // Fail-safe: if canvas sampling throws (e.g. tainted canvas), we cannot verify a face,
            // so err on the side of flagging it rather than silently claiming compliance.
            lastFaceBox = null;
            resolve(false);
        }
    });
}

/**
 * Approximates head tilt by comparing the vertical center-of-mass of the left half of the
 * detected face region against the right half. A level, front-facing head is roughly symmetric;
 * a tilted head shifts the skin-tone mass unevenly, which we convert into a rough degree value.
 * This produces a result that genuinely varies per image, rather than a hardcoded constant.
 */
function computeHeadTilt() {
    const img = StudioCore.image();
    // Prefer the real head-pose roll angle from Face Landmarker's facial transformation
    // matrix — this is an actual measured orientation, not an approximation. Fall back
    // to the old skin-mass heuristic only if the local model didn't produce a result
    // (e.g. WebGPU/WASM unavailable, or model still downloading).
    if (lastHeadPose && typeof lastHeadPose.roll === "number") {
        return Math.max(-20, Math.min(20, Math.round(lastHeadPose.roll)));
    }
    if (!lastFaceBox || !img.complete || img.naturalWidth === 0) return null;
    try {
        const SAMPLE = 40;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        canvas.width = SAMPLE;
        canvas.height = SAMPLE;
        ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
        const data = ctx.getImageData(0, 0, SAMPLE, SAMPLE).data;

        const bx0 = Math.floor(lastFaceBox.minX * SAMPLE);
        const bx1 = Math.ceil(lastFaceBox.maxX * SAMPLE);
        const by0 = Math.floor(lastFaceBox.minY * SAMPLE);
        const by1 = Math.ceil(lastFaceBox.maxY * SAMPLE);
        const midX = (bx0 + bx1) / 2;

        let leftMassY = 0, leftCount = 0, rightMassY = 0, rightCount = 0;
        for (let y = by0; y < by1; y++) {
            for (let x = bx0; x < bx1; x++) {
                const idx = (y * SAMPLE + x) * 4;
                if (!isSkinPixel(data[idx], data[idx + 1], data[idx + 2])) continue;
                if (x < midX) { leftMassY += y; leftCount++; }
                else { rightMassY += y; rightCount++; }
            }
        }

        if (leftCount < 3 || rightCount < 3) return 0; // not enough signal, assume level

        const leftAvgY = leftMassY / leftCount;
        const rightAvgY = rightMassY / rightCount;
        const faceHeight = Math.max(1, by1 - by0);

        // Convert the vertical offset between the two halves into an approximate tilt angle
        const verticalOffsetRatio = (rightAvgY - leftAvgY) / faceHeight;
        const degrees = Math.round(Math.atan(verticalOffsetRatio) * (180 / Math.PI));
        return Math.max(-20, Math.min(20, degrees));
    } catch (err) {
        return null;
    }
}

// Converts a #rrggbb hex string into an [r,g,b] array
function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const bigint = parseInt(clean.length === 3
        ? clean.split("").map(c => c + c).join("")
        : clean, 16);
    return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
}

function colorDistance(rgbA, rgbB) {
    return Math.sqrt(
        Math.pow(rgbA[0] - rgbB[0], 2) +
        Math.pow(rgbA[1] - rgbB[1], 2) +
        Math.pow(rgbA[2] - rgbB[2], 2)
    );
}

// Glasses / Reflection Glare — samples the eye-socket band of the detected face box and
// looks for a cluster of near-white "blown out" pixels, the signature of a specular
// reflection off eyeglass lenses under flash/overhead light.
function analyzeGlassesGlare() {
    const img = StudioCore.image();
    if (!lastFaceBox || !img.complete || !img.naturalWidth) return { status: "unknown", label: "Unable To Verify" };
    try {
        const SAMPLE = 64;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = SAMPLE;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
        const data = ctx.getImageData(0, 0, SAMPLE, SAMPLE).data;

        // Eye band sits roughly in the upper-middle third of the detected face box.
        const faceH = lastFaceBox.maxY - lastFaceBox.minY;
        const eyeMinY = lastFaceBox.minY + faceH * 0.30;
        const eyeMaxY = lastFaceBox.minY + faceH * 0.52;

        let total = 0, glare = 0;
        for (let y = Math.max(0, Math.floor(eyeMinY * SAMPLE)); y < Math.min(SAMPLE, Math.ceil(eyeMaxY * SAMPLE)); y++) {
            for (let x = Math.max(0, Math.floor(lastFaceBox.minX * SAMPLE)); x < Math.min(SAMPLE, Math.ceil(lastFaceBox.maxX * SAMPLE)); x++) {
                const idx = (y * SAMPLE + x) * 4;
                const r = data[idx], g = data[idx + 1], b = data[idx + 2];
                total++;
                if (r > 235 && g > 235 && b > 235) glare++; // blown-out near-white = glare/reflection
            }
        }
        if (!total) return { status: "unknown", label: "Unable To Verify" };
        const glareRatio = glare / total;
        if (glareRatio > 0.18) return { status: "fail", label: "Glare Over Eyes" };
        if (glareRatio > 0.08) return { status: "warn", label: "Possible Glare" };
        return { status: "pass", label: "No Glare Detected" };
    } catch (err) {
        return { status: "unknown", label: "Unable To Verify" };
    }
}

// Severe Blockage — checks how much of the expected face region is actually skin-toned.
// A hand, mask, phone, or other object covering part of the face lowers the skin ratio
// well below what a normal unobstructed headshot shows.
function analyzeFaceBlockage() {
    const img = StudioCore.image();
    if (!lastFaceBox || !img.complete || !img.naturalWidth) return { status: "unknown", label: "Unable To Verify" };
    try {
        const SAMPLE = 48;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = SAMPLE;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
        const data = ctx.getImageData(0, 0, SAMPLE, SAMPLE).data;

        const x0 = Math.max(0, Math.floor(lastFaceBox.minX * SAMPLE));
        const x1 = Math.min(SAMPLE, Math.ceil(lastFaceBox.maxX * SAMPLE));
        const y0 = Math.max(0, Math.floor(lastFaceBox.minY * SAMPLE));
        const y1 = Math.min(SAMPLE, Math.ceil(lastFaceBox.maxY * SAMPLE));

        let total = 0, skin = 0;
        for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
                const idx = (y * SAMPLE + x) * 4;
                total++;
                if (isSkinPixel(data[idx], data[idx + 1], data[idx + 2])) skin++;
            }
        }
        if (!total) return { status: "unknown", label: "Unable To Verify" };
        const skinRatio = skin / total;
        // A fully-visible face box is typically ~45-75% skin (hair/eyes/mouth make up the rest).
        if (skinRatio < 0.22) return { status: "fail", label: "Face Obstructed" };
        if (skinRatio < 0.32) return { status: "warn", label: "Partial Obstruction" };
        return { status: "pass", label: "Face Fully Visible" };
    } catch (err) {
        return { status: "unknown", label: "Unable To Verify" };
    }
}


// ---- background colour detection ----

// Known Background Tone menu colors, used to give the detected color a friendly name
// (falls back to the raw hex when the sampled color doesn't match any of these).
const KNOWN_BG_COLORS = [
    { label: "Pure White", hex: "#ffffff" },
    { label: "Off-White", hex: "#fafafa" },
    { label: "Cream", hex: "#fbf7ef" },
    { label: "Beige", hex: "#f5f5dc" },
    { label: "Light Gray", hex: "#e5e7eb" },
    { label: "Gray", hex: "#9ca3af" },
    { label: "Dark Gray", hex: "#4b5563" },
    { label: "Light Blue", hex: "#2d7ee9" },
    { label: "Sky Blue", hex: "#87ceeb" },
    { label: "Blue", hex: "#3b82f6" },
    { label: "Dark Blue", hex: "#1e3a8a" },
    { label: "Navy", hex: "#000080" },
    { label: "Red", hex: "#ef4444" },
    { label: "Dark Red", hex: "#991b1b" },
    { label: "Pink", hex: "#ec4899" },
    { label: "Light Pink", hex: "#ffc0cb" },
    { label: "Green", hex: "#22c55e" },
    { label: "Dark Green", hex: "#166534" },
    { label: "Yellow", hex: "#eab308" },
    { label: "Light Yellow", hex: "#fef08a" },
    { label: "Orange", hex: "#f97316" },
    { label: "Brown", hex: "#92400e" },
    { label: "Purple", hex: "#a855f7" },
    { label: "Black", hex: "#000000" },
    { label: "Near Black", hex: "#1a1a1a" }
];

function nameKnownBgColor(hex) {
    const rgb = hexToRgb(hex);
    
    // Try exact matches first with tighter tolerance
    for (const c of KNOWN_BG_COLORS) {
        if (colorDistance(rgb, hexToRgb(c.hex)) < 25) return c.label;
    }
    
    // If no exact match, determine color family by RGB values
    const [r, g, b] = rgb;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const diff = max - min;
    
    // Grayscale detection (low saturation)
    if (diff < 20) {
        const brightness = (r + g + b) / 3;
        if (brightness > 240) return "White";
        if (brightness > 200) return "Light Gray";
        if (brightness > 130) return "Gray";
        if (brightness > 60) return "Dark Gray";
        return "Black";
    }
    
    // Color family detection
    if (r > g && r > b) {
        if (g > b + 30) return "Orange";
        if (b > 100) return "Purple";
        return "Red";
    }
    if (g > r && g > b) {
        if (r > 150 && b < 100) return "Yellow";
        return "Green";
    }
    if (b > r && b > g) {
        if (r > 100) return "Purple";
        return "Blue";
    }
    
    // Fallback to generic gray
    return "Gray";
}

function rgbToHex(r, g, b) {
    const toHex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

// Local (no network, no model) backdrop detector. Samples the outer band of the photo
// (left/right edges and top, above the shoulders), skips the detected face area, and checks
// whether those pixels agree on ONE color. Returns { kind: "solid", rgb, hex, label } when
// >= 80% of the sampled pixels sit close to the same color, otherwise { kind: "mixed" }.
function detectBackgroundColor() {
    const img = StudioCore.image();
    const N = 96;
    const canvas = document.createElement("canvas");
    canvas.width = N;
    canvas.height = N;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, N, N);
    const data = ctx.getImageData(0, 0, N, N).data;

    const box = lastFaceBox ? {
        minX: lastFaceBox.minX - 0.12, maxX: lastFaceBox.maxX + 0.12,
        minY: lastFaceBox.minY - 0.20, maxY: lastFaceBox.maxY + 0.12
    } : null;
    const collect = (useBox) => {
        const px = [];
        for (let y = 0; y < N; y++) {
            const ny = (y + 0.5) / N;
            if (ny > 0.80) continue; // shoulders/clothing live at the bottom
            for (let x = 0; x < N; x++) {
                const nx = (x + 0.5) / N;
                const inBand = nx < 0.18 || nx > 0.82 || ny < 0.15;
                if (!inBand) continue;
                if (useBox && box && nx > box.minX && nx < box.maxX && ny > box.minY && ny < box.maxY) continue;
                const i = (y * N + x) * 4;
                px.push([data[i], data[i + 1], data[i + 2]]);
            }
        }
        return px;
    };
    let px = collect(true);
    if (px.length < 40) px = collect(false);
    if (px.length < 40) return { kind: "mixed" };

    const median = (ch) => {
        const v = px.map(p => p[ch]).sort((a, b) => a - b);
        return v[Math.floor(v.length / 2)];
    };
    const center = [median(0), median(1), median(2)];
    const close = px.filter(p => colorDistance(p, center) < 38);
    if (close.length / px.length < 0.8) return { kind: "mixed" };

    const avg = [0, 1, 2].map(ch => close.reduce((sum, p) => sum + p[ch], 0) / close.length);
    const hex = rgbToHex(avg[0], avg[1], avg[2]);
    return { kind: "solid", rgb: avg, hex, label: nameKnownBgColor(hex) || hex };
}


// AI Pre-Flight "Background Color" verdict. Reports through hooks.onBackgroundCheck.
function analyzeImageBackground(faceDetected) {
    const report = (r) => { if (hooks.onBackgroundCheck) hooks.onBackgroundCheck(r); };
    const img = StudioCore.image();
    if (isPreflightScanning) return report({ status: "scanning" });
    if (!StudioCore.hasPhoto()) return report({ status: "awaiting" });
    // A scan that couldn't confirm a face can never be reported as a compliant background either.
    if (faceDetected === false) return report({ status: "awaiting" });
    if (!img.complete || img.naturalWidth === 0) return;

    try {
        // Sample corner pixels of the *current* image (post background-replacement if applied).
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        canvas.width = 50;
        canvas.height = 50;
        ctx.drawImage(img, 0, 0, 50, 50);

        const corners = [
            ctx.getImageData(2, 2, 1, 1).data,
            ctx.getImageData(47, 2, 1, 1).data,
            ctx.getImageData(2, 47, 1, 1).data,
            ctx.getImageData(47, 47, 1, 1).data
        ];
        if (corners.some(rgba => rgba[3] < 250)) return report({ status: "transparent" });

        const bg = detectBackgroundColor();
        const preset = hooks.getPreset ? hooks.getPreset() : null;
        if (!preset) {
            if (bg.kind === "mixed") return report({ status: "mixed" });
            return report({ status: "detected", label: bg.label });
        }
        const target = hooks.getTarget();
        const matches = bg.kind === "solid" && colorDistance(bg.rgb, hexToRgb(target.hex)) < 40;
        if (matches) report({ status: "match", label: target.label });
        else report({ status: "mismatch", label: bg.kind === "solid" ? bg.label : "Mixed" });
    } catch (err) {
        report({ status: "error" });
    }
}

// ---- biometric scan orchestration ----
function triggerBiometricScan() {
    const call = (n, a) => { if (hooks[n]) hooks[n](a); };
    // No uploaded image means there is nothing to process: remain quietly idle.
    if (!StudioCore.hasPhoto()) { isPreflightScanning = false; call("onScanIdle"); return; }

    isPreflightScanning = true;
    call("onScanStart");

    initialiseFaceLandmarker(); // warm the model while the scan animation runs
    setTimeout(async () => {
        call("onScanSweepEnd");

        // The photo may have been removed while this scan was mid-flight.
        if (!StudioCore.hasPhoto()) { isPreflightScanning = false; call("onScanIdle"); return; }

        console.info("[Preflight] Scan started");
        const isFaceDetected = await runFaceHeuristicDetection();
        lastFaceDetectedResult = isFaceDetected;
        console.info(`[Preflight] Face detection: ${isFaceDetected ? 'PASS' : 'FAIL'}`);
        console.info(`[Preflight] Landmarks: ${lastFaceLandmarks ? `${lastFaceLandmarks.length} points detected` : 'not available (heuristic fallback used)'}`);
        console.info(`[Preflight] Head pose: ${lastHeadPose ? `pitch=${lastHeadPose.pitch.toFixed(1)}° yaw=${lastHeadPose.yaw.toFixed(1)}° roll=${lastHeadPose.roll.toFixed(1)}°` : 'not available (heuristic fallback used)'}`);

        isPreflightScanning = false;
        if (isFaceDetected) {
            const img = StudioCore.image();
            const bgReplaced = img.getAttribute("data-bg-replaced") === "true";
            let headTilt = null;
            if (!bgReplaced) {
                if (lastHeadTiltDeg === null) lastHeadTiltDeg = computeHeadTilt();
                headTilt = lastHeadTiltDeg;
            }
            // Detection/reporting only - no correction or image modification happens here.
            const glare = analyzeGlassesGlare();
            console.info(`[Preflight] Glare/reflection: ${glare.label} (${glare.status})`);
            const blockage = analyzeFaceBlockage();
            console.info(`[Preflight] Obstruction: ${blockage.label} (${blockage.status})`);
            call("onScanComplete", { faceDetected: true, bgReplaced, headTilt, glare, blockage });
            analyzeImageBackground(true);
        } else {
            call("onScanComplete", { faceDetected: false });
        }
        console.info("[Preflight] Scan completed");
    }, 1200);
}



// ---- cloud background removal (Clipdrop via api.js) ----

// Small promise wrapper so async steps can be chained with
// async/await instead of nested callbacks.
function loadImageAsync(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });
}

async function applyClipdropOrLocalBgRemoval(targetHex, onDone, sourceOverride) {
    const img = StudioCore.image();
    const sourceSrc = sourceOverride || originalPhotoSrc || (img && img.src);
    if (!sourceSrc) {
        if (onDone) onDone(false);
        return;
    }
    const requestId = ++clipdropRequestSeq;

    try {
        let cutoutImg;
        if (clipdropCutoutImg && clipdropCutoutForSrc === sourceSrc) {
            // Reuse the cached transparent subject — no Clipdrop call for a color-only change.
            cutoutImg = clipdropCutoutImg;
            console.info("[Clipdrop] local background-color composite; reused cached cutout");
        } else {
            // ── Clipdrop path ─────────────────────────────────────────────────────
            const cutoutObjectUrl = await removeBackgroundCloud(sourceSrc);
            if (requestId !== clipdropRequestSeq) {
                console.info("[Clipdrop] ignored stale result", { requestId, currentRequestId: clipdropRequestSeq });
                URL.revokeObjectURL(cutoutObjectUrl);
                return;
            }
            cutoutImg = await loadImageAsync(cutoutObjectUrl);
            URL.revokeObjectURL(cutoutObjectUrl);
            clipdropCutoutImg = cutoutImg;
            clipdropCutoutForSrc = sourceSrc;
        }

        const w = cutoutImg.naturalWidth || cutoutImg.width;
        const h = cutoutImg.naturalHeight || cutoutImg.height;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");

        const makeTransparent = targetHex === "transparent";
        if (!makeTransparent) {
            // Fill the required background color first, then draw the transparent subject on top
            ctx.fillStyle = targetHex;
            ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(cutoutImg, 0, 0, w, h);

        img.src = canvas.toDataURL("image/png");
        baseImageSrc = img.src;
        img.setAttribute("data-bg-replaced", "true");
        if (onDone) onDone(true);
        return;

    } catch (err) {
        if (requestId !== clipdropRequestSeq) return; // superseded by a newer request

        let message = "Background removal is temporarily unavailable. The original image has been kept.";
        if (err instanceof ApiError) {
            if (err.kind === "missing_key") {
                message = "Background removal is not configured on the server yet.";
            } else if (err.kind === "rate_limited") {
                message = "Background removal hit a rate limit — please try again tomorrow.";
            } else if (err.kind === "network" || err.kind === "timeout") {
                message = err.message || "Could not reach the server for background removal. Check your connection and try again.";
            } else {
                message = ((err.kind === "upstream_error" || err.kind === "invalid_request") && err.message) ||
                    "The original image has been kept.";
            }
            console.warn(`[Clipdrop] ${err.kind}: ${err.message}`);
        } else {
            console.warn("[Clipdrop] Unexpected error:", err);
        }
        StudioCore.notify("error", { title: "Background Removal Failed:", message });
        if (onDone) onDone(false);
    }
}


// ---- export pipeline ----

// Largest canvas edge/area browsers reliably support (Chrome/Firefox cap around 32767px / ~268MP,
// Safari is lower). Anything above this silently produces an empty file, so refuse it up front.
const MAX_EXPORT_EDGE = 10000;

const MAX_EXPORT_PIXELS = 100000000;

// canvas.toDataURL() only natively supports PNG/JPEG/WebP - BMP and TIFF have to be
// hand-assembled from the raw pixel buffer so the downloaded file's *content* genuinely
// matches the extension the user picked, not just a renamed JPEG.
function canvasToBmpBlob(canvas) {
    const w = canvas.width, h = canvas.height;
    const pixels = canvas.getContext("2d").getImageData(0, 0, w, h).data;
    const rowSize = Math.floor((w * 3 + 3) / 4) * 4; // rows are padded to 4-byte boundaries
    const pixelArraySize = rowSize * h;
    const fileSize = 54 + pixelArraySize;
    const buf = new ArrayBuffer(fileSize);
    const view = new DataView(buf);

    view.setUint8(0, 0x42); view.setUint8(1, 0x4D); // "BM"
    view.setUint32(2, fileSize, true);
    view.setUint32(10, 54, true); // pixel data offset
    view.setUint32(14, 40, true); // DIB header size (BITMAPINFOHEADER)
    view.setInt32(18, w, true);
    view.setInt32(22, h, true); // positive height = bottom-up row order
    view.setUint16(26, 1, true); // planes
    view.setUint16(28, 24, true); // bits per pixel
    view.setUint32(30, 0, true); // BI_RGB, no compression
    view.setUint32(34, pixelArraySize, true);
    view.setInt32(38, 2835, true); // ~72 DPI
    view.setInt32(42, 2835, true);

    let offset = 54;
    for (let y = h - 1; y >= 0; y--) {
        const rowStart = offset;
        for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            view.setUint8(offset++, pixels[i + 2]); // B
            view.setUint8(offset++, pixels[i + 1]); // G
            view.setUint8(offset++, pixels[i]);     // R
        }
        while (offset - rowStart < rowSize) view.setUint8(offset++, 0); // row padding
    }
    return new Blob([buf], { type: "image/bmp" });
}

function canvasToTiffBlob(canvas) {
    const w = canvas.width, h = canvas.height;
    const pixels = canvas.getContext("2d").getImageData(0, 0, w, h).data;
    const pixelDataSize = w * h * 3;

    const ENTRY_COUNT = 12;
    const ifdStart = 8 + pixelDataSize;
    const entriesStart = ifdStart + 2;
    const nextIfdOffsetPos = entriesStart + ENTRY_COUNT * 12;
    const extraStart = nextIfdOffsetPos + 4;
    const bitsPerSampleOffset = extraStart;
    const xResOffset = bitsPerSampleOffset + 6;
    const yResOffset = xResOffset + 8;
    const fileSize = yResOffset + 8;

    const buf = new ArrayBuffer(fileSize);
    const view = new DataView(buf);

    view.setUint8(0, 0x49); view.setUint8(1, 0x49); // "II" little-endian
    view.setUint16(2, 42, true);
    view.setUint32(4, ifdStart, true);

    // Raw RGB pixel data, top-down, tightly packed (no row padding needed for TIFF)
    let po = 8;
    for (let i = 0; i < pixels.length; i += 4) {
        view.setUint8(po++, pixels[i]);
        view.setUint8(po++, pixels[i + 1]);
        view.setUint8(po++, pixels[i + 2]);
    }

    let eo = entriesStart;
    const putEntry = (tag, type, count, value) => {
        view.setUint16(eo, tag, true);
        view.setUint16(eo + 2, type, true);
        view.setUint32(eo + 4, count, true);
        view.setUint32(eo + 8, value, true);
        eo += 12;
    };

    view.setUint16(ifdStart, ENTRY_COUNT, true);
    putEntry(256, 3, 1, w);                       // ImageWidth
    putEntry(257, 3, 1, h);                        // ImageLength
    putEntry(258, 3, 3, bitsPerSampleOffset);       // BitsPerSample
    putEntry(259, 3, 1, 1);                         // Compression: none
    putEntry(262, 3, 1, 2);                         // PhotometricInterpretation: RGB
    putEntry(273, 4, 1, 8);                         // StripOffsets
    putEntry(277, 3, 1, 3);                         // SamplesPerPixel
    putEntry(278, 4, 1, h);                         // RowsPerStrip
    putEntry(279, 4, 1, pixelDataSize);             // StripByteCounts
    putEntry(282, 5, 1, xResOffset);                // XResolution
    putEntry(283, 5, 1, yResOffset);                // YResolution
    putEntry(296, 3, 1, 2);                         // ResolutionUnit: inch
    view.setUint32(nextIfdOffsetPos, 0, true);      // no further IFDs

    view.setUint16(bitsPerSampleOffset, 8, true);
    view.setUint16(bitsPerSampleOffset + 2, 8, true);
    view.setUint16(bitsPerSampleOffset + 4, 8, true);
    view.setUint32(xResOffset, 72, true); view.setUint32(xResOffset + 4, 1, true);
    view.setUint32(yResOffset, 72, true); view.setUint32(yResOffset + 4, 1, true);

    return new Blob([buf], { type: "image/tiff" });
}

// Rough "length * 3/4" base64 math over/under-counts because it ignores the
// "data:image/...;base64," prefix and any '=' padding - exact enough most of the time,
// but right at a KB boundary (e.g. a 10 KB target) it can round the estimate UP a KB,
// making the compression search settle for a file that's actually 1 KB over target.
function dataUrlSizeKB(dataUrl) {
    const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    const padding = base64.endsWith("==") ? 2 : (base64.endsWith("=") ? 1 : 0);
    const bytes = Math.floor((base64.length * 3) / 4) - padding;
    return Math.floor(bytes / 1024); // floor, not round - never overstate/undershoot the target
}

// Reliable local download: always goes through a Blob URL (never a giant data: URL, which
// browsers truncate or reject for large files) and keeps the URL alive long enough for the
// browser to finish reading it before revoking.
function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
        link.remove();
        URL.revokeObjectURL(url);
    }, 60000);
}

// PNG size control: keep only `colorBits` bits per RGB channel (levels are spread back over 0-255 so
// white stays white). Fewer distinct colours -> smaller PNG. Fully transparent pixels are left alone.
// Returns a new canvas; colorBits >= 8 returns the original canvas untouched (lossless).
function quantizeCanvasForPng(canvas, colorBits) {
    if (colorBits >= 8) return canvas;
    const bits = Math.max(1, Math.round(colorBits)), shift = 8 - bits, maxLevel = (1 << bits) - 1;
    const out = document.createElement("canvas");
    out.width = canvas.width; out.height = canvas.height;
    const octx = out.getContext("2d");
    octx.drawImage(canvas, 0, 0);
    const img = octx.getImageData(0, 0, out.width, out.height), d = img.data;
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) lut[v] = Math.round(((v >> shift) * 255) / maxLevel);
    for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]];
    }
    octx.putImageData(img, 0, 0);
    return out;
}

function canvasToBlobAsync(canvas, type, quality) {
    return new Promise((resolve, reject) => {
        try {
            canvas.toBlob((blob) => {
                if (blob && blob.size > 0) resolve(blob);
                else reject(new Error("The browser could not encode this image. Try a smaller output size."));
            }, type, quality);
        } catch (err) {
            reject(err);
        }
    });
}

// Parses the required width x height for a preset's text and returns both the numeric
// ratio (used to size the crop guide) and a human-readable dimension label — always an
// actual width x height in whatever unit the portal specifies (px, mm, cm, or inches),
// never a bare aspect ratio like "1:1", so "Photo Dimensions" always shows real numbers.
function parseAspectFromPreset(preset) {
    const haystack = `${preset.name} ${preset.text || ""} ${preset.size} ${preset.bg}`.toLowerCase();

    // Custom width/height spec takes priority
    if (preset.isCustom) {
        const w = parseFloat(hooks.getCustomSize().width) || 600;
        const h = parseFloat(hooks.getCustomSize().height) || 600;
        return { ratio: w / h, label: `${Math.round(w)} × ${Math.round(h)} px` };
    }

    // Preset metadata takes precedence over prose so each target has a specific,
    // unit-bearing requirement in the card and an exact matching canvas border.
    if (preset && PRESET_DIMENSIONS[preset.value]) {
        const [w, h, unit] = PRESET_DIMENSIONS[preset.value];
        return { ratio: w / h, label: `${w} × ${h} ${unit}` };
    }
    // "3.5 x 4.5 cm"
    const cmMatch = haystack.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*cm/);
    if (cmMatch) {
        const w = parseFloat(cmMatch[1]), h = parseFloat(cmMatch[2]);
        return { ratio: w / h, label: `${w} × ${h} cm` };
    }

    // "35mm wide by 45mm high"
    const wideByHighMatch = haystack.match(/(\d+(?:\.\d+)?)\s*mm\s*wide\s*by\s*(\d+(?:\.\d+)?)\s*mm\s*high/);
    if (wideByHighMatch) {
        const w = parseFloat(wideByHighMatch[1]), h = parseFloat(wideByHighMatch[2]);
        return { ratio: w / h, label: `${w} × ${h} mm` };
    }

    // "35mm to 40mm wide, 45mm to 50mm high" / "35-40mm wide, 45-50mm high" (range specs)
    const rangeMatch = haystack.match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*(?:to|-)\s*(\d+(?:\.\d+)?)\s*mm\s*wide.*?(\d+(?:\.\d+)?)\s*(?:mm)?\s*(?:to|-)\s*(\d+(?:\.\d+)?)\s*mm\s*high/);
    if (rangeMatch) {
        const w1 = parseFloat(rangeMatch[1]), w2 = parseFloat(rangeMatch[2]);
        const h1 = parseFloat(rangeMatch[3]), h2 = parseFloat(rangeMatch[4]);
        return { ratio: ((w1 + w2) / 2) / ((h1 + h2) / 2), label: `${w1}-${w2} × ${h1}-${h2} mm` };
    }

    // "35mm x 45mm"
    const mmMatch = haystack.match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*x\s*(\d+(?:\.\d+)?)\s*mm/);
    if (mmMatch) {
        const w = parseFloat(mmMatch[1]), h = parseFloat(mmMatch[2]);
        return { ratio: w / h, label: `${w} × ${h} mm` };
    }

    // "2 x 2 inch(es)"
    const inchMatch = haystack.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*inch/);
    if (inchMatch) {
        const w = parseFloat(inchMatch[1]), h = parseFloat(inchMatch[2]);
        return { ratio: w / h, label: `${w} × ${h} in` };
    }

    // "600x600 px"
    const pxMatch = haystack.match(/(\d{2,4})\s*x\s*(\d{2,4})\s*px/);
    if (pxMatch) {
        const w = parseFloat(pxMatch[1]), h = parseFloat(pxMatch[2]);
        return { ratio: w / h, label: `${w} × ${h} px` };
    }

    // No explicit measurement in the portal's text — fall back to the app's standard
    // digital photo size (matches the Custom Sizing defaults) so we still show a real,
    // usable width x height instead of a bare ratio.
    return { ratio: 1, label: "600 × 600 px" };
}

// Exact output pixels for a preset: px as-is, in x 300 DPI, mm x 300 / 25.4, cm x 300 / 2.54.
// Presets without a usable unit-bearing size (e.g. ranges) fall back to 600 px high at the preset ratio (width = 600 x ratio).
function getPresetPixelSize(preset) {
    const DPI = 300;
    let dims = null;
    if (preset && PRESET_DIMENSIONS[preset.value]) {
        dims = PRESET_DIMENSIONS[preset.value];
    } else if (preset) {
        const asp = parseAspectFromPreset(preset);
        const m = String(asp.label).match(/^(\d+(?:\.\d+)?)\s*\u00D7\s*(\d+(?:\.\d+)?)\s*(px|in|mm|cm)$/);
        if (m) dims = [parseFloat(m[1]), parseFloat(m[2]), m[3]];
        else return { width: Math.max(1, Math.round(600 * (asp.ratio || 1))), height: 600 };   // same as the old 600 px-high fallback
    }
    if (!dims) return { width: 600, height: 600 };
    const [w, h, unit] = dims;
    const k = unit === "in" ? DPI : unit === "mm" ? DPI / 25.4 : unit === "cm" ? DPI / 2.54 : 1;
    return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

async function runProcessImage() {
    if (hooks.isExportDisabled && hooks.isExportDisabled()) return;
    const selectedPreset = hooks.getPreset ? hooks.getPreset() : null;
    const opts = hooks.getExportOptions ? hooks.getExportOptions() : {};
    const target = hooks.getTarget ? hooks.getTarget() : { hex: "#ffffff", label: "Pure White" };

    const exportToken = hooks.onExportStart ? hooks.onExportStart() : undefined;

    try {
        let targetW = 600, targetH = 600;
        if (selectedPreset && selectedPreset.isCustom) {
            targetW = Math.round(parseFloat(hooks.getCustomSize().width)) || 600;
            targetH = Math.round(parseFloat(hooks.getCustomSize().height)) || 600;
        } else if (selectedPreset) {
            const px = getPresetPixelSize(selectedPreset);
            targetW = px.width;
            targetH = px.height;
        }
        if (targetW < 1 || targetH < 1) {
            throw new Error("Width and height must be at least 1 px.");
        }
        if (targetW > MAX_EXPORT_EDGE || targetH > MAX_EXPORT_EDGE || targetW * targetH > MAX_EXPORT_PIXELS) {
            throw new Error(`Output size ${targetW} × ${targetH}px is too large for the browser. Keep each side under ${MAX_EXPORT_EDGE}px.`);
        }

        const source = baseImageSrc || StudioCore.image().getAttribute("src");
        if (!source) throw new Error("No photo is loaded to export.");
        let img;
        try {
            img = await loadImageAsync(source);
        } catch (_) {
            throw new Error("The photo could not be read. Please re-upload it and try again.");
        }

        // Custom Sizing lets the user pick an output format; every other mode
        // (presets) always exports as JPEG, same as before.
        const isCustomFormatMode = !!(selectedPreset && selectedPreset.isCustom);
        const chosenFormat = isCustomFormatMode ? (opts.format || "JPEG (.jpg, .jpeg)") : "JPEG (.jpg, .jpeg)";
        const isPng = chosenFormat.startsWith("PNG");
        const isBmp = chosenFormat.startsWith("BMP");
        const isTiff = chosenFormat.startsWith("TIFF");

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d", { willReadFrequently: isBmp || isTiff });
        if (!ctx) throw new Error("The browser could not allocate an image of this size.");

        // Fill required background color first. A "transparent" target is only valid for PNG;
        // every other format has no alpha channel, so it gets white instead of black.
        const wantsTransparent = target.hex === "transparent";
        if (!wantsTransparent) {
            ctx.fillStyle = target.hex;
            ctx.fillRect(0, 0, targetW, targetH);
        } else if (!isPng) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, targetW, targetH);
        }

        // Draw the (already background-replaced, if applied) photo stretched/shrunk
        // independently to fill the entire resolution (no cropping or letterbox)
        ctx.drawImage(img, 0, 0, targetW, targetH);

        // Bake the Passport Stamp bar (Name / Date of Photo) into the export, if enabled
        if (opts.stamp && opts.stamp.enabled) {
            const barH = Math.round(targetH * 0.11);
            ctx.fillStyle = "rgba(255,255,255,0.95)";
            ctx.fillRect(0, targetH - barH, targetW, barH);
            ctx.strokeStyle = "#cbd5e1";
            ctx.beginPath();
            ctx.moveTo(0, targetH - barH);
            ctx.lineTo(targetW, targetH - barH);
            ctx.stroke();

            const name = opts.stamp.name;
            const dateStr = opts.stamp.dateText;

            ctx.fillStyle = "#020617";
            ctx.textAlign = "center";
            ctx.font = `bold ${Math.round(targetW * 0.055)}px sans-serif`;
            ctx.fillText(name, targetW / 2, targetH - barH * 0.52);
            ctx.font = `bold ${Math.round(targetW * 0.045)}px sans-serif`;
            ctx.fillText(dateStr, targetW / 2, targetH - barH * 0.16);
            ctx.textAlign = "left";
        }

        const targetKB = opts.targetKB || 500;
        let blob, ext;

        if (isPng) {
            // Highest colour depth (8 down to 3 bits per channel) whose PNG fits targetKB; the smallest if none does.
            const limit = targetKB * 1024;
            for (let bits = 8; bits >= 3; bits--) {
                const candidate = await canvasToBlobAsync(quantizeCanvasForPng(canvas, bits), "image/png");
                blob = candidate;
                if (candidate.size <= limit) break;
            }
            ext = "png";
        } else if (isBmp) {
            blob = canvasToBmpBlob(canvas);
            ext = "bmp";
        } else if (isTiff) {
            blob = canvasToTiffBlob(canvas);
            ext = "tif";
        } else {
            // Binary-search the JPEG quality so the exported file actually reflects the
            // compression slider. Measured on the real encoded bytes. If even the lowest
            // quality can't reach the target, deliver that smallest version instead of failing.
            let low = 0.05, high = 0.98, best = null;
            for (let iter = 0; iter < 10; iter++) {
                const mid = (low + high) / 2;
                const candidate = await canvasToBlobAsync(canvas, "image/jpeg", mid);
                if (candidate.size > targetKB * 1024) {
                    high = mid;
                } else {
                    best = candidate;
                    low = mid;
                }
            }
            blob = best || await canvasToBlobAsync(canvas, "image/jpeg", 0.05);
            ext = "jpg";
        }
        const finalKB = Math.max(1, Math.round(blob.size / 1024));

        if (hooks.onExportEncoded) hooks.onExportEncoded({ finalKB });

        // Generate descriptive filename based on configuration source
        let filename;
        if (selectedPreset && selectedPreset.isCustom) {
            // Manual/Custom mode: include format, dimensions, background, and size
            const bgLabel = (opts.bgLabel || "custom").replace(/[^a-z0-9]+/gi, "-");
            const formatLabel = ext.toUpperCase();
            filename = `filegarage-manual-${formatLabel}-${targetW}x${targetH}-${bgLabel}-${finalKB}kb.${ext}`;
        } else if (selectedPreset) {
            // Preset mode: include preset name, dimensions, background, and size
            const presetSlug = String(selectedPreset.value || selectedPreset.name || "preset").replace(/[^a-z0-9_-]+/gi, "-").toLowerCase();
            const bgColor = selectedPreset.requiredBg || "auto";
            const bgLabel = bgColor.replace(/[^a-z0-9]+/gi, "-");
            filename = `filegarage-preset-${presetSlug}-${targetW}x${targetH}-${bgLabel}-${finalKB}kb.${ext}`;
        } else {
            // Fallback: just dimensions and size
            filename = `filegarage-photo-${targetW}x${targetH}-${finalKB}kb.${ext}`;
        }
        triggerBlobDownload(blob, filename);

        const overTarget = !isPng && !isBmp && !isTiff && finalKB > targetKB;
        StudioCore.notify("success", {
            title: "✅ Export Complete:",
            message: `Rendered at <strong>${targetW} × ${targetH}px</strong> with a <strong>${target.label}</strong> backdrop, compressed to <strong>~${finalKB} KB</strong>. Your download has started.`,
            note: overTarget ? `this size could not be compressed below ${targetKB} KB; the smallest possible version was exported.` : ""
        });

        if (hooks.onExportSuccess) hooks.onExportSuccess({ filename, finalKB, width: targetW, height: targetH });
    } catch (err) {
        console.warn("Export failed:", err);
        StudioCore.notify("error", { title: "Export Failed:", message: (err && err.message) || "Could not process this image locally." });
    } finally {
        // Always restore the button, whatever happened above.
        if (hooks.onExportEnd) hooks.onExportEnd(exportToken);
    }
}

Object.defineProperty(window, "StudioCore", {
    value: Object.freeze(StudioCore),
    writable: false,
    configurable: false
});
})();
