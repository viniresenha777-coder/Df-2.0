import {fuso as zone, limitesTemporada, temporada1} from './periodos.mjs';
import {mensal, semanal} from './recompensas.mjs';
import {chamarCampeonato,emPartidaOficial} from './transporte-oficial.mjs';

const categories = {
  geral: 'Ranking geral', zumbis: 'Exterminador', loot: 'Saqueador',
  missoes: 'Mercenário', bosses: 'Caçador de Mutantes',
};
const date = new Intl.DateTimeFormat('pt-BR', {dateStyle:'short',timeZone:zone});
const number = new Intl.NumberFormat('pt-BR');
const get = selector => document.querySelector(selector);
const timeValues = document.querySelectorAll('#encerramento b');
let period = 'mensal';
let category = 'geral';
let request = 0;
const intervalos = new Map();
const simulacao = new URLSearchParams(location.search).get('simulacao')==='1';
const chaveUltrapassagem = 'fm-campeonato-ultrapassagem-demo';
const ultrapassagem = ()=>localStorage.getItem(chaveUltrapassagem)==='1';
get('#simular-rival').hidden=!simulacao;
if (emPartidaOficial()) {
  get('.sidebar a[href="/jogo"]').hidden=true;
  get('.ranking-note').textContent='O placar conta abates de zumbis. Loot, missões e bosses aguardam integração.';
  for (const item of document.querySelectorAll('[data-categoria="loot"],[data-categoria="missoes"],[data-categoria="bosses"]')) {
    item.disabled=true;
    item.title='Contagem ainda indisponível';
  }
  document.addEventListener('keydown',evento=>{
    if (evento.key==='Escape' && !get('#detalhes').open) window.parent.postMessage('fm-fechar-premios',location.origin);
  });
}

function rankingEmblem(position) {
  const emblem=document.createElement('img');
  emblem.className='ranking-emblem';
  emblem.src=`img/campeonato/temporada-01/placar-top-${position}.png`;
  emblem.alt=`Top ${position}`;
  return emblem;
}

async function refreshRanking() {
  const current = ++request;
  try {
    const params=new URLSearchParams({periodo:period,categoria:category});
    if (simulacao) {
      params.set('simulacao','1');
      params.set('ultrapassagem',ultrapassagem()?'1':'0');
    }
    const response = emPartidaOficial()?null:await fetch('/api/campeonato/placar?'+params,{cache:'no-store'});
    if (response && !response.ok) throw new Error('Placar indisponível');
    const data = response?await response.json():await chamarCampeonato('placar',{periodo:period,categoria:category});
    if (current !== request) return;
    intervalos.set(period,data.inicio===null ? null : [data.inicio,data.fim]);
    refreshClock();
    const body = get('tbody');
    body.replaceChildren();
    const myRow = data.linhas.find(row=>row.id===data.eu);
    get('#minha-colocacao').textContent = myRow
      ? `${myRow.posicao}º · ${myRow.nome} · ${number.format(category==='geral'?myRow.pontos:myRow.contagem[category])}${category==='geral'?' pontos':''}`
      : simulacao?'Simulação com quatro jogadores fictícios.':'Sem atividade no período.';
    if (!data.linhas.length) {
      const cell=body.insertRow().insertCell();
      cell.id='ranking-status'; cell.colSpan=7; cell.textContent='O ranking ainda não tem pontuação neste período.';
      return;
    }
    for (const row of data.linhas) {
      const tr=body.insertRow();
      if (row.id===data.eu) tr.classList.add('proprio');
      if (row.posicao===1) tr.classList.add('lider');
      const place=tr.insertCell();
      if (row.posicao<=5) {
        place.append(rankingEmblem(row.posicao));
      } else place.textContent=number.format(row.posicao);
      const playerCell=tr.insertCell();
      if (simulacao) {
        const link=document.createElement('a');
        const hash=new URLSearchParams({jogador:row.id,periodo:period});
        link.href='/?item=inspecionar#'+hash;
        link.target='_blank'; link.rel='noopener';
        link.textContent=row.nome;
        playerCell.append(link);
      } else if (emPartidaOficial()) {
        const button=document.createElement('button');
        button.type='button';
        button.className='jogador-ranking';
        button.textContent=row.nome;
        button.addEventListener('click',()=>void chamarCampeonato('inspecionar',{jogador:row.id,nome:row.nome}).catch(()=>{}));
        playerCell.append(button);
      } else playerCell.textContent=row.nome;
      for (const key of ['zumbis','loot','missoes','bosses','geral']) {
        const cell=tr.insertCell();
        cell.textContent=number.format(key==='geral'?row.pontos:row.contagem[key]);
        cell.classList.toggle('focused',key===category);
      }
    }
    for (let position=data.linhas.length+1; position<=5; position++) {
      const cell=body.insertRow().insertCell();
      cell.append(rankingEmblem(position));
      const empty=cell.parentElement.insertCell();
      empty.colSpan=6;
    }
  } catch {
    if (current===request) get('#minha-colocacao').textContent='Não foi possível atualizar o placar.';
  }
}
function refreshClock() {
  const now = Date.now();
  const intervalo = intervalos.has(period) ? intervalos.get(period) : limitesTemporada(temporada1,period,now);
  const [start,end] = intervalo || [null,null];
  const seconds = Math.max(0,Math.ceil((end-now)/1000));
  const countdown = get('#encerramento');
  countdown.dateTime = end===null ? '' : new Date(end).toISOString();
  const values = [Math.floor(seconds/86400), Math.floor(seconds/3600)%24, Math.floor(seconds/60)%60, seconds%60];
  timeValues.forEach((element,index)=>{ element.textContent=String(values[index]).padStart(2,'0'); });
  get('#periodo').textContent = intervalo ? `${date.format(start)} a ${date.format(end)} · horário de Brasília` : 'Sem rodada ativa';
}
function refresh() {
  const titulo=period==='mensal'?'Temporada 01':'Campeonato semanal';
  get('#temporada').textContent = titulo+(emPartidaOficial()?'':' · prévia');
  get('#ranking').textContent = categories[category];
  get('.leaderboard').dataset.categoriaAtiva = category;
  for (const button of document.querySelectorAll('[data-categoria]')) {
    button.setAttribute('aria-pressed',String(button.dataset.categoria===category));
  }
  for (const button of document.querySelectorAll('[data-periodo]')) {
    button.setAttribute('aria-pressed',String(button.dataset.periodo===period));
  }
  for (const column of document.querySelectorAll('[data-coluna]')) {
    column.classList.toggle('focused',column.dataset.coluna===category);
  }
  const list = get('#recompensas');
  list.replaceChildren();
  const isMonthly = period==='mensal';
  get('#recompensa-titulo').textContent = isMonthly ? 'Recompensas do Geral mensal' : 'Recompensas do Geral semanal';
  const rewards = category==='geral' ? (isMonthly ? mensal : semanal) : [];
  if (!rewards.length) {
    const aviso=document.createElement('li');
    aviso.textContent='Os prêmios são definidos pelo Top 5 do ranking Geral.';
    list.append(aviso);
  }
  rewards.forEach((reward,index)=>{
    const position=index+1, row=document.createElement('li');
    const emblem=document.createElement('img'), summary=document.createElement('span');
    emblem.src=`img/campeonato/temporada-01/top-${position}.png`;
    emblem.alt=`Top ${position}`;
    if (isMonthly) {
      const title=document.createElement('strong');
      title.textContent=reward[0];
      const premio=position===1?'Black Card da próxima temporada':`${number.format(reward[1])} créditos`;
      summary.append(title,document.createTextNode(`${premio} · emblema e título permanentes`));
    } else {
      const [credits,cash,cores]=reward;
      summary.textContent=`${number.format(credits)} créditos · $${number.format(cash)} · ${cores} ${cores===1?'núcleo raro':'núcleos raros'}`;
    }
    row.append(emblem,summary);
    list.append(row);
  });
  refreshClock();
  void refreshRanking();
}

const dialogs = {
  historico: ['Histórico de Campeonatos','Nenhuma competição encerrada nesta prévia.'],
  conquistas: ['Minhas Conquistas','Nenhum emblema conquistado nesta prévia.'],
  regras: ['Regras do Campeonato','A Temporada 01 vai de 30/11 a 30/12/2026, no horário de Brasília. As quatro rodadas semanais duram sete dias e começam na abertura da temporada. De 28/12 a 30/12, a atividade conta para o Mensal. O Geral soma os pontos das quatro categorias. Do 1º ao 5º lugar em cada categoria com atividade, são 15, 12, 9, 7 e 5 pontos. Do 6º ao 10º são 2 pontos. Somente o Top 5 do Geral recebe prêmios em cada período, após autorização da administração.'],
};
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if (!button) return;
  if (button.id==='simular-rival') {
    const ativo=!ultrapassagem();
    localStorage.setItem(chaveUltrapassagem,ativo?'1':'0');
    button.setAttribute('aria-pressed',String(ativo));
    button.textContent=ativo?'Restaurar classificação':'Simular ultrapassagem';
    void refreshRanking();
  }
  if (button.dataset.periodo) { period=button.dataset.periodo; refresh(); }
  if (button.dataset.categoria) { category=button.dataset.categoria; refresh(); }
  if (button.id==='ver-campeonato') { category='geral'; refresh(); get('#ranking').scrollIntoView({block:'nearest'}); }
  const content=dialogs[button.dataset.dialog];
  if (content) {
    get('#detalhes-titulo').textContent=content[0];
    get('#detalhes-texto').textContent=content[1];
    get('#detalhes').showModal();
  }
});
document.addEventListener('visibilitychange',()=>{if (!document.hidden) { refreshClock(); void refreshRanking(); }});
window.addEventListener('storage',event=>{
  if (!document.hidden && ['fm-campeonato-local-atualizado',chaveUltrapassagem].includes(event.key)) void refreshRanking();
});
setInterval(()=>{if (!document.hidden) void refreshRanking();},60000);
setInterval(()=>{if (!document.hidden) refreshClock();},1000);
if (simulacao && ultrapassagem()) {
  get('#simular-rival').setAttribute('aria-pressed','true');
  get('#simular-rival').textContent='Restaurar classificação';
}
refresh();
