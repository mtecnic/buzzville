// Validator for src/data.js against the Content section of dev/CONTRACT.md (keys, counts, limits, ladders, placeholders, hygiene).
// Usage: node dev/check_data.js [path/to/data.js] [--ladders]      exit code 1 when any check fails
'use strict';
const fs = require('fs'), path = require('path');
const file = process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'src', 'data.js');
const src = fs.readFileSync(file, 'utf8');
const DATA = new Function(src + '\nreturn DATA;')();

const errs = [], warns = [];
const bad = (m) => errs.push(m), warn = (m) => warns.push(m);
const seg = new Intl.Segmenter('en', { granularity: 'grapheme' });
const len = (s) => [...seg.segment(s)].length;
const isStr = (s) => typeof s === 'string' && s.length > 0;
const fold = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const sameKeys = (o, want, what) => {
  const got = Object.keys(o || {});
  for (const k of want) if (!got.includes(k)) bad(`${what}: missing key "${k}"`);
  for (const k of got) if (!want.includes(k)) bad(`${what}: unexpected key "${k}"`);
  if (got.join() !== want.join() && got.length === want.length && want.every((k) => got.includes(k))) warn(`${what}: keys are not in contract order`);
};

/* ── contract constants ── */
const TOP = ['beeNames', 'queenNames', 'quirks', 'thoughts', 'roles', 'beeRanks', 'levelTitles', 'species', 'upgrades', 'achievements', 'tips', 'toasts'];
const SPECIES = ['sunflower', 'clover', 'daisy', 'poppy', 'lavender', 'tulip', 'coneflower', 'bluebell', 'foxglove', 'dahlia', 'rose', 'moonflower', 'honeybloom'];
const UPGRADES = ['wings', 'baskets', 'nectar', 'soil', 'bloom', 'seeds', 'super', 'jelly', 'pond', 'guard', 'larder', 'luck'];
const ROLES = ['forager', 'scout', 'gardener', 'guard'];
const TOASTS = ['hatch', 'rain', 'rainEnd', 'rush', 'wasp', 'shoo', 'rob', 'night', 'day', 'golden', 'land', 'offline', 'prestige', 'cap'];
const STATS = ['honeyTotal', 'honeyHeld', 'trips', 'nectar', 'plantsGrown', 'plantsNow', 'beesNow', 'beesHatched', 'speciesFound', 'goldenFound',
  'tickles', 'waters', 'rushes', 'waspsShooed', 'waspsRobbed', 'butterflies', 'rains', 'rainbows', 'nights', 'pondTaps', 'frogTaps', 'renames',
  'peps', 'upgrades', 'hiveTier', 'level', 'playMins', 'landArea', 'seedsFlown', 'maxBeeLvl', 'prestiges', 'offlineMins', 'stars', 'composted',
  'planted', 'sessions', ...SPECIES.map((s) => 'grown_' + s)];
const MAXGOAL = { plantsNow: 500, beesNow: 90, speciesFound: 13, hiveTier: 6, level: 40, maxBeeLvl: 10 };
const MINGOAL = { speciesFound: 3, level: 2, maxBeeLvl: 2 };     // these stats start at 2 / 1 / 1, so a lower goal would pop at boot

/* ── 1. shape: exact keys, plain data ── */
sameKeys(DATA, TOP, 'DATA');
(function plain(v, where) {
  if (typeof v === 'function') return bad(`${where}: functions are not allowed (plain data only)`);
  if (Array.isArray(v)) return v.forEach((x, i) => plain(x, `${where}[${i}]`));
  if (v && typeof v === 'object') { if (Object.getPrototypeOf(v) !== Object.prototype) bad(`${where}: not a plain object`); for (const k in v) plain(v[k], `${where}.${k}`); return; }
  if (!['string', 'number', 'boolean'].includes(typeof v)) bad(`${where}: unexpected ${typeof v}`);
  if (typeof v === 'number' && !Number.isFinite(v)) bad(`${where}: non-finite number`);
})(DATA, 'DATA');

/* ── every string in the file, with a path, for the hygiene checks ── */
const strings = [];
(function walk(v, where) {
  if (typeof v === 'string') strings.push([where, v]);
  else if (v && typeof v === 'object') for (const k in v) walk(v[k], Array.isArray(v) ? `${where}[${k}]` : `${where}.${k}`);
})(DATA, 'DATA');

/* ── 2. lists: counts, uniqueness, length limits ── */
function list(key, min, max, exact) {
  const a = DATA[key];
  if (!Array.isArray(a)) { bad(`${key}: not an array`); return []; }
  if (exact ? a.length !== min : a.length < min) bad(`${key}: ${a.length} entries, need ${exact ? 'exactly' : 'at least'} ${min}`);
  const seen = new Map();
  a.forEach((s, i) => {
    if (!isStr(s)) return bad(`${key}[${i}]: not a non-empty string`);
    const f = fold(s);
    if (seen.has(f)) bad(`${key}: duplicate "${s}" (also at ${seen.get(f)})`); else seen.set(f, i);
    if (max && len(s) > max) bad(`${key}[${i}]: ${len(s)} chars > ${max}: "${s}"`);
  });
  return a;
}
const beeNames = list('beeNames', 220, 16), queenNames = list('queenNames', 24), quirks = list('quirks', 90, 56);
const thoughts = list('thoughts', 60), beeRanks = list('beeRanks', 10, 0, true), levelTitles = list('levelTitles', 40, 0, true), tips = list('tips', 30, 90);

// names: near-duplicates (ignoring punctuation and spaces), the word Queen, and a screen for well-known bee / film / game / brand characters
const squash = (s) => fold(s).replace(/[^a-z0-9]/g, '');
for (const [key, a] of [['beeNames', beeNames], ['queenNames', queenNames]]) {
  const m = new Map();
  for (const s of a) { const q = squash(s); if (m.has(q) && m.get(q) !== s) bad(`${key}: "${s}" and "${m.get(q)}" differ only by punctuation`); m.set(q, s); }
}
for (const s of queenNames) if (beeNames.some((b) => fold(b) === fold(s))) bad(`queenNames: "${s}" is also a bee name`);
for (const s of queenNames) { if (/queen/i.test(s)) bad(`queenNames: "${s}" contains the word Queen`); if (len(s) > 17) bad(`queenNames: "${s}" longer than 17 chars`); }
for (const s of beeNames) if (/\bqueen\b/i.test(s) && !/queen's|queen-in/i.test(s)) bad(`beeNames: "${s}" claims to be a queen`);
const TAKEN = /\b(barry|maya|willy|pooh|winnie|tigger|piglet|eeyore|bumblebee|beedrill|combee|vespiquen|buzz lightyear|lightyear|mario|luigi|zelda|pikachu|sonic|kirby|yoshi|shrek|elsa|simba|nemo|bambi|mickey|minnie|goofy|snoopy|garfield|spongebob|dobby|frodo|gandalf|yoda|vader|groot|batman|wonka|minion|totoro|moneypenny|killington|honey nut|buzzbee|cheerios?|nutella|lego|pepsi|disney|pixar|nintendo|pokemon|optimus|megatron|flik|thekla|flayman|antz|paddington|kermit|gonzo|elmo|bluey|peppa|scooby|popeye|tintin|asterix|obelix|hodor)\b/i;
for (const s of [...beeNames, ...queenNames]) if (TAKEN.test(s)) bad(`names: "${s}" looks like an existing film / game / brand character`);
for (const [key, a] of [['beeNames', beeNames], ['queenNames', queenNames]]) for (const s of a) {
  if (s !== s.trim() || /\s\s/.test(s)) bad(`${key}: stray whitespace in "${s}"`);
  if (!/^[\p{Lu}\d]/u.test(s)) bad(`${key}: "${s}" does not start with a capital`);
  if (/[^\p{L}\d .,'#-]/u.test(s)) bad(`${key}: odd character in "${s}"`);
}

// placeholders
const holes = (s) => [...s.matchAll(/\{(\w*)\}/g)].map((m) => m[1]);
for (const [where, s] of strings) {
  for (const h of holes(s)) if (!['name', 'n', 'fav', 'queen'].includes(h)) bad(`${where}: unknown placeholder {${h}}`);
  if (/[{}]/.test(s.replace(/\{(name|n|fav|queen)\}/g, ''))) bad(`${where}: stray brace in "${s}"`);
  if (holes(s).length && !/^DATA\.(thoughts|toasts)/.test(where)) bad(`${where}: placeholder outside thoughts / toasts: "${s}"`);
}
const longQueen = queenNames.reduce((a, b) => (len(b) > len(a) ? b : a), ''), longBee = 'W'.repeat(16);
const longFav = Object.values(DATA.species || {}).map((s) => s.name).reduce((a, b) => (len(b) > len(a) ? b : a), '');
let thoughtMax = 0, favN = 0, queenN = 0;
thoughts.forEach((s, i) => {
  const h = holes(s);
  for (const k of h) if (k !== 'fav' && k !== 'queen') bad(`thoughts[${i}]: only {fav} and {queen} are allowed: "${s}"`);
  if (new Set(h).size !== h.length) bad(`thoughts[${i}]: a placeholder appears twice (the engine fills each once): "${s}"`);
  const full = s.replace('{fav}', longFav).replace('{queen}', longQueen);
  thoughtMax = Math.max(thoughtMax, len(full));
  if (len(full) > 60) bad(`thoughts[${i}]: ${len(full)} chars > 60 when filled: "${full}"`);
  if (h.includes('fav')) favN++;
  if (h.includes('queen')) { queenN++; if (!/Queen \{queen\}/.test(s)) warn(`thoughts[${i}]: {queen} is a bare name; write "Queen {queen}": "${s}"`); }
  if (/^\{fav\}|[.!?] \{fav\}/.test(s)) warn(`thoughts[${i}]: {fav} opens a sentence (species names arrive capitalised, fine, but check): "${s}"`);
});
if (thoughts.length % 7 === 0) warn(`thoughts: ${thoughts.length} is a multiple of 7; the engine steps by 7 per bee, so bees would share thoughts`);

/* ── 3. keyed tables ── */
const pair = (o, where, max) => {
  if (!o || typeof o !== 'object') return bad(`${where}: missing`);
  sameKeys(o, ['name', 'blurb'], where);
  if (!isStr(o.name)) bad(`${where}.name: not a string`);
  if (!isStr(o.blurb)) bad(`${where}.blurb: not a string`);
  else if (max && len(o.blurb) > max) bad(`${where}.blurb: ${len(o.blurb)} chars > ${max}`);
};
sameKeys(DATA.roles, ROLES, 'roles'); for (const r of ROLES) pair((DATA.roles || {})[r], `roles.${r}`);
sameKeys(DATA.species, SPECIES, 'species'); for (const s of SPECIES) pair((DATA.species || {})[s], `species.${s}`, 90);
sameKeys(DATA.upgrades, UPGRADES, 'upgrades'); for (const u of UPGRADES) pair((DATA.upgrades || {})[u], `upgrades.${u}`, 70);
for (const s of SPECIES) { const n = ((DATA.species || {})[s] || {}).name; if (n && fold(n) !== s) bad(`species.${s}.name "${n}" does not match its id`); }
if (beeRanks[0] !== 'Larva Graduate' || beeRanks[9] !== 'Living Legend') bad('beeRanks: the contract runs from "Larva Graduate" to "Living Legend"');
for (const r of beeRanks) if (/^[aeiou]/i.test(r)) bad(`beeRanks: "${r}" starts with a vowel; the engine says "is now a ${r}!"`);
if (levelTitles[0] !== 'Window-Box Dreamer' || levelTitles[39] !== 'Mayor of Buzzville') bad(`levelTitles: the contract runs from "Window-Box Dreamer" to "Mayor of Buzzville" (got "${levelTitles[0]}" … "${levelTitles[39]}")`);
for (const t of levelTitles) if (len(t) > 26) bad(`levelTitles: "${t}" is ${len(t)} chars; keep the HUD title within 26`);
for (const r of beeRanks) if (len(r) > 16) bad(`beeRanks: "${r}" longer than 16 chars`);

/* ── 4. achievements ── */
const A = Array.isArray(DATA.achievements) ? DATA.achievements : [];
if (A.length < 60) bad(`achievements: ${A.length}, need at least 60`);
// one glyph, drawn in colour without a variation selector, and no newer than Emoji 11 (2018) so old Windows and Android have it
const EMOJI12UP = /[\u{1F6D5}-\u{1F6DF}\u{1F6FA}-\u{1F6FF}\u{1F7E0}-\u{1F7FF}\u{1F90C}-\u{1F90F}\u{1F93F}\u{1F971}\u{1F972}\u{1F977}-\u{1F979}\u{1F9A3}-\u{1F9AF}\u{1F9BA}-\u{1F9BF}\u{1F9C3}-\u{1F9CF}\u{1FA70}-\u{1FAFF}]/u;
const goodIcon = (s) => typeof s === 'string' && [...s].length === 1 && /^\p{Emoji_Presentation}$/u.test(s) && !EMOJI12UP.test(s);
const ids = new Set(), names = new Set(), icons = new Map(), pairs = new Set(), ladders = {}, tierN = [0, 0, 0, 0, 0, 0];
let hidden = 0, nameMax = 0, descMax = 0;
A.forEach((a, i) => {
  const w = `achievements[${i}]${a && a.id ? ' ' + a.id : ''}`;
  if (!a || typeof a !== 'object') return bad(`${w}: not an object`);
  for (const k of Object.keys(a)) if (!['id', 'name', 'desc', 'icon', 'stat', 'goal', 'tier', 'hidden'].includes(k)) bad(`${w}: unexpected key "${k}"`);
  for (const k of ['id', 'name', 'desc', 'icon', 'stat']) if (!isStr(a[k])) bad(`${w}: ${k} is not a non-empty string`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.id || '')) bad(`${w}: id is not kebab-case`);
  if (ids.has(a.id)) bad(`${w}: duplicate id`); ids.add(a.id);
  if (names.has(fold(a.name || ''))) bad(`${w}: duplicate name "${a.name}"`); names.add(fold(a.name || ''));
  if (!STATS.includes(a.stat)) bad(`${w}: unknown stat "${a.stat}"`);
  if (!Number.isInteger(a.goal) || a.goal <= 0) bad(`${w}: goal ${a.goal} is not a positive integer`);
  if (MAXGOAL[a.stat] && a.goal > MAXGOAL[a.stat]) bad(`${w}: goal ${a.goal} exceeds the maximum ${MAXGOAL[a.stat]} of ${a.stat}`);
  if (MINGOAL[a.stat] && a.goal < MINGOAL[a.stat]) bad(`${w}: goal ${a.goal} is met before the game starts (${a.stat} starts near ${MINGOAL[a.stat] - 1})`);
  if (!Number.isInteger(a.tier) || a.tier < 1 || a.tier > 5) bad(`${w}: tier ${a.tier} is not 1..5`);
  if ('hidden' in a && a.hidden !== true) bad(`${w}: hidden must be true or absent`);
  if (a.hidden) hidden++;
  if (!goodIcon(a.icon)) bad(`${w}: icon "${a.icon}" is not one widely supported emoji (U+${[...String(a.icon)].map((c) => c.codePointAt(0).toString(16)).join(' U+')})`);
  if (icons.has(a.icon)) bad(`${w}: icon ${a.icon} already used by ${icons.get(a.icon)}`); icons.set(a.icon, a.id);
  const key = `${a.stat}:${a.goal}`;
  if (pairs.has(key)) bad(`${w}: duplicate (stat, goal) pair ${key}`); pairs.add(key);
  (ladders[a.stat] = ladders[a.stat] || []).push({ ...a, i });
  if (a.tier >= 1 && a.tier <= 5) tierN[a.tier]++;
  // the description must say what to do, with the number in it (or a plain "a / first / all N" for one-off goals)
  const d = a.desc || '', num = a.goal.toLocaleString('en-US');
  const says = a.goal === 1 ? /\b(an?|first|one|1)\b/i.test(d) : new RegExp(`(^|[^\\d,.])${num.replace(/,/g, ',?')}($|[^\\d,])`).test(d);
  if (!says) bad(`${w}: description does not state the goal ${num}: "${d}"`);
  for (const m of d.replace(/\(.*?\)/g, '').match(/\d[\d,]*/g) || []) if (+m.replace(/,/g, '') !== a.goal) bad(`${w}: description names ${m}, the goal is ${num}`);
  for (const m of (a.name || '').match(/\d+/g) || []) if (+m !== a.goal) bad(`${w}: name says ${m}, the goal is ${a.goal}`);
  const WORDS = { ten: 10, fifty: 50, third: 3 };
  for (const [word, n] of Object.entries(WORDS)) if (new RegExp(`\\b${word}\\b`, 'i').test(a.name || '') && n !== a.goal) bad(`${w}: name says "${word}", the goal is ${a.goal}`);
  if (/[.!]$/.test(d)) bad(`${w}: description ends with punctuation: "${d}"`);
  if (!/^[A-Z]/.test(d)) bad(`${w}: description does not start with a capital: "${d}"`);
  if (/[.!]$/.test(a.name) && !/[!?]$/.test(a.name)) bad(`${w}: name ends with a full stop`);
  nameMax = Math.max(nameMax, len(a.name || '')); descMax = Math.max(descMax, len(d));
  if (len(a.name || '') > 26) bad(`${w}: name is ${len(a.name)} chars > 26`);
  if (len(d) > 48) bad(`${w}: description is ${len(d)} chars > 48`);
});
if (hidden < 6 || hidden > 10) bad(`achievements: ${hidden} hidden, want about 8`);
for (const [stat, l] of Object.entries(ladders)) {
  const byFile = l.map((a) => a.goal), sorted = [...l].sort((a, b) => a.goal - b.goal);
  if (byFile.join() !== sorted.map((a) => a.goal).join()) bad(`ladder ${stat}: rungs are not listed low → high in the file (${byFile.join(', ')})`);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].tier < sorted[i - 1].tier) bad(`ladder ${stat}: tier drops from ${sorted[i - 1].tier} (goal ${sorted[i - 1].goal}) to ${sorted[i].tier} (goal ${sorted[i].goal})`);
    if (sorted[i].i !== sorted[i - 1].i + 1) warn(`ladder ${stat}: rungs ${sorted[i - 1].id} and ${sorted[i].id} are not adjacent in the file`);
  }
  if (sorted.length > 1 && sorted[sorted.length - 1].tier <= sorted[0].tier) bad(`ladder ${stat}: last rung is no harder (tier) than the first`);
  if (sorted.length > 5) { const t = new Set(sorted.map((a) => a.tier)); if (t.size < 5) warn(`ladder ${stat}: ${sorted.length} rungs but only ${t.size} tiers used`); }
}
const unused = STATS.filter((s) => !ladders[s]);
if (unused.length) warn(`achievements: stats with no achievement: ${unused.join(', ')}`);

/* ── 5. tips and toasts ── */
sameKeys(DATA.toasts, TOASTS, 'toasts');
// what the engine passes to each key (game_world.js / game_api.js say() calls); anything else would show as a literal {…}
const FILLS = { hatch: ['name'], shoo: ['name'], rob: ['n'], night: ['name'], day: ['name'], offline: ['n'], prestige: ['name', 'n'], cap: ['n'] };
let toastMax = 0, toastN = 0;
for (const k of TOASTS) {
  const a = (DATA.toasts || {})[k];
  if (!Array.isArray(a)) { bad(`toasts.${k}: not an array`); continue; }
  if (a.length < 5) bad(`toasts.${k}: ${a.length} lines, need at least 5`);
  const seen = new Set();
  a.forEach((s, i) => {
    if (!isStr(s)) return bad(`toasts.${k}[${i}]: not a string`);
    toastN++;
    if (seen.has(fold(s))) bad(`toasts.${k}: duplicate line "${s}"`); seen.add(fold(s));
    for (const h of holes(s)) {
      if (h !== 'name' && h !== 'n') bad(`toasts.${k}[${i}]: only {name} and {n} are allowed: "${s}"`);
      else if (!(FILLS[k] || []).includes(h)) bad(`toasts.${k}[${i}]: the engine does not fill {${h}} for "${k}": "${s}"`);
    }
    const isQueen = ['night', 'day', 'prestige'].includes(k);
    if (isQueen && /\{name\}/.test(s) && !/Queen \{name\}/.test(s)) bad(`toasts.${k}[${i}]: {name} is the queen's bare name here; write "Queen {name}": "${s}"`);
    const full = s.replace(/\{name\}/g, isQueen ? longQueen : longBee).replace(/\{n\}/g, k === 'cap' ? '500' : k === 'prestige' ? '10' : '999.9M');
    toastMax = Math.max(toastMax, len(full));
    if (len(full) > 70) bad(`toasts.${k}[${i}]: ${len(full)} chars > 70 when filled: "${full}"`);
  });
  for (const h of FILLS[k] || []) if (k !== 'prestige' && k !== 'night' && k !== 'day' && !a.every((s) => s.includes(`{${h}}`))) warn(`toasts.${k}: not every line uses {${h}}`);
}

/* ── 6. text hygiene across every string ── */
const FULLSTOP = /^DATA\.(quirks|thoughts|tips|toasts\.|species\.\w+\.blurb|upgrades\.\w+\.blurb|roles\.\w+\.blurb)/;
const RUDE = /\b(damn|hell|crap|stupid|idiot|dumb|butt|sexy|drunk|beer|wine|booze|kill|die|dies|dead|death|hate|shut up|sucks?|poop|fart|pee|bloody|heck|ass|naked|murder|blood|gun|shoot|shot)\b/i;
for (const [where, s] of strings) {
  if (s !== s.trim()) bad(`${where}: leading or trailing space: "${s}"`);
  if (/\s{2,}|[\t\n\r]/.test(s)) bad(`${where}: double space or control character: "${s}"`);
  if (/[\u2018\u2019\u201C\u201D]/.test(s)) bad(`${where}: curly quote (the file uses straight ones): "${s}"`);
  if (/[\u2013\u2014]|--/.test(s)) bad(`${where}: dash (the file writes full sentences instead): "${s}"`);
  if (/\u2026|\.\.\./.test(s)) bad(`${where}: ellipsis: "${s}"`);
  if (/ [,.;:!?]/.test(s)) bad(`${where}: space before punctuation: "${s}"`);
  if (/[,;:][^\s"')]/.test(s.replace(/\d{1,3}(,\d{3})+/g, ''))) bad(`${where}: missing space after punctuation: "${s}"`);
  if (!/^DATA\.achievements\[\d+\]\.icon$/.test(where) && /\p{Extended_Pictographic}/u.test(s)) bad(`${where}: emoji outside an achievement icon: "${s}"`);
  if (FULLSTOP.test(where) && !/[.!?]["')]?$/.test(s)) bad(`${where}: does not end with . ! or ?: "${s}"`);
  if (FULLSTOP.test(where) && !/^["'(]?[\p{Lu}\d{]/u.test(s)) bad(`${where}: does not start with a capital: "${s}"`);
  if (RUDE.test(s.replace(/Buzzkill/g, ''))) bad(`${where}: not family-friendly? "${s}"`);
  if (/!!|\?\?|!\?|\?!/.test(s)) bad(`${where}: doubled punctuation: "${s}"`);
  if (/\b(favorite|color|neighbor|rumor|favor|cozy|leveling|practices|apologiz|alphabetiz|sympathiz|organiz|realiz|recogniz|center|gray)\w*/i.test(s)) bad(`${where}: American spelling (the UI and contract are British): "${s}"`);
}
// quirks are written without pronouns so they fit any name
quirks.forEach((s, i) => { if (/\b(he|she|his|her|hers|him|they|their|them)\b/i.test(s) && !/They never wave back|Wears them|Misses them|None of them|All of them|Will defend them/.test(s)) warn(`quirks[${i}]: pronoun? "${s}"`); });
// thoughts are first person: no third-person narration about "the bee"
thoughts.forEach((s, i) => { if (/\b(she|her|he|his) (is|was|has|thinks)\b/i.test(s)) warn(`thoughts[${i}]: not first person? "${s}"`); });
// repeated jokes: the same uncommon word carrying two lines of one list
const STOP = new Set('the a an and of to in on is it for at by with from as be are was were has have had not no do does did will would can could that this those these one two three every all any some own just still very more most much many never always about into out up down off over again then than them they his her its our your my me we you i so too if or but when what who how why where which while there here been being little bit day time way thing things go goes get gets make makes take takes say says tell tells keep keeps think thinks like likes know knows see sees look looks first last next new old good best great big small tiny flower flowers bee bees hive honey nectar pollen garden queen wasp wasps buzzville'.split(' '));
const words = (s) => fold(s).replace(/\{\w+\}/g, '').match(/[a-z']{4,}/g) || [];
for (const [key, a] of [['quirks', quirks], ['thoughts', thoughts]]) {
  const m = new Map();
  a.forEach((s) => { for (const w of new Set(words(s))) if (!STOP.has(w)) (m.get(w) || m.set(w, []).get(w)).push(s); });
  for (const [w, l] of m) if (l.length >= 4) warn(`${key}: "${w}" carries ${l.length} lines`);
}

/* ── report ── */
const count = (a) => (Array.isArray(a) ? a.length : 0), longest = (a) => Math.max(0, ...a.map(len));
console.log(`file            ${path.relative(process.cwd(), file)}  ${(Buffer.byteLength(src) / 1024).toFixed(1)} KB`);
console.log(`beeNames        ${count(beeNames)}   longest ${longest(beeNames)} / 16`);
console.log(`queenNames      ${count(queenNames)}   longest ${longest(queenNames)} ("${longQueen}")`);
console.log(`quirks          ${count(quirks)}   longest ${longest(quirks)} / 56`);
console.log(`thoughts        ${count(thoughts)}   longest filled ${thoughtMax} / 60   {fav} in ${favN}, {queen} in ${queenN}`);
console.log(`beeRanks        ${count(beeRanks)}    levelTitles ${count(levelTitles)}   longest title ${longest(levelTitles)}`);
console.log(`species         ${Object.keys(DATA.species || {}).length}    longest blurb ${longest(Object.values(DATA.species || {}).map((s) => s.blurb || ''))} / 90`);
console.log(`upgrades        ${Object.keys(DATA.upgrades || {}).length}    longest blurb ${longest(Object.values(DATA.upgrades || {}).map((s) => s.blurb || ''))} / 70`);
console.log(`tips            ${count(tips)}   longest ${longest(tips)} / 90`);
console.log(`toasts          ${Object.keys(DATA.toasts || {}).length} keys, ${toastN} lines, longest filled ${toastMax} / 70`);
console.log(`achievements    ${A.length}   tiers 1..5 = ${tierN.slice(1).join(' / ')}   hidden ${hidden}   stats used ${Object.keys(ladders).length} / ${STATS.length}   longest name ${nameMax}, desc ${descMax}`);
if (process.argv.includes('--ladders')) for (const s of STATS) if (ladders[s]) console.log(`  ${s.padEnd(18)} ${ladders[s].map((a) => `${a.goal.toLocaleString('en-US')}·t${a.tier}${a.hidden ? '·hidden' : ''}`).join('   ')}`);
for (const w of warns) console.log('warn  ' + w);
for (const e of errs) console.log('FAIL  ' + e);
console.log(errs.length ? `\n${errs.length} FAILED, ${warns.length} warnings` : `\nOK: every check passed (${warns.length} warnings)`);
process.exit(errs.length ? 1 : 0);
