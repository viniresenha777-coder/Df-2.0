"use strict";
// =====================================================================
//  Tela da base: ao entrar num posto seguro aparece a planta da base
//  (salas clicáveis) e, à esquerda, o personagem com as armas e a munição.
// =====================================================================
const HUB_ROOMS = [
  { kind: "shopc",  name: "Loja",           x: 300, y: 92,  w: 190, h: 120, furn: "shelves" },
  { kind: "bank",   name: "Banco",          x: 506, y: 92,  w: 150, h: 120, furn: "counter" },
  { kind: "travel", name: "Rádio · Viagem", x: 672, y: 92,  w: 160, h: 120, furn: "radio" },
  { kind: "board",  name: "Missões",        x: 300, y: 228, w: 150, h: 130, furn: "tables" },
  { kind: "craft",  name: "Oficina",        x: 466, y: 228, w: 210, h: 130, furn: "bench" },
  { kind: "clinic", name: "Clínica",        x: 692, y: 228, w: 140, h: 130, furn: "beds" },
  { kind: "stash",  name: "Baú da base",    x: 300, y: 374, w: 190, h: 110, furn: "crates" },
  { kind: "junk",   name: "Ferro Velho",    x: 506, y: 374, w: 166, h: 110, furn: "junk" },
  { kind: "exit",   name: "Sair para a rua", x: 688, y: 374, w: 144, h: 110, furn: "gate" }
];

function openStation(kind) {
  mouse.down = false; game.clicks = [];   // o clique seguinte só vale para o que for desenhado depois
  if (kind === "exit") { leaveHouse(); return; }
  if (kind === "shopc") { openShop(); return; }
  if (kind === "junk") { game.menu = "junk"; game.jcur = 0; game.jconfirm = null; return; }
  game.menu = kind === "board" ? "missions" : kind;
  game.atBase = true; game.tab = 0; game.cur = 0; game.input = null; game.vside = 0; game.vcur = 0; game.ccur = 0; game.cstat = 0;
  if (kind === "clinic") {
    game.implantDropdown = false;
    game.implantShowStats = false;
    game.implantNameDraft = null;
    game.implantPresetDelete = null;
    game.implantConfirm = null;
  }
}

function shadowTxt(s, x, y, size, color, align, bold, maxW) {
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.95)"; ctx.shadowBlur = 4; ctx.shadowOffsetX = 1; ctx.shadowOffsetY = 1;
  txt(s, x, y, size, color, align, bold, maxW); ctx.restore();
}
function hubBar(x, y, w, label, v, max, color) {
  txt(label, x, y, 11, "#c9c4ad", "left", true);
  txt(`${Math.round(v)} / ${Math.round(max)}`, x + w, y, 11, color, "right", true);
  ctx.fillStyle = "rgba(0,0,0,0.6)"; rr(x, y + 4, w, 6, 3); ctx.fill();
  ctx.fillStyle = color; rr(x, y + 4, Math.max(0, w * Math.min(1, v / max)), 6, 3); ctx.fill();
}

// personagem de frente (desenhado com as cores da roupa escolhida)
function drawHero(cx, cy, s) {
  const basePal = SKINS[save.skin] || SKINS[0];
  const pal = { ...basePal, jacket: (clothingGet("jacket") || {}).color || basePal.jacket,
    pants: (clothingGet("pants") || {}).color || basePal.pants };
  const bootColor = (clothingGet("boots") || {}).color || "#1e1a16";
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.fillStyle = "rgba(0,0,0,0.45)"; ellipse(0, 92, 46, 10);
  // pernas e botas
  ctx.fillStyle = pal.pants; rr(-20, 20, 17, 66, 5); ctx.fill(); rr(3, 20, 17, 66, 5); ctx.fill();
  ctx.fillStyle = bootColor; rr(-22, 80, 21, 12, 4); ctx.fill(); rr(1, 80, 21, 12, 4); ctx.fill();
  ctx.fillStyle = "#4a3a26"; ctx.fillRect(-22, 18, 44, 6);
  // braços
  ctx.fillStyle = pal.jacket; rr(-36, -38, 13, 58, 6); ctx.fill(); rr(23, -38, 13, 58, 6); ctx.fill();
  ctx.fillStyle = pal.skin === "#141414" || pal.mask || pal.helmet ? "#2a2a2a" : pal.skin;
  circle(-29.5, 24, 6); circle(29.5, 24, 6);
  // tronco
  ctx.fillStyle = pal.jacket; rr(-24, -42, 48, 66, 10); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(-1, -40, 2, 62);
  if (pal.accent) { ctx.strokeStyle = pal.accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-20, -36); ctx.lineTo(20, 18); ctx.stroke(); }
  if (vestVisible()) {
    ctx.fillStyle = vestDefinition(save.vest).color; rr(-20, -36, 40, 50, 7); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.25)"; for (let i = 0; i < 3; i++) ctx.fillRect(-14 + i * 10, -6, 8, 12);
  }
  ctx.fillStyle = "#5a4a32"; ctx.fillRect(-26, -40, 6, 30); // alça da mochila
  // pescoço e cabeça
  ctx.fillStyle = pal.mask || pal.helmet ? "#2a2a2a" : pal.skin === "#141414" ? "#1a1a1a" : pal.skin; ctx.fillRect(-6, -50, 12, 10);
  if (pal.hood || pal.helmet) {
    ctx.fillStyle = pal.hood || pal.helmet; circle(0, -66, 20);
    ctx.fillStyle = pal.helmet ? "#1a1a1a" : pal.skin; ellipse(0, -62, 12, 13);
    if (pal.helmet) { ctx.fillStyle = pal.accent || "#888"; ctx.fillRect(-12, -68, 24, 5); }
    else { ctx.fillStyle = "rgba(220,220,200,0.5)"; circle(-5, -64, 1.6); circle(5, -64, 1.6); }
  } else if (pal.mask) {
    ctx.fillStyle = pal.mask; circle(0, -66, 18);
    ctx.fillStyle = "#151515"; circle(-7, -69, 5); circle(7, -69, 5);
    ctx.fillStyle = "#5a5d60"; circle(0, -56, 6); ctx.fillStyle = "#2a2a2a"; circle(0, -56, 3);
  } else {
    ctx.fillStyle = pal.skin; ellipse(0, -66, 15, 18);
    ctx.fillStyle = pal.hair; ctx.beginPath(); ctx.ellipse(0, -74, 16, 11, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1a1410"; circle(-5, -66, 1.8); circle(5, -66, 1.8);
    ctx.strokeStyle = "rgba(60,30,20,0.6)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-4, -56); ctx.lineTo(4, -56); ctx.stroke();
    if (pal.cap) { ctx.fillStyle = pal.cap; ctx.beginPath(); ctx.ellipse(0, -76, 17, 10, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.fillRect(-17, -77, 34, 4); }
    if (pal.band) { ctx.fillStyle = pal.band; ctx.fillRect(-15, -76, 30, 5); }
    if (pal.glasses) { ctx.fillStyle = "#111"; rr(-12, -70, 10, 6, 2); ctx.fill(); rr(2, -70, 10, 6, 2); ctx.fill(); ctx.fillRect(-2, -68, 4, 2); }
  }
  ctx.restore();
  // arma em uso atravessada no corpo
  const d = curW();
  if (d && !d.fists) { ctx.save(); ctx.translate(cx + 4 * s, cy - 6 * s); ctx.rotate(-0.35); drawWeaponSide(d, 0, 0, 0.8 * s); ctx.restore(); }
}

function drawHubRoom(r) {
  const hov = mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h;
  const { x, y, w, h } = r, wall = 12;
  // sombra e chão
  ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(x + 8, y + 10, w, h);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, r.kind === "exit" ? "#2a2c28" : "#3a3328"); g.addColorStop(1, r.kind === "exit" ? "#1c1e1b" : "#26221c");
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  // piso
  ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 1;
  for (let i = x + 22; i < x + w; i += 22) { ctx.beginPath(); ctx.moveTo(i, y + wall); ctx.lineTo(i, y + h); ctx.stroke(); }
  for (let j = y + wall + 22; j < y + h; j += 22) { ctx.beginPath(); ctx.moveTo(x, j); ctx.lineTo(x + w, j); ctx.stroke(); }
  // paredes com volume (de cima e da esquerda)
  ctx.fillStyle = "#57514a"; ctx.fillRect(x, y, w, wall);
  ctx.fillStyle = "#6c655c"; ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = "#47423c"; ctx.fillRect(x, y, 5, h);
  ctx.fillStyle = "#2c2925"; ctx.fillRect(x + w - 4, y, 4, h); ctx.fillRect(x, y + h - 4, w, 4);
  // móveis de cada sala
  ctx.save(); ctx.beginPath(); ctx.rect(x + 5, y + wall, w - 9, h - wall - 4); ctx.clip();
  const fx = x + 14, fy = y + wall + 10;
  switch (r.furn) {
    case "shelves":
      for (let i = 0; i < 3; i++) { ctx.fillStyle = "#5e5a52"; ctx.fillRect(fx, fy + i * 26, w - 70, 12); for (let k = 0; k < 8; k++) { ctx.fillStyle = ["#a84a3a", "#c9a040", "#4a7aa0", "#6a9a4a"][(k + i) % 4]; ctx.fillRect(fx + 4 + k * ((w - 82) / 8), fy + i * 26 + 2, 7, 8); } }
      ctx.fillStyle = "#6a5236"; ctx.fillRect(x + w - 48, fy, 30, 70); break;
    case "counter":
      ctx.fillStyle = "#6a5236"; ctx.fillRect(fx, fy + 30, w - 30, 14);
      ctx.fillStyle = "#3a3d40"; ctx.fillRect(x + w - 50, fy, 32, 26); ctx.fillStyle = "#7a7e82"; circle(x + w - 34, fy + 13, 7); break;
    case "radio":
      ctx.fillStyle = "#2c2e30"; ctx.fillRect(fx, fy, 60, 30); ctx.fillStyle = "#4ad07a"; ctx.fillRect(fx + 6, fy + 6, 30, 7);
      ctx.strokeStyle = "#9a9a9a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx + 54, fy); ctx.lineTo(fx + 66, fy - 14); ctx.stroke();
      ctx.fillStyle = "#6a5236"; ctx.fillRect(fx, fy + 50, w - 30, 12); break;
    case "tables":
      ctx.fillStyle = "#6a5236"; ctx.fillRect(fx + 6, fy + 18, 60, 34); ctx.fillRect(fx + 76, fy + 18, 40, 34);
      ctx.fillStyle = "#e0d8c0"; ctx.fillRect(fx + 14, fy + 24, 14, 10); ctx.fillRect(fx + 36, fy + 30, 12, 9);
      ctx.fillStyle = "#8a6a3a"; ctx.fillRect(fx, fy - 4, w - 30, 8); break;
    case "bench":
      ctx.fillStyle = "#5e4a36"; ctx.fillRect(fx, fy, w - 30, 18); ctx.fillRect(fx, fy + 54, 90, 18);
      ctx.fillStyle = "#9aa0a6"; ctx.fillRect(fx + 10, fy + 4, 26, 5); ctx.fillRect(fx + 60, fy + 6, 18, 7);
      ctx.fillStyle = "#a84a3a"; ctx.fillRect(fx + 110, fy + 2, 14, 14); ctx.fillStyle = "#4e5a2e"; ctx.fillRect(x + w - 60, fy + 50, 40, 30); break;
    case "beds":
      for (let i = 0; i < 2; i++) { ctx.fillStyle = "#8a9090"; ctx.fillRect(fx + i * 56, fy, 40, 76); ctx.fillStyle = "#d8dcdc"; ctx.fillRect(fx + 3 + i * 56, fy + 3, 34, 70); ctx.fillStyle = "#f6f3ea"; ctx.fillRect(fx + 8 + i * 56, fy + 6, 24, 12); }
      ctx.fillStyle = "#d04040"; ctx.fillRect(x + w - 26, y + h - 30, 4, 14); ctx.fillRect(x + w - 31, y + h - 25, 14, 4); break;
    case "crates":
      for (let i = 0; i < 4; i++) { const cx = fx + i * 38, cy = fy + (i % 2) * 22; ctx.fillStyle = "#8a6a3a"; ctx.fillRect(cx, cy, 32, 28); ctx.strokeStyle = "#4a3820"; ctx.lineWidth = 2; ctx.strokeRect(cx + 1, cy + 1, 30, 26); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 32, cy + 28); ctx.stroke(); }
      ctx.fillStyle = "#d4af37"; ctx.fillRect(fx + 8, fy + 60, 10, 6); break;
    case "junk": {
      // pilhas de sucata, pneus e um carro desmontado
      ctx.fillStyle = "#5a4a3a"; ctx.fillRect(fx + 70, fy + 10, 60, 34); ctx.fillStyle = "#3a3d40"; ctx.fillRect(fx + 76, fy + 14, 22, 12);
      for (let i = 0; i < 9; i++) { ctx.fillStyle = ["#6a5a4a", "#7a6a52", "#8a7a5a", "#4a4a46"][i % 4]; ctx.fillRect(fx + (i * 13) % 56, fy + 40 + (i * 7) % 26, 14, 9); }
      ctx.strokeStyle = "#1e1e1e"; ctx.lineWidth = 4; for (const [a, b] of [[fx + 120, fy + 62], [fx + 138, fy + 70]]) { ctx.beginPath(); ctx.arc(a, b, 8, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = "#c9a040"; ctx.fillRect(x + w - 34, fy - 2, 18, 6); break;
    }
    case "gate":
      ctx.fillStyle = "#3a3a36"; ctx.fillRect(x + w - 70, y + wall, 50, h - wall - 4);
      ctx.strokeStyle = "#6a6a62"; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x + w - 66 + i * 10, y + wall); ctx.lineTo(x + w - 66 + i * 10, y + h - 4); ctx.stroke(); }
      ctx.fillStyle = "rgba(255,217,106,0.25)"; for (let i = 0; i < 6; i++) ctx.fillRect(fx + 20 + i * 34, y + h / 2 + 4, 18, 4);
      ctx.fillStyle = "#ffd96a"; poly([[x + w - 96, y + h / 2 - 2], [x + w - 80, y + h / 2 + 6], [x + w - 96, y + h / 2 + 14]], "#ffd96a"); break;
  }
  ctx.restore();
  if (hov) { ctx.fillStyle = "rgba(255,217,106,0.10)"; ctx.fillRect(x, y, w, h); ctx.strokeStyle = "#ffd96a"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
  shadowTxt(r.name, x + w / 2, y + h / 2 + 6, 15, hov ? "#ffe9a8" : "#f0c9a0", "center", true, w - 10);
  regClick(x, y, w, h, () => openStation(r.kind));
}

// Arte da base (img/hub.png): uma imagem só com os 9 painéis numa grade 3x3, na mesma ordem de HUB_ROOMS
// (os nomes já vêm escritos na arte). Sem o arquivo, o jogo desenha as salas antigas.
// Arte original em alta resolução (sem miniatura em base64).
const CREDIT_SHOP_BUTTON_ART = new Image();
CREDIT_SHOP_BUTTON_ART.src = "img/loja_creditos_highres.webp?v=20261116-crbutton2";

const FM_BASE_INTERIOR_BG = new Image();
FM_BASE_INTERIOR_BG.src = "img/fm_interior.webp?v=20261116-interior2";

const HUB_ART = new Image();
HUB_ART.onerror = () => { HUB_ART.bad = true; };
HUB_ART.src = "img/hub.png";
// onde fica cada coluna e cada linha de painéis, em fração da largura/altura da imagem
const HUB_COLS = [[0.012, 0.325], [0.349, 0.658], [0.682, 0.988]], HUB_ROWS = [[0.017, 0.315], [0.343, 0.640], [0.666, 0.974]];
function drawHubArt() {
  if (HUB_ART.bad || !HUB_ART.complete || !HUB_ART.naturalWidth) return false;
  const bx = 282, by = 56, bw = 668, bh = 452;
  const k = Math.min(bw / HUB_ART.naturalWidth, bh / HUB_ART.naturalHeight), w = HUB_ART.naturalWidth * k, h = HUB_ART.naturalHeight * k;
  const x = bx + (bw - w) / 2, y = by + (bh - h) / 2;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(HUB_ART, x, y, w, h);
  HUB_ROOMS.forEach((r, i) => {
    const c = HUB_COLS[i % 3], rw = HUB_ROWS[Math.floor(i / 3)];
    const rx = x + c[0] * w, ry = y + rw[0] * h, rW = (c[1] - c[0]) * w, rH = (rw[1] - rw[0]) * h;
    const hov = r.kind !== "shopc" && !game.menu && !game.shop && !game.found && mouse.x >= rx && mouse.x <= rx + rW && mouse.y >= ry && mouse.y <= ry + rH;
    if (hov) {
      ctx.fillStyle = "rgba(255,217,106,0.10)"; ctx.fillRect(rx, ry, rW, rH);
      ctx.strokeStyle = "#ffd96a"; ctx.lineWidth = 2; ctx.strokeRect(rx + 1, ry + 1, rW - 2, rH - 2);
    }
    regClick(rx, ry, rW, rH, () => openStation(r.kind));
  });
  return true;
}

// ---------- Base no clima de Natal (img/hub_natal.webp: tela inteira com as salas, botões e a árvore) ----------
const HUB_NATAL = new Image();
HUB_NATAL.onerror = () => { HUB_NATAL.bad = true; };
HUB_NATAL.src = "img/hub_natal.webp?v=20261123-natal1";
// posição das 9 salas e dos 3 botões dentro da arte, já na escala da tela (960x600)
const HUB_NATAL_COLS = [[311, 506], [519, 714], [727, 921]], HUB_NATAL_ROWS = [[66, 204], [213, 346], [354, 494]];
const HUB_NATAL_BTNS = { credit: [28, 10, 132, 29], market: [697, 10, 126, 29] };
function openSurvivalPass() {
  const destino = new URL("passe.html", window.location.href);
  try {
    const aba = sessionStorage.getItem("fm-aba");
    if (aba && typeof fmCloud !== "undefined" && fmCloud.isActive()) destino.searchParams.set("partida", aba);
  } catch { /* A página também pode abrir sem vínculo com a partida. */ }
  window.open(destino.href, "_blank", "noopener,noreferrer");
}

function hubNatalReady() { return (typeof fmNatalActive !== "function" || fmNatalActive()) && !HUB_NATAL.bad && HUB_NATAL.complete && HUB_NATAL.naturalWidth > 0; }
// brilho dourado em volta de um botão ou sala quando o mouse passa
function hubNatalHover(x, y, w, h, r) {
  const t = uiNow();
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = "rgba(255,214,120," + (0.08 + 0.04 * Math.sin(t * 5)) + ")";
  rr(x, y, w, h, r); ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowColor = "#ffd96a"; ctx.shadowBlur = 16;
  ctx.strokeStyle = "#ffe08a"; ctx.lineWidth = 2;
  rr(x + 1, y + 1, w - 2, h - 2, r); ctx.stroke();
  ctx.restore();
}
// botão "$ Compre Créditos" (dinheiro real: Pix ou cartão) ao lado da Loja de Créditos
function drawBuyCreditsBtn(bx, by, bw, bh) {
  {
    const hov = !game.menu && mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + bh;
    ctx.save();
    const g = ctx.createLinearGradient(bx, by, bx, by + bh);
    g.addColorStop(0, hov ? "#4e8a3a" : "#3d6e2e"); g.addColorStop(1, hov ? "#2f5a24" : "#24461c");
    if (hov) { ctx.shadowColor = "rgba(127,208,106,0.55)"; ctx.shadowBlur = 12; }
    ctx.fillStyle = g; rr(bx, by, bw, bh, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = hov ? "#ffd96a" : "#d4af37"; ctx.lineWidth = 1.4; rr(bx, by, bw, bh, 7); ctx.stroke();
    // moeda com o cifrão
    const cy = by + bh / 2;
    const mg = ctx.createRadialGradient(bx + 17, cy - 2, 2, bx + 17, cy, 11);
    mg.addColorStop(0, "#fff2b0"); mg.addColorStop(1, "#b88a22");
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(bx + 17, cy, 10, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    txt("$", bx + 17, cy + 5, 15, "#3a2a06", "center", true);
    txt("Compre Créditos", bx + 32, cy + 5, 13, "#f3ead0", "left", true);
    regClick(bx, by, bw, bh, () => fmPagamento.open());
  }
}
function hubNatalButton(key, fn) {
  const [x, y, w, h] = HUB_NATAL_BTNS[key];
  if (!game.menu && mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h) hubNatalHover(x, y, w, h, 6);
  regClick(x, y, w, h, fn);
}
function drawHubNatalRooms() {
  HUB_ROOMS.forEach((r, i) => {
    const [x0, x1] = HUB_NATAL_COLS[i % 3], [y0, y1] = HUB_NATAL_ROWS[Math.floor(i / 3)];
    const hov = r.kind !== "shopc" && !game.menu && !game.shop && !game.found && mouse.x >= x0 && mouse.x <= x1 && mouse.y >= y0 && mouse.y <= y1;
    if (hov) hubNatalHover(x0, y0, x1 - x0, y1 - y0, 6);
    regClick(x0, y0, x1 - x0, y1 - y0, () => openStation(r.kind));
  });
}
// pisca-pisca: lâmpadas acesas por cima das luzes da moldura, cada uma no seu ritmo
const HUB_NATAL_BULBS = (() => {
  const out = [], add = (x, y) => out.push({ x, y, c: out.length % 5 === 2 ? 0 : out.length % 7 === 3 ? 2 : 1, p: (out.length * 2.399) % 6.283 });
  for (let x = 14; x <= 946; x += 15) { add(x, 46); add(x, 596); }
  for (let y = 60; y <= 584; y += 15) { add(12, y); add(948, y); add(263, y); }
  return out;
})();
const HUB_NATAL_BULB_COLORS = ["rgba(255,80,60,1)", "rgba(255,206,110,1)", "rgba(120,230,140,1)"];
function drawHubNatalLights() {
  const t = uiNow(), wave = t * 2.2;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const b of HUB_NATAL_BULBS) {
    // onda que corre pela moldura + cintilação própria de cada lâmpada
    const on = 0.5 + 0.5 * Math.sin(wave - (b.x + b.y) * 0.02 + b.p);
    const a = 0.12 + 0.55 * on * on;
    uiGlow(b.x, b.y, 7 + 4 * on, HUB_NATAL_BULB_COLORS[b.c], a);
  }
  ctx.restore();
}

let hubPageArt;
function drawHubPageArrow() {
  const secondPage = !!game.hubSecondPage;
  btn(secondPage ? 256 : W - 48, Math.round(H / 2) - (secondPage ? 38 : 25), 42, 50, secondPage ? "◀" : "▶", () => {
    game.hubSecondPage = !secondPage;
    game.clicks = [];
    mouse.down = false;
  }, true);
}

let hubServicesSnow;
function drawHubServicesSnow() {
  if (!hubServicesSnow) {
    hubServicesSnow = new Image();
    hubServicesSnow.src = "img/ui/base-neve-fundo.png";
  }
  // Replace only the baked-in service tiles. Keep the original frame, ornaments and controls.
  const x = 307, y = 65, width = 618, height = 431;
  if (hubServicesSnow.complete && hubServicesSnow.naturalWidth) {
    ctx.drawImage(hubServicesSnow, x, y, width, height);
  } else {
    ctx.fillStyle = "#101720";
    ctx.fillRect(x, y, width, height);
  }
}

let hubServiceBadges;
function drawHubServiceBadge(index, x, y) {
  if (!hubServiceBadges) {
    hubServiceBadges = new Image();
    hubServiceBadges.src = "img/ui/base-emblemas-servicos.png";
  }
  if (hubServiceBadges.complete && hubServiceBadges.naturalWidth) {
    const half = hubServiceBadges.naturalWidth / 2;
    ctx.drawImage(hubServiceBadges, index * half, 0, half, hubServiceBadges.naturalHeight, x, y, 50, 47);
  }
}
function drawHubServiceBow() {
  const silhouette = [[46.3,8.4],[46.5,6.5],[47.4,6.3],[48.3,7.4],[48.9,7.6],[49.9,7.2],[50.7,6.1],[51.4,6.4],[51.9,7.6],[51.7,9.4],[52.3,12.4],[51.3,12.1],[50.8,13.1],[49.5,10.8],[48.9,9.8],[48.5,11.5],[47.6,13.1],[47.4,11.9],[46.2,12.3],[46.8,9.9]];
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(silhouette[0][0] * W / 100, silhouette[0][1] * H / 100);
  for (const [x,y] of silhouette.slice(1)) ctx.lineTo(x * W / 100, y * H / 100);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(HUB_NATAL, 0, 0, W, H);
  ctx.restore();
}
function drawHubServicesPage() {
  if (!hubPageArt) {
    hubPageArt = new Image();
    hubPageArt.src = "img/ui/base-cartoes-neve.png";
  }
  const width = 195, height = 138, gap = 13;
  const start = 311, y = 66;
  ["Mercado Pix", "Clã"].forEach((name, index) => {
    const x = start + index * (width + gap);
    if (hubPageArt.complete && hubPageArt.naturalWidth) {
      const tileWidth = hubPageArt.naturalWidth / 2;
      const tileHeight = hubPageArt.naturalHeight;
      const cropHeight = Math.min(tileHeight * 0.51, tileWidth * 82 / 183);
      ctx.drawImage(hubPageArt, index * tileWidth + tileWidth * 0.03, tileHeight * 0.29, tileWidth * 0.94, cropHeight, x + 6, y + 10, width - 12, 82);
    } else {
      ctx.strokeStyle = "#e9e6df"; ctx.lineWidth = 2;
      rr(x, y, width, height, 8); ctx.stroke();
    }
    const strip = ctx.createLinearGradient(x, y + 90, x, y + 124);
    strip.addColorStop(0, "#8a2118");
    strip.addColorStop(1, "#3b0a08");
    ctx.fillStyle = strip;
    ctx.fillRect(x + 4, y + 89, width - 8, 36);
    if (HUB_NATAL.complete && HUB_NATAL.naturalWidth) {
      const sx = HUB_NATAL.naturalWidth / W, sy = HUB_NATAL.naturalHeight / H;
      for (const [dx,dy,dw,dh] of [[0,0,width,13],[0,125,width,13],[0,13,5,112],[width-5,13,5,112]]) {
        ctx.drawImage(HUB_NATAL, (x+dx)*sx, (y+dy)*sy, dw*sx, dh*sy, x+dx, y+dy, dw, dh);
      }
    }
    drawHubServiceBadge(index, x + 11, y + 77);
    shadowTxt(name, x + 119, y + 113, 22, "#fff0d7", "center", true, width - 62);
    if (mouse.x >= x && mouse.x <= x + width && mouse.y >= y && mouse.y <= y + height) {
      ctx.strokeStyle = "#ffe29c"; ctx.lineWidth = 2;
      rr(x + 2, y + 2, width - 4, height - 4, 7); ctx.stroke();
    }
    regClick(x, y, width, height, () => {
      const open = index === 0 ? window.fmOpenMarketPix : window.fmOpenClanRanking;
      if (!open?.()) toast(name + " indisponível.");
    });
  });
}
function drawHub() {
  refreshClanBonuses();
  if (hubNatalReady()) { drawHubNatal(); return; }
  const h = game.inside;
  ctx.fillStyle = "#0b0c0a"; ctx.fillRect(0, 0, W, H);
  // Arte original do interior do abrigo: atrás dos painéis e das salas.
  if (FM_BASE_INTERIOR_BG.complete && FM_BASE_INTERIOR_BG.naturalWidth) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.drawImage(FM_BASE_INTERIOR_BG, 0, 0, W, H);
    ctx.restore();
  }
  const vg = ctx.createRadialGradient(610, 300, 60, 610, 300, 520);
  vg.addColorStop(0, "rgba(32,33,29,0.26)");
  vg.addColorStop(1, "rgba(7,9,8,0.62)");
  ctx.fillStyle = vg; ctx.fillRect(0, 39, W, H - 39);

  // barra de cima
  ctx.fillStyle = "#17150f"; ctx.fillRect(0, 0, W, 38);
  ctx.fillStyle = "#3d3220"; ctx.fillRect(0, 37, W, 2);
  shadowTxt(h.name.toUpperCase(), 318, 26, 18, "#c8483a", "left", true, W - 801);
  btn(W - 128, 6, 118, 26, "Ranking", () => openChampionshipWindow());
  // Acesso à Loja de Créditos no canto superior esquerdo da base.
  // Imagem original do botão no mesmo ponto do cabeçalho (não criar novo link lateral).
  const cbx = 6, cby = 2, cbw = 144, cbh = 34;
  const creditHover = mouse.x >= cbx && mouse.x <= cbx + cbw && mouse.y >= cby && mouse.y <= cby + cbh;
  if (CREDIT_SHOP_BUTTON_ART.complete && CREDIT_SHOP_BUTTON_ART.naturalWidth) {
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(CREDIT_SHOP_BUTTON_ART, cbx, cby, cbw, cbh);
    if (creditHover) {
      ctx.strokeStyle = "#ffd96a"; ctx.lineWidth = 1.5;
      ctx.strokeRect(cbx + 1, cby + 1, cbw - 2, cbh - 2);
    }
    regClick(cbx, cby, cbw, cbh, openCreditShop);
  } else {
    btn(cbx, cby + 3, cbw, 28, "Créditos", openCreditShop, true);
  }

  drawBuyCreditsBtn(cbx + cbw + 8, 5, 150, 28);   // Compre Créditos (Pix ou cartão), ao lado da Loja de Créditos
  btn(W - 473, 6, 165, 26, "Passe de Sobrevivência", openSurvivalPass, true);
  btn(W - 300, 6, 158, 26, "Mercado Negro", openMarket);

  // planta da base
  if (game.hubSecondPage) drawHubServicesPage();
  else if (!drawHubArt()) {
    ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(290, 82, 552, 412);
    ctx.strokeStyle = "#3d3a33"; ctx.lineWidth = 3; ctx.strokeRect(290, 82, 552, 412);
    for (const r of HUB_ROOMS) drawHubRoom(r);
  }
  if (!game.hubSecondPage) txt("Clique numa sala para usar · Esc ou E volta para a rua", 566, 520, 12, "#8a8672", "center");
  if (inSafe() && player.hp < player.maxHp) txt("Descansando na base: a vida volta aos poucos", 566, 540, 12, "#6fd06a", "center");

  drawHubPanel(false);
  drawHubPageArrow();
}

// painel do personagem (esquerda): links, retrato, estado, bônus e armas
function drawHubPanel(natal) {
  // painel do personagem (esquerda)
  const px = 8, pw = 248;
  if (natal) {
    // Natal: a árvore da arte fica atrás, escurecida para os textos e o retrato aparecerem
    // Natal: só o topo escurece um pouco (links e nome); a árvore fica acesa e brilhando
    const g = ctx.createLinearGradient(0, 50, 0, 190);
    g.addColorStop(0, "rgba(6,3,3,0.5)"); g.addColorStop(1, "rgba(6,3,3,0)");
    ctx.fillStyle = g; ctx.fillRect(16, 50, 244, 140);
    const t = uiNow();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    uiGlow(142, 225, 95, "rgba(255,170,80,1)", 0.16 + 0.05 * Math.sin(t * 1.7));          // brilho quente da árvore
    uiGlow(142, 112, 26 + 4 * Math.sin(t * 3), "rgba(255,230,140,1)", 0.55);              // estrela
    for (let i = 0; i < 14; i++) {                                                         // luzinhas da árvore piscando
      const a = (i * 2.399) % 6.283, r = 18 + ((i * 37) % 70), y = 150 + r * 1.55;
      const x = 142 + Math.cos(a) * r * 0.75, on = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.3);
      uiGlow(x, y, 6 + 3 * on, i % 3 ? "rgba(255,200,110,1)" : "rgba(255,80,70,1)", 0.25 + 0.5 * on * on);
    }
    ctx.restore();
  } else {
    // O interior continua visível atrás do retrato; textos e barras ficam por cima.
    ctx.fillStyle = "rgba(20,19,15,0.22)"; rr(px, 44, pw, H - 52, 8); ctx.fill();
    ctx.strokeStyle = "#5a4a2a"; ctx.lineWidth = 2; ctx.stroke();
  }
  pollSaleMail();
  const links = [["Mochila e equipamento", "pack"], ["Atributos", "stats"], ["Objetivos", "obj"], ["Correio", "saleMail"], ["Amigos", "friends"], ["Inspecionar meu jogador", "inspectSelf"]];
  links.forEach(([label, m], i) => {
    const ly = 64 + i * 17, hov = mouse.x >= px + 10 && mouse.x <= px + 180 && mouse.y >= ly - 12 && mouse.y <= ly + 4;
    txt(label, px + 12, ly, 12, hov ? "#ffd96a" : "#f2eedc", "left", true);
    regClick(px + 10, ly - 12, 170, 16, () => {
      if (m === "friends") { openFriends(); return; }
      if (m === "inspectSelf") { openSelfInspection(); return; }
      game.menu = m; game.cur = 0;
      if (m === "obj") game.oscroll = 0;
    });
  });
  const skin = SKINS[save.skin] || SKINS[0];
  // coluna da direita: nome, nível, XP, dinheiro e créditos (de cima para baixo)
  const rx = px + pw - 10;
  shadowTxt(playerName(), rx, 66, 14, "#e0402a", "right", true, 130);
  shadowTxt(`Nível ${player.level}`, rx, 84, 13, "#f2eedc", "right", true, 130);
  if (player.level < MAX_LEVEL) shadowTxt(`${Math.floor(player.xp).toLocaleString("pt-BR")} / ${xpNeed(player.level).toLocaleString("pt-BR")}`, rx, 99, 11, "#d8d2bc", "right", true, 130);
  shadowTxt(`Dinheiro: $${game.money.toLocaleString("pt-BR")}`, rx, 116, 12, "#ffd96a", "right", true, 130);
  shadowTxt(`Créditos: ${save.credits.toLocaleString("pt-BR")}`, rx, 131, 12, "#e5e0c8", "right", true, 130);

  // retrato de frente (arte do personagem); capa aparece por trás dos ombros
  const cp = CAPES[save.cape | 0], hx = px + 74, hy = natal ? 268 : 214;   // Natal: pés no chão, na frente dos presentes
  const cape = () => {
    if (!cp || !cp.color || cape3d()) return;
    const sw = Math.sin(game.time / 400 + performance.now() / 700) * 3;
    ctx.fillStyle = shade(cp.color, -0.15); ctx.beginPath(); ctx.moveTo(hx - 26, hy - 58); ctx.lineTo(hx + 26, hy - 58); ctx.lineTo(hx + 44 + sw, hy + 62); ctx.lineTo(hx - 44 + sw, hy + 62); ctx.closePath(); ctx.fill();
    if (cp.trim) { ctx.fillStyle = cp.trim; ctx.fillRect(hx - 44 + sw, hy + 58, 88, 4); }
  };
  game.previewDroneDrawHub?.(px, hy);
  if (portraitView() === "front") cape();
  if (!drawPortrait(hx, hy + 6, 128, 196, null, 64 + (links.length - 1) * 17 + 5) && !drawSpr(skin.spr, hx, hy, 120, 196)) drawHero(hx, hy, 0.95);
  if (portraitView() === "back") cape();
  // estado do personagem, por cima do retrato: nome em cima, valor embaixo (Fome, Sede, Vida, Colete)
  const sx = px + pw - 48, stat = (label, value, color, y) => {
    shadowTxt(label, sx, y, 13, color, "center", true, 90);
    shadowTxt(value, sx, y + 16, 13, color, "center", true, 90);
  };
  stat("Fome", `${Math.round(player.hunger)} / 100`, "#e0a040", 168);
  stat("Sede", `${Math.round(player.thirst)} / 100`, "#4aa3df", 208);
  stat("Vida", `${Math.round(player.hp)} / ${Math.round(player.maxHp)}`, "#6fd06a", 248);
  if (save.vest >= 0) {
    const condition = vestDurDisplay(), hov = mouse.x >= sx - 45 && mouse.x <= sx + 45 && mouse.y >= 276 && mouse.y <= 310;
    stat("Colete", condition.text, condition.color, 288);
    if (condition.ratio < 1) {
      shadowTxt(`consertar $${repairCost()}`, sx, 318, 10, hov ? "#ffd96a" : "#a9a58f", "center", true, 90);
      regClick(sx - 45, 276, 90, 46, repairVest);
    }
  }

  // Na base, exibir SOMENTE os três bônus de combate calculados com os
  // atributos efetivos do personagem. XP/dinheiro/loot e outros bônus
  // continuam disponíveis exclusivamente nas telas detalhadas do jogo.
  const hubWeapon = curW();
  const damageMultiplier = (1 + (player.fx.firepower || 0) / 100) *
    dmgMult(hubWeapon) * (trindadeActive() ? 1.35 : 1);
  const hubSlow = (player.flags.jugger ? 0 :
    (save.vest >= 0 ? vestDefinition(save.vest).slow || 0 : 0) + (hubWeapon.slow || 0)) -
    (player.fx.adren && player.hp / player.maxHp < 0.5 ? player.fx.adren : 0);
  const sprintMultiplier = (1 + profVal("sprint")) *
    (1 + ((player.fx.agility || 0) + vestSpeedBonus()) / 100) *
    (1 + (A("agi") - 10) * 0.004) * (1 - hubSlow / 100) *
    (trindadeActive() ? 1.35 : 1);
  const signed = n => (n > 0 ? "+" : "") + n + "%";
  const hubBonuses = [
    ["Dano " + signed(Math.round((damageMultiplier - 1) * 100)), "#e89f80"],
    ["Velocidade " + signed(Math.round((sprintMultiplier - 1) * 100)), "#85c5ff"],
    ["Armadura " + Math.round(armorRed() * 100) + "%", "#a8d5a3"]
  ];
  if (natal) { ctx.fillStyle = "rgba(8,4,4,0.55)"; rr(px + pw - 112, 330, 108, 56, 6); ctx.fill(); }
  hubBonuses.forEach(([label, color], i) =>
    natal ? shadowTxt(label, px + pw - 8, 344 + i * 18, 12, color, "right", true, 130)   // Natal: na coluna da direita, longe das pernas
      : shadowTxt(label, px + 12, 330 + i * 19, 12, color, "left", true, pw - 24));

  // armas equipadas com a munição embaixo
  ctx.fillStyle = "#3d3220"; ctx.fillRect(px + 10, 404, pw - 20, 2);
  for (let i = 0; i < SLOT_N; i++) {
    const it = player.slots[i], sy = 412 + i * 60, sel = i === player.cur;
    ctx.fillStyle = sel ? "rgba(70,58,24,0.6)" : "rgba(0,0,0,0.35)"; rr(px + 10, sy, pw - 20, 54, 6); ctx.fill();
    if (sel) { ctx.strokeStyle = "#ffd96a"; ctx.lineWidth = 1.5; ctx.stroke(); }
    if (!it) { txt("vazio", px + pw / 2, sy + 32, 12, "#55534a", "center"); continue; }
    const d = WDEF[it.id];
    drawWeaponSide(d, px + pw / 2, sy + 20, 0.5);
    let ammo;
    if (d.melee) ammo = "corpo a corpo";
    else if (d.infinite) ammo = `${it.ammo} · munição infinita`;
    else ammo = `${((player.reserve[d.ammo] || 0) + (it.ammo || 0)).toLocaleString("pt-BR")} balas · ${d.ammo}`;
    txt(ammo, px + pw / 2, sy + 48, 11, d.melee ? "#a9a58f" : "#e05a4a", "center", true, pw - 30);
    txt(instName(it), px + 16, sy + 12, 9, rarColor(d), "left", true, 120);
    regClick(px + 10, sy, pw - 20, 54, () => selectWeapon(i));
  }
}

function drawHubNatal() {
  const h = game.inside;
  ctx.fillStyle = "#0b0c0a"; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(HUB_NATAL, 0, 0, W, H);
  if (game.hubSecondPage) drawHubServicesSnow();
  uiSnow(268, 50, 678, 545, 0.5);                    // neve caindo sobre as salas
  shadowTxt(h.name.toUpperCase(), 421, 31, 20, "#ffe2a8", "center", true, 190);
  hubNatalButton("credit", openCreditShop);
  drawBuyCreditsBtn(168, 10, 150, 29);
  btn(524, 10, 165, 29, "Passe de Sobrevivência", openSurvivalPass, true);
  hubNatalButton("market", openMarket);
  ctx.fillStyle = "#131910"; rr(845, 10, 90, 29, 7); ctx.fill();
  btn(845, 10, 90, 29, "Ranking", () => openChampionshipWindow());
  if (game.hubSecondPage) drawHubServicesPage();
  else drawHubNatalRooms();
  if (inSafe() && player.hp < player.maxHp) shadowTxt("Descansando na base: a vida volta aos poucos", 590, 538, 12, "#8bed92", "center", true);
  drawHubPanel(true);
  uiSnow(14, 50, 248, 545, 0.35);                    // neve leve também na frente do painel
  drawHubNatalLights();
  if (game.hubSecondPage) drawHubServiceBow();
  drawHubPageArrow();
}
// =====================================================================
//  Mapa do setor (tecla M): a área onde você está, ou o prédio + a área
// =====================================================================
const GROUND_COL = { grass: "#3a4a32", park: "#3e5a34", lot: "#3a3a38", dirt: "#4a4334", plaza: "#4a4c48" };
function drawAreaMap(x, y, w, h) {
  const k = Math.min(w / WORLD_W, h / WORLD_H), ox = x + (w - WORLD_W * k) / 2, oy = y + (h - WORLD_H * k) / 2;
  const X = (v) => ox + v * k, Y = (v) => oy + v * k;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = "#26272a"; ctx.fillRect(X(0), Y(0), WORLD_W * k, WORLD_H * k);
  for (const b of world.blocks) { ctx.fillStyle = GROUND_COL[b.ground] || "#3a4a32"; ctx.fillRect(X(b.x), Y(b.y), b.w * k, b.h * k); }
  ctx.fillStyle = "#4a4b46"; for (const p of world.paths) ctx.fillRect(X(p.x), Y(p.y), p.w * k, p.h * k);
  ctx.fillStyle = "#2f4a2a"; for (const t of world.trees) circle(X(t.x), Y(t.y), Math.max(1.5, t.r * k * 0.8));
  ctx.fillStyle = "#6a6a62"; for (const f of world.fences) ctx.fillRect(X(f.x), Y(f.y), Math.max(1, f.w * k), Math.max(1, f.h * k));
  for (const c of world.cars) { ctx.fillStyle = c.wreck ? "#3a3a36" : c.color; ctx.fillRect(X(c.x), Y(c.y), c.w * k, c.h * k); }
  const here = game.inside;
  for (const b of world.buildings) {
    ctx.fillStyle = b.safe ? "#3d6a4e" : b.landmark ? shade(b.color, 0.1) : shade(b.color, -0.1);
    ctx.fillRect(X(b.x), Y(b.y), b.w * k, b.h * k);
    ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 1; ctx.strokeRect(X(b.x), Y(b.y), b.w * k, b.h * k);
    if (b.enter && !b.noDoor) { ctx.fillStyle = "#c9a040"; ctx.fillRect(X(b.door.x), Y(b.door.y), Math.max(2, b.door.w * k), 3); }
    if (b.type !== "casa" && b.type !== "guarita" && b.w * k > 40) hudT(b.landmark || b.safe ? b.name.toUpperCase() : b.name, X(b.x + b.w / 2), Y(b.y + b.h / 2) + 4, b.landmark || b.safe ? 12 : 9, b.landmark ? "#ffb070" : b.safe ? "#8fe0a8" : "#d8d4c4", "center", true, b.w * k - 4);
  }
  const rb = rescueBuilding();
  if (rb) hudT("SOS", X(rb.x + rb.w / 2), Y(rb.y + rb.h / 2) + 5, 14, "#6fff9a", "center", true);
  // prédio em que você está: contorno piscando
  if (here && !here.safe) {
    const p = 0.6 + 0.4 * Math.sin(performance.now() / 200);
    ctx.strokeStyle = `rgba(255,217,106,${p})`; ctx.lineWidth = 3; ctx.strokeRect(X(here.x) - 3, Y(here.y) - 3, here.w * k + 6, here.h * k + 6);
  }
  // Posição dos jogadores conectados nesta área.
  for (const online of fmSocial.inSector()) {
    const xOnline = X(online.x), yOnline = Y(online.y);
    ctx.fillStyle = fmSocial.isFriend(online.uid) ? "#8fe0a8" : "#73ceff";
    circle(xOnline, yOnline, 4.5);
    hudT(online.name, xOnline, yOnline - 8, 10, "#e5e0c8", "center", true, 130);
  }
  // você
  const pp = here ? game.exitPos : player;
  ctx.save(); ctx.translate(X(pp.x), Y(pp.y)); ctx.rotate(here ? -Math.PI / 2 : player.angle);
  poly([[10, 0], [-7, -7], [-3, 0], [-7, 7]], "#ffd96a"); ctx.restore();
  // vizinhas nas bordas
  const c = world.cell;
  for (const [dx, dy, ax, ay] of [[0, -1, WORLD_W / 2, 30], [0, 1, WORLD_W / 2, WORLD_H - 14], [-1, 0, 50, WORLD_H / 2], [1, 0, WORLD_W - 50, WORLD_H / 2]]) {
    const n = cellAt(c.cx + dx, c.cy + dy);
    if (!n) continue;
    const RG = REGIONS[n.tier];
    hudT(`${dy < 0 ? "▲" : dy > 0 ? "▼" : dx < 0 ? "◀" : "▶"} ${n.code}`, X(ax), Y(ay), 11, RG.color === "#2a2a2e" ? "#9a9aa0" : RG.color, "center", true);
  }
  ctx.restore();
  ctx.strokeStyle = "#5a4a2a"; ctx.lineWidth = 2; ctx.strokeRect(X(0), Y(0), WORLD_W * k, WORLD_H * k);
}
function drawSector() {
  const c = world.cell, RG = REGIONS[c.tier], here = game.inside;
  const rc = RG.color === "#2a2a2e" ? "#9a9aa0" : RG.color;
  if (!here) {
    menuFrame(`Mapa do setor ${c.code}`, `${c.name} · Área ${RG.name} · ${RG.diff}`);
    drawAreaMap(190, 88, 580, 444);
    const lm = world.buildings.find((b) => b.landmark);
    txt(lm ? `★ ${lm.name} nesta área · o melhor saque da região` : "Prédios com a porta dourada dão para entrar", W / 2, H - 46, 12, lm ? "#ffb070" : "#a9a58f", "center", true);
  } else {
    const fl = here.safe ? 1 : buildingFloors(here);
    menuFrame(`${here.name} · ${c.code}`, here.safe ? `${c.name} · posto seguro` : `${floorName(here, here.level | 0)} · ${fl} ${here.def.under ? "níveis" : "andares"} · ${c.name}`);
    txt("ONDE FICA NA ÁREA", 40 + 200, 104, 11, "#c9c4ad", "center", true);
    drawAreaMap(40, 112, 400, 410);
    txt("ANDAR ATUAL", 470 + 225, 104, 11, "#c9c4ad", "center", true);
    if (!here.safe) {
      drawInteriorMinimap(470, 112, 450, 370);
      // lista de andares
      for (let i = 0; i < fl; i++) {
        const bx = 470 + i * 114, cur = i === (here.level | 0), seen = here.levels && here.levels[i];
        ctx.fillStyle = cur ? "rgba(70,58,24,0.8)" : "rgba(0,0,0,0.35)"; rr(bx, 490, 108, 30, 5); ctx.fill();
        if (cur) { ctx.strokeStyle = "#ffd96a"; ctx.lineWidth = 1.5; ctx.stroke(); }
        txt(floorName(here, i), bx + 54, 510, 11, cur ? "#ffd96a" : seen ? "#e5e0c8" : "#6d6a58", "center", true);
      }
    } else txt("Você está no posto seguro", 695, 300, 14, "#8fe0a8", "center", true);
  }
  hint("M ou Esc fecha · N abre o mapa da cidade");
}

// mapa do setor por cima do jogo (M): dá para continuar andando com ele aberto
function drawSectorOverlay() {
  const c = world.cell, RG = REGIONS[c.tier], here = game.inside;
  ctx.save(); ctx.globalAlpha = 0.78;
  if (here && !here.safe) {
    const fl = buildingFloors(here), x = W / 2 - 330, y = 78, w = 660, h = 430;
    ctx.fillStyle = "rgba(8,9,7,0.75)"; rr(x - 10, y - 34, w + 20, h + 48, 10); ctx.fill();
    hudT(`${here.name.toUpperCase()} · ${floorName(here, here.level | 0).toUpperCase()}${fl > 1 ? ` (${(here.level | 0) + 1}/${fl})` : ""}`, W / 2, y - 12, 15, "#ffd96a", "center", true);
    drawInteriorMinimap(x, y, w, h);
  } else {
    const x = W / 2 - 250, y = 78, w = 500, h = 470;
    ctx.fillStyle = "rgba(8,9,7,0.75)"; rr(x - 10, y - 34, w + 20, h + 48, 10); ctx.fill();
    hudT(`SETOR ${c.code} · ${c.name.toUpperCase()} · ${RG.name.toUpperCase()}`, W / 2, y - 12, 15, RG.color === "#2a2a2e" ? "#9a9aa0" : RG.color, "center", true);
    drawAreaMap(x, y, w, h);
  }
  ctx.restore();
  hudT("M fecha o mapa", W / 2, H - 52, 11, "#a9a58f", "center", true);
}
