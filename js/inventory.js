"use strict";
// =====================================================================
//  Inventário e telas de itens: item encontrado (aceitar ou não),
//  mochila (B) com 3 armas equipadas, baú da base, loja, oficina
//  (criar armas especiais e melhorar Precisão/Dano/Recarga até 8) e pausa.
// =====================================================================

// ---------- Cliques do mouse nas telas ----------
function regClick(x, y, w, h, fn) { game.clicks.push({ x, y, w, h, fn }); }
function handleClick(x, y) {
  for (let i = game.clicks.length - 1; i >= 0; i--) {
    const c = game.clicks[i];
    if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) { c.fn(); return true; }
  }
  return false;
}
function btn(x, y, w, h, label, fn, primary, disabled) {
  const hov = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  uiButton(x, y, w, h, label, hov, primary, disabled);
  if (!disabled) regClick(x, y, w, h, fn);
}
// linha de lista: 1º clique seleciona, 2º clique executa
function rowClick(x, y, w, h, isSel, select, act) { regClick(x, y, w, h, () => { if (isSel) act(); else select(); }); }

function inSafe() { return !!(game.inside && game.inside.safe); }
// atributos só mudam (distribuir pontos e resetar) dentro da base
function atBase() { return !!game.hub || inSafe(); }

// ---------- Detalhes de uma arma (usado em várias telas) ----------
function weaponCategoryLabel(d) {
  return d.id === "minigun_inf_dupla" ? "Metralhadora e Explosivos" : (CAT_LABEL[d.cat] || CATNAME[d.cat] || "Arma");
}
const VULCAO_GRENADE_RATE = 1.35;
function weaponAmmoName(d) {
  if (d.id === "minigun_inf_dupla") return "Munição infinita • Granadas";
  if (d.melee) return "Não utiliza munição";
  if (d.infinite) return "Munição infinita";
  if (d.ammo === "virote") return "Flechas";
  return Object.hasOwn(AMMO, d.ammo) ? (AMMO[d.ammo].name || d.ammo) : "—";
}
function weaponInfoRows(d, inst) {
  const item = inst || newInst(d.id), st = wStat(item);
  const format = value => value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const bossPierce = d.bossArmorPenetration
    ? [["Perfuração de armadura de boss", `${format(d.bossArmorPenetration * 100)}%`]]
    : [];
  if (d.passOnly) {
    const count = d.pellets || 1, cadence = 1000 / d.delay;
    return [["Munição", infiniteReserve(d, inst) ? "Flechas infinitas · recarga normal" : weaponAmmoName(d)],
      ["Dano base", d.burst ? `${d.dmg} × ${d.burst} = ${d.dmg * d.burst}` : `${d.dmg} × ${count} = ${d.dmg * count}`],
      [d.burst ? "Flechas/s" : "Disparos/s", cadence.toLocaleString("pt-BR", {maximumFractionDigits:3})],
      ["DPS teórico", format(d.dmg * count * (d.theoreticalRate || cadence))],
      ...(d.effectiveMeters ? [["Alcance efetivo", `${format(d.effectiveMeters)} m`]] : []),
      ["Carregador", format(d.mag)], ["Recarga base", `${format(d.reload / 1000)} s`],
      ...bossPierce,
      ["Ferro-Velho", "Venda indisponível"]];
  }
  const attacks = 1000 / st.delay, projectiles = (d.pellets || 1) * (d.dualVolley ? 2 : 1);
  const damage = d.alwaysCrit ? st.dmg * criticalDamageMultiplier(d) : st.dmg;
  const reload = inst && (d.thunder || d.vindicator) ? thunderReloadTime(st) : st.reload;
  const unavailable = !weaponSellable(item);
  if (d.id === "minigun_inf_dupla") {
    const launcher = WDEF.lancador, explosiveRate = 1000 * VULCAO_GRENADE_RATE / launcher.delay;
    const explosiveDamage = vulcaoGrenadeDamage(item);
    const combinedDps = damage * projectiles * attacks + explosiveDamage * explosiveRate;
    const rows = [["Categoria", weaponCategoryLabel(d)], ["Munição", hasInfiniteVulcaoGrenades(item) ? "Munição e granadas infinitas" : weaponAmmoName(d)],
      ["Dano", `${format(damage)} × ${projectiles}; Explosivo ${format(explosiveDamage)}`],
      ["Ataques/s", `${format(attacks)}; Explosivo ${format(explosiveRate)}`],
      ["DPS teórico", format(combinedDps)], ["Carregador", `${format(d.mag)}; Explosivo 1`],
      ["Recarga", `${format(reload / 1000)} s`], ...bossPierce, ["Ferro-Velho", "Venda indisponível"]];
    if (item.creditShopOrigin === true && !item.validadeDias)
      rows.push(["Maestria de granadas", hasInfiniteVulcaoGrenades(item) ? "Concluída" : format(vulcaoGrenadeKills(item)) + "/20.000 abates"]);
    if (item.validadeDias && item.expiraEm) {
      const seconds = Math.max(0, Math.ceil((item.expiraEm - fmWorld.nowMs()) / 1000));
      const countdown = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map(value => String(value).padStart(2,"0")).join(":");
      rows.push(["Validade restante", countdown]);
    }
    return rows;
  }
  return [
    ["Munição", weaponAmmoName(d)],
    ["Dano", `${format(damage)}${projectiles > 1 ? ` × ${projectiles}` : ""}`],
    ["Ataques/s", format(attacks)],
    ["DPS teórico", format(damage * projectiles * attacks)],
    ...(d.id === "escopeta_mt30" ? [["Crítico no tiro único", "70%"]] : d.fixedCritChance != null ? [["Chance de crítico", d.fixedCritChance + "%"]] : []),
    ["Carregador", d.melee ? "—" : format(d.mag)],
    ["Recarga", d.melee ? "—" : `${format(reload / (d.id === "caca" ? d.mag : 1) / 1000)} s${d.id === "caca" ? " por munição" : ""}`],
    ...bossPierce,
    ["Ferro-Velho", unavailable ? "Venda indisponível" : `$${format(weaponSellPrice(item))}`],
  ];
}
// luz atrás da arma no lugar da caixa preta: armas escuras (espadas, coronhas) não somem no fundo
function itemSpot(cx, cy, rx, ry) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
  g.addColorStop(0, "rgba(255,236,190,0.34)"); g.addColorStop(0.55, "rgba(230,200,140,0.14)"); g.addColorStop(1, "rgba(230,200,140,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
let brasaWorkshopFrame;
function drawBrasaWorkshopArt(x, y, width) {
  if (!brasaWorkshopFrame) {
    brasaWorkshopFrame = document.createElement("iframe");
    brasaWorkshopFrame.src = "img/previa-brasa/index.html?oficina=1";
    brasaWorkshopFrame.title = "Modelo da Brasa-Fantasma";
    brasaWorkshopFrame.setAttribute("aria-hidden", "true");
    brasaWorkshopFrame.tabIndex = -1;
    brasaWorkshopFrame.style.cssText = "position:fixed;top:0;left:0;width:768px;height:500px;transform:scale(.001);transform-origin:top left;opacity:.01;pointer-events:none;border:0";
    document.body.append(brasaWorkshopFrame);
  }
  const render = brasaWorkshopFrame.contentWindow?.renderBrasaWorkshop;
  const sprite = typeof render === "function" ? render() : null;
  if (!sprite?.width) return false;

  const height = width * sprite.height / sprite.width;
  const left = x - width / 2, top = y - height / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, y - 72, width, 127);
  ctx.clip();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(sprite, left, top, width, height);
  ctx.restore();
  return true;
}
function weaponDetail(d, inst, x, y, w) {
  const workshopBrasa = d.id === "brasa_fantasma" && game.menu === "craft";
  const artY = y + (workshopBrasa ? 53 : 48);
  itemSpot(x + w / 2, artY, w * 0.55, 58);
  if (!workshopBrasa || !drawBrasaWorkshopArt(x + w / 2, artY, w - 38))
    drawWeaponSide(d, x + w / 2, artY, Math.min(1.6, (w - 30) / 125));
  if (workshopBrasa) y += 8;
  txt(inst ? instName(inst) : d.name, x, y + 122, 18, rarColor(d), "left", true, w);
  txt(`${weaponRarity(d).name} · ${CAT_LABEL[d.cat]}${d.craftOnly ? " · feita na oficina" : ""}`, x, y + 141, 12, rarColor(d), "left", false, w);
  const st = wStat(inst || newInst(d.id)), rows = weaponInfoRows(d, inst);
  if (d.melee) rows.push(["Alcance", `${Math.round(st.range)}`]);
  else if (d.passOnly) {
    rows.push(["Recarga mínima", `${(d.reloadMin/1000).toLocaleString("pt-BR")} s`]);
    rows.push(["Crítico", d.noCrit ? "0%" : "15% a 80%"]);
    if (d.armorPenetration) rows.push(["Ignora armadura PvE", `${d.armorPenetration * 100}%`]);
    if (d.burst) rows.push(["Q", "Tiro único 4× · silenciosa"]);
    else rows.push(["DPS base real", (d.dmg * d.pellets * 1000 / d.delay).toLocaleString("pt-BR",{maximumFractionDigits:1})]);
  }
  else if (d.vindicator) {
    rows.push(["Cone de mira", `${(thunderSpread(st) * 360 / Math.PI).toFixed(2)}°`]);
    rows.push(["Crítico", `${Math.round(vindicatorCritChance())}% · ${criticalDamageMultiplier(d).toLocaleString("pt-BR")}×`]);
    rows.push(["Alvos por tiro", "1"]);
    rows.push(["Capataz", "Ignora o bloqueio frontal"]);
  }
  else if (d.thunder) {
    rows.push(["Cone de mira", `${(thunderSpread(st) * 360 / Math.PI).toFixed(2)}°`]);
    rows.push(["Crítico base", "100%"]);
    rows.push(["Crítico vermelho", `${standardCritChance(A("crit"), player.fx.crit, d.crit || 0).toLocaleString("pt-BR")}% · ${criticalDamageMultiplier(d).toLocaleString("pt-BR")}×`]);
    rows.push(["Tipo de dano", "Energia"]);
  }
  else if (d.infinite) { rows.push(["Crítico", "nunca"]); rows.push(["Precisão", `${Math.round(100 - st.spread * 250)}%`]); }
  else {
    rows.push(["Precisão", `${Math.round(100 - st.spread * 250)}%`]);
  }
  if (d.slow) rows.push(["Peso", `-${d.slow}% velocidade`]);
  if (d.lifesteal) rows.push(["Especial", `cura ${d.lifesteal * 100}% do dano`]);
  if (d.explode) rows.push(["Especial", d.grenade ? "granada explosiva" : "tiro explosivo"]);
  if (d.fire) rows.push(["Especial", "fogo atravessa zumbis"]);
  if (d.burn) rows.push(["Efeito", `queima (${d.burn} de dano/s)`]);
  if (d.bleed) rows.push(["Efeito", `${Math.round(d.bleed * 100)}% de sangramento`]);
  if (d.stun) rows.push(["Efeito", `${Math.round(d.stun * 100)}% de atordoar`]);
  if (d.crit) rows.push(["Efeito", `+${d.crit}% de crítico`]);
  if (d.knock) rows.push(["Efeito", "empurra os zumbis"]);
  const rh = Math.min(15, Math.floor((inst ? 158 : 146) / rows.length));
  rows.forEach(([k, v], i) => { txt(k, x, y + 164 + i * rh, 12, "#a9a58f"); txt(v, x + w, y + 164 + i * rh, 12, k === "Efeito" || k === "Especial" ? "#ffb070" : "#e5e0c8", "right", true); });
  const ry = y + 168 + rows.length * rh;
  txt(`Exige: ${reqText(d)}`, x, ry, 12, canUse(d) ? "#6fae4f" : "#e05a4a", "left", true, w);
  if (inst) drawUpgradeValues(inst, x, ry + 14, w);
}
function drawUpgradeValues(inst, x, y, w) {
  UP_STATS.forEach((s, i) => txt(`${s.name} ${inst.up[s.id]}`, x, y + i * 20 + 11, 11, "#a9a58f", "left", false, w));
}

// =====================================================================
//  Item encontrado: aceitar ou não
// =====================================================================
function entryName(e) {
  switch (e.type) {
    case "cash": return `$${e.amt}`;
    case "food": return `${e.amt}x ${FOOD_Q[e.q || "comum"].name}`;
    case "anti": return `${e.amt} antibiótico${e.amt > 1 ? "s" : ""}`;
    case "water": return `${e.amt} garrafa${e.amt > 1 ? "s" : ""} de água`;
    case "med": return `${e.amt} kit${e.amt > 1 ? "s" : ""} médico${e.amt > 1 ? "s" : ""}`;
    case "ammo": return AMMO[e.ammo]?.name ? `${e.amt} × ${AMMO[e.ammo].name}` : `${e.amt} balas ${e.ammo}`;
    case "weapon": return instName(e.inst);
    case "mat": return `${e.amt}x ${MATS[e.id].name}`;
    case "implant": return `implante ${implantName(e.im)}`;
    case "vest": return VESTS[e.idx].name;
    case "credit": return `${e.amt} crédito bônus`;
  }
  return "?";
}
function foundRarity(e) {
  if (e.type === "weapon") return weaponDisplayRarity(WDEF[e.inst.id]);
  if (e.type === "vest") {
    const vest = VESTS[e.idx];
    return vest.rarity || RARITY[vest.rar];
  }
  if (e.type === "implant") return implantRarity(e.im);
  if (e.type === "mat") return RARITY[MATS[e.id]?.rar];
}
// coletes: guarda os que você tem e equipa o melhor automaticamente
function gainVest(idx, mcArmor = 0, saveImmediately = true) {
  const had = save.vestsOwned[idx];
  if (!had) { save.vestUpgrades = save.vestUpgrades || {}; save.vestUpgrades[idx] = cleanVestUpgrade(null); }
  // Processador de Guerra: coletes Mastercraft encontrados já vêm com +6 de armadura.
  if (mcArmor > 0) {
    const up = save.vestUpgrades[idx] || cleanVestUpgrade(null);
    up.armor = Math.min(VEST_UP_MAX, (up.armor || 0) + mcArmor);
    save.vestUpgrades[idx] = up;
  }
  save.vestsOwned[idx] = true;
  if (!ownedVestSaleLocked(save.vest) && (save.vest < 0 || VESTS[idx].armor > vestDefinition(save.vest).armor)) { save.vest = idx; recalcImplants(); toast(`${VESTS[idx].name} equipado`); }
  else toast(had ? `Você já tem ${VESTS[idx].name}` : `${VESTS[idx].name} guardado (troque na mochila com V)`);
  if (saveImmediately) persist();
}
function cycleVest() {
  const owned = VESTS.map((v, i) => i).filter((i) => save.vestsOwned[i]);
  if (!owned.length) { toast("Você não tem coletes"); return; }
  const pos = owned.indexOf(save.vest);
  const next = pos < 0 ? owned[0] : pos + 1 < owned.length ? owned[pos + 1] : -1;
  if (ownedVestSaleLocked(save.vest) || ownedVestSaleLocked(next)) return;
  save.vest = next;
  recalcImplants(); persist();
  toast(save.vest >= 0 ? `Colete: ${vestDefinition(save.vest).name}` : "Sem colete");
}
function recordChampionshipLoot(entry) {
  const spot = game.foundSpot;
  if (entry.type === "cash" || entry.type === "credit" || !spot?.table || game.foundDrop ||
      spot.campeonatoLootAt === spot.openedAt) return;
  spot.campeonatoLootAt = spot.openedAt;
  stat("campeonatoLoot");
}

function fmEventDropValid(spot) {
  if (!spot) return true;
  const boss = typeof BOSSES !== "undefined" ? BOSSES[spot.bossId] : null;
  if (!boss?.bug && !boss?.natal && !spot.bug) return true;
  if ((boss?.bug || spot.bug) && !(typeof fmBugMissionsActive === "function" ? fmBugMissionsActive()
    : typeof fmBugActive === "function" && fmBugActive())) return false;
  if (boss?.natal && typeof fmNatalActive === "function" && !fmNatalActive()) return false;
  return !spot.bossEncounter || typeof bossLootEncounterValid !== "function" || bossLootEncounterValid(spot.bossEncounter);
}
function fmFoundEventValid() {
  if (fmEventDropValid(game.foundDrop || game.foundSpot)) return true;
  finishFound();
  toast("Encontro encerrado: o saque pendente expirou.");
  return false;
}
function collectVestLoot(entry) {
  const { idx } = entry;
  if (!VESTS[idx]) return false;
  if ((save.vestsOwned[idx] || save.vest >= 0) && packUsed() >= packCapacity()) {
    toast("Inventário e mochila cheios. Abra espaço para recolher o colete.");
    return false;
  }
  if (!save.vestsOwned[idx]) {
    gainVest(idx, entry.mcArmor || 0, false);
    return true;
  }
  const upgrades = cleanVestUpgrade({ armor: entry.mcArmor || 0 });
  player.pack.push({ kind: "vest", id: idx, dur: 100, upgrades });
  return true;
}
function acceptFound() {
  const e = game.found?.[0];
  if (!e) return true;
  if (!fmFoundEventValid()) return false;
  if ((e.type === "implant" || (["food", "anti", "water", "med"].includes(e.type) && !(player[e.type] > 0))) &&
      packUsed() >= packCapacity()) { toast("Inventário e mochila cheios."); return false; }
  if (e.type === "cash") { game.money += e.amt; logMoney("Saque", e.src || "loot", e.amt); }
  else if (e.type === "food") addFood(e.q || "comum", e.amt);
  else if (e.type === "anti") player.anti += e.amt;
  else if (e.type === "water") player.water += e.amt;
  else if (e.type === "med") player.med += e.amt;
  else if (e.type === "ammo") {
    const got = addAmmo(e.ammo, e.amt);
    if (got < e.amt) {
      e.amt -= got;
      if (got > 0) { recordChampionshipLoot(e); checkpoint("munição coletada"); }
      toast(got ? `Pegou ${got} balas · a mochila encheu (${AMMO_STACK.toLocaleString("pt-BR")} por espaço)` : `Mochila cheia: munição ocupa 1 espaço a cada ${AMMO_STACK.toLocaleString("pt-BR")} balas`);
      sfx.empty();
      return false;
    }
  }
  else if (e.type === "weapon") {
    e.inst.loot = true;
    const r = addWeapon(e.inst);
    if (!r) { toast("Mochila cheia! Recuse o item ou abra espaço"); sfx.empty(); return false; }
    if (r === "slot" && !curInst()) player.cur = player.slots.indexOf(e.inst);
  } else if (e.type === "mat") {
    if (!addMat(e.id, e.amt, player.pack, PACK_MAX, true)) { toast("Mochila cheia! Recuse o item ou abra espaço"); sfx.empty(); return false; }
    if (e.id === BRASA_IGNITION_STAGE.item && save.brasaIgnitionProgress < BRASA_IGNITION_STAGE.target) {
      save.brasaIgnitionProgress = Math.min(BRASA_IGNITION_STAGE.target, save.brasaIgnitionProgress + e.amt);
      if (save.brasaIgnitionProgress === BRASA_IGNITION_STAGE.target) toast("Operação Brasa-Fantasma · Etapa 1 concluída!");
    }
  } else if (e.type === "implant") {
    if (player.bag.length >= BAG_MAX) { toast("Mochila de implantes cheia"); sfx.empty(); return false; }
    player.bag.push(e.im);
  } else if (e.type === "vest") {
    if (!collectVestLoot(e)) { sfx.empty(); return false; }
  } else if (e.type === "credit") { save.credits += e.amt; sfx.level(); }
  sfx.pickup();
  stat("itemsTaken");
  recordChampionshipLoot(e);
  if (e.type === "weapon") { registerWeapon(e.inst.id); if (WDEF[e.inst.id].rar >= 4) stat("legendaries"); }
  const encounter = !game.foundDrop && game.foundSpot?.bossEncounter;
  if (encounter) save.bossLootClaims[encounter]?.shift();
  game.found.shift();
  if (!game.found.length) finishFound();
  checkpoint("saque coletado");
  return true;
}
// comida, água, kit e antibiótico podem ser usados na hora (gasta 1; o resto continua oferecido)
function canUseFound(e) { return !!e && (e.type === "food" || e.type === "water" || e.type === "med" || e.type === "anti"); }
function useFound() {
  const e = game.found && game.found[0];
  if (!canUseFound(e)) return;
  if (!fmFoundEventValid()) return;
  if (e.type === "food") {
    if (player.hunger >= 100) { toast("Sem fome"); return; }
    const q = e.q || "comum";
    player.hunger = Math.min(100, player.hunger + FOOD_Q[q].hunger);
    if (q === "fresca") { player.hp = Math.min(player.maxHp, player.hp + 5); toast("Comida fresca! (+5 de vida)"); }
    else if (q === "podre") { if (Math.random() < 0.5) { addInfection(null, 2.5); toast("Estava estragada... a infecção subiu"); } else toast("Comida estragada (sacia pouco)"); }
    else toast("Você comeu");
    stat("foodEaten");
  } else if (e.type === "water") {
    if (player.thirst >= 100) { toast("Sem sede"); return; }
    player.thirst = Math.min(100, player.thirst + 40); toast("Você bebeu"); stat("foodEaten");
  } else if (e.type === "med") {
    if (player.hp >= player.maxHp) { toast("Vida cheia"); return; }
    player.hp = Math.min(player.maxHp, player.hp + 40 * (1 + profVal("med"))); toast("Você usou o kit médico");
  } else {
    if (!player.infect) { toast("Você não está infectado"); return; }
    player.infect = Math.max(0, player.infect - 60); player.infWarned = false; toast(`Antibiótico · infecção ${Math.round(player.infect)}%`);
  }
  sfx.pickup(); stat("itemsTaken");
  recordChampionshipLoot(e);
  e.amt--;
  const encounter = !game.foundDrop && game.foundSpot?.bossEncounter;
  const claim = encounter && save.bossLootClaims[encounter];
  if (claim?.[0]) {
    if (e.amt <= 0) claim.shift();
    else claim[0].amt = e.amt;
  }
  if (e.amt <= 0) { game.found.shift(); if (!game.found.length) finishFound(); }
  checkpoint("saque consumido");
}
// Loot recusado permanece como o mesmo item no chão por 10 segundos reais.
const GROUND_LOOT_LIFETIME = 10000;
function removeGroundDrop(drop) {
  if (!game.groundDrops) return;
  const i = game.groundDrops.indexOf(drop);
  if (i >= 0) game.groundDrops.splice(i, 1);
}
function finishFound() {
  if (game.foundDrop) removeGroundDrop(game.foundDrop);
  game.found = null; game.foundDrop = null; game.foundSpot = null;
}
function groundDropsTick(now = performance.now()) {
  if (!game.groundDrops) return;
  game.groundDrops = game.groundDrops.filter(d => d.expiresAt > now && fmEventDropValid(d));
  if (game.foundDrop && (game.foundDrop.expiresAt <= now || !fmEventDropValid(game.foundDrop))) {
    game.found = null; game.foundDrop = null; game.foundSpot = null;
    if (game.menu === "pack") game.menu = null;
    toast("O item deixado no chão desapareceu.");
  }
}
function drawGroundDrops() {
  if (!game.groundDrops) return;
  const now = performance.now();
  for (const d of game.groundDrops) {
    if (d.expiresAt <= now ||
      d.inside !== (game.inside || null) ||
      (!d.inside && (d.cx !== world.cell.cx || d.cy !== world.cell.cy)) ||
      !inView(d.x - 40, d.y - 40, 80, 80)) continue;
    ctx.save();
    ctx.fillStyle = "rgba(20,19,11,0.82)";
    ctx.shadowColor = "#ffd334"; ctx.shadowBlur = 16;
    circle(d.x, d.y, 22);
    ctx.shadowBlur = 0; ctx.lineWidth = 2; ctx.strokeStyle = "#ffd334";
    ctx.beginPath(); ctx.arc(d.x, d.y, 22, 0, Math.PI * 2); ctx.stroke();
    drawEntryIcon(d.entry, d.x, d.y - 4, 0.45);
    ctx.restore();
    hudT(Math.ceil((d.expiresAt - now) / 1000) + "s", d.x, d.y + 34, 12, "#ffe07e", "center", true);
  }
}
function declineFound() {
  if (!game.found || !game.found.length) return;
  if (!fmFoundEventValid()) return;
  const e = game.found.shift();
  const encounter = !game.foundDrop && game.foundSpot?.bossEncounter;
  if (encounter) {
    save.bossLootClaims[encounter]?.shift();
    checkpoint("saque de chefe recusado");
  }
  // Se o jogador abriu o item recusado do chão, ele conserva o prazo original.
  if (!game.foundDrop) {
    const spot = game.foundSpot;
    const x = spot ? spot.x + spot.w / 2 : player.x;
    const y = spot ? spot.y + spot.h / 2 : player.y;
    if (!game.groundDrops) game.groundDrops = [];
    game.groundDrops.push({
      kind: "grounddrop", name: entryName(e), entry: e,
      x, y, w: 24, h: 24, inside: game.inside || null,
      cx: world.cell.cx, cy: world.cell.cy,
      ...(spot?.bossEncounter ? { bossEncounter: spot.bossEncounter, bossId: spot.bossId, bug: !!BOSSES[spot.bossId]?.bug } : {}),
      expiresAt: performance.now() + GROUND_LOOT_LIFETIME
    });
    toast("Item recusado: 10 segundos para recolher no chão.");
  }
  if (!game.found.length) {
    game.found = null; game.foundDrop = null; game.foundSpot = null;
  }
}
function takeAllFound() { while (game.found && acceptFound()); }
function openPackFromFound() {
  if (!game.found) return;
  game.menu = "pack";
  mouse.down = false;
}
function foundKey(k) {
  if (k === "enter" || k === "e" || k === "y" || k === "s") acceptFound();
  else if (k === "c" && canUseFound(game.found[0])) useFound();
  else if (k === "n" || k === "escape" || k === "q") declineFound();
  else if (k === "t") takeAllFound();
  else if (k === "b" && game.found[0]) openPackFromFound();
}
// Painel de saque inspirado na interface marrom/desgastada; o mundo continua
// visível fora dele. A arte é gerada uma vez para não pesar no jogo.
// Janela totalmente transparente: desenha só a moldura, sem qualquer fundo.
let foundPanelSkin = null;
function drawFoundPanelSkin(x, y, w, h) {
  if (!foundPanelSkin || foundPanelSkin.width !== w || foundPanelSkin.height !== h) {
    const surface = document.createElement("canvas");
    surface.width = w; surface.height = h;
    const g = surface.getContext("2d");
    const border = () => {
      const r = 17;
      g.beginPath();
      g.moveTo(r, 2); g.lineTo(w - r, 2);
      g.quadraticCurveTo(w - 2, 2, w - 2, r);
      g.lineTo(w - 2, h - r);
      g.quadraticCurveTo(w - 2, h - 2, w - r, h - 2);
      g.lineTo(r, h - 2);
      g.quadraticCurveTo(2, h - 2, 2, h - r);
      g.lineTo(2, r); g.quadraticCurveTo(2, 2, r, 2);
      g.closePath();
    };
    // NÃO usar fill/gradient/overlay aqui: canvas começa com alpha=0.
    // O cenário deve aparecer 100% através de toda a área interna.
    g.save();
    border(); g.lineWidth = 4; g.strokeStyle = "#bd612d"; g.stroke();
    g.translate(3, 3);
    border(); g.lineWidth = 1.5; g.strokeStyle = "rgba(250,172,83,0.60)"; g.stroke();
    g.restore();
    // Separador discreto, sem faixa opaca atrás do título.
    g.beginPath(); g.moveTo(10, 36); g.lineTo(w - 10, 36);
    g.lineWidth = 1; g.strokeStyle = "rgba(210,110,52,0.8)"; g.stroke();
    foundPanelSkin = surface;
  }
  ctx.save();
  ctx.drawImage(foundPanelSkin, x, y);
  ctx.restore();
}
function foundText(text, x, y, size, color, maxWidth, align) {
  ctx.save();
  // Texto direto no canvas final, sem redução ou sombra borrada.
  ctx.font = "bold " + Math.round(size) + "px 'Arial Narrow', Arial, sans-serif";
  ctx.textAlign = align || "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 1;
  ctx.fillStyle = color || "#f1d9b6";
  ctx.fillText(text, Math.round(x), Math.round(y), maxWidth);
  ctx.restore();
}
function foundButton(x, y, w, h, label, action) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.save();
  ctx.shadowColor = "rgba(7,2,0,0.9)"; ctx.shadowBlur = 5; ctx.shadowOffsetY = 3;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, hover ? "#755038" : "#4b3326");
  g.addColorStop(1, hover ? "#51301b" : "#26180f");
  ctx.fillStyle = g; rr(x, y, w, h, 7); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = hover ? "#f3c18a" : "#a27246"; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = "rgba(235,166,105,0.29)"; ctx.lineWidth = 1;
  rr(x + 3, y + 3, w - 6, h - 6, 5); ctx.stroke();
  ctx.restore();
  foundText(label, x + w / 2, y + h / 2 + 1, Math.min(22, Math.max(13, Math.round(h * 0.53))), "#f3ddc1", w - 10);
  regClick(x, y, w, h, action);
}
// Mochila vetorial baseada no ícone enviado: sem fundo branco e clicável.
function foundBackpack(x, y, size) {
  const hover = mouse.x >= x - 7 && mouse.x <= x + size + 7 &&
    mouse.y >= y - 7 && mouse.y <= y + size * 1.15 + 7;
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 72, size / 72);
  ctx.shadowColor = hover ? "#d77b36" : "rgba(0,0,0,0.8)";
  ctx.shadowBlur = hover ? 11 : 4; ctx.shadowOffsetY = 2;
  ctx.strokeStyle = hover ? "#ffdbad" : "#f2dbc2";
  ctx.fillStyle = "#100b08"; ctx.lineWidth = 3;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  // Alça
  ctx.beginPath(); ctx.arc(36, 16, 13, Math.PI, Math.PI * 2); ctx.stroke();
  // Bolsos laterais
  ctx.beginPath(); ctx.moveTo(12, 35); ctx.quadraticCurveTo(3, 37, 3, 47);
  ctx.lineTo(3, 66); ctx.quadraticCurveTo(3, 72, 12, 71); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(60, 35); ctx.quadraticCurveTo(69, 37, 69, 47);
  ctx.lineTo(69, 66); ctx.quadraticCurveTo(69, 72, 60, 71); ctx.closePath(); ctx.fill(); ctx.stroke();
  // Corpo
  ctx.beginPath(); ctx.moveTo(20, 18); ctx.lineTo(52, 18);
  ctx.quadraticCurveTo(62, 18, 62, 32); ctx.lineTo(62, 72);
  ctx.quadraticCurveTo(62, 80, 54, 80); ctx.lineTo(18, 80);
  ctx.quadraticCurveTo(10, 80, 10, 72); ctx.lineTo(10, 32);
  ctx.quadraticCurveTo(10, 18, 20, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
  // Tampa e bolso frontal
  ctx.beginPath(); ctx.moveTo(21, 19); ctx.lineTo(51, 19);
  ctx.quadraticCurveTo(57, 19, 57, 27); ctx.lineTo(54, 43);
  ctx.quadraticCurveTo(53, 48, 46, 48); ctx.lineTo(26, 48);
  ctx.quadraticCurveTo(19, 48, 18, 43); ctx.lineTo(15, 27);
  ctx.quadraticCurveTo(15, 19, 21, 19); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(19, 53, 34, 23, 10); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(24, 54); ctx.lineTo(24, 61); ctx.stroke();
  ctx.restore();
  regClick(x - 7, y - 7, size + 14, size * 1.15 + 14, openPackFromFound);
}
// Reduz a janela inteira em 40% mantendo proporções, conteúdo e ações.
// A renderização usa coordenadas virtuais; os cliques são convertidos de volta
// ao canvas real para preservar SIM, NÃO e mochila após o redimensionamento.
// Janela de saque compacta: desenhada na resolução final (sem ctx.scale).
// O texto e as hitboxes dos botões permanecem nítidos e alinhados.
function foundScrapValue(entry) {
  const { type } = entry;
  const item = entry.inst ?? entry.im ?? { id: entry.ammo ?? entry.id ?? entry.q ?? "comum" };
  if (item.tokenBound || item.validadeDias || itemSaleLocked(item, type)) return 0;

  switch (type) {
    case "weapon": return weaponSellPrice(item);
    case "implant": return IMP[item.id] ? implantSellPrice(item) : 0;
    case "vest": return VESTS[entry.idx] ? vestSellPrice(entry.idx, 100, { armor: entry.mcArmor || 0 }) : 0;
    case "mat": return entry.id !== "reset_stats" && MATS[entry.id] ? Math.round(matSellPrice(entry.id) * entry.amt) : 0;
    case "ammo": return AMMO[entry.ammo] && entry.amt > 0 ? Math.max(1, Math.round(ammoSellPrice(entry.ammo) * entry.amt)) : 0;
    case "food": return (JUNK_CONS[entry.q || "comum"] || 0) * entry.amt;
    case "water":
    case "med":
    case "anti": return JUNK_CONS[type] * entry.amt;
    default: return 0;
  }
}
function drawFound() {
  if (!game.found || !game.found.length) return;
  const e = game.found[0];
  const scrap = foundScrapValue(e);
  const w = 287, h = 210;
  const x = Math.round((W - w) / 2), y = Math.round((H - h) / 2);
  const wd = e.type === "weapon" ? WDEF[e.inst.id] : null;
  // Apenas bloqueia cliques atrás da janela; não pinta o cenário.
  regClick(0, 0, W, H, () => {});
  drawFoundPanelSkin(x, y, w, h);
  foundText("ITEM ENCONTRADO", x + w / 2, y + 17, 14, "#efd4ab", w - 113);
  foundText("em: " + game.foundSrc, x + w - 10, y + 17, 8, "#dcc1a7", 65, "right");
  foundText(entryName(e), x + w / 2, y + 47, 12, foundRarity(e)?.color || "#f4dcc1", w - 18);
  const usable = canUseFound(e);
  foundText(usable ? "Pegar ou consumir agora?" : "Quer pegar?", x + w / 2, y + 62, 10, "#f4dcc1", w - 18);

  // Item central sem placa/fundo escuro: cenário visível através do painel.
  const pulse = 1 + Math.sin(performance.now() / 300) * 0.018;
  const cx = x + w / 2, cy = y + 107;
  if (scrap > 0) foundText("Ferro-Velho · " + bankMoney(scrap), cx, y + 77, 10, "#e5b866", w - 20);
  if (wd) drawWeaponSide(wd, cx, cy, 0.81 * pulse);
  else drawEntryIcon(e, cx, cy, 0.77 * pulse);

  let info = "";
  if (wd) {
    info = RARITY[wd.rar].name + " · " + CAT_LABEL[wd.cat] + " · Dano " + wd.dmg +
      (wd.pellets ? " x" + wd.pellets : "") +
      " · " + weaponAmmoName(wd);
  } else if (e.type === "mat") info = MATS[e.id]?.description || (MATS[e.id]?.blueprint ? "Lendário · Blueprint de fabricação" : "Material de criação e melhoria");
  else if (e.type === "implant") info = implantDesc(e.im);
  else if (e.type === "food") info = "Alimento encontrado";
  else if (e.type === "ammo") info = "Munição: " + e.ammo;
  else if (e.type === "credit") info = "Créditos encontrados";
  if (info) foundText(info, cx, y + 148, 9, wd ? rarColor(wd) : "#dbc19d", w - 20);
  if (wd && !canUse(wd))
    foundText("Exige: " + reqText(wd), cx, y + 161, 9, "#ff9478", w - 20);

  const by = y + h - 44;
  if (usable) {
    foundButton(x + 13, by, 56, 28, "PEGAR", acceptFound);
    foundButton(x + 74, by, 54, 28, "NÃO", declineFound);
    foundButton(x + 133, by, 88, 28, "CONSUMIR", useFound);
  } else {
    foundButton(x + 13, by, 87, 28, "SIM", acceptFound);
    foundButton(x + 106, by, 87, 28, "NÃO", declineFound);
  }
  foundBackpack(x + w - 56, by - 8, 34);
  const more = game.found.length - 1;
  foundText("ENTER: PEGAR · ESC: RECUSAR · B: MOCHILA" +
    (usable ? " · C: CONSUMIR" : "") +
    (more ? " · T: TUDO (" + (more + 1) + ")" : ""),
    cx, y + h - 7, 8, "#d8b99e", w - 14);
  if (game.msgT > 0)
    txt(game.msg, cx, y + h + 20, 12, "#ffd96a", "center", true);
}

// =====================================================================
//  Pausa (Esc)
// =====================================================================
// ---------- Configurações: áudio ambiente e exposição visual ----------
function pauseSettingSlider(label, field, x, y, w, min, max, suffix) {
  const val = Math.max(min, Math.min(max, Number(save[field]) || 0));
  const t = (val - min) / (max - min), line = y + 29;
  txt(label, x, y + 8, 19, "#eee0b9", "left", true);
  txt(suffix === "percent" ? `${Math.round(val * 100)}%` : String(Math.round(val)), x + w, y + 8, 17, "#ffd36c", "right", true);
  ctx.fillStyle = "rgba(19,19,18,.9)";rr(x, line - 5, w, 12, 5);ctx.fill();
  ctx.fillStyle = "#b99544";rr(x, line - 3, w * t, 8, 4);ctx.fill();
  ctx.fillStyle = "#fff4be";circle(x + w * t, line + 1, 9);
  ctx.strokeStyle = "#a68035";ctx.lineWidth = 2;
  ctx.beginPath();ctx.arc(x + w * t,line + 1,9,0,6.283);ctx.stroke();
  regClick(x - 12, line - 18, w + 24, 38, () => {
    game.settingsDrag = {field,x,w,min,max};
    pauseSettingsDrag(mouse.x);
  });
}
function pauseSettingsDrag(x) {
  const d = game.settingsDrag;
  if (!d || !game.settingsOpen) return;
  save[d.field] = Math.round((d.min + Math.max(0, Math.min(1, (x - d.x) / d.w)) * (d.max-d.min)) * 100) / 100;
  if (d.field === "ambientVolume") {
    fmAmbientSetVolume();
    // Permite reativar o ambiente após subir o volume de zero.
    if (save.ambientVolume > 0 && SND.ac) fmAmbientStart();
  }
  persist();
}
function drawPauseSettings() {
  ctx.fillStyle = "rgba(6,8,7,.96)";ctx.fillRect(0,0,W,H);
  txt("ÁUDIO E VÍDEO", W/2, 90, 41, "#e7d5a8", "center", true);
  txt("Configurações pessoais salvas automaticamente", W/2, 123, 13, "#9d9a8b", "center");
  const x=260, w=440;
  pauseSettingSlider("Volume do som ambiente", "ambientVolume", x, 180, w, 0, 1, "percent");
  txt("Trilha de fundo do arquivo Ambiente sond · independente da música", W/2, 245, 13, "#b1a99a", "center");
  pauseSettingSlider("Brilho da imagem", "brightness", x, 293, w, .55, 1.6, "percent");
  txt("Ajusta a luminosidade do cenário sem clarear o HUD ou os menus", W/2, 355, 13, "#b1a99a", "center");
  btn(225,403,240,38,`Efeitos sonoros: ${SND.muted?"desligados":"ligados"}`,()=>{sndMute(!SND.muted);save.muted=SND.muted;persist();});
  btn(500,403,240,38,`Música dinâmica: ${save.music?"ligada":"desligada"}`,()=>{save.music=!save.music;musicSetOn(save.music);persist();});
  btn(W/2-130,465,260,42,"Voltar (Esc)",()=>{game.settingsOpen=false;game.settingsDrag=null;},true);
  txt("Aperte o botão e arraste para regular cada opção",W/2,H-44,13,"#b1a99a","center");
}
function applyGameBrightness() {
  const value = Math.max(.55,Math.min(1.6,Number(save.brightness)||1));
  if (Math.abs(value-1)<.01) return;
  ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);
  if (value>1) {
    ctx.globalCompositeOperation="screen";
    ctx.fillStyle=`rgba(255,238,205,${Math.min(.35,(value-1)*.48)})`;
  } else {
    ctx.globalCompositeOperation="source-over";
    ctx.fillStyle=`rgba(6,7,10,${Math.min(.54,(1-value)*.86)})`;
  }
  ctx.fillRect(0,0,W,H);ctx.restore();
}
function togglePause() {
  game.paused = !game.paused;
  if (!game.paused) { game.settingsOpen = false; game.settingsDrag = null; }
  mouse.down = false;
}
function drawPause() {
  if (game.settingsOpen) { drawPauseSettings(); return; }
  uiBackdrop(0.82);
  txt("PAUSADO", W / 2, 100, 46, "#f2eedc", "center", true);
  txt(`${playerName()}${prof() ? ` · ${prof().name}` : ""}`, W / 2, 124, 14, "#ffd96a", "center", true);
  txt("Boneco: novo", W / 2 - 200, 113, 16, "#e5e0c8", "center", true);
  const ago = game.lastSave ? Math.round((performance.now() - game.lastSave) / 1000) : null;
  txt(ago == null ? "ainda não salvou nesta sessão" : ago < 3 ? "salvo agora!" : `último checkpoint: há ${ago < 60 ? `${ago}s` : `${Math.floor(ago / 60)} min`}`, W / 2 - 200, 164, 10, ago != null && ago < 3 ? "#8fe08a" : "rgba(229,224,200,0.55)", "center");
  txt(`${clockText()} · Área ${world.cell.code} (${REGIONS[world.cell.tier].name}) · ${game.kills} abates`, W / 2, 140, 14, "#a9a58f", "center");
  let buttonY = 149;
  function pauseButton(label, action, highlight = false) {
    btn(W / 2 - 108, buttonY, 216, 24, label, action, highlight);
    buttonY += 28;
  }
  pauseButton("Continuar (Esc)", togglePause, true);
  pauseButton("Salvar progresso", manualSave);
  pauseButton("Missões", () => { game.paused = false; game.menu = "missions"; game.cur = 0; game.atBase = inSafe(); }, true);
  pauseButton("Objetivos", () => { game.paused = false; game.menu = "obj"; game.oscroll = 0; });
  pauseButton("Amigos", openFriends);
  pauseButton("Mensagens" + (inboxUnread() ? " · " + inboxUnread() : ""), openMessages);
  pauseButton(`Som: ${SND.muted ? "desligado" : "ligado"}`, () => { sndMute(!SND.muted); save.muted = SND.muted; persist(); });
  pauseButton(`Música: ${save.music ? "ligada" : "desligada"}`, () => { save.music = !save.music; musicSetOn(save.music); persist(); });
  pauseButton("Áudio, ambiente e brilho", () => { game.settingsOpen = true; game.settingsDrag = null; });
  pauseButton(`Gráficos: ${(GFX_Q[save.gfx] || "").split(" ")[0]}`, () => gfxSetQuality(((save.gfx || 0) + 2) % 3));
  pauseButton(`HUD: ${save.hud === 1 ? "compacto" : "completo"}`, () => { save.hud = save.hud === 1 ? 0 : 1; persist(); });
  pauseButton(`Cor da mira · ${FM_AIM_COLORS[save.aimColor || 0][0]}`, cycleAimColor);
  pauseButton(NATIVE ? "Salvar e sair do jogo" : "Salvar e sair", saveAndQuit, true);
  // missões ativas direto na pausa
  const mx = 640, my = 330;
  txt(`MISSÕES ATIVAS (${save.missions.length}/3)`, mx, my, 12, "#ffd96a", "left", true);
  if (!save.missions.length) txt("Nenhuma. Pegue missões no quadro de um posto seguro.", mx, my + 22, 12, "#a9a58f", "left", false, 290);
  save.missions.forEach((m, i) => {
    const done = m.progress >= m.target, y = my + 14 + i * 50;
    ctx.fillStyle = "rgba(0,0,0,0.35)"; rr(mx, y, 290, 44, 6); ctx.fill();
    if (done) { ctx.strokeStyle = "#6fae4f"; ctx.lineWidth = 1.5; ctx.stroke(); }
    txt(missionText(m), mx + 8, y + 18, 12, done ? "#6fae4f" : "#e5e0c8", "left", true, 274);
    const f = Math.min(1, m.progress / m.target);
    ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(mx + 8, y + 28, 150, 6);
    ctx.fillStyle = done ? "#6fae4f" : "#ffd96a"; ctx.fillRect(mx + 8, y + 28, 150 * f, 6);
    txt(done ? "entregar no posto" : `${Math.min(m.progress, m.target)}/${m.target}`, mx + 282, y + 35, 10, done ? "#6fae4f" : "#a9a58f", "right", true);
  });
  txt(GFX.on ? (save.gfx >= 2 ? "luz, sombras, brilho e clima" : "luz, sombras e clima, sem brilho") : GFX.failed ? "WebGL indisponível neste PC" : "modo antigo, mais leve", W / 2 - 200, 274, 11, "rgba(229,224,200,0.55)", "center");
  txt("Créditos: armas extras do pacote \"2D Guns\" de Kay Lousberg (OpenGameArt.org, CC0)", W / 2, H - 14, 11, "rgba(229,224,200,0.45)", "center");
  txt("WASD andar · Shift correr · mouse mirar e atacar · 1 2 3 / roda trocar arma · R recarregar · E usar · K lanterna · B mochila · M mapa · N cidade · Enter chat",
    W / 2, 498, 12, "rgba(229,224,200,0.6)", "center", false, W - 60);
}

// =====================================================================
//  Mochila (B): 3 armas equipadas + 14–30 espaços por nível
// =====================================================================
const PACK_COLS = 6;
function packSel() { game.inv = game.inv || { sel: 0 }; return game.inv; }
function selItem(s) { return s < SLOT_N ? player.slots[s] : player.pack[s - SLOT_N]; }
function packMove(dx, dy) {
  const inv = packSel(); let s = inv.sel;
  if (s < SLOT_N) {
    if (dx) s = clamp(s + dx, 0, SLOT_N - 1);
    if (dy > 0) s = SLOT_N + Math.min(PACK_COLS - 1, Math.round(s * 2));
  } else {
    const i = s - SLOT_N, col = i % PACK_COLS, row = Math.floor(i / PACK_COLS);
    if (dx) s = SLOT_N + row * PACK_COLS + clamp(col + dx, 0, PACK_COLS - 1);
    if (dy < 0) s = row === 0 ? Math.min(SLOT_N - 1, Math.round(col / 2)) : s - PACK_COLS;
    if (dy > 0 && (row + 1) * PACK_COLS < packCapacity()) s += PACK_COLS;
  }
  inv.sel = s;
}
function equipTo(slot) {
  const inv = packSel(), it = selItem(inv.sel);
  if (!it || it.kind !== "weapon") return;
  if (itemSaleLocked(it) || itemSaleLocked(player.slots[slot])) return;
  if (!fmGifts.ready(it, () => { if (selItem(packSel().sel) === it) equipTo(slot); })) return;
  if (inv.sel < SLOT_N) { // troca a ordem dos slots
    const t = player.slots[slot]; player.slots[slot] = it; player.slots[inv.sel] = t; inv.sel = slot;
  } else {
    const pi = inv.sel - SLOT_N, old = player.slots[slot];
    player.slots[slot] = it;
    if (old) player.pack[pi] = old; else player.pack.splice(pi, 1);
    toast(`${instName(it)} equipada no slot ${slot + 1}`);
  }
  player.reloading = 0;
}
function packAct() {
  const inv = packSel(), it = selItem(inv.sel);
  if (!it || itemSaleLocked(it)) return;
  if (inv.sel < SLOT_N) {
    if (packUsed() >= packCapacity()) { toast("Mochila cheia"); return; }
    player.pack.push(it); player.slots[inv.sel] = null; player.reloading = 0;
    toast(`${instName(it)} guardada na mochila`);
  } else if (it.kind === "weapon") {
    const e = player.slots.indexOf(null);
    equipTo(e >= 0 ? e : player.cur);
  } else if (it.kind === "vest") equipPackedVest(it);
  else if (it.id === "trindade_eterna") INV.confirm = { trindade: it, name: "Trindade · 100 anos" };
  else if (it.id === "token_loja") INV.confirm = { token: it, name: "Token da Loja" };
  else if (it.id === "reset_stats") toast("Arraste o cartão até o personagem para resetar os atributos.");
  else toast(MATS[it.id].cashProtection ? safeDescription(it.id) + " Basta carregar na mochila." : "Materiais ficam na mochila até você usar na oficina");
}
function packDiscard() {
  const inv = packSel(), it = selItem(inv.sel);
  if (!it) return;
  requestInventoryDiscard({ area: "pack", type: it.kind, item: it });
}
function packKey(k) {
  if (k === "a" || k === "arrowleft") packMove(-1, 0);
  else if (k === "d" || k === "arrowright") packMove(1, 0);
  else if (k === "w" || k === "arrowup") packMove(0, -1);
  else if (k === "s" || k === "arrowdown") packMove(0, 1);
  else if (k === "enter") packAct();
  else if (k === "x" || k === "delete") packDiscard();
  else if (k === "v") cycleVest();
  else if (k === "1" || k === "2" || k === "3") equipTo(parseInt(k, 10) - 1);
}
function drawItemCell(it, x, y, w, h, sel, label) {
  uiCell(x, y, w, h, sel, false, false);
  if (label) txt(label, x + 6, y + 13, 10, "#a9a58f", "left", true);
  if (!it) return;
  if (it.kind === "weapon") {
    const d = WDEF[it.id];
    const rarity = weaponDisplayRarity(d);
    if (rarity !== RARITY[0]) drawEquipmentRarity(x + 2, y + 2, w - 4, h - 4, rarity,
      d.id === "trovao" || d.id === "vingador");
    drawWeaponSide(d, x + w / 2, y + h / 2 - 4, Math.min(0.55, (w - 12) / 125));
    txt(d.short || d.name, x + w / 2, y + h - 8, 10, rarity.color, "center", true, w - 8);
    const s = upSum(it);
    if (s) txt(`+${s}`, x + w - 6, y + 13, 10, "#ffd96a", "right", true);
  } else if (it.kind === "vest") {
    drawVestIcon(it.id, x + w / 2, y + h / 2, Math.min(w, h) / 70);
  } else {
    drawMatIcon(it.id, x + w / 2, y + h / 2 - 6, 0.6);
    txt(`${it.qty}x`, x + w - 6, y + 13, 10, "#ffd96a", "right", true);
    txt(MATS[it.id].name, x + w / 2, y + h - 8, 9, MATS[it.id].blueprint ? "#e6bd55" : "#e5e0c8", "center", false, w - 8);
  }
}
function drawAmmoCell(st, x, y, w, h) {
  ctx.fillStyle = "#1e1d16"; rr(x, y, w, h, 5); ctx.fill();
  ctx.strokeStyle = "#5a4a2a"; ctx.lineWidth = 1; ctx.stroke();
  drawEntryIcon({ type: "ammo", ammo: st.t }, x + w / 2, y + 26, 0.55);
  txt(`${st.n} balas`, x + w / 2, y + h - 6, 11, "#e0d8a0", "center", true);
  ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(x + 6, y + h - 22, w - 12, 3);
  ctx.fillStyle = "#c9a040"; ctx.fillRect(x + 6, y + h - 22, (w - 12) * (st.n / AMMO_STACK), 3);
}
function drawPack() {
  const inv = packSel();
  menuFrame("Mochila", `Armas equipadas: ${player.slots.filter(Boolean).length}/${SLOT_N}  ·  Mochila: ${packUsed()}/${packCapacity()}  ·  $${game.money}`);
  for (let i = 0; i < SLOT_N; i++) {
    const x = 40 + i * 182, y = 92;
    drawItemCell(player.slots[i], x, y, 174, 92, inv.sel === i, `SLOT ${i + 1}${player.cur === i ? " · NA MÃO" : ""}`);
    rowClick(x, y, 174, 92, inv.sel === i, () => { inv.sel = i; }, packAct);
  }
  txt("Mochila", 40, 204, 13, "#e5e0c8", "left", true);
  txt(`munição: 1 espaço a cada ${AMMO_STACK.toLocaleString("pt-BR")} balas`, 580, 204, 10, "#a9a58f", "right");
  const stacks = [];
  for (const t of Object.keys(AMMO)) { let r = player.reserve[t] || 0; while (r > 0) { stacks.push({ t, n: Math.min(AMMO_STACK, r) }); r -= AMMO_STACK; } }
  for (let i = 0; i < PACK_MAX; i++) {
    const x = 40 + (i % PACK_COLS) * 90, y = 212 + Math.floor(i / PACK_COLS) * 54, s = SLOT_N + i;
    const unlocked = i < packCapacity();
    if (i >= player.pack.length && i < player.pack.length + stacks.length) {
      drawAmmoCell(stacks[i - player.pack.length], x, y, 86, 49); continue;
    }
    drawItemCell(player.pack[i], x, y, 86, 49, inv.sel === s);
    if (!unlocked && !player.pack[i]) {
      ctx.fillStyle = "rgba(5,5,5,0.70)"; ctx.fillRect(x + 2, y + 2, 82, 45);
      txt("NÍVEL " + packSlotUnlockLevel(i), x + 43, y + 27, 9, "#918778", "center");
    } else rowClick(x, y, 86, 49, inv.sel === s, () => { inv.sel = s; }, packAct);
  }
  const it = selItem(inv.sel), px = 600, pw = 320;
  ctx.fillStyle = "rgba(0,0,0,0.25)"; rr(px - 10, 92, pw + 20, 410, 8); ctx.fill();
  if (it && it.kind === "weapon") weaponDetail(WDEF[it.id], it, px, 100, pw);
  else if (it) {
    drawMatIcon(it.id, px + pw / 2, 160, 1.6);
    txt(MATS[it.id].name, px, 250, 18, "#f2eedc", "left", true);
    txt(`Quantidade: ${it.qty}`, px, 274, 13, "#c9c4ad");
    txt(MATS[it.id].cashProtection ? safeDescription(it.id) : "Usado na oficina dos postos para criar", px, 300, 12, "#a9a58f", "left", false, pw);
    txt(MATS[it.id].cashProtection ? "Na mochila; vale o maior cofre. Reutilizável." : "armas especiais e melhorar as suas.", px, 316, 12, "#a9a58f", "left", false, pw);
  } else txt("Espaço vazio", px + pw / 2, 280, 15, "#6d6a58", "center");
  const ammoTxt = Object.keys(AMMO).filter((t) => player.reserve[t] > 0).map((t) => `${t}: ${player.reserve[t]}`).join(" · ") || "sem munição de reserva";
  const Q = player.foodQ;
  txt(`Comida ${player.food} (fresca ${Q.fresca} · comum ${Q.comum} · estragada ${Q.podre}) · Água ${player.water} · Kit ${player.med} · Antibiótico ${player.anti} · Implantes guardados ${player.bag.length}`, 40, 518, 12, "#c9c4ad", "left", true, 540);
  // colete equipado (V troca entre os que você tem)
  const nv = save.vestsOwned.filter(Boolean).length;
  ctx.fillStyle = "rgba(0,0,0,0.35)"; rr(590, 508, 340, 42, 6); ctx.fill();
  if (save.vest >= 0) {
    const condition = vestDurDisplay();
    drawVestIcon(save.vest, 614, 529, 0.62);
    txt(`${vestDefinition(save.vest).name} · ${condition.text}`, 640, 525, 13, condition.color, "left", true, 280);
    txt(vestEff() ? vestText(vestDefinition(save.vest), vestUpgrade()) : "Sem proteção ou bônus · conserte na oficina", 640, 542, 10, "#a9a58f", "left", false, 280);
  }
  else txt("Sem colete", 604, 534, 13, "#6d6a58", "left", true);
  txt(`V: trocar (${nv})`, 922, 524, 10, "#ffd96a", "right", true);
  regClick(590, 508, 340, 42, cycleVest);
  txt(`Munição: ${ammoTxt}`, 40, 538, 12, "#a9a58f", "left", false, 880);
  hint("Setas/WASD escolhem · Enter equipa ou guarda · 1 2 3 põe no slot · X descarta · V troca colete · B ou Esc fecha");
}

// =====================================================================
//  Baú da base: guarda armas e materiais para sempre
// =====================================================================
function myList() {
  const out = [];
  player.slots.forEach((it, i) => { if (it) out.push({ it, where: "slot", i }); });
  player.pack.forEach((it, i) => out.push({ it, where: "pack", i }));
  return out;
}
function fmStashStoredClothing(id) {
  return save.vault.some((v) => v && v.kind === "clothing" && v.id === id && !v.passInstance);
}
function fmStashInventoryCapacity() {
  return fmBackpackBase(player.level);
}
function fmStashItemEquipped(entry) {
  if (entry.type === "weapon") return player.slots.includes(entry.item);
  if (entry.type === "implant") return save.installed.includes(entry.item);
  if (entry.type === "vest") return entry.area !== "pack" && save.vest === entry.item.i;
  if (entry.type !== "clothing") return false;
  if (entry.item.kind === "pack") return save.clothing.pack === entry.item.id &&
    save.passBackpackEquipped === (entry.item.passInstance ?? null);
  return save.clothing?.[entry.item.kind] === entry.item.id;
}
function fmStashAllEntries() {
  const out = invPackEntries().filter(entry => entry?.item && !(entry.type === "supply" && entry.item.id === "food"));
  for (const id of ["fresca", "comum", "podre"]) {
    const qty = Math.floor(Number(player.foodQ?.[id]) || 0);
    if (qty > 0) out.push({ area: "food", type: "food", item: { id, qty } });
  }
  return out.filter(
    (entry) => !fmStashItemEquipped(entry) && !(entry.type === "clothing" && !entry.item.passInstance && fmStashStoredClothing(entry.item.id)),
  );
}
function fmStashEntries(entries = fmStashAllEntries()) {
  const pageSize = fmStashInventoryCapacity();
  const page = Math.min(game.fmStashInventoryPage || 0, Math.max(0, Math.ceil(entries.length / pageSize) - 1));
  return entries.slice(page * pageSize, (page + 1) * pageSize);
}
function fmStashItemTitle(it) {
  if (!it) return "";
  if (it.kind === "weapon") return instName(it);
  if (it.kind === "mat") return (MATS[it.id]?.name || it.id) + " ×" + (it.qty || 1);
  if (it.kind === "ammo") return "Munição " + it.id + " ×" + it.qty;
  if (it.kind === "implant") return IMP[it.id]?.name || "Implante";
  if (it.kind === "vest") return VESTS[it.id]?.name || "Colete";
  if (it.kind === "clothing") return CLOTHING_BY_ID[it.id]?.name || "Roupa";
  if (it.kind === "food")
    return (
      ({ fresca: "Comida fresca", comum: "Comida em lata", podre: "Comida estragada" }[it.id] || "Comida") +
      " ×" +
      it.qty
    );
  return ({ water: "Água", med: "Kit médico", anti: "Antibiótico" }[it.kind] || it.kind) + " ×" + (it.qty || 1);
}
function fmStashSourceTitle(z) {
  if (!z) return "";
  if (z.type === "weapon") return instName(z.item);
  if (z.type === "mat") return fmStashItemTitle(z.item);
  if (z.type === "ammo") return "Munição " + z.item.t + " ×" + z.item.n;
  if (z.type === "implant") return IMP[z.item.id]?.name || "Implante";
  if (z.type === "vest") return vestDefinition(z.item.id ?? z.item.i)?.name || "Colete";
  if (z.type === "clothing") return z.item.name || "Roupa";
  if (z.type === "food") return fmStashItemTitle({ kind: "food", ...z.item });
  if (z.type === "supply") return fmStashItemTitle({ kind: z.item.id, qty: z.item.n });
  return "Item";
}
function fmStashSave() {
  save.run = runSnapshot();
  persist();
}
const FM_VAULT_PAGE_SIZE = 40;
function fmVaultLayout() {
  // Mantém o array de itens compacto para os saves e as operações do Mercado Negro.
  const slots = Array(fmVaultCapacity()).fill(null), pending = [];
  for (const item of save.vault) {
    if (!item) continue;
    const slot = item.fmVaultSlot;
    if (Number.isInteger(slot) && slot >= 0 && slot < slots.length && !slots[slot]) slots[slot] = item;
    else pending.push(item);
  }
  let next = 0;
  for (const item of pending) {
    while (next < slots.length && slots[next]) next++;
    if (next === slots.length) break;
    slots[next++] = item;
  }
  return slots;
}
function fmVaultPin(slots) {
  slots.forEach((item, index) => { if (item) item.fmVaultSlot = index; });
}
function fmVaultDepositRange(slots, at) {
  if (Number.isInteger(at)) return { start: 0, candidates: slots };
  const start = (game.vpage || 0) * FM_VAULT_PAGE_SIZE;
  return { start, candidates: slots.slice(start, start + FM_VAULT_PAGE_SIZE) };
}
function fmSameAmmoStack(a, b) {
  return a?.kind === "ammo" && b?.kind === "ammo" && a.id === b.id;
}
function fmMergeAmmoStack(source, target) {
  const moved = Math.min(source.qty, Math.max(0, AMMO_STACK - target.qty));
  if (!moved) return;
  const tokenQty = Math.min(moved, source.tokenQty || 0);
  target.qty += moved;
  target.tokenQty = (target.tokenQty || 0) + tokenQty;
  source.qty -= moved;
  source.tokenQty = (source.tokenQty || 0) - tokenQty;
}
function fmStashStoreAmmo({ t: id, n }, at, batch = false) {
  const notify = batch ? () => {} : toast;
  if (!fmCanAccessStash()) return;
  const qty = Math.min(AMMO_STACK, n, player.reserve[id] || 0);
  if (qty <= 0) return;
  const tokenQty = Math.min(qty, player.tokenAmmo[id] || 0);
  const source = { kind: "ammo", id, qty, tokenQty };
  const slots = fmVaultLayout();
  const { start, candidates } = fmVaultDepositRange(slots, at);
  if (fmSameAmmoStack(source, slots[at]) && !itemSaleLocked(slots[at])) fmMergeAmmoStack(source, slots[at]);
  if (source.qty && slots[at] !== null) {
    for (const stack of candidates) {
      if (source.qty && !itemSaleLocked(stack) && fmSameAmmoStack(source, stack)) fmMergeAmmoStack(source, stack);
    }
  }
  if (source.qty) {
    const empty = candidates.indexOf(null);
    if (empty >= 0) {
      const place = slots[at] === null ? at : start + empty;
      const item = { ...source };
      slots[place] = item;
      fmVaultPin(slots);
      save.vault.push(item);
      source.qty = source.tokenQty = 0;
    }
  }
  const moved = qty - source.qty;
  if (!moved) {
    notify(Number.isInteger(at) ? "Sem espaço para guardar essa munição no baú." : "Sem espaço para essa munição nesta página do baú.");
    return;
  }
  player.reserve[id] -= moved;
  player.tokenAmmo[id] = (player.tokenAmmo[id] || 0) - (tokenQty - source.tokenQty);
  if (batch) return true;
  game.vside = 0;
  game.vcur = Math.min(game.vcur, Math.max(0, fmStashEntries().length - 1));
  const mensagem = "Guardado: " + fmStashItemTitle({ ...source, qty: moved });
  if (game.fieldShelter && fieldShelterActive()) fieldShelterCheckpoint("depósito no baú pelo abrigo", mensagem);
  else { fmStashSave(); notify(mensagem); }
}
function fmCanAccessStash() {
  return atBase() || fieldShelterActive();
}
function fmStashStore(at, batch = false, entry = null) {
  const notify = batch ? () => {} : toast;
  if (!fmCanAccessStash()) return;
  if (game.fieldShelter && fieldShelterActive() && (game.updateSaving || !fieldShelterClear(game.inside))) return;
  const sourceIndex = game.vcur | 0;
  const z = entry ?? (sourceIndex < fmStashInventoryCapacity() ? fmStashEntries()[sourceIndex] : null);
  if (!z || !z.item) {
    notify("Escolha um item no inventário inferior.");
    return;
  }
  if (inventorySaleLocked(z)) { notify("Destrave o item com Ctrl antes de guardar."); return; }
  if (z.type === "ammo") return fmStashStoreAmmo(z.item, at, batch);
  const slots = fmVaultLayout();
  const { start, candidates } = fmVaultDepositRange(slots, at);
  let obj = null,
    merge = null;
  if (z.area === "pack" || z.type === "weapon" || z.type === "mat") {
    obj = z.item;
    if (z.type === "mat")
      merge = (Number.isInteger(at) ? save.vault : candidates).find(
        (v) =>
          v &&
          v.kind === "mat" &&
          v.id === obj.id && !obj.validadeDias && !v.validadeDias &&
          !itemSaleLocked(v) &&
          !!v.loot === !!obj.loot &&
          !!v.tokenBound === !!obj.tokenBound,
      );
  } else if (z.type === "implant") {
    obj = { ...z.item, kind: "implant" };
  } else if (z.type === "vest") {
    const id = z.item.i;
    const gift = save.giftVests[id];
    if (!save.vestsOwned[id] && !gift) return;
    obj = gift ? { ...gift, kind: "vest", dur: vestDur(id) } : { kind: "vest", id, dur: vestDur(id) };
  } else if (z.type === "clothing") {
    const item = z.item;
    if (item.passInstance) {
      const exemplar = save.passBackpacks[item.passInstance];
      if (!exemplar) return;
      obj = { ...exemplar, kind: "clothing", passInstance: item.passInstance };
    } else if (fmStashStoredClothing(item.id)) {
      notify("Essa peça já está no baú.");
      return;
    } else obj = { kind: "clothing", id: item.id };
  } else if (z.type === "food") {
    const id = z.item.id,
      qty = Math.floor(player.foodQ?.[id] || 0);
    if (qty <= 0) return;
    obj = { kind: "food", id, qty };
  } else if (z.type === "supply") {
    const id = z.item.id,
      qty = Math.floor(player[id] || 0);
    if (!["water", "med", "anti"].includes(id) || qty <= 0) return;
    obj = { kind: id, qty };
  } else {
    notify("Item não reconhecido no inventário.");
    return;
  }
  const empty = candidates.indexOf(null);
  if (!merge && empty < 0) {
    notify(Number.isInteger(at) ? "Baú cheio. Libere mais uma fileira." : "Sem espaço nesta página do baú.");
    return;
  }
  if (z.area === "pack" || z.type === "weapon" || z.type === "mat") {
    const index = player.pack.indexOf(z.item);
    if (index < 0) return;
    player.pack.splice(index, 1);
  } else if (z.type === "implant") {
    const index = player.bag.indexOf(z.item);
    if (index < 0) return;
    player.bag.splice(index, 1);
  } else if (z.type === "vest") {
    const key = z.item.i;
    obj.upgrades = vestUpgrade(key);
    if (obj.validadeDias || isPassVest(obj)) {
      delete save.giftVests[key];
    } else save.vestsOwned[obj.id] = false;
    delete save.vestDur[key];
    delete save.vestUpgrades[key];
  } else if (z.type === "food") {
    player.foodQ[obj.id] = Math.max(0, (player.foodQ[obj.id] || 0) - obj.qty);
    player.food = Math.max(0, (player.food || 0) - obj.qty);
  } else if (z.type === "supply") {
    player[obj.kind] = Math.max(0, (player[obj.kind] || 0) - obj.qty);
  } else if (z.type === "clothing" && obj.passInstance) {
    delete save.passBackpacks[obj.passInstance];
  }
  if (merge) merge.qty += obj.qty;
  else {
    const place = slots[at] === null ? at : start + empty;
    slots[place] = obj;
    fmVaultPin(slots);
    save.vault.push(obj);
  }
  if (batch) return true;
  game.vside = 0;
  game.vcur = Math.min(game.vcur, Math.max(0, fmStashEntries().length - 1));
  const message = "Guardado: " + fmStashItemTitle(obj);
  if (game.fieldShelter && fieldShelterActive()) fieldShelterCheckpoint("depósito no baú pelo abrigo", message);
  else { fmStashSave(); notify(message); }
}
function fmStashWithdraw(index, batch = false) {
  if (!fmCanAccessStash()) return;
  if (fieldShelterActive() && (game.updateSaving || !fieldShelterClear(game.inside))) return;
  index = Number.isInteger(index) ? index : game.vcur | 0;
  const slots = fmVaultLayout(), stored = slots[index];
  if (!stored) {
    toast("Selecione um item do baú.");
    return;
  }
  if (itemSaleLocked(stored)) { toast("Destrave o item com Ctrl antes de retirar."); return; }
  const obj = { ...stored };
  delete obj.fmVaultSlot;
  const duplicateVest = obj.kind === "vest" && !obj.validadeDias && !isPassVest(obj) && save.vestsOwned[obj.id];
  const materialStack =
    obj.kind === "mat" &&
    player.pack.find(
      (item) =>
        item.kind === "mat" &&
        item.id === obj.id && !obj.validadeDias && !item.validadeDias &&
        !itemSaleLocked(item) &&
        !!item.loot === !!obj.loot &&
        !!item.tokenBound === !!obj.tokenBound,
    );
  const usesPhysicalSpace = duplicateVest || ["weapon", "mat", "ammo"].includes(obj.kind);
  const existingSupply = (obj.kind === "food" && player.food > 0) ||
    (["water", "med", "anti"].includes(obj.kind) && player[obj.kind] > 0);
  if (!usesPhysicalSpace && !existingSupply && packUsed() >= packCapacity()) {
    toast("Inventário e mochila cheios. Guarde um item para liberar espaço.");
    return;
  }
  if (obj.kind === "weapon") {
    if (obj.validadeDias && packUsed() < packCapacity()) player.pack.push(obj);
    else if (obj.validadeDias || !addWeapon(obj)) {
      toast("Inventário cheio.");
      return;
    }
  } else if (obj.kind === "mat") {
    if (materialStack) materialStack.qty += obj.qty;
    else {
      if (packUsed() >= packCapacity()) {
        toast("Inventário cheio.");
        return;
      }
      player.pack.push(obj);
    }
  } else if (obj.kind === "ammo") {
    if (ammoRoom(obj.id) < obj.qty) {
      toast("Sem espaço para essa munição.");
      return;
    }
    player.reserve[obj.id] = (player.reserve[obj.id] || 0) + obj.qty;
    player.tokenAmmo[obj.id] = (player.tokenAmmo[obj.id] || 0) + Math.min(obj.qty, obj.tokenQty || 0);
  } else if (duplicateVest) {
    if (packUsed() >= packCapacity()) { toast("Inventário e mochila cheios."); return; }
    player.pack.push(obj);
  } else if (obj.kind === "implant") {
    if (player.bag.length >= BAG_MAX) {
      toast("Mochila de implantes cheia.");
      return;
    }
    const im = { ...obj };
    delete im.kind;
    player.bag.push(im);
  } else if (obj.kind === "vest") {
    if (!VESTS[obj.id]) return;
    if (obj.validadeDias || isPassVest(obj)) {
      const key = Math.max(10000, ...Object.keys(save.giftVests).map(Number)) + 1;
      save.giftVests[key] = { ...obj, i: key };
      save.vestDur[key] = obj.dur ?? 100;
      save.vestUpgrades[key] = cleanVestUpgrade(obj.upgrades);
    } else {
      save.vestsOwned[obj.id] = true;
      if (Number.isFinite(obj.dur)) save.vestDur[obj.id] = obj.dur;
      if (obj.upgrades) save.vestUpgrades[obj.id] = cleanVestUpgrade(obj.upgrades);
    }
    save.vestDur = save.vestDur || {};
  } else if (obj.kind === "clothing") {
    if (!CLOTHING_BY_ID[obj.id]) return;
    if (obj.passInstance) {
      if (save.passBackpacks[obj.passInstance]) return;
      const { id, passRelease, semTroca } = obj;
      save.passBackpacks[obj.passInstance] = { id, passRelease, semTroca };
    } else if (CLOTHING_BY_ID[obj.id].kind === "pack") save.clothesOwned[obj.id] = true;
  } else if (obj.kind === "food") {
    if (!["fresca", "comum", "podre"].includes(obj.id)) return;
    player.foodQ[obj.id] = (player.foodQ[obj.id] || 0) + obj.qty;
    player.food += obj.qty;
  } else if (["water", "med", "anti"].includes(obj.kind)) {
    player[obj.kind] = (player[obj.kind] || 0) + obj.qty;
  } else {
    toast("Tipo de item inválido.");
    return;
  }
  const name = fmStashItemTitle(obj);
  slots[index] = null;
  fmVaultPin(slots);
  save.vault.splice(save.vault.indexOf(stored), 1);
  game.vside = 1;
  game.vcur = index;
  if (batch) return true;
  const message = "Retirado: " + name;
  if (fieldShelterActive()) fieldShelterCheckpoint("retirada do baú pelo abrigo", message);
  else { fmStashSave(); toast(message); }
}
function fmStashDepositAllReady() {
  return fmCanAccessStash() && !game.updateSaving && (!fieldShelterActive() || fieldShelterClear(game.inside));
}

function fmStashDepositAll() {
  if (!fmStashDepositAllReady()) return;
  // Guardar um item pode reorganizar a grade. O lote usa as referências do início.
  const entries = fmStashAllEntries();
  let moved = 0;
  for (const entry of entries.reverse()) {
    if (fmStashStore(undefined, true, entry)) moved++;
  }
  game.fmVaultSelection = null;
  if (!moved) { toast("Nenhum item destravado com espaço nesta página do baú."); return; }
  game.vside = 0;
  game.vcur = 0;
  const page = (game.vpage || 0) + 1;
  const message = moved === 1 ? `1 item guardado na página ${page}.` : `${moved} itens guardados na página ${page}.`;
  if (fieldShelterActive()) return fieldShelterCheckpoint("depósito em lote no baú pelo abrigo", message);
  fmStashSave();
  toast(message);
}

function fmStashWithdrawPage() {
  if (fieldShelterActive() || !fmStashDepositAllReady()) return;
  const page = game.vpage || 0;
  const start = page * FM_VAULT_PAGE_SIZE;
  const slots = fmVaultLayout();
  let moved = 0;
  for (let index = start; index < start + FM_VAULT_PAGE_SIZE; index++) {
    if (slots[index] && !itemSaleLocked(slots[index]) && fmStashWithdraw(index, true)) moved++;
  }
  game.fmVaultSelection = null;
  if (moved) fmStashSave();
  toast(moved ? `${moved} itens retirados da página ${page + 1}.` : "Nenhum item desta página pôde ser retirado.");
}

function vaultMove() {
  if (game.vside === 1) fmStashWithdraw(game.vcur);
  else fmStashStore();
}
function stashKey(key) {
  if (key === "arrowleft" || key === "a") {
    game.vpage = Math.max(0, (game.vpage || 0) - 1);
    return;
  }
  if (key === "arrowright" || key === "d") {
    game.vpage = Math.min(9, (game.vpage || 0) + 1);
    return;
  }
  if (key === "tab") {
    game.vside = game.vside === 0 ? 1 : 0;
    return;
  }
  if (game.vside === 1 && ["w", "arrowup", "s", "arrowdown"].includes(key)) {
    const slots = fmVaultLayout();
    const direction = key === "w" || key === "arrowup" ? -1 : 1;
    for (let i = (game.vcur || 0) + direction; i >= 0 && i < slots.length; i += direction) {
      if (!slots[i]) continue;
      game.vcur = i;
      game.vpage = Math.floor(i / FM_VAULT_PAGE_SIZE);
      break;
    }
    return;
  }
  if (key === "w" || key === "arrowup") game.vcur = Math.max(0, (game.vcur || 0) - 1);
  else if (key === "s" || key === "arrowdown") {
    const limit = Math.min(fmStashEntries().length, fmStashInventoryCapacity());
    game.vcur = Math.max(0, Math.min(limit - 1, (game.vcur || 0) + 1));
  } else if (key === "enter") vaultMove();
}
function drawListItem(it, x, y, w, sel, sub) {
  rowBox(x, y, w, 34, sel);
  if (it.kind === "weapon") { drawWeaponSide(WDEF[it.id], x + 34, y + 17, 0.22); txt(instName(it), x + 70, y + 22, 13, rarColor(WDEF[it.id]), "left", true, w - 160); }
  else { drawMatIcon(it.id, x + 34, y + 17, 0.4); txt(`${it.qty}x ${MATS[it.id].name}`, x + 70, y + 22, 13, "#e5e0c8", "left", true, w - 160); }
  if (sub) txt(sub, x + w - 10, y + 22, 11, "#a9a58f", "right");
}
function fmVaultRows() {
  return Math.max(5, Math.min(50, Math.floor(Number(save.vaultRows) || 5)));
}
function fmVaultCapacity() {
  return fmVaultRows() * 8;
}
function fmVaultRowPrice(rows, atShelter) {
  return (rows < 25 ? 10000 : 50000) * (atShelter ? 2 : 1);
}
function fmVaultBuy() {
  if (!fmCanAccessStash() || game.updateSaving) return;
  const atShelter = fieldShelterActive();
  if (atShelter && !fieldShelterClear(game.inside)) return;
  const rows = fmVaultRows();
  if (rows >= 50) {
    toast("O baú já tem 10 páginas completas");
    return;
  }
  const price = fmVaultRowPrice(rows, atShelter);
  if (game.money < price) {
    toast("Dinheiro insuficiente: $" + price.toLocaleString("pt-BR"));
    return;
  }
  game.money -= price; logMoney("Compra", "linha do baú", -price);
  save.vaultRows = rows + 1;
  const message = "Fileira liberada: +8 espaços no Baú da Base!";
  if (atShelter) fieldShelterCheckpoint("expansão do baú pelo abrigo", message);
  else {
    fmStashSave();
    toast(message);
  }
}
function fmStashMetal(x, y, w, h, selected, locked, dropTarget) {
  ctx.fillStyle = locked ? "#090b0a" : dropTarget ? "#243523" : "#171a18";
  rr(x, y, w, h, 3);
  ctx.fill();
  ctx.strokeStyle = dropTarget ? "#91df74" : selected ? "#ffdc86" : locked ? "#282820" : "#806443";
  ctx.lineWidth = selected || dropTarget ? 2 : 1.6;
  ctx.stroke();
  ctx.fillStyle = locked ? "rgba(35,35,31,.35)" : "rgba(154,150,129,.10)";
  for (let iy = y + 7; iy < y + h - 5; iy += 5) ctx.fillRect(x + 5, iy, w - 10, 1);
  if (selected) {
    ctx.strokeStyle = "#dfb963";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
  }
}
function fmStashIcon(z, x, y, w, h) {
  if (!z || !z.item) return;
  if (z.type === "ammo") {
    invAmmoCell(z.item, x + 2, y + 2, w - 4, h - 4);
    return;
  }
  if (z.type === "food") {
    invIcon({ type: "supply", item: { id: "food", q: z.item.id, n: z.item.qty } }, x + 3, y + 3, w - 6, h - 6);
    return;
  }
  if (z.type === "supply") {
    invIcon(z, x + 3, y + 3, w - 6, h - 6);
    return;
  }
  invIcon(z, x + 3, y + 3, w - 6, h - 6);
}
function fmStashStoredEntry(it) {
  if (["weapon", "mat", "implant"].includes(it.kind)) return { type: it.kind, item: it };
  if (it.kind === "ammo") return { type: "ammo", item: { t: it.id, n: it.qty } };
  if (it.kind === "vest") return { area: "vault", type: "vest", item: { ...it, i: it.id } };
  if (it.kind === "clothing") return { type: "clothing", item: it.passInstance ? { ...CLOTHING_BY_ID[it.id], passInstance: it.passInstance } : CLOTHING_BY_ID[it.id] };
  if (["food", "water", "med", "anti"].includes(it.kind)) return { type: "supply", item: { id: it.kind, q: it.kind === "food" ? it.id : undefined, n: it.qty } };
}
function fmStashCellAt(x, y) {
  return game.fmStashCells?.find(cell => (cell.side === 0 || cell.page === game.vpage) &&
    x >= cell.x && x < cell.x + cell.w && y >= cell.y && y < cell.y + cell.h);
}
function fmStashLockEntry(cell) {
  if (!cell?.stored) return cell?.entry;
  const item = cell.stored;
  return ["water", "med", "anti"].includes(item.kind)
    ? { area: "vault", type: "supply", item: { id: item.kind } }
    : { area: "vault", type: item.kind, item };
}
const FM_STASH_DEPOSIT_BUTTON = { x: 390, y: 553, w: 145, h: 25 };
function fmStashDepositButtonAt(x, y) {
  const button = FM_STASH_DEPOSIT_BUTTON;
  return x >= button.x && x < button.x + button.w && y >= button.y && y < button.y + button.h;
}
function fmStashMouseDown(x, y) {
  if (fmStashDepositButtonAt(x, y) && fmStashDepositAllReady()) {
    game.fmStashDrag = { depositAll: true, x0: x, y0: y, moved: false };
    return true;
  }
  const source = fmStashCellAt(x, y);
  if (!source?.entry?.item) return false;
  if (inventorySaleLocked(fmStashLockEntry(source))) { toast("Destrave o item com Ctrl antes de movê-lo."); return true; }
  game.fmStashDrag = { source, x0: x, y0: y, moved: false };
  return true;
}
function fmStashMouseMove(x, y) {
  const drag = game.fmStashDrag;
  if (drag && !drag.moved && Math.hypot(x - drag.x0, y - drag.y0) > 5) drag.moved = true;
}
function fmStashDropAllowed(source, side, index) {
  if (fieldShelterActive()) return source.side !== side;
  return source.side !== side || (side === 1 && source.index !== index);
}
function fmStashMouseUp(x, y) {
  fmStashMouseMove(x, y);
  const drag = game.fmStashDrag;
  game.fmStashDrag = null;
  if (!drag) return;
  if (drag.depositAll) {
    if (drag.moved ? fmStashCellAt(x, y)?.side === 1 : fmStashDepositButtonAt(x, y))
      fmStashDepositAll();
    return;
  }
  const { source } = drag;
  if (source.side === 1) {
    if (fmVaultLayout()[source.index] !== source.stored) return;
  } else {
    const current = fmStashEntries()[source.index], previous = source.entry;
    if (!current || current.type !== previous.type) return;
    if (["ammo", "vest", "food", "supply"].includes(current.type)) {
      const a = current.item, b = previous.item;
      if (a.id !== b.id || a.t !== b.t || a.i !== b.i || a.n !== b.n || a.qty !== b.qty) return;
    } else if (current.item !== previous.item && (!current.fmKey || current.fmKey !== previous.fmKey)) return;
  }
  if (!drag.moved) {
    fmStashSelect(source.side, source.index);
    return;
  }
  const destination = fmStashCellAt(x, y);
  if (!destination || !fmStashDropAllowed(source, destination.side, destination.index)) return;
  game.vside = source.side;
  game.fmVaultSelection = { side: source.side, idx: source.index };
  fmStashSelect(destination.side, destination.index);
}
function fmDrawStashDrag({ entry, w, h }) {
  const x = mouse.x - w / 2, y = mouse.y - h / 2;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.9)";
  ctx.shadowBlur = 13;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = "rgba(13,18,12,.9)";
  rr(x + 3, y + 3, w - 6, h - 6, 5);
  ctx.fill();
  ctx.shadowOffsetY = 2;
  fmStashIcon(entry, x, y, w, h);
  ctx.restore();
}
function fmStashSelect(side, index) {
  if (!fmCanAccessStash()) return;
  const cur = game.fmVaultSelection;
  if (side === 1 && index >= fmVaultCapacity()) {
    toast("Essa fileira ainda está bloqueada.");
    return;
  }
  if (side === 0 && index >= fmStashInventoryCapacity()) return;
  const slots = side === 1 ? fmVaultLayout() : null;
  const valid = side === 0 ? fmStashEntries()[index] : slots[index];
  if (side === 0 ? inventorySaleLocked(valid) : itemSaleLocked(valid)) return;
  if (!fieldShelterActive() && cur?.side === 1 && side === 1 && cur.idx !== index && slots[cur.idx]) {
    const source = slots[cur.idx];
    if (itemSaleLocked(source)) return;
    if (fmSameAmmoStack(source, slots[index])) {
      if (slots[index].qty >= AMMO_STACK) {
        game.fmVaultSelection = null;
        toast("Essa pilha já tem 1.200 munições.");
        return;
      }
      fmMergeAmmoStack(source, slots[index]);
      if (source.qty === 0) {
        slots[cur.idx] = null;
        save.vault.splice(save.vault.indexOf(source), 1);
      }
    } else [slots[cur.idx], slots[index]] = [slots[index], slots[cur.idx]];
    fmVaultPin(slots);
    game.vcur = index;
    game.fmVaultSelection = null;
    fmStashSave();
    return;
  }
  if (cur && cur.side !== side) {
    if (cur.side === 0) {
      game.vside = 0;
      game.vcur = cur.idx;
      fmStashStore(side === 1 ? index : undefined);
    } else fmStashWithdraw(cur.idx);
    game.fmVaultSelection = null;
    return;
  }
  if (!valid) {
    game.fmVaultSelection = null;
    return;
  }
  if (cur && cur.side === side && cur.idx === index) {
    if (side === 0) {
      game.vside = 0;
      game.vcur = index;
      fmStashStore();
    } else fmStashWithdraw(index);
    game.fmVaultSelection = null;
    return;
  }
  game.fmVaultSelection = { side, idx: index };
  game.vside = side;
  game.vcur = index;
}
function drawItemTooltip(title) {
  if (!title) return;
  const max = 290,
    w = Math.min(max, Math.max(140, 20 + title.length * 6.4)),
    x = Math.max(5, Math.min(W - w - 5, mouse.x + 16)),
    y = Math.max(7, Math.min(H - 40, mouse.y - 43));
  ctx.fillStyle = "rgba(7,9,8,.97)";
  ctx.fillRect(x, y, w, 30);
  ctx.strokeStyle = "#ad8752";
  ctx.lineWidth = 1.3;
  ctx.strokeRect(x, y, w, 30);
  txt(title, x + 9, y + 20, 12, "#f7d98b", "left", true, w - 18);
}
function drawStashArtButton(source, x, y, w, h, label, action, primary, disabled) {
  const art = uiBgImg("bau-natal-enviado");
  if (!art) return btn(x, y, w, h, label, action, primary, disabled);
  const [left, top, width, height] = source;
  ctx.save();
  if (disabled) ctx.globalAlpha = .55;
  ctx.drawImage(art, left, top, width, height, x, y, w, h);
  ctx.restore();
  if (!disabled) regClick(x, y, w, h, action);
}
function drawStash() {
  if (!fmCanAccessStash()) { game.menu = null; return; }
  const atShelter = fieldShelterActive();
  const vault = fmVaultLayout(),
    cap = fmVaultCapacity(),
    rows = fmVaultRows(),
    inventory = fmStashAllEntries(),
    list = fmStashEntries(inventory);
  game.vpage = Math.max(0, Math.min(9, game.vpage || 0));
  game.fmStashCells = [];
  const drag = game.fmStashDrag?.moved ? game.fmStashDrag : null;
  const dragged = drag?.source, draggingAll = drag?.depositAll;
  const inventoryCapacity = fmStashInventoryCapacity();
  const inventoryPages = Math.max(1, Math.ceil(inventory.length / inventoryCapacity));
  game.fmStashInventoryPage = Math.min(game.fmStashInventoryPage || 0, inventoryPages - 1);
  const illustratedHeader = !atShelter && uiBgImg("bau-natal-enviado");
  if (illustratedHeader) uiBackdrop(0.93, "natal-bau");
  else menuFrame("BAÚ DA BASE", atShelter ? "Abrigo de Campo · Selecione ou arraste para guardar e retirar" : "Arraste para mover, trocar ou transferir · Clique para selecionar", atShelter ? null : "natal-bau");
  ctx.fillStyle = "rgba(10,11,9,.72)";
  rr(99, 110, 766, 307, 6);
  ctx.fill();
  ctx.strokeStyle = "#bd914e";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (!illustratedHeader) txt("ARMAZENAMENTO", 110, 82, 17, "#b9362d", "left", true);
  txt("Página " + (game.vpage + 1) + " / 10", 848, 82, 13, "#ffe2a2", "right", true);
  const price = fmVaultRowPrice(rows, atShelter);
  if (rows < 50) btn(385, 82, 260, 26, "Liberar +8 slots · $" + price.toLocaleString("pt-BR"), fmVaultBuy, true, !!game.updateSaving);
  else if (rows === 50) txt("400 espaços liberados", 468, 99, 13, "#9fe6a1", "center", true);
  txt("Ocupação " + save.vault.length + "/" + cap, 120, 103, 11, "#c6bca7", "left", true);
  txt("Carteira " + bankMoney(game.money), 848, 103, 11, "#ffe2a2", "right", true);
  const previousPage = () => {
    game.vpage = Math.max(0, game.vpage - 1);
  };
  const nextPage = () => {
    game.vpage = Math.min(9, game.vpage + 1);
  };
  if (illustratedHeader) {
    const y = H * 399 / 994, w = W * 81 / 1582, h = H * 69 / 994;
    regClick(W * 60 / 1582, y, w, h, previousPage);
    regClick(W * 1445 / 1582, y, w, h, nextPage);
  } else {
    btn(38, 250, 44, 38, "◀", previousPage);
    btn(883, 250, 44, 38, "▶", nextPage);
  }
  let tooltip = "";
  let hoveredEntry;
  for (let row = 0; row < 5; row++) {
    const rowIndex = game.vpage * 5 + row,
      disabled = rowIndex >= rows,
      y = 119 + row * 57;
    for (let col = 0; col < 8; col++) {
      const index = game.vpage * FM_VAULT_PAGE_SIZE + row * 8 + col,
        x = 112 + col * 93,
        w = 88,
        h = 53;
      const entry = !disabled ? vault[index] : null,
        itemEntry = entry ? fmStashStoredEntry(entry) : null,
        hover = mouse.x >= x && mouse.x < x + w && mouse.y >= y && mouse.y < y + h,
        selected =
          !!game.fmVaultSelection && game.fmVaultSelection.side === 1 && game.fmVaultSelection.idx === index;
      const dropTarget = !disabled && hover && (draggingAll || (dragged && fmStashDropAllowed(dragged, 1, index)));
      fmStashMetal(x, y, w, h, selected, disabled, dropTarget);
      if (dragged?.stored && dragged.stored === entry) ctx.globalAlpha = 0.35;
      if (itemEntry?.item) fmStashIcon(itemEntry, x, y, w, h);
      drawInventorySaleLock(fmStashLockEntry({ stored: entry }), x, y, w);
      ctx.globalAlpha = 1;
      if (disabled) continue;
      game.fmStashCells.push({ side: 1, page: game.vpage, index, entry: itemEntry, stored: entry, x, y, w, h });
      rowClick(
        x,
        y,
        w,
        h,
        selected,
        () => fmStashSelect(1, index),
        () => fmStashSelect(1, index),
      );
      if (entry && hover) {
        tooltip = fmStashItemTitle(entry);
        hoveredEntry = itemEntry;
      }
    }
    if (disabled) {
      txt(
        rowIndex === rows ? "LIBERAR: $" + price.toLocaleString("pt-BR") : "FILEIRA BLOQUEADA",
        485,
        y + 30,
        12,
        rowIndex === rows ? "#f0c36e" : "#676157",
        "center",
        true,
      );
    }
  }
  // Separador entre o baú (40 por página) e o inventário pessoal (2 × 15).
  ctx.fillStyle = "rgba(9,10,8,.86)";
  if (illustratedHeader) rr(30, 434, 898, 109, 4);
  else rr(26, 430, 906, 117, 5);
  ctx.fill();
  if (!illustratedHeader) {
    ctx.strokeStyle = "#a8763b";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  txt("INVENTÁRIO", 480, 446, 15, "#e4d3aa", "center", true);
  txt(
    "Itens disponíveis: " + inventory.length,
    38,
    446,
    10,
    "#b6ac94",
    "left",
    true,
  );
  if (inventoryPages > 1) btn(763, 432, 153, 20,
    "Mais itens " + (game.fmStashInventoryPage + 1) + "/" + inventoryPages, () => {
      game.fmStashInventoryPage = (game.fmStashInventoryPage + 1) % inventoryPages;
      if (game.fmVaultSelection?.side === 0) game.fmVaultSelection = null;
      if (game.vside === 0) game.vcur = 0;
    });
  else if (inventoryCapacity < 30)
    txt("+2 slots no nível " + packSlotUnlockLevel(inventoryCapacity), 916, 446, 11, "#d9bc7c", "right", true);
  for (let row = 0; row < 2; row++)
    for (let col = 0; col < 15; col++) {
      const index = row * 15 + col,
        x = 37 + col * 59,
        y = 455 + row * 43,
        w = 55,
        h = 39;
      const locked = index >= inventoryCapacity;
      const entry = locked ? null : list[index];
      const hover = mouse.x >= x && mouse.x < x + w && mouse.y >= y && mouse.y < y + h;
      const selected = !locked && game.fmVaultSelection?.side === 0 && game.fmVaultSelection.idx === index;
      const dropTarget = !locked && hover && dragged && fmStashDropAllowed(dragged, 0, index);
      fmStashMetal(x, y, w, h, selected, locked, dropTarget);
      if (locked) {
        txt("NV " + packSlotUnlockLevel(index), x + 27.5, y + 23, 10, "#777164", "center", true);
        continue;
      }
      if (dragged?.side === 0 && dragged.index === index) ctx.globalAlpha = 0.35;
      if (entry) fmStashIcon(entry, x, y, w, h);
      drawInventorySaleLock(entry, x, y, w);
      ctx.globalAlpha = 1;
      game.fmStashCells.push({ side: 0, index, entry, x, y, w, h });
      rowClick(
        x,
        y,
        w,
        h,
        selected,
        () => fmStashSelect(0, index),
        () => fmStashSelect(0, index),
      );
      if (entry && hover) {
        tooltip = fmStashSourceTitle(entry);
        hoveredEntry = entry;
      }
    }
  drawStashArtButton(
    [1161, 906, 171, 47],
    700,
    551,
    105,
    29,
    "↓ Guardar",
    () => {
      const sel = game.fmVaultSelection;
      if (!sel || sel.side !== 0) {
        toast("Selecione um item no inventário.");
        return;
      }
      game.vcur = sel.idx;
      fmStashStore();
      game.fmVaultSelection = null;
    },
    true,
  );
  drawStashArtButton(
    [1339, 906, 195, 47],
    813,
    551,
    116,
    29,
    "↑ Retirar",
    () => {
      const sel = game.fmVaultSelection;
      if (!sel || sel.side !== 1) {
        toast("Selecione um item do baú.");
        return;
      }
      fmStashWithdraw(sel.idx);
      game.fmVaultSelection = null;
    },
    true,
  );
  const { x, y, w, h } = FM_STASH_DEPOSIT_BUTTON;
  drawStashArtButton([642, 906, 246, 47], x, y, w, h, "Guardar tudo", fmStashDepositAll, true, !fmStashDepositAllReady());
  if (!atShelter) btn(545, 551, 145, 29, "Retirar tudo", fmStashWithdrawPage, true, !fmStashDepositAllReady());
  txt("Cadeados e itens equipados ficam de fora.", 40, 570, 11, "#bdb19b", "left");
  if (draggingAll) drawItemTooltip("Solte nesta página para guardar os itens destravados");
  else if (dragged) fmDrawStashDrag(dragged);
  else if (["weapon", "implant", "vest"].includes(hoveredEntry?.type)) fmBalãoDetalhes(hoveredEntry);
  else drawItemTooltip(tooltip);
}
// =====================================================================
//  Loja dos postos
// =====================================================================
const AMMO_PACK_SIZE = 999;
// preço do pacote de 999 balas, por calibre (dinheiro da mochila)
const AMMO_PACK_PRICES = {
  "9mm": 126000, ".45": 128000, "cartucho": 139000, "combustível": 110000,
  "5.56": 122000, "7.62": 114000, "Célula de Energia": 124000, "virote": 116000,
  ".50": 118000, "12.7mm Rifle": 128000, "10 Gauge": 120999, "granada": 120000,
};
function ammoPackPrice(type) { return AMMO_PACK_PRICES[type] || 14000; }
const AMMO_PACK_PRICE = 14000;   // legado (valor de referência)
const CAT_ORDER = { pistols: 0, machinegun: 1, shotguns: 2, rifles: 3, melee: 4, explosives: 5 };
const SHOP_WEAPONS = WLIST.filter((d) => d.rar <= 3 && !d.craftOnly && !d.fists && d.price > 0).sort((a, b) => CAT_ORDER[a.cat] - CAT_ORDER[b.cat] || a.price - b.price);
function openShop() {
  if (!atBase() && !adm.shopAnywhere) { toast("A Loja fica na base."); return; }
  game.shop = true;
  game.input = null;
  game.creditConfirm = null;
  creditShopSelectSection("ammo");
}
function buyAmmoPack(type) {
  if (!Object.hasOwn(AMMO, type)) return;
  const free = shopFree();
  const cost = ammoPackPrice(type);
  if (!free && game.money < cost) { toast("Você precisa de $" + cost.toLocaleString("pt-BR") + " para comprar essa munição."); return; }
  if (ammoRoom(type) < AMMO_PACK_SIZE) { toast("Espaço insuficiente para 999 munições na mochila."); return; }
  if (free) player.tokenAmmo[type] = (player.tokenAmmo[type] || 0) + AMMO_PACK_SIZE;
  else { game.money -= cost; logMoney("Compra", "munição " + type, -cost); }
  player.reserve[type] = (player.reserve[type] || 0) + AMMO_PACK_SIZE;
  sfx.buy();
  checkpoint("compra de pacote de munição");
  toast("Comprou 999 munições · " + (AMMO[type].name || type) + (free ? " de graça (Token da Loja)" : " por $" + cost.toLocaleString("pt-BR")));
}
function vestText(v, up = vestUpgrade(VESTS.indexOf(v))) {
  const speed = (v.speed || 0) + up.speed;
  return `-${Math.min(95, v.armor + up.armor)}% dano${speed ? ` · +${speed}% velocidade` : ""}${v.slow ? ` · -${v.slow}% velocidade` : ""}${v.hp ? ` · +${v.hp} vida` : ""}${v.acid ? ` · -${v.acid}% ácido` : ""}${v.stealth ? ` · +${v.stealth}% furtividade` : ""}${v.dur ? ` · ${v.dur} de durabilidade` : ""}${v.repairLevel ? ` · conserto: nível ${v.repairLevel}+` : ""}`;
}
function buyVest(i) {
  const v = VESTS[i];
  if (v.passOnly) { toast("Este colete é uma recompensa do Passe."); return; }
  if (save.vestsOwned[i]) { equipVest(i); return; }
  if (v.craft) { toast("Esse colete só pode ser criado na oficina"); return; }
  if (save.vest >= 0 && packUsed() >= packCapacity()) { toast("Inventário e mochila cheios."); return; }
  if (v.credits) {
    const cr = vestCredits(v);
    if (save.credits < cr) { toast(`Precisa de ${cr} créditos (compre em $ Compre Créditos)`); return; }
    save.credits -= cr;
  } else {
    if (game.money < v.price) { toast("Dinheiro insuficiente"); return; }
    game.money -= v.price; logMoney("Compra", "colete " + v.name, -v.price);
  }
  sfx.buy(); gainVest(i, 0, false);
  if (!ownedVestSaleLocked(save.vest)) { save.vest = i; recalcImplants(); }
  persist();
}
// =====================================================================
//  Personagem (aba do menu C): escolher a aparência
// =====================================================================
function pickSkin(i) {
  const s = SKINS[i];
  if (player.level < s.lvl && !adm.noReq) { toast(`${s.name} libera no nível ${s.lvl}`); return; }
  save.skin = i; persist(); toast(`Agora você é: ${s.name}`);
}
function skinsKey(k) {
  game.skc = game.skc == null ? save.skin : game.skc;
  if (k === "a" || k === "arrowleft") game.skc = (game.skc + SKINS.length - 1) % SKINS.length;
  else if (k === "d" || k === "arrowright") game.skc = (game.skc + 1) % SKINS.length;
  else if (k === "enter") pickSkin(game.skc);
}
function drawSkins() {
  game.skc = game.skc == null ? save.skin : game.skc;
  SKINS.forEach((s, i) => {
    const x = 40 + i * 98, y = 100, w = 92, h = 200, sel = game.skc === i, lock = player.level < s.lvl && !adm.noReq;
    rowBox(x, y, w, h, sel, save.skin === i ? "#6fae4f" : null);
    rowClick(x, y, w, h, sel, () => { game.skc = i; }, () => pickSkin(i));
    if (lock) ctx.globalAlpha = 0.35;
    if (!drawSpr(s.spr, x + w / 2, y + 92, w - 10, 170)) txt("?", x + w / 2, y + 100, 30, "#6d6a58", "center", true);
    ctx.globalAlpha = 1;
    txt(s.name, x + w / 2, y + h - 10, 11, sel ? "#ffd96a" : "#e5e0c8", "center", true, w - 6);
    if (lock) txt(`nível ${s.lvl}`, x + w / 2, y + 100, 13, "#e05a4a", "center", true);
    if (save.skin === i) txt("✔", x + w - 10, y + 16, 14, "#6fae4f", "right", true);
  });
  const s = SKINS[game.skc];
  ctx.fillStyle = "rgba(0,0,0,0.3)"; rr(40, 320, 880, 190, 8); ctx.fill();
  drawSpr(s.spr, 140, 415, 160, 180);
  txt(s.name, 250, 360, 24, "#f2eedc", "left", true);
  txt(player.level >= s.lvl ? "Disponível" : `Libera no nível ${s.lvl}`, 250, 386, 14, player.level >= s.lvl ? "#6fae4f" : "#e05a4a", "left", true);
  txt("A aparência muda o boneco no mapa e o retrato. Não muda atributos.", 250, 408, 13, "#a9a58f");
  // prévia de cima
  ctx.save(); ctx.translate(800, 420); ctx.scale(2.6, 2.6);
  const keep = save.skin, px = player.x, py = player.y, pa = player.angle; save.skin = game.skc;
  player.x = 0; player.y = 0; player.angle = -0.4; drawPlayer();
  save.skin = keep; player.x = px; player.y = py; player.angle = pa;
  ctx.restore();
  txt("visto de cima", 800, 500, 11, "#a9a58f", "center");
}

// =====================================================================
//  Oficina: criar armas especiais e melhorar armas (até 8)
// =====================================================================
function craftWeapons() { return allMyWeapons().filter((it) => !WDEF[it.id].fists && !WDEF[it.id].passOnly); }
function craftVests() { return VESTS.map((v, i) => i).filter(i => !VESTS[i].passOnly && save.vestsOwned[i]); }
function craftRecipeAvailable(recipe) {
  return !!recipe && !recipe.disabled;
}
// Conserva os índices originais: uma receita retirada pelo administrador nunca
// transforma um Enter/clique pendente em fabricação de outro item.
function craftRecipeIndexes() { return RECIPES.map((_, i) => i).filter(i => craftRecipeAvailable(RECIPES[i])); }
function craftKey(k) {
  if (game.ctab===3 && k!=="tab" && ["w","s","arrowup","arrowdown","enter"].includes(k)) { game.previewDroneWorkshopKey?.(k); return; }
  if (k === "tab") { game.ctab = ((game.ctab || 0) + 1) % (game.previewDroneEnabled ? 4 : 3); game.ccur = 0; game.cstat = 0; return; }
  if (game.ctab === 0 && ["w", "arrowup", "s", "arrowdown"].includes(k)) {
    const indexes = craftRecipeIndexes(), selected = indexes.indexOf(game.ccur);
    const direction = k === "w" || k === "arrowup" ? -1 : 1;
    game.ccur = indexes[selected < 0 ? 0 : Math.max(0, Math.min(indexes.length - 1, selected + direction))] ?? 0;
    return;
  }
  const len = game.ctab === 0 ? craftRecipeIndexes().length : game.ctab === 1 ? craftWeapons().length : craftVests().length;
  if (k === "w" || k === "arrowup") game.ccur = Math.max(0, game.ccur - 1);
  else if (k === "s" || k === "arrowdown") game.ccur = Math.max(0, Math.min(len - 1, game.ccur + 1));
  else if (k === "enter") { if (game.ctab === 0) craftRecipe(); else if (game.ctab === 1) upgradeWeapon(); else upgradeVest(); }
  else if (k === "g" && (game.ctab === 1 || game.ctab === 2)) craftPerfect();
  else if (k === "v") repairVest();
}
// o implante Artesão dá desconto no dinheiro da oficina
function craftMoney(m) { return Math.round(m * (1 - Math.min(0.5, player.fx.craftDisc / 100))); }
// implantes pedidos pela receita (X e Err X): contam só os da mochila de implantes, fora do Token
function impHave(id) { return player.bag.filter((im) => im.id === id && !im.tokenBound && !im.validadeDias).length; }
function hasImps(need) { return !need || Object.keys(need).every((id) => impHave(id) >= need[id]); }
function takeImps(need) {
  for (const id in need || {}) for (let n = need[id]; n > 0; n--) { const i = player.bag.findIndex((im) => im.id === id && !im.tokenBound && !im.validadeDias); if (i >= 0) player.bag.splice(i, 1); }
}
function recipeName(r) { return r.clothing ? CLOTHING_BY_ID[r.clothing].name : r.implant ? IMP[r.implant].name : r.vest != null ? VESTS[r.vest].name : WDEF[r.id].name; }
function finishCosturaInverno() {
  const { clothing, mats } = NATAL_CAPE_RECIPE;
  if (save.clothesOwned?.[clothing]) return toast("Você já tem a Capa Natalina.");
  if (save.costuraInverno !== 2) return toast("Avance na missão Costura de Inverno.");
  if (!hasMats(mats)) return toast("Entregue o Manto de Veludo e o Fecho Dourado.");
  for (const id in mats) takeMat(id, mats[id]);
  (save.clothesOwned ||= {})[clothing] = true;
  save.costuraInverno = 3;
  toast("Capa Natalina recebida! Equipe no slot Capa.");
  checkpoint("Costura de Inverno");
}
function recipeWeaponId(r) { return r.needCreditInfernal ? "minigun_inf" : r.needWeapon; }
function recipeWeaponIngredient(r) {
  const id = recipeWeaponId(r);
  if (!id) return null;
  for (const list of [player.pack, player.slots]) {
    const index = list.findIndex(item => item?.id === id && !item.validadeDias && !item.expiraEm &&
      !item.tokenBound && !item.clanAssetId && !itemSaleLocked(item));
    if (index >= 0) return { list, item: list[index] };
  }
  return null;
}
function recipeMoney(r) { return r.needCreditInfernal ? r.money : craftMoney(r.money); }
const SNIPER_RECIPE_BLUEPRINT = {trovao:"blueprint_rifle_trovao",besta:"blueprint_besta",vingador:"blueprint_sniper_vingador"};
function recipeMaterials(recipe) {
  const id = SNIPER_RECIPE_BLUEPRINT[recipe.id];
  if (!id || (!matCount(id) && matCount("blueprint_sniper"))) return recipe.mats;
  const {blueprint_sniper: count, ...materials} = recipe.mats;
  return {...materials,[id]:count};
}
function craftRecipe(currency = "money") {
  const r = RECIPES[game.ccur], withCredits = currency === "credits";
  if (!r || (withCredits && !r.credits)) return;
  if (!craftRecipeAvailable(r)) { toast("As missões do evento estão desativadas. Esta receita está indisponível."); return; }
  if (r === NATAL_CAPE_RECIPE) return finishCosturaInverno();
  const cost = withCredits ? r.credits : recipeMoney(r);
  if (player.level < r.level) { toast(`Precisa do nível ${r.level}`); return; }
  if (r.needVest != null && !save.vestsOwned[r.needVest]) { toast(`Precisa ter a ${VESTS[r.needVest].name} (ela é usada como base)`); return; }
  if (r.needVest != null && ownedVestSaleLocked(r.needVest)) { toast("Destrave o colete com Ctrl antes de usá-lo na Oficina."); return; }
  if (r.vest != null && save.vestsOwned[r.vest]) { toast("Você já tem esse colete"); return; }
  if (withCredits ? save.credits < cost : game.money < cost) {
    toast(withCredits ? `Precisa de ${cost} créditos` : `Precisa de ${bankMoney(cost)} na mochila`);
    return;
  }
  const weaponId = recipeWeaponId(r);
  const ingredient = recipeWeaponIngredient(r);
  if (weaponId && !ingredient) { toast("Precisa de 1 " + WDEF[weaponId].name + " permanente e destravada."); return; }
  if (!hasMats(recipeMaterials(r))) { toast("Faltam materiais"); return; }
  if (!hasImps(r.needImp)) { const id = Object.keys(r.needImp)[0]; toast(`Precisa de ${r.needImp[id]}× ${IMP[id].name} na mochila de implantes (não instalados)`); return; }
  if (r.implant && player.bag.length - Object.values(r.needImp || {}).reduce((a, b) => a + b, 0) >= BAG_MAX) { toast("Mochila de implantes cheia"); return; }
  if (!ingredient && !r.implant && r.vest == null && player.slots.indexOf(null) < 0 && packUsed() >= packCapacity()) { toast("Mochila cheia"); return; }
  for (const [id,count] of Object.entries(recipeMaterials(r))) takeMat(id,count);
  takeImps(r.needImp);
  if (withCredits) save.credits -= cost;
  else {
    game.money -= cost;
    logMoney("Oficina", "craft " + (r.name || r.implant || r.id || ""), -cost);
  }
  stat("crafts");
  if (r.vest != null) {
    save.vestsOwned[r.needVest] = false;
    if (save.vestUpgrades) delete save.vestUpgrades[r.needVest];
    if (save.vest === r.needVest) save.vest = -1;
    gainVest(r.vest);
    if (!ownedVestSaleLocked(save.vest)) { save.vest = r.vest; recalcImplants(); }
  } else if (r.implant) player.bag.push(newImplant(r.implant));
  else {
    const weapon = newInst(r.id);
    if (ingredient) ingredient.list[ingredient.list.indexOf(ingredient.item)] = r.needCreditInfernal ? {...weapon, workshopVulcao:true, semTroca:true} : weapon;
    else addWeapon(weapon);
    registerWeapon(r.id);
  }
  if (ingredient || r.implant || r.credits || r.id === "brasa_fantasma") checkpoint(r.implant ? "fabricação de implante" : "fabricação de arma");
  else persist();
  sfx.level();
  game.banner = { text: `${recipeName(r)} criado!`, sub: r.vest != null ? "Colete equipado" : r.implant ? "Instale na Clínica ou na mochila (B)" : "Abra a mochila (B) para equipar", t: 2600, gold: true };
}
function upgradePrice(c) { return c.fixed ? c.money : craftMoney(c.money); }
function payUpgrade(c) {
  const cost = upgradePrice(c);
  if (game.money < cost) { toast(`Precisa de $${cost} na mochila`); return false; }
  if (!hasMats(c.mats)) { toast("Faltam materiais"); return false; }
  for (const m in c.mats) takeMat(m, c.mats[m]);
  game.money -= cost; logMoney("Oficina", "melhoria", -cost);
  return true;
}
function finishUpgrade(message) {
  stat("upgrades");
  // Weapon instances in slots/pack belong to the current run checkpoint.
  save.run = runSnapshot();
  persist(); sfx.buy(); toast(message);
}
const CRAFT_PERFEITO_PRECO = 2000000;
function craftPerfect() {
  const isVest = game.ctab === 2;
  if (!isVest && game.ctab !== 1) return;
  const it = (isVest ? craftVests() : craftWeapons())[game.ccur];
  if (it == null) return;
  if (isVest ? isPerfectVest(it) : it.gc && UP_STATS.every(stat => it.up[stat.id] === UP_MAX)) {
    toast("Este equipamento já tem Craft Perfeito."); return;
  }
  if (game.money < CRAFT_PERFEITO_PRECO) {
    toast(`Craft Perfeito exige ${bankMoney(CRAFT_PERFEITO_PRECO)}.`); return;
  }
  game.money -= CRAFT_PERFEITO_PRECO; logMoney("Oficina", "craft perfeito", -CRAFT_PERFEITO_PRECO);
  if (isVest) {
    save.vestUpgrades[it] = { armor: VEST_UP_MAX, speed: VEST_UP_MAX };
    recalcImplants();
    finishUpgrade(`${vestDefinition(it).name} · Craft Perfeito 24/24!`);
    return;
  }
  it.up = { acc: UP_MAX, dmg: UP_MAX, rel: UP_MAX };
  it.gc = true;
  finishUpgrade(instName(it) + " · Craft Perfeito 8/8/8!");
  game.banner = { text: instName(it), sub: "CRAFT PERFEITO · Precisão 8 · Dano 8 · Recarga 8", t: 3300, gold: true };
}
function isPerfectVest(i) {
  const up = vestUpgrade(i);
  return up.armor === VEST_UP_MAX && up.speed === VEST_UP_MAX;
}
function upgradeWeapon() {
  const it = craftWeapons()[game.ccur];
  if (it && it.gc) { toast("Arma GC já está no máximo. Não é possível sortear novamente."); return; }
  if (!it || !payUpgrade(upgradeCost(it))) return;
  it.up = rollUpgrades(UP_STATS, UP_MAX);
  finishUpgrade(`${WDEF[it.id].name}: Precisão ${it.up.acc} · Dano ${it.up.dmg} · Recarga ${it.up.rel}`);
}
function upgradeVest() {
  const i = craftVests()[game.ccur];
  if (i == null || !payUpgrade(vestUpgradeCost(i))) return;
  save.vestUpgrades = save.vestUpgrades || {};
  const up = save.vestUpgrades[i] = rollUpgrades(VEST_UP_STATS, VEST_UP_MAX);
  recalcImplants();
  finishUpgrade(`${vestDefinition(i).name}: Armadura ${up.armor} · Velocidade ${up.speed}`);
}
function matsLine(mats, x, y, compact = false) {
  let xx = x, hoveredMaterial = null;
  for (const m in mats) {
    if (!mats[m]) continue;
    const have = matCount(m), ok = have >= mats[m];
    drawMatIcon(m, xx + 10, y - 4, 0.28);
    const t = `${have}/${mats[m]}`;
    txt(t, xx + 24, y, 13, ok ? "#6fae4f" : "#e05a4a", "left", true);
    ctx.font = `bold 13px ${FONT}`;
    const width = ctx.measureText(t).width;
    if (mouse.x >= xx - 2 && mouse.x <= xx + 26 + width && mouse.y >= y - 14 && mouse.y <= y + 5) {
      hoveredMaterial = MATS[m]?.name || m;
    }
    xx += (compact ? 29 : 34) + width;
  }
  return hoveredMaterial;
}
function drawBugImplantRecipe(r, x, w) {
  const d = IMP[r.implant], color = implantRarity({ id: r.implant }).color;
  const tier = r.bugTier === "avancado" ? "Avançado" : "Inicial";
  itemSpot(x + w / 2, 190, 120, 90);
  drawEntryIcon({ type: "implant", im: { id: r.implant } }, x + w / 2, 190, 1.45);
  txt(d.name, x, 253, 15, color, "left", true, w);
  txt("Especial · " + tier + " · máximo 1 Ovo do Pesadelo equipado", x, 274, 10, color, "left", true, w);
  Object.entries(d.fx).forEach(([key, value], i) =>
    txt(sgn(value) + "% " + (FX_LABEL[key] || key), x, 296 + i * 14, 12,
      value < 0 ? "#ff8383" : "#8bed92", "left", true, w));
  Object.entries(recipeMaterials(r)).forEach(([id, count], i) => {
    const have = matCount(id);
    txt(`${have}/${count}× ${MATS[id].name}`, x, 390 + i * 14, 11,
      have >= count ? "#6fae4f" : "#e05a4a", "left", true, w);
  });
  txt("Horror Cup: Halloween · Pumpkin Head: Páscoa", x, 532, 10, "#ffd96a", "left", false, w);
  txt(r.bugTier === "avancado" ? "Materiais avançados: Vermelha em diante" : "Materiais iniciais: Azul, Verde, Amarela e Laranja",
    x, 547, 10, "#c9c4ad", "left", false, w);
}
function drawCraft() {
  let materialTooltip = null;
  game.ctab = game.ctab || 0; game.ccur = game.ccur || 0; game.cstat = game.cstat || 0;
  menuFrame("Oficina", `Dinheiro: $${game.money}  ·  Nível ${player.level}  ·  materiais da mochila e do baú contam aqui`, "oficina_bg");
  if (save.vest >= 0) {
    const condition = vestDurDisplay(), c = repairCost();
    btn(W - 276, 20, 236, 30, c ? `V: consertar · $${c}` : "Colete inteiro", repairVest, !!c, !c);
    txt(condition.text, W - 158, 65, 12, condition.color, "center", true, 234);
  }
  const tabs=["Criar equipamentos", "Melhorar armas", "Melhorar coletes"];
  if(game.previewDroneEnabled)tabs.push("Robô");
  tabs.forEach((t, i) => {
    const x = tabs.length===4 ? 35+i*225 : 60+i*290, sel = game.ctab === i;
    txt(t, x + 100, 104, 15, sel ? "#ffd96a" : "#6d6a58", "center", true);
    if (sel) { ctx.fillStyle = "#ffd96a"; ctx.fillRect(x + 30, 110, 140, 2); }
    regClick(x, 88, 200, 26, () => { game.ctab = i; game.ccur = 0; game.cstat = 0; });
  });
  if(game.ctab===3&&game.previewDroneEnabled){game.previewDroneWorkshopDraw?.();return;}
  const px = 600, pw = 320;
  ctx.fillStyle = "rgba(10,14,9,0.32)"; rr(px - 10, 122, pw + 20, 400, 8); ctx.fill();   // painel translúcido (sem fundo preto)
  if (game.ctab === 0) {
    const indexes = craftRecipeIndexes(), selected = indexes.indexOf(game.ccur);
    const RV = 7, roff = Math.max(0, Math.min(indexes.length - RV, Math.max(0, selected) - 3));   // 7 receitas por vez, rola com W/S
    if (indexes.length > RV) txt(selected < 0 ? "Escolha uma receita" : `${selected + 1} / ${indexes.length}`, 300, 520, 11, "#a9a58f", "center");
    indexes.forEach((index, i) => {
      if (i < roff || i >= roff + RV) return;
      const r = RECIPES[index], y = 120 + (i - roff) * 56, sel = game.ccur === index, cost = recipeMoney(r);
      const canPay = game.money >= cost || (r.credits && save.credits >= r.credits);
      const ok = (!r.clothing || (save.costuraInverno === 2 && !save.clothesOwned?.[r.clothing])) && player.level >= r.level && canPay && (!recipeWeaponId(r) || !!recipeWeaponIngredient(r)) && hasMats(recipeMaterials(r)) && hasImps(r.needImp) && (r.needVest == null || save.vestsOwned[r.needVest]);
      rowBox(40, y, 520, 52, sel, ok ? "#6fae4f" : null);
      rowClick(40, y, 520, 52, sel, () => { game.ccur = index; }, craftRecipe);
      itemSpot(96, y + 26, 56, 24);
      if (r.clothing) drawClothingIcon(CLOTHING_BY_ID[r.clothing], 72, y + 5, 48, 42);
      else if (r.implant) drawEntryIcon({ type: "implant", im: { id: r.implant } }, 96, y + 26, 0.62);
      else if (r.vest != null) drawVestIcon(r.vest, 96, y + 26, 0.7); else drawWeaponSide(WDEF[r.id], 96, y + 26, 0.36);
      txt(recipeName(r), 160, y + 19, 14, r.clothing ? CLOTHING_BY_ID[r.clothing].rarity.color : r.implant ? impColor({ id: r.implant }) : r.vest != null ? RARITY[VESTS[r.vest].rar].color : rarColor(WDEF[r.id]), "left", true, 280);
      if (recipeWeaponId(r)) {
        const have = recipeWeaponIngredient(r) ? 1 : 0;
        drawWeaponSide(WDEF[recipeWeaponId(r)], 160, y + 36, 0.23);
        txt(have + "/1", 179, y + 41, 13, have ? "#6fae4f" : "#e05a4a", "left", true);
        if (mouse.x >= 146 && mouse.x <= 201 && mouse.y >= y + 27 && mouse.y <= y + 46)
          materialTooltip = WDEF[recipeWeaponId(r)].name + " permanente";
        materialTooltip = matsLine(recipeMaterials(r), 204, y + 41, true) || materialTooltip;
      } else materialTooltip = matsLine(recipeMaterials(r), 160, y + 41) || materialTooltip;
      const moneyLabel = cost ? bankMoney(cost) : "Só materiais";
      txt(r.credits ? `${moneyLabel} ou ${r.credits} cr` : moneyLabel, 548, y + 19, 13, canPay ? "#6fae4f" : "#e05a4a", "right", true);
      if (!recipeWeaponId(r)) txt(r.level ? `nível ${r.level}` : "Sem nível mínimo", 548, y + 40, 11, player.level >= r.level ? "#6fae4f" : "#e05a4a", "right", true);
    });
    const r = RECIPES[game.ccur];
    if (!craftRecipeAvailable(r)) {
      txt("Receita indisponível", px, 180, 18, "#ffd96a", "left", true, pw);
      txt("As missões do evento estão desativadas.", px, 212, 13, "#e5e0c8", "left", false, pw);
      txt("Escolha outra receita na lista.", px, 237, 13, "#a9a58f", "left", false, pw);
      hint("W/S escolhe · Tab troca de aba · E ou Esc fecha");
      return;
    }
    if (r.clothing) {
      const item = CLOTHING_BY_ID[r.clothing];
      itemSpot(px + pw / 2, 205, 150, 110);
      drawClothingIcon(item, px + pw / 2 - 65, 145, 130, 120);
      txt(item.name, px, 285, 17, item.rarity.color, "left", true, pw);
      txt("Especial · slot Capa", px, 308, 12, item.rarity.color);
      txt("+5% de Endurance · 5% de chance de atordoar", px, 329, 12, "#e5e0c8", "left", false, pw);
      Object.entries(recipeMaterials(r)).forEach(([id, count], i) => {
        const have = matCount(id);
        txt(`${have}/${count}× ${MATS[id].name}`, px, 365 + 19 * i, 12, have >= count ? "#6fae4f" : "#e05a4a");
      });
      txt(save.clothesOwned?.[item.id] ? "Você já tem esta capa" : "Missão Costura de Inverno", px, 426, 12, "#ffd96a");
    } else if (r.implant) {
      if (r.bugTier) drawBugImplantRecipe(r, px, pw);
      else {
      const d = IMP[r.implant];
      itemSpot(px + pw / 2, 210, 150, 90);
      drawEntryIcon({ type: "implant", im: { id: r.implant } }, px + pw / 2, 210, 1.9);
      txt(d.name, px, 290, 17, "#ff8a6a", "left", true, pw);
      Object.keys(d.fx).forEach((k, i) => txt(sgn(d.fx[k]) + "% " + (FX_LABEL[k] || k), px, 310 + i * 14, 12, d.fx[k] < 0 ? "#ff8383" : "#8bed92", "left", true, pw));
      if (r.needImp) {
        const id = Object.keys(r.needImp)[0], have = impHave(id);
        txt(`${have}/${r.needImp[id]}× ${IMP[id].name} (na mochila)`, px, 392, 12, have >= r.needImp[id] ? "#6fae4f" : "#e05a4a", "left", true, pw);
        Object.entries(recipeMaterials(r)).forEach(([mat, count], i) => {
          const available = matCount(mat);
          txt(`${available}/${count}× ${MATS[mat].name}`, px + (i % 2) * 160, 407 + Math.floor(i / 2) * 15,
            11, available >= count ? "#6fae4f" : "#e05a4a", "left", true, 154);
        });
        txt("O implante e os materiais são consumidos", px, 459, 11, "#a9a58f", "left", false, pw);
        txt(recipeMaterials(r).coracao_demonio ? "Coração do Demônio: O Alfa e O Ceifador" : "Componentes: região Vermelha+",
          px, 533, 11, "#ffd96a", "left", false, pw);
      } else {
        txt(`Gorros de Natal: ${matCount("gorro_natal")}/${recipeMaterials(r).gorro_natal}`, px, 390, 12, hasMats(recipeMaterials(r)) ? "#6fae4f" : "#e05a4a", "left", true, pw);
        txt("Os Gorros caem nas Caixas de Natal espalhadas pela cidade", px, 410, 11, "#ffd96a", "left", false, pw);
      }
      }
    } else if (r.vest != null) {
      const v = VESTS[r.vest];
      itemSpot(px + pw / 2, 200, 150, 90);
      drawVestIcon(r.vest, px + pw / 2, 200, 2.2);
      txt(v.name, px, 290, 17, RARITY[v.rar].color, "left", true, pw);
      txt(vestText(v), px, 312, 12, "#c9c4ad", "left", false, pw);
      txt(`Precisa ter: ${VESTS[r.needVest].name}`, px, 340, 12, save.vestsOwned[r.needVest] ? "#6fae4f" : "#e05a4a", "left", true, pw);
      txt("(ela é consumida no craft)", px, 356, 11, "#a9a58f");
      txt("Placa de blindagem: só cai dos chefes de áreas pretas, roxas e cinzas", px, 382, 11, "#ffd96a", "left", false, pw);
    } else if (recipeWeaponId(r)) {
      drawWeaponSide(WDEF[r.id], px + pw / 2, 189, 1.65);
      txt(recipeName(r), px, 256, 18, "#ffd96a", "left", true, pw);
      txt("Consome 1 " + WDEF[recipeWeaponId(r)].name + " permanente", px, 285, 13,
        recipeWeaponIngredient(r) ? "#8fd796" : "#f28a77", "left", false, pw);
      Object.entries(recipeMaterials(r)).forEach(([id,count], i) => {
        const have = matCount(id);
        txt(have + "/" + count + " × " + MATS[id].name, px, 314 + 21 * i, 13,
          have >= count ? "#8fd796" : "#f28a77", "left", false, pw);
      });
      txt((r.needCreditInfernal ? "Custo fixo: " : "Custo: ") + bankMoney(recipeMoney(r)), px, 414, 15, "#ffd96a", "left", true, pw);
      txt("Arma permanente", px, 438, 12, "#c9c4ad", "left", false, pw);
    } else weaponDetail(WDEF[r.id], null, px, 130, pw);
    if (r.credits) {
      txt(`Créditos disponíveis · ${save.credits.toLocaleString("pt-BR")}`, px + pw / 2, 463, 12, "#e6b37b", "center");
      btn(px, 470, 156, 40, `Criar · ${bankMoney(craftMoney(r.money))}`, craftRecipe, true);
      btn(px + 164, 470, 156, 40, `Criar · ${r.credits} créditos`, () => craftRecipe("credits"), true);
    } else btn(px + 70, 470, 180, 40, "Criar (Enter)", craftRecipe, true);
    hint("W/S escolhe · Enter cria · Tab troca de aba · clique 2x para criar · E ou Esc fecha");
  } else {
    const isVest = game.ctab === 2, list = isVest ? craftVests() : craftWeapons();
    if (!list.length) txt(`Você não tem ${isVest ? "coletes" : "armas"} para melhorar.`, 300, 160, 15, "#6d6a58", "center");
    const vis = 9, off = Math.max(0, Math.min(list.length - vis, game.ccur - 4));
    list.slice(off, off + vis).forEach((it, j) => {
      const i = off + j, y = 124 + j * 42, sel = game.ccur === i;
      if (isVest) {
        const up = vestUpgrade(it);
        rowBox(40, y, 520, 34, sel);
        txt(VESTS[it].name, 52, y + 22, 13, "#e5e0c8", "left", true, 330);
        txt(`A${up.armor} V${up.speed}`, 548, y + 22, 12, "#ffd96a", "right");
      } else drawListItem(it, 40, y, 520, sel, `P${it.up.acc} D${it.up.dmg} R${it.up.rel}`);
      rowClick(40, y, 520, 34, sel, () => { game.ccur = i; }, () => {});
    });
    const it = list[game.ccur];
    if (it != null) {
      const d = isVest ? vestDefinition(it) : WDEF[it.id], up = isVest ? vestUpgrade(it) : it.up;
      ctx.fillStyle = "rgba(0,0,0,0.35)"; rr(px, 130, pw, 90, 8); ctx.fill();
      if (isVest) drawVestIcon(it, px + pw / 2, 175, 1);
      else drawWeaponSide(d, px + pw / 2, 175, Math.min(1.6, (pw - 30) / 125));
      txt(isVest ? d.name : instName(it), px, 244, 17, isVest ? "#f2eedc" : rarColor(d), "left", true, pw);
      (isVest ? VEST_UP_STATS : UP_STATS).forEach((s, i) => {
        const y = 262 + i * 48, lv = up[s.id];
        rowBox(px, y, pw, 44, false);
        txt(`${s.name} ${lv}`, px + 10, y + 17, 13, "#e5e0c8", "left", true);
        const effect = isVest ? (s.id === "armor" ? `+${lv}% de proteção` : `+${lv}% de velocidade`) : upEffect(d, s.id, lv);
        txt(effect, px + 10, y + 35, 11, "#a9a58f");
      });
      txt(`Sorteia todos: 1 a ${isVest ? VEST_UP_MAX : UP_MAX} por atributo.`, px, 422, 11, "#ffd96a", "left", false, pw);
      txt("Substitui os valores atuais; pode diminuir.", px, 438, 11, "#a9a58f", "left", false, pw);
      const c = isVest ? vestUpgradeCost(it) : upgradeCost(it), cost = upgradePrice(c);
      txt(`Sorteio: $${cost}`, px, 459, 13, game.money >= cost ? "#6fae4f" : "#e05a4a", "left", true);
      materialTooltip = matsLine(c.mats, px + 180, 459);
      btn(px + 70, 474, 180, 36, "Melhorar (Enter)", isVest ? upgradeVest : upgradeWeapon, true, !isVest && !!it.gc);
      const perfect = isVest ? isPerfectVest(it) : !!it.gc && UP_STATS.every(stat => it.up[stat.id] === UP_MAX);
      btn(px + 28, 515, 264, 35,
        perfect ? "CRAFT PERFEITO CONCLUÍDO" : `Craft Perfeito ${isVest ? "24/24" : "8/8/8"} · ${bankMoney(CRAFT_PERFEITO_PRECO)}`,
        craftPerfect, true, perfect || game.money < CRAFT_PERFEITO_PRECO);
    }
    hint("W/S escolhe · Enter melhora · G: Craft Perfeito · Tab troca de aba · Esc fecha");
  }
  menuToast();
  drawItemTooltip(materialTooltip);
}
