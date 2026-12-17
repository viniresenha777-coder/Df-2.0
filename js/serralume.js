{
const adminDroneTrial = canUseMarcosMinigun();
const droneWorkshopMode=true, droneCraftDemo=false;
const storedDronePreview = adminDroneTrial ? save.marcosDroneTrial || {} : save.companionRobots || {active:save.combatDrone?.active ? 2 : -1,robots:[null,null,save.combatDrone?.robot]};
const previewDroneOwned=[0,1,2].map(i => adminDroneTrial || storedDronePreview.owned?.[i] === true || (i===2 && save.combatDrone?.owned === true));
const passDrone = [0,1,2].map(i => !adminDroneTrial && storedDronePreview.passDrone?.[i] === true);
game.syncPassRobots = robots => {
  for (const index of [0,1,2]) {
    previewDroneOwned[index] ||= robots?.owned?.[index] === true;
    passDrone[index] = !adminDroneTrial && robots?.passDrone?.[index] === true;
  }
  recalcImplants();
};
let workshopEquippedDrone=previewDroneOwned[storedDronePreview.active] ? storedDronePreview.active : adminDroneTrial?0:-1;
const dronePreviewState=[],dronePreviewStatus=[];
const droneImplantSlots=[0,1,2].map(i=>{
  const item=storedDronePreview.implants?.[i];
  return item===true||item?.legacy===true?{legacy:true}:IMP[item?.id]?item:null;
});
const robotImplantFx=index=>{
  const item=droneImplantSlots[index];
  if(item?.legacy)return index===1?{searchSpeed:100/0.85-100}:{firepower:10};
  return item?implantFx(item,0,[item]):{};
};
const robotStatMultiplier=bonus=>Math.max(0,1+(Number(bonus)||0)/100);
const robotDamageMultiplier=index=>robotStatMultiplier(robotImplantFx(index).firepower) * (passDrone[index] ? .65 : 1);
const busterMasteryTiers = [
  {items:0, seconds:50, share:0},
  {items:250, seconds:45, share:25},
  {items:750, seconds:40, share:50},
  {items:1500, seconds:35, share:70}
];
const storedBusterDeliveries = storedDronePreview.robots?.[1]?.deliveries;
let busterDeliveries = Number.isSafeInteger(storedBusterDeliveries) ? Math.max(0, storedBusterDeliveries) : 0;
const busterMastery = () => busterMasteryTiers.findLast(tier => busterDeliveries >= tier.items);
window.fmBusterSharedBonus = () => {
  if (!isWorkshopDroneActive(1)) return {};
  const share = busterMastery().share;
  const fraction = (passDrone[1] ? Math.min(35, share) : share) / 100;
  if (!fraction) return {};
  return Object.fromEntries(Object.entries(robotImplantFx(1))
    .filter(([key, value]) => STAT_KEYS.includes(key) && Number.isFinite(value) && value > 0)
    .map(([key, value]) => [key, value * fraction]));
};
const robotImplantDef=index=>{
  const item=droneImplantSlots[index];
  return item?.legacy?{name:["Módulo do bípedo","Módulo do Buster","Módulo de combate"][index],art:["t2_violence","t2_salvage","t2_violence"].map(id=>IMP[id].art)[index]}:IMP[item?.id];
};
function saveDronePreview(){
  if (!adminDroneTrial) {
    if (previewDroneOwned.some(Boolean)) save.companionRobots = {owned:[...previewDroneOwned],active:workshopEquippedDrone,implants:droneImplantSlots,robots:dronePreviewState.map(snapshot=>snapshot?.()),passDrone:[...passDrone]};
    else delete save.companionRobots;
    return;
  }
  save.marcosDroneTrial={active:workshopEquippedDrone,implants:droneImplantSlots,robots:dronePreviewState.map(snapshot=>snapshot?.())};
}
function isWorkshopDroneActive(index){return previewDroneOwned[index]&&workshopEquippedDrone===index;}
function installBipedCompanionPreview() {
  
  const repairDemo=false;
  let art=null, drone=null, maxHp=1500, hp=repairDemo?0:1500;
  const armor=40, repairScrap=25, bites=new WeakMap(), patrolRadius=125;
  const biteProtectionMs=250;
  let lastBiteAt=-Infinity;
  const maxBattery=3600000, energyItem="Célula de Energia";
  const baseCargoSlots=15, cargo=[];
  const slotPrices=[50,500,950,1450,2050];
  const savedBiped=storedDronePreview.robots?.[0];
  let slotUpgrades=Number.isInteger(savedBiped?.slotUpgrades)?clamp(savedBiped.slotUpgrades,0,slotPrices.length):0;
  const permanentSlots=()=>baseCargoSlots+slotUpgrades;
  let battery=Number.isFinite(savedBiped?.battery)?clamp(savedBiped.battery,0,maxBattery):maxBattery;
  let cargoBag=fmBackpacks.find(bag=>bag.id===savedBiped?.bag)||null;
  if(savedBiped){
    hp=Number.isFinite(savedBiped.hp)?clamp(savedBiped.hp,0,1000)/1000*maxHp:hp;
    if(Array.isArray(savedBiped.cargo))cargo.push(...savedBiped.cargo.slice(0,permanentSlots()+(cargoBag?.slots||0)));
  }
  dronePreviewState[0]=()=>({battery,hp:hp/maxHp*1000,bag:cargoBag?.id,cargo,slotUpgrades});
  dronePreviewStatus[0]=()=>{
    const percentage=Math.floor(100*battery/maxBattery);
    const warning=hp<=0?"Quebrado":!battery?"Sem bateria":percentage<=15?"Bateria baixa":"";
    return {detail:"Bateria "+percentage+"%",warning};
  };
  let equipmentDrone=0, workshopMode=false;
  const inventory=document.createElement("dialog");
  inventory.style.cssText="width:min(620px,95vw);max-height:85vh;box-sizing:border-box;background:#171f18;color:#ffda84;border:1px solid #a18752;padding:16px;border-radius:8px";
  inventory.innerHTML=`
    <h2 data-drone-equipment-title style="margin:0 0 8px"></h2>
    <section data-drone-cargo><div data-biped-count></div><div data-biped-slots style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px;margin:8px 0"></div></section>
    <div style="display:flex;gap:18px;flex-wrap:wrap">
      <section data-drone-bag-panel>
        <div>Bolsa do robô</div><div data-biped-bag style="margin:5px 0;text-align:center"></div>
        <select aria-label="Escolher bolsa"></select>
        <button type="button" data-biped-equip>Equipar bolsa</button>
        <button type="button" data-biped-remove>Retirar bolsa</button>
      </section>
      <section>
        <div>Implante do robô</div><div data-drone-implant style="margin:5px 0;text-align:center"></div>
        <select aria-label="Implante da mochila" data-drone-implant-choice></select> <button type="button" data-drone-implant-equip>Equipar implante</button>
        <button type="button" data-drone-implant-remove>Retirar implante</button>
      </section>
    </div>
    <div data-drone-cargo-action style="margin-top:12px"><label>Item da mochila do Roger <select data-biped-item></select></label> <button type="button" data-biped-store>Guardar no robô</button></div>
    <div data-biped-battery style="margin-top:12px"><span data-biped-energy></span> <button type="button" data-biped-recharge>Recarregar bateria</button></div>
    <div data-biped-upgrades style="margin-top:12px"><div data-biped-upgrade-summary></div><button type="button" data-biped-upgrade>Desbloquear espaço</button></div>
    <p data-drone-workshop-note>Para trocar a bolsa ou o implante, use a Oficina da base.</p>
    <button type="button" data-drone-equipment-close>Fechar</button>
    <div role="status" data-biped-message></div>`;
  document.body.append(inventory);
  const cargoCells=inventory.querySelector("[data-biped-slots]");
  const count=inventory.querySelector("[data-biped-count]");
  const bagSlot=inventory.querySelector("[data-biped-bag]");
  const bagChoice=inventory.querySelector('select[aria-label="Escolher bolsa"]');
  const equipBag=inventory.querySelector("[data-biped-equip]");
  const removeBag=inventory.querySelector("[data-biped-remove]");
  const itemChoice=inventory.querySelector("[data-biped-item]");
  const storeItem=inventory.querySelector("[data-biped-store]");
  const message=inventory.querySelector("[data-biped-message]");
  const implantSlot=inventory.querySelector("[data-drone-implant]");
  const implantChoice=inventory.querySelector("[data-drone-implant-choice]");
  const equipImplant=inventory.querySelector("[data-drone-implant-equip]");
  const removeImplant=inventory.querySelector("[data-drone-implant-remove]");
  const energy=inventory.querySelector("[data-biped-energy]");
  const recharge=inventory.querySelector("[data-biped-recharge]");
  const unlockSlot=inventory.querySelector("[data-biped-upgrade]");
  const canEquipDrone=()=>workshopMode&&game.hub&&game.menu==="craft"&&game.ctab===3;
  const cargoCapacity=()=>permanentSlots()+(cargoBag?.slots||0);
  const canOpenCargo=()=>isWorkshopDroneActive(0)&&!game.over&&(game.hub||drone?.cell===world.cell&&drone.room===(game.inside||null)&&Math.hypot(player.x-drone.x,player.y-drone.y)<155);
  const availableBags=()=>fmBackpacks.filter(bag=>save.clothesOwned[bag.id]===true&&save.clothing.pack!==bag.id&&!fmStashStoredClothing(bag.id));
  function cargoItemName(item){
    const name=item.kind==="weapon"?instName(item):item.kind==="vest"?VESTS[item.id]?.name:MATS[item.id]?.name;
    return (name||item.id)+(item.qty>1?" ×"+item.qty:"");
  }
  function refreshCargo(){
    const names=["Robô bípede","Buster","Drone de combate"];
    const module=robotImplantDef(equipmentDrone);
    const equipped=droneImplantSlots[equipmentDrone];
    const editing=canEquipDrone();
    inventory.querySelector("[data-drone-equipment-title]").textContent=(workshopMode?"Equipar · ":"Inventário · ")+names[equipmentDrone];
    inventory.querySelector("[data-drone-cargo]").hidden=workshopMode;
    inventory.querySelector("[data-drone-cargo-action]").hidden=workshopMode;
    inventory.querySelector("[data-drone-bag-panel]").hidden=equipmentDrone!==0;
    inventory.querySelector("[data-biped-battery]").hidden=equipmentDrone!==0;
    inventory.querySelector("[data-biped-upgrades]").hidden=equipmentDrone!==0||!editing;
    const nextPrice=slotPrices[slotUpgrades];
    const spent=slotPrices.slice(0,slotUpgrades).reduce((total,price)=>total+price,0);
    inventory.querySelector("[data-biped-upgrade-summary]").textContent=permanentSlots()+"/20 espaços permanentes · "+spent.toLocaleString("pt-BR")+"/5.000 créditos gastos";
    unlockSlot.textContent=nextPrice?"Liberar espaço "+(permanentSlots()+1)+" · "+nextPrice.toLocaleString("pt-BR")+" cr":"20 espaços liberados";
    unlockSlot.disabled=!editing||!previewDroneOwned[0]||!nextPrice||save.credits<nextPrice;
    inventory.querySelector("[data-drone-workshop-note]").hidden=editing;
    implantSlot.replaceChildren();
    if(module){
      const image=new Image(56,56);
      image.src=module.art;image.alt=module.name;
      implantSlot.append(image);
    }
    implantSlot.append(document.createTextNode(module?module.name:"Vazio"));
    if(module){
      const bonus=fxText(robotImplantFx(equipmentDrone));
      if(bonus)implantSlot.append(document.createTextNode(" · "+bonus));
    }
    implantChoice.replaceChildren(...player.bag.flatMap((item,index)=>IMP[item?.id]?
      [new Option(implantName(item),index)]:[]));
    implantChoice.hidden=!editing||Boolean(equipped);
    equipImplant.disabled=!editing||Boolean(equipped)||!implantChoice.options.length;
    removeImplant.disabled=!editing||!equipped||(!equipped.legacy&&player.bag.length>=BAG_MAX);
    const cells=Math.floor(player.reserve[energyItem]||0);
    energy.textContent="Bateria "+Math.floor(100*battery/maxBattery)+"% · Células de energia "+cells;
    recharge.disabled=!(canOpenCargo()||editing)||!cells||battery>=maxBattery;
    count.textContent=cargo.length+"/"+cargoCapacity()+" espaços";
    bagSlot.replaceChildren();
    if(cargoBag){
      const picture=document.createElement("canvas");
      picture.width=picture.height=60;
      picture.setAttribute("aria-label",cargoBag.name);
      const drawBag=()=>{
        if(!picture.isConnected)return;
        const oldCtx=ctx;
        ctx=picture.getContext("2d");ctx.clearRect(0,0,60,60);
        try{fmDrawBackpackIcon(cargoBag,0,0,60,60);}finally{ctx=oldCtx;}
      };
      bagSlot.append(picture);
      requestAnimationFrame(drawBag);
      if(!fmBackpackAtlas.complete)fmBackpackAtlas.addEventListener("load",drawBag,{once:true});
    }
    bagSlot.append(document.createTextNode(cargoBag?cargoBag.name+" · +"+cargoBag.slots:"Sem bolsa"));
    bagChoice.replaceChildren(new Option("Escolha uma bolsa",""));
    for(const bag of availableBags())bagChoice.add(new Option(bag.name+" · +"+bag.slots,bag.id));
    equipBag.disabled=!editing||bagChoice.options.length===1;
    removeBag.disabled=!editing||!cargoBag;
    bagChoice.disabled=!editing;
    itemChoice.replaceChildren(new Option("Escolha um item",""));
    player.pack.forEach((item,index)=>itemChoice.add(new Option(cargoItemName(item),String(index))));
    storeItem.disabled=cargo.length>=cargoCapacity()||!player.pack.length;
    cargoCells.replaceChildren();
    for(let i=0;i<cargoCapacity();i++){
      const entry=cargo[i], cell=document.createElement("button");
      cell.type="button";cell.disabled=!entry;
      cell.textContent=entry?cargoItemName(entry):"";
      cell.setAttribute("aria-label",entry?"Pegar "+cargoItemName(entry):"Slot "+(i+1));
      cell.style.cssText="aspect-ratio:1;width:100%;min-width:0;overflow-wrap:anywhere;background:#222b20;color:#eee6cf;border:1px solid #756b4d;border-radius:5px";
      cell.addEventListener("click",()=>{
        if(!canOpenCargo()||!cargo[i])return;
        if(packUsed()>=packCapacity()){message.textContent="Mochila do Roger cheia.";return;}
        player.pack.push(...cargo.splice(i,1));
        saveDronePreview();
        message.textContent="Item devolvido à mochila do Roger.";
        refreshCargo();
      });
      cargoCells.append(cell);
    }
  }
  equipBag.addEventListener("click",()=>{
    const bag=availableBags().find(item=>item.id===bagChoice.value);
    if(!canEquipDrone()||!bag)return;
    if(cargo.length>permanentSlots()+bag.slots){message.textContent="Libere espaço antes de trocar a bolsa.";return;}
    if(cargoBag)save.clothesOwned[cargoBag.id]=true;
    delete save.clothesOwned[bag.id];
    cargoBag=bag;
    saveDronePreview();
    message.textContent=bag.name+" equipada.";
    refreshCargo();
  });
  recharge.addEventListener("click",()=>{
    if(!(canOpenCargo()||canEquipDrone())||equipmentDrone!==0||battery>=maxBattery||!(player.reserve[energyItem]>=1))return;
    spendAmmo(energyItem,1);
    battery=Math.min(maxBattery,battery+maxBattery/10);
    saveDronePreview();
    refreshCargo();
  });
  unlockSlot.addEventListener("click",()=>{
    const price=slotPrices[slotUpgrades];
    if(!canEquipDrone()||equipmentDrone!==0||!previewDroneOwned[0]||!price||save.credits<price)return;
    save.credits-=price;
    slotUpgrades++;
    saveDronePreview();
    message.textContent="Espaço "+permanentSlots()+" liberado.";
    refreshCargo();
  });
  removeBag.addEventListener("click",()=>{
    if(!canEquipDrone()||!cargoBag)return;
    if(cargo.length>permanentSlots()){message.textContent="Libere os espaços extras antes de retirar a bolsa.";return;}
    if(packUsed()>=packCapacity()){message.textContent="Mochila do Roger cheia.";return;}
    save.clothesOwned[cargoBag.id]=true;
    cargoBag=null;
    saveDronePreview();
    message.textContent="Bolsa devolvida ao Roger.";
    refreshCargo();
  });
  equipImplant.addEventListener("click",()=>{
    if(!canEquipDrone()||droneImplantSlots[equipmentDrone])return;
    if(!implantChoice.options.length)return;
    const index=Number(implantChoice.value), item=player.bag[index];
    if(!IMP[item?.id])return;
    droneImplantSlots[equipmentDrone]=player.bag.splice(index,1)[0];
    recalcImplants();
    saveDronePreview();
    checkpoint("equipar implante no robô");
    refreshCargo();
  });
  removeImplant.addEventListener("click",()=>{
    if(!canEquipDrone())return;
    const item=droneImplantSlots[equipmentDrone];
    if(!item||(!item.legacy&&player.bag.length>=BAG_MAX))return;
    if(!item.legacy)player.bag.push(item);
    droneImplantSlots[equipmentDrone]=null;
    recalcImplants();
    saveDronePreview();
    checkpoint("retirar implante do robô");
    refreshCargo();
  });
  inventory.querySelector("[data-drone-equipment-close]").addEventListener("click",()=>inventory.close());
  const openDroneEquipment=index=>{
    if(!game.hub||game.menu!=="craft"||game.ctab!==3)return;
    equipmentDrone=index;workshopMode=true;message.textContent="";
    refreshCargo();inventory.showModal();
  };
  storeItem.addEventListener("click",()=>{
    if(!canOpenCargo()||itemChoice.value===""||cargo.length>=cargoCapacity())return;
    const index=Number(itemChoice.value);
    if(!player.pack[index])return;
    cargo.push(...player.pack.splice(index,1));
    saveDronePreview();
    message.textContent="Item guardado no robô.";
    refreshCargo();
  });
  window.addEventListener("keydown",event=>{
    if(inventory.open&&event.code==="Escape"){
      event.preventDefault();event.stopImmediatePropagation();inventory.close();return;
    }
    if(event.repeat||event.code!=="KeyV"||!isWorkshopDroneActive(0)&&!inventory.open||game.menu&&!inventory.open)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(inventory.open)inventory.close();
    else if(canOpenCargo()){equipmentDrone=0;workshopMode=false;message.textContent="";refreshCargo();inventory.showModal();}
    else toast("Chegue perto do robô bípede para abrir o inventário.");
  },true);
  function syncDroneStats(){
    const tier=world.cell?.tier ?? 0;
    const next=1500+tier*90;
    if(next!==maxHp){hp=hp/maxHp*next;maxHp=next;}
  }
  const respawn=respawnPlayer;
  respawnPlayer=function(){
    respawn();
    drone=null;
    attachDroneUi();
    placeDrone();
  };
  function repairDrone(){
    if(!previewDroneOwned[0]||game.menu!=="craft"||game.ctab!==3||hp>0||!atBase())return;
    if(matCount("sucata")<repairScrap){toast("Sucata insuficiente.");return;}
    takeMat("sucata",repairScrap);
    hp=maxHp;
    saveDronePreview();
    toast("Robô consertado.");
  }
  function attachDroneUi(){
    game.previewDroneEnabled=true;
    game.previewDroneRepair=repairDrone;
    game.previewDroneStatus=()=>({hp,maxHp,armor,repairScrap,battery,maxBattery,permanentSlots:permanentSlots()});
    game.previewDroneEquipment=openDroneEquipment;
    game.previewBipedWeapon=()=>({damage:weapon.dmg*robotDamageMultiplier(0),projectiles:3,interval:donor.delay*1.4/.8});
    game.previewDroneDrawEntry=drawDroneEntry;
    game.previewDroneDrawHub=(panelX,heroY)=>{
      if(!art||!isWorkshopDroneActive(0))return;
      art.portrait();
      const portraitSize=145, portraitX=panelX+118, portraitY=heroY-49;
      ctx.save();
      ctx.beginPath();
      ctx.rect(panelX+88,portraitY,66,137);
      ctx.clip();
      ctx.drawImage(art.image,portraitX-portraitSize/2,portraitY,portraitSize,portraitSize);
      ctx.restore();
      const status=hp>0?"Robô":"Robô quebrado";
      shadowTxt(status+" · "+Math.ceil(hp)+"/"+maxHp,portraitX,heroY+116,9,
        hp>0?"#ffe6ac":"#ffa38b","center",true,98);
    };
  }
  const donor=WDEF.minigun_inf, size=103, range=225;
  const weapon={...donor,id:"drone_bipede_teste",dmg:donor.dmg*.30};
  const active=()=>isWorkshopDroneActive(0)&&!inventory.open&&!game.inside&&!game.hub&&!game.paused&&!game.over&&!game.trans&&!game.menu&&!game.found&&!game.shop;
  const previousUpdate=update;
  function findSpace(x,y,radius){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6, px=x+Math.cos(a)*radius,py=y+Math.sin(a)*radius;
      if(px>25&&px<WORLD_W-25&&py>25&&py<WORLD_H-25&&walkable(px,py,14)&&losClear(x,y,px,py)) return {x:px,y:py};
    }
    return null;
  }
  function follow(dt){
    const gap=Math.hypot(player.x-drone.x,player.y-drone.y);
    if(gap>patrolRadius){
      const spot=findSpace(player.x,player.y,58);
      if(spot)Object.assign(drone,spot);
      drone.waypoint=null;
    }
    if(!drone.waypoint||game.time>=drone.patrolUntil||
       Math.hypot(drone.waypoint.x-player.x,drone.waypoint.y-player.y)>patrolRadius||
       Math.hypot(drone.waypoint.x-drone.x,drone.waypoint.y-drone.y)<8){
      for(let i=0;i<12;i++){
        const angle=(drone.patrolAngle||0)+i*Math.PI/6;
        const x=player.x+Math.cos(angle)*85,y=player.y+Math.sin(angle)*85;
        if(x<25||y<25||x>WORLD_W-25||y>WORLD_H-25||
           Math.hypot(x-drone.x,y-drone.y)<34||!walkable(x,y,14)||!losClear(drone.x,drone.y,x,y))continue;
        drone.waypoint={x,y};drone.patrolAngle=angle+1.7;drone.patrolUntil=game.time+2400;break;
      }
    }
    let moved=false;
    if(drone.waypoint){
      const dx=drone.waypoint.x-drone.x,dy=drone.waypoint.y-drone.y;
      const angle=Math.atan2(dy,dx),step=Math.min(Math.hypot(dx,dy),dt*.13);
      const x=drone.x+Math.cos(angle)*step,y=drone.y+Math.sin(angle)*step;
      if(walkable(x,y,12)&&Math.hypot(x-player.x,y-player.y)<=patrolRadius){
        Object.assign(drone,{x,y,body:angle,walk:drone.walk+step*.085});moved=step>0;
      }else drone.waypoint=null;
    }
    drone.blend+=(Number(moved)-drone.blend)*Math.min(1,dt/95);
  }
  function shoot(z, now){
    const aim=zCenter(z);
    drone.aim=Math.atan2(aim.y-drone.y,aim.x-drone.x);
    if(now<drone.nextShot)return;
    const offset=art.muzzle(drone.aim);
    const barrel={x:drone.x+offset.x*size,y:drone.y+offset.y*size};
    if(!losClear(drone.x,drone.y,barrel.x,barrel.y)||!losClear(barrel.x,barrel.y,aim.x,aim.y))return;
    const angle=Math.atan2(aim.y-barrel.y,aim.x-barrel.x);
    for(const variation of [-.045,0,.045]){
      const a=angle+variation;
      bullets.push({x:barrel.x,y:barrel.y,px:barrel.x,py:barrel.y,barrel,
        vx:Math.cos(a)*16,vy:Math.sin(a)*16,life:480,max:480,dmg:weapon.dmg*robotDamageMultiplier(0),hit:[],fx:weapon});
    }
    drone.nextShot=now+donor.delay*(1.4+.3*Math.sin(now*.001))/.8;
    drone.flashUntil=now+55;
    fmPlayNewShot({...donor,previewShotVolume:.72});
  }
  function placeDrone(){
    syncDroneStats();
    const room=game.inside||null;
    if(drone&&drone.cell===world.cell&&drone.room===room)return;
    const point=room ? {x:player.x+25,y:player.y} : findSpace(player.x,player.y,56);
    lastBiteAt=-Infinity;
    drone={...(point||{x:player.x+24,y:player.y}),cell:world.cell,room,body:player.angle,aim:player.angle,walk:0,blend:0,nextShot:0,flashUntil:0};
  }
  function takeZombieDamage(dt){
    for(const z of Zs()){
      if(!(z.hp>0)||z.dead||z.friendly||z.previewHarmless||z.stun>0)continue;
      if(Math.hypot(z.x-drone.x,z.y-drone.y)>zReach(z)+8||!losClear(z.x,z.y,drone.x,drone.y))continue;
      const due=bites.get(z)??game.time+Math.max(280,dt);
      if(game.time<due){bites.set(z,due);continue;}
      if(game.time-lastBiteAt<biteProtectionMs)continue;
      bites.set(z,game.time+Math.max(600,z.hitDelay||0));
      lastBiteAt=game.time;
      hp=Math.max(0,hp-z.dmg*(1-armor/100));
      if(!hp){toast("Robô quebrado. Conserte na Oficina.");break;}
    }
  }
  update=function(dt){
    const result=previousUpdate(dt);
    if(!art||game.over||game.trans)return result;
    placeDrone();
    if(!active()||hp<=0||battery<=0)return result;
    battery=Math.max(0,battery-dt);
    if(!battery){toast("Bateria do bípede descarregada.");return result;}
    follow(dt);
    takeZombieDamage(dt);
    if(hp<=0)return result;
    let target=null, nearest=range;
    for(const z of Zs()){
      if(!(z.hp>0)||z.dead||z.friendly)continue;
      const p=zCenter(z),distance=Math.hypot(p.x-drone.x,p.y-drone.y);
      if(distance>=nearest||!losClear(drone.x,drone.y,p.x,p.y))continue;
      target=z;nearest=distance;
    }
    if(target)shoot(target,game.time);
    else drone.aim=drone.body;
    return result;
  };
  function drawDroneEntry(){
    if(!art||!isWorkshopDroneActive(0)||!drone||drone.cell!==world.cell||drone.room!==(game.inside||null)||game.hub||game.over)return null;
    return {y:drone.y+.4,f:()=>{
      art.pose(drone.body,drone.aim,drone.walk,drone.blend);
      ctx.fillStyle="rgba(0,0,0,.3)";
      ellipse(drone.x+3,drone.y+4,16,9);
      ctx.drawImage(art.image,drone.x-art.offsetX*size,drone.y-art.offsetY*size,size,size);
      ctx.fillStyle="#211d15";ctx.fillRect(drone.x-20,drone.y-65,40,4);
      ctx.fillStyle="#84cd72";ctx.fillRect(drone.x-20,drone.y-65,40*hp/maxHp,4);
      txt(hp>0 ? Math.ceil(hp)+"/"+maxHp : "Quebrado",drone.x,drone.y-69,10,"#ffe6ac","center",true);
      ctx.fillStyle="#211d15";ctx.fillRect(drone.x-20,drone.y-77,40,4);
      ctx.fillStyle="#ffd264";ctx.fillRect(drone.x-20,drone.y-77,40*battery/maxBattery,4);
      if(!battery)txt("Sem bateria",drone.x,drone.y-82,10,"#ffe6ac","center",true);
      if(hp>0&&drone.flashUntil>game.time){
        const p=art.muzzle(drone.aim);
        drawMuzzleFlash(donor,drone.x+p.x*size,drone.y+p.y*size,drone.aim,drone.flashUntil-game.time);
      }
    }};
  };
  attachDroneUi();
  import("/robos-adm/drone-ingame.mjs").then(mod=>{art=mod.droneArt;}).catch(console.error);
}
installBipedCompanionPreview();

if (droneWorkshopMode||new URLSearchParams(location.search).has("buster")) {
  const dockOffset=32, dockDistance=35, capacity=10, cargo=[], searched=new WeakMap();
  const maxFuel=600000;
  const fuelItem="combustível", fuelPerCan=maxFuel/10;
  const weights=[["food",1900],["water",1400],["med",1200],["ammo",1600],["mat",1425],["vest",500],["1",900],["2",400],["3",230],["4",400],["implant",25],["blueprint",20]];
  const colors=["#eee6cf","#81dc83","#79baff","#d391ff","#ffcf61"];
  const labels={food:"Comida",water:"Água",med:"Remédios",ammo:"Munição",implant:"Implante"};
  let phase="launch", elapsed=0, x=0,y=0, angle=0, lift=0, target=null, frame=null, currentWorld=null, drag=null;
  let fuel=maxFuel, searchTime=0, waitingAtBase=false;
  const savedBuster=storedDronePreview.robots?.[1];
  if(savedBuster){
    if(Number.isFinite(savedBuster.fuel))fuel=clamp(savedBuster.fuel,0,maxFuel);
    if(Array.isArray(savedBuster.cargo))cargo.push(...savedBuster.cargo.slice(0,capacity));
  }
  dronePreviewState[1]=()=>({fuel,cargo,deliveries:busterDeliveries});
  dronePreviewStatus[1]=()=>{
    const percentage=Math.floor(100*fuel/maxFuel);
    const warning=cargo.length===capacity?"Inventário cheio":!fuel?"Sem combustível":percentage<=15?"Combustível baixo":"";
    return {detail:"Combustível "+percentage+"% · "+cargo.length+"/"+capacity+" itens",warning};
  };
  const findChance=Math.random()<.15?.2:.68;
  const dialog=document.createElement("dialog");
  dialog.style.cssText="width:min(460px,95vw);box-sizing:border-box;background:#171f18;color:#ffda84;border:1px solid #a18752;padding:12px 20px 20px;border-radius:10px";
  const slotGrid="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px";
  const slotStyle="box-sizing:border-box;width:100%;aspect-ratio:1;background:#222b20;border:1px solid #756b4d;border-radius:5px";
  dialog.innerHTML=`
    <h2 style="margin:0 0 8px">Inventário do Buster</h2>
    <div data-slots style="${slotGrid}"></div>
    <div style="${slotGrid};align-items:start;margin-top:10px">
      <div>
        <div style="font-size:12px;margin-bottom:5px">Implante do Buster</div>
        <div data-buster-implant role="img" aria-label="Encaixe de implante vazio" style="${slotStyle}"></div>
      </div>
      <span data-discard style="grid-column:span 2;border:1px dashed #a18752;padding:12px">Descarte</span>
      <div style="grid-column:span 2;display:grid;gap:5px">
        <span data-fuel-stock style="border:1px solid #756b4d;padding:12px"></span>
        <button type="button" data-refuel>Reabastecer</button>
      </div>
    </div>`;
  document.body.append(dialog);
  const discard=dialog.querySelector("[data-discard]");
  const fuelStock=dialog.querySelector("[data-fuel-stock]");
  const refuel=dialog.querySelector("[data-refuel]");
  function refreshFuel(){
    const stock=player.reserve[fuelItem]||0;
    const percent=Math.floor(100*fuel/maxFuel);
    fuelStock.textContent=stock>0?`⛽ ×${stock} · Tanque ${percent}%`:`Sem combustível · Tanque ${percent}%`;
    refuel.disabled=!near()||stock<1||fuel>=maxFuel;
  }
  refuel.addEventListener("click",()=>{
    if(!near()||!(player.reserve[fuelItem]>=1)||fuel>=maxFuel)return;
    player.reserve[fuelItem]--;
    fuel=Math.min(maxFuel,fuel+fuelPerCan);
    saveDronePreview();
    refreshFuel();
  });
  const notice=document.createElement("div");
  notice.setAttribute("role","status");
  notice.style.cssText="position:fixed;left:50%;bottom:12%;transform:translateX(-50%);background:#171f18;padding:8px 12px;border-radius:6px;z-index:50;pointer-events:none";
  notice.hidden=true;document.body.append(notice);
  let noticeTimer;
  function announce(message,color=colors[0]){
    notice.hidden=false;notice.style.color=color;notice.textContent=message;
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{notice.hidden=true},3500);
  }
  function near(){return !game.over&&(game.hub||(phase==="idle"&&!game.inside&&Math.hypot(x-player.x,y-player.y)<=dockDistance));}
  function dockAfterTransition(waitAtDoor){
    currentWorld=world;
    x=player.x+dockOffset;y=player.y;lift=23;target=null;elapsed=0;
    phase="idle";waitingAtBase=waitAtDoor;
  }
  const originalRespawn=respawnPlayer, originalLeaveHouse=leaveHouseNow;
  respawnPlayer=function(...args){
    const result=originalRespawn(...args);
    if(!game.hub){
      gotoCell(opCell(0),area=>doorFront(area.outposts[0]));
      enterHouse(world.outposts[0]);
    }
    attachBusterDraw();
    dockAfterTransition(false);
    return result;
  };
  leaveHouseNow=function(...args){
    const leavingBase=game.hub;
    const result=originalLeaveHouse(...args);
    if(leavingBase&&!game.inside)dockAfterTransition(true);
    return result;
  };
  function roll(){
    const zone=rowAt();
    const fx=robotImplantFx(1);
    const adjusted=weights.map(([kind,weight])=>{
      const bonus={vest:fx.armorFind,blueprint:(fx.blueprintFind||0)+(fx.miscBlueprintFind||0),implant:fx.implantLoot,mat:(fx.miscFind||0)+(fx.scavenger||0),food:fx.scavenger,water:fx.scavenger,med:fx.scavenger}[kind];
      return [kind,weight*robotStatMultiplier(Number(kind)?fx.hunter:bonus)];
    });
    const total=adjusted.reduce((sum,[,weight])=>sum+weight,0);
    let value=Math.random()*total;
    const [kind]=(adjusted.find(([,weight])=>(value-=weight)<0)||adjusted[0]);

    if(kind==="vest")return {...lootVest(zone),mcArmor:0};
    if(kind==="ammo"){
      const ammo=randomAmmoDrop(zone);
      return {type:"ammo",ammo,amt:Math.max(1,Math.round(lootAmt(REGULAR_LOOT.ammo)*AMMO[ammo].box*robotStatMultiplier(fx.ammoLoot)))};
    }
    if(kind==="blueprint"){
      const pool=Object.keys(MATS).filter(id=>MATS[id].blueprint && id !== "blueprint_drone_combate" && id !== "blueprint_destiny_dupla" && !id.includes("vulcao"));
      return pool.length?{type:"mat",id:pick(pool),amt:1}:null;
    }
    if(Number(kind)){
      const pool=Object.values(WDEF).filter(w=>w.rar===Number(kind)&&!w.noLoot&&!(w.credits>0)&&!w.id.includes("vingador"));
      return pool.length?{type:"weapon",inst:newInst(pick(pool).id)}:null;
    }
    return lootEntry(kind,REGULAR_LOOT,"comum",zone);
  }
  function nameOf(e){return WDEF[e.inst?.id]?.name||MATS[e.id]?.name||(e.type==="vest"?VESTS[e.idx]?.name:labels[e.type])||"Suprimentos";}
  function colorOf(e){return colors[WDEF[e.inst?.id]?.rar??MATS[e.id]?.rar??VESTS[e.idx]?.rar??(e.type==="implant"?3:0)]||colors[0];}
  function collect(e){
    if(e.type==="weapon")return addWeapon(e.inst);
    if(e.type==="mat")return addMat(e.id,e.amt,player.pack,PACK_MAX,true);
    if(e.type==="vest")return collectVestLoot(e);
    if(e.type==="food"||e.type==="water"||e.type==="med"){
      if(!(player[e.type]>0)&&packUsed()>=packCapacity())return false;
      if(e.type==="food")addFood(e.q||"comum",e.amt);
      else player[e.type]+=e.amt;
      return true;
    }
    if(e.type==="ammo"){
      e.amt-=addAmmo(e.ammo,e.amt);
      return e.amt===0;
    }
    if(e.type==="implant"&&player.bag.length<BAG_MAX){player.bag.push(e.im);return true;}
    return false;
  }
  function refresh(){
    const implant=dialog.querySelector("[data-buster-implant]");
    implant.replaceChildren();
    const module=robotImplantDef(1);
    if(module){
      const icon=new Image(42,42);
      icon.src=module.art;icon.alt="";
      implant.append(icon);
    }
    implant.setAttribute("aria-label",module?module.name:"Encaixe de implante vazio");
    refreshFuel();
    const slots=dialog.querySelector("[data-slots]");
    slots.replaceChildren();
    for(let i=0;i<capacity;i++){
      const item=cargo[i], button=document.createElement("button");
      button.style.cssText=slotStyle;
      button.disabled=!item;button.draggable=!!item;
      if(item){
        button.textContent=nameOf(item);button.style.color=colorOf(item);
        button.addEventListener("click",()=>{
          if(!near())return;
          if(collect(item)) {
            cargo.splice(i,1);
            const previousTier = busterMastery();
            busterDeliveries++;
            if (busterMastery() !== previousTier) recalcImplants();
            saveDronePreview();
            checkpoint("entrega de saque do Buster");
          } else {
            announce("Abra espaço na mochila do Roger.");
            saveDronePreview();
          }
          refresh();
        });
        button.addEventListener("dragstart",event=>{drag=item;event.dataTransfer.setData("text/plain",nameOf(item));});
        button.addEventListener("dragend",()=>{drag=null;});
      }
      slots.append(button);
    }
  }
  discard.addEventListener("dragover",event=>{if(near()&&drag)event.preventDefault();});
  discard.addEventListener("drop",event=>{
    event.preventDefault();
    if(!near()||!cargo.includes(drag))return;
    cargo.splice(cargo.indexOf(drag),1);drag=null;saveDronePreview();refresh();
  });
  dialog.addEventListener("close",()=>{drag=null;});
  window.addEventListener("keydown",event=>{
    if(!frame||!isWorkshopDroneActive(1)||game.menu||event.repeat||!["Digit4","Numpad4","KeyV"].includes(event.code))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.code==="KeyV"){
      if(dialog.open)dialog.close();
      else if(near()){refresh();dialog.showModal();}
      else announce("O Buster está longe. Aperte 4 para chamá-lo.");
    }else if(!dialog.open&&!game.hub&&!game.inside){
      if(near()){
        if(!fuel){announce("Buster sem gasolina. Reabasteça pelo inventário.");return;}
        if(cargo.length>=capacity){announce("Inventário cheio. Libere um espaço antes da busca.");return;}
        waitingAtBase=false;phase="launch";elapsed=0;target=null;
      }else if(phase!=="return"&&phase!=="arrive"){
        waitingAtBase=false;phase="return";
      }
    }
  },true);
  const oldUpdate=update;
  function flyTo(tx,ty,dt){
    const distance=Math.hypot(tx-x,ty-y);
    if(distance<8)return true;
    angle=Math.atan2(ty-y,tx-x);
    const step=Math.min(distance,dt*.42);
    x+=Math.cos(angle)*step;y+=Math.sin(angle)*step;
    return false;
  }
  update=function(dt){
    const result=oldUpdate(dt);
    if(!frame||!isWorkshopDroneActive(1)||game.hub||game.menu||game.over||game.trans||dialog.open)return result;
    const outsideRoger=game.inside?game.exitPos:player;
    if(currentWorld!==world){
      const returning=currentWorld&&phase!=="idle";
      currentWorld=world;target=null;elapsed=0;
      waitingAtBase=false;
      x=outsideRoger.x+(returning?180:dockOffset);y=outsideRoger.y;lift=returning?46:0;
      if(returning)phase="return";
    }
    elapsed+=dt;
    if(phase==="launch"){
      lift=23*Math.min(1,elapsed/650);
      if(elapsed>=650){phase="search";elapsed=0;}
    }else if(phase==="search"){
      fuel=Math.max(0,fuel-dt);
      searchTime+=dt;
      if(target?.opened)target=null;
      target??=world.lootList.find(spot=>spot.table&&["comum","car","trash"].includes(spot.table)&&!spot.opened&&spot.searchable!==false&&!searched.has(spot)&&Math.hypot(spot.x-outsideRoger.x,spot.y-outsideRoger.y)>100);
      if(target&&flyTo(target.x,target.y,dt)&&searchTime>=busterMastery().seconds*(passDrone[1] ? 1350 : 1000)/Math.max(.1,robotStatMultiplier(robotImplantFx(1).searchSpeed))){
        target.opened=true;
        target.openedAt=game.time;
        searched.set(target,target.openedAt);target=null;searchTime=0;
        const item=Math.random()<Math.min(1,findChance*robotStatMultiplier(robotImplantFx(1).lootSpots))?roll():null;
        if(item){
          cargo.push(item);
          saveDronePreview();
          announce("Buster achou: "+nameOf(item),colorOf(item));
        }
      }
      if(cargo.length>=capacity||fuel===0)phase="return";
    }else if(phase==="return"){
      lift=Math.min(46,lift+dt*.045);
      if(flyTo(outsideRoger.x+dockOffset,outsideRoger.y,dt)){
        phase="arrive";elapsed=0;target=null;
      }
    }else if(phase==="arrive"){
      flyTo(outsideRoger.x+dockOffset,outsideRoger.y,dt);
      lift=Math.max(23,lift-dt*.045);
      if(lift===23&&Math.hypot(x-outsideRoger.x-dockOffset,y-outsideRoger.y)<8)phase="idle";
    }else if(phase==="idle"&&!waitingAtBase){x=outsideRoger.x+dockOffset;y=outsideRoger.y;}
    return result;
  };
  function drawBusterOutside(){
    if(!frame||!isWorkshopDroneActive(1)||currentWorld!==world||game.inside||game.over||game.hub)return null;
      let closest=null, closestDistance=65;
      for(const spot of world.loot.query(player.x-65,player.y-65,player.x+65,player.y+65)){
        if(!spot.opened||searched.get(spot)!==spot.openedAt)continue;
        const distance=Math.hypot(spot.x+spot.w/2-player.x,spot.y+spot.h/2-player.y);
        if(distance<closestDistance){closest=spot;closestDistance=distance;}
      }
      if(closest)txt("Saqueado pelo Buster",closest.x+closest.w/2,closest.y-12,12,"#ffe6ac","center",true);
      const bob=phase==="idle"?Math.sin(performance.now()*.005)*2:0;
      ctx.drawImage(frame(angle,performance.now()),x-33,y-40-lift+bob,66,66);
      ctx.fillStyle="#211d15";ctx.fillRect(x-25,y-43-lift,50,6);
      ctx.fillStyle=fuel<60000?"#ef855d":"#ffcc6a";
      ctx.fillRect(x-24,y-42-lift,48*fuel/maxFuel,4);
      const seconds=Math.ceil(fuel/1000);
      const timer=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
      txt(timer,x,y-48-lift,11,"#ffe6ac","center",true);
      if(phase==="idle"&&(cargo.length===capacity||!fuel))
        txt(cargo.length===capacity?"Inventário cheio":"Sem gasolina",x,y-62-lift,12,"#ffda84","center",true);
  }
  function drawBusterInBase(){
    if(!frame||!isWorkshopDroneActive(1))return;
    const px=207;
    ctx.drawImage(frame(Math.PI/2,performance.now(),true),px-47,277,94,94);
    txt("Buster · "+Math.floor(100*fuel/maxFuel)+"% gasolina",px-12,376,10,"#ffe6ac","center",true);
  }
  function attachBusterDraw(){
    game.previewFlyingCompanionDraw=drawBusterOutside;
    game.previewFlyingCompanionDrawHub=drawBusterInBase;
  }
  attachBusterDraw();
  if(!droneWorkshopMode){
    const restore=game.restoring;game.restoring=true;
    try {gotoCell(cellAt(34,0),{x:MID_X,y:MID_Y});game.hub=false;game.menu=null;}
    finally {game.restoring=restore;}
  }
  import("/robos-adm/buster-ingame-art.mjs").then(mod=>{
    frame=mod.busterFrame;
    if(!droneWorkshopMode)announce("Buster pronto · 4 chama · V abre o inventário");

  }).catch(error=>{console.error(error);announce("O modelo do Buster não carregou.");});
}

const sciFiDroneSpecs=Object.freeze({damageMultiplier:3, cadenceMultiplier:1.15, burstGap:420, burst:3, ammoType:".50", roundsPerShot:2, stack:30, slots:3, maxFuel:600000, damageXpMultiplier:.6});
if (droneWorkshopMode||new URLSearchParams(location.search).has("drone-combate")) {
  const donor=WDEF.ak47, {ammoType,maxFuel,stack,slots,burstGap}=sciFiDroneSpecs, fuelType="combustível";
  const ammo=Array(slots).fill(stack);
  const droneScale=.7, spriteSize=78*droneScale;
  const weapon={...donor,dmg:donor.dmg*sciFiDroneSpecs.damageMultiplier,damageXpMultiplier:sciFiDroneSpecs.damageXpMultiplier,ammo:ammoType,previewShotVolume:.45};
  let fuel=maxFuel,art=null,drone=null,nextShot=0,flashUntil=0,burst=0,target=null,returning=false;
  const savedCombat=storedDronePreview.robots?.[2];
  if(savedCombat){
    if(Number.isFinite(savedCombat.fuel))fuel=clamp(savedCombat.fuel,0,maxFuel);
    if(Array.isArray(savedCombat.ammo))for(let i=0;i<ammo.length;i++)ammo[i]=clamp(Math.floor(savedCombat.ammo[i]||0),0,stack);
  }
  dronePreviewState[2]=()=>({fuel,ammo});
  dronePreviewStatus[2]=()=>{
    const percentage=Math.floor(100*fuel/maxFuel), rounds=ammoTotal();
    const warning=!fuel?"Sem combustível":rounds<2?"Sem munição":percentage<=15?"Combustível baixo":rounds<=12?"Munição baixa":"";
    return {detail:"Combustível "+percentage+"% · "+rounds+" munições .50",warning};
  };
  const dialog=document.createElement("dialog");
  dialog.style.cssText="width:min(480px,93vw);padding:16px;background:#171f18;color:#ffda84;border:1px solid #a18752;border-radius:9px";
  dialog.innerHTML='<h2 style="margin:0 0 10px">Drone de combate</h2><div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px" data-slots></div><div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:12px"><div><div data-ammo></div><button type="button" data-load>Abastecer .50</button></div><div><div data-fuel></div><button type="button" data-refuel>Reabastecer</button></div></div>';
  document.body.append(dialog);
  const ammoStock=dialog.querySelector("[data-ammo]"),fuelStock=dialog.querySelector("[data-fuel]");
  const refill=dialog.querySelector("[data-refuel]"),reload=dialog.querySelector("[data-load]");
  const cells=Array.from({length:4},()=>{
    const cell=document.createElement("div");
    cell.style.cssText="display:grid;place-content:center;text-align:center;aspect-ratio:1;border:1px solid #756b4d;border-radius:5px;background:#222b20";
    dialog.querySelector("[data-slots]").append(cell);
    return cell;
  });
  cells[3].textContent="Implante · vazio";
  function ammoTotal(){return ammo.reduce((sum,amount)=>sum+amount,0);}
  function canOpen(){return art&&!game.over&&(game.hub||(!game.inside&&drone&&Math.hypot(player.x-drone.x,player.y-drone.y)<105));}
  function refresh(){
    ammo.forEach((amount,i)=>{cells[i].textContent=".50 · "+amount+"/"+stack;});
    cells[3].replaceChildren();
    const module=robotImplantDef(2);
    if(module){
      const icon=new Image(42,42);
      icon.src=module.art;icon.alt=module.name;
      cells[3].append(icon);
    }else cells[3].textContent="Implante · vazio";
    ammoStock.textContent="Mochila .50 · "+(player.reserve[ammoType]||0);
    fuelStock.textContent="⛽ ×"+(player.reserve[fuelType]||0)+" · Tanque "+Math.floor(100*fuel/maxFuel)+"%";
    reload.disabled=ammoTotal()===stack*ammo.length||!(player.reserve[ammoType]>0);
    refill.disabled=fuel>=maxFuel||!(player.reserve[fuelType]>0);
  }
  reload.addEventListener("click",()=>{
    if(!canOpen())return;
    for(let i=0;i<ammo.length;i++){
      const load=Math.min(stack-ammo[i],player.reserve[ammoType]||0);
      ammo[i]+=load;player.reserve[ammoType]-=load;
    }
    saveDronePreview();
    refresh();
  });
  refill.addEventListener("click",()=>{
    if(!canOpen()||fuel>=maxFuel||!(player.reserve[fuelType]>0))return;
    player.reserve[fuelType]--;
    fuel=Math.min(maxFuel,fuel+maxFuel/10);
    saveDronePreview();
    refresh();
  });
  window.addEventListener("keydown",event=>{
    if(event.code!=="KeyV"||event.repeat||!isWorkshopDroneActive(2)||game.menu)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(dialog.open)dialog.close();
    else if(canOpen()){refresh();dialog.showModal();}
    else toast("Aguarde o drone voltar para abrir o inventário.");
  },true);
  function place(x,y){
    drone={world,x,y,angle:player.angle};
    nextShot=0;flashUntil=0;burst=0;target=null;returning=false;
  }
  const oldRespawn=respawnPlayer,oldLeave=leaveHouseNow,oldUpdate=update;
  respawnPlayer=function(...args){
    const result=oldRespawn(...args);
    if(!game.hub){
      gotoCell(opCell(0),area=>doorFront(area.outposts[0]));
      enterHouse(world.outposts[0]);
    }
    if(game.hub&&game.exitPos)place(game.exitPos.x+46,game.exitPos.y);
    else place(player.x+46,player.y);
    attachDraw();
    return result;
  };
  leaveHouseNow=function(...args){
    const base=game.hub;
    const result=oldLeave(...args);
    if(base&&!game.inside)place(player.x+46,player.y);
    return result;
  };
  function moveTo(x,y,dt){
    const d=Math.hypot(x-drone.x,y-drone.y);
    if(d<1)return;
    const step=Math.min(1,dt*.2/d);
    drone.x+= (x-drone.x)*step;drone.y+=(y-drone.y)*step;
  }
  function barrels(angle){
    return [-11,11].map(side=>({
      x:drone.x+(Math.cos(angle)*20-Math.sin(angle)*side)*droneScale,
      y:drone.y+(Math.sin(angle)*20+Math.cos(angle)*side)*droneScale
    }));
  }
  function shoot(aim){
    const angle=drone.angle, muzzles=barrels(angle);
    if(muzzles.some(m=>!losClear(drone.x,drone.y,m.x,m.y)||!losClear(m.x,m.y,aim.x,aim.y)))return;
    for(const m of muzzles){
      const index=ammo.findIndex(amount=>amount>0);
      ammo[index]--;
      bullets.push({x:m.x,y:m.y,px:m.x,py:m.y,barrel:m,
        vx:Math.cos(angle)*18,vy:Math.sin(angle)*18,life:155,max:155,dmg:weapon.dmg*robotDamageMultiplier(2),hit:[],fx:weapon});
    }
    burst=(burst+1)%sciFiDroneSpecs.burst;
    nextShot=game.time+(burst?donor.delay:burstGap)/sciFiDroneSpecs.cadenceMultiplier;
    flashUntil=game.time+55;
    fmPlayNewShot(weapon);
  }
  update=function(dt){
    const result=oldUpdate(dt);
    wave.hidden=!adminDroneTrial||!isWorkshopDroneActive(2)||game.hub||!!game.inside;
    if(!art||!isWorkshopDroneActive(2)||game.inside||game.hub||game.over||game.trans||game.menu||game.paused||dialog.open)return result;
    if(!drone||drone.world!==world)place(player.x+46,player.y);
    fuel=Math.max(0,fuel-dt);
    const home={x:player.x+46,y:player.y-12};
    if(returning&&Math.hypot(drone.x-home.x,drone.y-home.y)<14)returning=false;
    if(target&&(!(target.hp>0)||target.dead||Math.hypot(target.x-player.x,target.y-player.y)>295||!fuel||ammoTotal()<2)){
      target=null;returning=true;
    }
    if(!target&&!returning&&fuel&&ammoTotal()>=2){
      let nearest=250;
      for(const z of Zs()){
        const distance=Math.hypot(z.x-player.x,z.y-player.y);
        if(z.hp>0&&!z.dead&&!z.friendly&&distance<nearest&&losClear(drone.x,drone.y,z.x,z.y)){
          target=z;nearest=distance;
        }
      }
    }
    if(!target){
      const dx=home.x-drone.x,dy=home.y-drone.y;
      if(Math.hypot(dx,dy)>3){
        const turn=Math.atan2(dy,dx)-drone.angle;
        drone.angle+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt/90);
      }
      moveTo(home.x,home.y,dt);
      return result;
    }
    const aim=zCenter(target);
    let dx=aim.x-drone.x,dy=aim.y-drone.y,distance=Math.hypot(dx,dy);
    const bearing=distance>1?Math.atan2(dy,dx):drone.angle;
    const goalX=aim.x-Math.cos(bearing)*83,goalY=aim.y-Math.sin(bearing)*83;
    if(losClear(drone.x,drone.y,goalX,goalY))moveTo(goalX,goalY,dt);
    dx=aim.x-drone.x;dy=aim.y-drone.y;distance=Math.hypot(dx,dy);
    const error=Math.atan2(Math.sin(Math.atan2(dy,dx)-drone.angle),Math.cos(Math.atan2(dy,dx)-drone.angle));
    drone.angle+=error*Math.min(1,dt/90);
    if(distance>=63&&distance<=115&&Math.abs(error)<.065&&game.time>=nextShot)shoot(aim);
    return result;
  };
  function attachDraw(){
    game.previewCombatDroneDraw=()=>{
      if(!art||!isWorkshopDroneActive(2)||!drone||drone.world!==world||game.inside||game.over)return;
      const bob=fuel?Math.sin(game.time*.007)*3:0;
      const active=game.time<flashUntil;
      const height=fuel?27+bob:10;
      ctx.drawImage(art(drone.angle,active),drone.x-spriteSize/2,drone.y-spriteSize/2-height,spriteSize,spriteSize);
      ctx.fillStyle="#211d15";ctx.fillRect(drone.x-25,drone.y-42-height,50,6);
      ctx.fillStyle="#ffcc6a";ctx.fillRect(drone.x-24,drone.y-41-height,48*fuel/maxFuel,4);
      if(!fuel||ammoTotal()<2)txt(!fuel?"Sem combustível":"Sem munição .50",drone.x,drone.y-48-height,11,"#ffe6ac","center",true);
    };
  }
  attachDraw();
  if(!droneWorkshopMode){
    const restore=game.restoring;game.restoring=true;
    try{gotoCell(cellAt(34,0),{x:MID_X,y:MID_Y});game.hub=false;game.menu=null;}
    finally{game.restoring=restore;}
  }

  const wave=document.createElement("button");
  wave.textContent="Invocar zumbis de teste";
  wave.style.cssText="position:fixed;right:15px;bottom:52px;z-index:20;padding:10px;background:#25291f;color:#ffdf9a;border:1px solid #b48b50;border-radius:6px";
  wave.disabled=true;
  wave.addEventListener("click",()=>{
    if(!adminDroneTrial||game.inside||game.over)return;
    let count=0;
    for(let i=0;i<24&&count<4;i++){
      const a=i*Math.PI/12,x=player.x+Math.cos(a)*155,y=player.y+Math.sin(a)*155;
      if(!walkable(x,y,18)||!losClear(player.x,player.y,x,y)||Zs().some(z=>z.hp>0&&Math.hypot(x-z.x,y-z.y)<30))continue;
      const z=makeZombie(x,y,pickZType(game.area),game.area);
      zombies.push(z);alertZombie(z);count++;
    }
    if(count)toast(count+" zumbis de teste próximos");
  });

  import("/robos-adm/sci-fi-drone-ingame-art.mjs").then(mod=>{
    art=mod.combatDroneFrame;wave.disabled=false;
    if(!droneWorkshopMode)toast("Drone de combate pronto · V abre o inventário");
  }).catch(error=>{console.error(error);toast("O modelo do drone não abriu.");});
}

if (droneWorkshopMode&&game.previewDroneEnabled) {
  const names=["Robô bípede","Buster","Drone de combate"];
  const roles=["Grind e suporte terrestre","Saque mais eficiente","Suporte aéreo contra zumbis"];
  const portraits=[];
  let selected=adminDroneTrial&&!droneCraftDemo?0:2;
  const format=(value,digits=0)=>value.toLocaleString("pt-BR",{maximumFractionDigits:digits});
  const shopProducts=[
    {id:0,price:8500,description:"Companheiro terrestre para grind e suporte. Usa células de energia."},
    {id:1,price:8700,description:"Companheiro de saque com dez espaços. Usa combustível."}
  ];
  const scrapPartsId="pecas_sucata";
  MATS[scrapPartsId]={name:"Peças de sucata",price:0};
  const combatRecipe={blueprint_drone_combate:4,nucleo:120,sucata:450,peca_ignicao:10,pecas:100};
  const combatCraftPrice=10000000;
  function craftCombatDrone(){
    if(!game.hub||game.menu!=="craft"||game.ctab!==3||previewDroneOwned[2]||game.updateSaving||game.marketBusy)return;
    if(!hasMats(combatRecipe)){toast("Materiais insuficientes para fabricar o drone.");return;}
    if(game.money<combatCraftPrice){toast("Dinheiro insuficiente na mochila.");return;}
    for(const [id,qty] of Object.entries(combatRecipe))takeMat(id,qty);
    game.money-=combatCraftPrice;
    previewDroneOwned[2]=true;
    saveDronePreview();
    sfx.buy();
    checkpoint("fabricação do Drone de Combate");
    toast("Drone de Combate fabricado. Equipe no slot Robô do inventário.");
  }

  game.previewDroneWorkshopKey=key=>{
    if(key==="w"||key==="arrowup")selected=(selected+names.length-1)%names.length;
    if(key==="s"||key==="arrowdown")selected=(selected+1)%names.length;
    if(key==="enter"&&selected===0)game.previewDroneRepair();
    if(key==="enter"&&selected===2&&!previewDroneOwned[2])craftCombatDrone();
  };
  function portrait(index,x,y,size){
    const image=portraits[index]?.();
    if(image)ctx.drawImage(image,x,y,size,size);
  }
  const robotPicker=document.createElement("dialog");
  robotPicker.setAttribute("aria-label","Robôs do inventário");
  robotPicker.style.cssText="max-width:min(440px,92vw);padding:16px;color:#fff1d0;background:#1b1d14;border:1px solid #b89145;border-radius:10px";
  document.body.append(robotPicker);

  function robotMasteryLabel(index) {
    if (index !== 1) return "Sem trilha de maestria ativa";
    const tier = busterMastery();
    const next = busterMasteryTiers.find(entry => entry.items > busterDeliveries);
    const share = passDrone[1] ? Math.min(35,tier.share) : tier.share;
    return format(busterDeliveries) + " achados entregues · " + share + "% do bônus compartilhado"
      + (next ? " · Próxima meta: " + format(next.items) : " · Maestria máxima");
  }

  async function equipInventoryRobot(index) {
    if (!game.hub || game.menu !== "pack" || game.marketBusy || game.updateSaving ||
        (index !== -1 && !previewDroneOwned[index])) return;
    const previous = workshopEquippedDrone;
    workshopEquippedDrone = index;
    recalcImplants();
    saveDronePreview();
    const writing = checkpoint("equipar robô pelo inventário");
    game.marketBusy = true;
    try {
      if (!await writing) {
        workshopEquippedDrone = previous;
        recalcImplants();
        saveDronePreview();
        toast("Não foi possível salvar a troca de robô.");
      }
    } finally {
      game.marketBusy = false;
      if (robotPicker.open) showRobotPicker();
    }
  }

  function showRobotPicker() {
    robotPicker.replaceChildren();
    const add = (tag,text) => {
      const element = document.createElement(tag);
      element.textContent = text;
      robotPicker.append(element);
      return element;
    };
    add("h2","Robôs do inventário");
    const canChange = game.hub && !game.marketBusy && !game.updateSaving;
    if (!canChange) add("p","Entre numa base para trocar o robô.");
    for (const [index,name] of names.entries()) {
      if (!previewDroneOwned[index]) continue;
      const item = add("button",name + (index === workshopEquippedDrone ? " · Equipado" : ""));
      item.style.cssText = "display:block;width:100%;margin:8px 0;padding:8px;text-align:left";
      item.disabled = !canChange || index === workshopEquippedDrone;
      const img = portraits[index]?.();
      if (img) {
        const icon = document.createElement("canvas");
        icon.width = icon.height = 38;
        icon.style.cssText = "vertical-align:middle;margin-right:8px";
        icon.getContext("2d").drawImage(img,0,0,38,38);
        item.prepend(icon);
      }
      add("p",robotMasteryLabel(index));
      item.onclick = () => void equipInventoryRobot(index);
    }
    if (!previewDroneOwned.some(Boolean)) add("p","Você ainda não tem robôs.");
    if (canChange && workshopEquippedDrone !== -1)
      add("button","Desequipar").onclick = () => void equipInventoryRobot(-1);
    add("button","Fechar").onclick = () => robotPicker.close();
    if (!robotPicker.open) robotPicker.showModal();
  }

  game.drawRobotEquipmentSlot = (x,y) => {
    const index = workshopEquippedDrone;
    outfitSlot(x,y,58,58,"Robô",null);
    if (index >= 0) portrait(index,x+4,y+4,50);
    game.robotEquipmentTooltip = () => {
      if (index >= 0 && mouse.x>=x && mouse.x<=x+58 && mouse.y>=y && mouse.y<=y+58)
        drawDetailedItemTooltip(names[index],[[robotMasteryLabel(index),"#ffda85"]]);
    };
    regClick(x,y,58,58,showRobotPicker);
  };
  {
    game.previewDroneShopRows=()=>shopProducts.map(product=>({...product,kind:"drone",title:names[product.id],
      currency:"credits",owned:previewDroneOwned[product.id],equipped:workshopEquippedDrone===product.id}));
    game.previewDroneShopArt=(id,x,y,size)=>portrait(id,x-size/2,y-size/2,size);
    game.previewBuyDrone=async id=>{
      const product=shopProducts.find(item=>item.id===id);
      if(game.menu!=="creditshop"||game.shop||!atBase()||!product||previewDroneOwned[id]||game.marketBusy||game.updateSaving)return;
      if(save.credits<product.price){toast("Créditos insuficientes.");return;}
      save.credits-=product.price;
      previewDroneOwned[id]=true;
      saveDronePreview();
      const confirmed = checkpoint("compra de robô");
      game.marketBusy = true;
      try {
        if (!await confirmed) {
          previewDroneOwned[id]=false;
          save.credits+=product.price;
          saveDronePreview();
          return;
        }
      } finally {
        game.marketBusy = false;
      }
      sfx.buy();
      toast(names[id]+" adquirido. Equipe na Oficina.");
    };

  }
  const busterHelp = document.createElement("dialog");
  busterHelp.setAttribute("aria-labelledby", "buster-help-title");
  busterHelp.style.cssText = "max-width:min(520px,90vw);max-height:85vh;overflow:auto;padding:24px;border:1px solid #b58a52;border-radius:10px;background:#1b2119;color:#f6e6cb;font:15px/1.5 system-ui";
  busterHelp.innerHTML = `
    <h2 id="buster-help-title">Buster</h2>
    <p>Drone de saque sem armamento. Vasculha pontos externos por conta própria e carrega até 10 itens.</p>
    <ul>
      <li>Use <kbd>4</kbd> para mandar buscar ou chamar de volta. Use <kbd>V</kbd> para abrir o inventário quando ele estiver perto.</li>
      <li>O tanque cheio dura até 10 minutos de busca. Cada unidade de combustível repõe 10%.</li>
      <li>Sem implante, cada tentativa leva pelo menos 50 segundos, contando o voo até o local. Uma tentativa pode terminar sem item.</li>
    </ul>
    <h3>Maestria</h3>
    <p data-buster-mastery></p>
    <ul>
      <li>250 achados entregues · tentativa em 45 s · compartilha 25% do bônus do implante.</li>
      <li>750 achados entregues · tentativa em 40 s · o jogador recebe <strong>50% do bônus do implante equipado no Buster</strong>.</li>
      <li>1.500 achados entregues · tentativa em 35 s · compartilha 70% do bônus.</li>
    </ul>
    <p>A busca mais rápida vale para o Buster. O jogador recebe a fração do implante atual enquanto o Buster estiver equipado. Ao trocar o implante, o novo bônus substitui o anterior.</p>
    <form method="dialog"><button type="submit" autofocus>Fechar</button></form>`;
  busterHelp.addEventListener("keydown", event => event.stopPropagation());
  document.body.append(busterHelp);

  game.previewDroneWorkshopDraw=()=>{
    names.forEach((name,index)=>{
      const y=130+index*114;
      rowBox(40,y,293,103,index===selected);
      regClick(40,y,293,103,()=>{selected=index;});
      portrait(index,43,y+3,96);
      if(index===1) {
        ctx.fillStyle="#a72b30";
        rr(294,y+10,26,26,13);ctx.fill();
        txt("?",307,y+29,17,"#fff0e8","center",true);
        regClick(294,y+10,26,26,()=>{
          if (busterHelp.open) return;
          const tier = busterMastery();
          const next = busterMasteryTiers.find(entry => entry.items > busterDeliveries);
          busterHelp.querySelector("[data-buster-mastery]").textContent =
            format(busterDeliveries) + " achados entregues · " + tier.share + "% do bônus do implante" +
            (next ? " · Próximo marco em " + format(next.items) + " achados." : " · Maestria máxima.");
          busterHelp.showModal();
        });
      }
      const equipped=index===workshopEquippedDrone;
      txt(name,144,y+36,17,index===selected?"#ffd96a":"#e5e0c8","left",false,175);
      if(equipped)txt("Equipado",144,y+58,13,"#8fd796","left",false,175);
      txt(roles[index],144,y+(equipped?78:61),13,"#c2bc9f","left",false,175);
    });
    ctx.fillStyle="rgba(10,14,9,.58)";rr(355,130,561,382,9);ctx.fill();
    portrait(selected,370,140,144);
    txt(names[selected],523,165,25,"#ffd96a");
    txt(roles[selected],523,190,15,"#c2bc9f");
    if(!previewDroneOwned[selected]){
      if(selected===2){
        txt("Materiais",370,300,14,"#ffd96a");
        Object.entries(combatRecipe).forEach(([id,qty],index)=>{
          const y=314+index*24, have=matCount(id);
          txt(MATS[id].name,370,y,11,"#e5e0c8","left",false,143);
          txt(format(have)+"/"+format(qty),370,y+13,11,have>=qty?"#8fd796":"#f28a77");
        });
        txt("Custo · "+bankMoney(combatCraftPrice),370,445,11,game.money>=combatCraftPrice?"#8fd796":"#f28a77","left",false,143);
      }else txtWrap("Loja de Créditos · "+format(shopProducts[selected].price)+" cr",370,340,13,"#ffd96a",140,17,3);
    }
    let rows;
    if(selected===0){
      const {damage,projectiles,interval}=game.previewBipedWeapon();
      const {hp,maxHp,armor,repairScrap,battery,maxBattery,permanentSlots}=game.previewDroneStatus();
      const scrap=matCount("sucata");
      rows=[
        "Disparo automático · "+projectiles+" projéteis por rajada",
        "Munição infinita",
        "Dano base · "+format(damage,2)+" por projétil",
        "DPS teórico médio · "+format(damage*projectiles*1000/interval,1),
        "Intervalo médio · "+format(interval)+" ms",
        "Vida · "+Math.ceil(hp)+"/"+maxHp+"  ·  Armadura "+armor+"%",
        "Conserto · "+scrap+"/"+repairScrap+" sucatas",
        permanentSlots+"/20 slots permanentes e bolsa · Bateria "+Math.floor(100*battery/maxBattery)+"%",
        "Implante indicado · dano"
      ];
      btn(508,461,195,36,"Consertar (Enter)",game.previewDroneRepair,true,!previewDroneOwned[0]||hp>0||scrap<repairScrap);
    }else if(selected===1){
      rows=[
        "Drone de saque · sem armamento",
        "Munição · nenhuma",
        "Dano e DPS · não se aplicam",
        "10 slots de saque e 1 de implante",
        "Tanque · 10 min de busca",
        "Reabastecimento · 10% por unidade",
        "Implante indicado · busca mais rápida"
      ];
    }else{
      const spec=sciFiDroneSpecs, rifle=WDEF.ak47;
      const damage=rifle.dmg*spec.damageMultiplier*robotDamageMultiplier(2);
      const period=((spec.burst-1)*rifle.delay+spec.burstGap)/spec.cadenceMultiplier;
      rows=[
        "Rajada de "+spec.burst+" disparos · dois bocais",
        "Munição "+spec.ammoType+" · "+spec.roundsPerShot+" por disparo duplo",
        "Dano base · "+format(damage)+" por projétil · "+format(damage*spec.roundsPerShot)+" por disparo duplo",
        "DPS teórico · "+format(damage*spec.roundsPerShot*spec.burst*1000/period,1),
        "Intervalo · "+format(rifle.delay/spec.cadenceMultiplier)+" ms · pausa "+format(spec.burstGap/spec.cadenceMultiplier)+" ms",
        spec.slots+" slots de munição · "+(spec.slots*spec.stack)+" no total · 1 encaixe de implante",
        "Tanque · "+spec.maxFuel/60000+" min · XP por dano "+Math.round(spec.damageXpMultiplier*100)+"%",
        "Implante indicado · dano"
      ];
    }
    rows.forEach((line,index)=>txt(line,523,218+index*29,14,"#e5e0c8","left",false,380));
    const ownsSelected=previewDroneOwned[selected];
    const action=ownsSelected?(selected===workshopEquippedDrone?"Equipado":"Equipar robô"):selected===2?"Fabricar":"Comprar";
    btn(370,461,128,36,action,()=>{
      if(!ownsSelected){
        if(selected===2){craftCombatDrone();return;}
        openCreditShop();creditShopSelectSection("drones");game.creditCur=selected;
        return;
      }
      if(game.marketBusy||game.updateSaving)return;
      workshopEquippedDrone=selected;
      recalcImplants();
      saveDronePreview();
      checkpoint("equipar robô");
    },true,selected===workshopEquippedDrone||!ownsSelected&&selected===2&&(!hasMats(combatRecipe)||game.money<combatCraftPrice));
    btn(718,461,178,36,"Acessórios",()=>game.previewDroneEquipment(selected),true,!ownsSelected);
  };
  import("/robos-adm/drone-ingame.mjs").then(({droneArt})=>{
    portraits[0]=()=>{droneArt.portrait();return droneArt.image;};
  }).catch(console.error);
  import("/robos-adm/buster-ingame-art.mjs").then(({busterFrame})=>{
    portraits[1]=()=>busterFrame(Math.PI/2,performance.now(),true);
  }).catch(console.error);
  import("/robos-adm/sci-fi-drone-ingame-art.mjs").then(({combatDroneFrame})=>{
    portraits[2]=()=>combatDroneFrame(0,false,true);
  }).catch(console.error);

  const savedRoger=storedDronePreview.roger;
  if(savedRoger){
    if(Array.isArray(savedRoger.pack))player.pack=savedRoger.pack;
    for(const key of ["Célula de Energia","combustível",".50"]){
      if(Number.isFinite(savedRoger.reserve?.[key]))player.reserve[key]=Math.max(0,Math.floor(savedRoger.reserve[key]));
    }
    if(Array.isArray(savedRoger.ownedBags)){
      for(const bag of fmBackpacks){
        if(savedRoger.ownedBags.includes(bag.id))save.clothesOwned[bag.id]=true;
        else delete save.clothesOwned[bag.id];
      }
    }
  }
  if(droneCraftDemo&&!savedRoger){
    game.money=combatCraftPrice;
    for(const [id,qty] of Object.entries(combatRecipe))addMat(id,Math.max(0,qty-matCount(id)));
  }
  let previousWarning="";
  function notifyCompanionWarning(){
    const status=dronePreviewStatus[workshopEquippedDrone]?.();
    if(!status||game.hub||game.menu||game.over||document.querySelector("dialog[open]"))return;
    const warning=status.warning?names[workshopEquippedDrone]+" · "+status.warning:"";
    if(warning&&warning!==previousWarning)toast(warning);
    previousWarning=warning;
  }
  notifyCompanionWarning();
  setInterval(notifyCompanionWarning,300);
  recalcImplants();
  setInterval(saveDronePreview,5000);
  window.addEventListener("pagehide",saveDronePreview);
}

}

