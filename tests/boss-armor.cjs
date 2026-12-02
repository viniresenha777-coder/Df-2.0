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
  assert.equal(attack(20,{shotCrit:true,vindicator:true,pveArmorPierce:true},front).damage,136);
});

test('a chance comum aumenta, com teto de 85%, e armas sem crítico continuam sem crítico', () => {
  assert.equal(attack(0,{}).damage,165);
  assert.equal(attack(0,{noCrit:true}).damage,100);
  const high = { ...player, critAttribute:100, critBonus:50 };
  assert.equal(damage(100, {}, 0, {}, high, () => .85).critical,false);
  assert.equal(damage(100, {}, 0, {}, high, () => .849).critical,true);
  assert.equal(attack(0,{alwaysCrit:true}).damage,165);
});

test('somente as três armas configuradas perfuram armadura de boss, sem empilhar ou afetar o bloqueio frontal', () => {
  const source = fs.readFileSync(path.join(__dirname, '../js/items.js'), 'utf8');
  const weapons = vm.runInNewContext(source.match(/^const WLIST = \[[\s\S]*?^\];/m)[0] + '\nWLIST');
  const actual = weapons.filter(w => w.bossArmorPenetration).map(w => [w.id, w.bossArmorPenetration]);
  assert.deepEqual(JSON.parse(JSON.stringify(actual)), [
    ['minigun_inf', .15], ['minigun_inf_oficina', .05], ['dominadora_x10', .15],
  ]);
  for (const [id, penetration] of actual) {
    const effect = weapons.find(w => w.id === id);
    assert.equal(attack(20, effect).damage, 80);
    assert.equal(attack(0, effect, { boss:true }).damage, 100);
    const expected = penetration === .15 ? 83 : 81;
    assert.ok(Math.abs(attack(20, effect, { boss:true }).damage - expected) < 1e-9);
    assert.ok(Math.abs(attack(20, { ...effect, armorPenetration:.5 }, { boss:true }).damage - expected) < 1e-9);
    assert.ok(Math.abs(attack(20, effect, { boss:true, bossId:'capataz', angle:Math.PI }).damage - expected / 4) < 1e-9);
  }
  assert.equal(weapons.find(w => w.id === 'empaladora_rr10').armorPenetration, .5);
});

test('exemplares já salvos herdam a perfuração pelo ID e conservam seus dados', () => {
  const source = fs.readFileSync(path.join(__dirname, '../js/items.js'), 'utf8');
  const definitions = source.match(/^const WLIST = \[[\s\S]*?^\];/m)[0];
  const equipped = source.match(/^function cur(?:Inst|W)\(.*$/gm).join('\n');
  const slots = [
    {kind:'weapon', id:'dominadora_x10', up:{acc:12,dmg:12,rel:12}, ammo:13, passKills:422,
      passInstance:'12345678-1234-1234-1234-123456789abc'},
    {kind:'weapon', id:'minigun_inf', up:{acc:3,dmg:5,rel:6}, ammo:150},
    {kind:'weapon', id:'minigun_inf_oficina', up:{acc:2,dmg:7,rel:4}, ammo:419},
  ];
  const before = structuredClone(slots);
  const player = {slots, cur:0};
  const game = vm.createContext({player});
  vm.runInContext(definitions + '\nconst WDEF = Object.fromEntries(WLIST.map(w => [w.id, w]));\n' + equipped, game);
  for (const [i, penetration] of [.15, .15, .05].entries()) {
    player.cur = i;
    const definition = vm.runInContext('curW()', game);
    assert.equal(definition.bossArmorPenetration, penetration);
    assert.equal(attack(20, definition, { boss:true }).damage, penetration === .15 ? 83 : 81);
    if (definition.id.startsWith('minigun_inf')) {
      assert.equal(definition.dmg, 63.33);
      assert.equal(definition.pellets, 3);
      assert.equal(definition.noCrit, true);
    }
  }
  assert.deepEqual(slots, before);
});
