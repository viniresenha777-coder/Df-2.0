"use strict";
// Fronteira Morta — guarda-roupa de sobrevivencia.
// Itens cosmeticos independentes, com a geometria alinhada aos sprites existentes.
// Na fase inicial os 18 itens estao disponiveis para teste, sem custo ou atributos.
// Sistema de roupas em reconstrução: sem peças por enquanto (a aba Roupas continua, vazia).
const CLOTHING_SETS = [];
const CLOTHING_KINDS = ["jacket", "pants", "boots", "hat", "mask", "pack", "cape"];
const CLOTHING_LABELS = { jacket: "Jaqueta", pants: "Calça", boots: "Botas", hat: "Chapéu", mask: "Máscara", pack: "Mochila", cape: "Capa" };
const CLOTHING_ITEMS = [];
const CLOTHING_BY_ID = Object.create(null);
for (const set of CLOTHING_SETS) {
  for (const kind of ["jacket", "pants", "boots"]) {
    const info = set[kind];
    const item = { id: set.id + "_" + kind, kind, set: set.id, setName: set.name, name: info[0], color: info[1], accent: info[2], texture: info[3] };
    CLOTHING_ITEMS.push(item);
    CLOTHING_BY_ID[item.id] = item;
  }
}
// Roupas 3D: modelos enviados pelo criador, vestidos no corpo do personagem no Blender
// (fronteiraMorta_src/blender/player.py, wear_list) e presos ao esqueleto: giram e andam junto.
// layer = camada img/gear/<layer>_<pose>.png e img/portrait_<layer>.png desenhada por cima do corpo;
// icon = foto da própria peça. Peças 3D não pintam o corpo (a camada já tem a cor do modelo).
// versão das imagens do personagem (corpo, camadas, retrato, fotos): troca quando o personagem é renderizado de novo
const CHAR_V = "?v=roger14";
const W3D = (id, kind, layer, name, setName) => ({ id, kind, set: "3d", setName, name, layer, icon: `img/clothing/${layer}.png${CHAR_V}`, color: "#6a6658", accent: "#8a8672", texture: "canvas" });
const HANNYA_ID = "mask_hannya";
const HANNYA_TRAIL_COLORS = [
  ["Ciano", "#5aebff"], ["Azul", "#538cff"], ["Índigo", "#7673ff"], ["Violeta", "#ad70ff"],
  ["Roxo", "#cb65ed"], ["Rosa", "#ff77c7"], ["Magenta", "#ff51a1"], ["Vermelho", "#ff5358"],
  ["Coral", "#ff7965"], ["Laranja", "#ff9b42"], ["Dourado", "#ffbf49"], ["Amarelo", "#ffee60"],
  ["Lima", "#c1f05d"], ["Verde", "#60ea76"], ["Menta", "#60f3c2"], ["Branco", "#f4f6ff"],
];
function hannyaTrailColorIndex(value) {
  return Number.isInteger(value) && HANNYA_TRAIL_COLORS[value] ? value : 0;
}
function hannyaLightColor() { return HANNYA_TRAIL_COLORS[hannyaTrailColorIndex(save.hannyaTrailColor)][1]; }
function drawHannyaEyeFire(x, y, size, phase, direction) {
  const color = hannyaLightColor();
  const time = performance.now() / 105 + phase;
  const bend = Math.sin(time) * .25;
  const height = 1.8 + Math.sin(time * 1.37) * .25;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(direction * (Math.PI / 2 - .12));
  ctx.scale(size, size * 1.45);
  ctx.globalCompositeOperation = "lighter";
  const halo = ctx.createRadialGradient(0, 0, .06, 0, 0, 1.23);
  halo.addColorStop(0, color + "df");
  halo.addColorStop(1, color + "00");
  ctx.fillStyle = halo; circle(0, 0, 1.23);

  const plume = ctx.createLinearGradient(0, .26, bend, -height);
  plume.addColorStop(0, "#fff8ef");
  plume.addColorStop(.23, color);
  plume.addColorStop(.71, color + "ba");
  plume.addColorStop(1, color + "25");
  ctx.fillStyle = plume;
  ctx.beginPath();
  ctx.moveTo(-.32, .02);
  ctx.bezierCurveTo(-.65, -.49, bend - .36, -1.04, bend + .03, -1.27);
  ctx.quadraticCurveTo(bend + .22, -1.48, bend - .03, -height);
  ctx.bezierCurveTo(bend + .6, -1.42, bend + .27, -1.2, bend + .57, -1.03);
  ctx.bezierCurveTo(bend + .43, -.83, .76, -.55, .37, -.12);
  ctx.quadraticCurveTo(0, .4, -.32, .02);
  ctx.fill();
  ctx.fillStyle = "#fff6df";
  circle(0, 0, .17);
  for (let i = 0; i < 2; i++) {
    const life = (time * .17 + i * .49) % 1;
    ctx.globalAlpha = (1 - life) * .8;
    ctx.fillStyle = color;
    circle(bend * life + Math.sin(time * .6 + i * 2) * life * .68, -.5 - life * 1.95, .055 + .06 * (1 - life));
  }
  ctx.restore();
}
// capa com capuz (manto medieval) vestida no Roger, com física de pano na caminhada
// máscara HOPE // The Last Face (CC-BY, Atahan.Danaci): andando, os olhos deixam rastros de brilho (perspective.js)
const IMPORTED_CLOTHING = [W3D("cape_hood", "cape", "cape_hood", "Capa com capuz", "Medieval"),
  W3D("mask_hope", "mask", "mask_hope", "Máscara HOPE", "The Last Face"),
  { ...W3D(HANNYA_ID, "mask", HANNYA_ID, "Máscara Hannya Skull", "Hannya"),
    hpPoints: 20, lootSpots: 10, pvpDamagePct: 10, pvpPointsPct: 5 },
  W3D("mask_vendetta", "mask", "mask_vendetta", "Máscara Vendetta", "Vendetta"),   // sem brilho nos olhos
  // moletom com capuz (CC-BY, harb-ayyad): encaixado à mão no Roger e preso ao esqueleto
  W3D("cl_moletom", "jacket", "cl_moletom", "Moletom com capuz", "Moletom"),
  W3D("cl_pants_cargo_futurista", "pants", "cl_pants_cargo_futurista", "Calça Cargo Futurista", "Cargo"),
  W3D("cl_boots_tenis_brancos", "boots", "cl_boots_tenis_brancos", "Tênis Brancos", "Calçados"),
  W3D("cl_boots_corrupted", "boots", "cl_boots_corrupted", "Tênis Corrupted", "Corrupted"),
  W3D("cl_boots_sapatos_couro", "boots", "cl_boots_sapatos_couro", "Sapatos de Couro", "Calçados"),
  { ...W3D("cl_jacket_corrupted", "jacket", "cl_jacket_corrupted_conjunto", "Blusa Corrupted", "Corrupted"),
    chestGlow: "cl_jacket_corrupted_conjunto_glow" },
  W3D("cl_pants_corrupted", "pants", "cl_pants_corrupted_conjunto", "Calça Corrupted", "Corrupted"),
  W3D("cl_pants_baked", "pants", "cl_pants_baked", "Calça Baked", "Baked"),
  // calça cargo masculina (CC-BY, Alexander Kurmanin): encaixada à mão no Roger e presa ao esqueleto
  W3D("cl_pants_cargo", "pants", "cl_pants_cargo", "Calça Cargo", "Cargo"),
  // Capa Natalina (Especial): camadas img/gear/capa_natalina_<pose>.png, ícone img/clothing/capa_natalina.png
  { ...W3D("capa_natalina", "cape", "capa_natalina", "Capa Natalina", "Natalina"), rarity: { name: "Especial", color: "#ff574a" }, special: true, endurancePct: 5, zombieStunChance: 0.05 }];
// Capa e máscaras: compradas na Loja de Créditos (o resto das roupas o personagem já tem desde o início)
const CREDIT_CLOTHING = { cape_hood: 400, mask_vendetta: 400, mask_hope: 400, [HANNYA_ID]: 5000 };
function creditClothingPrice(id, blackCard = game.hannyaBlackCard) {
  if (id !== HANNYA_ID) return CREDIT_CLOTHING[id];
  if (blackCard == null) return null;
  return blackCard ? 2500 : vipActive() ? 3000 : CREDIT_CLOTHING[id];
}
async function refreshHannyaPrice() {
  const current = game;
  const account = fmCloud.userId();
  current.hannyaBlackCard = null;
  if (!account) { current.hannyaBlackCard = false; return true; }
  try {
    const { data, error } = await fmCloud.socialClient().rpc("fm_passe_situacao_compra");
    if (error || !data?.passes) throw error || new Error("Passe indisponível");
    if (game !== current || fmCloud.userId() !== account) return false;
    current.hannyaBlackCard = data.passes.black?.adquirido === true;
    return true;
  } catch {
    current.hannyaBlackCard = null;
    return false;
  }
}
function clothingOwned(id) {
  if (CLOTHING_BY_ID[id]?.kind === "pack") return !!save.clothesOwned?.[id] || save.clothing?.pack === id || fmStashStoredClothing(id);
  // Capa Natalina: só aparece para quem recebeu o item (conta de teste), não entra na Loja
  if (id === "capa_natalina") return save.clothesOwned?.[id] === true;
  return CREDIT_CLOTHING[id]
    ? save.clothesOwned?.[id] === true : save.clothesOwned?.[id] !== false;
}
async function buyCreditClothing(id, quotedPrice) {
  const item = CLOTHING_BY_ID[id], current = game;
  if (!item || !atBase()) return;
  if (clothingOwned(id)) { toast("Você já tem " + item.name); return; }
  if (id === HANNYA_ID) {
    if (current.hannyaBuying) return;
    current.hannyaBuying = true;
    const updated = await refreshHannyaPrice();
    current.hannyaBuying = false;
    if (game !== current || !atBase()) return;
    if (!updated) { toast("Não foi possível confirmar o desconto do Passe. Tente novamente."); return; }
    if (quotedPrice !== creditClothingPrice(id)) { toast("O preço da Hannya mudou. Confira e confirme novamente."); return; }
  }
  const price = creditClothingPrice(id);
  if (!price) return;
  if (save.credits < price) { toast(`Precisa de ${price.toLocaleString("pt-BR")} créditos (compre em $ Compre Créditos)`); return; }
  if (packUsed() >= packCapacity()) { toast("Inventário e mochila cheios."); return; }
  save.credits -= price;
  save.clothesOwned = save.clothesOwned || {};
  save.clothesOwned[id] = true;
  if (id === HANNYA_ID) {
    if (await checkpoint("compra de Máscara Hannya Skull")) toast(item.name + " comprada! Equipe no inventário.");
    return;
  }
  persist();
  checkpoint("compra de roupa");
  toast(item.name + " comprada! Equipe no inventário.");
}
// camada 3D da peça equipada (ou null)
function clothingLayer(kind, equipment) {
  const item = clothingGet(kind, equipment);
  if (item?.id === "cl_pants_cargo_futurista" && clothingGet("boots", equipment)?.id === "cl_boots_sapatos_couro") {
    return "cl_pants_cargo_futurista_couro";
  }
  return item?.layer || null;
}
// peça que pinta o corpo (as 3D não pintam)
function clothingTintItem(kind, equipment) { const it = clothingGet(kind, equipment); return it && !it.layer ? it : null; }
for (const item of IMPORTED_CLOTHING) {
  CLOTHING_ITEMS.push(item);
  CLOTHING_BY_ID[item.id] = item;
}
function clothingBonusRows(item) {
  if (item?.id === "capa_natalina") return [
    ["+5% Endurance", "#8bed92"],
    ["5% de chance de atordoar zumbis", "#8bed92"],
  ];
  if (item?.id === HANNYA_ID) return [
    [`+${item.hpPoints} pontos de vida máxima`, "#8bed92"],
    [`+${item.lootSpots}% spots de saque`, "#8bed92"],
    [`+${item.pvpDamagePct}% dano PvP (inativo)`, "#b6aea0"],
    [`+${item.pvpPointsPct}% pontos PvP (inativo)`, "#b6aea0"],
  ];
  return [];
}
function clothingRarity(item) { return item?.id === HANNYA_ID || item?.special ? SPECIAL_RARITY : item?.rarity; }
// ---------- Mochilas (slot "pack"): espaços extras no inventário e penalidade de velocidade ----------
const fmBackpacks = [
  {
    id: "fm_pack_cintura",
    name: "Mochila do Sobrevivente",
    slots: 1,
    speedPenalty: 0,
    level: 1,
    color: "#74684d",
    accent: "#c09b5c",
    kind: "pack",
    set: "mochilas",
    setName: "Mochilas",
    texture: "canvas",
    atlasIndex: 0,
  },
  {
    id: "fm_pack_transversal",
    name: "Mochila do Batedor",
    slots: 2,
    speedPenalty: 1,
    level: 5,
    color: "#6c5242",
    accent: "#c7a380",
    kind: "pack",
    set: "mochilas",
    setName: "Mochilas",
    texture: "canvas",
    atlasIndex: 6,
  },
  {
    id: "fm_pack_pequena",
    name: "Mochila do Saqueador",
    slots: 3,
    speedPenalty: 2,
    level: 15,
    color: "#596747",
    accent: "#a0ab76",
    kind: "pack",
    set: "mochilas",
    setName: "Mochilas",
    texture: "canvas",
    atlasIndex: 2,
  },
  {
    id: "fm_pack_basica",
    name: "Mochila Camuflada",
    slots: 4,
    speedPenalty: 3,
    level: 25,
    color: "#3f5452",
    accent: "#a1b1a6",
    kind: "pack",
    set: "mochilas",
    setName: "Mochilas",
    texture: "canvas",
    atlasIndex: 3,
  },
  {
    id: "fm_pack_grande",
    name: "Mochila Médica",
    slots: 5,
    speedPenalty: 4,
    level: 50,
    color: "#736245",
    accent: "#c7af81",
    kind: "pack",
    set: "mochilas",
    setName: "Mochilas",
    texture: "canvas",
    atlasIndex: 4,
  },
  {
    id: "fm_pack_trilha",
    name: "Mochila do Explorador",
    slots: 6,
    speedPenalty: 5,
    level: 75,
    color: "#52674f",
    accent: "#9ab88a",
    kind: "pack",
    set: "mochilas",
    setName: "Mochilas",
    texture: "canvas",
    atlasIndex: 5,
  },
  {
    id: "fm_pack_militar",
    name: "Mochila Militar",
    slots: 7,
    speedPenalty: 6,
    level: 100,
    color: "#4f5844",
    accent: "#95a27a",
    kind: "pack",
    set: "mochilas",
    setName: "Mochilas",
    texture: "canvas",
    atlasIndex: 1,
  },
  {
    id: "fm_pack_expedicao",
    name: "Mochila de Expedição",
    slots: 8,
    speedPenalty: 7,
    level: 120,
    color: "#495e6b",
    accent: "#98b0c4",
    kind: "pack",
    set: "mochilas",
    setName: "Mochilas",
    texture: "canvas",
    atlasIndex: 7,
  },
  {
    id: "fm_pack_expedicao_grande",
    name: "Mochila Blindada",
    slots: 9,
    speedPenalty: 8,
    level: 120,
    color: "#6e6352",
    accent: "#c1a98a",
    kind: "pack",
    set: "mochilas",
    setName: "Mochilas",
    texture: "canvas",
    atlasIndex: 9,
  },
  {
    id: "fm_pack_trekking",
    name: "Mochila Furtiva",
    slots: 8,
    speedPenalty: 2,
    level: 120,
    color: "#475e58",
    accent: "#b2d0bb",
    kind: "pack",
    set: "mochilas",
    setName: "Mochilas",
    texture: "canvas",
    atlasIndex: 8,
  },
];
fmBackpacks.push({
  id: "mochila_black_card", name: "Mochila Black Card", slots: 10, speedPenalty: -8,
  level: 1, color: "#281b1d", accent: "#e86250", kind: "pack", set: "mochilas",
  setName: "Mochilas", texture: "canvas", atlasIndex: 9,
  icon: "img/clothing/mochila-black-card-premium.webp", special: true,
});
for (const bag of fmBackpacks) {
  CLOTHING_ITEMS.push(bag);
  CLOTHING_BY_ID[bag.id] = bag;
}
function fmBackpackBase(lv) {
  return Math.min(30, 14 + 2 * Math.floor(Math.max(1, Number(lv) || 1) / 5));
}
function fmBackpackEquipped() {
  return clothingGet("pack");
}
function clothingClean(src) {
  const clean = { jacket: null, pants: null, boots: null, pack: null };
  for (const kind of CLOTHING_KINDS) {
    const id = src && typeof src[kind] === "string" ? src[kind] : null;
    if (id && CLOTHING_BY_ID[id] && CLOTHING_BY_ID[id].kind === kind) clean[kind] = id;
  }
  return clean;
}
function clothingGet(kind, equipment) {
  const equipped = equipment || (typeof save !== "undefined" ? save.clothing : null);
  return CLOTHING_BY_ID[equipped && equipped[kind]] || null;
}
function clothingKey(equipment) {
  const e = equipment || (typeof save !== "undefined" ? save.clothing : null) || {};
  return CLOTHING_KINDS.map(k => e[k] || "-").join(":");
}
function clothingColor(hex) {
  const n = parseInt((hex || "#888888").replace("#", ""), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
// Texturas discretas preservam o sombreamento original dos personagens e nao
// mudam o volume, a pose, o centro dos pes ou os pontos de empunhadura.
const CLOTHING_FABRICS = Object.create(null);
function clothingFabricPixels(path) {
  let entry = CLOTHING_FABRICS[path];
  if (!entry) {
    const im = new Image();
    entry = CLOTHING_FABRICS[path] = { im, data: null };
    im.onload = () => {
      try {
        const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
        const g = c.getContext("2d"); g.drawImage(im, 0, 0);
        entry.data = g.getImageData(0, 0, c.width, c.height);
        if (typeof PSHEET !== "undefined") { PSHEET.tintKey = ""; PSHEET.tinted = {}; }
        if (typeof PORTRAIT !== "undefined") PORTRAIT.key = "";
        if (typeof REMOTE_PLAYER_SHEETS !== "undefined") REMOTE_PLAYER_SHEETS.clear();
      } catch (err) { entry.data = null; }
    };
    im.src = path;
  }
  return entry.data;
}
function clothingFabric(texture, x, y) {
  const n = ((Math.imul((x | 0) + 31, 92821) ^ Math.imul((y | 0) + 19, 68917)) >>> 0) % 19;
  const fiber = 0.95 + n / 190;
  if (texture === "denim") return fiber * (((x + 2 * y) % 9) < 2 ? 0.9 : 1);
  if (texture === "reinforced") return fiber * ((Math.floor(x / 9) % 5 === 0) ? 0.91 : 1);
  if (texture === "camo") return fiber * ((((Math.floor(x / 11) * 7 + Math.floor(y / 8) * 13) % 7) < 2) ? 0.79 : 1.04);
  if (texture === "medical") return fiber * ((x % 17 < 2) ? 0.96 : 1);
  if (texture === "worn") return fiber * ((n < 3) ? 0.75 : 1);
  if (texture === "leather") return fiber * 0.97;
  return fiber;
}
function wardrobeFindPantHems(maskData, sheetWidth, ox, oy, fw, fh, portrait) {
  if (!maskData) return [];
  const yStart = Math.floor(fh * (portrait ? 0.65 : 0.57));
  const left = Math.floor(fw * 0.16), right = Math.ceil(fw * 0.84);
  const eligible = new Uint8Array(fw * fh);
  for (let y = yStart; y < fh; y++) for (let x = left; x < right; x++) {
    const i = ((oy + y) * sheetWidth + ox + x) * 4;
    if (maskData[i + 1] > 90 && maskData[i] < 85 && maskData[i + 3] > 30)
      eligible[y * fw + x] = 1;
  }
  const seen = new Uint8Array(fw * fh), queue = new Int32Array(fw * fh), comps = [];
  for (let y = yStart; y < fh; y++) for (let x = left; x < right; x++) {
    const start = y * fw + x;
    if (!eligible[start] || seen[start]) continue;
    let head = 0, tail = 1, x0 = fw, x1 = 0, y0 = fh, y1 = 0;
    queue[0] = start; seen[start] = 1;
    while (head < tail) {
      const p = queue[head++], px = p % fw, py = Math.floor(p / fw);
      x0 = Math.min(x0, px); x1 = Math.max(x1, px);
      y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = px + dx, ny = py + dy;
        if (nx < left || nx >= right || ny < yStart || ny >= fh) continue;
        const n = ny * fw + nx;
        if (eligible[n] && !seen[n]) {seen[n] = 1; queue[tail++] = n;}
      }
    }
    const compWidth = x1 - x0 + 1;
    if (tail < (portrait ? 45 : 5) || compWidth > fw * (portrait ? 0.30 : 0.36) ||
        y1 < fh * (portrait ? 0.74 : 0.61)) continue;
    let total = 0, count = 0, minX = fw, maxX = 0;
    for (let yy = Math.max(y0, y1 - (portrait ? 6 : 2)); yy <= y1; yy++)
      for (let xx = x0; xx <= x1; xx++) {
        if (!eligible[yy * fw + xx]) continue;
        total += xx; count++; minX = Math.min(minX, xx); maxX = Math.max(maxX, xx);
      }
    if (!count) continue;
    comps.push({cx: total / count, hemY: y1, hemWidth: maxX - minX + 1, area: tail});
  }
  // A máscara separa as pernas; se elas se cruzarem, conservamos o pé
  // original naquele quadro em vez de colar botas soltas em locais errados.
  return comps.sort((a,b)=>b.area-a.area).slice(0,2).sort((a,b)=>a.cx-b.cx);
}

function wardrobeFindOriginalFoot(base, maskData, sw, ox, oy, fw, fh, hem, portrait) {
  const radius = Math.max(portrait ? 15 : 6,
    Math.min(portrait ? 24 : 12, hem.hemWidth * (portrait ? 1.05 : 1.3) + 5));
  const x0 = Math.max(0, Math.floor(hem.cx - radius));
  const x1 = Math.min(fw - 1, Math.ceil(hem.cx + radius));
  const y0 = Math.max(0, hem.hemY - (portrait ? 4 : 2));
  const y1 = Math.min(fh - 1, hem.hemY + (portrait ? 38 : 17));
  const pixel = (x,y) => {
    const i = ((oy + y) * sw + ox + x) * 4;
    if (base[i + 3] < 20 ||
        (maskData && (maskData[i] > 65 || maskData[i + 1] > 65))) return false;
    const r = base[i], g = base[i + 1], b = base[i + 2];
    return (r+g+b) < 3 * 181 && Math.max(r,g,b)-Math.min(r,g,b) < 69;
  };
  const visited = new Uint8Array(fw * fh), queue = new Int32Array(fw * fh);
  let best = null, bestScore = -1e9;
  for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
    const seed = yy * fw + xx;
    if (visited[seed] || !pixel(xx, yy)) continue;
    let h = 0, t = 1, minX = xx, maxX = xx, minY = yy, maxY = yy;
    visited[seed] = 1; queue[0] = seed;
    while (h < t) {
      const p = queue[h++], px = p % fw, py = Math.floor(p / fw);
      minX = Math.min(minX,px); maxX = Math.max(maxX,px);
      minY = Math.min(minY,py); maxY = Math.max(maxY,py);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = px+dx, ny = py+dy;
        if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
        const ni = ny * fw + nx;
        if (!visited[ni] && pixel(nx,ny)) {visited[ni] = 1; queue[t++] = ni;}
      }
    }
    const bw = maxX-minX+1, bh=maxY-minY+1;
    if (t < (portrait ? 14 : 3) || maxY < hem.hemY + (portrait ? 1 : 0) ||
        bw > (portrait ? 37 : 21) || bh > (portrait ? 38 : 22)) continue;
    const score = t * 0.85 + maxY * 0.45 - Math.abs((minX+maxX)*0.5 - hem.cx)*2.4;
    if (score > bestScore) {
      bestScore = score;
      best = {x0:minX,x1:maxX,y0:minY,y1:maxY,hemX:hem.cx,hemY:hem.hemY};
    }
  }
  return best;
}

// A bota funciona como a calça: recolorimos somente pixels que já existem
// no personagem, identificando os calçados na região em que a calça termina.
// Não usamos drawImage de uma bota extra, não movemos os pés nem alteramos alfa.
function wardrobeTintBoots(pixels, mask, w, h, boots, portrait) {
  if (!boots) return 0;
  const fw = portrait ? 240 : 128, fh = portrait ? h : 128;
  if (!w || !h || w % fw || h % fh) return 0;
  const color = clothingColor(boots.color), accent = clothingColor(boots.accent);
  let tinted = 0;
  for (let row = 0; row < h / fh; row++) for (let col = 0; col < w / fw; col++) {
    const ox = col * fw, oy = row * fh;
    const hems = wardrobeFindPantHems(mask, w, ox, oy, fw, fh, portrait);
    const used = [];
    for (const hem of hems) {
      const foot = wardrobeFindOriginalFoot(pixels, mask, w, ox, oy, fw, fh, hem, portrait);
      if (!foot) continue;
      if (used.some(old => Math.abs(old.x0 - foot.x0) < 2 && Math.abs(old.y0 - foot.y0) < 2)) continue;
      used.push(foot);
      // Borda de 1 pixel para incluir a costura clara do modelo antigo.
      for (let y = Math.max(0, foot.y0 - 1); y <= Math.min(fh - 1, foot.y1 + 1); y++) {
        for (let x = Math.max(0, foot.x0 - 1); x <= Math.min(fw - 1, foot.x1 + 1); x++) {
          const i = ((oy + y) * w + ox + x) * 4;
          if (pixels[i + 3] < 20 || mask[i] > 65 || mask[i + 1] > 65) continue;
          const lum = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
          const spread = Math.max(pixels[i], pixels[i + 1], pixels[i + 2])
                       - Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
          if (lum > 200 || spread > 80) continue;
          const roughness = clothingFabric(boots.texture, ox + x, oy + y);
          const lighting = Math.max(0.55, Math.min(1.45, 0.50 + lum / 125));
          // Sola e costuras sutis respeitam a forma atual do pé.
          const sole = y >= foot.y1 - (portrait ? 2 : 0);
          const seam = !sole && y <= foot.y0 + (portrait ? 3 : 1)
                    && (Math.floor(x / (portrait ? 4 : 2)) % 3 === 0);
          for (let ch = 0; ch < 3; ch++) {
            const material = sole ? color[ch] * 0.55 :
              seam ? color[ch] * 0.78 + accent[ch] * 0.22 : color[ch];
            pixels[i + ch] = Math.min(255, material * lighting * roughness * 0.87 + pixels[i + ch] * 0.13);
          }
          tinted++;
        }
      }
    }
  }
  return tinted;
}

// Pinta os canais da mascara 3D existente: vermelho=tronco/mangas,
// verde=calca. As botas usam a parte escura inferior do sprite, sem
// redimensionar o corpo. Funciona nas 5 poses e no retrato giratorio.
function clothingTintCanvas(base, mask, skin, equipment, portrait) {
  const w = base.naturalWidth || base.width, h = base.naturalHeight || base.height;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(base, 0, 0);
  if (!mask || !(mask.naturalWidth || mask.width)) return c;
  try {
    const mCanvas = document.createElement("canvas"); mCanvas.width = w; mCanvas.height = h;
    const mg = mCanvas.getContext("2d", { willReadFrequently: true });
    mg.drawImage(mask, 0, 0);
    const m = mg.getImageData(0, 0, w, h).data, image = g.getImageData(0, 0, w, h), p = image.data;
    const jacket = clothingTintItem("jacket", equipment), pants = clothingTintItem("pants", equipment), boots = clothingTintItem("boots", equipment);
    const J = clothingColor(jacket ? jacket.color : skin.jacket);
    const P = clothingColor(pants ? pants.color : skin.pants);
    const JA = jacket && clothingColor(jacket.accent), PA = pants && clothingColor(pants.accent);
    const multiforest = pants && pants.texture === "multiforest"
      ? clothingFabricPixels("img/clothing/multiforest_fabric.png") : null;
    const frameW = portrait ? 240 : 128, frameH = portrait ? h : 128;
    const K = 1.7 / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (p[i + 3] < 8) continue;
      const mj = m[i] / 255, mp = m[i + 1] / 255;
      const amt = Math.min(1, mj + mp);
      if (amt < 0.015) continue;
      const jf = jacket ? clothingFabric(jacket.texture, x, y) : 1;
      const pf = pants ? clothingFabric(pants.texture, x, y) : 1;
      const xf = (x % frameW) / frameW, yf = (y % frameH) / frameH;
      const front = portrait || (Math.floor(y / frameH) % 8 === 4);
      // Faixas, remendos, painéis de joelho e identificação de socorrista.
      // As marcas respeitam os canais da máscara e acompanham os 64 quadros.
      let ja = 0, pa = 0;
      if (jacket && mj > 0.15) {
        if (jacket.texture === "medical" && front &&
            xf > 0.48 && xf < 0.56 && yf > 0.34 && yf < 0.42 &&
            (Math.abs(xf - 0.52) < 0.014 || Math.abs(yf - 0.38) < 0.013)) ja = 0.85;
        else if (jacket.texture === "reinforced" && yf > 0.40 && yf < 0.45 &&
            ((xf > 0.27 && xf < 0.35) || (xf > 0.65 && xf < 0.73))) ja = 0.58;
        else if (jacket.texture === "canvas" && yf > 0.38 && yf < 0.42 &&
            ((xf > 0.29 && xf < 0.36) || (xf > 0.64 && xf < 0.71))) ja = 0.33;
        else if (jacket.texture === "worn" && ((Math.floor(x / 7) + Math.floor(y / 11)) % 17 === 0)) ja = 0.38;
      }
      if (pants && mp > 0.15) {
        if (pants.texture === "reinforced" && yf > 0.64 && yf < 0.72 &&
            ((xf > 0.34 && xf < 0.46) || (xf > 0.54 && xf < 0.66))) pa = 0.35;
        if (pants.texture === "camo" && (Math.floor(x / 9) * 3 + Math.floor(y / 13)) % 7 < 2) pa = 0.30;
      }
      for (let ch = 0; ch < 3; ch++) {
        const v = p[i + ch];
        const jv = Math.min(255, v * (J[ch] * (1 - ja) + (JA ? JA[ch] : J[ch]) * ja) * K * jf);
        let pv;
        if (multiforest && mp > 0.01) {
          const tx = Math.floor(x * (portrait ? 1.4 : 2.0)) % multiforest.width;
          const ty = Math.floor(y * (portrait ? 1.4 : 2.0)) % multiforest.height;
          const sample = multiforest.data[(ty * multiforest.width + tx) * 4 + ch];
          pv = Math.min(255, v * sample * K * 0.92);
        } else {
          pv = Math.min(255, v * (P[ch] * (1 - pa) + (PA ? PA[ch] : P[ch]) * pa) * K * pf);
        }
        p[i + ch] = Math.min(255, Math.max(0, v * (1 - amt) + jv * mj + pv * mp));
      }
    }
    // Mesmo tratamento da calça: modificar apenas a textura dos calçados existentes.
    // Os pixels alpha são mantidos: silhueta, dimensão e posição permanecem originais.
    if (boots) wardrobeTintBoots(p, m, w, h, boots, !!portrait);
    g.putImageData(image, 0, 0);
  } catch (error) {
    // Em canvas protegido ou imagem incompleta, conserva a arte original.
    return c;
  }
  return c;
}
const CLOTHING_PNG_CACHE = Object.create(null);
const fmBackpackAtlas = new Image();
fmBackpackAtlas.src = "img/mochilas_10_atlas.webp?v=231123-png10";
function fmDrawBackpackIcon(item, x, y, w, h) {
  if (
    Number.isInteger(item.atlasIndex) &&
    fmBackpackAtlas.complete &&
    fmBackpackAtlas.naturalWidth >= 560 &&
    fmBackpackAtlas.naturalHeight >= 224
  ) {
    const tile = 112,
      col = item.atlasIndex % 5,
      row = Math.floor(item.atlasIndex / 5),
      size = Math.min(w - 4, h - 4);
    ctx.drawImage(
      fmBackpackAtlas,
      col * tile,
      row * tile,
      tile,
      tile,
      x + (w - size) / 2,
      y + (h - size) / 2,
      size,
      size,
    );
    return;
  }
  const k = Math.min(w, h) / 60;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(k, k);
  ctx.fillStyle = item.color;
  ctx.strokeStyle = item.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-12, -16);
  ctx.lineTo(-12, -21);
  ctx.quadraticCurveTo(0, -30, 12, -21);
  ctx.lineTo(12, -16);
  ctx.stroke();
  ctx.fillRect(-17, -18, 34, 38);
  ctx.strokeRect(-17, -18, 34, 38);
  ctx.fillStyle = item.accent;
  ctx.fillRect(-17, -17, 34, 5);
  ctx.fillStyle = "#28302b";
  ctx.fillRect(-12, 0, 24, 15);
  ctx.strokeRect(-12, 0, 24, 15);
  ctx.fillStyle = item.accent;
  ctx.fillRect(-22, -8, 5, 20);
  ctx.fillRect(17, -8, 5, 20);
  ctx.fillStyle = "#f5e9ca";
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("+" + item.slots, 0, -5);
  ctx.restore();
}
function drawClothingIcon(item, x, y, w, h) {
  if (!item) return;
  if (item.icon) {
    let im = CLOTHING_PNG_CACHE[item.icon];
    if (!im) {
      im = new Image();
      im.src = item.icon;
      CLOTHING_PNG_CACHE[item.icon] = im;
    }
    if (im.complete && im.naturalWidth > 0) {
      const scale = Math.min((w - 5) / im.naturalWidth, (h - 4) / im.naturalHeight);
      const dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
      ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      return;
    }
  }
  if (item.kind === "pack" && item.slots) {
    fmDrawBackpackIcon(item, x, y, w, h);
    return;
  }
  const k = Math.min(w, h) / 60;
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(k, k);
  ctx.fillStyle = item.color; ctx.strokeStyle = item.accent; ctx.lineWidth = 2;
  if (item.kind === "jacket") {
    ctx.fillRect(-13, -19, 26, 37);
    ctx.fillRect(-22, -16, 9, 30); ctx.fillRect(13, -16, 9, 30);
    ctx.strokeRect(-13, -19, 26, 37); ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(0, 18); ctx.stroke();
    ctx.fillStyle = item.accent; ctx.fillRect(-10, 7, 6, 5); ctx.fillRect(4, 7, 6, 5);
  } else if (item.kind === "pants") {
    ctx.fillRect(-14, -18, 28, 9); ctx.fillRect(-13, -10, 12, 31); ctx.fillRect(1, -10, 12, 31);
    ctx.strokeRect(-13, -10, 12, 31); ctx.strokeRect(1, -10, 12, 31);
    ctx.fillStyle = item.accent; ctx.fillRect(-13, 1, 12, 4); ctx.fillRect(1, 1, 12, 4);
  } else {
    for (const d of [-1, 1]) {
      ctx.save(); ctx.translate(11 * d, 0); ctx.scale(d, 1);
      ctx.fillRect(-7, -14, 12, 24); ctx.fillRect(-7, 8, 21, 8);
      ctx.fillStyle = item.accent; ctx.fillRect(-8, 15, 24, 3);
      ctx.restore();
    }
  }
  ctx.restore();
}
function removeClothesUnderFullSuit(vest) {
  if (!vest?.wearPants) return;
  for (const kind of ["jacket", "pants"]) {
    const id = save.clothing[kind];
    if (id) save.clothesOwned[id] = true;
    save.clothing[kind] = null;
  }
}
