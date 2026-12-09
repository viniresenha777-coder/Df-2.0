"use strict";
// =====================================================================
//  FRONTEIRA MORTA · configuração
//  Armas, munição, coletes, zumbis, prédios, móveis, saques, implantes,
//  atributos e o layout da cidade (1 avenida principal + quadras).
// =====================================================================

// resolução lógica da tela (HUD e menus). Durante o desenho do mundo, W/H/DPR viram a área
// vista pela câmera (VIEW_ZOOM mais perto, estilo Dead Frontier) — veja withView() em main.js.
let W = 960, H = 600;
const UI_W = 960, UI_H = 600;
const VIEW_ZOOM = 1.5, VIEW_W = UI_W / VIEW_ZOOM, VIEW_H = UI_H / VIEW_ZOOM;   // 640 x 400 de mundo na tela
const FONT = "'Trebuchet MS', 'Segoe UI', sans-serif";

// ---------- Cidade em grade de áreas ----------
// A cidade é uma grade de áreas separadas. Você anda para cima, para baixo e para
// os lados; ao sair pela borda de uma área a tela escurece e carrega a vizinha.
// Cada área tem 2 x 2 quadras com ruas em cruz no meio e ruas nas bordas.
// Ruas perimetrais mais largas (70 -> 110), sem alterar a avenida central (140).
// ruas todas da mesma largura (como no Dead Frontier): a rua da borda tem meia largura e
// junta com a meia rua da área vizinha.
const AREA_EDGE = 196, BLOCK_W = 620, BLOCK_H = 640, ST_W = 280;   // ruas laterais (borda) 40% mais largas
const REAPER_REACH = 155, REAPER_SWING_MS = 1050;
const ZOMBIE_ATTACK_RATE = 0.55;
let WORLD_W = 2 * AREA_EDGE + 2 * BLOCK_W + ST_W;   // 1912
const WORLD_H = 2 * AREA_EDGE + 2 * BLOCK_H + ST_W;   // 1952
const SIDEWALK = 26;
const MID_X = AREA_EDGE + BLOCK_W + ST_W / 2, MID_Y = AREA_EDGE + BLOCK_H + ST_W / 2;
// ruas: faixas [início, fim] na horizontal (y) e na vertical (x)
const H_STREETS = [[0, AREA_EDGE], [AREA_EDGE + BLOCK_H, AREA_EDGE + BLOCK_H + ST_W], [WORLD_H - AREA_EDGE, WORLD_H]];
const V_STREETS = [[0, AREA_EDGE], [AREA_EDGE + BLOCK_W, AREA_EDGE + BLOCK_W + ST_W], [WORLD_W - AREA_EDGE, WORLD_W]];

// Mapa da cidade (linha 0 = norte). Cada letra é uma área:
// B azul · G verde · Y amarelo · O laranja · R vermelho · D vermelho-escuro
// K preta (muito difícil) · P roxa (extrema) · X cinza (só a partir do nível 100) · . sem passagem
// O oeste é tranquilo; quanto mais ao leste, mais perigoso.
// Grade de 30 x 30 áreas (cada área = 2 x 2 quadras → 60 x 60 quadras, no tamanho do Inner City do
// Dead Frontier com as expansões). O perigo cresce em degradê a partir do Refúgio (oeste), mais rápido para o leste.
const MAP_VERSION = 3;   // muda quando a grade muda: posições salvas da grade antiga voltam ao Refúgio
const MAP_GRID = [
  "OOOOOOORRRRRRRRDDDDKK.KPPPXXXX",
  "OOOOOOOOOORRRRRRDDDDKKKKPPXXXX",
  "OOOOOOO..OOORRRRRDDDDKKKPPXXXX",
  "OOOOOOOOOOOOORRRRRDDDDKKKPXXXX",
  "Y.YYYYYOOOOOOORRRRRDDDKKKKPPPP",
  "YYYYYYYYYOOOOOO.RRRD.DDKKK.PPP",
  "YYYYYYYYYYYOOOOORRRRDDDKKKKPPP",
  "YYGGGYYYYYYYOOOOORRRRDDDKKKPPP",
  "GGGGGGGYYYYYYOOOORRRRDDDKKKPPP",
  "GGGGGGGGGYYYYYOOOORRRDDDDKKKPP",
  "GGGGGGGGGGYYYYOOOORRRRD.DKKKPP",
  "GGBBBGGGGGYYYYYOOORRRRDDDKKKPP",
  "BBBBBBGGGGGYYYYOOOORRRDDDKKKPP",
  "BBBBBBBGGGGYYYYOOOORRRDDDKKKPP",
  "BBBBBBBBGGGYYYYOOOO..RDD.KKKPP",
  "BBBBBBBBGGGGYYYOOOORRRRDDKKKPP",
  "BBBBBBBBGGGYYYYOOOORRRDDDKKKPP",
  "BBBBBBBGGGGYYY.OOOORRRDDDKKKPP",
  ".BBBBBGG.GGYYYYOOOORRRDDDK.KPP",
  "GGBBBGGGGGYYYYYOOORRRRDDDKKKPP",
  "GGGGGGGGGGYYYYOOOORRRRDDDKKKPP",
  "G.GGGGGGGYYYYYOOOORRRDDDDKKKPP",
  "GGGGGGGYYYYYYOOOORRRRDDDK.KPPP",
  "YYGGGYYYYYYYOOOOORRRRDDDK.KPPP",
  ".YYYYYYYYYYOO.OORRRRDDDKKKKPPP",
  "YYYYYYY.YOOOOOORRRRDDDDKKKPPPP",
  "YYYYYYYO.OOOOORRRRRDDDKKKKPPPP",
  "OOOOOOOOOOOOORRRRRDDDDKKKPPPPP",
  "OOOO.OOOO.OORRRRR.DDDKKKPPPPPP",
  "OOOOOOOOOORRRRRRD.DDKKKKPPPPPP",
];
const MAP_W = MAP_GRID[0].length, MAP_H = MAP_GRID.length;
const TIER_OF = { B: 0, G: 1, Y: 2, O: 3, R: 4, D: 5, K: 6, P: 7, X: 8 };
const GRAY_LEVEL = 100;
const BRASA_IGNITION_STAGE = Object.freeze({ item: "peca_ignicao", target: 20, dropChance: 0.12 });
const HOODS = ["Vila Esquecida", "Jardim Seco", "Alto da Forca", "Vila dos Trilhos", "Baixada Fria", "Morro do Eco", "Vila Ferrugem",
  "Parque das Cinzas", "Bairro do Cais", "Vila Operária", "Setor Industrial", "Largo da Matriz", "Vila Nova", "Recanto Mudo",
  "Beco dos Corvos", "Vila do Quartel", "Jardim das Covas", "Alto do Moinho", "Vila Sem Nome", "Centro Velho", "Cidade Baixa",
  "Vila da Usina", "Distrito Norte", "Vila das Palmeiras", "Bairro da Ponte", "Bairro do Hospital", "Vila das Sombras", "Ladeira Torta",
  "Pátio dos Trens", "Vila Cemitério", "Setor Quarentena", "Zona do Fim", "Vale dos Ossos", "Vila Fumaça", "Bairro Queimado"];
// colunas A..Z, depois AA, AB... (a grade passou de 26 colunas)
function colName(cx) { return cx < 26 ? String.fromCharCode(65 + cx) : String.fromCharCode(64 + Math.floor(cx / 26)) + String.fromCharCode(65 + (cx % 26)); }
function cellCode(cx, cy) { return `${colName(cx)}${cy + 1}`; }

// Postos seguros (loja, banco, clínica, missões e viagem rápida)
const OUTPOSTS = [
  { id: 0, name: "Base 1 · Refúgio",   cx: 3,  cy: 15 },
  { id: 1, name: "Base 2 · Ferrovia",  cx: 4,  cy: 3 },
  { id: 2, name: "Base 3 · Forte",     cx: 13, cy: 27 },
  { id: 3, name: "Base 4 · Bastião",   cx: 18, cy: 6 },
  { id: 4, name: "Base 5 · Muralha",   cx: 20, cy: 17 },
  { id: 5, name: "Base 6 · Sentinela", cx: 23, cy: 21 },
  { id: 6, name: "Base 7 · Setor Negro", cx: 26, cy: 14, layout: 1 },
  { id: 7, name: "Posto da Vigília", cx: 36, cy: 3, serralume: true },
  { id: 8, name: "Torre de Rádio", cx: 53, cy: 6, serralume: true },
  { id: 9, name: "Oficina da Várzea", cx: 33, cy: 14, serralume: true },
  { id: 10, name: "Laboratório do Dique", cx: 47, cy: 18, serralume: true },
  { id: 11, name: "Forte da Pedreira", cx: 56, cy: 26, serralume: true }
];
const LEGACY_OUTPOST_CODES = { 1: "I12", 2: "M19", 3: "P13" };
// Faixas de dificuldade (cores do mapa): hp/dmg = multiplicadores dos zumbis · loot = chance de cada raridade
const REGIONS = [
  { name: "Azul",           diff: "Muito fácil",   desc: "para quem está começando",                color: "#4a7ad8", hp: 1,   dmg: 0.9, spawn: 0.9,  loot: [75, 22, 3, 0, 0] },
  { name: "Verde",          diff: "Fácil",         desc: "corredores e os primeiros cães",          color: "#4fae4f", hp: 1.4, dmg: 1,   spawn: 1,    loot: [62, 29, 8, 1, 0] },
  { name: "Amarela",        diff: "Médio",         desc: "cuspidores, contaminados e infectados",   color: "#c8c048", hp: 2,   dmg: 1.15, spawn: 1.1,  loot: [46, 33, 16, 5, 0] },
  { name: "Laranja",        diff: "Médio+",        desc: "brutamontes · leve uma arma melhor",      color: "#e0902f", hp: 2.8, dmg: 1.35, spawn: 1.2,  loot: [30, 35, 24, 9, 2] },
  { name: "Vermelha",       diff: "Difícil",       desc: "tóxicos · para experientes",              color: "#d8443a", hp: 3.8, dmg: 1.55, spawn: 1.3,  loot: [18, 32, 30, 16, 4] },
  { name: "Vermelho-escura", diff: "Difícil+",     desc: "infectados e tóxicos · precisa de implantes", color: "#9a2424", hp: 4.8, dmg: 1.75, spawn: 1.35, loot: [10, 26, 34, 23, 7] },
  { name: "Preta",          diff: "Muito difícil", desc: "abominações · implantes e coletes bons",  color: "#2a2a2e", hp: 6,   dmg: 2,   spawn: 1.4,  loot: [5, 20, 35, 28, 12] },
  { name: "Roxa",           diff: "Extrema",       desc: "o pior da cidade · vá preparado",         color: "#7a3ac8", hp: 7.5, dmg: 2.25, spawn: 1.5,  loot: [2, 14, 34, 34, 16] },
  { name: "Cinza",          diff: "Zona Morta",    desc: `só a partir do nível ${GRAY_LEVEL}`,      color: "#8a8a8a", hp: 5.0625, dmg: 2.55, spawn: 1.55, loot: [0, 10, 30, 38, 22] }
];
const REGION_ROWS = 3;                       // cada faixa de cor tem 3 níveis de zona
const MAX_ZONE = REGIONS.length * REGION_ROWS - 1;
function regionOf(zone) { return Math.max(0, Math.min(REGIONS.length - 1, Math.floor(zone / REGION_ROWS))); }
const BOSS_ARMOR_BY_REGION = [5, 8, 12, 16, 20, 24, 28, 32, 36];
const ZOMBIE_ARMOR_BY_REGION = [2.2, 4.4, 6.6, 8.8, 11, 13.2, 15.4, 17.6, 19.8];
const SERRALUME_ZOMBIE_ARMOR = [19.8, 22, 24, 26, 28, 30, 32, 34, 36];
const SERRALUME_BOSS_ARMOR = [36, 38.5, 41, 43.5, 46, 48.5, 51, 53.5, 56];
function enemyArmorForZone(zone, boss) {
  const region = regionOf(zone);
  if (REGIONS[region]?.serralume) {
    const index = region - REGIONS[region].serralumeBaseRegion - 1;
    return (boss ? SERRALUME_BOSS_ARMOR : SERRALUME_ZOMBIE_ARMOR)[index] ?? 0;
  }
  return (boss ? BOSS_ARMOR_BY_REGION : ZOMBIE_ARMOR_BY_REGION)[regionOf(zone)] ?? 0;
}
// "peso" da dificuldade na escala antiga de 0 a ~4,4 (usado em fórmulas de dano e saque)
function diffOf(zone) { return regionOf(zone) * 0.55; }
// a zona (nível de perigo) de qualquer ponto é a da área atual
function rowAt() { return world && world.cell ? world.cell.zone : 0; }

// As armas, a munição e os materiais ficam em js/items.js
const NOISE_R = 700, SIGHT_R = 90;

// Coletes (ficam salvos, mesmo se você morrer)
// price = dinheiro na loja · credits = só com créditos · craft = só na oficina
// acid = % menos dano de ácido/veneno · stealth = % de chance extra de não ser visto · hp = vida extra
const NATALINO_WEAR = "cl_colete_natalino_conjunto";
const CORRUPTED_VEST_WEAR = "cl_colete_corrupted_vestido";
const NATALINO_LIGHTS = "cl_colete_natalino_luzes";
const VESTS = [
  { name: "Colete Militar", dur: 50,                 armor: 6,  price: 8000,   color: "#4a5a3a", rar: 0 },
  { name: "Armadura Tática", dur: 75,                armor: 10, price: 20000,   color: "#2a2c30", rar: 0 },
  { name: "Colete Reforçado", dur: 100,               armor: 14, price: 45000,  color: "#8a6a45", rar: 1, slow: 3 },
  { name: "Armadura de Assalto", dur: 140,            armor: 18, price: 90000,  color: "#8a2a2a", rar: 1 },
  { name: "Armadura de Combate Pesada", dur: 190,     armor: 24, price: 160000,  color: "#2f4a6a", rar: 2, slow: 8 },
  { name: "Armadura Tática do Deserto", dur: 230,     armor: 22, price: 240000,  color: "#a08458", rar: 2, acid: 40 },
  { name: "Armadura de Combate Urbano", dur: 260,     armor: 22, price: 320000, color: "#3a3a3e", rar: 2, stealth: 20 },
  { name: "Armadura de Segurança de Elite", dur: 320, armor: 30, credits: 900, color: "#2a2a2c", rar: 3, hp: 15, scrapMultiplier: 0.5 },
  { name: "Armadura Tática Avançada", dur: 380,       armor: 34, credits: 900, color: "#7a6a4a", rar: 3, scrapMultiplier: 0.5 },
  { name: "Armadura de Assalto Pesada", dur: 500,     armor: 45, craft: true,  color: "#3a4a32", rar: 4, slow: 6, hp: 25, acid: 25, scrap: 110000 },
  // Colete de Natal (modelo 3D próprio). dur = durabilidade máxima em pontos ·
  // creditsVip = preço para VIP (Membros Gold) · repairLevel = nível mínimo para consertar ·
  // scrap = valor-base no Ferro Velho antes das melhorias
  { name: "Colete Tático Natalino",         armor: 75, credits: 3500, color: "#8a1f1f", rar: 4,
    dur: 650, scrap: 128250,
    wear: NATALINO_WEAR, wearPants: "cl_pants_natalino_conjunto" },
  { name: "Colete Corrupted", dur: 900, armor: 90, speed: 5, acid: 50, scrap: 250000, scrapByCondition: true,
    passUpgrades: { armor: 24, speed: 24 },
    color: "#322324", rar: 4, rarity: { name: "Mítica", color: "#fa60dd" },
    passOnly: true, wear: CORRUPTED_VEST_WEAR, armorCap: 0.95, acidOnHit: true, art: "vest-corrupted.png" }
];
// Aparência do colete equipado.
function vestDefinition(i) {
  return VESTS[i] || VESTS[save.giftVests[i]?.id];
}
function isPassVest(item) {
  return VESTS[item?.id]?.passOnly === true && typeof item.passInstance === "string" &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(item.passInstance);
}
function vestVisible() {
  return save.vest >= 0 && !vestDefinition(save.vest)?.hiddenWear;
}
function vestWearLayer(v = save.vest >= 0 ? vestDefinition(save.vest) : null, show = save.vestShow) {
  return v?.wear && !v.hiddenWear && (v.wearPants || show !== false) ? v.wear : null;
}
// Capacidade em pontos, independente da conservação percentual do save.
function vestMaxDur(i) { return (vestDefinition(i) && vestDefinition(i).dur) || 100; }
// preço em créditos (VIP paga o preço de membro quando existe)
function vestCredits(v) { return v.creditsVip && typeof vipActive === "function" && vipActive() ? v.creditsVip : v.credits; }

// ---------- Zumbis ----------
// from = zona a partir da qual aparecem · pack = aparecem em grupo
const ZTYPES = {
  // comuns
  walker:  { name: "Errante",     plural: "errantes",    hp: 1,   spd: 1,    dmg: 1,   r: 13, from: 0,  weight: 10, xp: 1, group: "Comum" },
  runner:  { name: "Corredor",    plural: "corredores",  hp: 0.6, spd: 1.85, dmg: 0.8, r: 12, from: 2,  weight: 3,  xp: 1.2, group: "Comum" },
  // especiais
  dog:     { name: "Cão infectado", plural: "cães infectados", hp: 0.55, spd: 2.5, dmg: 0.7, r: 11, from: 3, weight: 2, xp: 1.4, pack: [2, 4], hitDelay: 1000, group: "Especial" },
  spitter: { name: "Cuspidor",    plural: "cuspidores",  hp: 0.8, spd: 0.8,  dmg: 0.7, r: 13, from: 6,  weight: 2,  xp: 1.5, group: "Especial" },
  creeper: { name: "Rastejante",  plural: "rastejantes", hp: 1.2, spd: 0.6, dmg: 0, r: 14, from: 6, weight: 0.3, xp: 2, screams: true, group: "Especial" },
  hazmat:  { name: "Contaminado", plural: "contaminados", hp: 1.4, spd: 0.85, dmg: 0.9, r: 14, from: 7, weight: 1.5, xp: 1.8, gas: true, energyResistance: 15, group: "Especial" },
  infected: { name: "Infectado",  plural: "infectados",  hp: 1.1, spd: 1.35, dmg: 1.1, r: 13, from: 8, weight: 2, xp: 1.6, pack: [2, 3], dodge: true, group: "Infectado" },
  brute:   { name: "Brutamontes", plural: "brutamontes", hp: 3,   spd: 0.62, dmg: 1.9, r: 19, from: 9, weight: 2,  xp: 3, group: "Especial" },
  // tóxicos
  toxic:   { name: "Tóxico",      plural: "tóxicos",     hp: 1.6, spd: 0.9,  dmg: 1.2, r: 14, from: 12, weight: 1.5, xp: 2.2, puddle: true, acidDeath: true, energyResistance: 20, group: "Tóxico" },
  abomination: { name: "Abominação", plural: "abominações", hp: 9, spd: 0.75, dmg: 3.4, r: 27, from: 18, weight: 1, xp: 9, energyResistance: 20, group: "Mutante" },
  // Companheiro do Papai Noel: não pode nascer como zumbi aleatório.
  alce_natal: { name: "Rena Zumbi", plural: "renas zumbis", hp: 3, spd: 1.65, dmg: 1.5, r: 24, from: 999, weight: 0, xp: 4, group: "Evento Natalino" }
};
// Chefes: aparecem em áreas sorteadas. tiers = em quais cores de área cada um pode surgir
const BOSSES = {
  acougueiro: { name: "O Açougueiro", tiers: [0, 1, 2],    healthByTier: [2500, 7500, 7500],    spd: 1,    r: 28, skin: "#c08a7a", cloth: "#d8d0c0", drop: "Arma rara + colete" },
  matriarca:  { name: "A Matriarca",  tiers: [2, 3],       healthByTier: [15000, 30000], spd: 0.65, r: 33, skin: "#b07a6a", cloth: "#6a3a3a", drop: "Implante + colete" },
  capataz:    { name: "O Capataz",    tiers: [2, 3, 4],    healthByTier: [7500, 15000, 20000],  spd: 0.85, r: 27, skin: "#8a8a8a", cloth: "#2a2c30", drop: "4 Capatazes · 1 item por abate" },
  pestilento: { name: "O Pestilento", tiers: [4, 5],       healthByTier: [20000, 30000],  spd: 0.9,  r: 28, skin: "#8a4a3a", cloth: "#4a2a20", drop: "Itens especiais" },
  carrasco:   { name: "O Carrasco",   tiers: [4, 5],       healthByTier: [30000, 100000],  spd: 0.95, r: 28, skin: "#a07060", cloth: "#1a1a1a", drop: "Arma única" },
  necromante: { name: "O Necromante", tiers: [5, 6],       healthByTier: [30000, 100000],    spd: 0.9,  r: 24, skin: "#5a6a4a", cloth: "#1e2a1e", drop: "Implantes raros" },
  alfa:       { name: "O Alfa",       tiers: [6, 7],       healthByTier: [100000, 100000],  spd: 2.1,  r: 26, skin: "#7a4a3a", cloth: "#4a2a20", drop: "Equipamento premium", demonHeartChance: 0.20 },
  serralume_slasher: {name:"Slasher", model:"slasher", sector:"AL5", tiers:[], r:26, skin:"#b88b62", cloth:"#543124", demonHeartChance:.30},
  serralume_tillagemon: {name:"Tillagemon", model:"tillagemon", sector:"BB7", tiers:[], r:26, skin:"#d4c9a5", cloth:"#615355", demonHeartChance:.30},
  serralume_behamut: {name:"Behamut", model:"behamut", sector:"BA19", tiers:[], r:26, skin:"#cb866d", cloth:"#47252d", demonHeartChance:.30},
  serralume_aranha: {name:"Aranha Esquelética", model:"aranha", sector:"BF27", tiers:[], r:26, skin:"#cbb690", cloth:"#544445", demonHeartChance:.30},
  ceifador:   { name: "O Ceifador",   tiers: [7, 8],       healthByTier: [200000, 300000],  spd: 1.2,  r: 26, skin: "#3a3a3a", cloth: "#121214", drop: "Itens lendários", demonHeartChance: 0.20 },
  santa_natal: { name: "Papai Noel Zumbi", tiers: [0,1,2,3,4,5,6,7,8], hp: 1.3, spd: 1.05, r: 37, skin: "#9b6c5c", cloth: "#a12226", drop: "1 equipamento ou Gorro de Natal", natal: true },
  renas_natal: { name: "Renas Zumbis", tiers: [], r: 24, drop: "4 renas · 1 item por rena", natal: true }
};
const BOSS_SPEED = 1.2; // todos os chefes andam 20% mais rápido
function bossesOfRegion(tier) { return Object.keys(BOSSES).filter((k) => !BOSSES[k].natal && !BOSSES[k].bug && BOSSES[k].tiers.includes(tier)); }
function regionalBossHp(id, tier) {
  const boss = BOSSES[id];
  const index = boss.tiers.indexOf(tier);
  if (index >= 0) return boss.healthByTier[index];
  return boss.healthByTier[tier < boss.tiers[0] ? 0 : boss.healthByTier.length - 1];
}
function natalBossHp(zone) {
  const tier = regionOf(zone);
  return Math.round(1.25 * Math.max(...bossesOfRegion(tier).map(id => regionalBossHp(id, tier))));
}
// Compara o golpe efetivo mais forte de cada boss daquela cor, incluindo
// habilidades de golpe único (Açougueiro 1,5x / Ceifador 1,6x / investidas 1,3x).
function natalBossDamage(zone) {
  const tier = regionOf(zone);
  const multipliers = { acougueiro: 1.5, ceifador: 1.6, alfa: 1.3, carrasco: 1.3 };
  const strongest = Math.max(...bossesOfRegion(tier).map(id => multipliers[id] || 1));
  return (22 + zone) * REGIONS[tier].dmg * 0.6 * strongest * 1.10;
}
const ZCLOTHES = ["#5b4b3a", "#3f4f5f", "#6a3b3b", "#4d5a3e", "#777060", "#3a3a44", "#6b5a7a", "#7a6a3a"];
const ZSKIN = ["#7a9c55", "#8aa06a", "#93a07a", "#6f8a5a", "#9aa58a", "#88957a"];

// ---------- Prédios ----------
// enter = chance de dar para entrar · zchance = chance de ter zumbis lá dentro
const BTYPES = {
  casa:       { name: "Casa", enter: 0.6, roof: "pitched", floor: "wood", zchance: 0.55, n: [3, 6],
                colors: ["#7b5e57", "#5f6f7a", "#8a7a52", "#6a5a6e", "#6b7f5e", "#8b6a4f", "#7a6a5a"],
                furn: ["Armário", "Geladeira", "Cama", "Estante", "Cômoda", "Sofá", "Mesa", "Prateleira de parede", "Armário de cozinha", "Criado-mudo", "Guarda-roupa"],
                decor: ["Planta", "Poltrona", "TV", "Cadeira", "Cadeira", "Caixas"] },
  mercado:    { name: "Mercado", enter: 0.9, roof: "flat", floor: "tile", zchance: 0.6, n: [4, 7], colors: ["#7d8576", "#848a7c"],
                sign: "MERCADO", signColor: "#e0b040", furn: ["Prateleira", "Prateleira", "Prateleira", "Freezer", "Caixa registradora", "Estoque", "Prateleira de parede"],
                decor: ["Caixas", "Caixas", "Carrinho", "Planta"] },
  farmacia:   { name: "Farmácia", enter: 0.9, roof: "flat", floor: "tile", zchance: 0.5, n: [3, 6], colors: ["#6f8a82"],
                sign: "FARMÁCIA", signColor: "#5fd08a", cross: "#5fd08a", furn: ["Prateleira de remédios", "Prateleira de remédios", "Balcão", "Armário médico", "Armário de suprimentos"],
                decor: ["Planta", "Cadeira", "Caixas"] },
  escritorio: { name: "Escritório", enter: 0.8, roof: "flat", floor: "carpet", zchance: 0.45, n: [3, 6], colors: ["#5f6670", "#686c74"],
                furn: ["Mesa", "Mesa", "Arquivo", "Estante", "Arquivo", "Prateleira de parede"],
                decor: ["Cadeira", "Cadeira", "Planta", "Caixas", "Bebedouro"] },
  armaria:    { name: "Armaria", enter: 0.95, roof: "flat", floor: "concrete", zchance: 0.65, n: [3, 6], colors: ["#5a5045"],
                sign: "ARMAS", signColor: "#e06a3a", furn: ["Vitrine", "Caixa de munição", "Caixa de munição", "Balcão", "Armário de armas", "Prateleira de ferramentas"],
                decor: ["Caixas", "Caixas", "Cadeira"] },
  posto:      { name: "Posto de gasolina", enter: 0.9, roof: "flat", floor: "tile", zchance: 0.5, n: [3, 5], colors: ["#7a6f5c"],
                sign: "POSTO", signColor: "#e0d040", furn: ["Prateleira", "Freezer", "Caixa registradora", "Bancada", "Estoque", "Prateleira de ferramentas"],
                decor: ["Caixas", "Carrinho", "Planta"] },
  delegacia:  { name: "Delegacia", enter: 0.95, roof: "flat", floor: "tile", zchance: 0.75, n: [4, 7], colors: ["#4b5872"],
                sign: "POLÍCIA", signColor: "#6aa8ff", furn: ["Armário de armas", "Armário de armas", "Arquivo", "Mesa", "Caixa de munição", "Prateleira de ferramentas"],
                decor: ["Cadeira", "Cadeira", "Bebedouro", "Caixas"] },
  // ---- pontos especiais (1 por região, ver LANDMARKS): grandes, com vários andares e o melhor saque ----
  hospital:   { name: "Hospital", enter: 1, roof: "flat", floor: "tile", zchance: 1, colors: ["#b3b6ae"], landmark: true, floors: [4, 4], scale: [1.9, 1.7],
                sign: "HOSPITAL", signColor: "#e04a4a", cross: "#e04a4a" },
  prisao:     { name: "Prisão", enter: 1, roof: "flat", floor: "concrete", zchance: 1, colors: ["#5a5a55"], landmark: true, floors: [4, 4], scale: [2, 1.8],
                sign: "PRISÃO", signColor: "#e0a040" },
  bunker:     { name: "Bunker", enter: 1, roof: "flat", floor: "concrete", zchance: 1, colors: ["#4a4f45"], landmark: true, floors: [4, 4], scale: [1.7, 1.6], under: true,
                sign: "BUNKER", signColor: "#9ad06a" },
  guarita:    { name: "Guarita", enter: 0, roof: "flat", floor: "concrete", zchance: 0, n: [0, 0], colors: ["#6a6a62"], furn: [] },
  seguro:     { name: "Posto seguro", enter: 1, roof: "flat", floor: "concrete", zchance: 0, n: [0, 0], colors: ["#3d5a46"], furn: [] }
};

// Móveis (tamanho e cor). O nome também é a chave da tabela de saque.
const FURN = {
  "Armário": { w: 70, h: 40, color: "#6b4a2b" },        "Geladeira": { w: 46, h: 50, color: "#c9d1d3" },
  "Cama": { w: 90, h: 60, color: "#4b5f86" },           "Estante": { w: 80, h: 36, color: "#7a5a35" },
  "Cômoda": { w: 64, h: 40, color: "#8a6a45" },         "Sofá": { w: 100, h: 44, color: "#6a4a4a" },
  "Prateleira": { w: 130, h: 30, color: "#8b8f94" },    "Freezer": { w: 90, h: 46, color: "#d6e2e6" },
  "Caixa registradora": { w: 60, h: 40, color: "#3b3f44" }, "Prateleira de remédios": { w: 120, h: 30, color: "#e0e4e2" },
  "Balcão": { w: 140, h: 36, color: "#7a5a35" },        "Armário de armas": { w: 80, h: 40, color: "#3e4a3a" },
  "Arquivo": { w: 46, h: 40, color: "#707a80" },        "Mesa": { w: 90, h: 50, color: "#6b4a2b" },
  "Vitrine": { w: 110, h: 40, color: "#9fb3bb" },       "Caixa de munição": { w: 50, h: 34, color: "#4e5a2e" },
  "Maca": { w: 50, h: 90, color: "#c8d0d0" },           "Armário médico": { w: 70, h: 40, color: "#e8ecec" },
  "Bancada": { w: 120, h: 40, color: "#5e4a36" },
  // novos móveis com saque (saque fraco: equilibra a quantidade maior de lugares)
  "Prateleira de parede": { w: 110, h: 22, color: "#7a5a35" }, "Armário de cozinha": { w: 90, h: 34, color: "#8a6a45" },
  "Criado-mudo": { w: 36, h: 30, color: "#6b4a2b" },    "Guarda-roupa": { w: 84, h: 38, color: "#5e4028" },
  "Estoque": { w: 100, h: 40, color: "#8b8f94" },       "Prateleira de ferramentas": { w: 110, h: 28, color: "#6a6f74" },
  "Armário de suprimentos": { w: 80, h: 36, color: "#cfd6d6" },
  // cômodos das casas: banheiro e cozinha
  "Armário do banheiro": { w: 56, h: 26, color: "#d8dcd8" },
  "Vaso sanitário": { w: 26, h: 34, color: "#eef2f2" },   "Pia": { w: 42, h: 26, color: "#e2e8ea" },
  "Banheira": { w: 112, h: 50, color: "#eef2f2" }, "Chuveiro": { w: 54, h: 54, color: "#dfe6e8" },        "Fogão": { w: 50, h: 44, color: "#c9ccce" },
  // decoração: só enfeita e bloqueia passagem, não dá saque
  "Planta": { w: 26, h: 26, color: "#4f7a3a" },          "Poltrona": { w: 44, h: 40, color: "#6a4a4a" },
  "TV": { w: 60, h: 18, color: "#24272b" },             "Cadeira": { w: 26, h: 26, color: "#5a4a3a" },
  "Caixas": { w: 40, h: 34, color: "#9a7a4a" },         "Carrinho": { w: 46, h: 30, color: "#9aa0a6" },
  "Bebedouro": { w: 26, h: 26, color: "#cfe0ea" },
  // pontos especiais
  "Cela": { w: 110, h: 70, color: "#6a6a66" },          "Armário de evidências": { w: 80, h: 40, color: "#4a5060" },
  "Caixa militar": { w: 70, h: 40, color: "#4e5a2e" },   "Estoque de suprimentos": { w: 110, h: 40, color: "#6a6f5a" },
  "Cama de cela": { w: 46, h: 88, color: "#786b57" },
  "Beliche": { w: 50, h: 90, color: "#4a5a3a" }
};

// ---------- O que cada lugar pode conter ----------
// dinheiro achado: sempre entre CASH_MIN e CASH_MAX (antes da região, do implante Ganância e do VIP)
const CASH_MIN = 150, CASH_MAX = 540;
// [chance, mínimo, máximo]; ammo = caixas de munição; weapon = chance de achar uma arma que você ainda não tem
// Pesos do saque comum, calibrados pela média das tabelas anteriores por objeto.
// A região continua definindo a qualidade, os tipos elegíveis e o valor do dinheiro.
const REGULAR_LOOT = {
  cash: [0.28, CASH_MIN, CASH_MAX],
  food: [0.106, 1, 2],
  water: [0.108, 1, 2],
  med: [0.092, 1, 2],
  ammo: [0.199, 1, 2],
  anti: [0.09, 1, 1],
  mat: 0.125,
  // A chance separada de equipamento vale agora para todos os pontos comuns.
  weapon: 0.038
};

const TABLES = {
  airdrop:     { cash: [1, CASH_MIN, CASH_MAX], food: [0.7, 1, 3], water: [0.7, 1, 3], med: [0.8, 1, 2], anti: [0.4, 1, 2], ammo: [1, 2, 4], weapon: 0.9 },
  boss:        { cash: [1, CASH_MIN, CASH_MAX], food: [0.6, 1, 2], water: [0.6, 1, 2], med: [0.8, 1, 2], ammo: [1, 2, 3], weapon: 0.35 },
};
// quais pontos especiais existem em cada região (índice em REGIONS) — 1 de cada
const LANDMARKS = { 0: ["hospital"], 3: ["bunker"], 4: ["hospital", "bunker"], 5: ["prisao", "bunker"], 6: ["prisao", "bunker", "hospital"], 7: ["bunker"], 8: ["hospital"] };
// chance de o lugar não ter NADA (o resto continua igual quando tem algo)
const EMPTY_CHANCE = { trash: 0.45, dumpster: 0.35, body: 0.25, corpse: 0.3, car: 0.3, crate: 0.25, chest: 0.1, airdrop: 0, boss: 0, furniture: 0.35 };
const IMPLANT_CHANCE = { airdrop: 0.25, corpse: 0.02, boss: 1, chest: 0.06, trash: 0.01, dumpster: 0.015, crate: 0.03, car: 0.05,
  "Armário": 0.02, "Cama": 0.02, "Estante": 0.03, "Cômoda": 0.02, "Mesa": 0.02, "Arquivo": 0.03, "Armário médico": 0.04,
  "Armário de armas": 0.04, "Vitrine": 0.04, "Bancada": 0.03,
  "Cela": 0.02, "Armário de evidências": 0.04, "Caixa militar": 0.05, "Beliche": 0.03, "Estoque de suprimentos": 0.01 };

// ---------- Implantes ----------
// Novo catálogo: 29 implantes; o sistema antigo de slots, saque e clínica é preservado.
// fx = efeitos fixos (%). alloc = pontos que o jogador distribui (arrastando o implante para o boneco).
// flag = efeito único (não é copiado pelo Mímico). mimic = copia o implante do slot à esquerda.
// Os seis últimos números ficam visíveis, porém bloqueados: nível máximo 200.
const IMPLANT_SLOT_LEVELS = Object.freeze([5,20,30,40,50,60,70,80,90,100,125,150,175,200,225,250,275,300,350,415]);
const IMPL_SLOTS = 14, BAG_MAX = 8, IMPLANT_PRESET_MAX = 12;
function implantUnlockedSlots(level) {
  const lv = Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(level) || 1)));
  return IMPLANT_SLOT_LEVELS.slice(0, IMPL_SLOTS).filter(required => lv >= required).length;
}
const IMPLANT_RARITY = 0.1;      // (antigo) não é mais usado: implante no saque segue a raridade Lendária (lootImplantDrop)
const BOSS_IMPLANT = 0.15;       // chefes que davam implante garantido: agora só às vezes
const STAT_KEYS = ["exp", "hunter", "scavenger", "crit", "reload", "endurance", "metabolism", "vigor", "regen", "silence", "firepower", "thick", "greed", "agility", "saver", "implantLoot",
  "rage", "killHeal", "lootSense", "luck", "accImp", "stealthImp", "craftDisc", "critDmg", "leech", "adren",
  "armorFind", "ammoLoot", "searchSpeed", "miscFind", "miscBlueprintFind", "blueprintFind", "cashFind", "lootSpots", "atkSpeed", "deathDefy", "bossRare", "mcChance", "pvpPoints"];
// Evento global: ativo para TODOS os jogadores, sem depender de VIP ou inventário.
// Alterar ativo para false encerra o evento sem mudar saves ou implantes.
// Os nomes das propriedades são os atributos oficiais do jogo (FX_LABEL).
const EVENTO_NATAL = Object.freeze({
  ativo: true,
  nome: "EVENTO DE NATAL",
  bonus: Object.freeze({ exp: 100, hunter: 100, armorFind: 100, greed: 100, lootSpots: 30, thick: 10 })
});

const FX_LABEL = {
  exp: "experiência", firepower: "dano causado", agility: "velocidade", thick: "redução do dano recebido",
  hunter: "chance de achar armas", armorFind: "chance de achar coletes", ammoLoot: "munição achada", greed: "dinheiro achado",
  searchSpeed: "velocidade de busca", miscFind: "chance de achar materiais", miscBlueprintFind: "chance de achar materiais e blueprints", luck: "chance de itens raros",
  blueprintFind: "chance de achar blueprints", cashFind: "chance de achar dinheiro",
  lootSpots: "lugares com saque", scavenger: "chance de achar suprimentos", deathDefy: "chance de sobreviver a um golpe fatal",
  bossRare: "chance de itens raros nos chefes", implantLoot: "chance de achar implantes",
  mcChance: "chance de arma com melhorias", atkSpeed: "velocidade de ataque", pvpPoints: "pontos PvP"
};
const IMP = {
  "implante_01": {"name":"Urso de Ferro","price":2500,"vipPrice":2000,"scrap":375000,"kind":0,"fx":{"thick":10},"flag":"jugger","text":"Força Imparável: imune a atordoamento, agarrões e lentidão; massa +500%; derruba infectados comuns ao correr; redução total limitada a 80%."},
  "implante_02": {"name":"Macaco Cibernético","price":20000,"scrap":29000,"kind":2,"mimic":true,"copyDouble":true,"fx":{"blueprintFind":15,"implantLoot":15},"text":"Copia em dobro os efeitos do implante à esquerda, inclusive Mímico. +15% de chance de achar blueprints e implantes. +35% de dano recebido de zumbis e chefes após a armadura."},
  "implante_03": {"name":"Lobo Fantasma","price":1600,"vipPrice":1300,"scrap":240000,"kind":0,"fx":{"firepower":5,"agility":7}},
  "implante_04": {"name":"Aracnídeo Mortal","price":3000,"scrap":37500,"kind":0,"fx":{"implantLoot":200},"flag":"hook","text":"Acesso remoto à configuração dos implantes seguindo regras de instalação e remoção."},
  "implante_05": {"name":"Águia Sombria","price":3350,"vipPrice":2700,"scrap":502500,"kind":0,"fx":{"firepower":8,"hunter":25,"searchSpeed":15}},
  "implante_06": {"name":"Cobra Venenosa","price":2250,"vipPrice":1800,"scrap":337500,"kind":0,"fx":{"firepower":5,"agility":5,"atkSpeed":5}},
  "implante_07": {"name":"Colmeia Mecânica","price":3900,"vipPrice":3100,"scrap":585000,"kind":2,"fx":{},"alloc":{"points":20,"opts":[{"key":"hunter","per":5},{"key":"armorFind","per":5},{"key":"ammoLoot","per":5},{"key":"greed","per":5},{"key":"searchSpeed","per":2},{"key":"miscFind","per":2}]}},
  "implante_08": {"name":"Cérebro Supremo","price":1250,"vipPrice":1000,"scrap":187500,"kind":0,"fx":{"exp":14}},
  "implante_09": {"name":"Olho do Predador","price":4200,"vipPrice":3350,"scrap":630000,"kind":0,"fx":{"firepower":5,"ammoLoot":30,"greed":30,"armorFind":20,"searchSpeed":15}},
  "implante_10": {"name":"Coluna de Titânio","price":2300,"vipPrice":1850,"scrap":345000,"kind":0,"fx":{"exp":5,"firepower":7,"agility":4}},
  "implante_11": {"name":"Coração de Ferro","price":2550,"vipPrice":2050,"scrap":382500,"kind":0,"fx":{"exp":5,"pvpPoints":5,"agility":5,"deathDefy":25},"flag":"lastStand","text":"Última Resistência: ao atingir vida crítica, ignora penalidades de atributos do implante. Bônus PvP reservado para o sistema PvP."},
  "implante_12": {"name":"Garras do Carniceiro","price":2700,"scrap":382500,"kind":2,"fx":{"bossRare":50,"searchSpeed":10},"alloc":{"points":10,"opts":[{"key":"firepower","per":1},{"key":"agility","per":1}]}},
  "implante_13": {"name":"DNA Mutante","price":3400,"vipPrice":2700,"scrap":510000,"kind":2,"fx":{},"alloc":{"points":20,"opts":[{"key":"exp","per":1},{"key":"firepower","per":1},{"key":"agility","per":1},{"key":"thick","per":1}]}},
  "implante_14": {"name":"Radar Fantasma","price":2350,"vipPrice":1900,"scrap":352500,"kind":0,"fx":{"luck":25,"lootSpots":7,"searchSpeed":7,"scavenger":7}},
  "implante_15": {"name":"Processador de Guerra","price":2000,"scrap":97500,"kind":0,"fx":{"mcChance":100},"flag":"mc","text":"Obra-Prima: chance-base de armas melhoradas ×2; +2 melhorias nas armas e +6 em coletes Mastercraft, incluindo chefes."},
  "implante_16": {"name":"Costelas de Aço","price":1450,"vipPrice":1150,"scrap":217500,"kind":0,"fx":{"exp":11,"firepower":1,"thick":1,"agility":1}},
  "implante_17": {"name":"Fungo Parasita","price":1600,"vipPrice":1300,"scrap":240000,"kind":1,"fx":{"thick":-5,"atkSpeed":15}},
  "implante_18": {"name":"Núcleo Tóxico","price":1750,"vipPrice":1400,"scrap":262500,"kind":0,"fx":{"firepower":11}},
  "implante_19": {"name":"Bobina de Tesla","price":5700,"vipPrice":4550,"scrap":855000,"kind":1,"fx":{"firepower":30,"agility":-20}},
  "implante_20": {"name":"Garras Infernais","price":2300,"vipPrice":1850,"scrap":345000,"kind":0,"fx":{"pvpPoints":20,"firepower":10},"text":"Bônus PvP reservado para o sistema PvP."},
  "implante_21": {"name":"Abóbora Maldita","price":1950,"vipPrice":1550,"scrap":292500,"kind":0,"fx":{"exp":9,"firepower":6},"event":true},
  "implante_22": {"name":"Caveira Vampírica","price":2200,"vipPrice":1750,"scrap":330000,"kind":0,"fx":{"exp":5,"thick":5,"agility":6},"event":true},
  "implante_23": {"name":"Máscara da Folia","price":3500,"vipPrice":2800,"scrap":525000,"kind":0,"fx":{"exp":4,"firepower":4,"agility":4,"ammoLoot":12,"greed":12,"armorFind":12,"hunter":12},"event":true},
  "implante_24": {"name":"Tambor do Caos","price":1150,"vipPrice":900,"scrap":172500,"kind":0,"fx":{"agility":11},"event":true},
  "implante_25": {"name":"Sinos do Apocalipse","price":6250,"vipPrice":5000,"scrap":937500,"kind":1,"fx":{"firepower":-20,"ammoLoot":100,"greed":100,"armorFind":100,"hunter":100},"event":true},
  "implante_26": {"name":"Bengala Congelante","price":3550,"vipPrice":2850,"scrap":532500,"kind":1,"fx":{"exp":-20,"agility":30},"event":true},
  "implante_27": {"name":"Ovo Radioativo","price":1250,"vipPrice":1000,"scrap":187500,"kind":1,"fx":{"exp":30,"thick":-25},"event":true},
  "implante_28": {"name":"Coelho Mutante","price":4100,"vipPrice":3300,"scrap":615000,"kind":0,"fx":{"ammoLoot":27,"greed":33,"armorFind":27,"hunter":33},"event":true},
  "implante_29": {"name":"Trindade Suprema","price":2100,"vipPrice":1700,"scrap":315000,"kind":0,"fx":{"exp":4,"firepower":6,"agility":5},"event":true},
  // ---------- Implantes por tier (24) · arte em img/implantes_t/ ----------
  // Tiers 1 e 2 caem no saque com raridade Lendária. Tier 2 também na Loja de Créditos.
  // X: Oficina com 3 do tier 2 correspondente · Err X: Oficina com 2 do X (mais forte, com penalidade)
  // Valor por tier (≈ 20 créditos por R$ 1): tier 1 = 100 cr (R$ 5) · tier 2 = 140 cr (R$ 7, à venda na Loja) · X e Err X = 200 cr (R$ 10)
  // Implantes antigos: preço pela força dos bônus (créditos ≈ 24 × pontos^1,5; VIP paga 80%)
  // scrap = 30% do valor em dinheiro ($500 por crédito), o mesmo que o Ferro Velho paga
  t1_experience: { name: "Memória de Campo", tier: 1, drop: true, price: 0, scrap: 15000, kind: 0, art: "img/implantes_t/t1_experience.webp?v=20261125-t1", fx: { exp: 2 } },
  t1_rage: { name: "Surto Adrenal", tier: 1, drop: true, price: 0, scrap: 15000, kind: 0, art: "img/implantes_t/t1_rage.webp?v=20261125-t1", fx: { firepower: 2 } },
  t1_agility: { name: "Passo Cinético", tier: 1, drop: true, price: 0, scrap: 15000, kind: 0, art: "img/implantes_t/t1_agility.webp?v=20261125-t1", fx: { agility: 1.5 } },
  t1_survival: { name: "Barreira Vital", tier: 1, drop: true, price: 0, scrap: 15000, kind: 0, art: "img/implantes_t/t1_survival.webp?v=20261125-t1", fx: { thick: 2 } },
  t1_hunter: { name: "Radar Balístico", tier: 1, drop: true, price: 0, scrap: 15000, kind: 0, art: "img/implantes_t/t1_hunter.webp?v=20261125-t1", fx: { hunter: 5, searchSpeed: 2 } },
  t1_scavenger: { name: "Sensor de Blindagem", tier: 1, drop: true, price: 0, scrap: 15000, kind: 0, art: "img/implantes_t/t1_scavenger.webp?v=20261125-t1", fx: { armorFind: 5, searchSpeed: 2 } },
  t1_ingenuity: { name: "Rastreador de Munição", tier: 1, drop: true, price: 0, scrap: 15000, kind: 0, art: "img/implantes_t/t1_ingenuity.webp?v=20261125-t1", fx: { ammoLoot: 10 } },
  t1_wealth: { name: "Detector de Valores", tier: 1, drop: true, price: 0, scrap: 15000, kind: 0, art: "img/implantes_t/t1_wealth.webp?v=20261125-t1", fx: { greed: 25 } },
  t1_notoriety: { name: "Registro de Combate", tier: 1, drop: true, price: 0, scrap: 15000, kind: 0, art: "img/implantes_t/t1_notoriety.webp?v=20261125-t1", fx: { pvpPoints: 2 } },
  t2_perception: { name: "Sinapse Tática", tier: 2, drop: true, price: 140, vipPrice: 110, scrap: 21000, kind: 0, art: "img/implantes_t/t2_perception.webp?v=20261125-t1", fx: { exp: 3 } },
  t2_violence: { name: "Pulso de Impacto", tier: 2, drop: true, price: 140, vipPrice: 110, scrap: 21000, kind: 0, art: "img/implantes_t/t2_violence.webp?v=20261125-t1", fx: { firepower: 3 } },
  t2_hyper: { name: "Hyper", tier: 2, drop: true, price: 140, vipPrice: 110, scrap: 21000, kind: 0, art: "img/implantes_t/t2_hyper.webp?v=20261125-t1", fx: { agility: 2.5 } },
  t2_ironskin: { name: "Derme Reforçada", tier: 2, drop: true, price: 140, vipPrice: 110, scrap: 21000, kind: 0, art: "img/implantes_t/t2_ironskin.webp?v=20261125-t1", fx: { thick: 3 } },
  t2_salvage: { name: "Radar de Suprimentos", tier: 2, drop: true, price: 140, vipPrice: 110, scrap: 21000, kind: 0, art: "img/implantes_t/t2_salvage.webp?v=20261125-t1", fx: { ammoLoot: 5, greed: 5, hunter: 5, armorFind: 5 } },
  x_perception: { name: "Sinapse Tática Mk II", tier: 3, craftOnly: true, price: 0, scrap: 30000, kind: 2, art: "img/implantes_t/x_perception.webp?v=20261125-t1", fx: { exp: 5 } },
  x_violence: { name: "Pulso de Impacto Mk II", tier: 3, craftOnly: true, price: 0, scrap: 30000, kind: 2, art: "img/implantes_t/x_violence.webp?v=20261125-t1", fx: { firepower: 5 } },
  x_hyper: { name: "X-Hyper", tier: 3, craftOnly: true, price: 0, scrap: 30000, kind: 2, art: "img/implantes_t/x_hyper.webp?v=20261125-t1", fx: { agility: 4 } },
  x_ironskin: { name: "X-Ironskin", tier: 3, craftOnly: true, price: 0, scrap: 30000, kind: 2, art: "img/implantes_t/x_ironskin.webp?v=20261125-t1", fx: { thick: 5 } },
  x_salvage: { name: "X-Salvage", tier: 3, craftOnly: true, price: 0, scrap: 30000, kind: 2, art: "img/implantes_t/x_salvage.webp?v=20261125-t1", fx: { ammoLoot: 10, greed: 10, hunter: 10, armorFind: 10 } },
  errx_perception: { name: "Err X-Perception", tier: 3, craftOnly: true, err: true, price: 0, scrap: 30000, kind: 1, art: "img/implantes_t/errx_perception.webp?v=20261125-t1", fx: { exp: 8, thick: -4 } },
  errx_violence: { name: "Err X-Violence", tier: 3, craftOnly: true, err: true, price: 0, scrap: 30000, kind: 1, art: "img/implantes_t/errx_violence.webp?v=20261125-t1", fx: { firepower: 8, thick: -4 } },
  errx_hyper: { name: "Err X-Hyper", tier: 3, craftOnly: true, err: true, price: 0, scrap: 30000, kind: 1, art: "img/implantes_t/errx_hyper.webp?v=20261125-t1", fx: { agility: 6, searchSpeed: -5 } },
  errx_ironskin: { name: "Err X-Ironskin", tier: 3, craftOnly: true, err: true, price: 0, scrap: 30000, kind: 1, art: "img/implantes_t/errx_ironskin.webp?v=20261125-t1", fx: { thick: 8, agility: -4 } },
  errx_salvage: { name: "Err X-Salvage", tier: 3, craftOnly: true, err: true, price: 0, scrap: 30000, kind: 1, art: "img/implantes_t/errx_salvage.webp?v=20261125-t1", fx: { ammoLoot: 20, greed: 20, hunter: 20, armorFind: 20, thick: -15 } },
  // Evento de Natal: feito na Oficina com 10 Gorros de Natal + $2.000.000 (não cai, não vende na clínica nem na Loja de Créditos)
  implante_natal: {
    name: "Implante Natalino", price: 0, scrap: 100, kind: 0, event: true, craftOnly: true, noTrade: true, art: "img/implante_natal.webp?v=20261123-natal1",
    fx: { agility: 10, lootSpots: 10, thick: 5 },
  },
  // A mesma família só pode ocupar um slot: Inicial e Avançado não se acumulam.
  // cashFind muda a chance do dinheiro; blueprintFind afeta somente blueprints.
  ovo_pesadelo_inicial: {
    name: "Ovo do Pesadelo — Inicial", price: 0, scrap: 0, kind: 2,
    family: "ovo_pesadelo", rarity: { name: "Especial", color: "#ff4141" }, event: true, craftOnly: true,
    eventTier: "inicial", art: "img/mats/pumpkin_head.png",
    fx: { agility: -12.5, firepower: -10, hunter: 35, armorFind: 35, blueprintFind: 7.5, cashFind: 50 },
    text: "Fusão de Halloween e Páscoa. Materiais das regiões Azul, Verde, Amarela e Laranja. Equipe apenas um Ovo do Pesadelo por vez.",
  },
  ovo_pesadelo_avancado: {
    name: "Ovo do Pesadelo — Avançado", price: 0, scrap: 0, kind: 2,
    family: "ovo_pesadelo", rarity: { name: "Especial", color: "#ff4141" }, event: true, craftOnly: true,
    eventTier: "avancado", art: "img/mats/pumpkin_head.png",
    fx: { agility: -25, firepower: -20, hunter: 70, armorFind: 70, blueprintFind: 15, cashFind: 100 },
    text: "Fusão de Halloween e Páscoa. Materiais da região Vermelha em diante. Equipe apenas um Ovo do Pesadelo por vez.",
  },
  // Mimic: só vem no Kit Mimic da Loja de Créditos (não cai nem aparece na clínica).
  implante_mimic: {
    name: "Mimic", price: 7500,
    scrap: 0, kind: 2, mimic: true, kitOnly: true, noTrade: true,
    text: "Copia os atributos do implante à esquerda. Penalidades copiadas valem em dobro. Equipamento único e intransferível.",
  },
  eye_of_god: {
    name: "Eye of God", price: 7500, kind: 1, noClinicSale: true, art: "img/eye_of_god.png",
    fx: { ammoLoot: 25, greed: 75, hunter: 25, armorFind: 25, miscBlueprintFind: 10, firepower: -5 },
  },
  eye_of_zeus: {
    name: "Eye of Zeus", price: 2500, kind: 1, noClinicSale: true, art: "img/eye_of_zeus.png",
    fx: { ammoLoot: 10, greed: 5, hunter: 13, armorFind: 13, miscBlueprintFind: 4, firepower: -2 },
    text: "Também pode ser fabricado na Oficina.",
  },
  nucleo_de_sobrecarga: {"name":"Núcleo de Sobrecarga","price":3500,"kind":1,"noClinicSale":true,"art":"img/implantes_t/nucleo_de_sobrecarga.png","fx":{"firepower":100,"exp":-35,"thick":-20}},
};
const IMP_IDS = Object.keys(IMP);
const IMP_COLOR = ["#d4af37", "#e07b5a", "#c58bff"];     // comum · com penalidade · especial

// ---------- Personagem: nível (1 a 250) e atributos ----------
const MAX_LEVEL = 250, ATTR_MAX = 100, PLAYER_HP_CAP = 200;
// Limites de distribuição: stats gerais até 100, Força até 100,
// e as seis proficiências de armas até 135 cada, em reserva separada da Força.
const WEAPON_SKILL_IDS = ["melee", "pistols", "rifles", "shotguns", "machinegun", "explosives"];
const FM_MIMIC_ID = "implante_mimic", FM_ADVANCED_CASE_ID = "caixa_implante_avancada";
function weaponSkillCap(id) {
  if (id === "str") return 100;
  return WEAPON_SKILL_IDS.includes(id) ? 135 : ATTR_MAX;
}
// Aos 200: 590 pontos para armas e 53 pontos extras de Stats.
const WEAPON_CURVE = 5, WEAPON_POINTS_REALLOCATED = 56, EXTRA_STAT_POINTS = 53;
let fmWeaponCurveMsg = false;   // a conta passou pela migração (aviso ao entrar)
function legacyWeaponPointsAtLevel(level) {
  const l = Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
  return Math.max(0, Math.min(l, 50) - 1) * 4 + Math.max(0, l - 50) * 3;
}
function proportionalPointsAtLevel(level, total) {
  const oldCap = 200;
  const l = Math.min(oldCap, Math.max(1, Math.floor(level)));
  return Math.floor((l - 1) * total / (oldCap - 1));
}
function bonusWeaponPointsAtLevel(level) {
  const levelsAfter200 = Math.max(0, Math.min(MAX_LEVEL, Math.floor(level)) - 200);
  return Math.floor(levelsAfter200 * 75 / (MAX_LEVEL - 200));
}
function weaponPointsAtLevel(level) {
  return legacyWeaponPointsAtLevel(Math.min(level, 200)) - proportionalPointsAtLevel(level, WEAPON_POINTS_REALLOCATED)
    + bonusWeaponPointsAtLevel(level);
}
function migrateExtraStatPoints(ch) {
  const pointsToRemove = proportionalPointsAtLevel(ch.level, WEAPON_POINTS_REALLOCATED);
  const available = Math.min(pointsToRemove, Math.max(0, ch.wpoints));
  ch.wpoints -= available;
  // Proficiências confirmadas ficam intactas. Próximos ganhos de arma compensam a diferença.
  ch.weaponPointDebt = pointsToRemove - available;
  ch.points += proportionalPointsAtLevel(ch.level, EXTRA_STAT_POINTS);
}
// personagem da curva antiga (8/7 por nível) com mais pontos de arma do que a curva nova dá:
// devolve os pontos de arma gastos e acerta o total pela curva nova (reset grátis só das armas)
function migrateWeaponCurve(ch, profId) {
  const PROF_WEAPON = { lutador: { melee: 20, str: 10 }, militar: { machinegun: 20 }, atirador: { rifles: 15 } };
  const start = (id) => (ATTRS.find((a) => a.id === id) || { start: 0 }).start;
  const bonus = PROF_WEAPON[profId] || {};
  const bonusSum = Object.values(bonus).reduce((a, b) => a + b, 0);
  const budget = legacyWeaponPointsAtLevel(ch.level) + bonusSum;
  const oldWeaponIds = ["str", ...WEAPON_SKILL_IDS];
  const spent = oldWeaponIds.reduce((a, id) => a + Math.max(0, (ch.attrs[id] || 0) - start(id)), 0);
  if (spent + (ch.wpoints || 0) <= budget) return false;
  oldWeaponIds.forEach((id) => { ch.attrs[id] = start(id); });
  ch.wpoints = budget;
  return true;
}
function migrateStrengthPool(ch, profId) {
  const base = Math.min(ch.attrs.str, 25 + (profId === "lutador" ? 10 : 0));
  const invested = Math.max(0, ch.attrs.str - base);
  const funded = Math.min(invested, Math.max(0, ch.points || 0));
  ch.wpoints += invested;
  ch.points -= funded;
  ch.attrs.str = base + funded;
  return invested > 0;
}
function weaponPointsForLevel(level) {
  return weaponPointsAtLevel(level) - weaponPointsAtLevel(level - 1);
}
// Stats mantêm os pontos regulares e recebem a parcela extra de cada nível.
function survivalPointsForLevel(level) {
  if (level > 200) return bonusWeaponPointsAtLevel(level) - bonusWeaponPointsAtLevel(level - 1);
  const regular = level <= 50 ? 3 : level <= 100 ? 2 : 1;
  return regular + proportionalPointsAtLevel(level, EXTRA_STAT_POINTS) - proportionalPointsAtLevel(level - 1, EXTRA_STAT_POINTS);
}
const ATTRS = [
  { id: "endurance", name: "Endurance (vida)", start: 25 },
  { id: "str",        name: "Força",                 start: 25 },
  { id: "armor",      name: "Armadura",              start: 0 },
  { id: "agi",        name: "Agilidade",             start: 25 },
  { id: "acc",        name: "Precisão de mira",      start: 25 },
  { id: "crit",       name: "Chance de crítico",     start: 25 },
  { id: "reload",     name: "Velocidade de recarga", start: 25 },
  { id: "silence",    name: "Silêncio ao andar",     start: 0 },
  { id: "stealth",    name: "Furtividade",           start: 0 },
  { id: "melee",      name: "Melee",                 start: 5 },
  { id: "pistols",    name: "Pistols",               start: 5 },
  { id: "rifles",     name: "Rifles",                start: 0 },
  { id: "shotguns",   name: "Shotguns",              start: 0 },
  { id: "machinegun", name: "Machinegun",            start: 0 },
  { id: "explosives", name: "Explosivos",            start: 5 }
];
const CATNAME = { melee: "Melee", pistols: "Pistols", rifles: "Rifles", shotguns: "Shotguns", machinegun: "Machinegun", explosives: "Explosivos" };
function defaultAttrs() { const a = {}; ATTRS.forEach((d) => { a[d.id] = d.start; }); return a; }

// ---------- Personagens (retratos em img/, cores do boneco visto de cima) ----------
const SKINS = [
  { spr: "p1", name: "Sobrevivente",   lvl: 1,  jacket: "#4a4a32", pants: "#3a3226", hair: "#2a1e14", skin: "#c9a07a" },
  { spr: "p4", name: "Batedora",       lvl: 1,  jacket: "#c9c4b4", pants: "#4a4a2e", hair: "#1e1610", skin: "#d8b08a", cap: "#e8e8e8" },
  { spr: "p5", name: "Bandana",        lvl: 5,  jacket: "#d8d4c8", pants: "#4a4a32", hair: "#2a1e14", skin: "#b8875e", band: "#8a7a52" },
  { spr: "p6", name: "Motoqueira",     lvl: 10, jacket: "#2a2420", pants: "#2e3a4a", hair: "#2a1e14", skin: "#d8b08a", cap: "#3a3d48" },
  { spr: "p3", name: "Sobretudo",      lvl: 15, jacket: "#3a2a22", pants: "#2a2a2a", hair: "#141414", skin: "#c9a07a", glasses: true },
  { spr: "p7", name: "Encapuzado",     lvl: 25, jacket: "#2a2826", pants: "#2a2826", hood: "#2a2826", skin: "#141414" },
  { spr: "p2", name: "Máscara de gás", lvl: 35, jacket: "#26282c", pants: "#26282c", mask: "#3a3d40", skin: "#3a3d40" },
  { spr: "p8", name: "Blindado",       lvl: 50, jacket: "#3a3632", pants: "#3a3632", helmet: "#4a4a4a", accent: "#b08a4a", skin: "#4a4a4a" },
  { spr: "p9", name: "Sentinela",      lvl: 80, jacket: "#2a2a2c", pants: "#2a2a2c", hood: "#1e1e20", accent: "#c8c8c8", skin: "#141414" }
];

// ---------- Capas: removidas do jogo ----------
// Fica só "Sem capa" para que saves antigos (save.cape) continuem válidos; ao carregar, viram 0.
const CAPES = [
  { name: "Sem capa", lvl: 1 }
];

// ---------- Créditos e VIP ----------
const CREDIT_PRICE = 1000, GM_COST = 1250;   // $1.000 do banco por crédito (o antitrapaça do servidor usa o mesmo valor)
