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

    let sessionPromise = null;
    let lastJob = null;               // { src, promise<Blob> }
    let queue = Promise.resolve();    // one inference at a time

    function status(text) {
        window.dispatchEvent(new CustomEvent("ps:bgstatus", { detail: text }));
    }

    async function openCache() {
        try { return await caches.open(CACHE_NAME); } catch (_) { return null; }
    }

    async function fetchCached(cache, url, label) {
        if (cache) {
            try {
                const hit = await cache.match(url);
                if (hit) return await hit.arrayBuffer();
            } catch (_) { /* unreadable entry: download again */ }
        }
        const response = await fetch(url);
        if (response.status !== 200) throw new Error("Download failed (HTTP " + response.status + ").");
        const total = Number(response.headers.get("Content-Length")) || 0;
        const reader = response.body.getReader();
        const chunks = [];
        let received = 0;
        for (;;) {
            const { done, value } = await reader.read();   // rejects if the transfer is cut off
            if (done) break;
            chunks.push(value);
            received += value.length;
            if (label) {
                status(label + " " + (total
                    ? Math.min(100, Math.round(received / total * 100)) + "%"
                    : (received / 1048576).toFixed(1) + " MB"));
            }
        }
        const type = response.headers.get("Content-Type") || "application/octet-stream";
        const blob = new Blob(chunks, { type });
        if (cache) {
            try { await cache.put(url, new Response(blob, { headers: { "Content-Type": type } })); }
            catch (_) { /* quota or private mode: carry on without caching */ }
        }
        return blob.arrayBuffer();
    }

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = src;
            script.onload = resolve;
            script.onerror = () => reject(new Error("Could not load the model runtime."));
            document.head.appendChild(script);
        });
    }

    async function createSession() {
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        const cache = await openCache();
        try {
            const [js, wasm, model] = await Promise.all(ASSETS.map(url =>
                fetchCached(cache, url, url === MODEL_URL ? "Downloading model" : null)));
            if (!window.ort) {
                const jsUrl = URL.createObjectURL(new Blob([js], { type: "text/javascript" }));
                try { await loadScript(jsUrl); } finally { URL.revokeObjectURL(jsUrl); }
            }
            ort.env.wasm.numThreads = 1;
            ort.env.wasm.wasmPaths = ORT_BASE;   // the small .mjs loader comes from here (browser HTTP cache)
            ort.env.wasm.wasmBinary = wasm;
            return await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ["wasm"] });
        } catch (err) {
            // Drop cached copies so a damaged file cannot break every later attempt.
            if (cache) await Promise.all(ASSETS.map(url => cache.delete(url).catch(() => {})));
            throw err;
        }
    }

    function getSession() {
        if (!sessionPromise) {
            sessionPromise = createSession().catch(err => {
                sessionPromise = null;      // allow a retry
                throw err;
            });
        }
        return sessionPromise;
    }

    function makeCanvas(width, height) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        return canvas;
    }

    async function cutOut(sourceSrc) {
        const session = await getSession();
        status("Removing background");
        const img = new Image();
        img.src = sourceSrc;
        await img.decode();
        const width = img.naturalWidth, height = img.naturalHeight;

        let scale = 512 / Math.min(width, height);
        if (Math.max(width, height) * scale > 1024) scale = 1024 / Math.max(width, height);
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

        await new Promise(resolve => setTimeout(resolve, 50));   // let the status text paint
        const outputs = await session.run({
            [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, inH, inW])
        });
        const matte = outputs[session.outputNames[0]];
        const [mh, mw] = matte.dims.slice(-2);

        const maskCanvas = makeCanvas(mw, mh);
        const maskData = new ImageData(mw, mh);
        for (let i = 0; i < mw * mh; i++) maskData.data[i * 4 + 3] = Math.round(matte.data[i] * 255);
        maskCanvas.getContext("2d").putImageData(maskData, 0, 0);

        const out = makeCanvas(width, height).getContext("2d");
        out.drawImage(img, 0, 0);
        out.globalCompositeOperation = "destination-in";   // keep pixels according to matte alpha
        out.imageSmoothingQuality = "high";
        out.drawImage(maskCanvas, 0, 0, width, height);

        const blob = await new Promise(resolve => out.canvas.toBlob(resolve, "image/png"));
        if (!blob) throw new Error("Could not create the cutout image.");
        return blob;
    }

    // Resolves to a new object URL of a transparent PNG; the caller revokes it.
    window.removeBackgroundLocal = async function (sourceSrc) {
        if (!lastJob || lastJob.src !== sourceSrc) {
            const promise = queue.then(() => cutOut(sourceSrc));
            queue = promise.catch(() => {});
            const job = { src: sourceSrc, promise };
            promise.catch(() => { if (lastJob === job) lastJob = null; });
            lastJob = job;
        }
        return URL.createObjectURL(await lastJob.promise);
    };
})();
