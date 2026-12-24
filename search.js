const norm=s=>s.toLowerCase().replaceAll('ё','е'),group=i=>data[i][6];
function findArticle(input){
  const text=norm(input);
  let scores=data.map(d=>Array.from(text.matchAll(new RegExp(d[2],'g'))).length);
  let max=Math.max(...scores);
  let chosen=max?scores.indexOf(max):-1;
  if(scores[3]&&scores[4])chosen=3;
  if(scores[8]&&scores[7])chosen=8;
  if(scores[0]&&scores[2])chosen=0;
  
return chosen;
}
