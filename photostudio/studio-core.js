/* studio-core.js
 * UI-agnostic photo engine: local biometric scan + heuristics, local background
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
 * photostudio.js) can keep reading/writing it. Load order: presets.js, modnet.js, studio-core.js, photostudio.js.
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
    cancelPendingBackdrop() { bgRequestSeq++; },
    resetEngineState() {
        clearCutoutCache();
        releaseBgComposite();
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
    get MAX_INPUT_LONG_EDGE() { return MAX_INPUT_LONG_EDGE; },
    downscaleDataUrlIfNeeded: (...args) => downscaleDataUrlIfNeeded(...args),
    applyLocalBgRemoval: (...args) => applyLocalBgRemoval(...args),
    dataUrlSizeKB: (...args) => dataUrlSizeKB(...args),
    quantizeCanvasForPng: (...args) => quantizeCanvasForPng(...args),
    canvasToBlobAsync: (...args) => canvasToBlobAsync(...args),
    parseAspectFromPreset: (...args) => parseAspectFromPreset(...args),
    runProcessImage: (...args) => runProcessImage(...args),
    getPresetPixelSize: (...args) => getPresetPixelSize(...args),
    buildExportCanvas: (...args) => buildExportCanvas(...args)
};

// ---- engine state ----

// Caches the transparent cutout the background-removal model returns for the CURRENT originalPhotoSrc, so that
// switching the Custom Sizing background color only recomposites locally instead of
// running the model again. Invalidated whenever a new photo is uploaded or Reset runs.
let cutoutImg = null;

let cutoutForSrc = null;

let originalPhotoSrc = null; // Untouched upload data URL, preserved so bg color can be re-applied/changed


let lastHeadTiltDeg = null; // Cache last computed (simulated) head tilt so repeated scans stay consistent per image

let lastFaceDetectedResult = null; // Cache last scan's face-detected verdict, reused by refreshChecksForSelectionChange()

let isPreflightScanning = false;

let baseImageSrc = null; // Current best-quality image (post bg-replacement if applied) that live compression previews are generated FROM

let lastFaceBox = null; // Approximate detected face bounding box in normalized [0,1] coords, used to size the crop guide reflection of real content

let bgRequestSeq = 0;

let bgCompositeUrl = null; // Object URL of the current background composite

function releaseBgComposite() {
    if (!bgCompositeUrl) return;
    if (baseImageSrc === bgCompositeUrl) baseImageSrc = originalPhotoSrc; // never leave a revoked URL behind
    URL.revokeObjectURL(bgCompositeUrl);
    bgCompositeUrl = null;
}

// Lets the browser handle input and paint between heavy synchronous steps.
const yieldToMain = () => new Promise(r => setTimeout(r, 0));

function clearCutoutCache() {
    cutoutImg = null;
    cutoutForSrc = null;
    // Invalidate any older applyLocalBgRemoval continuation.
    bgRequestSeq++;
}


// ---- local AI model + face analysis ----

const AI_MODEL_CACHE_NAME = "borderpass-local-ai-models-v1";

const TASKS_VISION_ESM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs";

const MEDIAPIPE_WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm";

const FACE_LANDMARKER_MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// Downloads a URL through the Cache Storage API (so re-visits and offline runs reuse the local
// copy instead of re-downloading) and returns a Response. Only successful responses are used.
async function fetchModelCached(url) {
    if ("caches" in window) {
        try {
            const cache = await caches.open(AI_MODEL_CACHE_NAME);
            let hit = await cache.match(url);
            if (!hit) {
                await cache.add(url); // rejects on non-2xx, so error pages are never stored
                hit = await cache.match(url);
            }
            if (hit) return hit;
        } catch (_) { /* fall through to a direct (uncached) fetch below */ }
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res;
}

// Drops the cached model after a failed start, so a damaged copy is downloaded again.
async function evictCachedModel() {
    if (!("caches" in window)) return;
    try {
        const cache = await caches.open(AI_MODEL_CACHE_NAME);
        await cache.delete(FACE_LANDMARKER_MODEL_URL);
    } catch (_) { /* nothing to clean */ }
}

// ---- worker plumbing ----

const WORKER_INIT_MS = 120000;   // wasm / model downloads on a slow connection
const WORKER_DETECT_MS = 60000;  // one pass on a very slow CPU

function hasWebGL() {
    const probe = document.createElement("canvas");
    return !!(probe.getContext("webgl2") || probe.getContext("webgl"));
}

// Starts a Blob worker from a self-contained function. ask() resolves with the worker's reply.
// Any crash or timeout terminates the worker and rejects everything still pending.
function spawnWorker(main, options) {
    const url = URL.createObjectURL(new Blob([`(${main})();`], { type: "text/javascript" }));
    let worker;
    try { worker = new Worker(url, options); }
    catch (err) { URL.revokeObjectURL(url); throw err; }
    const pending = new Map();
    let nextId = 0, dead = null;
    const terminate = (reason) => {
        if (dead) return;
        dead = reason || new Error("Worker terminated");
        worker.terminate();
        URL.revokeObjectURL(url);
        pending.forEach((job) => job.reject(dead));
        pending.clear();
    };
    worker.onmessage = ({ data }) => {
        const job = pending.get(data.id);
        if (!job) return;
        pending.delete(data.id);
        if (data.ok) job.resolve(data.result);
        else job.reject(new Error(data.error));
    };
    worker.onerror = (e) => { e.preventDefault(); terminate(new Error(e.message || "The worker crashed")); };
    const ask = (message, transfer, timeoutMs) => new Promise((resolve, reject) => {
        if (dead) return reject(dead);
        const id = ++nextId;
        const timer = setTimeout(() => terminate(new Error("The worker took too long")), timeoutMs);
        pending.set(id, {
            resolve: (v) => { clearTimeout(timer); resolve(v); },
            reject: (e) => { clearTimeout(timer); reject(e); }
        });
        try { worker.postMessage(Object.assign({ id }, message), transfer || []); }
        catch (err) { terminate(err); }
    });
    return { ask, terminate };
}

// Module worker body for MediaPipe (stringified, so it must be self-contained).
function meshWorkerMain() {
    let landmarker = null;
    self.onmessage = async ({ data }) => {
        const { id } = data;
        try {
            let result = null;
            if (data.type === "init") {
                const { FaceLandmarker, FilesetResolver } = await import(data.esm);
                const fileset = await FilesetResolver.forVisionTasks(data.wasmRoot);
                // MediaPipe loads its wasm glue with importScripts(), which throws in module
                // workers. Evaluate it here as a global script and stop MediaPipe loading it again.
                const response = await fetch(fileset.wasmLoaderPath);
                if (!response.ok) throw new Error(`HTTP ${response.status} for ${fileset.wasmLoaderPath}`);
                (0, eval)(await response.text());
                delete fileset.wasmLoaderPath;
                landmarker = await FaceLandmarker.createFromOptions(fileset, data.options);
                landmarker.detect(new ImageData(64, 64)); // fail now, not in the middle of a scan
            } else {
                const found = landmarker.detect(new ImageData(new Uint8ClampedArray(data.buffer), data.width, data.height));
                result = {
                    faceLandmarks: found.faceLandmarks,
                    facialTransformationMatrixes: (found.facialTransformationMatrixes || []).map((m) => ({ data: Array.from(m.data) }))
                };
            }
            self.postMessage({ id, ok: true, result });
        } catch (err) {
            self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
        }
    };
}

// Classic worker body for face-api (stringified, so it must be self-contained).
function cpuWorkerMain() {
    let api = null;
    self.onmessage = async ({ data }) => {
        const { id } = data;
        try {
            let result = null;
            if (data.type === "init") {
                importScripts(`${data.root}/dist/face-api.js`);
                api = self.faceapi;
                // face-api only recognises window and Node; tensor input needs no DOM classes.
                class Unused {}
                api.env.setEnv({
                    Canvas: Unused, CanvasRenderingContext2D: Unused, Image: Unused, ImageData, Video: Unused,
                    createCanvasElement: () => new Unused(), createImageElement: () => new Unused(),
                    fetch: (...args) => fetch(...args), readFile: () => Promise.reject(new Error("no file system"))
                });
                await api.tf.setBackend("cpu");
                await api.tf.ready();
                await api.nets.tinyFaceDetector.loadFromUri(`${data.root}/model`);
            } else {
                const rgba = new Uint8ClampedArray(data.buffer);
                const tensor = api.tf.tidy(() => {
                    const rgb = new Int32Array(data.width * data.height * 3);
                    for (let i = 0, j = 0; i < rgba.length; i += 4) {
                        rgb[j++] = rgba[i]; rgb[j++] = rgba[i + 1]; rgb[j++] = rgba[i + 2];
                    }
                    return api.tf.tensor3d(rgb, [data.height, data.width, 3], "int32");
                });
                try {
                    const hit = await api.detectSingleFace(tensor, new api.TinyFaceDetectorOptions(data.options));
                    if (hit) {
                        const { x, y, width, height } = hit.box;
                        result = { box: { x, y, width, height } };
                    }
                } finally {
                    tensor.dispose();
                }
            }
            self.postMessage({ id, ok: true, result });
        } catch (err) {
            self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
        }
    };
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

let faceLandmarkerError = null; // Why the last initialisation failed, for the console

let meshWorkerDisabled = false; // set after a worker fails mid-detection

// CPU delegate only: GPU drivers and offscreen WebGL canvases can return empty results without
// throwing, and one still photo at <=640px does not need GPU speed.
function faceLandmarkerOptions(modelBytes) {
    return {
        baseOptions: { modelAssetBuffer: modelBytes, delegate: "CPU" },
        runningMode: "IMAGE",
        numFaces: 1,
        minFaceDetectionConfidence: 0.25,
        minFacePresenceConfidence: 0.25,
        minTrackingConfidence: 0.25,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: true
    };
}

// Same detect() call as the FaceLandmarker itself, but asynchronous and off the main thread.
async function createWorkerLandmarker(modelBytes) {
    const worker = spawnWorker(meshWorkerMain, { type: "module" });
    try {
        await worker.ask({ type: "init", esm: TASKS_VISION_ESM, wasmRoot: MEDIAPIPE_WASM_ROOT, options: faceLandmarkerOptions(modelBytes) }, [], WORKER_INIT_MS);
    } catch (err) {
        worker.terminate();
        throw err;
    }
    return {
        inWorker: true,
        detect(imageData) {
            const { width, height, data } = imageData;
            return worker.ask({ type: "detect", buffer: data.buffer, width, height }, [data.buffer], WORKER_DETECT_MS)
                .catch((err) => { meshWorkerDisabled = true; worker.terminate(); throw err; });
        }
    };
}

function initialiseFaceLandmarker() {
    if (faceLandmarkerReady) return faceLandmarkerReady;
    faceLandmarkerReady = (async () => {
        if (!hasWebGL()) throw new Error("WebGL not available");
        const modelBytes = new Uint8Array(await (await fetchModelCached(FACE_LANDMARKER_MODEL_URL)).arrayBuffer());
        if (typeof Worker !== "undefined" && !meshWorkerDisabled) {
            try {
                faceLandmarkerModel = await createWorkerLandmarker(modelBytes);
                console.info("[FaceMesh] model ready (worker)");
                return faceLandmarkerModel;
            } catch (err) {
                console.warn("[FaceMesh] worker unavailable, using the main thread:", err);
            }
        }
        const { FaceLandmarker, FilesetResolver } = await loadTasksVisionModule();
        faceLandmarkerModel = await FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT), faceLandmarkerOptions(modelBytes));
        console.info("[FaceMesh] model ready");
        return faceLandmarkerModel;
    })().catch(async (err) => {
        console.warn("Face landmarker unavailable, falling back to heuristic:", err);
        faceLandmarkerError = String((err && err.message) || err);
        await evictCachedModel();
        faceLandmarkerReady = null; // let the next upload retry
        return null;
    });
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

const DETECT_MAX = 640;

// Detection passes, tried in order. Crop values are fractions of the original photo.
const DETECT_PASSES = [
    { name: "full frame", x: 0, y: 0, w: 1, h: 1, pad: 0 },
    { name: "padded frame (close-up)", x: 0, y: 0, w: 1, h: 1, pad: 0.50 },
    { name: "upper-center crop (small face)", x: 0.15, y: 0, w: 0.70, h: 0.70, pad: 0.10, upscale: true }
];

// Draws the pass region onto a clean offscreen canvas with a neutral gray margin.
// The whole canvas is capped at DETECT_MAX.
function buildDetectionCanvas(img, pass) {
    const sx = img.naturalWidth * pass.x, sy = img.naturalHeight * pass.y;
    const sw = img.naturalWidth * pass.w, sh = img.naturalHeight * pass.h;
    const fit = DETECT_MAX / (Math.max(sw, sh) * (1 + 2 * pass.pad));
    const k = pass.upscale ? fit : Math.min(1, fit);
    const iw = Math.max(1, Math.round(sw * k)), ih = Math.max(1, Math.round(sh * k));
    const px = Math.round(iw * pass.pad), py = Math.round(ih * pass.pad);
    const canvas = document.createElement("canvas");
    canvas.width = iw + 2 * px;
    canvas.height = ih + 2 * py;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, sx, sy, sw, sh, px, py, iw, ih);
    return { canvas, ctx, iw, ih, px, py };
}

// Sanity check on a mesh, measured in the frame the model saw (width/height in pixels, so
// distances and angles are not skewed by the aspect ratio).
function isValidFaceLandmarks(landmarks, width, height) {
    const core = [33, 263, 1, 13, 14, 152, 10];
    if (!landmarks || core.some((i) => !landmarks[i] || !Number.isFinite(landmarks[i].x) || !Number.isFinite(landmarks[i].y))) return false;
    const at = (i) => ({ x: landmarks[i].x * width, y: landmarks[i].y * height });
    const left = at(33), right = at(263);
    const eyeDist = Math.hypot(right.x - left.x, right.y - left.y);
    if (eyeDist < 0.025 * width) return false;
    const xs = landmarks.map((p) => p.x), ys = landmarks.map((p) => p.y);
    if (Math.max(...xs) - Math.min(...xs) < 0.05 || Math.max(...ys) - Math.min(...ys) < 0.05) return false;
    // Upright enough: the left eye is still on the left.
    if (right.x - left.x <= 0) return false;
    // "down" is perpendicular to the eye line; depth() is the distance below the eyes.
    const down = { x: -(right.y - left.y) / eyeDist, y: (right.x - left.x) / eyeDist };
    const mid = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
    const depth = (i) => (at(i).x - mid.x) * down.x + (at(i).y - mid.y) * down.y;
    const forehead = depth(10), nose = depth(1), mouth = (depth(13) + depth(14)) / 2, chin = depth(152);
    return forehead < 0 && nose > 0 && chin > mouth;
}

// Landmarks are returned in the ORIGINAL image's normalized coordinates
// (they can fall slightly outside [0,1] if the face is cut off).
async function detectOnFrames(model, img, isStale = () => false) {
    for (const pass of DETECT_PASSES) {
        await yieldToMain();
        if (isStale()) return null;
        const f = buildDetectionCanvas(img, pass);
        const result = await model.detect(f.ctx.getImageData(0, 0, f.canvas.width, f.canvas.height));
        if (isStale()) return null;
        const found = result?.faceLandmarks?.[0];
        if (!found || !found.length) {
            console.info(`[FaceMesh] no face in ${pass.name}`);
            continue;
        }
        if (!isValidFaceLandmarks(found, f.canvas.width, f.canvas.height)) {
            console.info(`[FaceMesh] rejected implausible face geometry in ${pass.name}`);
            continue;
        }
        const landmarks = found.map((p) => ({
            x: pass.x + (p.x * f.canvas.width - f.px) / f.iw * pass.w,
            y: pass.y + (p.y * f.canvas.height - f.py) / f.ih * pass.h,
            z: p.z * f.canvas.width / f.iw * pass.w
        }));
        console.info("[FaceMesh] detected via", pass.name);
        return { landmarks, matrix: result.facialTransformationMatrixes?.[0]?.data };
    }
    return null;
}

// Returns 'detected', 'none' (the model ran and found no face) or 'unavailable' (it could not run).
async function detectFaceMeshLandmarks() {
    const img = StudioCore.image();
    const isStale = scanStaleCheck();
    let model = await initialiseFaceLandmarker();
    if (isStale()) return 'stale';
    lastFaceBox = null;
    lastFaceLandmarks = null;
    lastHeadPose = null;
    const unavailable = (reason) => {
        console.warn(`[FaceMesh] 'unavailable': ${reason}`);
        return 'unavailable';
    };
    if (!model) return unavailable(`model failed to initialise (${faceLandmarkerError || "unknown error"})`);
    if (!img.complete || !img.naturalWidth) return unavailable("image not loaded");

    let found;
    for (;;) {
        try {
            found = await detectOnFrames(model, img, isStale);
            break;
        } catch (err) {
            if (isStale()) return 'stale';
            faceLandmarkerReady = null; // rebuild
            const reason = `detection threw: ${(err && err.message) || err}`;
            if (!model.inWorker) return unavailable(reason);
            console.warn(`[FaceMesh] worker ${reason}; retrying on the main thread`);
            model = await initialiseFaceLandmarker();
            if (isStale()) return 'stale';
            if (!model) return unavailable(reason);
        }
    }
    if (isStale()) return 'stale'; // a newer scan owns the face state
    if (!found) {
        console.warn("[FaceMesh] 'none': model ran, no valid face in any of the 3 passes (min confidence 0.25).");
        return 'none';
    }
    lastFaceLandmarks = found.landmarks; // {x,y,z} normalized to the original image
    if (found.matrix) lastHeadPose = rotationMatrixToEulerDegrees(found.matrix);
    const xs = lastFaceLandmarks.map(p => p.x), ys = lastFaceLandmarks.map(p => p.y);
    const clamp = (v) => Math.max(0, Math.min(1, v));
    lastFaceBox = { minX: clamp(Math.min(...xs)), maxX: clamp(Math.max(...xs)), minY: clamp(Math.min(...ys)), maxY: clamp(Math.max(...ys)) };
    return 'detected';
}

// Shared skin-tone pixel test - was duplicated (and could drift out of sync) between
// runFaceHeuristicDetection() and computeHeadTilt(). One definition now, used by both.
function isSkinPixel(r, g, b) {
    // YCbCr: chroma is largely independent of how light or dark the skin is.
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    // Pure gray/white sits at cb = cr = 128, inside these ranges, so also require some colour.
    return Math.max(r, g, b) - Math.min(r, g, b) >= 15 &&
        y > 30 && cb >= 77 && cb <= 128 && cr >= 131 && cr <= 176;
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

// The upper half of a face holds dark detail (eyes, brows) and lighter skin. A flat block of
// skin-like colour has no dark detail.
function hasUpperFaceContrast(data, grid, cluster, minX, maxX, minY, maxY) {
    const lumaAt = (x, y) => {
        const i = (y * grid + x) * 4;
        return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    };
    const skinMean = cluster.reduce((sum, c) => sum + lumaAt(c.x, c.y), 0) / cluster.length;
    let total = 0, dark = 0, light = 0;
    for (let y = minY; y <= minY + Math.floor((maxY - minY) / 2); y++) {
        for (let x = minX; x <= maxX; x++) {
            const luma = lumaAt(x, y);
            total++;
            if (luma < skinMean * 0.75) dark++;
            if (luma > skinMean * 0.9) light++;
        }
    }
    return dark / total >= 0.01 && light / total >= 0.15;
}

// ---- CPU face detector: used when MediaPipe cannot run (it needs WebGL) ----

const FACE_API_ROOT = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15";
let cpuDetectorReady = null;
let cpuWorkerDisabled = false; // set after the worker fails mid-detection

const CPU_DETECTOR_OPTIONS = { inputSize: 320, scoreThreshold: 0.4 };

// Both detectors take a buildDetectionCanvas() frame and resolve to { box } or null.
async function createWorkerCpuDetector() {
    const worker = spawnWorker(cpuWorkerMain);
    try {
        await worker.ask({ type: "init", root: FACE_API_ROOT }, [], WORKER_INIT_MS);
    } catch (err) {
        worker.terminate();
        throw err;
    }
    return {
        inWorker: true,
        detect(frame) {
            const { width, height, data } = frame.ctx.getImageData(0, 0, frame.canvas.width, frame.canvas.height);
            return worker.ask({ type: "detect", buffer: data.buffer, width, height, options: CPU_DETECTOR_OPTIONS }, [data.buffer], WORKER_DETECT_MS)
                .catch((err) => { worker.terminate(); throw err; });
        }
    };
}

async function createMainThreadCpuDetector() {
    if (!window.faceapi) {
        await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = `${FACE_API_ROOT}/dist/face-api.js`;
            script.onload = resolve;
            script.onerror = () => reject(new Error("face-api script failed to load"));
            document.head.appendChild(script);
        });
    }
    const api = window.faceapi;
    await api.tf.setBackend("cpu");
    await api.tf.ready();
    await api.nets.tinyFaceDetector.loadFromUri(`${FACE_API_ROOT}/model`);
    const options = new api.TinyFaceDetectorOptions(CPU_DETECTOR_OPTIONS);
    return { inWorker: false, detect: (frame) => api.detectSingleFace(frame.canvas, options) };
}

function initialiseCpuDetector() {
    if (cpuDetectorReady) return cpuDetectorReady;
    cpuDetectorReady = (async () => {
        if (typeof Worker !== "undefined" && !cpuWorkerDisabled) {
            try { return await createWorkerCpuDetector(); }
            catch (err) { console.warn("[FaceCPU] worker unavailable, using the main thread:", err); }
        }
        return createMainThreadCpuDetector();
    })().catch((err) => {
        console.warn("[FaceCPU] unavailable:", err);
        cpuDetectorReady = null; // retry on next scan
        return null;
    });
    return cpuDetectorReady;
}

// Returns 'detected', 'none' or 'unavailable'. Sets lastFaceBox only (no landmarks).
async function detectFaceOnCpu(img) {
    const isStale = scanStaleCheck();
    const detector = await initialiseCpuDetector();
    if (!detector) return 'unavailable';
    try {
        const clamp = (v) => Math.max(0, Math.min(1, v));
        for (const pass of DETECT_PASSES) {
            await yieldToMain();
            if (isStale()) return 'none';
            const f = buildDetectionCanvas(img, pass);
            const hit = await detector.detect(f);
            if (isStale()) return 'none';
            if (!hit) continue;
            const { x, y, width, height } = hit.box;
            const toX = (v) => clamp(pass.x + (v - f.px) / f.iw * pass.w);
            const toY = (v) => clamp(pass.y + (v - f.py) / f.ih * pass.h);
            lastFaceBox = { minX: toX(x), maxX: toX(x + width), minY: toY(y), maxY: toY(y + height) };
            console.info("[FaceCPU] detected via", pass.name);
            return 'detected';
        }
        return 'none';
    } catch (err) {
        if (isStale()) return 'none';
        console.warn("[FaceCPU] detection threw:", err);
        if (!detector.inWorker) return 'unavailable';
        cpuWorkerDisabled = true; // retry once on the main thread
        cpuDetectorReady = null;
        return detectFaceOnCpu(img);
    }
}

async function runFaceHeuristicDetection() {
    const img = StudioCore.image();
    const meshStatus = await detectFaceMeshLandmarks();
    if (meshStatus === 'detected') return true;
    if (meshStatus === 'none' || meshStatus === 'stale') return false; // the model checked the image: no skin-colour second guess
    if (img.complete && img.naturalWidth) {
        const cpuStatus = await detectFaceOnCpu(img);
        if (cpuStatus !== 'unavailable') return cpuStatus === 'detected';
    }
    return new Promise((resolve) => {
        if (!img.complete || img.naturalWidth === 0) {
            lastFaceBox = null;
            resolve(false);
            return;
        }
        try {
            const GRID = 48; // sample on a GRID x GRID cell grid so we can locate the face, not just count it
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

            if (cluster.length >= 10 && coverage > 0.02 && coverage < 0.70) {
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

                passed = boxW >= 3 && boxH >= 3 && aspect >= 0.40 && aspect <= 1.65 &&
                    cluster.length / (boxW * boxH) >= 0.35 && deviation > 8 &&
                    hasUpperFaceContrast(data, GRID, cluster, minX, maxX, minY, maxY);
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

// Pixels of the current photo, aspect preserved, long side capped, for landmark-based checks.
function samplePhoto(img, maxSide) {
    const srcW = img.naturalWidth || img.width, srcH = img.naturalHeight || img.height; // <img> or <canvas>
    const k = Math.min(1, maxSide / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * k)), h = Math.max(1, Math.round(srcH * k));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    return { data: ctx.getImageData(0, 0, w, h).data, w, h, canvas };
}

const EYE_LANDMARKS = [
    [33, 133, 159, 145, 158, 153, 160, 144],
    [362, 263, 386, 374, 385, 380, 387, 373]
];

// Share of blown-out, high-contrast pixels in the worse of the two eye regions.
function eyeGlareRatio(img, landmarks, snapshot) {
    const { data, w, h } = snapshot || samplePhoto(img, 640);
    let worst = null;
    for (const ids of EYE_LANDMARKS) {
        const xs = ids.map((i) => landmarks[i].x * w), ys = ids.map((i) => landmarks[i].y * h);
        const eyeW = Math.max(...xs) - Math.min(...xs);
        const x0 = Math.max(0, Math.floor(Math.min(...xs) - eyeW * 0.20));
        const x1 = Math.min(w, Math.ceil(Math.max(...xs) + eyeW * 0.20));
        const y0 = Math.max(0, Math.floor(Math.min(...ys) - eyeW * 0.20));
        const y1 = Math.min(h, Math.ceil(Math.max(...ys) + eyeW * 0.20));
        const luma = [], white = [];
        for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
                const i = (y * w + x) * 4;
                const r = data[i], g = data[i + 1], b = data[i + 2];
                const l = 0.299 * r + 0.587 * g + 0.114 * b;
                luma.push(l);
                if (Math.min(r, g, b) > 235) white.push(l);
            }
        }
        if (!luma.length) continue;
        const dark = luma.slice().sort((a, b) => a - b)[Math.floor(luma.length * 0.10)];
        // Specular = near-white AND far brighter than the darkest detail nearby. A region that is
        // almost entirely white counts regardless, since no dark detail is left to compare with.
        const share = white.length / luma.length;
        const ratio = share > 0.75 ? share : white.filter((l) => l - dark > 60).length / luma.length;
        worst = worst === null ? ratio : Math.max(worst, ratio);
    }
    return worst;
}

function glareVerdict(ratio, failAbove, warnAbove) {
    if (ratio > failAbove) return { status: "fail", label: "Glare Over Eyes" };
    if (ratio > warnAbove) return { status: "warn", label: "Possible Glare" };
    return { status: "pass", label: "No Glare Detected" };
}

// Glasses / Reflection Glare — samples the eye-socket band of the detected face box and
// looks for a cluster of near-white "blown out" pixels, the signature of a specular
// reflection off eyeglass lenses under flash/overhead light.
function analyzeGlassesGlare(snapshot) {
    const img = StudioCore.image();
    if (!lastFaceBox || !img.complete || !img.naturalWidth) return { status: "unknown", label: "Unable To Verify" };
    try {
        if (lastFaceLandmarks) {
            const ratio = eyeGlareRatio(img, lastFaceLandmarks, snapshot);
            if (ratio === null) return { status: "unknown", label: "Unable To Verify" };
            return glareVerdict(ratio, 0.22, 0.11);
        }
        const SAMPLE = 64;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = SAMPLE;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(snapshot ? snapshot.canvas : img, 0, 0, SAMPLE, SAMPLE);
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
        return glareVerdict(glare / total, 0.18, 0.08);
    } catch (err) {
        return { status: "unknown", label: "Unable To Verify" };
    }
}

// Inner face: outer eye corners, cheeks, mouth corners, lower lip.
const INNER_FACE_POLYGON = [33, 263, 280, 291, 17, 61, 50];

// Eyes, nose tip and mouth corners: these must lie inside the photo.
const CORE_LANDMARKS = [33, 133, 362, 263, 1, 61, 291];

function pointInPolygon(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
}

// The mesh is predicted even for hidden features, so landmarks alone cannot prove the face is
// uncovered: also check that the inner face pixels look like skin.
function analyzeBlockageFromLandmarks(img, landmarks, snapshot) {
    if (CORE_LANDMARKS.some((i) => landmarks[i].x < 0 || landmarks[i].x > 1 || landmarks[i].y < 0 || landmarks[i].y > 1)) {
        return { status: "fail", label: "Face Obstructed" };
    }
    const { data, w, h } = samplePhoto(snapshot ? snapshot.canvas : img, 320);
    const poly = INNER_FACE_POLYGON.map((i) => ({ x: landmarks[i].x * w, y: landmarks[i].y * h }));
    // Only the polygon's bounding box can contain pixels inside it.
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
    const minX = Math.max(0, Math.floor(Math.min(...xs))), maxX = Math.min(w - 1, Math.ceil(Math.max(...xs)));
    const minY = Math.max(0, Math.floor(Math.min(...ys))), maxY = Math.min(h - 1, Math.ceil(Math.max(...ys)));
    let total = 0, skin = 0, chroma = 0;
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            if (!pointInPolygon(x + 0.5, y + 0.5, poly)) continue;
            const i = (y * w + x) * 4;
            const r = data[i], g = data[i + 1], b = data[i + 2];
            total++;
            chroma += Math.max(r, g, b) - Math.min(r, g, b);
            if (isSkinPixel(r, g, b)) skin++;
        }
    }
    // Too few pixels, or a black-and-white photo: a colour test cannot judge it.
    if (total < 50 || chroma / total < 6) return { status: "unknown", label: "Unable To Verify" };
    const skinRatio = skin / total;
    if (skinRatio < 0.15) return { status: "fail", label: "Face Obstructed" };
    if (skinRatio < 0.28) return { status: "warn", label: "Partial Obstruction" };
    return { status: "pass", label: "Face Fully Visible" };
}

// Severe Blockage — checks how much of the expected face region is actually skin-toned.
// A hand, mask, phone, or other object covering part of the face lowers the skin ratio
// well below what a normal unobstructed headshot shows.
function analyzeFaceBlockage(snapshot) {
    const img = StudioCore.image();
    if (!lastFaceBox || !img.complete || !img.naturalWidth) return { status: "unknown", label: "Unable To Verify" };
    try {
        if (lastFaceLandmarks) return analyzeBlockageFromLandmarks(img, lastFaceLandmarks, snapshot);
        const SAMPLE = 48;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = SAMPLE;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(snapshot ? snapshot.canvas : img, 0, 0, SAMPLE, SAMPLE);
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
function detectBackgroundColor(snapshot) {
    const img = StudioCore.image();
    const N = 96;
    const canvas = document.createElement("canvas");
    canvas.width = N;
    canvas.height = N;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(snapshot ? snapshot.canvas : img, 0, 0, N, N);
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
function analyzeImageBackground(faceDetected, snapshot) {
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
        ctx.drawImage(snapshot ? snapshot.canvas : img, 0, 0, 50, 50);

        const corners = [
            ctx.getImageData(2, 2, 1, 1).data,
            ctx.getImageData(47, 2, 1, 1).data,
            ctx.getImageData(2, 47, 1, 1).data,
            ctx.getImageData(47, 47, 1, 1).data
        ];
        if (corners.some(rgba => rgba[3] < 250)) return report({ status: "transparent" });

        const bg = detectBackgroundColor(snapshot);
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
let scanSeq = 0;

// True once a newer scan has started or the photo has been removed.
function scanStaleCheck() {
    const seq = scanSeq;
    return () => seq !== scanSeq || !StudioCore.hasPhoto();
}

function triggerBiometricScan() {
    const call = (n, a) => { if (hooks[n]) hooks[n](a); };
    // No uploaded image means there is nothing to process: remain quietly idle.
    if (!StudioCore.hasPhoto()) { isPreflightScanning = false; call("onScanIdle"); return; }

    isPreflightScanning = true;
    const scanId = ++scanSeq;
    call("onScanStart");

    initialiseFaceLandmarker(); // warm the model while the scan animation runs
    if (!hasWebGL()) initialiseCpuDetector(); // no mesh possible: warm the fallback instead
    // The sweep lasts at least 1200ms, then stays up until every checklist pill is filled.
    const finishScan = async () => {
        // The photo may have been removed while this scan was mid-flight.
        if (!StudioCore.hasPhoto()) { isPreflightScanning = false; call("onScanIdle"); return; }

        console.info("[Preflight] Scan started");
        const isFaceDetected = await runFaceHeuristicDetection();
        if (scanId !== scanSeq) return; // a newer scan owns the overlay
        if (!StudioCore.hasPhoto()) { isPreflightScanning = false; call("onScanIdle"); return; }
        lastFaceDetectedResult = isFaceDetected;
        console.info(`[Preflight] Face detection: ${isFaceDetected ? 'PASS' : 'FAIL'}`);
        console.info(`[Preflight] Landmarks: ${lastFaceLandmarks ? `${lastFaceLandmarks.length} points detected` : 'not available (heuristic fallback used)'}`);
        console.info(`[Preflight] Head pose: ${lastHeadPose ? `pitch=${lastHeadPose.pitch.toFixed(1)}° yaw=${lastHeadPose.yaw.toFixed(1)}° roll=${lastHeadPose.roll.toFixed(1)}°` : 'not available (heuristic fallback used)'}`);

        // Yields, then reports whether this scan should be abandoned. isPreflightScanning
        // stays true meanwhile, so the page cannot start work against a half-finished scan.
        const interrupted = async () => {
            await yieldToMain();
            if (scanId !== scanSeq) return true;
            if (!StudioCore.hasPhoto()) { isPreflightScanning = false; call("onScanIdle"); return true; }
            return lastFaceDetectedResult !== isFaceDetected; // engine state was reset
        };
        if (await interrupted()) return;

        if (isFaceDetected) {
            const img = StudioCore.image();
            // One downscaled copy of the photo, shared by all the checks below.
            const snapshotSrc = img.getAttribute("src");
            let snapshot;
            try { snapshot = samplePhoto(img, 640); } catch (_) { /* each check reads img itself */ }
            const bgReplaced = img.getAttribute("data-bg-replaced") === "true";
            let headTilt = null;
            if (!bgReplaced) {
                if (lastHeadTiltDeg === null) lastHeadTiltDeg = computeHeadTilt();
                headTilt = lastHeadTiltDeg;
            }
            // Detection/reporting only - no correction or image modification happens here.
            const glare = analyzeGlassesGlare(snapshot);
            console.info(`[Preflight] Glare/reflection: ${glare.label} (${glare.status})`);
            if (await interrupted()) return;
            const blockage = analyzeFaceBlockage(snapshot);
            console.info(`[Preflight] Obstruction: ${blockage.label} (${blockage.status})`);
            if (await interrupted()) return;
            isPreflightScanning = false;
            call("onScanComplete", { faceDetected: true, bgReplaced, headTilt, glare, blockage });
            try { await img.decode(); } catch (_) { /* check whatever is loaded */ }
            await yieldToMain();
            if (scanId !== scanSeq) return;
            // The page may have swapped the photo meanwhile: then the snapshot is out of date.
            analyzeImageBackground(true, img.getAttribute("src") === snapshotSrc ? snapshot : undefined);
        } else {
            isPreflightScanning = false;
            call("onScanComplete", { faceDetected: false });
        }
        console.info("[Preflight] Scan completed");
    };
    setTimeout(async () => {
        try {
            await finishScan();
        } catch (err) {
            console.error("[Preflight] Scan failed", err);
            if (scanId === scanSeq) { isPreflightScanning = false; call("onScanIdle"); }
        } finally {
            if (scanId === scanSeq) call("onScanSweepEnd");
        }
    }, 1200);
}



// ---- local background removal ----

// Longest edge allowed for an input photo; larger uploads are resized once, up front.
const MAX_INPUT_LONG_EDGE = 2048;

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

async function applyLocalBgRemoval(targetHex, onDone, sourceOverride, options) {
    const statusText = options && options.statusText;
    const img = StudioCore.image();
    const sourceSrc = sourceOverride || originalPhotoSrc || (img && img.src);
    if (!sourceSrc) {
        if (onDone) onDone(false);
        return;
    }
    const requestId = ++bgRequestSeq;

    const status = (text) => window.dispatchEvent(new CustomEvent("ps:bgstatus", { detail: text }));
    const pause = () => new Promise(resolve => setTimeout(resolve, 200));

    try {
        let subjectImg;
        if (cutoutImg && cutoutForSrc === sourceSrc) {
            // Reuse the cached transparent subject — no model run for a color-only change.
            subjectImg = cutoutImg;
            status(statusText || "Please wait...");
            await pause();
            if (requestId !== bgRequestSeq) return;
            console.info("[BgRemoval] local background-color composite; reused cached cutout");
        } else {
            // Run the local model
            const cutoutObjectUrl = await removeBackgroundLocal(sourceSrc);
            if (requestId !== bgRequestSeq) {
                console.info("[BgRemoval] ignored stale result", { requestId, currentRequestId: bgRequestSeq });
                URL.revokeObjectURL(cutoutObjectUrl);
                return;
            }
            subjectImg = await loadImageAsync(cutoutObjectUrl);
            URL.revokeObjectURL(cutoutObjectUrl);
            cutoutImg = subjectImg;
            cutoutForSrc = sourceSrc;
        }

        const w = subjectImg.naturalWidth || subjectImg.width;
        const h = subjectImg.naturalHeight || subjectImg.height;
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
        ctx.drawImage(subjectImg, 0, 0, w, h);

        const blob = await canvasToBlobAsync(canvas, "image/png"); // encodes without blocking the UI
        if (requestId !== bgRequestSeq) return;
        const previousUrl = bgCompositeUrl;
        bgCompositeUrl = URL.createObjectURL(blob);
        img.src = bgCompositeUrl;
        baseImageSrc = bgCompositeUrl;
        img.setAttribute("data-bg-replaced", "true");
        status(statusText || "Removing background 100%");
        await pause();
        // Revoked after the pause so a load of the old URL that just started can finish.
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        if (requestId !== bgRequestSeq) return;
        if (onDone) onDone(true);
        return;

    } catch (err) {
        if (requestId !== bgRequestSeq) return; // superseded by a newer request

        const message = (err && err.message) || "The original image has been kept.";
        console.error("[BgRemoval]", err);
        // The only error popup: callers just restore their UI in onDone.
        StudioCore.notify("error", { title: "Background Removal Failed:", message });
        if (onDone) onDone(false, err);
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

// PNG size control: keep `colorBits` bits per RGB channel with Floyd-Steinberg error-diffusion
// dithering (levels spread across 0-255 so white stays white). Fully transparent pixels are
// preserved untouched without diffusing error into or out of them.
// Returns a new canvas; colorBits >= 8 returns the original canvas untouched (lossless).
function quantizeCanvasForPng(canvas, colorBits) {
    if (colorBits >= 8) return canvas;
    const bits = Math.max(1, Math.round(colorBits));
    const maxLevel = (1 << bits) - 1;
    const scale = maxLevel / 255;
    const invScale = 255 / maxLevel;
    const out = document.createElement("canvas");
    const w = canvas.width, h = canvas.height;
    out.width = w; out.height = h;
    const octx = out.getContext("2d");
    octx.drawImage(canvas, 0, 0);
    const img = octx.getImageData(0, 0, w, h), d = img.data;

    let errCurr = new Float32Array(w * 3);
    let errNext = new Float32Array(w * 3);

    for (let y = 0; y < h; y++) {
        errNext.fill(0);
        const rowOff = y * w;
        for (let x = 0; x < w; x++) {
            const pIdx = (rowOff + x) * 4;
            if (d[pIdx + 3] === 0) continue;

            const eIdx = x * 3;
            const hasRight = x + 1 < w && d[pIdx + 7] !== 0;
            const hasDown = y + 1 < h;
            const hasDownLeft = hasDown && x > 0 && d[(rowOff + w + x - 1) * 4 + 3] !== 0;
            const hasDownMid = hasDown && d[(rowOff + w + x) * 4 + 3] !== 0;
            const hasDownRight = hasDown && x + 1 < w && d[(rowOff + w + x + 1) * 4 + 3] !== 0;

            for (let c = 0; c < 3; c++) {
                const oldVal = Math.max(0, Math.min(255, d[pIdx + c] + errCurr[eIdx + c]));
                const qVal = Math.round(Math.round(oldVal * scale) * invScale);
                d[pIdx + c] = qVal;
                const err = oldVal - qVal;
                if (hasRight) errCurr[eIdx + 3 + c] += err * (7 / 16);
                if (hasDownLeft) errNext[eIdx - 3 + c] += err * (3 / 16);
                if (hasDownMid) errNext[eIdx + c] += err * (5 / 16);
                if (hasDownRight) errNext[eIdx + 3 + c] += err * (1 / 16);
            }
        }
        const tmp = errCurr; errCurr = errNext; errNext = tmp;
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

// Backdrop + photo + name/date bar: the one drawing routine for both export and size probing.
function drawExportCanvas(img, { width, height, target, isPng, stamp, readback }) {
    const opts = { stamp };
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: !!readback });
    if (!ctx) throw new Error("The browser could not allocate an image of this size.");

    // Fill required background color first. A "transparent" target is only valid for PNG;
    // every other format has no alpha channel, so it gets white instead of black.
    const wantsTransparent = target.hex === "transparent";
    if (!wantsTransparent) {
        ctx.fillStyle = target.hex;
        ctx.fillRect(0, 0, width, height);
    } else if (!isPng) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
    }

    // Draw the (already background-replaced, if applied) photo stretched/shrunk
    // independently to fill the entire resolution (no cropping or letterbox)
    ctx.drawImage(img, 0, 0, width, height);

    // Bake the Passport Stamp bar (Name / Date of Photo) into the export, if enabled
    if (opts.stamp && opts.stamp.enabled) {
        const barH = Math.round(height * 0.11);
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.fillRect(0, height - barH, width, barH);
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.moveTo(0, height - barH);
        ctx.lineTo(width, height - barH);
        ctx.stroke();

        const name = opts.stamp.name;
        const dateStr = opts.stamp.dateText;

        ctx.fillStyle = "#020617";
        ctx.textAlign = "center";
        ctx.font = `bold ${Math.round(width * 0.055)}px sans-serif`;
        ctx.fillText(name, width / 2, height - barH * 0.52);
        ctx.font = `bold ${Math.round(width * 0.045)}px sans-serif`;
        ctx.fillText(dateStr, width / 2, height - barH * 0.16);
        ctx.textAlign = "left";
    }
    return canvas;
}

async function buildExportCanvas({ width, height, src, target, isPng, stamp }) {
    return drawExportCanvas(await loadImageAsync(src), { width, height, target, isPng, stamp });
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

        const canvas = drawExportCanvas(img, { width: targetW, height: targetH, target, isPng, stamp: opts.stamp, readback: isBmp || isTiff });

        const targetKB = opts.targetKB || 500;
        let blob, ext;

        if (isPng) {
            // Highest colour depth (8 down to 5 bits per channel) whose PNG fits targetKB; the smallest if none does.
            const limit = targetKB * 1024;
            for (let bits = 8; bits >= 5; bits--) {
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
            const maxBytes = targetKB * 1024;
            const minBytes = opts.minKB && opts.minKB <= targetKB ? opts.minKB * 1024 : 0;
            const encode = q => canvasToBlobAsync(canvas, "image/jpeg", q);
            const top = await encode(0.98);
            let best = top.size <= maxBytes ? top : null;
            let low = 0.05, high = 0.98;
            // 10 passes; a few more only while the result is still under the preset minimum.
            for (let iter = 0; !(best === top) && (iter < 10 || (iter < 20 && best && best.size < minBytes)); iter++) {
                const mid = (low + high) / 2;
                const candidate = await encode(mid);
                if (candidate.size > maxBytes) {
                    high = mid;
                } else {
                    if (!best || candidate.size > best.size) best = candidate;
                    low = mid;
                }
            }
            blob = best || await encode(0.05);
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

// photostudio.js calls these two directly.
window.MAX_INPUT_LONG_EDGE = MAX_INPUT_LONG_EDGE;
window.downscaleDataUrlIfNeeded = downscaleDataUrlIfNeeded;

Object.defineProperty(window, "StudioCore", {
    value: Object.freeze(StudioCore),
    writable: false,
    configurable: false
});
})();
