/* FOUC prevention: apply stored color-scheme override before first paint. */
(() => {
  try {
    const saved = window.localStorage.getItem("collie-wrapped-color-scheme");
    if (saved === "light" || saved === "dark") {
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute("content", saved);
      document.documentElement.dataset.theme = saved;
    }
  } catch (_) {
    /* Storage blocked; follow system preference cleanly. */
  }
})();
