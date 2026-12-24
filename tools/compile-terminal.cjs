const fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),assert=require('node:assert/strict')
assert.equal(ts.version,require('../package-lock.json').packages['node_modules/typescript'].version)
const dest=process.argv[2]||'.stage/common/terminal'
for(const file of fs.readdirSync('terminal',{recursive:true}).sort()){
  if(!/^[a-zA-Z/]+\.tsx?$/.test(file))continue
  const code=fs.readFileSync(path.join('terminal',file),'utf8').replace(/(from\s+["']\.\.?\/[^"'\n]+)(["'])/g,'$1.js$2')
  const result=ts.transpileModule(code,{fileName:file,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,newLine:ts.NewLineKind.LineFeed}})
  assert.deepEqual(result.diagnostics,[])
  const p=path.join(dest,file.replace(/\.tsx?$/,'.js'))
  fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,result.outputText)
}
fs.copyFileSync('terminal/package.json',path.join(dest,'package.json'))
