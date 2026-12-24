const {createHandler}=require('./handler.cjs')
const {hostedMode,gatewaySettings}=require('./config.cjs')
const {createGateway}=require('./gateway.cjs')
const {singleModel}=require('./limits.cjs')
const {hybrid}=require('./hybrid.cjs')

// Общий экземпляр обработчика сохраняет лимиты между запросами.
function createHosted(env,transport){
  const mode=hostedMode(env)
  const settings=mode==='gateway'?gatewaySettings(env):null
  if(mode==='disabled'||(mode==='gateway'&&!settings)){
    return async()=>Response.json({error:'Сервис временно отключён.'},{
      status:503,headers:{'Cache-Control':'no-store'}
    })
  }
  if(mode==='rules')return createHandler()
  const selectQuote=hybrid(singleModel(createGateway(settings,transport)))
  return createHandler({selectQuote,experimental:true})
}
module.exports={createHosted}
