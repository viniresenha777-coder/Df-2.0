"use strict";

(() => {
  const PRICE = 3500;
  const WINDOW_MS = 2 * 60 * 60 * 1000;
  const STREET_LIMIT = 4;
  const names = ["Equipamento principal", "Página extra"];

  function normalize(raw) {
    const key = value => typeof value === "string" && /^[a-f0-9-]{36}$/.test(value);
    const unlocked = raw?.unlocked === true;
    const pages = names.map((name, index) => {
      const page = raw?.pages?.[index];
      if ((index === 1 && !unlocked) || !Array.isArray(page?.slots) || page.slots.length !== 3 ||
          !page.slots.every(key) || new Set(page.slots).size !== 3) return null;
      return {
        name: (typeof page.name === "string" && page.name.trim().slice(0,24)) || name,
        slots: [...page.slots],
      };
    });
    const active = Number.isInteger(raw?.active) && pages[raw.active] ? raw.active : null;
    const swaps = Array.isArray(raw?.swaps) ? raw.swaps.filter(Number.isSafeInteger).sort((a,b)=>a-b).slice(-STREET_LIMIT) : [];
    return { unlocked, pages, active, swaps };
  }

  function planSwap(selected, slots, pack, vault, packFree, vaultMax) {
    const owned = [...slots,...pack,...vault].filter(item=>item?.kind==="weapon");
    const targets = selected.map(key=>{
      const matches = owned.filter(item=>item.loadoutKey===key);
      return matches.length===1 ? matches[0] : null;
    });
    if (targets.some(item=>!item) || new Set(targets).size!==3) return null;
    const nextPack = pack.filter(item=>!targets.includes(item));
    const nextVault = vault.filter(item=>!targets.includes(item));
    for (const [index,item] of slots.entries()) {
      if (!item || targets.includes(item)) continue;
      if (vault.includes(targets[index]) && nextVault.length<vaultMax) nextVault.push(item);
      else if (nextPack.length-pack.length<packFree) nextPack.push(item);
      else if (nextVault.length<vaultMax && nextVault.length<vault.length) nextVault.push(item);
      else return null;
    }
    return {slots:targets,pack:nextPack,vault:nextVault};
  }

  window.fmEquipmentPages = { normalize, install };
  function install(api) {
    const {save,canvas}=api;
    const open=document.createElement("button");
    open.type="button";
    open.textContent="Páginas de equipamentos";
    open.style.cssText="position:fixed;z-index:100;box-sizing:border-box;padding:0 4px;border:1px solid #e0b342;border-radius:5px;background:linear-gradient(#785f2f,#493914);color:#fff1c5;font-weight:700;white-space:nowrap;cursor:pointer";
    const dialog=document.createElement("dialog");
    dialog.style.cssText="background:#1b1b16;color:#f2e9cd;border:1px solid #947942;border-radius:10px;width:min(450px,88vw);padding:20px;font:15px system-ui";
    dialog.innerHTML='<h2 style="margin:0 0 12px">Páginas de equipamentos</h2><aside id="equipment-guide" hidden style="padding:8px;margin:0 0 10px;background:#3d3018;border:1px solid #d2aa49;border-radius:6px">Na base, salve três armas da mochila ou do baú em cada página. Na rua, troque entre páginas salvas até 4 vezes a cada 2 horas. A arma do slot 1 da página equipada recebe +8,44% de dano. <button type="button">Entendi</button></aside><div id="equipment-pages"></div><label id="equipment-name-row">Nome <input id="equipment-name" maxlength="24"></label><ol id="equipment-slots"></ol><p id="equipment-remaining"></p><p id="equipment-status" role="status"></p><button id="equipment-save">Salvar página</button> <button id="equipment-apply">Aplicar e salvar</button> <button id="equipment-close">Fechar</button>';
    document.body.append(open,dialog);
    const q=id=>dialog.querySelector("#equipment-"+id);
    const data=()=>save.equipmentPages ||= normalize();
    const candidates=()=>[...api.player.slots,...api.player.pack,...save.vault].filter(item=>item?.kind==="weapon");
    const recent=()=>data().swaps.filter(t=>t>api.now()-WINDOW_MS);
    let index=0, busy=false, wasPaused=false;

    function render() {
      const state=data(), base=api.atBase(), page=state.pages[index], available=candidates();
      q("pages").replaceChildren(...names.map((name,i)=>{
        const btn=document.createElement("button");
        btn.type="button";
        btn.textContent=i===1&&!state.unlocked?"Liberar página extra · 3.500 créditos":(state.pages[i]?.name||name)+(state.active===i?" · Equipada":"");
        btn.setAttribute("aria-pressed",String(index===i && (i===0 || state.unlocked)));
        btn.disabled=i===1&&!state.unlocked&&!base;
        btn.onclick=()=>{if(busy)return;if(i===1&&!state.unlocked){void purchase();return;}index=i;q("status").textContent="";render();};
        return btn;
      }));
      q("name-row").hidden=!base;
      q("name").value=page?.name||names[index];
      q("save").hidden=!base;
      q("apply").textContent=base?"Aplicar e salvar":"Equipar página";
      q("apply").disabled=!base&&!page;
      q("remaining").textContent="Trocas na rua: "+(STREET_LIMIT-recent().length)+" de 4 nas últimas 2 horas.";
      q("slots").replaceChildren(...[0,1,2].map(i=>{
        const li=document.createElement("li");
        const item=page ? available.find(w=>w.loadoutKey===page.slots[i]) : base ? api.player.slots[i] : null;
        if(base){
          const label=document.createElement("label");
          label.textContent="Arma "+(i+1)+" ";
          const select=document.createElement("select");
          select.add(new Option("Escolher arma",""));
          for(const [j,weapon] of available.entries()) select.add(new Option(api.name(weapon)+" · "+(api.player.slots.includes(weapon)?"Equipada":save.vault.includes(weapon)?"Baú da base":"Mochila"),String(j)));
          select.value=item&&available.includes(item)?String(available.indexOf(item)):"";
          select.equipmentWeapons=available;
          label.append(select);li.append(label);
        } else li.textContent=item?api.name(item):"Arma indisponível";
        if(i===0)li.append(" · +8,44% de dano");
        return li;
      }));
    }
    function readPage(){
      const weapons=[...q("slots").querySelectorAll("select")].map(select=>select.value===""?null:select.equipmentWeapons[Number(select.value)]);
      const name=q("name").value.trim();
      if (!name || weapons.length!==3 || new Set(weapons).size!==3 || weapons.some(w=>!w||!candidates().includes(w))) {
        q("status").textContent="Dê um nome à página e escolha três armas diferentes disponíveis.";return null;
      }
      return {name,slots:weapons.map(w=>w.loadoutKey ||= crypto.randomUUID())};
    }
    async function commit(message, success, rollback){
      busy=true;
      try {
        if(await api.checkpoint(message)){render();q("status").textContent=success;}
        else {rollback();render();q("status").textContent="O jogo não confirmou o salvamento. Tente novamente.";}
      } finally {busy=false;}
    }
    async function purchase(){
      if(!api.atBase()||!api.authenticated())return;
      if(save.credits<PRICE){q("status").textContent="Créditos insuficientes.";return;}
      if(!window.confirm("Liberar a página extra por 3.500 créditos?"))return;
      const state=data(), oldCredits=save.credits, oldIndex=index;
      if(state.unlocked)return;
      state.unlocked=true;save.credits-=PRICE;index=1;
      await commit("página extra de equipamentos","Página extra liberada.",()=>{state.unlocked=false;save.credits=oldCredits;index=oldIndex;});
    }
    q("save").onclick=async()=>{
      if(busy||!api.atBase()||!api.authenticated())return;
      const page=readPage();if(!page)return;
      const state=data(), before=state.pages[index];
      state.pages[index]=page;
      await commit("salvou página de equipamentos","Página salva.",()=>{state.pages[index]=before;});
    };
    q("apply").onclick=async()=>{
      if(busy||!api.authenticated())return;
      const base=api.atBase(),state=data();
      if(!base&&api.game.inside){q("status").textContent="Use na base ou na rua.";return;}
      const chosen=base?readPage():state.pages[index];
      if(!chosen)return;
      const pending=planSwap(chosen.slots,api.player.slots,api.player.pack,save.vault,api.packFree(),api.vaultMax());
      if(!pending){q("status").textContent="Confira as armas salvas e libere espaço na mochila ou no baú.";return;}
      const changed=state.active!==index||pending.slots.some((w,i)=>w!==api.player.slots[i]);
      const swaps=recent();
      if(!base&&!changed)return;
      if(!base&&swaps.length>=STREET_LIMIT){q("status").textContent="Limite de 4 trocas atingido. Aguarde para trocar de novo.";return;}
      const previous={slots:api.player.slots,pack:api.player.pack,vault:save.vault,cur:api.player.cur,page:state.pages[index],active:state.active,swaps:state.swaps};
      api.player.slots=pending.slots;api.player.pack=pending.pack;save.vault=pending.vault;
      state.pages[index]=chosen;state.active=index;
      if(!base)state.swaps=[...swaps,api.now()];
      api.selectFirst();
      await commit("equipou página de equipamentos","Página equipada e salva.",()=>{
        api.player.slots=previous.slots;api.player.pack=previous.pack;save.vault=previous.vault;api.player.cur=previous.cur;
        state.pages[index]=previous.page;state.active=previous.active;state.swaps=previous.swaps;
      });
    };
    q("close").onclick=()=>{if(!busy)dialog.close();};
    q("guide").querySelector("button").onclick=()=>{q("guide").hidden=true;};
    dialog.addEventListener("cancel",event=>{if(busy)event.preventDefault();});
    dialog.addEventListener("close",()=>{api.game.paused=wasPaused;});
    for(const type of ["keydown","keyup"])dialog.addEventListener(type,event=>event.stopPropagation());
    open.onclick=()=>{
      if(!api.authenticated()||api.game?.menu!=="pack")return;
      index=data().active??0;q("status").textContent="";render();
      const key="fm.equipment-pages-guide."+api.userId();
      try{q("guide").hidden=!!localStorage.getItem(key);localStorage.setItem(key,"1");}catch{q("guide").hidden=false;}
      wasPaused=api.game.paused;api.game.paused=true;dialog.showModal();
    };
    open.hidden=true;
    return {
      layout(){
        open.hidden=api.game?.menu!=="pack"||!api.authenticated();
        if(open.hidden)return;
        const rect=canvas.getBoundingClientRect();
        const x=rect.width/960,y=rect.height/600;
        Object.assign(open.style,{left:(rect.left+735*x)+"px",top:(rect.top+449*y)+"px",width:155*x+"px",height:21*y+"px",fontSize:11*y+"px"});
      },
      damageMultiplier(def){
        const state=save.equipmentPages,current=api.player?.slots[api.player.cur];
        if(!state||state.active==null||api.player.cur!==0||!current||current.id!==def.id)return 1;
        return current.loadoutKey===state.pages[state.active]?.slots[0]?1.0844:1;
      },
    };
  }
})();
