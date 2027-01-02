(function () {
      let psExportKB = 230;
      let psPreset = null;
      let psPresetSizeResult = null;   /* probe of a preset minimum: { key, status, targetKB } */
      let psPresetProbeSeq = 0;
      let psTooSmallWarnedKey = '';
      let psCountrySearchReset = null;
      let psResetPresetSelection = null;
      let psApplyEditedPhoto = null;
      let psResetEditState = null;
      let psUnpinTl = null;
      let psPopupOpener = null;
      let psPopupField = null;   /* input to jump to when the popup is dismissed with OK / Escape */
      function psFocusPopupField() {
        const field = psPopupField;
        psPopupField = null;
        if (!field || !field.isConnected) return false;
        field.focus({ preventScroll: true });
        field.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return true;
      }

      /* one place that closes every dropdown / popover, except the menu being opened */
      function closeAllMenus(except) {
        const shut = (menu, trigger) => {
          if (!menu || menu === except) return;
          menu.hidden = true;
          if (trigger) trigger.setAttribute('aria-expanded', 'false');
        };
        shut(document.getElementById('countryMenu'), document.getElementById('countryCurrent'));
        shut(document.getElementById('presetMenu'), document.getElementById('presetCurrent'));
        document.querySelectorAll('.dd').forEach(dd => shut(dd.querySelector('.dd-menu'), dd.querySelector('.country-current')));
        const tl = document.querySelector('.tl-menu');
        if (tl && tl !== except && psUnpinTl) psUnpinTl();
      }
      /* Escape: popup first, then open menus. The edit modal has its own handler and wins while open. */
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        const modal = document.getElementById('editModal');
        if (modal && modal.classList.contains('open')) return;
        const popup = document.getElementById('camPopup');
        if (popup && popup.classList.contains('on')) {
          popup.classList.remove('on');
          if (!psFocusPopupField() && psPopupOpener && psPopupOpener.isConnected) psPopupOpener.focus();
          return;
        }
        const tl = document.querySelector('.tl-menu');
        let trigger = null;
        if (tl && tl.classList.contains('open')) trigger = tl.querySelector('.tl-more');
        document.querySelectorAll('#countryMenu, #presetMenu, .dd-menu').forEach(m => {
          if (m.hidden || m.closest('[aria-hidden="true"]')) return;
          const host = m.closest('.dd');
          trigger = host ? host.querySelector('.country-current')
            : document.getElementById(m.id === 'countryMenu' ? 'countryCurrent' : 'presetCurrent');
        });
        if (!trigger) return;
        closeAllMenus();
        trigger.focus();
      });

/* ---- script 1 ---- */
      const app = document.getElementById('app');
      const countryCurrent = document.getElementById('countryCurrent');
      const countryMenu = document.getElementById('countryMenu');
      const countryNative = document.getElementById('country');
      countryCurrent.addEventListener('click', () => {
        const opening = countryMenu.hidden;
        if (opening) closeAllMenus(countryMenu);
        countryMenu.hidden = !opening;
        countryCurrent.setAttribute('aria-expanded', String(opening));
        if (opening && psCountrySearchReset) psCountrySearchReset();
        if (opening) document.getElementById('countrySearch').focus();
      });
      document.addEventListener('click', event => {
        if (!document.getElementById('countryPicker').contains(event.target)) {
          countryMenu.hidden = true;
          countryCurrent.setAttribute('aria-expanded', 'false');
        }
      });

      const themeToggle = document.getElementById('themeToggle');
      themeToggle.setAttribute('aria-checked', String(document.body.classList.contains('dark')));
      themeToggle.addEventListener('click', e => {
        const dark = document.body.classList.toggle('dark');
        e.currentTarget.setAttribute('aria-checked', String(dark));
        try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (_) { /* storage unavailable */ }
      });
      const nbSwitch = document.getElementById('nameBarSwitch'), nbPanel = document.getElementById('nameBar');
      const nbDate = document.getElementById('nbDate'), nbPick = document.getElementById('nbDatePick');
      nbDate.addEventListener('input', e => {
        /* pasted dates: yyyy-mm-dd, yyyy/mm/dd, d.m.yyyy ... -> dd-mm-yyyy */
        const focused = document.activeElement === nbDate, sel = nbDate.selectionStart;
        const atEnd = sel === null || sel >= nbDate.value.length;
        const digitsBefore = atEnd ? 0 : nbDate.value.slice(0, sel).replace(/\D/g, '').length;
        const editing = !atEnd || /^delete/.test(e.inputType || '');   /* editing digits, not pasting */
        const raw = editing ? '' : nbDate.value.trim(), pa = raw.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/), pb = raw.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/);
        if (pa) nbDate.value = pa[3].padStart(2, '0') + '-' + pa[2].padStart(2, '0') + '-' + pa[1];
        else if (pb) nbDate.value = pb[1].padStart(2, '0') + '-' + pb[2].padStart(2, '0') + '-' + pb[3];
        const d = nbDate.value.replace(/\D/g, '').slice(0, 8);
        nbDate.value = d.length > 4 ? d.slice(0, 2) + '-' + d.slice(2, 4) + '-' + d.slice(4) : d.length > 2 ? d.slice(0, 2) + '-' + d.slice(2) : d;
        if (d.length === 8) psClampNbDate();
        if (focused) {
          let pos = nbDate.value.length;
          if (!atEnd && !pa && !pb) {
            pos = 0;
            for (let n = 0; pos < nbDate.value.length && n < digitsBefore; pos++) if (/\d/.test(nbDate.value[pos])) n++;
          }
          nbDate.setSelectionRange(pos, pos);
        }
      });
      nbDate.addEventListener('blur', () => { psClampNbDate(); psSyncStamp(); });
      /* complete dd-mm-yyyy -> yyyy in [1900, this year], mm in [1, 12], dd in [1, days of that month] */
      function psClampNbDate() {
        const m = nbDate.value.match(/^(\d{2})-(\d{2})-(\d{4})$/); if (!m) return;
        const yyyy = Math.min(new Date().getFullYear(), Math.max(1900, +m[3]));
        const mm = Math.min(12, Math.max(1, +m[2]));
        const dd = Math.min(new Date(yyyy, mm, 0).getDate(), Math.max(1, +m[1]));
        nbDate.value = String(dd).padStart(2, '0') + '-' + String(mm).padStart(2, '0') + '-' + String(yyyy).padStart(4, '0');
      }
      const nbSeedPick = () => {
        const m = nbDate.value.match(/^(\d{2})-(\d{2})-(\d{4})$/);
        nbPick.value = m ? m[3] + '-' + m[2] + '-' + m[1] : '';
      };
      if (typeof nbPick.showPicker !== 'function') {   /* e.g. iOS Safari: the native input sits over the button */
        nbDate.closest('.nb-date').classList.add('no-show-picker');
        nbPick.addEventListener('pointerdown', nbSeedPick);
      }
      document.getElementById('nbCal').addEventListener('click', () => {
        nbSeedPick();
        try { nbPick.showPicker(); } catch (e) { try { nbPick.click(); } catch (e2) { nbPick.focus(); } }
      });
      const nbTakePick = () => { const [y, m, d] = nbPick.value.split('-'); if (y) { nbDate.value = d + '-' + m + '-' + y; psSyncStamp(); } };
      nbPick.addEventListener('change', nbTakePick); nbPick.addEventListener('input', nbTakePick);
      const exBox = document.getElementById('exportBox'), exRange = document.getElementById('exportRange'), exVal = document.getElementById('exportValue');
      const exPaint = () => { const span = exRange.max - exRange.min; exRange.style.setProperty('--pct', (span > 0 ? (exRange.value - exRange.min) / span * 100 : 100) + '%'); exVal.textContent = exRange.value + ' KB'; psExportKB = +exRange.value; };
      exRange.addEventListener('input', exPaint); exPaint();
      const tlMenu = document.querySelector('.tl-menu'), tlMore = tlMenu.querySelector('.tl-more');
      const tlSubs = Array.from(tlMenu.querySelectorAll('.sub'));
      const isTlDrawer = () => !!tlMenu.closest('#navDrawer');
      let tlPinned = false;
      const setSub = (s, open) => {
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
        if (isTlDrawer()) { s.classList.remove('flip'); return; }
        const pop = s.children[1];
        s.classList.remove('flip');
        if (pop && pop.getBoundingClientRect().right > window.innerWidth - 8) s.classList.add('flip');
      };
      const clearTlSubs = () => tlSubs.forEach(s => setSub(s, false));
      const setTlOpen = open => {
        if (open) closeAllMenus(tlMenu);
        tlMenu.classList.toggle('open', open);
        tlMore.setAttribute('aria-expanded', String(open));
        if (!open) clearTlSubs();
      };
      psUnpinTl = () => { tlPinned = false; setTlOpen(false); };
      tlMenu.addEventListener('pointerenter', e => {
        if (e.pointerType === 'mouse' && !isTlDrawer()) setTlOpen(true);
      });
      tlMenu.addEventListener('pointerleave', e => {
        if (e.pointerType === 'mouse' && !tlPinned && !isTlDrawer()) setTlOpen(false);
      });
      tlMore.addEventListener('click', () => {
        tlPinned = !tlPinned;
        setTlOpen(tlPinned);
      });
      tlMenu.querySelector('.tl-pop').addEventListener('click', e => {
        if (e.target.closest('.sub-btn')) return;
        if (!e.target.closest('a, button')) return;
        tlPinned = false;
        setTlOpen(false);
      });
      document.addEventListener('click', e => {
        if (!tlMenu.contains(e.target) && !isTlDrawer()) {
          tlPinned = false;
          setTlOpen(false);
        }
      });
      tlSubs.forEach(s => {
        const trigger = s.firstElementChild;
        const hover = (e, open) => {
          if (e.pointerType !== 'mouse' || isTlDrawer()) return;
          if (open) {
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
            if (e.key === 'ArrowRight' || (isTlDrawer() && e.key === 'ArrowDown')) {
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
            if (e.key === 'ArrowLeft' && !isTlDrawer()) {
              e.preventDefault();
              e.stopPropagation();
              setSub(s, false);
              if (trigger) trigger.focus();
            }
          });
        }
      });
      const manualSwitch = document.getElementById('manualSwitch');
      const nbHome = document.querySelector('.settings-panel'), nbManual = nbHome.querySelector('.manual');
      const mpage = nbHome.querySelector('.mpage');   /* already in the markup: name bar, manual, export box */
      function placeNameBar(manualOn) {
        nbPanel.classList.add('nb-embedded');
        if (manualOn) { mpage.appendChild(nbManual); mpage.appendChild(exBox); mpage.appendChild(nbPanel); }
        else { mpage.appendChild(nbPanel); mpage.appendChild(nbManual); mpage.appendChild(exBox); }
        exBox.hidden = !manualOn; exRange.disabled = false; exRange.removeAttribute('disabled');
        nbPanel.inert = false; exBox.inert = false;
      }
      placeNameBar(false);
      /* slide the manual page up (on) / down (off); only the first box animates */
      let slideDone = null;
      function slideManual(enabled, apply) {
        if (slideDone) slideDone();
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return; }
        const sp = nbHome, top = () => sp.getBoundingClientRect().top;
        const h0 = sp.getBoundingClientRect().height, headY0 = nbManual.querySelector('.manual-head').getBoundingClientRect().top - top();
        const cs = getComputedStyle(sp), ghost = document.createElement('div');
        const copyVals = (from, to) => { const a = from.querySelectorAll('input,select'), b = to.querySelectorAll('input,select'); a.forEach((el, i) => { if (b[i]) b[i].value = el.value; }); };
        const tidy = g => { g.setAttribute('aria-hidden', 'true'); g.inert = true; g.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); g.querySelectorAll('[for]').forEach(e => e.removeAttribute('for')); g.querySelectorAll('.country-menu,.dd-menu').forEach(m => { m.hidden = true; }); };
        if (enabled) {
          /* old content stays underneath while the new page slides over it */
          ghost.className = 'slide-ghost settings-panel';
          ghost.style.cssText = 'position:absolute;left:0;top:0;width:100%;box-sizing:border-box;z-index:1;pointer-events:none;padding:' + cs.padding;
          const mcs = getComputedStyle(nbManual), ncs = getComputedStyle(nbPanel);
          const keep = { bt: mcs.borderTop, pt: mcs.paddingTop, pos: mcs.position, nm: ncs.margin };
          Array.from(sp.children).forEach(c => ghost.appendChild(c.cloneNode(true)));
          tidy(ghost); copyVals(sp, ghost);
          /* the ghost sits inside the box that is about to get .manual-on, so pin its old look */
          ghost.querySelectorAll('.manual-fields').forEach(e => { e.style.display = 'none'; });
          ghost.querySelectorAll('.manual').forEach(e => { e.style.borderTop = keep.bt; e.style.paddingTop = keep.pt; e.style.position = keep.pos; e.style.top = e.style.left = e.style.right = 'auto'; e.style.visibility = 'hidden'; });
          ghost.querySelectorAll('.namebar-panel').forEach(e => { e.style.margin = keep.nm; });
        } else {
          /* old manual page slides down over the freshly shown content */
          const pr = mpage.getBoundingClientRect(), sr = sp.getBoundingClientRect();
          ghost.className = 'slide-ghost settings-panel manual-on';
          ghost.style.cssText = 'position:absolute;z-index:3;pointer-events:none;background:var(--card);left:' + (pr.left - sr.left) + 'px;top:' + (pr.top - sr.top) + 'px;width:' + pr.width + 'px';
          ghost.appendChild(mpage.cloneNode(true)); tidy(ghost); copyVals(mpage, ghost);
        }
        sp.appendChild(ghost);
        apply();
        if (!enabled) nbManual.style.visibility = 'hidden';
        const h1 = sp.getBoundingClientRect().height;
        const headY1 = nbManual.querySelector('.manual-head').getBoundingClientRect().top - top(), pageY1 = mpage.getBoundingClientRect().top - top();
        const ease = 'cubic-bezier(.4,0,.2,1)', dur = 440;
        sp.classList.add('sliding'); sp.style.height = h0 + 'px';
        const anims = [sp.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: dur, easing: ease })];
        /* clip line just under the header row, so the rows below it slide fully in/out at both ends */
        const hH = nbManual.querySelector('.manual-head').getBoundingClientRect().height + 6;
        const clip = (mh, line) => 'inset(0 -12px ' + Math.max(0, mh - line) + 'px -12px)';
        if (enabled) { const mh = mpage.getBoundingClientRect().height; anims.push(mpage.animate([{ transform: 'translateY(' + (headY0 - headY1) + 'px)', clipPath: clip(mh, hH) }, { transform: 'translateY(0)', clipPath: clip(mh, mh) }], { duration: dur, easing: ease })); }
        else { const mh = ghost.getBoundingClientRect().height; anims.push(ghost.animate([{ transform: 'translateY(0)', clipPath: clip(mh, mh) }, { transform: 'translateY(' + (headY1 - headY0) + 'px)', clipPath: clip(mh, hH) }], { duration: dur, easing: ease })); }
        /* preset fields behind the slide: fade out going on, fade back in going off */
        const fades = enabled ? Array.from(ghost.querySelectorAll(':scope > .field')) : Array.from(sp.querySelectorAll(':scope > .field'));
        fades.forEach(f => anims.push(f.animate(enabled ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], { duration: dur, easing: ease, fill: enabled ? 'forwards' : 'none' })));
        let finished = false;
        slideDone = () => { if (finished) return; finished = true; anims.forEach(a => a.cancel()); ghost.remove(); nbManual.style.visibility = ''; sp.style.height = ''; sp.classList.remove('sliding'); slideDone = null; psUpdateCropGuide(); };
        anims[0].onfinish = slideDone;
      }
      function psToggleManual() {
        const enabled = !manualSwitch.classList.contains('on'), sp = nbHome;
        slideManual(enabled, () => {
          manualSwitch.classList.toggle('on', enabled);
          manualSwitch.setAttribute('aria-pressed', String(enabled));
          placeNameBar(enabled);
          sp.classList.toggle('manual-on', enabled);
          nbSwitch.classList.remove('on'); nbSwitch.setAttribute('aria-pressed', 'false'); nbPanel.classList.remove('nb-on');
          sp.querySelectorAll(':scope > .field').forEach(f => { f.inert = enabled; });
        });
      }
      document.querySelectorAll('.dd').forEach(dd => {
        const cur = dd.querySelector('.country-current'), menu = dd.querySelector('.dd-menu'), color = dd.querySelector('.dd-color');
        const close = () => { menu.hidden = true; cur.setAttribute('aria-expanded', 'false'); };
        cur.addEventListener('click', () => {
          const opening = menu.hidden;
          if (opening) closeAllMenus(menu);
          menu.hidden = !opening; cur.setAttribute('aria-expanded', String(opening));
        });
        dd.querySelectorAll('.country-option').forEach(opt => opt.addEventListener('click', () => {
          close();
          /* Custom is committed only once the picker reports a colour, so cancel keeps the old choice */
          if (color && opt.dataset.value.startsWith('Custom')) { color.click(); return; }
          commit(opt);
        }));
        const commit = opt => {
          dd.querySelectorAll('.country-option').forEach(o => o.classList.toggle('selected', o === opt));
          cur.firstElementChild.outerHTML = opt.firstElementChild.outerHTML;
          cur.querySelector('.dd-label').textContent = opt.lastElementChild.textContent;
          dd.dataset.value = opt.dataset.value;
        };
        if (color) ['input', 'change'].forEach(type => color.addEventListener(type, () => {
          dd.querySelectorAll('.sw-custom').forEach(sw => { sw.style.background = color.value; });
          const custom = Array.from(dd.querySelectorAll('.country-option')).find(o => o.dataset.value.startsWith('Custom'));
          if (custom && dd.dataset.value !== custom.dataset.value) commit(custom);
        }));
        document.addEventListener('click', e => { if (!dd.contains(e.target)) close(); });
      });
      const fileInput = document.getElementById('fileInput');
      const dropzone = document.getElementById('dropzone');
      const uploadButton = document.getElementById('uploadButton');
      const filePreview = document.getElementById('filePreview');
      const fileName = document.getElementById('fileName');
      /* ---- upload / camera -> downscale -> studio-core.js biometric pre-flight scan ---- */
      const portalLockOverlay = document.getElementById('portalLockOverlay');
      const portalLockSub = document.getElementById('portalLockSub');
      const scannerLaser = document.getElementById('scannerLaser');
      const scanningOverlay = document.getElementById('scanningOverlay');
      const cropGuide = document.getElementById('cropGuide');
      const cropGuideLabel = document.getElementById('cropGuideLabel');
      const psPills = {
        size: document.getElementById('checkSize'), dim: document.getElementById('checkDim'),
        head: document.getElementById('checkHead'), bg: document.getElementById('checkBg'),
        glasses: document.getElementById('checkGlasses'), blockage: document.getElementById('checkBlockage')
      };
      let psLoadSeq = 0;        // drops stale async loads when a newer photo arrives
      let psUploadedKB = null;  // size of the (possibly downscaled) photo that is being scanned
      let psEditedSrc = null;   // cropped / rotated / flipped copy of originalPhotoSrc made by the edit modal (null = no edit applied)
      let psReapplyBackdrop = false;   // an edit was applied while a preset / Manual backdrop was active: re-apply it once the new scan passes

      /* tone + badge colours live here so the page CSS file stays untouched */
      const psScanStyle = document.createElement('style');
      psScanStyle.textContent = [
        '.cl-pill[data-tone="pass"]{color:#15803d;font-weight:600}',
        '.cl-pill[data-tone="warn"]{color:#b45309;font-weight:600}',
        '.cl-pill[data-tone="fail"]{color:#e11d48;font-weight:600}',
        '.cl-pill[data-tone="info"]{color:var(--ink);font-weight:600}',
        '.cl-pill[data-tone="muted"]{color:var(--muted)}',
        'body.dark .cl-pill[data-tone="pass"]{color:#4ade80}',
        'body.dark .cl-pill[data-tone="warn"]{color:#ff9900}',
        'body.dark .cl-pill[data-tone="fail"]{color:#ff5480}'
      ].join('\n');
      document.head.appendChild(psScanStyle);

      const PS_ICONS = { pass: '\u2713 ', warn: '\u26A0 ', fail: '\u2715 ', unknown: '? ' };
      function psPill(el, tone, text) {
        el.dataset.tone = tone;
        el.textContent = (PS_ICONS[tone] || '') + text;
      }
      function psAllPills(tone, text) { Object.values(psPills).forEach(el => psPill(el, tone, text)); }
      function psStatusPill(el, r) {
        const status = r && PS_ICONS[r.status] !== undefined ? r.status : 'unknown';
        const tone = status === 'unknown' ? 'muted' : status;
        psPill(el, tone, status === 'unknown' ? 'Unknown' : (r.label || 'Unknown'));
        if (status === 'unknown') el.textContent = PS_ICONS.unknown + 'Unknown';
      }

      /* Portal Standards lock: closed with no photo or a flagged scan, open after a passed scan */
      function psApplyLock(locked, flagged) {
        const panel = portalLockOverlay.parentElement;
        portalLockOverlay.setAttribute('aria-hidden', locked ? 'false' : 'true');
        panel.classList.toggle('portal-locked', locked);
        portalLockSub.classList.toggle('hidden', !flagged);
        Array.from(panel.children).forEach(c => { if (c !== portalLockOverlay) c.inert = locked; });
        if (!locked) panel.querySelectorAll(':scope > .field').forEach(f => { f.inert = manualSwitch.classList.contains('on'); });
      }

      /* Preset background text -> required hex. White wins when a portal accepts "White or ..." */
      function psRequiredBg(bgText) {
        const s = String(bgText || '').toLowerCase();
        if (s.includes('white')) return { hex: '#ffffff', label: 'White' };
        if (s.includes('transparent')) return { hex: '#ffffff', label: 'Transparent' };
        if (s.includes('dark blue')) return { hex: '#1e3a8a', label: 'Dark Blue' };
        if (s === 'red' || s.includes(' red')) return { hex: '#ef4444', label: 'Red' };
        if (s.includes('cream')) return { hex: '#fbf7ef', label: 'Cream' };
        if (s.includes('light gray') || s.includes('light-gray') || s.includes('gray')) return { hex: '#e5e7eb', label: 'Light Gray' };
        if (s.includes('light blue')) return { hex: '#2d7ee9', label: 'Light Blue' };
        return { hex: '#ffffff', label: 'White' };
      }

      /* #cropGuide: required aspect ratio of the active preset (or the photo's own ratio), centred in the dropzone */
      function psResetPreviewFit() {
        ['position', 'left', 'top', 'right', 'bottom', 'width', 'height', 'transform', 'objectFit'].forEach(p => { filePreview.style[p] = ''; });
      }
      function psUpdateCropGuide() {
        if (!StudioCore.hasPhoto() || !filePreview.naturalWidth) {
          if (cropGuide.classList.contains('hidden') && cropGuideLabel.classList.contains('hidden')) return;   /* idle: nothing to reset */
          cropGuide.classList.add('hidden'); cropGuideLabel.classList.add('hidden'); psResetPreviewFit(); return;
        }
        const preset = psActivePreset();
        let ratio, label;
        if (preset) { const a = StudioCore.parseAspectFromPreset(preset); ratio = a.ratio; label = psManualOn() ? psManualDimLabel() : a.label; }
        else { ratio = filePreview.naturalWidth / filePreview.naturalHeight; label = filePreview.naturalWidth + ' \u00D7 ' + filePreview.naturalHeight + ' px'; }
        cropGuideLabel.textContent = label;
        cropGuide.classList.remove('hidden'); cropGuideLabel.classList.remove('hidden');   /* visible first so offsetHeight is real */
        const padTop = 12, labelH = (cropGuideLabel.offsetHeight || 22) + 10;   /* room under the guide for #cropGuideLabel */
        const boxW = Math.max(40, dropzone.clientWidth - 24), boxH = Math.max(40, dropzone.clientHeight - padTop - labelH);
        const w = ratio >= boxW / boxH ? boxW : boxH * ratio;
        const h = ratio >= boxW / boxH ? boxW / ratio : boxH;
        const topPx = Math.max(padTop, Math.round((dropzone.clientHeight - labelH - h) / 2));   /* never closer than 12px to the top */
        const g = cropGuide.style, topCss = topPx + 'px';
        g.inset = 'auto'; g.left = '50%'; g.top = topCss; g.width = w + 'px'; g.height = h + 'px'; g.transform = 'translateX(-50%)';
        /* preview mirrors the export: photo stretched to exactly fill the guide */
        const st = filePreview.style;
        st.position = 'absolute'; st.left = '50%'; st.top = topCss; st.right = 'auto'; st.bottom = 'auto';
        st.width = w + 'px'; st.height = h + 'px'; st.transform = 'translateX(-50%)'; st.objectFit = 'fill';
      }
      let psGuideFrame = 0;
      const psGuideActive = () => StudioCore.hasPhoto() || !cropGuide.classList.contains('hidden');
      window.addEventListener('resize', () => {
        if (!psGuideActive()) return;
        cancelAnimationFrame(psGuideFrame);
        psGuideFrame = requestAnimationFrame(psUpdateCropGuide);
      });
      if (window.ResizeObserver) new ResizeObserver(() => {
        if (!psGuideActive()) return;
        cancelAnimationFrame(psGuideFrame);
        psGuideFrame = requestAnimationFrame(psUpdateCropGuide);
      }).observe(dropzone);

      /* rows that depend on the selected preset / export slider, not on the image itself */
      function psRefreshSize() {
        if (!StudioCore.hasPhoto() || StudioCore.isScanning() || StudioCore.getFaceDetected() !== true || psUploadedKB === null) return;
        if (!psActivePreset()) { psPill(psPills.size, 'info', psUploadedKB + ' KB'); return; }
        const arrow = psUploadedKB + ' KB \u2192 ';
        if (psManualOn()) { psPill(psPills.size, 'pass', arrow + psEffectiveTargetKB() + ' KB'); return; }   /* Manual: always the green tick + target */
        const { minKB, maxKB } = presetSizeBounds(psPreset);
        if (maxKB === null) { psPill(psPills.size, 'info', psUploadedKB + ' KB'); return; }
        const limit = ' KB (limit ' + maxKB + ' KB)';
        if (minKB === null || psUploadedKB >= minKB) { psPill(psPills.size, 'pass', arrow + psEffectiveTargetKB() + limit); return; }
        const probe = psPresetSizeResult;
        if (probe && probe.key === psProbeKey() && probe.status === 'ok') psPill(psPills.size, 'pass', arrow + probe.targetKB + limit);
        else if (probe && probe.key === psProbeKey() && probe.status === 'small') psPill(psPills.size, 'fail', psUploadedKB + ' KB (min ' + minKB + ' KB)');
        else psPill(psPills.size, 'info', psUploadedKB + ' KB');
        psProbeMinSize();
      }
      /* target KB shared by the size row and the export */
      function psEffectiveTargetKB() {
        const own = psUploadedKB === null ? Infinity : psUploadedKB;
        if (psManualOn()) {
          const target = psExportKB || 230;
          const fmt = psFormatDd ? (psFormatDd.dataset.value || psFormatDd.querySelector('.dd-label').textContent || '') : '';
          if (fmt.startsWith('BMP') || fmt.startsWith('TIFF')) return target;
          if (fmt.startsWith('PNG')) {
            const isOrigPng = /^data:image\/png/i.test(StudioCore.getOriginalPhotoSrc() || '');
            return isOrigPng ? Math.min(target, own) : target;
          }
          return Math.min(target, own);
        }
        if (!psPreset) return Math.min(psExportKB || 230, own);
        const { minKB, maxKB } = presetSizeBounds(psPreset);
        if (maxKB === null) return psExportKB || 230;
        if (minKB === null || own >= minKB) return Math.min(own, maxKB);
        const probe = psPresetSizeResult;
        if (probe && probe.status === 'ok' && probe.key === psProbeKey()) return probe.targetKB;
        return Math.min(maxKB, minKB + psMinNudge(minKB, maxKB));   /* probe not in yet: core gets as close as it can */
      }
      function psMinNudge(minKB, maxKB) { return minKB < maxKB ? Math.max(2, Math.min(10, Math.round((maxKB - minKB) * 0.05))) : 0; }
      /* everything that changes the encoded size */
      function psProbeKey() {
        return JSON.stringify([psPreset && psPreset.value, psPreset && psPreset.size, psUploadedKB, psTarget().hex,
          nbSwitch.classList.contains('on'), psStampText(), StudioCore.getBaseImageSrc()]);
      }
      let psProbingKey = '';
      async function psProbeMinSize() {
        if (psBusy || StudioCore.isScanning()) return;
        const key = psProbeKey();
        if (psPresetSizeResult && psPresetSizeResult.key === key) { psWarnTooSmall(); return; }
        if (psProbingKey === key) return;
        psProbingKey = key;
        const seq = ++psPresetProbeSeq;
        await new Promise(resolve => setTimeout(resolve, 150));   /* lets a backdrop job start, and typing settle */
        const stale = () => seq !== psPresetProbeSeq || psBusy || StudioCore.isScanning() || psManualOn() || !psPreset || psProbeKey() !== key;
        try {
          if (stale()) return;
          const { minKB, maxKB } = presetSizeBounds(psPreset), px = StudioCore.getPresetPixelSize(psPreset);
          const canvas = await StudioCore.buildExportCanvas({ width: px.width, height: px.height,
            src: StudioCore.getBaseImageSrc() || filePreview.getAttribute('src'), target: psTarget(), isPng: false,
            stamp: Object.assign({ enabled: nbSwitch.classList.contains('on') }, psStampText()) });
          const bytes = (await StudioCore.canvasToBlobAsync(canvas, 'image/jpeg', 0.98)).size;
          if (stale()) return;
          psPresetSizeResult = bytes >= minKB * 1024
            ? { key, status: 'ok', targetKB: Math.min(Math.ceil(bytes / 1024), maxKB, minKB + psMinNudge(minKB, maxKB)) }
            : { key, status: 'small', targetKB: null };
          psRefreshSize();
        } catch (err) { console.warn('[Studio] size probe failed', err); }
        finally { if (seq === psPresetProbeSeq) psProbingKey = ''; }
      }
      /* once per preset + photo */
      function psWarnTooSmall() {
        if (psPresetSizeResult.status !== 'small') return;
        const warned = psPreset.value + '|' + psUploadedKB;
        if (psTooSmallWarnedKey === warned) return;
        psTooSmallWarnedKey = warned;
        const { minKB, maxKB } = presetSizeBounds(psPreset);
        showPopup('Uploaded image size (' + psUploadedKB + ' KB) is too small for this preset (requires ' + minKB + ' KB \u2013 ' + maxKB + ' KB). Please upload a larger photo or choose another preset.');
      }
      function psRefreshDim() {
        if (!StudioCore.hasPhoto() || StudioCore.isScanning() || StudioCore.getFaceDetected() !== true) return;
        const preset = psActivePreset();
        if (preset) psPill(psPills.dim, 'pass', psManualOn() ? psManualDimLabel() : StudioCore.parseAspectFromPreset(preset).label);
        else psPill(psPills.dim, 'info', filePreview.naturalWidth + ' \u00D7 ' + filePreview.naturalHeight + ' px');
      }
      /* changing country/category/preset never re-scans the face: only size, dimensions, background and guide refresh */
      function psRefreshChecks() {
        syncActionButtons();
        psUpdateCropGuide();
        if (!StudioCore.hasPhoto() || StudioCore.isScanning() || StudioCore.getFaceDetected() !== true) return;
        psRefreshSize(); psRefreshDim();
        StudioCore.analyzeImageBackground(true);
      }
      exRange.addEventListener('input', psRefreshSize);

      /* scan lifecycle callbacks called by studio-core.js */
      function psSetIdle() {
        syncActionButtons();
        scannerLaser.classList.add('hidden'); scanningOverlay.classList.add('hidden');
        psAllPills('muted', 'Awaiting Photo');
        psUpdateCropGuide();
      }
      const soText = scanningOverlay.querySelector('.so-text');
      /* lock the dropzone (hover / tap overlay, clicks) while a scan or background removal runs */
      function syncBusyOverlayState() {
        const busy = psBusy || StudioCore.isScanning();
        dropzone.classList.toggle('ps-scanning', busy);
        if (busy) dropzone.classList.remove('show-actions');
      }
      /* stacked layouts: bring the overlay into view when the user acted further down the page */
      function psRevealDropzone() {
        if (window.innerWidth > 1153) return;
        const r = dropzone.getBoundingClientRect();
        /* 12px margin: even slight clipping scrolls the preview into view */
        if (r.top < 12 || r.bottom > window.innerHeight - 12) dropzone.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      function psShowWait(text = 'Please wait...') { soText.textContent = text; scannerLaser.classList.remove('hidden'); scanningOverlay.classList.remove('hidden'); syncBusyOverlayState(); psRevealDropzone(); }
      function psHideWait() { scannerLaser.classList.add('hidden'); scanningOverlay.classList.add('hidden'); soText.textContent = 'Analysing...'; syncBusyOverlayState(); }
      window.addEventListener('ps:bgstatus', e => { if (psBusy) soText.textContent = e.detail; });   /* modnet.js progress */
      function psOnScanStart() {
        psApplyLock(true, false);    /* no editing mid-scan */
        syncActionButtons();
        soText.textContent = 'Analysing...';
        scannerLaser.classList.remove('hidden'); scanningOverlay.classList.remove('hidden');
        psAllPills('muted', 'Scanning...');
        psUpdateCropGuide();
        syncBusyOverlayState();
        psRevealDropzone();
      }
      function psOnScanSweepEnd() {
        if (psBusy || StudioCore.isScanning()) return;   /* never clear an active overlay */
        scannerLaser.classList.add('hidden'); scanningOverlay.classList.add('hidden');
      }
      function psOnBackgroundCheck(r) {
        /* backdrop already applied for a preset / Manual mode: show the chosen colour in green, never "Mixed" */
        if (r.status !== 'scanning' && r.status !== 'awaiting' && filePreview.getAttribute('data-bg-replaced') === 'true' && (psManualOn() || psPreset)) {
          psPill(psPills.bg, 'pass', psTarget().label); return;
        }
        switch (r.status) {
          case 'scanning': psPill(psPills.bg, 'muted', 'Scanning...'); break;
          case 'awaiting': psPill(psPills.bg, 'muted', 'Awaiting Photo'); break;
          case 'transparent': psPill(psPills.bg, 'pass', 'Transparent'); break;
          case 'mixed': psPill(psPills.bg, 'info', 'Mixed'); break;
          case 'detected': psPill(psPills.bg, 'info', r.label); break;
          case 'match': psPill(psPills.bg, 'pass', r.label); break;
          case 'mismatch': psPill(psPills.bg, r.label === 'Mixed' ? 'info' : 'fail', r.label); break;
          default: psPill(psPills.bg, 'muted', 'Unknown'); psPills.bg.textContent = PS_ICONS.unknown + 'Unknown';
        }
      }
      function psOnScanComplete(res) {
        syncActionButtons();
        const reapply = psReapplyBackdrop; psReapplyBackdrop = false;
        if (!res.faceDetected) {
          psAllPills('muted', 'Awaiting Photo');
          psApplyLock(true, true);
          if (!psBusy) psHideWait();
          return;
        }
        psApplyLock(false, false);
        psScheduleExportBounds();
        const tilt = res.headTilt;
        if (res.bgReplaced) psPill(psPills.head, 'pass', 'Face Aligned');
        else if (tilt === null || tilt === undefined) { psPill(psPills.head, 'muted', 'Unknown'); psPills.head.textContent = PS_ICONS.unknown + 'Unknown'; }
        else if (Math.abs(tilt) <= 2) psPill(psPills.head, 'pass', 'Head Level (' + tilt + '\u00B0)');
        else psPill(psPills.head, 'warn', 'Head Tilt ' + Math.abs(tilt) + '\u00B0');
        psStatusPill(psPills.glasses, res.glare);
        psStatusPill(psPills.blockage, res.blockage);
        psRefreshSize(); psRefreshDim();
        if (reapply) {
          if (psManualOn()) psApplyBackdrop(psManualTarget().hex);
          else if (psPreset) psApplyBackdrop(psRequiredBg(psPreset.bg).hex);
        }
        syncBusyOverlayState();
        if (!psBusy) {
          StudioCore.analyzeImageBackground(true);   /* fill the Background pill before the overlay goes */
          psHideWait();
        }
      }

      /* ---- backdrop, manual units, name bar, export, reset/remove ---- */
      const psDownloadBtn = document.getElementById('downloadBtn');
      const psResetPhotoBtn = document.getElementById('resetPhotoBtn');
      const psRemovePhotoBtn = document.getElementById('removePhotoBtn');
      const psEditPhotoBtn = document.getElementById('editPhotoBtn');
      function psHasEdits() {
        return psEditedSrc !== null || psPreset !== null || psManualOn() || nbSwitch.classList.contains('on') || filePreview.getAttribute('data-bg-replaced') === 'true';
      }
      function syncActionButtons() {
        const busy = psBusy || StudioCore.isScanning();
        uploadButton.disabled = busy; cameraButton.disabled = busy; psEditPhotoBtn.disabled = busy;
        /* lock the whole panel via the parent, so each .field keeps its own inert state */
        nbHome.inert = psBusy; nbHome.classList.toggle('ps-busy', psBusy);
        const photoReady = StudioCore.hasPhoto() && !StudioCore.isScanning() && !psBusy;   /* also locked while "Please wait..." runs */
        const passed = photoReady && StudioCore.getFaceDetected() === true;
        psDownloadBtn.disabled = !passed;
        psResetPhotoBtn.disabled = !(passed && psHasEdits());
        psRemovePhotoBtn.disabled = !photoReady;
        /* stays visible (disabled) during background removal so the button row does not jump */
        psEditPhotoBtn.hidden = !(passed || (psBusy && StudioCore.hasPhoto() && StudioCore.getFaceDetected() === true));
        /* phones: a flagged or still-scanning photo gets no Revert button */
        psResetPhotoBtn.hidden = window.matchMedia('(max-width: 480px)').matches && StudioCore.hasPhoto() && !passed;
        syncBusyOverlayState();
      }
      const mWidth = document.getElementById('mWidth'), mHeight = document.getElementById('mHeight');
      const nbName = document.getElementById('nbName');
      const stampBar = document.getElementById('passportStampBar');
      const stampNameText = document.getElementById('stampNameText'), stampDateText = document.getElementById('stampDateText');
      const stampLockedHint = document.getElementById('passportStampLockedHint');
      const psBackdropDd = document.querySelector('[data-dd="mBackdrop"]');
      const psBackdropColor = psBackdropDd.querySelector('.dd-color');
      const psFormatDd = document.querySelector('[data-dd="mFormat"]');
      const psUploadBtnDefault = uploadButton.innerHTML;
      const psDropTitleDefault = document.getElementById('dropTitle').textContent;
      const psDropSubDefault = document.getElementById('dropSub').textContent;
      const PS_DPI = 300;                       /* physical units (in/mm/cm) -> px at 300 DPI */
      const PS_BACKDROPS = { 'Pure White': '#ffffff', 'Light Gray': '#e5e7eb', 'Light Blue': '#6fb1ff', 'Off-White/Cream': '#f7f0dc', 'Red': '#e5484d', 'Dark Blue': '#1e3a8a' };
      const PS_CUSTOM_PRESET = { isCustom: true, name: 'Custom', value: 'custom', size: '', bg: '' };
      let psBusy = false;                       /* backdrop replacement in flight */
      let psBgSeq = 0;
      let psStampForced = false;
      let psUnit = 'px';
      const psCanon = { w: 600, h: 600 };       /* manual size in px, so unit switching never drifts */

      const psManualOn = () => manualSwitch.classList.contains('on');
      function psActivePreset() { return psManualOn() ? PS_CUSTOM_PRESET : (psPreset || null); }
      /* Manual mode label: the values currently shown in #mWidth / #mHeight with the active unit */
      function psManualDimLabel() {
        const w = mWidth.value !== '' ? mWidth.value : psFromPx(psCanon.w, psUnit);
        const h = mHeight.value !== '' ? mHeight.value : psFromPx(psCanon.h, psUnit);
        return w + ' \u00D7 ' + h + ' ' + psUnit;
      }
      function psToPx(v, u) {
        v = parseFloat(v) || 0;
        if (u === 'in') return v * PS_DPI;
        if (u === 'mm') return v * PS_DPI / 25.4;
        if (u === 'cm') return v * PS_DPI / 2.54;
        return v;
      }
      function psFromPx(px, u) {
        if (u === 'in') return +(px / PS_DPI).toFixed(2);
        if (u === 'mm') return +(px * 25.4 / PS_DPI).toFixed(2);
        if (u === 'cm') return +(px * 2.54 / PS_DPI).toFixed(2);
        return Math.round(px);
      }
      mWidth.step = 'any'; mHeight.step = 'any';
      mWidth.addEventListener('input', () => { psCanon.w = psToPx(mWidth.value, psUnit); psRefreshChecks(); psScheduleExportBounds(); });
      mHeight.addEventListener('input', () => { psCanon.h = psToPx(mHeight.value, psUnit); psRefreshChecks(); psScheduleExportBounds(); });
      document.querySelectorAll('.num-wrap .num-btn').forEach(btn => btn.addEventListener('click', () => {
        const inp = document.getElementById(btn.dataset.target);
        if (!inp) return;
        const dir = Number(btn.dataset.dir) || 0;
        const step = psUnit === 'in' ? 0.1 : 1;
        const minVal = psUnit === 'px' ? 1
          : psUnit === 'in' ? Math.ceil((1 / PS_DPI) * 100) / 100
          : psUnit === 'mm' ? Math.ceil((25.4 / PS_DPI) * 100) / 100
          : Math.ceil((2.54 / PS_DPI) * 100) / 100;
        const parsed = parseFloat(inp.value);
        const cur = Number.isFinite(parsed) ? parsed : psFromPx(inp === mWidth ? psCanon.w : psCanon.h, psUnit);
        const raw = Math.max(minVal, cur + dir * step);
        const next = psUnit === 'px' ? Math.round(raw) : +raw.toFixed(2);
        inp.value = String(next);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      }));
      document.querySelectorAll('.unit-btn').forEach(btn => btn.addEventListener('click', () => {
        const nu = btn.dataset.unit;
        document.querySelectorAll('.unit-btn').forEach(b => { const on = b === btn; b.classList.toggle('selected', on); b.setAttribute('aria-checked', String(on)); });
        document.querySelectorAll('.unit-lbl').forEach(l => l.textContent = nu);
        if (nu === psUnit) return;
        psUnit = nu;
        mWidth.value = psFromPx(psCanon.w, nu); mHeight.value = psFromPx(psCanon.h, nu);
        psRefreshChecks();
      }));

      /* Backdrop Tone dropdown back to its default (Transparent) without opening it or requesting anything */
      function psSetBackdropTransparent() {
        const opt = psBackdropDd.querySelector('.country-option[data-value="Transparent"]'), cur = psBackdropDd.querySelector('.country-current');
        psBackdropDd.querySelectorAll('.country-option').forEach(o => o.classList.toggle('selected', o === opt));
        cur.firstElementChild.outerHTML = opt.firstElementChild.outerHTML;
        cur.querySelector('.dd-label').textContent = 'Transparent';
        psBackdropDd.dataset.value = 'Transparent';
      }
      function psManualTarget() {
        const v = psBackdropDd.dataset.value || 'Transparent';
        if (v.startsWith('Custom')) return { hex: psBackdropColor.value, label: psBackdropColor.value };
        if (v === 'Transparent') return { hex: 'transparent', label: 'Transparent' };
        return { hex: PS_BACKDROPS[v] || '#ffffff', label: v };
      }

      /* ---- Manual mode: real [min, max] KB bounds for the chosen format + dimensions ---- */
      let psBoundsSeq = 0, psBoundsTimer = 0;
      const psSetScale = (a, b) => { const s = exBox.querySelectorAll('.ex-scale span'); if (s[0]) s[0].textContent = a + ' KB'; if (s[1]) s[1].textContent = b + ' KB'; };
      function psRestoreExportDefaults() {
        clearTimeout(psBoundsTimer); psBoundsSeq++;
        exRange.min = 10; exRange.max = 500; exRange.step = 1;
        exRange.disabled = false; exRange.removeAttribute('disabled');
        exRange.value = Math.min(500, Math.max(10, +exRange.value || 230));
        psSetScale(10, 500); psSetExportHint(''); exPaint(); psRefreshSize();
      }
      function psSetExportHint(t) { const e = document.getElementById('exportHint'); if (e) e.textContent = t; }
      function psApplyExportBounds(minKB, maxKB, fixed) {
        minKB = Math.max(1, Math.round(minKB)); maxKB = Math.max(minKB, Math.round(maxKB));
        if (fixed) maxKB = minKB;
        exRange.min = minKB; exRange.max = maxKB;
        exRange.step = 1;
        exRange.disabled = !!fixed;
        if (fixed) exRange.setAttribute('disabled', ''); else exRange.removeAttribute('disabled');
        exRange.value = fixed ? minKB : Math.min(maxKB, Math.max(minKB, +exRange.value || minKB));
        psSetScale(minKB, maxKB); exPaint(); psRefreshSize();
      }
      /* offscreen canvas with the same backdrop + name-bar setup as the export */
      async function psBuildExportCanvas(w, h, isPng) {
        const src = StudioCore.getBaseImageSrc() || filePreview.getAttribute('src');
        if (!StudioCore.hasPhoto() || !src) return null;
        try {
          return await StudioCore.buildExportCanvas({ width: w, height: h, src, target: psManualTarget(), isPng,
            stamp: Object.assign({ enabled: nbSwitch.classList.contains('on') }, psStampText()) });
        } catch (_) { return null; }
      }
      async function psUpdateExportBounds() {
        if (!psManualOn() || psBusy || StudioCore.isScanning()) return;
        const seq = ++psBoundsSeq;
        const stale = () => seq !== psBoundsSeq || !psManualOn() || psBusy || StudioCore.isScanning();
        try {
          const w = Math.round(psCanon.w), h = Math.round(psCanon.h);
          if (w < 1 || h < 1 || w > StudioCore.MAX_EXPORT_EDGE || h > StudioCore.MAX_EXPORT_EDGE || w * h > StudioCore.MAX_EXPORT_PIXELS) return;   /* invalid size: keep the last bounds */
          const fmt = psFormatDd.dataset.value || psFormatDd.querySelector('.dd-label').textContent || '';
          const isPng = fmt.startsWith('PNG'), isBmp = fmt.startsWith('BMP'), isTiff = fmt.startsWith('TIFF');
          const kb = bytes => Math.max(1, Math.round(bytes / 1024));
          psSetExportHint(isBmp || isTiff ? 'Uncompressed format \u2014 file size is fixed by dimensions.'
            : isPng ? 'Adjusts PNG color depth; range depends on image dimensions.'
            : "Adjusts JPEG quality within this dimension's size range.");
          if (isBmp) { psApplyExportBounds(kb(54 + Math.ceil((w * 3) / 4) * 4 * h), 0, true); return; }
          if (isTiff) { psApplyExportBounds(kb(8 + w * h * 3 + 172), 0, true); return; }
          const canProbeCanvas = w * h <= 4000000;   /* keep bounds preview responsive on huge dimensions */
          const canvas = canProbeCanvas ? await psBuildExportCanvas(w, h, isPng) : null;
          if (stale()) return;
          if (isPng) {
            let hiP = kb(w * h * 1.5), loP = kb(w * h * 0.4);             /* estimate until a photo is loaded */
            if (canvas) {
              try {
                await new Promise(resolve => setTimeout(resolve, 0));
                if (stale()) return;
                const bLo = await StudioCore.canvasToBlobAsync(StudioCore.quantizeCanvasForPng(canvas, 5), 'image/png');   /* 5-bit floor */
                if (stale()) return;
                await new Promise(resolve => setTimeout(resolve, 0));
                if (stale()) return;
                const bHi = await StudioCore.canvasToBlobAsync(canvas, 'image/png');                              /* lossless 8-bit */
                loP = Math.max(1, Math.floor(bLo.size / 1024));
                hiP = Math.max(loP, Math.ceil(bHi.size / 1024));
              } catch (_) { /* keep estimate */ }
              if (stale()) return;
            }
            if (loP < hiP) psApplyExportBounds(loP, hiP, false);
            else { psApplyExportBounds(hiP, hiP, true); psSetExportHint('PNG size is fixed for these dimensions \u2014 no smaller color depth is available.'); }
            return;
          }
          let lo = kb(w * h * 0.03), hi = Math.max(lo, kb(w * h * 1.2));  /* pixel-area estimate */
          if (canvas) {
            try {
              await new Promise(resolve => setTimeout(resolve, 0));
              if (stale()) return;
              const bLo = await StudioCore.canvasToBlobAsync(canvas, 'image/jpeg', 0.05);
              if (stale()) return;
              const bHi = await StudioCore.canvasToBlobAsync(canvas, 'image/jpeg', 0.98);
              lo = Math.max(1, Math.floor(bLo.size / 1024));
              hi = Math.max(lo, Math.ceil(bHi.size / 1024));
            } catch (_) { /* keep estimate */ }
            if (stale()) return;
          }
          if (psUploadedKB !== null) {
            const cappedHi = Math.max(lo, Math.min(hi, psUploadedKB));
            if (lo > psUploadedKB) {
              psSetExportHint('Minimum JPEG size at these dimensions exceeds your original (' + psUploadedKB + ' KB).');
            } else if (psUploadedKB < hi) {
              psSetExportHint('Capped at uploaded size (' + psUploadedKB + ' KB) \u2014 JPEG cannot gain detail above original size.');
            }
            psApplyExportBounds(lo, cappedHi, lo >= cappedHi);
          } else {
            psApplyExportBounds(lo, hi, lo >= hi);
          }
        } catch (_) { /* keep current bounds */ }
      }
      function psScheduleExportBounds() {
        if (!psManualOn()) return;
        clearTimeout(psBoundsTimer); psBoundsTimer = setTimeout(psUpdateExportBounds, 350);
      }
      /* Manual ON: start from the photo's own size (600 x 600 only when there is no photo) */
      function psInitManualDims() {
        const hasPic = StudioCore.hasPhoto() && filePreview.naturalWidth > 0;
        psCanon.w = hasPic ? filePreview.naturalWidth : 600; psCanon.h = hasPic ? filePreview.naturalHeight : 600;
        mWidth.value = psFromPx(psCanon.w, psUnit); mHeight.value = psFromPx(psCanon.h, psUnit);
        psUpdateCropGuide(); psRefreshChecks();
      }
      function psTarget() { return psManualOn() ? psManualTarget() : psRequiredBg((psPreset || {}).bg); }

      const PS_COLOR_MIN_MS = 900;          /* keeps the laser + label readable on cached colour changes */
      function psApplyBackdrop(hex, options) {
        const statusText = options && (options.statusText || (options.colorOnly ? 'Changing background' : ''));
        if (!StudioCore.hasPhoto() || StudioCore.isScanning() || StudioCore.getFaceDetected() !== true) return;
        const seq = ++psBgSeq;
        psSentHex = hex;
        psBusy = true;
        syncActionButtons();
        psShowWait(statusText || undefined);
        const shownAt = performance.now();
        StudioCore.applyLocalBgRemoval(hex, async (ok, err) => {
          if (seq !== psBgSeq) return;
          if (ok) {
            /* keep "Please wait..." up until the new image can actually paint */
            try { await filePreview.decode(); } catch (_) { /* fall through */ }
            if (seq !== psBgSeq) return;
            soText.textContent = statusText || 'Removing background 100%';
            const hold = statusText ? Math.max(180, PS_COLOR_MIN_MS - (performance.now() - shownAt)) : 180;
            await new Promise(resolve => setTimeout(resolve, hold));   /* let the label paint */
            if (seq !== psBgSeq) return;
          }
          psBusy = false;
          psHideWait();
          syncActionButtons();
          if (ok) {
            psRefreshSize();
            psUpdateCropGuide();
            StudioCore.analyzeImageBackground(true);
            if (psManualOn()) {
              clearTimeout(psBoundsTimer);
              psUpdateExportBounds();
            }
            return;
          }
          psBgSeq++;
          console.error('[Studio] background removal failed', err);
          const offline = (err && err.isNetwork) || navigator.onLine === false;
          if (!await revertToOriginalPhoto()) return;   /* restore failed (own popup) or superseded */
          showPopup(offline
            ? 'Internet connection was lost while downloading the background removal model. Your photo and settings have been restored\u2014please reconnect and try again.'
            : 'Background removal could not be completed. Your photo and settings have been restored.');
        }, psEditedSrc || undefined, statusText ? { statusText } : undefined);   /* third argument: cut out / re-colour the edited photo, not the untouched original */
      }
      psFormatDd.addEventListener('click', e => { if (e.target.closest('.country-option')) { psRefreshSize(); psScheduleExportBounds(); } });
      const PS_COLOR_CHANGE = { colorOnly: true, statusText: 'Changing background' };
      let psColorTimer = 0, psSentHex = '';     /* psSentHex: last backdrop requested, to avoid input + change double-firing */
      psBackdropDd.addEventListener('click', e => {
        const opt = e.target.closest('.country-option');
        if (!opt || !psManualOn()) return;
        if (opt.dataset.value.startsWith('Custom')) {
          /* already Custom: re-apply the current colour (an unchanged pick fires no event) */
          if ((psBackdropDd.dataset.value || '').startsWith('Custom')) psApplyBackdrop(psBackdropColor.value, PS_COLOR_CHANGE);
          return;
        }
        psApplyBackdrop(psManualTarget().hex, PS_COLOR_CHANGE);
      });
      const psSendColor = () => {
        clearTimeout(psColorTimer);
        if (psManualOn() && psBackdropColor.value !== psSentHex) psApplyBackdrop(psBackdropColor.value, PS_COLOR_CHANGE);
      };
      psBackdropColor.addEventListener('input', () => {
        clearTimeout(psColorTimer);
        psColorTimer = setTimeout(psSendColor, 300);
      });
      psBackdropColor.addEventListener('change', psSendColor);

      /* Name & date bar <-> #passportStampBar */
      function psStampText() {
        const name = nbName.value.trim() || 'NAME NOT SET';
        let dateText = 'DATE NOT SET';
        const m = nbDate.value.match(/^(\d{2})-(\d{2})-(\d{4})$/);
        if (m) {
          const d = new Date(+m[3], +m[2] - 1, +m[1]);
          if (d.getFullYear() === +m[3] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[1]) dateText = m[1] + '-' + m[2] + '-' + m[3];
        }
        return { name, dateText };
      }
      function psSyncStamp() {
        const t = psStampText();
        stampNameText.textContent = t.name; stampDateText.textContent = t.dateText;
        stampBar.classList.toggle('hidden', !(nbSwitch.classList.contains('on') && StudioCore.hasPhoto()));
      }
      function psSetNameBar(on) {
        nbSwitch.classList.toggle('on', on); nbSwitch.setAttribute('aria-pressed', String(on)); nbPanel.classList.toggle('nb-on', on);
      }
      /* presets that demand the bar (NEET UG) force it on and lock the switch */
      function psSyncStampLock() {
        const p = psActivePreset();
        if (!psManualOn() && p && (p.value === 'neet' || p.value === 'neet-post')) {
          psSetNameBar(true);
          nbSwitch.disabled = true; psStampForced = true;
          stampLockedHint.classList.remove('hidden');
        } else {
          nbSwitch.disabled = false;
          stampLockedHint.classList.add('hidden');
          if (psStampForced) { psStampForced = false; psSetNameBar(false); }
        }
        psSyncStamp();
      }
      nbSwitch.addEventListener('click', () => {
        if (nbSwitch.disabled || psStampForced) return;   /* NEET UG: bar stays on */
        psSetNameBar(!nbSwitch.classList.contains('on'));
        psSyncStamp();
        syncActionButtons();
        psRefreshSize();
        psScheduleExportBounds();
      });
      nbName.addEventListener('input', () => { psSyncStamp(); psRefreshSize(); });
      ['input', 'change'].forEach(type => nbDate.addEventListener(type, () => { psSyncStamp(); psRefreshSize(); }));
      nbPick.addEventListener('change', () => { psSyncStamp(); psRefreshSize(); });
      /* Manual ON: backdrop -> Transparent (cached cutout, one model run at most).
         Manual OFF: cache stays; preset -> its backdrop from cache, no preset -> original photo back. */
      manualSwitch.addEventListener('click', async () => {
        psToggleManual();
        if (psManualOn()) psInitManualDims(); else psRestoreExportDefaults();
        psSyncStampLock();
        psRefreshChecks();
        if (psManualOn()) {
          psSetBackdropTransparent();
          psApplyBackdrop('transparent');
          psUpdateExportBounds();
          return;
        }
        if (psPreset) { psApplyBackdrop(psRequiredBg(psPreset.bg).hex); return; }
        if (!StudioCore.getOriginalPhotoSrc()) return;
        const seq = ++psBgSeq;
        StudioCore.cancelPendingBackdrop();       /* drop any in-flight composite; the cutout cache is kept */
        psBusy = false; psHideWait();
        filePreview.removeAttribute('data-bg-replaced');
        syncActionButtons();
        const restoreSrc = psEditedSrc || StudioCore.getOriginalPhotoSrc();
        StudioCore.restoreBaseImage(restoreSrc);
        try { await psWaitForImage(filePreview, restoreSrc); } catch (_) { return; }
        if (seq !== psBgSeq) return;
        psUpdateCropGuide();
        psRefreshChecks();
        psScheduleExportBounds();
        if (StudioCore.hasPhoto() && !StudioCore.isScanning() && StudioCore.getFaceDetected() === true) StudioCore.analyzeImageBackground(true);
      });

      function psOnPresetApplied(p) {
        psTooSmallWarnedKey = '';
        psSyncStampLock();
        psRefreshChecks();
        if (!psManualOn()) psApplyBackdrop(psRequiredBg(p.bg).hex);
      }

      function psResetEngineState() {
        StudioCore.resetEngineState();
        psBusy = false; psBgSeq++;
        syncActionButtons();
      }

      /* edit modal glue (the modal itself lives in the last block of this file) */
      function psClearEdit() {
        psTooSmallWarnedKey = ''; psPresetSizeResult = null;   /* new upload, revert, remove */
        psEditedSrc = null; psReapplyBackdrop = false;
        if (psResetEditState) psResetEditState();
      }
      psApplyEditedPhoto = async function (dataUrl, isOriginal) {
        if (!StudioCore.getOriginalPhotoSrc() || !dataUrl) return;
        const seq = ++psLoadSeq;
        psResetEngineState();          /* clears the cutout cache + old scan results (the geometry changed) */
        psBgSeq++; psHideWait(); psBusy = false; syncActionButtons();
        psEditedSrc = isOriginal ? null : dataUrl;
        psTooSmallWarnedKey = ''; psPresetSizeResult = null;
        StudioCore.setBaseImageSrc(dataUrl); psUploadedKB = StudioCore.dataUrlSizeKB(dataUrl);
        filePreview.removeAttribute('data-bg-replaced');
        try { await psWaitForImage(filePreview, dataUrl); } catch (_) { showPopup('Could not apply the edit. Please try again.'); syncActionButtons(); return; }
        if (seq !== psLoadSeq) return;
        psReapplyBackdrop = !!(psManualOn() || psPreset);
        psScheduleExportBounds();
        syncActionButtons();
        psUpdateCropGuide();
        StudioCore.triggerBiometricScan();        /* all 6 pills re-evaluate; a preset / Manual backdrop is re-applied once the scan passes */
      };

      StudioCore.configure({
        getImage: () => filePreview,
        hasPhoto: () => !!StudioCore.getOriginalPhotoSrc() && !!filePreview.getAttribute('src'),
        getPreset: psActivePreset,
        getTarget: psTarget,
        isCustomActive: psManualOn,
        getCustomSize: () => ({ width: Math.round(psCanon.w), height: Math.round(psCanon.h) }), /* always px */
        getExportOptions: () => ({
          targetKB: psEffectiveTargetKB(),
          minKB: !psManualOn() && psPreset ? presetSizeBounds(psPreset).minKB : null,
          format: psFormatDd.dataset.value || psFormatDd.querySelector('.dd-label').textContent,
          bgLabel: psTarget().label,
          stamp: Object.assign({ enabled: nbSwitch.classList.contains('on') }, psStampText())
        }),
        isExportDisabled: () => psBusy || StudioCore.isScanning() || StudioCore.getFaceDetected() !== true || !StudioCore.hasPhoto(),
        onStatus: (type, p) => {
          const text = [(p && p.title) || '', (p && p.message) || ''].join(' ').replace(/<[^>]+>/g, '').trim();
          console.info('[Studio] ' + type + ': ' + text);
          if (p && /^Background Removal Failed/.test(p.title || '')) return;   /* psApplyBackdrop shows this one */
          if (type === 'error' || type === 'warn') showPopup(text);
        },
        onExportStart: () => { const html = psDownloadBtn.innerHTML; psDownloadBtn.disabled = true; psDownloadBtn.textContent = 'Exporting...'; return html; },
        onExportEnd: html => { psDownloadBtn.innerHTML = html; syncActionButtons(); },
        onScanStart: psOnScanStart,
        onScanSweepEnd: psOnScanSweepEnd,
        onScanIdle: psSetIdle,
        onScanComplete: psOnScanComplete,
        onBackgroundCheck: psOnBackgroundCheck
      });
      psSetIdle();
      psApplyLock(true, false);
      syncActionButtons();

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

      /* <= 1153px: one navbar plus a left drawer. Brand and links are moved, never cloned (no duplicate IDs). */
      const psNavMQ = window.matchMedia('(max-width: 1153px)');
      const navBtn = document.getElementById('navMenuBtn'), navDrawer = document.getElementById('navDrawer'), navBackdrop = document.getElementById('navDrawerBackdrop');
      const psBrand = document.querySelector('.brand'), psTopbar = document.querySelector('.topbar'), psTopLinks = document.querySelector('.top-links');
      let navUnpinTimer = 0;
      /* .open = bars morphed to ×; .pinned = button held above the drawer until it has slid away */
      const unpinNavBtn = () => { navBtn.classList.remove('pinned'); psTopbar.classList.remove('drawer-open'); };
      function setDrawer(open) {
        clearTimeout(navUnpinTimer);
        if (open) {
          navBtn.classList.add('pinned');
          psTopbar.classList.add('drawer-open');   /* topbar z-index would trap the button under the backdrop */
          void navBtn.offsetWidth;                 /* settle the fixed layer before the bars morph */
        }
        [navBtn, navDrawer, navBackdrop].forEach(el => el.classList.toggle('open', open));
        if (!open) {
          if (psNavMQ.matches && navBtn.classList.contains('pinned')) navUnpinTimer = setTimeout(unpinNavBtn, 280);
          else unpinNavBtn();
        }
        navBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        navDrawer.inert = !open;
        navBtn.setAttribute('aria-expanded', String(open));
        if (!open && psUnpinTl) psUnpinTl();
      }
      function syncNavPlacement() {
        setDrawer(false);
        if (psNavMQ.matches) {
          navBtn.parentElement.after(psBrand); navDrawer.appendChild(psTopLinks);
        } else {
          psSidebar.prepend(psBrand); psTopbar.insertBefore(psTopLinks, psTopbar.querySelector('.top-actions'));
        }
      }
      navBtn.addEventListener('click', () => setDrawer(!navDrawer.classList.contains('open')));
      navBackdrop.addEventListener('click', () => setDrawer(false));
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (navDrawer.classList.contains('open')) { setDrawer(false); navBtn.focus(); return; }
        const openSub = tlSubs.filter(s => s.classList.contains('open')).pop();
        if (openSub) { setSub(openSub, false); if (openSub.firstElementChild) openSub.firstElementChild.focus(); return; }
        if (tlMenu.classList.contains('open')) { psUnpinTl(); tlMore.focus(); }
      });
      psNavMQ.addEventListener ? psNavMQ.addEventListener('change', syncNavPlacement) : psNavMQ.addListener(syncNavPlacement);
      syncNavPlacement();

      function psReadFileAsDataUrl(file) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error || new Error('read failed'));
          reader.readAsDataURL(file);
        });
      }
      function psWaitForImage(img, src) {
        return new Promise((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error('decode failed')); img.src = src; });
      }

      /* drop focus from the action buttons + drop touch overlay so the photo shows clean until hovered */
      function psClearDropActions() {
        ['uploadButton', 'cameraButton'].forEach(id => { const b = document.getElementById(id); if (b && document.activeElement === b) b.blur(); });
        document.getElementById('dropzone').classList.remove('show-actions');
      }
      async function showFile(file) {
        if (!file || !file.type.startsWith('image/')) return;
        psClearDropActions();
        const seq = ++psLoadSeq;
        let dataUrl, finalUrl;
        try {
          dataUrl = await psReadFileAsDataUrl(file);
          /* single resized copy (studio-core.js): every later step works off this one image */
          finalUrl = await downscaleDataUrlIfNeeded(dataUrl, MAX_INPUT_LONG_EDGE);
          if (seq !== psLoadSeq) return;
          psResetPreviewFit();
          await psWaitForImage(filePreview, finalUrl);
        } catch (err) {
          if (seq === psLoadSeq) showPopup('Could not read that image. Try another file.');
          return;
        }
        if (seq !== psLoadSeq) return;

        /* fresh engine state for the new photo (studio-core.js globals) */
        psResetEngineState();
        psBgSeq++; psHideWait(); psBusy = false; syncActionButtons();   /* drop any in-flight backdrop job for the old photo */
        psResetEditingSettings();   /* new photo: Manual, Name & Date bar, country/preset and export slider back to defaults */
        StudioCore.setPhotoSources(finalUrl, finalUrl);
        psClearEdit();   /* new upload / camera capture: edit state back to defaults */
        psUploadedKB = StudioCore.dataUrlSizeKB(finalUrl);
        filePreview.removeAttribute('data-bg-replaced');

        if (!dropzone.classList.contains('has-photo')) dropzone.style.minHeight = Math.max(dropzone.offsetHeight, 240) + 'px';
        dropzone.classList.add('has-photo');
        filePreview.style.display = 'block';
        fileName.textContent = file.name;
        fileName.style.display = 'block';
        document.getElementById('uploadIcon').style.display = 'none';
        document.getElementById('dropTitle').textContent = 'Photo selected';
        document.getElementById('dropSub').textContent = 'Choose another image to replace it';
        uploadButton.innerHTML = '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m-5 5 5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg>Choose Another Image';

        psApplyLock(true, false);    /* stay locked until the scan passes */
        psScheduleExportBounds();
        syncActionButtons();
        psSyncStamp();
        psUpdateCropGuide();
        psClearDropActions();
        StudioCore.triggerBiometricScan();      /* studio-core.js: laser -> detection -> glare/blockage/bg -> hooks above */
      }
      uploadButton.addEventListener('click', () => fileInput.click());
      psEditPhotoBtn.addEventListener('click', e => { e.stopPropagation(); dropzone.classList.remove('show-actions'); });
      /* touch layout: narrow viewport AND touch / no hover. The same test drives .touch-compact on .drop-panel. */
      const psDropPanel = dropzone.closest('.drop-panel');
      const psNarrowMQ = window.matchMedia('(max-width: 1024px)'), psTouchMQ = window.matchMedia('(hover: none), (pointer: coarse)');
      const psTouchCompact = () => psNarrowMQ.matches && psTouchMQ.matches;
      dropzone.addEventListener('click', e => {
        if (e.target.closest('#uploadButton, #cameraButton, #editPhotoBtn, #camView, #scanningOverlay, #resetPhotoBtn, #removePhotoBtn')) return;
        if (dropzone.classList.contains('ps-scanning') || psBusy || StudioCore.isScanning()) return;
        if (dropzone.classList.contains('has-photo')) {
          if (psTouchCompact()) return;   /* touch layout: buttons sit under the box, tapping the photo does nothing */
          if (psTouchMQ.matches) { dropzone.classList.toggle('show-actions'); return; }
        }
        fileInput.click();
      });
      const psDropExtras = document.getElementById('dropExtras'), psDropExtrasActions = document.getElementById('dropExtrasActions');
      const psDropActions = dropzone.querySelector('.drop-actions');
      const psActBreak = Object.assign(document.createElement('span'), { className: 'ps-act-break', ariaHidden: 'true' });
      const psPhoneMQ = window.matchMedia('(max-width: 480px)'), psPhotoActions = document.querySelector('.photo-actions');
      let psLastCompact = null, psLastHas = null, psLastPhone = null, psLayoutRunning = false, psLayoutFrame = 0;
      function psLayoutDropExtras() {
        if (psLayoutRunning) return;
        const compact = psTouchCompact(), has = dropzone.classList.contains('has-photo');
        const phone = psPhoneMQ.matches;
        if (compact === psLastCompact && has === psLastHas && phone === psLastPhone) return;   /* nothing changed: leave the DOM alone */
        psLayoutRunning = true; psLastCompact = compact; psLastHas = has; psLastPhone = phone;
        try {
        if (psDropPanel.classList.contains('touch-compact') !== compact) psDropPanel.classList.toggle('touch-compact', compact);   /* only on change: no observer loop */
        if (compact) dropzone.classList.remove('show-actions');
        const host = compact && has ? psDropExtrasActions : psDropActions;
        [uploadButton, document.getElementById('cameraButton'), psEditPhotoBtn].forEach(b => { if (b.parentElement !== host) host.appendChild(b); });
        /* phones with a photo: Revert / Remove join the upload-area buttons */
        const inUpload = phone && has;
        /* line break so Revert / Remove start a second row */
        if (inUpload) host.appendChild(psActBreak); else psActBreak.remove();
        [psResetPhotoBtn, psRemovePhotoBtn].forEach(b => (inUpload ? host : psPhotoActions).appendChild(b));
        psPhotoActions.classList.toggle('ps-moved', inUpload);
        syncActionButtons();
        } finally { psLayoutRunning = false; }
      }
      /* only the dropzone's has-photo class matters; .touch-compact is set by the function itself */
      new MutationObserver(psLayoutDropExtras).observe(dropzone, { attributes: true, attributeFilter: ['class'] });
      const psScheduleLayout = () => { cancelAnimationFrame(psLayoutFrame); psLayoutFrame = requestAnimationFrame(psLayoutDropExtras); };
      window.addEventListener('resize', psScheduleLayout); window.addEventListener('orientationchange', psScheduleLayout);
      [psNarrowMQ, psTouchMQ, psPhoneMQ].forEach(mq => (mq.addEventListener ? mq.addEventListener('change', psLayoutDropExtras) : mq.addListener(psLayoutDropExtras)));
      psLayoutDropExtras();
      const camView = document.getElementById('camView'), camVideo = document.getElementById('camVideo'), camPopup = document.getElementById('camPopup');
      const camSwitch = document.getElementById('camSwitch');
      let camStream = null, camSeq = 0, camSwitching = false, camMirror = true, camDevices = [], camIndex = 0;
      /* every track off before another camera is requested: only one stream is ever live */
      function stopCamStream() {
        if (camStream) camStream.getTracks().forEach(t => t.stop());
        camStream = null; camVideo.srcObject = null;
      }
      function closeCamera() {
        camSeq++;                                   /* a getUserMedia still pending is dropped when it resolves */
        stopCamStream();
        psDropPanel.classList.remove('cam-open');
        camView.classList.remove('on', 'no-mirror'); camSwitch.hidden = true; camSwitch.disabled = false;
        camSwitching = false; camMirror = true; camDevices = []; camIndex = 0;
        psClearDropActions();
      }
      /* stop the old stream, request the new one, wire preview + mirroring; false if closeCamera() ran meanwhile */
      async function openCamStream(videoConstraints) {
        const seq = ++camSeq;
        stopCamStream();
        const stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
        if (seq !== camSeq) { stream.getTracks().forEach(t => t.stop()); return false; }
        camStream = stream; camVideo.srcObject = stream; camView.classList.add('on'); psDropPanel.classList.add('cam-open');
        const track = stream.getVideoTracks()[0], st = (track && track.getSettings && track.getSettings()) || {};
        const label = (track && track.label) || '';
        const front = st.facingMode === 'user' || /front/i.test(label);
        const rear = st.facingMode === 'environment' || (!front && /back|rear|environment|ultra/i.test(label));
        camMirror = !rear; camView.classList.toggle('no-mirror', rear);
        return true;
      }
      async function psRefreshCamDevices() {
        try {
          camDevices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
          const cur = camStream && camStream.getVideoTracks()[0] && camStream.getVideoTracks()[0].getSettings().deviceId;
          const at = camDevices.findIndex(d => d.deviceId === cur); if (at >= 0) camIndex = at;
        } catch (_) { camDevices = []; }
        camSwitch.hidden = camDevices.length <= 1;
      }
      camSwitch.addEventListener('click', async e => {
        e.stopPropagation();
        if (camSwitching || !camStream) return;
        camSwitching = true; camSwitch.disabled = true;
        try {
          await psRefreshCamDevices();
          if (camDevices.length < 2) return;
          const next = (camIndex + 1) % camDevices.length;
          try {
            if (await openCamStream({ deviceId: { exact: camDevices[next].deviceId } })) camIndex = next;
          } catch (_) {   /* browser refused deviceId switching: toggle facing mode instead */
            await openCamStream({ facingMode: camMirror ? 'environment' : 'user' });
            await psRefreshCamDevices();
          }
        } catch (err) {
          try { await openCamStream(true); await psRefreshCamDevices(); }
          catch (_) { closeCamera(); showPopup('Could not switch camera. Try again.'); }
        } finally {
          camSwitching = false; camSwitch.disabled = false;
        }
      });
      function showPopup(msg) {
        let t = document.getElementById('camPopupText');
        if (!t && camPopup.firstElementChild) {   /* markup without the span: create it once */
          t = document.createElement('span'); t.id = 'camPopupText';
          camPopup.firstElementChild.insertBefore(t, camPopup.firstElementChild.firstChild);
        }
        if (t) t.textContent = msg;
        psPopupField = null;
        if (!camPopup.classList.contains('on')) psPopupOpener = document.activeElement;
        camPopup.classList.add('on');
      }
      document.getElementById('cameraButton').addEventListener('click', async e => {
        e.stopPropagation();
        try {
          let opened;
          try { opened = await openCamStream({ facingMode: { ideal: 'user' } }); }
          catch (firstErr) { if (firstErr && /NotAllowed|PermissionDenied|Security/.test(firstErr.name)) throw firstErr; opened = await openCamStream(true); }
          if (!opened) return;
          await psRefreshCamDevices();   /* the device list is only complete once permission is granted */
        } catch (err) {
          const n = err && err.name;
          if (n === 'NotFoundError' || n === 'DevicesNotFoundError') showPopup('Camera not found. Connect a camera and try again.');
          else if (n === 'NotAllowedError' || n === 'PermissionDeniedError' || n === 'SecurityError') showPopup('Camera access denied. Allow camera in browser settings.');
          else showPopup('Camera unavailable. Close other apps using it and retry.');
        }
      });
      document.getElementById('camCapture').addEventListener('click', e => {
        e.stopPropagation();
        if (!camStream || !camVideo.videoWidth || !camVideo.videoHeight) { showPopup('Camera is not ready yet. Try again in a moment.'); return; }
        const canvas = document.createElement('canvas');
        canvas.width = camVideo.videoWidth; canvas.height = camVideo.videoHeight;
        const ctx = canvas.getContext('2d');
        if (camMirror) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }   /* match the mirrored live preview (front cameras only) */
        ctx.drawImage(camVideo, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => {
          if (!blob) { showPopup('Could not capture the photo. Please try again.'); return; }
          const file = new File([blob], 'camera-capture-' + Date.now() + '.jpg', { type: 'image/jpeg' });
          closeCamera();
          showFile(file);
        }, 'image/jpeg', 0.92);
      });
      document.getElementById('camClose').addEventListener('click', e => { e.stopPropagation(); closeCamera(); });
      psDownloadBtn.addEventListener('click', () => {
        if (!psManualOn() && !psPreset) { showPopup('No edits made yet. Select a preset or enable Manual Dimensions before downloading.'); return; }
        if (!psManualOn() && psPreset && (psPreset.value === 'neet' || psPreset.value === 'neet-post')) {
          const noName = !nbName.value.trim(), noDate = psStampText().dateText === 'DATE NOT SET';
          if (noName || noDate) {
            showPopup(noName && noDate
              ? 'Full Name and Date of Photo are required for NTA NEET UG. Please fill in both fields before downloading.'
              : noName
                ? 'Full Name is required for NTA NEET UG. Please enter your full name before downloading.'
                : 'Date of Photo is required for NTA NEET UG. Please enter a valid date (dd-mm-yyyy) before downloading.');
            psPopupField = noName ? nbName : nbDate;
            return;
          }
        }
        StudioCore.runProcessImage();   /* studio-core.js: size, format, backdrop, name/date bar, KB cap */
      });
      function psResetEditingSettings() {
        /* Disable Manual Dimensions & Format and restore the standard layout. */
        if (slideDone) slideDone();
        manualSwitch.classList.remove('on'); manualSwitch.setAttribute('aria-pressed', 'false');
        placeNameBar(false); nbHome.classList.remove('manual-on');
        nbHome.querySelectorAll(':scope > .field').forEach(f => { f.inert = false; });
        psSetBackdropTransparent();
        psRestoreExportDefaults();

        /* Disable and clear Bottom Name & Date Bar. */
        psStampForced = false; nbSwitch.disabled = false; psSetNameBar(false);
        nbName.value = ''; nbDate.value = ''; nbPick.value = '';
        stampBar.classList.add('hidden'); stampLockedHint.classList.add('hidden');

        /* Restore the country/category/preset cascade to its initial state. */
        if (psResetPresetSelection) psResetPresetSelection();
      }
      /* shared by the Revert button and background-removal error recovery; resolves true once restored */
      async function revertToOriginalPhoto() {
        const origSrc = StudioCore.getOriginalPhotoSrc();
        if (!origSrc) return false;
        const seq = ++psLoadSeq;
        psResetEngineState();   /* restore the source without automatically applying a backdrop */
        psBgSeq++; psHideWait(); psBusy = false; syncActionButtons();
        filePreview.removeAttribute('data-bg-replaced');
        psClearEdit();
        StudioCore.setBaseImageSrc(origSrc); psUploadedKB = StudioCore.dataUrlSizeKB(origSrc);
        try { await psWaitForImage(filePreview, origSrc); } catch (_) { showPopup('Could not restore the original photo.'); syncActionButtons(); return false; }
        if (seq !== psLoadSeq) return false;

        psResetEditingSettings();

        psUpdateCropGuide();
        syncActionButtons();
        StudioCore.triggerBiometricScan();
        return true;
      }
      psResetPhotoBtn.addEventListener('click', () => revertToOriginalPhoto());
      psRemovePhotoBtn.addEventListener('click', () => {
        if (!StudioCore.getOriginalPhotoSrc()) return;
        psLoadSeq++;
        StudioCore.clearPhoto();
        psBusy = false; psBgSeq++;
        psUploadedKB = null;
        psClearEdit();
        filePreview.removeAttribute('src'); filePreview.removeAttribute('data-bg-replaced'); filePreview.style.display = '';
        psResetPreviewFit();
        fileInput.value = '';
        dropzone.classList.remove('has-photo', 'show-actions'); dropzone.style.minHeight = '';
        fileName.textContent = ''; fileName.style.display = '';
        document.getElementById('uploadIcon').style.display = '';
        document.getElementById('dropTitle').textContent = psDropTitleDefault;
        document.getElementById('dropSub').textContent = psDropSubDefault;
        uploadButton.innerHTML = psUploadBtnDefault;
        scannerLaser.classList.add('hidden'); scanningOverlay.classList.add('hidden');
        psResetEditingSettings();
        psAllPills('muted', 'Awaiting Photo');
        psUpdateCropGuide();
        psSyncStamp();
        psApplyLock(true, false);
        syncActionButtons();
        psScheduleExportBounds();
      });
      document.getElementById('camPopupOk').addEventListener('click', () => { camPopup.classList.remove('on'); psFocusPopupField(); });
      camPopup.addEventListener('click', e => { if (e.target === camPopup) camPopup.classList.remove('on'); });
      fileInput.addEventListener('change', () => { const f = fileInput.files[0]; fileInput.value = ''; showFile(f); });
      let dragDepth = 0;                        /* dragenter / dragleave also fire for child elements */
      /* coffee-drop drag effect, ported from donor/ */
      const dragOverlay = document.getElementById('dragOverlay'), dragDrops = document.getElementById('dragDrops');
      const dragFx = dragOverlay.querySelector('.drag-fx');
      const psIsFileDrag = e => !!e.dataTransfer && (!e.dataTransfer.types || Array.from(e.dataTransfer.types).includes('Files'));
      const psDragBlocked = () => psBusy || StudioCore.isScanning() || camView.classList.contains('on');
      const { playDragFx, stopDragFx } = (() => {
  let dragFxTimer = 0;
  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const IMPACT = { x: 300, y: 318 };
  const FLOOR_Y = 326;
  const MUG_SCALE = 0.60;
  const MUG_START = { x: 300, y: 224 };
  const MUG_REST_Y = 299;

  const clamp01 = v => Math.max(0, Math.min(1, v));
  const smooth = u => { u = clamp01(u); return u * u * (3 - 2 * u); };
  const lerp = (a, b, u) => a + (b - a) * u;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  const setAttr = (id, attrs) => {
    const el = $(id);
    if (!el) return;
    for (const k in attrs) el.setAttribute(k, attrs[k]);
  };

  /* ---- Coffee splash blobs (organic edges covering the entire box) ---- */
  function blobPath(cx, cy, base, n) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(-0.05, 0.05);
      const r = base * (i % 2 === 0 ? rnd(1.0, 1.45) : rnd(0.78, 0.96));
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

  [['s1', 34], ['s2', 30], ['s3', 26]].forEach(([cls, n]) => {
    dragOverlay.querySelector('.' + cls).setAttribute('d', blobPath(IMPACT.x, IMPACT.y, 100, n));
  });

  /* ---- Parabolic coffee droplets bursting over the splash ---- */
  const G = 1500;
  function spawn(x, y, vx, vy, r, delay, color, fall) {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x);
    c.setAttribute('cy', y);
    c.setAttribute('r', r);
    c.setAttribute('fill', color);
    c.style.opacity = 0;
    dragDrops.appendChild(c);
    const T = (-vy + Math.sqrt(vy * vy + 2 * G * fall)) / G;
    const N = 14;
    const kf = [];
    for (let i = 0; i <= N; i++) {
      const t = (T * i) / N;
      kf.push({
        transform: `translate(${vx * t}px, ${vy * t + 0.5 * G * t * t}px)`,
        opacity: i === N ? 0 : 1
      });
    }
    c.animate(kf, { duration: T * 1000, delay: delay * 1000, fill: 'forwards', easing: 'linear' });
  }

  function buildDroplets() {
    dragDrops.replaceChildren();
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cols = ['#b8691a', '#cc8226', '#a3540f', '#e8a845', '#9a4d0c'];
    for (let i = 0; i < 52; i++) {
      const first = i < 32;
      const ang = -Math.PI / 2 + rnd(-1.15, 1.15);
      const sp = rnd(340, 780) * (first ? 1 : 0.72);
      spawn(
        IMPACT.x + rnd(-16, 16),
        IMPACT.y,
        Math.cos(ang) * sp,
        Math.sin(ang) * sp,
        rnd(2.5, 7.5),
        first ? rnd(1.08, 1.32) : rnd(1.36, 2.2),
        pick(cols),
        48
      );
    }
  }

  /* ---- Pained beaver (2 real buck teeth) holding handleless hot cup with BOTH red-hot paws ---- */
  let sceneRaf = 0;
  let sceneStart = 0;
  let sceneActive = false;
  const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function cupJitter(t) {
    const tj = Math.min(t, 0.66);
    return {
      jx: Math.sin(tj * 54) * 2.2,
      jy: Math.cos(tj * 46) * 1.4,
      jrot: Math.sin(tj * 42) * 2.2
    };
  }

  function renderSceneAt(t) {
    // 1) Beaver entrance onto floor line y=326 (arms follow the exact same bodyY)
    const enter = smooth(t / 0.26);
    const bodyY = lerp(66, 0, enter);
    const op = clamp01(t / 0.14).toFixed(3);
    setAttr('beaverBody', { transform: `translate(0 ${bodyY.toFixed(1)})`, opacity: op });
    setAttr('beaverArms', { transform: `translate(0 ${bodyY.toFixed(1)})`, opacity: op });

    const tailRot = Math.sin(t * 3.5) * 3;
    setAttr('bvTail', { transform: `rotate(${tailRot.toFixed(2)} 384 320)` });

    // Subtle wince tremor on the face while gripping the scalding cup
    const faceShake = t < 0.66 ? Math.sin(t * 48) * 1.6 : 0;
    setAttr('bvFace', { transform: `translate(${faceShake.toFixed(1)} 0)` });

    // 2) Symmetrical BOTH red-hot paws gripping left & right walls of the handleless cup -> releasing together
    const { jx, jy, jrot } = cupJitter(t);
    const release = smooth((t - 0.58) / 0.24);
    const shakeOff = t > 0.82 ? Math.sin((t - 0.82) * 16) * 8 * Math.exp(-(t - 0.82) * 1.1) : 0;

    const pawLX = lerp(172 + jx / 0.49, 108, release) + shakeOff;
    const pawLY = lerp(348 + jy / 0.49, 326, release);
    const pawLRot = lerp(-4, -28, release);

    const pawRX = lerp(292 + jx / 0.49, 356, release) - shakeOff;
    const pawRY = lerp(348 + jy / 0.49, 326, release);
    const pawRRot = lerp(4, 28, release);

    setAttr('bvArmL', { d: `M76,296 Q78,${(pawLY + 22).toFixed(1)} ${pawLX.toFixed(1)},${pawLY.toFixed(1)}` });
    setAttr('bvPawLGroup', { transform: `translate(${pawLX.toFixed(1)} ${pawLY.toFixed(1)}) rotate(${pawLRot.toFixed(1)})` });

    setAttr('bvArmR', { d: `M388,296 Q386,${(pawRY + 22).toFixed(1)} ${pawRX.toFixed(1)},${pawRY.toFixed(1)}` });
    setAttr('bvPawRGroup', { transform: `translate(${pawRX.toFixed(1)} ${pawRY.toFixed(1)}) rotate(${pawRRot.toFixed(1)}) scale(-1 1)` });

    // Soft rising steam wisps off BOTH red-hot paws while holding the cup
    const wispPhase = (t * 22) % 14;
    const wispOp = t < 0.70 ? clamp01(t / 0.25) * (0.65 - wispPhase / 26) : clamp01(1 - (t - 0.70) / 0.24) * 0.45;
    setAttr('pawSteam', {
      transform: `translate(0 ${(-wispPhase).toFixed(1)})`,
      opacity: Math.max(0, wispOp).toFixed(3)
    });

    // 3) Handleless steaming cup: held symmetrically -> drops straight down center to floor at t=1.08s
    let mugX = MUG_START.x;
    let mugY = MUG_START.y;
    let mugRot = 0;
    let mugOp = 1;
    let shadowOp = 0.14;
    let shadowRx = 18;
    let puddleOp = 0;
    let puddleRx = 12;

    if (t < 0.66) {
      mugX = MUG_START.x + jx;
      mugY = MUG_START.y + jy + bodyY * 0.49;
      mugRot = jrot;
      mugOp = clamp01(t / 0.14);
      shadowOp = 0.12 * mugOp;
    } else if (t < 1.08) {
      const rel = cupJitter(0.66);
      const u = clamp01((t - 0.66) / 0.42);
      const grav = u * u;
      mugX = lerp(MUG_START.x + rel.jx, IMPACT.x, u);
      mugY = lerp(MUG_START.y + rel.jy, MUG_REST_Y, grav);
      mugRot = lerp(rel.jrot, 14, smooth(u));
      shadowOp = lerp(0.12, 0.34, grav);
      shadowRx = lerp(18, 30, grav);
    } else {
      const a = t - 1.08;
      mugX = IMPACT.x;
      mugY = MUG_REST_Y;
      mugRot = lerp(14, 72, smooth(a / 0.2));
      shadowOp = 0.32;
      shadowRx = 36;
      puddleOp = clamp01(a / 0.12) * 0.9;
      puddleRx = lerp(18, 76, smooth(a / 0.28));
    }

    setAttr('mugGroup', {
      transform: `translate(${mugX.toFixed(1)} ${mugY.toFixed(1)}) rotate(${mugRot.toFixed(1)}) scale(${MUG_SCALE})`,
      opacity: mugOp.toFixed(3)
    });
    setAttr('mugShadow', { cx: mugX.toFixed(1), cy: String(FLOOR_Y), rx: shadowRx.toFixed(1), opacity: shadowOp.toFixed(3) });
    setAttr('spillPuddle', { cx: IMPACT.x, cy: String(FLOOR_Y), rx: puddleRx.toFixed(1), opacity: puddleOp.toFixed(3) });

    // Mug steam curls
    const ms = (t * 18) % 16;
    setAttr('mugSteam', {
      transform: `translate(0 ${(-ms).toFixed(1)})`,
      opacity: (0.85 - ms / 22).toFixed(3)
    });
  }

  function startScene() {
    cancelAnimationFrame(sceneRaf);
    sceneActive = true;
    sceneStart = performance.now();
    if (reducedMotion()) {
      renderSceneAt(1.3);
      return;
    }
    renderSceneAt(0);
    const tick = now => {
      if (!sceneActive) return;
      const elapsed = (now - sceneStart) / 1000;
      renderSceneAt(elapsed);
      if (elapsed < 2.2) sceneRaf = requestAnimationFrame(tick);
      else sceneActive = false;
    };
    sceneRaf = requestAnimationFrame(tick);
  }

  function stopScene() {
    sceneActive = false;
    cancelAnimationFrame(sceneRaf);
  }

  function playDragFx(forceRestart) {
    clearTimeout(dragFxTimer);
    if (!forceRestart && dropzone.classList.contains('dragover') && !dropzone.classList.contains('drag-leaving')) return;
    dropzone.classList.remove('dragover', 'drag-leaving', 'drag-dropped');
    dragFx.setAttribute('preserveAspectRatio', 'xMidYMax meet');
    const w = dropzone.clientWidth || 600;
    const h = dropzone.clientHeight || 400;
    const k = Math.min(w / 600, h / 400) || 1;
    const far = Math.hypot(Math.max(300, w / k - 300), Math.max(318, h / k - 318));
    dragOverlay.style.setProperty('--drag-splat', Math.max(11, Math.ceil(far / 55)));
    void dragOverlay.offsetWidth;
    buildDroplets();
    dropzone.classList.add('dragover');
    startScene();
  }

  function stopDragFx(immediate, dropped) {
    dragDepth = 0;
    if (!dropzone.classList.contains('dragover')) return;
    if (!immediate && dropzone.classList.contains('drag-leaving')) return;
    clearTimeout(dragFxTimer);
    const end = () => {
      stopScene();
      dropzone.classList.remove('dragover', 'drag-leaving', 'drag-dropped');
      dragDrops.replaceChildren();
    };
    if (immediate) return end();
    dropzone.classList.toggle('drag-dropped', !!dropped);
    dropzone.classList.add('drag-leaving');
    dragFxTimer = setTimeout(end, dropped ? 350 : 500);
  }

  renderSceneAt(0);
  return { playDragFx, stopDragFx };
      })();
      const psDragOver = e => {
        e.preventDefault();
        if (!psIsFileDrag(e)) return;
        if (psDragBlocked()) stopDragFx(true); else playDragFx();
      };
      dropzone.addEventListener('dragenter', e => { if (psIsFileDrag(e)) dragDepth++; psDragOver(e); });
      dropzone.addEventListener('dragover', psDragOver);
      dropzone.addEventListener('dragleave', e => {
        e.preventDefault();
        if (!psIsFileDrag(e)) return;
        dragDepth = Math.max(0, dragDepth - 1);
        if (e.relatedTarget ? !dropzone.contains(e.relatedTarget) : !dragDepth) stopDragFx();
      });
      window.addEventListener('drop', () => stopDragFx(false, true));
      window.addEventListener('dragend', () => stopDragFx());
      dropzone.addEventListener('drop', e => {
        e.preventDefault();
        stopDragFx(false, true);
        if (psBusy || StudioCore.isScanning()) return;
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (!file) return;
        if (camView.classList.contains('on')) closeCamera();
        showFile(file);
      });
    

/* ---- script 2 ---- */
      /* Beaver mascot photo-shoot animation (one 7.2s loop) */
      (function () {
        const svg = document.getElementById('beaver');
        if (!svg) return;
        const $ = s => svg.querySelector(s);
        const el = {
          face: $('#face'), ears: $('#ears'), tail: $('#tail'),
          armLi: $('#armLi'), armRi: $('#armRi'), armRiG: $('#armRiG'), armRiTop: $('#armRiTop'), armRiT: $('#armRiT'), armLo: $('#armLo'), armLs: $('#armLs'), armRs: $('#armRs'), armRo: $('#armRo'), armsIn: $('#armsIn'), cam: $('#camera'),
          flash: $('#flash'), shutter: $('#shutter'),
          pawL: $('#pawL'), pawR: $('#pawR'),
          browL: $('#browLg'), browR: $('#browRg'),
          pupL: $('#pupL'), pupR: $('#pupR'),
          lidL: $('#lidL'), lidR: $('#lidR'), lashL: $('#lashL'), lashR: $('#lashR')
        };

        const T = 7.2;                       // loop length (seconds)
        const CLICKS = [1.8, 2.9];           // the two shutter clicks
        const BLINKS = [0.22, 5.55, 6.95];

        /* ---------- easing + keyframe tracks ---------- */
        const EASE = {
          io: u => (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
          back: u => { const c1 = 1.2, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); },
          lin: u => u
        };
        function track(keys) {
          return t => {
            if (t <= keys[0][0]) return keys[0][1];
            for (let i = 1; i < keys.length; i++) {
              if (t <= keys[i][0]) {
                const [t0, v0] = keys[i - 1], [t1, v1, e] = keys[i];
                const u = (t - t0) / (t1 - t0);
                return v0 + (v1 - v0) * EASE[e || 'lin'](u);
              }
            }
            return keys[keys.length - 1][1];
          };
        }
        const win = (t, a, b) => { const u = (t - a) / (b - a); return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * Math.min(1, Math.max(0, u))) ** 0.5; };
        const clamp01 = v => Math.max(0, Math.min(1, v));
        const lerp = (a, b, k) => a + (b - a) * k;

        // 0 = camera down at belly, 1 = camera at the eye
        const aim = track([[0, 0], [.45, 0], [1.3, 1, 'back'], [3.55, 1], [4.35, 0, 'io'], [T, 0]]);
        const hRot = track([[0, 0], [.45, 0], [1.3, -6, 'io'], [2.4, -4, 'io'], [2.9, -6, 'io'], [3.55, -5, 'io'], [4.35, 1, 'io'], [4.9, 2.5, 'io'], [5.7, -2.5, 'io'], [6.3, 2, 'io'], [6.8, 0, 'io'], [T, 0]]);
        const hTx = track([[0, 0], [.45, 0], [1.3, -8, 'io'], [3.55, -8], [4.35, 0, 'io'], [T, 0]]);
        const hTy = track([[0, 0], [.45, 0], [1.3, -2, 'io'], [3.55, -2], [4.4, 0, 'io'], [4.8, 13, 'io'], [5.3, 10, 'io'], [5.8, 14, 'io'], [6.3, 12, 'io'], [6.8, 0, 'io'], [T, 0]]);
        // free (right) eye closes as the camera reaches the other eye, opens again as the camera leaves
        // 0 = camera at belly, 1 = camera brought up and tilted back toward the beaver to review shots
        const insp = track([[0, 0], [4.35, 0], [4.95, 1, 'io'], [6.2, 1], [6.8, 0, 'io'], [T, 0]]);
        const lidR = track([[0, 0], [.85, 0], [1.2, 1, 'io'], [3.75, 1], [4.05, 0, 'io'], [4.5, 0], [4.95, .25, 'io'], [6.2, .25], [6.8, 0, 'io'], [T, 0]]);
        const pupX = track([[0, 0], [.45, 0], [.9, -5, 'io'], [1.3, -4], [3.55, -4], [4.3, 0, 'io'], [T, 0]]);
        const pupY = track([[0, 0], [.45, 0], [.9, -3, 'io'], [1.3, -2], [3.55, -2], [4.3, 3, 'io'], [4.8, 11, 'io'], [6.3, 11], [6.8, 0, 'io'], [T, 0]]);
        const browL = track([[0, 0], [4.0, 0], [4.8, -14, 'io'], [6.3, -14], [6.8, 0, 'io'], [T, 0]]);   // one brow raised
        const browLa = track([[0, 0], [4.0, 0], [4.8, -8, 'io'], [6.3, -8], [6.8, 0, 'io'], [T, 0]]);
        const browRa = track([[0, 0], [4.0, 0], [4.8, -15, 'io'], [6.3, -15], [6.8, 0, 'io'], [T, 0]]);  // other brow furrowed (frown)
        const browR = track([[0, 0], [.85, 0], [1.2, 7, 'io'], [3.75, 7], [4.05, 0, 'io'], [4.5, 0], [4.8, 4, 'io'], [6.3, 4], [6.8, 0, 'io'], [T, 0]]);

        // right paw lifts to the red shutter button, presses it down, and only then does the flash fire
        const reachTr = CLICKS.map(c => track([[0, 0], [c - .42, 0], [c - .16, 1, 'io'], [c + .12, 1], [c + .48, 0, 'io'], [T, 0]]));
        const depthTr = CLICKS.map(c => track([[0, 0], [c - .14, 0], [c - .015, 1], [c + .07, 1], [c + .22, 0, 'io'], [T, 0]]));
        const reach = t => reachTr.reduce((m, f) => Math.max(m, f(t)), 0);
        const depth = t => depthTr.reduce((m, f) => Math.max(m, f(t)), 0);
        const PAW_REST = [49, 12], PAW_OVER = [46, -68], PAW_DOWN = [39, -51];
        const blink = t => BLINKS.reduce((m, b) => { const d = Math.abs(t - b); return Math.max(m, d < .09 ? 1 - d / .09 : 0); }, 0);
        const bump = u => (u < 0 || u > 1 ? 0 : u < .4 ? u / .4 : (1 - u) / .6);
        const press = t => CLICKS.reduce((m, c) => Math.max(m, bump((t - c + .07) / .17)), 0);
        const flashAmt = t => CLICKS.reduce((m, c) => {
          const u = (t - c) / .38;
          return Math.max(m, u < 0 || u > 1 ? 0 : u < .1 ? u / .1 : Math.pow(1 - (u - .1) / .9, 2));
        }, 0);

        /* ---------- geometry helpers ---------- */
        const HP = [232, 260];                       // head pivot
        const headPt = (x, y, rot, tx, ty) => {
          const a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), dx = x - HP[0], dy = y - HP[1];
          return [HP[0] + dx * c - dy * s + tx, HP[1] + dx * s + dy * c + ty];
        };
        const BELLY = { x: 232, y: 402, s: 1.05, r: 5 };
        const INSPECT = { y: 258, r: 20, sy: .86 };
        const EYE_LOCAL = [130, 127];                // where the camera lens sits over the left eye
        const SH_L = [78, 305], SH_R = [388, 305];   // shoulders

        // arm: elbow always sits below + outside the shoulder-paw line (never flips -> no "M" shape),
        // blended into a raised "elbow out" pose while the camera is at the eye
        function armPath(sx, sy, px, py, Lbase, side, raised, k, hs) {
          const dx = px - sx, dy = py - sy, d = Math.hypot(dx, dy) || 1;
          const L = Math.max(Lbase, d * .56);
          const h = Math.sqrt(Math.max(0, L * L - d * d / 4)) * hs;
          const mx = (sx + px) / 2, my = (sy + py) / 2;
          const ex = lerp(mx + side * h * .55, raised[0], k), ey = lerp(my + h * .83, raised[1], k);
          return `M${sx.toFixed(1)},${sy.toFixed(1)} Q${(2 * ex - mx).toFixed(1)},${(2 * ey - my).toFixed(1)} ${px.toFixed(1)},${py.toFixed(1)}`;
        }

        function setEye(lid, lash, cx, cy, r, c) {
          const sag = r * .42;
          const edge = cy - r + (2 * r + r * .15) * clamp01(c);
          const x0 = cx - r - 4, x1 = cx + r + 4;
          lid.setAttribute('d', c <= .001 ? '' :
            `M${x0},${cy - r - 6} L${x1},${cy - r - 6} L${x1},${edge} Q${cx},${edge + 2 * sag} ${x0},${edge} Z`);
          lash.setAttribute('d', `M${cx - r * .97},${edge} Q${cx},${edge + 2 * sag} ${cx + r * .97},${edge}`);
          lash.setAttribute('opacity', clamp01((c - .55) / .35));
        }

        /* write a transform only when its rounded string actually changed */
        function setT(node, v) { if (node.__t !== v) { node.__t = v; node.setAttribute('transform', v); } }

        /* ---------- one frame ---------- */
        function render(t) {
          const a = aim(t);
          const inspect = win(t, 4.7, 6.4);
          let rot = hRot(t), tx = hTx(t), ty = hTy(t);
          const pr = press(t);
          ty += 2.2 * pr;                                   // tiny recoil on each click
          rot += inspect * Math.sin((t - 4.7) * 3.2) * 1.2;

          const ht = `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) rotate(${rot.toFixed(2)} ${HP[0]} ${HP[1]})`;
          setT(el.face, ht);
          setT(el.ears, ht);

          // camera follows the (moving) left eye
          const eye = headPt(EYE_LOCAL[0], EYE_LOCAL[1], rot, tx, ty);
          const arc = Math.sin(Math.PI * clamp01(a)) * 1;
          const ip = insp(t);
          const restX = BELLY.x - 16 * ip + ip * Math.sin((t - 4.95) * 3) * 4;
          const restY = lerp(BELLY.y, INSPECT.y, ip);
          let cx = lerp(restX, eye[0], a) - 12 * arc;
          let cy = lerp(restY, eye[1], a) - 10 * arc;
          const wob = a > .95 && a < 1.2 ? 1 : 0;
          cx += wob * Math.sin(t * 17) * .5; cy += wob * Math.cos(t * 21) * .5;
          const extraRot = win(t, 1.3, 3.6) * Math.sin((t - 1.3) * 2.1) * 2.2;
          let cr = lerp(lerp(BELLY.r, INSPECT.r, ip) + ip * Math.sin((t - 4.95) * 3) * 3, rot * .8 + extraRot, a);
          const sy = lerp(1 - (1 - INSPECT.sy) * ip, 1, a);
          let cs = lerp(BELLY.s, 1.12, a) * (1 - .045 * pr);
          cy += 2 * pr;
          setT(el.cam, `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${cr.toFixed(2)}) scale(${cs.toFixed(3)} ${(cs * sy).toFixed(3)})`);

          // paws are attached to the camera; arms reach from the shoulders to the paws
          const nudge = inspect * Math.pow(Math.max(0, Math.sin((t - 4.8) * 9)), 2) * 4;
          const rad = cr * Math.PI / 180, cc = Math.cos(rad), ss = Math.sin(rad);
          const world = (lx, ly) => [cx + lx * cs * cc - ly * cs * sy * ss, cy + lx * cs * ss + ly * cs * sy * cc];
          const rc = reach(t), dp = depth(t);
          const pdx = lerp(lerp(0, PAW_OVER[0] - PAW_REST[0], rc), PAW_DOWN[0] - PAW_REST[0], dp);
          const pdy = lerp(lerp(0, PAW_OVER[1] - PAW_REST[1], rc), PAW_DOWN[1] - PAW_REST[1], dp);
          const pl = world(-49, 12), prr = world(49 + pdx, 12 + pdy + nudge);
          const k = clamp01(a);
          const dL = armPath(SH_L[0], SH_L[1], pl[0], pl[1], 115, -1, [0, 206], k, 1 - .6 * ip);
          const dR = armPath(SH_R[0], SH_R[1], prr[0], prr[1], 110, 1, [458, 180], k, 1 - .6 * ip);
          el.armLi.setAttribute('d', dL); el.armLo.setAttribute('d', dL);
          el.armRi.setAttribute('d', dR); el.armRo.setAttribute('d', dR);
          el.armLs.setAttribute('d', dL); el.armRs.setAttribute('d', dR);
          // inside the body the raised arms fade out so they don't cut across the face
          el.armsIn.setAttribute('opacity', Math.max(.18, 1 - .78 * k - .5 * ip).toFixed(3));
          setT(el.pawR, `translate(${pdx.toFixed(2)} ${(pdy + nudge).toFixed(2)})`);
          el.armRiT.setAttribute('d', dR); el.armRiTop.setAttribute('opacity', k.toFixed(3));
          el.armRiG.setAttribute('opacity', Math.max(Math.max(.18, 1 - .78 * k - .5 * ip), k).toFixed(3));
          setT(el.shutter, `translate(0 ${(5.2 * dp).toFixed(2)})`);

          // flash from the camera's flash window
          const f = flashAmt(t);
          el.flash.setAttribute('opacity', f.toFixed(3));
          setT(el.flash, `translate(-34 -25) scale(${(.55 + .65 * f).toFixed(3)})`);

          // eyes
          const b = blink(t);
          setEye(el.lidR, el.lashR, 268, 126, 27, Math.max(lidR(t), b));
          setEye(el.lidL, el.lashL, 146, 126, 36, b);
          const scan = Math.sin((t - 4.8) * 7) * 3.4 * win(t, 4.8, 6.3);
          const px = pupX(t) + scan, py = pupY(t);
          setT(el.pupL, `translate(${px.toFixed(2)} ${py.toFixed(2)})`);
          setT(el.pupR, `translate(${(px * .7).toFixed(2)} ${(py * .7).toFixed(2)})`);
          setT(el.browL, `translate(0 ${browL(t).toFixed(2)}) rotate(${browLa(t).toFixed(2)} 133 78)`);
          setT(el.browR, `translate(0 ${browR(t).toFixed(2)}) rotate(${browRa(t).toFixed(2)} 279 77)`);

          // happy little tail wag while inspecting the shots
          const wag = win(t, 4.3, 6.6) * Math.sin((t - 4.3) * 7) * 6;
          setT(el.tail, `rotate(${wag.toFixed(2)} 386 320)`);
        }

        /* ---------- loop ---------- */
        const q = new URLSearchParams(location.search);
        window.__beaverRender = render;
        if (q.has('t')) { render(parseFloat(q.get('t'))); return; }        // freeze (testing)
        if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { render(0); return; }
        let t0 = performance.now(), pausedAt = 0, looping = true;
        (function frame(now) {
          if (document.hidden) { looping = false; pausedAt = now; return; }   /* no SVG writes while the tab is hidden */
          render(((now - t0) / 1000) % T);
          requestAnimationFrame(frame);
        })(t0);
        document.addEventListener('visibilitychange', () => {
          if (document.hidden || looping) return;
          looping = true; t0 += performance.now() - pausedAt;   /* resume where it stopped, no jump */
          requestAnimationFrame(function frame(now) {
            if (document.hidden) { looping = false; pausedAt = now; return; }
            render(((now - t0) / 1000) % T);
            requestAnimationFrame(frame);
          });
        });
      })();
    

/* ---- script 3 ---- */
      /* Rolling cookie consent: cookie rolls in, unrolling the banner behind it; answer, then it rolls back out. */
      (function () {
        const banner = document.getElementById('treatCard');
        const cookie = document.getElementById('treat');
        const hop = document.getElementById('treatHop');
        const spin = document.getElementById('treatSpin');
        const ask = document.getElementById('cbAsk');
        const reply = document.getElementById('cbReply');
        const yes = document.getElementById('cbYes');
        const no = document.getElementById('cbNo');
        if (!banner || !cookie) return;

        const SIZE = 76, R = SIZE / 2;
        const reduce = false;   // always play the roll
        const easeOut = u => 1 - Math.pow(1 - u, 3);
        const easeIn = u => u * u * u;
        let startX = -SIZE - 24, endX = 0, bLeft = 0, bW = 0, lead = 0, state = 'idle', raf = 0, roll = null;

        function measure() {
          const b = banner.getBoundingClientRect();
          bLeft = b.left; bW = b.width; endX = b.right - SIZE - 14;
          lead = bW - (endX + R - bLeft);   // banner is fully revealed exactly when the cookie stops
        }
        function place(x) {
          cookie.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
          spin.style.transform = 'rotate(' + ((x - startX) / R * 57.2958).toFixed(1) + 'deg)';
          const reveal = Math.min(bW, Math.max(0, x + R - bLeft + lead));
          const right = reveal >= bW ? -40 : (bW - reveal);
          banner.style.clipPath = 'inset(-40px ' + right.toFixed(1) + 'px -40px -40px)';
        }
        function run(from, to, ms, ease, done) {
          cancelAnimationFrame(raf);
          const dur = reduce ? 1 : ms;
          const ends = roll = { from, to };   /* mutable: resize re-aims a roll in progress */
          let t0 = null;
          function frame(now) {
            if (t0 === null) t0 = now;
            const u = Math.min(1, (now - t0) / dur);
            place(ends.from + (ends.to - ends.from) * ease(u));
            if (u < 1) raf = requestAnimationFrame(frame); else if (done) done();
          }
          raf = requestAnimationFrame(frame);
        }

        function show() {
          if (state !== 'idle') return;
          measure();
          if (!bW || !window.innerWidth) { setTimeout(show, 300); return; }   // layout not ready yet
          place(startX);
          banner.classList.add('live');
          cookie.classList.add('live');
          state = 'rolling-in';
          run(startX, endX, 2800, easeOut, () => { state = 'shown'; });
        }

        function answer(accepted) {
          if (state !== 'shown') return;
          state = 'replying';
          yes.disabled = no.disabled = true;
          document.getElementById('cbReplyTitle').textContent = accepted ? 'Yum! Best. Human. Ever.' : 'Respect the discipline!';
          document.getElementById('cbReplyText').textContent = accepted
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
            state = 'rolling-out';
            run(endX, startX, 1900, easeIn, () => {
              banner.classList.remove('live'); cookie.classList.remove('live');
              banner.style.display = 'none'; cookie.style.display = 'none';
              state = 'gone';
            });
          }, 2700);
        }

        yes.addEventListener('click', () => answer(true));
        no.addEventListener('click', () => answer(false));
        let resizeFrame = 0;
        window.addEventListener('resize', () => {
          if (state === 'rolling-in') { measure(); roll.to = endX; return; }
          if (state === 'rolling-out') { measure(); roll.from = endX; return; }
          if (state !== 'shown' && state !== 'replying') return;
          cancelAnimationFrame(resizeFrame);
          resizeFrame = requestAnimationFrame(() => { if (state === 'shown' || state === 'replying') { measure(); place(endX); } });
        });
        // Start reliably on every load/reload: works even if the load event already fired,
        // and waits for the tab to be visible so the roll-in is actually seen.
        function replay() {
          cancelAnimationFrame(raf);
          banner.style.display = ''; cookie.style.display = '';
          banner.classList.remove('live'); cookie.classList.remove('live');
          yes.disabled = no.disabled = false;
          ask.inert = false;
          ask.classList.remove('off'); ask.removeAttribute('aria-hidden');
          reply.classList.add('off'); reply.setAttribute('aria-hidden', 'true');
          state = 'idle';
          show();
        }
        window.replayTreat = replay;                       // type replayTreat() in the console to replay
        const go = () => (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(show, 700));
        let noticeAccepted = false;   // the cookie card waits for the startup notice
        window.addEventListener('ps:noticeaccepted', () => { noticeAccepted = true; go(); }, { once: true });
        window.addEventListener('pageshow', e => { if (e.persisted && noticeAccepted) replay(); });
      })();

/* ---- presets: country / category / preset cascade driven by presets.js ---- */
(function () {
  const presetSelect = document.getElementById('preset');
  const presetPicker = document.getElementById('presetPicker'), presetCurrent = document.getElementById('presetCurrent');
  const presetMenu = document.getElementById('presetMenu'), presetLabel = document.getElementById('presetCurrentLabel');
  const choices = Array.from(document.querySelectorAll('.category-row .choice'));
  /* flat 2D flags from flagcdn, lazy-loaded; none requested until a country is chosen or the menu opens */
  function flagImg(iso) {
    const t = document.createElement('template');
    t.innerHTML = '<img class="country-flag" src="https://flagcdn.com/' + iso + '.svg" alt="" width="24" height="16" loading="lazy" decoding="async">';
    const img = t.content.firstChild;
    img.addEventListener('error', () => { img.style.visibility = 'hidden'; });
    return img;
  }
  let flagsLoaded = false;
  function loadMenuFlags() {
    if (flagsLoaded) return; flagsLoaded = true;
    countryMenu.querySelectorAll('.country-option').forEach(o => { if (o.dataset.iso) o.prepend(flagImg(o.dataset.iso)); });
  }
  countryCurrent.addEventListener('click', loadMenuFlags);
  let country = null, category = CATEGORIES[0].key, presets = [];

  // country list -> #countryMenu + #country (first native option is the "Search country" placeholder)
  countryNative.appendChild(Object.assign(document.createElement('option'), { value: '', textContent: 'Search country' }));
  const noneBtn = document.createElement('button');            /* first menu item: "Search country", no flag */
  noneBtn.type = 'button'; noneBtn.className = 'country-option selected'; noneBtn.dataset.value = ''; noneBtn.dataset.label = 'Search country';
  noneBtn.innerHTML = '<span></span>'; noneBtn.lastChild.textContent = 'Search country';
  countryMenu.appendChild(noneBtn);
  COUNTRIES.forEach(c => {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'country-option';
    btn.dataset.value = c.code; btn.dataset.label = c.name; btn.dataset.iso = c.iso;
    btn.innerHTML = '<span></span>';
    btn.lastChild.textContent = c.name;
    countryMenu.appendChild(btn);
    const opt = document.createElement('option');
    opt.value = c.code; opt.textContent = c.name;
    countryNative.appendChild(opt);
  });
  countryMenu.addEventListener('click', e => {
    const opt = e.target.closest('.country-option');
    if (!opt) return;
    if (opt.dataset.value === '') { showNoCountry(); countryMenu.hidden = true; countryCurrent.setAttribute('aria-expanded', 'false'); }
    else selectCountry(opt.dataset.value);
  });
  /* search box: filter .country-option, Enter picks first match, No results is inert */
  const countrySearch = document.getElementById('countrySearch');
  const countrySearchClear = document.getElementById('countrySearchClear');
  const countryNoResults = document.getElementById('countryNoResults');
  function filterCountries() {
    const q = countrySearch.value.trim().toLowerCase();
    countrySearchClear.hidden = countrySearch.value === '';
    let hits = 0;
    countryMenu.querySelectorAll('.country-option').forEach(o => {
      const isPlaceholder = o.dataset.value === '';
      const show = q === '' ? true : (!isPlaceholder && (o.dataset.label || '').toLowerCase().includes(q));
      o.hidden = !show;
      if (show && !isPlaceholder) hits++;
    });
    countryNoResults.hidden = !(q !== '' && hits === 0);
  }
  psCountrySearchReset = () => { countrySearch.value = ''; filterCountries(); countryMenu.scrollTop = 0; };
  countrySearch.addEventListener('input', filterCountries);
  countrySearch.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const first = Array.from(countryMenu.querySelectorAll('.country-option')).find(o => !o.hidden && o.dataset.value !== '');
    if (first) selectCountry(first.dataset.value);
  });
  countrySearchClear.addEventListener('click', () => { psCountrySearchReset(); countrySearch.focus(); });
  document.getElementById('countrySearchBar').addEventListener('click', e => e.stopPropagation());

  countryNative.addEventListener('change', () => { if (countryNative.value) selectCountry(countryNative.value); else showNoCountry(); });

  /* Service Category + Preset stay disabled until a real country is picked */
  function setPickersLocked(locked) {
    choices.forEach(b => { b.disabled = locked; b.setAttribute('aria-disabled', String(locked)); });
    presetSelect.disabled = locked; presetSelect.setAttribute('aria-disabled', String(locked));
    presetCurrent.disabled = locked; presetCurrent.setAttribute('aria-disabled', String(locked));
    if (locked) closePresetMenu();
  }

  /* default state: nothing selected, no flag, no preset applied */
  function showNoCountry() {
    country = null;
    const old = countryCurrent.querySelector('.country-flag'); if (old) old.remove();
    countryCurrent.querySelector('#countryCurrentLabel').textContent = 'Search country';
    countryNative.value = '';
    if (psCountrySearchReset) psCountrySearchReset();
    countryMenu.querySelectorAll('.country-option').forEach(o => o.classList.toggle('selected', o.dataset.value === ''));
    presetSelect.innerHTML = '';
    const o = document.createElement('option'); o.value = ''; o.textContent = 'Select a country first...'; o.selected = true;
    presetSelect.appendChild(o);
    presetLabel.textContent = 'Select a country first...';
    presetMenu.innerHTML = '';
    presets = []; psPreset = null;
    choices.forEach(b => b.classList.remove('selected'));      /* clear the active service */
    setPickersLocked(true);
    psSyncStampLock(); psRefreshChecks();
  }
  psResetPresetSelection = showNoCountry;

  function selectCountry(code) {
    const c = COUNTRIES.find(x => x.code === code); if (!c) return;
    country = code;
    countryCurrent.querySelector('#countryCurrentLabel').textContent = c.name;
    const old = countryCurrent.querySelector('.country-flag'); if (old) old.remove();
    countryCurrent.prepend(flagImg(c.iso));
    countryNative.value = code;
    countryMenu.querySelectorAll('.country-option').forEach(o => o.classList.toggle('selected', o.dataset.value === code));
    countryMenu.hidden = true; countryCurrent.setAttribute('aria-expanded', 'false');
    setPickersLocked(false);
    if (!choices.some(b => b.classList.contains('selected')) && choices[0]) { choices[0].classList.add('selected'); category = CATEGORIES[0].key; }
    renderPresets();
  }

  // category buttons (Exam / Visa / ID Card)
  choices.forEach((btn, i) => {
    const cat = CATEGORIES[i]; if (!cat) return;
    btn.dataset.category = cat.key;
    const txt = Array.from(btn.childNodes).filter(n => n.nodeType === 3).pop();
    if (txt) txt.textContent = cat.label; else btn.appendChild(document.createTextNode(cat.label));
    btn.addEventListener('click', () => {
      choices.forEach(b => b.classList.toggle('selected', b === btn));
      category = cat.key;
      renderPresets();
    });
  });

  /* preset dropdown: #presetMenu (.country-option buttons) mirrored into the hidden #preset <select> */
  function closePresetMenu() { presetMenu.hidden = true; presetCurrent.setAttribute('aria-expanded', 'false'); }
  function syncPresetUI(p) {
    presetLabel.textContent = p.name + ' (' + p.size + ')';
    presetSelect.value = p.value;
    presetMenu.querySelectorAll('.country-option').forEach(o => o.classList.toggle('selected', o.dataset.value === p.value));
  }
  function renderPresets() {
    if (!country) { showNoCountry(); return; }
    presets = getPresetsFor(country, category);
    presetSelect.innerHTML = '';
    presetMenu.innerHTML = '';
    presets.forEach((p, i) => {
      const o = document.createElement('option');
      o.value = p.value; o.textContent = p.name + ' (' + p.size + ')';
      presetSelect.appendChild(o);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'country-option'; b.setAttribute('role', 'option'); b.dataset.value = p.value;
      const t = document.createElement('span'); t.className = 'po-text';
      const n = document.createElement('span'); n.className = 'po-name'; n.textContent = p.name;
      const z = document.createElement('span'); z.className = 'po-size'; z.textContent = '(' + p.size + ')';
      t.append(n, z); b.appendChild(t);
      presetMenu.appendChild(b);
    });
    if (presets.length) { presetSelect.selectedIndex = 0; syncPresetUI(presets[0]); applyPreset(presets[0]); }
    else presetLabel.textContent = 'No presets available';
  }
  presetCurrent.addEventListener('click', () => {
    if (presetCurrent.disabled) return;
    const opening = presetMenu.hidden;
    if (opening) closeAllMenus(presetMenu);
    presetMenu.hidden = !opening; presetCurrent.setAttribute('aria-expanded', String(opening));
    if (opening) { const sel = presetMenu.querySelector('.selected'); if (sel) sel.scrollIntoView({ block: 'nearest' }); }
  });
  presetMenu.addEventListener('click', e => {
    const opt = e.target.closest('.country-option'); if (!opt) return;
    const p = presets.find(x => x.value === opt.dataset.value); if (!p) return;
    closePresetMenu(); syncPresetUI(p); applyPreset(p);
  });
  document.addEventListener('click', e => { if (!presetPicker.contains(e.target)) closePresetMenu(); });
  presetSelect.addEventListener('change', () => {
    const p = presets.find(x => x.value === presetSelect.value);
    if (p) { syncPresetUI(p); applyPreset(p); }
  });

  function applyPreset(p) {
    psPreset = p;
    psOnPresetApplied(p);
  }

  showNoCountry();
})();

/* ---- edit modal: non-destructive rotate / flip / crop on originalPhotoSrc ---- */
(function () {
  const modal = document.getElementById('editModal'), stage = document.getElementById('editStage');
  const img = document.getElementById('editImg'), box = document.getElementById('editCropBox');
  const btnRotL = document.getElementById('editRotLeft'), btnRotR = document.getElementById('editRotRight');
  const btnFlipV = document.getElementById('editFlipV'), btnFlipH = document.getElementById('editFlipH');
  const btnUse = document.getElementById('editUseBtn'), btnClose = document.getElementById('editCloseBtn');
  if (!modal || !stage || !img || !box) return;

  /* rot is cumulative degrees; flips are applied in the VISIBLE frame after the rotation; crop is [0..1] of the transformed image */
  const psEditState = { rot: 0, flipH: false, flipV: false, crop: { x: 0, y: 0, w: 1, h: 1 } };
  let psEditDraft = null;          /* working copy while the modal is open: Close discards it, Use commits it */
  let editSrc = null;              /* the originalPhotoSrc the committed state belongs to */
  let baseImg = null, baseFor = null, renderSeq = 0, previewUrl = null, closeTimer = 0;
  const MIN_CROP = 36, PREVIEW_EDGE = 900;

  const cloneState = s => ({ rot: s.rot, flipH: s.flipH, flipV: s.flipV, crop: { x: s.crop.x, y: s.crop.y, w: s.crop.w, h: s.crop.h } });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const isOpen = () => modal.classList.contains('open');

  function loadBase() {
    const curOrig = StudioCore.getOriginalPhotoSrc();
    if (baseImg && baseFor === curOrig) return Promise.resolve(baseImg);
    return new Promise((resolve, reject) => {
      const i = new Image(), src = curOrig;
      i.onload = () => { baseImg = i; baseFor = src; resolve(i); };
      i.onerror = () => reject(new Error('edit image failed to load'));
      i.src = src;
    });
  }

  /* rotated + flipped copy of the photo; scale 1 = full resolution */
  function drawTransformed(src, st, scale) {
    const rot = ((st.rot % 360) + 360) % 360, swap = rot === 90 || rot === 270;
    const iw = src.naturalWidth, ih = src.naturalHeight;
    const w = Math.max(1, Math.round((swap ? ih : iw) * scale)), h = Math.max(1, Math.round((swap ? iw : ih) * scale));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.translate(w / 2, h / 2);
    x.scale((st.flipH ? -1 : 1) * scale, (st.flipV ? -1 : 1) * scale);
    x.rotate(rot * Math.PI / 180);
    x.drawImage(src, -iw / 2, -ih / 2, iw, ih);
    return c;
  }

  /* full-resolution result of an edit state (rotate + flip + crop) as a data URL; for the caller that applies "Use" */
  async function renderEdited(st, type) {
    const src = await loadBase(), full = drawTransformed(src, st, 1), cr = st.crop;
    const sx = Math.round(cr.x * full.width), sy = Math.round(cr.y * full.height);
    const sw = Math.max(1, Math.round(cr.w * full.width)), sh = Math.max(1, Math.round(cr.h * full.height));
    const out = document.createElement('canvas'); out.width = sw; out.height = sh;
    out.getContext('2d').drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
    return out.toDataURL(type || 'image/png', 0.95);
  }

  /* put #editCropBox exactly over the visible photo (draft.crop -> px) */
  function layoutCrop() {
    const W = img.clientWidth, H = img.clientHeight;
    if (!psEditDraft || !W || !H) return;
    const c = psEditDraft.crop, s = box.style;
    s.inset = 'auto';
    s.left = (img.offsetLeft + c.x * W) + 'px'; s.top = (img.offsetTop + c.y * H) + 'px';
    s.width = (c.w * W) + 'px'; s.height = (c.h * H) + 'px';
  }

  async function render() {
    if (!psEditDraft) return;
    const seq = ++renderSeq;
    let src;
    try { src = await loadBase(); } catch (_) { return; }
    if (seq !== renderSeq || !psEditDraft) return;
    const k = Math.min(1, PREVIEW_EDGE / Math.max(src.naturalWidth, src.naturalHeight));
    const canvas = drawTransformed(src, psEditDraft, k);
    /* preview only: JPEG encodes far faster than PNG, so it is used whenever the photo cannot have transparency */
    const mime = /^data:image\/jpe?g/i.test(StudioCore.getOriginalPhotoSrc() || '') ? 'image/jpeg' : 'image/png';
    canvas.toBlob(blob => {
      if (!blob || seq !== renderSeq || !psEditDraft) return;
      const url = URL.createObjectURL(blob);
      img.onload = () => { if (seq === renderSeq) layoutCrop(); };
      img.src = url;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = url;
    }, mime, 0.92);
  }

  /* the crop rectangle follows the photo when it is rotated / flipped (visible-frame operations) */
  function turnCrop(cw) {
    const c = psEditDraft.crop;
    psEditDraft.crop = cw ? { x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w } : { x: c.y, y: 1 - c.x - c.w, w: c.h, h: c.w };
  }
  function rotate(cw) {
    const d = psEditDraft; if (!d) return;
    /* once the picture is mirrored, a clockwise turn on screen is a counter-clockwise turn of the stored rotation */
    const mirrored = d.flipH !== d.flipV;
    d.rot += (cw ? 90 : -90) * (mirrored ? -1 : 1);
    turnCrop(cw); render(); layoutCrop();
  }
  function flip(horizontal) {
    const d = psEditDraft; if (!d) return;
    const c = d.crop;
    if (horizontal) { d.flipH = !d.flipH; c.x = 1 - c.x - c.w; } else { d.flipV = !d.flipV; c.y = 1 - c.y - c.h; }
    render(); layoutCrop();
  }
  btnRotL.addEventListener('click', () => rotate(false));
  btnRotR.addEventListener('click', () => rotate(true));
  btnFlipV.addEventListener('click', () => flip(false));
  btnFlipH.addEventListener('click', () => flip(true));

  /* crop box: 8 handles resize, the body drags (pointer events cover mouse, touch and pen) */
  let drag = null, dragRaf = 0;
  const cancelDragFrame = () => { cancelAnimationFrame(dragRaf); dragRaf = 0; };
  function applyDragCrop(l, t, r, b) {
    const s = box.style;
    s.left = (drag.imgLeft + l) + 'px'; s.top = (drag.imgTop + t) + 'px';
    s.width = (r - l) + 'px'; s.height = (b - t) + 'px';
  }
  box.addEventListener('pointerdown', e => {
    if (drag) return;   /* a second finger must not hijack the active drag */
    if (!psEditDraft || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const W = img.clientWidth, H = img.clientHeight; if (!W || !H) return;
    const c = psEditDraft.crop, h = e.target.closest('.edit-handle');
    /* layout is read once here, so pointermove never forces a reflow */
    drag = { mode: h ? h.dataset.handle : 'move', id: e.pointerId, x0: e.clientX, y0: e.clientY, W, H,
      imgLeft: img.offsetLeft, imgTop: img.offsetTop,
      l: c.x * W, t: c.y * H, r: (c.x + c.w) * W, b: (c.y + c.h) * H };
    try { box.setPointerCapture(e.pointerId); } catch (_) { /* no capture: window-level moves still arrive */ }
    e.preventDefault();
  });
  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag, dx = e.clientX - d.x0, dy = e.clientY - d.y0, mode = d.mode;
    const minW = Math.min(MIN_CROP, d.W), minH = Math.min(MIN_CROP, d.H);
    let l = d.l, t = d.t, r = d.r, b = d.b;
    if (mode === 'move') {
      const w = d.r - d.l, h = d.b - d.t;
      l = clamp(d.l + dx, 0, d.W - w); t = clamp(d.t + dy, 0, d.H - h); r = l + w; b = t + h;
    } else {
      if (mode.includes('w')) l = clamp(d.l + dx, 0, d.r - minW);
      if (mode.includes('e')) r = clamp(d.r + dx, d.l + minW, d.W);
      if (mode.includes('n')) t = clamp(d.t + dy, 0, d.b - minH);
      if (mode.includes('s')) b = clamp(d.b + dy, d.t + minH, d.H);
    }
    psEditDraft.crop = { x: l / d.W, y: t / d.H, w: (r - l) / d.W, h: (b - t) / d.H };
    d.rect = [l, t, r, b];
    if (!dragRaf) dragRaf = requestAnimationFrame(() => { dragRaf = 0; if (drag && drag.rect) applyDragCrop(...drag.rect); });
  });
  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    try { box.releasePointerCapture(e.pointerId); } catch (_) { /* already released */ }
    cancelDragFrame();
    if (drag.rect && psEditDraft) applyDragCrop(...drag.rect);   /* final position, no stale frame */
    drag = null;
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  window.addEventListener('resize', () => { if (isOpen()) layoutCrop(); });

  /* open / close / use */
  function open() {
    const curOrig = StudioCore.getOriginalPhotoSrc();
    if (!curOrig) return false;
    if (editSrc !== curOrig) {            /* a different photo: start from a clean edit state */
      psEditState.rot = 0; psEditState.flipH = false; psEditState.flipV = false; psEditState.crop = { x: 0, y: 0, w: 1, h: 1 };
      editSrc = curOrig;
    }
    clearTimeout(closeTimer);
    psEditDraft = cloneState(psEditState);
    stage.style.minWidth = stage.style.minHeight = '0';   /* stage hugs the photo, so the crop overlay matches its exact bounds */
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add('open'));
    render();
    return true;
  }
  function close() {
    cancelDragFrame();
    drag = null;
    modal.classList.remove('open');
    psEditDraft = null; renderSeq++;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (isOpen()) return;
      modal.hidden = true;
      img.removeAttribute('src');
      if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
    }, 280);
  }
  const sameState = (a, b) => a.rot === b.rot && a.flipH === b.flipH && a.flipV === b.flipV &&
    a.crop.x === b.crop.x && a.crop.y === b.crop.y && a.crop.w === b.crop.w && a.crop.h === b.crop.h;
  const isIdentity = s => ((s.rot % 360) + 360) % 360 === 0 && !s.flipH && !s.flipV &&
    s.crop.x < 1e-6 && s.crop.y < 1e-6 && s.crop.w > 1 - 1e-6 && s.crop.h > 1 - 1e-6;
  async function use() {
    if (!psEditDraft) return;
    const d = psEditDraft, changed = !sameState(d, psEditState);
    psEditState.rot = d.rot; psEditState.flipH = d.flipH; psEditState.flipV = d.flipV;     /* psEditState = psEditDraft */
    psEditState.crop = { x: d.crop.x, y: d.crop.y, w: d.crop.w, h: d.crop.h };
    close();
    if (!changed) return;          /* nothing was touched: the photo on the page stays exactly as it is */
    const identity = isIdentity(psEditState);
    let url;
    try {
      const curOrig = StudioCore.getOriginalPhotoSrc();
      url = identity ? curOrig
        : await renderEdited(psEditState, /^data:image\/jpe?g/i.test(curOrig || '') ? 'image/jpeg' : 'image/png');
    } catch (_) {
      if (typeof showPopup === 'function') showPopup('Could not apply the edit. Please try again.');
      return;
    }
    if (typeof psApplyEditedPhoto === 'function') psApplyEditedPhoto(url, identity);
    document.dispatchEvent(new CustomEvent('psedit:applied', { detail: cloneState(psEditState) }));
  }
  btnUse.addEventListener('click', use);
  btnClose.addEventListener('click', close);
  let pressedBackdrop = false;
  modal.addEventListener('pointerdown', e => { pressedBackdrop = e.target === modal; });
  modal.addEventListener('click', e => { if (e.target === modal && pressedBackdrop) close(); pressedBackdrop = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) { close(); const b = document.getElementById('editPhotoBtn'); if (b) b.focus(); } });

  const editPhotoBtn = document.getElementById('editPhotoBtn');
  if (editPhotoBtn) editPhotoBtn.addEventListener('click', open);

  function resetEditState() {
    psEditState.rot = 0; psEditState.flipH = false; psEditState.flipV = false;
    psEditState.crop = { x: 0, y: 0, w: 1, h: 1 };
    editSrc = null;
  }
  psResetEditState = resetEditState;
  window.psEditState = psEditState;
  window.psOpenEditModal = open;
})();
})();

/* ---- startup notice: blocks the page until one of its two buttons is chosen ---- */
(function () {
  const modal = document.getElementById('noticeModal');
  const app = document.getElementById('app');
  const go = document.getElementById('noticeContinueBtn');
  const leave = document.getElementById('noticeLeaveBtn');
  if (!modal || !app || !go || !leave) return;

  app.inert = true;

  // Capture phase on window, so page-level shortcuts, paste and drop handlers never run.
  function block(e) {
    if (e.type === 'keydown') {
      if (e.key === 'Tab') {
        e.preventDefault();
        (document.activeElement === go ? leave : go).focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
      }
    } else {
      e.preventDefault();
    }
    e.stopImmediatePropagation();
  }
  const blocked = ['keydown', 'paste', 'dragenter', 'dragover', 'drop'];
  blocked.forEach(type => window.addEventListener(type, block, true));

  go.addEventListener('click', () => {
    blocked.forEach(type => window.removeEventListener(type, block, true));
    modal.hidden = true;
    app.inert = false;
    const upload = document.getElementById('uploadButton');
    if (upload) upload.focus({ preventScroll: true });
    window.dispatchEvent(new CustomEvent('ps:noticeaccepted'));
  });
  leave.addEventListener('click', () => { window.location.href = 'about:blank'; });

  go.focus({ preventScroll: true });
})();
