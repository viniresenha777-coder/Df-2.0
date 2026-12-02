"use strict";

const SERRALUME_GATE_SECTOR = "AD1";
const SERRALUME_GATE_X = MID_X + ST_W / 2 - 36;
const SERRALUME_GATE_Y = 34;
const SERRALUME_GATE_MESSAGE = "Ainda em Desenvolvimento";

function isSerralumeGateSector(cell) {
  return cell?.code === SERRALUME_GATE_SECTOR;
}

function nearbySerralumeGate() {
  return !game.inside && isSerralumeGateSector(world?.cell) &&
    Math.abs(player.x - SERRALUME_GATE_X) <= 93 && Math.abs(player.y - SERRALUME_GATE_Y) <= 85;
}

function drawSerralumeGate() {
  if (!isSerralumeGateSector(world.cell) || !inView(SERRALUME_GATE_X - 184, 0, 368, 118)) return;
  ctx.save();
  ctx.translate(SERRALUME_GATE_X, SERRALUME_GATE_Y);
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
  txt("PORTÃO DE SERRALUME", 0, 36, 12, "#fff0cc", "center", true);
  if (nearbySerralumeGate()) txt("E · Tentar atravessar", 0, 59, 13, "#ffcd77", "center", true);
  ctx.restore();
}
