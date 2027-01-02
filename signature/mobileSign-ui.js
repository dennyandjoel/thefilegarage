/* ===== Front-end only: theme, hint, status colours, and the beaver. The signing backend above is untouched. ===== */
(function () {
  // theme switch (same control as the FileGarage site)
  var tt = document.getElementById('themeToggle');
  function setDark(on) { document.body.classList.toggle('dark', on); tt.setAttribute('aria-checked', on ? 'true' : 'false'); }
  tt.addEventListener('click', function () { setDark(!document.body.classList.contains('dark')); });
  try { if (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) setDark(true); } catch (e) {}


  // colour the status chip and the message from the text the backend writes
  function watch(id, fn) {
    var n = document.getElementById(id); if (!n) return;
    var run = function () { n.setAttribute('data-state', fn(n.textContent || '')); };
    new MutationObserver(run).observe(n, { childList: true, characterData: true, subtree: true }); run();
  }
  // the backend writes "✍️ <label>" into the title; drop the hand emoji (no backend change)
  var pt = document.getElementById('padTitle');
  function stripHand() { var s = pt.textContent, n = s.replace(/^\s*\u270D\uFE0F?\s*/, ''); if (n !== s) pt.textContent = n; }
  new MutationObserver(stripHand).observe(pt, { childList: true, characterData: true, subtree: true }); stripHand();

  // full-screen "Sent!" screen: slides up, a different beaver jumps for joy (legs + both paws up), 5s countdown, then closes
  var sentShown = false;
  function jumpBeaver() {
    var svg = document.getElementById('cjSvg'); if (!svg) return;
    var $ = function (s) { return svg.querySelector(s); };
    var el = { body: $('#cjBody'), tail: $('#cjTail'), ears: $('#cjEars'), face: $('#cjFace'), shadow: $('#cjShadow'),
      legL: $('#cjLegL'), legR: $('#cjLegR'), footL: $('#cjFootL'), footR: $('#cjFootR'),
      armL: $('#cjArmL'), armR: $('#cjArmR'), pawL: $('#cjPawL'), pawR: $('#cjPawR'),
      browL: $('#cjBrowL'), browR: $('#cjBrowR'), pupL: $('#cjPupL'), pupR: $('#cjPupR'),
      eyes: $('#cjEyes'), happy: $('#cjHappy'), mouth: $('#cjMouth'), smile: $('#cjSmile') };
    var T = 1.5, G = 563;                                   // hop length (s), foot-centre height when standing
    var EASE = { io: function (u) { return u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; }, out: function (u) { return 1 - (1 - u) * (1 - u); },
      inn: function (u) { return u * u; }, back: function (u) { var c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); }, lin: function (u) { return u; } };
    function track(keys) { return function (t) {
      if (t <= keys[0][0]) return keys[0][1];
      for (var i = 1; i < keys.length; i++) if (t <= keys[i][0]) { var a = keys[i - 1], b = keys[i]; return a[1] + (b[1] - a[1]) * EASE[b[2] || 'lin']((t - a[0]) / (b[0] - a[0])); }
      return keys[keys.length - 1][1]; }; }
    var clamp = function (v) { return Math.max(0, Math.min(1, v)); }, lerp = function (a, b, k) { return a + (b - a) * k; };
    var smooth = function (a, b, t) { var u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
    // crouch, spring up off the ground, float, drop, squat on landing, stand and cheer
    var dyT = track([[0, 0], [.3, 26, 'io'], [.38, 26], [.66, -104, 'out'], [1.0, 16, 'inn'], [1.14, 0, 'out'], [T, 0]]);
    var armT = track([[0, 1], [.26, .05, 'io'], [.38, .05], [.54, 1, 'back'], [T, 1]]);   // arms swing down for the crouch, then are flung up
    var rotT = track([[0, 0], [.4, 0], [.6, -6, 'io'], [.82, 6, 'io'], [1.0, 0, 'io'], [T, 0]]);
    var SH = [[78, 305], [388, 305]], UP = [[22, 86], [446, 86]], DN = [[58, 448], [410, 448]];
    function arm(i, a, t) {
      var side = i ? 1 : -1, w = a * (Math.sin(t * 16 + i * 2) * 7), px = lerp(DN[i][0], UP[i][0], a) + side * w * .4, py = lerp(DN[i][1], UP[i][1], a) + w;
      var mx = (SH[i][0] + px) / 2 + side * (26 + 10 * a), my = (SH[i][1] + py) / 2;
      return { d: 'M' + SH[i][0] + ',' + SH[i][1] + ' Q' + (2 * mx - (SH[i][0] + px) / 2).toFixed(1) + ',' + (2 * my - (SH[i][1] + py) / 2).toFixed(1) + ' ' + px.toFixed(1) + ',' + py.toFixed(1),
               tf: 'translate(' + px.toFixed(1) + ' ' + py.toFixed(1) + ') rotate(' + lerp(180, side * 14 + side * Math.sin(t * 16 + i * 2) * 8 * a, a).toFixed(1) + ')' };
    }
    function leg(el_, foot, x, fx, dy, ext, crouch, side) {
      var hipY = 522 + dy, fy = Math.min(G, G + dy + ext);
      var bend = 20 * crouch * side;                                        // knees push outward in the squat
      el_.setAttribute('d', 'M' + x + ',' + hipY.toFixed(1) + ' Q' + (x + bend).toFixed(1) + ',' + ((hipY + fy) / 2).toFixed(1) + ' ' + fx + ',' + fy.toFixed(1));
      var air = clamp((G - fy) / 30);
      foot.setAttribute('cy', fy.toFixed(1)); foot.setAttribute('rx', (side < 0 ? 34 : 39) - 5 * air); foot.setAttribute('ry', 17 + 5 * air);
      foot.setAttribute('transform', 'rotate(' + (side * 8 * air).toFixed(1) + ' ' + fx + ' ' + fy.toFixed(1) + ')');
      return fy;
    }
    function render(t) {
      var dy = dyT(t), a = armT(t), crouch = clamp(dy / 26), up = clamp(-dy / 100);
      var ext = 14 * smooth(.3, .44, t) * (1 - smooth(.92, 1.04, t));
      var h = clamp(-dy / 26);                                              // airborne amount
      var sx = 1 + .07 * crouch - .04 * up, sy = 1 - .08 * crouch + .06 * up;
      el.body.setAttribute('transform', 'translate(0 ' + dy.toFixed(2) + ') rotate(' + rotT(t).toFixed(2) + ' 232 300) translate(232 537) scale(' + sx.toFixed(3) + ' ' + sy.toFixed(3) + ') translate(-232 -537)');
      var fyL = leg(el.legL, el.footL, 150, 143, dy, ext, crouch, -1); leg(el.legR, el.footR, 262, 266, dy, ext, crouch, 1);
      var air = clamp((G - fyL) / 60);
      el.shadow.setAttribute('transform', 'translate(232 580) scale(' + (1 - .45 * air).toFixed(3) + ') translate(-232 -580)'); el.shadow.setAttribute('opacity', (1 - .55 * air).toFixed(2));
      var L = arm(0, a, t), R = arm(1, a, t);
      el.armL.setAttribute('d', L.d); el.armR.setAttribute('d', R.d); el.pawL.setAttribute('transform', L.tf); el.pawR.setAttribute('transform', R.tf);
      el.eyes.setAttribute('opacity', (1 - h).toFixed(2)); el.happy.setAttribute('opacity', h.toFixed(2)); el.mouth.setAttribute('opacity', clamp(h * 1.3).toFixed(2)); el.smile.setAttribute('opacity', (1 - clamp(h * 1.3)).toFixed(2));
      el.pupL.setAttribute('cy', 122 - 2 * crouch); el.pupR.setAttribute('cy', 122 - 2 * crouch);
      var br = -9 * a - 4 * h;
      el.browL.setAttribute('transform', 'translate(0 ' + br.toFixed(1) + ') rotate(-6 133 78)'); el.browR.setAttribute('transform', 'translate(0 ' + br.toFixed(1) + ') rotate(6 279 77)');
      var ht = 'translate(0 ' + (-3 * up).toFixed(1) + ') rotate(' + (rotT(t) * -.6).toFixed(2) + ' 232 260)';
      el.face.setAttribute('transform', ht); el.ears.setAttribute('transform', 'translate(0 ' + (-5 * up + 3 * Math.sin(t * 18)).toFixed(1) + ')');
      el.tail.setAttribute('transform', 'rotate(' + (Math.sin(t * 20) * 11 * (.3 + h)).toFixed(1) + ' 386 320)');
    }
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { render(.62); return; }
    var t0 = performance.now();
    (function frame(now) { render(((now - t0) / 1000) % T); requestAnimationFrame(frame); })(t0);
  }

  function showSent() {
    if (sentShown) return; sentShown = true;
    var ov = document.getElementById('sentOv');
    ov.setAttribute('aria-hidden', 'false'); document.body.classList.add('sent-open');
    requestAnimationFrame(function () { requestAnimationFrame(function () { ov.classList.add('on'); }); });
    jumpBeaver();
    var n = 5, secs = document.getElementById('sentSecs'), unit = document.getElementById('sentUnit'), line = document.getElementById('sentCount');
    var iv = setInterval(function () {
      n--;
      if (n > 0) { secs.textContent = n; unit.textContent = n === 1 ? 'second' : 'seconds'; return; }
      clearInterval(iv);
      try { window.close(); } catch (e) {}
      setTimeout(function () { line.textContent = 'All done. You can close this tab now.'; }, 400);   // browsers only let a page close itself if a script opened it
    }, 1000);
  }

  // beaver moods: signature sent -> happy; cleared afterwards -> surprised, then back to nagging
  var happy = false;
  function mood(has) { if (has === happy) return; happy = has; window.dispatchEvent(new CustomEvent('sigstate', { detail: { has: has } })); }
  document.getElementById('clearBtn').addEventListener('click', function () { mood(false); });
  new MutationObserver(function () { if (/✅|sent/i.test(document.getElementById('msg').textContent || '')) showSent(); })
    .observe(document.getElementById('msg'), { childList: true, characterData: true, subtree: true });

  watch('status', function (s) { return /⚠|❌|no session/i.test(s) ? 'warn' : /connected/i.test(s) ? 'ok' : ''; });
  watch('msg', function (s) { return /✅|sent/i.test(s) ? 'ok' : /❌|⚠|failed|no session/i.test(s) ? 'err' : ''; });
})();

/* ===== Beaver: copied from the FileGarage signature page (nag / happy / surprise moods) ===== */
/* Beaver mascot: "sign here!" clipboard animation.
   - nag mood: presents the clipboard, taps the signature line, gets frustrated, relaxes, repeats (7.2s loop)
   - happy mood: signature loaded -> happy double nod, THEN the signature appears on the pad, paw pump, idle
   - surprise mood: signature removed -> head shake in surprise, then back to the impatient nag loop
   Switching moods is cross-faded; the page fires  window 'sigstate' {detail:{has:boolean}}  events. */
(function () {
  const svg = document.getElementById('beaver');
  if (!svg) return;
  const $ = s => svg.querySelector(s);
  const el = {
    face: $('#face'), ears: $('#ears'), tail: $('#tail'), footL: $('#footL'), footR: $('#footR'),
    armL: $('#armL'), armR: $('#armR'), clip: $('#clip'), pawL: $('#pawL'), pawR: $('#pawR'),
    browL: $('#browLg'), browR: $('#browRg'), pupL: $('#pupL'), pupR: $('#pupR'),
    lidL: $('#lidL'), lidR: $('#lidR'), lashL: $('#lashL'), lashR: $('#lashR'),
    mouth: $('#mouth'), chin: $('#chin'), anger: $('#anger'), sigInk: $('#sigInk'),
    puffs: Array.from(svg.querySelectorAll('#puffs circle'))
  };

  const T = 7.2;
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
          return v0 + (v1 - v0) * EASE[e || 'lin']((t - t0) / (t1 - t0));
        }
      }
      return keys[keys.length - 1][1];
    };
  }
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = EASE.io;
  const win = (t, a, b) => { const u = (t - a) / (b - a); return u <= 0 || u >= 1 ? 0 : Math.sqrt(Math.sin(Math.PI * u)); };

  /* ---------------- geometry ---------------- */
  const SH_L = [78, 305], SH_R = [388, 305];
  const wp = P => {
    const a = P.cr * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return (lx, ly) => [P.cx + (lx * c - ly * s) * P.cs, P.cy + (lx * s + ly * c) * P.cs];
  };
  // elbow always sits below + outside the shoulder->paw line (never flips, so no "M" shapes)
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
    lash.setAttribute('opacity', clamp01((c - .55) / .35));
  }
  const MOUTH_SMILE = [146, 222, 150, 246, 178, 254, 210, 248, 242, 254, 272, 246, 276, 222];
  const MOUTH_FROWN = [150, 256, 160, 238, 186, 234, 210, 234, 234, 234, 260, 238, 270, 256];
  const CHIN_SMILE = [165, 292, 190, 306, 232, 306, 256, 288];
  const CHIN_FROWN = [165, 304, 190, 294, 232, 294, 256, 302];
  const mix = (a, b, m) => a.map((v, i) => (v + (b[i] - v) * m).toFixed(1));
  const mouthD = m => { const p = mix(MOUTH_SMILE, MOUTH_FROWN, m); return `M${p[0]},${p[1]} C${p[2]},${p[3]} ${p[4]},${p[5]} ${p[6]},${p[7]} C${p[8]},${p[9]} ${p[10]},${p[11]} ${p[12]},${p[13]}`; };
  const chinD = m => { const p = mix(CHIN_SMILE, CHIN_FROWN, m); return `M${p[0]},${p[1]} C${p[2]},${p[3]} ${p[4]},${p[5]} ${p[6]},${p[7]}`; };

  /* ---------------- "nag" mood: 7.2s loop ---------------- */
  const nLift = track([[0, 0], [.12, 0], [.75, 1, 'back'], [5.5, 1], [6.2, 0, 'io'], [T, 0]]);
  const nReach = track([[0, 0], [.8, 0], [1.15, 1, 'io'], [5.45, 1], [5.85, 0, 'io'], [T, 0]]);
  const nAng = track([[0, 0], [2.0, 0], [2.9, .35, 'io'], [3.3, .6, 'io'], [4.1, 1, 'io'], [5.4, 1], [5.9, 0, 'io'], [T, 0]]);
  const nRaise = track([[0, 0], [.2, 0], [.7, 1, 'io'], [1.9, 1], [2.5, .4, 'io'], [3.0, 0, 'io'], [T, 0]]);
  const nSkep = track([[0, 0], [1.9, 0], [2.3, 1, 'io'], [2.9, 1], [3.2, 0, 'io'], [T, 0]]);
  const nLook = track([[0, 0], [.9, 0], [1.0, 1], [1.75, 1], [2.0, 0, 'io'], [3.0, 0], [3.1, .6], [5.4, .6], [5.9, 0, 'io'], [T, 0]]);
  const nRot = track([[0, 0], [1.0, 3, 'io'], [2.0, 6, 'io'], [2.8, 2, 'io'], [3.8, -2, 'io'], [5.3, -2], [5.9, 0, 'io'], [T, 0]]);
  const nTy = track([[0, 0], [.75, -2, 'io'], [2.4, -2], [3.2, 3, 'io'], [5.3, 5], [5.9, 0, 'io'], [T, 0]]);
  // a polite pair of taps, then a rising run of angrier ones
  const TAPS = [1.05, 1.55, 3.0, 3.42, 3.76, 4.04, 4.28, 4.49, 4.68, 4.85, 5.0, 5.14];
  function contactAt(t) {
    let m = 0;
    for (let i = 0; i < TAPS.length; i++) {
      const prev = i ? TAPS[i - 1] : -9, next = i < TAPS.length - 1 ? TAPS[i + 1] : 99;
      const w = Math.min(.1, (TAPS[i] - prev) * .45, (next - TAPS[i]) * .45);
      const d = Math.abs(t - TAPS[i]);
      if (d < w) m = Math.max(m, 1 - d / w);
    }
    return m;
  }
  const NAG_BLINKS = [.3, 2.45, 6.95];
  const blinkAt = (t, list) => list.reduce((m, b) => { const d = Math.abs(t - b); return Math.max(m, d < .09 ? 1 - d / .09 : 0); }, 0);

  const KEYS = ['cx', 'cy', 'cs', 'cr', 'lx', 'ly', 'rx', 'ry', 'lHs', 'rHs', 'hRot', 'hTx', 'hTy', 'bLy', 'bLa', 'bRy', 'bRa',
    'pupX', 'pupY', 'lid', 'mouth', 'anger', 'tail', 'fL', 'fR', 'puff', 'sig', 'blink'];
  const base = () => { const o = {}; KEYS.forEach(k => { o[k] = 0; }); return o; };

  function nagParams(t) {
    const lift = nLift(t), reach = nReach(t), ang = nAng(t), con = contactAt(t);
    const rage = win(t, 4.3, 5.5);
    const P = base();
    P.cx = 232 + Math.sin(t * 38) * 1.8 * rage * lift;
    P.cy = lerp(452, 406, lift) + 3 * con * reach * lift;
    P.cs = lerp(.86, 1, lift) * (1 + .05 * ang * lift);
    P.cr = lerp(5, -1.5, lift) + Math.sin(t * 41) * 2.4 * rage * lift - 2.6 * con * reach * lift;
    const w = wp(P);
    const L = w(-72, 10), H = w(72, 10), hov = w(-6, 30 - 8 * ang), ln = w(-16, 52);
    P.lx = L[0]; P.ly = L[1];
    P.rx = lerp(H[0], lerp(hov[0], ln[0], con), reach);
    P.ry = lerp(H[1], lerp(hov[1], ln[1], con), reach);
    P.lHs = .6; P.rHs = lerp(.6, .8, reach);
    P.hRot = nRot(t);
    P.hTx = Math.sin(t * 37) * 1.6 * rage;
    P.hTy = nTy(t) + Math.abs(Math.sin(t * 30)) * 1.2 * rage;
    const raise = nRaise(t), skep = nSkep(t);
    P.bLy = -8 * raise - 9 * skep + 5 * ang;
    P.bLa = 17 * ang;
    P.bRy = -8 * raise + 5 * ang;
    P.bRa = -17 * ang;
    const look = nLook(t);
    P.pupX = Math.sin(t * 2.2) * 1.5 * (1 - look);
    P.pupY = lerp(-1, 9, look);
    P.lid = .22 * ang;
    P.mouth = ang;
    P.anger = clamp01((ang - .7) / .3) * (.65 + .35 * Math.sin(t * 16));
    P.tail = Math.sin(t * 28) * 10 * win(t, 4.5, 5.5);
    P.fL = -6 * Math.max(0, Math.sin(t * 22)) * rage;
    P.fR = -6 * Math.max(0, -Math.sin(t * 22)) * rage;
    P.puff = 0;
    P.sig = 0;
    P.blink = blinkAt(t, NAG_BLINKS);
    return P;
  }

  /* ---------------- "happy" mood: signature received ---------------- */
  const HN = .95;   // double happy nod; the signature only appears once it is over
  const hDraw = track([[0, 0], [HN, 0], [HN + .9, 1, 'io'], [99, 1]]);
  const hSettle = track([[0, 0], [1.6, 0], [3.2, 1, 'io'], [99, 1]]);
  const hRot = track([[0, 0], [HN, 0], [1.15, -7, 'io'], [1.5, 5, 'io'], [1.9, 0, 'io'], [2.3, -4, 'io'], [3.0, 0, 'io'], [99, 0]]);
  const hTy = track([[0, 0], [.2, 11, 'io'], [.45, -1, 'io'], [.7, 10, 'io'], [HN, 0, 'io'], [2.2, 0], [2.4, -3, 'io'], [2.7, 0, 'io'], [99, 0]]);
  const hBrow = track([[0, 0], [.15, 1], [1.9, 1], [2.8, .25, 'io'], [99, .25]]);
  const hMouth = track([[0, 0], [.2, -.45, 'io'], [3.2, -.3, 'io'], [99, -.3]]);
  const hPupY = track([[0, 4], [.2, 8], [HN, 8], [1.3, -1, 'io'], [99, -1]]);
  const PUMP = [368, 214];
  function happyParams(s) {
    const P = base();
    const draw = hDraw(s), settle = hSettle(s);
    P.cx = 232;
    P.cy = lerp(404, 412, settle) + (s > 3.6 ? Math.sin(s * 1.8) * 1.5 : 0);
    P.cs = lerp(1.02, .96, settle);
    P.cr = lerp(-1.5, 0, settle);
    const w = wp(P);
    const L = w(-72, 10), H = w(72, 10), W = w(-26 + 66 * draw, 52 - 6 * Math.sin(draw * Math.PI * 5));
    P.lx = L[0]; P.ly = L[1];
    let R;
    if (s < 1.85) R = W;
    else if (s < 2.25) { const u = ease((s - 1.85) / .4); R = [lerp(W[0], PUMP[0], u), lerp(W[1], PUMP[1], u)]; }
    else if (s < 3.1) R = [PUMP[0], PUMP[1] + Math.sin((s - 2.25) * 14) * 7];
    else if (s < 3.6) { const u = ease((s - 3.1) / .5); R = [lerp(PUMP[0], H[0], u), lerp(PUMP[1], H[1], u)]; }
    else R = H;
    P.rx = R[0]; P.ry = R[1];
    P.lHs = .6; P.rHs = s > 2.05 && s < 3.4 ? .5 : .6;
    P.hRot = hRot(s) + (s > 3.6 ? Math.sin(s * 1.1) * 1.6 * clamp01((s - 3.6)) : 0);
    P.hTy = hTy(s);
    const br = hBrow(s);
    P.bLy = -11 * br; P.bRy = -11 * br;
    P.pupX = s > 3.6 ? Math.sin(s * .9) * 3 : 0;
    P.pupY = hPupY(s);
    P.lid = Math.max(.34 * win(s, 0, HN), .38 * win(s, 2.1, 3.3));   // happy squint while nodding
    P.mouth = hMouth(s);
    P.tail = Math.sin(s * 18) * 9 * Math.max(.6 * win(s, 0, HN), win(s, 1.9, 4.2));
    P.sig = draw;
    const bp = (((s - 2.5) % 3.4) + 3.4) % 3.4;
    P.blink = s > 1.2 && bp < .18 ? 1 - Math.abs(bp - .09) / .09 : 0;
    return P;
  }

  /* ---------------- "surprise" mood: signature removed ---------------- */
  const SD = 1.15, NAG_RESUME = .8;   // shake length; the nag loop resumes just before its first tap
  function surpriseParams(s) {
    const P = nagParams(.75);          // clipboard held up, paw hovering
    const env = clamp01(s / .08) * (1 - clamp01((s - .8) / .35));
    const jolt = Math.max(0, 1 - s / .22);
    P.sig = 0;
    P.hRot = Math.sin(s * 26) * 10 * env;
    P.hTx = Math.sin(s * 26) * 4 * env;
    P.hTy = -7 * jolt;
    P.bLy = P.bRy = -14 * clamp01(s / .1) * (1 - clamp01((s - .9) / .25));
    P.bLa = P.bRa = 0;
    P.pupX = Math.sin(s * 26) * -2 * env; P.pupY = -2;
    P.lid = 0; P.blink = 0;
    P.mouth = .55 * clamp01(s / .1) * (1 - clamp01((s - .9) / .25));
    P.cy += -4 * jolt;
    return P;
  }

  /* ---------------- apply a parameter set to the SVG ---------------- */
  function apply(P) {
    const ht = `translate(${P.hTx.toFixed(2)} ${P.hTy.toFixed(2)}) rotate(${P.hRot.toFixed(2)} 232 260)`;
    el.face.setAttribute('transform', ht);
    el.ears.setAttribute('transform', ht);
    el.clip.setAttribute('transform', `translate(${P.cx.toFixed(2)} ${P.cy.toFixed(2)}) rotate(${P.cr.toFixed(2)}) scale(${P.cs.toFixed(3)})`);
    el.armL.setAttribute('d', armPath(SH_L[0], SH_L[1], P.lx, P.ly, 115, -1, P.lHs));
    el.armR.setAttribute('d', armPath(SH_R[0], SH_R[1], P.rx, P.ry, 110, 1, P.rHs));
    el.pawL.setAttribute('transform', `translate(${P.lx.toFixed(2)} ${P.ly.toFixed(2)})`);
    el.pawR.setAttribute('transform', `translate(${P.rx.toFixed(2)} ${P.ry.toFixed(2)})`);
    el.browL.setAttribute('transform', `translate(0 ${P.bLy.toFixed(2)}) rotate(${P.bLa.toFixed(2)} 133 78)`);
    el.browR.setAttribute('transform', `translate(0 ${P.bRy.toFixed(2)}) rotate(${P.bRa.toFixed(2)} 279 77)`);
    const c = Math.max(P.lid, P.blink);
    setEye(el.lidR, el.lashR, 268, 126, 27, c);
    setEye(el.lidL, el.lashL, 146, 126, 36, P.blink);
    // the big left eye only blinks / squints a touch less than the small one so both read as one expression
    if (P.lid > 0) setEye(el.lidL, el.lashL, 146, 126, 36, Math.max(P.lid, P.blink));
    el.pupL.setAttribute('transform', `translate(${P.pupX.toFixed(2)} ${P.pupY.toFixed(2)})`);
    el.pupR.setAttribute('transform', `translate(${(P.pupX * .7).toFixed(2)} ${(P.pupY * .7).toFixed(2)})`);
    el.mouth.setAttribute('d', mouthD(P.mouth));
    el.chin.setAttribute('d', chinD(P.mouth));
    el.anger.setAttribute('opacity', P.anger.toFixed(3));
    el.anger.setAttribute('transform', `translate(404 52) scale(${(.9 + .25 * P.anger).toFixed(2)})`);
    el.tail.setAttribute('transform', `rotate(${P.tail.toFixed(2)} 386 320)`);
    el.footL.setAttribute('transform', `translate(0 ${P.fL.toFixed(2)})`);
    el.footR.setAttribute('transform', `translate(0 ${P.fR.toFixed(2)})`);
    const u = P.puff;
    el.puffs.forEach((p, i) => {
      p.setAttribute('cx', (228 + i * 10 - u * (26 + 10 * i)).toFixed(1));
      p.setAttribute('cy', (314 + u * (18 + 14 * i)).toFixed(1));
      p.setAttribute('r', (5 + 5 * u + i * 1.5).toFixed(1));
      p.setAttribute('opacity', (u > 0 ? (1 - u) * .9 : 0).toFixed(3));
    });
    el.sigInk.setAttribute('stroke-dashoffset', (1 - P.sig).toFixed(3));
    el.sigInk.setAttribute('opacity', P.sig > .001 ? 1 : 0);
  }

  /* ---------------- mood switching + loop ---------------- */
  let mood = 'nag', nagOff = 0, start = performance.now(), last = null, blend = null, visible = true;
  function setMood(m) {
    blend = last ? { from: Object.assign({}, last), t0: performance.now() } : null;
    mood = m; start = performance.now(); if (m !== 'nag') nagOff = 0;
  }
  window.addEventListener('sigstate', e => {
    const has = !!(e.detail && e.detail.has);
    if (has) { if (mood !== 'happy') setMood('happy'); }
    else if (mood === 'happy') setMood('surprise');   // removed: shake the head, then back to nagging
  });
  function compute(now) {
    let el_ = (now - start) / 1000;
    if (mood === 'surprise' && el_ > SD) { setMood('nag'); nagOff = NAG_RESUME; el_ = 0; }
    if (mood === 'nag' && last && !blend && nagOff && el_ > 0) { /* keep offset for the whole loop */ }
    const P = mood === 'nag' ? nagParams((el_ + nagOff) % T) : mood === 'surprise' ? surpriseParams(el_) : happyParams(el_);
    if (blend) {
      const e = ease(Math.min(1, (now - blend.t0) / 350));
      KEYS.forEach(k => { P[k] = lerp(blend.from[k], P[k], e); });
      if (e >= 1) blend = null;
    }
    last = P;
    return P;
  }

  const q = new URLSearchParams(location.search);
  window.__beaver = { nag: t => apply(nagParams(t)), happy: s => apply(happyParams(s)), surprise: s => apply(surpriseParams(s)) };
  if (q.has('t')) {                                            // freeze a frame (testing): ?t=3.2  or  ?t=h1.5
    const v = q.get('t');
    if (v[0] === 'h') apply(happyParams(parseFloat(v.slice(1)))); else if (v[0] === 's') apply(surpriseParams(parseFloat(v.slice(1)))); else apply(nagParams(parseFloat(v)));
    return;
  }
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(nagParams(2.0)); return; }
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(svg);
  (function frame(now) {
    if (visible) apply(compute(now));
    requestAnimationFrame(frame);
  })(performance.now());
})();
