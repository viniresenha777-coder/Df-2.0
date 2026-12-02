// Valores de referência extraídos de js/items.js, js/config.js e js/wardrobe.js.
 // Fórmulas conforme weaponInfoRows/wStat/weaponSellPrice da bag.
 // Não carregar scripts internos do jogo nesta página.
const weapons = {
  incendiaria: {cat:'Escopeta',prof:'Shotguns',ammo:'cartucho',dmg:24,pellets:8,delay:666.67,mag:8,reload:2400,req:[40,100],rar:3,burn:18},
  minigun: {cat:'Metralhadora',prof:'Machinegun',ammo:'5.56',dmg:22,pellets:2,delay:81.67,mag:250,reload:6000,req:[80,120],rar:3,shop:450000,slow:14},
  espada: {cat:'Corpo a corpo',prof:'Melee',melee:true,dmg:190,delay:1000,req:[40,90],rar:3,price:1800},
  katana_dragao: {cat:'Corpo a corpo',prof:'Melee',melee:true,dmg:350,delay:1000,req:[70,120],rar:4},
  empaladora_rr10: {cat:'Rifle',prof:'Rifles',ammo:'Flechas',dmg:175,delay:1000/7.5,mag:16,reload:4250,reloadMin:290,req:[null,120],level:25,mythic:true,burst:4,penetration:50,exclusive:true},
  dominadora_x10: {cat:'Escopeta',prof:'Shotguns',ammo:'Calibre 10 (10 Gauge)',dmg:20,pellets:15,delay:1000/5.734625,theoreticalRate:6.5,effectiveMeters:14.946778125,mag:24,reload:2250,reloadMin:270,req:[50,120],level:50,mythic:true,bossPenetration:15,noCrit:true,stun:15,exclusive:true}
};
const vests = {'5':{armor:22,price:240000,acid:40,rar:2,dur:230},'6':{armor:22,price:320000,stealth:20,rar:2,dur:260},
  '11':{armor:90,speed:5,acid:50,scrap:250000,mythic:true,noTrade:true,dur:900,upgrades:{speed:24,armor:24}}};
const packs = {fm_pack_basica:{slots:4,speedPenalty:3,level:25},fm_pack_expedicao:{slots:8,speedPenalty:7,level:120},mochila_black_card:{slots:10,speedPenalty:-8,level:1,special:true}};
const implants = {
  x_violence:{tier:3,scrap:30000,fx:{firepower:5}},
  t2_salvage:{tier:2,scrap:21000,fx:{ammoLoot:5,greed:5,hunter:5,armorFind:5}},
  implante_06:{scrap:337500,fx:{firepower:5,agility:5,atkSpeed:5}},
  implante_14:{scrap:352500,fx:{luck:25,lootSpots:7,searchSpeed:7,scavenger:7}}
};
const labels = {firepower:'dano causado',agility:'velocidade',atkSpeed:'velocidade de ataque',ammoLoot:'munição achada',greed:'dinheiro achado',hunter:'chance de achar armas',armorFind:'chance de achar coletes',luck:'chance de itens raros',lootSpots:'lugares com saque',searchSpeed:'velocidade de busca',scavenger:'chance de achar suprimentos'};
const fmt = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
const signed = n => (n >= 0 ? '+' : '') + fmt(n);
const rarity = ['Comum','Incomum','Rara','Épica','Lendária'];
const colors = ['#c9c4b4','#6fd06a','#4aa3ff','#b46bff','#ffb030'];
const rarityGlows = ['','uncommon','rare','epic','legendary'];
const mythicColor = '#fa60dd';
const specialColor = '#ff574a';
const implantRarityIndex = implant => implant.tier === 1 ? 2 : implant.tier === 2 ? 3 : 4;
const rewardGlows = {
  'mochila:fm_pack_basica':'rare',
  'mochila:fm_pack_expedicao':'epic',
  'mochila:mochila_black_card':'special',
};
export function brilhoRecompensa(reward, color) {
  if (reward.tipo === 'giro') return 'blueprint';
  if (reward.tipo === 'implante' && Object.hasOwn(implants,reward.id)) {
    return rarityGlows[implantRarityIndex(implants[reward.id])];
  }
  if (color === mythicColor) return 'mythic';
  return rewardGlows[`${reward.tipo}:${reward.id}`] || rarityGlows[colors.indexOf(color)] || '';
}
export function detalhesItem(reward) {
  const rows=[];
  let color='#f7d98b';
  const add=(label,value,style='')=>rows.push({label,value:String(value),style});
  const money=n=>'$'+fmt(n);
  const d=weapons[reward.id];
  if(reward.tipo==='arma' && d) {
    color=d.mythic?mythicColor:colors[d.rar];
    const [acc,dmg,rel]=reward.melhorias || [0,0,0];
    const damage=d.exclusive?d.dmg:d.dmg*(1+.06*dmg);
    const attacks=1000/(d.delay*(d.melee?1-.04*rel:1));
    const pellets=d.pellets||1;
    add('Categoria',d.cat,'blue');
    add('Raridade',d.mythic?'Mítica':rarity[d.rar]);
    add('Munição',d.melee?'Não utiliza munição':d.ammo);
    add(d.exclusive?'Dano base':'Dano',d.exclusive?(fmt(damage)+' × '+(d.burst||pellets)+' = '+fmt(damage*(d.burst||pellets))):fmt(damage)+(pellets>1?' × '+pellets:''));
    add(d.burst?'Flechas/s':d.exclusive?'Disparos/s':'Ataques/s',fmt(attacks));
    add('DPS teórico',fmt(damage*pellets*(d.theoreticalRate||attacks)));
    add('Carregador',d.melee?'—':d.mag);
    add(d.exclusive?'Recarga base':'Recarga',d.melee?'—':fmt(d.reload*(d.exclusive?1:1-.06*rel)/1000)+' s');
    if(d.effectiveMeters) add('Alcance efetivo',fmt(d.effectiveMeters)+' m');
    if(d.reloadMin) add('Recarga mínima',fmt(d.reloadMin/1000)+' s');
    if(d.penetration) add('Ignora armadura PvE',d.penetration+'%');
    if(d.bossPenetration) add('Perfuração de armadura de boss',d.bossPenetration+'%');
    if(d.noCrit) add('Crítico','0%');
    if(d.burn) add('Queima',d.burn+' de dano/s');
    if(d.stun) add('Atordoamento',d.stun+'%');
    if(d.slow) add('Velocidade','-'+d.slow+'%');
    if(acc+dmg+rel) add('Melhorias',acc+'.'+dmg+'.'+rel,'gold');
    const resale = Math.round(d.shop ? d.shop * .3 : Math.max([1000,3000,8000,20000,50000][d.rar] || 1000, (d.price || 0) * 3));
    add('Ferro-Velho',d.exclusive?'Venda indisponível':money(Math.floor(resale * (960 + 37 * (acc+dmg+rel)) / 960)),'gold');
    add('Requisitos',[d.level?'Nível '+d.level+'+':null,d.req[0]!=null?'Força '+d.req[0]:null,d.prof+' '+d.req[1]].filter(Boolean).join(' · '),'green');
    if(reward.maestria) {
      add('Maestria',fmt(reward.maestria)+' abates com a arma','orange');
      add('Evolução',d.burst?'Flechas infinitas · recarga normal':'20.20.20','green');
      add('Oficina','Melhorias manuais bloqueadas','orange');
      add('Mercado Negro','Não transferível inicialmente','orange');
    }
  } else if(reward.tipo==='colete' && vests[reward.id]) {
    const v=vests[reward.id];color=v.mythic?mythicColor:colors[v.rar];
    add('Tipo','Colete','blue');add('Raridade',v.mythic?'Mítica':rarity[v.rar]);
    add('Proteção','-'+v.armor+'% dano recebido','green');
    if(v.speed) add('Velocidade','+'+v.speed+'%','green');
    if(v.acid) add('Dano de ácido/veneno','-'+v.acid+'%','green');
    if(v.stealth) add('Furtividade','+'+v.stealth+'%','green');
    add('Durabilidade inicial',v.dur+'/'+v.dur,'green');
    add('Ferro-Velho (100%)',money(v.scrap ?? v.price*.3),'gold');
    if(v.noTrade) add('Mercado Negro','Não transferível nem comercializável','orange');
    if(v.upgrades) {
      add('Melhoria de velocidade de movimento','+'+v.upgrades.speed,'green');
      add('Melhoria de armadura','+'+v.upgrades.armor,'green');
    }
  } else if(reward.tipo==='mochila' && packs[reward.id]) {
    const p=packs[reward.id];
    add('Tipo','Mochila','blue');
    if (p.special) { color=specialColor; add('Classificação','Especial'); }
    add('Espaços','+'+p.slots,'green');add('Velocidade',signed(-p.speedPenalty)+'%',p.speedPenalty>0?'orange':'green');add('Nível mínimo',p.level,'green');add('Ferro-Velho','Não vende','gold');
  } else if(reward.tipo==='implante' && implants[reward.id]) {
    const i=implants[reward.id];
    const rank=implantRarityIndex(i);
    color=colors[rank];
    add('Tipo','Implante'+(i.tier?' · Tier '+i.tier:''),'blue');
    add('Raridade',rarity[rank]);
    Object.entries(i.fx).forEach(([k,n])=>add('',signed(n)+'% '+labels[k],n<0?'orange':'green'));
    add('Ferro-Velho',money(i.scrap),'gold');
  } else return null;
  if(reward.qtd>1) add('Quantidade',fmt(reward.qtd));
  return {title:reward.nome,color,rows};
}
export function htmlDetalhes(reward) {
  const d=detalhesItem(reward);if(!d)return '';
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  return '<div class="pass-item-stats"><strong class="pass-item-title" style="color:'+d.color+'">'+esc(d.title)+'</strong>'+d.rows.map(r=>'<div class="pass-stat '+r.style+'">'+(r.label?esc(r.label)+': ':'')+esc(r.value)+'</div>').join('')+'</div>';
}
export function ligarTooltips(catalog) {
  const tip=document.createElement('div');
  tip.id='pass-item-tooltip';tip.role='tooltip';tip.hidden=true;document.body.append(tip);
  let current=null;
  function hide(){if(current)current.removeAttribute('aria-describedby');current=null;tip.hidden=true;}
  function place(x,y){
    const w=tip.offsetWidth,h=tip.offsetHeight;
    tip.style.left=Math.max(8,Math.min(innerWidth-w-8,x+14))+'px';
    tip.style.top=Math.max(8,Math.min(innerHeight-h-8,y+14))+'px';
  }
  for(const button of document.querySelectorAll('[data-reward]')){
    const [id,index]=button.dataset.reward.split(':');
    const reward=catalog.passes.find(p=>p.id===id)?.premios[Number(index)];
    if(!reward||!detalhesItem(reward))continue;
    button.removeAttribute('title');
    function show(x,y){hide();current=button;tip.innerHTML=htmlDetalhes(reward);tip.hidden=false;button.setAttribute('aria-describedby',tip.id);place(x,y);}
    button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')show(e.clientX,e.clientY);});
    button.addEventListener('pointermove',e=>{if(current===button)place(e.clientX,e.clientY);});
    button.addEventListener('pointerleave',()=>{if(current===button)hide();});
    button.addEventListener('focus',()=>{const r=button.getBoundingClientRect();show(r.right,r.top);});
    button.addEventListener('blur',()=>{if(current===button)hide();});
    button.addEventListener('click',hide);
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
  window.addEventListener('scroll',hide,true);
  window.addEventListener('resize',hide);
}
