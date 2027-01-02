    (function () {
      var isDark = false;
      try {
        var t = localStorage.getItem('theme');
        if (t === 'dark') isDark = true;
        else if (t === 'light') isDark = false;
        else isDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      } catch (e) {
        try { isDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e2) { isDark = false; }
      }
      document.body.classList.toggle('dark', isDark);
    })();
  
