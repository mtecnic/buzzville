// Writes dev/ui_preview.html: the interface running against dev/mock.js instead of the engine, everything inlined
// (file:// cannot fetch).  Usage: node dev/build_ui_preview.mjs   then open dev/ui_preview.html[?first][&still]
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8').trimEnd();

writeFileSync(new URL('dev/ui_preview.html', root), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Buzzville · UI preview (mock engine)</title>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<style>
${read('src/base.css')}
${read('src/ui.css')}
</style>
</head>
<body>
<canvas id="c"></canvas>
<div id="ui">
${read('src/ui.html')}
</div>
<script>
'use strict';
${['src/px.js', 'dev/mock.js', 'src/ui.js'].map(read).join('\n\n')}
</script>
</body>
</html>
`);
console.log('dev/ui_preview.html written');
