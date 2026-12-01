"use strict";

function openChampionshipWindow(admin = false) {
  if (!fmCloud.isActive() || (admin && !fmCloud.isAdmin()) || document.getElementById("adm-campeonato")) return;
  if (!document.querySelector('link[href="/campeonato/admin-jogo.css"]')) {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/campeonato/admin-jogo.css";
    document.head.append(css);
  }
  const dialog = document.createElement("dialog");
  const frame = document.createElement("iframe");
  const back = document.createElement("button");
  dialog.id = "adm-campeonato";
  frame.title = admin ? "Prêmios do Campeonato" : "Campeonato de Sobrevivência";
  dialog.setAttribute("aria-label", frame.title);
  frame.src = admin ? "/campeonato/premios.html?embutido=1&oficial=1" : "/campeonato.html?oficial=1";
  back.type = "button";
  back.textContent = admin ? "Voltar ao painel ADM" : "Voltar ao jogo";
  back.addEventListener("click", () => dialog.close());

  async function receber(evento) {
    if (evento.origin !== location.origin || evento.source !== frame.contentWindow) return;
    if (evento.data === "fm-fechar-premios") {
      dialog.close();
      return;
    }
    const { fmCampeonato: id, acao, parametros } = evento.data || {};
    if (typeof id !== "string" || !fmCloud.isActive() || (admin && !fmCloud.isAdmin())) return;
    const responder = (dados, erro) => evento.source.postMessage({ fmCampeonatoResposta: id, dados, erro }, location.origin);
    try {
      if (!admin && acao === "inspecionar" && typeof parametros?.jogador === "string") {
        responder(true);
        dialog.close();
        if (parametros.jogador === fmCloud.userId()) openSelfInspection();
        else void openPlayerInspection(parametros.jogador, String(parametros.nome || "Sobrevivente"));
        return;
      }
      const operacoes = admin ? {
        pendencias: ["fm_campeonato_pendencias", {}],
        autorizar: ["fm_campeonato_autorizar", { p_periodo: parametros?.chave }],
      } : {
        placar: ["fm_campeonato_placar", { p_tipo: parametros?.periodo, p_categoria: parametros?.categoria }],
      };
      if (!Object.hasOwn(operacoes, acao)) {
        responder(null, "Operação indisponível.");
        return;
      }
      const [rpc, args] = operacoes[acao];
      const { data, error } = await fmCloud.socialClient().rpc(rpc, args);
      responder(data, error?.message);
    } catch (_) {
      responder(null, "O servidor do Campeonato está indisponível.");
    }
  }

  window.addEventListener("message", receber);
  dialog.addEventListener("close", () => {
    window.removeEventListener("message", receber);
    dialog.remove();
  }, { once: true });
  dialog.append(back, frame);
  document.body.append(dialog);
  dialog.showModal();
}
