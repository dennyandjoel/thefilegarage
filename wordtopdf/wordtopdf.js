(function () {
  'use strict';

  const $ = id => document.getElementById(id);

  /* ================================================================
     1. THEME TOGGLE + LIVE SYSTEM DEFAULT SYNC (no flash)
     ================================================================ */
  const themeToggle = $('themeToggle');
  const systemDarkMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function applyTheme(dark) {
    const isDark = !!dark;
    document.documentElement.classList.toggle('dark', isDark);
    document.body.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    if (themeToggle) themeToggle.setAttribute('aria-checked', String(isDark));
  }

  function readSavedTheme() {
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (_) { /* storage unavailable */ }
    return null;
  }

  // Sync immediately with saved choice or live OS setting
  const initialSaved = readSavedTheme();
  applyTheme(initialSaved ? initialSaved === 'dark' : !!(systemDarkMQ && systemDarkMQ.matches));

  // If the user has not explicitly picked a theme, follow OS light/dark changes automatically
  if (systemDarkMQ) {
    const onSystemThemeChange = e => {
      if (!readSavedTheme()) applyTheme(e.matches);
    };
    if (systemDarkMQ.addEventListener) systemDarkMQ.addEventListener('change', onSystemThemeChange);
    else if (systemDarkMQ.addListener) systemDarkMQ.addListener(onSystemThemeChange);
  }

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const dark = !document.body.classList.contains('dark');
      applyTheme(dark);
      try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (_) { /* storage unavailable */ }
    });
  }

  /* Keep other tabs of FileGarage in sync when theme changes */
  window.addEventListener('storage', e => {
    if (e.key !== 'theme') return;
    if (e.newValue === 'dark' || e.newValue === 'light') applyTheme(e.newValue === 'dark');
    else applyTheme(!!(systemDarkMQ && systemDarkMQ.matches));
  });

  /* ================================================================
     2. NAVBAR, NESTED SUB-DROPDOWNS (Doc Tools > Conversions > Word to PDF),
        MOBILE HAMBURGER DRAWER & COFFEE CARD RELOCATION
     ================================================================ */
  const tlMenu = document.querySelector('.tl-menu');
  const tlMore = tlMenu ? tlMenu.querySelector('.tl-more') : null;
  const tlPop = tlMenu ? tlMenu.querySelector('.tl-pop') : null;
  const subs = Array.from(document.querySelectorAll('.sub'));
  let tlPinned = false;

  const isDrawerMode = () => !!(tlMenu && tlMenu.closest('#navDrawer'));

  function setSub(s, open) {
    if (!s) return;
    const trigger = s.firstElementChild;
    s.classList.toggle('open', open);
    if (trigger) trigger.setAttribute('aria-expanded', String(open));
    if (!open) {
      s.pinned = false;
      s.classList.remove('flip');
      s.querySelectorAll('.sub').forEach(child => setSub(child, false));
      return;
    }
    if (isDrawerMode()) {
      s.classList.remove('flip');
      return;
    }
    const pop = s.children[1];
    s.classList.remove('flip');
    if (pop && pop.getBoundingClientRect().right > window.innerWidth - 8) {
      s.classList.add('flip');
    }
  }

  const clearSubs = () => subs.forEach(s => setSub(s, false));

  function setTlOpen(open) {
    if (!tlMenu || !tlMore) return;
    tlMenu.classList.toggle('open', open);
    tlMore.setAttribute('aria-expanded', String(open));
    if (!open) clearSubs();
  }

  const psUnpinTl = () => {
    tlPinned = false;
    setTlOpen(false);
  };

  if (tlMenu && tlMore) {
    tlMenu.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse' && !isDrawerMode()) setTlOpen(true);
    });
    tlMenu.addEventListener('pointerleave', e => {
      if (e.pointerType === 'mouse' && !tlPinned && !isDrawerMode()) setTlOpen(false);
    });
    tlMore.addEventListener('click', () => {
      tlPinned = !tlPinned;
      setTlOpen(tlPinned);
    });
    if (tlPop) {
      tlPop.addEventListener('click', e => {
        if (e.target.closest('.sub-btn')) return;
        if (!e.target.closest('a, button')) return;
        psUnpinTl();
      });
    }
    document.addEventListener('click', e => {
      if (!tlMenu.contains(e.target) && !isDrawerMode()) psUnpinTl();
    });
  }

  subs.forEach(s => {
    const trigger = s.firstElementChild;
    const hover = (e, open) => {
      if (e.pointerType !== 'mouse' || isDrawerMode()) return;
      if (open) {
        // Close sibling submenus at the same level so side flyouts never overlap
        Array.from(s.parentElement.children).forEach(sib => {
          if (sib !== s && sib.classList && sib.classList.contains('sub')) setSub(sib, false);
        });
        setSub(s, true);
      } else if (!s.pinned) {
        setSub(s, false);
      }
    };
    s.addEventListener('pointerenter', e => hover(e, true));
    s.addEventListener('pointerleave', e => hover(e, false));
    if (trigger) {
      trigger.addEventListener('click', e => {
        e.stopPropagation();
        const next = !s.pinned;
        s.pinned = next;
        setSub(s, next);
      });
      trigger.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight' || (isDrawerMode() && e.key === 'ArrowDown')) {
          e.preventDefault();
          s.pinned = true;
          setSub(s, true);
          const pop = s.children[1];
          const first = pop && pop.querySelector('a, button');
          if (first) first.focus();
        }
      });
    }
    const pop = s.children[1];
    if (pop) {
      pop.addEventListener('keydown', e => {
        if (e.key === 'ArrowLeft' && !isDrawerMode()) {
          e.preventDefault();
          e.stopPropagation();
          setSub(s, false);
          if (trigger) trigger.focus();
        }
      });
    }
  });

  /* Coffee card relocation (<= 1153px sits above footer, > 1153px sits in sidebar) */
  const psSidebar = document.querySelector('.sidebar');
  const psPremium = document.querySelector('.premium');
  const psFooter = document.querySelector('footer.site-footer');
  if (psSidebar && psPremium && psFooter && window.matchMedia) {
    const psPremiumMq = window.matchMedia('(max-width: 1153px)');
    const syncPremiumPlacement = () => {
      if (psPremiumMq.matches) {
        if (psPremium.parentElement !== psFooter.parentElement || psPremium.nextElementSibling !== psFooter) {
          psFooter.parentElement.insertBefore(psPremium, psFooter);
        }
      } else if (psPremium.parentElement !== psSidebar) {
        psSidebar.appendChild(psPremium);
      }
    };
    syncPremiumPlacement();
    if (psPremiumMq.addEventListener) psPremiumMq.addEventListener('change', syncPremiumPlacement);
    else if (psPremiumMq.addListener) psPremiumMq.addListener(syncPremiumPlacement);
  }

  /* <= 1153px hamburger menu + drawer */
  const psNavMQ = window.matchMedia('(max-width: 1153px)');
  const navBtn = $('navMenuBtn');
  const navDrawer = $('navDrawer');
  const navBackdrop = $('navDrawerBackdrop');
  const psBrand = document.querySelector('.brand');
  const psTopbar = document.querySelector('.topbar');
  const psTopLinks = document.querySelector('.top-links');
  let navUnpinTimer = 0;

  const unpinNavBtn = () => {
    if (navBtn) navBtn.classList.remove('pinned');
    if (psTopbar) psTopbar.classList.remove('drawer-open');
  };
  function setDrawer(open) {
    if (!navBtn || !navDrawer || !navBackdrop) return;
    clearTimeout(navUnpinTimer);
    if (open) {
      navBtn.classList.add('pinned');
      if (psTopbar) psTopbar.classList.add('drawer-open');
      void navBtn.offsetWidth;
    }
    [navBtn, navDrawer, navBackdrop].forEach(el => el.classList.toggle('open', open));
    if (!open) {
      if (psNavMQ.matches && navBtn.classList.contains('pinned')) navUnpinTimer = setTimeout(unpinNavBtn, 280);
      else unpinNavBtn();
    }
    navBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    navDrawer.inert = !open;
    navBtn.setAttribute('aria-expanded', String(open));
    if (!open) psUnpinTl();
  }
  function syncNavPlacement() {
    setDrawer(false);
    if (!navBtn || !psBrand || !psTopbar || !psTopLinks || !navDrawer) return;
    if (psNavMQ.matches) {
      navBtn.parentElement.after(psBrand);
      navDrawer.appendChild(psTopLinks);
    } else {
      psSidebar.prepend(psBrand);
      psTopbar.insertBefore(psTopLinks, psTopbar.querySelector('.top-actions'));
    }
  }
  if (navBtn && navBackdrop) {
    navBtn.addEventListener('click', () => setDrawer(!navDrawer.classList.contains('open')));
    navBackdrop.addEventListener('click', () => setDrawer(false));
    if (psNavMQ.addEventListener) psNavMQ.addEventListener('change', syncNavPlacement);
    else if (psNavMQ.addListener) psNavMQ.addListener(syncNavPlacement);
    syncNavPlacement();
  }

  /* Escape closes drawer, submenu, or menu */
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (navDrawer && navDrawer.classList.contains('open')) { setDrawer(false); if (navBtn) navBtn.focus(); return; }
    const openSub = subs.findLast ? subs.findLast(s => s.classList.contains('open')) : subs.filter(s => s.classList.contains('open')).pop();
    if (openSub) { setSub(openSub, false); if (openSub.firstElementChild) openSub.firstElementChild.focus(); return; }
    if (tlMenu && tlMenu.classList.contains('open')) { psUnpinTl(); if (tlMore) tlMore.focus(); }
  });

  /* ================================================================
     4. FILE HANDLING, LOCK BLUR, CONVERSION & TOUCH-COMPACT UPLOAD LAYOUT
     ================================================================ */
  const dropzone = $('dropzone');
  const dropPanel = dropzone ? dropzone.closest('.drop-panel') : null;
  const dropActions = dropzone ? dropzone.querySelector('.drop-actions') : null;
  const dropExtrasActions = $('dropExtrasActions');
  const uploadButton = $('uploadButton');
  const input = $('fileInput');
  const btn = $('actionBtn');
  const removeBtn = $('removeBtn');
  const photoActions = document.querySelector('.photo-actions');
  const panel = document.querySelector('.settings-panel');
  const lock = $('portalLockOverlay');
  const docBadgePreview = $('docBadgePreview');
  const docBadgeText = $('docBadgeText');
  const WORD_EXT_RE = /\.(docx|docm|dotx|dotm)$/i;
  const wordExt = name => { const m = String(name).match(WORD_EXT_RE); return m ? m[1].toUpperCase() : null; };
  const docPreviewName = $('docPreviewName');
  const docPreviewMeta = $('docPreviewMeta');
  const scannerLaser = $('scannerLaser');
  const scanningOverlay = $('scanningOverlay');

  const UPLOAD_ICON_SVG = '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m-5 5 5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg>';

  let file = null;
  let pdfUrl = '';
  let run = 0;
  let psBusy = false;
  let dragDepth = 0;
  let state = 'idle';
  let t0 = performance.now();

  let drawStill = null;
  const setState = s => { state = s; t0 = performance.now(); if (drawStill) drawStill(); };

  const customDropdowns = [];
  function closeAllDropdowns(restoreFocus, except) {
    let closed = false;
    customDropdowns.forEach(dd => {
      if (dd !== except && dd.isOpen()) {
        dd.close(restoreFocus);
        closed = true;
      }
    });
    return closed;
  }

  // Lock/blur Box 2 (merged page settings + export options). busy = converting
  let defaultLockTitle = '';
  function setSubwindowsLocked(on, busy) {
    if (!panel || !lock) return;
    if (on) closeAllDropdowns(false);
    const title = lock.querySelector('.pl-title');
    if (title) {
      if (!defaultLockTitle) defaultLockTitle = title.textContent;
      title.textContent = busy ? 'Converting\u2026 please wait' : defaultLockTitle;
    }
    lock.setAttribute('aria-hidden', String(!on));
    panel.classList.toggle('portal-locked', !!on);
    panel.setAttribute('aria-busy', String(!!busy));
    Array.from(panel.children).forEach(child => {
      if (child !== lock) child.inert = !!on;
    });
  }

  function dropPdf() {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl = '';
  }

  function updateDocBadge(f, statusText) {
    if (!f) {
      docBadgePreview.hidden = true;
      docPreviewName.textContent = '';
      docPreviewMeta.innerHTML = '';
      return;
    }
    docBadgePreview.hidden = false;
    if (docBadgeText) docBadgeText.textContent = wordExt(f.name) || 'DOCX';
    docPreviewName.textContent = f.name;
    docPreviewMeta.innerHTML = '';
    [(f.size / 1048576).toFixed(2) + ' MB', wordExt(f.name) || 'Invalid', statusText || 'Ready']
      .forEach(txt => {
        const chip = document.createElement('span');
        chip.className = 'doc-meta-chip';
        chip.textContent = txt;
        docPreviewMeta.appendChild(chip);
      });
  }

  function downloadCurrentPdf() {
    if (!pdfUrl || !file) return;
    const a = document.createElement('a');
    a.href = pdfUrl;
    a.download = file.name.replace(WORD_EXT_RE, '.pdf');
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* ---- Export options ---- */
  const pwInput = $('pdfPassword');
  const pwConfirm = $('pdfPasswordConfirm');
  const modeRadios = Array.from(document.querySelectorAll('input[name="exportMode"]'));
  const pwToggles = Array.from(document.querySelectorAll('.pw-toggle'));
  const errorModal = $('errorPopupModal');
  const errorOk = $('errorPopupOk');
  let errorFocus = null;

  const usePassword = () => modeRadios.some(r => r.checked && r.value === 'password');

  function showPassword(toggle, on) {
    $(toggle.dataset.for).type = on ? 'text' : 'password';
    toggle.textContent = on ? 'Hide' : 'Show';
    toggle.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
    toggle.setAttribute('aria-pressed', String(on));
  }

  function syncExportMode() {
    const on = usePassword();
    [pwInput, pwConfirm].forEach(el => {
      el.disabled = !on;
      el.removeAttribute('aria-invalid');
      if (!on) el.value = '';
    });
    pwToggles.forEach(t => { t.disabled = !on; if (!on) showPassword(t, false); });
    $('passwordFields').classList.toggle('muted', !on);
  }

  function passwordProblem() {
    const a = pwInput.value, b = pwConfirm.value;
    if (!a && !b) return ['Please enter and confirm a password for Password Export.', pwInput];
    if (!a || !b) return ['Please fill in both password fields to continue.', a ? pwConfirm : pwInput];
    if (a !== b) return ['Passwords do not match. Please retype the same password in both fields.', pwConfirm];
    // jsPDF cannot encode other characters reliably; the PDF might never open
    if (!/^[\x20-\x7E]+$/.test(a)) return ['Use only English letters, numbers, spaces and common symbols.', pwInput];
    return null;
  }

  function showError(text, focusTarget) {
    errorFocus = focusTarget;
    focusTarget.setAttribute('aria-invalid', 'true');
    $('errorPopupText').textContent = text;
    errorModal.hidden = false;
    $('app').inert = true;
    errorOk.focus();
  }

  function closeError() {
    errorModal.hidden = true;
    $('app').inert = false;
    if (errorFocus) errorFocus.focus();
  }

  errorOk.addEventListener('click', closeError);
  ['keydown', 'dragover', 'drop'].forEach(type => window.addEventListener(type, e => {
    if (errorModal.hidden) return;
    e.stopImmediatePropagation();
    if (type !== 'keydown') return e.preventDefault();
    if (e.key === 'Escape') { e.preventDefault(); closeError(); }
    else if (e.key === 'Tab') { e.preventDefault(); errorOk.focus(); }
  }, true));

  function reset() {
    run++;
    dropPdf();
    clearPreview();
    cache = null;
    setMode('basic');
    $('pCopies').value = 1;
    showCopiesError('');
    file = null;
    psBusy = false;
    input.value = '';
    modeRadios[0].checked = true;
    syncExportMode();
    showPagesError('');
    showMarginError('');
    $('fileName').textContent = '';
    $('msg').textContent = '';
    dropzone.classList.remove('has-photo', 'show-actions', 'ps-scanning');
    dropzone.style.minHeight = '';
    updateDocBadge(null);
    uploadButton.innerHTML = UPLOAD_ICON_SVG + 'Upload Document';
    uploadButton.disabled = false;
    scannerLaser.classList.add('hidden');
    scanningOverlay.classList.add('hidden');
    setSubwindowsLocked(true);
    btn.disabled = removeBtn.disabled = true;
    btn.textContent = 'Convert to PDF';
    setState('idle');
  }

  function fail(text) {
    psBusy = false;
    dropzone.classList.remove('ps-scanning');
    scannerLaser.classList.add('hidden');
    scanningOverlay.classList.add('hidden');
    uploadButton.disabled = false;
    $('msg').textContent = text;
    if (file) updateDocBadge(file, 'Failed');
    setState('fail');
    removeBtn.disabled = false;
    btn.disabled = !file;
    btn.textContent = file ? 'Try again' : 'Convert to PDF';
    if (file) setSubwindowsLocked(false);
    else { btn.disabled = true; setSubwindowsLocked(true); }
  }

  function clearDropFocus() {
    if (uploadButton && document.activeElement === uploadButton) uploadButton.blur();
    dropzone.classList.remove('show-actions');
  }

  async function showFile(f) {
    reset();
    clearDropFocus();
    if (!dropzone.classList.contains('has-photo')) {
      dropzone.style.minHeight = Math.max(dropzone.offsetHeight, 240) + 'px';
    }
    dropzone.classList.add('has-photo');
    uploadButton.innerHTML = UPLOAD_ICON_SVG + 'Choose Another Document';
    $('fileName').textContent = f.name;
    const ext = wordExt(f.name);
    if (!ext) {
      updateDocBadge(f, 'Unsupported');
      return fail(/\.doc$/i.test(f.name)
        ? 'Legacy binary .doc files are not supported in the browser. Open the file in Word, save as .docx, .docm, .dotx, or .dotm, and upload again.'
        : 'Unsupported file. Please upload a valid Word OpenXML document (.docx, .docm, .dotx, or .dotm).');
    }
    if (f.size > 20 * 1048576) {
      updateDocBadge(f, 'Too large');
      return fail('This file is over 20 MB. Compress its pictures in Word, then upload it again.');
    }
    // Verify OpenXML/ZIP magic bytes (PK\x03\x04) so renamed non-Word files are rejected
    let isZip = false;
    try {
      const head = new Uint8Array(await f.slice(0, 4).arrayBuffer());
      isZip = head[0] === 0x50 && head[1] === 0x4B && head[2] === 0x03 && head[3] === 0x04;
    } catch (e) { isZip = false; }
    if (!isZip) {
      updateDocBadge(f, 'Unsupported');
      return fail('Unsupported file. Please upload a valid Word OpenXML document (.docx, .docm, .dotx, or .dotm).');
    }
    file = f;
    updateDocBadge(f, 'Ready');
    setSubwindowsLocked(false);
    btn.disabled = removeBtn.disabled = false;
    setState('pull');
    schedulePreview();
  }

  /* ---- Print settings ---- */
  const PAPER = { letter: [215.9, 279.4], legal: [215.9, 355.6], tabloid: [279.4, 431.8], statement: [139.7, 215.9], executive: [184.2, 266.7], a3: [297, 420], a4: [210, 297], a5: [148, 210], b4: [257, 364], b5: [182, 257] };
  // [top, left, bottom, right] in mm. Mirrored: left = inside on odd pages
  const MARGINS = { normal: [25.4, 25.4, 25.4, 25.4], narrow: [12.7, 12.7, 12.7, 12.7], moderate: [25.4, 19.1, 25.4, 19.1], wide: [25.4, 50.8, 25.4, 50.8], mirrored: [25.4, 31.8, 25.4, 25.4], office2003: [25.4, 31.8, 25.4, 31.8] };
  const DUPLEX = { one: 'Simplex', long: 'DuplexFlipLongEdge', short: 'DuplexFlipShortEdge', manual: 'Simplex' };

  function showError2(id, field, text) {
    const e = $(id);
    e.textContent = text;
    e.hidden = !text;
    if (field) field.setAttribute('aria-invalid', String(!!text));
  }
  const showPagesError = t => showError2('pPagesError', $('pPagesInput'), t);
  const showMarginError = t => showError2('pMarginError', null, t);

  // "1, 3, 5-8" -> [[1,1],[3,3],[5,8]], or null if invalid
  function parsePages(text) {
    const out = [];
    for (const part of text.split(',')) {
      const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!m) return null;
      const a = +m[1], b = +(m[2] || m[1]);
      if (a < 1 || b < a) return null;
      out.push([a, b]);
    }
    return out;
  }

  function selectPages(total, mode, ranges) {
    const all = Array.from({ length: total }, (_, i) => i + 1);
    if (mode === 'current') return [1];
    if (mode === 'odd') return all.filter(n => n % 2);
    if (mode === 'even') return all.filter(n => n % 2 === 0);
    if (mode !== 'custom') return all;
    if (ranges.some(r => r[1] > total)) throw userError('This document has ' + total + ' page(s). Change the Pages box.');
    return all.filter(n => ranges.some(([a, b]) => n >= a && n <= b));
  }
  const userError = text => Object.assign(new Error(text), { user: true });

  // Best grid for n pages on a sheet: the one giving the largest tiles
  function grid(n, sw, sh, pw, ph) {
    let best;
    for (let cols = 1; cols <= n; cols++) {
      if (n % cols) continue;
      const rows = n / cols, scale = Math.min(sw / cols / pw, sh / rows / ph);
      if (!best || scale > best.scale + 1e-9) best = { cols, rows, scale };
    }
    return best;
  }

  const MM = 96 / 25.4;
  let cache = null, previewSeq = 0, previewTimer = 0, preview = null, zoom = 0, currentPage = 1, observer = null;
  let lastPaper = 'a4', lastMargin = 'normal';
  const isBasic = () => panel.classList.contains('basic');
  const showCopiesError = t => showError2('pCopiesError', $('pCopies'), t);

  const showSizeError = t => showError2('pSizeError', null, t);
  const cm = id => $(id).value.trim() === '' ? NaN : +$(id).value * 10;

  function readSettings() {
    const basic = isBasic();
    const missing = [['JSZip', window.JSZip], ['docx-preview', window.docx], ['html2canvas', window.html2canvas], ['jsPDF', window.jspdf]].filter(x => !x[1]).map(x => x[0]);
    if (missing.length) throw userError('Missing ' + missing.join(', ') + '. Keep the vendor folder beside wordtopdf.html.');
    const mode = basic ? 'all' : $('pRange').value;
    const ranges = mode === 'custom' ? parsePages($('pPagesInput').value) : null;
    if (mode === 'custom' && !ranges) { showPagesError('Enter pages like 1, 3, 5-8.'); return null; }
    const copies = Number($('pCopies').value);
    if (!Number.isInteger(copies) || copies < 1 || copies > 99) { showCopiesError('Enter a whole number from 1 to 99.'); return null; }
    const orientation = $('pOrient').value;
    let size = PAPER[$('pSize').value];
    if ($('pSize').value === 'custom') {
      size = [cm('pWidth'), cm('pHeight')];
      if (!size.every(v => v >= 50 && v <= 1000)) { showSizeError('Width and height must be 5 to 100 cm.'); return null; }
    }
    const [pageW, pageH] = orientation === 'landscape' ? [size[1], size[0]] : size;
    const key = $('pMargin').value;
    let m = MARGINS[key], gutter = 0, gutterTop = false;
    if (key === 'custom') {
      m = ['mTop', 'mLeft', 'mBottom', 'mRight'].map(cm);
      gutter = cm('mGutter');
      gutterTop = $('mGutterPos').value === 'top';
      if (![...m, gutter].every(v => v >= 0 && v <= 100)) { showMarginError('Margins and gutter must be 0 to 10 cm.'); return null; }
    }
    const mirrored = key === 'mirrored';
    // [top, left, bottom, right] for odd and even pages
    const odd = [m[0] + (gutterTop ? gutter : 0), m[1] + (gutterTop ? 0 : gutter), m[2], m[3]];
    const even = mirrored ? [odd[0], odd[3], odd[2], odd[1]] : odd;
    if (pageW - odd[1] - odd[3] < 20 || pageH - odd[0] - odd[2] < 20) {
      showMarginError('Margins must leave at least 2 cm of printable width and height.');
      if ($('pSize').value === 'custom') showSizeError('Page is too small for these margins.');
      return null;
    }
    return { mode, ranges, copies, pageW, pageH, odd, even,
      format: [pageW, pageH], orientation: pageW > pageH ? 'landscape' : 'portrait',
      perSheet: basic ? 1 : +$('pPerSheet').value,
      duplex: DUPLEX[basic ? 'one' : $('pSides').value],
      collate: basic || $('pCollate').selectedIndex === 0 };
  }

  const shot = (el, more) => html2canvas(el, { ...more, scale: 2, backgroundColor: '#ffffff', useCORS: false, logging: false });

  // Defence in depth for the rendered document: drop active content and remote references.
  // <foreignObject> is kept on purpose: docx-preview draws Word text boxes with it.
  function sanitizeRender(root) {
    root.querySelectorAll('script, iframe, object, embed').forEach(el => el.remove());
    root.querySelectorAll('*').forEach(el => {
      [...el.attributes].forEach(a => {
        const name = a.localName.toLowerCase();
        if (name.startsWith('on') || ((name === 'src' || name === 'href') && /^\s*(https?:)?\/\//i.test(a.value))) el.removeAttributeNode(a);
      });
    });
  }

  // Render the Word file, then cut it into page-sized canvases (cached per layout)
  async function capturePages(source, s) {
    const key = [s.pageW, s.pageH, s.odd, s.even].join();
    if (cache && cache.source === source && cache.key === key) return cache.pages;
    const [top, left, bottom, right] = s.odd;
    const host = document.createElement('div');
    host.className = 'wt-render';
    host.setAttribute('aria-hidden', 'true');
    host.inert = true;
    document.body.appendChild(host);
    try {
      await docx.renderAsync(await source.arrayBuffer(), host, null, { inWrapper: true, ignoreWidth: false, ignoreHeight: false, ignoreFonts: false, breakPages: true, useBase64URL: true, renderAltChunks: false });
      sanitizeRender(host);
      if (!host.textContent.trim() && !host.querySelector('img, svg, table')) throw new Error('empty');
      await document.fonts.ready;
      await Promise.all(Array.from(host.querySelectorAll('img'), i => i.decode().catch(() => {})));
      const pages = [];
      for (const sec of host.querySelectorAll('section.docx')) {
        sec.style.width = s.pageW + 'mm';
        sec.style.minHeight = '0';
        sec.style.padding = '0 ' + right + 'mm 0 ' + left + 'mm';
        const body = sec.querySelector(':scope > article') || sec;
        const head = sec.querySelector(':scope > header'), foot = sec.querySelector(':scope > footer');
        [head, foot].forEach(e => { if (e) { e.style.marginTop = e.style.marginBottom = '0'; e.style.minHeight = '0'; } });
        const wide = Math.max(body.offsetWidth, body.scrollWidth);
        const canvas = await shot(body, { width: wide, windowWidth: Math.max(window.innerWidth, wide) });
        const headC = head && head.offsetHeight ? await shot(head) : null;
        const footC = foot && foot.offsetHeight ? await shot(foot) : null;
        const k = canvas.width / wide;               // canvas px per CSS px
        const px = MM * 2;                           // output px per mm
        const contentW = (s.pageW - left - right) * px;
        const fit = Math.min(1, contentW / canvas.width); // shrink overflow
        const full = Math.floor((s.pageH - top - bottom) * px / fit);
        const y0 = body.getBoundingClientRect().top;
        const cuts = Array.from(body.querySelectorAll('p, tr'), e => Math.floor((e.getBoundingClientRect().bottom - y0) * k)).sort((x, y) => x - y);
        for (let y = 0; y < canvas.height - 2 || y === 0;) {
          let end = y + full;
          if (end < canvas.height) end = cuts.filter(v => v > y + full / 2 && v <= end).pop() || end;
          const [t, l, btm] = pages.length % 2 ? s.even : s.odd;
          const page = document.createElement('canvas');
          page.width = Math.round(s.pageW * px);
          page.height = Math.round(s.pageH * px);
          const ctx = page.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, page.width, page.height);
          const h = Math.min(end, canvas.height) - y;
          if (h > 0) ctx.drawImage(canvas, 0, y, canvas.width, h, l * px, t * px, canvas.width * fit, h * fit);
          [[headC, t, 0], [footC, btm, 1]].forEach(([img, space, isFoot]) => {
            if (!img) return;
            const w = Math.min(img.width, page.width), ht = Math.min(img.height, space * px);
            if (w && ht) ctx.drawImage(img, 0, 0, w, ht, l * px, (isFoot ? page.height - space * px : 0) + (space * px - ht) / 2, w, ht);
          });
          pages.push({ data: page.toDataURL('image/jpeg', 0.92) });
          y = end;
          if (pages.length > 300) throw userError('This document is too long to convert here.');
        }
      }
      cache = { source, key, pages };
      return pages;
    } finally { host.remove(); }
  }

  // Sheet list shared by the preview and the PDF
  async function layoutSheets(source, s) {
    const copies = s.copies;
    const src = await capturePages(source, s);
    const nums = s.mode === 'current' ? [Math.min(currentPage, src.length)] : selectPages(src.length, s.mode, s.ranges);
    if (!nums.length) throw userError('No pages match this page range.');
    const sheets = [];
    for (let i = 0; i < nums.length; i += s.perSheet) sheets.push(nums.slice(i, i + s.perSheet));
    const order = [];
    if (s.collate) for (let c = 0; c < copies; c++) order.push(...sheets);
    else sheets.forEach(sh => { for (let c = 0; c < copies; c++) order.push(sh); });
    const g = grid(s.perSheet, s.pageW, s.pageH, s.pageW, s.pageH);
    return { s, src, order, g, first: order.map(sh => sh[0]) };
  }

  // Calls draw(page, x, y, width, height), in mm, for each page on one sheet
  function eachTile(sheet, g, s, draw) {
    sheet.forEach((n, slot) => {
      const x = (slot % g.cols) * s.pageW / g.cols + (s.pageW / g.cols - s.pageW * g.scale) / 2;
      const y = Math.floor(slot / g.cols) * s.pageH / g.rows + (s.pageH / g.rows - s.pageH * g.scale) / 2;
      draw(n, x, y, s.pageW * g.scale, s.pageH * g.scale);
    });
  }

  async function buildPdf(source, s, password) {
    const { src, order, g } = await layoutSheets(source, s);
    const options = { unit: 'mm', format: s.format, orientation: s.orientation, compress: true };
    if (password) options.encryption = {
      userPassword: password,
      ownerPassword: Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join(''),
      userPermissions: ['print', 'modify', 'copy', 'annot-forms']
    };
    const pdf = new window.jspdf.jsPDF(options);
    pdf.viewerPreferences({ Duplex: s.duplex });
    order.forEach((sheet, i) => {
      if (i) pdf.addPage(s.format, s.orientation);
      eachTile(sheet, g, s, (n, x, y, w, h) => pdf.addImage(src[n - 1].data, 'JPEG', x, y, w, h, 'p' + n));
    });
    return pdf.output('blob');
  }

  const stage = $('pvStage');
  let firstPages = [];
  const PT = 72 / 25.4; // preview zoom is relative to the PDF size in points
  const defaultZoom = () => Math.max(25, Math.min(75, Math.floor((stage.clientWidth - 48) / ((preview ? preview.s.pageW * PT : 612) * 96 / 72) * 100)));

  async function drawSheet(c, { s, src, order, g }) {
    const tiles = [];
    eachTile(order[+c.dataset.page - 1], g, s, (n, ...box) => {
      const img = new Image();
      img.src = src[n - 1].data;
      tiles.push({ img, box });
    });
    await Promise.all(tiles.map(t => t.img.decode()));
    const ratio = parseFloat(c.style.width) * Math.min(2, window.devicePixelRatio || 1) / s.pageW; // canvas px per mm
    c.width = s.pageW * ratio;
    c.height = s.pageH * ratio;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(ratio, ratio);
    tiles.forEach(t => ctx.drawImage(t.img, ...t.box));
  }

  function drawSheets() {
    if (observer) observer.disconnect();
    const layout = preview;
    if (!layout) { stage.replaceChildren(); return; }
    const pct = zoom || defaultZoom(), scale = pct / 100 * 96 / 72;
    $('pvZoom').textContent = pct + '%';
    observer = new IntersectionObserver(list => list.forEach(en => {
      const c = en.target;
      if (!en.isIntersecting || c.dataset.done) return;
      c.dataset.done = '1';
      drawSheet(c, layout).catch(() => { delete c.dataset.done; });
    }), { root: stage, rootMargin: '300px' });
    stage.replaceChildren(...layout.order.map((_, i) => {
      const c = document.createElement('canvas');
      c.dataset.page = i + 1;
      c.width = c.height = 1;
      c.style.width = layout.s.pageW * PT * scale + 'px';
      c.style.height = layout.s.pageH * PT * scale + 'px';
      return c;
    }));
    Array.from(stage.children).forEach(c => observer.observe(c));
  }
  function dropPreview() {
    preview = null;
    drawSheets();
  }
  function clearPreview() {
    previewSeq++;
    clearTimeout(previewTimer);
    dropPreview();
    zoom = 0;
    currentPage = 1;
    $('pdfPreviewPanel').hidden = true;
  }
  function schedulePreview() {
    if (!file) return;
    const id = ++previewSeq, source = file;
    clearTimeout(previewTimer);
    $('pdfPreviewPanel').hidden = false;
    $('pvName').textContent = source.name.replace(WORD_EXT_RE, '.pdf');
    $('pvStatus').textContent = 'Rendering\u2026';
    previewTimer = setTimeout(async () => {
      try {
        const s = readSettings();
        if (!s) { dropPreview(); $('pvStatus').textContent = 'Fix the highlighted setting'; return; }
        const layout = await layoutSheets(source, s);
        if (id !== previewSeq) return;
        const top = stage.scrollTop;
        preview = layout;
        firstPages = layout.first;
        drawSheets();
        stage.scrollTop = top;
        $('pvStatus').textContent = layout.order.length + ' page(s)';
      } catch (e) {
        if (id !== previewSeq) return;
        dropPreview();
        $('pvStatus').textContent = e.user ? e.message : 'Preview failed';
      }
    }, 250);
  }
  stage.addEventListener('scroll', () => {
    if (!isBasic() && $('pRange').value === 'current') return;
    const mid = stage.scrollTop + stage.clientHeight / 2;
    const i = Array.from(stage.children).findIndex(c => c.offsetTop + c.offsetHeight > mid);
    currentPage = stage.scrollTop < 5 ? (firstPages[0] || 1) : (firstPages[i < 0 ? Math.max(0, firstPages.length - 1) : i] || 1);
  });
  const zoomBy = d => { zoom = Math.min(250, Math.max(25, (zoom || defaultZoom()) + d)); drawSheets(); };
  $('pvOut').addEventListener('click', () => zoomBy(-15));
  $('pvIn').addEventListener('click', () => zoomBy(15));
  window.addEventListener('resize', () => { if (!zoom && preview) drawSheets(); });

  async function convert() {
    if (!file) return;
    const source = file;
    showPagesError(''); showMarginError(''); showCopiesError(''); showSizeError('');
    let s;
    try { s = readSettings(); } catch (e) { $('msg').textContent = e.message; return; }
    if (!s) return;
    const protect = usePassword();
    if (protect) { const problem = passwordProblem(); if (problem) return showError(...problem); }
    const id = ++run;
    const busy = on => {
      psBusy = on;
      dropzone.classList.toggle('ps-scanning', on);
      scannerLaser.classList.toggle('hidden', !on);
      scanningOverlay.classList.toggle('hidden', !on);
      uploadButton.disabled = btn.disabled = on;
      setSubwindowsLocked(on, on);
    };
    dropPdf();
    $('msg').textContent = '';
    btn.textContent = 'Converting\u2026';
    busy(true);
    updateDocBadge(source, 'Converting\u2026');
    setState('work');
    try {
      const blob = await buildPdf(source, s, protect ? pwInput.value : '');
      if (id !== run) return;
      pdfUrl = URL.createObjectURL(blob);
      busy(false);
      updateDocBadge(source, 'PDF ready');
      btn.textContent = 'Download PDF';
      setState('done');
      downloadCurrentPdf();
    } catch (e) {
      if (id !== run) return;
      busy(false);
      fail(e.user ? e.message : e.message === 'empty' ? 'This document has no content to convert.'
        : 'Conversion failed. The file may be damaged, password protected or too long. Re-save it in Word and try again.');
    }
  }

  function setMode(mode) {
    panel.classList.toggle('basic', mode === 'basic');
    document.querySelectorAll('#settingsModeGroup button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    const rangeF = $('pRangeField'), sidesF = $('pSidesField'), collateF = $('pCollateField'), orientF = $('pOrientField'), sizeF = $('pSizeField'), marginF = $('pMarginField'), traySize = $('pCustomSize'), trayMargins = $('pCustomMargins'), perSheetF = $('pPerSheetField'), copiesF = $('pCopiesField'), pagesTray = $('pPagesTray');
    const exportSec = $('exportOptionsSection');
    // Forward insertion before Export options, in exact top-to-bottom order, so DOM order,
    // CSS grid placement, and keyboard Tab order stay identical in both modes.
    if (mode === 'basic') {
      // Basic: Paper size | Orientation, Margins | Copies first; advanced fields + trays
      // follow (hidden), all before Export options. Toggling back restores Advanced order.
      [sizeF, orientF, marginF, copiesF, rangeF, sidesF, pagesTray, collateF, perSheetF, traySize, trayMargins].forEach(el => panel.insertBefore(el, exportSec));
    } else {
      // Advanced: Page range | Print sides, Pages tray, Collation | Orientation,
      // Paper size | Margins, Custom Paper Size, Custom Margins, Pages per sheet | Copies
      [rangeF, sidesF, pagesTray, collateF, orientF, sizeF, marginF, traySize, trayMargins, perSheetF, copiesF].forEach(el => panel.insertBefore(el, exportSec));
    }
    [['pSize', 'a4'], ['pMargin', 'normal']].forEach(([id, fallback]) => {
      const opt = $(id).querySelector('option[value="custom"]');
      opt.hidden = opt.disabled = mode === 'basic';
      if (mode === 'basic' && $(id).value === 'custom') $(id).value = fallback;
    });
    showMarginError('');
    showSizeError('');
    syncSettings();
    closeAllDropdowns(false);
  }

  btn.addEventListener('click', () => {
    if (!pdfUrl) return convert();
    downloadCurrentPdf();
  });
  // layout = the preview must be rebuilt too
  function invalidatePdf(layout = true) {
    if (!file) return;
    if (layout) schedulePreview();
    if (!pdfUrl) return;
    dropPdf();
    btn.textContent = 'Convert to PDF';
    updateDocBadge(file, 'Ready');
    setState('ready');
  }
  const CHEVRON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

  function initCustomDropdowns() {
    document.querySelectorAll('.ps-field select').forEach(select => {
      const field = select.closest('.ps-field');
      let wrap = select.closest('.wt-dd');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'country-picker dd wt-dd';
        select.parentNode.insertBefore(wrap, select);
        wrap.appendChild(select);
      }
      select.classList.add('country-native');
      select.tabIndex = -1;
      select.setAttribute('aria-hidden', 'true');

      const labelEl = field ? field.querySelector('label[for="' + select.id + '"]') : null;
      if (labelEl && !labelEl.id) labelEl.id = select.id + 'Label';

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'country-current wt-dd-trigger';
      trigger.id = select.id + 'Trigger';
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.setAttribute('aria-controls', select.id + 'Menu');

      const labelSpan = document.createElement('span');
      labelSpan.className = 'dd-label';
      labelSpan.id = select.id + 'CurrentLabel';
      const ariaLabel = select.getAttribute('aria-label');
      if (labelEl) trigger.setAttribute('aria-labelledby', labelEl.id + ' ' + labelSpan.id);
      else if (ariaLabel) trigger.setAttribute('aria-label', ariaLabel);
      const describedBy = select.getAttribute('aria-describedby');
      if (describedBy) trigger.setAttribute('aria-describedby', describedBy);

      const chev = document.createElement('span');
      chev.className = 'country-chevron';
      chev.setAttribute('aria-hidden', 'true');
      chev.innerHTML = CHEVRON_SVG;

      trigger.appendChild(labelSpan);
      trigger.appendChild(chev);

      const menu = document.createElement('div');
      menu.className = 'country-menu dd-menu wt-dd-menu';
      menu.id = select.id + 'Menu';
      menu.setAttribute('role', 'listbox');
      if (labelEl) menu.setAttribute('aria-labelledby', labelEl.id);
      menu.hidden = true;

      const optBtns = Array.from(select.options).map(opt => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'country-option';
        b.setAttribute('role', 'option');
        b.tabIndex = -1;
        b.dataset.value = opt.value;
        b.hidden = opt.hidden;

        const textWrap = document.createElement('span');
        textWrap.className = 'po-text';
        const nameSpan = document.createElement('span');
        nameSpan.className = 'po-name';
        nameSpan.textContent = opt.textContent;
        textWrap.appendChild(nameSpan);

        const subText = (opt.dataset.sub || '').trim();
        if (subText) {
          const subSpan = document.createElement('span');
          subSpan.className = 'po-size';
          subSpan.textContent = subText;
          textWrap.appendChild(subSpan);
        }

        b.appendChild(textWrap);
        menu.appendChild(b);
        return b;
      });

      wrap.appendChild(trigger);
      wrap.appendChild(menu);

      const dd = {
        select,
        wrap,
        trigger,
        menu,
        isOpen: () => !menu.hidden,
        sync() {
          const cur = select.selectedOptions[0] || select.options[0];
          labelSpan.textContent = cur ? cur.textContent : '';
          optBtns.forEach(b => {
            const sel = b.dataset.value === select.value;
            b.classList.toggle('selected', sel);
            b.setAttribute('aria-selected', String(sel));
            const o = Array.from(select.options).find(x => x.value === b.dataset.value);
            b.hidden = o.hidden || o.disabled;
          });
        },
        open(focusOption) {
          closeAllDropdowns(false, dd);
          menu.hidden = false;
          wrap.classList.add('open');
          if (field) field.classList.add('dd-open');
          trigger.setAttribute('aria-expanded', 'true');
          wrap.classList.remove('drop-up');
          const t = trigger.getBoundingClientRect(), need = menu.offsetHeight + 12;
          wrap.classList.toggle('drop-up', window.innerHeight - t.bottom < need && t.top > window.innerHeight - t.bottom);
          const active = optBtns.find(b => b.dataset.value === select.value) || optBtns[0];
          if (active) {
            active.scrollIntoView({ block: 'nearest' });
            if (focusOption) active.focus();
          }
        },
        close(restoreFocus) {
          if (menu.hidden) return;
          menu.hidden = true;
          wrap.classList.remove('open');
          if (field) field.classList.remove('dd-open');
          trigger.setAttribute('aria-expanded', 'false');
          if (restoreFocus) trigger.focus();
        }
      };

      function choose(val) {
        const changed = select.value !== val;
        select.value = val;
        dd.sync();
        dd.close(true);
        if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
      }

      if (labelEl) {
        labelEl.addEventListener('click', e => {
          e.preventDefault();
          trigger.focus();
        });
      }

      trigger.addEventListener('click', e => {
        e.stopPropagation();
        if (dd.isOpen()) dd.close(false);
        else dd.open(false);
      });

      trigger.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          dd.open(true);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (dd.isOpen()) dd.close(true);
          else dd.open(true);
        } else if (e.key === 'Escape' && dd.isOpen()) {
          e.preventDefault();
          e.stopPropagation();
          dd.close(true);
        }
      });

      optBtns.forEach(b => {
        b.addEventListener('click', e => {
          e.stopPropagation();
          choose(b.dataset.value);
        });
        b.addEventListener('keydown', e => {
          const shown = optBtns.filter(x => !x.hidden), idx = shown.indexOf(b);
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            shown[(idx + 1) % shown.length].focus();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            shown[(idx - 1 + shown.length) % shown.length].focus();
          } else if (e.key === 'Home') {
            e.preventDefault();
            shown[0].focus();
          } else if (e.key === 'End') {
            e.preventDefault();
            shown[shown.length - 1].focus();
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            choose(b.dataset.value);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            dd.close(true);
          } else if (e.key === 'Tab') {
            dd.close(false);
          }
        });
      });

      dd.sync();
      customDropdowns.push(dd);
    });

    document.addEventListener('click', e => {
      if (!e.target.closest('.wt-dd')) closeAllDropdowns(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && closeAllDropdowns(true)) {
        e.preventDefault();
      }
    });
  }

  function syncSettings() {
    ['pRange', 'pSides', 'pCollate', 'pPerSheet'].forEach(i => $(i).closest('.ps-field').classList.add('adv-only'));
    document.querySelectorAll('.ps-field select').forEach(s => {
      const sub = $(s.id + 'Sub');
      if (sub) sub.textContent = s.selectedOptions[0].dataset.sub || '';
    });
    customDropdowns.forEach(dd => dd.sync());
    $('pCustomMargins').hidden = $('pMargin').value !== 'custom';
    $('pCustomSize').hidden = $('pSize').value !== 'custom';
    $('pPagesTray').hidden = isBasic() || $('pRange').value !== 'custom';
  }

  initCustomDropdowns();

  ['pRange', 'pSides', 'pCollate', 'pOrient', 'pSize', 'pMargin', 'pPerSheet', 'mGutterPos'].forEach(i => $(i).addEventListener('change', () => {
    if (i === 'pSize') {
      if ($(i).value !== 'custom') lastPaper = $(i).value;
      else [$('pWidth').value, $('pHeight').value] = PAPER[lastPaper].map(v => (v / 10).toFixed(2));
    }
    if (i === 'pMargin') {
      if ($(i).value !== 'custom') lastMargin = $(i).value;
      else ['mTop', 'mLeft', 'mBottom', 'mRight'].forEach((id, n) => { $(id).value = (MARGINS[lastMargin][n] / 10).toFixed(2); });
    }
    showSizeError('');
    if (i === 'pRange' && $(i).value === 'all') $('pPagesInput').value = '';
    showPagesError('');
    showMarginError('');
    syncSettings();
    invalidatePdf();
    if (i === 'pRange' && $(i).value === 'custom' && !isBasic()) $('pPagesInput').focus();
  }));
  $('pPagesInput').addEventListener('input', () => {
    const text = $('pPagesInput').value;
    if (text.trim()) $('pRange').value = 'custom';
    showPagesError($('pRange').value === 'custom' && !parsePages(text) ? 'Enter pages like 1, 3, 5-8.' : '');
    syncSettings();
    invalidatePdf();
  });
  ['mTop', 'mBottom', 'mLeft', 'mRight', 'mGutter', 'pWidth', 'pHeight'].forEach(i => $(i).addEventListener('input', () => { showMarginError(''); showSizeError(''); invalidatePdf(); }));
  lastPaper = $('pSize').value; lastMargin = $('pMargin').value;
  syncSettings();

  let arrowKey = false; // do not pull focus away while arrowing between radios
  modeRadios.forEach(r => {
    r.addEventListener('keydown', e => { arrowKey = e.key.startsWith('Arrow'); });
    r.addEventListener('pointerdown', () => { arrowKey = false; });
    r.addEventListener('change', () => {
      syncExportMode();
      invalidatePdf(false);
      if (usePassword() && !arrowKey) pwInput.focus();
    });
  });
  [pwInput, pwConfirm].forEach(el => {
    el.addEventListener('input', () => { el.removeAttribute('aria-invalid'); invalidatePdf(false); });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' && !btn.disabled) btn.click(); });
  });
  pwToggles.forEach(t => t.addEventListener('click', () => showPassword(t, t.getAttribute('aria-pressed') !== 'true')));
  syncExportMode();
  removeBtn.addEventListener('click', reset);
  $('pCopies').addEventListener('input', () => { showCopiesError(''); invalidatePdf(); });
  document.querySelectorAll('#settingsModeGroup button').forEach(b => b.addEventListener('click', () => {
    setMode(b.dataset.mode);
    showPagesError('');
    invalidatePdf();
  }));

  /* Touch-compact layout (<= 1024px AND touch / no hover): buttons live under the dropzone, no hover overlay */
  const narrowMQ = window.matchMedia('(max-width: 1024px)');
  const touchMQ = window.matchMedia('(hover: none), (pointer: coarse)');
  const phoneMQ = window.matchMedia('(max-width: 480px)');
  const isTouchCompact = () => narrowMQ.matches && touchMQ.matches;

  uploadButton.addEventListener('click', e => {
    e.stopPropagation();
    if (!psBusy) input.click();
  });
  dropzone.addEventListener('click', e => {
    if (e.target.closest('#uploadButton, #removeBtn, #scanningOverlay')) return;
    if (psBusy) return;
    if (dropzone.classList.contains('has-photo')) {
      if (isTouchCompact()) return;
      if (touchMQ.matches) { dropzone.classList.toggle('show-actions'); return; }
    }
    input.click();
  });
  input.addEventListener('change', () => {
    const f = input.files && input.files[0];
    input.value = '';
    if (f) showFile(f);
  });

  const actBreak = Object.assign(document.createElement('span'), { className: 'ps-act-break', ariaHidden: 'true' });
  let lastCompact = null, lastHas = null, lastPhone = null, layoutBusy = false;
  function layoutDropExtras() {
    if (layoutBusy || !dropPanel || !dropActions || !dropExtrasActions) return;
    const compact = isTouchCompact();
    const has = dropzone.classList.contains('has-photo');
    const phone = phoneMQ.matches;
    if (compact === lastCompact && has === lastHas && phone === lastPhone) return;
    layoutBusy = true; lastCompact = compact; lastHas = has; lastPhone = phone;
    try {
      dropPanel.classList.toggle('touch-compact', compact);
      if (compact) dropzone.classList.remove('show-actions');
      const host = compact && has ? dropExtrasActions : dropActions;
      if (uploadButton.parentElement !== host) host.appendChild(uploadButton);
      const inUpload = phone && has;
      if (inUpload) host.appendChild(actBreak); else actBreak.remove();
      if (removeBtn.parentElement !== (inUpload ? host : photoActions)) {
        (inUpload ? host : photoActions).appendChild(removeBtn);
      }
      photoActions.classList.toggle('ps-moved', inUpload);
    } finally { layoutBusy = false; }
  }
  new MutationObserver(layoutDropExtras).observe(dropzone, { attributes: true, attributeFilter: ['class'] });
  [narrowMQ, touchMQ, phoneMQ].forEach(mq => (mq.addEventListener ? mq.addEventListener('change', layoutDropExtras) : mq.addListener(layoutDropExtras)));
  window.addEventListener('resize', layoutDropExtras);
  layoutDropExtras();

  reset();

  /* ================================================================
     5. COFFEE-POUR DRAG EFFECT (copied from Photo Studio)
     ================================================================ */
  const dragOverlay = $('dragOverlay');
  const dragDrops = $('dragDrops');
  const dragFx = dragOverlay.querySelector('.drag-fx');
  const NS = 'http://www.w3.org/2000/svg';
  const IMPACT = { x: 258, y: 352 }, LIP = { x: 301, y: 133 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  function blobPath(cx, cy, base, n) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(-.05, .05);
      const r = base * (i % 2 === 0 ? rnd(1.0, 1.45) : rnd(.72, .95));
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const f = v => v.toFixed(1);
    const m0 = mid(pts[n - 1], pts[0]);
    let d = `M${f(m0[0])} ${f(m0[1])}`;
    for (let i = 0; i < n; i++) {
      const p = pts[i], m = mid(p, pts[(i + 1) % n]);
      d += `Q${f(p[0])} ${f(p[1])} ${f(m[0])} ${f(m[1])}`;
    }
    return d + 'Z';
  }
  [['s1', 34], ['s2', 30], ['s3', 26]].forEach(([cls, n]) =>
    dragOverlay.querySelector('.' + cls).setAttribute('d', blobPath(IMPACT.x, IMPACT.y, 100, n)));
  const G = 1500;
  function spawn(x, y, vx, vy, r, delay, color, fall) {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r);
    c.setAttribute('fill', color); c.style.opacity = 0;
    dragDrops.appendChild(c);
    const T = (-vy + Math.sqrt(vy * vy + 2 * G * fall)) / G;
    const N = 14, kf = [];
    for (let i = 0; i <= N; i++) {
      const t = T * i / N;
      kf.push({ transform: `translate(${vx * t}px, ${vy * t + .5 * G * t * t}px)`, opacity: i === N ? 0 : 1 });
    }
    c.animate(kf, { duration: T * 1000, delay: delay * 1000, fill: 'forwards', easing: 'linear' });
  }
  function buildDroplets() {
    dragDrops.replaceChildren();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cols = ['#b8691a', '#cc8226', '#a3540f', '#e8a845', '#9a4d0c'];
    for (let i = 0; i < 5; i++)
      spawn(LIP.x - rnd(0, 10), LIP.y - rnd(0, 8), -rnd(20, 70), rnd(-30, 20), rnd(2, 3.4), .72 + i * .045, '#a3540f', 240);
    for (let i = 0; i < 50; i++) {
      const first = i < 30;
      const ang = -Math.PI / 2 + rnd(-1.1, 1.1);
      const sp = rnd(380, 820) * (first ? 1 : .7);
      spawn(IMPACT.x + rnd(-14, 14), IMPACT.y, Math.cos(ang) * sp, Math.sin(ang) * sp,
        rnd(2.5, 8), first ? rnd(1.1, 1.4) : rnd(1.4, 2.5), pick(cols), 50);
    }
  }
  let dragFxTimer;
  const isFileDrag = e => !!e.dataTransfer && (!e.dataTransfer.types || Array.from(e.dataTransfer.types).includes('Files'));
  function playDragFx() {
    clearTimeout(dragFxTimer);
    if (dropzone.classList.contains('dragover') && !dropzone.classList.contains('drag-leaving')) return;
    dropzone.classList.remove('dragover', 'drag-leaving', 'drag-dropped');
    dragFx.setAttribute('preserveAspectRatio', 'xMidYMax meet');
    const w = dropzone.clientWidth, h = dropzone.clientHeight, k = Math.min(w / 680, h / 420) || 1;
    const far = Math.hypot(Math.max(w / 2 + 42 * k, w / 2 - 42 * k) / k, Math.max(h / k - 8, 8));
    dragOverlay.style.setProperty('--drag-splat', Math.max(14, Math.ceil(far / 62)));
    void dragOverlay.offsetWidth;
    buildDroplets();
    dropzone.classList.add('dragover');
  }
  function stopDragFx(immediate, dropped) {
    dragDepth = 0;
    if (!dropzone.classList.contains('dragover')) return;
    if (!immediate && dropzone.classList.contains('drag-leaving')) return;
    clearTimeout(dragFxTimer);
    const end = () => { dropzone.classList.remove('dragover', 'drag-leaving', 'drag-dropped'); dragDrops.replaceChildren(); };
    if (immediate) return end();
    dropzone.classList.toggle('drag-dropped', !!dropped);
    dropzone.classList.add('drag-leaving');
    dragFxTimer = setTimeout(end, dropped ? 350 : 500);
  }
  const onDragOver = e => {
    e.preventDefault();
    if (!isFileDrag(e)) return;
    if (psBusy) stopDragFx(true); else playDragFx();
  };
  dropzone.addEventListener('dragenter', e => { if (isFileDrag(e)) dragDepth++; onDragOver(e); });
  dropzone.addEventListener('dragover', onDragOver);
  dropzone.addEventListener('dragleave', e => {
    e.preventDefault();
    if (!isFileDrag(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (e.relatedTarget ? !dropzone.contains(e.relatedTarget) : !dragDepth) stopDragFx();
  });
  window.addEventListener('drop', () => stopDragFx(false, true));
  window.addEventListener('dragend', () => stopDragFx());
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    stopDragFx(false, true);
    if (psBusy) return;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) showFile(f);
  });

  /* ================================================================
     6. MAGICIAN BEAVER ANIMATION
        States:
          - idle: random magician prep actions (wand flourish, hat tip & peek, palm taps)
          - pull: WAND paw (right paw, pR) takes the hat OFF the head and holds it
                  upside-down IN FRONT of the beaver's belly; FREE paw (left paw, pL)
                  reaches INTO the open hat mouth and pulls the DOCX straight out of the hat;
                  then WAND paw puts the hat back on the head!
          - ready: FREE paw holds DOCX; WAND paw slowly circles DOCX with wand
          - work: faster spell-circling around DOCX with bright twin sparkles
          - done: wand taps DOCX -> sparkle + smoke burst -> magically converts to PDF!
          - fail: wand fizzles, dark smoke puffs, DOCX shakes askew, hat pops & flops crooked over eyes, frown!
     ================================================================ */
  const still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const svgEl = $('beaver');
  const setAttr = (id, attrs) => {
    const e = $(id);
    if (!e) return;
    for (const k in attrs) e.setAttribute(k, attrs[k]);
  };
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const smooth = u => { u = clamp01(u); return u * u * (3 - 2 * u); };
  const lerp = (a, b, u) => a + (b - a) * u;
  const mixPt = (a, b, u) => { u = smooth(u); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
  const easeOutBack = u => { u = clamp01(u); const c1 = 1.6, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };

  const HEAD_HAT = [232, 38];       // Hat brim center on head
  const BELLY_HAT = [242, 392];     // Hat brim center held upside-down in front of beaver
  const HAT_GRIP_DX = 114;          // Right brim grip offset (held by WAND paw pR)
  const DOC_HOLD = [142, 378];      // Where FREE paw pL displays DOCX/PDF after pulling from hat
  const WAND_LEN = 104;
  const REST_L = [120, 408];
  const REST_R = [356, 392];
  const REST_WAND_ANG = -125;       // Rest wand angle; wand length is always WAND_LEN

  const MOUTH_SLY = 'M146,222 C150,246 178,254 210,248 C242,254 272,246 276,222';
  const MOUTH_SMILE = 'M142,218 C150,252 178,262 210,252 C242,262 270,252 278,218';
  const MOUTH_FROWN = 'M152,252 C162,232 186,228 210,228 C234,228 258,232 268,252';
  const CHIN_SMILE = 'M165,292 C190,308 232,308 256,288';
  const CHIN_FROWN = 'M165,302 C190,292 232,292 256,300';

  function wandTip(paw, angleDeg) {
    const rad = angleDeg * Math.PI / 180;
    return [paw[0] + Math.cos(rad) * WAND_LEN, paw[1] + Math.sin(rad) * WAND_LEN];
  }
  function wandTowards(paw, target) {
    const dx = target[0] - paw[0], dy = target[1] - paw[1];
    const len = Math.hypot(dx, dy) || 1;
    return [paw[0] + (dx / len) * WAND_LEN, paw[1] + (dy / len) * WAND_LEN];
  }
  function setLids(leftClose, rightClose) {
    // 0 = mysterious half-lid, 1 = closed blink/squint, -0.35 = wide surprised
    const lY = lerp(120, 152, leftClose);
    const rY = lerp(118, 146, rightClose);
    setAttr('lidL', { d: `M100,80 H200 V${lY.toFixed(1)} Q146,${(lY - 12).toFixed(1)} 100,${lY.toFixed(1)} Z` });
    setAttr('lidR', { d: `M230,90 H310 V${rY.toFixed(1)} Q268,${(rY - 8).toFixed(1)} 230,${rY.toFixed(1)} Z` });
  }

  function renderBeaverAt(curState, s, nowSec) {
    const a = still ? 0 : nowSec;
    let L = REST_L.slice();
    let R = REST_R.slice();
    let T = wandTip(R, REST_WAND_ANG);
    let hatPos = HEAD_HAT.slice();
    let hatRot = 0;
    let hatSy = 1;           // +1 upright on head, -1 upside-down bucket held in front
    let showHatHole = 0;
    let docPos = DOC_HOLD.slice();
    let docScale = 1;
    let docRot = 0;
    let docOp = 0;
    let clipToHat = false;
    let pdfOp = 0;
    let pdfScale = 1;
    let sp = 0, spAt = [232, 300];
    let sp2 = 0, sp2At = [232, 300];
    let sm = 0, smAt = DOC_HOLD.slice(), smScale = 1;
    let px = 0, py = 0;
    let bLy = 0, bRy = 0, bLa = 0, bRa = 0;
    let lidL = 0.08, lidR = 0.14;
    let mouth = MOUTH_SLY, chin = CHIN_SMILE;
    let tailRot = Math.sin(a * 2.2) * 2.5;
    let headRot = 0;

    const orbit = k => [DOC_HOLD[0] + 74 * Math.cos(k), DOC_HOLD[1] + 68 * Math.sin(k)];

    if (curState === 'idle') {
      // Continuous 12s seamless loop. Every action eases out of and back into
      // (REST_L, REST_R, REST_WAND_ANG, HEAD_HAT); the wand always keeps WAND_LEN.
      const c = a % 12;
      const headGrip = [HEAD_HAT[0] + HAT_GRIP_DX, HEAD_HAT[1]];
      const FLOURISH_R = [354, 378];
      const FLOURISH_ANG = -150;
      const PALM_L = [212, 396];
      const PALM_R = [332, 376];
      const PALM_ANG = -185; // wandTip(PALM_R, PALM_ANG) points at the left palm
      let ang = REST_WAND_ANG;
      if (c < 0.6) {
        // 0.0-0.6s: raise R into flourish start pose, rotate wand -125 -> flourish angle
        const u = smooth(c / 0.6);
        R = mixPt(REST_R, FLOURISH_R, c / 0.6);
        ang = lerp(REST_WAND_ANG, FLOURISH_ANG, u);
        px = lerp(0, 4, u); py = lerp(0, 4, u);
      } else if (c < 3.2) {
        // 0.6-3.2s: figure-8 flourish at fixed wand length, sparkles fade in/out
        const p = (c - 0.6) / 2.6;
        const env = Math.sin(p * Math.PI);
        R = [FLOURISH_R[0] + Math.cos(p * Math.PI * 4) * 14 * env, FLOURISH_R[1] + Math.sin(p * Math.PI * 4) * 10 * env];
        ang = FLOURISH_ANG + Math.sin(p * Math.PI * 4) * 55 * env;
        px = Math.sin(p * Math.PI * 4) * 4; py = 4;
        sp = env * 0.85;
      } else if (c < 3.8) {
        // 3.2-3.8s: ease R and wand angle back to rest
        const u = smooth((c - 3.2) / 0.6);
        R = mixPt(FLOURISH_R, REST_R, (c - 3.2) / 0.6);
        ang = lerp(FLOURISH_ANG, REST_WAND_ANG, u);
        px = lerp(4, 0, u); py = lerp(4, 0, u);
      } else if (c < 4.5) {
        // 3.8-4.5s: reach R up to the hat grip, rotate wand -125 -> -55
        const u = smooth((c - 3.8) / 0.7);
        R = mixPt(REST_R, headGrip, (c - 3.8) / 0.7);
        ang = lerp(REST_WAND_ANG, -55, u);
        px = 2 * u; py = -4 * u;
        bRy = -6 * u;
      } else if (c < 6.2) {
        // 4.5-6.2s: hat tip & peek
        const p = c - 4.5;
        const lift = p < 0.4 ? smooth(p / 0.4) : p < 1.3 ? 1 : 1 - smooth((p - 1.3) / 0.4);
        hatPos = [HEAD_HAT[0] - 8 * lift, HEAD_HAT[1] - 26 * lift];
        hatRot = -9 * lift;
        R = [hatPos[0] + HAT_GRIP_DX, hatPos[1]];
        ang = -55;
        px = 2 * lift; py = -4 * lift;
        bRy = -6 * lift;
        sp = Math.sin(clamp01(p / 1.7) * Math.PI) * 0.9;
        spAt = [232, HEAD_HAT[1] - 12];
      } else if (c < 6.8) {
        // 6.2-6.8s: settle hat, lower R + wand back to rest
        const u = smooth((c - 6.2) / 0.6);
        R = mixPt(headGrip, REST_R, (c - 6.2) / 0.6);
        ang = lerp(-55, REST_WAND_ANG, u);
        px = lerp(2, 0, u); py = lerp(-4, 0, u);
        bRy = -6 * (1 - u);
      } else if (c < 7.4) {
        // 6.8-7.4s: move both paws to palm-tap pose, swing wand toward left palm
        const u = smooth((c - 6.8) / 0.6);
        L = mixPt(REST_L, PALM_L, (c - 6.8) / 0.6);
        R = mixPt(REST_R, PALM_R, (c - 6.8) / 0.6);
        ang = lerp(REST_WAND_ANG, PALM_ANG, u);
        py = lerp(0, 6, u);
      } else if (c < 9.6) {
        // 7.4-9.6s: gentle double palm-tap spell at fixed wand length
        const p = c - 7.4;
        const tap = Math.abs(Math.sin(p * Math.PI * 2 / 1.1));
        L = PALM_L.slice();
        R = PALM_R.slice();
        ang = PALM_ANG + tap * 35;
        py = 6;
        sp = clamp01(1 - tap / 0.22);
        spAt = [216, 386];
      } else if (c < 10.4) {
        // 9.6-10.4s: return L, R and wand smoothly to rest
        const u = smooth((c - 9.6) / 0.8);
        L = mixPt(PALM_L, REST_L, (c - 9.6) / 0.8);
        R = mixPt(PALM_R, REST_R, (c - 9.6) / 0.8);
        ang = lerp(PALM_ANG, REST_WAND_ANG, u);
        py = lerp(6, 0, u);
      }
      // 10.4-12.0s: calm rest (defaults above) before seamlessly wrapping to 0.0s
      T = wandTip(R, ang);
      if (sp) spAt = (c >= 0.6 && c < 3.2) ? T : spAt;
      // Occasional subtle blink
      const b = a % 4.3;
      if (b < 0.16) { const k = 1 - Math.abs(b - 0.08) / 0.08; lidL = lerp(0.08, 1, k); lidR = lerp(0.14, 1, k); }
    } else if (curState === 'pull') {
      // Exact requested choreography:
      // 1) WAND paw (pR) lifts the hat off the head and holds it upside-down IN FRONT of the belly
      // 2) FREE paw (pL) reaches INTO the open hat mouth and pulls the DOCX straight OUT of the hat
      // 3) WAND paw carries the hat back onto the head!
      const headGrip = [HEAD_HAT[0] + HAT_GRIP_DX, HEAD_HAT[1]];
      const bellyGrip = [BELLY_HAT[0] + HAT_GRIP_DX, BELLY_HAT[1]];
      const hatArcMid = [338, 224];

      if (s < 0.45) {
        // Reach up with the wand paw to grab the right brim of the hat
        const u = smooth(s / 0.45);
        R = mixPt(REST_R, headGrip, u);
        T = wandTip(R, lerp(REST_WAND_ANG, -48, u));
        px = lerp(0, 4, u); py = lerp(0, -6, u);
        bRy = -6 * u;
      } else if (s < 1.15) {
        // Take hat off head & flip it upside-down in front of the beaver's belly (held by wand paw pR!)
        const u = smooth((s - 0.45) / 0.70);
        const arc = Math.sin(u * Math.PI);
        hatPos = [
          lerp(HEAD_HAT[0], BELLY_HAT[0], u) + arc * 52,
          lerp(HEAD_HAT[1], BELLY_HAT[1], u)
        ];
        hatSy = lerp(1, -1, u);
        hatRot = arc * 12;
        showHatHole = clamp01((-hatSy - 0.05) / 0.45);
        R = [hatPos[0] + HAT_GRIP_DX * Math.cos(hatRot * Math.PI / 180), hatPos[1] + HAT_GRIP_DX * Math.sin(hatRot * Math.PI / 180)];
        T = wandTip(R, lerp(-48, -32, u));
        px = lerp(4, 2, u); py = lerp(-6, 7, u);
      } else if (s < 1.55) {
        // Hold hat steady upside-down in front of beaver; FREE paw pL reaches INTO the hat opening!
        const u = smooth((s - 1.15) / 0.40);
        hatPos = BELLY_HAT.slice();
        hatSy = -1;
        showHatHole = 1;
        R = bellyGrip.slice();
        T = wandTip(R, -32);
        L = mixPt(REST_L, [BELLY_HAT[0] - 14, BELLY_HAT[1] - 2], u);
        px = 1; py = 8;
        bLy = -3 * u; bRy = -4 * u;
      } else if (s < 2.30) {
        // FREE paw pL pulls the DOCX straight UP out of the dark hat cavity (clipped at the brim line!)
        const u = smooth((s - 1.55) / 0.75);
        hatPos = BELLY_HAT.slice();
        hatSy = -1;
        showHatHole = 1;
        R = bellyGrip.slice();
        T = wandTip(R, -30);
        docOp = 1;
        clipToHat = true;
        docPos = [BELLY_HAT[0], lerp(BELLY_HAT[1] + 54, BELLY_HAT[1] - 88, u)];
        L = [docPos[0] - 14, docPos[1] - 54];
        px = 1; py = lerp(8, 3, u);
        bLy = -6; bRy = -6;
        if (u > 0.2 && u < 0.95) {
          sp = Math.sin(((u - 0.2) / 0.75) * Math.PI);
          spAt = [BELLY_HAT[0] + 38, BELLY_HAT[1] - 16];
        }
      } else if (s < 2.80) {
        // Move extracted DOCX cleanly over to display spot; keep holding hat with wand paw
        const u = smooth((s - 2.30) / 0.50);
        hatPos = [lerp(BELLY_HAT[0], BELLY_HAT[0] + 36, u), lerp(BELLY_HAT[1], BELLY_HAT[1] - 24, u)];
        hatSy = -1;
        showHatHole = 1;
        R = [hatPos[0] + HAT_GRIP_DX, hatPos[1]];
        T = wandTip(R, -35);
        docOp = 1;
        clipToHat = false;
        docPos = mixPt([BELLY_HAT[0], BELLY_HAT[1] - 88], DOC_HOLD, u);
        const startL = [BELLY_HAT[0] - 14, BELLY_HAT[1] - 88 - 54];
        const endL = [DOC_HOLD[0] - 34, DOC_HOLD[1] + 24];
        L = mixPt(startL, endL, u);
        px = lerp(1, -3, u); py = lerp(3, 6, u);
      } else if (s < 3.45) {
        // Wand paw lifts the hat back around the right side & sets it right-side-up on the head!
        const u = smooth((s - 2.80) / 0.65);
        const arc = Math.sin(u * Math.PI);
        hatPos = [
          lerp(BELLY_HAT[0] + 36, HEAD_HAT[0], u) + arc * 64,
          lerp(BELLY_HAT[1] - 24, HEAD_HAT[1], u)
        ];
        hatSy = lerp(-1, 1, u);
        hatRot = -arc * 10;
        showHatHole = clamp01((-hatSy - 0.05) / 0.45);
        R = [hatPos[0] + HAT_GRIP_DX * Math.cos(hatRot * Math.PI / 180), hatPos[1] + HAT_GRIP_DX * Math.sin(hatRot * Math.PI / 180)];
        T = wandTip(R, lerp(-35, -52, u));
        docOp = 1;
        docPos = DOC_HOLD.slice();
        L = [DOC_HOLD[0] - 34, DOC_HOLD[1] + 24];
        px = lerp(-3, 2, arc); py = lerp(6, -3, arc);
      } else if (s < 3.85) {
        // Satisfying hat settle + lower wand paw down to ready circling position
        const u = smooth((s - 3.45) / 0.40);
        const bounce = Math.sin(u * Math.PI) * 5;
        hatPos = [HEAD_HAT[0], HEAD_HAT[1] + bounce];
        R = mixPt(headGrip, [318, 392], u);
        T = wandTowards(R, orbit(0));
        docOp = 1;
        docPos = DOC_HOLD.slice();
        L = [DOC_HOLD[0] - 34, DOC_HOLD[1] + 24];
        px = -2; py = 6;
      } else {
        setState('ready');
        return renderBeaverAt('ready', 0, nowSec);
      }
      // Keep hatArcMid referenced cleanly
      void hatArcMid;
    } else if (curState === 'ready' || curState === 'work') {
      const working = curState === 'work';
      const k = a * (working ? 6.8 : 2.8);
      docOp = 1;
      docPos = [DOC_HOLD[0], DOC_HOLD[1] + Math.sin(k * 0.7) * (working ? 5 : 2.5)];
      L = [docPos[0] - 36, docPos[1] + 24];
      const target = orbit(k);
      R = [lerp(312, 344, 0.5) + Math.cos(k) * 18, 376 + Math.sin(k) * 16];
      T = wandTowards(R, target);
      // Slight floating bob while casting spell
      hatPos = [HEAD_HAT[0], HEAD_HAT[1] + (working ? Math.sin(k) * 2.5 : 0)];
      px = Math.cos(k) * 4 - 2;
      py = 5 + Math.sin(k) * 2;
      lidL = working ? 0.22 : 0.10;
      lidR = working ? 0.26 : 0.16;
      bLy = working ? 2 : 0;
      bRy = working ? -5 : -2;
      sp = 1;
      spAt = T;
      if (working) {
        sp2 = 1;
        sp2At = orbit(k + Math.PI);
      }
      tailRot = Math.sin(a * (working ? 10 : 3.2)) * (working ? 6 : 3);
    } else if (curState === 'done') {
      // Wand winds up, taps DOCX at s=0.38s -> magic sparkle & smoke burst -> PDF appears!
      const tapT = 0.38;
      if (s < tapT) {
        const u = smooth(s / tapT);
        const arc = Math.sin(u * Math.PI);
        docOp = 1;
        docPos = DOC_HOLD.slice();
        L = [DOC_HOLD[0] - 36, DOC_HOLD[1] + 24];
        R = mixPt([322, 378], [268, 346], u);
        T = wandTowards(R, [lerp(220, 152, u), lerp(320, 340, u) - arc * 72]);
        px = -2; py = 5;
      } else {
        const after = s - tapT;
        const pop = easeOutBack(clamp01(after / 0.36));
        pdfOp = 1;
        pdfScale = 0.55 + 0.45 * pop;
        docOp = after < 0.14 ? 1 - after / 0.14 : 0;
        docPos = DOC_HOLD.slice();
        L = [DOC_HOLD[0] - 36, DOC_HOLD[1] + 24 - Math.sin(Math.min(after, 0.5) * Math.PI * 2) * 6];
        const pullBack = smooth(after / 0.5);
        R = mixPt([268, 346], [336, 368], pullBack);
        T = wandTowards(R, [215, 290]);
        sp = after < 1.8 ? clamp01(1 - after / 1.8) : 0;
        spAt = [DOC_HOLD[0] + 28, DOC_HOLD[1] - 42];
        sp2 = after < 1.4 ? clamp01(1 - after / 1.4) : 0;
        sp2At = [DOC_HOLD[0] - 34, DOC_HOLD[1] - 28];
        sm = after < 0.9 ? (1 - after / 0.9) * 0.85 : 0;
        smAt = [DOC_HOLD[0], DOC_HOLD[1] - 12];
        smScale = 0.7 + after * 1.1;
        mouth = MOUTH_SMILE;
        bLy = -9 * smooth(after / 0.3);
        bRy = -9 * smooth(after / 0.3);
        lidL = 0.24 * Math.sin(clamp01(after / 0.8) * Math.PI);
        lidR = 0.24 * Math.sin(clamp01(after / 0.8) * Math.PI);
        tailRot = Math.sin(a * 14) * (after < 2.8 ? 14 : 8);
      }
    } else if (curState === 'fail') {
      // Comic misfire animation: wand sputters, smoke puffs up, DOCX shakes & tilts askew,
      // hat pops up in surprise then flops crookedly over the eyes, sheepish frown + head shake!
      const shakeEnv = clamp01(s / 0.1) * (1 - clamp01((s - 1.5) / 0.5));
      const shake = Math.sin(s * 24) * 9 * shakeEnv;
      headRot = shake;
      docOp = 1;
      docPos = [DOC_HOLD[0] + (s < 1.3 ? Math.sin(s * 34) * 8 : 0), DOC_HOLD[1] + 10 * smooth((s - 0.5) / 0.5)];
      docRot = lerp(0, -14, smooth((s - 0.45) / 0.45));
      L = [docPos[0] - 36, docPos[1] + 24];

      if (s < 0.45) {
        const u = s / 0.45;
        R = [318, 376];
        T = [190 + Math.sin(u * 26) * 26, 336 + Math.cos(u * 22) * 20];
        sp = Math.sin(u * Math.PI * 6) > 0 ? 1 : 0;
        spAt = T;
      } else {
        const d = smooth((s - 0.45) / 0.45);
        R = mixPt([318, 376], [358, 434], d);
        T = wandTip(R, lerp(-140, 35, d));
        sm = clamp01(1 - (s - 0.45) / 2.2) * 0.9;
        smAt = [DOC_HOLD[0], DOC_HOLD[1] - 28 - (s - 0.45) * 42];
        smScale = 0.8 + Math.min(s - 0.45, 2) * 0.65;
      }

      // Hat pops straight up in surprise, then flops crooked down over the beaver's brows
      if (s < 0.4) {
        hatPos = HEAD_HAT.slice();
      } else if (s < 0.72) {
        const u = (s - 0.4) / 0.32;
        hatPos = [HEAD_HAT[0], HEAD_HAT[1] - Math.sin(u * Math.PI) * 34];
        hatRot = -6 * u;
      } else {
        const f = smooth((s - 0.72) / 0.35);
        hatPos = [HEAD_HAT[0] - 6 * f, HEAD_HAT[1] + 46 * f];
        hatRot = -11 * f;
      }

      mouth = MOUTH_FROWN;
      chin = CHIN_FROWN;
      bLy = 6; bRy = 6;
      bLa = 15; bRa = -15;
      lidL = -0.15; lidR = -0.15;
      py = 5; px = -shake * 0.2;
      tailRot = -5;
    }

    // Apply face, brows, pupils, mouth, tail
    setAttr('face', { transform: `rotate(${headRot.toFixed(2)} 232 260)` });
    setAttr('ears', { transform: `rotate(${headRot.toFixed(2)} 232 260)` });
    setAttr('browLg', { transform: `translate(0 ${bLy.toFixed(1)}) rotate(${bLa.toFixed(1)} 133 78)` });
    setAttr('browRg', { transform: `translate(0 ${bRy.toFixed(1)}) rotate(${bRa.toFixed(1)} 279 77)` });
    setAttr('pupL', { transform: `translate(${px.toFixed(1)} ${py.toFixed(1)})` });
    setAttr('pupR', { transform: `translate(${(px * 0.7).toFixed(1)} ${(py * 0.7).toFixed(1)})` });
    setLids(lidL, lidR);
    setAttr('mouth', { d: mouth });
    setAttr('chin', { d: chin });
    setAttr('tail', { transform: `rotate(${tailRot.toFixed(2)} 386 320)` });

    // Apply hat (brim + flipping crown + dark cavity + front rim lip)
    const hatTransform = `translate(${hatPos[0].toFixed(1)} ${hatPos[1].toFixed(1)}) rotate(${hatRot.toFixed(1)})`;
    setAttr('hatBack', { transform: hatTransform });
    setAttr('hatFront', { transform: hatTransform, opacity: showHatHole.toFixed(3) });
    setAttr('hatCrown', { transform: `scale(1 ${hatSy.toFixed(3)})` });
    setAttr('hatHole', { opacity: showHatHole.toFixed(3) });

    // Clip DOCX to the hat rim line while emerging from inside the upside-down hat
    if (clipToHat) {
      setAttr('hatPullClipRect', { x: -120, y: -160, width: 760, height: Math.max(0, (hatPos[1] + 2) + 160).toFixed(1) });
      setAttr('docxPullLayer', { 'clip-path': 'url(#hatPullClip)' });
    } else {
      setAttr('docxPullLayer', { 'clip-path': 'none' });
    }

    setAttr('docx', { opacity: docOp.toFixed(3), transform: `translate(${docPos[0].toFixed(1)} ${docPos[1].toFixed(1)}) rotate(${docRot.toFixed(1)}) scale(${docScale.toFixed(3)})` });
    setAttr('pdf', { opacity: pdfOp.toFixed(3), transform: `translate(${DOC_HOLD[0]} ${DOC_HOLD[1]}) scale(${pdfScale.toFixed(3)})` });

    // Arms, paws & wand
    setAttr('aL', { d: `M84,300 Q40,${((300 + L[1]) / 2 + 44).toFixed(1)} ${L[0].toFixed(1)},${L[1].toFixed(1)}` });
    setAttr('aR', { d: `M382,300 Q428,${((300 + R[1]) / 2 + 44).toFixed(1)} ${R[0].toFixed(1)},${R[1].toFixed(1)}` });
    setAttr('pL', { cx: L[0].toFixed(1), cy: L[1].toFixed(1) });
    setAttr('pR', { cx: R[0].toFixed(1), cy: R[1].toFixed(1) });
    setAttr('wand', { d: `M${R[0].toFixed(1)},${R[1].toFixed(1)} L${T[0].toFixed(1)},${T[1].toFixed(1)}` });
    const tipStart = lerp;
    const tx0 = tipStart(R[0], T[0], 0.86);
    const ty0 = tipStart(R[1], T[1], 0.86);
    setAttr('tip', { d: `M${tx0.toFixed(1)},${ty0.toFixed(1)} L${T[0].toFixed(1)},${T[1].toFixed(1)}` });

    setAttr('spark', { opacity: sp.toFixed(3), transform: `translate(${spAt[0].toFixed(1)} ${spAt[1].toFixed(1)}) rotate(${(a * 200).toFixed(1)}) scale(${(1 + 0.28 * Math.sin(a * 12)).toFixed(2)})` });
    setAttr('spark2', { opacity: sp2.toFixed(3), transform: `translate(${sp2At[0].toFixed(1)} ${sp2At[1].toFixed(1)}) rotate(${(-a * 170).toFixed(1)}) scale(${(0.9 + 0.25 * Math.cos(a * 10)).toFixed(2)})` });
    setAttr('smoke', { opacity: sm.toFixed(3), transform: `translate(${smAt[0].toFixed(1)} ${smAt[1].toFixed(1)}) scale(${smScale.toFixed(2)})` });
  }

  // Wrap crown/band/star inside #hatBack with #hatCrown dynamically (or ensure present)
  const hatBack = $('hatBack');
  if (hatBack && !$('hatCrown')) {
    const crown = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    crown.setAttribute('id', 'hatCrown');
    const hatHole = $('hatHole');
    const kids = Array.from(hatBack.children);
    kids.forEach(node => {
      if (node !== hatHole && !(node.tagName === 'ellipse' && node.getAttribute('rx') === '132')) {
        crown.appendChild(node);
      }
    });
    hatBack.insertBefore(crown, hatBack.firstChild);
  }

  const qp = new URLSearchParams(location.search);
  window.__beaver = {
    renderAt: (st, tSec) => { state = st; renderBeaverAt(st, tSec, tSec); },
    setState: s => setState(s)
  };
  if (qp.has('state')) {
    const st = qp.get('state');
    const tv = qp.has('t') ? parseFloat(qp.get('t')) : 1.0;
    renderBeaverAt(st, isNaN(tv) ? 1 : tv, isNaN(tv) ? 1 : tv);
  } else {
    function frame(now) {
      if (svgEl && !document.hidden) renderBeaverAt(state, (now - t0) / 1000, now / 1000);
      requestAnimationFrame(frame);
    }
    if (still) {
      drawStill = () => renderBeaverAt(state, 99, 0);
      drawStill();
    } else requestAnimationFrame(frame);
  }

  /* ================================================================
     7. ROLLING COOKIE CONSENT BANNER (same as Photo Studio)
     ================================================================ */
  (function () {
    const banner = $('treatCard');
    const cookie = $('treat');
    const hop = $('treatHop');
    const spin = $('treatSpin');
    const ask = $('cbAsk');
    const reply = $('cbReply');
    const yes = $('cbYes');
    const no = $('cbNo');
    if (!banner || !cookie) return;

    const SIZE = 76, R = SIZE / 2;
    const easeOut = u => 1 - Math.pow(1 - u, 3);
    const easeIn = u => u * u * u;
    let startX = -SIZE - 24, endX = 0, bLeft = 0, bW = 0, lead = 0, cState = 'idle', raf = 0, roll = null;

    function measure() {
      const b = banner.getBoundingClientRect();
      bLeft = b.left; bW = b.width; endX = b.right - SIZE - 14;
      lead = bW - (endX + R - bLeft);
    }
    function place(x) {
      cookie.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
      spin.style.transform = 'rotate(' + ((x - startX) / R * 57.2958).toFixed(1) + 'deg)';
      const reveal = Math.min(bW, Math.max(0, x + R - bLeft + lead));
      const right = reveal >= bW ? -40 : (bW - reveal);
      banner.style.clipPath = 'inset(-40px ' + right.toFixed(1) + 'px -40px -40px)';
    }
    function runAnim(from, to, ms, ease, done) {
      cancelAnimationFrame(raf);
      const ends = roll = { from, to };
      let startAt = null;
      function step(now) {
        if (startAt === null) startAt = now;
        const u = Math.min(1, (now - startAt) / ms);
        place(ends.from + (ends.to - ends.from) * ease(u));
        if (u < 1) raf = requestAnimationFrame(step); else if (done) done();
      }
      raf = requestAnimationFrame(step);
    }
    function show() {
      if (cState !== 'idle') return;
      measure();
      if (!bW || !window.innerWidth) { setTimeout(show, 300); return; }
      place(startX);
      banner.classList.add('live');
      cookie.classList.add('live');
      cState = 'rolling-in';
      runAnim(startX, endX, 2800, easeOut, () => { cState = 'shown'; });
    }
    function answer(accepted) {
      if (cState !== 'shown') return;
      cState = 'replying';
      yes.disabled = no.disabled = true;
      $('cbReplyTitle').textContent = accepted ? 'Yum! Best. Human. Ever.' : 'Respect the discipline!';
      $('cbReplyText').textContent = accepted
        ? 'Cookie jar refilled. Your settings are safe with us, crumbs and all.'
        : 'More cookies for Philo then. We\u2019ll keep the jar sealed. Stay strong!';
      if (ask.contains(document.activeElement)) document.activeElement.blur();
      ask.inert = true;
      ask.classList.add('off'); ask.setAttribute('aria-hidden', 'true');
      reply.classList.remove('off'); reply.removeAttribute('aria-hidden');
      hop.classList.remove('happy', 'nope');
      void hop.offsetWidth;
      hop.classList.add(accepted ? 'happy' : 'nope');
      setTimeout(() => {
        hop.classList.remove('happy', 'nope');
        measure();
        cState = 'rolling-out';
        runAnim(endX, startX, 1900, easeIn, () => {
          banner.classList.remove('live'); cookie.classList.remove('live');
          banner.style.display = 'none'; cookie.style.display = 'none';
          cState = 'gone';
        });
      }, 2700);
    }
    yes.addEventListener('click', () => answer(true));
    no.addEventListener('click', () => answer(false));
    let resizeFrame = 0;
    window.addEventListener('resize', () => {
      if (cState === 'rolling-in') { measure(); roll.to = endX; return; }
      if (cState === 'rolling-out') { measure(); roll.from = endX; return; }
      if (cState !== 'shown' && cState !== 'replying') return;
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => { if (cState === 'shown' || cState === 'replying') { measure(); place(endX); } });
    });
    function replay() {
      cancelAnimationFrame(raf);
      banner.style.display = ''; cookie.style.display = '';
      banner.classList.remove('live'); cookie.classList.remove('live');
      yes.disabled = no.disabled = false;
      ask.inert = false;
      ask.classList.remove('off'); ask.removeAttribute('aria-hidden');
      reply.classList.add('off'); reply.setAttribute('aria-hidden', 'true');
      cState = 'idle';
      show();
    }
    window.replayTreat = replay;
    const go = () => (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(show, 700));
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true });
    else go();
    window.addEventListener('pageshow', e => { if (e.persisted) replay(); });
  })();
})();
