/* Buzzville · start-up. Inside a Claude artifact the host may hand back the last snapshot; elsewhere the save is in localStorage. */
if (window.claude?.hot?.ready) window.claude.hot.ready((d) => ENGINE.boot(d));
else ENGINE.boot(window.claude?.hot?.data);
