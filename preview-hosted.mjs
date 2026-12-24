// Локальная проверка браузерной сборки с той же точкой входа, что у функции.
// Принудительно оставляем предпросмотр без внешних запросов.
process.env.KVAN_HOSTED_MODE='rules'
const {default:entry}=await import('./api/answer.mjs')
import local from './dist/serve-local.cjs'

function hosted({method,headers,body}){
  const init={method,headers}
  if(!['GET','HEAD'].includes(method))Object.assign(init,{body,duplex:'half'})
  return entry.fetch(new Request('http://127.0.0.1:4609/api/answer',init))
}
local.createServer(undefined,false,hosted).listen(4609,'127.0.0.1',()=>{
  console.log('http://127.0.0.1:4609/')
})
