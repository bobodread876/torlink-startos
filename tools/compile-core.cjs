// Transpile reviewed local files only. Do not execute application or dependency code.
const fs = require('node:fs')
const ts = require('typescript')
const assert = require('node:assert/strict')
const dest = '.stage/common/core'
assert.equal(ts.version, require('../package-lock.json').packages['node_modules/typescript'].version)
fs.mkdirSync(dest)
fs.copyFileSync('app/core/package.json', dest + '/package.json')
for (const file of fs.readdirSync('app/core/src', {recursive:true}).sort()) {
  const input = 'app/core/src/' + file
  if(fs.lstatSync(input).isDirectory()) continue
  assert(fs.lstatSync(input).isFile() && /^[a-z/]+\.ts$/.test(file))
  const output = dest + '/src/' + file.replace(/\.ts$/, '.js')
  const code = fs.readFileSync(input,'utf8').replace(/(from\s+"\.\.?\/[^"\n]+)\.ts"/g,'$1.js"')
  const result = ts.transpileModule(code, {fileName:input,reportDiagnostics:true,
    compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,verbatimModuleSyntax:true,newLine:ts.NewLineKind.LineFeed}})
  assert.deepEqual(result.diagnostics,[])
  assert(!/from\s+['"][^'"\n]+\.ts['"]/.test(result.outputText))
  fs.mkdirSync(require('node:path').dirname(output),{recursive:true})
  fs.writeFileSync(output,result.outputText)
}
