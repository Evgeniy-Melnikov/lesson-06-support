const http = require('node:http')
const fs = require('node:fs')
const assets = require('./assets.cjs')
const files = new Map([
  ['/','index.html'], ['/index.html','index.html'], ['/style.css','style.css'],
  ...['knowledge','search','ticket','app'].map(name => ['/'+name+'.js',name+'.js'])
])
const {createHandler}=require('./handler.cjs')
function createServer(selectQuote, experimental=false, handle=createHandler({selectQuote,experimental})) {
return http.createServer({headersTimeout:5000,requestTimeout:10000,connectionsCheckingInterval:1000},async (req,res)=>{
  if (req.headers.host !== '127.0.0.1:'+req.socket.localPort) return res.writeHead(404).end()
  if (req.url === '/api/answer') {
    try {
      const response=await handle({method:req.method,headers:req.headers,body:req})
      const content=await response.text()
      return res.writeHead(response.status,Object.fromEntries(response.headers)).end(content)
    } catch {
      return res.writeHead(500).end()
    }
  }
  const file = files.get(req.url)
  if (!file) return res.writeHead(404).end()
  fs.readFile(assets+'/'+file,(err,data)=>{
    if (err) return res.writeHead(500).end()
    if(experimental && file==='index.html'){
      data=data.toString().replace('<html lang="ru">','<html lang="ru" data-hybrid="true">')
        .replace('Поиск по ключевым словам.', 'Экспериментальный поиск по предложениям с локальной Qwen3.')
        .replace('Нет подключения к ИИ, рабочим базам 1С и почте.', 'Нет подключения к рабочим базам 1С и почте.')
    }
    const mime = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html'
    res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store'}).end(data)
  })
})
}
module.exports = {createServer}
if (require.main === module) createServer().listen(4606,'127.0.0.1')
