// Stitches src/* into one self-contained index.html.  Usage: node build.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const noUi = process.argv.includes('--noui');     // development: engine only
const src = (f) => (existsSync(`src/${f}`) && !(noUi && f.startsWith('ui.')) ? readFileSync(`src/${f}`, 'utf8').trimEnd() : '');
const scripts = ['px.js', 'data.js', 'art_flora_a.js', 'art_flora_b.js', 'art_fauna.js', 'audio.js',
  'game_core.js', 'game_world.js', 'game_view.js', 'game_api.js', 'ui.js', 'boot.js'];
// `node build.mjs --stubs` fills in for modules that are not written yet (development only)
const stubs = process.argv.includes('--stubs') ? readFileSync('dev/stubs.js', 'utf8') : '';

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Buzzville</title>
<meta name="claude:search" content="Buzzville is a cozy pixel-art idle garden game. Named bees carry nectar from giant sunflowers to their hive; every visit pollinates, new flowers sprout and the little floating island grows. Hatch bees, buy upgrades, level up, discover flower species and fill an achievement table. Also known as a bee garden clicker or incremental game.">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="theme-color" content="#fffdf6">
<style>
${src('base.css')}
${src('ui.css')}
</style>
</head>
<body>
<canvas id="c"></canvas>
<div id="ui">
${src('ui.html')}
</div>
<script>
'use strict';
${scripts.map((f) => (f === 'game_core.js' ? stubs + '\n' : '') + src(f)).filter(Boolean).join('\n\n')}
</script>
</body>
</html>
`;
writeFileSync('index.html', html);
console.log(`index.html  ${(html.length / 1024).toFixed(1)} KB`);
