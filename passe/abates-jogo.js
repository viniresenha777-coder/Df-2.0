"use strict";

(() => {
  const panel = document.getElementById("passe-progresso-jogo");
  const status = document.getElementById("passe-abates-confirmados");
  const format = new Intl.NumberFormat("pt-BR");
  let request = 0;

  async function refresh() {
    if (!panel.open || typeof fmCloud === "undefined" || !fmCloud.isActive()) return;
    const current = ++request;
    const account = fmCloud.userId();
    status.textContent = "Consultando os abates confirmados…";
    try {
      const { data, error } = await fmCloud.socialClient().rpc("fm_passe_abates_confirmados");
      if (current !== request || !panel.open || fmCloud.userId() !== account) return;
      if (error || !data) {
        status.textContent = "Não foi possível consultar os abates agora.";
      } else if (!data.ativa) {
        status.textContent = "A temporada ainda não está ativa.";
      } else {
        const goal = Number.isSafeInteger(data.meta) ? ` / ${format.format(data.meta)}` : "";
        status.textContent = `${format.format(data.abates)}${goal} abates confirmados no servidor.`;
      }
    } catch {
      if (current === request && panel.open && fmCloud.userId() === account)
        status.textContent = "Não foi possível consultar os abates agora.";
    }
  }

  panel.addEventListener("toggle", () => {
    if (panel.open) void refresh();
    else request++;
  });
  window.addEventListener("focus", () => { void refresh(); });
})();
