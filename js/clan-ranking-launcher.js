(() => {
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
          windowDialog.replaceChildren(close,title,create,status);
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
          });
        };
        const listener=e=>{if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.type==="fm-clan-close")windowDialog.close();};
        window.addEventListener("message",listener);
        cleanup=()=>window.removeEventListener("message",listener);
        windowDialog.style.padding="0";
        frame.src="/cla-visao-geral.html?v=conta-real";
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