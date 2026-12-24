const {data,answer}=require('./api.cjs')
const {hybrid}=require('./hybrid.cjs')
const {selectQuote}=require('./ollama.cjs')
const cases=[...require('./cases.cjs'),...require('./questions.json'),...require('./extra.json')]
const cache=new Map()
async function model(q,p){
  const key=JSON.stringify([q,p])
  if(!cache.has(key)) cache.set(key,await selectQuote(q,p,'qwen3:1.7b'))
  return cache.get(key)
}
async function run(){
  const rows=[]
  for(const [question,id,target] of cases){
    const sentences=data.find(r=>r[5]===id)?.[3].split(/(?<=[.!?])\s+/)
    const expected=id ? (typeof target==='string'?sentences.find(s=>s.startsWith(target)):sentences[target-1]):null
    if(id&&!expected)throw Error(question)
    const row={question,expected,id,usesModel:false}
    for(const [name,fn] of Object.entries({plain:undefined,qwen:model,hybrid:hybrid((q,p)=>{row.usesModel=true;return model(q,p)})})){
      const {source}=await answer({question,role:0},fn)
      row[name]=source
      row[name+'OK']=id===null ? !source : source?.id===id && (name==='plain'?source.quote.includes(expected):source.quote===expected)
    }
    rows.push(row)
    console.log(rows.length,row.plainOK,row.qwenOK,row.hybridOK,question,row.hybridOK?'':row.hybrid?.quote)
  }
  for(const block of [rows.slice(0,16),rows.slice(16,32),rows.slice(32),rows.filter(x=>x.id),rows.filter(x=>!x.id),rows]){
    console.log(block.length,...['plain','qwen','hybrid'].map(k=>block.filter(r=>r[k+'OK']).length))
  }
  console.log('calls',cache.size,'hybrid',rows.filter(r=>r.usesModel).map(r=>r.question))
  require('node:fs').writeFileSync('comparison.json',JSON.stringify(rows,null,2))
}
run().catch(e=>{console.error(e);process.exitCode=1})
