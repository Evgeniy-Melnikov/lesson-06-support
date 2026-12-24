const norm=s=>s.toLowerCase().replaceAll('ё','е'),group=i=>data[i][6];
function findArticle(input, strict=false){
  const text=norm(input);
  let scores=data.map(d=>{
    // «Выставка» и «выставить оценку» не относятся к счетам.
    if(strict && d[5]==='ACC-ACT' && /(?:^|[^а-я])акт(?:ом|е)(?![а-я])/.test(text)) return 1
    const pattern = strict && d[5]==='ACC-INVOICE'
      ? d[2].replace('|выстав','|выстав(?:ить|ьте|или|лен|ляем|лять).{0,24}(?:оплат|услуг|договор)')
      : d[2]
    return Array.from(text.matchAll(new RegExp(pattern,'g'))).length
  });
  let max=Math.max(...scores);
  let chosen=max?scores.indexOf(max):-1;
  if(scores[3]&&scores[4])chosen=3;
  if(scores[8]&&scores[7])chosen=8;
  if(scores[0]&&scores[2])chosen=0;
  
return chosen;
}
