const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const damage = require('../js/combat-damage.js');

const player = { firepower:0, adminDamage:1, critAttribute:25, critBonus:0, critDamage:0 };
const attack = (pveArmor, effect, extra = {}) => damage(100, { pveArmor, ...extra }, 0, effect, player, () => .14);

test('armadura sobe com a dificuldade da região e penetração ignora apenas sua fração', () => {
  const config = fs.readFileSync(path.join(__dirname, '../js/config.js'), 'utf8');
  assert.equal(vm.runInNewContext(config + '\nJSON.stringify(REGIONS.map((_, i) => [enemyArmorForZone(i * REGION_ROWS, false), enemyArmorForZone(i * REGION_ROWS, true)]))'),
    '[[2.2,5],[4.4,8],[6.6,12],[8.8,16],[11,20],[13.2,24],[15.4,28],[17.6,32],[19.8,36]]');
  assert.equal(attack(19.8,{shotCrit:false}).damage,80.2);
  assert.ok(Math.abs(attack(19.8,{shotCrit:false,armorPenetration:.5}).damage - 90.1) < 1e-9);
  assert.equal(attack(36,{shotCrit:false}).damage,64);
  assert.equal(attack(36,{shotCrit:false,armorPenetration:.5}).damage,82);
  assert.ok(Math.abs(attack(36,{shotCrit:false,armorPenetration:.9}).damage - 96.4) < 1e-9);
  const front = { bossId:'capataz', angle:Math.PI };
  assert.equal(attack(20,{shotCrit:false},front).damage,20);
  assert.equal(attack(20,{shotCrit:true,vindicator:true,pveArmorPierce:true},front).damage,132);
});

test('a chance comum aumenta, com teto de 85%, e armas sem crítico continuam sem crítico', () => {
  assert.equal(attack(0,{}).damage,165);
  assert.equal(attack(0,{noCrit:true}).damage,100);
  const high = { ...player, critAttribute:100, critBonus:50 };
  assert.equal(damage(100, {}, 0, {}, high, () => .85).critical,false);
  assert.equal(damage(100, {}, 0, {}, high, () => .849).critical,true);
  assert.equal(attack(0,{alwaysCrit:true}).damage,82.5);
});
