/* ---- shell behaviour (theme toggle, "More tools" menu, mobile drawer, coffee card): same as the photo studio ---- */
      const themeToggle = document.getElementById('themeToggle');
      themeToggle.setAttribute('aria-checked', String(document.body.classList.contains('dark')));
      themeToggle.addEventListener('click', e => {
        const dark = document.body.classList.toggle('dark');
        document.documentElement.classList.toggle('dark', dark);
        document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
        e.currentTarget.setAttribute('aria-checked', String(dark));
        try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (_) { /* storage unavailable */ }
      });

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
        tlMenu.classList.toggle('open', open);
        tlMore.setAttribute('aria-expanded', String(open));
        if (!open) clearTlSubs();
      };
      const psUnpinTl = () => { tlPinned = false; setTlOpen(false); };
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

/* QR code generator (qrcode-generator 1.4.4, MIT, Kazuhiko Arase) inlined so the mobile tab needs no CDN */
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));


/* ================================================================
   SIGNATURE CLEAN-UP STUDIO  (logic ported from the legacy Tab 2)
   ================================================================ */
const $ = id => document.getElementById(id);
let sigOriginalImage = null;      // HTMLImageElement of the raw upload / drawing
let sigInkColor = "#0000ff";
let sigCleanedDataUrl = null;
let sigCleanedExt = "png";
let sigExportRefreshTimer = null;
let sigProcessVersion = 0;
let sigBusy = false;
let sigFormat = "png";

/* ---------- popup (same pattern as the photo studio) ---------- */
const camPopup = $("camPopup");
function showPopup(msg) { $("camPopupMsg").textContent = msg; camPopup.classList.add("on"); }
$("camPopupOk").addEventListener("click", () => camPopup.classList.remove("on"));
camPopup.addEventListener("click", e => { if (e.target === camPopup) camPopup.classList.remove("on"); });

function announceSignature(has) { window.dispatchEvent(new CustomEvent("sigstate", { detail: { has } })); }

/* ---------- switches (toggle buttons) + range fills ---------- */
const isOn = id => $(id).classList.contains("on");
function setSwitch(id, on) { const b = $(id); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
function paintRange(r) { r.style.setProperty("--pct", ((r.value - r.min) / (r.max - r.min) * 100) + "%"); }

/* ================================================================
   1. ADD SIGNATURE: upload / draw / mobile
   ================================================================ */
function switchSigSourceMode(mode) {
  ["upload", "draw", "mobile"].forEach(m => {
    $("sigPane-" + m).classList.toggle("hidden", m !== mode);
    const b = $("sigMode-" + m);
    b.classList.toggle("selected", m === mode);
    b.setAttribute("aria-pressed", String(m === mode));
  });
  if (mode === "mobile") startMobileSignatureUpload(); else sigMobileStopListening();
}

/* ---- upload (drop zone behaves exactly like the photo studio's) ---- */
const sigDrop = $("sigDropZone"), sigFileInput = $("sigFileInput"), sigPreview = $("sigPreview");
const sigUploadButton = $("sigUploadButton"), sigUploadPane = $("sigPane-upload");
const sigDropExtrasActions = $("dropExtrasActions");
const sigDropActions = sigDrop.querySelector(".drop-actions");
const sigActBreak = Object.assign(document.createElement("span"), { className: "ps-act-break", ariaHidden: "true" });
const sigResetBtn = $("sigResetBtn"), sigRemoveBtn = $("sigRemoveBtn");
const sigPhotoActions = document.querySelector(".photo-actions");
/* touch layout: narrow viewport AND touch / no hover. The same test drives .touch-compact on #sigPane-upload. */
const sigNarrowMQ = window.matchMedia("(max-width: 1024px)"), sigTouchMQ = window.matchMedia("(hover: none), (pointer: coarse)");
const sigPhoneMQ = window.matchMedia("(max-width: 480px)");
const sigTouchCompact = () => sigNarrowMQ.matches && sigTouchMQ.matches;

sigUploadButton.addEventListener("click", e => { e.stopPropagation(); sigFileInput.click(); });
sigDrop.addEventListener("click", e => {
  if (e.target.closest("#sigUploadButton, #sigResetBtn, #sigRemoveBtn")) return;
  if (sigDrop.classList.contains("has-photo")) {
    if (sigTouchCompact()) return; /* touch layout: buttons sit under the box, tapping the photo does nothing */
    if (sigTouchMQ.matches) { sigDrop.classList.toggle("show-actions"); return; }
  }
  sigFileInput.click();
});

let sigLastCompact = null, sigLastHas = null, sigLastPhone = null, sigLastUploadVisible = null, sigLayoutRunning = false, sigLayoutFrame = 0;
function sigLayoutDropExtras() {
  if (sigLayoutRunning || !sigUploadPane || !sigDropExtrasActions || !sigDropActions) return;
  const compact = sigTouchCompact(), has = sigDrop.classList.contains("has-photo");
  const phone = sigPhoneMQ.matches, uploadVisible = !sigUploadPane.classList.contains("hidden");
  if (compact === sigLastCompact && has === sigLastHas && phone === sigLastPhone && uploadVisible === sigLastUploadVisible) return;
  sigLayoutRunning = true; sigLastCompact = compact; sigLastHas = has; sigLastPhone = phone; sigLastUploadVisible = uploadVisible;
  try {
    if (sigUploadPane.classList.contains("touch-compact") !== compact) sigUploadPane.classList.toggle("touch-compact", compact);
    if (compact) sigDrop.classList.remove("show-actions");
    const host = compact && has ? sigDropExtrasActions : sigDropActions;
    if (sigUploadButton.parentElement !== host) host.appendChild(sigUploadButton);
    /* phones with an uploaded signature visible on the Upload tab: Reset / Remove join the upload-area buttons */
    const inUpload = phone && has && uploadVisible;
    if (inUpload) host.appendChild(sigActBreak); else sigActBreak.remove();
    [sigResetBtn, sigRemoveBtn].forEach(b => (inUpload ? host : sigPhotoActions).appendChild(b));
    sigPhotoActions.classList.toggle("ps-moved", inUpload);
  } finally { sigLayoutRunning = false; }
}
new MutationObserver(sigLayoutDropExtras).observe(sigDrop, { attributes: true, attributeFilter: ["class"] });
new MutationObserver(sigLayoutDropExtras).observe(sigUploadPane, { attributes: true, attributeFilter: ["class"] });
const sigScheduleLayout = () => { cancelAnimationFrame(sigLayoutFrame); sigLayoutFrame = requestAnimationFrame(sigLayoutDropExtras); };
window.addEventListener("resize", sigScheduleLayout); window.addEventListener("orientationchange", sigScheduleLayout);
[sigNarrowMQ, sigTouchMQ, sigPhoneMQ].forEach(mq => (mq.addEventListener ? mq.addEventListener("change", sigLayoutDropExtras) : mq.addListener(sigLayoutDropExtras)));
sigLayoutDropExtras();
sigFileInput.addEventListener("change", e => {
  if (e.target.files && e.target.files[0]) loadSignatureFile(e.target.files[0]);
  e.target.value = ""; // permits selecting the same signature again
});
/* ---- coffee-pour drag overlay ---- */
{
      let dragDepth = 0;                        /* dragenter / dragleave also fire for child elements */
      /* coffee-drop drag effect, ported from donor/ */
      const dragOverlay = document.getElementById('dragOverlay'), dragDrops = document.getElementById('dragDrops');
      const dragFx = dragOverlay.querySelector('.drag-fx');
      const sigIsFileDrag = e => !!e.dataTransfer && (!e.dataTransfer.types || Array.from(e.dataTransfer.types).includes('Files'));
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
    if (!forceRestart && sigDrop.classList.contains('dragover') && !sigDrop.classList.contains('drag-leaving')) return;
    sigDrop.classList.remove('dragover', 'drag-leaving', 'drag-dropped');
    dragFx.setAttribute('preserveAspectRatio', 'xMidYMax meet');
    const w = sigDrop.clientWidth || 600;
    const h = sigDrop.clientHeight || 400;
    const k = Math.min(w / 600, h / 400) || 1;
    const far = Math.hypot(Math.max(300, w / k - 300), Math.max(318, h / k - 318));
    dragOverlay.style.setProperty('--drag-splat', Math.max(11, Math.ceil(far / 55)));
    void dragOverlay.offsetWidth;
    buildDroplets();
    sigDrop.classList.add('dragover');
    startScene();
  }

  function stopDragFx(immediate, dropped) {
    dragDepth = 0;
    if (!sigDrop.classList.contains('dragover')) return;
    if (!immediate && sigDrop.classList.contains('drag-leaving')) return;
    clearTimeout(dragFxTimer);
    const end = () => {
      stopScene();
      sigDrop.classList.remove('dragover', 'drag-leaving', 'drag-dropped');
      dragDrops.replaceChildren();
    };
    if (immediate) return end();
    sigDrop.classList.toggle('drag-dropped', !!dropped);
    sigDrop.classList.add('drag-leaving');
    dragFxTimer = setTimeout(end, dropped ? 350 : 500);
  }

  renderSceneAt(0);
  return { playDragFx, stopDragFx };
      })();
      const sigDragOver = e => {
        e.preventDefault();
        if (!sigIsFileDrag(e)) return;
        playDragFx();
      };
      sigDrop.addEventListener('dragenter', e => { if (sigIsFileDrag(e)) dragDepth++; sigDragOver(e); });
      sigDrop.addEventListener('dragover', sigDragOver);
      sigDrop.addEventListener('dragleave', e => {
        e.preventDefault();
        if (!sigIsFileDrag(e)) return;
        dragDepth = Math.max(0, dragDepth - 1);
        if (e.relatedTarget ? !sigDrop.contains(e.relatedTarget) : !dragDepth) stopDragFx();
      });
      window.addEventListener('drop', () => stopDragFx(false, true));
      window.addEventListener('dragend', () => stopDragFx());
      sigDrop.addEventListener("drop", e => {
        e.preventDefault();
        stopDragFx(false, true);
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) loadSignatureFile(file);
      });
}

function loadSignatureFile(file) {
  if (!file || !file.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => applySignatureImage(img, e.target.result);
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

/** Shared by file-upload, clipboard-paste, the draw pad and the mobile relay: makes a decoded image the active source. */
let sigSource = null; // which input owns the canvas right now: "upload" | "draw" | "mobile"
function applySignatureImage(img, dataUrl, source) {
  source = source || "upload";
  sigSource = source;
  sigProcessVersion++; // discard a pending render for a previously selected source
  sigOriginalImage = img;
  if (source === "upload") { // only a file upload / paste fills the Upload tab; drawing and phone signatures stay in their own tabs
    if (!sigDrop.classList.contains("has-photo")) sigDrop.style.minHeight = sigDrop.offsetHeight + "px";
    sigDrop.classList.add("has-photo");
    sigPreview.src = dataUrl;
    sigPreview.style.display = "block";
    $("sigUploadIcon").style.display = "none";
    $("dropTitle").textContent = "Signature selected";
    $("dropSub").textContent = "Choose another image to replace it";
    $("sigUploadButton").innerHTML = UPLOAD_ICON + "Choose Another Image";
  }
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // don't leave the hover overlay pinned open
  const orig = $("sigOriginalPreview");
  orig.src = dataUrl;
  orig.classList.remove("hidden");
  $("sigOriginalPlaceholder").classList.add("hidden");
  $("sigCleanedCanvas").classList.add("hidden");
  announceSignature(true);
  processSignature();
}
const UPLOAD_ICON = '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m-5 5 5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg>';

/* ---- paste a signature straight from the clipboard (Ctrl+V) ---- */
document.addEventListener("paste", e => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const item of items) {
    if (item.type && item.type.startsWith("image/")) {
      const file = item.getAsFile();
      if (file) { switchSigSourceMode("upload"); loadSignatureFile(file); e.preventDefault(); }
      break;
    }
  }
});

/* ---- draw-your-signature pad (copied as-is from the legacy tab) ---- */
const sigDrawCanvas = $("sigDrawCanvas");
const sigDrawCtx = sigDrawCanvas.getContext("2d");
let sigDrawing = false;
let sigDrawHasContent = false;

function sigDrawGetPos(e) {
  const rect = sigDrawCanvas.getBoundingClientRect();
  const scaleX = sigDrawCanvas.width / rect.width;
  const scaleY = sigDrawCanvas.height / rect.height;
  return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
}
function clearSigDrawCanvas() {
  sigDrawCtx.clearRect(0, 0, sigDrawCanvas.width, sigDrawCanvas.height);
  sigDrawCtx.fillStyle = "#ffffff";
  sigDrawCtx.fillRect(0, 0, sigDrawCanvas.width, sigDrawCanvas.height);
  sigDrawHasContent = false;
}
clearSigDrawCanvas(); // paint the initial white "paper" background

sigDrawCanvas.addEventListener("pointerdown", e => {
  sigDrawing = true;
  const pos = sigDrawGetPos(e);
  sigDrawCtx.beginPath();
  sigDrawCtx.moveTo(pos.x, pos.y);
  e.preventDefault();
});
sigDrawCanvas.addEventListener("pointermove", e => {
  if (!sigDrawing) return;
  const pos = sigDrawGetPos(e);
  sigDrawCtx.strokeStyle = "#1d4ed8";
  sigDrawCtx.lineWidth = 2.5;
  sigDrawCtx.lineCap = "round";
  sigDrawCtx.lineJoin = "round";
  sigDrawCtx.lineTo(pos.x, pos.y);
  sigDrawCtx.stroke();
  sigDrawHasContent = true;
  e.preventDefault();
});
window.addEventListener("pointerup", () => {
  if (!sigDrawing) return;
  sigDrawing = false;
  if (sigDrawHasContent) useDrawnSignature(); // every finished stroke goes straight to the before/after canvas
});

/** Draw pad "Clear": wipes the pad, and if the loaded signature is this drawing, removes it from the canvas too (the mascot reacts). */
function clearDrawPad() {
  if (sigSource === "draw" && sigOriginalImage) removeSignature("draw"); // also clears the pad; leaves the Upload and Mobile tabs alone
  else clearSigDrawCanvas();
}

function useDrawnSignature() {
  if (!sigDrawHasContent) return;
  const dataUrl = sigDrawCanvas.toDataURL("image/png");
  const img = new Image();
  img.onload = () => applySignatureImage(img, dataUrl, "draw"); // stays on the Draw tab: the drawing itself is the preview here
  img.src = dataUrl;
}

/* ---- upload from mobile (Firebase realtime relay, same model as the legacy tab) ---- */
const SIG_MOBILE_FIREBASE_CONFIG = {
  apiKey: "AIzaSyD-JvqaiLTHhbjBZmp2zEeF-yVmb7sXnok",
  authDomain: "signature-71f9a.firebaseapp.com",
  projectId: "signature-71f9a",
  storageBucket: "signature-71f9a.firebasestorage.app",
  messagingSenderId: "259820401618",
  appId: "1:259820401618:web:29a3d7fb4209dd3f7c4e0b",
  measurementId: "G-LPJVXVZCYY"
};
let sigMobileDb = null, sigMobileUnsub = null, sigMobileSessionId = null;
let sigMobileDiscard = null, sigMobileExpiry = null; // remove the open session doc / replace the QR before the rules expire it

// The phone page always lives on the Firebase Hosting site of this project (firebase.json "public" folder holds mobileSign.html),
// so the QR never points at localhost / file:// / whatever host this page happens to be served from.
const SIG_MOBILE_BASE_URL = "https://signature-71f9a.web.app";
function sigMobileGetMobileUrl(sessionId) {
  const url = new URL("/mobileSign.html", SIG_MOBILE_BASE_URL);
  url.searchParams.set("session", sessionId);
  return url.href;
}
async function sigMobileGetDb() {
  if (sigMobileDb) return sigMobileDb;
  const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js");
  const { getFirestore } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
  sigMobileDb = getFirestore(initializeApp(SIG_MOBILE_FIREBASE_CONFIG));
  return sigMobileDb;
}
async function startMobileSignatureUpload() {
  if (sigMobileDone && sigOriginalImage) { sigMobileShowDone(true); return; } // a phone signature is already loaded: keep showing the message
  sigMobileShowDone(false);
  await sigMobileStartSession();
}

/** "Done" state of the Mobile tab: the QR code is replaced by a message and a Clear Signature button. */
let sigMobileDone = false;
function sigMobileShowDone(on) {
  sigMobileDone = on;
  const pane = $("sigPane-mobile");
  let box = $("sigMobileDone");
  if (!box) {
    box = document.createElement("div");
    box.id = "sigMobileDone";
    box.className = "src-pane-done hidden";
    box.style.cssText = "flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center";
    box.innerHTML = '<p class="pane-note" style="font-size:14px;font-weight:600;color:var(--ink);max-width:300px">Your uploaded signature can be seen in the canvas. To upload a new signature, click the Clear Signature button.</p>' +
      '<div class="drop-actions"><button class="primary ghost" type="button" id="sigMobileClearBtn"><svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>Clear Signature</button></div>';
    pane.appendChild(box);
    $("sigMobileClearBtn").addEventListener("click", () => {
      if (sigSource === "mobile" && sigOriginalImage) removeSignature("mobile"); // only touches the canvas if the phone signature is what's showing
      else { sigMobileShowDone(false); sigMobileStartSession(); }
    });
  }
  [...pane.children].forEach(c => { if (c !== box) c.classList.toggle("hidden", on); });
  box.classList.toggle("hidden", !on);
}
function sigMobileStopListening() {
  clearTimeout(sigMobileExpiry);
  if (sigMobileDiscard) { sigMobileDiscard(); sigMobileDiscard = null; }
  if (sigMobileUnsub) { sigMobileUnsub(); sigMobileUnsub = null; }
  sigMobileSessionId = null;
}
async function refreshMobileSignatureSession() { await sigMobileStartSession(); } // a new session id invalidates the previous one

/** Draws a QR code for `text` on a new canvas using the inlined generator (no network needed). */
function sigMobileQrCanvas(text, size) {
  const qr = qrcode(0, "M"); // type 0 = pick the smallest version that fits
  qr.addData(text); qr.make();
  const n = qr.getModuleCount(), quiet = 2, cells = n + quiet * 2;
  const cell = Math.max(1, Math.floor(size / cells));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = cell * cells;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#111827";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
  return canvas;
}

async function sigMobileStartSession() {
  sigMobileStopListening(); // invalidate any previous session's listener
  const status = $("sigMobileStatus");
  const qrHost = $("sigMobileQr");
  status.textContent = "Generating QR code…";
  qrHost.innerHTML = "";

  const sessionId = crypto.randomUUID();
  sigMobileSessionId = sessionId;
  const signUrl = sigMobileGetMobileUrl(sessionId);

  // 1) open the session document the phone page writes into, and listen for the signature
  try {
    const db = await sigMobileGetDb();
    const { doc, setDoc, onSnapshot, deleteDoc, serverTimestamp, Timestamp } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
    if (sessionId !== sigMobileSessionId) return;
    const ref = doc(db, "signatures", sessionId);
    await setDoc(ref, { connected: false, sessionId, url: signUrl, createdAt: Date.now(), status: "waiting", openedAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + 3600000) }, { merge: true }); // the phone page flips connected to true when it opens
    if (sessionId !== sigMobileSessionId) { deleteDoc(ref).catch(() => {}); return; }
    sigMobileDiscard = () => { deleteDoc(ref).catch(() => {}); };
    sigMobileExpiry = setTimeout(() => sigMobileStartSession(), 9.5 * 60 * 1000);
    sigMobileUnsub = onSnapshot(ref, snap => {
      if (sessionId !== sigMobileSessionId) return; // stale session, ignore
      const data = snap.data();
      if (!data) return;
      if (data.image) {
        const dataUrl = data.image;
        if (typeof dataUrl !== "string" || dataUrl.length > 1048576 || !SIG_RASTER_DATA_URL.test(dataUrl)) return;
        const img = new Image();
        img.onload = () => {
          if (sessionId !== sigMobileSessionId) return;
          applySignatureImage(img, dataUrl, "mobile");
          status.textContent = "Signature captured successfully";
          sigMobileShowDone(true);           // stay on the QR tab and say where the signature is
          sigMobileStopListening();
        };
        img.src = dataUrl;
        sigMobileDiscard(); sigMobileDiscard = null; // close the mobile session
      } else if (data.connected === true) {
        status.textContent = "Phone connected. Sign on your screen…";
      }
    }, err => console.warn("Mobile session listener failed:", err));
  } catch (err) {
    console.warn("Firebase sync unavailable; QR is shown but nothing can come back.", err);
  }

  // 2) draw the QR code that opens the phone page for this session
  try {
    if (sessionId !== sigMobileSessionId) return;
    const canvas = sigMobileQrCanvas(signUrl, 200);
    qrHost.innerHTML = "";
    qrHost.appendChild(canvas);
    status.textContent = "Waiting for mobile…";
  } catch (err) {
    console.error("QR generation failed:", err);
    status.textContent = "Failed to generate QR code. Check your connection and refresh.";
  }
}

["upload", "draw", "mobile"].forEach(mode => $("sigMode-" + mode).addEventListener("click", () => switchSigSourceMode(mode)));
$("sigDrawClearBtn").addEventListener("click", clearDrawPad);
$("sigMobileRefreshBtn").addEventListener("click", refreshMobileSignatureSession);

// Only inline raster images are accepted from outside this page: no remote URLs, no SVG.
const SIG_RASTER_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

window.addEventListener("pagehide", () => { if (sigMobileDiscard) sigMobileDiscard(); }); // best effort

// a signature can also be posted to this window directly
window.addEventListener("message", ev => {
  if (ev.origin !== window.location.origin && ev.origin !== SIG_MOBILE_BASE_URL) return;
  const url = ev.data && ev.data.signatureDataUrl;
  if (typeof url !== "string" || !SIG_RASTER_DATA_URL.test(url)) return;
  const img = new Image();
  img.onload = () => {
    applySignatureImage(img, url, "mobile");
    $("sigMobileStatus").textContent = "Signature captured successfully";
    if (!$("sigPane-mobile").classList.contains("hidden")) { sigMobileShowDone(true); sigMobileStopListening(); }
  };
  img.src = url;
});

/* ================================================================
   2. CLEAN-UP TOOLS
   ================================================================ */
const SIG_STROKE_LABELS = ["Normal", "Bold", "Bolder", "Boldest"];
const SIG_SMOOTH_LABELS = ["Off", "Soft", "Medium", "Strong"];
function scheduleSignatureRefresh() {
  if (!sigOriginalImage) return;
  sigBusy = true;
  clearTimeout(sigExportRefreshTimer);
  sigExportRefreshTimer = setTimeout(processSignature, 120);
}
[
  ["sigContrast", "sigContrastVal", v => v + "%"],
  ["sigBrightness", "sigBrightnessVal", v => v + "%"],
  ["sigRotate", "sigRotateVal", v => (parseFloat(v) > 0 ? "+" : "") + parseFloat(v) + "°"],
  ["sigStrokeWeight", "sigStrokeWeightVal", v => SIG_STROKE_LABELS[v] || "Normal"],
  ["sigDespeckle", "sigDespeckleVal", v => (v === "0" ? "Off" : v)],
  ["sigSmooth", "sigSmoothVal", v => SIG_SMOOTH_LABELS[v] || "Off"],
  ["sigTargetSize", "sigTargetSizeVal", v => v + " KB"]
].forEach(([id, valId, fmt]) => {
  const r = $(id);
  const paint = () => { $(valId).textContent = fmt(r.value); paintRange(r); };
  r.addEventListener("input", () => { paint(); scheduleSignatureRefresh(); });
  paint();
});

$("inkEnhancerToggle").addEventListener("click", () => {
  setSwitch("inkEnhancerToggle", !isOn("inkEnhancerToggle"));
  syncSignatureFormat(); syncFormatBlockedState();
  scheduleSignatureRefresh();
});

function setSigInkColor(hex, refresh = true) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
  sigInkColor = hex.toLowerCase();
  $("sigInkBlueBtn").classList.toggle("selected", sigInkColor === "#0000ff");
  $("sigInkBlackBtn").classList.toggle("selected", sigInkColor === "#000000");
  if (refresh) scheduleSignatureRefresh();
}
$("sigInkBlueBtn").addEventListener("click", () => setSigInkColor("#0000ff"));
$("sigInkBlackBtn").addEventListener("click", () => setSigInkColor("#000000"));

/** Restores every tool to its default and re-runs the clean-up on the original source. */
function resetSignatureTools() {
  const set = (id, v) => { const r = $(id); r.value = v; r.dispatchEvent(new Event("input")); };
  clearTimeout(sigExportRefreshTimer);
  set("sigContrast", 120); set("sigBrightness", 110); set("sigRotate", 0); set("sigStrokeWeight", 0); set("sigDespeckle", 20); set("sigSmooth", 0);
  setSwitch("inkEnhancerToggle", true);
  setSigInkColor("#0000ff", false);
  resetDimensions();
  syncSignatureFormat();
  syncFormatBlockedState();
  if (sigOriginalImage) processSignature();
}

/** Clears the current signature everywhere (source, previews, drawing pad). */
function removeSignature(scope) { // scope: undefined = clear everything, "draw" / "mobile" = only that tab's own state
  if (typeof scope !== "string") scope = "";
  sigProcessVersion++;
  clearTimeout(sigExportRefreshTimer);
  sigBusy = false;
  sigOriginalImage = null;
  sigSource = null;
  sigCleanedDataUrl = null;
  if (!scope) {
    sigDrop.classList.remove("has-photo", "show-actions");
    sigDrop.style.minHeight = "";
    sigPreview.removeAttribute("src");
    sigPreview.style.display = "";
    $("sigUploadIcon").style.display = "";
    $("dropTitle").textContent = "Drag & Drop Your Signature Here";
    $("dropSub").textContent = "or click to browse, or paste (Ctrl+V)";
    $("sigUploadButton").innerHTML = UPLOAD_ICON + "Upload Image";
  }
  if (scope !== "mobile") clearSigDrawCanvas();
  if (sigMobileDone && scope !== "draw") {
    sigMobileShowDone(false);
    if (!$("sigPane-mobile").classList.contains("hidden")) sigMobileStartSession(); // new QR code for the next signature
  }
  const orig = $("sigOriginalPreview");
  orig.classList.add("hidden"); orig.removeAttribute("src");
  $("sigCompareStage").style.background = "";
  $("sigCleanedCanvas").classList.add("hidden");
  $("sigProcessingSkeleton").classList.add("hidden");
  $("sigOriginalPlaceholder").classList.remove("hidden");
  announceSignature(false);
}
$("sigResetBtn").addEventListener("click", resetSignatureTools);
$("sigRemoveBtn").addEventListener("click", removeSignature);

/* ================================================================
   3. BEFORE / AFTER PREVIEW
   ================================================================ */
$("sigCompareSlider").addEventListener("input", e => {
  const value = e.target.value;
  $("sigCompareAfter").style.clipPath = `inset(0 0 0 ${value}%)`;
  $("sigCompareDivider").style.left = value + "%";
});
/* ================================================================
   EXPORT SETTINGS: dropdowns (same animated-popover pattern as the photo studio)
   ================================================================ */
function closeAllDD(except) {
  document.querySelectorAll(".dd").forEach(dd => {
    if (dd === except) return;
    dd.querySelector(".dd-menu").hidden = true;
    dd.querySelector(".country-current").setAttribute("aria-expanded", "false");
  });
}
function initDD(dd, onPick) {
  const cur = dd.querySelector(".country-current"), menu = dd.querySelector(".dd-menu");
  cur.addEventListener("click", e => {
    e.stopPropagation();
    const opening = menu.hidden;
    closeAllDD();
    menu.hidden = !opening;
    cur.setAttribute("aria-expanded", String(opening));
  });
  menu.addEventListener("click", e => e.stopPropagation());
  dd.querySelectorAll(".country-option").forEach(opt => opt.addEventListener("click", e => {
    if (onPick && onPick(opt.dataset.value, e) === false) return;
    selectDDOption(dd, opt.dataset.value);
    menu.hidden = true;
    cur.setAttribute("aria-expanded", "false");
  }));
}
function selectDDOption(dd, value) {
  const cur = dd.querySelector(".country-current");
  dd.querySelectorAll(".country-option").forEach(o => {
    const on = o.dataset.value === value;
    o.classList.toggle("selected", on);
    if (on) {
      cur.firstElementChild.outerHTML = o.firstElementChild.outerHTML;
      cur.querySelector(".dd-label").textContent = o.querySelector("span:last-child").textContent;
    }
  });
  dd.dataset.value = value;
}
document.addEventListener("click", () => closeAllDD());

/* dimensions: width / height in px, in, mm or cm (in, mm and cm export at 300 DPI) */
const SIG_DPI = 300;
const UNIT_TO_PX = { px: 1, in: SIG_DPI, cm: SIG_DPI / 2.54, mm: SIG_DPI / 25.4 };
let sigUnit = "px";
const SIG_MAX_SIDE = 8000; // browser canvas / memory safety: bigger requests are scaled down keeping the W:H ratio
const dimToPx = (v, unit) => Math.max(1, Math.round(v * UNIT_TO_PX[unit]));
function getRequestedDims() {
  const w = parseFloat($("sigW").value), h = parseFloat($("sigH").value);
  return { w: w > 0 ? dimToPx(w, sigUnit) : 0, h: h > 0 ? dimToPx(h, sigUnit) : 0 };
}
function setUnitUI(unit) {
  sigUnit = unit;
  document.querySelectorAll(".unit-btn").forEach(b => { const on = b.dataset.unit === unit; b.classList.toggle("selected", on); b.setAttribute("aria-checked", String(on)); });
  document.querySelectorAll(".unit-lbl").forEach(l => { l.textContent = unit; });
}
document.querySelectorAll(".unit-btn").forEach(btn => btn.addEventListener("click", () => {
  const next = btn.dataset.unit;
  if (next === sigUnit) return;
  ["sigW", "sigH"].forEach(id => { // keep the same physical size when the unit changes
    const el = $(id), v = parseFloat(el.value);
    if (v > 0) { const nv = v * UNIT_TO_PX[sigUnit] / UNIT_TO_PX[next]; el.value = next === "px" ? Math.round(nv) : +nv.toFixed(2); }
  });
  setUnitUI(next);
  if (sigOriginalImage) scheduleSignatureRefresh();
}));
["sigW", "sigH"].forEach(id => $(id).addEventListener("input", () => { if (sigOriginalImage) scheduleSignatureRefresh(); }));
function resetDimensions() { $("sigW").value = ""; $("sigH").value = ""; if ($("sigDimNote")) $("sigDimNote").textContent = ""; setUnitUI("px"); }

/* format: JPG/JPEG can't carry transparency, so they're blocked while "Transparent background" is on */
const sigFormatDD = $("sigFormatDD");
const sigFormatTip = $("sigFormatTooltip"), sigFormatHoverTip = $("sigFormatHoverTooltip");
let sigFormatTipTimer = null;
function showSigFormatTooltip(x, y) {
  sigFormatTip.style.left = (x + 14) + "px";
  sigFormatTip.style.top = (y + 14) + "px";
  sigFormatTip.hidden = false;
  clearTimeout(sigFormatTipTimer);
  sigFormatTipTimer = setTimeout(() => { sigFormatTip.hidden = true; }, 2600);
}
function syncFormatBlockedState() { sigFormatDD.querySelector(".dd-menu").classList.toggle("tr-on", isOn("inkEnhancerToggle")); }
function syncSignatureFormat() {
  if (isOn("inkEnhancerToggle") && ["jpg", "jpeg"].includes(sigFormat)) { sigFormat = "png"; selectDDOption(sigFormatDD, "png"); }
  syncPngTargetUI();
}
initDD(sigFormatDD, (v, e) => {
  if (isOn("inkEnhancerToggle") && ["jpg", "jpeg"].includes(v)) { showSigFormatTooltip(e.clientX, e.clientY); return false; }
  sigFormat = v;
  syncPngTargetUI();
  if (sigOriginalImage) processSignature();
});
sigFormatDD.querySelectorAll('.country-option[data-value="jpg"], .country-option[data-value="jpeg"]').forEach(opt => {
  opt.addEventListener("mousemove", e => {
    if (!isOn("inkEnhancerToggle")) return;
    const gap = 16, tw = sigFormatHoverTip.offsetWidth || 224, th = sigFormatHoverTip.offsetHeight || 44;
    const onLeft = window.innerWidth - e.clientX < tw + gap;
    sigFormatHoverTip.style.left = (onLeft ? e.clientX - gap : e.clientX + gap) + "px";
    sigFormatHoverTip.style.top = Math.min(Math.max(e.clientY, th / 2 + gap), window.innerHeight - th / 2 - gap) + "px";
    sigFormatHoverTip.style.transform = onLeft ? "translate(-100%, -50%)" : "translate(0, -50%)";
    sigFormatHoverTip.hidden = false;
  });
  opt.addEventListener("mouseleave", () => { sigFormatHoverTip.hidden = true; });
});
syncFormatBlockedState();

/* ================================================================
   CLEAN-UP ENGINE (legacy algorithm, unchanged)
   ================================================================ */
/** Rotates an image onto an expanded canvas (so nothing is clipped), filling the new corners with the scan's own paper colour.
 *  Transparent corners would read as black = solid ink in the cleaner (the blue boxes). */
/** The scan's own paper colour (average of the four corners). */
function paperColor(img) {
  const probe = document.createElement("canvas"); probe.width = probe.height = 8;
  const pctx = probe.getContext("2d");
  pctx.fillStyle = "#ffffff"; pctx.fillRect(0, 0, 8, 8); pctx.drawImage(img, 0, 0, 8, 8);
  const pd = pctx.getImageData(0, 0, 8, 8).data;
  const corner = [0, 7, 56, 63].map(k => k * 4);
  const avg = c => Math.round(corner.reduce((a, i) => a + pd[i + c], 0) / 4);
  return `rgb(${avg(0)},${avg(1)},${avg(2)})`;
}

function rotateImageCanvas(img, rotateDeg) {
  const srcW = img.naturalWidth || img.width, srcH = img.naturalHeight || img.height;
  const rad = rotateDeg * Math.PI / 180;
  const rotW = Math.ceil(Math.abs(srcW * Math.cos(rad)) + Math.abs(srcH * Math.sin(rad)));
  const rotH = Math.ceil(Math.abs(srcW * Math.sin(rad)) + Math.abs(srcH * Math.cos(rad)));
  const rotCanvas = document.createElement("canvas");
  rotCanvas.width = rotW;
  rotCanvas.height = rotH;
  const rotCtx = rotCanvas.getContext("2d");
  rotCtx.fillStyle = paperColor(img);
  rotCtx.fillRect(0, 0, rotW, rotH);
  rotCtx.translate(rotW / 2, rotH / 2);
  rotCtx.rotate(rad);
  rotCtx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);
  return rotCanvas;
}

/**
 * Cleans a signature image: lifts contrast/brightness to push paper background toward
 * pure white, then (if enabled) converts the background to a transparent alpha channel
 * and forces remaining ink pixels to a single solid tone while keeping anti-aliased
 * edges by scaling alpha with how "ink-like" (dark vs. paper-light) each pixel is.
 */
function cleanSignatureCanvas(img, contrastPct, brightnessPct, enhance, inkHex, opts) {
  opts = opts || {};
  const rotateDeg = opts.rotateDeg || 0;
  const despeckleThreshold = opts.despeckleThreshold != null ? opts.despeckleThreshold : 0.08;
  const strokeWeight = opts.strokeWeight || 0;
  const smoothing = opts.smoothing || 0;

  // Optional straighten step: rotate onto an expanded canvas first so corners aren't clipped.
  let source = img;
  let srcW = img.naturalWidth || img.width;
  let srcH = img.naturalHeight || img.height;
  if (rotateDeg) {
    source = rotateImageCanvas(img, rotateDeg);
    srcW = source.width;
    srcH = source.height;
  }

  const canvas = document.createElement("canvas");
  canvas.width = srcW;
  canvas.height = srcH;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height); // paper backing: transparent source pixels must not read as ink
  ctx.filter = `contrast(${contrastPct}%) brightness(${brightnessPct}%)`;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  ctx.filter = "none";

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  const inkR = parseInt(inkHex.slice(1, 3), 16);
  const inkG = parseInt(inkHex.slice(3, 5), 16);
  const inkB = parseInt(inkHex.slice(5, 7), 16);
  const w = canvas.width, h = canvas.height;

  // Pass 1: raw ink-ness ("alpha") map from luminance, with an adjustable despeckle cutoff.
  const alphaMap = new Float32Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b; // 0 (dark ink) .. 255 (white paper)
    let alpha = 1 - (luminance / 255);
    alpha = Math.max(0, Math.min(1, (alpha - despeckleThreshold) / 0.55)); // soft anti-aliased falloff
    alphaMap[p] = alpha;
  }

  // Pass 2 (optional): dilate the alpha map so thin ink strokes read heavier/bolder.
  let finalAlpha = alphaMap;
  if (strokeWeight > 0) {
    const radius = Math.min(3, Math.round(strokeWeight));
    // a square max-filter equals a horizontal max pass followed by a vertical one
    const tmp = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let m = 0;
        const x0 = Math.max(0, x - radius), x1 = Math.min(w - 1, x + radius);
        for (let nx = x0; nx <= x1; nx++) { const v = alphaMap[row + nx]; if (v > m) m = v; }
        tmp[row + x] = m;
      }
    }
    finalAlpha = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - radius), y1 = Math.min(h - 1, y + radius);
      for (let x = 0; x < w; x++) {
        let m = 0;
        for (let ny = y0; ny <= y1; ny++) { const v = tmp[ny * w + x]; if (v > m) m = v; }
        finalAlpha[y * w + x] = m;
      }
    }
  }

  // Pass 3 (optional): edge smoothing. Blur the alpha map (1-3 box passes) and re-sharpen with a soft ramp so strokes keep their weight but lose jagged edges.
  if (smoothing > 0) {
    const r = Math.max(1, Math.round(Math.max(w, h) / 1500));
    const buf = new Float32Array(w * h), out = new Float32Array(w * h);
    let cur = finalAlpha === alphaMap ? Float32Array.from(alphaMap) : finalAlpha;
    for (let pass = 0; pass < smoothing; pass++) {
      for (let y = 0; y < h; y++) {          // horizontal running mean
        const row = y * w; let sum = 0;
        for (let x = -r; x <= r; x++) sum += cur[row + Math.min(w - 1, Math.max(0, x))];
        for (let x = 0; x < w; x++) {
          buf[row + x] = sum / (2 * r + 1);
          sum += cur[row + Math.min(w - 1, x + r + 1)] - cur[row + Math.max(0, x - r)];
        }
      }
      for (let x = 0; x < w; x++) {          // vertical running mean
        let sum = 0;
        for (let y = -r; y <= r; y++) sum += buf[Math.min(h - 1, Math.max(0, y)) * w + x];
        for (let y = 0; y < h; y++) {
          out[y * w + x] = sum / (2 * r + 1);
          sum += buf[Math.min(h - 1, y + r + 1) * w + x] - buf[Math.max(0, y - r) * w + x];
        }
      }
      cur = Float32Array.from(out);
    }
    for (let p = 0; p < cur.length; p++) cur[p] = Math.max(0, Math.min(1, (cur[p] - 0.1) / (0.6 - 0.05 * smoothing)));
    finalAlpha = cur;
  }

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const alpha = finalAlpha[p];
    if (enhance) {
      data[i] = inkR;
      data[i + 1] = inkG;
      data[i + 2] = inkB;
      data[i + 3] = Math.round(alpha * 255);
    } else {
      // Opaque mode keeps a white paper background but still applies the chosen ink colour.
      data[i] = Math.round(255 + (inkR - 255) * alpha);
      data[i + 1] = Math.round(255 + (inkG - 255) * alpha);
      data[i + 2] = Math.round(255 + (inkB - 255) * alpha);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/** Scales the signature to fit inside the requested width x height and centres it on a canvas of exactly that size
 *  (transparent padding, or white when the background is kept). One empty side = scale proportionally to the other. */
function resizeSignatureToDims(canvas, dims, opaque) {
  let { w, h } = dims;
  if (!w && !h) return canvas;
  const ar = canvas.width / canvas.height;
  if (w && !h) h = Math.max(1, Math.round(w / ar));
  if (h && !w) w = Math.max(1, Math.round(h * ar));
  const cap = Math.min(1, SIG_MAX_SIDE / Math.max(w, h));   // never distort: shrink both sides by the same factor
  if (cap < 1) { w = Math.max(1, Math.round(w * cap)); h = Math.max(1, Math.round(h * cap)); }
  const scale = Math.min(w / canvas.width, h / canvas.height);
  const dw = Math.max(1, Math.round(canvas.width * scale)), dh = Math.max(1, Math.round(canvas.height * scale));
  const out = document.createElement("canvas");
  out.width = w; out.height = h;
  const ctx = out.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  if (opaque) { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(canvas, Math.round((w - dw) / 2), Math.round((h - dh) / 2), dw, dh);
  return out;
}

/** Writes a 300 DPI density tag into a PNG (pHYs chunk) or JPEG (JFIF header) so in / mm / cm sizes open at the true physical size. */
function tagDpi(dataUrl, dpi) {
  const m = /^data:(image\/(?:png|jpeg));base64,(.*)$/.exec(dataUrl);
  if (!m) return dataUrl; // webp: no density tag
  const bin = atob(m[2]);
  let bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (m[1] === "image/png") {
    const ppm = Math.round(dpi / 0.0254);
    const chunk = new Uint8Array(21);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(0, 9);
    chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
    dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1; // pixels per metre
    let c, crc = 0xFFFFFFFF;
    for (let i = 4; i < 17; i++) { c = (crc ^ chunk[i]) & 0xFF; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
    dv.setUint32(17, (crc ^ 0xFFFFFFFF) >>> 0);
    const at = 33; // right after the 8-byte signature and the 25-byte IHDR chunk
    const out = new Uint8Array(bytes.length + 21);
    out.set(bytes.subarray(0, at), 0); out.set(chunk, at); out.set(bytes.subarray(at), at + 21);
    bytes = out;
  } else if (bytes[2] === 0xFF && bytes[3] === 0xE0 && bytes[6] === 0x4A && bytes[7] === 0x46) { // JFIF
    bytes[13] = 1; bytes[14] = dpi >> 8; bytes[15] = dpi & 255; bytes[16] = dpi >> 8; bytes[17] = dpi & 255;
  }
  let outBin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) outBin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return "data:" + m[1] + ";base64," + btoa(outBin);
}

function createSignatureExport(sourceCanvas, format, targetBytes, lockSize) {
  const mime = format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
  let scale = 1;
  let bestDataUrl = "";

  // First favor quality, then gently reduce raster dimensions only as needed to hit the target.
  for (let pass = 0; pass < 8; pass++) {
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = Math.max(1, Math.round(sourceCanvas.width * scale));
    exportCanvas.height = Math.max(1, Math.round(sourceCanvas.height * scale));
    const exportCtx = exportCanvas.getContext("2d");
    if (mime === "image/jpeg") {
      exportCtx.fillStyle = "#ffffff"; // JPEG has no alpha channel
      exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    }
    exportCtx.drawImage(sourceCanvas, 0, 0, exportCanvas.width, exportCanvas.height);

    let dataUrl = exportCanvas.toDataURL(mime, 0.95);
    if (mime !== "image/png") {
      for (let quality = 0.9; dataUrl.length * 0.75 > targetBytes && quality >= (lockSize ? 0.05 : 0.55); quality -= 0.05) {
        dataUrl = exportCanvas.toDataURL(mime, quality);
      }
    }
    bestDataUrl = dataUrl;
    if (lockSize || dataUrl.length * 0.75 <= targetBytes || scale <= 0.2) break;   // exact W x H requested: only quality may drop, never the pixel size
    scale *= Math.max(0.6, Math.sqrt(targetBytes / (dataUrl.length * 0.75)) * 0.94);
  }
  return bestDataUrl;
}

async function processSignature() {
  if (!sigOriginalImage) return;
  const processVersion = ++sigProcessVersion;
  sigBusy = true;
  const skeleton = $("sigProcessingSkeleton");
  const canvasEl = $("sigCleanedCanvas");
  skeleton.classList.remove("hidden");
  canvasEl.classList.add("hidden");

  await new Promise(r => setTimeout(r, 350)); // let the skeleton loader render
  if (processVersion !== sigProcessVersion) return; // a newer colour/setting changed while rendering

  const contrastPct = parseInt($("sigContrast").value);
  const brightnessPct = parseInt($("sigBrightness").value);
  const enhance = isOn("inkEnhancerToggle");
  const rotateDeg = parseFloat($("sigRotate").value) || 0;
  const strokeWeight = parseInt($("sigStrokeWeight").value) || 0;
  const smoothing = parseInt($("sigSmooth").value) || 0;
  const despeckleThreshold = (parseInt($("sigDespeckle").value) || 0) / 255;

  // the "before" side sits on the paper's own colour, so rotating shows one constant background instead of paper-on-stage
  $("sigCompareStage").style.background = paperColor(sigOriginalImage);
  // the "before" side rotates together with the "after" side
  const origSource = rotateDeg ? rotateImageCanvas(sigOriginalImage, rotateDeg) : sigOriginalImage;

  let resultCanvas = cleanSignatureCanvas(sigOriginalImage, contrastPct, brightnessPct, enhance, sigInkColor, {
    rotateDeg, despeckleThreshold, strokeWeight, smoothing
  });
  const reqDims = getRequestedDims();
  resultCanvas = resizeSignatureToDims(resultCanvas, reqDims, !enhance);
  // With custom dimensions the cleaned canvas is padded to W x H; pad the "before" image identically so both sides line up under the slider.
  if (reqDims.w || reqDims.h) {
    const sw = origSource.naturalWidth || origSource.width, sh = origSource.naturalHeight || origSource.height;
    const f = Math.min(1, 1200 / Math.max(resultCanvas.width, resultCanvas.height));
    const pw = Math.max(1, Math.round(resultCanvas.width * f)), ph = Math.max(1, Math.round(resultCanvas.height * f));
    const k = Math.min(pw / sw, ph / sh), dw = Math.max(1, Math.round(sw * k)), dh = Math.max(1, Math.round(sh * k));
    const pc = document.createElement("canvas"); pc.width = pw; pc.height = ph;
    const pctx = pc.getContext("2d");
    pctx.fillStyle = paperColor(sigOriginalImage); pctx.fillRect(0, 0, pw, ph);
    pctx.imageSmoothingQuality = "high";
    pctx.drawImage(origSource, Math.round((pw - dw) / 2), Math.round((ph - dh) / 2), dw, dh);
    $("sigOriginalPreview").src = pc.toDataURL("image/png");
  } else {
    $("sigOriginalPreview").src = rotateDeg ? origSource.toDataURL("image/png") : sigOriginalImage.src;
  }
  const note = $("sigDimNote");
  if (note) {
    const asked = reqDims.w && reqDims.h ? reqDims.w + " × " + reqDims.h : "";
    const capped = (reqDims.w || reqDims.h) && Math.max(reqDims.w, reqDims.h) > SIG_MAX_SIDE;
    note.textContent = capped ? "Output: " + resultCanvas.width + " × " + resultCanvas.height + " px. Capped at " + SIG_MAX_SIDE + " px on the longest side (ratio kept)." :
      (reqDims.w || reqDims.h) ? "Output: " + resultCanvas.width + " × " + resultCanvas.height + " px" : "";
  }

  // The visible element is the canvas itself, painted synchronously (no async <img> decode gap).
  canvasEl.width = resultCanvas.width;
  canvasEl.height = resultCanvas.height;
  canvasEl.getContext("2d").drawImage(resultCanvas, 0, 0);
  const cleanedPreviewDataUrl = resultCanvas.toDataURL("image/png");

  const format = sigFormat;
  const targetBytes = format === "png" ? Infinity : Number($("sigTargetSize").value) * 1024; // PNG is lossless: no target can be enforced
  // Transparent PNG is exported directly from the alpha canvas, without any re-encoding layer.
  const lockedSize = !!(reqDims.w || reqDims.h);
  sigCleanedDataUrl = enhance && format === "png" && cleanedPreviewDataUrl.length * 0.75 <= targetBytes
    ? cleanedPreviewDataUrl
    : createSignatureExport(resultCanvas, format, targetBytes, lockedSize);
  sigCleanedDataUrl = tagDpi(sigCleanedDataUrl, SIG_DPI);
  sigCleanedExt = format;
  if (note && lockedSize && sigCleanedDataUrl.length * 0.75 > targetBytes) {
    note.textContent += " · File is about " + Math.round(sigCleanedDataUrl.length * 0.75 / 1024) + " KB, above your " + Math.round(targetBytes / 1024) + " KB target. Exact sizes only shrink through quality, so use JPEG or WebP.";
  }

  skeleton.classList.add("hidden");
  canvasEl.classList.remove("hidden");
  sigBusy = false;
}

/* ================================================================
   DOWNLOAD
   ================================================================ */
$("downloadBtn").addEventListener("click", () => {
  if (!sigOriginalImage || !sigCleanedDataUrl) { showPopup("Upload a signature first."); return; }
  if (sigBusy) { showPopup("Still cleaning up. Try again in a second."); return; }
  if (sigCleanedExt === "webp" && !SIG_WEBP_OK) { // this browser (Safari) can't encode WebP: offer JPEG instead
    sigConfirm("This browser can't create WebP files. Download as JPEG instead? JPEG has no transparency, so the background will be white. If you need WebP, open this page in Chrome, Edge or Firefox.", "Download as JPEG", "Cancel").then(ok => {
      if (!ok) return;
      const reqDims = getRequestedDims();
      const url = createSignatureExport($("sigCleanedCanvas"), "jpeg", Number($("sigTargetSize").value) * 1024, !!(reqDims.w || reqDims.h));
      saveSignatureFile(tagDpi(url, SIG_DPI), "jpg");
    });
    return;
  }
  saveSignatureFile(sigCleanedDataUrl, sigCleanedExt);
});
function saveSignatureFile(url, ext) {
  const a = document.createElement("a");
  a.href = url;
  a.download = "signature-cleaned." + ext;
  document.body.appendChild(a); a.click(); a.remove();
}

/* Safari can't encode WebP from a canvas (it silently returns PNG) */
const SIG_WEBP_OK = (() => { try { const c = document.createElement("canvas"); c.width = c.height = 1; return c.toDataURL("image/webp").indexOf("data:image/webp") === 0; } catch (e) { return false; } })();

/** Small yes/no dialog in the same style as the "Upload a signature first" popup. Resolves true / false. */
function sigConfirm(msg, okLabel, cancelLabel) {
  return new Promise(resolve => {
    const wrap = document.createElement("div");
    wrap.className = "cam-popup on";
    wrap.innerHTML = '<div style="max-width:360px"><span></span><div style="display:flex;gap:10px;justify-content:center;margin-top:14px;padding:0;background:none;box-shadow:none"><button type="button" data-v="1" style="margin:0"></button><button type="button" data-v="0" style="margin:0;background:#ece8df"></button></div></div>';
    wrap.querySelector("span").textContent = msg;
    const [ok, cancel] = wrap.querySelectorAll("button");
    ok.textContent = okLabel; cancel.textContent = cancelLabel;
    const done = v => { wrap.remove(); resolve(v); };
    ok.addEventListener("click", () => done(true));
    cancel.addEventListener("click", () => done(false));
    wrap.addEventListener("click", e => { if (e.target === wrap) done(false); });
    document.body.appendChild(wrap);
  });
}

/* ================================================================
   PNG TARGET SIZE: PNG can't be compressed, so the target is blocked and "Auto-set dimensions" picks W x H instead
   ================================================================ */
function syncPngTargetUI() {
  const png = sigFormat === "png";
  $("sigTargetWrap").classList.toggle("png-blocked", png);
  $("sigTargetSize").disabled = png;
  $("sigPngFit").hidden = !png;
}
let sigPngTipTimer = null;
$("sigTargetWrap").addEventListener("click", e => { // trying to use the target slider on PNG
  if (sigFormat !== "png") return;
  const tip = $("sigPngTip");
  tip.style.left = Math.min(e.clientX + 14, window.innerWidth - 240) + "px";
  tip.style.top = (e.clientY + 14) + "px";
  tip.hidden = false;
  clearTimeout(sigPngTipTimer);
  sigPngTipTimer = setTimeout(() => { tip.hidden = true; }, 2800);
});
$("sigAutoDimsBtn").addEventListener("click", async () => {
  if (!sigOriginalImage) { showPopup("Upload a signature first."); return; }
  const targetBytes = Math.max(1, parseFloat($("sigPngFitKB").value) || 0) * 1024;
  while (sigBusy) await new Promise(r => setTimeout(r, 100));
  const src = $("sigCleanedCanvas"), cw = src.width, ch = src.height;
  const bytesAt = s => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(cw * s)); c.height = Math.max(1, Math.round(ch * s));
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL("image/png").length * 0.75;
  };
  const note = $("sigDimNote");
  if (bytesAt(1) <= targetBytes) { note.textContent = "Already about " + Math.round(bytesAt(1) / 1024) + " KB, under your " + Math.round(targetBytes / 1024) + " KB target. No change needed."; return; }
  let lo = 0.02, hi = 1;
  for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (bytesAt(mid) <= targetBytes) lo = mid; else hi = mid; }
  let s = lo, got = 0;
  for (let i = 0; i < 5; i++) { // verify against the real render (re-cleaned at the new size) and nudge down if needed
    setUnitUI("px");
    $("sigW").value = Math.max(1, Math.round(cw * s)); $("sigH").value = Math.max(1, Math.round(ch * s));
    await processSignature();
    got = sigCleanedDataUrl.length * 0.75;
    if (got <= targetBytes) break;
    s *= 0.93;
  }
  note.textContent += " · Auto-set to fit about " + Math.round(targetBytes / 1024) + " KB (file is about " + Math.round(got / 1024) + " KB).";
});

/* ================================================================
   LOCKED STATE: Clean-up Tools and Before/After Preview are blocked until a signature is loaded
   ================================================================ */
function setSigLocked(locked) {
  document.querySelectorAll(".tools-panel, .cmp-panel, .exp-panel").forEach(p => {
    p.classList.add("sig-lockable");
    if (!p.querySelector(":scope > .sig-lock-ov")) {
      const ov = document.createElement("div");
      ov.className = "sig-lock-ov";
      ov.innerHTML = '<span class="sig-lock-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m21 16-5-5-8 8"/></svg></span><span class="sig-lock-txt">Upload a signature to continue</span>';
      p.appendChild(ov);
    }
    p.classList.toggle("sig-locked", locked);
    [...p.children].forEach(c => { if (!c.classList.contains("sig-lock-ov")) c.inert = locked; }); // also blocks keyboard access
  });
  // Reset / Remove stay disabled until a signature is loaded (same as the Photo Studio)
  ["sigResetBtn", "sigRemoveBtn"].forEach(id => { const b = $(id); if (b) b.disabled = locked; });
}
window.addEventListener("sigstate", e => setSigLocked(!(e.detail && e.detail.has)));

/* ---------- initial state ---------- */
setSigInkColor("#0000ff", false);
selectDDOption(sigFormatDD, "png");
syncPngTargetUI();
setSigLocked(true);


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
        let startX = -SIZE - 24, endX = 0, bLeft = 0, bW = 0, lead = 0, state = 'idle', raf = 0;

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
          const dur = reduce ? 1 : ms, t0 = performance.now();
          (function frame(now) {
            const u = Math.min(1, (now - t0) / dur);
            place(from + (to - from) * ease(u));
            if (u < 1) raf = requestAnimationFrame(frame); else if (done) done();
          })(t0);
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
            : 'More cookies for the beaver then. We\u2019ll keep the jar sealed. Stay strong!';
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
        window.addEventListener('resize', () => {
          if (state === 'shown' || state === 'replying') { measure(); place(endX); }
        });
        // Start reliably on every load/reload: works even if the load event already fired,
        // and waits for the tab to be visible so the roll-in is actually seen.
        function replay() {
          cancelAnimationFrame(raf);
          banner.style.display = ''; cookie.style.display = '';
          banner.classList.remove('live'); cookie.classList.remove('live');
          yes.disabled = no.disabled = false;
          ask.classList.remove('off'); ask.removeAttribute('aria-hidden');
          reply.classList.add('off'); reply.setAttribute('aria-hidden', 'true');
          state = 'idle';
          show();
        }
        window.replayTreat = replay;                       // type replayTreat() in the console to replay
        const go = () => setTimeout(show, 700);
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
        else go();
        window.addEventListener('pageshow', e => { if (e.persisted) replay(); });
      })();
    


  
