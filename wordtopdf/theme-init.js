(function () {
  // Loaded twice: in <head> (sets <html>) and at the top of <body> (mirrors the class onto <body>).
  if (document.body) {
    if (document.documentElement.classList.contains('dark')) document.body.classList.add('dark');
    return;
  }
  var isDark = false;
  try {
    var t = localStorage.getItem('theme');
    if (t === 'dark') isDark = true;
    else if (t === 'light') isDark = false;
    else isDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch (e) {
    try { isDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e2) { isDark = false; }
  }
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
})();
