(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const box = $('previewBox'), pages = $('previewPages'), note = $('previewNote'), button = $('exportCertBtn');
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  let run = 0, fileName = 'document';

  function findSigForWidget(audit, widgetId) {
    if (!audit || !audit.signatures || !audit.signatures.length) return null;
    if (widgetId) {
      const hit = audit.signatures.find(s => Array.isArray(s.widgetIds) && s.widgetIds.includes(widgetId));
      if (hit) return hit;
    }
    return audit.signatures.length === 1 ? audit.signatures[0] : audit.signatures[audit.signatures.length - 1];
  }

  // Display copy held in memory only:
  // - For passing signatures: empties legacy /FRM status layers (n1, n3, n4) so n2 text stays visible.
  // - For failing/untrusted signatures (or pre-audit): blanks /AP so no fake tick artwork can render.
  async function preparePreviewBytes(bytes, audit) {
    const { PDFDocument, PDFName, PDFDict, PDFStream } = PDFLib;
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const sub = (d, k) => d && typeof d.lookup === 'function' ? d.lookup(PDFName.of(k)) : null;
    const xobjects = form => form instanceof PDFStream ? sub(sub(form.dict, 'Resources'), 'XObject') : null;
    const blankForm = () => doc.context.register(doc.context.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1] }));
    const strippedFrmIds = new Set();
    let changed = false;

    for (const page of doc.getPages()) {
      const annots = page.node.Annots();
      if (!annots) continue;
      for (let i = 0; i < annots.size(); i++) {
        const ref = annots.get(i);
        const a = annots.lookup(i, PDFDict);
        const field = a.has(PDFName.of('FT')) ? a : sub(a, 'Parent');
        if (String(sub(field, 'FT')) !== '/Sig') continue;
        const wid = ref && typeof ref.objectNumber === 'number'
          ? (ref.generationNumber ? ref.objectNumber + 'R' + ref.generationNumber : ref.objectNumber + 'R')
          : '';
        const sig = findSigForWidget(audit, wid);
        const sigPassed = !!(sig && sig.overallPass);

        if (sigPassed) {
          const outer = xobjects(sub(sub(a, 'AP'), 'N'));
          const layers = xobjects(sub(outer, 'FRM'));
          if (!layers) continue;
          let removedAny = false;
          for (const name of ['n1', 'n3', 'n4']) {
            if (!layers.has(PDFName.of(name))) continue;
            layers.set(PDFName.of(name), blankForm());
            removedAny = true;
            changed = true;
          }
          if (removedAny && wid) strippedFrmIds.add(wid);
        } else {
          const ap = sub(a, 'AP');
          if (ap instanceof PDFDict) {
            ap.set(PDFName.of('N'), blankForm());
            ap.delete(PDFName.of('D'));
            ap.delete(PDFName.of('R'));
            changed = true;
          }
        }
      }
    }
    return {
      bytes: changed ? await doc.save({ useObjectStreams: false, updateFieldAppearances: false }) : bytes,
      strippedFrmIds,
      cleanedOk: true
    };
  }

  // Acrobat's green tick: straight arms, light top edge, black shadow, text showing through
  function drawTick(ctx, x, y, w, h) {
    const s = Math.min((h * 0.82) / 398, (w * 0.5) / 393);
    const tick = new Path2D('M0 233 L51 193 L140 283 L330 0 L393 38 L160 398 Z');
    ctx.save();
    ctx.translate(x + (w - 393 * s) / 2, y + (h - 398 * s) / 2);
    ctx.scale(s, s);
    ctx.save();
    ctx.translate(14, 14);
    ctx.fillStyle = '#000';
    ctx.fill(tick);
    ctx.restore();
    ctx.fillStyle = '#00ac3c';
    ctx.fill(tick);
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#fff';
    ctx.stroke(new Path2D('M0 233 L51 193 L140 283 L330 0'));
    ctx.strokeStyle = '#063';
    ctx.stroke(new Path2D('M330 0 L393 38 L160 398 L0 233'));
    ctx.restore();
  }

  // Acrobat's % DSUnknown yellow question mark (extracted from Adobe Acrobat signature /n1 layer)
  function drawQuestion(ctx, x, y, w, h) {
    const s = Math.min((w * 0.48) / 605, (h * 0.82) / 874);
    const shadowHook = new Path2D('M313 708 C313 596 325 547 432 471 C478 439 504 403 504 355 C504 264 440 240 391 240 C286 240 271 319 265 374 L265 375 L100 375 C100 172 253 102 381 102 C451 102 679 122 679 350 C679 445 628 501 538 565 C488 601 467 624 467 708 Z');
    const bodyHook = new Path2D('M287 682 C287 570 299 521 406 445 C451 413 478 377 478 329 C478 238 414 214 365 214 C260 214 245 293 239 348 L239 349 L74 349 C74 146 227 76 355 76 C425 76 653 96 653 324 C653 419 602 475 512 539 C462 575 441 598 441 682 Z');
    ctx.save();
    ctx.translate(x + w / 2 - 376.5 * s, y + h / 2 - 513 * s);
    ctx.scale(s, s);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Drop shadow
    ctx.fillStyle = '#000';
    ctx.fill(shadowHook);
    ctx.fillRect(308, 786, 170, 164);
    // Yellow body + subtle Acrobat grey outline
    ctx.fillStyle = '#ffff66';
    ctx.strokeStyle = '#707070';
    ctx.lineWidth = 14;
    ctx.fill(bodyHook);
    ctx.stroke(bodyHook);
    ctx.fillRect(282, 760, 170, 164);
    ctx.strokeRect(282, 760, 170, 164);
    ctx.restore();
  }

  // Acrobat-style 3D beveled red cross (invalid / tampered / revoked signature)
  function drawCross(ctx, x, y, w, h) {
    const s = Math.min((h * 0.78) / 400, (w * 0.48) / 400);
    const pts = [[68, 18], [200, 150], [332, 18], [382, 68], [250, 200], [382, 332], [332, 382], [200, 250], [68, 382], [18, 332], [150, 200], [18, 68]];
    const cross = new Path2D('M' + pts.map(q => q.join(' ')).join(' L') + ' Z');
    ctx.save();
    ctx.translate(x + (w - 400 * s) / 2, y + (h - 400 * s) / 2);
    ctx.scale(s, s);
    ctx.save();
    ctx.translate(14, 14);
    ctx.fillStyle = '#000';
    ctx.fill(cross);
    ctx.restore();
    ctx.fillStyle = '#e11d1d';
    ctx.fill(cross);
    ctx.lineWidth = 9;
    ctx.lineJoin = 'miter';
    // Points run clockwise: edges facing up or left are lit, the rest are shaded
    pts.forEach((from, i) => {
      const to = pts[(i + 1) % pts.length];
      const nx = to[1] - from[1], ny = from[0] - to[0];
      ctx.strokeStyle = nx + ny < 0 || (nx + ny === 0 && ny < 0) ? '#ffd5d5' : '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(to[0], to[1]);
      ctx.stroke();
    });
    ctx.restore();
  }

  function sigOutcome(sig) {
    if (!sig) return 'warn';
    if (sig.overallPass) return 'pass';
    const hardFail = sig.byteRangeStatus.tone === 'fail' ||
      sig.certChainStatus.tone === 'fail' ||
      sig.timestampStatus.tone === 'fail';
    return hardFail ? 'fail' : 'warn';
  }

  function drawMark(ctx, sig, x, y, w, h) {
    const out = sig ? sigOutcome(sig) : 'fail';
    if (out === 'pass') return drawTick(ctx, x, y, w, h);
    if (out === 'fail') return drawCross(ctx, x, y, w, h);
    return drawQuestion(ctx, x, y, w, h);
  }

  const SIG_FONT = '"Myriad Pro", "Adobe Clean", "Source Sans 3", "Helvetica Neue", Helvetica, Arial, sans-serif';

  // Trim with an ellipsis instead of letting canvas squeeze the glyphs
  function fitTextToWidth(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t && ctx.measureText(t + '\u2026').width > maxW) t = t.slice(0, -1);
    return t + '\u2026';
  }

  function drawWidgetCaption(ctx, x, y, w, h, lines) {
    ctx.save();
    ctx.fillStyle = '#111111';
    const size = Math.max(7, Math.min(h / (Math.max(lines.length, 4) * 1.2), w / 20));
    ctx.textBaseline = 'top';
    lines.forEach((line, i) => {
      if (i && y + 2 + (i + 1) * size * 1.15 > y + h) return;
      ctx.font = (i ? '400 ' : '600 ') + size + 'px ' + SIG_FONT;
      ctx.fillText(fitTextToWidth(ctx, line, w - 4), x + 2, y + 2 + i * size * 1.15);
    });
    ctx.restore();
  }

  // Top line above the signer text: wrap and size it to fit, never squeeze it
  function drawTopLine(ctx, text, x, y, w, h) {
    ctx.save();
    const bx = Math.round(x) + 3, by = Math.round(y) + 3, bw = Math.max(1, Math.round(w) - 6), bh = Math.max(1, Math.round(h * 0.4));
    const px = ctx.getImageData(bx, by, bw, bh).data;
    let gap = h * 0.32;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i] + px[i + 1] + px[i + 2] < 360) { gap = Math.min(gap, Math.floor(i / 4 / bw) + 1); break; }
    }
    ctx.fillStyle = '#000';
    ctx.strokeStyle = '#000';
    ctx.textBaseline = 'top';
    let size = Math.max(9, Math.min(h * 0.16, w / 18)), lines;
    for (;;) {
      ctx.font = '400 ' + size + 'px Helvetica, Arial, "Liberation Sans", sans-serif';
      lines = [''];
      text.split(' ').forEach(word => {
        const last = lines.length - 1, next = lines[last] ? lines[last] + ' ' + word : word;
        if (!lines[last] || ctx.measureText(next).width <= w - 4) lines[last] = next;
        else lines.push(word);
      });
      const fits = lines.length * size * 1.15 <= gap && lines.every(l => ctx.measureText(l).width <= w - 4);
      if (fits || size <= 9) break;
      size = Math.max(9, size - 0.5);
    }
    ctx.lineWidth = size * 0.02; // firms up thin strokes so small text reads black, not grey
    lines.forEach((line, i) => {
      const t = fitTextToWidth(ctx, line, w - 4), ty = y + 2 + i * size * 1.15;
      ctx.fillText(t, x + 2, ty);
      ctx.strokeText(t, x + 2, ty);
    });
    ctx.restore();
  }

  function stampDate(value) {
    const d = value ? new Date(value) : null;
    return d && !isNaN(d) ? d.toISOString().slice(0, 19).replace('T', ' ').replace(/-/g, '.') + ' Z' : '';
  }

  // audit is null while verification is still running
  const MAX_PREVIEW_PAGES = 40, MAX_CANVAS_DIM = 4096, MAX_CANVAS_PIXELS = 12e6, MAX_TOTAL_PIXELS = 120e6;

  async function render(file, audit, plain) {
    const id = ++run;
    button.disabled = true;
    fileName = file.name;
    box.classList.remove('hidden');
    note.textContent = audit ? 'Updating preview\u2026' : 'Verifying signature\u2026';
    try {
      let bytes = plain ? plain.slice() : new Uint8Array(await file.arrayBuffer());
      const passed = !!(audit && audit.overallPass);
      let strippedFrmIds = new Set();
      let cleanedOk = false;
      try {
        const prep = await preparePreviewBytes(bytes, audit);
        bytes = prep.bytes;
        strippedFrmIds = prep.strippedFrmIds;
        cleanedOk = prep.cleanedOk;
      } catch (_) {
        cleanedOk = false;
      }

      if (document.fonts) {
        await Promise.all([400, 600].map(n => document.fonts.load(n + ' 16px "Source Sans 3"'))).catch(() => {});
        await document.fonts.ready;
      }
      const pdf = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false }).promise;
      const canvases = [];
      let sigBoxesDrawn = 0;
      let totalPixels = 0;
      let capped = false;

      for (let p = 1; p <= pdf.numPages; p++) {
        if (p > MAX_PREVIEW_PAGES) { capped = true; break; }
        const page = await pdf.getPage(p);
        const vp1 = page.getViewport({ scale: 1 });
        const maxDim = Math.max(vp1.width, vp1.height);
        const renderScale = Math.min(maxDim > 2200 ? Math.max(1, 3200 / maxDim) : 2,
          MAX_CANVAS_DIM / maxDim, Math.sqrt(MAX_CANVAS_PIXELS / (vp1.width * vp1.height)));
        const viewport = page.getViewport({ scale: renderScale });
        totalPixels += viewport.width * viewport.height;
        if (totalPixels > MAX_TOTAL_PIXELS) { capped = true; break; }
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        canvas.dataset.ptW = String(vp1.width);
        canvas.dataset.ptH = String(vp1.height);
        const ctx = canvas.getContext('2d');
        // Never enable raw annotation artwork unless either all checks passed or unverified widget /APs were blanked
        const annotMode = (passed || cleanedOk) ? pdfjsLib.AnnotationMode.ENABLE : pdfjsLib.AnnotationMode.DISABLE;
        await page.render({ canvasContext: ctx, viewport, annotationMode: annotMode }).promise;

        if (audit) {
          for (const a of await page.getAnnotations()) {
            if (a.fieldType !== 'Sig') continue;
            const r = viewport.convertToViewportRectangle(a.rect);
            const w = Math.abs(r[2] - r[0]), h = Math.abs(r[3] - r[1]);
            if (w < 2 || h < 2) continue;
            sigBoxesDrawn++;
            const x = Math.min(r[0], r[2]), y = Math.min(r[1], r[3]);
            const sig = findSigForWidget(audit, a.id);
            const out = sigOutcome(sig);

            // Preserve underlying /n2 or Acrobat label text so the Acrobat icon composites cleanly beneath it
            const layer = document.createElement('canvas');
            layer.width = canvas.width;
            layer.height = canvas.height;
            const lctx = layer.getContext('2d');
            if (out === 'pass' && strippedFrmIds.has(a.id)) {
              const name = sig && sig.signerName !== 'Unknown Signer' ? sig.signerName : '';
              const who = name + (sig && sig.signerEmail ? ' <' + sig.signerEmail + '>' : '');
              // Without a signer name there is nothing to fill in, so show the plain status line
              drawTopLine(ctx, name ? (sig.isCertified ? 'Document certified by ' : 'Document signed by ') + who + '.' : 'Signature valid', x, y, w, h);
            } else if (!sig) {
              drawWidgetCaption(ctx, x, y, w, h, ['Signature invalid']);
            } else if (out !== 'pass') {
              const date = stampDate(sig.signTime);
              const lines = [out === 'fail' ? 'Signature invalid' : 'Validity unknown',
                'Digitally signed by ' + (sig.signerName || 'Unknown Signer')];
              if (date) lines.push('Date: ' + date);
              if (sig.reason) lines.push('Reason: ' + sig.reason);
              drawWidgetCaption(ctx, x, y, w, h, lines);
            }

            lctx.drawImage(canvas, x, y, w, h, x, y, w, h);
            if (sig) drawMark(ctx, sig, x, y, w, h);
            else drawCross(ctx, x, y, w, h);
            ctx.save();
            ctx.globalCompositeOperation = 'darken';
            ctx.drawImage(layer, x, y, w, h, x, y, w, h);
            ctx.restore();
          }
        }
        if (id !== run) return;
        canvases.push(canvas);
      }
      if (id !== run) return;
      pages.replaceChildren(...canvases);
      // A copy is built from these pages, so never offer a truncated one
      button.disabled = !passed || capped;
      if (!audit) {
        note.textContent = 'Verifying signature\u2026';
      } else if (passed) {
        note.textContent = sigBoxesDrawn === 0
          ? 'Verified (invisible digital signature without a visual box on the page).'
          : '';
      } else {
        note.textContent = 'Not verified, so no verified copy can be downloaded.';
      }
      if (audit && capped) {
        note.textContent = 'Preview limited to ' + canvases.length + ' of ' + pdf.numPages + ' pages, so no copy can be downloaded. ' + (passed ? 'The signature checks cover the whole file.' : 'The file is not verified.');
      }
    } catch (err) {
      if (id !== run) return;
      pages.replaceChildren();
      note.textContent = 'Preview unavailable for this file.';
    } finally {
      if (audit && id === run) document.dispatchEvent(new CustomEvent('pdf:rendered'));
    }
  }

  document.addEventListener('pdf:start', e => { pages.replaceChildren(); render(e.detail.file, null, e.detail.plain); });
  document.addEventListener('pdf:done', e => render(e.detail.file, e.detail.audit, e.detail.plain));
  document.addEventListener('pdf:reset', () => {
    run++;
    pages.replaceChildren();
    note.textContent = '';
    box.classList.add('hidden');
    button.disabled = true;
  });

  button.addEventListener('click', async () => {
    const out = await PDFLib.PDFDocument.create();
    for (const c of pages.querySelectorAll('canvas')) {
      const img = await out.embedPng(c.toDataURL('image/png'));
      const ptW = Number(c.dataset.ptW) || (c.width / 2);
      const ptH = Number(c.dataset.ptH) || (c.height / 2);
      out.addPage([ptW, ptH]).drawImage(img, { x: 0, y: 0, width: ptW, height: ptH });
    }
    out.setSubject('Flattened visual copy (no cryptographic signature). Verify the original PDF.');
    const url = URL.createObjectURL(new Blob([await out.save()], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName.replace(/\.pdf$/i, '') + '-verified-copy.pdf';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
})();
