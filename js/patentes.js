"use strict";

const fmPatentes = (() => {
  const titles = [
    "Recruta da Resistência", "Sobrevivente das Ruínas", "Batedor da Fronteira", "Infiltrador",
    "Rebelde", "Guerrilheiro", "Sabotador", "Caçador das Ruínas",
    "Sentinela da Resistência", "Veterano da Guerrilha", "Sombra da Fronteira", "Lobo da Resistência",
    "Espectro das Ruínas", "Executor do Caos", "Punho da Rebelião", "Carrasco dos Mortos",
    "Arauto da Revolta", "Ícone da Resistência", "Lenda da Guerrilha", "Imortal da Fronteira",
  ];
  const cache = new Map();
  let hovered = "";

  function get(level) {
    if (typeof level !== "number" || !Number.isInteger(level) || level < 1 || level > 200) return null;
    const name = titles[Math.floor((level - 1) / 10)];
    return { name, level, label: `${name} · Nível ${level}`, src: `img/patentes/lv_${String(level).padStart(3, "0")}.png` };
  }
  function element(level) {
    const rank = get(level);
    if (!rank) return null;
    const image = document.createElement("img");
    image.className = "fm-patente";
    image.src = rank.src;
    image.alt = rank.label;
    image.title = rank.label;
    image.decoding = "async";
    return image;
  }
  function draw(level, x, y, size) {
    const rank = get(level);
    if (!rank) return false;
    let image = cache.get(level);
    if (!image) {
      image = new Image();
      image.src = rank.src;
      cache.set(level, image);
    }
    if (image.complete && image.naturalWidth) ctx.drawImage(image, x, y, size, size);
    if (mouse.x >= x && mouse.x < x + size && mouse.y >= y && mouse.y < y + size) hovered = rank.label;
    return true;
  }
  function tooltip() {
    if (hovered) drawItemTooltip(hovered);
  }
  return { get, element, draw, tooltip, resetHover: () => { hovered = ""; } };
})();
