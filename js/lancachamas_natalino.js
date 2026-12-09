const natalFlamer = WDEF.lancachamas_natalino;
const standardShotSound = sfx.shot;
sfx.shot = function(weapon) {
  if (weapon?.id === natalFlamer.id) return;
  return standardShotSound.call(this, weapon);
};
const regularWeaponPose = weaponPose;
const natalSmgPose = regularWeaponPose({look:"smg"});
weaponPose = function(w) {
  return w === natalFlamer ? natalSmgPose : regularWeaponPose(w);
};
const natalFlamerArt = new Image();
natalFlamerArt.src = "img/weapons/lancachamas_natalino/canhao-natalino.png";
const natalGripArt = {
  left:58, top:42, width:662, height:354,
  gripX:238, gripY:218, supportX:635, supportY:194, muzzleX:718, muzzleY:184
};
const natalDirectionalWeapon = Array.from({length:8},(_,row)=>{
  const image = new Image();
  image.src = "img/weapons/lancachamas_natalino/cano-natal-"+row+".png";
  return image;
});
let natalDirectionalMarkers = null;
fetch("img/weapons/lancachamas_natalino/cano-natal-marcadores.json").then(response=>response.ok ? response.json() : null)
  .then(markers=>{ if (markers?.length === 8) natalDirectionalMarkers=markers; })
  .catch(()=>{});
function natalTrigger(pose) { return posePt("hr",pose); }
let natalGripMotion = null;
const natalBaseSpriteTick = spriteTick;
spriteTick = function(dt) {
  natalBaseSpriteTick(dt);
  if (curW() !== natalFlamer || !useSpriteChar()) {
    natalGripMotion = null;
    return;
  }
  const pose = weaponSpritePose(natalFlamer);
  const heading = twistBaseAngle(pose, player.sRow | 0, 1) ?? player.angle;
  const hand = natalTrigger(pose);
  const x = hand.x - player.x, y = hand.y - player.y;
  if (!natalGripMotion || dt <= 0) {
    natalGripMotion = {heading,x,y};
    return;
  }
  const blend = 1 - Math.exp(-Math.min(dt, 32) / 52);
  const turn = heading - natalGripMotion.heading;
  natalGripMotion.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
  natalGripMotion.x += (x - natalGripMotion.x) * blend;
  natalGripMotion.y += (y - natalGripMotion.y) * blend;
};
function natalDirectionalFit(pose) {
  const torsoHeading = natalGripMotion?.heading ?? twistBaseAngle(pose, player.sRow | 0, 1);
  const row = torsoHeading == null ? player.sRow | 0 : sheetRow(Math.cos(torsoHeading),Math.sin(torsoHeading));
  const marks = natalDirectionalMarkers?.[row];
  const image = natalDirectionalWeapon[row];
  if (!marks || !image?.naturalWidth) return null;
  const [grip,tip,foregrip,barrelBase]=marks;
  const hand=natalGripMotion ? {x:player.x+natalGripMotion.x,y:player.y+natalGripMotion.y} : natalTrigger(pose);
  const scale=foregrip ? .132 : .145;
  const forward=torsoHeading ?? player.angle;
  const trigger={x:hand.x+4.5*Math.cos(forward),y:hand.y+4.5*Math.sin(forward)};
  const axis=barrelBase || grip;
  const angle=torsoHeading == null ? 0 : torsoHeading-Math.atan2(tip[1]-axis[1],tip[0]-axis[0]);
  const x=-grip[0]*scale, y=-grip[1]*scale-(foregrip ? 0.8 : 0);
  const ca=Math.cos(angle), sa=Math.sin(angle);
  const project=([px,py])=>{
    const u=x+px*scale,v=y+py*scale;
    return {x:trigger.x+u*ca-v*sa,y:trigger.y+u*sa+v*ca};
  };
  return {image,scale,x,y,angle,trigger,barrelBase:project(axis),muzzle:project(tip),support:foregrip ? project(foregrip) : null};
}
function natalTorsoFireAngle() {
  if (!useSpriteChar()) return player.angle;
  const pose=weaponSpritePose(natalFlamer);
  const fit=natalDirectionalFit(pose);
  return fit ? Math.atan2(fit.muzzle.y-fit.barrelBase.y,fit.muzzle.x-fit.barrelBase.x)
    : twistBaseAngle(pose,player.sRow | 0,1) ?? player.angle;
}
function drawNatalDirectional(fit) {
  ctx.save();
  ctx.translate(fit.trigger.x,fit.trigger.y);
  ctx.rotate(fit.angle);
  ctx.drawImage(fit.image,fit.x,fit.y,fit.image.width*fit.scale,fit.image.height*fit.scale);
  ctx.restore();
}
function natalFlamerGrip(pose) {
  const trigger = natalTrigger(pose);
  const {gripX,gripY,supportX,supportY,muzzleX,muzzleY} = natalGripArt;
  const heading = twistBaseAngle(pose,player.sRow | 0,1) ?? player.angle;
  const side = Math.cos(heading) < 0 ? -1 : 1;
  const artAngle = Math.atan2((supportY-gripY)*side,supportX-gripX);
  const angle = heading - artAngle;
  const scale = .046;
  const point = (px,py) => {
    const x=(px-gripX)*scale, y=(py-gripY)*scale*side;
    return {x:trigger.x+Math.cos(angle)*x-Math.sin(angle)*y,
      y:trigger.y+Math.sin(angle)*x+Math.cos(angle)*y};
  };
  return {trigger,scale,angle,flip:side, support:point(supportX,supportY), muzzle:point(muzzleX,muzzleY)};
}
const natalBaseSupport = drawCrossbowSupport;
drawCrossbowSupport = function(w,pose,info,sheet,col,row,cell,x,y,size,recoil) {
  const fit=w===natalFlamer ? natalDirectionalFit(pose) : null;
  if (!fit?.support) return natalBaseSupport(w,pose,info,sheet,col,row,cell,x,y,size,recoil);
  const origin = spriteOrigin();
  return drawSupportHand(info,sheet,col,row,cell,x,y,size,fit.support.x+x-origin.x,fit.support.y+y-origin.y);
};
const regularNatalMuzzle = muzzlePoint;
muzzlePoint = function(recoil, alternate, side) {
  if (curW() !== natalFlamer || !useSpriteChar()) return regularNatalMuzzle(recoil, alternate, side);
  const pose = weaponSpritePose(natalFlamer);
  return (natalDirectionalFit(pose) || natalFlamerGrip(pose)).muzzle;
};
const originalNatalHeldWeapon = drawHeldWeapon;
drawHeldWeapon = function(w,pose,frontOnly) {
  if (w !== natalFlamer || !natalFlamerArt.naturalWidth) return originalNatalHeldWeapon(w,pose,frontOnly);
  const fixed = natalDirectionalFit(pose);
  if (fixed) {
    drawNatalDirectional(fixed);
    return true;
  }
  const {trigger,scale,angle,flip}=natalFlamerGrip(pose);
  const {left,top,width,height,gripX,gripY}=natalGripArt;
  const time=performance.now();
  const x=(left-gripX)*scale,y=(top-gripY)*scale;
  ctx.save();
  ctx.translate(trigger.x,trigger.y);
  ctx.rotate(angle);
  ctx.scale(1,flip);
  ctx.drawImage(natalFlamerArt,left,top,width,height,x,y,width*scale,height*scale);
  ctx.globalCompositeOperation="screen";
  ctx.globalAlpha=.10 + .06*Math.sin(time/430);
  ctx.drawImage(natalFlamerArt,left,top,width,height,x,y,width*scale,height*scale);
  ctx.globalCompositeOperation="source-over";
  for(let i=0;i<5;i++){
    const f=(time/950+i*.21)%1;
    ctx.globalAlpha=.45*Math.sin(f*Math.PI);
    ctx.fillStyle="#fff8ea";
    circle(17-i*5,2-f*13+Math.sin(i+f*4)*2,.7+(i%2)*.3);
  }
  ctx.restore();
  return true;
};
function drawNatalHeldSparkles(fit){
  const time=performance.now();
  ctx.save();
  ctx.globalCompositeOperation="lighter";
  for(let i=0;i<4;i++){
    const age=(time/1320+i*.173)%1;
    const fraction=.15+(i%5)*.155;
    const x=fit.trigger.x+(fit.muzzle.x-fit.trigger.x)*fraction+Math.sin(age*4+i)*2.2;
    const y=fit.trigger.y+(fit.muzzle.y-fit.trigger.y)*fraction-3-age*(15+i%3*3);
    const size=(.85+i%3*.52)*(1-.42*age);
    ctx.globalAlpha=.46*Math.sin(age*Math.PI);
    ctx.fillStyle=i%3===0?"#fff5d5":"#ffca75";
    ctx.beginPath();
    ctx.moveTo(x,y-size*1.45);ctx.lineTo(x+size*.30,y-size*.29);
    ctx.lineTo(x+size,y);ctx.lineTo(x+size*.30,y+size*.29);
    ctx.lineTo(x,y+size*1.45);ctx.lineTo(x-size*.30,y+size*.29);
    ctx.lineTo(x-size,y);ctx.lineTo(x-size*.30,y-size*.29);
    ctx.closePath();ctx.fill();
  }
  ctx.restore();
}
const regularNatalPlayerSprite = drawPlayerSprite;
drawPlayerSprite = function() {
  const drawn = regularNatalPlayerSprite();
  if (!drawn || curW() !== natalFlamer || !natalFlamerArt.naturalWidth) return drawn;
  const pose = weaponSpritePose(natalFlamer);
  const info = SPRITE_POSES[pose][player.sRow | 0][spriteFrame()];
  const fixed = natalDirectionalFit(pose);
  if (fixed) {
    if (info.bh) drawNatalDirectional(fixed);
    drawNatalHeldSparkles(fixed);
    return drawn;
  }
  if (!info.bh) return drawn;
  const {trigger,scale,angle,flip}=natalFlamerGrip(pose);
  const {left,top,width,height,gripX,gripY}=natalGripArt;
  // Nas poses em que o tronco cobre a empunhadura, redesenha a frente do cano.
  const barrelStart = 480;
  const barrelWidth = left + width - barrelStart;
  ctx.save();
  ctx.translate(trigger.x,trigger.y);
  ctx.rotate(angle);
  ctx.scale(1,flip);
  ctx.drawImage(natalFlamerArt,barrelStart,top,barrelWidth,height,
    (barrelStart-gripX)*scale,(top-gripY)*scale,barrelWidth*scale,height*scale);
  ctx.restore();
  return drawn;
};
let natalIconLights=null;
function getNatalIconLights(){
  if(natalIconLights) return natalIconLights;
  natalIconLights=["gold","red"].map(color=>{
    const layer=document.createElement("canvas");
    layer.width=662;layer.height=354;
    const g=layer.getContext("2d",{willReadFrequently:true});
    g.drawImage(natalFlamerArt,58,42,662,354,0,0,662,354);
    const frame=g.getImageData(0,0,662,354), pixels=frame.data;
    for(let i=0;i<pixels.length;i+=4){
      const r=pixels[i], green=pixels[i+1], b=pixels[i+2];
      const weight=color==="gold" ? Math.min((green-b-12)/48,(green-63)/90,(r-b-22)/75)
        : Math.min((r-green-23)/95,(r-b-23)/95);
      pixels[i+3]*=Math.max(0,Math.min(1,weight));
      pixels[i]=255;pixels[i+1]=color==="gold"?183:68;pixels[i+2]=color==="gold"?69:80;
    }
    g.putImageData(frame,0,0);
    return layer;
  });
  return natalIconLights;
}
function drawNatalWeaponIcon(x,y,width,height){
  const time=performance.now(), [gold,red]=getNatalIconLights();
  const left=x-width/2, top=y-height/2;
  ctx.save();
  ctx.drawImage(natalFlamerArt,58,42,662,354,left,top,width,height);
  ctx.globalCompositeOperation="screen";
  ctx.globalAlpha=.26+.13*Math.sin(time/380);
  ctx.drawImage(gold,left,top,width,height);
  ctx.globalAlpha=.19+.06*Math.sin(time/520);
  ctx.drawImage(red,left,top,width,height);
  ctx.fillStyle="#ffecd1";
  for(let i=0;i<5;i++){
    const life=(time/1450+i*.23)%1;
    ctx.globalAlpha=.60*Math.sin(life*Math.PI);
    circle(x+width*(.08*i-.17),y+height*(.18-life*.45),.6+(i%2)*.38);
  }
  ctx.restore();
}
let natalEquippedSlotArt=false;
const originalNatalInvIcon=invIcon;
invIcon=function(entry,x,y,w,h){
  const old=natalEquippedSlotArt;
  natalEquippedSlotArt=entry.area==="wslot" && entry.item?.id===natalFlamer.id;
  try{return originalNatalInvIcon(entry,x,y,w,h);}
  finally{natalEquippedSlotArt=old;}
};
const originalNatalWeaponSide = drawWeaponSide;
drawWeaponSide = function(w,x,y,s) {
  if(w !== natalFlamer || !natalFlamerArt.naturalWidth) return originalNatalWeaponSide(w,x,y,s);
  if(natalEquippedSlotArt) drawNatalWeaponIcon(x,y-2,78,39);
  else drawNatalWeaponIcon(x,y,118*s,63*s);
};
const originalNatalHudWeapon=drawHudWeapon;
drawHudWeapon=function(w,x,y){
  if(w!==natalFlamer || !natalFlamerArt.naturalWidth) return originalNatalHudWeapon(w,x,y);
  drawNatalWeaponIcon(x,y-2,90,48);
};
const natalFlameFrames=[];
(async () => {
  const response=await fetch("img/weapons/lancachamas_natalino/explosao-natal.gif");
  if(!response.ok || typeof ImageDecoder === "undefined") return;
  const decoder=new ImageDecoder({data:await response.arrayBuffer(),type:"image/gif"});
  try{
    await decoder.tracks.ready;
    for(let i=0;i<decoder.tracks.selectedTrack.frameCount;i+=2){
      const {image}=await decoder.decode({frameIndex:i});
      const c=document.createElement("canvas");
      c.width=image.displayWidth;c.height=image.displayHeight;
      const g=c.getContext("2d",{willReadFrequently:true});
      g.drawImage(image,0,0);image.close();
      const frame=g.getImageData(0,0,c.width,c.height),d=frame.data;
      const r=d[0],green=d[1],b=d[2];
      for(let p=0;p<d.length;p+=4){
        const delta=Math.hypot(d[p]-r,d[p+1]-green,d[p+2]-b);
        d[p+3]*=Math.max(0,Math.min(1,(delta-18)/52));
        d[p]=d[p+1]=d[p+2]=Math.min(255,195+d[p+2]*.24);
      }
      g.putImageData(frame,0,0);
      natalFlameFrames.push(c);
    }
  }finally{decoder.close();}
})().catch(error=>console.warn("Animação do lança-chamas:",error));
const natalIgnitionFile=fetch("audio/lancachamas-natalino-ignicao.wav")
  .then(response=>response.ok ? response.arrayBuffer() : null)
  .catch(()=>null);
let natalIgnitionBuffer=null, natalIgnitionSource=null, natalIgnitionGain=null;
let natalIgnitionSequence=0, natalSoundTimeout=0;
function stopNatalIgnition(){
  ++natalIgnitionSequence;
  clearTimeout(natalSoundTimeout);
  const source=natalIgnitionSource, gain=natalIgnitionGain;
  natalIgnitionSource=null;
  natalIgnitionGain=null;
  if(!source || !gain || !SND.ac) return;
  const now=SND.ac.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value,now);
  gain.gain.linearRampToValueAtTime(0,now+.065);
  source.stop(now+.07);
}
window.addEventListener("mouseup",event=>{if(event.button===0) stopNatalIgnition();});
window.addEventListener("blur",stopNatalIgnition);
function extendNatalIgnition(original) {
  const rate=original.sampleRate;
  const duration=Math.max(6,natalFlamer.mag*natalFlamer.delay/1000*1.8+.4);
  const output=SND.ac.createBuffer(original.numberOfChannels,Math.ceil(rate*duration),rate);
  const attackFrames=Math.floor(rate*.44), overlap=Math.floor(rate*.085);
  const sustainEnd=original.duration-.23;
  const grains=[.39,.54,.72,.47,.62,.43,.68];
  for(let channel=0;channel<original.numberOfChannels;channel++){
    const input=original.getChannelData(channel), target=output.getChannelData(channel);
    target.set(input.subarray(0,attackFrames));
    let written=attackFrames, index=0;
    while(written<target.length){
      const start=Math.floor(grains[index%grains.length]*rate);
      const span=Math.min(Math.floor(rate*(.42+(index%4)*.045)),Math.floor(sustainEnd*rate)-start);
      const base=written-overlap;
      const count=Math.min(span,target.length-base);
      for(let i=0;i<count;i++){
        const position=base+i;
        if(i<overlap){
          const blend=.5-.5*Math.cos(Math.PI*i/overlap);
          target[position]=target[position]*(1-blend)+input[start+i]*blend;
        } else target[position]=input[start+i];
      }
      written=base+count;
      index++;
    }
  }
  return output;
}
async function playNatalIgnition(){
  const sequence=++natalIgnitionSequence;
  if(SND.muted) return;
  sndInit();
  if(!SND.ac || !SND.master) return;
  try{
    if(!natalIgnitionBuffer){
      const bytes=await natalIgnitionFile;
      if(!bytes) return;
      natalIgnitionBuffer=extendNatalIgnition(await SND.ac.decodeAudioData(bytes.slice(0)));
    }
    if(sequence!==natalIgnitionSequence || SND.muted || curW()!==natalFlamer) return;
    if(natalIgnitionSource) natalIgnitionSource.stop();
    const source=SND.ac.createBufferSource();
    source.buffer=natalIgnitionBuffer;
    const gain=SND.ac.createGain();
    gain.gain.value=1;
    source.connect(gain);
    gain.connect(SND.master);
    natalIgnitionGain=gain;
    source.onended=()=>{if(natalIgnitionSource===source) natalIgnitionSource=null;};
    natalIgnitionSource=source;
    source.start();
  }catch(error){console.warn("Ignição do lança-chamas",error);}
}
let natalJetLastShot=-Infinity, natalJetStart=-Infinity;
function noteNatalJetShot(){
  if(game.time-natalJetLastShot>105) {
    natalJetStart=game.time;
    playNatalIgnition();
  }
  natalJetLastShot=game.time;
  clearTimeout(natalSoundTimeout);
  natalSoundTimeout=setTimeout(stopNatalIgnition,150);
}
function natalJetState(){
  const elapsed=game.time-natalJetLastShot;
  if(curW()!==natalFlamer || elapsed<0 || elapsed>105 || game.over) return null;
  const muzzle=muzzlePoint(), angle=natalTorsoFireAngle();
  if(!muzzle) return null;
  const reach=natalFlamer.speed*natalFlamer.life/16.67;
  const length=Math.min(reach,24+(game.time-natalJetStart)*natalFlamer.speed/16.67);
  return {...muzzle,angle,dx:Math.cos(angle),dy:Math.sin(angle),length,opacity:Math.min(1,(105-elapsed)/60)};
}
function natalFlameHalfWidth(distance) {
  return 4+distance*.224;
}
function fillNatalFlame(length,widthFactor,time,phase,gradient) {
  const segments=24;
  ctx.beginPath();
  for(let side=1;side>=-1;side-=2) for(let point=0;point<=segments;point++){
    const u=(side>0 ? point : segments-point)/segments;
    const ripple=Math.sin(11*u-time*4+phase)+.44*Math.sin(27*u-time*6+side);
    const spread=natalFlameHalfWidth(length*u)*widthFactor*Math.min(1,(1-u)*10);
    const curl=spread*.19*Math.sin(13*u-time*3+phase);
    const y=curl+side*spread*(.78+.19*ripple);
    if(side===1 && point===0) ctx.moveTo(0,y);
    else ctx.lineTo(length*u,y);
  }
  ctx.closePath();
  ctx.fillStyle=gradient;
  ctx.fill();
}
function natalFlameTouches(b,z,fromX,fromY){
  if(z.hp<=0 || b.hit.includes(z)) return false;
  if(zProjectileHits(z,b.x,b.y,8,fromX,fromY)) return true;
  const progress=Math.max(0,Math.min(1,1-b.life/b.max));
  const reach=natalFlamer.speed*natalFlamer.life/16.67;
  const padding=Math.max(8,natalFlameHalfWidth(reach*progress));
  if(padding<=8 || !zProjectileHits(z,b.x,b.y,padding,fromX,fromY)) return false;
  const center=zCenter(z);
  const dx=b.x-fromX,dy=b.y-fromY,lengthSquared=dx*dx+dy*dy;
  const closest=lengthSquared>0 ? clamp(((center.x-fromX)*dx+(center.y-fromY)*dy)/lengthSquared,0,1) : 0;
  return muzzlePathClear(fromX+dx*closest,fromY+dy*closest,center.x,center.y);
}
let natalSnowGlow=null;
function natalSnowGlowSprite(){
  if(natalSnowGlow) return natalSnowGlow;
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=96;
  const g=canvas.getContext("2d");
  const halo=g.createRadialGradient(48,48,0,48,48,48);
  halo.addColorStop(0,"rgba(235,249,255,1)");
  halo.addColorStop(.42,"rgba(191,229,255,.39)");
  halo.addColorStop(1,"rgba(160,207,255,0)");
  g.fillStyle=halo;
  g.fillRect(0,0,96,96);
  return natalSnowGlow=canvas;
}
function drawNatalJet(){
  const jet=natalJetState();
  if(!jet) return;
  const length=jet.length,time=game.time/225;
  ctx.save();
  ctx.translate(jet.x,jet.y);
  ctx.rotate(jet.angle);
  ctx.globalCompositeOperation="lighter";
  ctx.scale(1,.72);
  const lightRadius=length*.25+24, glow=natalSnowGlowSprite();
  for (const [fraction,strength] of [[.11,.018],[.28,.062],[.49,.17],[.67,.11],[.85,.047],[1,.016]]) {
    const center=length*fraction;
    const radius=lightRadius*(.65+.35*Math.sin(fraction*Math.PI));
    ctx.globalAlpha=jet.opacity*strength;
    ctx.drawImage(glow,center-radius,-radius,radius*2,radius*2);
  }
  ctx.scale(1,1/.72);
  ctx.globalAlpha=jet.opacity;
  const edge=ctx.createLinearGradient(0,0,length,0);
  edge.addColorStop(0,"rgba(241,250,255,.81)");
  edge.addColorStop(.3,"rgba(220,242,255,.43)");
  edge.addColorStop(.75,"rgba(190,231,255,.24)");
  edge.addColorStop(1,"rgba(175,221,255,0)");
  fillNatalFlame(length,1,time,1.2,edge);
  const core=ctx.createLinearGradient(0,0,length,0);
  core.addColorStop(0,"rgba(255,255,255,.87)");
  core.addColorStop(.32,"rgba(250,254,255,.64)");
  core.addColorStop(.74,"rgba(230,248,255,.30)");
  core.addColorStop(1,"rgba(199,232,255,0)");
  fillNatalFlame(length,.53,time,0,core);
  const count=natalFlameFrames.length;
  for(let i=0;i<7&&count;i++){
    const u=i/7;
    const image=natalFlameFrames[(Math.floor(game.time/48)+i*2)%count];
    const size=32+u*43;
    const drift=natalFlameHalfWidth(length*u)*.52*Math.sin(time*3+i*1.7);
    ctx.globalAlpha=jet.opacity*(.48-u*.22);
    ctx.drawImage(image,0,75,image.width,240,length*u-3,drift-size*.46,size,size*.92);
  }
  ctx.restore();
}
const standardHurt = hurt;
hurt = function(z,damage,angle,quiet,fx,...rest) {
  const dealt=standardHurt(z,damage,angle,quiet,fx,...rest);
  if(fx?.id===natalFlamer.id && dealt>0 && z.hp>0 && z.burn>0) z.natalBurnUntil=game.time+3000;
  return dealt;
};
const standardZombieExtra = drawZombieExtra;
drawZombieExtra = function(z) {
  const result=standardZombieExtra(z);
  const remaining=z.natalBurnUntil-game.time;
  if(!(remaining>0) || !(z.burn>0) || z.hp<=0) return result;
  const center=zCenter(z), radius=Math.max(7,Math.min(17,z.r*.74));
  ctx.save();
  ctx.globalCompositeOperation="lighter";
  ctx.globalAlpha=Math.min(1,remaining/550);
  const light=ctx.createRadialGradient(center.x,center.y,0,center.x,center.y,radius*2.4);
  light.addColorStop(0,"rgba(255,154,56,.35)");
  light.addColorStop(1,"rgba(255,118,20,0)");
  ctx.fillStyle=light;
  circle(center.x,center.y,radius*2.4);
  for(let i=0;i<5;i++){
    const phase=game.time/110+i*1.8;
    const x=center.x+(i-2)*radius*.46,y=center.y+radius*.63;
    const w=radius*.31,h=radius*(1.1+.42*Math.sin(phase)+.25*Math.cos(phase*1.73));
    const arc=Math.sin(phase*.8)*w;
    const flame=ctx.createLinearGradient(x,y,x,y-h);
    flame.addColorStop(0,"rgba(255,249,179,.92)");
    flame.addColorStop(.48,"rgba(255,164,44,.64)");
    flame.addColorStop(1,"rgba(255,89,14,0)");
    ctx.fillStyle=flame;
    ctx.beginPath();
    ctx.moveTo(x-w,y);
    ctx.bezierCurveTo(x-w*1.35,y-h*.36,x+arc,y-h*.62,x+arc,y-h);
    ctx.bezierCurveTo(x+w*.35,y-h*.68,x+w*1.38,y-h*.22,x+w,y);
    ctx.closePath();ctx.fill();
    const ember=(game.time/610+i*.19)%1;
    ctx.fillStyle="rgba(255,208,104,"+(.72*(1-ember))+")";
    circle(x+Math.sin(phase)*w,y-ember*radius*2.4,1);
  }
  ctx.restore();
  return result;
};
