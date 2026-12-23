"use strict";
// =====================================================================
//  Itens: arsenal, munição, materiais, receitas de craft, melhorias
//  e os ícones (desenhados em código) que aparecem nos menus.
// =====================================================================

// ---------- Munição ----------
// box = balas por caixa; price = preço da caixa na loja
const AMMO = {
  "9mm":         { box: 15, price: 12 },
  ".45":         { box: 12, price: 16 },
  ".50":         { box: 8,  price: 22 },
  "5.56":        { box: 30, price: 40 },
  "7.62":        { box: 20, price: 40 },
  "cartucho":    { box: 8,  price: 26 },
  "10 Gauge":    { box: 24, price: 0, name: "Calibre 10 (10 Gauge)" },
  "combustível": { box: 60, price: 45 },
  "virote":      { box: 6,  price: 30 },
  "granada":     { box: 4,  price: 120, name: "Explosivo Granada" },
  "Célula de Energia": { box: 8, price: 45 },
  "12.7mm Rifle": { box: 8, price: 22 }
};
// ---------- Raridade ----------
const RARITY = [
  { name: "Comum",    color: "#c9c4b4" },
  { name: "Incomum",  color: "#6fd06a" },
  { name: "Rara",     color: "#4aa3ff" },
  { name: "Épica",    color: "#b46bff" },
  { name: "Lendária", color: "#ffb030" }
];
const SPECIAL_RARITY = { name: "Especial", color: "#ff574a" };
const SUPREME_RARITY = { name: "Suprema", color: "#191970" };
// ruído padrão por categoria: [raio (1 = máximo), chance de ouvir]
const CAT_SOUND = { pistols: [0.35, 0.5], machinegun: [1, 1], shotguns: [1, 1], rifles: [0.7, 0.8], melee: [0, 0] };
// Aggro por ataque: [probabilidade, raio em unidades do mapa, pode atrair reforços].
function weaponAggro(d) {
  if (d.id === "rose_dupla" || d.id === "destiny_dupla") return [0, 0, false];
  if (d.grenade || d.explode) return [1, 600, true];
  if (d.look === "chainsaw") return [0.18, 350, true];
  if (d.fire || d.look === "flamer") return [0.18, 400, true];
  if (d.look === "crossbow" || d.cat === "melee") return [0, 0, false];
  if (d.id === "silenciada" || d.silenced) return [0.05, 100, false];
  if (d.look === "minigun") return [1, 500, true];
  if (d.cat === "pistols") return [0.18, 250, false];
  if (d.cat === "rifles") return [0.18, 350, false];
  if (d.look === "smg") return [1, 400, true];
  if (d.cat === "shotguns" || d.cat === "machinegun") return [1, 450, true];
  return [0, 0, false];
}
function weaponAggroText(d) {
  return d.aggroChance ? Math.round(d.aggroChance * 100) + "% · raio " + d.aggroRadius + (d.aggroHorde ? " · horda" : " · local") : "0% · silenciosa";
}
const CAT_LABEL = { pistols: "Pistola", machinegun: "Metralhadora", shotguns: "Escopeta", rifles: "Rifle", melee: "Corpo a corpo", explosives: "Explosivos" };

// ---------- Arsenal ----------
// look = formato do desenho · req = [força, proficiência] · slow = % de velocidade perdida com a arma na mão
// shop = preço em dinheiro na Loja (armas iniciais: matam o errante da 1ª zona em 4–5 tiros, sem bônus)
const INFERNAL_BASE_DAMAGE = 63.33;
const WLIST = [
  // pistolas
  { id: "pistola",  name: "Pistola 9mm",   cat: "pistols", look: "pistol",   dmg: 30, delay: 500, mag: 12, reload: 1000, ammo: "9mm",  price: 1500, shop: 1500, req: [0, 5],  len: 14, color: "#3b3a30", sound: [0.1, 0.15] },
  { id: "colt",     name: "Colt .45",      cat: "pistols", look: "pistol",   dmg: 45, delay: 666.67, mag: 8,  reload: 1100, ammo: ".45",  price: 300,  req: [10, 20], len: 15, color: "#6a6a66" },
  { id: "glock",    name: "Glock 18",      cat: "pistols", look: "pistol",   dmg: 9, delay: 116.69, mag: 20, reload: 1100, ammo: "9mm",  price: 350,  req: [10, 25], len: 15, color: "#2a2a2a", short: "Glock 18" },
  { id: "revolver", name: "Revólver Magnum", short: "Magnum", cat: "pistols", look: "revolver", dmg: 65, delay: 666.67, mag: 6, reload: 1900, ammo: ".50", price: 650, req: [15, 35], len: 17, color: "#8a8f96" },
  { id: "deagle",   name: "Desert Eagle",  short: "Desert", cat: "pistols", look: "pistol", dmg: 60, delay: 500, mag: 7, reload: 1400, ammo: ".50", price: 900, req: [20, 45], len: 18, color: "#9aa0a6" },
  // submetralhadoras
  { id: "uzi",      name: "Uzi",           cat: "machinegun", look: "smg",   dmg: 9, delay: 116.64,  mag: 32, reload: 1500, ammo: "9mm",  price: 500,  req: [10, 25], len: 18, color: "#3a3a3a", sound: [0.8, 0.9] },
  { id: "mp5",      name: "MP5",           cat: "machinegun", look: "smg",   dmg: 13, delay: 116.69,  mag: 30, reload: 1600, ammo: "9mm",  price: 800, shop: 15000,  req: [15, 35], len: 20, color: "#2f3236", sound: [0.8, 0.9] },
  { id: "p90",      name: "P90",           cat: "machinegun", look: "smg",   dmg: 18, delay: 116.66,  mag: 50, reload: 2000, ammo: "5.56", price: 1700, req: [20, 60], len: 20, color: "#3d4436" },
  { id: "vector",   name: "Vector",        cat: "machinegun", look: "smg",   dmg: 26, delay: 116.67,  mag: 25, reload: 1500, ammo: ".45",  price: 2600, req: [25, 80], len: 20, color: "#22262a" },
  // fuzis de assalto
  { id: "ak47",     name: "AK-47",         cat: "machinegun", look: "ar",    dmg: 20, delay: 116.67, mag: 30, reload: 1800, ammo: "7.62", price: 1000, req: [30, 60], len: 30, color: "#5a3d22", wood: true },
  { id: "m4",       name: "M4A1",          cat: "machinegun", look: "ar",    dmg: 24, delay: 116.66, mag: 30, reload: 1600, ammo: "5.56", price: 1400, req: [25, 70], len: 30, color: "#2f3236" },
  { id: "fal",      name: "FAL",           cat: "machinegun", look: "ar",    dmg: 28, delay: 116.67, mag: 20, reload: 2000, ammo: "7.62", price: 2000, req: [35, 85], len: 32, color: "#4a3a28", wood: true },
  { id: "scar",     name: "SCAR-H",        cat: "machinegun", look: "ar",    dmg: 34, delay: 116.67, mag: 20, reload: 1900, ammo: "7.62", price: 3000, req: [40, 100], len: 31, color: "#8a7a5a" },
  // metralhadoras pesadas
  { id: "m249",     name: "M249",          cat: "machinegun", look: "lmg",   dmg: 30, delay: 83.33,  mag: 100, reload: 4000, ammo: "5.56", price: 4200, shop: 180000, req: [55, 110], len: 34, color: "#2a2d30", slow: 6 },
  { id: "minigun",  name: "Minigun",       cat: "machinegun", look: "minigun", dmg: 22, pellets: 2, delay: 81.67, mag: 250, reload: 6000, ammo: "5.56", price: 9000, shop: 450000, req: [80, 120], len: 34, color: "#4a4d50", slow: 14 },
  // escopetas
  { id: "canoduplo", name: "Cano Duplo",   cat: "shotguns", look: "shotgun", dmg: 6, delay: 666.67, mag: 2,  reload: 1500, ammo: "cartucho", price: 450,  req: [15, 30], len: 26, color: "#6b4a2b", wood: true, pellets: 8, spread: 0.32, life: 360 },
  { id: "escopeta", name: "Escopeta",      cat: "shotguns", look: "shotgun", dmg: 7, delay: 666.67, mag: 6,  reload: 2200, ammo: "cartucho", price: 3000, shop: 3000, req: [10, 0], len: 28, color: "#6b4a2b", wood: true, pellets: 8, spread: 0.28, life: 380 },
  { id: "spas",     name: "SPAS-12",       cat: "shotguns", look: "shotgun", dmg: 15, delay: 666.67, mag: 8,  reload: 2600, ammo: "cartucho", price: 1900, req: [30, 70], len: 28, color: "#2a2a2a", pellets: 8, spread: 0.26, life: 400 },
  { id: "aa12",     name: "AA-12",         cat: "shotguns", look: "shotgun", dmg: 15, delay: 333.33, mag: 20, reload: 3000, ammo: "cartucho", price: 4500, req: [50, 110], len: 28, color: "#3a3d40", pellets: 8, spread: 0.3, life: 380, drum: true },
  // rifles
  { id: "caca",     name: "Rifle de Caça", cat: "rifles", look: "rifle",   dmg: 85,  delay: 1000,  mag: 5,  reload: 2200, ammo: "7.62", price: 900,  req: [15, 35],  len: 34, color: "#6b4a2b", speed: 17, life: 1200 },
  { id: "sniper",   name: "Rifle Básico",        cat: "rifles", look: "rifle",   dmg: 130, delay: 1000, mag: 5,  reload: 2400, ammo: "7.62", price: 1500, req: [25, 70],  len: 36, color: "#2f3b2a", speed: 18, life: 1300, sound: [0.1, 0.15] },
  { id: "barrett",  name: "Barrett .50",   cat: "rifles", look: "rifle",   dmg: 280, delay: 1000, mag: 10, reload: 3200, ammo: ".50",  price: 6500, req: [60, 120], len: 40, color: "#3a3d32", speed: 20, life: 1500, sound: [1, 1] },
  // corpo a corpo
  { id: "faca",     name: "Faca",          cat: "melee", look: "knife",   dmg: 16,  delay: 666.67,  range: 42, arc: 0.7,  price: 100,  req: [0, 5],  len: 16, color: "#c9ced2" },
  { id: "taco",     name: "Taco de beisebol", short: "Taco", cat: "melee", look: "bat", dmg: 35, delay: 1000, range: 56, arc: 0.9, price: 150, req: [10, 15], len: 28, color: "#8a6a45" },
  { id: "facao",    name: "Facão",         cat: "melee", look: "machete", dmg: 55,  delay: 1000,  range: 58, arc: 0.85, price: 400,  req: [15, 30], len: 28, color: "#b9bec2" },
  { id: "katana",   name: "Katana",        cat: "melee", look: "katana",  dmg: 50,  delay: 1000,  range: 62, arc: 0.95, price: 600,  req: [10, 20], len: 34, color: "#d7dde0" },
  { id: "machado",  name: "Machado",       cat: "melee", look: "axe",     dmg: 75,  delay: 1000,  range: 58, arc: 0.8,  price: 450,  req: [25, 45], len: 30, color: "#a9a58f" },
  { id: "marreta",  name: "Marreta",       cat: "melee", look: "hammer",  dmg: 140, delay: 1000, range: 62, arc: 0.9,  price: 1100, req: [50, 70], len: 34, color: "#6a6d70", knock: true },
  { id: "espada",   name: "Espada longa",  short: "Espada", cat: "melee", look: "sword", dmg: 190, delay: 1000, range: 78, arc: 1.0, price: 1800, req: [40, 90], len: 40, color: "#d0d4d8" },
  // lendárias (só em saques de VIP)
  { id: "ak_ouro",  name: "AK-47 Dourada", short: "AK Ouro", cat: "machinegun", look: "ar", dmg: 30, pellets: 2, delay: 116.67, mag: 40, reload: 1600, ammo: "7.62", price: 0, req: [60, 120], len: 32, color: "#d4af37", legendary: true },
  { id: "katana_dragao", name: "Katana do Dragão", short: "Katana Dr.", cat: "melee", look: "katana", dmg: 350, delay: 1000, range: 72, arc: 1.1, price: 0, req: [70, 120], len: 38, color: "#e05a3a", legendary: true },
  // especiais (só criando na oficina)
  { id: "besta",    noLoot: true, name: "Besta silenciosa", short: "Besta", cat: "rifles", look: "crossbow", dmg: 400, delay: 1000, mag: 1, reload: 900, ammo: "virote", price: 0, req: [70, 120], len: 30, color: "#5a4a32", speed: 15, life: 1300, sound: [0, 0], special: true },
  { id: "serra",    name: "Serra elétrica", short: "Serra", cat: "melee", look: "chainsaw", dmg: 15, delay: 116.67, range: 52, arc: 0.55, price: 0, req: [30, 60], len: 34, color: "#d08a2a", sound: [0.6, 0.8], special: true },
  { id: "lancachamas", name: "Lança-chamas", short: "Lança-ch.", cat: "machinegun", look: "flamer", dmg: 3, delay: 33.33, mag: 120, reload: 2600, ammo: "combustível", price: 0, req: [35, 70], len: 30, color: "#a33b32", pellets: 3, spread: 0.22, life: 300, speed: 7, pierce: true, fire: true, sound: [0.5, 0.6], special: true },
  { id: "lamina",   name: "Lâmina Sombria", short: "Lâmina S.", cat: "melee", look: "katana", dmg: 250, delay: 1000, range: 74, arc: 1.05, price: 0, req: [60, 120], len: 40, color: "#8a5ae0", lifesteal: 0.08, special: true },
  { id: "trovao", rarity: SPECIAL_RARITY,   name: "Rifle Trovão",  short: "Trovão", cat: "rifles", look: "rifle", dmg: 1900, delay: 4000 / 3, mag: 2, reload: 3250, ammo: "Célula de Energia", price: 0, req: [70, 120], minLevel: 75, len: 40, color: "#3a5a8a", pierce: true, thunder: true, baseCrit: true, damageType: "energy", spread: 4.8 * Math.PI / 180, sound: [1, 1], special: true },
  { id: "vingador", rarity: SPECIAL_RARITY, name: "Sniper do Vingador", short: "Vingador", cat: "rifles", look: "rifle", dmg: 750, delay: 1000, mag: 15, reload: 3250, ammo: "12.7mm Rifle", price: 0, req: [70,120], minLevel: 75, len: 40, color: "#586c7a", speed: 20, life: 1500, spread: 4.8 * Math.PI / 180, vindicator: true, pveArmorPierce: true, stun: 0.75, stunMs: 1500, special: true },
  // novas armas com efeitos (bleed = chance de sangramento · burn = dano de fogo por segundo · stun = chance de atordoar · crit = +% de crítico)
  { id: "silenciada", name: "Pistola silenciada", short: "Silenciada", cat: "pistols", look: "pistol", dmg: 42, delay: 500, mag: 15, reload: 1100, ammo: "9mm", price: 550, req: [10, 30], len: 18, color: "#2a2a2a", sound: [0.02, 0.05] },
  { id: "incendiaria", name: "Escopeta Incendiária", short: "Incendiária", cat: "shotguns", look: "shotgun", dmg: 24, delay: 666.67, mag: 8, reload: 2400, ammo: "cartucho", price: 0, req: [40, 100], len: 28, color: "#c0502a", wood: true, pellets: 8, spread: 0.3, life: 380, burn: 18 },
  { id: "choque",   name: "MKS .50", short: "MKS .50", cat: "rifles", look: "rifle", dmg: 110, delay: 333.33, mag: 8, reload: 2200, ammo: "7.62", price: 0, req: [45, 110], len: 36, color: "#3a8ac0", speed: 19, life: 1300, stun: 0.6 },
  { id: "lancador", name: "Lançador Espinhoso", short: "Lançador", cat: "explosives", look: "rifle", dmg: 200, delay: 666.67, mag: 6, reload: 3000, ammo: "granada", price: 0, req: [45, 110], len: 30, color: "#4a4a4a", explode: 120, speed: 8, life: 1100, sound: [1, 1], grenade: true },
  { id: "pistolalamina", name: "Escopeta Presa de Ferro", short: "Presa de Ferro", cat: "shotguns", look: "shotgun", dmg: 45, delay: 666.67, mag: 6, reload: 1800, ammo: "cartucho", price: 0, req: [50, 120], len: 32, color: "#b08a4a", pellets: 4, spread: 0.18, life: 420, bleed: 0.5, lifesteal: 0.05 },
  { id: "espadaserra", name: "Espada-Serra", short: "Esp.-Serra", cat: "melee", look: "chainsaw", dmg: 50, delay: 116.67, range: 70, arc: 0.8, price: 0, req: [60, 120], len: 40, color: "#a33b32", bleed: 0.6, sound: [0.6, 0.8] },
  { id: "espadafogo", name: "Espada Flamejante", short: "Esp. Fogo", cat: "melee", look: "sword", dmg: 280, delay: 666.67, range: 82, arc: 1.05, price: 0, req: [70, 120], len: 42, color: "#ff8a3a", burn: 40 },
  // munição infinita, mas superaquece: segure o tiro com cuidado
  { id: "minigun_inf", rarity: SUPREME_RARITY, name: "Minigun Infernal", short: "Infernal", cat: "machinegun", look: "minigun", dmg: INFERNAL_BASE_DAMAGE * 1.15, pellets: 3, delay: 65.336, mag: 600, reload: 3250, ammo: "", price: 0, credits: 7000, req: [100, 120], minLevel: 25, len: 36, color: "#8a6a4a", slow: 20, infinite: true, bossArmorPenetration: .15, noCrit: true, spread: 0.2, sound: [1, 1] },
  // Variante fabricável: mesma arma, carregador finito e recarga com munição de reserva.
  { id: "minigun_inf_oficina", name: "Minigun Infernal (Oficina)", short: "Infernal Of.", cat: "machinegun", look: "minigun", dmg: INFERNAL_BASE_DAMAGE * 1.07, pellets: 3, delay: 65.336, mag: 600, reload: 3250, ammo: "5.56", price: 0, req: [100, 120], minLevel: 25, len: 36, color: "#8a6a4a", slow: 20, spinup: true, bossArmorPenetration: .05, noCrit: true, spread: 0.2, sound: [1, 1] },
  // ---------- Evento de Natal (dano Cryo: deixa o zumbi mais lento e atacando mais devagar) ----------
  // cai só nas Caixas de Natal (1%), intransferível
  { id: "pistola_natal", name: "Pistola Natalina", short: "P. Natalina", cat: "pistols", look: "pistol", dmg: 100, delay: 666.67, mag: 18, reload: 1750, ammo: ".50", price: 0, req: [0, 0], len: 18, color: "#b02a2a", noCrit: true, cryo: 0.5, cryoMs: 1000, scrap: 100, scrapMC: 100, upCost: 81000, eventOnly: true, noTrade: true },
  // só na Loja de Créditos (300 créditos). Modelo: "Candy Shotgun" por Yogensia (sketchfab.com/yogensia), CC-BY-NC-SA-4.0
  { id: "heritage_dupla", name: "Heritage Rough Rider Dupla", short: "Rough Rider Dupla", cat: "pistols", look: "revolver", dmg: 50, delay: 500 / (1.5 * 1.25), knock: true, mag: 20, reload: 1000, ammo: "9mm", price: 0, req: [50, 50], len: 14, color: "#593b29", noLoot: true, dual: true, dualVolley: true },
  { id: "rose_dupla", name: "Pistola Rose Dupla", short: "Rose Dupla", cat: "pistols", look: "revolver", dmg: 150, speed: 15, delay: 500 / (1.5 * 1.25 * 1.25), knock: true, knockMultiplier: 1.2, mag: 40, reload: 1000, ammo: "9mm", price: 0, req: [100, 120], len: 14, color: "#dbd0bf", noLoot: true, dual: true, dualVolley: true },
  { id: "destiny_dupla", name: "Destiny Dupla", short: "Destiny Dupla", rarity: SUPREME_RARITY, special: true, cat: "pistols", look: "revolver", dmg: 200, fixedCritChance: 60, pellets: 1, speed: 16.5, delay: 500 / (1.5 * 1.25 * 1.25 * 1.1), knock: true, knockMultiplier: 1.2 * 1.1, mag: 40, reload: 1000 / 1.2, ammo: "9mm", price: 0, credits: 2000, req: [100, 135], len: 14, color: "#dbd0bf", noLoot: true, dual: true, dualVolley: true },
  { id: "escopeta_mt30", name: "Escopeta MT 30", short: "MT 30", cat: "shotguns", look: "shotgun", dmg: 20,
    pellets: 40, randomPelletSpread: 20 * Math.PI / 180, delay: 500 / 1.45, speed: 20.625, mag: 20, reload: 1000, ammo: "cartucho",
    price: 0, req: [50, 0], len: 30, color: "#9be1ff", life: 380, noLoot: true, knock: true, cryo: .2, cryoMs: 1000, cryoChance: .1,
    enhancedKnockback: true, knockMultiplier: 4.95 },
  { id: "dose", noLoot: true, name: "Shotgun Sweet", short: "Sweet", cat: "shotguns", look: "shotgun", dmg: 12, pellets: 20, delay: 500, mag: 35, reload: 3250, ammo: "cartucho", price: 0, req: [50, 0], minLevel: 25, len: 27, color: "#c8323c", spread: 0.33, life: 380, noCrit: true, cryo: 0.2, cryoMs: 1000, scrap: 57650, scrapMC: 115300, upCost: 126830, credits: 750, eventOnly: true, dual: true },
  // sem arma na mão
  { id: "empaladora_rr10", rarity: { name: "Mítica", color: "#fa60dd" }, name: "Empaladora RR-10", short: "Empaladora", cat: "rifles", look: "crossbow", dmg: 175, delay: 1000 / 7.5, mag: 16, reload: 4250, reloadMin: 290, req: [null, 120], minLevel: 25, ammo: "virote", len: 30, speed: 15, life: 1300, color: "#ff6533", sound: [0, 0], spread: 39.6 * Math.PI / 360, armorPenetration: .5, passOnly: "emergente", infernal: true, muzzleFlash: false, burst: 4, mastery: 5000, fixedUp: [9, 8, 9], noTrade: true },
  { id: "dominadora_x10", name: "Dominadora X-10", short: "Dominadora", cat: "shotguns", look: "ar", dmg: 20, pellets: 15, delay: 1000 / 5.734625, theoreticalRate: 6.5, mag: 24, reload: 2250, reloadMin: 270, req: [50, 120], minLevel: 50, ammo: "10 Gauge", len: 29, speed: 22, life: 350, color: "#fa60dd", rarity: { name: "Mítica", color: "#fa60dd" }, spread: 39.6 * Math.PI / 360, pelletSpread: 18 * Math.PI / 360, effectiveMeters: 14.946778125, falloff: .3, bossArmorPenetration: .15, enhancedKnockback: true, noCrit: true, stun: .15, stunMs: 1000, passOnly: "black", infernal: true, mastery: 10000, fixedUp: [12, 12, 12], noTrade: true },
  { id: "punhos",   name: "Punhos",        cat: "melee", look: "fists",   dmg: 8,   delay: 400,  range: 34, arc: 0.7,  price: 0,    req: [0, 0],   len: 8,  color: "#d2b48c", fists: true }
];
const craftedVindicator = WLIST.find(weapon => weapon.id === "vingador");
WLIST.push({...craftedVindicator, id:"vingador_saque", name:"Sniper do Vingador (Saqueada)",
  rarity:null, dmg:craftedVindicator.dmg * .85, craftOnly:false, noLoot:true});
// raridade de cada arma: 0 comum · 1 incomum · 2 rara · 3 épica · 4 lendária
const W_RAR = {
  heritage_dupla: 3, rose_dupla: 4, destiny_dupla: 4, escopeta_mt30: 4,
  brasa_fantasma: 4,
  pistola: 0, colt: 0, faca: 0, taco: 0, uzi: 0, canoduplo: 0,
  glock: 1, revolver: 1, mp5: 1, escopeta: 1, caca: 1, facao: 1, katana: 1, machado: 1, silenciada: 1,
  deagle: 2, p90: 2, ak47: 2, m4: 2, fal: 2, spas: 2, sniper: 2, marreta: 2, serra: 2,
  vector: 3, scar: 3, m249: 3, aa12: 3, barrett: 3, espada: 3, minigun: 3, lancachamas: 3, lamina: 3,
  revolver_orn: 3, incendiaria: 3, choque: 3, baioneta: 3, lancador: 3,
  ak_ouro: 4, katana_dragao: 4, trovao: 4, vingador: 4, vingador_saque: 4, besta: 4, pistolalamina: 4, espadaserra: 4, espadafogo: 4, minigun_inf: 4, minigun_inf_oficina: 4, pistola_natal: 4, dose: 3, empaladora_rr10: 4, dominadora_x10: 4, punhos: 0
};
// arte das folhas em img/ usada por cada arma (tint = filtro de cor)
const W_SPR = {
  brasa_fantasma: "smg",
  pistola: "pistol_sil", silenciada: "pistol_sil", revolver: "revolver", m4: "m4", ak47: "ak", fal: "ak", mp5: "smg", uzi: "smg",
  escopeta: "shotgun_pump", canoduplo: "shotgun_pump", sniper: "sniper", caca: "sniper", barrett: "sniper", besta: "crossbow",
  minigun: "minigun", machado: "axe", taco: "spikebat", facao: "machete", revolver_orn: "revolver_orn", baioneta: "bayonet",
  pistolalamina: "gunblade", lancador: "spiked", espadaserra: "chainsword", minigun_inf: "minigun_orn", minigun_inf_oficina: "minigun_orn",
  espadafogo: "flamesword", ak_ouro: "ak", incendiaria: "shotgun_pump", choque: "o_sniper2", scar: "o_ar",
  // pacote CC0 "2D Guns" (OpenGameArt)
  colt: "o_pistol", glock: "o_pistol2", deagle: "o_pistol3", vector: "o_smg", p90: "o_smg2", spas: "o_shotgun2", aa12: "o_shotgun",
  caca: "o_sniper", barrett: "o_sniper2", vingador: "o_sniper2", vingador_saque: "o_sniper2", fal: "o_ar2", m249: "o_ar2"
};
const W_TINT = { ak_ouro: "sepia(1) saturate(4) hue-rotate(-12deg) brightness(1.25)", incendiaria: "sepia(0.6) saturate(3) hue-rotate(-25deg)",
  choque: "hue-rotate(-20deg) saturate(2.2) brightness(1.1)", barrett: "grayscale(0.7) brightness(0.75)", uzi: "brightness(0.8)",
  canoduplo: "sepia(0.4) brightness(0.9)", scar: "sepia(0.8) saturate(1.4) brightness(1.05)", m249: "grayscale(0.8) brightness(0.65) contrast(1.3)",
  p90: "hue-rotate(60deg) saturate(0.8)", aa12: "grayscale(0.8) brightness(0.7)", glock: "grayscale(0.9) brightness(0.7)", deagle: "grayscale(0.6) brightness(1.15)" };
// ícone de cada munição
const AMMO_SPR = { "9mm": "o_mag", ".45": "o_mag2", "5.56": "o_mag3", "7.62": "o_bullet_l", ".50": "o_bullet_l", "12.7mm Rifle": "o_bullet_l", "granada": "o_grenade", "virote": "crossbow" };
const CRAFT_ONLY = ["escopeta_mt30", "rose_dupla", "heritage_dupla", "lancachamas_natalino", "besta", "serra", "lancachamas", "lamina", "trovao", "vingador", "minigun_inf_oficina", "brasa_fantasma"];
WLIST.push({
  ...WLIST.find(weapon => weapon.id === "mp5"),
  id: "brasa_fantasma", name: "Brasa-Fantasma", categoryLabel: "Submetralhadora",
  dmg: 175.47, mag: 50, delay: 60000 / 1080, reload: 1350, spread: .30, len: 23, noCrit: true,
  req: [60, 110], minLevel: 0, price: 0, shop: 0, legendary: true, noLoot: true,
});

      const originalFlamer = WLIST.find(w => w.id === "lancachamas");
      WLIST.push({ ...originalFlamer, id:"lancachamas_natalino", name:"Lança-chamas Natalino",
        short:"Natalino", credits:2000, dmg:35, mag:200, burn:4, life:originalFlamer.life * 2, special:true, rarity:SPECIAL_RARITY, noLoot:true, muzzleFlash:false });
WLIST.push({
  ...WLIST.find(weapon => weapon.id === "minigun_inf"),
  dmg: INFERNAL_BASE_DAMAGE,
  id:"minigun_inf_dupla", name:"Minigun Vulcão Gêmeo", short:"Vulcão Gêmeo",
  noLoot:true, adminExclusive:true, price:0, credits:10000, req:[0,0], minLevel:0
});
W_RAR.minigun_inf_dupla = W_RAR.minigun_inf;
W_SPR.minigun_inf_dupla = W_SPR.minigun_inf;
      const WDEF = {};
    
WLIST.forEach((d) => {
  WDEF[d.id] = d;
  d.melee = d.cat === "melee";
  const s = d.sound || CAT_SOUND[d.cat];
  d.sound = s[0]; d.hear = s[1];
  [d.aggroChance, d.aggroRadius, d.aggroHorde] = weaponAggro(d);
  d.rar = W_RAR[d.id] != null ? W_RAR[d.id] : 0;
  d.spr = W_SPR[d.id]; d.tint = W_TINT[d.id];
  d.craftOnly = CRAFT_ONLY.includes(d.id);
  if (d.id === "taco") { d.name = "Taco com pregos"; d.bleed = 0.25; }
});
// armas retiradas: saves antigos com esses ids continuam funcionando (viram Revólver e M4)
Object.defineProperties(WDEF, { revolver_orn: { value: WDEF.revolver }, baioneta: { value: WDEF.m4 } });
function weaponRarity(d) { return d.rarity || RARITY[d.rar]; }
function rarColor(d) { return weaponRarity(d).color; }
// IDs do jogo antigo (armas por número) para migrar saves
const OLD_IDS = ["pistola", "ak47", "deagle", "katana", "uzi", "escopeta", "sniper", "machado", "ak_ouro", "katana_dragao"];

// ---------- Materiais e receitas ----------
const FIELD_HAMMER_ID = "martelo_campo";
const BRASA_BLUEPRINT = "blueprint_brasa_fantasma";
const DRONE_BLUEPRINT_DROP_CHANCE = 0.012;
const MATS = {
  blueprint_drone_combate: { name: "Blueprint Drone de Combate", price: 0, chance: 0, rar: 4, blueprint: true, short: "DRONE DE COMBATE" },
  blueprint_destiny_dupla: { name: "Blueprint Destiny Dupla", price: 0, credits: 990, chance: 0, rar: 4, blueprint: true, short: "DESTINY DUPLA" },
  blueprint_rose_dupla: { name: "Blueprint Rose Dupla", price: 0, chance: 0.001, rar: 4, blueprint: true, short: "ROSE DUPLA" },
  blueprint_vulcao_gemeo: {name:"Blueprint Minigun Vulcão Gêmeo",price:0,chance:0.0006,rar:4,blueprint:true,short:"VULCÃO GÊMEO"},
        blueprint_lancachamas_natalino: { name:"Blueprint Lança-chamas Natalino", price:0, chance:.00067,
          rar:4, blueprint:true, short:"LANÇA-CHAMAS NATALINO", art:"img/mats/blueprint_lancachamas_natalino.png" },
  [BRASA_BLUEPRINT]: {
    name: "Blueprint Brasa-Fantasma", price: 0, chance: 0.00067, rar: 4, blueprint: true,
    art: "img/mats/blueprint_brasa_fantasma.png", short: "BRASA-FANTASMA",
    description: "Leve uma Peça de Ignição e este blueprint à Oficina para fabricar a Brasa-Fantasma."
  },
  retalho_veludo: { name: "Retalho de Veludo Vermelho", price: 0, art: "img/mats/retalho_veludo.png" },
  manto_veludo: { name: "Manto de Veludo", price: 0, art: "img/mats/manto_veludo.png" },
  fecho_dourado: { name: "Fecho Dourado", price: 0, art: "img/mats/fecho_dourado.png" },
  [BRASA_IGNITION_STAGE.item]: {
    name: "Peça de Ignição", price: 0, art: "img/mats/peca_ignicao.png",
    description: "Material da Operação Brasa-Fantasma, encontrado no loot comum das zonas Laranja e Vermelha."
  },
  [FIELD_HAMMER_ID]: { name: "Martelo de Campo", price: 200000, description: "Ferramenta reutilizável para montar a Vedação de Campo. Leve na mochila." },
  blueprint_pistola: {"name":"Blueprint Heritage Rough Rider Dupla","price":0,"chance":0.001,"rar":4,"blueprint":true,"short":"ROUGH RIDER"},
  blueprint_escopeta: {"name":"Blueprint Escopeta MT 30","price":0,"credits":750,"chance":0.001,"rar":4,"blueprint":true,"short":"ESCOPETA"},
  blueprint_fuzil: {"name":"Blueprint Minigun Infernal","price":0,"credits":4000,"chance":0.001,"rar":4,"blueprint":true,"short":"FUZIL"},
  blueprint_sniper: {name:"Blueprint de Sniper",price:0,credits:4000,chance:0,rar:4,blueprint:true,short:"SNIPER"},
  blueprint_rifle_trovao: {name:"Blueprint Rifle Trovão",price:0,chance:0.0005/3,rar:4,blueprint:true,short:"TROVÃO"},
  blueprint_besta: {name:"Blueprint de Besta",price:0,chance:0.0005/3,rar:4,blueprint:true,short:"BESTA"},
  blueprint_sniper_vingador: {name:"Blueprint Sniper do Vingador",price:0,chance:0.0005/3,rar:4,blueprint:true,short:"VINGADOR"},
  reset_stats: { name: "Cartão Reset de Stats", price: 5000 },
  trindade_eterna: { name: "Trindade · 100 anos", price: 70000000 },
  token_loja: { name: "Token da Loja", price: 0 },
  gorro_natal: { name: "Gorro de Natal", price: 0 },
  horror_cup_inicial: { name: "Horror Cup — Inicial", price: 0, event: "bug", eventTheme: "halloween", eventTier: "inicial", art: "img/mats/horror_cup.png", description: "Halloween · material Inicial · chefes das regiões Azul, Verde, Amarela e Laranja" },
  horror_cup_avancado: { name: "Horror Cup — Avançado", price: 0, event: "bug", eventTheme: "halloween", eventTier: "avancado", art: "img/mats/horror_cup.png", description: "Halloween · material Avançado · chefes da região Vermelha em diante" },
  pumpkin_head_inicial: { name: "Pumpkin Head — Inicial", price: 0, event: "bug", eventTheme: "pascoa", eventTier: "inicial", art: "img/mats/pumpkin_head.png", description: "Páscoa · material Inicial · chefes das regiões Azul, Verde, Amarela e Laranja" },
  pumpkin_head_avancado: { name: "Pumpkin Head — Avançado", price: 0, event: "bug", eventTheme: "pascoa", eventTier: "avancado", art: "img/mats/pumpkin_head.png", description: "Páscoa · material Avançado · chefes da região Vermelha em diante" },
  caixa_implante_avancada: { name: "Caixa Avançada de Implante", price: 0 },
  sucata:      { name: "Sucata de metal",          price: 40 },
  pecas:       { name: "Peças de arma",            price: 90 },
  eletronicos: { name: "Componentes eletrônicos",  price: 140 },
  nucleo:      { name: "Núcleo raro",              price: 0 },
  placa:       { name: "Placa de blindagem",       price: 0 },
  // componentes dos implantes X e Err X (Oficina): caem da região Vermelha para cima; Coração do Demônio só de chefes
  placa_circuito:     { name: "Placa de circuito",      price: 0 },
  interface_implante: { name: "Interface de implante",  price: 0 },
  bateria_implante:   { name: "Bateria de implante",    price: 0 },
  sucata_rara:        { name: "Sucata de metal raro",   price: 0 },
  coracao_demonio:    { name: "Coração do Demônio",     price: 0 },
  cofre10k:    { name: "Cofre 100.000", price: 1000, shop: 1250000, cashProtection: 100000 },
  cofre100k:   { name: "Cofre 200.000", price: 10000, shop: 2550000, cashProtection: 200000 },
  cofre500k:   { name: "Cofre 500.000", price: 50000, shop: 4350000, cashProtection: 500000 },
  cofre1m:     { name: "Cofre 1.000.000", credits: 350, cashProtection: 1000000 }
};
const SAFE_IDS = ["cofre10k", "cofre100k", "cofre500k", "cofre1m"];
function cashProtection(pack = player.pack) {
  return pack.reduce((limit, it) => Math.max(limit,
    it && it.kind === "mat" && it.qty > 0 ? (MATS[it.id] && MATS[it.id].cashProtection) || 0 : 0), 0);
}
function safeDescription(id) { return `Protege até $${MATS[id].cashProtection.toLocaleString("pt-BR")} ao morrer.`; }
const NATAL_CAPE_RECIPE = { clothing: "capa_natalina", mats: { manto_veludo: 1, fecho_dourado: 1 }, money: 0, level: 0 };
const RECIPES = [
  { id: "escopeta_mt30", mats: { blueprint_escopeta: 4, sucata: 150, pecas: 150, coracao_demonio: 1 }, money: 5000000, level: 0 },
  { id: "destiny_dupla", disabled: true, needWeapon: "rose_dupla", mats: { blueprint_destiny_dupla: 4, sucata: 350, nucleo: 35, pecas: 250 }, money: 6000000, level: 0 },
  { id: "rose_dupla", needWeapon: "heritage_dupla", mats: { blueprint_rose_dupla: 5, sucata: 200, nucleo: 35, pecas: 250 }, money: 4000000, level: 0 },
  { id: "heritage_dupla", mats: { blueprint_pistola: 5, sucata: 100, nucleo: 25, pecas: 100 }, money: 2000000, level: 0 },
  {id:"minigun_inf_dupla", needCreditInfernal:true, mats:{blueprint_vulcao_gemeo:2,nucleo:150,eletronicos:170,pecas:510,coracao_demonio:3},money:25000000,level:0},
        { id:"lancachamas_natalino", mats:{ blueprint_lancachamas_natalino:2, coracao_demonio:2, nucleo:25, sucata:25 }, money:6000000, level:0 },
  { id: "brasa_fantasma", mats: { [BRASA_BLUEPRINT]: 1, [BRASA_IGNITION_STAGE.item]: 1 }, money: 0, level: 0 },
  { id: "serra",       mats: { sucata: 6, pecas: 3, eletronicos: 3 },     money: 20000, level: 10 },
  { id: "lancachamas", mats: { sucata: 8, pecas: 5, eletronicos: 3 },     money: 35000, level: 15 },
  { id: "lamina",      mats: { sucata: 10, pecas: 4, nucleo: 1 },         money: 60000, level: 25 },
  { id: "trovao", mats: { pecas: 30, sucata: 20, coracao_demonio: 2, nucleo: 50, blueprint_sniper: 1 }, money: 10000000, credits: 250, level: 75 },
  { id: "besta", mats: { pecas: 12, eletronicos: 6, nucleo: 5, blueprint_sniper: 1 }, money: 2000000, level: 40 },
  { id: "vingador", mats: { pecas: 25, sucata: 17, coracao_demonio: 2, nucleo: 35, blueprint_sniper: 1 }, money: 9000000, credits: 230, level: 75 },
  { id: "minigun_inf_oficina", mats: { pecas: 14, eletronicos: 10, nucleo: 4, blueprint_fuzil: 1 },   money: 250000, level: 60 },
  // colete nº 10: craft difícil (precisa ter o nº 9, que é consumido)
  { vest: 9, mats: { sucata: 40, pecas: 30, eletronicos: 20, nucleo: 8, placa: 3 }, money: 500000, level: 100, needVest: 8 },
  // implantes X: 3 do tier 2 correspondente · Err X: 2 do X correspondente (needImp = implantes consumidos da mochila de implantes)
  ...["perception", "violence", "hyper", "ironskin", "salvage"].flatMap((n) => [
    { implant: "x_" + n, needImp: { ["t2_" + n]: 3 }, mats: { placa_circuito: 1, interface_implante: 1, bateria_implante: 1, coracao_demonio: 1, sucata_rara: 1 }, money: 1000000, level: 50 },
    { implant: "errx_" + n, needImp: { ["x_" + n]: 2 }, mats: { placa_circuito: 1, interface_implante: 1, bateria_implante: 1, sucata_rara: 1 }, money: 1000000, level: 50 }
  ]),
  // evento de Natal: Gorros caem nas Caixas de Natal
  { implant: "implante_natal", mats: { gorro_natal: 10 }, money: 2000000, level: 1 },
  // Os componentes de evento têm IDs separados; não há conversão entre dificuldades.
  ...["inicial", "avancado"].map(tier => ({
    implant: "ovo_pesadelo_" + tier, bugTier: tier,
    mats: { interface_implante: 6, bateria_implante: 1, placa_circuito: 5,
      ["horror_cup_" + tier]: 5, ["pumpkin_head_" + tier]: 5 },
    money: 2000000, level: 1,
  })),
  { implant: "eye_of_zeus", needImp: { errx_ironskin: 1 }, mats: { interface_implante: 4, bateria_implante: 2, sucata_rara: 2, placa_circuito: 1 }, money: 7000000, level: 1 },
  NATAL_CAPE_RECIPE,
];
// chance de achar material em cada lugar
const MAT_CHANCE = { airdrop: 1, corpse: 0.08, boss: 1, chest: 0.4, trash: 0.12, dumpster: 0.3, crate: 0.4, car: 0.35, "Bancada": 0.6, "Armário de armas": 0.3, "Vitrine": 0.2, "Mesa": 0.08, "Arquivo": 0.06 };

// ---------- Melhorias (até 8 em cada) ----------
const UP_MAX = 8;
const UP_STATS = [
  { id: "acc", name: "Precisão" },
  { id: "dmg", name: "Dano" },
  { id: "rel", name: "Velocidade de recarga" }
];
function upEffect(d, stat, lv) {
  if (stat === "dmg") return `+${Math.round(lv * 6)}% de dano`;
  if (stat === "acc") return d.melee ? `+${lv * 4}% de alcance` : `-${lv * 9}% de dispersão`;
  return d.melee ? `-${lv * 4}% de tempo entre golpes` : `-${lv * 6}% no tempo de recarga`;
}
// Each roll replaces every stat, including when the old roll was stronger.
function rollUpgrades(stats, max, random = Math.random) {
  return Object.fromEntries(stats.map(s => [s.id, 1 + Math.floor(random() * max)]));
}
function upgradeCost(inst) {
  const d = WDEF[inst.id];
  if (weaponSellable(inst)) return { money: weaponBaseSellPrice(d), mats: { sucata: 2 }, fixed: true };
  if (d.upCost) return { money: d.upCost, mats: { sucata: 2 } };
  return { money: Math.round(2400 + (d.special || d.legendary ? 3000 : d.price) * 2.4), mats: { sucata: 2 } };
}
const VEST_UP_MAX = 24;
const VEST_UP_STATS = [{ id: "armor", name: "Armadura" }, { id: "speed", name: "Velocidade" }];
function cleanVestUpgrade(up) {
  const out = {};
  for (const s of VEST_UP_STATS) {
    const n = Number(up && up[s.id]);
    out[s.id] = Number.isFinite(n) ? clamp(Math.floor(n), 0, VEST_UP_MAX) : 0;
  }
  return out;
}
function vestUpgrade(i = save.vest) {
  const gift = save.giftVests[i];
  if (isPassVest(gift)) return cleanVestUpgrade(VESTS[gift.id].passUpgrades);
  return cleanVestUpgrade(i >= 0 && save.vestUpgrades ? save.vestUpgrades[i] : null);
}
function vestUpgradeCost(i) {
  return { money: vestBaseSellPrice(vestDefinition(i)), mats: { sucata: 2 }, fixed: true };
}
function vestSpeedBonus() { if (!vestEff()) return 0; return vestUpgrade().speed + (vestDefinition(save.vest)?.speed || 0); }

// ---------- Instâncias de armas ----------
// Inventário: 14 espaços iniciais, +2 a cada 5 níveis, máximo de 30 no nível 40.
const SLOT_N = 3, PACK_MAX = 40, VAULT_MAX = 400; // 30 espaços base e até 10 na mochila equipada
function packCapacity(level = player.level) {
  const lv = Math.max(1, Number.isFinite(Number(level)) ? Math.floor(Number(level)) : 1);
  return Math.min(PACK_MAX, fmBackpackBase(lv) + (fmBackpackEquipped()?.slots || 0));
}
function packSlotUnlockLevel(index) {
  return index < 14 ? 1 : 5 * (Math.floor((index - 14) / 2) + 1);
}
function newInst(id, up) { return { kind: "weapon", id, up: Object.assign({ acc: 0, dmg: 0, rel: 0 }, up || {}), ammo: WDEF[id].mag || 0 }; }
function passWeaponUp(d, kills) {
  const [acc, dmg, rel] = d.id === "dominadora_x10" && kills >= d.mastery ? [20,20,20] : d.fixedUp;
  return { acc, dmg, rel };
}
function infiniteReserve(d, inst) { return d.infinite || (d.id === "empaladora_rr10" && inst?.passKills >= d.mastery); }
function isTemporaryVulcao(item) {
  return item?.id === "minigun_inf_dupla" && Boolean(item.presente && item.semTroca && item.validadeDias > 0);
}
function usesBoostedVulcaoDamage(item) {
  return isTemporaryVulcao(item) || (item?.id === "minigun_inf_dupla" && item.creditShopOrigin === true);
}
const VULCAO_GRENADE_MASTERY = 20000;
function vulcaoGrenadeKills(item) {
  return item?.id === "minigun_inf_dupla" && item.creditShopOrigin === true && !item.validadeDias
    ? clamp(Math.floor(Number(item.vulcaoGrenadeKills) || 0), 0, VULCAO_GRENADE_MASTERY) : 0;
}
function hasInfiniteVulcaoGrenades(item) {
  return vulcaoGrenadeKills(item) === VULCAO_GRENADE_MASTERY;
}
function recordVulcaoGrenadeKill(item) {
  if (item?.id !== "minigun_inf_dupla" || item.creditShopOrigin !== true || item.validadeDias || hasInfiniteVulcaoGrenades(item)) return;
  item.vulcaoGrenadeKills = vulcaoGrenadeKills(item) + 1;
  if (hasInfiniteVulcaoGrenades(item)) toast("Maestria concluída · Granadas infinitas");
  checkpoint("maestria do lança-granadas Vulcão Gêmeo");
}
function vulcaoSerralumeMultiplier(item) {
  return item?.id === "minigun_inf_dupla" && isSerralumeArea(world?.cell) ? 2 : 1;
}
function vulcaoGrenadeDamage(item) {
  return WDEF.lancador.dmg * (usesBoostedVulcaoDamage(item) ? 1.10 : 1) * vulcaoSerralumeMultiplier(item);
}
function wStat(inst) {
  const d = WDEF[inst ? inst.id : "punhos"], u = inst ? inst.up : { acc: 0, dmg: 0, rel: 0 };
  if (d.passOnly) {
    const up = passWeaponUp(d, inst?.passKills);
    return { dmg: d.dmg * (1 + .06 * up.dmg), spread: d.spread * Math.max(0, 1 - .045 * up.acc),
      reload: Math.max(d.reloadMin, d.reload * (1 - .035 * up.rel)), delay: d.delay, range: 0 };
  }
  return {
    dmg: d.dmg * (1 + 0.06 * u.dmg) * (usesBoostedVulcaoDamage(inst) ? 1.25 : 1) * vulcaoSerralumeMultiplier(inst),
    spread: (d.spread || 0.03) * (1 - 0.09 * u.acc),
    // Rifles: recarga 15% mais lenta, mantendo upgrades e atributos ativos.
    reload: (d.reload || 0) * (1 - 0.06 * u.rel) * (d.cat === "rifles" && !d.thunder && !d.vindicator ? 1.15 : 1),
    delay: d.melee ? d.delay * (1 - 0.04 * u.rel) : d.delay,
    range: d.melee ? d.range * (d.fists ? 1 : 1.25) * (1 + 0.04 * u.acc) : 0
  };
}
// Trovão: limites adaptados ao cap de 100 pontos dos atributos gerais.
function thunderReloadTime(st) {
  const progress = Math.max(0, Math.min(1, A("reload") / 100));
  const base = 280 + (st.reload - 280) * (1 - progress);
  return Math.max(280, base * (1 - Math.max(-0.5, Math.min(0.6, player.fx.reload / 100))));
}
function thunderSpread(st) {
  const progress = Math.max(0, Math.min(1, A("acc") / 49));
  return st.spread * (1 - progress) * (1 - Math.max(0, Math.min(0.6, player.fx.accImp / 100)));
}
function vindicatorCritChance() { return Math.min(80, Math.max(15, 15 + 65 * Math.max(0, Math.min(1, A("crit") / 79)) + (player.fx.crit || 0))); }
function passWeaponReload(d, st) {
  const progress = Math.max(0, Math.min(1, A("reload") / 100));
  const implant = Math.max(-.5, Math.min(.6, (player.fx.reload || 0) / 100));
  return Math.max(d.reloadMin, (d.reloadMin + (st.reload - d.reloadMin) * (1 - progress)) * (1 - implant));
}
function passWeaponSpread(st) {
  return st.spread * (1 - Math.max(0, Math.min(1, A("acc") / 100))) * (1 - Math.max(0, Math.min(.6, (player.fx.accImp || 0) / 100)));
}
function passWeaponCrit(d) { return d.noCrit ? 0 : vindicatorCritChance(); }
function curInst() { return player.slots[player.cur]; }
function curW() { const i = curInst(); return WDEF[i ? i.id : "punhos"]; }
function upSum(inst) { return inst.up.acc + inst.up.dmg + inst.up.rel; }
function instName(inst) {
  const d = WDEF[inst.id];
  if (d.passOnly) return d.name + (d.burst ? (infiniteReserve(d, inst) ? " Unlimited (NGC)" : " (NGC)") : " (HGC)");
  const s = upSum(inst);
  return d.name + (inst.gc && inst.up.acc === 8 && inst.up.dmg === 8 && inst.up.rel === 8 ? " (GC)" : (s ? ` +${s}` : ""));
}
function canUse(d) {
  if (d.id === "destiny_dupla") {
    const item = curInst();
    if (item?.id==="destiny_dupla"&&item.presente==="55b59855-cdcb-421b-995d-f1b23c003c56"&&fmCloud.isActive()&&fmCloud.userId()==="b73f4107-4b55-4171-926d-7959aa1a747f"&&fmWorld.nowMs()<Math.min(Date.parse("2026-12-12T07:24:34.228Z"),Number(item.expiraEm)||Infinity))
      return !d.minLevel || player.level >= d.minLevel;
  }
  if (d.id === "minigun_inf_dupla") {
  const item = curInst();
  if (item?.id === d.id && item.validadeDias && item.expiraEm && item.expiraEm <= fmWorld.nowMs()) return false;
  return (canUseMarcosMinigun() || (fmCloud.isActive() && item?.id === d.id && item.semTroca && (item.presente || item.workshopVulcao === true || item.creditShopOrigin === true)));
} if (adm.noReq || d.fists) return true; return A("str") >= d.req[0] && A(d.cat) >= d.req[1] && (!d.minLevel || player.level >= d.minLevel); }
function reqText(d) { if (d.id === "minigun_inf_dupla") return "Sem requisito de proficiência"; return `${d.minLevel ? `Nível ${d.minLevel}+ · ` : ""}Força ${d.req[0] == null ? "a definir" : d.req[0]} · ${CATNAME[d.cat]} ${d.req[1]}`; }
function dmgMult(d) {
  const m = 1 + (A(d.cat) - 10) * 0.005;
  return m * (d.melee ? 1 + (A("str") - 10) * 0.01 : 1 + (A("acc") - 10) * 0.003) * collectionMultiplier("damage") * (equipmentPagesUI?.damageMultiplier(d) ?? 1);
}
// coloca a arma num slot vazio; senão na mochila
function addWeapon(inst) {
  const e = player.slots.indexOf(null);
  if (e >= 0) { player.slots[e] = inst; return "slot"; }
  if (packUsed() < packCapacity()) { player.pack.push(inst); return "pack"; }
  return null;
}
function addMat(id, n, list, max, loot = false) {
  list = list || player.pack;
  max = list === player.pack ? Math.min(max || PACK_MAX, packCapacity())
    : list === save.vault ? Math.min(max || VAULT_MAX, fmVaultCapacity()) : (max || VAULT_MAX);
  const st = list.find((it) => it.kind === "mat" && it.id === id && !it.validadeDias && !!it.loot === loot);
  if (!st && (list === player.pack ? packUsed() : list.length) >= max) return false;
  if (id === "token_loja" && (list === player.pack || list === save.vault)) save.collectionShopTokenFound = true;
  if (st) st.qty += n;
  else list.push({ kind: "mat", id, qty: n, loot });
  return true;
}
// materiais da mochila contam sempre; os do baú contam quando você está num posto
function matCount(id) {
  let n = 0;
  for (const it of player.pack) if (it.kind === "mat" && it.id === id) n += it.qty;
  if (inSafe()) for (const it of save.vault) if (it.kind === "mat" && it.id === id) n += it.qty;
  return n;
}
function takeMat(id, n) {
  for (const list of [player.pack, save.vault]) {
    for (const it of list) if (n > 0 && it.kind === "mat" && it.id === id) { const t = Math.min(n, it.qty); it.qty -= t; n -= t; }
    for (let i = list.length - 1; i >= 0; i--) if (list[i].kind === "mat" && list[i].qty <= 0) list.splice(i, 1);
  }
}
function hasMats(mats) { return Object.keys(mats).every((k) => matCount(k) >= mats[k]); }
function allMyWeapons() { return [...player.slots.filter(Boolean), ...player.pack.filter((it) => it.kind === "weapon")]; }
// Cada grupo entra no sorteio na região mínima e segue os pesos de raridade da região.
const AMMO_LOOT_TIERS = [
  { minRegion: 0, types: ["9mm", "cartucho"] },
  { minRegion: 0, types: [".45", "5.56"] },
  { minRegion: 2, types: [".50", "7.62", "combustível"] },
  { minRegion: 4, types: ["virote", "granada"] },
  { minRegion: 7, types: ["Célula de Energia", "12.7mm Rifle", "10 Gauge"] },
];
function randomAmmoDrop(zone) {
  const region = regionOf(zone);
  // Munições já liberadas ainda podem cair nas regiões seguintes, mesmo com peso regional zero.
  const weights = REGIONS[region].loot.map((weight, tier) =>
    region >= AMMO_LOOT_TIERS[tier].minRegion ? Math.max(1, weight) : 0
  );
  let roll = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
  const tier = weights.findIndex(weight => (roll -= weight) < 0);
  return pick(AMMO_LOOT_TIERS[tier].types);
}
// sorteia a raridade pela região (VIP puxa para raridades maiores) e depois uma arma dessa raridade
const REGULAR_LEGENDARY_REGION = 4; // Vermelha
const NATAL_LEGENDARY_REGION = 3;   // Laranja
const HIGH_REGION_EQUIPMENT = 7;  // Roxa e Cinza
function rollRarity(zone, boost, minLegendaryRegion = null, maxRarity = 4, eligible = null, weights = null) {
  const region = regionOf(zone);
  const weaponDrop = minLegendaryRegion !== null;
  const earlyVip = weaponDrop && region < 2 && vipActive();
  let w = (weights ?? REGIONS[region].loot).slice();
  if (earlyVip) boost = Math.max(1, boost);
  if (player && player.fx && Math.random() * 100 < player.fx.luck) boost++;
  for (let b = 0; b < boost; b++) w = w.map((v, i) => v * 0.65 + (i > 0 ? w[i - 1] * 0.35 : 0));
  if (earlyVip) {
    // Na Azul, o VIP tem como referência metade do primeiro bônus de lendária da Verde.
    // Nas duas áreas, metade da chance de lendária vira chance de épica.
    const legendaryWeight = region === 0 ? Math.max(w[4], REGIONS[1].loot[3] * 0.35 * 0.5) : w[4];
    const allowedWeight = legendaryWeight * 0.5;
    w[3] += w[4] - allowedWeight;
    w[4] = allowedWeight;
  } else if (weaponDrop && region < minLegendaryRegion) {
    w[3] += w[4];
    w[4] = 0;
  }
  w.length = Math.min(w.length, maxRarity + 1);
  if (weaponDrop && region >= HIGH_REGION_EQUIPMENT) w[0] = 0;
  if (eligible) w = w.map((weight, rarity) => eligible.includes(rarity) ? weight : 0);
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) {
    if (w[i] > 0 && (r -= w[i]) <= 0) return i;
  }
  return eligible?.[0] ?? (weaponDrop && region >= HIGH_REGION_EQUIPMENT ? 1 : 0);
}
function randomWeaponDrop(zone, boost, minLegendaryRegion = REGULAR_LEGENDARY_REGION, maxRarity = 4) {
  let rar = rollRarity(zone, boost || 0, minLegendaryRegion, maxRarity);
  const minimum = regionOf(zone) >= HIGH_REGION_EQUIPMENT ? 1 : 0;
  for (; rar >= minimum; rar--) {
    const list = WLIST.filter((d) => d.rar === rar && !d.passOnly && !d.noLoot && !d.craftOnly && !d.eventOnly && !d.fists && d.id !== "pistola" && (d.rar !== 4 || ["espadaserra", "ak_ouro", "pistolalamina"].includes(d.id)));
    if (list.length) return pick(list).id;
  }
  return minimum ? "mp5" : "colt";
}
const FOOD_SPR = ["beans", "tuna", "soup", "cereal", "chocobar", "meat", "fishcan", "potatoes"];
const MED_SPR = ["medkit", "pills", "bandage", "syringes"];

// =====================================================================
//  Ícones dos itens (vista lateral), desenhados em código
// =====================================================================
function R_(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
function RR_(x, y, w, h, ang, c) { ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = c; ctx.fillRect(0, 0, w, h); ctx.restore(); }
const CB_ZHNETS = new Image();
CB_ZHNETS.src = "img/weapons/crossbow_zhnets.webp?v=231126-zh1";
const ARROW_ZHNETS = new Image();
ARROW_ZHNETS.src = "img/flechas_zh.svg?v=231126-zh1";
const weaponEmissionImages = new Map();
let previewMinigunLava;
function minigunLavaMask() {
  if (previewMinigunLava) return previewMinigunLava;
  const sprite = weaponIcon(WDEF.minigun_inf_dupla, true);
  if (!sprite) return null;
  const mask = document.createElement("canvas");
  mask.width = sprite.naturalWidth;
  mask.height = sprite.naturalHeight;
  const layer = mask.getContext("2d", {willReadFrequently:true});
  layer.drawImage(sprite, 0, 0);
  const pixels = layer.getImageData(0, 0, mask.width, mask.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const heat = Math.max(0, Math.min(1, (data[i] - 1.45 * data[i + 1] - 24) / 125));
    data[i + 3] *= heat;
    data[i] = 255;
    data[i + 1] = 58 + 95 * heat;
    data[i + 2] = 16;
  }
  layer.putImageData(pixels, 0, 0);
  previewMinigunLava = mask;
  return mask;
}
// Shotgun Sweet: pisca-pisca de Natal enrolado nos canos (espiral), acendendo em onda; ao atirar, todas brilham
const SWEET_BULBS = ["255,70,60", "255,206,90", "90,230,120", "110,180,255"];
const SWEET_LIGHT_FRAME_COUNT = 32;
const sweetLightFrames = [];
function sweetLightFrame(frame) {
  if (sweetLightFrames[frame]) return sweetLightFrames[frame];
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  g.scale(2, 2);
  const phase = frame * 2 * Math.PI / SWEET_LIGHT_FRAME_COUNT;
  const wy = (px) => 30.5 + 4.6 * Math.sin((px - 58) * 0.33);       // fio enrolado nos dois canos
  const front = (px) => Math.cos((px - 58) * 0.33) > -0.2;           // parte da volta que fica na frente
  g.lineCap = g.lineJoin = "round";
  // fio verde-escuro: só os trechos da frente aparecem por cima da arma
  g.strokeStyle = "rgba(24,70,30,0.95)"; g.lineWidth = 0.55;
  g.beginPath();
  let pen = false;
  for (let px = 58; px <= 124; px += 0.5) {
    if (front(px)) { if (pen) g.lineTo(px, wy(px)); else { g.moveTo(px, wy(px)); pen = true; } } else pen = false;
  }
  g.stroke();
  g.globalCompositeOperation = "lighter";
  for (let i = 0, px = 60; px <= 123; i++, px += 4.1) {
    const py = wy(px), c = SWEET_BULBS[i % SWEET_BULBS.length];
    const on = frame === SWEET_LIGHT_FRAME_COUNT ? 1 : 0.25 + 0.75 * Math.max(0, Math.sin(phase - i * 0.85));
    const depth = front(px) ? 1 : 0.35;                              // lâmpadas atrás do cano ficam mais fracas
    const gr = 5 + 2.5 * on;
    const glow = g.createRadialGradient(px, py, 0, px, py, gr);
    glow.addColorStop(0, `rgba(${c},${0.85 * on * depth})`);
    glow.addColorStop(0.35, `rgba(${c},${0.35 * on * depth})`);
    glow.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = glow;
    g.beginPath(); g.arc(px, py, gr, 0, 6.283); g.fill();
    g.fillStyle = `rgba(${c},${(0.55 + 0.45 * on) * depth})`;
    g.beginPath(); g.ellipse(px, py, 1.25, 1.6, 0, 0, 6.283); g.fill();
    g.fillStyle = `rgba(255,255,255,${0.75 * on * depth})`;
    g.beginPath(); g.arc(px - 0.35, py - 0.5, 0.45, 0, 6.283); g.fill();
  }
  sweetLightFrames[frame] = canvas;
  return canvas;
}
function drawSweetLights(g, x, y, width, flash) {
  const t = performance.now() / 1000;
  const fire = Math.min(1, Math.max(0, flash / 60));
  const frame = Math.floor(t * 4.2 * SWEET_LIGHT_FRAME_COUNT / (2 * Math.PI)) % SWEET_LIGHT_FRAME_COUNT;
  g.drawImage(sweetLightFrame(fire === 1 ? SWEET_LIGHT_FRAME_COUNT : frame), x, y, width, width / 2);
  if (fire > 0 && fire < 1) {
    g.save();
    g.globalAlpha *= fire;
    g.drawImage(sweetLightFrame(SWEET_LIGHT_FRAME_COUNT), x, y, width, width / 2);
    g.restore();
  }
  // brilhinho de neve que passa pelo cano de vez em quando
  const s = (t * 0.45) % 1;
  if (s < 0.5) {
    g.save();
    g.translate(x, y);
    g.scale(width / 128, width / 128);
    g.lineCap = "round";
    g.globalCompositeOperation = "lighter";
    const sx = 60 + s * 2 * 64, sy = 27 + Math.sin(s * 9) * 1.5, a = Math.sin(s * 2 * Math.PI);
    g.strokeStyle = `rgba(255,255,255,${0.8 * a})`; g.lineWidth = 0.35;
    g.beginPath(); g.moveTo(sx - 1.6, sy); g.lineTo(sx + 1.6, sy); g.moveTo(sx, sy - 1.6); g.lineTo(sx, sy + 1.6); g.stroke();
    g.restore();
  }
}
let destinyGoldMask, destinyGoldFrame, destinyGoldTick = -1;
function drawDestinyGoldSweep(g, x, y, width, now = performance.now()) {
  if (!destinyGoldMask) {
    const icon = weaponIcon(WDEF.destiny_dupla);
    if (!icon) return;
    destinyGoldMask = document.createElement("canvas");
    destinyGoldMask.width = 128; destinyGoldMask.height = 64;
    const mask = destinyGoldMask.getContext("2d", { willReadFrequently: true });
    mask.drawImage(icon, 0, 0, 128, 64);
    const pixels = mask.getImageData(0, 0, 128, 64);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const [r, green, b] = pixels.data.subarray(i, i + 3);
      const gold = clamp(Math.min(r - green - 7, green - b - 6) / 22, 0, 1);
      pixels.data[i + 3] *= gold;
    }
    mask.putImageData(pixels, 0, 0);
    destinyGoldFrame = document.createElement("canvas");
    destinyGoldFrame.width = 128; destinyGoldFrame.height = 64;
  }
  const tick = Math.floor(now / 34);
  if (tick !== destinyGoldTick) {
    destinyGoldTick = tick;
    const frame = destinyGoldFrame.getContext("2d");
    const travel = (tick % 56) / 55 * 158 - 15;
    frame.globalCompositeOperation = "source-over";
    frame.clearRect(0, 0, 128, 64);
    frame.drawImage(destinyGoldMask, 0, 0);
    frame.globalCompositeOperation = "source-in";
    const sweep = frame.createLinearGradient(travel - 15, 0, travel + 15, 0);
    sweep.addColorStop(0, "rgba(255,166,25,0)");
    sweep.addColorStop(.28, "rgba(255,179,36,.23)");
    sweep.addColorStop(.5, "rgba(255,226,130,.78)");
    sweep.addColorStop(.72, "rgba(255,179,36,.23)");
    sweep.addColorStop(1, "rgba(255,166,25,0)");
    frame.fillStyle = sweep;
    frame.fillRect(0, 0, 128, 64);
  }
  g.save();
  g.globalCompositeOperation = "lighter";
  g.drawImage(destinyGoldFrame, x, y, width, width / 2);
  g.restore();
}
function drawWeaponEnergy(g, id, x, y, width, equipped, flash = 0) {
  if (id === "destiny_dupla") { drawDestinyGoldSweep(g, x, y, width); return; }
  if (id === "escopeta_mt30") {
    const t = performance.now() / 1000;
    g.save(); g.translate(x, y); g.scale(width / 128, width / 128);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 4; i++) {
      const phase = (t * .75 + i * .23) % 1, px = 64 + phase * 50, py = 25 + Math.sin(t * 5 + i) * 2;
      g.fillStyle = "rgba(160,230,255," + (Math.sin(phase * Math.PI) * .75) + ")";
      g.fillRect(px, py, 2.2, 1);
    }
    g.restore();
    return;
  }
  if (WDEF[id]?.infernal) {
    const t = performance.now() / 900, pulse = .56 + .24 * Math.sin(t * 3) + .2 * Math.min(1, flash / 60);
    const rgb = id === "dominadora_x10" ? "244,63,164" : "255,76,25";
    g.save(); g.translate(x, y); g.scale(width / 128, width / 128); g.globalCompositeOperation = "lighter";
    for (const [px, py, radius] of [[43,33,13],[78,30,16],[106,28,8]]) {
      const glow = g.createRadialGradient(px,py,0,px,py,radius);
      glow.addColorStop(0, `rgba(${rgb},${pulse * .26})`); glow.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = glow; g.fillRect(px-radius,py-radius,radius*2,radius*2);
    }
    for (let i=0;i<5;i++) {
      const phase = (t * (.65 + i * .025) + i * .24) % 1;
      g.fillStyle = `rgba(255,150,58,${Math.sin(Math.PI * phase) * pulse})`;
      g.fillRect(31 + i * 18 + Math.sin(t+i) * 2, 38 - 22 * phase, 1.25, 1.25);
    }
    g.restore();
    return;
  }
  if (id === "minigun_inf_oficina") id = "minigun_inf";
  if (id === "dose") { drawSweetLights(g, x, y, width, flash); return; }
  if (id !== "trovao" && id !== "minigun_inf" && id !== "minigun_inf_dupla" && id !== "incendiaria") return;
  const t = performance.now() / 1000;
  const frame = Math.floor(t * 12) % 16;
  const previewLava = id === "minigun_inf_dupla";
  const key = id + (equipped ? "_held" : "");
  let image = weaponEmissionImages.get(key);
  if (!previewLava && !image) {
    image = new Image();
    image.src = "img/weapons/" + key + "_emission.webp";
    weaponEmissionImages.set(key, image);
  }
  const fire = Math.min(1, Math.max(0, flash / 60));
  g.save();
  g.translate(x, y);
  g.scale(width / 128, width / 128);
  g.globalCompositeOperation = "lighter";
  g.lineJoin = g.lineCap = "round";
  if (previewLava) {
    const mask = minigunLavaMask();
    if (mask) {
      const glow = .55 + .3 * Math.sin(t * 5) + .15 * fire;
      g.save();
      g.globalAlpha *= glow * .55;
      g.filter = "blur(2px)";
      g.drawImage(mask, 0, 0, 128, 64);
      g.filter = "none";
      g.globalAlpha *= 1.65;
      g.drawImage(mask, 0, 0, 128, 64);
      g.restore();
    }
  } else if (image.complete && image.naturalWidth) {
    g.drawImage(image, (frame % 4) * 384, Math.floor(frame / 4) * 192, 384, 192, 0, 0, 128, 64);
  }
  if (id === "trovao") {
    const cy = equipped ? 32 : 33;
    const charge = (t * 0.76) % 1;
    // Each coil wakes in turn. The discharge bridges the last coil and the muzzle.
    for (let i = 0; i < 4; i++) {
      const pulse = Math.max(0, 1 - Math.abs(charge * 4 - i) * 1.5);
      g.beginPath();
      g.ellipse(60 + 4.4 * i, cy, 1.2, 3.8, 0.16, -0.8, 4.1);
      g.strokeStyle = "rgba(95,215,255," + (0.18 + pulse * 0.76) + ")";
      g.lineWidth = 0.7 + pulse * 0.45;
      g.stroke();
    }
    if (charge > 0.68 || fire > 0) {
      const length = fire ? 53 : 43 * Math.min(1, (charge - 0.68) * 6);
      const tick = Math.floor(t * 18);
      g.beginPath();
      g.moveTo(76, cy);
      for (let i = 1; i <= 8; i++) {
        const px = 76 + (i * length) / 8;
        const py = cy + Math.sin(i * 13.2 + tick * 2.3) * Math.sin((i * Math.PI) / 8) * 3.3;
        g.lineTo(px, py);
        if (i === 5) {
          g.lineTo(px + 2, py - 3);
          g.lineTo(px + 6, py - 4);
          g.moveTo(px, py);
        }
      }
      g.strokeStyle = "rgba(35,104,255,.55)";
      g.lineWidth = 2.3;
      g.stroke();
      g.strokeStyle = "#c1f9ff";
      g.lineWidth = 0.65;
      g.stroke();
    }
  } else if (id === "minigun_inf" || id === "minigun_inf_dupla") {
    const cy = previewLava ? 23 : equipped ? 30 : 27;
    // A hot streak follows one barrel at a time around the cylinder.
    for (let i = 0; i < 6; i++) {
      const a = t * 5 + (i * Math.PI) / 3;
      const depth = Math.cos(a);
      if (depth < 0) continue;
      const h = Math.sin(a) * 4.1;
      const band = g.createLinearGradient(77, 0, 123, 0);
      band.addColorStop(0, "rgba(156,24,4,0)");
      band.addColorStop(0.6, "rgba(225,48,4," + (0.24 + depth * 0.44) + ")");
      band.addColorStop(1, "rgba(255,142,37," + (0.38 + depth * 0.55) + ")");
      g.strokeStyle = band;
      g.lineWidth = 0.8 + depth * 0.65;
      g.beginPath();
      g.moveTo(76, cy + h);
      g.lineTo(122, cy + h);
      g.stroke();
      g.fillStyle = fire ? "#fff2a0" : "#ff9a44";
      g.beginPath();
      g.ellipse(122.5, cy + h, 0.95, 0.75, 0, 0, Math.PI * 2);
      g.fill();
    }
    if (fire) {
      const reach = 12 * fire;
      g.fillStyle = "rgba(255,94,18,.88)";
      g.beginPath();
      g.moveTo(121, cy - 2);
      g.lineTo(126 + reach, cy - 1);
      g.lineTo(127, cy + 0.6);
      g.lineTo(130 + reach * 0.3, cy + 2);
      g.lineTo(121, cy + 2);
      g.fill();
    }
  } else {
    const mx = equipped ? 123 : 120,
      my = equipped ? 35 : 26;
    // The pilot splits into an amber envelope and a pale, narrow core.
    const flicker = 0.5 + 0.5 * Math.sin(17 * t + Math.sin(9 * t));
    const reach = 3.6 + 2.2 * flicker + 20 * fire;
    const curl = 1.5 * Math.sin(12 * t) - 2.3;
    const flame = (length, radius, color, tip) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(mx - 1, my + radius);
      g.bezierCurveTo(
        mx + length * 0.32,
        my + radius * 1.5,
        mx + length * 0.73,
        my + tip + radius,
        mx + length,
        my + tip,
      );
      g.bezierCurveTo(mx + length * 0.46, my + tip * 0.5, mx + length * 0.26, my - radius * 2, mx - 1, my - radius);
      g.closePath();
      g.fill();
    };
    flame(reach, 1.3 + fire * 2.3, "rgba(255,79,8,.85)", curl);
    flame(reach * 0.68, 0.7 + fire, "#ffd272", curl * 0.55);
    flame(2.1 + fire * 3, 0.5, "#d9f4ff", 0);
    if (fire) {
      for (let i = 0; i < 4; i++) {
        const age = (t * 3.5 + i * 0.27) % 1;
        const sx = mx + 4 + age * 19,
          sy = my + (i - 1.5) * age * 4;
        g.strokeStyle = "rgba(255,186,72," + fire * (1 - age) + ")";
        g.lineWidth = 0.75;
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + 2.4, sy + (i - 1.5) * 0.5);
        g.stroke();
      }
    }
  }
  g.restore();
}
function drawVingadorMenuArt(d, x, y, width) {
  if (d.id !== "vingador" || !FM_VINGADOR_CREDIT_ART.complete || !FM_VINGADOR_CREDIT_ART.naturalWidth) return false;
  const height = width * FM_VINGADOR_CREDIT_ART.naturalHeight / FM_VINGADOR_CREDIT_ART.naturalWidth;
  ctx.drawImage(FM_VINGADOR_CREDIT_ART, x - width / 2, y - height / 2, width, height);
  return true;
}
function drawWeaponSide(d, cx, cy, s) {
  if (game.menu === 'craft' && drawVingadorMenuArt(d, cx, cy, 128 * s)) return;
  if (d.id === "besta" && CB_ZHNETS.complete && CB_ZHNETS.naturalWidth) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(-1, -1);   // vira também na vertical: a luneta fica em cima e o gatilho embaixo
    ctx.drawImage(CB_ZHNETS, -64 * s, -32 * s, 128 * s, 64 * s);
    ctx.restore();
    return;
  }
  const ic = weaponIcon(d);                     // arma com modelo 3D: usa a foto do próprio modelo
  if (ic) {
    const f = WEAPON_3D[d.id].f;
    if (f) ctx.filter = f;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(ic, cx - 64 * s, cy - 32 * s, 128 * s, 64 * s);
    drawWeaponEnergy(ctx, d.id, cx - 64 * s, cy - 32 * s, 128 * s, false);
    ctx.filter = "none";
    return;
  }
  if (d.spr && SPR[d.spr]) {
    if (d.tint) ctx.filter = d.tint;
    drawSpr(d.spr, cx, cy, 128 * s, 62 * s);
    ctx.filter = "none";
    return;
  }
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  const c = d.color, dk = shade(c, -0.45), lt = shade(c, 0.3), metal = "#2b2d30", wood = "#6b4a2b";
  ctx.lineCap = "round";
  switch (d.look) {
    case "pistol":
      RR_(-20, 1, 12, 22, 0.25, dk); R_(-24, -12, 48, 11, c); R_(-24, -12, 48, 3, lt); R_(-22, -2, 38, 6, dk); R_(24, -9, 3, 5, metal);
      ctx.strokeStyle = metal; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-3, 6, 5, 0, Math.PI); ctx.stroke(); break;
    case "revolver":
      RR_(-24, 0, 12, 22, 0.35, wood); R_(-22, -9, 12, 11, c); R_(-12, -13, 16, 15, dk);
      for (let i = 0; i < 3; i++) R_(-11 + i * 5, -12, 1.5, 13, "rgba(0,0,0,0.4)");
      R_(4, -11, 30, 7, c); R_(4, -11, 30, 2, lt); R_(-18, -17, 5, 5, metal); break;
    case "smg":
      R_(-46, -8, 20, 3, metal); R_(-46, -8, 3, 12, metal); RR_(-20, 4, 9, 16, 0.2, dk); RR_(-2, 4, 8, 22, 0.1, dk);
      R_(-26, -10, 44, 14, c); R_(-26, -10, 44, 3, lt); R_(18, -6, 16, 5, metal); break;
    case "ar":
      R_(-60, -8, 24, 12, d.wood ? wood : dk); RR_(-6, 3, 10, 24, 0.25, dk); RR_(-28, 3, 9, 16, 0.25, dk);
      R_(-36, -11, 44, 14, c); R_(-36, -11, 44, 3, lt); R_(8, -9, 26, 10, d.wood ? wood : shade(c, -0.2));
      R_(34, -6, 26, 4, metal); R_(52, -12, 3, 6, metal); R_(-30, -15, 6, 4, metal); break;
    case "lmg":
      R_(-60, -9, 22, 14, dk); R_(-14, 5, 22, 18, "#3d4436"); R_(-38, -13, 52, 18, c); R_(-38, -13, 52, 3, lt);
      R_(14, -7, 46, 5, metal); R_(-20, -19, 22, 4, metal);
      ctx.strokeStyle = metal; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(40, -2); ctx.lineTo(34, 20); ctx.moveTo(40, -2); ctx.lineTo(46, 20); ctx.stroke(); break;
    case "minigun":
      for (let i = 0; i < 5; i++) R_(0, -12 + i * 5, 58, 3.5, metal);
      R_(10, -14, 4, 26, dk); R_(42, -14, 4, 26, dk); R_(-44, -4, 12, 16, dk);
      R_(-34, -15, 36, 28, c); R_(-34, -15, 36, 4, lt); R_(-22, -24, 18, 5, metal);
      ctx.fillStyle = "#c9a23a"; for (let i = 0; i < 6; i++) circle(-30 + i * 6, 18, 2.5); break;
    case "shotgun":
      R_(-60, -6, 26, 12, d.wood ? wood : dk); R_(-36, -9, 26, 12, c); R_(-36, -9, 26, 3, lt); R_(-10, -8, 64, 5, metal); R_(-10, -2, 48, 4, dk);
      R_(6, -3, 22, 8, d.wood ? wood : dk); RR_(-30, 3, 8, 14, 0.25, dk);
      if (d.drum) { ctx.fillStyle = dk; circle(-18, 12, 9); } break;
    case "rifle":
      R_(-60, -6, 30, 13, d.color === "#3a5a8a" ? dk : wood); RR_(-26, 4, 8, 14, 0.3, dk); R_(-32, -8, 30, 11, c); R_(-32, -8, 30, 3, lt);
      R_(-2, -6, 62, 4, metal); R_(-26, -19, 32, 7, metal); ctx.fillStyle = "#6fa8d0"; circle(-26, -15.5, 3); circle(6, -15.5, 3); R_(-12, -11, 4, 6, lt);
      if (d.explode) { ctx.fillStyle = "#8fb3ff"; for (let i = 0; i < 3; i++) R_(10 + i * 14, -9, 6, 2, "#8fb3ff"); } break;
    case "crossbow":
      R_(-50, -5, 70, 9, wood); ctx.strokeStyle = c === "#5a4a32" ? "#3a3a3a" : c; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(14, -26); ctx.quadraticCurveTo(30, 0, 14, 26); ctx.stroke();
      ctx.strokeStyle = "#ddd"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(14, -26); ctx.lineTo(-10, 0); ctx.lineTo(14, 26); ctx.stroke();
      R_(-10, -1.5, 46, 3, "#8a6a45"); poly([[36, -4], [44, 0], [36, 4]], "#9aa0a6"); break;
    case "flamer":
      ctx.fillStyle = c; rr(-46, -6, 30, 22, 6); ctx.fill(); R_(-46, -6, 30, 4, lt); R_(-18, -6, 26, 5, metal);
      R_(8, -10, 40, 10, dk); R_(48, -8, 8, 6, "#e0b040"); ctx.fillStyle = "#ff9a3a"; circle(60, -5, 3); break;
    case "knife":
      R_(-30, -4, 22, 8, "#2a2a2a"); R_(-9, -7, 3, 14, "#8a8f96"); poly([[-6, -5], [36, -1], [40, 2], [-6, 5]], c); break;
    case "machete":
      R_(-38, -4, 22, 8, "#3a2a1a"); poly([[-16, -6], [42, -8], [48, 0], [40, 6], [-16, 5]], c); R_(-14, -5, 50, 2, lt); break;
    case "katana":
      R_(-52, -3.5, 26, 7, "#2a1a1a");
      ctx.strokeStyle = "#8a6a3a"; ctx.lineWidth = 1; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-50 + i * 5, -3); ctx.lineTo(-47 + i * 5, 3); ctx.stroke(); }
      ctx.fillStyle = "#c9a23a"; ellipse(-24, 0, 3, 9);
      poly([[-21, -3], [52, -4], [60, 0], [52, 3], [-21, 3]], c); R_(-20, -2.5, 70, 1.2, lt);
      if (d.legendary || d.special) { ctx.shadowColor = c; ctx.shadowBlur = 12; R_(-20, -1, 70, 2, lt); ctx.shadowBlur = 0; } break;
    case "sword":
      R_(-48, -3, 22, 6, "#4a3220"); R_(-27, -12, 5, 24, "#8a8f96"); poly([[-22, -4], [54, -3], [60, 0], [54, 3], [-22, 4]], c); R_(-20, -0.5, 66, 1, dk); break;
    case "bat":
      poly([[-50, -3], [30, -8], [46, -7], [46, 7], [30, 8], [-50, 3]], c); ctx.fillStyle = shade(c, -0.3); circle(-52, 0, 5); R_(-46, -4, 14, 8, "#2a2a2a"); break;
    case "axe":
      R_(-50, -3, 90, 6, "#6b4a2b"); poly([[28, -6], [44, -22], [54, -20], [54, 18], [44, 20], [28, 6]], c); R_(51, -19, 3, 36, lt); break;
    case "hammer":
      R_(-50, -3, 82, 6, "#5a3d22"); R_(28, -16, 22, 32, c); R_(28, -16, 22, 4, lt); R_(28, 12, 22, 4, dk); break;
    case "chainsaw":
      ctx.fillStyle = c; rr(-46, -14, 42, 26, 6); ctx.fill(); R_(-46, -14, 42, 4, lt);
      ctx.strokeStyle = "#2a2a2a"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(-26, -16, 10, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = "#9aa0a6"; rr(-6, -6, 64, 12, 6); ctx.fill();
      ctx.fillStyle = "#2a2a2a"; for (let i = 0; i < 9; i++) { poly([[-2 + i * 7, -6], [1 + i * 7, -10], [4 + i * 7, -6]], "#2a2a2a"); poly([[-2 + i * 7, 6], [1 + i * 7, 10], [4 + i * 7, 6]], "#2a2a2a"); } break;
    default: // punhos
      ctx.fillStyle = c; rr(-16, -14, 32, 28, 8); ctx.fill();
      ctx.strokeStyle = shade(c, -0.35); ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-6 + i * 8, -14); ctx.lineTo(-6 + i * 8, 2); ctx.stroke(); }
  }
  ctx.restore();
}
// Ícone oficial da Trindade (três seringas), carregado uma única vez.
const RESET_CARD_ART = new Image();
RESET_CARD_ART.src = "img/fm_reset_card.webp?v=20261116-reset-final";
const TRINDADE_ICON = new Image();
TRINDADE_ICON.src = "img/trindade_icon.webp?v=20261116-highres1";
// foto de alguns materiais (img/mats/<id>.png, 160x120); sem a imagem carregada, usa o desenho em código
const MAT_ART = {};
for (const id of Object.keys(MATS)) if (MATS[id].art) { const im = new Image(); im.src = MATS[id].art; MAT_ART[id] = im; }
for (const id of Object.keys(MATS)) if (MATS[id].blueprint && !MATS[id].art) { const im=new Image(); im.src="img/mats/"+id+".webp?v=1"; MAT_ART[id]=im; }
for (const id of ["sucata", "pecas"]) { const im = new Image(); im.src = `img/mats/${id}.png?v=20261120-mats03`; MAT_ART[id] = im; }
{ const im = new Image(); im.src = "img/token_loja.webp?v=20261121-token01"; MAT_ART.token_loja = im; }
{ const im = new Image(); im.src = "img/mats/gorro_natal.webp?v=20261123-natal1"; MAT_ART.gorro_natal = im; }
{
  const art = new Image();
  art.src = "img/mats/cofre.png";
  for (const id of SAFE_IDS) MAT_ART[id] = art;
}
// Token da Loja: raríssimo em qualquer saque (chance fixa, nenhum bônus do jogo aumenta). Arrastado até o
// personagem, deixa a Loja da base de graça por 1 dia.
const TOKEN_LOJA_CHANCE = 1 / 100000, TOKEN_LOJA_MS = 24 * 3600 * 1000;
function shopFree() { return (Number(save.shopFreeUntil) || 0) > fmWorld.nowMs(); }
const EQUIPMENT_ICON_TILES = ["9mm", ".45", ".50", "5.56", "7.62", "cartucho", "10 Gauge", "combustível", "virote", "granada", "Célula de Energia", "12.7mm Rifle", "martelo_campo", "cofre10k", "cofre100k", "cofre500k"];
let equipmentIconAtlas;
function drawEquipmentSprite(id, x, y, size) {
  const tile = EQUIPMENT_ICON_TILES.indexOf(id === "cofre1m" ? "cofre500k" : id);
  if (tile < 0) return false;
  if (!equipmentIconAtlas) {
    equipmentIconAtlas = new Image();
    equipmentIconAtlas.src = "img/store/equipment-icons.png";
  }
  if (!equipmentIconAtlas.complete || !equipmentIconAtlas.naturalWidth) return false;
  const col = tile % 4, row = Math.floor(tile / 4);
  const cellWidth = equipmentIconAtlas.naturalWidth / 4;
  const cellHeight = equipmentIconAtlas.naturalHeight / 4;
  const sx = Math.round(col * cellWidth), sy = Math.round(row * cellHeight);
  const sw = Math.round((col + 1) * cellWidth) - sx;
  const sh = Math.round((row + 1) * cellHeight) - sy;
  const scale = size / Math.max(sw, sh);
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  if (id === "cofre1m") ctx.filter = "hue-rotate(30deg) saturate(1.5) brightness(1.15)";
  ctx.drawImage(equipmentIconAtlas, sx, sy, sw, sh, x - sw * scale / 2, y - sh * scale / 2, sw * scale, sh * scale);
  ctx.restore();
  return true;
}
const SUPPLY_ICON_TILES = ["comum", "podre", "fresca", "med", "anti", "water", "eletronicos", "bateria_implante", "nucleo"];
let supplyIconAtlas, cashIconArt;
function drawSupplySprite(id, x, y, size) {
  const tile = SUPPLY_ICON_TILES.indexOf(id);
  if (tile < 0 && id !== "cash") return false;
  if (id === "cash" && !cashIconArt) {
    cashIconArt = new Image();
    cashIconArt.src = "img/store/cash-icon.png";
  }
  if (tile >= 0 && !supplyIconAtlas) {
    supplyIconAtlas = new Image();
    supplyIconAtlas.src = "img/store/supply-icons.png";
  }
  const art = id === "cash" ? cashIconArt : supplyIconAtlas;
  if (!art.complete || !art.naturalWidth) return false;
  const grid = tile < 0 ? 1 : 3;
  const col = tile < 0 ? 0 : tile % grid, row = tile < 0 ? 0 : Math.floor(tile / grid);
  const sx = Math.round(col * art.naturalWidth / grid), sy = Math.round(row * art.naturalHeight / grid);
  const sw = Math.round((col + 1) * art.naturalWidth / grid) - sx;
  const sh = Math.round((row + 1) * art.naturalHeight / grid) - sy;
  const scale = size / Math.max(sw, sh);
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(art, sx, sy, sw, sh, x - sw * scale / 2, y - sh * scale / 2, sw * scale, sh * scale);
  ctx.restore();
  return true;
}
function supplyIconId(entry) {
  const type = entry.type || entry.kind;
  if (type === "food") return entry.q || "comum";
  return type === "pills" ? "anti" : type;
}
function drawMatIcon(id, cx, cy, s) {
  if (drawSupplySprite(id, cx, cy, 64 * s)) return;
  if (drawEquipmentSprite(id, cx, cy, 64 * s)) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  if (MATS[id]?.blueprint) {
    const im = MAT_ART[id];
    if (im && im.complete && im.naturalWidth && im.naturalHeight) {
      const sc = Math.min(60 / im.naturalWidth, 44 / im.naturalHeight);
      const w = im.naturalWidth * sc, h = im.naturalHeight * sc;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(im, -w/2, -h/2, w, h);
      ctx.strokeStyle="#e6bd55"; ctx.lineWidth=1.2; ctx.strokeRect(-w/2,-h/2,w,h);
      ctx.restore(); return;
    }
    ctx.fillStyle="#16416b"; ctx.fillRect(-29,-21,58,42);
    ctx.strokeStyle="#e6bd55"; ctx.lineWidth=1.5; ctx.strokeRect(-29,-21,58,42);
    ctx.strokeStyle="#5380a3"; ctx.lineWidth=.5;
    for(let x=-24;x<=24;x+=8){ctx.beginPath();ctx.moveTo(x,-17);ctx.lineTo(x,17);ctx.stroke();}
    for(let y=-16;y<=16;y+=8){ctx.beginPath();ctx.moveTo(-25,y);ctx.lineTo(25,y);ctx.stroke();}
    txt("BLUEPRINT",0,-5,8,"#ffffff","center",true);
    txt(MATS[id].short,0,9,9,"#ffffff","center",true);
    ctx.restore(); return;
  }
  const art = MAT_ART[id];
  if (art && art.complete && art.naturalWidth) {
    ctx.imageSmoothingQuality = "high";
    if (MATS[id]?.event === "bug") {
      const sc = Math.min(60 / art.naturalWidth, 52 / art.naturalHeight);
      const w = art.naturalWidth * sc, h = art.naturalHeight * sc;
      ctx.drawImage(art, -w / 2, -h / 2, w, h);
      const advanced = MATS[id].eventTier === "avancado";
      ctx.strokeStyle = advanced ? "#ff4141" : "#79bd99"; ctx.lineWidth = 1.5;
      rr(-32, -28, 64, 56, 5); ctx.stroke();
      txt(advanced ? "II" : "I", 26, 23, 10, ctx.strokeStyle, "right", true);
    } else if (id === BRASA_IGNITION_STAGE.item) ctx.drawImage(art, -30, -30, 60, 60);
    else ctx.drawImage(art, -32, -24, 64, 48);
  } else if (id === "reset_stats" && RESET_CARD_ART.complete && RESET_CARD_ART.naturalWidth) {
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(RESET_CARD_ART, -31, -23, 62, 46);
  } else if (id === "trindade_eterna") {
    if (TRINDADE_ICON.complete && TRINDADE_ICON.naturalWidth > 0) {
      // Mantém a proporção e a transparência nas células da mochila e na loja.
      ctx.drawImage(TRINDADE_ICON, -30, -30, 60, 60);
    } else {
      // Ícone reserva somente enquanto a imagem original está carregando.
      ctx.fillStyle = "#20212b"; rr(-28, -23, 56, 46, 5); ctx.fill();
      ctx.strokeStyle = "#ebce79"; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = "#ebce79";
      for (let j = 0; j < 3; j++) {
        const a = -Math.PI / 2 + j * Math.PI * 2 / 3;
        circle(Math.cos(a) * 13, Math.sin(a) * 13, 6);
      }
      txt("III", 0, 17, 13, "#fff1bd", "center", true);
    }
  } else if (id === FIELD_HAMMER_ID) {
    ctx.rotate(-0.52);
    ctx.fillStyle = "#7a4c32"; rr(-5, -8, 10, 36, 3); ctx.fill();
    ctx.fillStyle = "#b47d50"; ctx.fillRect(-3, -5, 3, 28);
    ctx.fillStyle = "#757b78"; rr(-20, -19, 40, 14, 3); ctx.fill();
    ctx.fillStyle = "#b5b8ac"; ctx.fillRect(-18, -17, 16, 3);
    ctx.fillStyle = "#424742"; ctx.fillRect(16, -20, 5, 16);
  } else if (MATS[id] && MATS[id].cashProtection) {
    ctx.fillStyle = "#59646b"; rr(-28, -24, 56, 48, 5); ctx.fill();
    ctx.fillStyle = "#2d373d"; rr(-21, -18, 42, 36, 3); ctx.fill();
    ctx.strokeStyle = "#b7c3ca"; ctx.lineWidth = 3; ctx.strokeRect(-21, -18, 42, 36);
    ctx.fillStyle = MATS[id].cashProtection >= 500000 ? "#e0c341" : id === "cofre100k" ? "#73ceff" : "#b7c3ca";
    circle(2, 0, 9); ctx.fillStyle = "#2d373d"; circle(2, 0, 3);
    ctx.fillStyle = "#b7c3ca"; ctx.fillRect(-19, -10, 4, 20);
  } else if (id === "sucata") {
    poly([[-30, 10], [-10, -14], [4, 2], [-8, 16]], "#7a7d80"); poly([[0, -10], [26, -16], [30, 4], [8, 8]], "#5a5d60"); poly([[-6, 6], [20, 4], [24, 20], [-2, 22]], "#8a6a4a");
  } else if (id === "pecas") {
    ctx.fillStyle = "#8a8f96"; circle(-10, 0, 16); ctx.fillStyle = "#3a3c3e"; circle(-10, 0, 6);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; RR_(-10 + Math.cos(a) * 15, Math.sin(a) * 15, 7, 7, a, "#8a8f96"); }
    ctx.strokeStyle = "#c9a23a"; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(14 + (i % 2) * 10, -16 + i * 6); ctx.stroke();
  } else if (id === "eletronicos") {
    ctx.fillStyle = "#2f6a3a"; rr(-28, -18, 56, 36, 4); ctx.fill();
    R_(-18, -8, 14, 14, "#1a1a1a"); R_(4, -12, 18, 10, "#1a1a1a"); R_(6, 4, 8, 8, "#c9a23a");
    ctx.strokeStyle = "#c9a23a"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-4, -2); ctx.lineTo(4, -2); ctx.moveTo(-11, 6); ctx.lineTo(-11, 14); ctx.lineTo(10, 14); ctx.stroke();
  } else if (id === "placa") {
    ctx.fillStyle = "#5a5f64"; rr(-26, -20, 52, 40, 6); ctx.fill();
    ctx.fillStyle = "#7a8086"; rr(-22, -16, 44, 14, 4); ctx.fill();
    ctx.fillStyle = "#3a3e42"; for (const [x, y] of [[-18, -14], [18, -14], [-18, 14], [18, 14]]) circle(x, y, 2.5);
    ctx.strokeStyle = "#c9a23a"; ctx.lineWidth = 2; ctx.strokeRect(-26, -20, 52, 40);
  } else if (id === "placa_circuito") {            // componentes dos implantes X / Err X
    ctx.fillStyle = "#1f4a6a"; rr(-28, -20, 56, 40, 4); ctx.fill();
    ctx.strokeStyle = "#7fd0ff"; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(-22, -10); ctx.lineTo(-6, -10); ctx.lineTo(0, -4); ctx.lineTo(20, -4); ctx.moveTo(-22, 8); ctx.lineTo(4, 8); ctx.lineTo(10, 14); ctx.stroke();
    R_(-6, 2, 12, 10, "#111"); ctx.fillStyle = "#c9a23a"; for (const [x, y] of [[-22, -10], [20, -4], [-22, 8], [10, 14]]) circle(x, y, 2.5);
  } else if (id === "interface_implante") {
    ctx.fillStyle = "#c9a23a"; for (let i = -3; i <= 3; i++) { ctx.fillRect(i * 6 - 1, -26, 2, 7); ctx.fillRect(i * 6 - 1, 19, 2, 7); ctx.fillRect(-26, i * 6 - 1, 7, 2); ctx.fillRect(19, i * 6 - 1, 7, 2); }
    ctx.fillStyle = "#2a2d32"; rr(-19, -19, 38, 38, 4); ctx.fill();
    ctx.shadowColor = "#5ad0ff"; ctx.shadowBlur = 10; ctx.fillStyle = "#5ad0ff"; rr(-9, -9, 18, 18, 2); ctx.fill(); ctx.shadowBlur = 0;
  } else if (id === "bateria_implante") {
    ctx.fillStyle = "#3a3d42"; rr(-14, -24, 28, 46, 5); ctx.fill(); R_(-6, -29, 12, 6, "#8a8f96");
    ctx.shadowColor = "#7dff6a"; ctx.shadowBlur = 12; ctx.fillStyle = "#6be05a"; rr(-9, -4, 18, 22, 3); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = "#2a2d32"; ctx.fillRect(-9, 4, 18, 2); ctx.fillRect(-9, 11, 18, 2);
  } else if (id === "sucata_rara") {
    ctx.shadowColor = "#9ad8ff"; ctx.shadowBlur = 12;
    poly([[-28, 8], [-8, -16], [6, 0], [-6, 16]], "#8fb6c8"); poly([[2, -12], [26, -18], [28, 4], [8, 6]], "#c9d8e0"); poly([[-4, 6], [20, 4], [22, 20], [0, 22]], "#6f8fa0");
    ctx.shadowBlur = 0;
  } else if (id === "coracao_demonio") {
    ctx.shadowColor = "#ff3a2a"; ctx.shadowBlur = 18; ctx.fillStyle = "#9a1a16";
    ctx.beginPath(); ctx.moveTo(0, 22); ctx.bezierCurveTo(-30, 2, -24, -24, 0, -10); ctx.bezierCurveTo(24, -24, 30, 2, 0, 22); ctx.fill();
    ctx.shadowBlur = 0; ctx.strokeStyle = "#ff6a3a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(-2, 4); ctx.lineTo(6, -4); ctx.lineTo(4, 10); ctx.stroke();
  } else {
    ctx.shadowColor = "#b07aff"; ctx.shadowBlur = 18;
    poly([[0, -26], [18, -12], [18, 12], [0, 26], [-18, 12], [-18, -12]], "#8a5ae0");
    ctx.shadowBlur = 0; poly([[0, -18], [10, -8], [0, 6], [-10, -8]], "#d8c0ff");
  }
  ctx.restore();
}
// arte de cada colete (img/vests/vest<i>.png, foto do modelo 3D sem o corpo). Sem o arquivo, usa o desenho em código.
const VEST_ART = [];
function vestArt(i) {
  let im = VEST_ART[i];
  if (!im) { im = VEST_ART[i] = new Image(); im.onerror = () => { im.bad = true; }; im.src = `img/vests/${VESTS[i]?.art || `vest${i}.png`}`; }
  return im.bad || !im.complete || !im.naturalWidth ? null : im;
}
function drawVestIcon(i, cx, cy, s) {
  i = save.giftVests[i]?.id ?? i;
  const v = VESTS[i];
  const art = vestArt(i);
  if (art) {
    const d = 84 * s;
    ctx.imageSmoothingQuality = "high";
    if (v.wear === "cl_colete_natal") {
      // A miniatura original inclui a armadura das pernas.
      ctx.drawImage(art, art.naturalWidth * .28, 0, art.naturalWidth * .44, art.naturalHeight * .45,
        cx - d / 2, cy - d / 2, d, d);
    } else ctx.drawImage(art, cx - d / 2, cy - d / 2, d, d);
    return;
  }
  const c = v.color, dk = shade(c, -0.4), lt = shade(c, 0.25);
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  poly([[-22, -26], [-10, -26], [-6, -18], [6, -18], [10, -26], [22, -26], [26, -14], [24, 26], [-24, 26], [-26, -14]], c);
  poly([[-6, -18], [6, -18], [4, -8], [-4, -8]], dk);
  ctx.fillStyle = lt; ctx.fillRect(-24, -14, 48, 3);
  ctx.fillStyle = dk;
  for (let k = 0; k < 3; k++) { rr(-20 + k * 14, 4, 11, 14, 2); ctx.fill(); }
  if (v.rar >= 2) { ctx.fillStyle = lt; rr(-18, -10, 36, 10, 3); ctx.fill(); }
  if (v.rar >= 3) { ctx.fillStyle = "#c9a23a"; ctx.fillRect(-3, -6, 6, 6); }
  if (v.rar >= 4) { ctx.strokeStyle = "#ffb030"; ctx.lineWidth = 2; ctx.strokeRect(-24, -14, 48, 40); }
  ctx.fillStyle = "#1a1a1a"; ctx.fillRect(-25, 22, 50, 4);
  ctx.restore();
}
function drawCreditIcon(cx, cy, s) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.shadowColor = "#ffd25a"; ctx.shadowBlur = 14;
  ctx.fillStyle = "#c9a23a"; circle(0, 0, 22); ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffd96a"; circle(0, 0, 17);
  txt("C", 0, 8, 22, "#7a5a1a", "center", true);
  ctx.restore();
}
// Arte oficial dos 29 implantes, atlas 6 colunas × 5 linhas (160 px por célula).
function fmImplantTransparentAtlas(image, output) {
  const width = image.naturalWidth,
    height = image.naturalHeight;
  if (!width || !height) return;
  const scratch = document.createElement("canvas");
  scratch.width = width;
  scratch.height = height;
  const g = scratch.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const pixels = g.getImageData(0, 0, width, height);
  const data = pixels.data;
  // Cada implante fica numa célula de 160x160. Só retirar o preto
  // ligado às bordas evita apagar componentes internos escuros.
  for (let baseY = 0; baseY < height; baseY += 160) {
    for (let baseX = 0; baseX < width; baseX += 160) {
      const cw = Math.min(160, width - baseX),
        ch = Math.min(160, height - baseY);
      const seen = new Uint8Array(cw * ch),
        queue = new Int32Array(cw * ch);
      let front = 0,
        back = 0;
      function visit(x, y) {
        if (x < 0 || x >= cw || y < 0 || y >= ch) return;
        const n = y * cw + x;
        if (seen[n]) return;
        const p = 4 * ((baseY + y) * width + baseX + x);
        if (Math.max(data[p], data[p + 1], data[p + 2]) > 70) return;
        seen[n] = 1;
        queue[back++] = n;
      }
      for (let x = 0; x < cw; x++) {
        visit(x, 0);
        visit(x, ch - 1);
      }
      for (let y = 0; y < ch; y++) {
        visit(0, y);
        visit(cw - 1, y);
      }
      while (front < back) {
        const n = queue[front++],
          x = n % cw,
          y = Math.floor(n / cw);
        const p = 4 * ((baseY + y) * width + baseX + x);
        const light = Math.max(data[p], data[p + 1], data[p + 2]);
        const a = Math.max(0, Math.min(1, (light - 6) / 64));
        data[p + 3] = Math.round(data[p + 3] * a);
        visit(x - 1, y);
        visit(x + 1, y);
        visit(x, y - 1);
        visit(x, y + 1);
        visit(x - 1, y - 1);
        visit(x + 1, y - 1);
        visit(x - 1, y + 1);
        visit(x + 1, y + 1);
      }
    }
  }
  g.putImageData(pixels, 0, 0);
  output.width = width;
  output.height = height;
  output.getContext("2d").drawImage(scratch, 0, 0);
}
// cmClean: cópia do atlas sem o fundo preto (feita quando a imagem carrega)
const NEW_IMPLANTS_ATLAS = new Image(), cmClean = document.createElement("canvas");
NEW_IMPLANTS_ATLAS.addEventListener("load", () => {
  try {
    fmImplantTransparentAtlas(NEW_IMPLANTS_ATLAS, cmClean);
  } catch (e) {
    cmClean.width = 0;
  }
});
NEW_IMPLANTS_ATLAS.src = "img/implantes_29_atlas.webp?v=20261116-atlas6x5";
const FM_MIMIC_ART = new Image();
FM_MIMIC_ART.src = "img/implante_mimic.webp";
// implantes com arte própria (fora do atlas): IMP[id].art
const IMP_ART = {};
for (const id of IMP_IDS) if (IMP[id].art) { const im = new Image(); im.src = IMP[id].art; IMP_ART[id] = im; }
// ícone de qualquer coisa encontrada ou guardada
function drawEntryIcon(e, cx, cy, s) {
  if (drawSupplySprite(supplyIconId(e), cx, cy, 68 * s)) return;
  if ((e.type || e.kind) === "ammo" && drawEquipmentSprite(e.ammo || "cartucho", cx, cy - 5 * s, 59 * s)) {
    txt(e.ammo, cx, cy + 26 * s, Math.max(10, 11 * s), "#e0d8a0", "center", true);
    return;
  }
  if ((e.type || e.kind) === "implant" && e.im?.id === FM_MIMIC_ID && FM_MIMIC_ART.complete && FM_MIMIC_ART.naturalWidth) {
    const size = 76 * s;
    ctx.drawImage(FM_MIMIC_ART, cx - size / 2, cy - size / 2, size, size);
    return;
  }
  if (e && e.type === "ammo" && e.ammo === "virote" && ARROW_ZHNETS.complete && ARROW_ZHNETS.naturalWidth) {
    ctx.drawImage(ARROW_ZHNETS, cx - 32 * s, cy - 28 * s, 64 * s, 56 * s);
    txt("Flechas", cx, cy + 26 * s, Math.max(10, 11 * s), "#e0d8a0", "center", true);
    return;
  }
  const art = (e.type || e.kind) === "implant" && e.im ? IMP_ART[e.im.id] : null;
  if (art && art.complete && art.naturalWidth) {
    const size = 70 * s;
    ctx.save(); ctx.imageSmoothingQuality = "high";
    ctx.drawImage(art, cx - size / 2, cy - size / 2, size, size);
    const rarity = IMP[e.im.id]?.rarity;
    if (rarity) {
      ctx.strokeStyle = rarity.color; ctx.lineWidth = Math.max(1, 1.5 * s);
      rr(cx - size / 2, cy - size / 2, size, size, 5 * s); ctx.stroke();
      txt(IMP[e.im.id].eventTier === "avancado" ? "II" : "I", cx + size / 2 - 3 * s, cy + size / 2 - 3 * s,
        Math.max(8, 10 * s), rarity.color, "right", true);
    }
    ctx.restore();
    if (typeof drawImplantFx === "function") drawImplantFx(art, 0, 0, art.naturalWidth, cx, cy, size, IMP_IDS.indexOf(e.im.id));
    return;
  }
  const t = e.type || e.kind;
  if (t === "implant" && e.im && e.im.id !== FM_MIMIC_ID && !IMP[e.im.id]?.art && IMP[e.im.id] && NEW_IMPLANTS_ATLAS.complete && NEW_IMPLANTS_ATLAS.naturalWidth) {
    const idx = IMP_IDS.indexOf(e.im.id);
    if (idx >= 0) {
      const tile = 160, col = idx % 6, row = Math.floor(idx / 6), size = 64 * s;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      const atlas = cmClean.width ? cmClean : NEW_IMPLANTS_ATLAS;
      ctx.drawImage(atlas, col * tile, row * tile, tile, tile, cx - size / 2, cy - size / 2, size, size);
      ctx.restore();
      if (typeof drawImplantFx === "function") drawImplantFx(atlas, col * tile, row * tile, tile, cx, cy, size, idx);   // brilho pulsando e faíscas
      return;
    }
  }
  if (t === "vest") { drawVestIcon(e.idx, cx, cy, s); return; }
  if (t === "credit") { drawCreditIcon(cx, cy, s); return; }
  if (e.spr && drawSpr(e.spr, cx, cy, 70 * s, 56 * s)) return;
  if (t === "ammo" && (SPR[AMMO_SPR[e.ammo]] || SPR.bullets)) {
    if (!drawSpr(AMMO_SPR[e.ammo], cx, cy - 6 * s, 64 * s, 46 * s)) drawSpr("bullets", cx, cy - 6 * s, 64 * s, 46 * s);
    txt(e.ammo || "", cx, cy + 26 * s, Math.max(10, 11 * s), "#e0d8a0", "center", true);
    return;
  }
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  if (t === "weapon") { ctx.restore(); drawWeaponSide(WDEF[(e.inst || e).id], cx, cy, s); return; }
  if (t === "mat") { ctx.restore(); drawMatIcon(e.id, cx, cy, s); return; }
  if (t === "cash") {
    for (let i = 2; i >= 0; i--) { ctx.fillStyle = shade("#3f7a3a", -i * 0.12); rr(-34 + i * 5, -16 - i * 5, 64, 32, 3); ctx.fill(); }
    ctx.strokeStyle = "#9fd08a"; ctx.lineWidth = 2; rr(-30, -12, 56, 24, 2); ctx.stroke();
    ctx.fillStyle = "#d4af37"; ctx.fillRect(-6, -16, 10, 32);
    txt("$", -2, 7, 20, "#e8ffd8", "center", true);
  } else if (t === "food") {
    ctx.fillStyle = "#9aa0a6"; rr(-18, -22, 36, 44, 4); ctx.fill(); ctx.fillStyle = "#b03a2e"; ctx.fillRect(-18, -10, 36, 22);
    ctx.fillStyle = "#c9ced2"; ellipse(0, -22, 18, 5); txt("FEIJÃO", 0, 5, 8, "#f6e8c8", "center", true);
  } else if (t === "water") {
    ctx.fillStyle = "rgba(110,170,220,0.75)"; rr(-12, -18, 24, 42, 6); ctx.fill(); ctx.fillStyle = "#2f6ab0"; ctx.fillRect(-6, -26, 12, 9);
    ctx.fillStyle = "#e8f0f8"; ctx.fillRect(-12, -2, 24, 12); ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(-8, -14, 4, 32);
  } else if (t === "med") {
    ctx.fillStyle = "#eef0ee"; rr(-26, -18, 52, 38, 5); ctx.fill(); ctx.fillStyle = "#7a7d80"; ctx.fillRect(-8, -24, 16, 7);
    ctx.fillStyle = "#d03a3a"; ctx.fillRect(-4, -12, 8, 26); ctx.fillRect(-13, -3, 26, 8);
  } else if (t === "ammo") {
    ctx.fillStyle = "#4e5a2e"; rr(-28, -6, 56, 28, 3); ctx.fill();
    for (let i = 0; i < 5; i++) { ctx.fillStyle = "#c9a23a"; rr(-22 + i * 10, -22, 7, 18, 3); ctx.fill(); ctx.fillStyle = "#8a6a2a"; ctx.fillRect(-22 + i * 10, -8, 7, 3); }
    txt(e.ammo || "", 0, 13, 10, "#e0d8a0", "center", true);
  } else if (t === "implant") {
    ctx.fillStyle = "#2a2d30"; rr(-20, -20, 40, 40, 4); ctx.fill();
    ctx.fillStyle = "#9aa0a6"; for (let i = 0; i < 4; i++) { ctx.fillRect(-16 + i * 10, -26, 3, 6); ctx.fillRect(-16 + i * 10, 20, 3, 6); }
    ctx.fillStyle = e.im ? impColor(e.im) : "#4aa3df"; rr(-10, -10, 20, 20, 3); ctx.fill();
  }
  ctx.restore();
}
