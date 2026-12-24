const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {data,roles,findArticle,makeTicket}=require('node:vm').runInNewContext(
  ['knowledge','search','ticket'].map(n=>fs.readFileSync(__dirname+'/'+n+'.js','utf8')).join('\n')+'\n;({data,roles,findArticle,makeTicket})');
test('9 статей и 3 роли',()=>{assert.equal(data.length,9);assert.equal(roles.length,3)});
data.forEach(([title,sample],i)=>test(title,()=>{
  const idx=findArticle(sample);
  assert.equal(idx,i);
  const card=makeTicket(sample,idx,1);
  assert.equal(card.recipient,Math.floor(i/3));
  assert.equal(card.original,sample);
}));
test('VPN: известен масштаб',()=>assert.doesNotMatch(makeTicket(data[0][1],0,1).question,/кто ещё/i));
test('VPN: масштаб неизвестен',()=>assert.match(makeTicket('Не работает VPN',0,1).question,/кто ещё/i));
test('Неизвестный вопрос',()=>assert.equal(findArticle('Какова цена консультации в субботу?'),-1));
