"use strict";

// Cálculo comum ao jogo e ao processo que valida impactos no servidor.
function standardCritChance(attribute, bonus = 0, weaponBonus = 0) {
  return Math.min(85, Math.max(0, attribute * 0.6 + bonus + weaponBonus));
}
function criticalDamageMultiplier(effect, critDamage = 0) {
  if (effect?.thunder || effect?.vindicator) return 1.7;
  return 1 + (1 + critDamage / 100) * 0.65;
}
function combatDamage(base, target, angle, effect, attacker, random = Math.random) {
  let playerMultiplier = (1 + attacker.firepower / 100) * (attacker.trindade ? 1.35 : 1);
  if (attacker.rage && attacker.hp / attacker.maxHp < 0.4) playerMultiplier *= 1 + attacker.rage / 100;
  if (effect?.thunder) playerMultiplier = 1 + (playerMultiplier - 1) / 10;
  let damage = base * playerMultiplier * attacker.adminDamage;
  const critical = !!(effect?.alwaysCrit || (effect?.shotCrit ?? (!effect?.noCrit &&
    random() * 100 < (effect?.fixedCritChance ?? standardCritChance(attacker.critAttribute, attacker.critBonus, effect?.crit || 0)))));
  if (critical) damage *= criticalDamageMultiplier(effect, attacker.critDamage);
  if (effect?.damageType === "energy") {
    damage *= 1 - Math.max(0, Math.min(100, target.energyResistance ?? 0)) / 100;
  }
  const penetration = !target.boss && effect?.id === "minigun_inf_dupla"
    ? 0.20 : Math.max(0, Math.min(1, effect?.armorPenetration || 0));
  const armorPenetration = target.boss && effect?.bossArmorPenetration != null
    ? Math.max(0, Math.min(1, effect.bossArmorPenetration))
    : penetration;
  const armor = Math.max(0, Math.min(100, target.pveArmor ?? 0));
  damage *= 1 - armor / 100 * (1 - armorPenetration);
  let blocked = false;
  if (!effect?.pveArmorPierce && target.bossId === "capataz" && angle != null) {
    const relative = target.angle - (angle + Math.PI);
    blocked = Math.cos(Math.atan2(Math.sin(relative), Math.cos(relative))) > 0.35;
    if (blocked) damage *= 1 - .75 * (1 - penetration);
  }
  return { damage, critical: critical || !!effect?.baseCrit, thunderCrit: !!effect?.thunder && critical, blocked };
}

if (typeof module !== "undefined" && module.exports) module.exports = combatDamage;
