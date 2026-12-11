"use strict";
// =====================================================================
//  Desenho: texturas, cidade, interiores, personagens, luz e HUD
// =====================================================================
const PAT = {};
let lightC = null, lctx = null, vignetteC = null;

// ---------- Primitivas ----------
function rr(x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));   // largura negativa não quebra o desenho
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
function ellipse(x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, 6.2832); ctx.fill(); }
function poly(pts, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fill();
}
function txt(s, x, y, size, color, align, bold, maxW) {
  if (typeof s === "string") s = s.replace(/\bvirote\b/gi, "Flechas");
  ctx.font = `${bold ? "bold " : ""}${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align || "left";
  if (maxW) ctx.fillText(s, x, y, maxW); else ctx.fillText(s, x, y);
}
function inView(x, y, w, h, m) { m = m || 0; return x + w > cam.x - m && x < cam.x + W + m && y + h > cam.y - m && y < cam.y + H + m; }
// marca de "dá para vasculhar": um (?) parado, sem piscar
// Colore somente pontos de saque disponíveis, preservando a textura original.
const LOOT_YELLOW_FILTER = "grayscale(1) sepia(1) saturate(10) hue-rotate(-7deg) brightness(1.7)";
function lootSpotActive(o) {
  return !!o && !o.opened && o.searchable !== false &&
    o.kind !== "door" && o.kind !== "exit" && o.kind !== "decor" &&
    o.kind !== "survivor" &&
    (typeof SAFE_KINDS === "undefined" || !SAFE_KINDS.includes(o.kind)) &&
    typeof spotHasRealLoot === "function" && spotHasRealLoot(o);
}
function drawLootQuestion(o, x, y, glow = true) {
  if (!lootSpotActive(o)) return;
  ctx.save();
  if (glow) {
    ctx.shadowColor = "#ffdc36";
    ctx.shadowBlur = 9;
  }
  sparkle(x, y);
  ctx.restore();
}
function sparkle(x, y) {
  ctx.fillStyle = "rgba(10,10,8,0.82)"; circle(x, y, 7.5);
  ctx.strokeStyle = "#ffd96a"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2); ctx.stroke();
  ctx.textBaseline = "middle";
  txt("?", x, y + 0.5, 11, "#ffd96a", "center", true);
  ctx.textBaseline = "alphabetic";
}

// ---------- Texturas ----------
// cerâmica azul: rejunte escuro, peças com tons diferentes, rachaduras e folhas secas
function blueTiles(step) {
  return (g, size) => {
    for (let y = 0; y < size; y += step) for (let x = 0; x < size; x += step) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${(Math.random() * 0.07).toFixed(3)})`; g.fillRect(x, y, step, step);
    }
    g.strokeStyle = "rgba(10,18,28,0.55)"; g.lineWidth = 2;
    for (let i = 0; i <= size; i += step) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, size); g.moveTo(0, i); g.lineTo(size, i); g.stroke(); }
    g.strokeStyle = "rgba(8,14,22,0.6)"; g.lineWidth = 1;
    for (let c = 0; c < 6; c++) {
      let x = Math.random() * size, y = Math.random() * size; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * 22; y += (Math.random() - 0.5) * 22; g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 9; i++) {
      g.fillStyle = ["rgba(150,80,40,0.75)", "rgba(120,60,30,0.7)", "rgba(170,110,50,0.65)"][i % 3];
      g.save(); g.translate(Math.random() * size, Math.random() * size); g.rotate(Math.random() * 6.28);
      g.beginPath(); g.ellipse(0, 0, 3.2, 1.6, 0, 0, 6.283); g.fill(); g.restore();
    }
  };
}
function tex(size, base, specks, extra) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d");
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (const [color, n, s0, s1] of specks) {
    g.fillStyle = color;
    for (let i = 0; i < n; i++) { const s = s0 + Math.random() * (s1 - s0); g.fillRect(Math.random() * size, Math.random() * size, s, s); }
  }
  if (extra) extra(g, size);
  return c;
}
function gridLines(step, color) {
  return (g, s) => {
    g.strokeStyle = color; g.lineWidth = 1.5;
    for (let i = 0; i <= s; i += step) { g.beginPath(); g.moveTo(i + 0.5, 0); g.lineTo(i + 0.5, s); g.moveTo(0, i + 0.5); g.lineTo(s, i + 0.5); g.stroke(); }
  };
}
// Materiais do terreno feitos uma única vez, sem aumentar o custo de cada frame.
// Variações de terra, musgo, brita e fissuras substituem as cores chapadas.
function terrainTexture(kind) {
  const size = 256, c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const palette = {
    asphalt: [65, 67, 61], grass: [68, 80, 50], park: [58, 82, 49],
    dirt: [86, 78, 58], lot: [69, 70, 66], gravel: [80, 81, 73]
  };
  const base = palette[kind] || palette.asphalt;
  const vegetation = kind === "grass" || kind === "park";
  const street = kind === "asphalt";
  const hash = (x,y,k) => {
    let h = Math.imul(x + 391 * k, 374761393) ^ Math.imul(y + 127 * k, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  // Ruído contínuo periódico, para as bordas de cada padrão se encaixarem.
  const smooth = (x, y, grid, salt) => {
    const a = x / grid, b = y / grid, ix = Math.floor(a), iy = Math.floor(b);
    const fx = a - ix, fy = b - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const period = size / grid;
    const h = (xx, yy) => hash((xx + period) % period, (yy + period) % period, salt);
    const lo = h(ix,iy)*(1-u) + h(ix+1,iy)*u;
    const hi = h(ix,iy+1)*(1-u) + h(ix+1,iy+1)*u;
    return lo*(1-v)+hi*v;
  };
  const pixels = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const large = (smooth(x,y,64,3)-.5)*34;
    const medium = (smooth(x,y,16,7)-.5)*19;
    const fine = (hash(x,y,11)-.5)*27;
    const l = large + medium + fine;
    const o = (y*size+x)*4;
    const tint = vegetation ? (smooth(x,y,32,15)-.5)*18 : (smooth(x,y,32,17)-.5)*8;
    pixels.data[o] = Math.max(0,Math.min(255, base[0]+l+(vegetation ? tint : 0)));
    pixels.data[o+1] = Math.max(0,Math.min(255,base[1]+l+ (vegetation ? tint*1.9 : 0)));
    pixels.data[o+2] = Math.max(0,Math.min(255,base[2]+l-(vegetation ? tint*.5 : 0)));
    pixels.data[o+3] = 255;
  }
  g.putImageData(pixels,0,0);
  // Grânulos, folhas e pedrinhas não seguem uma grade artificial.
  let seed = kind.split("").reduce((a,c) => a*31+c.charCodeAt(0),13421) >>> 0;
  const rnd = () => {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const count = vegetation ? 880 : street ? 490 : 390;
  for (let i=0;i<count;i++) {
    const x=rnd()*size,y=rnd()*size,r=.3+rnd()*(vegetation?1.8:1.4);
    g.fillStyle = rnd() < .56 ? "rgba(22,24,18,.21)" : "rgba(205,185,151,.18)";
    g.beginPath();g.ellipse(x,y,r*(.6+rnd()),r*.5,rnd()*6.28,0,6.283);g.fill();
  }
  if (vegetation) {
    for (let i=0;i<850;i++) {
      const x=rnd()*size,y=rnd()*size;
      g.strokeStyle = rnd()<.5?"rgba(163,164,101,.18)":"rgba(17,42,23,.24)";
      g.lineWidth=.6+rnd()*.8;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+(rnd()-.5)*4,y-1-rnd()*4);g.stroke();
    }
    // Pequenas ilhas de terra e desgaste, sem elementos grandes repetidos.
    for(let i=0;i<13;i++) {
      const x=rnd()*size,y=rnd()*size;
      g.fillStyle = "rgba(93,78,53,.10)";
      g.beginPath();g.ellipse(x,y,8+rnd()*12,3+rnd()*6,rnd()*6.28,0,6.283);g.fill();
    }
  } else {
    for(let i=0;i<(street?20:13);i++) {
      let x=rnd()*size, y=rnd()*size;
      g.strokeStyle=street?"rgba(14,17,17,.31)":"rgba(18,20,19,.23)";
      g.lineWidth=.55+rnd()*.85;g.beginPath();g.moveTo(x,y);
      for(let n=0;n<2+Math.floor(rnd()*3);n++){
        x+=(rnd()-.3)*8;y+=(rnd()-.5)*7;g.lineTo(x,y);
      }g.stroke();
    }
    if (street) for(let i=0;i<7;i++){
      const x=rnd()*size,y=rnd()*size;
      g.fillStyle="rgba(25,26,22,.09)";
      g.beginPath();g.ellipse(x,y,11+rnd()*18,3+rnd()*8,rnd()*6.283,0,6.283);g.fill();
    }
  }
  return c;
}
// Desgaste de concreto com juntas irregulares e tonalidade neutra.
function wornConcrete(step) {
  return (g,size)=>{
    g.strokeStyle="rgba(26,30,27,.35)";g.lineWidth=1.6;
    for(let n=0;n<=size;n+=step){
      g.beginPath();g.moveTo(n+.5,0);g.lineTo(n+.5,size);g.stroke();
      g.beginPath();g.moveTo(0,n+.5);g.lineTo(size,n+.5);g.stroke();
    }
    g.strokeStyle="rgba(196,196,172,.12)";g.lineWidth=1;
    for(let n=0;n<size;n+=step){
      g.beginPath();g.moveTo(n+2,0);g.lineTo(n+2,size);g.stroke();
    }
    for(let i=0;i<52;i++){
      const x=Math.random()*size,y=Math.random()*size;
      g.fillStyle=Math.random()<.5?"rgba(29,35,31,.12)":"rgba(185,179,149,.14)";
      g.fillRect(x,y,1+Math.random()*5,1+Math.random()*3);
    }
  };
}

function initRender() {
  const P = (c) => ctx.createPattern(c, "repeat");
  PAT.asphalt = P(terrainTexture("asphalt"));
  PAT.lot = P(terrainTexture("lot"));
  // calçada de cerâmica azul-acinzentada, rachada e com folhas secas
  PAT.sidewalk = P(tex(192, "#646961", [["rgba(0,0,0,0.1)", 380, 1, 2], ["rgba(180,192,160,0.09)", 250, 1, 2]], wornConcrete(48)));
  PAT.grass = P(terrainTexture("grass"));
  PAT.park = P(terrainTexture("park"));
  PAT.dirt = P(terrainTexture("dirt"));
  PAT.plaza = P(tex(192, "#657068", [["rgba(0,0,0,0.13)", 420, 1, 2], ["rgba(180,190,166,0.08)", 300, 1, 2]], wornConcrete(32)));
  PAT.gravel = P(terrainTexture("gravel"));
  PAT.wood = P(tex(128, "#5e4630", [["rgba(0,0,0,0.12)", 300, 1, 2]], (g, s) => {
    for (let y = 0; y < s; y += 16) {
      g.fillStyle = `rgba(0,0,0,${0.06 + ((y / 16) % 3) * 0.04})`; g.fillRect(0, y, s, 16);
      g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, y, s, 1.5);
      const off = ((y / 16) * 37) % s; g.fillRect(off, y, 1.5, 16); g.fillRect((off + 64) % s, y, 1.5, 16);
    }
  }));
  PAT.tile = P(tex(64, "#b2b1a7", [["rgba(0,0,0,0.06)", 120, 1, 2]], (g) => {
    g.fillStyle = "rgba(0,0,0,0.08)"; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32);
    g.strokeStyle = "rgba(0,0,0,0.22)"; g.lineWidth = 1; g.strokeRect(0.5, 0.5, 32, 32); g.strokeRect(32.5, 32.5, 32, 32);
  }));
  PAT.carpet = P(tex(128, "#44495a", [["rgba(255,255,255,0.05)", 900, 1, 1], ["rgba(0,0,0,0.15)", 900, 1, 1]]));
  PAT.concrete = P(tex(256, "#55554f", [["rgba(0,0,0,0.15)", 700, 1, 3], ["rgba(255,255,255,0.05)", 400, 1, 2]], gridLines(128, "rgba(0,0,0,0.2)")));
  // luz e vinheta são do mundo: no tamanho da área vista pela câmera
  const VW = VIEW_W, VH = VIEW_H;
  lightC = document.createElement("canvas"); lightC.width = VW; lightC.height = VH; lctx = lightC.getContext("2d");
  vignetteC = document.createElement("canvas"); vignetteC.width = VW; vignetteC.height = VH;
  const v = vignetteC.getContext("2d"), g = v.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VH * 0.95);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.55)");
  v.fillStyle = g; v.fillRect(0, 0, VW, VH);
}

// =====================================================================
//  Cidade
// =====================================================================
function drawWorld() {
  const x0 = cam.x, y0 = cam.y;
  ctx.fillStyle = PAT.asphalt; ctx.fillRect(x0 - 20, y0 - 20, W + 40, H + 40);
  for (const b of world.blocks) if (inView(b.x, b.y, b.w, b.h, 10)) drawBlockGround(b);
  drawRoadMarks();
  ctx.fillStyle = PAT.sidewalk;
  for (const p of world.paths) if (inView(p.x, p.y, p.w, p.h)) ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.strokeStyle = "rgba(230,230,220,0.45)"; ctx.lineWidth = 2;
  for (const s of world.spaces) if (inView(s.x, s.y, s.w, s.h)) { ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x, s.y + s.h); ctx.moveTo(s.x + s.w, s.y); ctx.lineTo(s.x + s.w, s.y + s.h); ctx.stroke(); }
  for (const d of world.decals) if (inView(d.x - 30, d.y - 30, 60, 60)) drawDecal(d);
  drawBloodList(world.blood);
  if (world.shells) {
    ctx.fillStyle = "#a8862e";
    for (const s of world.shells) if (inView(s.x - 4, s.y - 4, 8, 8)) { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.globalAlpha = Math.min(1, s.t / 3000); ctx.fillRect(-2, -1, 4, 2); ctx.restore(); }
    ctx.globalAlpha = 1;
  }
  for (const p of world.props) if (inView(p.x - 60, p.y - 60, 120, 120)) drawProp(p);
  for (const f of world.fences) if (inView(f.x, f.y, f.w, f.h, 10)) drawFence(f);
  for (const l of world.lamps) if (inView(l.x - 10, l.y - 10, 20, 20)) drawLampPost(l);
  for (const o of world.loot.query(cam.x - 40, cam.y - 40, cam.x + W + 40, cam.y + H + 40)) if (o.kind !== "door" && o.kind !== "car" && !(o.kind === "dumpster" && modelOk("dumpster"))) drawLootObj(o);
  for (const c of world.corpses) if (inView(c.x, c.y, c.w, c.h, 20)) drawCorpse(c);
  for (const c of world.cars) if (inView(c.x, c.y, c.w, c.h, 20)) { carUnder(c); if (!carModel(c)) {
      if (lootSpotActive(c) && c.searchable) {
        ctx.save(); ctx.filter = LOOT_YELLOW_FILTER; drawCar(c); ctx.restore();
        drawLootQuestion(c, c.x + c.w / 2, c.y - 12);
      } else drawCar(c);
    } carOver(c); }  // furgões 3D: drawSortedScene
  for (const o of world.bodies) if (inView(o.x, o.y, o.w, o.h, 20)) drawBody(o);
  if (typeof drawEstruturasChao === "function") drawEstruturasChao();   // chão das estruturas 3D (base militar, bunkers)
  for (const b of world.buildings) if (inView(b.x, b.y, b.w, b.h, 20)) { if (b.hidden) drawDoor(b); else drawBuildingGround(b); } // paredes e telhado: drawTall()
  drawAreaEdges();
  drawSerralumeGate();
  drawSerralumeCard();
}
// bordas da área: com passagem mostram a cor e o nome da vizinha; sem passagem, escombros
function drawAreaEdges() {
  const c = world.cell, t = game.time;
  for (const [dx, dy, arrow] of [[0, -1, "▲"], [0, 1, "▼"], [-1, 0, "◀"], [1, 0, "▶"]]) {
    const n = cellAt(c.cx + dx, c.cy + dy), horiz = dy !== 0;
    const ex = dx < 0 ? 0 : dx > 0 ? WORLD_W - 8 : 0, ey = dy < 0 ? 0 : dy > 0 ? WORLD_H - 8 : 0;
    const ew = horiz ? WORLD_W : 8, eh = horiz ? 8 : WORLD_H;
    if (!inView(ex, ey, ew, eh, 60)) continue;
    if (!n) {
      ctx.fillStyle = "#1c1c1a"; ctx.fillRect(ex, ey, ew, eh);
      for (let i = 0; i < (horiz ? WORLD_W : WORLD_H); i += 46) {
        const x = horiz ? i : ex + (dx > 0 ? -10 : 2), y = horiz ? ey + (dy > 0 ? -10 : 2) : i;
        ctx.fillStyle = "#5a5852"; ctx.fillRect(x, y, horiz ? 40 : 16, horiz ? 16 : 40);
        ctx.fillStyle = "#c9a23a"; ctx.fillRect(x + (horiz ? 6 : 2), y + (horiz ? 2 : 6), horiz ? 8 : 12, horiz ? 12 : 8);
      }
      continue;
    }
    const RG = REGIONS[n.tier], locked = n.tier === 8 && player.level < GRAY_LEVEL;
    const col = RG.color === "#2a2a2e" ? "#6a6a74" : RG.color;
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t / 400);
    ctx.fillStyle = locked ? "#c0392b" : col;
    // passagem só nas pontas das ruas
    for (const [a, b] of horiz ? V_STREETS : H_STREETS) { if (horiz) ctx.fillRect(a, ey, b - a, eh); else ctx.fillRect(ex, a, ew, b - a); }
    ctx.globalAlpha = 1;
    const lx = horiz ? MID_X : dx < 0 ? 44 : WORLD_W - 44, ly = horiz ? (dy < 0 ? 34 : WORLD_H - 30) : MID_Y;
    const label = `${arrow} ${n.code} · ${RG.name}${locked ? ` · nível ${GRAY_LEVEL}` : ""}${n.boss ? " · ☠" : ""}`;
    ctx.font = `bold 13px ${FONT}`; const tw = ctx.measureText(label).width + 18;
    const bx = clamp(lx - tw / 2, 4, WORLD_W - tw - 4);
    ctx.fillStyle = "rgba(10,10,8,0.8)"; rr(bx, ly - 15, tw, 22, 8); ctx.fill();
    ctx.strokeStyle = locked ? "#c0392b" : col; ctx.lineWidth = 1.5; ctx.stroke();
    txt(label, bx + tw / 2, ly + 1, 13, locked ? "#ff8a6a" : "#e5e0c8", "center", true);
  }
}

function drawBlockGround(b) {
  // Marcas de poeira e terra nas bordas das ruas, sem bloquear o asfalto.
  // O desgaste desaparece suavemente no chão e não cria colisões.
  const edge = 22;
  if (inView(b.x - edge,b.y - edge,b.w + 2*edge,b.h + 2*edge)) {
    ctx.save();
    let grad = ctx.createLinearGradient(b.x-edge,0,b.x,0);
    grad.addColorStop(0,"rgba(28,29,24,0)");
    grad.addColorStop(1,"rgba(31,34,25,.25)");
    ctx.fillStyle=grad;ctx.fillRect(b.x-edge,b.y,edge,b.h);
    grad=ctx.createLinearGradient(b.x+b.w,0,b.x+b.w+edge,0);
    grad.addColorStop(0,"rgba(31,34,25,.25)");
    grad.addColorStop(1,"rgba(28,29,24,0)");
    ctx.fillStyle=grad;ctx.fillRect(b.x+b.w,b.y,edge,b.h);
    grad=ctx.createLinearGradient(0,b.y-edge,0,b.y);
    grad.addColorStop(0,"rgba(28,29,24,0)");
    grad.addColorStop(1,"rgba(31,34,25,.25)");
    ctx.fillStyle=grad;ctx.fillRect(b.x,b.y-edge,b.w,edge);
    grad=ctx.createLinearGradient(0,b.y+b.h,0,b.y+b.h+edge);
    grad.addColorStop(0,"rgba(31,34,25,.25)");
    grad.addColorStop(1,"rgba(28,29,24,0)");
    ctx.fillStyle=grad;ctx.fillRect(b.x,b.y+b.h,b.w,edge);
    ctx.restore();
  }
  ctx.fillStyle = PAT.sidewalk; ctx.fillRect(b.x, b.y, b.w, b.h);
  // Guia da calçada em relevo, com desgaste de borda.
  ctx.strokeStyle = "rgba(23,27,23,.74)";ctx.lineWidth=4;
  ctx.strokeRect(b.x+1,b.y+1,b.w-2,b.h-2);
  ctx.strokeStyle = "rgba(182,185,160,.50)";ctx.lineWidth=1.5;
  ctx.strokeRect(b.x+3,b.y+3,b.w-6,b.h-6);
  ctx.fillStyle = isSerralumeScenery() ? serralumeGroundPattern(b.ground) : PAT[b.ground]; ctx.fillRect(b.x + SIDEWALK, b.y + SIDEWALK, b.w - 2 * SIDEWALK, b.h - 2 * SIDEWALK);
  ctx.strokeStyle = "rgba(0,0,0,0.34)"; ctx.lineWidth = 2;
  ctx.strokeRect(b.x + SIDEWALK, b.y + SIDEWALK, b.w - 2 * SIDEWALK, b.h - 2 * SIDEWALK);
}

function drawRoadMarks() {
  const [hy0, hy1] = H_STREETS[1], [vx0, vx1] = V_STREETS[1];
  // faixa amarela das ruas do meio (cortada no cruzamento)
  ctx.fillStyle = "rgba(214,190,100,0.7)";
  for (let x = 10; x < WORLD_W; x += 70) if (x + 36 < vx0 - 34 || x > vx1 + 34) ctx.fillRect(x, MID_Y - 2, 36, 4);
  for (let y = 10; y < WORLD_H; y += 70) if (y + 36 < hy0 - 34 || y > hy1 + 34) ctx.fillRect(MID_X - 2, y, 4, 36);
  // faixas de pedestre no cruzamento
  ctx.fillStyle = "rgba(225,225,215,0.5)";
  for (let x = vx0 + 8; x < vx1 - 12; x += 20) { ctx.fillRect(x, hy0 - 30, 11, 24); ctx.fillRect(x, hy1 + 6, 11, 24); }
  for (let y = hy0 + 10; y < hy1 - 12; y += 20) { ctx.fillRect(vx0 - 30, y, 24, 11); ctx.fillRect(vx1 + 6, y, 24, 11); }
  // linha branca nas ruas da borda
  ctx.fillStyle = "rgba(230,230,220,0.3)";
  for (let x = 10; x < WORLD_W; x += 64) { ctx.fillRect(x, 1, 30, 2); ctx.fillRect(x, WORLD_H - 3, 30, 2); }
  for (let y = 10; y < WORLD_H; y += 64) { ctx.fillRect(1, y, 2, 30); ctx.fillRect(WORLD_W - 3, y, 2, 30); }
}

function drawDecal(d) {
  ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.scale(d.s, d.s);
  if (d.type === "crack") {
    ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0);
    for (const [x, y] of d.pts) ctx.lineTo(x, y);
    ctx.stroke();
  } else if (d.type === "oil") { ctx.fillStyle = "rgba(0,0,0,0.3)"; ellipse(0, 0, 16, 9); ellipse(9, 4, 8, 5); }
  else if (d.type === "manhole") {
    ctx.fillStyle = "#262729"; circle(0, 0, 13); ctx.strokeStyle = "#45464a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.283); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
  } else if (d.type === "debris") { ctx.fillStyle = "#5a5852"; ctx.fillRect(-6, -3, 7, 5); ctx.fillRect(3, 2, 5, 4); ctx.fillStyle = "#3e3c37"; ctx.fillRect(-2, 4, 4, 3); }
  else { ctx.fillStyle = "rgba(220,215,200,0.55)"; ctx.fillRect(-5, -4, 10, 8); }
  ctx.restore();
}
function drawBloodList(list) {
  for (const b of list) {
    if (!game.inside && !inView(b.x - 20, b.y - 20, 40, 40)) continue;
    ctx.fillStyle = `rgba(${b.c || "95,8,8"},${b.a})`;
    for (const [dx, dy, r] of b.pts) circle(b.x + dx, b.y + dy, r);
  }
}
function drawLampPost(l) {
  // Base exata do poste, sem sombra deslocada pelo chão.
  ctx.fillStyle = "#26292b"; circle(l.x, l.y, l.big ? 4 : 3);
  ctx.fillStyle = "#666a6b"; circle(l.x, l.y, l.big ? 2 : 1.5);
}
function drawFence(f) {
  ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(f.x + 3, f.y + 3, f.w, f.h);
  ctx.fillStyle = "#4d5a50"; ctx.fillRect(f.x, f.y, f.w, f.h);
  ctx.strokeStyle = "rgba(170,190,170,0.35)"; ctx.lineWidth = 1;
  const horiz = f.w > f.h;
  for (let i = 0; i < (horiz ? f.w : f.h); i += 6) {
    ctx.beginPath();
    if (horiz) { ctx.moveTo(f.x + i, f.y); ctx.lineTo(f.x + i + 4, f.y + f.h); } else { ctx.moveTo(f.x, f.y + i); ctx.lineTo(f.x + f.w, f.y + i + 4); }
    ctx.stroke();
  }
  ctx.fillStyle = "#2a2f2b";
  for (let i = 0; i <= (horiz ? f.w : f.h); i += 60) { if (horiz) ctx.fillRect(f.x + i - 2, f.y - 2, 5, f.h + 4); else ctx.fillRect(f.x - 2, f.y + i - 2, f.w + 4, 5); }
}
function drawProp(p) {
  if (p.hidden) return;                 // virou ruína 3D
  if (p.type === "fountain") {
    ctx.fillStyle = "rgba(0,0,0,0.35)"; circle(p.x + 5, p.y + 5, p.r);
    ctx.fillStyle = "#8a877c"; circle(p.x, p.y, p.r);
    ctx.fillStyle = "#2f5468"; circle(p.x, p.y, p.r - 7);
    ctx.strokeStyle = `rgba(160,210,230,${0.25 + 0.15 * Math.sin(game.time / 400)})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 12 + ((game.time / 60) % 22), 0, 6.283); ctx.stroke();
    ctx.fillStyle = "#9a978c"; circle(p.x, p.y, 9);
  } else if (p.type === "bench") {
    const w = p.v ? 12 : 44, h = p.v ? 44 : 12;
    if (drawModel(p.v ? "bench_90" : "bench", p.x + w / 2, p.y + h / 2, 26)) return;   // banco 3D
    ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(p.x + 3, p.y + 3, w, h);
    ctx.fillStyle = "#6b4a2b"; ctx.fillRect(p.x, p.y, w, h);
    ctx.fillStyle = "#4a3220";
    for (let i = 3; i < (p.v ? h : w); i += 8) { if (p.v) ctx.fillRect(p.x, p.y + i, w, 2); else ctx.fillRect(p.x + i, p.y, 2, h); }
  } else if (p.type === "rubble") {
    const R = mulberry(p.seed);
    for (let i = 0; i < 12; i++) {
      const x = p.x + (R() - 0.5) * 70 * p.s, y = p.y + (R() - 0.5) * 50 * p.s, s = 4 + R() * 10;
      ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(x + 2, y + 2, s, s * 0.7);
      ctx.fillStyle = pick(["#6a675e", "#57544c", "#7a5a45"], R); ctx.fillRect(x, y, s, s * 0.7);
    }
  } else if (p.type === "sandbags") {
    for (let i = 0; i < p.w; i += 12) { ctx.fillStyle = "rgba(0,0,0,0.3)"; ellipse(p.x + i + 7, p.y + 9, 7, 5); ctx.fillStyle = "#a8996a"; ellipse(p.x + i + 6, p.y + 7, 7, 5); }
  } else if (p.type === "flag") {
    ctx.fillStyle = "#222"; circle(p.x, p.y, 3);
    const wv = Math.sin(game.time / 300) * 3;
    poly([[p.x, p.y], [p.x + 26, p.y - 6 + wv], [p.x + 24, p.y + 10 + wv], [p.x, p.y + 12]], "#3f8a5a");
  } else if (p.type === "crates") {
    ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(p.x + 3, p.y + 3, 22, 22);
    ctx.fillStyle = "#7a5a35"; ctx.fillRect(p.x, p.y, 22, 22);
    ctx.strokeStyle = "#4a3220"; ctx.lineWidth = 2; ctx.strokeRect(p.x, p.y, 22, 22);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 22, p.y + 22); ctx.stroke();
  }
}

function drawLootObj(o) {
  const active = lootSpotActive(o);
  if (active) { ctx.save(); ctx.filter = LOOT_YELLOW_FILTER; }
  drawLootObjBase(o);
  if (active) {
    ctx.restore();
    drawLootQuestion(o, o.x + o.w / 2, o.y - 12);
  }
}
function drawLootObjBase(o) {
  const op = o.opened;
  if (o.kind === "trash") {
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(o.x + 2, o.y + 3, o.w, o.h);
    ctx.fillStyle = op ? "#2d3a2d" : "#3d6a4a"; rr(o.x, o.y, o.w, o.h, 3); ctx.fill();
    ctx.fillStyle = op ? "#5d6560" : "#9aa5a0"; ctx.fillRect(o.x - 1, o.y - 2, o.w + 2, 4);
  } else if (o.kind === "dumpster") {
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(o.x + 4, o.y + 4, o.w, o.h);
    ctx.fillStyle = op ? "#2a3d33" : "#2f6a4a"; ctx.fillRect(o.x, o.y, o.w, o.h);
    ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(o.x, o.y + o.h / 2 - 1, o.w, 2);
    ctx.strokeStyle = "#1a2a20"; ctx.lineWidth = 2; ctx.strokeRect(o.x, o.y, o.w, o.h);
  } else if (o.kind === "crate") {
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(o.x + 3, o.y + 3, o.w, o.h);
    ctx.fillStyle = op ? "#5a4530" : "#8a6a40"; ctx.fillRect(o.x, o.y, o.w, o.h);
    ctx.strokeStyle = "#4a3220"; ctx.lineWidth = 2; ctx.strokeRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2);
    ctx.beginPath(); ctx.moveTo(o.x + 2, o.y + 2); ctx.lineTo(o.x + o.w - 2, o.y + o.h - 2); ctx.moveTo(o.x + o.w - 2, o.y + 2); ctx.lineTo(o.x + 2, o.y + o.h - 2); ctx.stroke();
  } else if (o.kind === "chest") drawChest(o);
}
function drawChest(c) {
  ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(c.x + 3, c.y + 3, c.w, c.h);
  ctx.fillStyle = c.opened ? "#4a3524" : "#8a5a2b"; ctx.fillRect(c.x, c.y, c.w, c.h);
  ctx.fillStyle = c.opened ? "#3a2818" : "#a06a35"; ctx.fillRect(c.x, c.y, c.w, 7);
  ctx.strokeStyle = "#2b1a0e"; ctx.lineWidth = 2; ctx.strokeRect(c.x, c.y, c.w, c.h);
  ctx.beginPath(); ctx.moveTo(c.x, c.y + 7); ctx.lineTo(c.x + c.w, c.y + 7); ctx.stroke();
  if (!c.opened) { ctx.fillStyle = "#d4af37"; ctx.fillRect(c.x + c.w / 2 - 3, c.y + 4, 6, 7); }
}
function drawCorpse(c) {
  const active = lootSpotActive(c);
  const kind = c.bossId === "santa_natal" ? "santa" : c.table === "alce_natal" ? "alce" : null;
  const bug = !!BOSSES[c.bossId]?.bug;
  if (active) { ctx.save(); if (!kind && !bug && c.table !== "boss") ctx.filter = LOOT_YELLOW_FILTER; }
  if (kind) drawChristmasCorpse(c, kind);
  else if (BOSSES[c.bossId]?.model) { if (!drawSerralumeModel(c, true)) drawCorpseBase(c); }
  else if (bug) { if (!drawBugCorpse(c)) drawCorpseBase(c); }
  else drawCorpseBase(c);
  if (active) {
    ctx.restore();
    drawLootQuestion(c, c.x + c.w / 2, c.y - 12);
  }
}
function drawCorpseBase(c) {
  if (c.bossId === "ceifador") {
    const age = Number.isFinite(c.deathTime) ? Math.max(0, game.time - c.deathTime) : 900;
    if (drawReaperFrame(c.x + c.w / 2, c.y + c.h / 2, c.ang || 0, "fall", Math.min(8, Math.floor(age / 100)))) return;
  }
  if (c.table === "boss" && drawFallenBoss(c)) return;
  if (c.dsheet && typeof drawZombieDeath === "function" && drawZombieDeath(c)) return;
  ctx.save(); ctx.translate(c.x + c.w / 2, c.y + c.h / 2); ctx.rotate(c.ang);
  const s = c.w / 26;
  ctx.fillStyle = "rgba(80,6,6,0.5)"; ellipse(2, 2, 19 * s, 13 * s);
  ctx.strokeStyle = c.skin || "#7a9c55"; ctx.lineWidth = 4 * s; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(0, -6 * s); ctx.lineTo(-10 * s, -14 * s); ctx.moveTo(0, 6 * s); ctx.lineTo(8 * s, 13 * s); ctx.stroke();
  ctx.fillStyle = c.opened ? shade(c.cloth || "#4a5e38", -0.4) : c.cloth || "#4a5e38"; ellipse(0, 0, 12 * s, 8 * s);
  ctx.fillStyle = c.skin || "#7a9c55"; circle(13 * s, 1 * s, 6 * s);
  ctx.restore();
}

function drawCar(c) {
  const L = Math.max(c.w, c.h), S = Math.min(c.w, c.h);
  ctx.save(); ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
  ctx.rotate((c.vert ? 0 : Math.PI / 2) + c.rot + (c.dir ? Math.PI : 0));
  ctx.fillStyle = "rgba(0,0,0,0.4)"; rr(-S / 2 + 4, -L / 2 + 6, S, L, 8); ctx.fill();
  ctx.fillStyle = "#111";
  for (const wy of [-L / 2 + 10, L / 2 - 24]) { ctx.fillRect(-S / 2 - 3, wy, 5, 14); ctx.fillRect(S / 2 - 2, wy, 5, 14); }
  ctx.fillStyle = c.c1; rr(-S / 2, -L / 2, S, L, 8); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.1)"; rr(-S / 2 + 2, -L / 2 + 3, S / 2 - 2, L - 6, 6); ctx.fill();
  ctx.fillStyle = c.wreck ? "#141414" : "#1f2d38"; rr(-S / 2 + 4, -L / 2 + 14, S - 8, 15, 3); ctx.fill();
  ctx.fillStyle = c.c2; rr(-S / 2 + 5, -L / 2 + 31, S - 10, L - 60, 4); ctx.fill();
  ctx.fillStyle = c.wreck ? "#141414" : "#1f2d38"; rr(-S / 2 + 5, L / 2 - 27, S - 10, 11, 3); ctx.fill();
  ctx.fillStyle = "rgba(160,200,230,0.18)"; ctx.fillRect(-S / 2 + 6, -L / 2 + 16, 6, 11);
  ctx.fillStyle = c.wreck ? "#555" : "#f0e29a"; ctx.fillRect(-S / 2 + 3, -L / 2 + 1, 7, 3); ctx.fillRect(S / 2 - 10, -L / 2 + 1, 7, 3);
  ctx.fillStyle = "#8a1a1a"; ctx.fillRect(-S / 2 + 3, L / 2 - 4, 7, 3); ctx.fillRect(S / 2 - 10, L / 2 - 4, 7, 3);
  if (c.wreck) {
    ctx.strokeStyle = "rgba(220,220,220,0.4)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-4, -L / 2 + 16); ctx.lineTo(4, -L / 2 + 26); ctx.moveTo(0, -L / 2 + 15); ctx.lineTo(-6, -L / 2 + 27); ctx.stroke();
    ctx.fillStyle = "rgba(120,60,20,0.5)"; circle(4, 6, 5); circle(-6, -10, 3);
  }
  ctx.restore();
}

function drawBuilding(b) {
  ctx.fillStyle = "rgba(0,0,0,0.38)"; ctx.fillRect(b.x + 10, b.y + 10, b.w, b.h);
  ctx.fillStyle = shade(b.color, -0.5); ctx.fillRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4);
  if (b.roof === "pitched") drawPitched(b); else drawFlat(b);
  drawDoor(b);
}
// Padrão de telhas feito uma única vez e reaproveitado em todas as casas.
// Sem imagens externas: combina com a iluminação dinâmica, sem downloads.
let HOUSE_ROOF_TEX = null;
function houseRoofPattern() {
  if (HOUSE_ROOF_TEX) return HOUSE_ROOF_TEX;
  const tile = document.createElement("canvas");
  tile.width = 72; tile.height = 48;
  const g = tile.getContext("2d");
  for (let row = 0; row < 6; row++) {
    const y = row * 8, offset = (row % 2) * 12;
    g.strokeStyle = "rgba(29,17,15,0.33)"; g.lineWidth = 1.25;
    g.beginPath(); g.moveTo(0, y + 7.5); g.lineTo(72, y + 7.5); g.stroke();
    g.strokeStyle = "rgba(246,195,146,0.15)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, y + 1); g.lineTo(72, y + 1); g.stroke();
    for (let x = -24 + offset; x <= 72; x += 24) {
      g.strokeStyle = "rgba(24,14,13,0.31)";
      g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x, y + 7); g.stroke();
      const n = (row * 31 + x * 19 + 931) >>> 0;
      if (n % 5 === 0) {
        g.fillStyle = "rgba(248,210,174,0.12)";
        g.fillRect(x + 3, y + 2, 13, 1);
      }
      if (n % 7 === 0) {
        g.fillStyle = "rgba(17,22,18,0.16)";
        g.fillRect(x + 5, y + 4, 11, 2);
      }
    }
  }
  // Manchas e riscos de desgaste, sem granulação excessiva.
  let seed = 3243185;
  for (let i = 0; i < 65; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = seed % 72;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const y = seed % 48;
    g.fillStyle = i % 3 ? "rgba(39,27,20,0.18)" : "rgba(238,202,166,0.19)";
    g.fillRect(x, y, 1 + (i % 3), 1);
  }
  HOUSE_ROOF_TEX = ctx.createPattern(tile, "repeat");
  return HOUSE_ROOF_TEX;
}
function drawPitched(b) {
  const horiz = b.w >= b.h, L = horiz ? b.w : b.h, S = horiz ? b.h : b.w;
  const rc = isSerralumeScenery() && b.type === "casa" ? "#404959" : typeof roofColor === "function" ? roofColor(b) : b.color;
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  if (!horiz) ctx.rotate(Math.PI / 2);
  const hl = L / 2, hs = S / 2, inset = Math.min(hs * 0.82, hl * 0.67);
  // Beiral de madeira/zinco escuro avançando além das paredes.
  ctx.fillStyle = "rgba(14,13,12,0.72)"; ctx.fillRect(-hl - 4, -hs - 4, L + 8, S + 8);
  ctx.fillStyle = shade(rc, -0.58); ctx.fillRect(-hl - 2, -hs - 2, L + 4, S + 4);
  const facets = [
    { p: [[-hl,-hs],[hl,-hs],[hl-inset,0],[-hl+inset,0]], c: shade(rc, 0.13), a: 0.78 },
    { p: [[-hl,hs],[hl,hs],[hl-inset,0],[-hl+inset,0]], c: shade(rc,-0.27), a: 0.56 },
    { p: [[-hl,-hs],[-hl+inset,0],[-hl,hs]], c: shade(rc,-0.11), a: 0.61 },
    { p: [[hl,-hs],[hl-inset,0],[hl,hs]], c: shade(rc,-0.07), a: 0.63 }
  ];
  const pattern = isSerralumeScenery() && b.type === "casa" ? serralumeSlatePattern() : houseRoofPattern();
  for (const facet of facets) {
    poly(facet.p, facet.c);
    if (pattern) {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(facet.p[0][0], facet.p[0][1]);
      for (let i = 1; i < facet.p.length; i++) ctx.lineTo(facet.p[i][0], facet.p[i][1]);
      ctx.closePath(); ctx.clip();
      ctx.globalAlpha = facet.a;
      ctx.fillStyle = pattern;
      ctx.fillRect(-hl, -hs, L, S);
      ctx.restore();
    }
  }
  // Cantoneiras, beirais e cumeeira realçados, sem contornos chapados.
  ctx.strokeStyle = "rgba(12,10,10,0.68)"; ctx.lineWidth = 4.2;
  ctx.strokeRect(-hl, -hs, L, S);
  ctx.strokeStyle = "rgba(235,180,122,0.28)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-hl + 2, -hs + 2); ctx.lineTo(hl - 2, -hs + 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-hl + 2, hs - 2); ctx.lineTo(hl - 2, hs - 2); ctx.stroke();
  ctx.strokeStyle = shade(rc, -0.56); ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-hl + inset, 0); ctx.lineTo(hl - inset, 0); ctx.stroke();
  ctx.strokeStyle = "rgba(218,163,118,0.5)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-hl + inset, -1.3); ctx.lineTo(hl - inset, -1.3); ctx.stroke();
  for (let x = -hl + inset + 4; x < hl - inset - 3; x += 10) {
    ctx.strokeStyle = "rgba(40,25,20,0.4)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, -2.6); ctx.lineTo(x + 2, 1.5); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(37,22,20,0.5)"; ctx.lineWidth = 2.8;
  for (const x of [-hl, hl]) {
    const toward = x < 0 ? -hl + inset : hl - inset;
    ctx.beginPath(); ctx.moveTo(x, -hs); ctx.lineTo(toward, 0); ctx.lineTo(x, hs); ctx.stroke();
  }
  // Lodo e pequenos remendos envelhecidos, determinísticos por residência.
  ctx.save(); ctx.beginPath(); ctx.rect(-hl, -hs, L, S); ctx.clip();
  for (let i = 0; i < 13; i++) {
    const rx = -hl + 8 + (L - 16) * bHash(b, 300 + i);
    const ry = -hs + 5 + (S - 10) * bHash(b, 350 + i);
    const rad = 2 + bHash(b, 395 + i) * 6;
    ctx.fillStyle = i % 3 === 0 ? "rgba(32,45,29,0.22)" : "rgba(29,23,21,0.16)";
    ctx.beginPath(); ctx.ellipse(rx, ry, rad * 1.6, rad * 0.65, 0.18, 0, Math.PI * 2); ctx.fill();
  }
  // Alguns telhados têm uma manta de remendo de piche/metal.
  if (bHash(b, 450) < 0.33) {
    const px = (bHash(b, 451) - 0.5) * L * 0.42, py = hs * (0.23 + bHash(b, 452) * 0.24);
    ctx.fillStyle = "rgba(35,36,34,0.68)"; ctx.fillRect(px - 13, py - 6, 26, 12);
    ctx.strokeStyle = "rgba(146,151,146,0.4)"; ctx.lineWidth = 1; ctx.strokeRect(px - 12, py - 5, 24, 10);
  }
  ctx.restore();
  // Antena enferrujada em algumas casas; fica só no telhado.
  if (bHash(b, 471) < 0.31 && L > 100) {
    const ax = hl * 0.55, ay = -hs * 0.45;
    ctx.strokeStyle = "rgba(23,24,23,0.65)"; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(ax, ay + 2); ctx.lineTo(ax, ay - 22); ctx.stroke();
    ctx.strokeStyle = "rgba(155,155,149,0.85)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(ax - 11, ay - 16); ctx.lineTo(ax + 11, ay - 16);
    ctx.moveTo(ax - 6, ay - 9); ctx.lineTo(ax + 6, ay - 9); ctx.stroke();
    ctx.fillStyle = "#514b47"; ctx.beginPath(); ctx.arc(ax, ay - 22, 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Chaminé curta com profundidade, sujeira e abertura de fumaça.
  const d = b.details && b.details[0];
  if (d) {
    const x = b.x + d.x, y = b.y + d.y;
    ctx.fillStyle = "rgba(5,4,4,0.38)"; ctx.fillRect(x + 5, y + 6, 14, 13);
    ctx.fillStyle = "#493c37"; ctx.fillRect(x + 1, y + 1, 13, 13);
    ctx.fillStyle = "#876858"; ctx.fillRect(x, y - 3, 13, 11);
    ctx.fillStyle = "#40312c"; ctx.fillRect(x - 2, y - 4, 17, 4);
    ctx.fillStyle = "#161615"; ctx.fillRect(x + 2, y - 3, 9, 4);
    ctx.strokeStyle = "rgba(211,177,149,0.25)"; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(x + 2, y + 4); ctx.lineTo(x + 11, y + 4);
    ctx.moveTo(x + 2, y + 8); ctx.lineTo(x + 11, y + 8); ctx.stroke();
  }
}
function drawFlat(b) {
  ctx.fillStyle = shade(b.color, -0.08); ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.globalAlpha = 0.35; ctx.fillStyle = PAT.gravel; ctx.fillRect(b.x + 6, b.y + 6, b.w - 12, b.h - 12); ctx.globalAlpha = 1;
  ctx.strokeStyle = shade(b.color, 0.2); ctx.lineWidth = 5; ctx.strokeRect(b.x + 2.5, b.y + 2.5, b.w - 5, b.h - 5);
  ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 2; ctx.strokeRect(b.x + 6, b.y + 6, b.w - 12, b.h - 12);
  ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
  if (!b.safe) for (const d of b.details) {
    if (d.x + d.s > b.w - 8 || d.y + d.s > b.h - 8) continue;
    const x = b.x + d.x, y = b.y + d.y, s = d.s;
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(x + 4, y + 4, s, s);
    ctx.fillStyle = "#8a8d90"; ctx.fillRect(x, y, s, s);
    ctx.fillStyle = "#3a3c3e"; circle(x + s / 2, y + s / 2, s * 0.36);
    ctx.strokeStyle = "#6a6d70"; ctx.lineWidth = 1.5; ctx.beginPath();
    const a = game.time / 120;
    for (let i = 0; i < 3; i++) { const t = a + (i * 2.094); ctx.moveTo(x + s / 2, y + s / 2); ctx.lineTo(x + s / 2 + Math.cos(t) * s * 0.33, y + s / 2 + Math.sin(t) * s * 0.33); }
    ctx.stroke();
  }
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  if (b.def.cross) {
    const s = Math.min(b.w, b.h) * 0.16;
    ctx.fillStyle = "#f0f0ea"; circle(cx, cy, s * 1.9);
    ctx.fillStyle = b.def.cross; ctx.fillRect(cx - s * 0.4, cy - s * 1.3, s * 0.8, s * 2.6); ctx.fillRect(cx - s * 1.3, cy - s * 0.4, s * 2.6, s * 0.8);
  }
  if (b.def.sign) {
    const sy = b.facing === "up" ? b.y + 20 : b.y + b.h - 20;
    ctx.font = `bold 13px ${FONT}`; const tw = ctx.measureText(b.def.sign).width + 16;
    ctx.fillStyle = "rgba(10,10,10,0.75)"; rr(cx - tw / 2, sy - 11, tw, 20, 4); ctx.fill();
    txt(b.def.sign, cx, sy + 4, 13, b.def.signColor, "center", true);
  }
  if (b.safe) {
    ctx.strokeStyle = "rgba(240,240,220,0.5)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, 52, 0, 6.283); ctx.stroke();
    txt("H", cx, cy + 16, 46, "rgba(240,240,220,0.5)", "center", true);
    ctx.font = `bold 16px ${FONT}`; const tw = ctx.measureText(b.name).width + 20;
    ctx.fillStyle = "rgba(10,30,15,0.85)"; rr(cx - tw / 2, b.y + b.h - 34, tw, 24, 5); ctx.fill();
    txt(b.name.toUpperCase(), cx, b.y + b.h - 17, 16, "#8fe0a8", "center", true);
  }
}
function drawDoor(b) {
  if (b.noDoor) return;
  const d = b.door, up = b.facing === "up";
  if (b.type === "casa") {
    // Varanda/soleira de entrada com dois degraus gastos.
    const py = up ? d.y - 15 : d.y + d.h + 2;
    ctx.fillStyle = "rgba(7,7,6,0.32)"; ctx.fillRect(d.x - 11 + 3, py + 3, d.w + 22, 14);
    ctx.fillStyle = "#77746b"; ctx.fillRect(d.x - 11, py, d.w + 22, 11);
    ctx.fillStyle = "#99978d"; ctx.fillRect(d.x - 8, py + 2, d.w + 16, 3);
    ctx.fillStyle = "#555750"; ctx.fillRect(d.x - 14, up ? py - 4 : py + 10, d.w + 28, 4);
    if (isNight() && bHash(b, 513) < 0.36) {
      const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
      const light = ctx.createRadialGradient(cx, cy, 1, cx, cy, 27);
      light.addColorStop(0, "rgba(255,216,140,0.28)");
      light.addColorStop(1, "rgba(255,205,126,0)");
      ctx.fillStyle = light; ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fillRect(d.x - 3, d.y - 1, d.w + 6, d.h + 2);
  if (b.enter) {
    const searched = b.interior && !b.safe && b.interior.every((f) => f.opened || f.searchable === false || f.kind !== "furniture");
    ctx.fillStyle = b.safe ? "#2f6a46" : searched ? "#3a3a36" : "#5a3a1e"; ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.fillStyle = "#d4af37"; ctx.fillRect(d.x + d.w - 8, d.y + d.h / 2 - 1.5, 3, 3);
    ctx.fillStyle = "rgba(200,200,190,0.35)"; ctx.fillRect(d.x - 4, up ? d.y - 5 : d.y + d.h + 1, d.w + 8, 4);
  } else {
    ctx.fillStyle = "#3a2a1a"; ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.strokeStyle = "#8a6a45"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.w, d.y + d.h); ctx.moveTo(d.x + d.w, d.y); ctx.lineTo(d.x, d.y + d.h); ctx.stroke();
  }
}
function drawCanopies() {
  for (const t of world.trees) {
    if (!inView(t.x - t.r * 1.5, t.y - t.r * 1.5, t.r * 3, t.r * 3)) continue;
    const under = Math.hypot(player.x - t.x, player.y - t.y) < t.r * 1.1;
    ctx.globalAlpha = under ? 0.4 : 0.95;
    ctx.fillStyle = "rgba(0,0,0,0.3)"; circle(t.x + 10, t.y + 10, t.r);
    const base = t.tone < 0.5 ? "#26401f" : "#2e4524";
    ctx.fillStyle = base; circle(t.x, t.y, t.r * 0.9);
    ctx.fillStyle = shade(base, 0.12);
    for (const l of t.lobes) circle(t.x + l.dx, t.y + l.dy, l.r);
    ctx.fillStyle = shade(base, 0.3);
    for (const l of t.lobes) circle(t.x + l.dx - l.r * 0.25, t.y + l.dy - l.r * 0.25, l.r * 0.45);
  }
  ctx.globalAlpha = 1;
}

// =====================================================================
//  Interior
// =====================================================================
function drawInterior() {
  const h = game.inside, IWd = h.iw || W, IHd = h.ih || H, lvl = h.level | 0;
  ctx.fillStyle = PAT[h.safe ? "concrete" : h.def.floor]; ctx.fillRect(0, 0, IWd, IHd);
  // cômodos das casas: piso de azulejo no banheiro e na cozinha, nome do cômodo bem apagado no chão
  if (h.rooms) for (const r of h.rooms) {
    if (r.floor) { ctx.fillStyle = PAT[r.floor]; ctx.fillRect(r.x, r.y, r.w, r.h); }
    if (r.tint) {
      ctx.save();
      ctx.fillStyle = r.tint; ctx.globalAlpha = 0.1;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 0.46;
      ctx.fillRect(r.door.x, r.door.y + 6, r.door.w, 3);
      ctx.fillRect(r.door.x, r.door.y + 12, r.door.w, 2);
      txt(r.name.toUpperCase(), r.x + r.w / 2, r.y + r.h / 2 + 9, 21, r.tint, "center", true);
      ctx.restore();
    } else txt(r.name.toUpperCase(), r.x + r.w / 2, r.y + r.h / 2 + 9, 26, "rgba(255,255,255,0.05)", "center", true);
  }
  if (h.rug) {
    ctx.fillStyle = h.rug.c; ctx.globalAlpha = 0.75; ctx.fillRect(h.rug.x, h.rug.y, h.rug.w, h.rug.h);
    ctx.strokeStyle = "rgba(230,200,140,0.35)"; ctx.lineWidth = 3; ctx.strokeRect(h.rug.x + 8, h.rug.y + 8, h.rug.w - 16, h.rug.h - 16); ctx.globalAlpha = 1;
  }
  if (h.safe) {
    ctx.fillStyle = "rgba(60,120,80,0.12)"; ctx.fillRect(40, 40, IWd - 80, IHd - 80);
    txt(h.name.toUpperCase(), IWd / 2, IHd / 2 + 10, 40, "rgba(200,230,200,0.08)", "center", true);
  } else if (!h.rooms && h.levels && (h.levels.length > 1 || buildingFloors(h) > 1)) {
    txt(floorName(h, lvl).toUpperCase(), IWd / 2, IHd / 2 + 14, 46, "rgba(255,255,255,0.05)", "center", true);
  }
  drawBloodList(h.decals);
  const wc = h.safe ? "#2c332e" : shade(h.color, -0.55);
  ctx.fillStyle = wc;
  ctx.fillRect(0, 0, IWd, 40); ctx.fillRect(0, IHd - 40, IWd, 40); ctx.fillRect(0, 0, 40, IHd); ctx.fillRect(IWd - 40, 0, 40, IHd);
  ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fillRect(40, 40, IWd - 80, 10); ctx.fillRect(40, 40, 10, IHd - 80);
  ctx.strokeStyle = "rgba(255,255,255,0.08)"; ctx.lineWidth = 2; ctx.strokeRect(40, 40, IWd - 80, IHd - 80);
  // janelas (o bunker é subterrâneo: sem janelas nos subsolos) — com paredes altas ficam na face da parede
  if (!INTERIOR_TALL_WALLS && !(h.def.under && lvl > 0)) {
    const sky = isNight() ? "#1c2a3a" : "#8fb3c9";
    for (let x = 150; x < IWd - 200; x += 270) {
      if (x + 120 > IWd - 220 && lvl < buildingFloors(h) - 1) break;
      ctx.fillStyle = "#2a2a2a"; ctx.fillRect(x - 3, 9, 126, 22);
      ctx.fillStyle = sky; ctx.fillRect(x, 12, 120, 16);
      ctx.fillStyle = "#2a2a2a"; ctx.fillRect(x + 58, 12, 4, 16);
    }
  }
  if (lvl === 0) {
    ctx.fillStyle = "#5a3a1e"; ctx.fillRect(IWd / 2 - 50, IHd - 40, 100, 40);
    ctx.fillStyle = "#3a2410"; ctx.fillRect(IWd / 2 - 1, IHd - 40, 2, 40);
    if (fieldShelterActive()) {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i % 2 ? "#6d6551" : "#514c41";
        ctx.fillRect(IWd / 2 - 53, IHd - 38 + i * 11, 106, 7);
      }
    }
    txt(fieldShelterActive() ? "VEDAÇÃO DE CAMPO" : "SAIR", IWd / 2, IHd - 14, 13, "rgba(255,230,180,0.8)", "center", true);
  }
  for (const f of h.interior) if (!(INTERIOR_TALL_WALLS && (f.kind === "wall" || tallFurn(f)))) drawFurniture(f);
  else if (f.kind !== "wall") continue;               // móvel alto: desenhado junto com as paredes (ordem de profundidade)
  else { ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(f.x, f.y, f.w, f.h); }      // pé da parede alta
  for (const c of h.corpses) drawCorpse(c);
}

// ---------- Paredes altas no interior ----------
// Paredes com a altura de um andar, na mesma perspectiva dos prédios (proj): o topo é sólido e a face da
// frente é sólida e clara, como no Dead Frontier (cobre só a faixa logo atrás dela). Se VOCÊ está atrás
// da parede, ela fica meio transparente. A parede de baixo (a da porta) é baixa para não tampar a sala.
// Desenhado depois do personagem e dos zumbis (main.js).
const INTERIOR_TALL_WALLS = true, IWALL_H = 52, IWALL_CAM = 620;   // câmera mais baixa = laterais mais visíveis (como no DF)
const IWALL_COL = "#c4c0b5";                                         // reboco claro, como as paredes do Dead Frontier
function interiorWallBoxes(h) {
  const IWd = h.iw || W, IHd = h.ih || H, outer = h.safe ? "#8e958c" : IWALL_COL;
  const boxes = [
    { x: 0, y: 0, w: IWd, h: 40, c: outer, hgt: IWALL_H, top: true },
    { x: 0, y: 0, w: 40, h: IHd, c: outer, hgt: IWALL_H },
    { x: IWd - 40, y: 0, w: 40, h: IHd, c: outer, hgt: IWALL_H },
    { x: 0, y: IHd - 40, w: IWd, h: 40, c: outer, hgt: 10 },
  ];
  for (const f of h.interior) if (f.kind === "wall") boxes.push({ x: f.x, y: f.y, w: f.w, h: f.h, c: h.landmark ? f.color : IWALL_COL, hgt: IWALL_H, inner: true });
  return boxes;
}
// pass: "back" = paredes cuja base fica atrás (acima) do personagem — desenhadas antes dele;
//       "front" = as da frente, por cima dele. Assim ele não "entra" na parede quando encosta por baixo.
function drawInteriorWalls(pass) {
  const h = game.inside;
  if (!INTERIOR_TALL_WALLS || !h) return;
  const isBack = (b) => b.y + b.h <= player.y + 2;
  const e = eye(), lvl = h.level | 0;
  const P = (x, y, z) => { const k = IWALL_CAM / (IWALL_CAM - z); return { x: e.x + (x - e.x) * k, y: e.y + (y - e.y) * k - z * LEAN }; };
  const who = [player];                                // sólida como no DF; só some um pouco se VOCÊ estiver atrás
  const quad = (pts) => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.closePath(); ctx.fill(); };
  const boxes = interiorWallBoxes(h);
  for (const f of h.interior) if (tallFurn(f)) boxes.push({ x: f.x, y: f.y, w: f.w, h: f.h, furn: f });
  boxes.sort((a, b) => (a.y + a.h) - (b.y + b.h));
  const caps = [];
  const flushCaps = () => {
    if (!caps.length) return;
    ctx.lineJoin = "miter"; ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.lineWidth = 2.4;
    for (const c of caps) { ctx.globalAlpha = c.a; ctx.beginPath(); ctx.moveTo(c.q[0].x, c.q[0].y); for (let i = 1; i < 4; i++) ctx.lineTo(c.q[i].x, c.q[i].y); ctx.closePath(); ctx.stroke(); }
    for (const c of caps) { ctx.globalAlpha = c.a; ctx.fillStyle = shade(c.c, 0.12); quad(c.q); }
    ctx.globalAlpha = 1; caps.length = 0;
  };
  boxes.forEach((b, bi) => {
    if (pass && (pass === "back") !== isBack(b)) return;
    if (b.furn) { flushCaps(); ctx.globalAlpha = 1; drawFurniture(b.furn); return; }
    const x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = b.y + b.h, z = b.hgt;
    const t00 = P(x0, y0, z), t10 = P(x1, y0, z), t11 = P(x1, y1, z), t01 = P(x0, y1, z);
    // alguém atrás desta parede (dentro da área que a face cobre na tela)?
    const faceTop = Math.min(t01.y, t11.y), behind = who.some(o => o.x > x0 - 20 && o.x < x1 + 20 && o.y < y0 + 4 && o.y > faceTop - 30);
    const a = behind ? 0.45 : 1;                        // sólida; meio transparente só com você atrás
    // faces laterais (a que está de frente para a câmera) e a da frente (sul), com a base mais escura
    ctx.globalAlpha = a;
    const face = (pts, col) => {
      ctx.fillStyle = col; quad(pts);
      const g = ctx.createLinearGradient(0, pts[0].y, 0, pts[0].y - b.hgt * LEAN);
      g.addColorStop(0, "rgba(0,0,0,0.38)"); g.addColorStop(0.35, "rgba(0,0,0,0.08)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; quad(pts);
    };
    if (e.x < x0) face([{ x: x0, y: y1 }, { x: x0, y: y0 }, t00, t01], shade(b.c, -0.22));
    if (e.x > x1) face([{ x: x1, y: y1 }, { x: x1, y: y0 }, t10, t11], shade(b.c, -0.12));
    face([{ x: x0, y: y1 }, { x: x1, y: y1 }, t11, t01], shade(b.c, -0.05));
    // janelas na face da parede de cima (o bunker não tem janelas nos subsolos)
    if (b.top && !(h.def.under && lvl > 0)) {
      ctx.fillStyle = isNight() ? "rgba(28,42,58,0.95)" : "rgba(143,179,201,0.95)";
      const IWd = h.iw || W;
      for (let wx = 150; wx < IWd - 200; wx += 270) {
        if (wx + 120 > IWd - 220 && lvl < buildingFloors(h) - 1) break;
        quad([P(wx, y1, z * 0.35), P(wx + 120, y1, z * 0.35), P(wx + 120, y1, z * 0.82), P(wx, y1, z * 0.82)]);
      }
    }
    // pichação na face da frente (paredes compridas; cada parede sorteia a sua)
    if (b.hgt > 20) drawWallWear(h, bi, b, t01, t11, { x: x0, y: y1 }, z);
    if (b.hgt > 20 && b.w > 70) drawGraffiti(h, bi, b, t01, t11, { x: x0, y: y1 }, z);
    caps.push({ q: [t00, t10, t11, t01], c: b.c, a: behind ? 0.5 : 1 });
  });
  // topos de todas as paredes juntos: primeiro o contorno grosso, depois o preenchimento por cima
  // (onde duas paredes se encontram as linhas de dentro somem: fica uma peça só, só com a linha de fora)
  flushCaps();
}

// ---------- Móveis em 3D (caixa com laterais, frente e tampo) ----------
// Todo móvel ganha altura. O desenho de cima de sempre vai para o tampo; armários, geladeira, fogão etc.
// têm a frente desenhada (portas, gavetas, forno). f.rot = quartos de volta do desenho (encosto na parede),
// e a frente dos armários fica do lado oposto à parede onde estão encostados.
const FURN_H = { "Geladeira": 44, "Freezer": 26, "Armário médico": 40, "Armário": 42, "Guarda-roupa": 50, "Estante": 46,
  "Cômoda": 24, "Criado-mudo": 17, "Armário de cozinha": 22, "Armário do banheiro": 22, "Fogão": 22, "Pia": 22,
  "Cama": 12, "Sofá": 13, "Poltrona": 13, "Cadeira": 10, "TV": 16, "Planta": 9, "Vaso sanitário": 11, "Banheira": 16,
  "Chuveiro": 4, "Prateleira de parede": 34, "Prateleira": 40, "Prateleira de remédios": 40, "Prateleira de ferramentas": 38,
  "Estoque": 40, "Estoque de suprimentos": 40, "Vitrine": 26, "Balcão": 22, "Caixa registradora": 20, "Freezer horizontal": 26,
  "Maca": 16, "Caixas": 20, "Bebedouro": 30, "Baú": 14 };
const TALL_FURN = FURN_H;                                  // nome antigo (interact.js)
const FURN_FRONT = { "Geladeira": 1, "Freezer": 1, "Armário médico": 1, "Armário": 1, "Guarda-roupa": 1, "Estante": 1, "Cômoda": 1,
  "Criado-mudo": 1, "Armário de cozinha": 1, "Armário do banheiro": 1, "Fogão": 1, "Pia": 1, "Prateleira de parede": 1,
  "Prateleira": 1, "Prateleira de remédios": 1, "Prateleira de ferramentas": 1, "Estoque": 1, "Estoque de suprimentos": 1 };
// partes mais altas (encosto, caixa d'água, cabeceira): retângulo no desenho (frações) + altura
const FURN_PARTS = { "Cadeira": [[0.1, 0, 0.8, 0.22, 24]], "Sofá": [[0, 0, 1, 0.28, 26]], "Poltrona": [[0, 0, 1, 0.3, 26]],
  "Vaso sanitário": [[0.1, 0, 0.8, 0.3, 24]], "Cama": [[0, 0, 0.07, 1, 22]], "Banheira": [], "TV": [[0.1, 0.1, 0.8, 0.25, 34]] };
function furnH(f) { return f ? FURN_H[f.name] || 0 : 0; }
function tallFurn(f) {
  if (!INTERIOR_TALL_WALLS || !f || f.kind === "wall" || f.kind === "stairs" || f.kind === "survivor" || f._flat || !FURN_H[f.name]) return false;
  return !(typeof FURN_MODEL !== "undefined" && FURN_MODEL[f.name] && modelOk(FURN_MODEL[f.name]));
}
// retângulo do desenho (u0,v0,uw,vh em px do desenho) -> retângulo no chão, conforme a rotação
function rotRect(f, k, u0, v0, uw, vh) {
  const odd = k % 2, dw = odd ? f.h : f.w, dh = odd ? f.w : f.h;
  if (k === 1) return { x: f.x + dh - (v0 + vh), y: f.y + u0, w: vh, h: uw };
  if (k === 2) return { x: f.x + dw - (u0 + uw), y: f.y + dh - (v0 + vh), w: uw, h: vh };
  if (k === 3) return { x: f.x + v0, y: f.y + dw - (u0 + uw), w: vh, h: uw };
  return { x: f.x + u0, y: f.y + v0, w: uw, h: vh };
}
function drawTallFurn(f) {
  const { x, y, w, h } = f, n = f.name, z = FURN_H[n], e = eye(), k = (f.rot | 0) & 3;
  const P = (px, py, pz) => { const q = IWALL_CAM / (IWALL_CAM - pz); return { x: e.x + (px - e.x) * q, y: e.y + (py - e.y) * q - pz * LEAN }; };
  const quad = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.closePath(); ctx.fill(); };
  const outline = (pts) => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.closePath(); ctx.stroke(); };
  const line = (ax, ay, bx, by) => { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); };
  const c = f.color || "#8a6a45";
  const wood = !["Geladeira", "Freezer", "Armário médico", "Fogão", "Armário do banheiro", "Pia", "Vaso sanitário", "Banheira", "Chuveiro", "Bebedouro"].includes(n);
  // caixa simples: laterais + frente (sul) + tampo; devolve os 4 cantos de cima
  const box = (bx, by, bw, bh, bz, col, plainTop) => {
    const X1 = bx + bw, Y1 = by + bh, a00 = P(bx, by, bz), a10 = P(X1, by, bz), a11 = P(X1, Y1, bz), a01 = P(bx, Y1, bz);
    if (e.x < bx) quad([{ x: bx, y: Y1 }, { x: bx, y: by }, a00, a01], shade(col, -0.3));
    if (e.x > X1) quad([{ x: X1, y: Y1 }, { x: X1, y: by }, a10, a11], shade(col, -0.2));
    const sp = [{ x: bx, y: Y1 }, { x: X1, y: Y1 }, a11, a01];
    ctx.save(); ctx.beginPath(); ctx.moveTo(sp[0].x, sp[0].y); for (const q of sp.slice(1)) ctx.lineTo(q.x, q.y); ctx.closePath();
    const g = ctx.createLinearGradient(0, Y1, 0, a01.y); g.addColorStop(0, shade(col, -0.28)); g.addColorStop(1, shade(col, -0.02));
    ctx.fillStyle = g; ctx.fill(); ctx.restore();
    if (plainTop) { quad([a00, a10, a11, a01], shade(col, 0.1)); ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1; outline([a00, a10, a11, a01]); }
    return [a00, a10, a11, a01];
  };
  ctx.fillStyle = "rgba(0,0,0,0.26)"; ctx.fillRect(x + 3, y - 2, w, h + 2);                     // sombra (não passa da base)
  if (n === "Chuveiro") { drawShower(f, P, quad, line); return; }
  const [t00, t10, t11, t01] = box(x, y, w, h, z, c, false);
  // frente dos armários: na face oposta à parede (k=0 sul, k=1 oeste, k=3 leste; k=2 fica de costas para a câmera)
  if (FURN_FRONT[n] && k !== 2) {
    let O, U, V, L;
    if (k === 0) { O = t01; U = t11; V = { x, y: y + h }; L = w; }
    else if (k === 1) { O = t00; U = t01; V = { x, y }; L = e.x < x ? h : 0; }            // encostado à direita: frente para oeste
    else { O = t11; U = t10; V = { x: x + w, y: y + h }; L = e.x > x + w ? h : 0; }       // encostado à esquerda: frente para leste
    if (L) {
      ctx.save();
      ctx.transform((U.x - O.x) / L, (U.y - O.y) / L, (V.x - O.x) / z, (V.y - O.y) / z, O.x, O.y);
      const g = ctx.createLinearGradient(0, 0, 0, z); g.addColorStop(0, shade(c, 0.02)); g.addColorStop(1, shade(c, -0.25));
      ctx.fillStyle = g; ctx.fillRect(0, 0, L, z);
      ctx.strokeStyle = "rgba(0,0,0,0.38)"; ctx.lineWidth = 1;
      const knob = (kx, ky) => { ctx.fillStyle = wood ? "#c9a86a" : "#7a8085"; ctx.fillRect(kx - 1.2, ky - 1.2, 2.4, 2.4); };
      if (n === "Geladeira") {
        line(1, z * 0.34, L - 1, z * 0.34);                                                            // freezer em cima, porta embaixo
        ctx.fillStyle = "#7a8085"; ctx.fillRect(L - 7, z * 0.1, 2.5, z * 0.18); ctx.fillRect(L - 7, z * 0.42, 2.5, z * 0.4);
        ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(3, 2, 2, z - 4);
        const r = (k) => bHash(f, 70 + k);
        if (r(0) < 0.7) { ctx.fillStyle = ["#d9a52b", "#b3261e", "#2a4f9e"][Math.floor(r(1) * 3)]; ctx.fillRect(6 + r(2) * (L - 22), z * 0.5, 7, 6); }
        if (r(3) < 0.5) { ctx.fillStyle = "#efe9d6"; ctx.fillRect(8 + r(4) * (L - 26), z * 0.12, 9, 8); }
      } else if (n === "Freezer") {
        ctx.strokeStyle = "rgba(120,170,200,0.6)"; ctx.strokeRect(3, 3, L - 6, z - 6);
        ctx.fillStyle = "#7a8085"; ctx.fillRect(L / 2 - 8, 3, 16, 2.5);
      } else if (n === "Armário médico") {
        line(L / 2, 2, L / 2, z - 2);
        ctx.fillStyle = "#d04040"; ctx.fillRect(L / 2 - 3, z * 0.3, 6, 14); ctx.fillRect(L / 2 - 9, z * 0.3 + 4, 18, 6);
      } else if (n === "Fogão") {
        ctx.fillStyle = "#3a3d40"; ctx.fillRect(2, 1, L - 4, 4);                                       // painel dos botões
        for (let i = 0; i < 4; i++) { ctx.fillStyle = "#d8d8d8"; ctx.beginPath(); ctx.arc(8 + i * (L - 16) / 3, 3, 1.4, 0, 7); ctx.fill(); }
        ctx.fillStyle = "#1c1e20"; ctx.fillRect(5, 7, L - 10, z - 10);                                  // porta do forno com vidro
        ctx.fillStyle = "rgba(120,140,150,0.35)"; ctx.fillRect(8, 9, L - 16, z - 15);
        ctx.fillStyle = "#9aa0a4"; ctx.fillRect(7, 7.5, L - 14, 1.5);
      } else if (n === "Estante" || n.startsWith("Prateleira") || n.startsWith("Estoque")) {
        ctx.fillStyle = shade(c, -0.45); ctx.fillRect(3, 2, L - 6, z - 4);                              // fundo escuro aberto
        const r = (k) => bHash(f, 90 + k), sh = 3;
        for (let i = 0; i < sh; i++) {
          const top = 2 + i * (z - 4) / sh, hh = (z - 4) / sh;
          let bx = 4; let k = 0;
          while (bx < L - 6) { const bw = 2.5 + r(k) * 3.5, bh = hh * (0.55 + r(k + 50) * 0.35);
            if (r(k + 100) > 0.18) { ctx.fillStyle = ["#7a2a24", "#2a4f6e", "#5a6e3b", "#c9b07a", "#3b3b3b", "#8a5a2b"][Math.floor(r(k + 150) * 6)]; ctx.fillRect(bx, top + hh - bh - 1, bw, bh); }
            bx += bw + 0.6; k++; }
          ctx.fillStyle = shade(c, 0.05); ctx.fillRect(2, top + hh - 1.5, L - 4, 2);
        }
        ctx.fillStyle = c; ctx.fillRect(0, 0, 3, z); ctx.fillRect(L - 3, 0, 3, z);
      } else if (n === "Cômoda" || n === "Criado-mudo") {
        const nd = n === "Cômoda" ? 3 : 2, dh = (z - 2) / nd;
        for (let i = 0; i < nd; i++) { ctx.strokeRect(3, 1 + i * dh + 0.5, L - 6, dh - 1); knob(L / 2, 1 + i * dh + dh / 2); }
      } else {                                                                                         // armários: portas
        const nDoor = Math.max(2, Math.round(L / (n === "Guarda-roupa" ? 28 : 30)));
        const top = n === "Armário de cozinha" ? 5 : 2, dw = (L - 4) / nDoor;
        if (n === "Armário de cozinha") { ctx.fillStyle = "#cfc7b8"; ctx.fillRect(0, 0, L, 3); }        // tampo de pedra
        for (let i = 0; i < nDoor; i++) {
          ctx.strokeRect(2 + i * dw + 0.5, top, dw - 1, z - top - 2);
          knob(2 + i * dw + (i % 2 ? 4 : dw - 4), top + (z - top) * (n === "Guarda-roupa" ? 0.45 : 0.3));
        }
        if (n === "Guarda-roupa") { ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fillRect(2, z - 6, L - 4, 1); }
      }
      ctx.restore();
    }
  }
  ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.lineWidth = 1.2;
  outline([{ x, y: y + h }, { x: x + w, y: y + h }, t11, t01]);
  // tampo: o desenho de cima de sempre, no plano de cima e girado conforme f.rot
  quad([t00, t10, t11, t01], shade(c, 0.1));
  ctx.save();
  ctx.beginPath(); ctx.moveTo(t00.x, t00.y); ctx.lineTo(t10.x, t10.y); ctx.lineTo(t11.x, t11.y); ctx.lineTo(t01.x, t01.y); ctx.closePath(); ctx.clip();
  ctx.transform((t10.x - t00.x) / w, (t10.y - t00.y) / w, (t01.x - t00.x) / h, (t01.y - t00.y) / h, t00.x, t00.y);
  const odd = k % 2, dw = odd ? h : w, dh = odd ? w : h;
  if (k === 1) { ctx.translate(dh, 0); ctx.rotate(Math.PI / 2); } else if (k === 2) { ctx.translate(dw, dh); ctx.rotate(Math.PI); } else if (k === 3) { ctx.translate(0, dw); ctx.rotate(-Math.PI / 2); }
  const flat = Object.assign({}, f, { x: 0, y: 0, w: dw, h: dh, _flat: true });
  const ga = ctx.globalAlpha;
  if (f.kind === "decor") drawDecor(flat); else drawFurnitureBase(flat);
  ctx.globalAlpha = ga;
  ctx.restore();
  ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.lineWidth = 1.2; outline([t00, t10, t11, t01]);
  // partes mais altas (encosto, caixa d'água, cabeceira, tela da TV)
  for (const [u0, v0, uw, vh, pz] of FURN_PARTS[n] || []) {
    const r = rotRect(f, k, u0 * dw, v0 * dh, uw * dw, vh * dh);
    const col = n === "TV" ? "#1c1e22" : n === "Cama" ? "#4a3220" : n === "Vaso sanitário" ? shade(c, -0.05) : shade(c, -0.18);
    box(r.x, r.y, r.w, r.h, pz, col, true);
  }
}
// box de chuveiro: piso com ralo, vidro nos lados abertos, registro e ducha na parede
function drawShower(f, P, quad, line) {
  const { x, y, w, h } = f, H = 58, k = (f.rot | 0) & 3, x1 = x + w, y1 = y + h;
  ctx.fillStyle = "#cfd8da"; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "rgba(0,0,0,0.15)"; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) { line(x + w * i / 4, y, x + w * i / 4, y1); line(x, y + h * i / 4, x1, y + h * i / 4); }
  ctx.fillStyle = "#6a7276"; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 3, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  // ducha: no meio da parede (lado da parede = de onde veio a rotação)
  const wallMid = [[x + w / 2, y + 4], [x1 - 4, y + h / 2], [x + w / 2, y1 - 4], [x + 4, y + h / 2]][k];
  const hd = P(wallMid[0], wallMid[1], H - 6), hb = P(wallMid[0], wallMid[1], 26);
  ctx.strokeStyle = "#9aa3a8"; ctx.lineWidth = 2; line(hd.x, hd.y, hd.x, hd.y + 6);
  ctx.fillStyle = "#b8c0c4"; ctx.beginPath(); ctx.arc(hd.x, hd.y + 7, 4, 0, 7); ctx.fill();
  ctx.fillStyle = "#7a8085"; ctx.beginPath(); ctx.arc(hb.x, hb.y, 2.5, 0, 7); ctx.fill();
  // vidros: nos lados que não encostam em parede (f.open = lista de lados "s","e","w","n")
  const sides = { s: [[x, y1], [x1, y1]], n: [[x, y], [x1, y]], e: [[x1, y], [x1, y1]], w: [[x, y], [x, y1]] };
  for (const sd of f.open || ["s"]) {
    const [[ax, ay], [bx, by]] = sides[sd], a0 = { x: ax, y: ay }, b0 = { x: bx, y: by }, aT = P(ax, ay, H), bT = P(bx, by, H);
    quad([a0, b0, bT, aT], "rgba(190,225,235,0.22)");
    ctx.strokeStyle = "rgba(220,235,240,0.5)"; ctx.lineWidth = 1; line(a0.x + (b0.x - a0.x) * 0.2, a0.y + (b0.y - a0.y) * 0.2 - 30, a0.x + (b0.x - a0.x) * 0.35, a0.y + (b0.y - a0.y) * 0.35 - 48);
    ctx.strokeStyle = "#a9b2b6"; ctx.lineWidth = 1.6; line(a0.x, a0.y, aT.x, aT.y); line(b0.x, b0.y, bT.x, bT.y); line(aT.x, aT.y, bT.x, bT.y);
  }
}

// ---------- Desgaste das paredes ----------
// Textura de reboco (ruído), manchas de umidade, rachaduras e pedaços caídos mostrando o tijolo.
let _plasterPat = null;
function plasterPattern() {
  if (_plasterPat) return _plasterPat;
  const c = document.createElement("canvas"); c.width = c.height = 96; const g = c.getContext("2d");
  let s = 1234567; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) { const v = rnd(); g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.05 + rnd() * 0.08})` : `rgba(255,255,255,${0.04 + rnd() * 0.06})`; g.fillRect(rnd() * 96, rnd() * 96, 1 + rnd() * 2, 1 + rnd() * 2); }
  for (let i = 0; i < 10; i++) { g.strokeStyle = `rgba(0,0,0,${0.04 + rnd() * 0.05})`; g.lineWidth = 0.7; g.beginPath(); const x = rnd() * 96, y = rnd() * 96; g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 18, y + (rnd() - 0.5) * 8); g.stroke(); }
  _plasterPat = ctx.createPattern(c, "repeat"); return _plasterPat;
}
function drawWallWear(h, bi, b, tl, tr, bl, z) {
  const r = (k) => bHash(h, 900 + bi * 13 + k + (h.level | 0) * 41);
  const w = b.w;
  ctx.save();
  ctx.transform((tr.x - tl.x) / w, (tr.y - tl.y) / w, (bl.x - tl.x) / z, (bl.y - tl.y) / z, tl.x, tl.y);
  ctx.beginPath(); ctx.rect(0, 0, w, z); ctx.clip();
  const pat = plasterPattern(); if (pat) { ctx.fillStyle = pat; ctx.fillRect(0, 0, w, z); }
  // manchas de umidade / sujeira escorrendo do topo e subindo do chão
  const nS = Math.floor(w / 90) + 1;
  for (let i = 0; i < nS; i++) {
    const cx = r(i) * w, rw = 14 + r(20 + i) * 30, fromTop = r(40 + i) < 0.5;
    const gy = fromTop ? 0 : z, g = ctx.createRadialGradient(cx, gy, 1, cx, gy, rw);
    g.addColorStop(0, "rgba(60,48,30,0.28)"); g.addColorStop(1, "rgba(60,48,30,0)");
    ctx.fillStyle = g; ctx.fillRect(cx - rw, gy - rw, rw * 2, rw * 2);
  }
  // reboco caído mostrando tijolo
  const nB = r(60) < 0.55 ? 1 + Math.floor(r(61) * Math.min(3, w / 120)) : 0;
  for (let i = 0; i < nB; i++) {
    const bw = 18 + r(70 + i) * 26, bh = 10 + r(75 + i) * Math.min(18, z * 0.4), bx = 6 + r(80 + i) * Math.max(1, w - bw - 12), by = 4 + r(85 + i) * Math.max(1, z - bh - 8);
    ctx.save(); ctx.beginPath();
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, rr = 0.72 + r(90 + i * 9 + k) * 0.35; const px = bx + bw / 2 + Math.cos(a) * bw / 2 * rr, py = by + bh / 2 + Math.sin(a) * bh / 2 * rr; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.closePath(); ctx.fillStyle = "#8a5a44"; ctx.fill(); ctx.strokeStyle = "rgba(40,30,25,0.55)"; ctx.lineWidth = 1.2; ctx.stroke(); ctx.clip();
    ctx.strokeStyle = "rgba(205,190,170,0.75)"; ctx.lineWidth = 0.8;              // argamassa
    for (let yy = by; yy < by + bh + 6; yy += 5) { ctx.beginPath(); ctx.moveTo(bx - 4, yy); ctx.lineTo(bx + bw + 4, yy); ctx.stroke();
      const off = ((yy - by) / 5) % 2 ? 0 : 5; for (let xx = bx - 10 + off; xx < bx + bw + 6; xx += 10) { ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + 5); ctx.stroke(); } }
    ctx.restore();
  }
  // rachaduras
  const nC = r(100) < 0.7 ? 1 + Math.floor(r(101) * 2) : 0;
  ctx.strokeStyle = "rgba(35,30,25,0.6)"; ctx.lineCap = "round";
  for (let i = 0; i < nC; i++) {
    let x = r(110 + i) * w, y = r(115 + i) < 0.5 ? 0 : z * (0.2 + r(116 + i) * 0.5); const dir = y === 0 ? 1 : (r(117 + i) < 0.5 ? 1 : -1);
    ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (r(120 + i * 10 + k) - 0.5) * 12; y += dir * (3 + r(140 + i * 10 + k) * 6); ctx.lineTo(x, y);
      if (k === 2) { ctx.moveTo(x, y); ctx.lineTo(x + (r(160 + i) - 0.5) * 16, y + dir * 6); ctx.moveTo(x, y); } }
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- Pichações ----------
// Frases e marcas de spray nas faces das paredes, sorteadas por casa e parede (sempre as mesmas no mesmo lugar).
const GRAFFITI_TXT = ["ELES OUVEM", "NÃO SAIA À NOITE", "ACORDE", "TUDO É MENTIRA", "VÁ PARA O NORTE", "ELES VOLTAM",
  "O GOVERNO SABIA", "NÃO ESTAMOS SOZINHOS", "FRONTEIRA MORTA", "NINGUÉM VEM", "CONTE AS BALAS", "OLHE PARA CIMA",
  "A CURA É A DOENÇA", "NÃO ABRA", "ESTAMOS VIVOS", "DIA 0", "SORRIA", "QUEM É VOCÊ?", "OS MORTOS SONHAM",
  "NÃO CONFIE NO RÁDIO", "SAÍDA NÃO EXISTE", "ELE TE VÊ", "S.O.S", "FUJA", "ÚLTIMA CHANCE", "VOLTE PARA CASA"];
const GRAFFITI_COL = ["#b3261e", "#1d1d1d", "#2f7d3a", "#d8d3c0", "#d9a52b", "#2a4f9e", "#8a1f6a"];
function drawGraffiti(h, bi, b, tl, tr, bl, z) {
  const r = (k) => bHash(h, 300 + bi * 7 + k + (h.level | 0) * 31);
  if (r(0) > 0.62) return;                                        // ~6 em cada 10 paredes compridas
  const w = b.w;
  ctx.save();
  ctx.transform((tr.x - tl.x) / w, (tr.y - tl.y) / w, (bl.x - tl.x) / z, (bl.y - tl.y) / z, tl.x, tl.y);   // (u ao longo da parede, v de cima para baixo)
  ctx.beginPath(); ctx.rect(0, 0, w, z); ctx.clip();
  const col = GRAFFITI_COL[Math.floor(r(1) * GRAFFITI_COL.length)], kind = r(2);
  ctx.globalAlpha *= 0.82;
  ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = "round";
  if (kind < 0.72) {                                              // frase
    const t = GRAFFITI_TXT[Math.floor(r(3) * GRAFFITI_TXT.length)];
    let fs = Math.min(z * 0.42, 22); ctx.font = `bold ${fs}px Impact, "Arial Black", sans-serif`;
    const tw = ctx.measureText(t).width, maxw = w - 34; if (tw > maxw) { fs *= maxw / tw; ctx.font = `bold ${fs}px Impact, "Arial Black", sans-serif`; }
    const cw = ctx.measureText(t).width, x = 10 + r(4) * Math.max(0, maxw - cw), y = z * (0.42 + r(5) * 0.2);
    ctx.save(); ctx.translate(x, y); ctx.rotate((r(6) - 0.5) * 0.12); ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; ctx.fillText(t, 0, 0);
    ctx.lineWidth = 1;                                            // escorrido de tinta
    for (let i = 0; i < 4; i++) { const dx = r(10 + i) * cw, len = 3 + r(20 + i) * 12; ctx.beginPath(); ctx.moveTo(dx, 1); ctx.lineTo(dx, 1 + len); ctx.stroke(); }
    ctx.restore();
  } else if (kind < 0.82) {                                       // X grande
    const cx = 20 + r(4) * (w - 40), s = z * 0.28; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx - s, z * 0.5 - s); ctx.lineTo(cx + s, z * 0.5 + s); ctx.moveTo(cx + s, z * 0.5 - s); ctx.lineTo(cx - s, z * 0.5 + s); ctx.stroke();
  } else if (kind < 0.91) {                                       // seta
    const x = 14 + r(4) * (w - 70), y = z * 0.5, dir = r(5) < 0.5 ? 1 : -1; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 44, y); ctx.stroke();
    const hx = dir > 0 ? x + 44 : x; ctx.beginPath(); ctx.moveTo(hx, y); ctx.lineTo(hx - 10 * dir, y - 8); ctx.moveTo(hx, y); ctx.lineTo(hx - 10 * dir, y + 8); ctx.stroke();
  } else {                                                        // risquinhos de contagem de dias
    const x = 12 + r(4) * Math.max(1, w - 90), n = 3 + Math.floor(r(5) * 3); ctx.lineWidth = 1.6;
    for (let g = 0; g < n; g++) { const gx = x + g * 18; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(gx + i * 3.5, z * 0.32); ctx.lineTo(gx + i * 3.5, z * 0.7); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(gx - 2, z * 0.66); ctx.lineTo(gx + 13, z * 0.36); ctx.stroke(); }
  }
  ctx.restore();
}
function drawStairs(f) {
  const { x, y, w, h } = f, up = f.dir > 0;
  ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fillRect(x + 4, y + 4, w, h);
  ctx.fillStyle = "#3a3630"; ctx.fillRect(x, y, w, h);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const t = up ? i / n : 1 - (i + 1) / n;
    ctx.fillStyle = shade("#8a8274", -0.5 + t * 0.6); ctx.fillRect(x + 4 + i * ((w - 8) / n), y + 4, (w - 8) / n - 2, h - 8);
  }
  ctx.strokeStyle = "#c9a040"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  const ax = x + w / 2, ay = y + h / 2;
  poly(up ? [[ax + 12, ay], [ax - 6, ay - 10], [ax - 6, ay + 10]] : [[ax - 12, ay], [ax + 6, ay - 10], [ax + 6, ay + 10]], "#ffd96a");
}

function drawFurniture(f) {
  drawFurnitureBase(f);
  if (f.kind === "furniture" || f.kind === "chest") {
    drawLootQuestion(f, f.x + f.w / 2, f.y - 13 - (tallFurn(f) ? furnH(f) * LEAN : 0), false);
  }
}
function drawFurnitureBase(f) {
  const { x, y, w, h } = f;
  if (f.kind === "wall") {                          // parede interna das casas
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(x + 5, y + 5, w, h);
    ctx.fillStyle = f.color; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(x, y, w, 3);
    ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    return;
  }
  ctx.globalAlpha = f.opened ? 0.6 : 1;
  const n = f.name;
  // móveis com modelo 3D (models.js): ocupam o mesmo lugar no chão
  const mid = typeof FURN_MODEL !== "undefined" && FURN_MODEL[n];
  if (mid && modelOk(mid)) {
    const d = PROP_SPR[mid], k = Math.min(w / d.fw, h / d.fd) * 1.05;
    if (drawModel(mid, x + w / 2, y + h / 2, k, f.opened ? "brightness(0.7)" : null)) { ctx.globalAlpha = 1; return; }
  }
  if (tallFurn(f)) { drawTallFurn(f); ctx.globalAlpha = 1; return; }
  if (!f._flat) { ctx.fillStyle = "rgba(0,0,0,0.32)"; ctx.fillRect(x + 5, y + 5, w, h); }
  if (f.kind === "decor") { drawDecor(f); ctx.globalAlpha = 1; return; }
  if (f.kind === "survivor") { ctx.globalAlpha = 1; drawSurvivor(x + w / 2, y + h / 2, Math.atan2(player.y - y - h / 2, player.x - x - w / 2), 0, false, "SOS"); return; }
  if (f.kind === "stairs") {
    ctx.globalAlpha = 1; drawStairs(f);
    if (Math.hypot(player.x - (x + w / 2), player.y - (y + h / 2)) < 170) txt(f.label[0].toUpperCase() + f.label.slice(1), x + w / 2, y + h + 16, 11, "#ffd96a", "center", true);
    return;
  }
  if (n === "Cela") {
    ctx.fillStyle = "#4a4a46"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#5e5a52"; ctx.fillRect(x + 6, y + 6, 26, h - 12); ctx.fillStyle = "#cfcabb"; ctx.fillRect(x + 8, y + 8, 22, 12);
    ctx.fillStyle = "#3a3a36"; ctx.fillRect(x + w - 26, y + h - 24, 18, 16);
    ctx.strokeStyle = "#9a9a92"; ctx.lineWidth = 2.5;
    for (let i = 6; i < w; i += 9) { ctx.beginPath(); ctx.moveTo(x + i, y + h - 3); ctx.lineTo(x + i, y + h + 3); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + w, y + h); ctx.stroke();
  } else if (n === "Caixa militar") {
    ctx.fillStyle = f.color; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#2a3018"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.fillStyle = "#3a4420"; ctx.fillRect(x + 8, y, 6, h); ctx.fillRect(x + w - 14, y, 6, h);
    txt("MIL", x + w / 2, y + h / 2 + 4, 11, "#e0d8a0", "center", true);
  } else if (n === "Cama de cela") {
    ctx.fillStyle = "#393b3a"; rr(x, y, w, h, 4); ctx.fill();
    ctx.fillStyle = "#a19680"; rr(x + 5, y + 6, w - 10, h - 12, 3); ctx.fill();
    ctx.fillStyle = "#c3bba5"; rr(x + 8, y + 10, w - 16, 15, 3); ctx.fill();
    ctx.fillStyle = f.color; ctx.fillRect(x + 6, y + 30, w - 12, h - 38);
    ctx.fillStyle = "#9b8a72"; ctx.fillRect(x + 6, y + 30, w - 12, 4);
    ctx.fillStyle = "#777a75";
    for (const bar of [y + 2, y + h - 6]) ctx.fillRect(x, bar, w, 4);
  } else if (n === "Beliche") {
    ctx.fillStyle = "#3a3a36"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = f.color; ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = "#d8d4c8"; ctx.fillRect(x + 6, y + 6, w - 12, 14);
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + h / 2); ctx.lineTo(x + w, y + h / 2); ctx.stroke();
  } else
  if (n === "Cama") {
    ctx.fillStyle = "#4a3220"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#e8e4da"; ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
    ctx.fillStyle = "#f6f3ea"; rr(x + 8, y + 7, 22, h - 14, 4); ctx.fill();
    ctx.fillStyle = f.color; ctx.fillRect(x + 36, y + 4, w - 40, h - 8);
    ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(x + 36, y + 4, w - 40, 8);
  } else if (n === "Geladeira" || n === "Freezer" || n === "Armário médico") {
    const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, shade(f.color, 0.15)); g.addColorStop(1, shade(f.color, -0.15));
    ctx.fillStyle = g; rr(x, y, w, h, 4); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.lineWidth = 1.5; ctx.stroke();
    if (n === "Freezer") { ctx.strokeStyle = "rgba(120,170,200,0.6)"; ctx.strokeRect(x + 5, y + 5, w - 10, h - 10); ctx.beginPath(); ctx.moveTo(x + w / 2, y + 5); ctx.lineTo(x + w / 2, y + h - 5); ctx.stroke(); }
    else if (n === "Armário médico") { ctx.fillStyle = "#d04040"; ctx.fillRect(x + w / 2 - 3, y + h / 2 - 9, 6, 18); ctx.fillRect(x + w / 2 - 9, y + h / 2 - 3, 18, 6); }
    else { ctx.fillStyle = "#7a8085"; ctx.fillRect(x + w - 8, y + 8, 3, h - 16); ctx.fillStyle = "rgba(0,0,0,0.2)"; ctx.fillRect(x, y + h * 0.35, w, 2); }
  } else if (n.startsWith("Prateleira") || n === "Estante" || n === "Vitrine" || n === "Estoque" || n === "Estoque de suprimentos") {
    ctx.fillStyle = n === "Vitrine" ? "rgba(170,200,210,0.85)" : shade(f.color, -0.2); ctx.fillRect(x, y, w, h);
    ctx.fillStyle = f.color; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    for (const it of f.items) {
      ctx.fillStyle = n === "Vitrine" ? "#2a2a2a" : n === "Prateleira de remédios" ? pick(["#e8e8e8", "#d04040", "#4aa3df"], () => it.u) : it.c;
      if (n === "Vitrine") ctx.fillRect(x + 6 + it.u * (w - 30), y + 8 + it.v * (h - 18), 22, 4);
      else ctx.fillRect(x + 4 + it.u * (w - 14), y + 4 + it.v * (h - 12), 8, 7);
    }
    ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h);
  } else if (n === "Mesa" || n === "Bancada" || n === "Balcão") {
    ctx.fillStyle = shade(f.color, 0.1); rr(x, y, w, h, 3); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.fillRect(x + 3, y + 3, w - 6, 6);
    if (n === "Mesa") { ctx.fillStyle = "#e8e4da"; ctx.fillRect(x + w * 0.2, y + h * 0.3, 18, 13); ctx.fillRect(x + w * 0.55, y + h * 0.4, 14, 11); ctx.fillStyle = "#3a2a1a"; circle(x + w / 2, y + h + 12, 8); }
    if (n === "Bancada") { ctx.fillStyle = "#9aa0a6"; ctx.fillRect(x + 12, y + 12, 26, 5); ctx.fillRect(x + 50, y + 18, 18, 8); ctx.fillStyle = "#c0392b"; ctx.fillRect(x + 80, y + 10, 14, 14); }
    if (n === "Balcão") { ctx.fillStyle = "#3b3f44"; ctx.fillRect(x + w - 34, y + 8, 22, 18); ctx.fillStyle = "#6fae4f"; ctx.fillRect(x + w - 30, y + 11, 14, 6); }
  } else if (n === "Sofá") {
    ctx.fillStyle = shade(f.color, -0.25); rr(x, y, w, h, 8); ctx.fill();
    ctx.fillStyle = f.color;
    for (let i = 0; i < 3; i++) { rr(x + 8 + i * ((w - 16) / 3), y + 12, (w - 16) / 3 - 4, h - 18, 5); ctx.fill(); }
  } else if (n === "Caixa registradora") {
    ctx.fillStyle = "#5a4a3a"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#2a2d31"; rr(x + 8, y + 6, w - 16, h - 12, 3); ctx.fill();
    ctx.fillStyle = "#6fd08a"; ctx.fillRect(x + 14, y + 10, w - 28, 7);
  } else if (n === "Armário de armas" || n === "Armário de evidências" || n === "Arquivo" || n === "Guarda-roupa" || n === "Armário de cozinha" || n === "Armário de suprimentos" || n === "Criado-mudo") {
    ctx.fillStyle = f.color; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.lineWidth = 1.5;
    const hz = n === "Arquivo" || n === "Criado-mudo", k = hz ? 3 : n === "Armário de armas" ? 4 : 2;
    for (let i = 1; i < k; i++) { ctx.beginPath(); if (hz) { ctx.moveTo(x, y + (h / k) * i); ctx.lineTo(x + w, y + (h / k) * i); } else { ctx.moveTo(x + (w / k) * i, y); ctx.lineTo(x + (w / k) * i, y + h); } ctx.stroke(); }
    ctx.strokeRect(x, y, w, h);
  } else if (n === "Caixa de munição") {
    ctx.fillStyle = f.color; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#2a3018"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    txt("MUN", x + w / 2, y + h / 2 + 4, 11, "#e0d8a0", "center", true);
  } else if (n === "Maca") {
    ctx.fillStyle = "#8a9090"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = f.color; ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = "#f6f3ea"; ctx.fillRect(x + 8, y + 6, w - 16, 16);
    ctx.fillStyle = "#222"; for (const [a, b] of [[0, 0], [w, 0], [0, h], [w, h]]) circle(x + a, y + b, 3);
  } else if (f.kind === "chest") {
    drawChest(f);
  } else if (f.kind === "furniture") {
    ctx.fillStyle = f.color; rr(x, y, w, h, 3); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.1)"; ctx.fillRect(x + 3, y + 3, w - 6, 5);
    ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#d4af37"; ctx.fillRect(x + w / 2 - 6, y + h / 2, 3, 3); ctx.fillRect(x + w / 2 + 3, y + h / 2, 3, 3);
  } else {
    drawStation(f);
  }
  ctx.globalAlpha = 1;
  const near = Math.hypot(player.x - (x + w / 2), player.y - (y + h / 2)) < 140;
  if (SAFE_KINDS.includes(f.kind) || near) txt(n, x + w / 2, y + h + 16, 12, SAFE_KINDS.includes(f.kind) ? "#e5e0c8" : "rgba(229,224,200,0.8)", "center", true);
}
function drawDecor(f) {
  const { x, y, w, h } = f, n = f.name;
  if (n === "Planta") {
    ctx.fillStyle = "#7a4a2a"; circle(x + w / 2, y + h / 2, 9);
    ctx.fillStyle = f.color; for (const [a, b] of [[-6, -5], [6, -4], [0, 6], [-5, 5], [5, 6], [0, -8]]) circle(x + w / 2 + a, y + h / 2 + b, 6);
    ctx.fillStyle = "rgba(255,255,255,0.12)"; circle(x + w / 2 - 3, y + h / 2 - 4, 3);
  } else if (n === "Poltrona") {
    ctx.fillStyle = shade(f.color, -0.25); rr(x, y, w, h, 8); ctx.fill();
    ctx.fillStyle = f.color; rr(x + 7, y + 10, w - 14, h - 14, 5); ctx.fill();
  } else if (n === "TV") {
    ctx.fillStyle = "#3a2a1a"; ctx.fillRect(x - 6, y + 4, w + 12, h);
    ctx.fillStyle = f.color; ctx.fillRect(x, y, w, h - 6);
    ctx.fillStyle = "rgba(120,160,200,0.25)"; ctx.fillRect(x + 3, y + 2, w - 6, h - 11);
  } else if (n === "Cadeira") {
    ctx.fillStyle = f.color; rr(x + 3, y + 6, w - 6, h - 8, 3); ctx.fill();
    ctx.fillStyle = shade(f.color, -0.25); ctx.fillRect(x + 3, y, w - 6, 6);
  } else if (n === "Caixas") {
    ctx.fillStyle = f.color; ctx.fillRect(x, y + 8, w * 0.6, h - 8);
    ctx.fillStyle = shade(f.color, 0.12); ctx.fillRect(x + w * 0.4, y, w * 0.6, h * 0.6);
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1.2; ctx.strokeRect(x, y + 8, w * 0.6, h - 8); ctx.strokeRect(x + w * 0.4, y, w * 0.6, h * 0.6);
    ctx.fillStyle = "rgba(210,190,140,0.6)"; ctx.fillRect(x + w * 0.4, y + h * 0.27, w * 0.6, 3);
  } else if (n === "Carrinho") {
    ctx.strokeStyle = f.color; ctx.lineWidth = 2; ctx.strokeRect(x, y, w - 8, h - 6);
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + (w - 8) * i / 4, y); ctx.lineTo(x + (w - 8) * i / 4, y + h - 6); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(x + w - 8, y + 2); ctx.lineTo(x + w, y - 2); ctx.stroke();
    ctx.fillStyle = "#222"; circle(x + 4, y + h - 3, 3); circle(x + w - 12, y + h - 3, 3);
  } else if (n === "Bebedouro") {
    ctx.fillStyle = "#e8ecec"; rr(x, y, w, h, 4); ctx.fill();
    ctx.fillStyle = f.color; circle(x + w / 2, y + h / 2, 8);
    ctx.fillStyle = "rgba(80,150,210,0.6)"; circle(x + w / 2, y + h / 2, 5);
  } else if (n === "Vaso sanitário") {
    ctx.fillStyle = shade(f.color, -0.12); rr(x + 3, y, w - 6, 10, 3); ctx.fill();          // caixa d'água
    ctx.fillStyle = f.color; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.62, w / 2 - 1, h * 0.36, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(120,170,200,0.45)"; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.64, w / 2 - 6, h * 0.22, 0, 0, 6.283); ctx.fill();
  } else if (n === "Pia") {
    ctx.fillStyle = f.color; rr(x, y, w, h, 4); ctx.fill();
    ctx.fillStyle = "rgba(110,150,170,0.45)"; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2 + 2, w / 2 - 7, h / 2 - 6, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#9aa3a8"; ctx.fillRect(x + w / 2 - 2, y + 2, 4, 7);
  } else if (n === "Banheira") {
    ctx.fillStyle = shade(f.color, -0.1); rr(x, y, w, h, 12); ctx.fill();
    ctx.fillStyle = "rgba(120,170,200,0.5)"; rr(x + 7, y + 7, w - 14, h - 14, 9); ctx.fill();
    ctx.fillStyle = "#9aa3a8"; ctx.fillRect(x + w - 12, y + h / 2 - 3, 8, 6);
  } else if (n === "Fogão") {
    ctx.fillStyle = f.color; rr(x, y, w, h, 3); ctx.fill();
    ctx.fillStyle = "#2a2c2e"; ctx.fillRect(x + 3, y + 3, w - 6, h - 12);
    ctx.strokeStyle = "#6a6e72"; ctx.lineWidth = 2;
    for (const [a, b] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.62], [0.7, 0.62]]) { ctx.beginPath(); ctx.arc(x + w * a, y + (h - 9) * b + 3, 6, 0, 6.283); ctx.stroke(); }
    ctx.fillStyle = "#3a3c3e"; for (let i = 0; i < 4; i++) ctx.fillRect(x + 7 + i * 10, y + h - 7, 5, 4);
  } else { ctx.fillStyle = f.color; rr(x, y, w, h, 3); ctx.fill(); }
}
function drawStation(f) {
  const { x, y, w, h } = f;
  ctx.fillStyle = shade(f.color, -0.2); rr(x, y, w, h, 6); ctx.fill();
  ctx.fillStyle = f.color; rr(x + 3, y + 3, w - 6, h - 6, 5); ctx.fill();
  ctx.strokeStyle = "#d4af37"; ctx.lineWidth = 1.5; rr(x, y, w, h, 6); ctx.stroke();
  const cx = x + w / 2, cy = y + h / 2;
  if (f.kind === "stash") { ctx.fillStyle = "#d4af37"; ctx.fillRect(cx - 5, cy - 8, 10, 12); ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(x, y + 14, w, 2); }
  else if (f.kind === "board") { ctx.fillStyle = "#b08a5a"; ctx.fillRect(x + 6, y + 6, w - 12, h - 12); for (let i = 0; i < 5; i++) { ctx.fillStyle = ["#f0e6a0", "#e8e8e8", "#f0b0a0"][i % 3]; ctx.fillRect(x + 12 + i * 18, y + 12 + (i % 2) * 12, 14, 14); } }
  else if (f.kind === "clinic") { ctx.fillStyle = "#e8f0ea"; circle(cx, cy, 15); ctx.fillStyle = "#3fae6a"; ctx.fillRect(cx - 3, cy - 10, 6, 20); ctx.fillRect(cx - 10, cy - 3, 20, 6); }
  else if (f.kind === "bank") { ctx.fillStyle = "#8a96a0"; circle(cx, cy, 16); ctx.fillStyle = "#4b5b6a"; circle(cx, cy, 10); ctx.strokeStyle = "#d4d8dc"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 8, cy - 6); ctx.stroke(); }
  else if (f.kind === "shopc") { for (let i = 0; i < 6; i++) { ctx.fillStyle = ["#c0392b", "#e0b040", "#4aa3df"][i % 3]; ctx.fillRect(x + 10 + i * 19, y + 12, 12, 12); } ctx.fillStyle = "#2a2a2a"; ctx.fillRect(x + 14, y + 32, w - 28, 8); }
  else if (f.kind === "craft") { ctx.fillStyle = "#9aa0a6"; ctx.fillRect(x + 14, y + 14, 36, 6); ctx.fillRect(x + 60, y + 20, 26, 10); ctx.fillStyle = "#c0392b"; ctx.fillRect(x + 100, y + 12, 18, 18); ctx.fillStyle = "#e0b040"; circle(x + 135, y + 24, 7); ctx.fillStyle = "#3a3a3a"; circle(x + 135, y + 24, 3); }
  else if (f.kind === "travel") { ctx.fillStyle = "#2a2a2a"; ctx.fillRect(x + 14, y + 14, 46, 28); ctx.fillStyle = "#6fd08a"; ctx.fillRect(x + 18, y + 18, 24, 8); ctx.strokeStyle = "#aaa"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 80, y + 40); ctx.lineTo(x + 92, y + 4); ctx.stroke(); if (Math.sin(game.time / 200) > 0) { ctx.fillStyle = "#e04a4a"; circle(x + 92, y + 4, 3); } }
}

// =====================================================================
//  Personagens
// =====================================================================
// arma vista de cima, apontando para +x
function drawBulletTracer(bullet) {
  let x = bullet.px - bullet.vx * .6, y = bullet.py - bullet.vy * .6;
  const barrel = bullet.barrel;
  if (barrel) {
    const speedSquared = bullet.vx ** 2 + bullet.vy ** 2;
    const tip = ((bullet.x - barrel.x) * bullet.vx + (bullet.y - barrel.y) * bullet.vy);
    if (tip <= 0 || speedSquared === 0) return;
    const trail = ((x - barrel.x) * bullet.vx + (y - barrel.y) * bullet.vy);
    if (trail < 0) {
      x -= bullet.vx * trail / speedSquared;
      y -= bullet.vy * trail / speedSquared;
    }
  }
  const ice = bullet.fx?.id === "escopeta_mt30";
  const distance = Math.hypot(bullet.x - x, bullet.y - y);
  if (!distance) return;
  const tail = Math.min(1, 22 / distance);
  x = bullet.x + (x - bullet.x) * tail;
  y = bullet.y + (y - bullet.y) * tail;
  ctx.save();
  const light = ctx.createLinearGradient(x, y, bullet.x, bullet.y);
  light.addColorStop(0, "transparent");
  light.addColorStop(.66, ice ? "#75d5ff" : "#ff7622");
  light.addColorStop(1, ice ? "#ecfbff" : "#fff4ba");
  ctx.strokeStyle = light;
  ctx.lineWidth = 1.25;
  ctx.globalCompositeOperation = "lighter";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(bullet.x, bullet.y);
  ctx.stroke();
  ctx.restore();
}
function drawMuzzleFlash(w, x, y, angle, time) {
  if (w.id === "escopeta_mt30") {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.globalAlpha *= clamp(time / 60, 0, 1);
    ctx.globalCompositeOperation = "lighter";
    poly([[0, -2], [8, -8], [7, -3], [18, 0], [7, 3], [8, 8], [0, 2]], "#75d5ff");
    poly([[0, -1], [11, 0], [0, 1]], "#ecfbff");
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.translate(x, y); ctx.rotate(angle);
  if (w.id === "minigun_inf_dupla") {
    const power = clamp(time / 60, 0, 1);
    const phase = 1 - power;
    ctx.globalAlpha *= power;
    ctx.scale(1 + phase * .27, 1 + phase * .42);
    const heat = ctx.createRadialGradient(3, 0, 0, 3, 0, 18);
    heat.addColorStop(0, "rgba(255,193,61,.86)");
    heat.addColorStop(.42, "rgba(255,88,14,.46)");
    heat.addColorStop(1, "rgba(224,43,0,0)");
    ctx.fillStyle = heat;
    ellipse(4, 0, 20, 13);
    poly([[-2,0],[1,-5],[7,-4],[12,-9],[13,-3],[24,0],[14,2],[16,7],[7,4],[2,6]], "#ff6721");
    poly([[0,0],[4,-3],[9,-2],[12,-4],[13,-1],[19,0],[11,2],[6,3]], "#fff0af");
    ctx.fillStyle = "#ffbd63";
    ctx.fillRect(10 + phase * 14, -5 - phase * 6, 3, 1);
    ctx.fillRect(13 + phase * 12, 5 + phase * 5, 2, 1);
  } else if (WEAPON_3D[w.id]) {
    ctx.globalAlpha *= Math.min(1, time / 45);
    const glow = ctx.createRadialGradient(1, 0, 0, 1, 0, 7);
    glow.addColorStop(0, "rgba(255,242,187,.9)");
    glow.addColorStop(1, "rgba(255,117,48,0)");
    ctx.fillStyle = glow; ellipse(1, 0, 8, 5);
    ctx.fillStyle = "rgba(255,216,127,.68)";
    ctx.beginPath(); ctx.moveTo(0, -2.5); ctx.quadraticCurveTo(7, -2, 12, 0);
    ctx.quadraticCurveTo(7, 2, 0, 2.5); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = "rgba(255,220,120,0.9)";
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(18, 0); ctx.lineTo(0, 6); ctx.lineTo(4, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,220,0.9)"; circle(2, 0, 4);
  }
  ctx.restore();
}
const PREVIEW_GRENADE_MUZZLE = [.921, .765];
function drawWeaponShape(w, swing) {
  // armas com modelo próprio na mão (grip = ponto da empunhadura, de 0 a 1 no comprimento)
  const held = WEAPON_3D[w.id];
  if (held && held.grip != null) {
    const icon = weaponIcon(w, true);
    if (icon) {
      const width = (w.len || 20) + 18;
      ctx.save();
      ctx.rotate(swing);
      const originX = w.melee ? 8 : w.look === "pistol" ? 10 : 0;
      const originY = w.melee ? 6 : 0;
      if (held.heldView) ctx.filter = "none";
      const imageX = originX - width * held.grip;
      const imageY = originY - width / 2 * (held.gripY ?? .5);
      if (held.hideGrip) {
        // O recorte gira junto com a arma e esconde a parte do cabo atrás da mão.
        const gripEdge = imageX + width * .30;
        const gripTop = imageY + width * .22;
        ctx.beginPath();
        ctx.rect(imageX, imageY, width, gripTop - imageY);
        ctx.rect(gripEdge, gripTop, imageX + width - gripEdge, imageY + width / 2 - gripTop);
        ctx.clip();
      }
      ctx.drawImage(icon, imageX, imageY, width, width / 2);
      drawWeaponEnergy(ctx, w.id, originX - width * held.grip, originY - width / 4, width, true, player.flashT);
      ctx.restore();
      return;
    }
  }
  if (w.id === "besta" && CB_ZHNETS.complete && CB_ZHNETS.naturalWidth) {
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(CB_ZHNETS, -38, -10, 42, 21);   // menor e com a coronha na mão
    ctx.restore();
    return;
  }
  const L = w.len, c = w.color, dk = shade(c, -0.4);
  if (w.melee) {
    ctx.save(); ctx.rotate(swing);
    switch (w.look) {
      case "fists": break;
      case "katana": case "sword": case "knife": case "machete":
        ctx.fillStyle = "#2a1a1a"; ctx.fillRect(8, 4, 10, 4);
        ctx.fillStyle = w.look === "sword" ? "#8a8f96" : "#c9a23a"; ctx.fillRect(17, w.look === "sword" ? 0 : 2, 3, w.look === "sword" ? 12 : 8);
        if (w.legendary || w.special) { ctx.shadowColor = c; ctx.shadowBlur = 12; }
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(20, 4); ctx.lineTo(20 + L, 5); ctx.lineTo(20 + L - 6, w.look === "machete" ? 10 : 8); ctx.lineTo(20, 8); ctx.closePath(); ctx.fill();
        ctx.shadowBlur = 0; break;
      case "bat": {   // taco afinando para o cabo (fita preta) e com pregos na ponta
        poly([[8, 5], [8 + L * 0.45, 4.2], [8 + L, 3], [8 + L + 1.5, 6], [8 + L, 9], [8 + L * 0.45, 7.8], [8, 7]], c);
        ctx.fillStyle = "#2a2622"; ctx.fillRect(6, 4.8, 9, 2.4);
        ctx.fillStyle = "#b9bcc0"; for (let i = 0; i < 4; i++) ctx.fillRect(8 + L * (0.7 + i * 0.08), i % 2 ? 2.2 : 8.6, 1.2, 1.4);
        break;
      }
      case "hammer": ctx.fillStyle = "#5a3d22"; ctx.fillRect(8, 4, L, 4); ctx.fillStyle = c; ctx.fillRect(4 + L, -4, 12, 20); break;
      case "chainsaw":
        ctx.fillStyle = c; ctx.fillRect(4, 0, 16, 14); ctx.fillStyle = "#9aa0a6"; ctx.fillRect(20, 3, L, 8);
        ctx.fillStyle = "#2a2a2a"; for (let i = 0; i < L; i += 5) { ctx.fillRect(20 + i + ((game.time / 20) % 5), 1, 2, 2); ctx.fillRect(20 + i + ((game.time / 20) % 5), 11, 2, 2); } break;
      default: // machado
        ctx.fillStyle = "#6b4a2b"; ctx.fillRect(8, 4, L, 4);
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(8 + L - 10, 2); ctx.lineTo(8 + L + 2, -6); ctx.lineTo(8 + L + 6, 6); ctx.lineTo(8 + L - 10, 8); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    return;
  }
  switch (w.look) {
    case "pistol": case "revolver":
      ctx.fillStyle = dk; ctx.fillRect(10, -3, L - 2, 6); ctx.fillStyle = c; ctx.fillRect(12, -2.5, L - 5, 3);
      if (w.look === "revolver") { ctx.fillStyle = dk; circle(14, 0, 4.5); } break;
    case "shotgun":
      ctx.fillStyle = w.wood ? "#5a3a1e" : dk; ctx.fillRect(2, -3, 10, 6);
      ctx.fillStyle = "#2a2a2a"; ctx.fillRect(10, -2.5, L, 5); ctx.fillStyle = w.wood ? "#6b4a2b" : c; ctx.fillRect(18, -3.5, 10, 7);
      if (w.drum) { ctx.fillStyle = dk; circle(16, 4, 5); } break;
    case "rifle":
      ctx.fillStyle = c; ctx.fillRect(0, -3, 14, 6); ctx.fillStyle = "#1e1e1e"; ctx.fillRect(12, -2, L, 4);
      ctx.fillStyle = "#111"; ctx.fillRect(16, -6, 14, 3); circle(17, -4.5, 2.5); circle(29, -4.5, 2.5);
      if (w.explode) { ctx.fillStyle = "#8fb3ff"; ctx.fillRect(12 + L - 6, -2, 6, 4); } break;
    case "crossbow":
      ctx.fillStyle = "#5a4a32"; ctx.fillRect(2, -2.5, L, 5);
      ctx.strokeStyle = "#2a2a2a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(L - 4, -12); ctx.quadraticCurveTo(L + 6, 0, L - 4, 12); ctx.stroke();
      ctx.strokeStyle = "#ccc"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(L - 4, -12); ctx.lineTo(12, 0); ctx.lineTo(L - 4, 12); ctx.stroke(); break;
    case "flamer":
      ctx.fillStyle = c; ctx.fillRect(-6, -9, 10, 18); ctx.fillStyle = "#2a2a2a"; ctx.fillRect(6, -2.5, L, 5);
      ctx.fillStyle = "#e0b040"; ctx.fillRect(6 + L, -3, 4, 6);
      ctx.fillStyle = `rgba(255,150,60,${0.6 + 0.4 * Math.sin(game.time / 60)})`; circle(12 + L, 0, 2.5); break;
    case "minigun": case "lmg":
      ctx.fillStyle = c; ctx.fillRect(0, -6, 18, 12);
      ctx.fillStyle = "#1e1e1e";
      if (w.look === "minigun") for (let i = -1; i <= 1; i++) ctx.fillRect(16, i * 3 - 1, L, 2.2); else ctx.fillRect(16, -2, L, 4);
      ctx.fillStyle = "#3d4436"; ctx.fillRect(4, 6, 12, 7); break;
    case "smg":
      ctx.fillStyle = c; ctx.fillRect(6, -3, L - 4, 6); ctx.fillStyle = "#1a1a1a"; ctx.fillRect(4 + L, -1.5, 6, 3);
      ctx.fillStyle = dk; ctx.fillRect(12, 3, 4, 8); break;
    default: // fuzil de assalto
      ctx.fillStyle = w.wood || w.legendary ? (w.legendary ? c : "#5a3d22") : dk; ctx.fillRect(2, -3, 10, 6);
      ctx.fillStyle = w.legendary ? shade(c, -0.2) : w.wood ? "#222" : c; ctx.fillRect(10, -3, L - 4, 6);
      ctx.fillStyle = "#1a1a1a"; ctx.fillRect(10 + L - 6, -1.5, 8, 3);
      ctx.fillStyle = w.legendary ? shade(c, -0.35) : "#333"; ctx.save(); ctx.translate(18, 3); ctx.rotate(0.3); ctx.fillRect(0, 0, 5, 9); ctx.restore();
  }
}
// braço em dois pedaços (ombro → cotovelo → mão), dobrando para fora do corpo
function limb(sx, sy, hx, hy, out, col, w1, w2) {
  const mx = (sx + hx) / 2, my = (sy + hy) / 2, dx = hx - sx, dy = hy - sy, L = Math.hypot(dx, dy) || 1;
  const bend = Math.max(0, 15 - L) * 0.55 * out;
  const ex = mx - (dy / L) * bend, ey = my + (dx / L) * bend;
  ctx.strokeStyle = col; ctx.lineCap = "round";
  ctx.lineWidth = w1; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.strokeStyle = shade(col, -0.12); ctx.lineWidth = w2; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
}
// capa presa nos ombros, balança com o vento e estica para trás quando anda
function drawCape(cp, p) {
  const t = game.time / 170, run = p.moving ? (p.sprinting ? 1.5 : 1) : 0.35;
  const len = 20 + run * 7, sw = Math.sin(t + p.x * 0.01) * (2 + run * 2.5), sw2 = Math.sin(t * 1.3 + 1) * (2 + run * 2);
  ctx.fillStyle = shade(cp.color, -0.2);
  ctx.beginPath(); ctx.moveTo(-1, -11);
  ctx.quadraticCurveTo(-len * 0.55, -15 + sw2, -len, -12 + sw);
  ctx.lineTo(-len - 2, 12 + sw);
  ctx.quadraticCurveTo(-len * 0.55, 15 + sw2, -1, 11); ctx.closePath(); ctx.fill();
  ctx.fillStyle = cp.color;
  ctx.beginPath(); ctx.moveTo(-2, -10);
  ctx.quadraticCurveTo(-len * 0.5, -12 + sw2, -len + 3, -9 + sw);
  ctx.lineTo(-len + 2, 9 + sw);
  ctx.quadraticCurveTo(-len * 0.5, 12 + sw2, -2, 10); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 1;
  for (const k of [-4, 4]) { ctx.beginPath(); ctx.moveTo(-4, k); ctx.quadraticCurveTo(-len * 0.5, k * 1.4 + sw2 * 0.6, -len + 2, k * 1.6 + sw); ctx.stroke(); }
  if (cp.trim) { ctx.strokeStyle = cp.trim; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-len + 3, -9 + sw); ctx.lineTo(-len + 2, 9 + sw); ctx.stroke(); }
}
function drawPlayer() {
  const w = curW(), p = player, basePal = SKINS[save.skin] || SKINS[0];
  const pal = { ...basePal, jacket: (clothingGet("jacket") || {}).color || basePal.jacket,
    pants: (clothingGet("pants") || {}).color || basePal.pants };
  const bootColor = (clothingGet("boots") || {}).color || "#1e1a16";
  const skinC = pal.mask || pal.helmet || pal.skin === "#141414" ? "#2e2e2e" : pal.skin;
  const glove = pal.mask || pal.helmet || pal.hood ? "#2a2826" : skinC;
  ctx.fillStyle = "rgba(0,0,0,0.35)"; ellipse(p.x + 4, p.y + 6, 17, 13);
  // ---- pernas: seguem a direção em que você anda, passada alternada ----
  const ma = p.moving && p.moveAng != null ? p.moveAng : (p.bodyAng != null ? p.bodyAng : p.angle);
  const ph = Math.sin(p.walk), stride = ph * (p.sprinting ? 15 : 12) * (p.walkBlend != null ? p.walkBlend : (p.moving ? 1 : 0));
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ma);
  for (const [side, st] of [[-1, stride], [1, -stride]]) {
    ctx.strokeStyle = pal.pants; ctx.lineWidth = 6.5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, side * 4.5); ctx.lineTo(st, side * 5.5); ctx.stroke();
    ctx.fillStyle = bootColor; ellipse(st + 2.5 * Math.sign(st || 1), side * 5.5, 4.6, 3.4);
  }
  ctx.restore();
  // ---- tronco, capa, braços e arma: seguem a mira ----
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
  const cp = CAPES[save.cape | 0];
  if (cp && cp.color) drawCape(cp, p);
  const breathe = p.moving ? Math.sin(p.walk * 2) * 0.6 : Math.sin(game.time / 600) * 0.4;
  // mochila nas costas
  ctx.fillStyle = "#4a3c28"; rr(-15, -7, 8, 14, 3); ctx.fill(); ctx.fillStyle = "#5e4c32"; ctx.fillRect(-14, -5, 6, 3);
  // ombros e peito
  ctx.fillStyle = shade(pal.jacket, -0.18); ellipse(-0.5, 0, 9 + breathe * 0.3, 14.5);
  ctx.fillStyle = pal.jacket; ellipse(0.5, 0, 8, 13.2);
  ctx.fillStyle = "rgba(255,255,255,0.07)"; ellipse(2.5, -4, 4, 6);
  if (pal.accent) { ctx.strokeStyle = pal.accent; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-5, -10); ctx.lineTo(5, 10); ctx.stroke(); }
  if (vestVisible()) { ctx.fillStyle = vestDefinition(save.vest).color; ellipse(0.5, 0, 6.5, 10.5); ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(-1, -8, 2, 16); ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.fillRect(2, -7, 3, 14); }
  // onde ficam as mãos com cada tipo de arma
  const SL = { x: 1, y: -11 }, SR = { x: 1, y: 11 };
  let HL, HR, swing = 0;
  const armSwing = p.moving ? -ph * 5 : 0;
  if (w.fists) {
    const jab = game.slashT > 0 ? Math.sin((game.slashT / 200) * Math.PI) * 9 : 0;
    HL = { x: 12, y: -6 }; HR = { x: 12 + jab, y: 6 };
  } else if (w.melee) {
    swing = game.slashT > 0 ? -game.slashA + (1 - game.slashT / 200) * game.slashA * 2 : -0.5;
    HR = { x: Math.cos(swing) * 9 - Math.sin(swing) * 6, y: Math.sin(swing) * 9 + Math.cos(swing) * 6 };
    HL = { x: 3 + armSwing, y: -13 };
  } else {
    // pegada de cada tipo de arma (mão de trás no gatilho, mão da frente no guarda-mão)
    const L = w.len, kick = p.flashT > 0 ? -2 : 0;
    const G = {
      pistol: [[12, 2], [10.5, -1.5]], revolver: [[12, 2], [10.5, -1.5]],
      shotgun: [[11, 2.5], [23, 0.5]], rifle: [[12, 2.5], [12 + L * 0.55, 0.5]],
      smg: [[9, 2.5], [6 + L * 0.62, 0.5]], minigun: [[8, 6], [20 + L * 0.25, -6]], lmg: [[8, 5], [16 + L * 0.45, 0.5]],
      flamer: [[8, 2.5], [6 + L * 0.5, 0.5]], crossbow: [[8, 2.5], [2 + L * 0.55, 0.5]]
    }[w.look] || [[11, 2.5], [10 + L * 0.55, 0.5]];
    HR = { x: G[0][0] + kick, y: G[0][1] }; HL = { x: G[1][0] + kick, y: G[1][1] };
  }
  // arma (por baixo das mãos)
  ctx.save();
  if (p.flashT > 0 && !w.melee) ctx.translate(-2, 0);
  // na mão a arma é desenhada vista de cima (as imagens laterais ficam nos menus)
  if (!w.fists) {
    ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 2; ctx.shadowOffsetX = 1.5; ctx.shadowOffsetY = 1.5;
    drawWeaponShape(w, swing);
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    if (!w.melee && w.rar >= 3) { ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = RARITY[w.rar].color + "33"; ellipse(8 + w.len / 2, 0, w.len / 2 + 4, 5); ctx.globalCompositeOperation = "source-over"; }
  }
  ctx.restore();
  // braços e mãos por cima da arma: a arma fica "na mão"
  limb(SL.x, SL.y, HL.x, HL.y, -1, pal.jacket, 5, 4.2);
  limb(SR.x, SR.y, HR.x, HR.y, 1, pal.jacket, 5, 4.2);
  ctx.fillStyle = shade(pal.jacket, 0.08); circle(SL.x, SL.y, 3.6); circle(SR.x, SR.y, 3.6);
  ctx.fillStyle = glove; circle(HL.x, HL.y, 3.1); circle(HR.x, HR.y, 3.1);
  ctx.fillStyle = "rgba(0,0,0,0.2)"; circle(HL.x - 0.8, HL.y + 0.8, 1.4); circle(HR.x - 0.8, HR.y + 0.8, 1.4);
  // cabeça (muda com o personagem)
  ctx.fillStyle = "rgba(0,0,0,0.25)"; circle(1, 1.5, 8);
  if (pal.hood || pal.helmet) {
    ctx.fillStyle = pal.hood || pal.helmet; circle(1, 0, 8.2);
    ctx.fillStyle = pal.skin; ellipse(5, 0, 3, 5);
    if (pal.helmet) { ctx.fillStyle = pal.accent || "#888"; ctx.fillRect(4, -4, 4, 8); }
  } else if (pal.mask) {
    ctx.fillStyle = pal.mask; circle(1, 0, 7.8);
    ctx.fillStyle = "#1a1a1a"; circle(6, -3, 2.2); circle(6, 3, 2.2); ctx.fillStyle = "#555"; circle(8, 0, 2.5);
  } else {
    ctx.fillStyle = pal.skin; circle(2, 0, 7.5);
    ctx.fillStyle = shade(pal.skin, -0.2); ellipse(8.5, 0, 1.6, 2); // nariz
    ctx.fillStyle = pal.hair; ctx.beginPath(); ctx.arc(0, 0, 7.8, Math.PI * 0.5, Math.PI * 1.5); ctx.fill();
    if (pal.cap) { ctx.fillStyle = pal.cap; ctx.beginPath(); ctx.arc(0, 0, 7.6, Math.PI * 0.6, Math.PI * 1.4); ctx.fill(); ellipse(6, 0, 4, 6); }
    if (pal.band) { ctx.strokeStyle = pal.band; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(1, 0, 7, -1.3, 1.3); ctx.stroke(); }
    if (pal.glasses) { ctx.fillStyle = "#111"; ctx.fillRect(6, -4, 2, 8); }
  }
  ctx.fillStyle = "rgba(255,255,255,0.1)"; circle(3, -3, 3);
  ctx.restore();
  if (p.flashT > 0 && !p.thunderFlash && !w.melee && w.muzzleFlash !== false) {
    const muzzle = muzzlePoint();
    const barrel = wallShotOrigin(chestPoint(), muzzle, p.angle);
    if (!barrel.blocked) drawMuzzleFlash(w, barrel.x, barrel.y, p.angle, p.flashT);
  }
  if (game.slashT > 0) {
    ctx.strokeStyle = `rgba(230,240,245,${(game.slashT / 200) * 0.7})`; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(p.x, p.y, game.slashR, game.slash - game.slashA, game.slash + game.slashA); ctx.stroke();
  }
}
function drawZombieFx(z) {
  if (z.burn > 0) {
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 3; i++) {
      const a = game.time / 90 + i * 2.1;
      ctx.fillStyle = `rgba(255,${120 + i * 40},40,0.45)`; circle(z.x + Math.cos(a) * z.r * 0.5, z.y + Math.sin(a) * z.r * 0.5 - 4, z.r * 0.45);
    }
    ctx.globalCompositeOperation = "source-over";
  }
  if (z.stun > 0) for (let i = 0; i < 3; i++) { const a = game.time / 150 + i * 2.1; txt("✦", z.x + Math.cos(a) * z.r, z.y - z.r - 4 + Math.sin(a) * 4, 11, "#ffe66a", "center", true); }
  if (z.windT > 0) { ctx.strokeStyle = "rgba(255,60,40,0.8)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(z.x, z.y); ctx.lineTo(z.x + Math.cos(z.chargeAng) * 120, z.y + Math.sin(z.chargeAng) * 120); ctx.stroke(); }
  if (z.blastT > 0) {
    const progress = clamp(1 - z.blastT / ABOMINATION_WINDUP_MS, 0, 1);
    ctx.strokeStyle = `rgba(255,105,49,${.25 + .55 * progress})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(z.x, z.y, ABOMINATION_BLAST_RADIUS * (.35 + .65 * progress), 0, Math.PI * 2); ctx.stroke();
  }
}
function drawDog(z) {
  const s = z.r / 11;
  ctx.fillStyle = "rgba(0,0,0,0.35)"; ellipse(z.x + 3, z.y + 5, z.r * 1.4, z.r * 0.7, z.angle);
  ctx.save(); ctx.translate(z.x, z.y); ctx.rotate(z.angle);
  const leg = Math.sin(z.anim * 2) * 5 * s;
  ctx.fillStyle = "#3a2e26";
  ellipse(8 * s + leg, -6 * s, 3 * s, 2 * s); ellipse(8 * s - leg, 6 * s, 3 * s, 2 * s); ellipse(-9 * s - leg, -6 * s, 3 * s, 2 * s); ellipse(-9 * s + leg, 6 * s, 3 * s, 2 * s);
  ctx.strokeStyle = "#4a3a2e"; ctx.lineWidth = 3 * s; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-13 * s, 0); ctx.lineTo(-20 * s, Math.sin(z.anim * 3) * 4 * s); ctx.stroke();
  ctx.fillStyle = "#5a4636"; ellipse(0, 0, 14 * s, 6.5 * s);
  ctx.fillStyle = "rgba(120,20,20,0.6)"; circle(-3 * s, 2 * s, 2.5 * s); ctx.fillStyle = "#c9b8a8"; ellipse(-2 * s, -3 * s, 4 * s, 1.2 * s);
  ctx.fillStyle = "#4a3a2e"; ellipse(15 * s, 0, 6 * s, 5 * s); ellipse(21 * s, 0, 3.5 * s, 2.8 * s);
  ctx.fillStyle = "#2a1e18"; poly([[12 * s, -4 * s], [9 * s, -8 * s], [15 * s, -5 * s]], "#2a1e18"); poly([[12 * s, 4 * s], [9 * s, 8 * s], [15 * s, 5 * s]], "#2a1e18");
  ctx.fillStyle = z.state === "chase" ? "#ff3b2f" : "#1a1a14"; circle(17 * s, -2 * s, 1.3 * s); circle(17 * s, 2 * s, 1.3 * s);
  if (z.flash > 0) { ctx.globalAlpha = 0.6; ctx.fillStyle = "#fff"; ellipse(0, 0, 15 * s, 7 * s); ctx.globalAlpha = 1; }
  ctx.restore();
}
function drawMonster(z) {
  const s = z.r / 22, abom = z.type === "abomination", t = game.time;
  ctx.fillStyle = "rgba(0,0,0,0.4)"; ellipse(z.x + 5, z.y + 7, z.r * 1.2, z.r * 0.95);
  ctx.save(); ctx.translate(z.x, z.y); ctx.rotate(z.angle);
  const body = abom ? "#6a4a5a" : "#5a6a52", dark = shade(body, -0.35), sway = Math.sin(z.anim) * 4 * s;
  ctx.fillStyle = dark; ellipse(sway - 4 * s, -10 * s, 8 * s, 6 * s); ellipse(-sway - 4 * s, 10 * s, 8 * s, 6 * s);
  // braços enormes
  ctx.strokeStyle = body; ctx.lineWidth = (abom ? 13 : 10) * s; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(0, -16 * s); ctx.lineTo(22 * s + sway, -20 * s); ctx.moveTo(0, 16 * s); ctx.lineTo(22 * s - sway, 20 * s); ctx.stroke();
  ctx.fillStyle = "#e8dcc8"; for (const yy of [-20, 20]) { poly([[24 * s, (yy - 4) * s], [33 * s, yy * s], [24 * s, (yy + 4) * s]], "#e8dcc8"); }
  ctx.fillStyle = body; ellipse(0, 0, 17 * s, 22 * s);
  ctx.fillStyle = dark; for (let i = -2; i <= 2; i++) poly([[-12 * s, (i * 7 - 3) * s], [-24 * s, i * 7 * s], [-12 * s, (i * 7 + 3) * s]], dark);
  ctx.fillStyle = abom ? "rgba(200,80,120,0.5)" : "rgba(140,200,90,0.45)";
  for (let i = 0; i < 4; i++) circle(Math.cos(i * 1.7) * 9 * s, Math.sin(i * 2.3) * 13 * s, (3 + (i % 2) * 2) * s * (1 + 0.15 * Math.sin(t / 200 + i)));
  ctx.fillStyle = shade(body, 0.1); circle(8 * s, 0, 9 * s);
  ctx.fillStyle = "#1a0a0a"; ellipse(15 * s, 0, 3 * s, 5 * s);
  ctx.fillStyle = z.state === "chase" ? "#ff3b2f" : "#3a1a1a"; circle(11 * s, -4 * s, 2 * s); circle(11 * s, 4 * s, 2 * s);
  if (abom) { ctx.fillStyle = "#ff3b2f"; circle(5 * s, -7 * s, 1.6 * s); circle(5 * s, 7 * s, 1.6 * s); }
  if (z.flash > 0) { ctx.globalAlpha = 0.55; ctx.fillStyle = "#fff"; ellipse(0, 0, 17 * s, 22 * s); ctx.globalAlpha = 1; }
  ctx.restore();
}
function drawZombie(z) {
  if (z.hp <= 0) return;
  if (z.type === "alce_natal") { drawChristmasBoss(z, "alce"); drawZombieFx(z); return; }
  if (z.boss && z.bossId) { drawBoss(z); return; }
  if (!z.boss && z.type === "dog") { drawZombieFx(z); if (drawZombieSprite(z)) return; }  // cão 3D (spritesheet)
  if (!z.boss && (z.type === "dog" || z.type === "abomination")) {
    if (z.type === "dog") drawDog(z);
    else if (!drawEnemyAtlas(z, z.type)) drawMonster(z);
    drawZombieFx(z);
    if (z.alertT > 0) txt("!", z.x, z.y - z.r - 8, 20, "#e03a2f", "center", true);
    if (z.hp < z.maxHp) {
      ctx.fillStyle = "rgba(0,0,0,0.7)"; ctx.fillRect(z.x - z.r, z.y - z.r - 9, z.r * 2, 4);
      ctx.fillStyle = "#c0392b"; ctx.fillRect(z.x - z.r, z.y - z.r - 9, z.r * 2 * Math.max(0, z.hp / z.maxHp), 4);
    }
    return;
  }
  drawZombieFx(z);
  if (drawZombieSprite(z)) return; // zumbi humanoide com spritesheet (câmera inclinada)
  const s = z.r / 13, t = z.type;
  if (z.boss) {
    const g = ctx.createRadialGradient(z.x, z.y, z.r * 0.5, z.x, z.y, z.r * 2.2);
    g.addColorStop(0, "rgba(200,40,30,0.35)"); g.addColorStop(1, "rgba(200,40,30,0)");
    ctx.fillStyle = g; circle(z.x, z.y, z.r * 2.2);
  }
  ctx.fillStyle = "rgba(0,0,0,0.35)"; ellipse(z.x + 4, z.y + 6, z.r * 1.1, z.r * 0.85);
  ctx.save(); ctx.translate(z.x, z.y); ctx.rotate(z.angle);
  const sway = Math.sin(z.anim) * 4 * s, lunge = z.lunge > 0 ? 6 * s : 0;
  // pernas: passada alternada (o comum arrasta uma perna, o corredor dá passos longos)
  const ph = Math.sin(z.anim), big = t === "brute" || z.boss;
  const amp = (t === "runner" ? 11 : 7.5) * s, pants = shade(z.cloth, -0.4);
  for (const [side, k] of [[-1, 1], [1, -1]]) {
    const limp = t === "walker" && side > 0 ? 0.45 : 1, st = ph * amp * k * limp;
    ctx.strokeStyle = pants; ctx.lineWidth = (big ? 8 : 6) * s; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, side * 4.5 * s); ctx.lineTo(st, side * 5.5 * s); ctx.stroke();
    ctx.fillStyle = "#1c1a16"; ellipse(st + 2 * s, side * 5.5 * s, 4.2 * s, 3.2 * s);
  }
  // braços com cotovelo: esticados para frente (o corredor balança os braços)
  const skinD = shade(z.skin, -0.15), aw = (big ? 6 : 4.4) * s;
  let HL, HR;
  if (t === "runner") { HL = { x: (-3 - ph * 6) * s, y: -13 * s }; HR = { x: (-3 + ph * 6) * s, y: 13 * s }; }
  else {
    const reach = 17 * s + lunge, wob = Math.sin(z.anim * 0.5 + 1) * 2 * s;
    HL = { x: reach + sway * 0.5, y: -7 * s + wob }; HR = { x: reach - sway * 0.5, y: 7 * s - wob };
  }
  limb(1 * s, -10 * s, HL.x, HL.y, -1, z.skin, aw, aw * 0.85);
  limb(1 * s, 10 * s, HR.x, HR.y, 1, z.skin, aw, aw * 0.85);
  ctx.fillStyle = skinD; circle(HL.x, HL.y, aw * 0.62); circle(HR.x, HR.y, aw * 0.62);
  ctx.fillStyle = z.cloth; ellipse(0, 0, (t === "runner" ? 7 : 8.5) * s, 13 * s);
  ctx.fillStyle = "rgba(110,10,10,0.6)"; circle((z.stains[0] - 0.5) * 8 * s, (z.stains[1] - 0.5) * 18 * s, 3 * s); circle((z.stains[2] - 0.5) * 6 * s, (z.stains[0] - 0.5) * 14 * s, 2 * s);
  if (t === "spitter" && !z.boss) {
    const pulse = 0.8 + 0.2 * Math.sin(game.time / 150);
    ctx.fillStyle = `rgba(143,209,79,${0.8 * pulse})`; circle(-7 * s, 0, 6 * s * pulse);
    ctx.fillStyle = "rgba(220,255,160,0.5)"; circle(-8 * s, -2 * s, 2 * s);
  }
  if (z.boss) { ctx.fillStyle = "#2a1a14"; for (const yy of [-8, 0, 8]) poly([[-6 * s, (yy - 3) * s], [-15 * s, yy * s], [-6 * s, (yy + 3) * s]], "#3a2018"); }
  ctx.fillStyle = z.skin; circle(2 * s, 0, 7 * s);
  ctx.fillStyle = "rgba(0,0,0,0.18)"; circle(0, 2 * s, 4 * s);
  const chase = z.state === "chase";
  ctx.fillStyle = chase ? "#ff3b2f" : "#1a2214";
  circle(7 * s, -2.6 * s, 1.8 * s); circle(7 * s, 2.6 * s, 1.8 * s);
  if (z.flash > 0) { ctx.globalAlpha = 0.6; ctx.fillStyle = "#fff"; circle(0, 0, z.r); ctx.globalAlpha = 1; }
  ctx.restore();
  if (z.alertT > 0) txt("!", z.x, z.y - z.r - 8, 20, "#e03a2f", "center", true);
  if (!z.boss && z.hp < z.maxHp) {
    ctx.fillStyle = "rgba(0,0,0,0.7)"; ctx.fillRect(z.x - 13, z.y - z.r - 9, 26, 4);
    ctx.fillStyle = "#c0392b"; ctx.fillRect(z.x - 13, z.y - z.r - 9, 26 * Math.max(0, z.hp / z.maxHp), 4);
  }
}
function thunderInk(alpha) { return "rgba(44,188,255," + alpha + ")"; }
function thunderStroke(points, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.stroke();
}
function drawThunderShots(ground) {
  if (!game.thunderBeams?.length) return;
  const area = game.inside || world.cell, now = performance.now();
  const duration = THUNDER_FLASH_MS + THUNDER_FADE_MS;
  game.thunderBeams = game.thunderBeams.filter(shot => shot.area === area && now - shot.began < duration);
  for (const shot of game.thunderBeams) {
    const age = now - shot.began;
    const reach = shot.range * Math.min(1, age / THUNDER_TRAVEL_MS);
    if (reach <= 0) continue;
    const alpha = (1 - Math.max(0, age - THUNDER_FLASH_MS) / THUNDER_FADE_MS) ** 1.45;
    ctx.save();
    ctx.translate(shot.x, shot.y);
    ctx.rotate(shot.angle);
    ctx.globalCompositeOperation = "lighter";
    ctx.beginPath();
    ctx.rect(-18, -76, reach + 18, 152);
    ctx.clip();
    if (ground) {
      const radius = 72;
      ctx.translate(reach / 2, 0);
      ctx.scale((reach / 2 + 29) / radius, 0.72);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      glow.addColorStop(0, "rgba(165,237,255," + alpha * 0.57 + ")");
      glow.addColorStop(0.4, thunderInk(alpha * 0.48));
      glow.addColorStop(0.78, thunderInk(alpha * 0.30));
      glow.addColorStop(1, thunderInk(0));
      ctx.fillStyle = glow;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    } else {
      let seed = shot.seed;
      const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000);
      const points = [[0, 0], [Math.min(reach, 90), 0]];
      let side = noise() < .5 ? -1 : 1, offset = 0;
      for (let x = 104; x < reach; x += 12 + noise() * 17) {
        side *= -1;
        offset = side * (3 + noise() * 9);
        points.push([x, offset]);
      }
      if (reach > 90) points.push([reach, offset * .58]);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.save();
      ctx.shadowColor = thunderInk(alpha * .8);
      ctx.shadowBlur = 22;
      thunderStroke(points, 16, thunderInk(alpha * .24));
      thunderStroke(points, 6, thunderInk(alpha * .74));
      ctx.restore();
      thunderStroke(points, 26, thunderInk(alpha * .11));
      thunderStroke(points, 9, thunderInk(alpha * .35));
      thunderStroke(points, 3.5, thunderInk(alpha * .88));
      thunderStroke(points, 1.8, "rgba(231,252,255," + alpha + ")");
      const bent = points.slice(1);
      if (bent.length >= 3) for (const side of [-1, 1]) {
        const filament = bent.map(([x, y], i) =>
          [x, i === 0 || i === bent.length - 1 ? y : y + side * (1.5 + Math.abs(Math.sin(i * .91 + age / 40)) * 2.7)]);
        thunderStroke(filament, .72, thunderInk(alpha * .30));
      }
      for (const [fraction, side] of [[.33, -1], [.72, 1]]) {
        const target = points.find(([x]) => x >= 90 + (shot.range - 90) * fraction);
        if (!target || target[0] < 100 || target[0] + 24 > reach) continue;
        const [x, y] = target;
        const arc = [[x, y], [x + 7, y + side * 6], [x + 13, y + side * 4], [x + 24, y + side * 16]];
        thunderStroke(arc, 2.5, thunderInk(alpha * .18));
        thunderStroke(arc, 1, thunderInk(alpha * .55));
      }
      for (const hit of shot.hits) {
        if (hit.forward > reach) break;
        const glow = ctx.createRadialGradient(hit.forward, hit.lateral, 0, hit.forward, hit.lateral, 21);
        glow.addColorStop(0, thunderInk(alpha * .66));
        glow.addColorStop(1, thunderInk(0));
        ctx.fillStyle = glow;
        ctx.fillRect(hit.forward - 21, hit.lateral - 21, 42, 42);
      }
    }
    ctx.restore();
  }
}
function drawProjectiles() {
  drawThunderShots(false);
  for (const b of bullets) {
    if (b.infernal && !b.bolt) {
      const dx = b.x - b.px, dy = b.y - b.py;
      const tail = Math.min(1, 6 / (Math.hypot(dx, dy) || 1));
      ctx.save();
      ctx.strokeStyle = "#fb7fc9d9";
      ctx.lineWidth = 1.05;
      ctx.beginPath(); ctx.moveTo(b.x - dx * tail, b.y - dy * tail); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
      continue;
    }
    if (b.infernal) {
      const a = Math.atan2(b.vy,b.vx), tail = 11;
      ctx.save(); ctx.translate(b.x,b.y); ctx.rotate(a);
      ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      ctx.strokeStyle = "#d5442655";
      ctx.lineWidth = 2.1;
      ctx.beginPath(); ctx.moveTo(-tail,0); ctx.lineTo(2,0); ctx.stroke();
      ctx.strokeStyle = "#efa15d"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-tail * .66,0); ctx.lineTo(3,0); ctx.stroke();
      poly([[0,-1.3],[3,0],[0,1.3]], "#ffe5b4");
      ctx.fillStyle = "#ff7d3e"; circle(-tail + 2, Math.sin(b.x * .27) * 1.3, .65);
      ctx.restore();
      continue;
    }
    if (b.fire) { if (b.fx?.id === 'lancachamas_natalino') continue;
      const age = 1 - b.life / b.max, r = 5 + age * 16;
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(255,${Math.round(180 - age * 140)},40,${0.55 * (1 - age)})`; circle(b.x, b.y, r);
      ctx.fillStyle = `rgba(255,240,180,${0.5 * (1 - age)})`; circle(b.x, b.y, r * 0.4);
      ctx.globalCompositeOperation = "source-over";
      continue;
    }
    if (b.arcLanding) {
      const arc = b.arcLanding;
      const progress = 1 - b.life / b.max;
      const count = Math.min(7, Math.floor(progress * 20));
      for (let i = count; i >= 1; i--) {
        const along = Math.max(0, progress - i * .05);
        const x = arc.fromX + (arc.toX - arc.fromX) * along;
        const y = arc.fromY + (arc.toY - arc.fromY) * along;
        const radius = 2 + i * .55;
        const smoke = ctx.createRadialGradient(x, y, 0, x, y, radius);
        smoke.addColorStop(0, `rgba(207,200,182,${.30 - i * .026})`);
        smoke.addColorStop(1, "rgba(207,200,182,0)");
        ctx.fillStyle = smoke;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      continue;
    }
    if (b.grenade) {
      ctx.fillStyle = "#2a2a2a"; circle(b.x, b.y, 5); ctx.fillStyle = "#c0392b"; circle(b.x, b.y, 2);
      ctx.fillStyle = "rgba(180,180,180,0.25)"; circle(b.px - b.vx * 2, b.py - b.vy * 2, 4);
      continue;
    }
    if (b.bolt) {
      const a = Math.atan2(b.vy, b.vx);
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a); ctx.fillStyle = "#8a6a45"; ctx.fillRect(-16, -1, 16, 2); poly([[0, -3], [5, 0], [0, 3]], "#c9ced2"); ctx.restore();
      continue;
    }
    ctx.strokeStyle = b.explode ? "rgba(150,190,255,0.95)" : b.color || (b.big ? "rgba(255,240,180,0.95)" : "rgba(255,225,140,0.85)"); ctx.lineWidth = b.big ? 2.5 : 1.8;
    drawBulletTracer(b);
  }
  drawNatalJet();
  for (const f of game.flashes) {
    const k = f.t / 220;
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
    g.addColorStop(0, `rgba(255,230,160,${0.8 * k})`); g.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = g; circle(f.x, f.y, f.r);
    ctx.globalCompositeOperation = "source-over";
  }
  for (const s of game.spits) {
    ctx.fillStyle = s.orb ? "rgba(145,86,239,.45)" : "rgba(143,209,79,0.35)"; circle(s.x, s.y, s.orb ? 14 : 9);
    ctx.fillStyle = s.orb ? "#d9b4ff" : "#a6e05a"; circle(s.x, s.y, s.orb ? 7 : 5);
  }
  for (const p of game.parts) {
    ctx.globalAlpha = Math.min(1, p.life / (p.max * 0.5));
    ctx.fillStyle = p.color;
    if (p.shell) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-2, -1, 4, 2); ctx.restore(); }
    else circle(p.x, p.y, p.size);
  }
  ctx.globalAlpha = 1;
}

// =====================================================================
//  Luz (dia e noite, lanterna, postes) e efeitos de tela
// =====================================================================
function holeTo(c, x, y, r, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
}
function hole(x, y, r, a) { holeTo(lctx, x, y, r, a); }
function drawLighting() { drawLightingDark(); drawFlashBeamAdd(); }
// Modo Baixo (sem WebGL): o facho da lanterna também clareia a cena, de dia ou dentro de casa
function drawFlashBeamAdd() {
  if (game.over || !flashlightActive()) return;
  const chest = typeof chestPoint === "function" ? chestPoint() : player, px = chest.x - cam.x, py = chest.y - cam.y;
  if (!FLASH_GLOW.c) { FLASH_GLOW.c = document.createElement("canvas"); FLASH_GLOW.x = FLASH_GLOW.c.getContext("2d"); }
  const gc = FLASH_GLOW.c, gx = FLASH_GLOW.x;
  if (gc.width !== W || gc.height !== H) { gc.width = W; gc.height = H; }
  gx.setTransform(1, 0, 0, 1, 0, 0); gx.globalCompositeOperation = "source-over"; gx.clearRect(0, 0, W, H);
  // mesmo visual do modo WebGL: cone reto saindo do peito, miolo forte, dissipando ao longo do comprimento
  const Lb = flashBeamLen(), hw = Math.tan(FLASH_HALF);
  gx.save(); gx.translate(px, py); gx.rotate(player.angle); gx.filter = "blur(8px)";
  const cone = (w, a0) => {
    const g = gx.createLinearGradient(0, 0, Lb, 0);
    g.addColorStop(0, `rgba(255,230,180,${a0 * 0.6})`); g.addColorStop(0.25, `rgba(255,228,175,${a0})`); g.addColorStop(1, "rgba(255,220,160,0)");
    gx.fillStyle = g; gx.beginPath(); gx.moveTo(0, -2); gx.lineTo(Lb, -Lb * w); gx.lineTo(Lb, Lb * w); gx.lineTo(0, 2); gx.closePath(); gx.fill();
  };
  cone(hw * 0.85, 0.5 * FLASHLIGHT_INTENSITY); cone(hw * 0.45, 0.55 * FLASHLIGHT_INTENSITY);                                     // borda + miolo
  gx.restore(); gx.filter = "none";
  gx.globalCompositeOperation = "destination-out"; gx.drawImage(flashlightBlocks(), 0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(gc, 0, 0, W, H); ctx.restore();
}
function drawLightingDark() {
  // Noite ainda é perigosa, porém 25% mais legível do que a versão anterior.
  const baseDark = game.inside ? (game.inside.safe ? 0.12 : 0.26 + darkness() * 0.3) : darkness();
  const dark = Math.min(0.78, baseDark * 0.75);
  if (dark < 0.03) return;
  lctx.globalCompositeOperation = "source-over"; lctx.clearRect(0, 0, W, H);
  lctx.fillStyle = `rgba(6,10,24,${dark})`; lctx.fillRect(0, 0, W, H);
  lctx.globalCompositeOperation = "destination-out";
  const chest = typeof chestPoint === "function" ? chestPoint() : player;
  const px = chest.x - cam.x, py = chest.y - cam.y;
  if (!game.over && flashlightActive()) {
    // Recorta a luz do jogador ANTES de abrir a escuridão. Assim nem
    // o halo próximo nem o feixe atravessam casas, telhados ou postes.
    flashCutCanvas();
    const beam = FLASH_BLOCK.cutCtx;
    beam.setTransform(1, 0, 0, 1, 0, 0);
    beam.clearRect(0, 0, W, H);
    beam.globalCompositeOperation = "source-over";
    holeTo(beam, px, py, 90, 0.6 * FLASHLIGHT_INTENSITY);
    if (dark > 0.3) {                                   // cone reto (sem a gota): abre a escuridão onde o facho passa
      const Lb = flashBeamLen(), hw = Math.tan(FLASH_HALF);
      beam.save(); beam.translate(px, py); beam.rotate(player.angle); beam.filter = "blur(8px)";
      const gb = beam.createLinearGradient(0, 0, Lb, 0);
      gb.addColorStop(0, `rgba(0,0,0,${0.9 * FLASHLIGHT_INTENSITY})`);
      gb.addColorStop(0.35, `rgba(0,0,0,${0.85 * FLASHLIGHT_INTENSITY})`); gb.addColorStop(1, "rgba(0,0,0,0)");
      beam.fillStyle = gb; beam.beginPath(); beam.moveTo(0, -3); beam.lineTo(Lb, -Lb * hw); beam.lineTo(Lb, Lb * hw); beam.lineTo(0, 3); beam.closePath(); beam.fill();
      beam.restore(); beam.filter = "none";
    }
    beam.globalCompositeOperation = "destination-out";
    beam.drawImage(flashlightBlocks(), 0, 0, W, H);
    beam.globalCompositeOperation = "source-over";
    lctx.globalCompositeOperation = "destination-out";
    lctx.drawImage(FLASH_BLOCK.cut, 0, 0);
  }
  if (!game.over) {
    const w = curW();
    if (player.flashT > 0 && !player.thunderFlash && w.muzzleFlash !== false) {
      if (WEAPON_3D[w.id]?.barrelBase) {
        const muzzle = muzzlePoint();
        if (muzzle) {
          const barrel = wallShotOrigin(chestPoint(), muzzle, player.gunAngle ?? player.angle);
          if (!barrel.blocked) hole(barrel.x - cam.x, barrel.y - cam.y, 145, .7);
        }
      } else hole(px + Math.cos(player.angle) * 40, py + Math.sin(player.angle) * 40, 230, 0.85);
    }
  }
  const lamps = game.inside ? [] : world.lamps.filter((l) => inView(l.x - 220, l.y - 220, 440, 440));
  for (const l of lamps) hole(l.x - cam.x, l.y - (l.big ? 53 : 40) - cam.y, l.big ? 230 : 145, 0.9);
  if (!game.inside) for (const m of world.models || []) if (m.id === "worklight" &&
      inView(m.x - 160, m.y - 170, 320, 300)) {
    hole(m.x - cam.x, m.y - 29 * (m.k || MODEL_K) / MODEL_K - cam.y, 145, 0.86);
  }
  if (game.inside && game.inside.safe) hole(W / 2, H / 2, 500, 0.5);
  for (const s of game.spits) hole(s.x - cam.x, s.y - cam.y, 40, 0.6);
  for (const b of bullets) if (b.fire && b.fx?.id !== 'lancachamas_natalino' && Math.random() < 0.5) hole(b.x - cam.x, b.y - cam.y, 60, 0.5); const jet = natalJetState(); if(jet) for(const fraction of [.2,.5,.8]) hole(jet.x + jet.dx*jet.length*fraction - cam.x,jet.y + jet.dy*jet.length*fraction - cam.y,68,.24*jet.opacity);
  for (const f of game.flashes) hole(f.x - cam.x, f.y - cam.y, f.r * 1.5, f.t / 220);
  ctx.drawImage(lightC, 0, 0, W, H);
  if (!game.inside && dark > 0.3) {
    ctx.globalCompositeOperation = "lighter";
    for (const l of lamps) {
      const x = l.x - cam.x, y = l.y - (l.big ? 53 : 40) - cam.y, r = l.big ? 200 : 125;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,190,110,${0.16 * dark})`); g.addColorStop(1, "rgba(255,190,110,0)");
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = "source-over";
  }
}
function drawGasDamageEdges() {
  if (!(game.gasDamageT > 0) || game.over || game.hub || game.trans ||
      game.paused || game.menu || game.shop || game.found || game.updateSaving) return;
  const alpha = .15 + .06 * Math.sin(game.gasDamageT * Math.PI / 600);
  const green = `rgba(105,221,61,${alpha})`, clear = "rgba(105,221,61,0)";
  ctx.save();
  for (const [x, y] of [[W, 0], [0, H]]) {
    const edge = ctx.createLinearGradient(0, 0, x, y);
    edge.addColorStop(0, green);
    edge.addColorStop(.18, clear);
    edge.addColorStop(.82, clear);
    edge.addColorStop(1, green);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}
function drawScreenFx() {
  ctx.drawImage(vignetteC, 0, 0, W, H);
  const low = player.hp / player.maxHp;
  const a = (game.hurtT / 350) * 0.4 + (low < 0.3 ? (0.3 - low) * (0.8 + 0.4 * Math.sin(performance.now() / 180)) : 0);
  if (a > 0.01) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
    g.addColorStop(0, "rgba(160,0,0,0)"); g.addColorStop(1, `rgba(160,0,0,${Math.min(0.7, a)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
}

// =====================================================================
//  HUD
// =====================================================================
function panel(x, y, w, h) {
  ctx.fillStyle = "rgba(10,12,10,0.62)"; rr(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = "rgba(229,224,200,0.12)"; ctx.lineWidth = 1; ctx.stroke();
}
function hbar(x, y, w, h, v, color, label) {
  ctx.fillStyle = "rgba(0,0,0,0.6)"; rr(x, y, w, h, 3); ctx.fill();
  if (v > 0) {
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(color, 0.25)); g.addColorStop(1, shade(color, -0.2));
    ctx.fillStyle = g; rr(x, y, Math.max(4, w * clamp(v, 0, 1)), h, 3); ctx.fill();
  }
  if (label) txt(label, x + 6, y + h - 3, h >= 14 ? 11 : 10, "#f2eedc", "left", true);
}
function clockText() {
  const m = Math.floor(game.clock) % 1440, d = Math.floor(game.clock / 1440) + 1;
  return `Dia ${d} · ${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}${isNight() ? " · noite" : ""}${GFX.on ? gfxWeatherName() : ""}`;
}
// dentro de um prédio: planta só do andar atual (paredes, móveis, escadas, saída, zumbis e você)
function drawInteriorMinimap(x, y, w, h) {
  const b = game.inside, iw = b.iw || W, ih = b.ih || H, lvl = b.level | 0;
  const k = Math.min((w - 12) / iw, (h - 22) / ih), ox = x + (w - iw * k) / 2, oy = y + 4 + (h - 18 - ih * k) / 2;
  ctx.save(); rr(x, y, w, h, 8); ctx.clip();
  ctx.fillStyle = "#121411"; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = b.safe ? "#2c3a30" : shade(b.color || "#5a5a55", -0.35); ctx.fillRect(ox, oy, iw * k, ih * k);
  ctx.fillStyle = "#3a3d38"; ctx.fillRect(ox + 40 * k, oy + 40 * k, (iw - 80) * k, (ih - 80) * k);
  for (const f of b.interior) {
    let c;
    if (f.kind === "stairs") c = "#ffd96a";
    else if (f.kind === "wall") c = "#1d1f1b";
    else if (f.kind === "decor") c = "#4e524a";
    else if (SAFE_KINDS.includes(f.kind)) c = "#6fae4f";
    else c = lootSpotActive(f) ? "#c9a040" : "#5a5a52";     // amarelo só onde dá para revistar de verdade (igual ao destaque no chão)
    ctx.fillStyle = c; ctx.fillRect(ox + f.x * k, oy + f.y * k, Math.max(2, f.w * k), Math.max(2, f.h * k));
    if (f.kind === "stairs") txt(f.dir > 0 ? (b.def.under ? "▼" : "▲") : b.def.under ? "▲" : "▼", ox + (f.x + f.w / 2) * k, oy + (f.y + f.h / 2) * k + 4, 10, "#141410", "center", true);
  }
  if (lvl === 0) { ctx.fillStyle = "#8a5a2e"; ctx.fillRect(ox + (iw / 2 - 50) * k, oy + (ih - 40) * k, 100 * k, 40 * k); }
  for (const online of fmSocial.inSector()) {
    ctx.fillStyle = fmSocial.isFriend(online.uid) ? "#8fe0a8" : "#73ceff";
    ctx.fillRect(ox + online.x * k - 2, oy + online.y * k - 2, 4, 4);
  }
  // área visível na tela
  ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1;
  if (iw > VIEW_W || ih > VIEW_H) ctx.strokeRect(ox + cam.x * k, oy + cam.y * k, Math.min(VIEW_W, iw) * k, Math.min(VIEW_H, ih) * k);
  ctx.save(); ctx.translate(ox + player.x * k, oy + player.y * k); ctx.rotate(player.angle);
  poly([[7, 0], [-5, -5], [-2, 0], [-5, 5]], "#ffd96a"); ctx.restore();
  const fl = buildingFloors(b);
  txt(fl > 1 ? `${floorName(b, lvl)} · ${lvl + 1}/${fl}` : b.safe ? "Base" : "Térreo", x + w / 2, y + h - 5, 10, "#e5e0c8", "center", true);
  ctx.restore();
}
function drawMinimap(x, y, w, h) {
  if (game.inside) { drawInteriorMinimap(x, y, w, h); return; }
  const pp = game.inside ? game.exitPos : player;
  let sw = Math.min(1800 * MS, world.mini.width), sh = sw * (h / w);
  if (sh > world.mini.height) { sh = world.mini.height; sw = sh * (w / h); }
  const sx = clamp(pp.x * MS - sw / 2, 0, world.mini.width - sw), sy = clamp(pp.y * MS - sh / 2, 0, world.mini.height - sh);
  const k = w / sw;
  ctx.save(); rr(x, y, w, h, 8); ctx.clip();
  ctx.drawImage(world.mini, sx, sy, sw, sh, x, y, w, h);
  // Marcadores dos outros sobreviventes conectados nesta área.
  for (const online of fmSocial.inSector()) {
    const pxOnline = x + (online.x * MS - sx) * k, pyOnline = y + (online.y * MS - sy) * k;
    if (pxOnline < x || pxOnline > x + w || pyOnline < y || pyOnline > y + h) continue;
    ctx.fillStyle = fmSocial.isFriend(online.uid) ? "#8fe0a8" : "#73ceff";
    circle(pxOnline, pyOnline, 4.5);
    ctx.strokeStyle = "#0b1415"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(pxOnline, pyOnline, 4.5, 0, 6.283); ctx.stroke();
  }
  // implante Faro: mostra lugares com saque por perto
  if (player.fx.lootSense > 0 && !game.inside) {
    const R = player.fx.lootSense;
    for (const o of world.loot.query(player.x - R, player.y - R, player.x + R, player.y + R)) {
      if (!lootSpotActive(o) || Math.hypot(o.x - player.x, o.y - player.y) > R) continue;
      ctx.fillStyle = "#ffd96a"; ctx.fillRect(x + ((o.x + o.w / 2) * MS - sx) * k - 1.5, y + ((o.y + o.h / 2) * MS - sy) * k - 1.5, 3, 3);
    }
  }
  for (const o of OUTPOSTS) {
    const b = world.outposts[o.id];
    if (!b) continue;
    const bx = x + ((b.x + b.w / 2) * MS - sx) * k, by = y + ((b.y + b.h / 2) * MS - sy) * k;
    if (bx > x && bx < x + w && by > y && by < y + h) txt("⌂", bx, by + 5, 14, save.outposts[o.id] ? "#8fe0a8" : "#5a6a5a", "center", true);
  }
  const px = x + (pp.x * MS - sx) * k, py = y + (pp.y * MS - sy) * k;
  ctx.save(); ctx.translate(px, py); ctx.rotate(player.angle);
  poly([[7, 0], [-5, -5], [-2, 0], [-5, 5]], "#ffd96a"); ctx.restore();
  ctx.restore();
  ctx.strokeStyle = "rgba(229,224,200,0.3)"; ctx.lineWidth = 1.5; rr(x, y, w, h, 8); ctx.stroke();
  txt("N", x + w / 2, y + 12, 10, "rgba(229,224,200,0.6)", "center", true);
}
// Painel fica quase transparente quando algo importante está embaixo dele
function hudFade(key, x, y, w, h) {
  const m = 24, over = (px, py) => px > x - m && px < x + w + m && py > y - m && py < y + h + m;
  const Z = VIEW_ZOOM;   // mundo → tela (a câmera mostra o mundo VIEW_ZOOM vezes maior)
  let hit = !game.over && (over((player.x - cam.x) * Z, (player.y - cam.y) * Z) || (key !== "bn" && over(mouse.x, mouse.y)));
  if (!hit) for (const z of Zs()) if (z.hp > 0 && over((z.x - cam.x) * Z, (z.y - cam.y) * Z)) { hit = true; break; }
  if (!hit && key !== "mm") { // o minimapa só some pelo personagem, zumbis ou mouse
    const objs = game.inside ? game.inside.interior : world.loot.query(cam.x + (x - m) / Z, cam.y + (y - m) / Z, cam.x + (x + w + m) / Z, cam.y + (y + h + m) / Z);
    for (const o of objs) if ((o.x - cam.x) * Z < x + w && (o.x + o.w - cam.x) * Z > x && (o.y - cam.y) * Z < y + h && (o.y + o.h - cam.y) * Z > y) { hit = true; break; }
  }
  game.hudA = game.hudA || {};
  const cur = game.hudA[key] == null ? 1 : game.hudA[key];
  game.hudA[key] = cur + ((hit ? 0.18 : 1) - cur) * 0.18;
  return game.hudA[key];
}
// ---------- HUD: barras no topo, lista de armas embaixo, mensagens no canto ----------
function hudT(s, x, y, size, color, align, bold, maxW) {
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.95)"; ctx.shadowBlur = 3; ctx.shadowOffsetX = 1; ctx.shadowOffsetY = 1;
  txt(s, x, y, size, color, align, bold, maxW); ctx.restore();
}
const HUD_STATUS_ICONS = ["vida", "fome", "sede", "mochila"];
let hudStatusSprite;
function hudIcon(kind, x, y, col) {
  const iconIndex = HUD_STATUS_ICONS.indexOf(kind);
  if (iconIndex !== -1) {
    if (!hudStatusSprite) {
      hudStatusSprite = new Image();
      hudStatusSprite.src = "img/hud/status-icons.png";
    }
    if (hudStatusSprite.complete && hudStatusSprite.naturalWidth) {
      const width = hudStatusSprite.naturalWidth / 2;
      const height = hudStatusSprite.naturalHeight / 2;
      ctx.drawImage(hudStatusSprite, (iconIndex % 2) * width, Math.floor(iconIndex / 2) * height, width, height, x - 17, y - 17, 34, 34);
      return;
    }
  }
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "rgba(0,0,0,0.55)"; circle(0, 0, 13);
  ctx.strokeStyle = shade(col, -0.3); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = col; ctx.strokeStyle = col;
  if (kind === "vida") { ctx.beginPath(); ctx.moveTo(0, 7); ctx.bezierCurveTo(-11, -1, -6, -10, 0, -4); ctx.bezierCurveTo(6, -10, 11, -1, 0, 7); ctx.fill(); }
  else if (kind === "fome") { ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-4, -7); ctx.lineTo(-4, 7); ctx.moveTo(-7, -7); ctx.lineTo(-7, -2); ctx.moveTo(-1, -7); ctx.lineTo(-1, -2); ctx.moveTo(-7, -2); ctx.lineTo(-1, -2); ctx.stroke(); ellipse(5, -2, 3, 5); ctx.fillRect(4, 2, 2, 6); }
  else if (kind === "sede") { ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(7, 1, 6, 3); ctx.arc(0, 3, 6, 0, Math.PI); ctx.quadraticCurveTo(-7, 1, 0, -8); ctx.fill(); }
  else if (kind === "infec") { circle(0, -4, 3.4); circle(-4.5, 3, 3.4); circle(4.5, 3, 3.4); ctx.fillStyle = "rgba(0,0,0,0.6)"; circle(0, 0, 2); }
  else { rr(-6, -6, 12, 13, 3); ctx.fill(); ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fillRect(-4, 0, 8, 3); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -6, 3.5, Math.PI, 0); ctx.stroke(); }
  ctx.restore();
}
function hudStat(i, kind, label, v, max, col) {
  const x = 10 + i * 128, y = 8, pct = Math.round((100 * v) / max);
  hudIcon(kind, x + 13, y + 15, col);
  const accent = HUD_STATUS_ICONS.includes(kind) ? "#e5b866" : col;
  hudT(label, x + 32, y + 10, 11, accent, "left", true);
  ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(x + 32, y + 14, 88, 5);
  ctx.fillStyle = accent; ctx.fillRect(x + 32, y + 14, 88 * clamp(v / max, 0, 1), 5);
  hudT(`${Math.ceil(v)} / ${max} (${pct}%)`, x + 32, y + 31, 10, "#c9c4ad", "left");
}
function hudLevel(p, lo, mid, words) { return p > mid ? [words[0], "#6fd06a"] : p > lo ? [words[1], "#e0c341"] : [words[2], "#e05a4a"]; }
const HUD_WEAPON_ART = {
  empaladora_rr10: "empaladora-rr10-hud.png",
  dominadora_x10: "dominadora-x10-hud.png"
};
const HUD_WEAPON_IMAGES = new Map();

function drawHudWeapon(w, x, y) {
  const filename = HUD_WEAPON_ART[w.id];
  if (filename) {
    let image = HUD_WEAPON_IMAGES.get(w.id);
    if (!image) {
      image = new Image();
      image.src = `img/weapons/${filename}`;
      HUD_WEAPON_IMAGES.set(w.id, image);
    }
    if (image.complete && image.naturalWidth) {
      const scale = Math.min(98 / image.naturalWidth, 34 / image.naturalHeight);
      const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(-1, 1);
      ctx.drawImage(image, -width / 2, -height / 2, width, height);
      ctx.restore();
      return;
    }
  }
  drawWeaponSide(w, x, y, w.id === "escopeta_mt30" ? 0.82 : 0.5);
}

function drawCashExitWarning(now = performance.now()) {
  const remaining = game.cashExitWarningUntil - now;
  if (!(remaining > 0) || game.over || inSafe()) return;
  const atRisk = Math.max(0, game.money - cashProtection());
  const pulse = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ? 1 : 0.85 + 0.15 * Math.cos((CASH_EXIT_WARNING_MS - remaining) * Math.PI / 600);
  const width = 452, top = H - 99;
  ctx.save();
  ctx.fillStyle = "rgba(22,12,4,.94)";
  rr(W / 2 - width / 2, top, width, 38, 7);
  ctx.fill();
  ctx.globalAlpha = pulse;
  ctx.strokeStyle = "#ffb55a";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  hudT("ATENÇÃO · " + bankMoney(game.money) + " na mochila", W / 2, top + 15, 14, "#ffd27a", "center", true, width - 20);
  hudT(atRisk ? `${bankMoney(atRisk)} sem proteção · Deposite no banco da base.`
    : "Seu cofre protege o saldo atual.", W / 2, top + 30, 11, "#fff1d7", "center", true, width - 20);
  ctx.restore();
}
function drawHUD() {
  const compact = save.hud === 1;
  ctx.globalAlpha = 1;
  drawCashExitWarning();
  // nome em cima do personagem
  if (!game.over) {
    const x = (player.x - cam.x) * VIEW_ZOOM;
    const y = (player.y - cam.y - (useSpriteChar() ? 54 : 28)) * VIEW_ZOOM;
    hudT(playerName(), x, y - (playerClanName ? 9 : 0), playerClanName ? 10 : 11, "#8fe08a", "center", true);
    if (playerClanName) hudT(playerClanName, x, y + 2, 9, "#e8cf99", "center", true, 160);
  }
  // prédio do resgate: "SOS" piscando em cima do telhado (por cima da luz)
  const rb = !game.inside && rescueBuilding();
  if (rb) {
    const p = 0.55 + 0.45 * Math.sin(game.time / 200), sx = (rb.x + rb.w / 2 - cam.x) * VIEW_ZOOM, sy = (rb.y + rb.h / 2 - cam.y) * VIEW_ZOOM;
    ctx.globalAlpha = p; ctx.fillStyle = "rgba(0,40,10,0.6)"; rr(sx - 30, sy - 16, 60, 26, 8); ctx.fill();
    hudT("SOS", sx, sy + 4, 18, "#6fff9a", "center", true); ctx.globalAlpha = 1;
  }
  // ---- topo esquerdo: vida, fome, sede e mochila ----
  const hpP = player.hp / player.maxHp;
  let [l, c] = hudLevel(hpP, 0.35, 0.7, ["SAUDÁVEL", "FERIDO", "CRÍTICO"]);
  hudStat(0, "vida", l, player.hp, player.maxHp, c);
  [l, c] = hudLevel(player.hunger / 100, 0.25, 0.6, ["SATISFEITO", "COM FOME", "FAMINTO"]);
  hudStat(1, "fome", l, player.hunger, 100, c);
  [l, c] = hudLevel(player.thirst / 100, 0.25, 0.6, ["HIDRATADO", "COM SEDE", "DESIDRATADO"]);
  hudStat(2, "sede", l, player.thirst, 100, c);
  const used = packUsed();
  const capacity = packCapacity();
  [l, c] = hudLevel(1 - used / capacity, 0, 0.5, ["ESPAÇOSA", "QUASE CHEIA", "CHEIA"]);
  hudStat(3, "mochila", l, used, capacity, c);
  const inf = player.infect || 0;
  [l, c] = inf < 30 ? ["LIMPO", "#6fd06a"] : inf < 70 ? ["INFECTADO", "#e0c341"] : inf < 100 ? ["GRAVE", "#e05a4a"] : ["TERMINAL", "#ff3b2f"];
  // ---- linhas de texto embaixo das barras ----
  let ny = 64;
  hudT(playerName().toUpperCase(), 12, ny, 12, "#ffd96a", "left", true); ny += 15;
  const xpTxt = player.level >= MAX_LEVEL ? "MÁXIMO" : `${Math.floor(player.xp)} / ${xpNeed(player.level)} (${Math.floor((100 * player.xp) / xpNeed(player.level))}%)`;
  hudT(`NÍV ${player.level}: ${xpTxt}`, 12, ny, 11, "#e5e0c8", "left", true); ny += 15;
  hudT(`ENERGIA: ${Math.round(player.stamina)}%${player.exhausted ? " · EXAUSTO" : ""}`, 12, ny, 11, player.exhausted ? "#e05a4a" : "#e5e0c8", "left", true); ny += 15;
  hudT(`DINHEIRO NA MOCHILA · ${bankMoney(game.money)}`, 12, ny, 11, "#aad279", "left", true); ny += 15;
  const holidayLabel = typeof fmBugActive === "function" && fmBugActive() && typeof fmHolidayLabel === "function" ? fmHolidayLabel() : "";
  game.holidayLabelRect = null;
  if (holidayLabel && !/\bnatal\b/i.test(holidayLabel)) {
    hudT(holidayLabel, 12, ny, 11, "#ffdb78", "left", true, 340);
    if (typeof fmBugActive === "function" && fmBugActive() && !game.menu && !game.found && !game.paused && !game.over) {
      game.holidayLabelRect = { x: 10, y: ny - 12, w: 342, h: 16 };
      regClick(10, ny - 12, 342, 16, () => { game.menu = "evento_bug"; mouse.down = false; });
    }
    ny += 15;
  }
  if (!compact) {
    if (save.vest >= 0) {
      const condition = vestDurDisplay();
      hudT(`COLETE: ${vestDefinition(save.vest).name.toUpperCase()} · ${condition.text}`, 12, ny, 10, condition.color, "left", true);
      hbar(12, ny + 4, 112, 4, condition.ratio, condition.color);
      ny += 17;
    }
    if (player.hunger <= 0 || player.thirst <= 0) { hudT("COM FOME OU SEDE A ENERGIA NÃO VOLTA", 12, ny, 10, "#e07b5a", "left", true); ny += 14; }
    if (inf >= 100) { hudT("INFECÇÃO TERMINAL: VOCÊ PERDE VIDA · ANTIBIÓTICO (I)", 12, ny, 10, "#ff3b2f", "left", true); ny += 14; }

  }
  game.hudBonusY = ny + 16;

  // ---- topo direito: nome da área, minimapa e hora ----
  const pp = game.inside ? game.exitPos : player;
  const RG = REGIONS[world.cell.tier], rc = RG.color === "#2a2a2e" ? "#9a9aa0" : RG.color;
  const mw = compact ? 120 : 172, mh = compact ? 104 : 150, mx = W - mw - 10, my = 22;
  // um pouco transparente sempre; quase some quando o personagem, um zumbi ou o mouse passa por baixo
  ctx.globalAlpha = 0.8 * hudFade("mm", mx - 34, 0, mw + 34, mh + 40);
  hudT((game.inside ? game.inside.name : locationName(pp.x, pp.y)).toUpperCase(), mx + mw / 2, 15, 10, "#e5e0c8", "center", true, mw + 20);
  if (game.inside || world.cell.tier < TIER_OF.K) {
    drawMinimap(mx, my, mw, mh);
    ctx.strokeStyle = "rgba(160,60,50,0.7)"; ctx.lineWidth = 1.5; ctx.strokeRect(mx, my, mw, mh);
  }
  hudT(`${world.cell.code} · ${RG.name}`, mx + mw / 2, my + mh + 13, 10, rc, "center", true, mw);
  // sol / lua e hora ao lado do minimapa
  const night = isNight();
  ctx.save(); ctx.translate(mx - 16, my + 12);
  if (night) { ctx.fillStyle = "#cfd8ff"; circle(0, 0, 7); ctx.fillStyle = "#0e1220"; circle(3, -2, 6); }
  else { ctx.fillStyle = "#ffe9a0"; circle(0, 0, 5); ctx.strokeStyle = "#ffe9a0"; ctx.lineWidth = 1.6; for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 7.5, Math.sin(a) * 7.5); ctx.lineTo(Math.cos(a) * 10, Math.sin(a) * 10); ctx.stroke(); } }
  ctx.restore();
  hudT(clockText(), mx - 6, my + 36, 10, night ? "#8fb3ff" : "#e5e0c8", "right", true);
  ctx.globalAlpha = 1;

  // ---- baixo esquerdo: lista das armas + arma em uso e munição ----
  const w = curW(), inst = curInst();
  const ly = H - 92;
  for (let i = 0; i < SLOT_N; i++) {
    const it = player.slots[i], sel = i === player.cur;
    const name = it ? instName(it).toUpperCase() : "—";
    const col = it ? rarColor(WDEF[it.id]) : "#e5e0c8";
    hudT(`${i + 1}. ${name}`, 12, ly + i * 15, 12, col, "left", sel);
  }
  if (inst) {
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.9)"; ctx.shadowBlur = 4;
    drawHudWeapon(w, 62, H - 26);
    ctx.restore();
  }
  let ammoTxt, ammoCol = "#e5e0c8";
  if (w.melee) ammoTxt = "∞";
  else if (infiniteReserve(w, inst)) ammoTxt = `${inst.ammo} / ∞`;
  else { ammoTxt = `${inst.ammo} / ${player.reserve[w.ammo]}`; if (inst.ammo === 0) ammoCol = "#e05a4a"; }
  hudT(ammoTxt, 122, H - 20, 18, ammoCol, "left", true);
  if (w.id === "escopeta_mt30") {
    hudT(player.mt30Focused ? "APERTE Q PARA TIRO ESPALHADO" : "APERTE Q PARA TIRO ÚNICO", 122, H - 40, 11, "#a7e9ff", "left", true);
  }
  if (w.id === "glock") {
    hudT(`Q: ${player.glockMode === "burst" ? "RAJADA 3" : "TIRO ÚNICO"}`, 240, H - 20, 12, "#a9e5ac", "left", true);
  }
  if (w.passOnly && w.burst) hudT(`Q: ${player.passSingle ? "TIRO ÚNICO" : "RAJADA 4"}`, 240, H - 20, 12, "#ffb47c", "left", true);
  if (player.reloading > 0) {
    const oneByOne = w.id === "caca" && player.reloadRound;
    hudT(oneByOne ? `RECARREGANDO ${inst.ammo}/${w.mag}` : "RECARREGANDO",
      122, H - 42, 10, "#ffd96a", "left", true);
    ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(122, H - 38, 90, 4);
    const progress = oneByOne
      ? (inst.ammo + (1 - player.reloading / (player.reloadMax || 1))) / w.mag
      : (1 - player.reloading / (player.reloadMax || 1));
    ctx.fillStyle = "#ffd96a"; ctx.fillRect(122, H - 38, 90 * Math.max(0, Math.min(1, progress)), 4);
  } else if ((w.infinite || w.spinup) && player.spin > 0) { ctx.fillStyle = "#e0c341"; ctx.fillRect(122, H - 38, 90 * player.spin, 4); }

  // ---- baixo esquerdo (acima das armas): últimas mensagens ----
  const log = (game.log || []).filter((m) => game.time - m.at < 7000 || performance.now() - m.real < 7000).slice(-5);
  log.forEach((m, i) => {
    const age = performance.now() - m.real;
    ctx.globalAlpha = clamp((7000 - age) / 800, 0, 1);
    hudT(m.text, 12, H - 108 - (log.length - 1 - i) * 15, 11, "#e8c84a", "left", true, 420);
  });
  ctx.globalAlpha = 1;

  // chefe por perto
  const boss = Zs().find((z) => z.boss && z.hp > 0 && Math.hypot(z.x - player.x, z.y - player.y) < 900);
  if (boss) {
    hbar(W / 2 - 120, 60, 360, 14, boss.hp / boss.maxHp, "#b03a2e");
    ctx.strokeStyle = "#d4af37"; ctx.lineWidth = 1.5; rr(W / 2 - 120, 60, 360, 14, 3); ctx.stroke();
    txt(`${boss.bossName || "Chefe"} · ${Math.ceil(Math.max(0, boss.hp))}/${boss.maxHp}${boss.half ? "" : " · chama a horda com 50%"}`, W / 2 + 60, 90, 13, "#e5e0c8", "center", true);
    txt(`Armadura ${enemyArmorForZone(boss.zone, true)}%`, W / 2 + 60, 106, 11, "#d4af37", "center", true);
  } else drawBossCompass();

  // faixa de aviso (zona, nível, chefe)
  const clock = bossNow(), horde = !game.inside && weekendHordeSchedule(clock);
  const hordeSector = horde?.sectors?.get(world.cell);
  const remaining = hordeSector ? weekendHordeRemaining(horde.slot) : null;
  if (remaining != null) {
    ctx.fillStyle = "rgba(15,5,4,0.88)";
    rr(W / 2 - 114, 174, 228, 28, 6); ctx.fill();
    txt("Horda · " + remaining + " / " + hordeSector.count + " restantes", W / 2, 193, 14, "#ff615b", "center", true);
  }
  if (hordeSector && clock < horde.spawnAt) {
    const seconds = Math.ceil((horde.spawnAt - clock) / 1000);
    ctx.fillStyle = "rgba(15,5,4,0.88)";
    rr(W / 2 - 130, 118, 260, 34, 6); ctx.fill();
    txt("Horda chegando em " + seconds + " s", W / 2, 141, 18, "#ff615b", "center", true);
  } else if (game.banner) {
    const a = Math.min(1, game.banner.t / 500);
    ctx.globalAlpha = a;
    txt(game.banner.text, W / 2, 140, 30, game.banner.color || (game.banner.gold ? "#ffd96a" : "#e5e0c8"), "center", true);
    if (game.banner.sub) txt(game.banner.sub, W / 2, 164, 15, "#c9c4ad", "center");
    ctx.globalAlpha = 1;
  }

  // o que dá para fazer aqui: texto no centro de baixo
  if (!game.paused && !game.menu && !game.shop && !game.found && !game.quitting && nearbyAreaExit()) {
    hudT("Pressione [E] para mudar de área.", W / 2, H - 30, 12, "#e5e0c8", "center", true);
    return;
  }
  if (!game.over && nearFieldShelterDoor()) {
    const active = fieldShelterActive(), seal = game.fieldSeal;
    const label = active ? "F: Abrigo de Campo · E: desmontar e sair"
      : seal ? "Vedando a entrada…" : `Segure F para vedar · Martelo de Campo + ${FIELD_SHELTER_COST} sucatas`;
    hudT(label, W / 2, H - 48, 12, "#ffd96a", "center", true);
    if (seal) {
      ctx.fillStyle = "#181714"; ctx.fillRect(W / 2 - 90, H - 41, 180, 5);
      ctx.fillStyle = "#ffd96a"; ctx.fillRect(W / 2 - 90, H - 41, 180 * Math.min(1, seal.elapsed / FIELD_SHELTER_SEAL_MS), 5);
    }
  }
  const s = nearSpot();
  if (s && !game.over) {
    const label = spotPrompt(s).toUpperCase().replace("SEGURE E: ", "SEGURE E PARA ").replace(/^E: /, "E PARA ");
    hudT(label, W / 2, H - 30, 12, "#e5e0c8", "center", true);
    const sr = game.search;
    if (sr && sr.spot === s) {
      const bw = 180, bx = W / 2 - bw / 2, by = H - 22, f = Math.min(1, sr.t / sr.dur);
      ctx.fillStyle = "rgba(0,0,0,0.7)"; ctx.fillRect(bx, by, bw, 6);
      ctx.fillStyle = "#ffd96a"; ctx.fillRect(bx + 1, by + 1, (bw - 2) * f, 4);
    }
  }
}
function drawGameOver() {
  ctx.fillStyle = "rgba(20,0,0,0.75)"; ctx.fillRect(0, 0, W, H);
  txt("Você morreu", W / 2, H / 2 - 40, 52, "#e5e0c8", "center", true);
  txt(`Área mais perigosa: ${REGIONS[regionOf(game.best)].name} · ${game.kills} abates · ${game.score} pontos · ${clockText()}`, W / 2, H / 2 + 6, 18, "#c9c4ad", "center");
  txt(`Dinheiro perdido: $${game.lost} · Protegido pelo cofre: $${game.money} · Banco: $${save.bank}`, W / 2, H / 2 + 36, 15, "#c9c4ad", "center", false, W - 60);
  txt("Armas, itens e créditos preservados. Enter para voltar ao Refúgio", W / 2, H / 2 + 76, 17, "#ffd96a", "center", true);
}
