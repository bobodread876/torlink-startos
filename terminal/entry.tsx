// Torlink 1.13.0 library UI. Render a virtual screen from the authenticated
// library snapshot. Clients choose only viewport, section, focus and cursor.
import {Box,Text,renderToString} from 'ink'
import {Session} from './ui/store'
import {Logo} from './ui/components/Logo'
import {Sidebar,RAIL_WIDTH} from './ui/components/Sidebar'
import {Downloads} from './ui/components/Downloads'
import {Seeding} from './ui/components/Seeding'
import {Footer} from './ui/components/Footer'
import {Panel} from './ui/components/Panel'
import {ProgressBar} from './ui/components/ProgressBar'
import {COLOR} from './ui/theme'
import {formatBytes,truncate} from './util/format'

// Never hand terminal controls or bidirectional overrides from names or labels to Ink or xterm.
const plain = v => String(v??'').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,' ').slice(0,192)
const size = v => Number.isFinite(v) ? (v===0?'0 B':formatBytes(v)) : '—'
const bytes = v => size(v).replace(/(\.[0-9])0 /,'$1 ').replace(/\.0 /,' ').replace(/([KMGT])B$/,'$1iB')
const hints = [
  {keys:'↑↓',label:'move'},{keys:'enter',label:'files'},{keys:'p',label:'pause / resume'},
  {keys:'a',label:'add'},{keys:'s',label:'storage'},{keys:'?',label:'keys'}
]
const menu=['add','storage','help','downloads','seeding']
export function frame(state,view){
  const {cols,rows,cursor,section,rail}=view
  if(!Number.isInteger(cols)||cols<34||cols>160||!Number.isInteger(rows)||rows<19||rows>55||
     !Number.isInteger(cursor)||cursor<0||cursor>10000||!menu.includes(section)||typeof rail!=='boolean')
    throw Error('Invalid terminal dimensions')
  const narrow = cols < 96
  const width=cols-1
  const contentWidth=width-(narrow?0:RAIL_WIDTH+1)
  const listRows=rows-(narrow?11:10)
  const active=[],history=[],seeds=new Map()
  for(const j of state.jobs){
    const name=plain(j.name),id=j.id
    if(j.status==='Seeding'||j.status==='Complete'){
      const sharing=j.status==='Seeding'
      if(sharing) seeds.set(id,{status:'seeding',peers:j.peers,uploadSpeed:j.uploadSpeed,uploaded:j.uploaded})
      if(section!=='seeding'||sharing) history.push({name,id,sizeBytes:j.size,completedAt:j.completedAt,sharing})
    }else if(section!=='seeding'){
      active.push({name,id,checking:j.status==='Checking',status:!j.local||j.problem?'failed':j.status==='Checking'?'queued':j.status.toLowerCase(),
        totalBytes:j.size,progress:Math.min(100,Math.floor(100*j.downloaded/j.size)),speed:j.speed,peers:j.peers,error:plain(j.problem||'Other volume')})
    }
  }
  const count=active.length+history.length
  const anchor=typeof view.anchor==='string'?active.concat(history).findIndex(j=>j.id===view.anchor):-1
  const idx=anchor>=0?anchor:Math.min(cursor,Math.max(count-1,0))
  const queue={active,history,seeds,cursor:idx,activeCount:active.length,seedingCount:seeds.size}
  const config={section,queue,contentWidth,listRows,region:rail?'sidebar':'content'}
  const focused=active[idx]||history[idx-active.length]
  const job=state.jobs.find(j=>j.id===focused?.id)
  const status=job?plain(job.problem||(!job.local?'Other volume':job.status+(job.until?' · '+Math.max(0,Math.ceil((job.until-Date.now())/60000))+'m left':''))):''
  const choice=section==='downloads'||section==='seeding'
  const q=bytes(state.quota),u=bytes(state.used),free=bytes(state.free),r=bytes(state.reserve)
  const ratio=state.committed*100/state.quota
  const viewText={
    add:['Add torrent','Press Enter to choose a .torrent file or review a magnet.','Public peers can see your IP address. Seeding is off by default.'],
    storage:['Storage',plain(state.label),u+' used · '+free+' free',bytes(state.committed)+' committed of '+q,r+' kept free for other services','Enter  edit limits'],
    help:['Keys','j k  or  ↑ ↓    Move selection','← →   Menu / library','d     Downloads','g     Seeding','a     Add torrent','s     Storage','p     Pause, resume or stop sharing','↵     Open selection','Esc   Back to downloads']
  }[section]
  const output=renderToString(<Session.Provider value={config}>
    <Box flexDirection="column" width={width}>
      <Box justifyContent="space-between">
        <Logo/>
        {!narrow&&<Box flexDirection="column" alignItems="flex-end" paddingTop={1}>
          <Text bold color={COLOR.bright}>{truncate(plain(state.label),width-34)}</Text>
          <Text dimColor wrap="truncate-end">{u} used · {free} free · {r} reserved</Text>
        </Box>}
      </Box>
      <Box height={1}/>
      {narrow&&<Text color={COLOR.alt} wrap="truncate-end">{truncate(plain(state.label),Math.max(8,width-20))} · {free} free</Text>}
      <Box>
        {!narrow&&<Sidebar/>}
        {choice?(section==='downloads'?<Downloads/>:<Seeding/>):
          <Panel title={viewText[0]} width={contentWidth} focused height={listRows-1}>
            {viewText.slice(1).map(t=><Text key={t}>{t}</Text>)}
          </Panel>}
      </Box>
      <Box marginTop={1}><Text color={job?.problem?COLOR.warn:COLOR.alt} wrap="truncate-end">
        {choice&&job?status+'  ·  '+plain(job.name):'Seeding off by default'}
      </Text></Box>
      <Box><Text>Quota </Text><ProgressBar width={Math.max(5,width-8-(bytes(state.committed)+' / '+q).length)} pct={ratio}/><Text> {bytes(state.committed)} / {q}</Text></Box>
      <Text dimColor wrap="truncate-end">{narrow?u+' used · '+r+' reserve':bytes(state.quota-state.committed)+' uncommitted · '+(seeds.size?'Timed sharing active':'No active seeds')}</Text>
      <Box marginTop={1}><Footer hints={narrow?[hints[0],hints[1],hints[5]]:hints}/></Box>
    </Box>
  </Session.Provider>,{columns:cols})
  // No title, links, clipboard, DCS, device queries or other control sequences.
  if(output.length>96000||/[\x00-\x09\x0b-\x1f\x7f-\x9f]/.test(output.replace(/\x1b\[[0-9;:]*m/g,'')))throw Error('Invalid terminal output')
  return {text:output,count:choice?count:0,index:idx,id:choice?focused?.id:null}
}
