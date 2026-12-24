function makeTicket(input,index,fallbackRole){
  const article = data[index];
  const text = norm(input);
  let question = article ? article[4] : 'Какой результат нужен? Что уже пробовали? Когда нужен ответ?';
  if (index === 0 && /весь отдел|всего отдела|у всех|все сотрудники|всем отделом|только у меня/.test(text)) {
    question = 'Когда доступ работал в последний раз? Какой текст ошибки появляется при подключении?';
  }
  return {
    original: input,
    recipient: article ? group(index) : fallbackRole,
    question,
    urgent: /сроч|завтра|весь отдел/.test(text.replace(/не\s*сроч\S*/g,''))
  };
}

function formatTicket({number, topic, recipient, priority, description, answer, question, plan}) {
  const sections = [
    number + ' · ' + topic,
    'Получатель: ' + recipient + '\nПриоритет: ' + priority,
    'Обращение\n' + (description.trim() ? description : 'Описание не указано')
  ]
  if (answer && answer !== question) sections.push('Подсказка\n' + answer)
  sections.push('Что уточнить\n' + question)
  sections.push('Исполнитель, срок и дополнения\n' +
    (plan.trim() ? plan : 'Исполнитель и срок не согласованы'))
  return sections.join('\n\n').replace(/\r\n?/g, '\n')
}
