import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
function inspect(source) {
  const file = ts.createSourceFile('input.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const failures = [];
  const containsJapanese = node => japanese.test(node.getText(file));
  const walk = node => {
    if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.kind;
      if (operator === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left)
          && ['textContent', 'innerText', 'placeholder', 'title', 'ariaLabel'].includes(node.left.name.text)
          && containsJapanese(node.right)) failures.push('unmanaged display');
      if ([ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken,
        ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(operator)
          && (ts.isStringLiteralLike(node.left) || ts.isStringLiteralLike(node.right)) && containsJapanese(node)) failures.push('display comparison');
    }
    if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))
        && ['textContent', 'innerText', 'placeholder', 'title', 'ariaLabel'].includes(node.name.text)
        && containsJapanese(node.initializer)) failures.push('unmanaged display');
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)
        && ['text', 'previewText'].includes(node.expression.text) && node.arguments.some(containsJapanese)) failures.push('unmanaged display');
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      if (['createTextNode', 'confirm', 'alert'].includes(name) && node.arguments.some(containsJapanese)) failures.push('unmanaged display');
      if (name === 'setAttribute' && node.arguments.length > 1 && ts.isStringLiteral(node.arguments[0])
          && ['aria-label', 'title', 'placeholder'].includes(node.arguments[0].text) && containsJapanese(node.arguments[1])) failures.push('unmanaged attribute');
    }
    ts.forEachChild(node, walk);
  };
  walk(file); return failures;
}

function duplicateKeys(source) {
  const file = ts.createSourceFile('ja.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const duplicates = [];
  const walk = node => {
    if (ts.isObjectLiteralExpression(node)) {
      const keys = new Set();
      for (const prop of node.properties) {
        if (!ts.isPropertyAssignment(prop) || !(ts.isStringLiteral(prop.name) || ts.isIdentifier(prop.name))) continue;
        const name = prop.name.text; if (keys.has(name)) duplicates.push(name); keys.add(name);
      }
    }
    ts.forEachChild(node, walk);
  };
  walk(file); return duplicates;
}

test('translation inspection detects unmanaged display and comparisons, without comments and dictionary keys', () => {
  assert.deepEqual(inspect("// 日本語 comment\nlet id = 'code'; el.textContent = t('menu.open');"), []);
  assert.ok(inspect("el.textContent = '未管理';").includes('unmanaged display'));
  assert.ok(inspect("text('p', '未管理');").includes('unmanaged display'));
  assert.ok(inspect("Object.assign(el, { textContent: '未管理' });").includes('unmanaged display'));
  assert.ok(inspect("el.setAttribute('aria-label', '開く');").includes('unmanaged attribute'));
  assert.ok(inspect("if (label === 'ポン') run();").includes('display comparison'));
  assert.deepEqual(inspect("if (operation === 'pon') run();"), []);
});

test('duplicate keys are detected before object creation', () => {
  assert.deepEqual(duplicateKeys("const x = { 'a': '一', 'a': '二' };"), ['a']);
  assert.deepEqual(duplicateKeys(readFileSync('src/i18n/ja.ts', 'utf8')), []);
  assert.deepEqual(duplicateKeys(readFileSync('src/i18n/en.ts', 'utf8')), []);
});

test('TypeScript display sinks and string comparisons are scanned across source files', () => {
  const exceptions = new Map([
    ['src/i18n/ja.ts', 'Japanese language resource, not a display sink'],
  ]);
  function files(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
    });
  }
  for (const path of files('src')) {
    if (!exceptions.has(path)) assert.deepEqual(inspect(readFileSync(path, 'utf8')), [], path);
  }
});

test('module-level translation snapshots are caught while deferred translators remain allowed', () => {
  function eagerTranslations(source) {
    const file = ts.createSourceFile('sample.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const found = [];
    const visit = node => {
      if (ts.isFunctionLike(node)) return;
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't') found.push(node.getText(file));
      ts.forEachChild(node, visit);
    };
    for (const statement of file.statements) {
      if (ts.isVariableStatement(statement)) visit(statement.declarationList);
    }
    return found;
  }
  assert.deepEqual(eagerTranslations("const labels = { east: t('wind.east') };"), ["t('wind.east')"]);
  assert.deepEqual(eagerTranslations("const label = () => t('wind.east');"), []);
  function files(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
    });
  }
  for (const path of files('src')) assert.deepEqual(eagerTranslations(readFileSync(path, 'utf8')), [], path);
});

test('every declared YakuId has Japanese and English display entries', async () => {
  const file = ts.createSourceFile('yaku.ts', readFileSync('src/analysis/yaku.ts', 'utf8'), ts.ScriptTarget.Latest, true);
  const declaration = file.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === 'YakuId');
  assert.ok(declaration && ts.isUnionTypeNode(declaration.type));
  const expected = declaration.type.types.map(node => {
    assert.ok(ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal));
    return node.literal.text;
  }).sort();
  const { jaYakuNames } = await import('../src/i18n/ja.ts');
  const { enYakuNames } = await import('../src/i18n/en.ts');
  assert.deepEqual(Object.keys(jaYakuNames).sort(), expected);
  assert.deepEqual(Object.keys(enYakuNames).sort(), expected);
});


test('initial HTML and PWA manifest match Japanese metadata without requiring JavaScript', async () => {
  const { jaMessages } = await import('../src/i18n/ja.ts');
  const html = readFileSync('index.html', 'utf8');
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  assert.equal(html.match(/<html\s+lang="([^"]+)"/u)?.[1], jaMessages['metadata.html.lang']);
  assert.equal(html.match(/<title>([^<]+)<\/title>/u)?.[1], jaMessages['metadata.html.title']);
  assert.equal(html.match(/<meta\s+name="description"\s+content="([^"]+)"/u)?.[1], jaMessages['metadata.html.description']);
  assert.equal(manifest.lang, jaMessages['metadata.manifest.lang']);
  assert.equal(manifest.description, jaMessages['metadata.manifest.description']);
});


test('HTML menu retains fixed Japanese initial labels and matches the build resource', async () => {
  const { jaMessages } = await import('../src/i18n/ja.ts');
  const html = readFileSync('index.html', 'utf8');
  const items = [
    ['new-game', 'menu.offline.new', 'オフラインで新規対局'],
    ['menu-offline-rules', 'menu.offline.rules', 'ルール確認'],
    ['river-test-open', 'menu.river.test', '河テスト'],
    ['online-create-open', 'menu.online.create', '新しくルームを作る'],
    ['online-join-open', 'menu.online.join', 'ルームに参加する'],
    ['menu-room', 'menu.online.room', 'ルーム操作'],
    ['menu-diagnostics', 'menu.diagnostics', '診断ログ'],
  ];
  for (const [id, key, expected] of items) {
    assert.equal(jaMessages[key], expected, key);
    const pattern = new RegExp(`<button\\b[^>]*\\bid="${id}"[^>]*>([^<]*)<\\/button>`, 'u');
    assert.equal(html.match(pattern)?.[1], expected, id);
  }
});

test('annotated initial HTML text and accessible attributes match the Japanese resource', async () => {
  const { jaMessages } = await import('../src/i18n/ja.ts');
  const html = readFileSync('index.html', 'utf8');
  const keys = new Set();
  for (const match of html.matchAll(/<([a-z][\w-]*)([^<>]*\bdata-i18n-text="([^"]+)"[^<>]*)>([^<>]*)<\/\1>/giu)) {
    assert.ok(Object.hasOwn(jaMessages, match[3]), match[3]);
    assert.equal(match[4], jaMessages[match[3]], match[3]);
    keys.add(match[3]);
  }
  for (const match of html.matchAll(/<([a-z][\w-]*)([^<>]*\bdata-i18n-(?:aria-label|title|placeholder)="[^"]+"[^<>]*)>/giu)) {
    for (const marker of match[2].matchAll(/\bdata-i18n-(aria-label|title|placeholder)="([^"]+)"/gu)) {
      const attr = new RegExp(`(?:^|\\s)${marker[1]}="([^"]*)"`, 'u').exec(match[2]);
      assert.ok(attr && Object.hasOwn(jaMessages, marker[2]), marker[2]);
      assert.equal(attr[1], jaMessages[marker[2]], marker[2]);
      keys.add(marker[2]);
    }
  }
  assert.ok(keys.size >= 90, 'expected initial UI text and attributes to be covered');
});

test('HTML display scanner rejects unannotated text and attributes', () => {
  function inspectHtml(html) {
    const problems = [];
    for (const match of html.matchAll(/<([a-z][\w-]*)([^<>]*)>([^<>]*[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}][^<>]*)/giu)) {
      if (match[1] !== 'title' && !/\bdata-i18n-(?:text|prefix)="/u.test(match[2])) problems.push(`text:${match[1]}`);
    }
    for (const match of html.matchAll(/<([a-z][\w-]*)([^<>]*)>/giu)) {
      for (const attr of match[2].matchAll(/(?:^|\s)(aria-label|title|placeholder)="([^"]*)"/gu)) {
        if (japanese.test(attr[2]) && !new RegExp(`\\bdata-i18n-${attr[1]}="`, 'u').test(match[2])) problems.push(`attribute:${attr[1]}`);
      }
    }
    return problems;
  }
  assert.deepEqual(inspectHtml('<button data-i18n-text="x">開く</button>'), []);
  assert.ok(inspectHtml('<button>開く</button>').includes('text:button'));
  assert.ok(inspectHtml('<input placeholder="名前">').includes('attribute:placeholder'));
  assert.deepEqual(inspectHtml(readFileSync('index.html', 'utf8')), []);
});

test('mixed-content HTML prefix matches the resource', async () => {
  const { jaMessages } = await import('../src/i18n/ja.ts');
  const html = readFileSync('index.html', 'utf8');
  const match = html.match(/data-i18n-prefix="([^"]+)"[^>]*>([^<]*)/u);
  assert.ok(match && Object.hasOwn(jaMessages, match[1]));
  assert.equal(match[2], jaMessages[match[1]]);
});

// Exceptions are exact literals or one named legacy description function, not file/directory-wide allowlists. SVG glyphs
// are artwork; diagnostic wire/export strings and thrown programmer errors are
// deliberately stable machine-facing data rather than localized UI.
const literalExceptions = new Map([
  ['src/i18n/en.ts', { reason: 'Japanese language self-name in English language picker', values: new Set(['日本語']) }],
  ['src/rendering/tile-svg.ts', { reason: 'mahjong tile SVG glyphs', values: new Set(['一', '二', '三', '四', '五', '六', '七', '八', '九', '">萬</text>']) }],
  ['src/online/diagnostics.ts', { reason: 'stable diagnostic export format', values: new Set([
    'HTTP Request Origin: 未確認（ブラウザーJavaScriptから実際のヘッダーは読めません）',
    'WebSocket Request Origin: 未確認（ブラウザーJavaScriptから実際のHandshakeヘッダーは読めません）',
  ]) }],
  ['src/game/special-draws.ts', { reason: 'programmer-facing invariant error', values: new Set(['九種九牌 is not allowed now']) }],
  ['src/model/match.ts', { reason: 'legacy unused display-name helper retained for compatibility; UI uses typed translation keys', values: new Set(['半荘戦', '東風戦']) }],
  ['src/ui/controller.ts', { reason: 'programmer-facing invariant error', values: new Set(['九種九牌 is not allowed now']) }],
]);
// describeConfirmedRules is a test-facing Japanese compatibility helper; production UI ignores its text and localizes by row id/order in rule-settings.ts.
function unmanagedLiterals(source, path) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const found = [];
  const walk = (node, inLegacyRuleDescriptions = false) => {
    const legacy = inLegacyRuleDescriptions || (path === 'src/model/rules.ts' && ts.isFunctionDeclaration(node)
      && node.name?.text === 'describeConfirmedRules');
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node)
        || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) && japanese.test(node.text)
        && !literalExceptions.get(path)?.values.has(node.text) && !legacy) found.push(node.text);
    ts.forEachChild(node, child => walk(child, legacy));
  };
  walk(file); return found;
}
test('unmanaged Japanese literals are caught even when assigned before rendering', () => {
  assert.deepEqual(unmanagedLiterals("// 表示\nconst code = 'pon';", 'sample.ts'), []);
  assert.deepEqual(unmanagedLiterals("const label = '未管理'; el.textContent = label;", 'sample.ts'), ['未管理']);
  assert.deepEqual(unmanagedLiterals("const x = `残り ${n} 秒`;", 'sample.ts'), ['残り ', ' 秒']);
  function files(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
    });
  }
  for (const path of files('src')) {
    if (path !== 'src/i18n/ja.ts') assert.deepEqual(unmanagedLiterals(readFileSync(path, 'utf8'), path), [], path);
  }
});

test('known socket errors emitted directly by the Worker have client translations', async () => {
  const file = ts.createSourceFile('room.ts', readFileSync('worker/room.ts', 'utf8'), ts.ScriptTarget.Latest, true);
  const codes = new Set();
  const walk = node => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
        && node.expression.name.text === 'sendError' && ts.isStringLiteral(node.arguments[1])) codes.add(node.arguments[1].text);
    ts.forEachChild(node, walk);
  };
  walk(file);
  assert.ok(codes.size > 0);
  const { jaMessages } = await import('../src/i18n/ja.ts');
  const client = readFileSync('src/online/waiting-room.ts', 'utf8');
  const mapped = errorCodesInTable(client, 'socketErrorMessages', 'socket');
  for (const code of codes) {
    assert.ok(Object.hasOwn(jaMessages, `errors.socket.${code}`), code);
    assert.ok(mapped.has(code), code);
  }
});

function errorCodesInTable(source, tableName, scope) {
  const file = ts.createSourceFile('waiting-room.ts', source, ts.ScriptTarget.Latest, true);
  const statement = file.statements.find(node => ts.isVariableStatement(node)
    && node.declarationList.declarations.some(item => ts.isIdentifier(item.name) && item.name.text === tableName));
  assert.ok(statement, tableName);
  const declaration = statement.declarationList.declarations.find(item => ts.isIdentifier(item.name) && item.name.text === tableName);
  const outer = declaration.initializer;
  assert.ok(outer && ts.isAsExpression(outer) && ts.isCallExpression(outer.expression), tableName);
  const map = outer.expression.arguments[0];
  assert.ok(map && ts.isCallExpression(map) && ts.isPropertyAccessExpression(map.expression)
    && map.expression.name.text === 'map' && ts.isArrayLiteralExpression(map.expression.expression), tableName);
  assert.match(map.getText(file), new RegExp('`errors\\.' + scope + '\\.\\$\\{code\\}`', 'u'), tableName);
  return new Set(map.expression.expression.elements.map(item => {
    assert.ok(ts.isStringLiteral(item), tableName);
    return item.text;
  }));
}


test('CSS does not contain unmanaged Japanese generated content', () => {
  const css = readFileSync('src/style.css', 'utf8');
  const inspect = source => [...source.matchAll(/content\s*:\s*(["'])(.*?)\1/gu)]
    .map(match => match[2]).filter(value => japanese.test(value));
  assert.deepEqual(inspect('a::after { content: attr(data-label); }'), []);
  assert.deepEqual(inspect('a::after { content: "裏"; }'), ['裏']);
  assert.deepEqual(inspect(css), []);
});


test('known HTTP error codes returned by the Worker have client display mappings', async () => {
  const codes = new Set();
  for (const path of ['worker/index.ts', 'worker/room.ts', 'worker/rate-limit.ts']) {
    const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
    const walk = node => {
      if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))
          && node.name.text === 'error' && ts.isStringLiteral(node.initializer)) codes.add(node.initializer.text);
      ts.forEachChild(node, walk);
    };
    walk(file);
  }
  const mapped = errorCodesInTable(readFileSync('src/online/waiting-room.ts', 'utf8'), 'roomErrorMessages', 'http');
  const { jaMessages } = await import('../src/i18n/ja.ts');
  for (const code of codes) {
    assert.ok(Object.hasOwn(jaMessages, `errors.http.${code}`), code);
    assert.ok(mapped.has(code), code);
  }
});
