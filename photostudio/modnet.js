/* modnet.js - local background removal (MODNet on onnxruntime-web, WASM).
 * Nothing is downloaded until removeBackgroundLocal() is first called.
 * Downloads are kept in the Cache API, so later visits reuse them. */
(function () {
    const MODEL_URL = "https://huggingface.co/Xenova/modnet/resolve/7aaa8a27c987ae9452a60443a7afeb6b2a52843a/onnx/model.onnx";
    const ORT_BASE = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
    const ASSETS = [
        ORT_BASE + "ort.wasm.min.js",
        ORT_BASE + "ort-wasm-simd-threaded.wasm",
        MODEL_URL
    ];
    const CACHE_NAME = "modnet-v1";
    const FALLBACK_BYTES = [48327, 11210254, 25888640];   // same order as ASSETS
    const STALL_MS = 30000;          // abort a download after this long without data
    const INIT_MS = 120000;          // give up if the worker never finishes starting

    let workerPromise = null;
    let lastJob = null;               // { src, promise<Blob> }
    let queue = Promise.resolve();    // one inference at a time

    function status(text) {
        window.dispatchEvent(new CustomEvent("ps:bgstatus", { detail: text }));
    }

    let percent = 0;
    function progress(value) {
        percent = value;
        status("Removing background " + value + "%");
    }

    // Creeps towards the limit while a long step runs; returns a stop function.
    function creep(limit) {
        const timer = setInterval(() => {
            if (percent < limit) progress(Math.min(limit, percent + Math.max(1, Math.round((limit - percent) * 0.08))));
        }, 300);
        return () => clearInterval(timer);
    }

    // Lets the browser paint the latest status before synchronous canvas work.
    const paint = () => new Promise(resolve => setTimeout(resolve, 30));

    function networkError(cause) {
        const err = new Error(navigator.onLine === false
            ? "You appear to be offline. Reconnect and try again."
            : "The download was interrupted. Check your connection and try again.");
        err.isNetwork = true;
        err.cause = cause;
        return err;
    }

    async function openCache() {
        try { return await caches.open(CACHE_NAME); } catch (_) { return null; }
    }

    // Returns one ArrayBuffer per asset, from Cache Storage where possible.
    async function fetchCached(cache) {
        const buffers = await Promise.all(ASSETS.map(async url => {
            if (!cache) return null;
            try {
                const hit = await cache.match(url);
                return hit ? await hit.arrayBuffer() : null;
            } catch (_) {
                await cache.delete(url).catch(() => {});   // unreadable entry
                return null;
            }
        }));
        const missing = ASSETS.map((_, i) => i).filter(i => !buffers[i]);
        if (!missing.length) return buffers;

        const controller = new AbortController();
        const abort = () => controller.abort();
        let stall;
        const alive = () => { clearTimeout(stall); stall = setTimeout(abort, STALL_MS); };
        window.addEventListener("offline", abort);
        try {
            if (navigator.onLine === false) throw new Error("offline");
            alive();
            const responses = await Promise.all(missing.map(async i => {
                const response = await fetch(ASSETS[i], { signal: controller.signal });
                if (response.status !== 200) throw new Error("Download failed (HTTP " + response.status + "): " + ASSETS[i]);
                alive();
                return response;
            }));
            // Content-Length can be the compressed size, so never go below the known file size.
            const totalBytes = missing.reduce((sum, i, n) =>
                sum + Math.max(Number(responses[n].headers.get("Content-Length")) || 0, FALLBACK_BYTES[i]), 0);
            const totalMB = Math.round(totalBytes / 1048576);
            let received = 0, shown = -1;
            const report = mb => {
                if (mb !== shown) status("Downloading model " + (shown = mb) + " / " + totalMB + " MB");
            };
            report(0);

            await Promise.all(missing.map(async (i, n) => {
                const reader = responses[n].body.getReader();
                const chunks = [];
                for (;;) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    alive();
                    chunks.push(value);
                    received += value.length;
                    report(Math.min(totalMB, Math.floor(received / 1048576)));
                }
                const type = responses[n].headers.get("Content-Type") || "application/octet-stream";
                const blob = new Blob(chunks, { type });
                if (cache) {
                    try { await cache.put(ASSETS[i], new Response(blob, { headers: { "Content-Type": type } })); }
                    catch (_) { await cache.delete(ASSETS[i]).catch(() => {}); }   // quota or private mode
                }
                buffers[i] = await blob.arrayBuffer();
            }));
            report(totalMB);
            return buffers;
        } catch (err) {
            const aborted = controller.signal.aborted;
            controller.abort();   // stop the other downloads too
            // An HTTP status error is the server answering; anything else here is the network.
            if (aborted || !/HTTP \d/.test(err.message)) throw networkError(err);
            throw err;
        } finally {
            clearTimeout(stall);
            window.removeEventListener("offline", abort);
        }
    }

    // Runs inside the Web Worker (stringified into a Blob), so it must be self-contained.
    function workerMain() {
        let session = null;
        self.onmessage = async ({ data }) => {
            try {
                if (data.type === "init") {
                    const jsUrl = URL.createObjectURL(new Blob([data.js], { type: "text/javascript" }));
                    try { importScripts(jsUrl); } finally { URL.revokeObjectURL(jsUrl); }
                    ort.env.wasm.numThreads = 1;
                    ort.env.wasm.wasmPaths = data.base;   // the small .mjs loader comes from here
                    ort.env.wasm.wasmBinary = data.wasm;
                    session = await ort.InferenceSession.create(new Uint8Array(data.model), { executionProviders: ["wasm"] });
                    self.postMessage({ ok: true });
                } else {
                    const outputs = await session.run({
                        [session.inputNames[0]]: new ort.Tensor("float32", data.input, [1, 3, data.height, data.width])
                    });
                    const out = outputs[session.outputNames[0]];
                    const [height, width] = out.dims.slice(-2);
                    const matte = new Float32Array(out.data);   // own copy, safe to transfer
                    self.postMessage({ ok: true, matte, width, height }, [matte.buffer]);
                }
            } catch (err) {
                self.postMessage({ ok: false, error: String((err && err.message) || err) });
            }
        };
    }

    // One request at a time (guaranteed by the queue below).
    function ask(worker, message, transfer) {
        return new Promise((resolve, reject) => {
            worker.onmessage = ({ data }) => data.ok ? resolve(data) : reject(new Error(data.error));
            worker.onerror = e => { e.preventDefault(); reject(new Error(e.message || "The model worker crashed.")); };
            worker.postMessage(message, transfer);
        });
    }

    async function createWorker() {
        status("Please wait...");
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        const cache = await openCache();
        let worker = null, stop = null, timeout;
        try {
            const [js, wasm, model] = await fetchCached(cache);
            progress(0);
            stop = creep(10);
            const url = URL.createObjectURL(new Blob(["(" + workerMain + ")();"], { type: "text/javascript" }));
            try { worker = new Worker(url); } finally { URL.revokeObjectURL(url); }
            await Promise.race([
                ask(worker, { type: "init", js, wasm, model, base: ORT_BASE }, [js, wasm, model]),
                new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error("The model took too long to start.")), INIT_MS); })
            ]);
            return worker;
        } catch (err) {
            if (worker) worker.terminate();
            const failure = !err.isNetwork && navigator.onLine === false ? networkError(err) : err;
            // Complete files survive a network failure; otherwise assume a damaged copy and drop them.
            if (cache && !failure.isNetwork) await Promise.all(ASSETS.map(url => cache.delete(url).catch(() => {})));
            throw failure;
        } finally {
            clearTimeout(timeout);
            if (stop) stop();
        }
    }

    function getWorker() {
        if (!workerPromise) {
            workerPromise = createWorker().catch(err => {
                workerPromise = null;      // allow a retry
                throw err;
            });
        }
        return workerPromise;
    }

    function makeCanvas(width, height) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        return canvas;
    }

    async function cutOut(sourceSrc) {
        const warm = !!workerPromise;
        const worker = await getWorker();
        progress(warm ? 0 : 10);
        await paint();
        const img = new Image();
        img.src = sourceSrc;
        await img.decode();
        const width = img.naturalWidth, height = img.naturalHeight;

        const scale = Math.min(1, 512 / Math.max(width, height));   // long edge <= 512
        const inW = Math.max(32, Math.round(width * scale / 32) * 32);
        const inH = Math.max(32, Math.round(height * scale / 32) * 32);

        const small = makeCanvas(inW, inH).getContext("2d", { willReadFrequently: true });
        small.fillStyle = "#fff";
        small.fillRect(0, 0, inW, inH);
        small.imageSmoothingQuality = "high";
        small.drawImage(img, 0, 0, inW, inH);
        const rgba = small.getImageData(0, 0, inW, inH).data;
        const area = inW * inH;
        const input = new Float32Array(area * 3);
        for (let i = 0; i < area; i++) {
            for (let c = 0; c < 3; c++) input[c * area + i] = rgba[i * 4 + c] / 127.5 - 1;
        }

        progress(20);
        let result;
        const stop = creep(90);
        try {
            result = await ask(worker, { type: "run", input, width: inW, height: inH }, [input.buffer]);
        } catch (err) {
            worker.terminate();        // start clean on the next attempt
            workerPromise = null;
            throw err;
        } finally {
            stop();
        }
        progress(95);
        await paint();
        const { matte, width: mw, height: mh } = result;

        const maskCanvas = makeCanvas(mw, mh);
        const maskData = new ImageData(mw, mh);
        for (let i = 0; i < mw * mh; i++) maskData.data[i * 4 + 3] = Math.round(matte[i] * 255);
        maskCanvas.getContext("2d").putImageData(maskData, 0, 0);
        await new Promise(resolve => setTimeout(resolve, 0));   // yield before the full-size composite

        const out = makeCanvas(width, height).getContext("2d");
        out.drawImage(img, 0, 0);
        out.globalCompositeOperation = "destination-in";   // keep pixels according to matte alpha
        out.imageSmoothingQuality = "high";
        out.drawImage(maskCanvas, 0, 0, width, height);

        progress(98);
        const blob = await new Promise(resolve => out.canvas.toBlob(resolve, "image/png"));
        if (!blob) throw new Error("Could not create the cutout image.");
        return blob;
    }

    // Resolves to a new object URL of a transparent PNG; the caller revokes it.
    window.removeBackgroundLocal = async function (sourceSrc) {
        if (!lastJob || lastJob.src !== sourceSrc) {
            const promise = queue.then(() => cutOut(sourceSrc)).catch(err => {
                console.error("[modnet] background removal failed", { online: navigator.onLine, network: !!err.isNetwork }, err);
                if (workerPromise) workerPromise.then(w => w.terminate(), () => {});
                workerPromise = null;
                lastJob = null;
                throw err;
            });
            queue = promise.catch(() => {});
            const job = { src: sourceSrc, promise };
            lastJob = job;
        }
        return URL.createObjectURL(await lastJob.promise);
    };
})();
