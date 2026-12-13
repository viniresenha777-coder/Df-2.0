// Crédito em moeda do jogo. Apenas o servidor decide o saldo e a cobrança.
(() => {
  'use strict';
  const moeda=n=>'$ '+Number(n).toLocaleString('pt-BR');
  const data=x=>new Date(x).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const categorias=['Restrito','Bronze','Prata','Ouro','Diamante','Elite'];
  const nomes={credito:'Crédito no banco',parcela:'Parcela da mochila',adiantamento:'Pagamento pela mochila'};
  const juros=(v,t)=>Math.ceil(v*t/100);
  const $=s=>painel.querySelector(s);
  const painel=document.createElement('dialog');
  painel.id='fm-credito';painel.setAttribute('aria-label','Empréstimos do banco');
  const estilo=document.createElement('style');
  estilo.textContent=`
#fm-credito{box-sizing:border-box;width:min(590px,96vw);max-height:94dvh;padding:0;border:1px solid #78613e;border-radius:9px;background:#171a18;color:#e8e4d8;font:15px/1.45 system-ui;box-shadow:0 25px 90px #000b;text-align:left}
#fm-credito::backdrop{background:#080908cf}
#fm-credito *{box-sizing:border-box}
#fm-credito header,#fm-credito footer,#fm-credito .linha{display:flex;align-items:center;justify-content:space-between;gap:10px}
#fm-credito header{padding:16px 20px;background:#242620;border-bottom:1px solid #44483f}
#fm-credito h2{font:bold 23px/1.15 system-ui;letter-spacing:-.5px;margin:4px 0}
#fm-credito section{padding:18px 20px;display:grid;gap:14px}
#fm-credito b,#fm-credito label{color:#e7c98d}
#fm-credito small{font:13px/1.45 system-ui;color:#bebfb4}
#fm-credito .chamada{font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#dcb673;font-weight:700}
#fm-credito .numero{font-size:28px;color:#f6d48b;font-weight:750;font-variant-numeric:tabular-nums}
#fm-credito .bloco{padding:12px 14px;background:#202520;border:1px solid #373d34;border-radius:6px}
#fm-credito .linha{padding:4px 0;flex-wrap:wrap}
#fm-credito input,#fm-credito button,#fm-credito select{height:auto;min-height:40px;padding:10px 12px;font:inherit;line-height:1.2;cursor:pointer;border-radius:5px;border:1px solid #706448;background:#262923;color:#faf6ea;letter-spacing:normal;text-transform:none}
#fm-credito label{display:grid;gap:5px;flex:1;min-width:145px}
#fm-credito input,#fm-credito select{width:100%;min-width:0;background:#111612}
#fm-credito button{font-weight:650}
#fm-credito button.principal{background:#e2bd77;color:#201e14;flex:1}
#fm-credito button:disabled{opacity:.5;cursor:default}
#fm-credito button:hover:not(:disabled){filter:brightness(1.18)}
#fm-credito summary{cursor:pointer;padding:8px 0;color:#dbbd89;font-weight:650}
#fm-credito [role=status]:empty{display:none}
#fm-credito [role=status]{color:#f6cc84}
#fm-credito [hidden]{display:none!important}
#fm-credito progress{width:100%;accent-color:#b5cc85}
#fm-credito hr{width:100%;border:0;border-top:1px solid #393c35;margin:0}
@media(max-width:450px){#fm-credito section{padding:13px}#fm-credito footer{flex-wrap:wrap}}
`;
  document.head.append(estilo);document.body.append(painel);
  let usuario=null,perfil=null,pedido=null,atualizado=0,ocupado=false,executar=null;
  function invalidar(){atualizado=0}
  function consultar(){
    const id=fmCloud.userId();
    if(!id)return Promise.reject(Error('Entre no jogo para consultar o banco.'));
    if(usuario!==id){perfil=null;usuario=id;pedido=null;atualizado=0;}
    if(pedido)return pedido;
    const tarefa=(async()=>{
      const {data:res,error}=await fmCloud.socialClient().rpc('fm_emprestimo');
      if(error||!res||fmCloud.userId()!==id)throw Error('Não foi possível consultar o banco. Tente novamente.');
      perfil=res;atualizado=Date.now();return res;
    })();
    pedido=tarefa;
    const fim=()=>{if(pedido===tarefa)pedido=null};
    tarefa.then(fim,fim);return tarefa;
  }
  function faixa(){
    if(!fmCloud.userId())return {titulo:'Banco',sub:'Entre na conta para consultar.',botao:'Empréstimos'};
    if(usuario!==fmCloud.userId()||Date.now()-atualizado>30000){
      consultar().catch(()=>{atualizado=Date.now()-20000});
    }
    const p=perfil,c=p?.contrato;
    return {titulo:c?'Saldo devedor  '+moeda(c.total-c.pago):'Saldo para empréstimo  '+(p?moeda(p.disponivel):'…'),
      sub:!p?'Consulte o limite e as parcelas':c?(c.vencido?'Em aberto: '+moeda(c.vencido):'Próxima parcela: '+data(c.proxima))+'  ·  Juros '+c.taxa+'%':
      '7 dias · '+p.config.sete+'%    /    14 dias · '+p.config.quatorze+'%    /    Juros totais',
      botao:c?'Pagar ou ver extrato':'Simular empréstimo'};
  }
  function mensagem(t){const el=$('[role=status]');if(el)el.textContent=t}
  function travar(v){
    ocupado=v;
    painel.querySelectorAll('input,select,button').forEach(el=>el.disabled=v);
  }
  function exibir(p,aviso=''){
    const c=p.contrato, cfg=p.config, restante=c?c.total-c.pago:0;
    const disponivel=c?Math.min(restante,Math.max(0,window.fmClanWalletBalance?.()||0)):p.disponivel;
    const prazo=c?'':`<label>Prazo e juros totais<select id="prazo"><option value="7">7 dias · ${cfg.sete}%</option><option value="14">14 dias · ${cfg.quatorze}%</option></select></label>`;
    const restricao=!cfg.ativo?'Novos empréstimos estão pausados.':!p.libera||Date.parse(p.libera)>Date.parse(p.agora)?'Disponível após 7 dias de personagem. '+(p.libera?'A partir de '+data(p.libera)+' (Brasília).':''):'Ainda não há renda elegível nos últimos 7 dias.';
    const painelAdm=p.admin?`<details><summary>Administração do banco</summary><small>As mudanças só afetam os novos contratos.</small>
    <div class="linha"><label>Ofertas<select id="ativa"><option value="sim">Ativas</option><option value="nao" ${cfg.ativo?'':'selected'}>Pausadas</option></select></label>
    <label>Teto<input type="number" id="teto" min="1" max="50000000" value="${cfg.teto}"></label></div>
    <div class="linha"><label>7 dias (%)<input type="number" id="sete" min="0" max="100" value="${cfg.sete}"></label>
    <label>14 dias (%)<input type="number" id="quatorze" min="0" max="100" value="${cfg.quatorze}"></label></div>
    <button id="salvarcfg">Salvar condições</button></details>`:'';
    $('section').innerHTML=`<div><div class="chamada">${c?'Saldo devedor':'Saldo para empréstimo'}</div>
    <div class="numero">${moeda(c?restante:p.disponivel)}</div>
    <small>Média diária · ${moeda(p.media)} &nbsp; / &nbsp; ${categorias[p.multiplicador]} · ${100*p.multiplicador}%</small></div>
    ${c?`<div class="bloco">Contrato de ${moeda(c.valor)} em ${c.dias} dias · ${c.taxa}% de juros
    <progress max="${c.total}" value="${c.pago}"></progress><div class="linha"><span>Pago ${moeda(c.pago)}</span><span>Total ${moeda(c.total)}</span></div>
    <b>${c.vencido?'Vencido · '+moeda(c.vencido):'Próximo vencimento · '+data(c.proxima)+' (Brasília)'}</b>
    <div>Parcela média · ${moeda(Math.ceil(c.total/c.dias))}</div></div>`:
    '<small>Limite calculado com os ganhos dos últimos 7 dias, incluindo dias sem atividade. Um contrato por vez.</small>'}
    ${disponivel?`<div class="linha"><label>${c?'Pagar da mochila':'Quanto deseja receber?'}<input id="valor" inputmode="numeric" maxlength="8" placeholder="Valor inteiro" autocomplete="off"></label>${prazo}<button id="max">Máximo</button></div>
    <div id="previa" class="bloco"></div>
    <footer><button id="voltar" hidden>Voltar</button><button id="acao" class="principal" disabled>Revisar</button></footer>`:`<b>${c?'Sem dinheiro disponível na mochila.':restricao}</b>`}
    <div role="status" aria-live="polite"></div>
    <small>O empréstimo entra no banco. A cada 24 horas, a parcela sai apenas da mochila ao salvar. Se faltar dinheiro ou você ficar offline, o restante fica pendente até haver saldo na mochila. Antecipar não reduz os juros.</small>
    <hr><details><summary>Extrato · últimos 20 lançamentos</summary>
    ${p.historico.map(x=>`<div class="linha"><small>${data(x.instante)} · ${nomes[x.tipo]}</small><b>${x.tipo==='credito'?'+':'−'}${moeda(x.valor)}</b></div>`).join('')||'Sem movimentações.'}</details>${painelAdm}`;
    mensagem(aviso);
    if(p.admin)$('#salvarcfg').onclick=async()=>{
      if(ocupado)return;
      if(!['#teto','#sete','#quatorze'].every(k=>$(k).value&&$(k).checkValidity()))return mensagem('Confira o teto e os juros.');
      travar(true);
      try{
        const {error}=await fmCloud.socialClient().rpc('fm_emprestimo_config',{p_ativo:$('#ativa').value==='sim',p_teto:+$('#teto').value,p_sete:+$('#sete').value,p_quatorze:+$('#quatorze').value});
        if(error)throw Error(error.message);
        await atualizar('Novas condições salvas.');
      }catch(e){travar(false);mensagem(e.message)}
    };
    if(!disponivel)return;
    const campo=$('#valor'),acao=$('#acao'),voltar=$('#voltar');
    let revisando=false;
    const valor=()=>Number(campo.value);
    const valido=()=>/^[0-9]+$/.test(campo.value)&&valor()>0&&valor()<=disponivel;
    const dias=()=>c?0:+$('#prazo').value;
    const taxa=()=>c?null:dias()===7?cfg.sete:cfg.quatorze;
    function mostrar(){
      acao.disabled=!valido();voltar.hidden=!revisando;
      for(const el of [campo,$('#max'),$('#prazo')])if(el)el.disabled=revisando;
      acao.textContent=revisando?(c?'Confirmar pagamento':'Confirmar empréstimo'):'Revisar';
      const v=valor(),j=juros(v,taxa()),total=v+j;
      $('#previa').textContent=!valido()?'Valor disponível · '+moeda(disponivel):c?'Pagar '+moeda(v)+' da mochila. Restará '+moeda(restante-v)+'.':
        'Receber '+moeda(v)+' no banco. Juros de '+moeda(j)+'. Total '+moeda(total)+' em '+dias()+' parcelas de até '+moeda(Math.ceil(total/dias()))+'. A primeira vence em 24 horas.';
    }
    campo.oninput=mostrar;if(!c)$('#prazo').onchange=mostrar;
    $('#max').onclick=()=>{campo.value=String(disponivel);mostrar()};
    voltar.onclick=()=>{revisando=false;mostrar()};
    acao.onclick=async()=>{
      if(ocupado||!valido())return;
      if(!revisando){revisando=true;mostrar();return}
      const v=valor();travar(true);mensagem('Aguardando confirmação do banco…');
      try{
        await executar(c?'adiantar':'contratar',v,dias(),c?.id||null,crypto.randomUUID(),taxa());
        invalidar();await atualizar(c?'Pagamento confirmado pela mochila.':'Crédito confirmado no banco.');
      }catch(e){travar(false);revisando=false;mostrar();mensagem(e.message+' Consulte o extrato antes de repetir.')}
    };mostrar();
  }
  async function atualizar(msg){
    try{
      const p=await consultar();
      if(!painel.open)return;
      travar(false);exibir(p,msg);
    }catch(e){
      travar(false);
      $('section').innerHTML='<p role="status"></p><button id="tentar">Atualizar extrato</button>';
      mensagem([msg,e.message].filter(Boolean).join(' '));$('#tentar').onclick=()=>atualizar('');
    }
  }
  function abrir(fn){
    if(painel.open||ocupado)return;
    executar=fn;
    painel.innerHTML='<header><div><div class="chamada">Banco · Fronteira Morta</div><h2>Empréstimos</h2></div><button id="fechar">Fechar</button></header><section>Consultando saldo…</section>';
    $('#fechar').onclick=()=>{if(!ocupado)painel.close()};
    painel.showModal();atualizar('');
  }
  painel.oncancel=e=>{if(ocupado)e.preventDefault()};
  for(const tipo of ['keydown','keyup'])window.addEventListener(tipo,e=>{
    if(!painel.open)return;
    e.stopImmediatePropagation();
    if(e.key==='Escape'&&!ocupado){e.preventDefault();painel.close()}
  },true);
  window.fmBancoCredito={faixa,abrir,invalidar};
})();
