const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const section = (source, start, end) => source.slice(source.indexOf(start), source.indexOf(end));
const survival = read('js/survival.js');
const char = read('js/character.js');
const combat = read('js/combat.js');
const config = read('js/config.js');
const maxima = [50, 75, 100, 140, 190, 230, 260, 320, 380, 500, 650, 900];

const fullCosts = [750,1125,2000,2800,4750,5750,6500,9600,11400,17500,22750,36000];
const game = vm.createContext({assert, console, maxima, fullCosts});
vm.runInContext([
  config,
  section(survival, 'const PROFS =', 'function profKey('),
  section(survival, 'function vestCondition(', '// ---------- Missões de resgate'),
  section(char, 'function vestArmorProtection(', 'function moneyMult('),
  section(combat, 'function damageAfterVest(', '// ---------- Atualização: balas'),
  `let save, player, game, adm, paid, persisted;
  const RECIPES = [{vest:9,money:500000}], sfx = {buy(){},hurt(){}}, performance = {now:()=>10};
  const fmWorld = {nowMs:()=>1}, clamp = (n,l,h)=>Math.min(h,Math.max(l,n));
  function A(id){return player.attrs[id];}
  function vestUpgrade(){return {armor:save.vest===10001?24:0};}
  function toast(){}
  function recalcImplants(){}
  function bloodSpray(){}
  function logMoney(_,__,amount){paid=-amount;}
  function checkpoint(reason){assert.equal(reason,'conserto de colete'); persisted++;}
  function setup(i, condition, mechanic=false){
    const key=i===11?10001:i;
    save={vest:key,vestDur:{[key]:condition},giftVests:{10001:{id:11}},prof:mechanic?'mecanico':'atleta'};
    player={hp:200,maxHp:200,level:100,attrs:{armor:0},fx:{thick:0},flags:{}};
    game={money:10000000,shake:0}; adm={god:false}; paid=0; persisted=0;
  }
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);
  const remaining=()=>vestDur()/100 * vestMaxDur(save.vest);`,
].join('\n'), game);

test('os 12 coletes preservam 80% do save e descontam o dano absorvido', () => {
  vm.runInContext(`
    for (const [i,v] of VESTS.entries()) {
      setup(i,80);
      const max=maxima[i], protection=i===11?.95:v.armor/100;
      assert.equal(vestMaxDur(save.vest),max,v.name);
      assert.equal(vestDurDisplay().text,Math.round(max*.8)+'/'+max,v.name);
      near(damageAfterVest(10),10*(1-protection));
      near(remaining(),max*.8-10*protection);
      const price=repairCost(), money=game.money;
      assert.ok(Number.isFinite(price) && price>0,v.name);
      repairVest();
      assert.equal(remaining(),max,v.name);
      assert.equal(game.money,money-price,v.name);
      assert.equal(paid,price,v.name);
      assert.equal(persisted,1,v.name);
      assert.equal(repairCost(),0,v.name);
    }`, game);
});

test('preços dos 12 coletes por pontos perdidos, com ou sem desconto do Mecânico', () => {
  vm.runInContext(`
    for (const [i, colete] of VESTS.entries()) {
      for (const condition of [0, 50, 100]) {
        const value = fullCosts[i] * (1 - condition / 100);
        setup(i,condition);
        assert.equal(repairCost(), Math.round(value), colete.name);
        setup(i,condition,true);
        assert.equal(repairCost(), Math.round(value/2), colete.name);
      }
    }
    setup(11,500/9);
    assert.equal(repairCost(),16000);
    game.money=15999; repairVest();
    assert.equal(game.money,15999);
    assert.equal(persisted,0);
    assert.equal(vestDur(),500/9);
    setup(11,500/9,true);
    assert.equal(repairCost(),8000);
  `,game);
});

test('proteção integral com pouca durabilidade, excedente, Mecânico, atributos e teto de dano', () => {
  vm.runInContext(`
    setup(11,10);
    near(damageAfterVest(50),2.5);
    near(remaining(),42.5);
    setup(11,10,true);
    near(damageAfterVest(50),2.5);
    near(remaining(),61.5);
    setup(11,10);
    const normalRepair=repairCost();
    setup(11,10,true);
    near(repairCost(),normalRepair/2);
    setup(11,100/900);
    player.attrs.armor=50;
    player.fx.thick=5;
    const naked=1-armorRed(false);
    const protectedFraction=1/95;
    near(damageAfterVest(100),100*(protectedFraction*.05+(1-protectedFraction)*naked));
    assert.equal(vestDurDisplay().text,'0/900 — QUEBRADO');
    assert.equal(save.vest,10001);
    near(damageAfterVest(100),100*naked);
    setup(11,10);
    player.attrs.armor=100;
    player.fx.thick=40;
    damageAfterVest(50);
    near(remaining(),42.5);
    setup(11,0);
    damagePlayer(500);
    near(player.hp,144);
    setup(11,100);
    adm.god=true;
    damagePlayer(1000);
    assert.equal(remaining(),900);
    assert.equal(player.hp,200);
    setup(11,100);
    near(damageAfterVest(100,true),2.5);
    near(remaining(),802.5);
    setup(11,0);
    near(damageAfterVest(100,true),100);
    setup(11,100);
    near(damageAfterVest(100,true,true),26.25);
    near(remaining(),826.25);
    setup(11,100);
    for (const [value,color] of [[76,'#8bed92'],[75,'#ffda65'],[50,'#ffda65'],[49,'#ffad59'],[25,'#ffad59'],[24,'#ff6b61'],[0,'#ff6b61']]) {
      assert.equal(vestDurDisplay(10001,value).color,color);
    }
    assert.equal(vestDurDisplay(10001,0.001).text,'1/900');
  `,game);
});

test('Corrupted reproduz os 13 cenários de referência da zona cinza mais difícil', () => {
  vm.runInContext(`
    const zone=MAX_ZONE, regional=REGIONS[regionOf(zone)].dmg;
    const zombie=type=>(8+zone%REGION_ROWS)*ZTYPES[type].dmg*regional;
    const santa=natalBossDamage(zone);
    const scythe=(22+zone)*regional*.6*1.6;
    const attacks=[
      [santa,8],[scythe,9],[zombie('abomination')*1.2,10],[zombie('abomination'),11],
      [zombie('mutant')*1.3,12],[zombie('mutant'),16],[santa*.45,17],
      [zombie('demon'),17],[zombie('brute'),20],[zombie('toxic'),31],[zombie('walker'),38],
      [zombie('runner'),47],[zombie('dog'),54],
    ];
    for (const [raw,expected] of attacks) {
      setup(11,100);
      let strikes=0;
      while (vestDur() > 0 && strikes < 200) { damageAfterVest(raw); strikes++; }
      assert.equal(strikes,expected,'Dano bruto: '+raw);
    }
  `,game);
});
