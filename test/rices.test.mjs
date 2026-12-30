import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { check, checkAll, fields, fromIssue, link, slug, clean } from '../scripts/rices.mjs';

const spec = { options: [
  { section: '', key: 'theme', kind: 'text' }, { section: 'general', key: 'gaps_in', kind: 'int', min: 0, max: 40 },
  { section: 'decoration.glow', key: 'enabled', kind: 'bool' }, { section: 'bar', key: 'dock', kind: 'word', values: ['show', 'hide'] },
], lines: [{ section: '', key: 'workspace', re: '^\\d, [a-z0-9 ,x+:]*$' }] };
const why = (t) => check(t, spec).problems.join(' ');

test('a good look passes, with nested sections, comments and Windows line ends', () => {
  const r = check('theme = nord # cold\r\ngeneral {\r\n gaps_in = 5\r\n}\r\ndecoration {\n glow {\n enabled = off\n }\n}\nworkspace = 1, grid 4x8, clock 4x2+0+0', spec);
  assert.deepEqual(r, { lines: 4, problems: [] });
});
test('what a look must not hold is refused', () => {
  assert.match(why('general {\n weather_place = Zagreb\n}'), /not an option/);
  assert.match(why('theme = https://example.org/x'), /address/);
  assert.match(why('theme = /sdcard/me.png'), /address or a path/);
  assert.match(why('general {\n gaps_in = 900\n}'), /highest value is 40/);
  assert.match(why('general {\n gaps_in = 1e3\n}'), /must be a number/);
  assert.match(why('bar {\n dock = explode\n}'), /not one of the words/);
  assert.match(why('workspace = 1, $(rm)'), /form of this line/);
  assert.match(why('general {\n gaps_in = 5'), /no closing bracket/);
  assert.match(why(''), /empty/);
  assert.match(why('# only a comment'), /changes nothing/);
  assert.match(why('x'.repeat(24001)), /longer than 24000/);
});
test('the issue form is read, and its text cannot leave its fields', () => {
  const body = '### App\n\nhyprtile\n\n### Name of the look\n\n../../Evening *Mint*\n\n### One line about it\n\n_No response_\n\n### The look\n\n```ini\ntheme = nord\n```\n';
  const f = fields(body);
  assert.equal(f['the look'], 'theme = nord'); assert.equal(f['one line about it'], '');
  const r = fromIssue({ body, user: { login: 'someone' } });
  assert.equal(r.id, 'evening-mint'); assert.equal(r.by, 'someone');
  assert.deepEqual(fromIssue({ body: '### App\n\nother' }).problems, ['Select Hyprtile or Phosphor as the app.']);
});
test('a link holds the exact text', () => {
  const t = 'theme = nord\n# žuto ✓\n', p = link('hyprtile', t).split('#r=')[1];
  assert.match(p, /^[A-Za-z0-9_-]+$/);
  assert.equal(inflateRawSync(Buffer.from(p, 'base64url')).toString(), t);
});
test('names are made safe', () => { assert.equal(slug('  Žuti Mrak!! '), 'zuti-mrak'); assert.equal(clean('a\u0000\n b\u202e', 9), 'a b'); });
test('every look in the store is good', () => assert.deepEqual(checkAll(), []));
