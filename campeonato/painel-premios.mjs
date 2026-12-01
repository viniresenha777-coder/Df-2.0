import {descreverPremio,nomes} from './recompensas.mjs';
import {chamarCampeonato,emPartidaOficial} from './transporte-oficial.mjs';

const parametros=new URLSearchParams(location.search);
const correio=parametros.get('modo')==='correio';
if (parametros.get('embutido')==='1' && window.parent!==window) {
  document.querySelector('#premios-voltar').hidden=true;
  document.addEventListener('keydown',evento=>{
    if (evento.key==='Escape') window.parent.postMessage('fm-fechar-premios',location.origin);
  });
}
const api='/api/campeonato/premios/';
const form=document.querySelector('#premios-login');
const lista=document.querySelector('#premios-lista');
const status=document.querySelector('#premios-status');
const data=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeZone:'America/Sao_Paulo'});
const enviar=(acao,corpo)=>fetch(api+acao,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(corpo)});

function elemento(tag,texto) {
  const el=document.createElement(tag);
  el.textContent=texto;
  return el;
}

async function carregar() {
  const resposta=emPartidaOficial()?null:await fetch(api+(correio?'correio':'pendencias'));
  if (resposta?.status===403) {
    form.hidden=correio;
    status.textContent=correio?'Entre no jogo da prévia para acessar seu correio.':'Entre como ADM para autorizar os prêmios.';
    return;
  }
  if (resposta && !resposta.ok) throw new Error();
  const linhas=resposta ? await resposta.json() : await chamarCampeonato('pendencias');
  form.hidden=true;
  lista.replaceChildren();
  status.textContent=linhas.length?'':correio?'Nenhum prêmio recebido.':'Nenhum período encerrado com jogadores classificados.';
  if (correio) {
    const recebidos=document.createElement('ul');
    for (const premio of linhas) recebidos.append(elemento('li',`${premio.periodo} · ${nomes[premio.categoria]} · ${premio.posicao}º lugar · ${descreverPremio(premio)}`));
    lista.append(recebidos);
    return;
  }
  for (const periodo of linhas.sort((a,b)=>b.fim-a.fim)) {
    const cartao=document.createElement('section');
    cartao.className='panel';
    const resumo=document.createElement('ul');
    for (const premio of periodo.premios) resumo.append(elemento('li',`${nomes[premio.categoria]} · ${premio.posicao}º · ${premio.nome} · ${descreverPremio(premio)}`));
    cartao.append(elemento('h2',`${periodo.periodo==='semanal'?'Semanal':'Mensal'} · ${data.format(periodo.inicio)} a ${data.format(periodo.fim)}`),resumo);
    const button=elemento('button',periodo.envio?'Enviado':'Autorizar envio');
    button.disabled=Boolean(periodo.envio);
    button.addEventListener('click',async()=>{
      button.disabled=true;
      try {
        if (emPartidaOficial()) await chamarCampeonato('autorizar',{chave:periodo.chave});
        else if (!(await enviar('autorizar',{chave:periodo.chave})).ok) throw new Error();
        await carregar();
        status.textContent=emPartidaOficial()?'Envio confirmado pelo servidor.':'Prêmios enviados ao correio da prévia.';
      } catch {
        button.disabled=false;
        status.textContent='Não foi possível confirmar o envio. Tente novamente.';
      }
    });
    cartao.append(button);
    lista.append(cartao);
  }
}

function falha() { status.textContent='Não foi possível carregar os prêmios do campeonato.'; }
form.addEventListener('submit',async event=>{
  event.preventDefault();
  try {
    const senha=new FormData(form).get('senha');
    const resposta=await enviar('login',{senha});
    if (!resposta.ok) { status.textContent='Senha ADM inválida.'; return; }
    form.reset();
    await carregar();
  } catch { falha(); }
});
if (correio) document.querySelector('#premios-titulo').textContent='Correio · Prêmios do Campeonato';
void carregar().catch(falha);
