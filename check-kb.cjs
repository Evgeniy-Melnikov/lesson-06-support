const assert = require('node:assert/strict')
const {Script} = require('node:vm')
const fs = require('node:fs')
const path = require('node:path')

// Порядок важен для приоритета совпадений и выбора примеров в интерфейсе.
const ids = ['IT-VPN','IT-PRINT','IT-ACCESS','1C-MONTH','1C-UPDATE','1C-DOC',
  'ACC-ACT','ACC-INVOICE','ACC-PAYMENT']

function checkKnowledge(dir = __dirname) {
  const sources = ['knowledge.js','search.js','ticket.js'].map(file =>
    fs.readFileSync(path.join(dir,file),'utf8'))
  const code = sources.join('\n') + '\n;({data, roles, findArticle, makeTicket})'
  const {data,roles,findArticle,makeTicket} = new Script(code).runInNewContext({}, {timeout:3000})
  assert.deepEqual([...roles], ['Администратор','Специалист 1С','Бухгалтер'], 'Проверьте три роли')
  assert.equal(data.length,ids.length,'Ожидается девять статей')
  for (const [i,row] of data.entries()) {
    const id = ids[i]
    assert.equal(row.length,7,id+' — ожидается семь полей')
    assert.equal(row[5],id,id+' — неверный ID или порядок статей')
    assert.equal(row[6],Math.floor(i/3),id+' — неверная роль')
    for(const [k,name] of ['название','пример','шаблон','ответ','уточнение'].entries()){
      assert.ok(typeof row[k]==='string' && row[k].trim(),id+' — пустое поле «'+name+'»')
    }
    try { new RegExp(row[2],'g') } catch { throw Error(id+' — некорректный шаблон поиска') }
  }
  for(const [i,row] of data.entries()){
    for(const strict of [false,true]){
      assert.equal(findArticle(row[1],strict),i,row[5]+' — пример ведёт к другой статье')
    }
    assert.equal(makeTicket(row[1],i,-1).recipient,row[6],row[5]+' — неверный получатель')
  }
  return data
}
if(require.main===module) console.log('База знаний проверена. Статей —',checkKnowledge().length)
module.exports={checkKnowledge}
