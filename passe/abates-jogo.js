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

  const link = panel.querySelector('a');
  link.addEventListener('click', () => {
    if (typeof fmCloud === "undefined" || !fmCloud.userId()) return;
    try {
      const aba = sessionStorage.getItem("fm-aba");
      if (!aba) return;
      const destino = new URL(link.href);
      destino.searchParams.set("partida", aba);
      link.href = destino.href;
    } catch { /* O passe ainda pode ser aberto diretamente. */ }
  });

  if (typeof BroadcastChannel === "function") {
    const canal = new BroadcastChannel("fm-passe-consulta");
    canal.addEventListener("message", async ({ data }) => {
      if (!data?.id || !data.aba || typeof fmCloud === "undefined" || !fmCloud.isActive()) return;
      const conta = fmCloud.userId();
      try {
        if (data.aba !== sessionStorage.getItem("fm-aba")) return;
        const db = fmCloud.socialClient();
        const [progresso, compras] = await Promise.all([
          db.rpc("fm_passe_abates_confirmados"), db.rpc("fm_passe_situacao_compra"),
        ]);
        if (fmCloud.userId() !== conta || progresso.error || !progresso.data) return;
        canal.postMessage({ resposta: data.id, conta, progresso: progresso.data, compras: compras.data });
      } catch { /* A consulta na outra aba informa que a partida não respondeu. */ }
    });
  }

  panel.addEventListener("toggle", () => {
    if (panel.open) void refresh();
    else request++;
  });
  window.addEventListener("focus", () => { void refresh(); });
})();
