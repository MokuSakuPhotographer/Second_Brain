const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const plugin = path.resolve(__dirname, '../../plugins/vault-pet');
const reference = path.join(__dirname, 'backups', '2.12.0-original');
const mainStart = '__defs["kit/i18n"] = function';
const mainEnd = '__defs["kit/pixelart"] = function';
const frameStart = '/* kit/i18n.js */';
const frameEnd = '/* kit/pixelart.js */';
const marker = '/* Vault Pet Japanese translation */';
const commandKeys = /cmd\('[^']+', '([^']+)'/g;

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function bounds(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert(from >= 0 && to > from, 'Vault Pet i18n bundle layout changed.');
  assert.equal(source.indexOf(start, from + start.length), -1, 'Ambiguous i18n start.');
  return [from, to];
}

function catalogs(source) {
  const [hostFrom, hostTo] = bounds(source, mainStart, mainEnd);
  const host = { __defs: {}, bundle: { exports: {} } };
  vm.runInNewContext(source.slice(hostFrom, hostTo) +
    '\n__defs["kit/i18n"](bundle, bundle.exports);', host, { timeout: 5000 });
  const [frameFrom, frameTo] = bounds(source, frameStart, frameEnd);
  const frame = { window: {} };
  frame.globalThis = frame.window;
  vm.runInNewContext(source.slice(frameFrom, frameTo), frame, { timeout: 5000 });
  assert(host.bundle.exports.UI?.en && frame.window.I18N?.UI?.en, 'English catalog missing.');
  return [host.bundle.exports, frame.window.I18N];
}

function syntax(source, label) {
  // Main.js is CommonJS and takes the same Node parser used for the patch script.
  const result = spawnSync(process.execPath, ['--check', '--input-type=commonjs'],
    { input: source, encoding: 'utf8', windowsHide: true });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, label + '\n' + result.stderr);
}

function appendTranslations(source, start, end, extension) {
  const [from, to] = bounds(source, start, end);
  const segment = source.slice(from, to);
  let patched = replace(segment, "const LANGS = ['ko', 'en', 'zh', 'ru'];",
    "const LANGS = ['ko', 'en', 'zh', 'ru', 'ja'];");
  patched = replace(patched, "'ru-RU'};", "'ru-RU', ja: 'ja-JP'};");
  if (start === mainStart) {
    const closing = patched.lastIndexOf('\n};');
    assert(closing >= 0 && patched.slice(closing).trim() === '};', 'Unexpected i18n module end.');
    patched = patched.slice(0, closing) + '\n' + extension + patched.slice(closing);
  } else {
    patched += extension + '\n';
  }
  return source.slice(0, from) + patched + source.slice(to);
}

function replace(source, oldText, newText) {
  const at = source.indexOf(oldText);
  assert(at >= 0 && source.indexOf(oldText, at + oldText.length) < 0,
    'Expected one match: ' + oldText);
  return source.slice(0, at) + newText + source.slice(at + oldText.length);
}

function placeholders(text) {
  return [...new Set(Array.from(text.matchAll(/\{(\w+)(?:#[^}]+)?\}/g), match => match[1]))].sort();
}

function dictionaries(original, current) {
  const translated = {};
  const deferred = [];
  const tsv = read(path.join(__dirname, 'ja-ui.tsv'));
  for (const row of tsv.trimEnd().split(/\r?\n/)) {
    const tab = row.indexOf('\t');
    const key = row.slice(0, tab);
    const value = row.slice(tab + 1).replaceAll('\\n', '\n');
    assert(tab > 0 && value && !Object.hasOwn(translated, key), 'Invalid or duplicate row: ' + key);
    assert(Object.hasOwn(original.UI.en, key), 'Unknown translation key: ' + key);
    assert.deepEqual(placeholders(value), placeholders(original.UI.en[key]), 'Variables changed: ' + key);
    if (current.UI.en[key] !== original.UI.en[key]) {
      deferred.push(key);
      continue;
    }
    translated[key] = value;
  }
  const spoken = {};
  const spokenFile = path.join(__dirname, 'ja-lines.json');
  if (fs.existsSync(spokenFile)) {
    for (const [key, values] of Object.entries(JSON.parse(read(spokenFile)))) {
      const before = original.LINE.en[key];
      assert(before && Array.isArray(values) && values.length > 0, 'Unknown speech key: ' + key);
      if (JSON.stringify(before) !== JSON.stringify(current.LINE.en[key])) {
        deferred.push('LINE.' + key);
        continue;
      }
      assert.equal(values.length, before.angel.length, 'Speech variant count changed: ' + key);
      for (let i = 0; i < values.length; i++) {
        assert.deepEqual(placeholders(values[i]), placeholders(before.angel[i]), 'Speech variables changed: ' + key);
        assert.equal(values[i].split('||').length, before.angel[i].split('||').length, 'Speech pages changed: ' + key);
      }
      spoken[key] = { angel: values };
    }
  }
  return { translated, spoken, deferred };
}

function serialize(data) {
  return JSON.stringify(data, null, 2)
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029')
    .replaceAll('<', '\\u003c');
}

function compile(source, originalSource) {
  const [referenceHost] = catalogs(originalSource);
  const [host, frame] = catalogs(source);
  if (host.LANGS.includes('ja') || frame.LANGS.includes('ja')) {
    throw Error('This version already includes Japanese. Use the built-in language option.');
  }
  assert.deepEqual(JSON.stringify(host.UI.en), JSON.stringify(frame.UI.en),
    'Host and iframe English catalogs differ.');
  const { translated, spoken, deferred } = dictionaries(referenceHost, host);
  const extension = marker + '\n' +
    "(function (root) {\n" +
    "  const I = typeof module === 'object' && module.exports && module.exports.UI ? module.exports : root.I18N;\n" +
    '  I.UI.ja = { ...I.UI.en, ...' + serialize(translated) + ' };\n' +
    '  I.LINE.ja = { ...I.LINE.en, ...' + serialize(spoken) + ' };\n' +
    "})(typeof globalThis !== 'undefined' ? globalThis : this);";
  let result = appendTranslations(source, mainStart, mainEnd, extension);
  result = appendTranslations(result, frameStart, frameEnd, extension);
  const option = ".addOption('ru', 'Русский')";
  result = replace(result, option, option + "\n          .addOption('ja', '日本語')");
  const optionHtml = '<option value="ru"';
  const lines = result.split('\n');
  const index = lines.findIndex(line => line.includes(optionHtml));
  assert(index >= 0 && !lines.slice(index + 1).some(line => line.includes(optionHtml)),
    'Could not locate the house language selector.');
  lines.splice(index + 1, 0, lines[index].replaceAll('"ru"', '"ja"')
    .replaceAll("'ru'", "'ja'").replace('Русский', '日本語'));
  result = lines.join('\n');
  // Use the existing shop translation key for the two badges.
  const badge = "'<span class=\"new\">NEW</span>'";
  assert.equal(result.split(badge).length - 1, 2, 'New item badges moved.');
  result = result.replaceAll(badge, "(T.lang === 'ja' ? '<span class=\"new\">' + esc(t('shop.new')) + '</span>' : " + badge + ")");
  const spokenHour = "if (lang === 'ru') return `${h}:00`;";
  result = replace(result, spokenHour, spokenHour + "\n  if (lang === 'ja') return `${h}時`;");
  const statsHour = ": T.lang === 'ru' ? `${h}:00`";
  result = replace(result, statsHour, statsHour + "\n  : T.lang === 'ja' ? `${h}時`");
  assert.equal(host.UI.en['set.resetPhrase'], translated['set.resetPhrase'], 'Reset phrase changed.');
  return { result, translated, spoken, deferred };
}

function verify(source, original, translated, spoken) {
  syntax(source, 'After localization');
  const before = catalogs(original);
  const after = catalogs(source);
  for (let i = 0; i < after.length; i++) {
    const dict = after[i];
    const old = before[i];
    assert.equal(new dict.Strings('ja').locale, 'ja-JP');
    for (const lang of old.LANGS) {
      assert.equal(JSON.stringify(dict.UI[lang]), JSON.stringify(old.UI[lang]));
      assert.equal(JSON.stringify(dict.LINE[lang]), JSON.stringify(old.LINE[lang]));
    }
    const strings = new dict.Strings('ja');
    for (const key of Object.keys(translated)) assert.equal(strings.t(key), translated[key], key);
    for (const key of Object.keys(spoken)) {
      assert.equal(JSON.stringify(strings.lines(key)), JSON.stringify(spoken[key].angel), key);
    }
    for (const [, key] of original.matchAll(commandKeys)) {
      assert(Object.hasOwn(translated, key), 'Command name is missing: ' + key);
    }
  }
}

function install(staged, directory) {
  const previous = new Map(staged.map(([filename]) => [filename, read(path.join(directory, filename))]));
  const applied = [];
  const token = randomUUID();
  try {
    for (const [filename, content] of staged) {
      const pending = path.join(__dirname, token + '-' + filename + '.pending');
      const destination = path.join(plugin, filename);
      assert.equal(read(destination), previous.get(filename), 'File changed during localization: ' + filename);
      fs.writeFileSync(pending, content, { flag: 'wx' });
      fs.renameSync(pending, destination);
      applied.push(filename);
      assert.equal(read(destination), content);
    }
  } catch (error) {
    for (const filename of applied.reverse()) {
      if (read(path.join(plugin, filename)) !== staged.find(([name]) => name === filename)[1]) continue;
      const pending = path.join(__dirname, token + '-' + filename + '-restore.pending');
      fs.copyFileSync(path.join(directory, filename), pending, fs.constants.COPYFILE_EXCL);
      fs.renameSync(pending, path.join(plugin, filename));
    }
    throw error;
  }
}

function activate(raw) {
  const before = JSON.parse(raw);
  if (before.settings?.language === 'ja') return raw;
  assert.equal(before.settings?.language, 'en',
    'Existing language is not English. Select 日本語 in the plugin settings after applying.');
  const result = replace(raw, '"language": "en"', '"language": "ja"');
  before.settings.language = 'ja';
  assert.deepEqual(JSON.parse(result), before);
  return result;
}

function main() {
  const args = new Set(process.argv.slice(2));
  assert([...args].every(arg => ['--check', '--select-japanese'].includes(arg)),
    'Usage: node apply.cjs [--check] [--select-japanese]');
  const rawManifest = read(path.join(plugin, 'manifest.json'));
  const manifest = JSON.parse(rawManifest);
  assert.equal(manifest.id, 'vault-pet');
  assert(/^[\w.-]+$/.test(manifest.version), 'Invalid version.');
  const original = read(path.join(plugin, 'main.js'));
  syntax(original, 'Before localization');
  if (original.includes(marker)) {
    assert.equal(original.split(marker).length - 1, 2, 'Only one localization catalog exists.');
    const [host, frame] = catalogs(original);
    assert.equal(new host.Strings('ja').locale, 'ja-JP');
    assert.equal(new frame.Strings('ja').locale, 'ja-JP');
    console.log('Japanese is already installed. For language selection use the plugin settings.');
    return;
  }

  const referenceSource = read(path.join(reference, 'main.js'));
  const { result, translated, spoken, deferred } = compile(original, referenceSource);
  verify(result, original, translated, spoken);
  const metadataTranslation = 'ノート習慣を身につけるためのドット絵の猫。集中タイマー、やることリスト、ノートマップのほか、リンク、タグ、デイリーノート、ノート整理のクエストがあります。ノートを書くと成長し、衣装やおもちゃで一緒に遊べます。';
  const referenceDescription = JSON.parse(read(path.join(reference, 'manifest.json'))).description;
  const updated = [['main.js', result]];
  if (manifest.description === referenceDescription) {
    const next = replace(rawManifest, JSON.stringify(manifest.description), JSON.stringify(metadataTranslation));
    assert.deepEqual(JSON.parse(next), { ...manifest, description: metadataTranslation });
    updated.push(['manifest.json', next]);
  } else {
    deferred.push('manifest.description');
  }
  if (args.has('--select-japanese')) {
    const raw = read(path.join(plugin, 'data.json'));
    const next = activate(raw);
    if (raw !== next) updated.push(['data.json', next]);
  }
  const [current] = catalogs(original);
  const coverage = Object.keys(translated).length;
  const speechCoverage = Object.keys(spoken).length;
  const spokenGroups = Object.values(current.LINE.en).filter(group => group.angel?.length).length;
  console.log('UI: ' + coverage + '/' + Object.keys(current.UI.en).length +
    ', speech groups: ' + speechCoverage + '/' + spokenGroups);
  if (deferred.length) console.log('Changed upstream text, kept in English:\n' + deferred.join('\n'));
  if (args.has('--check')) {
    console.log('Syntax, both catalogs, command names and planned changes checked.');
    return;
  }

  const directory = path.join(__dirname, 'backups', manifest.version + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID());
  fs.cpSync(plugin, directory, { recursive: true, errorOnExist: true, force: false, verbatimSymlinks: true });
  for (const entry of fs.readdirSync(plugin, { recursive: true, withFileTypes: true })) {
    const source = path.join(entry.parentPath, entry.name);
    const target = path.join(directory, path.relative(plugin, source));
    if (entry.isFile()) {
      assert(fs.readFileSync(source).equals(fs.readFileSync(target)), 'Backup mismatch: ' + entry.name);
    } else if (entry.isSymbolicLink()) {
      assert.equal(fs.readlinkSync(source), fs.readlinkSync(target), 'Backup link mismatch: ' + entry.name);
    } else {
      assert(entry.isDirectory() && fs.statSync(target).isDirectory(), 'Unexpected plugin entry: ' + entry.name);
    }
  }
  assert.equal(read(path.join(directory, 'main.js')), original, 'Main changed during localization.');
  assert.equal(read(path.join(directory, 'manifest.json')), rawManifest, 'Manifest changed during localization.');
  if (args.has('--select-japanese') && updated.some(([file]) => file === 'data.json')) {
    assert.equal(activate(read(path.join(directory, 'data.json'))),
      updated.find(([file]) => file === 'data.json')[1], 'Settings changed during localization.');
  }
  install(updated, directory);
  console.log('Backup: ' + directory);
  console.log('Updated: ' + updated.map(([name]) => name).join(', '));
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
