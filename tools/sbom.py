"""Print CycloneDX 1.5 for an extracted, signed Torlink image.
Usage: python3 -I -B tools/sbom.py ROOT NODE_VERSIONS_JSON ARCH S9PK
NODE_VERSIONS_JSON must come from process.versions on this target.
"""
from pathlib import Path
import re,base64,hashlib,json,sys,os
from urllib.parse import quote
root,versionfile,arch,artifact=sys.argv[1:]
assert arch in ('aarch64','x86_64')
root=Path(root).resolve()
pins=json.loads(Path('build-inputs.json').read_text())
modules=json.loads((root/'app/package-lock.json').read_text())['packages']
tools=json.loads(Path('package-lock.json').read_text())['packages']
assert set(modules)-{''}==set(pins['modules'])
def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def tree(p):
 h=hashlib.sha256()
 for file in sorted(p.rglob('*')):
  if file.is_symlink(): sig='link:'+os.readlink(file)
  elif file.is_file(): sig=digest(file)
  else:continue
  h.update((str(file.relative_to(p))+'\0'+sig+'\n').encode())
 return h.hexdigest()
def properties(**kwargs):
 return [{'name':'torlink:'+k,'value':v} for k,v in sorted(kwargs.items())]
def component(ref,name,version,sha=None,lic=None,kind='library',**props):
 r={'type':kind,'bom-ref':ref,'name':name,'version':version}
 if sha:r['hashes']=[{'alg':'SHA-256','content':sha}]
 if lic:r['licenses']=[{'license':{'name':lic}}]
 if props:r['properties']=properties(**props)
 return r
top=component('package','torlink-startos','1.13.0:0',digest(artifact),'MIT','application',architecture=arch,tree_sha256=tree(root))
items=[component('core','torlnk','1.13.0',tree(root/'app/core'),'MIT','application',commit=pins['source']['ref'],archive_sha256=pins['source']['archive']),component('web','torlink-ui','1.13.0',tree(root/'app/web'),'MIT','application')]
for key,pkg in sorted(modules.items()):
 if not key:continue
 path=root/'app'/key
 meta=json.loads((path/'package.json').read_text())
 assert meta['version']==pkg['version'] and meta['name']==key.split('node_modules/')[-1]
 c=component('runtime:'+key,meta['name'],meta['version'],tree(path),meta.get('license'),source_sha256=pins['modules'][key])
 c['purl']='pkg:npm/'+quote(meta['name'])+'@'+meta['version']
 items.append(c)
controller=json.loads(Path('ncc-cache/components.json').read_text())
assert digest('javascript/index.js')==controller['output']
items.append(component('controller','torlink-controller','1.13.0',controller['output'],'MIT',role='StartOS controller',input_manifest=digest('ncc-cache/components.json')))
builder=component('builder','@atoll/torlink-controller','1.0.0',tree(Path('tools/controller')),'MIT',role='local offline controller builder')
builder['scope']='excluded'
items.append(builder)
used_modules=set()
for file in controller['inputs']:
 path=file['path']
 assert digest(path)==file['sha256']
 if not path.startswith('node_modules/'):continue
 name=path.split('node_modules/')[-1].split('/')
 end='/'.join(name[:2] if name[0].startswith('@') else name[:1])
 used_modules.add(path.rsplit('node_modules/',1)[0]+'node_modules/'+end)
assert used_modules.issubset(tools.keys())
for key,pkg in sorted(tools.items()):
 if not key:continue
 if pkg.get('link') or not pkg:
  assert key in ('node_modules/@vercel/ncc','node_modules/@start9labs/start-sdk/tools/controller')
  continue
 name=key.split('node_modules/')[-1]
 source=tools['node_modules/@start9labs/start-sdk'] if pkg.get('inBundle') else pkg
 ver=pkg.get('version') or 'bundled-with-sdk-'+source['version']
 c=component('build:'+key,name,ver,lic=pkg.get('license'),integrity=source['integrity'],role='controller-input' if key in used_modules else 'sdk-build-input')
 if key not in used_modules:c['scope']='excluded'
 items.append(c)
used=set()
for row in (root/'lib/apk/db/installed').read_text().strip().split('\n\n'):
 pkg=dict(line.split(':',1) for line in row.splitlines())
 n,v=pkg['P'],pkg['V']
 key='main/'+arch+'/'+n+'-'+v
 used.add(key)
 c=component('system:'+n,n,v,pins['system'][key],pkg['L'],origin=pkg['o'])
 c['purl']='pkg:apk/alpine/'+quote(n)+'@'+v+'?arch='+arch+'&distro=3.24'
 items.append(c)
assert used=={k for k in pins['system'] if '/'+arch+'/' in k}
vers=json.loads(Path(versionfile).read_text())
assert vers['node']=='24.24.0'
config=json.loads(Path('tools/runtime.json').read_text())
node=(root/'usr/bin/node').read_bytes()
assert hashlib.sha256(node).hexdigest()==config['cpu'][arch]['minimal']
items.append(component('node:exe','node-minimal',vers['node'],hashlib.sha256(node).hexdigest(),'MIT',role='Modified Alpine runtime without minimatch or Amaro'))
items.append(component('node:walker','acorn-walk','8.3.5',lic='MIT',role='embedded JS'))
items[-1]['purl']='pkg:npm/acorn-walk@8.3.5'
observed={hashlib.sha256(base64.b64decode(m)).hexdigest() for m in re.findall(rb'AGFzbQ[A-Za-z0-9+/=]{1000,}',node)}
assert observed==set(config['wasm'].values())
for kind,sha in sorted(config['wasm'].items()):
 items.append(component('wasm:'+kind,'llhttp','9.3.0',sha,'MIT',role=kind+' WASM in Undici'))
for n in config['drop']:
 assert ('Disabled in Torlink: '+n).encode() in node
for n,v in sorted(vers.items()):
 if v and n not in ('node','modules','napi','amaro'):
  items.append(component('node:'+n,n,v,role='node-runtime-version'))
assert len(set(x['bom-ref'] for x in items))==len(items)
print(json.dumps({'bomFormat':'CycloneDX','specVersion':'1.5','version':1,
 'metadata':{'component':top},'components':items,
 'dependencies':[{'ref':'package','dependsOn':[x['bom-ref'] for x in items if x.get('scope')!='excluded']}]},sort_keys=True,indent=2))
