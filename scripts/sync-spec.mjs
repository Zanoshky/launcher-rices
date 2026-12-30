// Takes the list of options that a rice can share from the conf spec of each app's guide.
//   node scripts/sync-spec.mjs <hyprtile-conf.json> <phosphor-conf.json> <hyprtile versionCode> <phosphor versionCode>
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, APPS } from './rices.mjs';
// The form of the lines that are not one key with one value.
const NAME = '[A-Za-z0-9_-]{1,40}', NUM = '-?\\d+(\\.\\d+)?';
const FORM = {
  workspace: `^\\d{1,2}(\\s*,\\s*(grid \\d{1,2}x\\d{1,2}|name:[^,#{}=]{1,24}|${NAME}( \\d{1,2}x\\d{1,2}\\+\\d{1,2}\\+\\d{1,2})?(\\s*/\\s*\\d{1,2}x\\d{1,2}\\+\\d{1,2}\\+\\d{1,2})?))*$`,
  split: `^\\d{1,2}(\\s*,\\s*(-|${NUM}[hv]?))*$`,
  bezier: `^${NAME}(\\s*,\\s*${NUM}){4}$`,
  animation: `^${NAME}\\s*,\\s*[01](\\s*,\\s*[A-Za-z0-9_.% -]{1,40}){0,3}$`,
  parts: `^[A-Za-z0-9_-]{1,30}(\\s*\\+\\s*[A-Za-z0-9_-]{1,30})*$`,
};
const form = (section, key) => FORM[section === 'parts' ? 'parts' : key.replace(/^folded_/, '')];
const [, , a, b, ma, mb] = process.argv;
[a, b].forEach((file, i) => {
  if (!file || file === '-') return;
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (s.app !== APPS[i]) throw new Error(`${file} is not the spec of ${APPS[i]}`);
  const options = s.options.filter((o) => o.share).map(({ section, key, kind, min, max, values }) => ({ section, key, kind, ...(min != null && { min }), ...(max != null && { max }), ...(values?.length && { values }) }));
  if (options.length < 20) throw new Error(`${file} has only ${options.length} shared options`);
  const lines = (s.lines ?? []).filter((l) => l.share).map(({ section, pattern }) => {
    const key = section === 'parts' ? '*' : pattern.split('=')[0].trim(), re = form(section, key);
    if (!re) throw new Error(`no form for the line ${section}:${key}`);
    return { section, key, re };
  });
  fs.writeFileSync(path.join(ROOT, 'spec', `${s.app}.json`), JSON.stringify({ app: s.app, version: s.version, min: Number([ma, mb][i]), options, lines }, null, 1) + '\n');
  console.log(s.app, options.length, 'options,', lines.length, 'free lines');
});
