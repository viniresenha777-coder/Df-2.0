"use strict";

const SERRALUME_GATE_SECTOR = "AD1";
const SERRALUME_GATE_X = MID_X + ST_W / 2 - 36;
const SERRALUME_GATE_Y = 34;
const SERRALUME_GATE_MESSAGE = "Ainda em Desenvolvimento";

function isSerralumeArea(cell) {
  return cell?.regionId === "serralume";
}

function isSerralumeGateSector(cell) {
  return cell?.code === SERRALUME_GATE_SECTOR;
}

function nearbySerralumeGate() {
  return !game.inside && isSerralumeGateSector(world?.cell) &&
    Math.abs(player.x - SERRALUME_GATE_X) <= 93 && Math.abs(player.y - SERRALUME_GATE_Y) <= 85;
}

function drawSerralumeGate() {
  if (!isSerralumeGateSector(world.cell) || !inView(SERRALUME_GATE_X - 184, 0, 368, 118)) return;
  drawSerralumeMetalGate(SERRALUME_GATE_X, SERRALUME_GATE_Y, "PORTÃO DE SERRALUME",
    nearbySerralumeGate() ? "E · Entrar em Serralume" : "");
}

function drawSerralumeMetalGate(x, y, label, prompt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#414944";
  ctx.fillRect(-184, -9, 79, 12);
  ctx.fillRect(105, -9, 79, 12);
  ctx.fillStyle = "#1a2123";
  ctx.fillRect(-105, -25, 210, 32);
  ctx.strokeStyle = "#a69b7e";
  ctx.lineWidth = 2;
  ctx.strokeRect(-105, -25, 210, 32);
  ctx.beginPath();
  for (let x = -96; x <= 96; x += 12) {
    ctx.moveTo(x, -24); ctx.lineTo(x, 6);
  }
  ctx.stroke();
  for (const x of [-108, 108]) {
    ctx.fillStyle = "#71716a"; ctx.fillRect(x - 6, -32, 12, 42);
    ctx.fillStyle = "#ffb956"; ctx.fillRect(x - 4, -33, 8, 4);
  }
  ctx.fillStyle = "#111619";
  ctx.fillRect(-86, 20, 172, 22);
  txt(label, 0, 36, 12, "#fff0cc", "center", true);
  if (prompt) txt(prompt, 0, 59, 13, "#ffcd77", "center", true);
  ctx.restore();
}

const SERRALUME_CARD_NAME = "Cartão de Acesso a Serralume";
const serralumeCardArt = new Image();
serralumeCardArt.src = "img/serralume-access-card.png";

function drawSerralumeCardArt(x, y, width) {
  const height = width * 854 / 1432;
  ctx.save();
  rr(x, y, width, height, width * 0.052);
  if (serralumeCardArt.naturalWidth) {
    ctx.clip();
    ctx.drawImage(serralumeCardArt, 53, 80, 1432, 854, x, y, width, height);
  } else {
    ctx.fillStyle = "#ffd65b";
    ctx.fill();
  }
  ctx.restore();
}

const SERRALUME_CARD_RADIUS = 2;
const serralumeCardPositions = new WeakMap();

function serralumePlayerSeed() {
  const id = fmCloud.userId() || save.name || "local";
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  return hash >>> 0;
}

function serralumeCardSectors() {
  const home = OUTPOSTS[0];
  if (fmCloud.isAdmin() && save.name?.trim().toLowerCase() === "marcos adm")
    return new Set([cellAt(home.cx, home.cy)]);
  const seed = serralumePlayerSeed();
  if (MAP.serralumeCardSectors?.seed !== seed) {
    const sectors = new Set();
    for (const base of OUTPOSTS) {
      if (base.serralume) continue;
      const nearby = [];
      for (let dy = -SERRALUME_CARD_RADIUS; dy <= SERRALUME_CARD_RADIUS; dy++) {
        for (let dx = -SERRALUME_CARD_RADIUS; dx <= SERRALUME_CARD_RADIUS; dx++) {
          const cell = cellAt(base.cx + dx, base.cy + dy);
          if (cell && cell.op == null && !sectors.has(cell)) nearby.push(cell);
        }
      }
      const random = mulberry(seed + MAP.seed + base.cx * 7381 + base.cy * 1777);
      if (nearby.length) sectors.add(nearby[Math.floor(random() * nearby.length)]);
    }
    MAP.serralumeCardSectors = { seed, sectors };
  }
  return MAP.serralumeCardSectors.sectors;
}

function serralumeCardPosition() {
  if (!world || game.inside || game.hub || save.serralumeAccessCard || save.serralumeUnlocked ||
      !serralumeCardSectors().has(world.cell)) return null;
  const seed = serralumePlayerSeed();
  if (serralumeCardPositions.get(world)?.seed !== seed) {
    const random = mulberry(seed + world.cell.seed + 30671);
    const candidates = [];
    for (let y = 96; y < WORLD_H - 96; y += 48) {
      for (let x = 96; x < WORLD_W - 96; x += 48) {
        if (Math.abs(x - MID_X) > 90 && Math.abs(y - MID_Y) > 90) continue;
        if (!world.obstacles.some(o => x + 30 > o.x && x - 30 < o.x + o.w &&
          y + 30 > o.y && y - 30 < o.y + o.h)) candidates.push({ x, y });
      }
    }
    if (world.cell.op === OUTPOSTS[0].id && world.outposts[0]) {
      const entrance = doorFront(world.outposts[0]);
      const distance = p => Math.hypot(p.x - entrance.x, p.y - entrance.y);
      candidates.sort((a, b) => distance(a) - distance(b));
      candidates.splice(1);
    }
    serralumeCardPositions.set(world, { seed, position: candidates[Math.floor(random() * candidates.length)] ?? null });
  }
  return serralumeCardPositions.get(world).position;
}

function nearSerralumeCard(card) {
  return Math.hypot(player.x - card.x, player.y - card.y) <= 58;
}

function collectSerralumeCard() {
  const card = serralumeCardPosition();
  if (!card || !nearSerralumeCard(card)) return false;
  save.serralumeAccessCard = true;
  toast(SERRALUME_CARD_NAME + " obtido!");
  checkpoint("cartão de acesso a Serralume").then(saved => {
    if (saved) void fmChat.announceSerralumeCard();
  });
  return true;
}

function drawSerralumeCard() {
  const card = serralumeCardPosition();
  if (!card || !inView(card.x - 90, card.y - 90, 180, 180)) return;
  const pulse = 0.86 + 0.14 * Math.sin(performance.now() / 210);
  ctx.save();
  ctx.translate(card.x, card.y);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 81);
  glow.addColorStop(0, "#fff4ab");
  glow.addColorStop(0.30, "rgba(255,195,35,0.8)");
  glow.addColorStop(1, "rgba(255,156,15,0)");
  ctx.globalAlpha = pulse;
  ctx.fillStyle = glow;
  ctx.fillRect(-81, -81, 162, 162);
  ctx.globalAlpha = 1;
  ctx.rotate(-0.17);
  drawSerralumeCardArt(-26, -15.5, 52);
  ctx.restore();
  if (nearSerralumeCard(card))
    txt("E · Pegar " + SERRALUME_CARD_NAME, card.x, card.y + 38, 14, "#fff3a4", "center", true);
}
