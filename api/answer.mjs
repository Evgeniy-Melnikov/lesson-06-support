import handler from '../handler.cjs'
import config from '../config.cjs'

// Один счётчик на экземпляр функции. Серверный порт здесь не открывается.
const answer = handler.createHandler()
export default {
  async fetch(request) {
    if (config.hostedMode() !== 'rules') {
      return Response.json({error:'Сервис временно отключён.'}, {
        status:503, headers:{'Cache-Control':'no-store'}
      })
    }
    return answer(request)
  }
}
