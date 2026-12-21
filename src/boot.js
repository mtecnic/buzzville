/* Buzzville · boot — through the host's hot-reload hook when there is one (it hands back the last snapshot), plainly otherwise */
(() => {
  let up = false;
  const go = (d) => { if (!up) { up = true; ENGINE.boot(d); } };
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) { hot.ready(go); setTimeout(go, 2500, hot.data); }      // a host that never answers must not leave a blank page
  else go(hot && hot.data);
})();
