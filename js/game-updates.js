(() => {
  const panel = document.getElementById("game-updates");
  const list = document.getElementById("game-updates-list");
  const canvas = document.getElementById("game");
  if (!panel || !list || !canvas) return;

  function positionPanel() {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const gap = document.documentElement.clientWidth - box.right;
    const top = Math.max(12, box.top);
    const side = gap >= 250 && window.innerHeight - top >= 220;
    if (side !== panel.hasAttribute("data-side")) {
      panel.toggleAttribute("data-side", side);
      panel.open = side;
    }
    if (!side) return;
    panel.style.setProperty("--updates-left", box.right + 12 + "px");
    panel.style.setProperty("--updates-top", top + "px");
    panel.style.setProperty("--updates-width", Math.min(310, gap - 24) + "px");
    panel.style.setProperty("--updates-max-height", Math.max(90, Math.min(box.height - 52, window.innerHeight - top - 62)) + "px");
  }

  const observer = new ResizeObserver(positionPanel);
  observer.observe(canvas);
  window.addEventListener("resize", positionPanel);
  window.addEventListener("scroll", positionPanel, { passive: true });

  fetch(new URL("../dados/atualizacoes-jogo.json", document.currentScript.src))
    .then(response => {
      if (!response.ok) throw new Error("Atualizações indisponíveis");
      return response.json();
    })
    .then(entries => {
      if (!entries.length) return;
      const dateFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });
      for (const entry of entries.slice().sort((a, b) => b.date.localeCompare(a.date))) {
        const card = document.createElement("article");
        const time = document.createElement("time");
        time.dateTime = entry.date;
        time.textContent = dateFormat.format(new Date(entry.date));
        const title = document.createElement("h2");
        title.textContent = entry.title;
        const body = document.createElement("p");
        body.textContent = entry.text;
        card.append(time, title, body);
        list.append(card);
      }
      panel.hidden = false;
      positionPanel();
    })
    .catch(error => console.warn("Atualizações do jogo:", error.message));
})();

