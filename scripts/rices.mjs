// The rules of the rice store, in one place: read, check and build.
//   node scripts/rices.mjs check                 checks every rice
//   node scripts/rices.mjs build                 checks, then writes docs/<app>.json and docs/index.html
//   node scripts/rices.mjs issue <event.json>    checks the rice in an issue and prints the result as Markdown
//   node scripts/rices.mjs accept <event.json>   writes the rice of an issue to a file, then builds
import fs from 'node:fs';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const APPS = ['hyprtile', 'phosphor'];
export const MAX = { text: 24000, lines: 1400, line: 400, name: 40, by: 40, about: 120, rices: 500, index: 1000000 };

export const clean = (s, n) => String(s ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n).trim();
export const slug = (s) => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

export const loadSpec = (app) => JSON.parse(fs.readFileSync(path.join(ROOT, 'spec', `${app}.json`), 'utf8'));

const BOOL = new Set(['true', 'false', 'on', 'off', 'yes', 'no', '1', '0']);
const NUM = /^-?\d+(\.\d+)?$/;
// A value never holds an address, a path or an address of a file.
const UNSAFE = /:\/\/|\bfile:|\bcontent:|\/(sdcard|storage|data|system)\b|@/i;

function badValue(o, v) {
  if (UNSAFE.test(v)) return 'the value holds an address or a path';
  if (o.kind === 'bool') return BOOL.has(v.toLowerCase()) ? '' : 'the value must be on or off';
  if (o.kind === 'int' || o.kind === 'float') {
    if (!NUM.test(v)) return 'the value must be a number';
    if (o.kind === 'int' && !/^-?\d+$/.test(v)) return 'the value must be a whole number';
    if (o.min != null && +v < o.min) return `the lowest value is ${o.min}`;
    if (o.max != null && +v > o.max) return `the highest value is ${o.max}`;
    return '';
  }
  if (o.kind === 'word') return !o.values?.length || o.values.map(String).includes(v) ? '' : 'the value is not one of the words of this option';
  if (o.kind === 'list' && o.values?.length) {
    const bad = v.split(',').map((x) => x.trim()).filter((x) => x && x !== 'none' && !o.values.map(String).includes(x));
    return bad.length ? `not an item of this option: ${bad[0].slice(0, 30)}` : '';
  }
  return '';
}

/** Reads a rice and returns { lines, problems }. A line counts only when the app's list of shared options has it. */
export function check(text, spec) {
  const problems = [];
  if (typeof text !== 'string' || !text.trim()) return { lines: 0, problems: ['The rice is empty.'] };
  if (text.length > MAX.text) return { lines: 0, problems: [`The rice is longer than ${MAX.text} characters.`] };
  const all = text.replace(/\r\n?/g, '\n').split('\n');
  if (all.length > MAX.lines) return { lines: 0, problems: [`The rice has more than ${MAX.lines} lines.`] };
  const byName = new Map(spec.options.map((o) => [`${o.section}:${o.key}`, o]));
  const free = (spec.lines ?? []).map((l) => ({ ...l, re: new RegExp(l.re) }));
  const stack = [];
  let lines = 0;
  const say = (n, line, why) => problems.push(`Line ${n}, \`${clean(line, 60).replaceAll('`', "'")}\`: ${why}.`);
  all.forEach((raw, i) => {
    const n = i + 1;
    if (raw.length > MAX.line) return say(n, raw, `longer than ${MAX.line} characters`);
    const line = raw.split('#')[0].trim();
    if (!line) return;
    if (line.endsWith('{')) { stack.push(line.slice(0, -1).trim()); if (stack.length > 4) say(n, line, 'too many sections inside each other'); return; }
    if (line === '}') { if (!stack.length) say(n, line, 'a closing bracket with no section'); else stack.pop(); return; }
    const eq = line.indexOf('=');
    if (eq < 1) return say(n, line, 'not a setting');
    const section = stack.join('.'), key = line.slice(0, eq).trim(), v = line.slice(eq + 1).trim();
    const f = free.find((l) => l.section === section && (l.key === key || l.key === '*'));
    if (f) { if (f.re.test(v) && !UNSAFE.test(v)) lines++; else say(n, line, 'the value does not have the form of this line'); return; }
    const o = byName.get(`${section}:${key}`);
    if (!o) return say(n, line, 'not an option that a rice can share');
    const bad = badValue(o, v);
    if (bad) say(n, line, bad); else lines++;
  });
  if (stack.length) problems.push('A section has no closing bracket.');
  if (!lines && !problems.length) problems.push('The rice changes nothing.');
  return { lines, problems };
}

const HEAD = /^#\s*(name|by|about|min)\s*:\s*(.*)$/i;
export function readRice(app, file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
  const meta = {}; const body = [];
  for (const l of text.split('\n')) { const m = HEAD.exec(l); if (m && !body.length) meta[m[1].toLowerCase()] = m[2]; else if (body.length || l.trim()) body.push(l); }
  return { id: path.basename(file, '.conf'), name: clean(meta.name, MAX.name), by: clean(meta.by, MAX.by), about: clean(meta.about, MAX.about), min: Number(meta.min ?? 0) || loadSpec(app).min, conf: body.join('\n').trim() + '\n' };
}

export function all(app) {
  const dir = path.join(ROOT, app);
  return fs.readdirSync(dir).filter((f) => f.endsWith('.conf')).sort().map((f) => readRice(app, path.join(dir, f)));
}

export function checkAll() {
  const bad = [];
  for (const app of APPS) {
    const spec = loadSpec(app), list = all(app);
    if (list.length > MAX.rices) bad.push(`${app}: more than ${MAX.rices} rices`);
    for (const r of list) {
      if (r.id !== slug(r.id)) bad.push(`${app}/${r.id}: the file name must use a to z, 0 to 9 and hyphens`);
      if (!r.name || !r.by) bad.push(`${app}/${r.id}: the name or the maker is missing`);
      for (const p of check(r.conf, spec).problems) bad.push(`${app}/${r.id}: ${p}`);
    }
  }
  return bad;
}

/** The link of a rice, the same form the apps make: raw deflate, then base64url. */
export const link = (app, conf) => `https://zanoshky.github.io/${app}-launcher/rice.html#r=${deflateRawSync(Buffer.from(conf, 'utf8'), { level: 9 }).toString('base64url')}`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function build() {
  const bad = checkAll();
  if (bad.length) throw new Error(bad.join('\n'));
  const lists = {};
  for (const app of APPS) {
    lists[app] = all(app);
    const json = JSON.stringify({ v: 1, app, rices: lists[app] }) + '\n';
    if (json.length > MAX.index) throw new Error(`${app}.json is over ${MAX.index} bytes`);
    fs.writeFileSync(path.join(ROOT, 'docs', `${app}.json`), json);
  }
  const page = fs.readFileSync(path.join(ROOT, 'scripts', 'page.html'), 'utf8');
  const cards = (app) => lists[app].map((r) => {
    const img = fs.existsSync(path.join(ROOT, 'docs', 'img', app, `${r.id}.webp`)) ? `<img src="img/${app}/${r.id}.webp" width="270" height="600" alt="" loading="lazy">` : '';
    return `<li class="card" data-app="${app}" data-id="${r.id}">${img}<h3>${esc(r.name)}</h3><p>${esc(r.about)}</p><p class="by">by ${esc(r.by)}</p><a class="btn" href="${esc(link(app, r.conf))}">Open this look</a></li>`;
  }).join('\n');
  fs.writeFileSync(path.join(ROOT, 'docs', 'index.html'), page.replace('<!--HYPRTILE-->', () => cards('hyprtile')).replace('<!--PHOSPHOR-->', () => cards('phosphor')).replaceAll('<!--COUNT-->', String(lists.hyprtile.length + lists.phosphor.length)));
  return lists;
}

/** The fields of an issue made with the form: "### Label" and the answer under it. */
export function fields(body) {
  const out = {};
  for (const part of String(body ?? '').replace(/\r\n?/g, '\n').split(/^### /m).slice(1)) {
    const nl = part.indexOf('\n');
    const label = part.slice(0, nl < 0 ? undefined : nl).trim().toLowerCase();
    let v = nl < 0 ? '' : part.slice(nl + 1).trim();
    const fence = /^(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n?\1\s*$/.exec(v);
    if (fence) v = fence[2];
    if (v === '_No response_') v = '';
    if (!(label in out)) out[label] = v;
  }
  return out;
}

export function fromIssue(issue) {
  const f = fields(issue.body), app = clean(f.app, 20).toLowerCase(), problems = [];
  if (!APPS.includes(app)) return { problems: ['Select Hyprtile or Phosphor as the app.'] };
  const name = clean(f['name of the look'], MAX.name), id = slug(name);
  if (!id) problems.push('The look needs a name with letters or numbers.');
  const spec = loadSpec(app), conf = String(f['the look'] ?? '').trim() + '\n';
  problems.push(...check(conf, spec).problems);
  if (id && fs.existsSync(path.join(ROOT, app, `${id}.conf`))) problems.push(`A look with the name ${id} exists. Please use a different name.`);
  return { app, id, name, by: clean(issue.user?.login, MAX.by), about: clean(f['one line about it'], MAX.about), min: spec.min, conf, problems };
}

function main() {
  const [, , mode, file] = process.argv;
  if (mode === 'check') { const bad = checkAll(); if (bad.length) { console.error(bad.join('\n')); process.exit(1); } console.log('all rices are good'); return; }
  if (mode === 'build') { const l = build(); console.log(APPS.map((a) => `${a}: ${l[a].length}`).join(', ')); return; }
  const issue = JSON.parse(fs.readFileSync(file, 'utf8')).issue;
  const r = fromIssue(issue);
  if (mode === 'issue') {
    console.log(r.problems.length ? `This look needs a change first:\n\n${r.problems.slice(0, 20).map((p) => `- ${p}`).join('\n')}\n\nEdit the issue, and the check runs again.` : `The check passed. **${r.name.replace(/[*_`<>[\]()#@]/g, '')}** for ${r.app} changes only settings that a look can share. Marko looks at it next.`);
    return;
  }
  if (mode === 'accept') {
    if (r.problems.length) { console.error(r.problems.join('\n')); process.exit(1); }
    const head = [`# name: ${r.name}`, `# by: ${r.by}`, `# about: ${r.about}`, `# min: ${r.min}`].join('\n');
    fs.writeFileSync(path.join(ROOT, r.app, `${r.id}.conf`), `${head}\n${r.conf}`);
    build(); console.log(`${r.app}/${r.id}`); return;
  }
  console.error('usage: rices.mjs check | build | issue <event.json> | accept <event.json>'); process.exit(2);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
