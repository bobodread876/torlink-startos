// Narrow, offline CommonJS bundler for the StartOS JS_BUNDLE hook.
// No npm package hooks, dynamic resolution or execution of dependency code.
const fs = require('node:fs')
const path = require('node:path')
const { createRequire, isBuiltin } = require('node:module')
const ts = require('typescript')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const root = fs.realpathSync('.')
const files = new Map()
const sources = []
const inputs = []
const relative = (p) => path.relative(root, p)
const hash = (buf) => createHash('sha256').update(buf).digest('hex')
function resolve(source, name) {
  const resolver = createRequire(source)
  if (name.startsWith('.') && source.endsWith('.ts')) {
    const dest = path.resolve(path.dirname(source), name)
    for (const p of [dest + '.ts', path.join(dest, 'index.ts')]) {
      if (fs.existsSync(p)) return p
    }
  }
  return resolver.resolve(name)
}
function include(input) {
  const p = fs.realpathSync(input)
  const key = relative(p)
  assert(/^(startos|node_modules)\//.test(key), key)
  if (files.has(p)) return files.get(p)
  const id = files.size
  files.set(p, id)
  const raw = fs.readFileSync(p)
  inputs.push({ path: key, sha256: hash(raw) })
  let code = raw.toString('utf8')
  assert(/\.(ts|m?js|cjs|json)$/.test(key), key)
  if (key.endsWith('.json')) {
    JSON.parse(code)
    code = 'module.exports=JSON.parse(' + JSON.stringify(code) + ')'
  } else if (
    key.endsWith('.ts') ||
    key.endsWith('.mjs') ||
    /^\s*(import|export)\s/m.test(code)
  ) {
    code = ts.transpileModule(code, {
      fileName: 'module.ts',
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText
  }
  const ast = ts.createSourceFile(
    'module.js',
    code,
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.JS,
  )
  assert.equal(ast.parseDiagnostics.length, 0, key)
  const bindings = Object.create(null)
  function scan(n) {
    if (ts.isCallExpression(n)) {
      assert(
        n.expression.kind !== ts.SyntaxKind.ImportKeyword,
        'Dynamic import in ' + key,
      )
      if (n.expression.text === 'require') {
        assert(
          n.arguments.length === 1 && ts.isStringLiteral(n.arguments[0]),
          'Dynamic require in ' + key,
        )
        const name = n.arguments[0].text
        if (isBuiltin(name)) bindings[name] = name
        // Neither SDK capability is used by Torlink. Do not embed two opaque
        // browser bundles in the service controller. Reject any future use.
        else if (
          key.endsWith('/@start9labs/start-core/auth/signature.js') &&
          name === './cbor'
        ) {
          // This optional helper is lazily required at call time. The loader
          // will throw on lookup, including if an upgrade adds a new caller.
        } else if (
          key === 'node_modules/@start9labs/start-sdk/lib/util/fileHelper.js' &&
          name === 'fast-xml-parser'
        ) {
          bindings[name] = null
        }
        // node-fetch probes for this optional converter inside try/catch.
        else if (
          name === 'encoding' &&
          key.endsWith('/node-fetch/lib/index.js')
        ) {
          assert(!fs.existsSync('node_modules/encoding'))
        } else bindings[name] = include(resolve(p, name))
      }
    }
    ts.forEachChild(n, scan)
  }
  scan(ast)
  code = code.replace(/^\/\/# sourceMappingURL=.*$/gm, '')
  sources[id] =
    '[' +
    JSON.stringify(bindings) +
    ',function(module,exports,require){\n' +
    code +
    '\n}]'
  return id
}
const entry = include('startos/index.ts')
assert(
  !inputs.some((i) =>
    /\/(cbor-web|fast-xml-parser|@vercel\/ncc)\//.test(i.path),
  ),
)
const out = [
  '// Torlink StartOS controller. See notices/StartOS.txt.',
  'const modules = [',
  sources.join(',\n'),
  '];',
  'const cache = new Map();',
  'function load(id) {',
  '  if (cache.has(id)) return cache.get(id).exports;',
  '  const [imports, run] = modules[id];',
  '  const m={exports:{}};',
  '  cache.set(id,m);',
  '  try { run.call(m.exports,m,m.exports,function(name) {',
  '    if (!Object.hasOwn(imports,name)) throw Error("Unresolved dependency");',
  '    const ref=imports[name];',
  '    if (ref === null) return new Proxy({}, {get(){throw Error("XML support is not compiled into this package")}});',
  '    return typeof ref === "number" ? load(ref) : require(ref);',
  '  }); } catch(e) { cache.delete(id); throw e; }',
  '  return m.exports;',
  '}',
  'module.exports=load(' + entry + ');',
  '',
].join('\n')
fs.mkdirSync('javascript', { recursive: true })
assert(!fs.lstatSync('javascript').isSymbolicLink())
assert(fs.readdirSync('javascript').every((s) => s === 'index.js'))
fs.mkdirSync('ncc-cache', { recursive: true })
assert(!fs.lstatSync('ncc-cache').isSymbolicLink())
fs.writeFileSync(
  'ncc-cache/components.tmp',
  JSON.stringify({ output: hash(out), inputs }, null, 2),
  { flag: 'wx' },
)
fs.renameSync('ncc-cache/components.tmp', 'ncc-cache/components.json')
fs.writeFileSync('javascript/index.js.tmp', out, { flag: 'wx' })
fs.renameSync('javascript/index.js.tmp', 'javascript/index.js')
console.log('StartOS controller', inputs.length, hash(out))
