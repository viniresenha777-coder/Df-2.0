const oficial = new URLSearchParams(location.search).get('oficial')==='1' && window.parent!==window;

export function emPartidaOficial() { return oficial; }

export function chamarCampeonato(acao,parametros={}) {
  return new Promise((resolve,reject)=>{
    const id=crypto.randomUUID();
    const timer=setTimeout(()=>concluir(new Error('O servidor demorou para responder.')),10000);
    function concluir(erro,dados) {
      clearTimeout(timer);
      window.removeEventListener('message',responder);
      if (erro) reject(erro);
      else resolve(dados);
    }
    function responder(evento) {
      if (evento.source!==window.parent || evento.origin!==location.origin || evento.data?.fmCampeonatoResposta!==id) return;
      concluir(evento.data.erro?new Error(evento.data.erro):null,evento.data.dados);
    }
    window.addEventListener('message',responder);
    window.parent.postMessage({fmCampeonato:id,acao,parametros},location.origin);
  });
}
