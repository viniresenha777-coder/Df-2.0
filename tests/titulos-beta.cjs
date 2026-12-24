const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const title=vm.runInNewContext(fs.readFileSync("js/character.js","utf8").split("let fmBetaEquipped")[0]+";fmBetaTitle");
for(let pos=1;pos<=25;pos++){
 const a=title({pos,usar_patrono:true,patrono:false});
 assert.equal(a.fx.hunter,pos===1?25:pos===2?20:pos===3?15:pos<=10?10:5);
 assert.equal(Object.keys(a.fx).length,4);
}
assert.equal(title({pos:26}),null);
assert.deepEqual({...title({pos:1,patrono:true,usar_patrono:true}).fx},{reload:15,firepower:10,hunter:15,greed:10});
assert.equal(title({pos:1,patrono:true,usar_patrono:false}).fx.reload,undefined);
