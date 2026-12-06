(() => {
  function openClanRanking() {
    const client = typeof fmCloud === "undefined" ? null : fmCloud.socialClient();
    if (!client) return false;
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Ranking de Clãs");
    dialog.className = "fm-clan-screen";
    if (!document.getElementById("fm-clan-theme")) {
      const style = document.createElement("style");
      style.id = "fm-clan-theme";
      style.textContent = ".fm-clan-screen{box-sizing:border-box;width:min(96vw,1280px);height:min(92dvh,860px);max-width:none;max-height:none;padding:clamp(18px,4vw,52px);color:#ffecd0;border:2px solid #baa06a;border-radius:14px;background:#111b18 url(img/ui/clan-natal-fundo.png) center/cover no-repeat;font:16px system-ui;box-shadow:0 0 32px #000, inset 0 0 20px #17120c;overflow:auto}\n.fm-clan-screen::backdrop{background:#030505bc}.fm-clan-screen [data-clan-header]{display:flex;align-items:center;justify-content:space-between;gap:14px;border-bottom:1px solid #b29057;padding:4px 0 14px;margin-bottom:18px}.fm-clan-screen h2,.fm-clan-screen h3{font-family:Georgia,serif;color:#ffe6b4;margin:0}.fm-clan-screen h2{font-size:clamp(23px,4vw,42px)}.fm-clan-screen [data-clan-panels]{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:14px}.fm-clan-screen article{border:1px solid #94774d;border-top:3px solid #e1dbcc;border-radius:10px;background:#141c17ed;padding:clamp(12px,2vw,22px);min-width:0}.fm-clan-screen nav{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.fm-clan-screen button,.fm-clan-screen select,.fm-clan-screen input{font:inherit;color:#fff0d1;background:#263326;border:1px solid #9f845b;border-radius:6px;padding:8px 12px}.fm-clan-screen button{cursor:pointer;background:linear-gradient(#4d603c,#263925)}.fm-clan-screen button[aria-pressed=true],.fm-clan-screen button:hover{background:linear-gradient(#8a6734,#50391e);border-color:#efd28f}.fm-clan-screen input{min-width:0;max-width:100%}.fm-clan-screen ol{padding-left:1.65em;max-height:42vh;overflow:auto}.fm-clan-screen li{padding:8px 6px;border-bottom:1px solid #5b5336}.fm-clan-screen [role=status]{min-height:1.2em;color:#f4d598}.fm-clan-screen form{align-items:center}.fm-clan-screen [data-clan-created]{color:#ffda91}\n@media(max-width:680px){.fm-clan-screen [data-clan-panels]{grid-template-columns:1fr}.fm-clan-screen ol{max-height:28vh}}";
      document.head.append(style);
    }
    const title = document.createElement("h2");
    title.textContent = "❄ Clãs do Fronteira Morta";
    const nav = document.createElement("nav");
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    const results = document.createElement("ol");
    const close = document.createElement("button");
    close.textContent = "Fechar";
    close.onclick = () => dialog.close();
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
        create.remove();
        const confirmation = document.createElement("p");
        confirmation.dataset.clanCreated = "";
        confirmation.textContent = "Clã criado: " + name.value.trim();
        identity.append(confirmation);
        nav.firstElementChild.click();
      } catch {
        status.textContent = "Não foi possível criar o clã. Tente novamente.";
      } finally {
        submit.disabled = false;
      }
    };
    const header = document.createElement("header");
    header.dataset.clanHeader = "";
    header.append(title, close);
    const panels = document.createElement("div");
    panels.dataset.clanPanels = "";
    const rank = document.createElement("article");
    const rankTitle = document.createElement("h3");
    rankTitle.textContent = "Ranking de Clãs";
    rank.append(rankTitle, nav, status, results);
    const identity = document.createElement("article");
    const identityTitle = document.createElement("h3");
    identityTitle.textContent = "Criar clã";
    const instructions = document.createElement("p");
    instructions.textContent = "Escolha o nome e o brasão definitivos.";
    identity.append(identityTitle, instructions, create);
    panels.append(rank, identity);
    dialog.append(header, panels);
    document.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    let request = 0;
    async function select(category, selected) {
      const id = ++request;
      for (const button of nav.children) button.setAttribute("aria-pressed", String(button === selected));
      results.replaceChildren();
      status.textContent = "Carregando ranking…";
      try {
        const response = category === "xp" ? await client.rpc("fm_cla_ranking")
          : await client.rpc("fm_cla_ranking_categoria", { p_categoria: category });
        if (id !== request || !dialog.open) return;
        if (response.error || !Array.isArray(response.data)) throw new Error();
        status.textContent = response.data.length ? "" : "Nenhum clã neste ranking.";
        for (const row of response.data) {
          const item = document.createElement("li");
          item.textContent = row.nome + " · " + Number(row.pontos).toLocaleString("pt-BR");
          results.append(item);
        }
      } catch {
        if (id === request && dialog.open) status.textContent = "Ranking indisponível. Selecione a categoria para tentar novamente.";
      }
    }
    const categories = [["xp", "XP"], ["loot", "Loot"], ["zumbis", "Abates de zumbis"]];
    for (const [category, label] of categories) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.onclick = () => select(category, button);
      nav.append(button);
    }
    dialog.showModal();
    nav.firstElementChild.click();
    return true;
  }
  let overview;
  function openClanOverview() {
    if (overview?.open) return true;
    overview = document.createElement("dialog");
    overview.setAttribute("aria-label", "Visão geral do Clã");
    overview.style.cssText = "box-sizing:border-box;width:min(98vw,1440px);height:94dvh;max-height:none;max-width:none;padding:0;border:1px solid #b79859;border-radius:12px;background:#151f18;overflow:hidden";
    const frame = document.createElement("iframe");
    frame.title = "Clã · Visão geral natalina";
    frame.src = "/cla-visao-geral.html?v=historico-com-rolagem";
    frame.style.cssText = "display:block;width:100%;height:100%;border:0";
    const saveStatus = document.createElement("div");
    saveStatus.setAttribute("role", "status");
    saveStatus.style.cssText = "position:absolute;bottom:10px;left:10px;z-index:1;padding:5px 9px;border:1px solid currentColor;border-radius:4px;background:#10130f;color:#ffe9bd;font:12px sans-serif;pointer-events:none";
    const syncSaveStatus = () => {
      const status = document.getElementById("fm-save-status");
      const message = status?.textContent || "";
      if (message !== saveStatus.textContent) saveStatus.textContent = message;
      saveStatus.hidden = !message;
      if (status?.style.color) saveStatus.style.color = status.style.color;
    };
    const saveObserver = new MutationObserver(syncSaveStatus);
    overview.append(frame, saveStatus);
    document.body.append(overview);
    const dialog = overview;
    const receive = event => {
      if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
      if (event.data?.type === "fm-clan-close") dialog.close();
      if (event.data?.type === "fm-clan-live") {
        if (!openClanRanking()) frame.contentWindow.document.querySelector("#status").textContent = "Entre no jogo para abrir o ranking.";
      }
    };
    window.addEventListener("message", receive);
    dialog.addEventListener("close", () => {
      window.removeEventListener("message", receive);
      saveObserver.disconnect();
      dialog.remove();
    }, {once:true});
    dialog.showModal();
    saveObserver.observe(document.body, {childList:true,subtree:true,characterData:true});
    syncSaveStatus();
    return true;
  }
  window.fmOpenClanRanking = openClanOverview;
})();