const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = name => fs.readFileSync(__dirname + '/../js/' + name + '.js', 'utf8');
function section(file, start, end) {
  const s = read(file), a = s.indexOf(start), b = s.indexOf(end, a + start.length);
  assert(a >= 0 && b > a, file + ' ' + start);
  return s.slice(a, b);
}
const code = [
  section('config', 'const VESTS =', 'function vestCredits'),
  section('util', 'function clamp(', '\n'),
  section('items', 'const VEST_UP_MAX', '\nfunction vestSpeedBonus') + section('items','function vestSpeedBonus','\n'),
  section('character', 'function characterMaxHp', 'let clanBonuses'),
  section('character', 'function recalcImplants', 'function lastStandTick'),
  section('character', 'function A(', 'function moneyMult'),
  section('combat', 'function damageAfterVest', 'function toxicAcidDps'),
  section('survival', 'function vestCondition', 'function rescueMission'),
  section('inventory', 'function vestText', 'function buyVest'),
  'function move(){' + section('main','const slow = (player.flags.jugger','goalVX = dx') + 'return sp}',
  'function seen(z){' + section('combat','if (!z.seen) { z.seen = true; z.blind', '\n') + 'return z.blind}'
].join('\n');
function check() {
  const near = (a,b) => assert(Math.abs(a-b)<1e-7, a+' != '+b);
  assert.equal(VESTS.length,12);
  for (const [id,v] of VESTS.entries()) {
    const key = v.passOnly ? 10001 : id;
    save = { vest:key, vestDur:{}, vestUpgrades:{}, installed:[], giftVests:{
      10001:{i:10001,id:11,passInstance:'12345678-abcd-1234-abcd-abcdef123456'}
    }};
    player = {speed:1,hp:100,attrs:{armor:0,agi:10,endurance:100,stealth:0}};
    recalcImplants();
    near(player.maxHp,100+(v.hp||0));
    const hit = (acid=false,pool=false,dur=100) => {
      save.vestDur[key]=dur;
      player.hp=100;
      if (pool) return damageAfterVest(20,acid,true);
      damagePlayer(20,acid);
      return 100-player.hp;
    };
    for (let n=0;n<=24;n++) {
      save.vestUpgrades[key]={armor:n,speed:n};
      const pct = v.passOnly ? 95 : Math.min(95,v.armor+n);
      const speed = v.passOnly ? 29 : n;
      near(hit(),20*(1-pct/100));
      near(hit(false,false,50),20*(1-pct/100));
      near(move(),(1+speed/100)*(1-(v.slow||0)/100));
      const acid = 1-(v.acid||0)/100;
      near(hit(true),20*(1-pct/100)*acid);
      near(hit(true,true),20*(1-pct/200)*acid);
      assert(vestText(v,vestUpgrade()).startsWith('-'+pct+'% dano'));
    }
    if (v.passOnly) assert(vestText(v,vestUpgrade()).includes('+29% velocidade'));
    near(seen({}),v.stealth?4000:0);
    save.vestDur[key]=100;
    damagePlayer(2000,false,.1);
    assert(vestDur()>=89.999999);
    near(hit(false,false,100/v.dur),19);
    near(vestDur(),0);
    near(vestSpeedBonus(),0);
    near(seen({}),0);
    near(player.maxHp,100);
    near(hit(true,false,0),20);
    const money=game.money, cost=repairCost();
    repairVest();
    near(vestDur(),100);
    near(money-game.money,cost);
    near(player.maxHp,100+(v.hp||0));
    near(vestSpeedBonus(),v.passOnly?29:24);
    player.flags.jugger=true;
    player.fx.thick=10;
    for (const boost of [0,100]) {
      save.trindadeUntil=boost;
      assert(hit()>=4-1e-7 && hit(true)>=4-1e-7);
      if (id>=10) near(armorRed(),.8);
    }
    save.vest=-1;
    near(vestSpeedBonus(),0);
  }
}
const noop=()=>{};
vm.runInNewContext('var player,save;\n'+code+'\n('+check+')()', {
  assert,performance,Math:Object.assign(Object.create(Math),{random:()=>.1}),
  NATALINO_WEAR:{},CORRUPTED_VEST_WEAR:{},PLAYER_HP_CAP:200,
  STAT_KEYS:['agility','stealthImp','thick','vigor'],window:{},clanBonuses:{},
  fmNormalizeInstalledImplants:noop,implantUnlockedSlots:()=>0,prof:noop,
  fmHolidayBonus:()=>({}),clothingGet:noop,clanBonus:()=>0,lastStandTick:noop,
  adm:{god:false},profVal:()=>0,toast:noop,logMoney:noop,checkpoint:noop,
  sfx:{buy:noop,hurt:noop},fmWorld:{nowMs:()=>1},game:{money:1e7,shake:0},
  serralumeSafePoint:()=>false,zombieTargetHidden:()=>false,bloodSpray:noop,
  curW:()=>({}),fmBackpackEquipped:noop,collectionMultiplier:()=>1,
  dx:1,dy:0,sprinting:false
});
console.log('OK: 12 coletes, melhorias, dano, ácido, velocidade, furtividade, HP, quebra, reparo e Urso de Ferro');
