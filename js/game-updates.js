(() => {
  const panel = document.getElementById("game-updates");
  const list = document.getElementById("game-updates-list");
  const canvas = document.getElementById("game");
  const game = canvas?.closest("main");
  if (!panel || !list || !game) return;

  let hasUpdates = false, gameShift = 0;
  function positionPanel() {
    let box = canvas.getBoundingClientRect();
    panel.hidden = !hasUpdates || game.hidden || !box.width;
    if (panel.hidden) return;

    const { clientWidth, clientHeight } = document.documentElement;
    const naturalLeft = box.left + gameShift;
    const desiredShift = clientWidth >= 1100 ? Math.min(72, clientWidth * .035, Math.max(0, naturalLeft - 14)) : 0;
    if (desiredShift !== gameShift) {
      gameShift = desiredShift;
      game.toggleAttribute("data-updates-shift", gameShift > 0);
      game.style.setProperty("--game-updates-shift", gameShift + "px");
      box = canvas.getBoundingClientRect();
    }
    const top = Math.max(12, box.top);
    const gap = clientWidth - box.right;
    const side = gap >= 240 && clientHeight - top >= 170;
    panel.toggleAttribute("data-compact", !side);
    panel.style.setProperty("--updates-left", side ? box.right + 12 + "px" : "auto");
    panel.style.setProperty("--updates-right", side ? "auto" : "10px");
    panel.style.setProperty("--updates-top", (side ? top : Math.max(12, Math.min(top + 70, clientHeight - 180))) + "px");
    panel.style.setProperty("--updates-width", (side ? Math.min(310, gap - 24) : Math.min(230, Math.max(145, clientWidth * .29), clientWidth - 20)) + "px");
    const maxHeight = side ? clientHeight - top - 66 : clientHeight * .32;
    panel.style.setProperty("--updates-max-height", Math.max(75, maxHeight) + "px");
  }

  new ResizeObserver(positionPanel).observe(canvas);
  new MutationObserver(positionPanel).observe(game, {attributes:true, attributeFilter:["hidden","style","class"]});
  window.addEventListener("resize", positionPanel);
  fetch(new URL("dados/atualizacoes-jogo.json", document.baseURI))
    .then(response => {
      if (!response.ok) throw new Error("Atualizações indisponíveis");
      return response.json();
    })
    .then(entries => {
      if (!entries.length) return;
      const dateFormat = new Intl.DateTimeFormat("pt-BR", {dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"});
      for (const entry of entries.slice().sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt))) {
        const card = document.createElement("article");
        const time = document.createElement("time");
        time.dateTime = entry.publishedAt;
        time.textContent = dateFormat.format(new Date(entry.publishedAt));
        const title = document.createElement("h3");
        title.textContent = entry.title;
        const body = document.createElement("p");
        body.textContent = entry.text;
        card.append(time, title, body);
        list.append(card);
      }
      hasUpdates = true;
      positionPanel();
    })
    .catch(error => console.warn("Atualizações do jogo:", error.message));
})();

