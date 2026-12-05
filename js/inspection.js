"use strict";

const inspectionImages = new Map();
const inspectionNumber = new Intl.NumberFormat("pt-BR", {maximumFractionDigits:0});
const inspectionGold = "#edc35e";
const inspectionText = "#f3ecda";
const inspectionMuted = "#b9b39f";
const inspectionGreen = "#b1ef70";
const inspectionBadges = [[17,471],[480,891],[896,1316],[1317,1726],[1730,2153]];
const inspectionRarityEffects = new Map([
  ["Comum","comum"],["Incomum","incomum"],["Rara","raro"],
  ["Épica","epico"],["Lendária","lendario"],["Mítica","mitico"],["Especial","especial"],["Suprema","especial"],
]);
const inspectionLegendaryClothing = new Set(["cl_pants_corrupted","cl_jacket_corrupted"]);
const inspectionReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let inspectionHover = null;
let inspectionVideo;
let inspectionVideoRequested = false;

function inspectionValue(value, money = false) {
  return Number.isFinite(value) && value >= 0 ? (money ? "$" : "") + inspectionNumber.format(value) : "—";
}
function inspectionAsset(id) {
  if (!inspectionImages.has(id)) {
    const image = new Image();
    image.src = `img/inspecao/${id}.png`;
    inspectionImages.set(id, image);
  }
  return inspectionImages.get(id);
}
function inspectionImage(id, x, y, w, h = w) {
  inspectionDrawArt(inspectionAsset(id), x, y, w, h);
}
function inspectionEffect(id, frameMs, x, y, w, h) {
  const sheet = inspectionAsset(id);
  if (!portraitReady(sheet)) return;
  const fw = sheet.naturalWidth / 4, fh = sheet.naturalHeight / 4;
  const frame = inspectionReducedMotion.matches ? 0 : Math.floor(performance.now() / frameMs) % 16;
  ctx.drawImage(sheet, (frame % 4) * fw, Math.floor(frame / 4) * fh, fw, fh, x, y, w, h);
}
function inspectionDrawArt(image, x, y, w, h) {
  if (!portraitReady(image)) return;
  const scale = Math.min(w/image.naturalWidth, h/image.naturalHeight);
  const iw = image.naturalWidth*scale, ih = image.naturalHeight*scale;
  ctx.drawImage(image, x+(w-iw)/2, y+(h-ih)/2, iw, ih);
}
function inspectionGoldEdge(x,y,w,h) {
  const gold=ctx.createLinearGradient(x,y,x+w,y+h);
  gold.addColorStop(0,"#ffe674"); gold.addColorStop(.23,"#aa6109");
  gold.addColorStop(.49,"#ffdb51"); gold.addColorStop(.73,"#a87014"); gold.addColorStop(1,"#ffdf65");
  ctx.save();
  ctx.lineWidth=2.2; ctx.strokeStyle="#965500"; ctx.shadowColor="#f9a710"; ctx.shadowBlur=4; ctx.stroke();
  ctx.lineWidth=1.05; ctx.strokeStyle=gold; ctx.shadowBlur=0; ctx.stroke(); ctx.restore();
}
function inspectionFrame(x,y,w,h) {
  const bg=ctx.createLinearGradient(x,y,x,y+h);
  bg.addColorStop(0,"#10120e"); bg.addColorStop(1,"#040605");
  ctx.fillStyle=bg; rr(x,y,w,h,13); ctx.fill();
  inspectionGoldEdge(x,y,w,h);
}
function inspectionPanel(x,y,w,h,icon,title) {
  inspectionFrame(x,y,w,h);
  const band=ctx.createLinearGradient(x+6,y,x+w-6,y);
  band.addColorStop(0,"#290503"); band.addColorStop(.3,"#690c08"); band.addColorStop(.78,"#210705"); band.addColorStop(1,"#0c0d0a");
  ctx.fillStyle=band; rr(x+5,y+5,w-10,25,7); ctx.fill();
  inspectionImage(icon,x+11,y+6,22);
  txt(title,x+40,y+22,13,inspectionText,"left",true,w-52);
}
function inspectionRow(x,y,w,h,iconWidth,color,rarity) {
  ctx.fillStyle="#111210"; rr(x,y,w,h,8); ctx.fill();
  ctx.strokeStyle="#5f625a"; ctx.lineWidth=1; ctx.stroke();
  ctx.save();
  ctx.fillStyle="#060706";
  rr(x+2,y+2,iconWidth,h-4,7); ctx.fill();
  ctx.restore();
  drawEquipmentRarity(x+2,y+2,iconWidth,h-4,{name:rarity,color});
}
function drawEquipmentRarity(x,y,w,h,rarity, redBackground = false) {
  const {color}=rarity;
  const effect=inspectionRarityEffects.get(rarity.name);
  const supreme = rarity.name === "Suprema";
  ctx.save();
  if (supreme || redBackground) {
    const background = ctx.createLinearGradient(x,y,x,y+h);
    background.addColorStop(0,supreme ? "#191970" : "#411a18");
    background.addColorStop(1,supreme ? "#090d2d" : "#160b0a");
    ctx.fillStyle = background;
    rr(x,y,w,h,7); ctx.fill();
  }
  ctx.shadowColor=supreme?"#596bea":color; ctx.shadowBlur=effect?5:10;
  ctx.strokeStyle=supreme?"#7184f4":color; ctx.lineWidth=1.5;
  rr(x,y,w,h,7); ctx.stroke();
  ctx.shadowBlur=0; ctx.globalAlpha=.55;
  const sheen=ctx.createLinearGradient(x,y,x+w,y+h);
  sheen.addColorStop(0,supreme?"#d7dfff":"#fff2cc"); sheen.addColorStop(.42,color);
  sheen.addColorStop(.72,supreme?"#383f91":"#21150f"); sheen.addColorStop(1,supreme?"#91a3ff":color);
  ctx.strokeStyle=sheen; ctx.lineWidth=.7; rr(x+1,y+1,w-2,h-2,6); ctx.stroke();
  if (effect) {
    // A abertura do efeito acompanha a borda, dentro do espaço reservado para a miniatura.
    rr(x-2,y-2,w+4,h+4,8); ctx.clip();
    ctx.globalCompositeOperation="screen"; ctx.globalAlpha=.26;
    if (supreme) ctx.filter = "hue-rotate(220deg)";
    inspectionEffect(`raridade-${effect}`,92,x-w*.18,y-h*.75,w*1.36,h*2.5);
  }
  ctx.restore();
}
function inspectionSlot(x,y,w,h,paint) {
  ctx.save();
  rr(x,y,w,h,6); ctx.clip();
  paint();
  ctx.restore();
}
function weaponDisplayRarity(weapon) {
  return weaponRarity(weapon);
}
function inspectionWatch(x,y,w,h,title,color,rows) {
  if (mouse.x>=x && mouse.y>=y && mouse.x<x+w && mouse.y<y+h) {
    inspectionHover={title,color,rows};
    return true;
  }
  return false;
}
function pauseInspectionVideo() {
  if (inspectionVideoRequested) inspectionVideo.pause();
  inspectionVideoRequested = false;
}
function drawInspectionVideo(x, y, width, height) {
  if (!inspectionVideo) {
    inspectionVideo = document.createElement("video");
    inspectionVideo.muted = true;
    inspectionVideo.playsInline = true;
    inspectionVideo.loop = true;
    inspectionVideo.preload = "auto";
    inspectionVideo.src = "img/inspecao/cenario-apocaliptico.mp4";
  }
  if (inspectionReducedMotion.matches) pauseInspectionVideo();
  else if (!inspectionVideoRequested) {
    inspectionVideoRequested = true;
    inspectionVideo.play().catch(() => {});
  }
  if (inspectionVideo.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
  const scale = Math.max(width / inspectionVideo.videoWidth, height / inspectionVideo.videoHeight);
  const w = inspectionVideo.videoWidth * scale, h = inspectionVideo.videoHeight * scale;
  ctx.drawImage(inspectionVideo, x + (width - w) / 2, y + (height - h) / 2, w, h);
  ctx.fillStyle = "rgba(3,4,4,.22)";
  ctx.fillRect(x, y, width, height);
}
function inspectionPortrait(clothes, vest, showVest, staticFrame) {
  if (!PORTRAIT.base) PORTRAIT.base=portraitImg("portrait");
  const base=PORTRAIT.base;
  if (!portraitReady(base)) return;
  const scale=395/base.naturalHeight;
  const width=PORTRAIT_FW*scale,height=base.naturalHeight*scale;
  const draw=im=>ctx.drawImage(im,0,0,PORTRAIT_FW,base.naturalHeight,131-width/2,362-height/2,width,height);
  ctx.save();
  if (staticFrame) {
    // A placa da posição faz parte da arte e fica acima da área do personagem.
    rr(33,178,201,383,5); ctx.clip();
  } else {
    rr(29,160,209,407,8); ctx.clip();
    ctx.fillStyle="#080a0a"; ctx.fillRect(29,160,209,407);
    drawInspectionVideo(29,160,209,407);
  }
  draw(base);
  const jacket=clothingGet("jacket",clothes);
  for (const id of gearOrder(survivorGear(clothes,vest ?? null,!!showVest),false)) {
    const im=portraitGearImg(id);
    if (portraitReady(im)) drawSurvivorGearFrame(ctx,im,id,0,0,PORTRAIT_FW,base.naturalHeight,131-width/2,362-height/2,width,height,true);
    const glowId = id === NATALINO_WEAR ? NATALINO_LIGHTS : id === jacket?.layer && jacket.chestGlow;
    if (glowId) {
      const glow=portraitGearImg(glowId);
      if (portraitReady(glow)) {
        const draw = glowId === NATALINO_LIGHTS ? drawEquipmentGlow : drawClothingGlow;
        draw(glow,0,0,PORTRAIT_FW,base.naturalHeight,131-width/2,362-height/2,width,height);
      }
    }
  }
  ctx.restore();
}
function inspectionChampionshipBadge(position,x,y,w,h,withPosition=true) {
  const bounds=inspectionBadges[position-1], sheet=inspectionAsset("emblemas-campeonato");
  if (!bounds || !portraitReady(sheet)) return;
  const [left,right]=bounds, width=right-left, height=withPosition?590:367, scale=Math.min(w/width,h/height);
  ctx.drawImage(sheet,left,55,width,height,x+(w-width*scale)/2,y+(h-height*scale)/2,width*scale,height*scale);
}
function inspectionRanking(data,level) {
  const x=25,y=65,w=217,h=504;
  const title=data.campeonato?.titulo;
  const positions=Array.isArray(data.campeonato?.ranking)?data.campeonato.ranking:[];
  const standing=data.campeonato?.posicao ?? positions.find(row=>row?.nome===data.nome)?.posicao;
  const season=data.campeonato?.temporada;
  const hasMonthlyFrame=Number.isInteger(standing) && standing>=1 && standing<=5 && season!=="Semanal";
  if (hasMonthlyFrame) {
    pauseInspectionVideo();
    ctx.fillStyle="#070504";
    ctx.fillRect(x,y,w,h);
    const frame=inspectionAsset(`retrato-campeonato-top-${standing}`);
    if (portraitReady(frame)) {
      ctx.drawImage(frame,x,y,w,h);
      if (standing===1) {
        const pulse = inspectionReducedMotion.matches ? 1 : .75+.25*Math.sin(performance.now()/720);
        ctx.save();
        ctx.translate(x+55,y+53);
        ctx.scale(43,47);
        ctx.globalCompositeOperation="screen";
        ctx.globalAlpha=pulse;
        const halo=ctx.createRadialGradient(0,0,0,0,0,1);
        halo.addColorStop(.68,"#ffb83a00");
        halo.addColorStop(.84,"#ffb83a44");
        halo.addColorStop(1,"#ffb83a00");
        ctx.fillStyle=halo;
        ctx.fillRect(-1,-1,2,2);
        ctx.restore();
      }
      if (data.campeonato?.provisorio) {
        txt("Colocação provisória",x+w-11,y+124,9,inspectionText,"right",true,112);
      }
    }
    return true;
  }
  const edge = () => {
    ctx.beginPath(); ctx.moveTo(x+14,y);ctx.lineTo(x+w-14,y);
    ctx.quadraticCurveTo(x+w,y,x+w,y+14);
    ctx.lineTo(x+w,y+h-15);ctx.quadraticCurveTo(x+w,y+h,x+w-15,y+h);
    ctx.lineTo(x+14,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-15);
    ctx.lineTo(x,y+15);ctx.quadraticCurveTo(x,y,x+14,y);ctx.closePath();
  };
  ctx.fillStyle="#060504"; edge(); ctx.fill();
  const rank=fmPatentes.get(level);
  const banner=ctx.createLinearGradient(x+12,y,x+w,y+95);
  banner.addColorStop(0,"#783804"); banner.addColorStop(.45,"#211004"); banner.addColorStop(1,"#0b0804");
  ctx.fillStyle=banner;
  ctx.beginPath();ctx.moveTo(x+12,y+34);ctx.lineTo(x+w-26,y+34);ctx.quadraticCurveTo(x+w-19,y+34,x+w-19,y+42);
  ctx.lineTo(x+w-19,y+47);ctx.quadraticCurveTo(x+w-19,y+54,x+w-11,y+54);
  ctx.quadraticCurveTo(x+w,y+54,x+w,y+65);ctx.lineTo(x+w,y+85);ctx.quadraticCurveTo(x+w,y+94,x+w-8,y+94);
  ctx.lineTo(x+12,y+94);ctx.quadraticCurveTo(x+6,y+94,x+6,y+86);ctx.lineTo(x+6,y+42);
  ctx.quadraticCurveTo(x+6,y+34,x+12,y+34);ctx.closePath();ctx.fill();
  inspectionGoldEdge(x+6,y+34,w-6,60);
  if (Number.isInteger(standing) && standing>=1 && standing<=5) {
    if (standing===1) {
      ctx.save();
      rr(x+1,y+1,115,108,12); ctx.clip();
      const halo=ctx.createRadialGradient(x+56,y+46,10,x+56,y+46,61);
      halo.addColorStop(0,"rgba(255,179,38,.75)");
      halo.addColorStop(.5,"rgba(255,123,6,.40)");
      halo.addColorStop(1,"rgba(255,123,6,0)");
      ctx.globalCompositeOperation="screen";
      ctx.fillStyle=halo; ctx.fillRect(x,y,116,110);
      inspectionEffect("brilho-soberano",215,x-40,y-22,193,125);
      ctx.restore();
    }
    const provisional = data.campeonato?.provisorio === true;
    inspectionChampionshipBadge(standing,x+8,y+3,99,provisional?91:79,!season || provisional);
    if (season && !provisional) {
      ctx.fillStyle="#351600"; rr(x+21,y+77,74,16,3);ctx.fill();
      ctx.strokeStyle="#ffc33b";ctx.lineWidth=1;ctx.stroke();
      txt(season,x+58,y+89,11,"#ffdd6a","center",true,66);
    }
  }
  else if (rank) fmPatentes.draw(rank.level,x+24,y+30,64);
  const text=title || rank?.name || "Patente indisponível";
  const words=text.toUpperCase().split(" "), mid=Math.ceil(words.length/2);
  txt(words.slice(0,mid).join(" "),x+112,y+52,13,inspectionGold,"left",true,85);
  if (words.length>1) txt(words.slice(mid).join(" "),x+112,y+67,13,inspectionGold,"left",true,93);
  const caption = data.campeonato?.provisorio ? `${season} · Provisório`
    : season ? `Campeonato ${season.replace(/^TEMP\.?\s*/i,"Temporada ")}` : rank ? `Nível ${rank.level}` : "—";
  txt(caption,x+112,y+85,10,inspectionText,"left",false,99);
  edge(); inspectionGoldEdge(x,y,w,h);
}
function inspectionEquipment(data,clothes,vest) {
  const x=252,y=127,w=300;
  inspectionPanel(x,y,w,300,"roupa-equipamento","ROUPA E EQUIPAMENTO");
  const items=[];
  if (vest) {
    const condition=Number.isFinite(data.colete_durabilidade)?vestDurDisplay(data.colete,data.colete_durabilidade):null;
    const rarity=vest.rarity || RARITY[vest.rar];
    items.push({name:vest.name,tag:rarity.name,rarity:rarity.name,
      color:vest.rarity?.color || RARITY[vest.rar].color,side:condition?.text,sideColor:condition?.color,
      icon:(ix,iy)=>drawVestIcon(data.colete,ix+24,iy+14,.35),
      details:()=>{
        const up=vest.passUpgrades || cleanVestUpgrade(data.colete_melhorias);
        const rows=[["Tipo: Colete","#8bc9f5"],[`Raridade: ${vest.rarity?.name || RARITY[vest.rar].name}`],
          [`Proteção: ${vestText(vest,up)}`,"#8bed92"]];
        if (up.armor) rows.push([`Melhoria de armadura: +${up.armor}`,"#8bed92"]);
        if (up.speed) rows.push([`Melhoria de velocidade: +${up.speed}`,"#8bed92"]);
        if (condition) rows.push([`Durabilidade: ${condition.text}`,condition.color],
          [`Ferro-Velho: ${bankMoney(vestSellPrice(data.colete,data.colete_durabilidade,up))}`,"#f4c44d"]);
        return rows;
      }});
  }
  for (const key of ["pants","jacket","mask","boots","pack","cape","hat"]) {
    const item=clothingGet(key,clothes);
    if (!item) continue;
    let rarity=clothingRarity(item);
    if (item.id==="cape_hood") rarity=SPECIAL_RARITY;
    else if (inspectionLegendaryClothing.has(item.id)) rarity=RARITY[4];
    const style=rarity || (item.id==="mask_hope" ? {name:"Lendária",color:"#ffd254"} :
      key==="pack" || key==="cape" ? {name:"Rara",color:"#35cfff"} : {name:"Comum",color:"#e6e6e3"});
    items.push({name:item.name,tag:rarity?.name || CLOTHING_LABELS[key],color:style.color,rarity:style.name,
      side:item.slots?`+${item.slots} slots`:null,icon:(ix,iy)=>drawClothingIcon(item,ix,iy,48,28),
      details:()=>[
        [`Tipo: ${CLOTHING_LABELS[key]}`,"#8bc9f5"],
        ...(rarity?[[rarity===SPECIAL_RARITY?"Classificação: Especial":`Raridade: ${rarity.name}`,rarity.color]]:[]),
        ...(item.setName?[[`Coleção: ${item.setName}`]]:[]),
        ...clothingBonusRows(item),
        ...(item.slots?[[`Espaços de inventário: +${item.slots}`,"#8bed92"],
          [`Velocidade: ${sgn(-item.speedPenalty)}%`,item.speedPenalty>0?"#ff8383":"#8bed92"],[`Nível mínimo: ${item.level}`,"#d6c58b"]]:[]),
      ]});
  }
  if (!items.length) txt("Nenhum equipamento",x+15,y+58,12,inspectionMuted);
  items.forEach((item,i)=>{
    const stride=items.length>7?32:37, yy=y+35+i*stride, rh=stride-4;
    inspectionRow(x+8,yy,w-16,rh,50,item.color,item.rarity);
    inspectionSlot(x+12,yy+3,46,rh-6,()=>item.icon(x+11,yy+(rh-28)/2));
    txt(item.name,x+70,yy+14,13,item.color,"left",true,item.side?135:211);
    txt(item.tag,x+70,yy+26,10,item.color,"left",false,155);
    if (item.side) txt(item.side,x+w-14,yy+19,10,item.sideColor || inspectionText,"right",true,88);
    inspectionWatch(x+8,yy,w-16,rh,item.name,item.color,item.details);
  });
}
function inspectionWeapons(data) {
  const x=562,y=127,w=375;
  inspectionPanel(x,y,w,158,"armas-equipadas","ARMAS EQUIPADAS");
  for (let i=0;i<3;i++) {
    const id=data.armas?.[i], weapon=id && Object.hasOwn(WDEF,id)?WDEF[id]:null;
    const yy=y+34+i*39;
    const style=weapon?weaponDisplayRarity(weapon):null;
    const color=style?.color || "#636558";
    const edge=style?.name==="Mítica"?"#ff3124":color;
    inspectionRow(x+8,yy,w-16,36,121,edge,style?.name);
    if (weapon) {
      inspectionSlot(x+12,yy+4,117,28,()=>drawWeaponSide(weapon,x+70.5,yy+18,.40));
    }
    txt(weapon?.name || "Slot vazio",x+143,yy+15,14,weapon?color:inspectionMuted,"left",true,151);
    if (weapon) {
      txt(style.name,x+143,yy+29,11,color,"left",false,150);
      if (!weapon.melee) {
        inspectionImage("municao",x+w-85,yy+8,15);
        const ammo=data.municao?.[i];
        txt(weapon.infinite && !Number.isFinite(ammo)?"∞":inspectionValue(ammo),x+w-14,yy+22,13,inspectionText,"right",true,54);
      }
      inspectionWatch(x+8,yy,w-16,36,weapon.name,color,()=>{
        const details=data.arma_melhorias?.[i];
        const max=weapon.passOnly?20:UP_MAX;
        const up=Object.fromEntries(UP_STATS.map(({id})=>[id,clamp(details?.[id] || 0,0,max)]));
        const instance={id:weapon.id,up,passKills:details?.abates || 0};
        const rows=[[`Categoria: ${CAT_LABEL[weapon.cat] || CATNAME[weapon.cat] || "Arma"}`,"#8bc9f5"],
          [style===SPECIAL_RARITY?"Classificação: Especial":`Raridade: ${style.name}`,color],
          ...weaponInfoRows(weapon,instance,false).map(([key,value])=>[`${key}: ${value}`,key==="Ferro-Velho"?"#f4c44d":undefined])];
        if (up.acc+up.dmg+up.rel) rows.push([`Melhorias: ${up.acc}.${up.dmg}.${up.rel}`,"#8bed92"]);
        if (weapon.mastery && Number.isFinite(details?.abates)) rows.push([`Maestria: ${inspectionValue(details.abates)} / ${inspectionValue(weapon.mastery)}`,"#f4c44d"]);
        rows.push([`Requisitos: ${reqText(weapon)}`,"#8bc9f5"]);
        return rows;
      });
    }
  }
}
function inspectionActiveImplants(data) {
  return (Array.isArray(data.implantes)?data.implantes:[]).slice(0,implantUnlockedSlots(data.nivel || 1))
    .map(item=>typeof item?.id==="string" && Object.hasOwn(IMP,item.id)?item:null);
}
function inspectionImplants(data,current) {
  const x=562,y=293,w=375;
  inspectionPanel(x,y,w,134,"implantes","IMPLANTES EM USO");
  const items=inspectionActiveImplants(data);
  const active=items.map((item,index)=>({item,index})).filter(entry=>entry.item);
  if (!active.length) { txt("Nenhum implante em uso",x+14,y+62,12,inspectionMuted); return; }
  const pages=Math.ceil(active.length/2), page=clamp(current.implantPage || 0,0,pages-1);
  active.slice(page*2,page*2+2).forEach(({item,index},i)=>{
    const d=IMP[item.id], rarity=implantRarity(item), color=rarity.color, yy=y+34+i*46;
    inspectionRow(x+8,yy,w-16,41,51,color,rarity.name);
    inspectionSlot(x+12,yy+4,47,33,()=>drawEntryIcon({type:"implant",im:item},x+35,yy+20,.48));
    txt(d.name,x+70,yy+15,13,color,"left",true,221);
    const effects=fxText(implantFx(item,index,items));
    txt(effects || (d.mimic?"Copia o implante à esquerda":"Implante equipado"),x+70,yy+29,10,inspectionText,"left",false,273);
    if (d.tier) txt("T"+d.tier,x+w-15,yy+18,13,color,"right",true);
    inspectionWatch(x+8,yy,w-16,41,d.name,color,()=>[
      [`Tipo: Implante${d.tier?` · Tier ${d.tier}`:""}`,"#8bc9f5"],
      [rarity===SPECIAL_RARITY?"Classificação: Especial":`Raridade: ${rarity.name}`,color],
      ...Object.entries(implantFx(item,index,items)).filter(([,v])=>v).map(([k,v])=>
        [`${sgn(v)}% ${FX_LABEL[k] || k}`,v<0?"#ff8383":"#8bed92"]),
      ...(d.text?[[d.text]]:[]),
      [d.scrap?`Ferro-Velho: ${bankMoney(d.scrap)}`:"Ferro-Velho: venda indisponível","#f4c44d"],
    ]);
  });
  if (pages>1) {
    btn(x+w-82,y+6,20,22,"‹",()=>{current.implantPage=page-1;},false,page===0);
    txt(`${page+1}/${pages}`,x+w-49,y+21,10,inspectionMuted,"center");
    btn(x+w-31,y+6,20,22,"›",()=>{current.implantPage=page+1;},false,page===pages-1);
  }
}
function inspectionAttributes(data,vest) {
  const x=252,y=435,w=331;
  inspectionPanel(x,y,w,134,"atributos","ATRIBUTOS DO JOGADOR");
  const items=inspectionActiveImplants(data);
  const profession=PROFS.find(p=>p.id===data.profissao);
  const vigor=items.reduce((sum,item,i)=>sum+(item?implantFx(item,i,items).vigor || 0:0),
    (profession?.fx?.vigor || 0)+(typeof fmHolidayBonus === "function" ? fmHolidayBonus().vigor || 0 : EVENTO_NATAL.ativo ? EVENTO_NATAL.bonus.vigor || 0 : 0));
  const endurance=data.atributos?.endurance;
  const hp=Number.isFinite(endurance) && Array.isArray(data.implantes)
    ? characterMaxHp(endurance,vigor,vest) : null;
  const rows=[["vida","Vida máx.",hp],["endurance","Endurance",endurance],
    ["forca","Força",data.atributos?.str],["precisao","Precisão",data.atributos?.acc],
    ["velocidade","Agilidade",data.atributos?.agi],["defesa","Armadura",data.atributos?.armor],
    ["tecnica","Recarga",data.atributos?.reload],["sorte","Crítico",data.atributos?.crit]];
  rows.forEach(([icon,label,val],i)=>{
    const ix=x+11+(i>=4?160:0), iy=y+36+(i%4)*22;
    inspectionImage(icon,ix,iy,17);
    txt(label,ix+23,iy+14,12,inspectionText,"left",false,80);
    txt(inspectionValue(val),ix+124,iy+14,13,inspectionGreen,"right",true,40);
  });
}
function inspectionSkills(data) {
  const x=593,y=435,w=344;
  inspectionPanel(x,y,w,134,"proficiencias","PROFICIÊNCIAS");
  const rows=[["pistols","pistola","Pistolas"],["shotguns","shotgun","Escopetas"],["rifles","rifle","Rifles"],
    ["machinegun","machinegun","Metralhadoras"],["melee","melee","Corpo a corpo"]];
  rows.forEach(([id,icon,label],i)=>{
    const value=data.atributos?.[id], cap=weaponSkillCap(id), yy=y+34+i*18;
    inspectionImage(icon,x+12,yy,19,16);
    txt(label,x+39,yy+12,11,inspectionText,"left",false,83);
    hbar(x+134,yy+5,112,7,Number.isFinite(value)?clamp(value/cap,0,1):0,inspectionGold);
    txt(Number.isFinite(value)?`${inspectionValue(value)} / ${cap}`:"—",x+w-12,yy+12,11,inspectionGreen,"right",true,60);
  });
}

function loadChampionshipProfile(current) {
  if (window.fmCampeonatoLocal || new URLSearchParams(location.search).get("item")==="inspecionar" || !current?.data || !current.id || !fmCloud.isActive()) return;
  void fmCloud.socialClient().rpc("fm_campeonato_perfil",{p_jogador:current.id}).then(({data,error})=>{
    if (!error && game.playerInspection===current) current.data.campeonato=data;
  }).catch(()=>{});
}

function openSelfInspection() {
  const vest=save.vest;
  const current={id:fmCloud.userId(),name:playerName(),from:game.menu,self:true,data:{
    nome:playerName(),nivel:player.level,xp:player.xp,abates:save.stats?.kills ?? game.kills,
    dinheiro:game.money,banco:save.bank,profissao:save.prof,atributos:{...player.attrs},
    roupas:{...save.clothing},implantes:save.installed.slice(),
    armas:player.slots.map(item=>item?.id),municao:player.slots.map(item=>item?.ammo),
    arma_melhorias:player.slots.map(item=>item?{...item.up,abates:item.passKills}:null),
    colete:save.giftVests?.[vest]?.id ?? vest,colete_durabilidade:vestDur(vest),
    colete_melhorias:save.vestUpgrades?.[vest],mostrar_colete:save.vestShow,
  }};
  game.playerInspection=current;
  game.menu="inspectPlayer";
  loadChampionshipProfile(current);
}

function drawPlayerInspection() {
  const current=game.playerInspection;
  if (!current) return;
  const data=current.data;
  inspectionHover=null;
  ctx.fillStyle="#030403"; ctx.fillRect(0,0,W,H);
  uiFrame("Inspecionar jogador",null,undefined,{titleY:37,titleSize:19,ruleY:42});
  const name=(data?.nome || current.name || "").toUpperCase();
  rr(13,12,W-26,H-24,15); inspectionGoldEdge(13,12,W-26,H-24);
  btn(851,89,85,29,"Voltar",closePlayerInspection);
  if (current.pending || current.error || !data) {
    txt(name,W/2,66,15,inspectionText,"center");
    txt(current.error || "Carregando ficha…",W/2,296,18,inspectionText,"center");
    if (current.error) btn(402,320,156,36,"Tentar novamente",()=>openPlayerInspection(current.id,current.name,current.from));
    return;
  }
  const level=current.self || current.from==="market"?data.nivel:fmSocial.peerLevel(current.id)??data.nivel;
  const rank=fmPatentes.get(level);
  const badgeSize=rank?54:0;
  const nameX=W/2+badgeSize/2;
  if (rank) {
    ctx.save(); ctx.font=`15px ${FONT}`;
    const nameHalf=Math.min(300,ctx.measureText(name).width)/2;
    ctx.restore();
    fmPatentes.draw(level,nameX-nameHalf-badgeSize,27,badgeSize);
  }
  txt(name,nameX,66,15,inspectionText,"center",false,300);
  const clothes=clothingClean(data.roupas), vest=Number.isInteger(data.colete)?VESTS[data.colete]:null;
  const staticFrame=inspectionRanking(data,level);
  inspectionPortrait(clothes,vest,data.mostrar_colete,staticFrame);
  const stats=[["zumbis-mortos","Zumbis mortos",data.abates],["nivel","Nível",level],["xp","XP no nível",data.xp],
    ["dinheiro","Dinheiro",data.dinheiro,true],["dinheiro","Banco",data.banco,true]];
  const sx=227,sy=78,sw=122;
  inspectionFrame(sx,sy,sw*stats.length,39);
  stats.forEach(([icon,label,value,money],i)=>{
    const x=sx+i*sw;
    if (i) {ctx.fillStyle="#73592e";ctx.fillRect(x,sy+4,1,31);}
    inspectionImage(icon,x+7,sy+8,25);
    txt(label,x+39,sy+14,10,inspectionText,"left",false,75);
    txt(inspectionValue(value,money),x+39,sy+31,13,inspectionGreen,"left",true,76);
  });
  inspectionEquipment(data,clothes,vest);
  inspectionWeapons(data);
  inspectionImplants(data,current);
  inspectionAttributes(data,vest);
  inspectionSkills(data);
  txt(current.self?"Esc volta para a base":current.from==="market"?"Esc volta para o Mercado Negro":"Esc volta para a lista de jogadores",W/2,H-12,10,inspectionMuted,"center");
  if (inspectionHover) drawDetailedItemTooltip(inspectionHover.title,inspectionHover.rows(),inspectionHover.color);
}
