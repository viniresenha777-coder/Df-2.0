(() => {
  function openClanRanking() {
    const client = typeof fmCloud === "undefined" ? null : fmCloud.socialClient();
    if (!client) return false;
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Ranking de Clãs");
    dialog.style.cssText = "width:min(92vw,680px);background:#172019;color:#ffe9bd;border:1px solid #af8856;border-radius:10px;padding:20px";
    const title = document.createElement("h2");
    title.textContent = "Ranking de Clãs";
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
        nav.firstElementChild.click();
      } catch {
        status.textContent = "Não foi possível criar o clã. Tente novamente.";
      } finally {
        submit.disabled = false;
      }
    };
    dialog.append(title, nav, status, results, create, close);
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
  window.fmOpenClanRanking = openClanRanking;
})();