const {createServer}=require('./serve-local.cjs')
const {hybrid}=require('./hybrid.cjs')
const {selectQuote}=require('./ollama.cjs')
const {singleModel}=require('./limits.cjs')
const modelName=require('./config.cjs').localModel()
const localModel=singleModel((q,p,signal)=>selectQuote(q,p,modelName,signal))
function createHybridServer(model=localModel){
  return createServer(hybrid(model),true)
}
module.exports={createHybridServer}
if(require.main===module)createHybridServer().listen(4607,'127.0.0.1')
