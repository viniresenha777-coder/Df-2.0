(() => {
  window.fmOpenClanMail = () => {
    const client = typeof fmCloud === "undefined" ? null : fmCloud.socialClient();
    if (!client) return false;
    const mail = document.createElement("dialog");
    mail.setAttribute("aria-label","Convites de Clã");
    mail.style.cssText="width:min(90vw,540px);color:#ffe7bb;background:#1b261b;border:1px solid #967347;border-radius:10px;padding:20px";
    const title=document.createElement("h2");title.textContent="Correio · Convites de Clã";
    const close=document.createElement("button");close.textContent="Fechar";close.onclick=()=>mail.close();
    const status=document.createElement("p");status.setAttribute("role","status");
    const list=document.createElement("div");
    mail.append(title,list,status,close);
    document.body.append(mail);
    mail.addEventListener("close",()=>mail.remove(),{once:true});
    mail.showModal();
    async function refresh(){
      status.textContent="Carregando convites…";
      try{
        const r=await client.rpc("fm_cla_listar_convites");
        if(r.error)throw new Error();
        list.replaceChildren();
        status.textContent=r.data.length?"":"Nenhum convite pendente.";
        for(const invite of r.data){
          const row=document.createElement("p");
          row.textContent=invite.nome+" convidou você para o clã. ";
          const buttons=[];
          for(const [label,accept] of [["Aceitar",true],["Recusar",false]]){
            const b=document.createElement("button");b.textContent=label;buttons.push(b);row.append(b);
            b.onclick=async()=>{
              buttons.forEach(button=>button.disabled=true);
              try{
                const reply=await client.rpc("fm_cla_responder_convite",{p_cla:invite.cla,p_aceitar:accept});
                if(reply.error||!reply.data){status.textContent="Não foi possível responder ao convite.";return;}
                if(accept){mail.close();if(dialog?.open)dialog.close();window.fmOpenClanRanking();return;}
                await refresh();
              }catch{status.textContent="Não foi possível responder ao convite.";}
              finally{buttons.forEach(button=>button.disabled=false);}
            };
          }
          list.append(row);
        }
      }catch{status.textContent="Não foi possível carregar os convites.";}
    }
    refresh();
    return true;
  };
  let dialog;
  window.fmOpenClanRanking = () => {
    const client = typeof fmCloud === "undefined" ? null : fmCloud.socialClient();
    if (!client) return false;
    if (dialog?.open) return true;
    dialog = document.createElement("dialog");
    const windowDialog = dialog;
    dialog.className = "fm-clan-screen";
    dialog.setAttribute("aria-label", "Clã");
    if (!document.getElementById("fm-clan-theme")) {
      const style = document.createElement("style");
      style.id = "fm-clan-theme";
      style.textContent = ".fm-clan-screen{box-sizing:border-box;width:min(96vw,1280px);height:min(92dvh,860px);max-width:none;max-height:none;padding:clamp(18px,4vw,52px);color:#ffecd0;border:2px solid #baa06a;border-radius:14px;background:#111b18 url(img/ui/clan-natal-fundo.png) center/cover no-repeat;font:16px system-ui;box-shadow:0 0 32px #000, inset 0 0 20px #17120c;overflow:auto}\n.fm-clan-screen::backdrop{background:#030505bc}.fm-clan-screen [data-clan-header]{display:flex;align-items:center;justify-content:space-between;gap:14px;border-bottom:1px solid #b29057;padding:4px 0 14px;margin-bottom:18px}.fm-clan-screen h2,.fm-clan-screen h3{font-family:Georgia,serif;color:#ffe6b4;margin:0}.fm-clan-screen h2{font-size:clamp(23px,4vw,42px)}.fm-clan-screen [data-clan-panels]{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:14px}.fm-clan-screen article{border:1px solid #94774d;border-top:3px solid #e1dbcc;border-radius:10px;background:#141c17ed;padding:clamp(12px,2vw,22px);min-width:0}.fm-clan-screen nav{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.fm-clan-screen button,.fm-clan-screen select,.fm-clan-screen input{font:inherit;color:#fff0d1;background:#263326;border:1px solid #9f845b;border-radius:6px;padding:8px 12px}.fm-clan-screen button{cursor:pointer;background:linear-gradient(#4d603c,#263925)}.fm-clan-screen button[aria-pressed=true],.fm-clan-screen button:hover{background:linear-gradient(#8a6734,#50391e);border-color:#efd28f}.fm-clan-screen input{min-width:0;max-width:100%}.fm-clan-screen ol{padding-left:1.65em;max-height:42vh;overflow:auto}.fm-clan-screen li{padding:8px 6px;border-bottom:1px solid #5b5336}.fm-clan-screen [role=status]{min-height:1.2em;color:#f4d598}.fm-clan-screen form{align-items:center}.fm-clan-screen [data-clan-created]{color:#ffda91}\n@media(max-width:680px){.fm-clan-screen [data-clan-panels]{grid-template-columns:1fr}.fm-clan-screen ol{max-height:28vh}}";
      document.head.append(style);
    }
    const close = document.createElement("button");
    close.textContent = "Fechar";
    close.onclick = () => windowDialog.close();
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    const create = document.createElement("form");
    create.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin:16px 0";
    const name = document.createElement("input");
    name.placeholder = "Nome definitivo do clã";
    name.setAttribute("aria-label", "Nome definitivo do clã");
    name.required = true;
    name.minLength = 1;
    name.maxLength = 32;
    const crest = document.createElement("select");
    crest.setAttribute("aria-label", "Brasão definitivo");
    ["Águia","Lobo","Corvo","Leão","Cervo","Dragão","Sol","Lua","Fortaleza","Carvalho"].forEach((label, index) => {
      const option = document.createElement("option");
      option.textContent = label;
      option.value = String(index + 1);
      crest.append(option);
    });
    const emblem = document.createElement("span");
    emblem.setAttribute("aria-hidden","true");
    emblem.style.cssText = "display:inline-block;width:44px;height:44px;background:url(img/ui/clan-crests.png) no-repeat;background-size:500% 200%";
    function paint() {
      const i = Number(crest.value) - 1;
      emblem.style.backgroundPosition = (i % 5) * 25 + "% " + Math.floor(i / 5) * 100 + "%";
    }
    crest.onchange = paint;
    paint();
    const submit = document.createElement("button");
    submit.textContent = "Criar clã";
    create.append(name, crest, emblem, submit);
    create.onsubmit = async event => {
      event.preventDefault();
      if (!name.value.trim()) return;
      submit.disabled = true;
      try {
        const result = await client.rpc("fm_cla_criar", { p_nome:name.value.trim(), p_brasao:Number(crest.value) });
        if (result.error) {
          status.textContent = result.error.message === "Você já participa de um clã." ? result.error.message : "Não foi possível criar o clã. Verifique se o nome está disponível.";
          return;
        }
        await loadClan();
      } catch {
        status.textContent = "Não foi possível criar o clã. Tente novamente.";
      } finally {
        submit.disabled = false;
      }
    };

    let cleanup = () => {};
    async function loadClan() {
      try {
        const response=await client.rpc("fm_cla_meu");
        if (!windowDialog.open) return;
        if(response.error) throw new Error();
        if(!response.data){
          const title=document.createElement("h2");
          title.textContent="Criar clã";
          const invites=document.createElement("button");
          invites.textContent="Ver convites no Correio";
          invites.onclick=()=>window.fmOpenClanMail();
          const menu=document.createElement("nav");
          const createTab=document.createElement("button");createTab.textContent="Criar clã";
          const applyTab=document.createElement("button");applyTab.textContent="Solicitar entrada";
          menu.append(createTab,applyTab,invites);
          const directory=document.createElement("section");directory.hidden=true;
          const toggle=show=>{
            create.hidden=show;directory.hidden=!show;
            createTab.setAttribute("aria-pressed",String(!show));applyTab.setAttribute("aria-pressed",String(show));
            title.textContent=show?"Encontrar um clã":"Criar clã";
            status.textContent="";
          };
          createTab.onclick=()=>toggle(false);
          applyTab.onclick=async()=>{
            toggle(true);directory.textContent="Carregando clãs…";
            try{
              const res=await client.rpc("fm_cla_diretorio");
              if(res.error||!Array.isArray(res.data))throw new Error();
              directory.replaceChildren();
              if(!res.data.length)directory.textContent="Nenhum clã cadastrado.";
              for(const team of res.data){
                const item=document.createElement("article");
                const name=document.createElement("h3");name.textContent=team.nome;
                const details=document.createElement("p");
                details.textContent="Líder: "+team.lider+" · "+(team.posicao?team.posicao+"º no ranking de XP · "+Number(team.pontos).toLocaleString("pt-BR")+" pontos":"Fora do ranking público");
                const send=document.createElement("button");send.textContent=team.solicitado?"Pedido enviado":"Solicitar entrada";send.disabled=team.solicitado;
                send.onclick=async()=>{
                  send.disabled=true;
                  try{
                    const reply=await client.rpc("fm_cla_solicitar_entrada",{p_cla:team.id});
                    if(reply.error||!reply.data)throw new Error();
                    send.textContent="Pedido enviado";status.textContent="Solicitação enviada aos responsáveis do clã.";
                  }catch{send.disabled=false;status.textContent="Não foi possível enviar a solicitação.";}
                };
                item.append(name,details,send);directory.append(item);
              }
            }catch{directory.textContent="Não foi possível carregar a lista de clãs.";}
          };
          toggle(false);
          windowDialog.replaceChildren(close,title,menu,create,directory,status);
          status.textContent="";
          return;
        }
        const frame=document.createElement("iframe");
        frame.title="Visão geral do Clã";
        frame.style.cssText="width:100%;height:100%;border:0;display:block";
        frame.onload=()=>{
          frame.contentWindow.renderClanOverview?.(response.data,async category=>{
            const r=category==="xp"?await client.rpc("fm_cla_ranking"):await client.rpc("fm_cla_ranking_categoria",{p_categoria:category});
            if(r.error)throw new Error();
            return r.data;
          },async name=>{
            const r=await client.rpc("fm_cla_convidar",{p_nome:name});
            if(r.error)throw new Error();
            return r.data;
          },async (action,args)=>{
            const routes={listar:"fm_cla_membros_e_cargos",salvar:"fm_cla_salvar_cargo",atribuir:"fm_cla_atribuir_cargo",expulsar:"fm_cla_expulsar"};
            const r=await client.rpc(routes[action],args);
            if(r.error)throw new Error(r.error.message);
            return r.data;
          },async (action,args)=>{
            if(action==="doar"){
              const receipt=await window.fmDonateClanWallet(args.value,args.id);
              window.fmRefreshClanBonuses?.();
              return receipt;
            }
            const r=action==="estado"?await client.rpc("fm_cla_estado_com_stats"):
              await client.rpc("fm_cla_melhorar_construcao",args);
            if(r.error)throw new Error(r.error.message);
            if(action==="estado"&&r.data)r.data.dinheiroMochila=window.fmClanWalletBalance?.()??0;
            if(action==="melhorar"&&r.data)window.fmRefreshClanBonuses?.();
            return r.data;
          },async (args,expected)=>{
            if(args)return window.fmMoveClanVault(args,expected);
            const r=await client.rpc("fm_cla_bau_estado");
            if(r.error)throw new Error(r.error.message);
            return r.data;
          },(item,origin)=>window.fmClanVaultItemName?.(item,origin)||String(item.id),async args=>{
            const r=args?await client.rpc("fm_cla_responder_solicitacao",args):await client.rpc("fm_cla_listar_solicitacoes");
            if(r.error)throw new Error(r.error.message);
            return r.data;
          },async cursor=>{
            const r=await client.rpc("fm_cla_bau_historico_pagina",{p_antes:cursor});
            if(r.error)throw new Error(r.error.message);
            return r.data;
          },window.fmClanVaultIcon);
        };
        const listener=e=>{if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.type==="fm-clan-close")windowDialog.close();};
        window.addEventListener("message",listener);
        cleanup=()=>window.removeEventListener("message",listener);
        windowDialog.style.padding="0";
        frame.src="/cla-visao-geral.html?v=stats-doacao";
        windowDialog.replaceChildren(frame);
      }catch{
        if(windowDialog.open)status.textContent="Não foi possível carregar o clã. Feche e tente novamente.";
      }
    }
    const saved=document.createElement("span"); saved.setAttribute("role","status");
    saved.style.cssText="position:absolute;bottom:10px;left:10px;z-index:2;padding:4px 8px;background:#141711;color:#bce49d";
    const sync=()=>{const message=document.getElementById("fm-save-status")?.textContent||"";if(saved.textContent!==message)saved.textContent=message;saved.hidden=!message;};
    const observer=new MutationObserver(()=>{if(!saved.isConnected)windowDialog.append(saved);sync();});
    windowDialog.append(close,status,saved);
    status.textContent="Carregando clã…";
    document.body.append(windowDialog);
    windowDialog.addEventListener("close",()=>{observer.disconnect();cleanup();windowDialog.remove();},{once:true});
    windowDialog.showModal();observer.observe(document.body,{subtree:true,childList:true,characterData:true});sync();
    loadClan();
    return true;
  };
})();
