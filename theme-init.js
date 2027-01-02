(function () {
  var dark = false;
  try {
    var t = localStorage.getItem('theme');
    dark = t === 'dark' ? true : t === 'light' ? false : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch (e) { /* ignore */ }
  if (dark) {
    document.documentElement.classList.add('dark');
    document.documentElement.style.colorScheme = 'dark';
  }
})();
