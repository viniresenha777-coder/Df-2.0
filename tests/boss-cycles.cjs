const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = name => fs.readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8');
const time = Date.UTC(2026, 10, 29, 17);

function client() {
  const ctx = vm.createContext({
    now: time, fmWorld: { nowMs: () => ctx.now },
    sfx: { groan() {}, pickup() {}, empty() {} }, toast() {},
    game: { time: 1 }, player: { pack: [] }, save: { bossLootClaims: {} },
    mouse: {}, zombies: [], WLIST: [], checkpoint() {}, missionProgress() {}, stat() {},
    addMat: () => true, PACK_MAX: 30,
  });
  const run = code => vm.runInContext(code, ctx);
  for (const name of ['config', 'util', 'world']) run(source(name));
  run('makeMap(20261113)');
  return { ctx, run };
}

test('a posição dos chefes gira no relógio comum e independe do estado dos jogadores', () => {
  const one = client(), two = client();
  const schedule = 'JSON.stringify(bossCells().map(c => [c.code, c.boss, c.bossEncounter]))';
  const initial = one.run(schedule);
  assert.equal(initial, two.run(schedule));
  assert.equal(one.run('bossCells().filter(c => c.boss !== "santa_natal").length'), 60);
  assert.equal(one.run('bossCells().every(c => c.op == null && (c.boss === "santa_natal" || BOSSES[c.boss].tiers.includes(c.tier)))'), true);

  one.run('world = {cell: bossCells()[0]}; world.cell.bossRespawnAt = bossNow() + BOSS_RESPAWN_MS; world.cell.cleared = true');
  assert.equal(one.run(schedule), two.run(schedule));
  for (const { ctx, run } of [one, two]) { ctx.now += 20 * 60_000 - 1; run('syncBossSchedule()'); }
  assert.equal(one.run(schedule), initial);
  assert.equal(two.run(schedule), initial);
  for (const { ctx, run } of [one, two]) { ctx.now++; run('syncBossSchedule()'); }
  assert.equal(one.run(schedule), two.run(schedule));
  const common = list => JSON.parse(list).filter(row => row[1] !== 'santa_natal').map(row => row.slice(0, 2));
  assert.notDeepEqual(common(one.run(schedule)), common(initial));
  const natal = list => JSON.parse(list).filter(row => row[1] === 'santa_natal').map(row => row[0]);
  const natalBefore = natal(initial), natalAfter = natal(one.run(schedule));
  assert.equal(natalAfter.length, natalBefore.length);
  assert.ok(natalAfter.length > 0 && natalAfter.every(area => !natalBefore.includes(area)));
});

test('o chefe reaparece e cada jogador só recebe seus itens pendentes daquele encontro', () => {
  const one = client(), two = client();
  for (const { run, ctx } of [one, two]) {
    run(source('interact'));
    run(source('inventory'));
    run(`var rolled = 0;
      bossLoot = () => { rolled++; return [{ type: 'mat', id: 'coracao_demonio', amt: 1 }, { type: 'mat', id: 'coracao_demonio', amt: 1 }]; };
      randomInArea = () => ({x: 80, y: 80});
      function alertZombie() {}
      function spawnBoss(x, y, zone, id, encounter) { const z = { hp: 10, bossEncounter: encounter }; zombies.push(z); return z; }
      const cell = bossCells().find(c => c.boss === 'alfa');
      world = { cell };
      const corpse = () => ({ bossEncounter: cell.bossEncounter, kind:'corpse', table:'boss', bossId:cell.boss, zone:cell.zone });
      cell.bossRespawnAt = bossNow() + BOSS_RESPAWN_MS;
      spawnScheduledBoss();`);
    assert.equal(run('zombies.length'), 0);
    ctx.now += 5 * 60_000;
    run('spawnScheduledBoss(); spawnScheduledBoss();');
    assert.equal(run('zombies.length'), 1);
  }

  one.run('openSpot(corpse()); acceptFound();');
  assert.equal(one.run('save.bossLootClaims[cell.bossEncounter].length'), 1);
  one.run('save.bossLootClaims=JSON.parse(JSON.stringify(save.bossLootClaims)); finishFound(); openSpot(corpse());');
  assert.equal(one.run('game.found.length'), 1);
  one.run('acceptFound(); openSpot(corpse());');
  assert.equal(one.run('game.found'), null);
  assert.equal(one.run('rolled'), 1);
  two.run('openSpot(corpse());');
  assert.equal(two.run('game.found.length'), 2);
});
