import hosted from '../hosted.cjs'

// Настройки фиксируются при запуске функции. HTTP-запрос не управляет провайдером.
const answer = hosted.createHosted(process.env, (url,options)=>fetch(url,options))
export default {fetch:answer}
