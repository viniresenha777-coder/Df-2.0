"use strict";
// =====================================================================
//  Interação: vasculhar, entrar e sair de prédios, postos e viagem rápida
// =====================================================================
const EXIT = { x: W / 2 - 60, y: H - 96, w: 120, h: 56, kind: "exit", name: "Porta" };
// tamanho do lugar atual (interiores grandes rolam a câmera)
function IW() { return game.inside ? game.inside.iw || W : WORLD_W; }
function IH() { return game.inside ? game.inside.ih || H : WORLD_H; }
const SAFE_KINDS = ["stash", "bank", "clinic", "board", "travel", "shopc", "craft"];

const FIELD_SHELTER_COST = 3, FIELD_SHELTER_SEAL_MS = 4000;
function fieldShelterActive() {
  return !!game.inside && game.fieldShelter === game.inside;
}
function nearFieldShelterDoor() {
  const h = game.inside;
  return h?.type === "casa" && !h.safe && (h.level | 0) === 0 &&
    rectDist(player.x, player.y, { x: IW() / 2 - 60, y: IH() - 96, w: 120, h: 56 }) < 32;
}
function fieldShelterClear(h) {
  if (game.escort || game.floorPursuers?.some(p => p.house === h)) return false;
  for (let i = 0; i < buildingFloors(h); i++) {
    const zombies = i === (h.level | 0) ? h.zombies : h.levels?.[i]?.zombies;
    if (!zombies || zombies.some(z => z.hp > 0 && !z.dead)) return false;
  }
  return true;
}
function hasFieldHammer() {
  return player.pack.some(item => item.kind === "mat" && item.id === FIELD_HAMMER_ID && item.qty > 0);
}
function fieldShelterKey() {
  if (!nearFieldShelterDoor()) return false;
  if (!fieldShelterClear(game.inside)) { toast("Vasculhe os andares e elimine os infectados antes de vedar a porta."); return true; }
  if (fieldShelterActive()) { game.menu = "fieldShelter"; mouse.down = false; return true; }
  if (!hasFieldHammer()) { toast("Leve um Martelo de Campo na mochila para vedar a entrada."); return true; }
  if (matCount("sucata") < FIELD_SHELTER_COST) { toast(`Vedação de campo exige ${FIELD_SHELTER_COST} sucatas de metal na mochila.`); return true; }
  game.fieldSeal = { house: game.inside, elapsed: 0 };
  game.search = null;
  game.openWait = null;
  return true;
}
function fieldShelterTick(dt) {
  const seal = game.fieldSeal;
  if (!seal) return;
  if (!keys.f || game.inside !== seal.house || !nearFieldShelterDoor() || !hasFieldHammer() || !fieldShelterClear(seal.house)) {
    game.fieldSeal = null;
    return;
  }
  seal.elapsed += dt;
  if (seal.elapsed < FIELD_SHELTER_SEAL_MS) return;
  game.fieldSeal = null;
  if (matCount("sucata") < FIELD_SHELTER_COST) return;
  takeMat("sucata", FIELD_SHELTER_COST);
  game.fieldShelter = seal.house;
  game.menu = "fieldShelter";
  mouse.down = false;
  fieldShelterCheckpoint("vedação de campo");
}
function fieldShelterCheckpoint(reason, message) {
  if (game.updateSaving) return;
  game.updateSaving = true;
  return checkpoint(reason).then(ok => {
    if (ok && message) toast(message);
  }).finally(() => { game.updateSaving = false; });
}

function spots() {
  if (game.inside) {
    const h = game.inside;
    if (!game.search && !game.found) refreshInteriorLoot(h, h.level | 0);
    const drops = (game.groundDrops || []).filter(d => d.expiresAt > performance.now() && d.inside === h);

    EXIT.x = IW() / 2 - 60; EXIT.y = IH() - 96;
    return [...drops, ...h.interior.filter((f) => !f.opened && f.searchable !== false && f.kind !== "decor" && f.kind !== "shopc"), ...h.corpses.filter((c) => !c.opened), ...((h.level | 0) === 0 ? [EXIT] : [])];
  }
  const near = world.loot.query(player.x - 60, player.y - 60, player.x + 60, player.y + 60).filter((o) => !o.opened && !(o.fall > 0));
  for (const c of world.corpses) if (!c.opened && Math.abs(c.x - player.x) < 90 && Math.abs(c.y - player.y) < 90) near.push(c);
  for (const d of game.groundDrops || []) {
    if (!d.inside && d.cx === world.cell.cx && d.cy === world.cell.cy &&
        d.expiresAt > performance.now() && Math.abs(d.x - player.x) < 60 &&
        Math.abs(d.y - player.y) < 60) near.push(d);
  }
  return near;
}
// Lugar ao alcance (até 32 do personagem). Com mais de um ao alcance (lixeira ao lado da porta, corpo em cima da
// caçamba), vale o que está sob o mouse ou mais perto dele; antes ganhava sempre o mais próximo do personagem,
// e o objeto ficava amarelo mas o E abria a porta (ou o vizinho).
function nearSpot() {
  const cand = [];
  for (const s of spots()) {
    if (s.table && !isRegularLoot(s.table) && !spotHasRealLoot(s)) continue;
    const d = rectDist(player.x, player.y, s);
    if (d < 32) cand.push([s, d]);
  }
  if (!cand.length) return null;
  if (cand.length > 1 && typeof viewMouseX === "function") {
    const mx = cam.x + viewMouseX(), my = cam.y + viewMouseY();
    let best = null, bd = 70;
    for (const [s] of cand) { const d = rectDist(mx, my, s); if (d < bd) { bd = d; best = s; } }
    if (best) return best;
  }
  cand.sort((a, b) => a[1] - b[1]);
  return cand[0][0];
}
function spotPrompt(s) {
  if (s.kind === "grounddrop") return "E: recolher item (" + Math.ceil(Math.max(0, s.expiresAt - performance.now()) / 1000) + "s)";
  if (s.kind === "door") return s.house.safe ? `E: entrar em ${s.name}` : s.house.type === "casa" ? "E: entrar na casa" : `E: entrar (${s.name.toLowerCase()})`;
  if (s.kind === "exit") return fieldShelterActive() ? "E: desmontar vedação e sair" : "E: sair";
  if (s.kind === "stairs") return `E: ${s.label}`;
  if (s.kind === "survivor") return "E: resgatar o sobrevivente";
  if (s.kind === "shopc") return ""; // Loja é decoração.
  if (SAFE_KINDS.includes(s.kind)) return `E: usar ${s.name.toLowerCase()}`;
  return `Segure E: vasculhar ${s.name.toLowerCase()}`;
}

function isRegularLoot(table) {
  return table !== "boss" && table !== "alce_natal" && table !== "natal";
}
function regularLootResult(item, bonusCredit) {
  const rarity = item?.type === "weapon" ? WDEF[item.inst.id].rar : null;
  const keep = rarity === 4 ? 0.65 : rarity === 3 ? 0.75 : item?.type === "vest" ? 0.80 : 1;
  const result = item && (keep === 1 || Math.random() < keep) ? [item] : [];
  if (bonusCredit) result.push({ type: "credit", amt: 1 });
  return result;
}
function lootAmt(e) { return e[1] + Math.floor(Math.random() * (e[2] - e[1] + 1)); }
// efeitos dos implantes no saque
function upChance() { return 0.25 * (1 + player.fx.mcChance / 100); }                 // arma já vir com melhorias
function upBonus() { return player.flags && player.flags.mc ? 2 : 0; }
function ammoMult() { return Math.max(0.2, 1 + player.fx.ammoLoot / 100); }
// Na Roxa e na Cinza a raridade é sorteada antes do modelo do colete.
const HIGH_REGION_VEST_POOL = {
  1: [2, 3], // Colete Reforçado e Armadura de Assalto
  2: [4, 5, 6], // Armaduras de Combate Pesada, Tática do Deserto e Combate Urbano
  3: [7, 8], // Armaduras de Segurança de Elite e Tática Avançada
  4: [9]     // Armadura de Assalto Pesada
};
const HIGH_REGION_VEST_RARITIES = [1, 2, 3, 4];
// Pontos percentuais da chance de colete anterior. Só o peso lendário foi
// limitado, para aproximadamente 0,30% por busca comum sem bônus.
const REGULAR_VEST_RARITY_WEIGHTS = {
  7: [0, 14.286, 34.694, 34.694, 16.132], // Roxa
  8: [0, 10, 30, 38, 13.217],            // Cinza
};
function lootVest(zone, weights = null) {
  const region = regionOf(zone);
  if (region >= HIGH_REGION_EQUIPMENT) {
    const rarity = rollRarity(zone, 0, null, 4, HIGH_REGION_VEST_RARITIES, weights);
    return { type: "vest", idx: pick(HIGH_REGION_VEST_POOL[rarity]), mcArmor: player.flags.mc ? 6 : 0 };
  }
  const ids = VESTS.map((v, i) => i).filter((i) => VESTS[i].price), max = Math.min(ids.length - 1, 1 + region);
  return { type: "vest", idx: ids[Math.floor(Math.random() * (max + 1))], mcArmor: player.flags.mc ? 6 : 0 };
}
function vestChance(t) { return (t.weapon || 0) * 0.3 * (1 + player.fx.armorFind / 100) * (vipActive() ? 1.6 : 1); }
function lootAmmo(boxes, zone) {
  const ammo = randomAmmoDrop(zone);
  return { type: "ammo", ammo, amt: Math.round(boxes * AMMO[ammo].box * (vipActive() ? 2 : 1) * ammoMult()) };
}
const GRAY_FOOD_SPR = ["beans", "tuna"];
const GRAY_MED_SPR = ["medkit", "bandage"];
function lootSupplySprite(type, zone) {
  const gray = regionOf(zone) === 8;
  if (type === "food") return pick(gray ? GRAY_FOOD_SPR : FOOD_SPR);
  if (type === "med") return pick(gray ? GRAY_MED_SPR : MED_SPR);
  return Math.random() < 0.5 ? "soda" : null;
}
function lootEntry(cat, t, table, zone, maxWeaponRarity = 4) {
  if (cat === "weapon") {
    const up = {};
    if (zone >= 4 && Math.random() < upChance()) for (let i = 0; i < 1 + Math.floor(zone / 5) + upBonus(); i++) { const s = pick(UP_STATS).id; up[s] = Math.min(UP_MAX, (up[s] || 0) + 1); }
    const minRegion = table === "alce_natal" ? NATAL_LEGENDARY_REGION : REGULAR_LEGENDARY_REGION;
    return { type: "weapon", inst: newInst(randomWeaponDrop(zone, vipActive() ? 1 : 0, minRegion, maxWeaponRarity), up) };
  }
  if (cat === "cash") return { type: "cash", amt: lootCash(lootAmt(t.cash), zone) };
  if (cat === "ammo") return lootAmmo(lootAmt(t.ammo), zone);
  if (cat === "mat") {
    const r = Math.random();
    const rareCoreChance = table === "comum" ? (regionOf(zone) >= 4 ? 0.002 : 0) : table === "chest" ? 0.06 : 0;
    const id = r < rareCoreChance ? "nucleo" : r < 0.5 ? "sucata" : r < 0.78 ? "pecas" : "eletronicos";
    return { type: "mat", id, amt: id === "nucleo" ? 1 : 1 + Math.floor(Math.random() * 2) };
  }
  if (cat === "implant") { const im = randomImplant(); return im ? { type: "implant", im } : { type: "cash", amt: lootCash(lootAmt([1, CASH_MIN, CASH_MAX]), zone) }; }
  if (cat === "food") return { type: "food", amt: lootAmt(t.food), q: rollFoodQ(zone), spr: lootSupplySprite(cat, zone) };
  if (cat === "anti") return { type: "anti", amt: lootAmt(t.anti), spr: "pills" };
  return { type: cat, amt: lootAmt(t[cat]), spr: lootSupplySprite(cat, zone) };
}
// Implantes têm um bônus próprio e exigem um resultado de raridade Lendária.
function lootImplantDrop(t, zone, k, boost) {
  if (!t.weapon || !dropImplantIds().length) return null;
  const chance = 0.6 * k * t.weapon * (1 + player.fx.implantLoot / 100) * (vipActive() ? 1.6 : 1) * (1 + diffOf(zone) * 0.3);
  if (Math.random() >= chance || rollRarity(zone, boost) < 4) return null;
  const im = randomImplant();
  return im ? { type: "implant", im } : null;
}
// Componentes dos implantes X/Err X: só da região Vermelha (4) para cima.
// Lugares com arma: 7,5% · airdrop: 25% · tabela cheia de chefe: 40% de um componente.
const IMP_PARTS = ["placa_circuito", "interface_implante", "bateria_implante", "sucata_rara"];
function miscLootMult() { return 1 + (player.fx.miscFind + (player.fx.miscBlueprintFind || 0)) / 100; }
function implantPartsDrop(table, t, zone) {
  if (regionOf(zone) < 4) return [];
  const out = [], f = miscLootMult();
  const pc = table === "boss" ? 0.4 : table === "airdrop" ? 0.25 : t.weapon ? 0.075 : 0;
  if (pc && Math.random() < pc * f) out.push({ type: "mat", id: pick(IMP_PARTS), amt: 1 });
  return out;
}
function blueprintDrop(table, zone) {
  if (regionOf(zone) < 4 || ["boss","airdrop","natal"].includes(table)) return [];
  const fixedIds = ["blueprint_vulcao_gemeo"];
  const roseId = "blueprint_rose_dupla";
  const fixedChance = fixedIds.reduce((sum, id) => sum + MATS[id].chance, 0);
  const roseChance = MATS[roseId].chance;
  const budget = 0.003808 - fixedChance;
  const multiplier = Math.max(0, 1 + ((player.fx.miscBlueprintFind || 0) + (player.fx.blueprintFind || 0)) / 100);
  const pool = Object.entries(MATS).filter(([id, item]) => !fixedIds.includes(id) && id !== roseId && item.blueprint && item.chance > 0);
  const poolChance = pool.reduce((sum, [, item]) => sum + item.chance, 0);
  const scaled = Math.min(multiplier, (1 - fixedChance) / budget);
  const total = fixedChance + budget * scaled;
  if (Math.random() >= total) return [];
  let roll = Math.random() * total;
  for (const id of fixedIds) {
    roll -= MATS[id].chance;
    if (roll < 0) return [{type:"mat",id,amt:1}];
  }
  roll -= roseChance * scaled;
  if (roll < 0) return [{type:"mat",id:roseId,amt:1}];
  for (const [id, item] of pool) {
    roll -= item.chance / poolChance * (budget - roseChance) * scaled;
    if (roll < 0) return [{type:"mat",id,amt:1}];
  }
  return [];
}
// Metade da chance base usa a tabela completa; a outra metade favorece armas comuns e incomuns.
const COMMON_EQUIPMENT_BASE = 0.0371;
const REGULAR_EQUIPMENT_CHANCE_MULTIPLIER = 0.65;
const EQUIPMENT_LOOT_BUILDINGS = new Set(["bunker", "hospital", "prisao"]);
const EQUIPMENT_LOOT_BUILDING_BONUS = 0.0028;
const WEAPON_LOOT_STREAK_START = 25;
const WEAPON_LOOT_STREAK_STEP = 0.0025;
const WEAPON_LOOT_STREAK_CAP = 32;
function rollLoot(table, zone, interior) {
  if (table === "natal") return natalBoxLoot(zone);
  if (table === "airdrop") {
    const candidates = rollLootFull(table, zone);
    return regularLootResult(candidates.length ? pick(candidates) : null, false);
  }
  const ec = EMPTY_CHANCE[table] != null ? EMPTY_CHANCE[table] : EMPTY_CHANCE.furniture;
  const emptyBase = ec * (game.inside && game.inside.landmark ? 0.45 : 1) * Math.max(0, 1 - player.fx.lootSpots / 100);
  const emptyChance = Math.max(0, 1 - (1 - emptyBase) * (1 + clanBonus("oficina", 10)));
  if (Math.random() < emptyChance) return [];
  return rollRegularLoot(zone, 1 - emptyChance, interior?.type);
}
function rollRegularLoot(zone, lootChance, buildingType) {
  if (REGIONS[regionOf(zone)].serralume && Math.random() < DRONE_BLUEPRINT_DROP_CHANCE) {
    return [{type:"mat", id:"blueprint_drone_combate", amt:1}];
  }
  const table = "comum", t = REGULAR_LOOT, sc = 1 + player.fx.scavenger / 100, vip = vipActive() ? 1.6 : 1, pool = [];
  for (const k of ["cash", "food", "water", "med", "ammo", "anti"]) if (t[k]) pool.push([k, t[k][0] * (k === "cash" ? 1 : sc) * vip]);
  pool.push(["mat", t.mat * sc * miscLootMult()]);
  // Implantes, componentes e blueprints continuam com os sorteios próprios.
  const imd = lootImplantDrop(t, zone, 2, vipActive() ? 1 : 0);
  const bonuses = [...implantPartsDrop(table, t, zone), ...blueprintDrop(table, zone)];
  if (bonuses.length) return [pick(bonuses)];
  if (imd) return [imd];
  const buildingBonus = EQUIPMENT_LOOT_BUILDINGS.has(buildingType) ? EQUIPMENT_LOOT_BUILDING_BONUS : 0;
  const weaponMultiplier = 0.8 * Math.max(0, 1 + player.fx.hunter / 100);
  const ordinaryWeaponWeight = COMMON_EQUIPMENT_BASE * weaponMultiplier;
  const extraWeaponWeight = buildingBonus * weaponMultiplier;
  const region = regionOf(zone);
  const vestRarityWeights = REGULAR_VEST_RARITY_WEIGHTS[region];
  const vestScale = vestRarityWeights ? vestRarityWeights.reduce((sum, weight) => sum + weight, 0) / 100 : 1;
  const vestWeight = 0.85 * (COMMON_EQUIPMENT_BASE + buildingBonus) * Math.max(0, 1 + player.fx.armorFind / 100) * vestScale;
  // Compensa os sorteios de implante que têm prioridade na Cinza para
  // aproximar a média final de equipamentos de 120% da média da Roxa.
  const regionEquipmentMultiplier = region === 8 ? 1.23 : 1;
  const equipmentRoll = Math.random() * lootChance / (vip * regionEquipmentMultiplier * REGULAR_EQUIPMENT_CHANCE_MULTIPLIER);
  if (equipmentRoll < vestWeight) return [lootVest(zone, vestRarityWeights)];
  const weaponRoll = equipmentRoll - vestWeight;
  if (weaponRoll < ordinaryWeaponWeight / 2) {
    // Rejeições de raridade continuam pesando na escolha da arma, sem transformar equipamento em ponto vazio.
    let weapon;
    for (let attempt = 0; attempt < 8; attempt++) {
      weapon = lootEntry("weapon", t, table, zone);
      const accepted = regularLootResult(weapon, false);
      if (accepted.length) return accepted;
    }
    return [weapon];
  }
  if (weaponRoll < ordinaryWeaponWeight + extraWeaponWeight) return [lootEntry("weapon", t, table, zone, 1)];
  if (pool.length) {
    let total = pool.reduce((sum, [, weight]) => sum + weight, 0);
    const water = player.thirst < 50 ? pool.find(([kind]) => kind === "water") : null;
    if (water && water[1] > 0) {
      const chance = Math.min(1, water[1] / total * 1.35);
      if (chance === 1) return [lootEntry("water", t, table, zone)];
      const others = total - water[1];
      water[1] = others * chance / (1 - chance);
      total = others + water[1];
    }
    const cash = pool.find(([kind]) => kind === "cash");
    const cashBonus = Number(player.fx.cashFind) || 0;
    if (cash && cash[1] > 0 && total > 0 && cashBonus !== 0) {
      // Multiplica a probabilidade, não apenas o peso. A quantidade continua
      // usando exclusivamente lootCash/greed, sem o bônus de encontrar dinheiro.
      const chance = Math.min(1, cash[1] / total * Math.max(0, 1 + cashBonus / 100));
      if (chance === 1) return [lootEntry("cash", t, table, zone)];
      const others = total - cash[1];
      cash[1] = others * chance / (1 - chance);
      total = others + cash[1];
    }
    let r = Math.random() * total;
    const entry = pool.find(([, weight]) => (r -= weight) <= 0) || pool.at(-1);
    return [lootEntry(entry[0], t, table, zone)];
  }
  return [];
}

// Saque individual dos quatro alces zumbis do evento.
// Exatamente um item por alce, com a raridade oficial da cor da região.
// O Papai Noel mantém seu próprio drop separado, mais valioso.
function natalAlceLoot(zone) {
  if (typeof fmNatalActive === "function" && !fmNatalActive()) return [];
  const tier = regionOf(zone);
  const weaponChance = tier < 3 ? 27 / 39 : tier < 6 ? 38 / 58 : 43 / 68;
  return [Math.random() < weaponChance ? lootEntry("weapon", TABLES.boss, "alce_natal", zone) : lootVest(zone)];
}

// ---------- Saque dos chefes ----------
function weaponBetween(minR, maxR) {
  const list = WLIST.filter((d) => d.rar >= minR && d.rar <= maxR && !d.craftOnly && !d.noLoot && !d.fists && d.id !== "pistola" && (d.rar !== 4 || ["espadaserra", "ak_ouro", "pistolalamina"].includes(d.id)));
  return pick(list).id;
}
function bossVest(a, b, zone) {
  if (regionOf(zone) >= HIGH_REGION_EQUIPMENT) return lootVest(zone);
  return { type: "vest", idx: a + Math.floor(Math.random() * (b - a + 1)), mcArmor: player.flags.mc ? 6 : 0 };
}
function upgrades(n) { const up = {}; for (let i = 0; i < n; i++) { const s = pick(UP_STATS).id; up[s] = Math.min(UP_MAX, (up[s] || 0) + 1); } return up; }
const SANTA_GORRO_CHANCE = 0.35;
const BUG_BOSS_MATERIAL_CHANCE = 0.25;
function bugBossLoot(id, zone) {
  if (!(typeof fmBugMissionsActive === "function" ? fmBugMissionsActive()
    : typeof fmBugActive === "function" && fmBugActive())) return [];
  // Uma única chance fixa por encontro elegível, independente de VIP/implantes.
  if (Math.random() < BUG_BOSS_MATERIAL_CHANCE)
    return [{ type: "mat", id: fmBugDropId(id, zone), amt: 1 }];
  return [Math.random() < .65 ? lootEntry("weapon", TABLES.boss, "boss", zone) : lootVest(zone)];
}
const SERRALUME_GOLD_WEAPONS = Object.freeze(["ak_ouro","katana_dragao","besta","pistolalamina","espadaserra"]);
const SERRALUME_EPIC_WEAPONS = Object.freeze(WLIST.filter(d=>weaponRarity(d)===RARITY[3]&&!d.noLoot&&!d.craftOnly&&!d.fists).map(d=>d.id));
function bossLoot(id, zone) {
  if (BOSSES[id]?.model) {
    const roll=Math.random(), heart=BOSSES[id].demonHeartChance;
    if(roll<heart)return [{type:"mat",id:"coracao_demonio",amt:1}];
    const pool=roll<(1+heart)/2&&SERRALUME_EPIC_WEAPONS.length?SERRALUME_EPIC_WEAPONS:SERRALUME_GOLD_WEAPONS;
    return [{type:"weapon",inst:newInst(pick(pool))}];
  }
  if (BOSSES[id]?.bug) return bugBossLoot(id, zone);
  if (BOSSES[id]?.natal && typeof fmNatalActive === "function" && !fmNatalActive()) return [];
  if (id === "santa_natal" && Math.random() < SANTA_GORRO_CHANCE)
    return [{ type: "mat", id: "gorro_natal", amt: 1 }];
  const heartChance = BOSSES[id]?.demonHeartChance;
  if (heartChance && Math.random() < heartChance)
    return [{ type: "mat", id: "coracao_demonio", amt: 1 }];
  const rb = Math.random() * 100 < player.fx.bossRare ? 1 : 0;      // Matador: raridade maior no saque dos chefes
  const Wp = (a, b, up) => ({ type: "weapon", inst: newInst(weaponBetween(Math.min(4, a + rb), Math.min(4, b + rb)), up || (upBonus() ? upgrades(upBonus()) : {})) });
  const special = () => ({ type: "weapon", inst: newInst(pick(["serra", "lancachamas"])) });
  let out;
  switch (id) {
    case "acougueiro": out = [Wp(2, 2), bossVest(1, 3, zone)]; break;
    case "matriarca":  out = [Wp(2, 4, upgrades(1 + upBonus())), bossVest(2, 4, zone)]; break;
    case "capataz":    out = [Wp(2, 3), bossVest(4, 6, zone)]; break;
    case "pestilento": out = [special(), Wp(2, 4, upgrades(1 + upBonus()))]; break;
    case "carrasco":   out = [Wp(3, 3, upgrades(3 + Math.floor(Math.random() * 4) + upBonus())), Wp(2, 3)]; break;
    case "necromante": out = [Wp(2, 4, upgrades(1 + upBonus())), Wp(2, 4, upgrades(1 + upBonus()))]; break;
    case "alfa":       out = [Wp(3, 4), bossVest(5, 6, zone)]; break;
    case "ceifador":   out = [Wp(4, 4), Wp(2, 4, upgrades(1 + upBonus()))]; break;
    case "santa_natal": {
      // Usar a mesma tabela de raridade da cor (REGIONS[tier].loot), sem
      // entregar lendárias nas regiões iniciais ou itens épicos garantidos.
      const tier = regionOf(zone);
      const natalWeapon = () => ({ type: "weapon", inst: newInst(randomWeaponDrop(zone, tier >= 6 ? 1 : 0, NATAL_LEGENDARY_REGION)) });
      out = [natalWeapon()];
      if (tier >= 2) out.push(tier >= 5 && Math.random() < .30 ? Wp(2, 4, upgrades(1 + upBonus())) : lootVest(zone));
      if (tier >= 4) out.push(natalWeapon());
      if (tier >= 7 && Math.random() < .45) out.push(Wp(2, 4, upgrades(1 + upBonus())));
      // Boss dá itens úteis em todas as cores; qualidade escala pelo loot do mapa.
      break;
    }
    default:           out = [Wp(2, 3), bossVest(1, 4, zone)];
  }
  return [pick(out)];
}

// Caixa de Natal (evento): sempre uma arma, de comum até lendária, respeitando a lista de drops.
// 25% de vir um Gorro de Natal (10 Gorros + $2.000.000 fazem o Implante Natalino na Oficina).
const NATAL_GORRO_CHANCE = 0.25;
function natalBoxLoot(zone) {
  if (typeof fmNatalActive === "function" && !fmNatalActive()) return [];
  const out = [];
  const id = randomWeaponDrop(zone, vipActive() ? 1 : 0, NATAL_LEGENDARY_REGION);
  out.push({ type: "weapon", inst: newInst(id) });
  if (Math.random() < NATAL_GORRO_CHANCE) out.push({ type: "mat", id: "gorro_natal", amt: 1 });
  return out;
}
// saque cheio (caixa de suprimentos): cada tipo é sorteado separado
function rollLootFull(table, zone) {
  const t = TABLES[table] || {}, out = [];
  for (const k of ["weapon", "cash", "ammo", "food", "water", "med", "anti"]) {
    if (k === "weapon") {
      const wc = (t.weapon || 0) * (1 + player.fx.hunter / 100) * (vipActive() ? 1.6 : 1) * (1 + diffOf(zone) * 0.3);
      if (wc > 0 && Math.random() < wc) {
        const up = {};
        if (zone >= 4 && Math.random() < upChance()) for (let i = 0; i < 1 + Math.floor(zone / 5) + upBonus(); i++) { const s = pick(UP_STATS).id; up[s] = Math.min(UP_MAX, (up[s] || 0) + 1); }
        out.push({ type: "weapon", inst: newInst(randomWeaponDrop(zone, (vipActive() ? 1 : 0) + (table === "boss" || table === "airdrop" ? 1 : 0) + (table === "boss" && Math.random() * 100 < player.fx.bossRare ? 1 : 0)), up) });
      }
      continue;
    }
    const e = t[k];
    if (!e || Math.random() >= e[0] * (vipActive() ? 1.6 : 1) * (k === "cash" ? Math.max(0, 1 + (player.fx.cashFind || 0) / 100) : 1 + player.fx.scavenger / 100)) continue;
    let amt = e[1] + Math.floor(Math.random() * (e[2] - e[1] + 1));
    if (k === "cash") out.push({ type: "cash", amt: lootCash(amt, zone) });
    else if (k === "ammo") out.push(lootAmmo(amt, zone));
    else if (k === "food") out.push({ type: "food", amt, q: table === "airdrop" ? (Math.random() < 0.6 ? "fresca" : "comum") : rollFoodQ(zone), spr: lootSupplySprite(k, zone) });
    else if (k === "anti") out.push({ type: "anti", amt, spr: "pills" });
    else out.push({ type: k, amt, spr: lootSupplySprite(k, zone) });
  }
  if (Math.random() < (MAT_CHANCE[table] != null ? MAT_CHANCE[table] : 0.06) * (1 + player.fx.scavenger / 100) * miscLootMult()) {
    const r = Math.random(), id = table === "boss" ? "nucleo" : table === "chest" && r < 0.06 ? "nucleo" : r < 0.5 ? "sucata" : r < 0.78 ? "pecas" : "eletronicos";
    out.push({ type: "mat", id, amt: id === "nucleo" ? 1 : 1 + Math.floor(Math.random() * (table === "boss" ? 1 : 3)) });
    if (table === "boss") out.push({ type: "mat", id: pick(["pecas", "eletronicos"]), amt: 3 + Math.floor(Math.random() * 4) });
  }
  const imd = lootImplantDrop(t, zone, 1, (vipActive() ? 1 : 0) + (table === "boss" || table === "airdrop" ? 1 : 0));
  if (imd) out.push(imd);
  out.push(...implantPartsDrop(table, t, zone));
  if (Math.random() < vestChance(t)) out.push(lootVest(zone));
  return out;
}
function interact() {
  if (nearbySerralumeGate()) { toast(SERRALUME_GATE_MESSAGE); return; }
  if (collectSerralumeCard()) return;
  const exit = nearbyAreaExit();
  if (exit) { useAreaExit(exit); return; }
  if (fieldShelterActive() && nearFieldShelterDoor()) { leaveHouse(); return; }
  const s = nearSpot();
  if (!s) return;
  if (s.kind === "door") { startLocationLoad(() => enterHouse(s.house), "entrada no prédio"); return; }
  if (s.kind === "exit") { leaveHouse(); return; }
  if (fieldShelterActive()) { toast("Use F na entrada para acessar o Abrigo de Campo."); return; }
  if (s.kind === "stairs") { changeFloor(s.dir); return; }
  if (s.kind === "survivor") { pickupSurvivor(s); return; }
  if (s.kind === "grounddrop") {
    if (s.expiresAt <= performance.now()) return;
    game.found = [s.entry]; game.foundSrc = "item deixado no chão";
    game.foundDrop = s; game.foundSpot = s; mouse.down = false;
    return;
  }
  if (s.kind === "shopc") return; // Nenhum menu ao interagir.
  if (SAFE_KINDS.includes(s.kind)) {
    game.menu = s.kind === "board" ? "missions" : s.kind;
    game.atBase = true; game.tab = 0; game.cur = 0; game.input = null; game.vside = 0; game.vcur = 0; game.ccur = 0; game.cstat = 0;
    return;
  }
  // vasculhar não é instantâneo: segure E até a barrinha encher
  game.search = { spot: s, t: 0, dur: searchTime(s) };
}
function searchTime(s) {
  const base = s.kind === "airdrop" || s.table === "boss" ? 2200 : s.kind === "natalbox" ? 1600 : s.kind === "chest" || s.table === "chest" ? 1600 : s.table === "trash" || s.table === "body" ? 800 : 1200;
  return base / Math.max(0.3, 1 + player.fx.searchSpeed / 100);
}
// chamado todo quadro: enche a barra enquanto E está apertado e você continua perto
function searchTick(dt) {
  const sr = game.search;
  if (!sr) return;
  if (!keys.e || sr.spot.opened || nearSpot() !== sr.spot) { game.search = null; return; }
  sr.t += dt;
  if (sr.t >= sr.dur) { game.search = null; openSpot(sr.spot); }
}
function lootSpotZone(spot) {
  if (Number.isFinite(spot.zone)) return spot.zone;
  return game.inside ? game.inside.row : rowAt(spot.y + (spot.h || 0) / 2);
}
// O loot é sorteado uma só vez antes de destacar o objeto.
// Assim, só fica amarelo quando existe um item REAL para recolher.
function replaceRetiredLootWeapons(items) {
  for (const item of items) {
    if (item.type === "weapon" && item.inst && WDEF[item.inst.id]?.noLoot) item.inst = newInst("serra");
  }
  return items;
}
function addBrasaIgnitionLoot(found, table, zone) {
  if (!found.length || !isRegularLoot(table) || table === "airdrop") return;
  const region = regionOf(zone);
  if ((region === 3 || region === 4) && Math.random() < BRASA_IGNITION_STAGE.dropChance)
    found.push({ type: "mat", id: BRASA_IGNITION_STAGE.item, amt: 1 });
}
function spotLootPrepared(spot, interior = null) {
  if (!spot || spot.opened || spot.searchable === false || !spot.table ||
      SAFE_KINDS.includes(spot.kind) ||
      spot.kind === "door" || spot.kind === "decor" || spot.kind === "exit") return [];
  const bugBoss = spot.table === "boss" && BOSSES[spot.bossId]?.bug;
  if (bugBoss && (!spot.bossEncounter || !(typeof fmBugMissionsActive === "function" ? fmBugMissionsActive()
    : typeof fmBugActive === "function" && fmBugActive()))) return [];
  if ((spot.table === "natal" || spot.table === "alce_natal" || BOSSES[spot.bossId]?.natal) &&
      typeof fmNatalActive === "function" && !fmNatalActive()) return [];
  if (spot.bossEncounter) {
    if (!bossLootEncounterValid(spot.bossEncounter)) return [];
    const remaining = save.bossLootClaims[spot.bossEncounter];
    if (remaining) return replaceRetiredLootWeapons(remaining).slice(0, remaining.some(item => item.id === "fecho_dourado") ? 2 : 1);
  }
  const now = game.time || 0;
  const bossDrop = spot.table === "boss" || spot.table === "alce_natal";
  const heartBoss = spot.table === "boss" && !!BOSSES[spot.bossId]?.demonHeartChance;
  const santaBoss = spot.table === "boss" && spot.bossId === "santa_natal";
  const obsoleteDrop = bossDrop && spot.preparedLoot?.some(item =>
    item.type !== "weapon" && item.type !== "vest" &&
    !(item.type === "mat" && ((heartBoss && item.id === "coracao_demonio") || (santaBoss && item.id === "gorro_natal") ||
      (bugBoss && item.id === fmBugDropId(spot.bossId, lootSpotZone(spot)))))
  );
  // Coração e gorro são sorteados uma vez por corpo, inclusive quando não saem.
  const expired = !bossDrop && !spot.interiorCycle && spot.preparedAt != null && now - spot.preparedAt >= 300000;
  if (obsoleteDrop || !spot.preparedLoot || expired) {
    // Bosses e alces usam a região exata do encontro, não a rua em que o
    // corpo caiu. Isso mantém as raridades proporcionais à cor do mapa.
    const zone = lootSpotZone(spot);
    const found = spot.table === "alce_natal" ? natalAlceLoot(zone) :
      spot.table === "boss" ? bossLoot(spot.bossId, zone) : rollLoot(spot.table, zone, interior);
    if (!bossDrop) {
      const commonLootFound = found.length > 0;
      const dz = deadZoneDrop(zone);
      const token = Math.random() < TOKEN_LOJA_CHANCE ? { type: "mat", id: "token_loja", amt: 1 } : null;
      if (isRegularLoot(spot.table) && (token || dz)) {
        found.splice(0, found.length, token || dz, ...found.filter(item => item.type === "credit"));
      } else {
        if (dz) found.push(dz);
        if (token) found.push(token);
      }
      if (commonLootFound) {
        addBrasaIgnitionLoot(found, spot.table, zone);
        const region = regionOf(zone);
        if (isRegularLoot(spot.table) && spot.table !== "airdrop" && (region === 2 || region === 3 || region === 4) && Math.random() < 0.20)
          found.push({ type: "mat", id: "retalho_veludo", amt: 1 });
      }
    }
    spot.preparedLoot = found;
    spot.preparedAt = now;
    if (bugBoss && spot.bossEncounter) {
      // Reserva também o sorteio sem material. Reconectar ou reencontrar o
      // corpo não pode dar outra tentativa de obter os 25% do evento.
      save.bossLootClaims[spot.bossEncounter] = found.slice(0, 1);
      checkpoint("drop do Evento Bug reservado");
    }
  }
  const items = replaceRetiredLootWeapons(spot.preparedLoot);
  return bossDrop && !BOSSES[spot.bossId]?.model ? items.slice(0, 1) : items;
}
function spotHasRealLoot(spot) { return spotLootPrepared(spot).length > 0; }
function applyWeaponLootStreak(spot, found) {
  if (!spot.table || !isRegularLoot(spot.table) || spot.table === "airdrop") return;
  if (found.some(item => item.type === "weapon")) {
    save.stats.weaponLootMisses = 0;
    return;
  }
  const limit = WEAPON_LOOT_STREAK_START + WEAPON_LOOT_STREAK_CAP - 1;
  const misses = Math.min(limit, Math.max(0, save.stats.weaponLootMisses | 0));
  const bonus = Math.max(0, misses - WEAPON_LOOT_STREAK_START + 1) * WEAPON_LOOT_STREAK_STEP * REGULAR_EQUIPMENT_CHANCE_MULTIPLIER;
  const replaceable = found.every(item => ["cash", "food", "water", "med", "ammo", "anti"].includes(item.type));
  if (bonus && replaceable && Math.random() < bonus) {
    found.splice(0, found.length, lootEntry("weapon", REGULAR_LOOT, "comum", lootSpotZone(spot), 1));
    save.stats.weaponLootMisses = 0;
  } else {
    save.stats.weaponLootMisses = Math.min(limit, misses + 1);
  }
}
function openSpot(s) {
  if (s.opened || game.found) return;
  const found = spotLootPrepared(s).slice();
  const tier = regionOf(lootSpotZone(s));
  if (REGIONS[tier].serralume && s.table !== "boss" && s.table !== "alce_natal") {
    for (let i = found.length - 1; i >= 0; i--) {
      const item = found[i];
      if (item.type === "weapon" && ![2, 3, 4].includes(WDEF[item.inst?.id]?.rar)) found.splice(i, 1);
    }
    if (tier === firstTier && (game.inside ? game.inside.type === "casa" && s.kind === "furniture" : ["trash","body","car"].includes(s.table)) && Math.random() < serralumeVindicatorChance(player.fx.hunter)) {
      found.unshift({type:"weapon", inst:newInst("vingador_saque")});
    }
  }
  const region = regionOf(lootSpotZone(s));
  const eligibleBoss = s.table === "boss" && ([3, 4, 5, 7].includes(region) || (region === 0 && player.level <= 60));
  if (eligibleBoss && save.costuraInverno === 2 && !matCount("fecho_dourado") &&
      !save.bossLootClaims[s.bossEncounter]) {
    found.unshift({ type: "mat", id: "fecho_dourado", amt: 1 });
  }
  s.opened = true; s.openedAt = game.time;
  if (s.bossEncounter) {
    if (!bossLootEncounterValid(s.bossEncounter)) { toast("Encontro encerrado."); return; }
    const remaining = save.bossLootClaims[s.bossEncounter];
    if (remaining && !remaining.length) { toast("Você já saqueou este chefe neste ciclo."); return; }
    if (!remaining || (remaining.length > 1 && remaining.some(item => item.id === "fecho_dourado"))) {
      for (const key of Object.keys(save.bossLootClaims)) if (!bossLootEncounterValid(key)) delete save.bossLootClaims[key];
      save.bossLootClaims[s.bossEncounter] = found.slice();
      if (found.length) checkpoint("saque de chefe reservado");
    }
  }
  if (!REGIONS[tier].serralume) applyWeaponLootStreak(s, found);
  missionProgress("search", 1); stat("searches");
  if (s.kind === "airdrop") stat("airdrops");

  if (found.some(item => item.dead && item.type === "implant"))
    game.banner = { text: "Implante da Zona Morta!", sub: "Recompensa rara", t: 3200, gold: true };
  if (!found.length) { sfx.empty(); toast(`${s.name}: vazio`); checkpoint("busca sem saque"); return; }
  game.found = found; game.foundSrc = s.name; game.foundSpot = s; game.foundDrop = null; mouse.down = false;
  sfx.pickup();
}

// ---------- Interiores ----------
function makeInterior(h, list, lvl) {
  list = list || []; lvl = lvl | 0;
  if (h.def.landmark) {
    landmarkRooms(h, list, lvl);
    return list;
  }
  const R = mulberry(Math.floor(bHash(h, lvl + 71) * 4294967296));
  const choose = a => a[Math.floor(R() * a.length)];
  const range = (a, b) => a + R() * (b - a);
  const d = h.def, iw = h.iw || W, ih = h.ih || H, area = (iw * ih) / (W * H);
  let n = d.n[0] + Math.floor(R() * (d.n[1] - d.n[0] + 1));
  n = Math.round(n * Math.sqrt(area) * (lvl > 0 && !d.landmark ? 0.7 : 1));
  const keepClear = lvl === 0 ? { x: iw / 2 - 100, y: ih - 210, w: 200, h: 210 } : { x: 40, y: ih / 2 - 60, w: 200, h: 170 };
  const add = (name, kind, table) => {
    const f = FURN[name] || { w: 26, h: 20, color: "#8a5a2b" };
    for (let t = 0; t < 50; t++) {
      let x, y;
      const wall = R();
      if (wall < 0.3) { x = 60 + R() * (iw - 120 - f.w); y = 56; }
      else if (wall < 0.5) { x = 56; y = 70 + R() * (ih - 260 - f.h); }
      else if (wall < 0.7) { x = iw - 56 - f.w; y = 70 + R() * (ih - 260 - f.h); }
      else { x = 120 + R() * (iw - 240 - f.w); y = 120 + R() * (ih - 320 - f.h); }
      if (hits(list, x, y, f.w, f.h, kind === "decor" ? 14 : 22) || hits([keepClear], x, y, f.w, f.h, 0)) continue;
      const items = [];
      for (let i = 0; i < 10; i++) items.push({ u: R(), v: R(), c: choose(["#c0392b", "#e0b040", "#4aa3df", "#6fae4f", "#e5e0c8", "#a35bd0", "#d9822b"]) });
      list.push({ x, y, w: f.w, h: f.h, color: f.color, kind, table, name, opened: false, items });
      return;
    }
  };
  h.rooms = null;
  if (h.type === "casa" && !h.safe) houseRooms(h, list, lvl, R, iw, ih, n, keepClear);
  else {
    for (let i = 0; i < n; i++) { const name = choose(d.furn); add(name, "furniture", name); }
    if (R() < 0.22) add("Baú", "chest", "chest");
    // enfeites (sem saque) para o lugar parecer mobiliado; não mudam a quantidade de saque
    if (d.decor) { const nd = Math.round((2 + Math.floor(R() * 3)) * Math.sqrt(area)); for (let i = 0; i < nd; i++) add(choose(d.decor), "decor", null); }
    h.rug = d.floor === "wood" || d.floor === "carpet" ? { x: range(200, iw - 600), y: range(170, ih - 360), w: range(240, 380), h: range(140, 200), c: choose(["#6e3b3b", "#3b4e6e", "#5a6e3b", "#6e5a3b"]) } : null;
  }
  // A disponibilidade e o resultado são definidos por ciclo, após montar o andar.
  return list;
}

const LANDMARK_ROOMS = {
  prisao: {
    wall: "#82776b", tint: "#bc8350", door: 108,
    rooms: {
      celas: ["Cela", ["Cama de cela", "Armário", "Cama de cela", "Cômoda"], ["Vaso sanitário", "Pia"]],
      revista: ["Revista", ["Armário de evidências", "Mesa", "Arquivo", "Armário"], ["Cadeira", "Caixas"]],
      visitas: ["Visitas", ["Balcão", "Mesa", "Armário", "Arquivo"], ["Cadeira", "Bebedouro"]],
      vigilancia: ["Vigilância", ["Armário de armas", "Caixa de munição", "Mesa", "Arquivo"], ["Cadeira", "Caixas"]],
      enfermaria: ["Enfermaria", ["Maca", "Armário médico", "Maca", "Armário de suprimentos"], ["Carrinho", "Pia"]],
    },
    floors: [
      ["celas", "celas", "celas", "celas", "vigilancia", "revista", "visitas", "enfermaria"],
      ["celas", "celas", "celas", "celas", "celas", "visitas", "revista", "celas"],
      ["celas", "celas", "celas", "celas", "enfermaria", "celas", "celas", "vigilancia"],
      ["celas", "celas", "celas", "celas", "vigilancia", "revista", "celas", "vigilancia"],
    ],
  },
  hospital: {
    wall: "#a5ada6", tint: "#6fcac0", door: 140,
    rooms: {
      recepcao: ["Recepção", ["Balcão", "Arquivo", "Mesa", "Armário"], ["Cadeira", "Bebedouro"]],
      triagem: ["Triagem", ["Maca", "Armário médico", "Maca", "Armário de suprimentos"], ["Carrinho", "Pia"]],
      ala: ["Enfermaria", ["Maca", "Maca", "Armário médico", "Maca"], ["Carrinho", "Cadeira"]],
      cirurgia: ["Cirurgia", ["Maca", "Armário médico", "Bancada", "Estoque de suprimentos"], ["Pia", "Carrinho"]],
      farmacia: ["Farmácia", ["Prateleira de remédios", "Armário médico", "Armário de suprimentos", "Estoque de suprimentos"], ["Carrinho", "Caixas"]],
      repouso: ["Plantão", ["Mesa", "Geladeira", "Armário", "Sofá"], ["Cadeira", "Bebedouro"]],
    },
    floors: [
      ["triagem", "triagem", "ala", "farmacia", "recepcao", "recepcao", "triagem", "repouso"],
      ["ala", "ala", "ala", "ala", "farmacia", "ala", "triagem", "repouso"],
      ["cirurgia", "cirurgia", "ala", "cirurgia", "farmacia", "triagem", "cirurgia", "repouso"],
      ["ala", "ala", "cirurgia", "ala", "repouso", "farmacia", "ala", "triagem"],
    ],
  },
  bunker: {
    wall: "#75806b", tint: "#a4bd6b", door: 124,
    rooms: {
      comando: ["Comando", ["Mesa", "Arquivo", "Armário", "Bancada"], ["Cadeira", "Caixas"]],
      alojamento: ["Alojamento", ["Beliche", "Armário", "Beliche", "Estoque de suprimentos"], ["Cadeira", "Bebedouro"]],
      arsenal: ["Arsenal", ["Armário de armas", "Caixa de munição", "Caixa militar", "Armário de armas"], ["Caixas"]],
      deposito: ["Depósito", ["Caixa militar", "Estoque de suprimentos", "Caixa militar", "Armário de suprimentos"], ["Caixas", "Carrinho"]],
      oficina: ["Oficina", ["Bancada", "Prateleira de ferramentas", "Caixa militar", "Estoque"], ["Caixas", "Carrinho"]],
      enfermaria: ["Enfermaria", ["Maca", "Armário médico", "Estoque de suprimentos", "Maca"], ["Pia", "Carrinho"]],
    },
    floors: [
      ["comando", "arsenal", "deposito", "enfermaria", "oficina", "alojamento", "comando", "arsenal"],
      ["alojamento", "alojamento", "alojamento", "enfermaria", "deposito", "oficina", "arsenal", "alojamento"],
      ["arsenal", "deposito", "arsenal", "deposito", "oficina", "arsenal", "deposito", "enfermaria"],
      ["oficina", "comando", "arsenal", "deposito", "alojamento", "arsenal", "oficina", "deposito"],
    ],
  },
};
function landmarkRooms(h, list, lvl) {
  const { wall: color, tint, door, rooms, floors } = LANDMARK_ROOMS[h.type];
  const edge = 40, thickness = 18, hall = 204, middle = h.ih / 2;
  const wing = (h.iw - 2 * edge - hall) / 2;
  const roomWidth = wing / 2;
  const random = mulberry(Math.floor(bHash(h, 71 + lvl) * 4294967296));
  const addWall = (x, y, w, ht) =>
    list.push({ x, y, w, h: ht, color, kind: "wall", name: "Parede", opened: true, items: [] });
  h.rug = null;
  h.rooms = [];
  // Um corredor transversal une as escadas. O eixo central vai até a saída.
  floors[lvl].forEach((key, i) => {
    const north = i < 4, column = i % 4;
    const left = edge + column * roomWidth + (column >= 2 ? hall : 0);
    const front = north ? middle - hall / 2 : middle + hall / 2;
    const y = north ? edge : front;
    const ht = north ? front - edge : h.ih - edge - front;
    const cx = left + roomWidth / 2, opening = cx - door / 2;
    const doorY = north ? front - thickness : front;
    if (column !== 0) addWall(left, y, thickness, ht);
    if (column === 1) addWall(left + roomWidth - thickness, y, thickness, ht);
    addWall(left, doorY, opening - left, thickness);
    addWall(opening + door, doorY, left + roomWidth - opening - door, thickness);
    const [name, furniture, decor] = rooms[key];
    const label = key === "celas" ? `${name} ${String(lvl * 8 + i + 1).padStart(2, "0")}` : name;
    h.rooms.push({ x: left, y, w: roomWidth, h: ht, name: label, tint, door: { x: opening, y: doorY, w: door, h: thickness } });
    const furnish = (names, kind, anchors, depths) => names.forEach((name, position) => {
      const f = FURN[name], table = kind === "furniture" ? name : null;
      const x = Math.round(left + roomWidth * anchors[position] - f.w / 2);
      const depth = depths[position];
      const fy = north ? edge + depth : h.ih - edge - depth - f.h;
      const items = table ? Array.from({ length: 10 }, () => ({
        u: random(), v: random(), c: ITEM_DOTS[Math.floor(random() * ITEM_DOTS.length)],
      })) : [];
      list.push({ x, y: Math.round(fy), ...f, kind, name, table, opened: false, items });
    });
    furnish(furniture, "furniture", [0.15, 0.38, 0.62, 0.85], [ht * 0.25, 30, 30, ht * 0.25]);
    furnish(decor, "decor", [0.18, 0.82], [ht * 0.53, ht * 0.53]);
  });
}

// ---------- Cômodos das casas ----------
// Paredes internas dividem a casa em 4 cômodos: térreo = banheiro, cozinha, quarto e sala (a porta de saída fica
// na sala); andares de cima = banheiro e dois quartos + sala. As paredes entram na lista do interior como
// kind "wall": bloqueiam passagem e tiro, já nascem "abertas" (nunca aparecem para revistar).
const HOUSE_ROOMS = {
  banheiro: { name: "Banheiro", floor: "tile", furn: ["Armário do banheiro"], decor: ["Vaso sanitário", "Pia", "Banheira"] },
  quarto:   { name: "Quarto", furn: ["Cama", "Guarda-roupa", "Criado-mudo", "Cômoda"], decor: ["Planta"] },
  cozinha:  { name: "Cozinha", floor: "tile", furn: ["Geladeira", "Armário de cozinha", "Armário de cozinha", "Mesa"], decor: ["Fogão", "Cadeira", "Cadeira"] },
  sala:     { name: "Sala", furn: ["Sofá", "Estante", "Prateleira de parede"], decor: ["TV", "Poltrona", "Planta"] },
};
const ITEM_DOTS = ["#c0392b", "#e0b040", "#4aa3df", "#6fae4f", "#e5e0c8", "#a35bd0", "#d9822b"];
function houseRooms(h, list, lvl, R, iw, ih, n, keepClear) {
  const T = 18, DG = 86, x0 = 40, y0 = 40, x1 = iw - 40, y1 = ih - 40;
  const VX = Math.round(iw * 0.40), HY = Math.round(ih * 0.42);
  const wc = shade("#b9ae99", (bHash(h, 9) - 0.5) * 0.25);   // reboco claro, um tom por casa
  const wall = (x, y, w, hh) => { if (w > 1 && hh > 1) list.push({ x, y, w, h: hh, kind: "wall", name: "Parede", color: wc, opened: true, items: [] }); };
  // a vertical é cortada onde cruza a horizontal (uma parede não atravessa a outra; o cruzamento é da horizontal)
  const gV = HY + 40;                                    // passagem quarto <-> sala (parede vertical)
  wall(VX - T / 2, y0, T, HY - T / 2 - y0); wall(VX - T / 2, HY + T / 2, T, gV - HY - T / 2); wall(VX - T / 2, gV + DG, T, y1 - gV - DG);
  const gL = VX - 40 - DG;                               // passagem banheiro <-> quarto (horizontal, esquerda)
  const GR = 120, gR = Math.round((VX + x1) / 2 - GR / 2);   // passagem larga cozinha <-> sala (horizontal, direita)
  wall(x0, HY - T / 2, gL - x0, T); wall(gL + DG, HY - T / 2, gR - gL - DG, T); wall(gR + GR, HY - T / 2, x1 - gR - GR, T);
  const top = lvl === 0 ? ["banheiro", "cozinha"] : ["banheiro", "quarto"];
  const rooms = [
    { k: top[0], x: x0, y: y0, w: VX - T / 2 - x0, h: HY - T / 2 - y0 },
    { k: "quarto", x: x0, y: HY + T / 2, w: VX - T / 2 - x0, h: y1 - HY - T / 2 },
    { k: top[1], x: VX + T / 2, y: y0, w: x1 - VX - T / 2, h: HY - T / 2 - y0 },
    { k: "sala", x: VX + T / 2, y: HY + T / 2, w: x1 - VX - T / 2, h: y1 - HY - T / 2 },
  ];
  const clear = [keepClear, { x: VX - 60, y: gV - 6, w: 120, h: DG + 12 }, { x: gL - 6, y: HY - 60, w: DG + 12, h: 120 }, { x: gR - 6, y: HY - 60, w: GR + 12, h: 120 }];
  // Cada coisa no lugar óbvio: móveis encostados na parede (de costas para ela, frente para o cômodo), geladeira
  // num canto ou no meio de uma parede, planta e chuveiro nos cantos, cadeiras em volta da mesa, poltrona ao lado do sofá.
  const PLACE = { "Planta": "corner", "Chuveiro": "cornerTop", "Cadeira": "near:Mesa", "Poltrona": "near:Sofá", "Mesa": "center", "Geladeira": "fridge" };
  const BACK_LEFT = { "Cama": 1 };                         // a cama tem a cabeceira no lado esquerdo do desenho
  const SIDES = ["t", "r", "b", "l"], m = 4;
  const addIn = (r, name, kind, table) => {
    const f = FURN[name] || { w: 26, h: 20, color: "#8a5a2b" };
    const front = typeof FURN_FRONT !== "undefined" && FURN_FRONT[name];
    let mode = PLACE[name] || "wall";
    const rotFor = (side) => (SIDES.indexOf(side) - (BACK_LEFT[name] ? 3 : 0) + 4) % 4;
    const dims = (k) => (k % 2 ? [f.h, f.w] : [f.w, f.h]);
    const put = (x, y, k, fw, fh, extra) => {
      x = Math.round(x); y = Math.round(y);
      if (x < r.x || y < r.y || x + fw > r.x + r.w || y + fh > r.y + r.h) return false;
      const near = mode.startsWith("near:");
      if (hits(list.filter(o => o.kind !== "wall"), x, y, fw, fh, near ? 3 : kind === "decor" ? 8 : 12) || hits(clear, x, y, fw, fh, 0)) return false;
      const items = [];
      for (let i = 0; i < 10; i++) items.push({ u: R(), v: R(), c: ITEM_DOTS[Math.floor(R() * ITEM_DOTS.length)] });
      list.push(Object.assign({ x, y, w: fw, h: fh, color: f.color, kind, table, name, opened: false, items, room: r.k, rot: k }, extra || {}));
      return true;
    };
    const alongWall = (side, tpos) => {                     // tpos 0..1 ao longo da parede
      const k = rotFor(side), [fw, fh] = dims(k);
      if (side === "t") return put(r.x + m + tpos * (r.w - 2 * m - fw), r.y + m, k, fw, fh);
      if (side === "b") return put(r.x + m + tpos * (r.w - 2 * m - fw), r.y + r.h - m - fh, k, fw, fh);
      if (side === "l") return put(r.x + m, r.y + m + tpos * (r.h - 2 * m - fh), k, fw, fh);
      return put(r.x + r.w - m - fw, r.y + m + tpos * (r.h - 2 * m - fh), k, fw, fh);
    };
    const pickSide = () => { const s = R(); return s < 0.4 ? "t" : s < 0.65 ? "l" : s < 0.9 ? "r" : front ? "t" : "b"; };
    if (mode.startsWith("near:")) {
      const tgt = list.find(o => o.name === mode.slice(5) && o.room === r.k);
      if (tgt) {
        for (let t = 0; t < 12; t++) {
          if (name === "Cadeira") {                          // em volta da mesa, de costas para fora
            const sd = SIDES[Math.floor(R() * 4)], k = sd === "t" ? 0 : sd === "r" ? 1 : sd === "b" ? 2 : 3, [fw, fh] = dims(k), g = 4;
            const cx = tgt.x + tgt.w / 2 - fw / 2 + (R() - 0.5) * Math.max(0, (sd === "t" || sd === "b" ? tgt.w : 0) - fw - 6);
            const cy = tgt.y + tgt.h / 2 - fh / 2 + (R() - 0.5) * Math.max(0, (sd === "l" || sd === "r" ? tgt.h : 0) - fh - 6);
            const px = sd === "l" ? tgt.x - g - fw : sd === "r" ? tgt.x + tgt.w + g : cx;
            const py = sd === "t" ? tgt.y - g - fh : sd === "b" ? tgt.y + tgt.h + g : cy;
            // k: o encosto (topo do desenho) fica do lado de fora da mesa
            if (put(px, py, k, fw, fh)) return;
          } else {                                           // poltrona ao lado do sofá, mesma parede
            const k = tgt.rot | 0, [fw, fh] = dims(k), g = 10, left = R() < 0.5;
            const along = k % 2 === 0;
            const px = along ? (left ? tgt.x - g - fw : tgt.x + tgt.w + g) : tgt.x + (k === 1 ? tgt.w - fw : 0);
            const py = along ? tgt.y + (k === 2 ? tgt.h - fh : 0) : (left ? tgt.y - g - fh : tgt.y + tgt.h + g);
            if (put(px, py, k, fw, fh)) return;
          }
        }
      }
      mode = name === "Cadeira" ? "wall" : "corner";
    }
    if (mode === "center") {
      for (let t = 0; t < 40; t++) { const [fw, fh] = dims(0); if (put(r.x + (r.w - fw) / 2 + (R() - 0.5) * r.w * 0.25, r.y + (r.h - fh) / 2 + (R() - 0.5) * r.h * 0.25, 0, fw, fh)) return; }
      mode = "wall";
    }
    if (mode === "fridge") {                                 // canto ou meio de uma parede
      const sp = [["t", 0], ["t", 1], ["t", 0.5], ["l", 0], ["r", 0], ["l", 0.5], ["r", 0.5], ["l", 1], ["r", 1]];
      for (let i = sp.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [sp[i], sp[j]] = [sp[j], sp[i]]; }
      for (const [sd, tp] of sp) if (alongWall(sd, tp)) return;
      mode = "wall";
    }
    if (mode === "corner" || mode === "cornerTop") {
      const cs = mode === "cornerTop" ? [["t", 0], ["t", 1]] : [["t", 0], ["t", 1], ["b", 0], ["b", 1]];
      for (let i = cs.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [cs[i], cs[j]] = [cs[j], cs[i]]; }
      for (const [sd, tp] of cs) {
        const k = name === "Chuveiro" ? 0 : rotFor(sd), [fw, fh] = dims(k);
        const x = tp ? r.x + r.w - m - fw : r.x + m, y = sd === "t" ? r.y + m : r.y + r.h - m - fh;
        const extra = name === "Chuveiro" ? { open: ["s", tp ? "w" : "e"] } : null;
        if (put(name === "Chuveiro" ? (tp ? r.x + r.w - fw : r.x) : x, name === "Chuveiro" ? r.y : y, k, fw, fh, extra)) return;
      }
      if (name === "Chuveiro") return;
      mode = "wall";
    }
    for (let t = 0; t < 60; t++) if (alongWall(pickSide(), R())) return;
  };
  // móveis com saque: a mesma quantidade de antes (n, no mínimo um por cômodo), repartidos entre os cômodos
  const pool = [];
  for (const r of rooms) for (const name of HOUSE_ROOMS[r.k].furn) pool.push([r, name]);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  // o móvel principal de cada cômodo vem sempre (cama, geladeira, sofá, armário do banheiro); o resto é sorteado
  const chosen = rooms.map(r => pool.find(p => p[0] === r && p[1] === HOUSE_ROOMS[r.k].furn[0])).filter(Boolean);
  for (const p of pool) { if (chosen.length >= Math.max(n, rooms.length)) break; if (!chosen.includes(p)) chosen.push(p); }
  for (const r of rooms) if (r.k === "banheiro") addIn(r, "Chuveiro", "decor", null);   // o box vai primeiro, num canto
  for (const [r, name] of chosen) addIn(r, name, "furniture", name);
  if (R() < 0.22) addIn(rooms[1 + Math.floor(R() * 3)], "Baú", "chest", "chest");
  for (const r of rooms) for (const name of HOUSE_ROOMS[r.k].decor) {
    if (name === "Banheira" && list.some(o => o.name === "Chuveiro" && o.room === r.k)) continue;   // ou chuveiro, ou banheira
    addIn(r, name, "decor", null);
  }
  h.rooms = rooms.map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h, name: HOUSE_ROOMS[r.k].name, floor: HOUSE_ROOMS[r.k].floor || null }));
  const s = rooms[3];                                    // tapete na sala
  h.rug = { x: s.x + 40 + R() * Math.max(1, s.w - 340), y: s.y + 30 + R() * Math.max(1, s.h - 200), w: 240 + R() * 60, h: 130 + R() * 30,
            c: ["#6e3b3b", "#3b4e6e", "#5a6e3b", "#6e5a3b"][Math.floor(R() * 4)] };
}

// ---------- Andares ----------
function bHash(b, k) { const v = Math.sin(b.x * 12.9898 + b.y * 78.233 + (k || 0) * 3.7) * 43758.5453; return v - Math.floor(v); }
function buildingFloors(b) {
  if (b.floors) return b.floors;
  const d = b.def;
  if (b.safe) b.floors = 1;
  else if (d.floors) b.floors = d.floors[0] + Math.floor(bHash(b) * (d.floors[1] - d.floors[0] + 1));
  else { const r = bHash(b); b.floors = r < 0.5 ? 1 : r < 0.82 ? 2 : r < 0.96 ? 3 : 4; }
  return b.floors;
}
function buildingScale(b) {
  if (b.def.landmark) return b.def.scale.map(axis => axis * Math.SQRT2);
  if (b.def.scale) return b.def.scale;
  const r = bHash(b, 1);
  return r < 0.3 ? (b.type === "casa" ? [1.35, 1.3] : [1.45, 1.35]) : [1, 1];
}
function floorName(h, l) { return h.def.under ? (l === 0 ? "Entrada" : `Subsolo ${l}`) : l === 0 ? "Térreo" : `${l}º andar`; }
function stairs(h, lvl, dir, iw, ih) {
  const up = dir > 0, to = lvl + dir, under = h.def.under;
  const label = under ? (up ? `descer para o subsolo ${to}` : to === 0 ? "subir para a entrada" : `subir para o subsolo ${to}`)
                      : up ? `subir para o ${to}º andar` : to === 0 ? "descer para o térreo" : `descer para o ${to}º andar`;
  return { x: up ? iw - 170 : 64, y: Math.round(ih / 2 - 31), w: 104, h: 62, kind: "stairs", dir, name: "Escada", label, opened: false, items: [] };
}
function makeLevel(h, lvl, cleared = false, arrival = null) {
  const sc = buildingScale(h), iw = Math.round(W * sc[0]), ih = Math.round(H * sc[1]), floors = buildingFloors(h);
  h.iw = iw; h.ih = ih;
  const list = [];
  if (lvl < floors - 1) list.push(stairs(h, lvl, 1, iw, ih));
  if (lvl > 0) list.push(stairs(h, lvl, -1, iw, ih));
  makeInterior(h, list, lvl);
  // O estado de saque é restaurado por refreshInteriorLoot após montar o andar.
  const L = { iw, ih, interior: list, zombies: [], corpses: [], decals: [], rug: h.rug, rooms: h.rooms };
  const chance = h.def.zchance * (lvl > 0 && !h.landmark ? 0.8 : 1);
  if (!cleared && Math.random() < chance) {
    const area = Math.sqrt((iw * ih) / (W * H));
    const base = h.landmark ? 2 + Math.floor(Math.random() * (2 + h.row / 5)) : 1 + Math.floor(Math.random() * Math.min(4, 1 + h.row / 3));
    const extra = h.landmark || h.type === "casa" ? 1 : 0;
    const serralume = isSerralumeArea(world?.cell);
    const n = Math.round((base + extra) * area * (h.landmark ? 1 + lvl * 0.15 : 1) *
      (serralume ? SERRALUME_POPULATION_MULT : 1));
    const keepClear = serralume ? [
      {x:iw/2,y:ih-120}, {x:116,y:ih/2+66}, {x:iw-118,y:ih/2+66},
      ...(arrival && Number.isFinite(arrival.x) && Number.isFinite(arrival.y)
        ? [{x:clamp(arrival.x,56,iw-56),y:clamp(arrival.y,56,ih-56)}] : [])
    ] : [];
    for (let i = 0; i < n; i++) {
      const p = interiorSpot(list, iw, ih, L.zombies, keepClear);
      if (!p) break;
      const z = makeZombie(p.x, p.y, pickZType(h.row), h.row);
      z.r = Math.min(z.r, 17);
      L.zombies.push(z);
    }
  }
  return L;
}
function mountLevel(h, l) {
  const L = h.levels[l];
  h.level = l; h.interior = L.interior; h.zombies = L.zombies; h.corpses = L.corpses; h.decals = L.decals; h.iw = L.iw; h.ih = L.ih; h.rug = L.rug; h.rooms = L.rooms || null;
}
function landmarkReinforcementSpot(h) {
  const radius = 17, margin = 120;
  const grid = interiorNavGrid(h, radius);
  const goal = nearbyInteriorNode(grid, player.x, player.y, 0);
  if (goal < 0) return null;
  const flow = interiorFlow(grid, "reinforcements", goal);
  const peers = fmSocial.inSector();
  const places = [];
  for (const room of h.rooms) {
    const { door } = room;
    const cx = door.x + door.w / 2;
    const cy = door.y + door.h / 2;
    const dir = cy < h.ih / 2 ? -1 : 1;
    for (const offset of [-54, 0, 54]) {
      const x = cx + offset, y = cy + dir * 145;
      if ((x >= cam.x - margin && x <= cam.x + VIEW_W + margin &&
           y >= cam.y - margin && y <= cam.y + VIEW_H + margin) ||
          Math.hypot(x - player.x, y - player.y) < 380 ||
          peers.some(p => Math.hypot(x - p.x, y - p.y) < 620 || losClear(x, y, p.x, p.y)) ||
          h.zombies.some(z => Math.hypot(z.x - x, z.y - y) < 48) ||
          losClear(x, y, player.x, player.y) ||
          nearbyInteriorNode(grid, x, y, radius, flow) < 0) continue;
      places.push({ x, y, doorX: cx, doorY: cy - dir * 52 });
    }
  }
  return places.length ? pick(places) : null;
}
function landmarkReinforcementsTick(dt) {
  const h = game.inside;
  if (!h?.landmark || h.safe || !h.rooms?.length || adm.freeze || game.fieldShelter) return;
  const level = h.levels[h.level], tier = regionOf(h.row);
  let wave = level.reinforcements;
  if (!wave?.started && h.zombies.some(z => z.hp > 0)) {
    level.reinforcements = null;
    return;
  }
  if (!wave) {
    const recentNoise = game.time - (level.lastLoudShot ?? -Infinity) < 10000;
    level.reinforcements = { left: 2 + Math.floor(tier / 2), wait: rand(42000, 57000) - tier * 1500 - (recentNoise ? 7000 : 0), started: false };
    return;
  }
  wave.wait -= dt;
  if (wave.wait > 0) return;
  const place = landmarkReinforcementSpot(h);
  if (!place) { wave.wait = 2000; return; }
  const z = makeZombie(place.x, place.y, pickZType(h.row), h.row);
  z.r = Math.min(z.r, 17);
  z.state = "alert";
  z.noiseX = place.doorX; z.noiseY = place.doorY; z.noiseUntil = performance.now() + 12000;
  h.zombies.push(z);
  wave.started = true;
  wave.wait = rand(2600, 4200);
  if (--wave.left === 0) level.reinforcements = null;
}
function saveLevel(h) {
  const L = h.levels && h.levels[h.level | 0];
  if (L) { L.zombies = h.zombies; L.corpses = h.corpses; L.decals = h.decals; }
}
// Ao entrar em um prédio, dispersa os zumbis que estavam seguindo a pessoa
// perto da porta. Mantém HP e identidade de rede; não gera cópias novas.
// Só a autoridade da rua altera a horda compartilhada.
function scatterDoorChasers(h) {
  if (h.safe || typeof fmWorld === "undefined" || !fmWorld.isAuthority() || !world) return;
  const entry = { x: player.x, y: player.y };
  const peers = typeof fmSocial !== "undefined" ? fmSocial.inSector() : [];
  let changed = false;
  for (const z of zombies) {
    if (z.hp <= 0 || z.boss || z.state !== "chase" || Math.hypot(z.x - entry.x, z.y - entry.y) > 850) continue;
    // Evita retirar um zumbi que está lutando contra outro jogador na rua.
    if (peers.some(p => Math.hypot(z.x - p.x, z.y - p.y) < 420)) continue;
    for (let attempt = 0; attempt < 36; attempt++) {
      const a = Math.random() * Math.PI * 2, d = rand(650, 1250);
      const x = entry.x + Math.cos(a) * d, y = entry.y + Math.sin(a) * d;
      if (x < 55 || y < 55 || x > WORLD_W - 55 || y > WORLD_H - 55 ||
          nearSafe(x, y, 200) || !walkable(x, y, z.r + 8) ||
          peers.some(p => Math.hypot(x - p.x, y - p.y) < 450)) continue;
      z.x = x; z.y = y;
      z.state = "idle"; z.tx = x; z.ty = y; z.wt = 0; z.lose = 0;
      z.alertT = 0; z.stuckT = 0; z.detourT = 0;
      changed = true;
      break;
    }
  }
  if (changed && typeof fmWorld.publishZombiesNow === "function") fmWorld.publishZombiesNow();
}

// Os perseguidores usam a escada 2 segundos depois. Os MESMOS zumbis são
// removidos do andar de origem e inseridos no de destino: não duplicam.
const FLOOR_CHASE_DELAY = 2000;
function queueFloorPursuit(h, fromLevel, targetLevel, dir) {
  if (!h || h.safe || typeof fmWorld !== "undefined" && fmWorld.isFollower()) return;
  const original = h.levels[fromLevel];
  if (!original) return;
  const following = original.zombies.filter(z =>
    z.hp > 0 && z.state === "chase" && Math.hypot(z.x - player.x, z.y - player.y) < 850);
  if (!following.length) return;
  game.floorPursuers = game.floorPursuers || [];
  const now = performance.now();
  for (const z of following) {
    if (game.floorPursuers.some(p => p.zombie === z)) continue;
    game.floorPursuers.push({ house: h, origin: fromLevel, target: targetLevel, dir,
      zombie: z, arriveAt: now + FLOOR_CHASE_DELAY });
  }
}
function floorPursuitTick(now = performance.now()) {
  if (!game.floorPursuers || !game.floorPursuers.length) return;
  game.floorPursuers = game.floorPursuers.filter(f => {
    if (now < f.arriveAt) return true;
    if (!game.inside || game.inside !== f.house || f.zombie.hp <= 0) return false;
    const h = f.house, source = h.levels[f.origin], dest = h.levels[f.target];
    if (!source || !dest) return false;
    const idx = source.zombies.indexOf(f.zombie);
    if (idx < 0) return false;
    source.zombies.splice(idx, 1);
    const stair = dest.interior.find(o => o.kind === "stairs" && o.dir === -f.dir);
    const sx = stair ? stair.x + stair.w / 2 : h.iw / 2;
    const sy = stair ? stair.y + stair.h / 2 : h.ih / 2;
    let x = sx, y = sy + 38;
    for (let n = 0; n < 15; n++) {
      const a = Math.random() * Math.PI * 2, dist = rand(34, 75);
      const px = sx + Math.cos(a) * dist, py = sy + Math.sin(a) * dist;
      if (px < 48 || py < 48 || px > dest.iw - 48 || py > dest.ih - 48 ||
          hits(dest.interior, px - 12, py - 12, 24, 24, 3)) continue;
      x = px; y = py; break;
    }
    f.zombie.x = x; f.zombie.y = y; f.zombie.tx = x; f.zombie.ty = y;
    f.zombie.stuckT = 0; f.zombie.detourT = 0; f.zombie.hitCd = 900;
    f.zombie.state = "chase"; f.zombie.alertT = 550; f.zombie.lose = 0;
    dest.zombies.push(f.zombie);
    if (h.level === f.target) h.zombies = dest.zombies;
    return false;
  });
}
function changeFloor(dir) {
  const h = game.inside;
  if (!h) return;
  const fromLevel = h.level | 0;
  const nl = fromLevel + dir;
  if (nl < 0 || nl >= buildingFloors(h)) return;
  saveLevel(h);
  queueFloorPursuit(h, fromLevel, nl, dir);
  if (!h.levels[nl]) h.levels[nl] = makeLevel(h, nl);
  mountLevel(h, nl);
  refreshInteriorLoot(h, nl);
  // chega ao lado da escada por onde veio
  if (dir > 0) { player.x = 116; player.y = h.ih / 2 + 66; } else { player.x = h.iw - 118; player.y = h.ih / 2 + 66; }
  bullets = []; game.spits = []; game.search = null; game.hazards = []; game.snapCam = true; mouse.down = false;
  if (game.escort) { game.escort.x = player.x + 20; game.escort.y = player.y + 20; }
  sfx.door();
  toast(`${h.name} · ${floorName(h, nl)}${nl === buildingFloors(h) - 1 ? " (último)" : ""}`);
  checkpoint("troca de andar");
}

function makeBaseInterior() {
  return [
    { x: 100, y: 80, w: 110, h: 56, color: "#7a5a35", kind: "stash", name: "Baú da base" },
    { x: 100, y: 230, w: 110, h: 56, color: "#8a6a3a", kind: "board", name: "Missões" },
    { x: 300, y: 80, w: 130, h: 56, color: "#4a7a68", kind: "clinic", name: "Clínica" },
    { x: 520, y: 80, w: 130, h: 56, color: "#7a6a3a", kind: "shopc", name: "Loja" },
    { x: 750, y: 80, w: 110, h: 56, color: "#4b6b8a", kind: "bank", name: "Banco" },
    { x: 750, y: 230, w: 110, h: 56, color: "#4a4a5a", kind: "travel", name: "Rádio (viagem)" },
    { x: 400, y: 230, w: 160, h: 56, color: "#5e4a36", kind: "craft", name: "Oficina" }
  ];
}
function interiorSpot(list, iw, ih, zombies, keepClear = []) {
  iw = iw || IW(); ih = ih || IH();
  for (let t = 0; t < 40; t++) {
    const x = rand(90, iw - 90), y = rand(90, ih - 240);
    if (hits(list, x - 18, y - 18, 36, 36, 4)) continue;
    if (zombies?.some(z => Math.hypot(z.x - x, z.y - y) < 42)) continue;
    if (keepClear.some(point => Math.hypot(point.x-x,point.y-y) < 180)) continue;
    return { x, y };
  }
  return zombies ? null : { x: W / 2, y: 140 };
}
function doorFront(b) { return { x: b.door.x + b.door.w / 2, y: b.facing === "up" ? b.y - 26 : b.y + b.h + 26 }; }

function restoreInteriorPosition(interior) {
  const h = Number.isInteger(interior.outpost) ? world.outposts[interior.outpost] :
    world.buildings.find(b => b.enter && !b.safe && b.type === interior.type &&
      b.x === interior.buildingX && b.y === interior.buildingY);
  if (!h || !Number.isInteger(interior.floor) || interior.floor < 0 || interior.floor >= buildingFloors(h)) return;
  const sealed = interior.sealed === true && h.type === "casa" && !h.safe;
  const floor = interior.floor;
  h.levels ??= [];
  if (sealed) {
    for (let i = 0; i < buildingFloors(h); i++) h.levels[i] = makeLevel(h, i, true);
  } else {
    h.levels[0] ??= h.safe ?
      { iw: W, ih: H, interior: makeBaseInterior(), zombies: [], corpses: [], decals: [], rug: null } :
      makeLevel(h, 0, false, floor === 0 ? interior : null);
    h.levels[floor] ??= makeLevel(h, floor, false, interior);
    placeSurvivor(h);
  }
  mountLevel(h, floor);
  game.exitPos = { x: player.x, y: player.y };
  game.inside = h;
  game.hub = !!h.safe;
  game.fieldShelter = sealed ? h : null;
  refreshInteriorLoot(h, floor);
  player.x = Number.isFinite(interior.x) ? clamp(interior.x, 56, h.iw - 56) : h.iw / 2;
  player.y = Number.isFinite(interior.y) ? clamp(interior.y, 56, h.ih - 56) : h.ih - 120;
  if (h.landmark && hits(h.interior, player.x - player.r, player.y - player.r, player.r * 2, player.r * 2, 0)) {
    player.x = floor === 0 ? h.iw / 2 : 116;
    player.y = floor === 0 ? h.ih - 120 : h.ih / 2 + 66;
  }
}

function enterHouse(h) {
  scatterDoorChasers(h);
  game.floorPursuers = [];
  let fresh = false;
  if (!h.levels) {
    fresh = true;
    h.levels = [];
    if (h.safe) h.levels[0] = { iw: W, ih: H, interior: makeBaseInterior(), zombies: [], corpses: [], decals: [], rug: null };
    else h.levels[0] = makeLevel(h, 0);
  }
  placeSurvivor(h);
  mountLevel(h, 0);
  game.inside = h; game.exitPos = { x: player.x, y: player.y };
  refreshInteriorLoot(h, 0);
  player.x = h.iw / 2; player.y = h.ih - 120; bullets = []; game.spits = []; game.snapCam = true;
  if (game.escort) { game.escort.x = player.x - 30; game.escort.y = player.y + 10; }
  if (h.safe && game.escort) deliverSurvivor();
  sfx.door();
  if (h.safe && h.outpost != null && save.respawnOutpost !== h.outpost) {
    const discovered = !save.outposts[h.outpost];
    save.outposts[h.outpost] = true;
    save.respawnOutpost = h.outpost;
    if (!game.trans && !game.restoring) checkpoint("base de renascimento");
    if (discovered) game.banner = { text: `${h.name} descoberto!`, sub: "Viagem rápida e renascimento liberados", t: 3000, gold: true };
  }
  game.hub = !!h.safe; // posto seguro: abre a tela da base
  const fl = buildingFloors(h);
  if (h.safe) toast(`${h.name}: aqui você está seguro`);
  else if (h.landmark && fresh) game.banner = { text: h.name, sub: `${fl} ${h.def.under ? "níveis" : "andares"} · o melhor saque da região, e muitos zumbis`, t: 3200, color: "#ff8a6a" };
  else if (fresh && h.zombies.length) toast("Cuidado: algo se mexe aqui dentro...");
  else toast(`Você entrou: ${h.name}${fl > 1 ? ` · ${fl} ${h.def.under ? "níveis" : "andares"}` : ""}`);
}
function leaveHouse() {
  startLocationLoad(leaveHouseNow, "saída do prédio");
}
const CASH_EXIT_WARNING_THRESHOLD = 500000;
const CASH_EXIT_WARNING_MS = 30000;
function leaveHouseNow() {
  game.fieldSeal = null; game.fieldShelter = null;
  game.floorPursuers = []; // perseguições pendentes não atravessam prédios.
  game.search = null; game.hub = false; game.menu = null; game.shop = false;
  const h = game.inside;
  if (h?.safe) game.cashExitWarningUntil = game.money > CASH_EXIT_WARNING_THRESHOLD
    ? performance.now() + CASH_EXIT_WARNING_MS : 0;
  if (h && h.levels) { saveLevel(h); mountLevel(h, 0); }
  game.inside = null; player.x = game.exitPos.x; player.y = game.exitPos.y;
  if (game.escort) { game.escort.x = player.x - 20; game.escort.y = player.y + 24; }
  bullets = []; game.spits = []; game.snapCam = true;
  sfx.door();
}

// ---------- Viagem rápida entre postos ----------
const TRAVEL_COST_PER_BLOCK = 800;
function opCell(id) { const o = OUTPOSTS[id]; return cellAt(o.cx, o.cy); }
function travelCost(id) {
  const origin = world.cell, destination = OUTPOSTS[id];
  const cell = opCell(id);
  const distance = Math.abs(destination.cx - origin.cx) + Math.abs(destination.cy - origin.cy);
  return 2 * ((ECON[cell?.tier] ?? ECON[0]).travel + distance * TRAVEL_COST_PER_BLOCK);
}
function travelTo(id) {
  if (collectionBlocksTeleport()) return;
  const cell = opCell(id);
  if (!save.outposts[id]) { toast("Você ainda não descobriu esse posto"); return; }
  if (isSerralumeArea(cell) && !save.serralumeUnlocked) { toast("Libere Serralume pelo portão antes de viajar pelo rádio."); return; }
  if (game.inside && game.inside.outpost === id) { toast("Você já está aqui"); return; }
  const cost = travelCost(id);
  if (game.money < cost) { toast(`A viagem custa ${bankMoney(cost)} (dinheiro da mochila)`); return; }
  game.menu = null;
  startLocationLoad(() => {
    game.money -= cost; logMoney("Viagem", "posto " + id, -cost); stat("travels");
    game.inside = null;
    gotoCell(cell, (wd) => doorFront(wd.outposts[id]));
    const b = world.outposts[id];
    enterHouse(b);
    toast(`Viagem até ${b.name} · -${bankMoney(cost)}`);
  }, "viagem entre bases");
}
// admin: vai para a primeira área com esse nível de perigo
function teleportZone(r) {
  if (collectionBlocksTeleport()) return;
  r = clamp(r, 0, MAX_ZONE);
  const list = allCells().sort((a, b) => Math.abs(a.zone - r) - Math.abs(b.zone - r));
  startLocationLoad(() => {
    if (game.inside) leaveHouseNow();
    gotoCell(list[0], { x: MID_X, y: MID_Y });
  });
}

// ---------- Ciclo de saque interno (tempo ativo, como o saque da rua) ----------
const INTERIOR_LOOT_MS = 300000;
function interiorLootCandidates(L) {
  return L.interior.filter(f => (f.kind === "furniture" || f.kind === "chest") && f.table);
}
function interiorLootStamp(raw) {
  if (typeof raw !== "string" || !raw.startsWith("v2:")) return null;
  const end = raw.indexOf(":", 3);
  if (end < 4) return null;
  const at = Number(raw.slice(3, end));
  return Number.isFinite(at) && at >= 0 ? at : null;
}
function interiorLootCurrent(at, now) {
  return Number.isFinite(at) && at >= 0 && now >= at && now - at < INTERIOR_LOOT_MS;
}
function restoreInteriorLoot(L, candidates, raw, now, expanded = false) {
  const at = interiorLootStamp(raw);
  if (!interiorLootCurrent(at, now)) return false;
  let rows;
  try { rows = JSON.parse(raw.slice(raw.indexOf(":", 3) + 1)); } catch (_) { return false; }
  if (!Array.isArray(rows) || !rows.length || rows.length > candidates.length ||
      (!expanded && rows.length !== candidates.length) ||
      !rows.every(r => Array.isArray(r) && r.length === 3 &&
        typeof r[0] === "boolean" && typeof r[1] === "boolean" &&
        Array.isArray(r[2]) && r[2].length <= 1)) return false;
  candidates.forEach((f, i) => {
    // Pontos novos de um prédio ampliado entram só no próximo ciclo.
    const [searchable, opened, items] = rows[i] || [false, false, []];
    f.searchable = searchable; f.opened = opened; f.openedAt = opened ? at : 0;
    f.interiorCycle = true; f.preparedAt = at; f.preparedLoot = opened ? [] : items;
  });
  L.lootStartedAt = at;
  return true;
}
function interiorBasicLoot(zone) {
  // Garantia apenas de suprimentos comuns; não rerrola armas, implantes ou blueprints.
  return [lootEntry(pick(["cash", "food", "water", "med", "ammo", "anti"]), REGULAR_LOOT, "comum", zone)];
}
function refreshInteriorLoot(h, lvl) {
  if (!h || h.safe) return;
  const L = h.levels[lvl], now = Math.max(0, Math.floor(game.time || 0));
  if (!L || interiorLootCurrent(L.lootStartedAt, now)) return;
  const candidates = interiorLootCandidates(L);
  if (!Number.isFinite(L.lootStartedAt) &&
      restoreInteriorLoot(L, candidates, h._savedIn && h._savedIn[lvl], now, h.landmark)) return;
  // Saves antigos guardavam somente bits de abertura, sem tempo de saque.
  // Na primeira visita com esta versão, iniciam um único ciclo novo.
  const shuffled = candidates.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const minimum = h.type === "casa" && lvl === 0 ? Math.min(2, candidates.length) : 0;
  const count = Math.min(candidates.length, Math.max(minimum, Math.ceil(candidates.length * 0.75)));
  const available = new Set(shuffled.slice(0, count));
  for (const f of candidates) {
    f.searchable = available.has(f); f.opened = false; f.openedAt = 0;
    f.interiorCycle = true; f.preparedLoot = null; f.preparedAt = now;
    if (f.searchable) f.preparedLoot = spotLootPrepared(f, h).slice(0, 1);
    else f.preparedLoot = [];
  }
  let real = candidates.filter(f => f.searchable && f.preparedLoot.length).length;
  for (const f of shuffled) {
    if (real >= minimum) break;
    if (!f.searchable || f.preparedLoot.length) continue;
    f.preparedLoot = interiorBasicLoot(h.row);
    real++;
  }
  L.lootStartedAt = now;
}
function encodeInteriorLoot(L, now) {
  if (!interiorLootCurrent(L.lootStartedAt, now)) return "";
  const rows = interiorLootCandidates(L).map(f => [
    f.searchable !== false, !!f.opened, f.opened ? [] : (f.preparedLoot || [])
  ]);
  return "v2:" + L.lootStartedAt + ":" + JSON.stringify(rows);
}
function keepInteriorLoot(raw, now) {
  if (typeof raw !== "string" || !raw) return "";
  if (!raw.startsWith("v2:")) return raw; // formato legado, migrado quando o andar for visitado
  return interiorLootCurrent(interiorLootStamp(raw), now) ? raw : "";
}

// Checkpoint mantém o formato externo de strings por prédio e andar.
function insideLootState(wd) {
  const out = {}, now = Math.max(0, Math.floor(game.time || 0));
  (wd.buildings || []).forEach((b, i) => {
    if (b.safe) return;
    const n = Math.max(b.levels?.length || 0, b._savedIn?.length || 0);
    const lv = Array.from({ length: n }, (_, l) => {
      const L = b.levels?.[l];
      return L ? encodeInteriorLoot(L, now) : keepInteriorLoot(b._savedIn?.[l], now);
    });
    if (lv.some(Boolean)) out[i] = lv;
  });
  return out;
}
