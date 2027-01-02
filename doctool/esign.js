/* ================================================================
   FileGarage · PDF Signature Audit Studio (esign.js)
   100% client-side PKCS#7 / CMS PDF signature verifier,
   shell/navbar/submenu behavior matching Photo Studio & Signature,
   and interactive beaver PDF verification animation.
   ================================================================ */

(function () {
  'use strict';

  const $ = id => document.getElementById(id);

  /* ================================================================
     1. SHELL BEHAVIOUR (theme, "More tools" + Doc Toolkit submenu, drawer, popup)
     ================================================================ */
  const themeToggle = $('themeToggle');
  if (themeToggle) {
    themeToggle.setAttribute('aria-checked', String(document.body.classList.contains('dark')));
    themeToggle.addEventListener('click', e => {
      const dark = document.body.classList.toggle('dark');
      e.currentTarget.setAttribute('aria-checked', String(dark));
      try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (_) { /* storage unavailable */ }
    });
  }

  const tlMenu = document.querySelector('.tl-menu');
  const tlMore = tlMenu ? tlMenu.querySelector('.tl-more') : null;
  const tlSubs = tlMenu ? Array.from(tlMenu.querySelectorAll('.sub')) : [];

  let tlPinned = false;

  const isDrawerMode = () => !!(tlMenu && tlMenu.closest('#navDrawer'));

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
    if (isDrawerMode()) {
      s.classList.remove('flip');
      return;
    }
    const pop = s.children[1];
    s.classList.remove('flip');
    if (pop && pop.getBoundingClientRect().right > window.innerWidth - 8) {
      s.classList.add('flip');
    }
  };

  const clearSubs = () => tlSubs.forEach(s => setSub(s, false));

  const setTlOpen = open => {
    if (!tlMenu || !tlMore) return;
    tlMenu.classList.toggle('open', open);
    tlMore.setAttribute('aria-expanded', String(open));
    if (!open) clearSubs();
  };

  const unpinTl = () => {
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
    tlMenu.querySelector('.tl-pop').addEventListener('click', e => {
      if (e.target.closest('.sub-btn')) return;
      if (!e.target.closest('a, button')) return;
      unpinTl();
    });
    document.addEventListener('click', e => {
      if (!tlMenu.contains(e.target) && !isDrawerMode()) unpinTl();
    });
  }

  tlSubs.forEach(s => {
    const trigger = s.firstElementChild;
    const hover = (e, open) => {
      if (e.pointerType !== 'mouse' || isDrawerMode()) return;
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

  /* Popup modal (same pattern as Photo Studio & Signature Clean-up) */
  const camPopup = $('camPopup');
  const camPopupText = $('camPopupText');
  const camPopupOk = $('camPopupOk');
  let popupOpener = null;

  function showPopup(msg) {
    if (!camPopup || !camPopupText) return;
    camPopupText.textContent = msg;
    if (!camPopup.classList.contains('on')) popupOpener = document.activeElement;
    camPopup.classList.add('on');
    if (camPopupOk) camPopupOk.focus();
  }
  function closePopup() {
    if (!camPopup) return;
    camPopup.classList.remove('on');
    if (popupOpener && popupOpener.isConnected) popupOpener.focus();
    popupOpener = null;
  }
  if (camPopupOk) camPopupOk.addEventListener('click', closePopup);
  if (camPopup) camPopup.addEventListener('click', e => { if (e.target === camPopup) closePopup(); });

  /* Escape key handling */
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (camPopup && camPopup.classList.contains('on')) {
      closePopup();
      return;
    }
    const openSub = tlSubs.filter(s => s.classList.contains('open')).pop();
    if (openSub) {
      setSub(openSub, false);
      if (openSub.firstElementChild) openSub.firstElementChild.focus();
      return;
    }
    if (tlMenu && tlMenu.classList.contains('open')) {
      unpinTl();
      if (tlMore) tlMore.focus();
      return;
    }
    if (navDrawer && navDrawer.classList.contains('open')) {
      setDrawer(false);
      if (navBtn) navBtn.focus();
    }
  });

  /* <= 1153px mobile drawer & premium card relocation (exact match to Photo Studio) */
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
    if (!open) unpinTl();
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

  /* ================================================================
     2. ROLLING COOKIE CONSENT BANNER (exact match to Photo Studio & Signature)
     ================================================================ */
  (function initTreat() {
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
    let startX = -SIZE - 24, endX = 0, bLeft = 0, bW = 0, lead = 0, state = 'idle', raf = 0, roll = null;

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
    function run(from, to, ms, ease, done) {
      cancelAnimationFrame(raf);
      const ends = roll = { from, to };
      let t0 = null;
      function frame(now) {
        if (t0 === null) t0 = now;
        const u = Math.min(1, (now - t0) / ms);
        place(ends.from + (ends.to - ends.from) * ease(u));
        if (u < 1) raf = requestAnimationFrame(frame);
        else if (done) done();
      }
      raf = requestAnimationFrame(frame);
    }
    function show() {
      if (state !== 'idle') return;
      measure();
      if (!bW || !window.innerWidth) { setTimeout(show, 300); return; }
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
    window.replayTreat = replay;
    const ready = () => (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(show, 700));
    const go = () => window.fgNoticeAccepted ? ready() : window.addEventListener('fg:noticeaccepted', ready, { once: true });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
    else go();
    window.addEventListener('pageshow', e => { if (e.persisted) replay(); });
  })();

  /* ================================================================
     3. BEAVER MASCOT: HOLDS PDF & VERIFIES SIGNATURE
     States via window 'esignstate' event:
       - idle: loops yellow ? -> scramble (squinting) -> lock-in left-to-right "Verifying…" -> back to ?
       - auditing: ? (brief) -> scramble (squinting) -> lock-in left-to-right "Verifying…" (holds until verdict arrives)
       - verified: green ✓, beaver smiles and wags his tail
       - failed: red ✕, beaver frowns and shakes his head
     ================================================================ */
  const Beaver = (function initBeaver() {
    const svg = $('beaver');
    if (!svg) return null;
    const q = s => svg.querySelector(s);
    const el = {
      face: q('#face'), ears: q('#ears'), tail: q('#tail'), footL: q('#footL'), footR: q('#footR'),
      armL: q('#armL'), armR: q('#armR'), doc: q('#pdfDoc'), pawL: q('#pawL'), pawR: q('#pawR'),
      browL: q('#browLg'), browR: q('#browRg'), pupL: q('#pupL'), pupR: q('#pupR'),
      lidL: q('#lidL'), lidR: q('#lidR'), lashL: q('#lashL'), lashR: q('#lashR'),
      mouth: q('#mouth'), chin: q('#chin'),
      sigBoxBg: q('#sigBoxBg'), sigBoxLine: q('#sigBoxLine'),
      sigQuestion: q('#sigQuestion'), sigCheck: q('#sigCheck'), sigCross: q('#sigCross'),
      sigChars: q('#sigChars'), charNodes: Array.from(svg.querySelectorAll('#sigChars text')),
      sigLabelWrap: q('#sigLabelWrap'), sigLabelBg: q('#sigLabelBg'), sigLabelText: q('#sigLabelText')
    };

    const SCRAMBLE_POOL = '*#*#*#79A4FXK!@%25B8E$*';
    const DEFAULT_TARGET = '7A4C9E2B';
    let targetCode = DEFAULT_TARGET;
    let mood = 'idle'; // 'idle' | 'auditing' | 'verified' | 'failed'
    let start = performance.now();
    let last = null;
    let blend = null;
    let visible = true;
    let lastScrambleBucket = -1;
    let currentScramble = Array.from({ length: 8 }, () => '*');
    const reducedMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    const clamp01 = v => Math.max(0, Math.min(1, v));
    const lerp = (a, b, k) => a + (b - a) * k;
    const EASE = {
      io: u => (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
      back: u => { const c1 = 1.35, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); },
      lin: u => u
    };
    const win = (t, a, b) => {
      const u = (t - a) / (b - a);
      return u <= 0 || u >= 1 ? 0 : Math.sqrt(Math.sin(Math.PI * u));
    };
    function track(keys) {
      return t => {
        if (t <= keys[0][0]) return keys[0][1];
        for (let i = 1; i < keys.length; i++) {
          if (t <= keys[i][0]) {
            const [t0, v0] = keys[i - 1], [t1, v1, e] = keys[i];
            return v0 + (v1 - v0) * EASE[e || 'lin']((t - t0) / (t1 - t0));
          }
        }
        return keys[keys.length - 1][1];
      };
    }

    const SH_L = [78, 305], SH_R = [388, 305];
    const wp = P => {
      const a = P.cr * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      return (lx, ly) => [P.cx + (lx * c - ly * s) * P.cs, P.cy + (lx * s + ly * c) * P.cs];
    };
    function armPath(sx, sy, px, py, Lbase, side, hs) {
      const dx = px - sx, dy = py - sy, d = Math.hypot(dx, dy) || 1;
      const L = Math.max(Lbase, d * .56);
      const h = Math.sqrt(Math.max(0, L * L - d * d / 4)) * hs;
      const mx = (sx + px) / 2, my = (sy + py) / 2;
      const ex = mx + side * h * .55, ey = my + h * .83;
      return `M${sx},${sy} Q${(2 * ex - mx).toFixed(1)},${(2 * ey - my).toFixed(1)} ${px.toFixed(1)},${py.toFixed(1)}`;
    }
    function setEye(lid, lash, cx, cy, r, c) {
      const sag = r * .42;
      const edge = cy - r + (2 * r + r * .15) * clamp01(c);
      const x0 = cx - r - 4, x1 = cx + r + 4;
      lid.setAttribute('d', c <= .001 ? '' :
        `M${x0},${cy - r - 6} L${x1},${cy - r - 6} L${x1},${edge} Q${cx},${edge + 2 * sag} ${x0},${edge} Z`);
      lash.setAttribute('d', `M${cx - r * .97},${edge} Q${cx},${edge + 2 * sag} ${cx + r * .97},${edge}`);
      lash.setAttribute('opacity', clamp01((c - .55) / .35).toFixed(3));
    }

    const MOUTH_SMILE = [146, 222, 150, 246, 178, 254, 210, 248, 242, 254, 272, 246, 276, 222];
    const MOUTH_FROWN = [150, 256, 160, 238, 186, 234, 210, 234, 234, 234, 260, 238, 270, 256];
    const CHIN_SMILE = [165, 292, 190, 306, 232, 306, 256, 288];
    const CHIN_FROWN = [165, 304, 190, 294, 232, 294, 256, 302];
    const mix = (a, b, m) => a.map((v, i) => (v + (b[i] - v) * m).toFixed(1));
    const mouthD = m => { const p = mix(MOUTH_SMILE, MOUTH_FROWN, m); return `M${p[0]},${p[1]} C${p[2]},${p[3]} ${p[4]},${p[5]} ${p[6]},${p[7]} C${p[8]},${p[9]} ${p[10]},${p[11]} ${p[12]},${p[13]}`; };
    const chinD = m => { const p = mix(CHIN_SMILE, CHIN_FROWN, m); return `M${p[0]},${p[1]} C${p[2]},${p[3]} ${p[4]},${p[5]} ${p[6]},${p[7]}`; };

    const KEYS = ['cx', 'cy', 'cs', 'cr', 'lx', 'ly', 'rx', 'ry', 'hRot', 'hTx', 'hTy',
      'bLy', 'bLa', 'bRy', 'bRa', 'pupX', 'pupY', 'lid', 'mouth', 'tail', 'blink'];
    const base = () => { const o = {}; KEYS.forEach(k => { o[k] = 0; }); return o; };
    const blinkAt = (t, list) => list.reduce((m, b) => { const d = Math.abs(t - b); return Math.max(m, d < .09 ? 1 - d / .09 : 0); }, 0);

    // Deterministic scramble update (~14 fps) so testing with ?t= is repeatable too
    function refreshScramble(tSec) {
      const bucket = Math.floor(tSec * 14);
      if (bucket === lastScrambleBucket) return;
      lastScrambleBucket = bucket;
      for (let i = 0; i < 8; i++) {
        const seed = Math.abs(Math.sin((bucket + 1) * 12.9898 + (i + 1) * 78.233) * 43758.5453);
        const idx = Math.floor((seed - Math.floor(seed)) * SCRAMBLE_POOL.length);
        currentScramble[i] = SCRAMBLE_POOL.charAt(idx);
      }
    }

    function setBoxVisual(stage, opts) {
      // stage: 'question' | 'scramble' | 'verifying' | 'verified' | 'failed'
      const o = opts || {};
      const showQ = stage === 'question';
      const showChars = stage === 'scramble' || stage === 'verifying';
      const showLabel = stage === 'verifying' || stage === 'verified' || stage === 'failed';
      const showCheck = stage === 'verified';
      const showCross = stage === 'failed';

      if (stage === 'verified') {
        el.sigBoxBg.setAttribute('fill', '#dcfce7');
        el.sigBoxBg.setAttribute('stroke', '#16a34a');
        el.sigLabelBg.setAttribute('fill', '#bbf7d0');
        el.sigLabelText.setAttribute('fill', '#14532d');
        el.sigLabelText.textContent = 'Verified';
      } else if (stage === 'failed') {
        el.sigBoxBg.setAttribute('fill', '#fee2e2');
        el.sigBoxBg.setAttribute('stroke', '#dc2626');
        el.sigLabelBg.setAttribute('fill', '#fecaca');
        el.sigLabelText.setAttribute('fill', '#7f1d1d');
        el.sigLabelText.textContent = 'Failed';
      } else if (stage === 'verifying') {
        el.sigBoxBg.setAttribute('fill', '#fffbeb');
        el.sigBoxBg.setAttribute('stroke', '#d97706');
        el.sigLabelBg.setAttribute('fill', '#fef08a');
        el.sigLabelText.setAttribute('fill', '#713f12');
        el.sigLabelText.textContent = 'Verifying\u2026';
      } else if (stage === 'scramble') {
        el.sigBoxBg.setAttribute('fill', '#fef9e7');
        el.sigBoxBg.setAttribute('stroke', '#eab308');
      } else {
        el.sigBoxBg.setAttribute('fill', '#fff9e2');
        el.sigBoxBg.setAttribute('stroke', '#eab308');
      }

      el.sigQuestion.setAttribute('opacity', showQ ? (o.glyphOpacity ?? 1).toFixed(3) : '0');
      el.sigBoxLine.setAttribute('opacity', showChars ? '1' : '0');
      el.sigChars.setAttribute('opacity', showChars ? '1' : '0');
      el.sigLabelWrap.setAttribute('opacity', showLabel ? (o.labelOpacity ?? 1).toFixed(3) : '0');

      const sc = o.badgeScale ?? 1;
      el.sigCheck.setAttribute('opacity', showCheck ? (o.glyphOpacity ?? 1).toFixed(3) : '0');
      el.sigCheck.setAttribute('transform', `translate(0 46) scale(${sc.toFixed(3)})`);
      el.sigCross.setAttribute('opacity', showCross ? (o.glyphOpacity ?? 1).toFixed(3) : '0');
      el.sigCross.setAttribute('transform', `translate(0 46) scale(${sc.toFixed(3)})`);

      if (showChars) {
        const locked = Math.max(0, Math.min(8, o.lockedCount || 0));
        refreshScramble(o.tSec || 0);
        for (let i = 0; i < 8; i++) {
          const node = el.charNodes[i];
          if (!node) continue;
          if (i < locked) {
            node.textContent = (targetCode[i] || DEFAULT_TARGET[i]).toUpperCase();
            node.setAttribute('fill', '#1f2937');
          } else {
            node.textContent = currentScramble[i];
            node.setAttribute('fill', '#b45309');
          }
        }
      }
    }

    // ---- Idle loop (5.6s): ? -> scramble (squint) -> lock-in left-to-right "Verifying…" -> back to ? ----
    const IDLE_T = 5.6;
    const iHold = track([[0, 0], [1.2, 0], [1.55, 1, 'io'], [4.95, 1], [5.35, 0, 'io'], [IDLE_T, 0]]);
    const iSquint = track([[0, 0], [1.2, 0], [1.6, 1, 'io'], [4.7, 1], [5.15, 0, 'io'], [IDLE_T, 0]]);
    const iScanX = track([[0, 0], [2.8, 0], [4.6, 1, 'io'], [5.0, 0, 'io'], [IDLE_T, 0]]);

    function idleParams(t) {
      const P = base();
      const raise = iHold(t);
      const sq = iSquint(t);
      P.cx = 232;
      P.cy = lerp(420, 392, raise);
      P.cs = lerp(0.95, 1.04, raise);
      P.cr = lerp(1.5, -1, raise);
      const w = wp(P);
      const L = w(-74, 8), R = w(74, 8);
      P.lx = L[0]; P.ly = L[1];
      P.rx = R[0]; P.ry = R[1];
      P.hRot = lerp(0, 2.5, raise);
      P.hTy = lerp(0, 6, sq);
      P.bLy = lerp(-2, 4, sq);
      P.bRy = lerp(-2, 4, sq);
      P.bLa = 8 * sq;
      P.bRa = -8 * sq;
      P.pupX = lerp(-4, 5, iScanX(t)) * raise + Math.sin(t * 2.1) * 1.2 * (1 - raise);
      P.pupY = lerp(3, 8.5, raise);
      P.lid = 0.45 * sq; // unmistakable squint while reading scrambled signature
      P.mouth = lerp(-0.1, 0.25, sq);
      P.tail = Math.sin(t * 2.2) * 3;
      P.blink = blinkAt(t, [0.65, 5.45]);

      let boxStage = 'question', lockedCount = 0, glyphOpacity = 1, labelOpacity = 1;
      if (t < 1.2) {
        boxStage = 'question';
        glyphOpacity = t > 1.0 ? 1 - (t - 1.0) / 0.2 : 1;
      } else if (t < 2.8) {
        boxStage = 'scramble';
      } else if (t < 4.9) {
        boxStage = 'verifying';
        lockedCount = Math.min(8, Math.floor(((t - 2.8) / 1.65) * 8) + (t > 2.85 ? 1 : 0));
        labelOpacity = clamp01((t - 2.8) / 0.2);
      } else if (t < 5.2) {
        boxStage = 'verifying';
        lockedCount = 8;
        labelOpacity = 1 - (t - 4.9) / 0.3;
      } else {
        boxStage = 'question';
        glyphOpacity = clamp01((t - 5.2) / 0.25);
      }
      return { P, box: { stage: boxStage, lockedCount, glyphOpacity, labelOpacity, tSec: t } };
    }

    // ---- Auditing sequence (file uploaded): brief ? -> scramble -> left-to-right lock-in "Verifying…" ----
    function auditingParams(s) {
      const P = base();
      const raise = clamp01(s / 0.35);
      const sq = clamp01((s - 0.25) / 0.35);
      P.cx = 232;
      P.cy = lerp(420, 390, EASE.io(raise));
      P.cs = lerp(0.95, 1.05, EASE.io(raise));
      P.cr = lerp(1.5, -0.5, EASE.io(raise));
      const w = wp(P);
      const L = w(-74, 8), R = w(74, 8);
      P.lx = L[0]; P.ly = L[1];
      P.rx = R[0]; P.ry = R[1];
      P.hRot = 2.5 * sq;
      P.hTy = 6.5 * sq;
      P.bLy = 4.5 * sq; P.bRy = 4.5 * sq;
      P.bLa = 9 * sq; P.bRa = -9 * sq;
      const scanU = clamp01((s - 1.05) / 1.35);
      P.pupX = lerp(-4.5, 5.5, scanU);
      P.pupY = lerp(3, 9, raise);
      P.lid = 0.46 * sq;
      P.mouth = 0.22 * sq;
      P.tail = Math.sin(s * 6) * 2.5;
      P.blink = 0;

      let boxStage = 'question', lockedCount = 0;
      if (s < 0.25) {
        boxStage = 'question';
      } else if (s < 1.05) {
        boxStage = 'scramble';
      } else {
        boxStage = 'verifying';
        // Lock chars 0..6 progressively; lock 8th char right as verification completes at ~2.4s
        lockedCount = Math.min(8, Math.floor(((s - 1.05) / 1.35) * 8) + 1);
      }
      return { P, box: { stage: boxStage, lockedCount, glyphOpacity: 1, labelOpacity: 1, tSec: s } };
    }

    // ---- Verified mood: green ✓, beaver smiles and wags his tail ----
    function verifiedParams(s) {
      const P = base();
      const settle = clamp01(s / 0.55);
      const pop = EASE.back(clamp01(s / 0.45));
      P.cx = 232;
      P.cy = lerp(396, 412, EASE.io(settle)) + (s > 1.2 ? Math.sin(s * 2.0) * 1.6 : 0);
      P.cs = lerp(1.04, 0.99, EASE.io(settle));
      P.cr = lerp(-1, 0, EASE.io(settle)) + (s > 1.2 ? Math.sin(s * 1.4) * 1.2 : 0);
      const w = wp(P);
      const L = w(-74, 8), R = w(74, 8);
      P.lx = L[0]; P.ly = L[1];
      P.rx = R[0]; P.ry = R[1];
      const nod = s < 0.95 ? Math.sin(s * Math.PI * 2 / 0.475) * 7.5 * (1 - s / 0.95) : 0;
      P.hTy = nod;
      P.hRot = s > 0.95 ? Math.sin(s * 1.5) * 2.2 : 0;
      P.bLy = -10 * EASE.io(clamp01(s / 0.3));
      P.bRy = -10 * EASE.io(clamp01(s / 0.3));
      P.pupX = s > 1.2 ? Math.sin(s * 1.1) * 2.5 : 0;
      P.pupY = 1.5;
      P.lid = 0.28 * win(s, 0.05, 1.0); // joyful squint during smile/nod
      P.mouth = -0.55; // big happy smile
      // Enthusiastic tail wag right away, then gentle happy wag loop
      const wagAmp = s < 2.8 ? lerp(18, 12, s / 2.8) : 11;
      P.tail = Math.sin(s * 15) * wagAmp;
      const bp = (((s - 1.5) % 3.4) + 3.4) % 3.4;
      P.blink = s > 1.2 && bp < 0.18 ? 1 - Math.abs(bp - 0.09) / 0.09 : 0;
      return {
        P,
        box: { stage: 'verified', glyphOpacity: clamp01(s / 0.18), labelOpacity: clamp01(s / 0.25), badgeScale: pop, tSec: s }
      };
    }

    // ---- Failed mood: red ✕, beaver frowns and shakes his head ----
    function failedParams(s) {
      const P = base();
      const pop = EASE.back(clamp01(s / 0.4));
      const shakeEnv = clamp01(s / 0.08) * (1 - clamp01((s - 1.5) / 0.6));
      // Periodic softer head shake every 4.5s so the state keeps reading clearly
      const repCycle = s > 2.6 ? ((s - 2.6) % 4.5) : -1;
      const repEnv = repCycle >= 0 && repCycle < 0.9 ? Math.sin(repCycle / 0.9 * Math.PI) * 0.45 : 0;
      const shake = Math.sin(s * 21) * 11 * shakeEnv + Math.sin(repCycle * 18) * 6 * repEnv;

      P.cx = 232;
      P.cy = lerp(398, 422, EASE.io(clamp01(s / 0.55)));
      P.cs = lerp(1.03, 0.96, EASE.io(clamp01(s / 0.55)));
      P.cr = lerp(0, 3.5, EASE.io(clamp01(s / 0.55)));
      const w = wp(P);
      const L = w(-74, 8), R = w(74, 8);
      P.lx = L[0]; P.ly = L[1];
      P.rx = R[0]; P.ry = R[1];
      P.hRot = shake;
      P.hTx = shake * 0.42;
      P.hTy = lerp(0, 7, EASE.io(clamp01(s / 0.45)));
      P.bLy = 6; P.bRy = 6;
      P.bLa = 16; P.bRa = -16;
      P.pupX = -shake * 0.18;
      P.pupY = 5.5;
      P.lid = 0.16;
      P.mouth = 1.0; // full frown
      P.tail = -4 + Math.sin(s * 1.4) * 1.2; // droopy still tail
      const bp = (((s - 2.0) % 3.8) + 3.8) % 3.8;
      P.blink = s > 1.8 && bp < 0.18 ? 1 - Math.abs(bp - 0.09) / 0.09 : 0;
      return {
        P,
        box: { stage: 'failed', glyphOpacity: clamp01(s / 0.18), labelOpacity: clamp01(s / 0.25), badgeScale: pop, tSec: s }
      };
    }

    function apply(frame) {
      const P = frame.P;
      const ht = `translate(${P.hTx.toFixed(2)} ${P.hTy.toFixed(2)}) rotate(${P.hRot.toFixed(2)} 232 260)`;
      el.face.setAttribute('transform', ht);
      el.ears.setAttribute('transform', ht);
      el.doc.setAttribute('transform', `translate(${P.cx.toFixed(2)} ${P.cy.toFixed(2)}) rotate(${P.cr.toFixed(2)}) scale(${P.cs.toFixed(3)})`);
      el.armL.setAttribute('d', armPath(SH_L[0], SH_L[1], P.lx, P.ly, 115, -1, 0.6));
      el.armR.setAttribute('d', armPath(SH_R[0], SH_R[1], P.rx, P.ry, 110, 1, 0.6));
      el.pawL.setAttribute('transform', `translate(${P.lx.toFixed(2)} ${P.ly.toFixed(2)})`);
      el.pawR.setAttribute('transform', `translate(${P.rx.toFixed(2)} ${P.ry.toFixed(2)})`);
      el.browL.setAttribute('transform', `translate(0 ${P.bLy.toFixed(2)}) rotate(${P.bLa.toFixed(2)} 133 78)`);
      el.browR.setAttribute('transform', `translate(0 ${P.bRy.toFixed(2)}) rotate(${P.bRa.toFixed(2)} 279 77)`);
      const c = Math.max(P.lid, P.blink);
      setEye(el.lidR, el.lashR, 268, 126, 27, c);
      setEye(el.lidL, el.lashL, 146, 126, 36, Math.max(P.lid * 0.92, P.blink));
      el.pupL.setAttribute('transform', `translate(${P.pupX.toFixed(2)} ${P.pupY.toFixed(2)})`);
      el.pupR.setAttribute('transform', `translate(${(P.pupX * 0.7).toFixed(2)} ${(P.pupY * 0.7).toFixed(2)})`);
      el.mouth.setAttribute('d', mouthD(P.mouth));
      el.chin.setAttribute('d', chinD(P.mouth));
      el.tail.setAttribute('transform', `rotate(${P.tail.toFixed(2)} 386 320)`);
      setBoxVisual(frame.box.stage, frame.box);
    }

    function sampleMood(m, s) {
      if (m === 'auditing') return auditingParams(s);
      if (m === 'verified') return verifiedParams(s);
      if (m === 'failed') return failedParams(s);
      return idleParams(s % IDLE_T);
    }

    function setMood(m, code) {
      if (code && /^[0-9a-fA-F]{8,}$/.test(code)) {
        targetCode = code.slice(0, 8).toUpperCase();
      } else if (m === 'idle') {
        targetCode = DEFAULT_TARGET;
      }
      if (m === 'idle') {
        // Returning to start when a file is removed should snap cleanly back to yellow ?
        mood = 'idle';
        blend = null;
        start = performance.now();
        lastScrambleBucket = -1;
        apply(idleParams(0));
        return;
      }
      blend = last ? { from: Object.assign({}, last), t0: performance.now() } : null;
      mood = m;
      start = performance.now();
      if (reducedMotion) {
        apply(sampleMood(m, m === 'verified' ? 1.5 : m === 'failed' ? 0.5 : 1.5));
      }
    }

    window.addEventListener('esignstate', e => {
      const d = (e && e.detail) || {};
      setMood(d.state || 'idle', d.code);
    });

    function compute(now) {
      const elapsed = Math.max(0, (now - start) / 1000);
      const frame = sampleMood(mood, elapsed);
      if (blend) {
        const k = EASE.io(Math.min(1, (now - blend.t0) / 260));
        KEYS.forEach(key => { frame.P[key] = lerp(blend.from[key], frame.P[key], k); });
        if (k >= 1) blend = null;
      }
      last = frame.P;
      return frame;
    }

    const params = new URLSearchParams(location.search);
    window.__beaver = {
      setState: (m, code) => setMood(m, code),
      renderAt: (m, tSec) => {
        mood = m;
        const fr = sampleMood(m, tSec);
        apply(fr);
        return fr.box;
      }
    };

    if (params.has('state')) {
      const m = params.get('state');
      const tVal = params.has('t') ? parseFloat(params.get('t')) : (m === 'idle' ? 0 : 1.5);
      apply(sampleMood(m, isNaN(tVal) ? 0 : tVal));
      return window.__beaver;
    }
    if (reducedMotion) {
      apply(idleParams(0));
      return window.__beaver;
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(svg);
    }
    let rafId = 0;
    function tick(now) {
      if (visible && !document.hidden) apply(compute(now));
      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !rafId) rafId = requestAnimationFrame(tick);
    });
    return window.__beaver;
  })();

  /* ================================================================
     4. PURE-JS SHA-256 FALLBACK (used only if crypto.subtle unavailable)
     ================================================================ */
  function sha256Fallback(bytes) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    let H0 = 0x6a09e667, H1 = 0xbb67ae85, H2 = 0x3c6ef372, H3 = 0xa54ff53a,
        H4 = 0x510e527f, H5 = 0x9b05688c, H6 = 0x1f83d9ab, H7 = 0x5be0cd19;
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    const len = bytes.length;
    const bitLenHi = Math.floor((len * 8) / 0x100000000);
    const bitLenLo = (len * 8) >>> 0;
    const padLen = Math.ceil((len + 9) / 64) * 64;
    const buf = new Uint8Array(padLen);
    buf.set(bytes);
    buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, bitLenHi, false);
    dv.setUint32(padLen - 4, bitLenLo, false);
    const W = new Uint32Array(64);
    for (let i = 0; i < padLen; i += 64) {
      for (let t = 0; t < 16; t++) W[t] = dv.getUint32(i + t * 4, false);
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(7, W[t - 15]) ^ rotr(18, W[t - 15]) ^ (W[t - 15] >>> 3);
        const s1 = rotr(17, W[t - 2]) ^ rotr(19, W[t - 2]) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
      }
      let a = H0, b = H1, c = H2, d = H3, e = H4, f = H5, g = H6, h = H7;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H0 = (H0 + a) >>> 0; H1 = (H1 + b) >>> 0; H2 = (H2 + c) >>> 0; H3 = (H3 + d) >>> 0;
      H4 = (H4 + e) >>> 0; H5 = (H5 + f) >>> 0; H6 = (H6 + g) >>> 0; H7 = (H7 + h) >>> 0;
    }
    const out = new Uint8Array(32);
    const odv = new DataView(out.buffer);
    [H0, H1, H2, H3, H4, H5, H6, H7].forEach((v, i) => odv.setUint32(i * 4, v, false));
    return out;
  }

  async function digestBytes(algo, bytes) {
    // algo: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512'
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
      const ab = await window.crypto.subtle.digest(algo, bytes);
      return new Uint8Array(ab);
    }
    if (algo === 'SHA-256') return sha256Fallback(bytes);
    throw new Error('Web Crypto unavailable for ' + algo);
  }

  const toHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  const fromHex = hex => {
    const clean = hex.replace(/\s+/g, '');
    const out = new Uint8Array(Math.floor(clean.length / 2));
    for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
    return out;
  };
  const bytesEqual = (a, b) => {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  };
  const concatBytes = (a, b) => {
    const out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  };
  function bytesToLatin1(bytes) {
    const CHUNK = 0x8000;
    const parts = [];
    for (let i = 0; i < bytes.length; i += CHUNK) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK)));
    }
    return parts.join('');
  }
  const MAX_PDF_BYTES = 50 * 1024 * 1024;
  function formatFileSize(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }
  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  /* ================================================================
     5. ASN.1 DER PARSER + CMS/PKCS#7 & X.509 CERTIFICATE ENGINE
     ================================================================ */
  const OID_NAMES = {
    '1.2.840.113549.1.7.1': 'id-data',
    '1.2.840.113549.1.7.2': 'id-signedData',
    '1.2.840.113549.1.9.3': 'contentType',
    '1.2.840.113549.1.9.4': 'messageDigest',
    '1.2.840.113549.1.9.5': 'signingTime',
    '1.2.840.113549.1.9.16.1.4': 'id-ct-TSTInfo',
    '1.2.840.113549.1.9.16.2.14': 'id-aa-signatureTimeStampToken',
    '1.3.14.3.2.26': 'SHA-1',
    '2.16.840.1.101.3.4.2.1': 'SHA-256',
    '2.16.840.1.101.3.4.2.2': 'SHA-384',
    '2.16.840.1.101.3.4.2.3': 'SHA-512',
    '1.2.840.113549.1.1.1': 'RSA',
    '1.2.840.113549.1.1.5': 'SHA1withRSA',
    '1.2.840.113549.1.1.10': 'RSA-PSS',
    '1.2.840.113549.1.1.11': 'SHA256withRSA',
    '1.2.840.113549.1.1.12': 'SHA384withRSA',
    '1.2.840.113549.1.1.13': 'SHA512withRSA',
    '1.2.840.10045.2.1': 'EC',
    '1.2.840.10045.3.1.7': 'P-256',
    '1.3.132.0.34': 'P-384',
    '1.3.132.0.35': 'P-521',
    '1.2.840.10045.4.1': 'SHA1withECDSA',
    '1.2.840.10045.4.3.2': 'SHA256withECDSA',
    '1.2.840.10045.4.3.3': 'SHA384withECDSA',
    '1.2.840.10045.4.3.4': 'SHA512withECDSA',
    '2.5.4.3': 'CN',
    '2.5.4.5': 'SERIALNUMBER',
    '2.5.4.6': 'C',
    '2.5.4.7': 'L',
    '2.5.4.8': 'ST',
    '2.5.4.10': 'O',
    '2.5.4.11': 'OU',
    '1.2.840.113549.1.9.1': 'E',
    '2.5.29.14': 'subjectKeyIdentifier',
    '2.5.29.15': 'keyUsage',
    '2.5.29.19': 'basicConstraints',
    '2.5.29.35': 'authorityKeyIdentifier'
  };

  const HASH_OIDS = {
    '1.3.14.3.2.26': 'SHA-1',
    '2.16.840.1.101.3.4.2.1': 'SHA-256',
    '2.16.840.1.101.3.4.2.2': 'SHA-384',
    '2.16.840.1.101.3.4.2.3': 'SHA-512'
  };

  // SHA-256 fingerprints (lowercase hex, no colons) of root certificates you have
  // verified against the issuing authority. Empty means nothing is reported as trusted.
  const BUILTIN_ROOTS = {
    '9a3fd3176798e842ddcb12c262f11cfacca70a8b84c6ea6fda30842a95a94cd8': 'Built-in root 1',
    'b724689b79b2ef9421ef8f5cc733eb093851b170ee715177005a09f226d8c91a': 'Built-in root 2'
  };
  const TRUSTED_ROOT_SHA256 = new Set(Object.keys(BUILTIN_ROOTS));

  function parseAsn1(bytes, offset, end, depth = 0) {
    if (depth > 64) throw new Error('ASN.1 nesting too deep');
    if (offset >= end) throw new Error('Truncated ASN.1');
    const start = offset;
    const tag = bytes[offset++];
    const constructed = (tag & 0x20) !== 0;
    const cls = tag >>> 6;
    let tagNum = tag & 0x1f;
    if (tagNum === 0x1f) {
      tagNum = 0;
      while (offset < end) {
        const b = bytes[offset++];
        tagNum = (tagNum << 7) | (b & 0x7f);
        if ((b & 0x80) === 0) break;
      }
    }
    if (offset >= end) throw new Error('Truncated ASN.1 length');
    let lenByte = bytes[offset++];
    let valueStart = offset;
    let valueEnd;
    let totalEnd;
    let indefinite = false;

    if (lenByte === 0x80) {
      if (!constructed) throw new Error('Indefinite length on primitive ASN.1');
      indefinite = true;
      const children = [];
      while (offset < end) {
        if (bytes[offset] === 0 && bytes[offset + 1] === 0) {
          valueEnd = offset;
          offset += 2;
          totalEnd = offset;
          return { tag, cls, tagNum, constructed, start, valueStart, valueEnd, end: totalEnd, indefinite, children, bytes };
        }
        const child = parseAsn1(bytes, offset, end, depth + 1);
        children.push(child);
        offset = child.end;
      }
      throw new Error('Unterminated indefinite ASN.1');
    } else if (lenByte < 0x80) {
      valueEnd = valueStart + lenByte;
      totalEnd = valueEnd;
    } else {
      const nBytes = lenByte & 0x7f;
      if (nBytes > 4 || offset + nBytes > end) throw new Error('Invalid ASN.1 length');
      let length = 0;
      for (let i = 0; i < nBytes; i++) length = length * 256 + bytes[offset++];
      valueStart = offset;
      valueEnd = valueStart + length;
      totalEnd = valueEnd;
    }
    if (valueEnd > end) throw new Error('ASN.1 element exceeds buffer');

    let children = null;
    if (constructed) {
      children = [];
      let pos = valueStart;
      while (pos < valueEnd) {
        const child = parseAsn1(bytes, pos, valueEnd, depth + 1);
        children.push(child);
        pos = child.end;
      }
    }
    return { tag, cls, tagNum, constructed, start, valueStart, valueEnd, end: totalEnd, indefinite, children, bytes };
  }

  const asn1Raw = n => n.bytes.subarray(n.start, n.end);
  const asn1Val = n => n.bytes.subarray(n.valueStart, n.valueEnd);

  function decodeOid(n) {
    const v = asn1Val(n);
    if (!v.length) return '';
    const first = v[0];
    const parts = [Math.min(2, Math.floor(first / 40)), first < 80 ? first % 40 : first - 80];
    let cur = 0;
    for (let i = 1; i < v.length; i++) {
      cur = cur * 128 + (v[i] & 0x7f);
      if ((v[i] & 0x80) === 0) {
        parts.push(cur);
        cur = 0;
      }
    }
    return parts.join('.');
  }

  function decodeAsn1String(n) {
    const v = asn1Val(n);
    try {
      if (n.tag === 0x0c) return new TextDecoder('utf-8').decode(v); // UTF8String
      if (n.tag === 0x1e) return new TextDecoder('utf-16be').decode(v); // BMPString
    } catch (_) { /* fall back to latin1 */ }
    return bytesToLatin1(v);
  }

  function decodeAsn1Time(n) {
    const s = bytesToLatin1(asn1Val(n)).trim();
    let m;
    if (n.tag === 0x17) {
      m = s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z?$/);
      if (!m) return null;
      const yy = +m[1];
      const yyyy = yy >= 50 ? 1900 + yy : 2000 + yy;
      return new Date(Date.UTC(yyyy, +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
    }
    if (n.tag === 0x18) {
      m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(?:\.\d+)?Z?$/);
      if (!m) return null;
      return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
    }
    return null;
  }

  function parseName(node) {
    const map = {};
    const parts = [];
    if (!node || !node.children) return { cn: '', o: '', ou: '', c: '', email: '', raw: '', map };
    for (const rdn of node.children) {
      if (!rdn.children) continue;
      for (const atv of rdn.children) {
        if (!atv.children || atv.children.length < 2) continue;
        const oid = decodeOid(atv.children[0]);
        const key = OID_NAMES[oid] || oid;
        const val = decodeAsn1String(atv.children[1]).trim();
        if (!map[key]) map[key] = val;
        parts.push(key + '=' + val);
      }
    }
    return {
      cn: map.CN || map.O || parts[0] || 'Unknown',
      o: map.O || '',
      ou: map.OU || '',
      c: map.C || '',
      email: map.E || '',
      raw: parts.join(', '),
      map
    };
  }

  function parseAlgorithmId(node) {
    if (!node || !node.children || !node.children.length) return { oid: '', name: 'Unknown', params: null };
    const oid = decodeOid(node.children[0]);
    const params = node.children.length > 1 ? node.children[1] : null;
    return { oid, name: OID_NAMES[oid] || oid, params };
  }

  function stripBitStringUnused(node) {
    const v = asn1Val(node);
    return v.length > 0 ? v.subarray(1) : v;
  }

  function parseX509(node) {
    const rawDer = asn1Raw(node);
    if (!node.children || node.children.length < 3) throw new Error('Invalid X.509 certificate');
    const tbs = node.children[0];
    const sigAlg = parseAlgorithmId(node.children[1]);
    const sigVal = stripBitStringUnused(node.children[2]);

    let idx = 0;
    let version = 1;
    if (tbs.children[0] && tbs.children[0].cls === 2 && tbs.children[0].tagNum === 0) {
      const vn = tbs.children[0].children && tbs.children[0].children[0];
      if (vn) version = asn1Val(vn)[0] + 1;
      idx = 1;
    }
    const serialHex = toHex(asn1Val(tbs.children[idx++])).replace(/^00(?=.)/, '').toUpperCase();
    idx++; // signature alg inside tbs
    const issuerNode = tbs.children[idx++];
    const validityNode = tbs.children[idx++];
    const subjectNode = tbs.children[idx++];
    const spkiNode = tbs.children[idx++];

    const issuer = parseName(issuerNode);
    const subject = parseName(subjectNode);
    const notBefore = validityNode && validityNode.children && validityNode.children[0] ? decodeAsn1Time(validityNode.children[0]) : null;
    const notAfter = validityNode && validityNode.children && validityNode.children[1] ? decodeAsn1Time(validityNode.children[1]) : null;

    const spkiAlg = parseAlgorithmId(spkiNode.children[0]);
    const spkiBits = stripBitStringUnused(spkiNode.children[1]);
    let keyInfo = spkiAlg.name;
    let keyCurve = null;
    let keySize = 0;
    if (spkiAlg.oid === '1.2.840.113549.1.1.1') {
      try {
        const rsaSeq = parseAsn1(spkiBits, 0, spkiBits.length);
        const mod = asn1Val(rsaSeq.children[0]);
        const modStart = mod[0] === 0 ? 1 : 0;
        keySize = (mod.length - modStart) * 8;
        keyInfo = 'RSA-' + keySize;
      } catch (_) { keyInfo = 'RSA'; }
    } else if (spkiAlg.oid === '1.2.840.10045.2.1' && spkiAlg.params) {
      const curveOid = decodeOid(spkiAlg.params);
      keyCurve = OID_NAMES[curveOid] || curveOid;
      keyInfo = 'ECDSA ' + keyCurve;
    }

    let isCA = false;
    let keyUsage = null;
    let skiHex = '';
    let sanEmail = '';
    for (let i = idx; i < tbs.children.length; i++) {
      const ch = tbs.children[i];
      if (ch.cls === 2 && ch.tagNum === 3 && ch.children && ch.children[0] && ch.children[0].children) {
        for (const ext of ch.children[0].children) {
          if (!ext.children || ext.children.length < 2) continue;
          const eOid = decodeOid(ext.children[0]);
          const valNode = ext.children[ext.children.length - 1];
          const valBytes = asn1Val(valNode);
          if (eOid === '2.5.29.19') { // basicConstraints
            try {
              const bc = parseAsn1(valBytes, 0, valBytes.length);
              if (bc.children && bc.children[0] && bc.children[0].tag === 0x01 && asn1Val(bc.children[0])[0] !== 0) isCA = true;
            } catch (_) { /* ignore */ }
          } else if (eOid === '2.5.29.15') { // keyUsage
            try {
              const ku = parseAsn1(valBytes, 0, valBytes.length);
              const kv = asn1Val(ku);
              if (kv.length >= 2) {
                const flags = kv[1];
                keyUsage = {
                  digitalSignature: (flags & 0x80) !== 0,
                  nonRepudiation: (flags & 0x40) !== 0,
                  keyEncipherment: (flags & 0x20) !== 0,
                  keyCertSign: (flags & 0x04) !== 0,
                  cRLSign: (flags & 0x02) !== 0
                };
              }
            } catch (_) { /* ignore */ }
          } else if (eOid === '2.5.29.17') { // subjectAltName, rfc822Name
            try {
              const san = parseAsn1(valBytes, 0, valBytes.length);
              const mail = (san.children || []).find(n => n.cls === 2 && n.tagNum === 1);
              if (mail) sanEmail = new TextDecoder().decode(asn1Val(mail));
            } catch (_) { /* ignore */ }
          } else if (eOid === '2.5.29.14') { // subjectKeyIdentifier
            try {
              const sk = parseAsn1(valBytes, 0, valBytes.length);
              skiHex = toHex(asn1Val(sk)).toUpperCase();
            } catch (_) { /* ignore */ }
          }
        }
      }
    }

    return {
      version,
      serialHex,
      issuer,
      issuerRawBytes: asn1Raw(issuerNode),
      subject,
      subjectRawBytes: asn1Raw(subjectNode),
      notBefore,
      notAfter,
      spkiDer: asn1Raw(spkiNode),
      spkiAlg,
      keyCurve,
      keySize,
      keyInfo,
      sigAlg,
      sigVal,
      tbsDer: asn1Raw(tbs),
      isCA,
      keyUsage,
      skiHex,
      email: sanEmail || subject.email,
      isSelfIssued: bytesEqual(asn1Raw(issuerNode), asn1Raw(subjectNode)),
      rawDer
    };
  }

  function parseRssPssParams(paramsNode) {
    let hashName = 'SHA-256';
    let saltLength = 32;
    if (paramsNode && paramsNode.children) {
      for (const ch of paramsNode.children) {
        if (ch.cls === 2 && ch.tagNum === 0 && ch.children && ch.children[0]) {
          const hAlg = parseAlgorithmId(ch.children[0]);
          if (HASH_OIDS[hAlg.oid]) hashName = HASH_OIDS[hAlg.oid];
        } else if (ch.cls === 2 && ch.tagNum === 2 && ch.children && ch.children[0]) {
          const sb = asn1Val(ch.children[0]);
          saltLength = 0;
          for (let i = 0; i < sb.length; i++) saltLength = saltLength * 256 + sb[i];
        }
      }
    }
    return { hashName, saltLength };
  }

  function derEcdsaToP1363(derSig, partLen) {
    const seq = parseAsn1(derSig, 0, derSig.length);
    if (!seq.children || seq.children.length < 2) throw new Error('Invalid ECDSA signature');
    const out = new Uint8Array(partLen * 2);
    const copyInt = (n, destOffset) => {
      let v = asn1Val(n);
      while (v.length > 0 && v[0] === 0 && v.length > partLen) v = v.subarray(1);
      if (v.length > partLen) throw new Error('ECDSA integer overflow');
      out.set(v, destOffset + (partLen - v.length));
    };
    copyInt(seq.children[0], 0);
    copyInt(seq.children[1], partLen);
    return out;
  }

  async function verifySignatureWithCert(cert, sigAlg, digestName, dataBytes, sigBytes) {
    if (!window.crypto || !window.crypto.subtle) {
      return { verified: null, reason: 'Web Crypto unavailable in this browser context' };
    }
    const sigOid = sigAlg.oid;
    // Detect hash from signatureAlgorithm OID if explicit, otherwise fall back to digestName
    let hashAlgo = digestName || 'SHA-256';
    if (sigOid === '1.2.840.113549.1.1.5' || sigOid === '1.2.840.10045.4.1') hashAlgo = 'SHA-1';
    else if (sigOid === '1.2.840.113549.1.1.11' || sigOid === '1.2.840.10045.4.3.2') hashAlgo = 'SHA-256';
    else if (sigOid === '1.2.840.113549.1.1.12' || sigOid === '1.2.840.10045.4.3.3') hashAlgo = 'SHA-384';
    else if (sigOid === '1.2.840.113549.1.1.13' || sigOid === '1.2.840.10045.4.3.4') hashAlgo = 'SHA-512';

    try {
      if (sigOid === '1.2.840.113549.1.1.10') { // RSA-PSS
        const pss = parseRssPssParams(sigAlg.params);
        hashAlgo = pss.hashName;
        const key = await crypto.subtle.importKey('spki', cert.spkiDer, { name: 'RSA-PSS', hash: { name: hashAlgo } }, false, ['verify']);
        const ok = await crypto.subtle.verify({ name: 'RSA-PSS', saltLength: pss.saltLength }, key, sigBytes, dataBytes);
        return { verified: ok, algo: 'RSA-PSS / ' + hashAlgo };
      }
      if (cert.spkiAlg.oid === '1.2.840.113549.1.1.1' || sigOid.startsWith('1.2.840.113549.1.1.')) {
        const key = await crypto.subtle.importKey('spki', cert.spkiDer, { name: 'RSASSA-PKCS1-v1_5', hash: { name: hashAlgo } }, false, ['verify']);
        const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sigBytes, dataBytes);
        return { verified: ok, algo: 'RSA / ' + hashAlgo };
      }
      if (cert.spkiAlg.oid === '1.2.840.10045.2.1' || sigOid.startsWith('1.2.840.10045.4.')) {
        const curve = cert.keyCurve || 'P-256';
        const partLen = curve === 'P-521' ? 66 : curve === 'P-384' ? 48 : 32;
        const p1363 = derEcdsaToP1363(sigBytes, partLen);
        const key = await crypto.subtle.importKey('spki', cert.spkiDer, { name: 'ECDSA', namedCurve: curve }, false, ['verify']);
        const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: { name: hashAlgo } }, key, p1363, dataBytes);
        return { verified: ok, algo: 'ECDSA ' + curve + ' / ' + hashAlgo };
      }
      return { verified: null, reason: 'Unsupported signature algorithm: ' + sigAlg.name };
    } catch (err) {
      return { verified: null, reason: 'Crypto check error: ' + (err && err.message ? err.message : String(err)) };
    }
  }

  const validAt = (c, t) => !(c.notBefore && t < c.notBefore) && !(c.notAfter && t > c.notAfter);

  async function evaluateChain(cert, certs, refTime) {
    const seen = new Set();
    let cur = cert;
    for (let step = 0; step < 8; step++) {
      const fp = toHex(await digestBytes('SHA-256', cur.rawDer));
      if (!validAt(cur, refTime)) return { state: 'expired', top: cur };
      if (TRUSTED_ROOT_SHA256.has(fp)) return { state: 'trusted', top: cur };
      seen.add(fp);
      if (cur.isSelfIssued) return { state: cur === cert ? 'self-signed' : 'unknown-root', top: cur };
      let parent = null, linkFailed = false;
      for (const c of certs) {
        if (!bytesEqual(c.subjectRawBytes, cur.issuerRawBytes) || !c.isCA) continue;
        if (seen.has(toHex(await digestBytes('SHA-256', c.rawDer)))) continue;
        const link = await verifySignatureWithCert(c, cur.sigAlg, 'SHA-256', cur.tbsDer, cur.sigVal);
        if (link.verified === true) { parent = c; break; }
        linkFailed = true;
      }
      if (!parent) return { state: linkFailed ? 'broken' : 'incomplete', top: cur };
      cur = parent;
    }
    return { state: 'incomplete', top: cur };
  }

  function chainStatus(chain, cert) {
    const d = {
      'trusted': ['pass', 'TRUSTED', 'Chains to a configured trusted root. Revocation not checked.'],
      'expired': ['fail', 'EXPIRED', 'A certificate in the chain was outside its validity period at the reference time.'],
      'broken': ['fail', 'BROKEN', 'A certificate chain signature could not be verified.'],
      'self-signed': ['fail', 'SELF-SIGNED', 'The signer certificate is self-signed.'],
      'unknown-root': ['warn', 'UNTRUSTED', 'Chain is consistent, but its root is not in the trusted list.'],
      'incomplete': ['warn', 'INCOMPLETE', 'Issuer certificate is missing, so trust cannot be established.']
    }[chain.state];
    return { tone: d[0], pill: d[1], desc: d[2] + ' (' + cert.issuer.cn + ')' };
  }

  const normSerial = hex => String(hex || '').replace(/^(?:00)+(?=.)/, '').toUpperCase();

  // 'good', 'revoked' or 'unknown' from a CRL signed by the certificate's issuer
  async function crlStatus(cert, certs, crls, atTime) {
    const targetSerial = normSerial(cert.serialHex);
    for (const node of crls) {
      try {
        const tbs = node.children[0];
        let i = tbs.children[0].tag === 0x02 ? 1 : 0;
        i++; // signature algorithm
        const issuer = tbs.children[i++];
        if (!bytesEqual(asn1Raw(issuer), cert.issuerRawBytes)) continue;
        i++; // thisUpdate
        let next = null;
        if (tbs.children[i] && tbs.children[i].cls === 0 && (tbs.children[i].tagNum === 23 || tbs.children[i].tagNum === 24)) {
          next = decodeAsn1Time(tbs.children[i++]);
        }
        let signed = false;
        for (const ca of certs) {
          if (!ca.isCA || !bytesEqual(ca.subjectRawBytes, cert.issuerRawBytes)) continue;
          const v = await verifySignatureWithCert(ca, parseAlgorithmId(node.children[1]), 'SHA-256', asn1Raw(tbs), stripBitStringUnused(node.children[2]));
          if (v.verified === true) { signed = true; break; }
        }
        if (!signed) continue;
        const list = tbs.children[i] && tbs.children[i].tag === 0x30 ? tbs.children[i].children : [];
        for (const entry of list) {
          if (normSerial(toHex(asn1Val(entry.children[0]))) === targetSerial) return 'revoked';
        }
        if (next && next >= atTime) return 'good';
      } catch (_) { /* unreadable CRL proves nothing */ }
    }
    return 'unknown';
  }

  // 'good', 'revoked' or 'unknown' from embedded OCSPResponse bytes (CMS or /DSS)
  async function ocspStatus(cert, certs, ocsps, atTime) {
    if (!ocsps || !ocsps.length) return 'unknown';
    const targetSerial = normSerial(cert.serialHex);
    for (const respNode of ocsps) {
      try {
        if (!respNode.children || respNode.children.length < 2) continue;
        const statusCode = asn1Val(respNode.children[0])[0];
        if (statusCode !== 0) continue; // not successful
        const rbWrapper = respNode.children[1];
        const rb = rbWrapper.children && rbWrapper.children[0];
        if (!rb || !rb.children || rb.children.length < 2) continue;
        if (decodeOid(rb.children[0]) !== '1.3.6.1.5.5.7.48.1.1') continue; // id-pkix-ocsp-basic
        const basicOct = asn1Val(rb.children[1]);
        const basic = parseAsn1(basicOct, 0, basicOct.length);
        if (!basic.children || basic.children.length < 3) continue;
        const tbs = basic.children[0];
        const sigAlg = parseAlgorithmId(basic.children[1]);
        const sigBytes = stripBitStringUnused(basic.children[2]);

        const respCerts = [];
        if (basic.children[3] && basic.children[3].cls === 2 && basic.children[3].tagNum === 0 && basic.children[3].children && basic.children[3].children[0]) {
          for (const cn of (basic.children[3].children[0].children || [])) {
            try { respCerts.push(parseX509(cn)); } catch (_) { /* ignore */ }
          }
        }
        const candidates = [...respCerts, ...certs];
        let verified = false;
        for (const c of candidates) {
          const v = await verifySignatureWithCert(c, sigAlg, 'SHA-256', asn1Raw(tbs), sigBytes);
          if (v.verified === true) { verified = true; break; }
        }
        if (!verified) continue;

        let ti = 0;
        if (tbs.children[0] && tbs.children[0].cls === 2 && tbs.children[0].tagNum === 0) ti++;
        ti++; // responderID
        ti++; // producedAt
        const responses = tbs.children[ti];
        if (!responses || !responses.children) continue;
        for (const single of responses.children) {
          if (!single.children || single.children.length < 3) continue;
          const certId = single.children[0];
          if (!certId.children || certId.children.length < 4) continue;
          const hashAlg = parseAlgorithmId(certId.children[0]);
          const hashName = HASH_OIDS[hashAlg.oid];
          const issNameHash = asn1Val(certId.children[1]);
          const serial = normSerial(toHex(asn1Val(certId.children[3])));
          if (serial !== targetSerial) continue;
          if (hashName) {
            const expectedHash = await digestBytes(hashName, cert.issuerRawBytes);
            if (!bytesEqual(expectedHash, issNameHash)) continue;
          }
          const cs = single.children[1];
          const thisUpd = decodeAsn1Time(single.children[2]);
          let nextUpd = null;
          if (single.children[3] && single.children[3].cls === 2 && single.children[3].tagNum === 0 && single.children[3].children && single.children[3].children[0]) {
            nextUpd = decodeAsn1Time(single.children[3].children[0]);
          }
          if (cs.cls === 2 && cs.tagNum === 1) return 'revoked';
          if (cs.cls === 2 && cs.tagNum === 0) {
            if (nextUpd ? nextUpd >= atTime : (thisUpd && thisUpd >= atTime)) return 'good';
          }
        }
      } catch (_) { /* skip unreadable OCSP response */ }
    }
    return 'unknown';
  }

  // Checks that the token content is bound to the TSA's signature
  async function verifyTokenSignature(t) {
    if (!t.tstInfo || !t.signerCert || !t.signedAttrsDerForVerify || !t.messageDigest) return false;
    const d = await digestBytes(t.digestAlgoName, t.encapContent);
    if (!bytesEqual(d, t.messageDigest)) return false;
    const v = await verifySignatureWithCert(t.signerCert, t.sigAlg, t.digestAlgoName, t.signedAttrsDerForVerify, t.sigValue);
    return v.verified === true;
  }

  function parseTstInfo(tstBytes) {
    try {
      const seq = parseAsn1(tstBytes, 0, tstBytes.length);
      if (!seq.children || seq.children.length < 5) return null;
      const imprint = seq.children[2];
      const hashAlg = parseAlgorithmId(imprint.children[0]);
      const hashedMsg = asn1Val(imprint.children[1]);
      const genTime = decodeAsn1Time(seq.children[4]);
      return {
        hashAlgo: HASH_OIDS[hashAlg.oid] || hashAlg.name,
        hashedMsg,
        genTime
      };
    } catch (_) {
      return null;
    }
  }

  function parseCmsSignedData(derBytes, depth = 0) {
    if (depth > 4) throw new Error('CMS nesting too deep');
    const root = parseAsn1(derBytes, 0, derBytes.length);
    if (!root.children || root.children.length < 2) throw new Error('Invalid CMS ContentInfo');
    const contentType = decodeOid(root.children[0]);
    if (contentType !== '1.2.840.113549.1.7.2') {
      throw new Error('Expected PKCS#7 SignedData, got OID ' + contentType);
    }
    const sd = root.children[1].children && root.children[1].children[0];
    if (!sd || !sd.children) throw new Error('Invalid SignedData structure');

    let i = 1; // skip version
    i++; // skip digestAlgorithms
    const encapInfo = sd.children[i++];
    let encapOid = '';
    let encapContent = null;
    if (encapInfo && encapInfo.children && encapInfo.children.length) {
      encapOid = decodeOid(encapInfo.children[0]);
      if (encapInfo.children.length > 1 && encapInfo.children[1].children && encapInfo.children[1].children[0]) {
        const ecNode = encapInfo.children[1].children[0];
        // Handle constructed OCTET STRING under indefinite length BER
        if (ecNode.constructed && ecNode.children) {
          let buf = new Uint8Array(0);
          for (const ch of ecNode.children) buf = concatBytes(buf, asn1Val(ch));
          encapContent = buf;
        } else {
          encapContent = asn1Val(ecNode);
        }
      }
    }

    const certs = [];
    while (i < sd.children.length && sd.children[i].cls === 2) {
      const ctx = sd.children[i++];
      if (ctx.tagNum === 0 && ctx.children) {
        for (const cNode of ctx.children) {
          try { certs.push(parseX509(cNode)); } catch (_) { /* skip unparseable cert */ }
        }
      }
    }

    const signerInfosSet = sd.children[i];
    if (!signerInfosSet || !signerInfosSet.children || !signerInfosSet.children.length) {
      throw new Error('No SignerInfo found in PKCS#7 container');
    }
    const si = signerInfosSet.children[0];
    let siIdx = 1; // skip version
    const sid = si.children[siIdx++];
    let signerSerialHex = '';
    let signerSkiHex = '';
    if (sid.cls === 0 && sid.tagNum === 16 && sid.children && sid.children.length >= 2) {
      signerSerialHex = toHex(asn1Val(sid.children[1])).replace(/^00(?=.)/, '').toUpperCase();
    } else if (sid.cls === 2 && sid.tagNum === 0) {
      signerSkiHex = toHex(asn1Val(sid)).toUpperCase();
    }

    const digestAlg = parseAlgorithmId(si.children[siIdx++]);
    const digestAlgoName = HASH_OIDS[digestAlg.oid] || digestAlg.name;

    let signedAttrsDerForVerify = null;
    let messageDigest = null;
    let signingTime = null;
    const crls = [];
    const ocsps = [];
    if (si.children[siIdx] && si.children[siIdx].cls === 2 && si.children[siIdx].tagNum === 0) {
      const saNode = si.children[siIdx++];
      // RFC 5652 §5.4: DER-encode signedAttrs with leading SET OF tag (0x31) for signature verification
      const saRaw = asn1Raw(saNode);
      signedAttrsDerForVerify = new Uint8Array(saRaw.length);
      signedAttrsDerForVerify.set(saRaw);
      signedAttrsDerForVerify[0] = 0x31;
      for (const attr of (saNode.children || [])) {
        if (!attr.children || attr.children.length < 2) continue;
        const aOid = decodeOid(attr.children[0]);
        const valSet = attr.children[1];
        if (!valSet.children || !valSet.children.length) continue;
        if (aOid === '1.2.840.113583.1.1.8') { // Adobe revocation info ([0] CRLs, [1] OCSPs)
          for (const part of (valSet.children[0].children || [])) {
            if (part.tagNum === 0 && part.children && part.children[0]) {
              crls.push(...(part.children[0].children || []));
            } else if (part.tagNum === 1 && part.children && part.children[0]) {
              ocsps.push(...(part.children[0].children || []));
            }
          }
        }
        if (aOid === '1.2.840.113549.1.9.4') { // messageDigest
          messageDigest = asn1Val(valSet.children[0]);
        } else if (aOid === '1.2.840.113549.1.9.5') { // signingTime
          signingTime = decodeAsn1Time(valSet.children[0]);
        }
      }
    }

    const sigAlg = parseAlgorithmId(si.children[siIdx++]);
    const sigValue = asn1Val(si.children[siIdx++]);

    let rfc3161Token = null;
    if (si.children[siIdx] && si.children[siIdx].cls === 2 && si.children[siIdx].tagNum === 1) {
      const uaNode = si.children[siIdx];
      for (const attr of (uaNode.children || [])) {
        if (!attr.children || attr.children.length < 2) continue;
        const aOid = decodeOid(attr.children[0]);
        if (aOid === '1.2.840.113549.1.9.16.2.14' && attr.children[1].children && attr.children[1].children[0]) {
          try {
            const tsDer = asn1Raw(attr.children[1].children[0]);
            const tsParsed = parseCmsSignedData(tsDer, depth + 1);
            if (tsParsed.tstInfo) {
              const sigHash = tsParsed.tstInfo.hashAlgo;
              rfc3161Token = {
                genTime: tsParsed.tstInfo.genTime,
                hashAlgo: sigHash,
                hashedMsg: tsParsed.tstInfo.hashedMsg,
                tsaName: tsParsed.signerCert ? tsParsed.signerCert.subject.cn : 'Timestamp Authority',
                rawSigBytes: sigValue,
                token: tsParsed
              };
            }
          } catch (_) { /* ignore malformed timestamp attr */ }
        }
      }
    }

    // Match signer certificate by serialNumber or subjectKeyIdentifier
    let signerCert = null;
    for (const c of certs) {
      if (signerSerialHex && c.serialHex === signerSerialHex) { signerCert = c; break; }
      if (signerSkiHex && c.skiHex === signerSkiHex) { signerCert = c; break; }
    }
    if (!signerCert && certs.length) {
      signerCert = certs.find(c => !c.isCA) || certs[0];
    }

    const tstInfo = encapOid === '1.2.840.113549.1.9.16.1.4' && encapContent ? parseTstInfo(encapContent) : null;

    return {
      encapOid,
      encapContent,
      tstInfo,
      certs,
      signerCert,
      digestAlg,
      digestAlgoName,
      signedAttrsDerForVerify,
      messageDigest,
      signingTime,
      crls,
      ocsps,
      sigAlg,
      sigValue,
      rfc3161Token
    };
  }

  /* ================================================================
     6. PDF PARSER & FULL SIGNATURE AUDIT PIPELINE
     ================================================================ */
  function decodePdfString(raw) {
    if (!raw) return '';
    let s = raw.trim();
    if (s.startsWith('<') && s.endsWith('>')) {
      const b = fromHex(s.slice(1, -1));
      if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) {
        return new TextDecoder('utf-16be').decode(b.subarray(2)).replace(/\0/g, '').trim();
      }
      return bytesToLatin1(b).trim();
    }
    if (s.startsWith('(') && s.endsWith(')')) {
      s = s.slice(1, -1);
      const out = [];
      for (let i = 0; i < s.length; i++) {
        if (s[i] === '\\' && i + 1 < s.length) {
          const nxt = s[++i];
          if (nxt === 'n') out.push(10);
          else if (nxt === 'r') out.push(13);
          else if (nxt === 't') out.push(9);
          else if (nxt === 'b') out.push(8);
          else if (nxt === 'f') out.push(12);
          else if (/[0-7]/.test(nxt)) {
            let oct = nxt;
            if (i + 1 < s.length && /[0-7]/.test(s[i + 1])) oct += s[++i];
            if (i + 1 < s.length && /[0-7]/.test(s[i + 1])) oct += s[++i];
            out.push(parseInt(oct, 8) & 0xff);
          } else {
            out.push(nxt.charCodeAt(0));
          }
        } else {
          out.push(s.charCodeAt(i) & 0xff);
        }
      }
      const arr = new Uint8Array(out);
      if (arr.length >= 2 && arr[0] === 0xfe && arr[1] === 0xff) {
        try { return new TextDecoder('utf-16be').decode(arr.subarray(2)).replace(/\0/g, '').trim(); } catch (_) { /* fallback */ }
      }
      return bytesToLatin1(arr).trim();
    }
    return s;
  }

  function parsePdfDate(raw) {
    const s = decodePdfString(raw);
    const m = s.match(/D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Z+\-])?(\d{2})?'?(\d{2})?'?/);
    if (!m) return null;
    const yyyy = +m[1], mm = +(m[2] || 1) - 1, dd = +(m[3] || 1);
    const HH = +(m[4] || 0), MI = +(m[5] || 0), SS = +(m[6] || 0);
    let ts = Date.UTC(yyyy, mm, dd, HH, MI, SS);
    if (m[7] === '+' || m[7] === '-') {
      const sign = m[7] === '+' ? 1 : -1;
      const offMin = (+(m[8] || 0)) * 60 + (+(m[9] || 0));
      ts -= sign * offMin * 60000;
    }
    return new Date(ts);
  }

  function findEnclosingDict(text, pos) {
    // Scan backwards from /ByteRange position to matching '<<'
    let depth = 0;
    let start = -1;
    for (let i = pos; i >= 1; i--) {
      const c2 = text.charCodeAt(i - 1);
      const c1 = text.charCodeAt(i);
      if (c2 === 0x3e && c1 === 0x3e) { depth++; i--; }
      else if (c2 === 0x3c && c1 === 0x3c) {
        if (depth === 0) { start = i - 1; break; }
        depth--;
        i--;
      }
    }
    if (start < 0) return null;

    // Scan forwards from start respecting literals (...), hex <...>, nested <<...>>, and comments
    let d = 0;
    let end = -1;
    for (let i = start; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      if (ch === 0x25) { // % comment
        while (i < text.length && text.charCodeAt(i) !== 0x0a && text.charCodeAt(i) !== 0x0d) i++;
        continue;
      }
      if (ch === 0x28) { // ( literal string
        let p = 1;
        i++;
        while (i < text.length && p > 0) {
          if (text.charCodeAt(i) === 0x5c) { i += 2; continue; }
          if (text.charCodeAt(i) === 0x28) p++;
          else if (text.charCodeAt(i) === 0x29) p--;
          i++;
        }
        i--;
        continue;
      }
      if (ch === 0x3c && text.charCodeAt(i + 1) === 0x3c) { d++; i++; continue; }
      if (ch === 0x3e && text.charCodeAt(i + 1) === 0x3e) {
        d--;
        i++;
        if (d === 0) { end = i + 1; break; }
        continue;
      }
      if (ch === 0x3c) { // < hex string
        while (i < text.length && text.charCodeAt(i) !== 0x3e) i++;
      }
    }
    if (end < 0) return null;
    return { start, end, text: text.slice(start, end) };
  }

  function extractDictField(dictText, key) {
    const re = new RegExp('/' + key + '(?=[\\s\\/<\\(\\[])\\s*');
    const m = re.exec(dictText);
    if (!m) return null;
    const i = m.index + m[0].length;
    const ch = dictText[i];
    if (ch === '(') {
      let p = 1, j = i + 1;
      while (j < dictText.length && p > 0) {
        if (dictText[j] === '\\') { j += 2; continue; }
        if (dictText[j] === '(') p++;
        else if (dictText[j] === ')') p--;
        j++;
      }
      return { raw: dictText.slice(i, j), offset: i, endOffset: j };
    }
    if (ch === '<' && dictText[i + 1] !== '<') {
      const close = dictText.indexOf('>', i + 1);
      if (close < 0) return null;
      return { raw: dictText.slice(i, close + 1), offset: i, endOffset: close + 1 };
    }
    if (ch === '[') {
      const close = dictText.indexOf(']', i + 1);
      if (close < 0) return null;
      return { raw: dictText.slice(i, close + 1), offset: i, endOffset: close + 1 };
    }
    if (ch === '/') {
      const nm = dictText.slice(i).match(/^\/[^\s\/<>\[\]\(\)]+/);
      return nm ? { raw: nm[0], offset: i, endOffset: i + nm[0].length } : null;
    }
    const tok = dictText.slice(i).match(/^[^\s\/<>\[\]\(\)]+/);
    return tok ? { raw: tok[0], offset: i, endOffset: i + tok[0].length } : null;
  }

  function extractSignatureDicts(latin1) {
    const seen = new Set();
    const dicts = [];
    const re = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
    let m;
    while ((m = re.exec(latin1)) !== null) {
      const enclosing = findEnclosingDict(latin1, m.index);
      if (!enclosing || seen.has(enclosing.start)) continue;
      seen.add(enclosing.start);
      const byteRange = [+m[1], +m[2], +m[3], +m[4]];
      const contentsField = extractDictField(enclosing.text, 'Contents');
      if (!contentsField || !contentsField.raw.startsWith('<')) continue;
      const typeF = extractDictField(enclosing.text, 'Type');
      const filterF = extractDictField(enclosing.text, 'Filter');
      const subFilterF = extractDictField(enclosing.text, 'SubFilter');
      const nameF = extractDictField(enclosing.text, 'Name');
      const reasonF = extractDictField(enclosing.text, 'Reason');
      const locationF = extractDictField(enclosing.text, 'Location');
      const contactF = extractDictField(enclosing.text, 'ContactInfo');
      const mF = extractDictField(enclosing.text, 'M');
      const certF = extractDictField(enclosing.text, 'Cert');
      dicts.push({
        type: typeF ? typeF.raw : '/Sig',
        filter: filterF ? filterF.raw.replace(/^\//, '') : 'Unknown',
        subFilter: subFilterF ? subFilterF.raw.replace(/^\//, '') : 'Unknown',
        byteRange,
        contentsStart: enclosing.start + contentsField.offset,
        contentsEnd: enclosing.start + contentsField.endOffset,
        contentsHex: contentsField.raw.slice(1, -1),
        name: nameF ? decodePdfString(nameF.raw) : '',
        reason: reasonF ? decodePdfString(reasonF.raw) : '',
        location: locationF ? decodePdfString(locationF.raw) : '',
        contactInfo: contactF ? decodePdfString(contactF.raw) : '',
        declaredDate: mF ? parsePdfDate(mF.raw) : null,
        certFieldRaw: certF ? certF.raw : null
      });
    }
    // Sort chronologically by signed range end offset
    dicts.sort((a, b) => (a.byteRange[2] + a.byteRange[3]) - (b.byteRange[2] + b.byteRange[3]));
    return dicts;
  }

  function formatUtcDate(d) {
    if (!d || isNaN(d.getTime())) return 'Not provided';
    return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  }

  /* ================================================================
     6B. PDF STRUCTURE, ACROFORM LINKAGE & /DSS LTV INSPECTOR
     ================================================================ */
  const brKey = arr => Array.isArray(arr) && arr.length === 4 ? arr.map(Number).join(',') : '';

  function refTag(ref) {
    return ref && typeof ref.objectNumber === 'number' ? ref.objectNumber + ':' + (ref.generationNumber || 0) : '';
  }

  function widgetIdFromRef(ref) {
    if (!ref || typeof ref.objectNumber !== 'number') return '';
    return ref.generationNumber ? ref.objectNumber + 'R' + ref.generationNumber : ref.objectNumber + 'R';
  }

  function parsePdfNum(obj) {
    if (!obj) return null;
    if (typeof obj.asNumber === 'function') return obj.asNumber();
    const n = Number(String(obj));
    return Number.isFinite(n) ? n : null;
  }

  function extractPdfStrValue(ctx, dict, key) {
    const { PDFName } = PDFLib;
    const raw = dict && dict.get(PDFName.of(key));
    if (!raw) return '';
    const resolved = ctx.lookup(raw);
    if (!resolved) return '';
    if (typeof resolved.decodeText === 'function') return resolved.decodeText().trim();
    if (typeof resolved.asString === 'function') return resolved.asString().trim();
    return decodePdfString(String(resolved));
  }

  function collectDssItems(doc, dict, keyName, targetList) {
    if (!dict || !window.PDFLib) return;
    const { PDFName, PDFArray, PDFStream } = PDFLib;
    const arr = doc.context.lookupMaybe(dict.get(PDFName.of(keyName)), PDFArray);
    if (!arr) return;
    for (let i = 0; i < arr.size(); i++) {
      const obj = doc.context.lookup(arr.get(i));
      if (obj instanceof PDFStream) {
        const bytes = typeof obj.getContents === 'function' ? obj.getContents() : obj.contents;
        if (bytes && bytes.length) targetList.push(new Uint8Array(bytes));
      }
    }
  }

  function getPageVisualDigest(doc, page) {
    const { PDFName, PDFArray, PDFStream } = PDFLib;
    const parts = [];
    const box = k => String(doc.context.lookup(page.node.get(PDFName.of(k))) || '');
    parts.push('M:' + box('MediaBox'), 'C:' + box('CropBox'), 'R:' + box('Rotate'));
    const contents = doc.context.lookup(page.node.get(PDFName.of('Contents')));
    const pushStream = s => {
      if (s instanceof PDFStream && s.contents) {
        let sum = 0;
        for (let i = 0; i < s.contents.length; i++) sum = (sum * 31 + s.contents[i]) >>> 0;
        parts.push(s.contents.length + ':' + sum);
      }
    };
    if (contents instanceof PDFArray) {
      for (let i = 0; i < contents.size(); i++) pushStream(doc.context.lookup(contents.get(i)));
    } else {
      pushStream(contents);
    }
    const { PDFDict, PDFRef } = PDFLib;
    const seen = new Set();
    const walk = (obj, depth) => {
      if (depth > 24) return;
      if (obj instanceof PDFRef) {
        const key = String(obj);
        if (seen.has(key)) return;
        seen.add(key);
        obj = doc.context.lookup(obj);
      }
      const dict = obj instanceof PDFStream ? obj.dict : obj instanceof PDFDict ? obj : null;
      if (obj instanceof PDFStream) pushStream(obj);
      if (dict) {
        for (const [k, v] of dict.entries()) {
          if (String(k) === '/Parent') continue;
          parts.push(String(k));
          walk(v, depth + 1);
        }
      } else if (obj instanceof PDFArray) {
        for (let i = 0; i < obj.size(); i++) walk(obj.get(i), depth + 1);
      } else parts.push(String(obj));
    };
    let node = page.node, res;
    for (let i = 0; node && i < 32 && !res; i++) {
      res = node.get(PDFName.of('Resources'));
      node = doc.context.lookupMaybe(node.get(PDFName.of('Parent')), PDFDict);
    }
    if (res) walk(res, 0);
    return parts.join('|');
  }

  // Values of non-signature form fields
  function getFormValueDigest(doc) {
    const { PDFName, PDFDict, PDFArray } = PDFLib;
    const out = [], seen = new Set();
    const visit = (list, type, depth) => {
      if (!(list instanceof PDFArray) || depth > 24) return;
      for (let i = 0; i < list.size(); i++) {
        const ref = list.get(i);
        if (seen.has(String(ref))) continue;
        seen.add(String(ref));
        const f = doc.context.lookupMaybe(ref, PDFDict);
        if (!f) continue;
        const ft = String(doc.context.lookup(f.get(PDFName.of('FT'))) || type);
        const v = doc.context.lookup(f.get(PDFName.of('V')));
        if (ft !== '/Sig' && v !== undefined) out.push(String(f.get(PDFName.of('T'))) + '=' + String(v));
        visit(doc.context.lookup(f.get(PDFName.of('Kids'))), ft, depth + 1);
      }
    };
    const form = doc.context.lookupMaybe(doc.catalog.get(PDFName.of('AcroForm')), PDFDict);
    if (form) visit(doc.context.lookup(form.get(PDFName.of('Fields'))), '', 0);
    return out.sort().join('|');
  }

  function isSigWidgetAnnot(doc, annotDict) {
    if (!annotDict) return false;
    const { PDFName, PDFDict } = PDFLib;
    if (String(doc.context.lookup(annotDict.get(PDFName.of('Subtype')))) !== '/Widget') return false;
    const parent = doc.context.lookupMaybe(annotDict.get(PDFName.of('Parent')), PDFDict);
    const ft = doc.context.lookup(annotDict.get(PDFName.of('FT'))) || (parent && doc.context.lookup(parent.get(PDFName.of('FT'))));
    return String(ft) === '/Sig';
  }

  async function inspectPdfStructure(structBytes) {
    const info = {
      loaded: false,
      failed: false,
      doc: null,
      pageCount: 0,
      hasAcroForm: false,
      byByteRange: new Map(),
      dssCerts: [],
      dssCrls: [],
      dssOcsps: []
    };
    if (!window.PDFLib || !structBytes) { info.failed = true; return info; }
    try {
      const { PDFDocument, PDFName, PDFDict, PDFArray } = PDFLib;
      const doc = await PDFDocument.load(structBytes, { ignoreEncryption: true, updateMetadata: false });
      info.loaded = true;
      info.doc = doc;
      info.pageCount = doc.getPageCount();

      // 1. Traverse Catalog -> AcroForm -> Fields (recursing into /Kids)
      const acroForm = doc.context.lookupMaybe(doc.catalog.get(PDFName.of('AcroForm')), PDFDict);
      const acroFieldRefs = new Set();
      const fieldMetaByVTag = new Map();
      const recordFieldLink = (fieldRef, fieldDict) => {
        const tag = refTag(fieldRef);
        if (!tag || acroFieldRefs.has(tag)) return;
        acroFieldRefs.add(tag);
        if (!fieldDict) return;
        const vRaw = fieldDict.get(PDFName.of('V'));
        if (vRaw && typeof vRaw.objectNumber === 'number') {
          const vTag = refTag(vRaw);
          if (!fieldMetaByVTag.has(vTag)) fieldMetaByVTag.set(vTag, { widgetIds: new Set(), linked: false });
          fieldMetaByVTag.get(vTag).linked = true;
          if (String(doc.context.lookup(fieldDict.get(PDFName.of('Subtype')))) === '/Widget') {
            fieldMetaByVTag.get(vTag).widgetIds.add(widgetIdFromRef(fieldRef));
          }
        }
        const kids = doc.context.lookupMaybe(fieldDict.get(PDFName.of('Kids')), PDFArray);
        if (kids) {
          for (let i = 0; i < kids.size(); i++) {
            const kRef = kids.get(i);
            const kDict = doc.context.lookupMaybe(kRef, PDFDict);
            recordFieldLink(kRef, kDict);
          }
        }
      };

      if (acroForm) {
        info.hasAcroForm = true;
        const fields = doc.context.lookupMaybe(acroForm.get(PDFName.of('Fields')), PDFArray);
        if (fields) {
          for (let i = 0; i < fields.size(); i++) {
            const fRef = fields.get(i);
            recordFieldLink(fRef, doc.context.lookupMaybe(fRef, PDFDict));
          }
        }
      }

      // 2. Collect Page Widgets -> /V -> /ByteRange + decoded metadata
      const seenVTags = new Set();
      const registerSigBinding = (vRef, vDict, widgetId, linked) => {
        if (!vDict) return;
        const brArr = doc.context.lookupMaybe(vDict.get(PDFName.of('ByteRange')), PDFArray);
        if (!brArr || brArr.size() !== 4) return;
        const nums = [parsePdfNum(brArr.get(0)), parsePdfNum(brArr.get(1)), parsePdfNum(brArr.get(2)), parsePdfNum(brArr.get(3))];
        if (nums.some(n => n === null)) return;
        const key = brKey(nums);
        let entry = info.byByteRange.get(key);
        if (!entry) {
          const refArr = doc.context.lookupMaybe(vDict.get(PDFName.of('Reference')), PDFArray);
          let isCertified = false;
          if (refArr) {
            for (let ri = 0; ri < refArr.size(); ri++) {
              const rDict = doc.context.lookupMaybe(refArr.get(ri), PDFDict);
              if (rDict && String(doc.context.lookup(rDict.get(PDFName.of('TransformMethod')))) === '/DocMDP') isCertified = true;
            }
          }
          entry = {
            widgetIds: [],
            linked: false,
            isCertified,
            name: extractPdfStrValue(doc.context, vDict, 'Name'),
            reason: extractPdfStrValue(doc.context, vDict, 'Reason'),
            location: extractPdfStrValue(doc.context, vDict, 'Location'),
            declaredDate: parsePdfDate(extractPdfStrValue(doc.context, vDict, 'M'))
          };
          info.byByteRange.set(key, entry);
        }
        if (widgetId && !entry.widgetIds.includes(widgetId)) entry.widgetIds.push(widgetId);
        if (linked) entry.linked = true;
        if (vRef) seenVTags.add(refTag(vRef));
      };

      for (const page of doc.getPages()) {
        const annots = page.node.Annots();
        if (!annots) continue;
        for (let i = 0; i < annots.size(); i++) {
          const aRef = annots.get(i);
          const aDict = doc.context.lookupMaybe(aRef, PDFDict);
          if (!isSigWidgetAnnot(doc, aDict)) continue;
          const parentRef = aDict.get(PDFName.of('Parent'));
          const parentDict = parentRef ? doc.context.lookupMaybe(parentRef, PDFDict) : null;
          const vRaw = aDict.get(PDFName.of('V')) || (parentDict && parentDict.get(PDFName.of('V')));
          const vDict = vRaw ? doc.context.lookupMaybe(vRaw, PDFDict) : null;
          if (!vDict) continue;
          const vTag = typeof vRaw.objectNumber === 'number' ? refTag(vRaw) : '';
          const linked = acroFieldRefs.has(refTag(aRef)) || (parentRef && acroFieldRefs.has(refTag(parentRef))) || (vTag && fieldMetaByVTag.get(vTag)?.linked);
          registerSigBinding(vRaw, vDict, widgetIdFromRef(aRef), !!linked);
        }
      }

      // Include invisible AcroForm /Sig fields not attached as page widget annotations
      for (const [vTag, meta] of fieldMetaByVTag.entries()) {
        if (seenVTags.has(vTag)) continue;
        const [objN, genN] = vTag.split(':').map(Number);
        const vRef = PDFLib.PDFRef.of(objN, genN);
        const vDict = doc.context.lookupMaybe(vRef, PDFDict);
        if (!vDict) continue;
        const wid = meta.widgetIds.size ? Array.from(meta.widgetIds)[0] : '';
        registerSigBinding(vRef, vDict, wid, meta.linked);
      }

      // 3. Extract /Catalog -> /DSS and /VRI certificates, CRLs, OCSP responses
      const dss = doc.context.lookupMaybe(doc.catalog.get(PDFName.of('DSS')), PDFDict);
      if (dss) {
        const rawCerts = [], rawCrls = [], rawOcsps = [];
        collectDssItems(doc, dss, 'Certs', rawCerts);
        collectDssItems(doc, dss, 'CRLs', rawCrls);
        collectDssItems(doc, dss, 'OCSPs', rawOcsps);
        const vri = doc.context.lookupMaybe(dss.get(PDFName.of('VRI')), PDFDict);
        if (vri) {
          for (const k of vri.keys()) {
            const vEntry = doc.context.lookupMaybe(vri.get(k), PDFDict);
            if (!vEntry) continue;
            collectDssItems(doc, vEntry, 'Cert', rawCerts);
            collectDssItems(doc, vEntry, 'CRL', rawCrls);
            collectDssItems(doc, vEntry, 'OCSP', rawOcsps);
          }
        }
        for (const b of rawCerts) {
          try { info.dssCerts.push(parseX509(parseAsn1(b, 0, b.length))); } catch (_) { /* skip */ }
        }
        for (const b of rawCrls) {
          try { info.dssCrls.push(parseAsn1(b, 0, b.length)); } catch (_) { /* skip */ }
        }
        for (const b of rawOcsps) {
          try { info.dssOcsps.push(parseAsn1(b, 0, b.length)); } catch (_) { /* skip */ }
        }
      }
    } catch (_) { info.failed = true; /* regex audit continues but cannot pass */ }
    return info;
  }

  // Returns true if an incremental revision after coveredEnd altered page content or added non-signature annotations
  async function hasIncrementalVisualEdit(coveredEnd, fileBytes, fullDoc) {
    if (!fullDoc || !window.PDFLib) return false;
    try {
      const { PDFDocument, PDFName, PDFDict } = PDFLib;
      const prefixDoc = await PDFDocument.load(fileBytes.subarray(0, coveredEnd), { ignoreEncryption: true, updateMetadata: false });
      const oldPages = prefixDoc.getPages();
      const newPages = fullDoc.getPages();
      if (oldPages.length !== newPages.length) return true;
      if (getFormValueDigest(prefixDoc) !== getFormValueDigest(fullDoc)) return true;
      for (let p = 0; p < newPages.length; p++) {
        if (getPageVisualDigest(prefixDoc, oldPages[p]) !== getPageVisualDigest(fullDoc, newPages[p])) return true;
        const oldSet = new Set();
        const oldAnn = oldPages[p].node.Annots();
        if (oldAnn) {
          for (let i = 0; i < oldAnn.size(); i++) oldSet.add(refTag(oldAnn.get(i)));
        }
        const newAnn = newPages[p].node.Annots();
        if (newAnn) {
          for (let i = 0; i < newAnn.size(); i++) {
            const ref = newAnn.get(i);
            const tag = refTag(ref);
            if (oldSet.has(tag)) continue;
            const aDict = fullDoc.context.lookupMaybe(ref, PDFDict);
            if (!isSigWidgetAnnot(fullDoc, aDict)) return true;
            // Disallow non-signature widget keys like changed /T on unrelated objects
            void PDFName;
          }
        }
      }
      return false;
    } catch (_) {
      return true; // cannot compare revisions, so do not vouch for the file
    }
  }

  async function verifySingleSignature(sig, fileBytes, maxSignedEnd, pdfStruct) {
    const [b0, l0, b1, l1] = sig.byteRange;
    const fileLen = fileBytes.length;
    const coveredEnd = b1 + l1;
    const key = brKey(sig.byteRange);
    const structMeta = pdfStruct && pdfStruct.byByteRange ? pdfStruct.byByteRange.get(key) : null;
    const result = {
      index: 0,
      type: sig.type,
      filter: sig.filter,
      subFilter: sig.subFilter,
      byteRange: sig.byteRange,
      widgetIds: structMeta ? structMeta.widgetIds : [],
      isCertified: !!(structMeta && structMeta.isCertified),
      declaredName: (structMeta && structMeta.name) || sig.name,
      reason: (structMeta && structMeta.reason) || sig.reason,
      location: (structMeta && structMeta.location) || sig.location,
      declaredDate: (structMeta && structMeta.declaredDate) || sig.declaredDate,
      byteRangeStatus: { tone: 'fail', pill: 'INVALID', desc: '' },
      certChainStatus: { tone: 'fail', pill: 'UNVERIFIED', desc: '' },
      timestampStatus: { tone: 'warn', pill: 'MISSING', desc: '' },
      signerName: (structMeta && structMeta.name) || sig.name || 'Unknown Signer',
      issuerName: 'Not embedded',
      rootCaHint: '',
      serialHex: '',
      keyInfo: '',
      sigAlgoLabel: sig.subFilter,
      validFrom: null,
      validTo: null,
      signTime: (structMeta && structMeta.declaredDate) || sig.declaredDate,
      isTimestampDoc: sig.type === '/DocTimeStamp' || sig.subFilter === 'ETSI.RFC3161',
      coverageLabel: '',
      cryptoMatchLabel: 'Pending',
      overallPass: false,
      failReasons: []
    };

    // 1. Validate ByteRange bounds, /Contents gap & AcroForm linkage
    const boundsOk = b0 === 0 && l0 > 0 && b1 >= l0 && l1 > 0 && coveredEnd <= fileLen;
    const enclosesContents = boundsOk && (b0 + l0 === sig.contentsStart) && (b1 === sig.contentsEnd);
    const structFailed = !pdfStruct || pdfStruct.failed;
    let hasTrailingModification = structFailed;
    if (boundsOk && coveredEnd < fileLen) {
      if (maxSignedEnd < fileLen) {
        const tail = fileBytes.subarray(coveredEnd);
        const onlyWs = tail.length <= 16 && Array.from(tail).every(c => c === 0x0a || c === 0x0d || c === 0x20 || c === 0x09 || c === 0x00);
        if (!onlyWs) hasTrailingModification = true;
      }
      if (!hasTrailingModification && pdfStruct.loaded && await hasIncrementalVisualEdit(coveredEnd, fileBytes, pdfStruct.doc)) {
        hasTrailingModification = true;
      }
    }

    const coveredPct = boundsOk ? ((l0 + l1) / fileLen * 100).toFixed(1) : '0.0';
    result.coverageLabel = boundsOk
      ? `${b0}..${l0} & ${b1}..${coveredEnd} (${coveredPct}% of ${formatFileSize(fileLen)})`
      : `Invalid range [${sig.byteRange.join(', ')}]`;

    if (!boundsOk) {
      result.byteRangeStatus = { tone: 'fail', pill: 'INVALID', desc: 'ByteRange bounds are corrupted or outside file limits.' };
      result.failReasons.push('Invalid /ByteRange bounds');
      return result;
    }
    if (!enclosesContents) {
      result.byteRangeStatus = { tone: 'fail', pill: 'SMUGGLED', desc: 'ByteRange gap does not strictly match /Contents hex signature bytes.' };
      result.failReasons.push('/ByteRange gap mismatch around /Contents');
      return result;
    }
    const notLinked = !!(pdfStruct && pdfStruct.loaded && pdfStruct.pageCount > 0 && (!structMeta || !structMeta.linked));
    if (notLinked) {
      result.byteRangeStatus = { tone: 'fail', pill: 'NOT LINKED', desc: 'Signature dictionary is orphaned and not linked from Catalog AcroForm.Fields.' };
      result.failReasons.push('Signature not linked to AcroForm.Fields');
    } else if (structFailed) {
      result.byteRangeStatus = { tone: 'warn', pill: 'STRUCT_ERROR', desc: 'The PDF structure could not be read, so changes after signing cannot be ruled out.' };
      result.failReasons.push('PDF structure could not be inspected');
    } else if (hasTrailingModification) {
      const extraDesc = maxSignedEnd < fileLen
        ? 'Data was added after signing (' + formatFileSize(fileLen - coveredEnd) + '). It may be validation data or an edit; review it.'
        : 'Visible document content or non-signature annotations changed in an incremental update after this signature.';
      result.byteRangeStatus = { tone: 'warn', pill: 'CHANGED', desc: extraDesc };
      result.failReasons.push('Unsigned or visual data added after signing');
    }

    const signedData = concatBytes(fileBytes.subarray(b0, b0 + l0), fileBytes.subarray(b1, coveredEnd));
    let contentsBytes;
    try {
      contentsBytes = fromHex(sig.contentsHex);
    } catch (_) {
      result.byteRangeStatus = { tone: 'fail', pill: 'CORRUPT', desc: 'Could not decode /Contents hexadecimal signature block.' };
      result.failReasons.push('Corrupt /Contents hex');
      return result;
    }

    // Legacy adbe.x509.rsa_sha1 handling
    if (sig.subFilter === 'adbe.x509.rsa_sha1') {
      try {
        const oct = parseAsn1(contentsBytes, 0, contentsBytes.length);
        const sigBytes = asn1Val(oct);
        if (sig.certFieldRaw && sig.certFieldRaw.startsWith('<')) {
          const certBytes = fromHex(sig.certFieldRaw.slice(1, -1));
          const certNode = parseAsn1(certBytes, 0, certBytes.length);
          const cert = parseX509(certNode);
          result.signerName = cert.subject.cn;
          result.issuerName = cert.issuer.cn;
          result.serialHex = cert.serialHex;
          result.keyInfo = cert.keyInfo;
          result.validFrom = cert.notBefore;
          result.validTo = cert.notAfter;
          const v = await verifySignatureWithCert(cert, { oid: '1.2.840.113549.1.1.5', name: 'SHA1withRSA' }, 'SHA-1', signedData, sigBytes);
          if (v.verified === true) {
            result.cryptoMatchLabel = 'Valid (' + v.algo + ')';
            if (!notLinked && !hasTrailingModification) {
              result.byteRangeStatus = { tone: 'pass', pill: 'VALID', desc: 'Document bytes match legacy RSA/SHA-1 signature (consider upgrading to SHA-256).' };
            }
          } else if (v.verified === false) {
            result.cryptoMatchLabel = 'Mismatch';
            result.byteRangeStatus = { tone: 'fail', pill: 'TAMPERED', desc: 'RSA/SHA-1 signature does not match document bytes.' };
            result.failReasons.push('Signature mismatch');
          } else {
            result.cryptoMatchLabel = v.reason;
            result.failReasons.push(v.reason);
          }
          const dssCerts = pdfStruct && pdfStruct.dssCerts ? pdfStruct.dssCerts : [];
          const chain = await evaluateChain(cert, dssCerts, new Date());
          result.certChainStatus = chainStatus(chain, cert);
          if (chain.state !== 'trusted') {
            result.failReasons.push('Certificate ' + result.certChainStatus.pill.toLowerCase());
          }
        } else {
          result.certChainStatus = { tone: 'fail', pill: 'MISSING', desc: 'Legacy x509 signature lacks embedded /Cert entry.' };
          result.failReasons.push('Missing certificate');
        }
      } catch (err) {
        result.certChainStatus = { tone: 'fail', pill: 'CORRUPT', desc: 'Failed to parse legacy RSA signature: ' + err.message };
        result.failReasons.push('Corrupt legacy signature');
      }
      result.timestampStatus = result.declaredDate
        ? { tone: 'warn', pill: 'UNVERIFIED', desc: 'Declared sign time: ' + formatUtcDate(result.declaredDate) + ' (no RFC 3161 token)' }
        : { tone: 'warn', pill: 'MISSING', desc: 'No cryptographic timestamp found.' };
      result.overallPass = result.failReasons.length === 0 && result.byteRangeStatus.tone === 'pass' && result.certChainStatus.tone === 'pass';
      return result;
    }

    // 2. Parse PKCS#7 / CMS SignedData
    let cms;
    try {
      cms = parseCmsSignedData(contentsBytes);
    } catch (err) {
      result.byteRangeStatus = { tone: 'fail', pill: 'CORRUPT', desc: 'Invalid PKCS#7 / CMS container: ' + err.message };
      result.certChainStatus = { tone: 'fail', pill: 'UNREADABLE', desc: 'Unable to parse embedded X.509 certificate data.' };
      result.timestampStatus = { tone: 'fail', pill: 'MISSING', desc: 'Cannot read timestamp attributes from corrupt container.' };
      result.failReasons.push('Corrupt PKCS#7 / CMS signature');
      return result;
    }

    // 3. Verify document digest matches signed ByteRange
    let digestOk = false;
    let digestDetail = '';
    try {
      if (result.isTimestampDoc) {
        const calc = cms.tstInfo && await digestBytes(cms.tstInfo.hashAlgo, signedData);
        digestOk = !!calc && bytesEqual(calc, cms.tstInfo.hashedMsg) && await verifyTokenSignature(cms);
        digestDetail = 'document timestamp ' + (digestOk ? 'matches' : 'MISMATCH');
      } else if (sig.subFilter === 'adbe.pkcs7.sha1') {
        const calc = await digestBytes('SHA-1', signedData);
        digestOk = bytesEqual(calc, cms.encapContent);
        if (digestOk && cms.signedAttrsDerForVerify) {
          digestOk = bytesEqual(await digestBytes(cms.digestAlgoName, cms.encapContent), cms.messageDigest);
        }
        digestDetail = 'SHA-1 ' + (digestOk ? 'matches' : 'MISMATCH');
      } else if (cms.signedAttrsDerForVerify) {
        const calc = await digestBytes(cms.digestAlgoName, signedData);
        digestOk = bytesEqual(calc, cms.messageDigest);
        digestDetail = cms.digestAlgoName + ' ByteRange digest ' + (digestOk ? 'matches' : 'MISMATCH');
      } else {
        digestOk = !cms.encapContent;
        digestDetail = cms.digestAlgoName + ' (direct signature over ByteRange)';
      }
    } catch (err) {
      digestOk = false;
      digestDetail = 'Digest error: ' + err.message;
    }

    // 4. Verify cryptographic CMS signature with Web Crypto
    let sigVerify = { verified: null, algo: cms.sigAlg.name, reason: '' };
    if (cms.signerCert) {
      const targetBytes = cms.signedAttrsDerForVerify ||
        (sig.subFilter === 'adbe.pkcs7.sha1' ? cms.encapContent : signedData);
      sigVerify = await verifySignatureWithCert(cms.signerCert, cms.sigAlg, cms.digestAlgoName, targetBytes, cms.sigValue);
    } else {
      sigVerify = { verified: false, reason: 'No signer certificate embedded in PKCS#7' };
    }
    result.sigAlgoLabel = (sigVerify.algo || cms.sigAlg.name) + ' · ' + sig.subFilter;

    if (digestOk && sigVerify.verified === true) {
      result.cryptoMatchLabel = 'Verified (' + (sigVerify.algo || cms.digestAlgoName) + ')';
      if (!notLinked && !hasTrailingModification) {
        result.byteRangeStatus = {
          tone: 'pass',
          pill: 'VALID',
          desc: 'Document has not been altered or modified after signing (' + digestDetail + ').'
        };
      }
    } else if (!digestOk) {
      result.cryptoMatchLabel = 'Digest mismatch';
      result.byteRangeStatus = {
        tone: 'fail',
        pill: 'TAMPERED',
        desc: 'Signed content was modified after signing (' + digestDetail + ').'
      };
      result.failReasons.push('ByteRange digest mismatch');
    } else if (sigVerify.verified === false) {
      result.cryptoMatchLabel = 'Invalid signature';
      result.byteRangeStatus = {
        tone: 'fail',
        pill: 'INVALID SIG',
        desc: 'Cryptographic signature verification failed against signer public key.'
      };
      result.failReasons.push('Cryptographic signature invalid');
    } else {
      result.cryptoMatchLabel = sigVerify.reason || 'Unverified algorithm';
      result.byteRangeStatus = {
        tone: 'warn',
        pill: 'PARTIAL',
        desc: 'ByteRange digest valid, but signature check could not run: ' + (sigVerify.reason || 'unsupported algorithm')
      };
      result.failReasons.push('Could not cryptographically verify signature');
    }

    // 5. Inspect X.509 Certificate, KeyUsage, Trust Chain & CRL/OCSP Revocation (CMS + /DSS)
    const cert = cms.signerCert;
    const allCerts = [...cms.certs, ...((pdfStruct && pdfStruct.dssCerts) || [])];
    const allCrls = [...cms.crls, ...((pdfStruct && pdfStruct.dssCrls) || [])];
    const allOcsps = [...(cms.ocsps || []), ...((pdfStruct && pdfStruct.dssOcsps) || [])];

    if (!cert) {
      result.certChainStatus = { tone: 'fail', pill: 'MISSING', desc: 'No X.509 signing certificate embedded in PKCS#7.' };
      result.failReasons.push('Missing signing certificate');
    } else {
      result.signerName = cert.subject.cn || result.declaredName || 'Unknown Signer';
      result.signerEmail = cert.email;
      result.issuerName = cert.issuer.cn || 'Unknown Issuer';
      result.serialHex = cert.serialHex;
      result.keyInfo = cert.keyInfo;
      result.validFrom = cert.notBefore;
      result.validTo = cert.notAfter;

      let refTime = new Date();
      const tok = result.isTimestampDoc ? cms : (cms.rfc3161Token && cms.rfc3161Token.token);
      if (tok && await verifyTokenSignature(tok)) {
        const imprintOk = result.isTimestampDoc ? digestOk : bytesEqual(
          await digestBytes(cms.rfc3161Token.hashAlgo, cms.sigValue), cms.rfc3161Token.hashedMsg);
        const tsa = await evaluateChain(tok.signerCert, [...tok.certs, ...allCerts], tok.tstInfo.genTime);
        if (imprintOk && tsa.state === 'trusted') refTime = tok.tstInfo.genTime;
      }
      result.signTime = (cms.rfc3161Token && cms.rfc3161Token.genTime) || cms.signingTime || result.declaredDate;

      const chain = await evaluateChain(cert, allCerts, refTime);
      result.rootCaHint = chain.top.issuer.cn || chain.top.subject.cn;
      result.certChainStatus = chainStatus(chain, cert);
      const revTime = refTime <= new Date() && tok ? refTime : (cms.signingTime || result.signTime || refTime);
      const crlRev = await crlStatus(cert, allCerts, allCrls, revTime instanceof Date ? revTime : refTime);
      const revocation = crlRev === 'revoked' ? 'revoked'
        : crlRev === 'good' ? 'good'
        : await ocspStatus(cert, allCerts, allOcsps, revTime instanceof Date ? revTime : refTime);

      if (!result.isTimestampDoc && cert.keyUsage && !cert.keyUsage.digitalSignature && !cert.keyUsage.nonRepudiation) {
        result.certChainStatus = {
          tone: 'fail',
          pill: 'MISUSED',
          desc: 'Certificate KeyUsage extension lacks digitalSignature / nonRepudiation permission for signing.'
        };
      } else if (revocation === 'revoked') {
        result.certChainStatus = { tone: 'fail', pill: 'REVOKED', desc: 'The issuer\'s CRL/OCSP lists this certificate as revoked.' };
      } else if (chain.state === 'expired' && cms.signingTime && cms.signingTime <= new Date()) {
        const then = await evaluateChain(cert, allCerts, cms.signingTime);
        if (then.state === 'trusted' && revocation === 'good') {
          result.certChainStatus = { tone: 'pass', pill: 'TRUSTED AT SIGNING', desc: 'Certificate has since expired. It was valid and not revoked at the signing time.' };
        } else if (then.state === 'trusted') {
          result.certChainStatus = { tone: 'warn', pill: 'EXPIRED SINCE', desc: 'Valid at the claimed signing time, but no usable CRL/OCSP/DSS revocation proof is embedded.' };
        }
      } else if (chain.state === 'trusted' && revocation === 'unknown') {
        result.certChainStatus = {
          tone: 'warn',
          pill: 'REVOCATION UNKNOWN',
          desc: 'Chains to a trusted root, but no embedded CRL, OCSP, or /DSS revocation data is present (live online checks are unavailable offline). (' + cert.issuer.cn + ')'
        };
      } else if (chain.state === 'trusted' && revocation === 'good') {
        result.certChainStatus.desc = 'Chains to a trusted root. Embedded revocation proof shows the signer certificate was not revoked. (' + cert.issuer.cn + ')';
      }

      if (result.certChainStatus.tone !== 'pass') result.failReasons.push('Certificate ' + result.certChainStatus.pill.toLowerCase());
    }

    // 6. RFC 3161 Cryptographic Timestamping check
    if (result.isTimestampDoc && cms.tstInfo && cms.tstInfo.genTime) {
      result.signTime = cms.tstInfo.genTime;
      result.timestampStatus = {
        tone: 'pass',
        pill: digestOk ? 'CHECKED' : 'INVALID',
        desc: 'Document Timestamp (RFC 3161): ' + formatUtcDate(cms.tstInfo.genTime)
      };
    } else if (cms.rfc3161Token && cms.rfc3161Token.genTime) {
      const tsCalc = await digestBytes(cms.rfc3161Token.hashAlgo, cms.rfc3161Token.rawSigBytes);
      const tsOk = bytesEqual(tsCalc, cms.rfc3161Token.hashedMsg) && await verifyTokenSignature(cms.rfc3161Token.token);
      const tsTrust = tsOk ? await evaluateChain(cms.rfc3161Token.token.signerCert, [...cms.rfc3161Token.token.certs, ...allCerts], cms.rfc3161Token.genTime) : null;
      result.signTime = cms.rfc3161Token.genTime;
      if (tsOk) {
        result.timestampStatus = {
          tone: tsTrust.state === 'trusted' ? 'pass' : 'warn',
          pill: tsTrust.state === 'trusted' ? 'VERIFIED' : 'UNTRUSTED TSA',
          desc: 'RFC 3161 TSA (' + cms.rfc3161Token.tsaName + '): ' + formatUtcDate(cms.rfc3161Token.genTime)
        };
      } else {
        result.timestampStatus = {
          tone: 'fail',
          pill: 'INVALID',
          desc: 'Embedded RFC 3161 timestamp failed imprint or TSA signature check.'
        };
        result.failReasons.push('Invalid RFC 3161 timestamp');
      }
    } else if (cms.signingTime) {
      result.timestampStatus = {
        tone: 'warn',
        pill: 'DECLARED',
        desc: 'Signer-declared PKCS#7 time: ' + formatUtcDate(cms.signingTime) + ' (no RFC 3161 TSA token)'
      };
    } else if (result.declaredDate) {
      result.timestampStatus = {
        tone: 'warn',
        pill: 'DECLARED',
        desc: 'PDF signing time: ' + formatUtcDate(result.declaredDate) + ' (no RFC 3161 TSA token)'
      };
    } else {
      result.timestampStatus = {
        tone: 'warn',
        pill: 'MISSING',
        desc: 'No embedded RFC 3161 timestamp or declared signing date found.'
      };
    }

    result.overallPass = result.failReasons.length === 0 && result.byteRangeStatus.tone === 'pass' && result.certChainStatus.tone === 'pass';
    return result;
  }

  async function auditPdfFile(file, plainBytes) {
    if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
      const empty = file.size <= 0;
      return {
        fileName: file.name, fileSize: file.size, isPdf: false, pdfVersion: null, pageCount: 0,
        sha256: 'Not computed', signatures: [], overallPass: false,
        verdictTitle: empty ? 'Invalid PDF File' : 'File Too Large',
        verdictSub: empty ? 'This PDF file is empty (0 B).' : 'Maximum allowed size is 50 MB.'
      };
    }
    const ab = await file.arrayBuffer();
    const bytes = new Uint8Array(ab);
    const sha256Bytes = await digestBytes('SHA-256', bytes);
    const sha256Hex = toHex(sha256Bytes);

    // Verify PDF header within first 1024 bytes
    const headLatin = bytesToLatin1(bytes.subarray(0, Math.min(1024, bytes.length)));
    const pdfMatch = headLatin.match(/%PDF-(\d+\.\d+)/);
    if (!pdfMatch) {
      return {
        fileName: file.name,
        fileSize: file.size,
        isPdf: false,
        pdfVersion: null,
        pageCount: 0,
        sha256: sha256Hex,
        signatures: [],
        overallPass: false,
        verdictTitle: 'Invalid PDF File',
        verdictSub: 'Missing %PDF- header. The uploaded file is not a valid PDF document.'
      };
    }

    const structBytes = plainBytes instanceof Uint8Array ? plainBytes : bytes;
    const pdfStruct = await inspectPdfStructure(structBytes);
    const latin1 = bytesToLatin1(bytes);
    const pageMatches = latin1.match(/\/Type\s*\/Page(?![s\w])/g);
    const pageCount = pdfStruct.pageCount || (pageMatches ? pageMatches.length : 0);
    const rawDicts = extractSignatureDicts(latin1);

    if (!rawDicts.length) {
      return {
        fileName: file.name,
        fileSize: file.size,
        isPdf: true,
        pdfVersion: pdfMatch[1],
        pageCount,
        sha256: sha256Hex,
        signatures: [],
        overallPass: false,
        verdictTitle: 'Unsigned PDF Document',
        verdictSub: 'No PKCS#7 / CMS digital signature dictionaries were found in this PDF.'
      };
    }

    const maxSignedEnd = Math.max(...rawDicts.map(d => d.byteRange[2] + d.byteRange[3]));
    const signatures = [];
    for (let i = 0; i < rawDicts.length; i++) {
      const res = await verifySingleSignature(rawDicts[i], bytes, maxSignedEnd, pdfStruct);
      res.index = i;
      signatures.push(res);
    }

    const allPass = signatures.every(s => s.overallPass);
    const passCount = signatures.filter(s => s.overallPass).length;
    const latest = signatures[signatures.length - 1];

    let verdictTitle, verdictSub;
    if (allPass) {
      verdictTitle = signatures.length > 1
        ? `All ${signatures.length} Signatures Verified`
        : 'Digital Signature Verified';
      verdictSub = `Signed by ${latest.signerName} · Document intact with zero post-sign modifications.`;
    } else {
      const onlyUnproven = signatures.every(s => s.byteRangeStatus.tone === 'pass' && s.certChainStatus.tone !== 'fail' && s.timestampStatus.tone !== 'fail');
      verdictTitle = onlyUnproven ? 'Document Intact, Trust Not Verified' : signatures.length > 1
        ? `${passCount}/${signatures.length} Signatures Passed — Audit Failed`
        : 'Signature Verification Failed';
      verdictSub = latest.failReasons.length
        ? latest.failReasons.join(' · ')
        : 'Signature integrity or certificate trust checks did not pass.';
    }

    return {
      fileName: file.name,
      fileSize: file.size,
      isPdf: true,
      pdfVersion: pdfMatch[1],
      pageCount,
      sha256: sha256Hex,
      signatures,
      overallPass: allPass,
      verdictTitle,
      verdictSub
    };
  }

  /* ================================================================
     7. UI STATE, UPLOAD BEHAVIOR & AUDIT CERTIFICATE EXPORT
     ================================================================ */
  const dropzone = $('dropzone');
  const dropPanel = dropzone ? dropzone.closest('.drop-panel') : null;
  const dropActions = dropzone ? dropzone.querySelector('.drop-actions') : null;
  const dropExtrasActions = $('dropExtrasActions');
  const uploadButton = $('uploadButton');
  const fileInput = $('fileInput');
  const scanningOverlay = $('scanningOverlay');
  const pdfPreviewState = $('pdfPreviewState');
  const pdfPreviewName = $('pdfPreviewName');
  const pdfPreviewMeta = $('pdfPreviewMeta');
  const sigTabsBar = $('sigTabsBar');
  const verdictBanner = $('verdictBanner');
  const verdictIco = $('verdictIco');
  const verdictTitle = $('verdictTitle');
  const verdictSub = $('verdictSub');
  const certDetails = $('certDetails');
  const certGrid = $('certGrid');
  const hashText = $('hashText');
  const copyHashBtn = $('copyHashBtn');
  const copyHashLabel = $('copyHashLabel');
  const removePdfBtn = $('removePdfBtn');
  const exportCertBtn = $('exportCertBtn');

  const UPLOAD_ICON_SVG = '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m-5 5 5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg>';

  let currentAudit = null;
  let lastLoadedFile = null;
  let lastPlainBytes = null;
  let selectedSigIdx = 0;
  let auditSeq = 0;
  let isAuditing = false;
  let revealTimer = 0;

  const announce = (state, code) => {
    window.dispatchEvent(new CustomEvent('esignstate', { detail: { state, code } }));
  };

  function setItemRow(prefix, tone, icon, pill, desc) {
    const ico = $('ico' + prefix);
    const pillEl = $('pill' + prefix);
    const descEl = $('desc' + prefix);
    if (ico) { ico.dataset.tone = tone; ico.textContent = icon; }
    if (pillEl) { pillEl.dataset.tone = tone; pillEl.textContent = pill.charAt(0) + pill.slice(1).toLowerCase().replace('tsa', 'TSA'); }
    if (descEl) descEl.textContent = desc;
  }

  function renderMetaChips(audit, stateGlyph) {
    pdfPreviewMeta.innerHTML = '';
    const chips = [formatFileSize(audit.fileSize)];
    if (audit.pdfVersion) chips.push('PDF ' + audit.pdfVersion);
    if (audit.pageCount) chips.push(audit.pageCount + (audit.pageCount === 1 ? ' page' : ' pages'));
    if (stateGlyph === 'verifying') chips.push('Auditing…');
    else chips.push(audit.signatures.length + (audit.signatures.length === 1 ? ' signature' : ' signatures'));
    chips.forEach(text => {
      const span = document.createElement('span');
      span.className = 'pdf-meta-chip';
      span.textContent = text;
      pdfPreviewMeta.appendChild(span);
    });
  }

  function renderSignatureDetails(sig) {
    if (!sig) {
      certDetails.classList.add('hidden');
      certGrid.innerHTML = '';
      return;
    }
    const fields = [
      ['Signer', sig.signerName],
      ['Issuer / CA', sig.issuerName],
      ['Standard', sig.sigAlgoLabel],
      ['Crypto Verification', sig.cryptoMatchLabel],
      ['Validity Window', sig.validFrom && sig.validTo ? formatUtcDate(sig.validFrom) + ' → ' + formatUtcDate(sig.validTo) : 'Not embedded'],
      ['Serial Number', sig.serialHex || 'Not embedded'],
      ['Signing Time', formatUtcDate(sig.signTime)],
      ['Byte Range Coverage', sig.coverageLabel]
    ];
    if (sig.reason) fields.push(['Reason', sig.reason]);
    if (sig.location) fields.push(['Location', sig.location]);

    certGrid.innerHTML = '';
    fields.forEach(([label, val]) => {
      const box = document.createElement('div');
      box.className = 'cert-field';
      const l = document.createElement('span');
      l.className = 'cert-field-label';
      l.textContent = label;
      const v = document.createElement('span');
      v.className = 'cert-field-val';
      v.textContent = val;
      box.append(l, v);
      certGrid.appendChild(box);
    });
    certDetails.classList.remove('hidden');
  }

  function renderAuditResults(audit, sigIdx) {
    selectedSigIdx = Math.max(0, Math.min(sigIdx || 0, Math.max(0, audit.signatures.length - 1)));
    const isWarnVerdict = !audit.overallPass && audit.signatures.length > 0 && audit.verdictTitle === 'Document Intact, Trust Not Verified';
    const tone = audit.overallPass ? 'pass' : isWarnVerdict ? 'warn' : 'fail';
    const markChar = audit.overallPass ? '\u2713' : isWarnVerdict ? '?' : '\u2715';
    pdfPreviewState.dataset.tone = tone;
    pdfPreviewState.textContent = markChar;
    renderMetaChips(audit);

    verdictBanner.dataset.tone = tone;
    verdictIco.textContent = markChar;
    verdictTitle.textContent = audit.verdictTitle;
    verdictSub.textContent = audit.verdictSub;

    if (!audit.isPdf) {
      sigTabsBar.classList.add('hidden');
      sigTabsBar.innerHTML = '';
      setItemRow('ByteRange', 'fail', '\u2715', 'INVALID', 'Uploaded file does not contain a valid %PDF- header.');
      setItemRow('CertChain', 'fail', '\u2715', 'NONE', 'Cannot parse certificates from a non-PDF file.');
      setItemRow('Timestamp', 'fail', '\u2715', 'NONE', 'No PDF signature timestamp available.');
      renderSignatureDetails(null);
    } else if (!audit.signatures.length) {
      sigTabsBar.classList.add('hidden');
      sigTabsBar.innerHTML = '';
      setItemRow('ByteRange', 'fail', '\u2715', 'UNSIGNED', 'No /ByteRange digital signature dictionary found in this PDF.');
      setItemRow('CertChain', 'fail', '\u2715', 'MISSING', 'No embedded X.509 signing certificate detected.');
      setItemRow('Timestamp', 'fail', '\u2715', 'MISSING', 'No RFC 3161 timestamp or signing date present.');
      renderSignatureDetails(null);
    } else {
      if (audit.signatures.length > 1) {
        sigTabsBar.classList.remove('hidden');
        sigTabsBar.innerHTML = '';
        audit.signatures.forEach((s, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.role = 'tab';
          btn.className = 'sig-tab' + (idx === selectedSigIdx ? ' selected' : '');
          btn.setAttribute('aria-selected', String(idx === selectedSigIdx));
          btn.textContent = `Sig #${idx + 1} · ${s.signerName.slice(0, 18)}`;
          btn.addEventListener('click', () => renderAuditResults(audit, idx));
          sigTabsBar.appendChild(btn);
        });
      } else {
        sigTabsBar.classList.add('hidden');
        sigTabsBar.innerHTML = '';
      }

      const active = audit.signatures[selectedSigIdx];
      const iconFor = t => t === 'pass' ? '\u2713' : t === 'fail' ? '\u2715' : '?';
      setItemRow('ByteRange', active.byteRangeStatus.tone, iconFor(active.byteRangeStatus.tone), active.byteRangeStatus.pill, active.byteRangeStatus.desc);
      setItemRow('CertChain', active.certChainStatus.tone, iconFor(active.certChainStatus.tone), active.certChainStatus.pill, active.certChainStatus.desc);
      setItemRow('Timestamp', active.timestampStatus.tone, iconFor(active.timestampStatus.tone), active.timestampStatus.pill, active.timestampStatus.desc);
      renderSignatureDetails(active);
    }

    hashText.textContent = 'HASH: ' + audit.sha256;
    copyHashBtn.disabled = false;
  }

  function resetToIdle() {
    auditSeq++;
    clearTimeout(revealTimer);
    isAuditing = false;
    currentAudit = null;
    lastLoadedFile = null;
    lastPlainBytes = null;
    selectedSigIdx = 0;

    fileInput.value = '';
    dropzone.classList.remove('has-photo', 'show-actions', 'ps-scanning');
    dropzone.style.minHeight = '';
    pdfPreviewState.dataset.tone = 'muted';
    pdfPreviewState.textContent = '?';
    pdfPreviewName.textContent = '';
    pdfPreviewMeta.innerHTML = '';
    uploadButton.disabled = false;
    uploadButton.innerHTML = UPLOAD_ICON_SVG + 'Upload PDF';
    scanningOverlay.classList.add('hidden');

    sigTabsBar.classList.add('hidden');
    sigTabsBar.innerHTML = '';
    verdictBanner.dataset.tone = 'muted';
    verdictIco.textContent = '?';
    verdictTitle.textContent = 'Awaiting signed PDF';
    verdictSub.textContent = 'Upload a PDF to inspect its byte range, certificate chain, and timestamp locally.';
    setItemRow('ByteRange', 'muted', '?', 'AWAITING', 'Checks whether the document has been altered or modified after signing');
    setItemRow('CertChain', 'muted', '?', 'AWAITING', 'Inspects embedded X.509 signer certificate, issuer, and validity chain');
    setItemRow('Timestamp', 'muted', '?', 'AWAITING', 'Checks embedded RFC 3161 timestamp token and declared signing time');
    renderSignatureDetails(null);

    hashText.textContent = 'HASH: Awaiting PDF upload\u2026';
    copyHashBtn.disabled = true;
    copyHashLabel.textContent = 'Copy';
    removePdfBtn.disabled = true;
    exportCertBtn.disabled = true;

    window.pdfUnlockCancel();
    document.dispatchEvent(new CustomEvent('pdf:reset'));

    // Immediately return the beaver mascot back to start (? -> idle scramble loop)
    announce('idle');
  }

  function clearDropFocus() {
    if (uploadButton && document.activeElement === uploadButton) uploadButton.blur();
    dropzone.classList.remove('show-actions');
  }

  async function handlePdfFile(file) {
    if (!file) return;
    const isPdfType = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    if (!isPdfType) {
      showPopup('Please choose a valid PDF file (.pdf).');
      return;
    }
    if (file.size <= 0) {
      showPopup('This PDF file is empty (0 B).');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      showPopup('PDF file is too large (' + formatFileSize(file.size) + '). Maximum allowed size is 50 MB.');
      return;
    }

    clearDropFocus();
    clearTimeout(revealTimer);
    const seq = ++auditSeq;
    document.dispatchEvent(new CustomEvent('pdf:reset'));
    isAuditing = true;
    currentAudit = null;

    if (!dropzone.classList.contains('has-photo')) {
      dropzone.style.minHeight = Math.max(dropzone.offsetHeight, 260) + 'px';
    }
    dropzone.classList.add('has-photo', 'ps-scanning');
    pdfPreviewState.dataset.tone = 'muted';
    pdfPreviewState.textContent = '\u2026';
    pdfPreviewName.textContent = file.name;
    pdfPreviewMeta.innerHTML = '';
    const sizeChip = document.createElement('span');
    sizeChip.className = 'pdf-meta-chip';
    sizeChip.textContent = formatFileSize(file.size);
    const statusChip = document.createElement('span');
    statusChip.className = 'pdf-meta-chip';
    statusChip.textContent = 'Verifying\u2026';
    pdfPreviewMeta.append(sizeChip, statusChip);

    uploadButton.innerHTML = UPLOAD_ICON_SVG + 'Choose Another PDF';
    uploadButton.disabled = true;
    removePdfBtn.disabled = false;
    exportCertBtn.disabled = true;
    copyHashBtn.disabled = true;
    scanningOverlay.classList.remove('hidden');

    sigTabsBar.classList.add('hidden');
    verdictBanner.dataset.tone = 'warn';
    verdictIco.textContent = '\u2026';
    verdictTitle.textContent = 'Verifying digital signature\u2026';
    verdictSub.textContent = 'Computing SHA-256 digest and inspecting PKCS#7 /ByteRange integrity locally.';
    setItemRow('ByteRange', 'muted', '\u2026', 'CHECKING', 'Hashing signed byte ranges\u2026');
    setItemRow('CertChain', 'muted', '\u2026', 'CHECKING', 'Parsing embedded X.509 certificates\u2026');
    setItemRow('Timestamp', 'muted', '\u2026', 'CHECKING', 'Checking RFC 3161 timestamp token\u2026');
    renderSignatureDetails(null);
    hashText.textContent = 'HASH: Computing SHA-256\u2026';

    const tStart = performance.now();
    announce('auditing');

    let audit;
    let plain = null;
    try {
      const unlocked = await window.pdfUnlock(file);
      if (seq !== auditSeq) return;
      if (unlocked.cancelled) { resetToIdle(); return; }
      plain = unlocked.bytes;
      lastLoadedFile = file;
      lastPlainBytes = plain;
      document.dispatchEvent(new CustomEvent('pdf:start', { detail: { file, plain } }));
      audit = await auditPdfFile(file, plain);
    } catch (err) {
      if (seq !== auditSeq) return;
      audit = {
        fileName: file.name,
        fileSize: file.size,
        isPdf: false,
        pdfVersion: null,
        pageCount: 0,
        sha256: 'unavailable',
        signatures: [],
        overallPass: false,
        verdictTitle: 'Audit Error',
        verdictSub: err && err.message ? err.message : 'Unable to read this PDF file.'
      };
    }
    if (seq !== auditSeq) return;

    // Pass real SHA-256 prefix into the beaver lock-in sequence while it finishes verifying
    const prefix = /^[0-9a-f]{8}/i.test(audit.sha256) ? audit.sha256.slice(0, 8).toUpperCase() : undefined;
    if (prefix) window.dispatchEvent(new CustomEvent('esignstate', { detail: { state: 'auditing', code: prefix } }));

    // Let the scramble + left-to-right lock-in animation complete smoothly before revealing verdict
    const minDuration = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 200 : 2550;
    const waitMs = Math.max(0, minDuration - (performance.now() - tStart));
    revealTimer = setTimeout(() => {
      if (seq !== auditSeq) return;
      currentAudit = audit;
      // Keep the verifying overlay until the preview has finished drawing too
      document.addEventListener('pdf:rendered', () => {
        if (seq !== auditSeq) return;
        isAuditing = false;
        if (pointerInside) dropzone.classList.add('actions-hold');
        dropzone.classList.remove('ps-scanning', 'show-actions');
        scanningOverlay.classList.add('hidden');
        uploadButton.disabled = false;
      }, { once: true });
      renderAuditResults(audit, Math.max(0, audit.signatures.length - 1));
      document.dispatchEvent(new CustomEvent('pdf:done', { detail: { file, audit, plain } }));
      announce(audit.overallPass ? 'verified' : 'failed', prefix);
    }, waitMs);
  }

  /* Dropzone click & drag-and-drop wiring (copied from Photo Studio & Signature Clean-up) */
  const narrowMQ = window.matchMedia('(max-width: 1024px)');
  const touchMQ = window.matchMedia('(hover: none), (pointer: coarse)');
  const isTouchCompact = () => narrowMQ.matches && touchMQ.matches;

  uploadButton.addEventListener('click', e => {
    e.stopPropagation();
    if (isAuditing) return;
    fileInput.click();
  });
  dropzone.addEventListener('click', e => {
    if (e.target.closest('#uploadButton, #scanningOverlay')) return;
    if (isAuditing) return;
    if (dropzone.classList.contains('has-photo')) {
      if (isTouchCompact()) return;
      if (touchMQ.matches) { dropzone.classList.toggle('show-actions'); return; }
    }
    fileInput.click();
  });
  fileInput.addEventListener('change', () => {
    const f = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (f) handlePdfFile(f);
  });

  let dragDepth = 0;
  // Do not pop the hover actions under a mouse that is already resting on the box
  let pointerInside = false;
  ['mouseenter', 'mousemove', 'dragover', 'drop'].forEach(t => dropzone.addEventListener(t, () => { pointerInside = true; }));
  dropzone.addEventListener('mouseleave', () => { pointerInside = false; dropzone.classList.remove('actions-hold'); });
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
      
  const isFileDrag = e => !!e.dataTransfer && (!e.dataTransfer.types || Array.from(e.dataTransfer.types).includes('Files'));
  const dragBlocked = () => { const m = document.getElementById('noticeModal'); return isAuditing || !!(m && !m.hidden); };
  const onDragOver = e => {
    e.preventDefault();
    if (!isFileDrag(e)) return;
    if (dragBlocked()) stopDragFx(true); else playDragFx();
  };
  dropzone.addEventListener('dragenter', e => { if (isFileDrag(e)) dragDepth++; onDragOver(e); });
  dropzone.addEventListener('dragover', onDragOver);
  dropzone.addEventListener('dragleave', e => {
    e.preventDefault();
    if (!isFileDrag(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (e.relatedTarget ? !dropzone.contains(e.relatedTarget) : !dragDepth) stopDragFx();
  });
  window.addEventListener('drop', () => { dragDepth = 0; stopDragFx(false, true); });
  window.addEventListener('dragend', () => { dragDepth = 0; stopDragFx(); });
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    dragDepth = 0;
    stopDragFx(false, true);
    if (isAuditing) return;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handlePdfFile(f);
  });

  /* Touch-compact button placement under dropzone (matching Photo Studio) */
  let lastCompact = null, lastHas = null, layoutBusy = false;
  function syncDropExtras() {
    if (layoutBusy || !dropPanel || !dropActions || !dropExtrasActions) return;
    const compact = isTouchCompact();
    const has = dropzone.classList.contains('has-photo');
    if (compact === lastCompact && has === lastHas) return;
    layoutBusy = true; lastCompact = compact; lastHas = has;
    try {
      dropPanel.classList.toggle('touch-compact', compact);
      if (compact) dropzone.classList.remove('show-actions');
      const host = compact && has ? dropExtrasActions : dropActions;
      if (uploadButton.parentElement !== host) host.appendChild(uploadButton);
    } finally { layoutBusy = false; }
  }
  new MutationObserver(syncDropExtras).observe(dropzone, { attributes: true, attributeFilter: ['class'] });
  [narrowMQ, touchMQ].forEach(mq => (mq.addEventListener ? mq.addEventListener('change', syncDropExtras) : mq.addListener(syncDropExtras)));
  window.addEventListener('resize', syncDropExtras);
  syncDropExtras();

  /* Copy SHA-256 hash */
  copyHashBtn.addEventListener('click', async () => {
    if (!currentAudit || !currentAudit.sha256) return;
    try {
      await navigator.clipboard.writeText(currentAudit.sha256);
      copyHashLabel.textContent = 'Copied!';
    } catch (_) {
      copyHashLabel.textContent = 'Press Ctrl+C';
    }
    setTimeout(() => { copyHashLabel.textContent = 'Copy'; }, 1800);
  });

  /* Remove PDF -> return everything & beaver to start */
  removePdfBtn.addEventListener('click', resetToIdle);

  window.__esignAudit = auditPdfFile;
  window.__esignRoots = TRUSTED_ROOT_SHA256;
})();
