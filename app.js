const $=id=>document.getElementById(id);
let role=0,seq=0,revision=0,chosen=-1;

function reset(){for(const field of $('detailsByRole').querySelectorAll('textarea')) field.value='';revision++;$('choices').replaceChildren();$('out').hidden=$('ticket').hidden=true;$('plan').value='';$('preview').textContent='';$('original').value='';$('confirm').checked=false;$('save').disabled=true;$('go').disabled=!$('msg').value.trim();$('status').textContent='Нажмите «Найти ответ», чтобы увидеть подсказку и передать вопрос специалисту.'}
function select(r,i=r*3){role=r;[...$('roles').children].forEach((el,k)=>{el.className=k===r?'active':'';el.setAttribute('aria-pressed',String(k===r))});$('pick').replaceChildren(...data.map((d,k)=>new Option(d[0],k)).filter((_,k)=>group(k)===r),new Option('Свой вопрос',-1));$('pick').value=i;$('msg').value=data[i]?.[1]||'';reset()}
roles.forEach((v,r)=>{let b=document.createElement('button');b.textContent=v;b.onclick=()=>select(r);$('roles').append(b);$('dest').add(new Option(v,r))});select(0);
$('pick').onchange=()=>{select(role,+$('pick').value);$('msg').focus()};$('msg').oninput=()=>{$('pick').value=-1;reset()};
function list(){let n=norm($('search').value.trim());$('list').replaceChildren();data.forEach(([title,sample,keys,answer],i)=>{if(!norm([roles[group(i)],title,sample,answer].join(' ')).includes(n))return;let d=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('p'),b=document.createElement('button');d.id='faq'+i;s.textContent=title+' · '+roles[group(i)];p.textContent=answer;b.textContent='Разобрать пример';b.onclick=()=>{select(group(i),i);$('msg').focus();$('go').click()};d.append(s,p,b);$('list').append(d)});if(!$('list').children.length){let b=document.createElement('button');b.textContent='Ответа нет. Подготовить обращение';b.onclick=()=>{select(role,-1);$('msg').value=$('search').value;reset();$('go').click();$('make').focus()};$('list').append(b)}}
$('search').oninput=list;list();
$('source').onclick=()=>{$('search').value='';list();$('faq'+chosen).open=true};
function showChoices(flow, choice) {
  const box = $('choices')
  $('status').textContent = flow.title
  for (const option of flow.options) {
    const button = document.createElement('button')
    button.textContent = option.label
    button.onclick = flow.stage === 'scope'
      ? () => searchAnswer(choice,option.code)
      : () => searchAnswer(option.code)
    box.append(button)
  }
  if (flow.stage === 'scope' && choice) {
    const back = document.createElement('button')
    back.textContent = '← Изменить проблему'
    back.onclick = () => searchAnswer()
    box.append(back)
  }
  box.firstElementChild.focus({preventScroll:true})
  if (innerWidth <= 800) $('panel').scrollIntoView()
}

$('go').onclick = () => searchAnswer()
async function searchAnswer(choice, scope) {
  reset()
  const request = ++revision
  const question = $('msg').value
  $('status').textContent = 'Ищем по девяти статьям…'
  $('go').disabled = true
  try {
    let draft, quote, outcome, serviceError
    if (location.protocol === 'file:') {
      chosen = findArticle(question)
      draft = makeTicket(question, chosen, role)
      quote = data[chosen]?.[3]
    } else {
      const response = await fetch('/api/answer', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({question, role, choice, scope}), signal: AbortSignal.timeout(25000)
      })
      const result = await response.json()
      if (request !== revision) return
      outcome = result.outcome
      if (!response.ok && result.draft && ['busy','unavailable','timeout','invalid'].includes(outcome)) {
        serviceError = result.error
      } else if (!response.ok) {
        $('status').textContent = result.error
        return
      }
      if (result.clarification) return showChoices(result.clarification, choice)
      draft = result.draft
      chosen = data.findIndex(row => row[5] === result.source?.id)
      quote = result.source?.quote
      if (result.source && (chosen < 0 || !data[chosen][3].includes(quote)))
        throw new Error('Версии базы различаются')
    }
    const article = data[chosen]
    const messages = {
      ambiguous:'Поиск не выделил одно предложение. Показана вся статья без обращения к ИИ.',
      model_quote:'ИИ выбрал цитату из базы знаний.',
      rule_quote:'Цитата найдена по правилам без обращения к ИИ.',
      no_answer:'Модель не нашла ответа в статье. Статья не показана.',
      no_match:'Подходящей статьи нет.'
    }
    $('status').textContent = serviceError || messages[outcome] || ''
    $('out').hidden = false
    $('out').className = 'show'
    $('topic').textContent = article ? article[0] :
      (serviceError || outcome === 'no_answer' ? 'Передать специалисту' : 'Точного совпадения нет')
    $('answer').textContent = quote || 'Передайте вопрос сотруднику. В заявке можно изменить получателя и добавить подробности.'
    $('source').hidden = !article
    if (article) $('source').href = '#faq' + chosen
    else $('source').removeAttribute('href')
    $('source').textContent = article ? 'Открыть статью · ' + article[5] : ''
    $('dest').value = draft.recipient
    $('who').textContent = 'Рекомендация: ' + roles[draft.recipient] + ' · ' +
      (draft.urgent ? 'проверить срочность в первую очередь' : 'уточнить срок')
    $('q').textContent = draft.question
    $('priority').selectedIndex = draft.urgent ? 1 : 0
    let description = draft.original
    if (draft.selection) {
      description += '\n\nУточнение — ' + draft.selection
      $('status').textContent = 'Вы выбрали «' + draft.selection + '». '
      if (draft.scope) {
        description += '\nМасштаб — ' + draft.scope
        $('status').textContent = draft.selection + ' · ' + draft.scope
        if (!draft.inferred && choice) {
          const change = document.createElement('button')
          change.textContent = 'Изменить масштаб'
          change.onclick = () => searchAnswer(choice)
          $('choices').append(change)
        }
      }
      const again = document.createElement('button')
      again.textContent = draft.multiple ? 'Выбрать другую тему' : 'Изменить выбор'
      if (draft.multiple) $('status').textContent += ' Проверьте выделенный текст и добавьте недостающие детали. Скачайте заявку перед выбором другой темы.'
      again.onclick = () => searchAnswer()
      if (choice || !draft.inferred) $('choices').append(again)
    }
    $('original').defaultValue = $('original').value = description
    if (!article && draft.handoff) {
      $('topic').textContent = 'Передать специалисту'
      $('answer').textContent = draft.question
    }
    if (choice || scope) $('make').focus({preventScroll:true})
    if (innerWidth <= 800) $('panel').scrollIntoView()
  } catch {
    if (request === revision) $('status').textContent = 'Не удалось получить ответ от локального сервера. Проверьте запуск и обновите страницу.'
  } finally {
    if (request === revision) $('go').disabled = false
  }
}

function currentTicket() {
  const role = Number($('dest').value)
  const fields = {}
  for (const [id] of ticketFields[role]) fields[id] = $(id).value.trim()
  return {role, fields, ...ticketReadiness({role, fields,
    description:$('original').value, confirmed:$('confirm').checked})}
}

function showReadiness() {
  const state = currentTicket()
  const incomplete = state.missing.length > 0
  $('readiness').textContent = incomplete ? 'Черновик' :
    state.ready ? 'Заявка готова' : 'Проверьте и подтвердите заявку'
  $('filled').textContent = 'Заполнено: ' + state.filled.join(', ')
  $('missing').textContent = incomplete ? 'Не хватает: ' + state.missing.join(', ') : 'Все поля заполнены'
  $('ask').textContent = state.question ? 'Вопрос клиенту: ' + state.question : ''
  $('confirm').disabled = incomplete
  $('save').disabled = !incomplete && !state.ready
  $('save').textContent = incomplete ? 'Скачать черновик (.txt)' : 'Скачать заявку (.txt)'
}

ticketFields.forEach((spec,i) => {
  const section = document.createElement('div')
  for (const [id,label] of spec) {
    const title = document.createElement('label')
    title.htmlFor = id
    title.textContent = label
    const input = document.createElement('textarea')
    input.id = id
    input.rows = 2
    input.maxLength = 500
    input.oninput = refreshPreview
    section.append(title,input)
  }
  $('detailsByRole').append(section)
})
function ticketText() {
  const {role,fields,question,missing} = currentTicket()
  const details = ticketFields[role].map(([id,label]) => label + ': ' + (fields[id] || 'не указано'))

  return formatTicket({
    number: (missing.length ? 'ЧЕРНОВИК · ' : '') + $('num').textContent, topic: $('topic').textContent,
    recipient: roles[+$('dest').value], priority: $('priority').value,
    description: [$('original').value.trim() || 'Описание не указано',...details].join('\n'), answer: $('answer').textContent,
    question: question || 'Все обязательные поля заполнены', plan: $('plan').value
  })
}

function refreshPreview() {
  Array.from($('detailsByRole').children).forEach((section,i)=>section.hidden=i!==Number($('dest').value))

  $('preview').textContent = ticketText()
  $('confirm').checked = false
  showReadiness()
}

$('make').onclick = () => {
  if ($('ticket').hidden) {
    $('num').textContent = 'ДЕМО-' + String(++seq).padStart(3,'0')
    $('ticket').hidden = false
    refreshPreview()
  }
  $('ticket').scrollIntoView({block:'start'})
  $('original').focus({preventScroll:true})
}
for (const id of ['original','dest','priority','plan']) {
  $(id).oninput = refreshPreview
}
$('dest').onchange = $('priority').onchange = refreshPreview
$('confirm').onchange = () => {
  if ($('preview').textContent !== ticketText()) return refreshPreview()
  showReadiness()
}
$('save').onclick = () => {
  const content = $('preview').textContent
  const state = currentTicket()
  if ((!state.missing.length && !state.ready) || content !== ticketText()) return refreshPreview()
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF',content],{type:'text/plain;charset=utf-8'}))
  a.download = (state.missing.length ? 'KVAN-draft-' : 'KVAN-') + seq + '.txt'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
