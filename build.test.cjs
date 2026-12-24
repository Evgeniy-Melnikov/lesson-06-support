const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {checkKnowledge}=require('./check-kb.cjs')

test('Сборка проверяет все девять примеров и получателей',()=>{
  assert.equal(checkKnowledge().length,9)
})

for(const [name,mutate,expected] of [
  ['пропущенная статья','data.pop()',/девять статей/],
  ['повтор ID','data[1][5]=data[0][5]',/неверный ID/],
  ['неверная роль','data[2][6]=2',/неверная роль/],
  ['пустой ответ',"data[0][3]='  '",/пустое поле/],
  ['ошибка в шаблоне',"data[5][2]='['",/некорректный шаблон/],
  ['неверный маршрут','data[0][1]=data[8][1]',/другой статье/]
]){
  test('Проверка базы отклоняет дефект — '+name,t=>{
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'kvan-check-'))
    const files=['knowledge.js','search.js','ticket.js']
    t.after(()=>{
      for(const file of files)fs.rmSync(path.join(temp,file),{force:true})
      fs.rmdirSync(temp)
    })
    for(const file of files)fs.copyFileSync(path.join(__dirname,file),path.join(temp,file))
    fs.appendFileSync(path.join(temp,'knowledge.js'),'\n;'+mutate+'\n')
    assert.throws(()=>checkKnowledge(temp),expected)
  })
}
