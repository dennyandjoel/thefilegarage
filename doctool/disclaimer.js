(function () {
  var modal = document.getElementById('noticeModal');
  var app = document.getElementById('app');
  var go = document.getElementById('noticeContinueBtn');
  var leave = document.getElementById('noticeLeaveBtn');
  var types = ['keydown', 'paste', 'dragenter', 'dragover', 'drop'];
  function guard(e) {
    if (e.type === 'keydown') {
      if (e.key === 'Tab') {
        e.preventDefault();
        (document.activeElement === go ? leave : go).focus();
      } else if (e.key === 'Escape') e.preventDefault();
      // Enter and Space still activate the focused button
      e.stopImmediatePropagation();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  types.forEach(function (t) { window.addEventListener(t, guard, true); });
  modal.addEventListener('click', function (e) { if (!e.target.closest('.notice-dialog')) { e.preventDefault(); go.focus(); } });
  go.addEventListener('click', function () {
    types.forEach(function (t) { window.removeEventListener(t, guard, true); });
    modal.hidden = true;
    app.inert = false;
    window.fgNoticeAccepted = true;
    window.dispatchEvent(new CustomEvent('fg:noticeaccepted'));
  });
  leave.addEventListener('click', function () { location.replace('about:blank'); });
  go.focus();
})();
