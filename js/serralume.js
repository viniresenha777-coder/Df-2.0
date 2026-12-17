const serralumeVoids = new Set(["21,0","7,2","8,2","1,4","20,5","23,10","19,14","20,14",
  "14,17","0,18","8,18","26,18","25,22","25,23","7,25","17,29"]);
const serralumeBases = new Map(OUTPOSTS.filter(base => base.serralume)
  .map(base => [String(base.cx - 30) + "," + base.cy, base]));

const serralumeTiers = [
  ["Cinza forte", "#656b6f"], ["Aço", "#385b70"], ["Azul petróleo", "#306f76"],
  ["Verde musgo", "#586a43"], ["Âmbar", "#9a682a"], ["Ferrugem", "#a4452c"],
  ["Vinho", "#783144"], ["Violeta", "#673e83"], ["Magenta", "#92356e"]
];
function serralumeTier(x, y) {
  if (x === 4 && y === 0) return 0;
  const distanceFromSouth = 29 - y;
  const spread = Math.hypot((x - 4) * .66, distanceFromSouth * 1.1);
  const wave = Math.sin(x * .32 + distanceFromSouth * .11) * 1.10
    + Math.cos(distanceFromSouth * .43 - x * .20) * .85;
  return Math.min(8, Math.max(0, Math.floor((spread + wave) / 4)));
}

const originalCellAt = cellAt;
const serralumeParts = new Map();
const firstColumn = 30;
const regionSize = 30;
const firstTier = REGIONS.length;
const gray = REGIONS[firstTier - 1];
for (const [index, [name, color]] of serralumeTiers.entries()) {
  REGIONS.push({...gray, name, color, diff: "Faixa " + (index + 1),
    serralume: true, serralumeBaseRegion: firstTier - 1,
    hp: gray.hp * 2.5 * (1 + 3.5 * index / (serralumeTiers.length - 1)),
    dmg: gray.dmg * 3.5 * (1 + 3.5 * index / (serralumeTiers.length - 1))});
  ECON.push(ECON[firstTier - 1]);
  BOSS_ARMOR_BY_REGION.push(BOSS_ARMOR_BY_REGION[firstTier - 1]);
  ZOMBIE_ARMOR_BY_REGION.push(ZOMBIE_ARMOR_BY_REGION[firstTier - 1]);
}
for (let y = 0; y < regionSize; y++) {
  for (let x = 0; x < regionSize; x++) {
    if (serralumeVoids.has(x + "," + y)) continue;
    const source = originalCellAt(26 + ((x - 4 + regionSize) % 2), 14 + (y % 2));
    const cx = firstColumn + x;
    const code = cellCode(cx, y);
    const initialArea = x >= 4 && x <= 5 && y <= 1;
    const seed = initialArea ? source.seed : (source.seed ^ Math.imul(cx + 1, 73856093) ^ Math.imul(y + 1, 19349663)) >>> 0;
    const tier = firstTier + serralumeTier(x, y);
    const part = {...source, cx, cy: y, code, seed, tier, zone: tier * REGION_ROWS,
      layoutZone: source.zone, regionId: "serralume", expandedBlocks: true, name: "Serralume", w: null,
      boss: null, op: serralumeBases.get(x + "," + y)?.id ?? null, layout: null, landmark: code === "BC20" ? "prisao" : source.landmark, visited: false, _savedLoot: null, _savedIn: null};
    serralumeParts.set(cx + "," + y, part);
  }
}
function serralumeBossPopulation(cell, ordinary) {
  if (!cell.serralumeBossArena) return ordinary;
  return Math.round(ordinary * 1.5);
}
function serralumeVindicatorChance(hunter) {
  return .0009 * (1 + Math.min(100, Math.max(0, Number(hunter) || 0)) / 100);
}
function spawnSerralumeSectorBoss(cell, bossId, manual = true) {
  const id = bossId;
  if (!id || !REGIONS[cell.tier].serralume || game.inside || game.hub || cell.op != null) return null;
  const active = zombies.find(z => z.bossId === id && z.hp > 0 && !z.dead);
  if (active && !manual) return active;
  if (!manual && (!cell.serralumeBossArena || cell.serralumeBossDefeated?.has(id))) return null;
  let point = null;
  if (manual) {
    for (const distance of [115, 90, 65]) {
      for (const offset of [0, -.22, .22, -.44, .44]) {
        const angle = player.angle + offset;
        const x = player.x + Math.cos(angle) * distance;
        const y = player.y + Math.sin(angle) * distance;
        if (!walkable(x, y, BOSSES[id].r) || !losClear(player.x, player.y, x, y)) continue;
        point = {x,y};
        break;
      }
      if (point) break;
    }
  } else {
    for (let attempt = 0; attempt < 10 && !point; attempt++) {
      const candidate = randomInArea(540);
      if (candidate && !zombies.some(z => z.boss && z.hp > 0 && Math.hypot(z.x - candidate.x, z.y - candidate.y) < 110)) {
        point = candidate;
      }
    }
  }
  if (!point) return null;
  const z = active || spawnBoss(point.x, point.y, cell.zone, id);
  if (z) {
    if (!manual && cell.serralumeBossHealth?.has(id)) z.hp = cell.serralumeBossHealth.get(id);
    if (manual) Object.assign(z, {x:point.x, y:point.y, previewHarmless:true, abilT:0, atkT:0, angle:Math.atan2(player.y-point.y,player.x-point.x)});
    alertZombie(z);
  }
  return z;
}
const serralumeArenaBossIds = Object.keys(BOSSES).filter(id => BOSSES[id].model);
function spawnSerralumeArenaBosses(cell) {
  if (!cell.serralumeBossArena || fmWorld.isFollower()) return;
  for (const id of cell.serralumeBossIds) spawnSerralumeSectorBoss(cell, id, false);
}
const serralumeBossSprites = new Map();
const serralumeArtLoads = new Map();
function loadSerralumeBossSprites(model) {
  if (serralumeArtLoads.has(model)) return;
  const asset = "/serralume-art/chefes-v1/" + model + ".json";
  serralumeArtLoads.set(model, fetch(asset).then(response => {
    if (!response.ok) throw new Error("Sprites indisponíveis: " + model);
    return response.json();
  }).then(frames => {
    for (const [pose, encoded] of Object.entries(frames)) {
      const image = new Image();
      image.src = "data:image/webp;base64," + encoded;
      serralumeBossSprites.set(pose === "sprite" ? model : model + "-" + pose, image);
    }
  }).catch(error => console.warn("Arte de Serralume:", error)));
}
function drawSerralumeBossSprite(context, name, x, y, angle, state, time) {
  const dx = Math.cos(angle || 0), dy = Math.sin(angle || 0);
  const side = Math.abs(dx) >= Math.abs(dy);
  // O modelo do Slasher encara o eixo oposto aos outros modelos.
  const slasher = name === "slasher";
  const northPose = slasher ? "south" : "north";
  const southPose = slasher ? "north" : "south";
  const direction = side ? "east" : dy < 0 ? northPose : southPose;
  const directionKey = direction === "south" ? "" : direction + "-";
  let pose = "idle";
  if (state === "move") {
    pose = "walk-" + (Math.floor(time * 4 / (2 * Math.PI)) % 4);
  } else if (state === "attack") {
    pose = "attack-" + (time < .34 ? 0 : time < .70 ? 1 : 2);
  } else if (state === "death") {
    pose = "death-" + (time < .42 ? 0 : time < .95 ? 1 : 2);
  }
  const candidates = [
    name + "-" + directionKey + pose,
    name + "-" + directionKey + "idle",
    name + "-" + pose,
    name
  ];
  const image = candidates.map(key => serralumeBossSprites.get(key)).find(sprite => sprite?.naturalWidth);
  if (!image?.naturalWidth) return false;
  context.save();
  context.translate(x, y);
  if (side && (slasher ? dx > 0 : dx < 0)) context.scale(-1, 1);
  const fallen = state === "death";
  if (fallen && !serralumeBossSprites.get(name + "-" + pose)?.naturalWidth) {
    const progress = Math.max(0, Math.min(time, 1));
    context.rotate(progress * 1.25);
    context.scale(1, 1 - progress * .35);
  }
  const size = name === "slasher" ? 176 : name === "aranha" ? 488 : 244;
  context.drawImage(image, -size / 2, -size * (fallen ? .5 : .59), size, size);
  context.restore();
  return true;
}
function drawSerralumeModel(target, dead) {
  const model = BOSSES[target.bossId].model;
  loadSerralumeBossSprites(model);
  const moving = !dead && game.time - (target.bossMovedAt ?? -Infinity) < 140;
  const state = dead ? "death" : target.abilT > 0 ? "attack" : moving ? "move" : "idle";
  const angle = dead ? target.ang : state === "move" ? target.bossTravelAngle : target.angle;
  const phase = dead ? (game.time - target.deathTime) / 1000 :
    state === "attack" ? 1 - target.abilT / REAPER_SWING_MS : target.bossTravelPhase || 0;
  return drawSerralumeBossSprite(ctx, model,
    target.x + (dead ? target.w/2 : 0), target.y + (dead ? target.h/2 : 0), angle, state, phase);
}
let activeSerralumeMissionSector = null;
const serralumeLandmarkIcons = {prisao: "P", hospital: "H", bunker: "B"};
for (let tier = firstTier; tier < firstTier + serralumeTiers.length; tier++) {
  const sites = [...serralumeParts.values()].filter(cell => cell.tier === tier && !cell.landmark &&
    !serralumeBases.has((cell.cx - firstColumn) + "," + cell.cy) &&
    !(cell.cx >= 34 && cell.cx <= 35 && cell.cy <= 1) && cell.code !== "AK4");
  const types = ["prisao", "hospital", "bunker", "prisao", "hospital", "bunker"];
  types.forEach((type, index) => {
    const site = sites[Math.floor((index + 0.5) * sites.length / types.length)];
    if (site && !site.landmark) site.landmark = type;
  });
}
const serralumeBossArenas = new Map();
const formerBossSectors = new Set(serralumeArenaBossIds.map(id => BOSSES[id].sector));
for (let tier = firstTier; tier < firstTier + serralumeTiers.length; tier++) {
  const available = [...serralumeParts.values()].filter(cell => cell.tier === tier && !cell.landmark &&
    !serralumeBases.has((cell.cx - firstColumn) + "," + cell.cy) &&
    !(cell.cx >= 34 && cell.cx <= 35 && cell.cy <= 1) && cell.code !== "AK4");
  const arena = available.find(cell => formerBossSectors.has(cell.code)) || available[Math.floor(available.length / 2)];
  if (!arena) throw new Error("Faixa sem setor para os chefes: " + tier);
  arena.serralumeBossArena = true;
  arena.serralumeBossIds = serralumeArenaBossIds;
  serralumeBossArenas.set(tier, arena);
  const index = tier - firstTier;
  const soloCount = index < 4 ? 4 : 3;
  const sites = [arena];
  for (let slot = 0; slot < soloCount; slot++) {
    const spacing = cell => Math.min(...sites.map(site => Math.hypot(site.cx - cell.cx, site.cy - cell.cy)));
    const street = available.filter(cell => !cell.serralumeBossArena).sort((a, b) => spacing(b) - spacing(a))[0];
    if (!street) throw new Error("Faixa sem setor para chefe solitário: " + tier);
    street.serralumeBossArena = true;
    street.serralumeBossIds = [serralumeArenaBossIds[(index + slot) % serralumeArenaBossIds.length]];
    sites.push(street);
  }
}
cellAt = function (x, y) {
  return x >= firstColumn ? serralumeParts.get(x + "," + y) ?? null : originalCellAt(x, y);
};
const originalNearbyAreaExit = nearbyAreaExit;
nearbyAreaExit = function () {
  const exit = originalNearbyAreaExit();
  return world.cell.cx >= firstColumn && exit?.cell.cx < firstColumn ? null : exit;
};

function canTeleportInSerralume() {
  return canUseAdmin() && save.name?.trim().toLowerCase() === "marcos adm";
}
function requestSerralumeTeleport(cell) {
  if (!canTeleportInSerralume() || !isSerralumeArea(cell) || cell === world.cell) return;
  game.mapAsk = {kind:"cell",cx:cell.cx,cy:cell.cy};
}
const originalDrawMap = drawMap;
const originalMapKey = mapKey;
drawMap = function () {
  if (world.cell.cx < firstColumn) return originalDrawMap();
  const event = weekendHordeSchedule(), now = performance.now();
  const here = world.cell;
  if (!isSerralumeArea(cellAt(game.mapSel?.cx, game.mapSel?.cy))) game.mapSel = {cx: here.cx, cy: here.cy};
  const online = fmSocial.online();
  const localOnline = online.filter(p => isSerralumeArea(cellAt(p.cx, p.cy)));
  const sectors = [...serralumeParts.values()];
  const bosses = sectors.filter(cell => cell.serralumeBossArena).length;
  menuFrame("Mapa de Serralume", "");
  txt(`${sectors.length} setores · ${localOnline.length + 1} jogador(es) online · ☠ = área de chefe (${bosses})`, 34, 67, 13, "#c9c4ad");
  const clock = bossNow();
  const countdown = seconds => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  txt("Próximo ciclo dos chefes em " + countdown(Math.ceil((BOSS_CYCLE_MS - clock % BOSS_CYCLE_MS) / 1000)), W - 34, 46, 14, "#ffd96a", "right", true);
  if (event) {
    const pending = clock < event.spawnAt;
    const left = Math.max(0, Math.ceil(((pending ? event.spawnAt : event.ends) - clock) / 1000));
    txt((pending ? "Hordas chegam em " : "Hordas mudam de setor em ") + countdown(left), W - 34, 68, 14, "#ff615b", "right", true);
  }
  const step = Math.floor(Math.min(490 / regionSize, (H - 202) / regionSize));
  const left = 24, top = 82;
  for (let i = 0; i < regionSize; i++) {
    txt(cellCode(firstColumn + i, 0).slice(0,-1), left + (i + 1.5) * step, top + step - 4, 9, "#e3d9b9", "center", true);
    txt(String(i + 1), left + step / 2, top + (i + 1.75) * step, 9, "#e3d9b9", "center", true);
  }
  for (let y = 0; y < regionSize; y++) for (let x = 0; x < regionSize; x++) {
    const cell = cellAt(firstColumn + x, y);
    const px = left + (x + 1) * step, py = top + (y + 1) * step;
    ctx.fillStyle = cell ? REGIONS[cell.tier].color : "#080908";
    ctx.fillRect(px + 1, py + 1, step - 2, step - 2);
    if (!cell) continue;
    if(event?.sectors.has(cell))drawDailyHordeMapCell(px,py,step,now);
    if (cell === world.cell || (game.mapSel?.cx === cell.cx && game.mapSel?.cy === y)) {
      ctx.strokeStyle = cell === world.cell ? "#ffe18b" : "#fff4d2";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 1, py + 1, step - 2, step - 2);
    }
    const icon = cell.code === "AI1" ? "E" : serralumeBases.has(x + "," + y) ? "⌂" : (serralumeLandmarkIcons[cell.landmark] || "");
    if (icon) txt(icon, px + step / 2, py + step - 3, 10, "#fff3c9", "center", true);
    if (cell.serralumeBossArena) drawMapBossIcon(px + step / 2, py + step / 2, Math.max(.52, step / 30), px);
    if (cell.code === activeSerralumeMissionSector) {
      ctx.strokeStyle = "#ffe477";
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 1, py + 1, step - 2, step - 2);
    }
    regClick(px, py, step, step, () => {
      game.mapSel = {cx: cell.cx, cy: y};
      requestSerralumeTeleport(cell);
    });
  }
  const groups = new Map();
  for (const player of localOnline) {
    const key = player.cx + "," + player.cy;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(player);
  }
  for (const group of groups.values()) {
    const {cx, cy} = group[0];
    const x = left + (cx - firstColumn + 1.5) * step, y = top + (cy + 1.5) * step;
    ctx.fillStyle = group.some(p => fmSocial.isFriend(p.uid)) ? "#8fe0a8" : "#73ceff";
    circle(x, y, 5);
    txt(String(group.length), x, y + 3, 8, "#101613", "center", true);
  }
  const legendY = top + (regionSize + 1) * step + 14;
  serralumeTiers.forEach(([name, color], i) => {
    const x = left + (i % 3) * 160, y = legendY + Math.floor(i / 3) * 16;
    ctx.fillStyle = color;
    ctx.fillRect(x, y - 9, 11, 11);
    txt(name, x + 16, y, 11, "#e3d9b9", "left", true, 142);
  });
  txt("⌂ Base · ☠ Chefe · P Prisão · H Hospital · B Bunker", left, legendY + 52, 11, "#e3d9b9");
  drawMapSectorDetails(cellAt(game.mapSel.cx, game.mapSel.cy), here, event, 540);
  hint(canTeleportInSerralume() ? "Clique numa área para teletransportar · N ou Esc fecha" : "N ou Esc fecha");
  drawMapAsk();
};
mapKey = function (key) {
  if (world.cell.cx < firstColumn) return originalMapKey(key);
  if (key === "enter") {
    requestSerralumeTeleport(cellAt(game.mapSel?.cx, game.mapSel?.cy));
    return;
  }
  const offsets = {arrowup:[0,-1], w:[0,-1], arrowdown:[0,1], s:[0,1],
    arrowleft:[-1,0], a:[-1,0], arrowright:[1,0], d:[1,0]};
  if (!offsets[key]) return;
  const [x,y] = offsets[key];
  const from = game.mapSel ?? world.cell;
  const cell = cellAt(from.cx + x, from.cy + y);
  if (cell?.cx >= firstColumn) game.mapSel = {cx:cell.cx, cy:cell.cy};
};

function installQuarantineEntrance(area) {
  const pairs = [];
  const originalBuildings = area.buildings.filter(building => building.x < oldEastEdge[0]);
  for (const armory of originalBuildings) for (const bunker of originalBuildings) {
    if (armory === bunker || armory.facing !== bunker.facing || armory.landmark || bunker.landmark) continue;
    const verticalGap = Math.abs(doorFront(armory).y - doorFront(bunker).y);
    const distance = Math.abs(doorFront(armory).x - doorFront(bunker).x);
    if (verticalGap > 90 || distance < 90 || distance > 320) continue;
    pairs.push({armory, bunker, score: distance + verticalGap + (armory.type === "armaria" ? 0 : 300)});
  }
  pairs.sort((a,b) => a.score - b.score);
  const pair = pairs[0];
  if (!pair) throw new Error("Lote do bunker não encontrado");
  const {armory, bunker} = pair;
  Object.assign(armory, {type:"armaria", def:BTYPES.armaria, name:"Posto de Armas", roof:BTYPES.armaria.roof, enter:true});
  armory.door.name = armory.name;
  if (!area.loot.query(armory.door.x, armory.door.y, armory.door.x+armory.door.w, armory.door.y+armory.door.h).includes(armory.door))
    area.loot.add(armory.door);
  area.loot.remove(bunker.door);
  Object.assign(bunker, {type:"bunker", def:BTYPES.bunker, name:"Abrigo de Quarentena",
    roof:BTYPES.bunker.roof, color:BTYPES.bunker.colors[0], enter:false, quarantine:true});
  Object.assign(bunker.door, {kind:"quarantine", name:"Terminal de Quarentena"});
  area.loot.add(bunker.door);

  const left = bunker.x - 10, right = bunker.x + bunker.w + 10;
  const top = bunker.y - 12, bottom = bunker.y + bunker.h + 12;
  const thickness = 5;
  const entrance = bunker.door.x + bunker.door.w / 2;
  const gap = 44;
  const front = bunker.facing === "up" ? top : bottom;
  const back = bunker.facing === "up" ? bottom : top;
  fence(area, left, top, thickness, bottom - top + thickness);
  fence(area, right - thickness, top, thickness, bottom - top + thickness);
  fence(area, left, back, right - left, thickness);
  fence(area, left, front, entrance - gap - left, thickness);
  fence(area, entrance + gap, front, right - entrance - gap, thickness);

  // Mantém os postes iluminando o bunker sem cruzar a passagem da calçada.
  const approach = doorFront(bunker);
  const entranceLamps = area.lamps.filter(lamp =>
    lamp.x >= left && lamp.x <= right && Math.abs(lamp.y - approach.y) <= 34);
  entranceLamps.sort((a, b) => a.x - b.x);
  for (const [index, lamp] of entranceLamps.entries()) {
    lamp.x = lamp.x < entrance ? left + 12 : right - 12;
    lamp.y = bunker.y + bunker.h * (index + 1) / (entranceLamps.length + 1);
  }
  return bunker;
}
const quarantineArt = new Image();
quarantineArt.src = "img/estruturas/bunker.webp";
const standardDoorDraw = drawDoor;
drawDoor = function (building) {
  if (!building.quarantine) return standardDoorDraw(building);
};
const prisonFenceArt = new Image();
prisonFenceArt.src = "/serralume-art/grade-prisao.png";
const standardLandmark = genLandmark;
genLandmark = function (area, block, inner, type, random) {
  const start = area.fences.length;
  standardLandmark(area, block, inner, type, random);
  if (area.cell.code === "BC20" && type === "prisao") {
    for (const fence of area.fences.slice(start)) fence.prisonGrid = true;
  }
};
const standardFenceDraw = drawFence;
drawFence = function (fence) {
  if (!fence.prisonGrid || !prisonFenceArt.naturalWidth) return standardFenceDraw(fence);
  const horizontal = fence.w > fence.h;
  const length = horizontal ? fence.w : fence.h;
  const panels = Math.ceil(length / 48);
  const width = length / panels;
  ctx.save();
  ctx.translate(fence.x, fence.y);
  if (!horizontal) {
    ctx.translate(fence.w, 0);
    ctx.transform(0, 1, -.32, 0, 0, 0);
  }
  for (let i = 0; i < panels; i++) {
    ctx.drawImage(prisonFenceArt, 69, 16, 246, 352, i * width, -42, width, 46);
  }
  ctx.restore();
};
const standardBuildingTall = drawBuildingTall;
drawBuildingTall = function (building, eyePosition) {
  if (world.cell.code === "BC20" && building.type === "prisao") {
    return standardBuildingTall({...building, roof: "pitched"}, eyePosition);
  }
  if (!building.quarantine || !quarantineArt.naturalWidth) return standardBuildingTall(building, eyePosition);
  // O bunker ocupa a metade esquerda da folha de texturas.
  const cropWidth = 600, cropHeight = 626;
  const width = building.w * 1.10, height = building.h * 1.18;
  const up = building.facing === "up";
  const entranceX = building.door.x + building.door.w / 2;
  const frontageY = up ? building.y : building.y + building.h;
  ctx.save();
  ctx.translate(entranceX, frontageY);
  if (up) ctx.scale(1, -1);
  ctx.drawImage(quarantineArt, 0, 0, cropWidth, cropHeight, -width / 2, -height, width, height);
  ctx.restore();
};
const normalSpotPrompt = spotPrompt;
spotPrompt = function (spot) {
  return spot.kind === "quarantine" ? "E · Terminal de Quarentena" : normalSpotPrompt(spot);
};
const normalInteract = interact;
interact = function () {
  if (world.cell.code === "AI1" && !game.inside && nearSpot()?.kind === "quarantine") {
    toast("Terminal de Quarentena · ponto de missão de Serralume");
    return;
  }
  return normalInteract();
};

// Entrada de Serralume pelo portão, usada na validação de publicação.
const serralumeUsesCheckpoint = true;
const serralumeEntry = serralumeParts.get("34,0");
const serralumeBaseWidth = WORLD_W;
const serralumeBaseStreets = V_STREETS.slice();
const oldEastEdge = serralumeBaseStreets.at(-1);
const serralumeGoto = gotoCell;
gotoCell = function (cell, position) {
  const expansion = cell?.regionId === "serralume";
  WORLD_W = serralumeBaseWidth + (expansion ? BLOCK_W + ST_W : 0);
  V_STREETS.splice(0,V_STREETS.length,...serralumeBaseStreets);
  if (expansion) {
    V_STREETS.pop();
    V_STREETS.push([oldEastEdge[0],oldEastEdge[0]+ST_W],[WORLD_W-AREA_EDGE,WORLD_W]);
  }
  if (cell === serralumeEntry) {
    return serralumeGoto(cell, area => {
      if (!area.buildings.some(b => b.quarantine)) installQuarantineEntrance(area);
      return typeof position === "function" ? position(area) : position;
    });
  }
  return serralumeGoto(cell, position);
};
const serralumeExitNear = nearbyAreaExit;
nearbyAreaExit = function () {
  const exit = serralumeExitNear();
  if (exit && (world.cell.regionId === "serralume") !== (exit.cell.regionId === "serralume")) return null;
  return exit;
};
const beforeGateDraw = drawSerralumeGate;
function serralumeReturnPoint() {
  if (game.inside || world.cell !== serralumeEntry) return null;
  const quarantine = world.buildings.find(b => b.quarantine);
  if (!quarantine) return null;
  const door = doorFront(quarantine);
  for (const offset of [240, 224, 256, 208]) {
    if (walkable(door.x, door.y + offset, 24)) return {x:door.x, y:door.y + offset};
  }
  return {x:door.x, y:door.y + 94};
}
function nearSerralumeReturn() {
  const point = serralumeReturnPoint();
  return !!point && Math.hypot(player.x - point.x, player.y - point.y) <= 66;
}
drawSerralumeGate = function () {
  beforeGateDraw();
  const point = serralumeReturnPoint();
  if (!point) return;
  const visible = inView(point.x - 184, point.y - 80, 368, 105);
  const x = clamp(point.x, cam.x + 126, cam.x + W - 126);
  const y = clamp(point.y - 28, cam.y + 106, cam.y + H - 55);
  if (visible) drawSerralumeMetalGate(point.x, point.y - 39, "PORTÃO DE SAÍDA", nearSerralumeReturn() ? "E · Voltar pelo portão" : "");
  if (visible && point.x >= cam.x + 115 && point.x <= cam.x + W - 115 &&
      point.y >= cam.y + 80 && point.y <= cam.y + H - 50) return;
  const angle = Math.atan2(point.y - player.y, point.x - player.x);
  const arrows = ["→","↘","↓","↙","←","↖","↑","↗"];
  const arrow = arrows[(Math.round(angle * 4 / Math.PI) + 8) % 8];
  const distance = Math.round(Math.hypot(player.x - point.x, player.y - point.y) / 20);
  const label = nearSerralumeReturn() ? "E · Voltar pelo portão" : visible ? "Saída para o mapa original" : arrow + " Saída · " + distance + " m";
  ctx.save();
  ctx.fillStyle = "rgba(25,20,12,.93)";
  ctx.strokeStyle = "#daa658";
  ctx.lineWidth = 1;
  rr(x - 111, y - 18, 222, 25, 5);
  ctx.fill();
  ctx.stroke();
  txt(label, x, y, 13, "#ffdf99", "center", true);
  ctx.restore();
};

const beforeGateInteract = interact;
interact = function () {
  if (nearbySerralumeGate()) {
    if (!save.serralumeUnlocked && !save.serralumeAccessCard) {
      toast("Cartão de Acesso a Serralume necessário.");
      return;
    }
    return startLocationLoad(() => {
      gotoCell(serralumeEntry, area => {
        const bunker = area.buildings.find(b => b.quarantine) || installQuarantineEntrance(area);
        return doorFront(bunker);
      });
      if (!save.serralumeUnlocked) {
        save.serralumeUnlocked = true;
        save.serralumeAccessCard = false;
        toast("Acesso permanente a Serralume liberado.");
      }
    }, "entrada em Serralume");
  }
  if (nearSerralumeReturn()) {
    const gate = originalCellAt(29, 0);
    return startLocationLoad(() => gotoCell(gate, {x:SERRALUME_GATE_X,y:SERRALUME_GATE_Y+28}), "retorno de Serralume");
  }
  return beforeGateInteract();
};

const shotBarrels = new WeakMap();
const normalAttack = attack;
attack = function (mt30Focused) {
  const first = bullets.length;
  const barrel = muzzlePoint(2);
  const result = normalAttack(mt30Focused);
  if (barrel) {
    for (let i = first; i < bullets.length; i++) shotBarrels.set(bullets[i], curW().dualVolley ? bullets[i].barrel : barrel);
  }
  return result;
};

function renderedBarrelAngle(weapon, pose) {
  if (weapon.id === "escopeta_mt30") return mt30BarrelTilt(player.gunAngle ?? player.angle);
  if (weapon.dual) return dualBarrelAngle(weapon, pose);
  if (WEAPON_3D[weapon.id]?.poseLayer)
    return twistBaseAngle(pose, player.sRow | 0, spriteFrame());
  return player.gunAngle ?? player.angle;
}

function drawSerralumeTracer(bullet) {
  let x = bullet.px - bullet.vx * .6, y = bullet.py - bullet.vy * .6;
  const barrel = shotBarrels.get(bullet);
  if (barrel) {
    const speedSquared = bullet.vx ** 2 + bullet.vy ** 2;
    const tip = ((bullet.x - barrel.x) * bullet.vx + (bullet.y - barrel.y) * bullet.vy);
    if (tip <= 0 || speedSquared === 0) return;
    const trail = ((x - barrel.x) * bullet.vx + (y - barrel.y) * bullet.vy);
    if (trail < 0) {
      x -= bullet.vx * trail / speedSquared;
      y -= bullet.vy * trail / speedSquared;
    }
  }
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(bullet.x, bullet.y);
  ctx.stroke();
}

function serralumeBlockedMuzzle(barrel) {
  const chest = chestPoint();
  const steps = Math.max(1, Math.ceil(Math.hypot(barrel.x - chest.x, barrel.y - chest.y)));
  for (let i = 1; i <= steps; i++) {
    const x = chest.x + (barrel.x - chest.x) * i / steps;
    const y = chest.y + (barrel.y - chest.y) * i / steps;
    if (hitObstacle(x, y)) {
      sparks(x, y);
      return;
    }
  }
}

function serralumeWallShotOrigin(chest, muzzle, angle) {
  if (muzzlePathClear(chest.x, chest.y, muzzle.x, muzzle.y)) return muzzle;
  const feet = {x: player.x, y: player.y};
  if (muzzlePathClear(feet.x, feet.y, muzzle.x, muzzle.y)) return muzzle;

  // Um ajuste lateral curto mantém o projétil do lado do jogador quando o cano
  // apenas raspa um obstáculo. A direção do disparo e a colisão continuam iguais.
  const dx = Math.cos(angle), dy = Math.sin(angle);
  for (let distance = 2; distance <= 12; distance += 2) {
    for (const sign of [-1, 1]) {
      const x = muzzle.x - dy * distance * sign;
      const y = muzzle.y + dx * distance * sign;
      if (muzzlePathClear(feet.x, feet.y, x, y) &&
          muzzlePathClear(x, y, x + dx * 10, y + dy * 10)) return {x,y};
    }
  }
  return {...muzzle, blocked:true};
}

const brickSurfaces = ["tijolo-ocre", "tijolo-vermelho"].map(name => {
  const image = new Image();
  image.src = "/serralume-art/" + name + ".webp";
  return {image, patterns: new Map()};
});
let slatePattern;
function materialRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function serralumeBrickFill(building, tone) {
  const color = shade(building.color, tone);
  if (world.cell.cx < 30 || (building.type !== "casa" &&
      !(building.type === "prisao" && world.cell.code === "BC20"))) return color;
  const surface = brickSurfaces[bHash(building, 81) < .5 ? 0 : 1];
  if (!surface.image.naturalWidth) return color;
  if (!surface.patterns.has(color)) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 256;
    const paint = tile.getContext("2d");
    paint.fillStyle = color;
    paint.fillRect(0, 0, tile.width, tile.height);
    paint.globalAlpha = .38;
    paint.drawImage(surface.image, 0, 0, tile.width, tile.height);
    paint.globalAlpha = 1;
    const grain = materialRandom(3059);
    for (let i = 0; i < 3600; i++) {
      paint.fillStyle = i % 2 ? "rgba(30,27,23,.12)" : "rgba(230,220,202,.13)";
      paint.fillRect(grain() * tile.width, grain() * tile.height, 1, 1);
    }
    surface.patterns.set(color, ctx.createPattern(tile, "repeat"));
  }
  return surface.patterns.get(color) || color;
}

function serralumeSlatePattern() {
  if (slatePattern) return slatePattern;
  const texture = document.createElement("canvas");
  texture.width = 144;
  texture.height = 112;
  const paint = texture.getContext("2d");
  const random = materialRandom(90177);
  paint.fillStyle = "#282b33";
  paint.fillRect(0,0,144,112);
  for (let row = 0; row < 16; row++) for (let column = -1; column < 12; column++) {
    const x = column * 12 + (row % 2) * 6, y = row * 7;
    const light = Math.round(37 + random()*51);
    paint.fillStyle = "rgb(" + light + "," + (light+5) + "," + (light+13) + ")";
    paint.fillRect(x+.5,y,10.8,6.2);
    paint.fillStyle = "rgba(208,216,222,.38)";
    paint.fillRect(x+.5,y+5.3,10.8,.8);
    paint.fillStyle = "rgba(23,20,21,.16)";
    paint.fillRect(x+2+random()*4,y+1,2+random()*4,1+random()*3);
  }
  slatePattern = ctx.createPattern(texture,"repeat");
  return slatePattern;
}

const serralumeWindowArt = ["janela-grade","janela-persiana"].map(name => {
  const image = new Image();
  image.src = "/serralume-art/" + name + ".png?v=fachada-2";
  return image;
});
function drawSerralumeWindow(building, floor, index, bottomLeft, bottomRight, topRight, topLeft) {
  const choice = Math.floor(bHash(building, 711 + floor * 13 + index) * serralumeWindowArt.length);
  const image = serralumeWindowArt[choice];
  if (!image.naturalWidth) return false;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(bottomLeft.x, bottomLeft.y);
  for (const point of [bottomRight, topRight, topLeft]) ctx.lineTo(point.x,point.y);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = "#28292a";
  ctx.fill();
  ctx.transform(topRight.x - topLeft.x, topRight.y - topLeft.y,
    bottomLeft.x - topLeft.x, bottomLeft.y - topLeft.y, topLeft.x, topLeft.y);
  const crop = choice === 0 ? [9,71,365,242] : [91,9,202,204];
  ctx.drawImage(image,...crop,0,0,1.04,1.04);
  ctx.restore();
  return true;
}

const sceneryArt = Object.fromEntries(
  ["arvore", "grama", "poste"].map(name => {
    const image = new Image();
    image.src = "/serralume-art/" + name + "-serralume.png";
    return [name, image];
  })
);
function isSerralumeScenery() {
  return world.cell.cx >= firstColumn;
}

let grassPattern;
function serralumeGroundPattern(ground) {
  const grass = sceneryArt.grama;
  if (!isSerralumeScenery() || (ground !== "grass" && ground !== "park") || !grass.naturalWidth)
    return PAT[ground];
  if (!grassPattern) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 192;
    const paint = tile.getContext("2d");
    paint.fillStyle = "#52663c";
    paint.fillRect(0, 0, 192, 192);
    // Keep the lawn continuous. The tufts add fine detail to its opaque base.
    paint.globalAlpha = .18;
    const random = materialRandom(4425);
    for (let i = 0; i < 760; i++) {
      const x = random() * 192, y = random() * 192, size = 7 + random() * 7;
      paint.drawImage(grass, x, y, size, size);
      if (x + size > 192) paint.drawImage(grass, x - 192, y, size, size);
      if (y + size > 192) paint.drawImage(grass, x, y - 192, size, size);
      if (x + size > 192 && y + size > 192) paint.drawImage(grass, x - 192, y - 192, size, size);
    }
    grassPattern = ctx.createPattern(tile, "repeat");
  }
  return grassPattern || PAT[ground];
}

const standardCanopies = drawCanopiesP;
drawCanopiesP = function () {
  const tree = sceneryArt.arvore;
  if (!isSerralumeScenery() || !tree.naturalWidth) return standardCanopies();
  const cameraEye = eye();
  for (const t of world.trees) {
    if (!inView(t.x - t.r * 2.5, t.y - t.r * 4, t.r * 5, t.r * 5)) continue;
    const elevation = 48 + t.r * 1.2;
    const crown = proj(t.x, t.y, elevation, cameraEye);
    const radius = t.r * projK(elevation);
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.28)";
    circle(t.x + 8, t.y + 4, t.r * .95);
    ctx.lineCap = "round";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#3a2a1a";
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(crown.x, crown.y);
    ctx.stroke();
    ctx.globalAlpha = Math.hypot(player.x - crown.x, player.y - crown.y) < radius * 1.05 ? .38 : .96;
    // The model render contains two trees. Use a single crown per map tree.
    ctx.drawImage(tree, 0, 0, 165, 150, crown.x - radius, crown.y - radius, radius * 2, radius * 2);
    ctx.restore();
  }
};

const standardStreetLamp = drawLampTall;
drawLampTall = function (lamp, cameraEye) {
  const image = sceneryArt.poste;
  if (!isSerralumeScenery() || !image.naturalWidth) return standardStreetLamp(lamp, cameraEye);
  const height = lamp.big ? 53 : 40;
  const width = height * image.naturalWidth / image.naturalHeight;
  const lightY = lamp.y - height + 3;
  ctx.save();
  ctx.translate(lamp.x, lamp.y);
  ctx.scale(-1, 1);
  ctx.drawImage(image, -width * .13, -height, width, height);
  ctx.restore();
  const lightX = lamp.x - width * .73;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const radius = lamp.big ? 19 : 14;
  const glow = ctx.createRadialGradient(lightX, lightY, 0, lightX, lightY, radius);
  glow.addColorStop(0, "rgba(222,241,255,.55)");
  glow.addColorStop(1, "rgba(184,219,255,0)");
  ctx.fillStyle = glow;
  circle(lightX, lightY, radius);
  ctx.restore();
};

restoreRun();

// Campanha de Serralume.
const serralumeCampaign = (() => {
  const chapters = [
    {name:"O último aviso", at:[34,0], tasks:[
      ["Sinal de Quarentena","inspect","Ligue o terminal e leia o alerta de evacuação."],
      ["Rua interditada","kill","Elimine os primeiros infectados perto do abrigo.",4],
      ["Última entrega","search","Revire três locais para localizar os suprimentos da equipe de evacuação.",3],
      ["Registro de saída","inspect","Recupere a lista de sobreviventes que deixaram o abrigo."],
      ["Rota da Vigília","inspect","Registre no terminal o destino do comboio."]]},
    {name:"O comboio desaparecido", at:[36,3], tasks:[
      ["Posto da Vigília","inspect","Procure a ordem de marcha do comboio no posto."],
      ["Estrada bloqueada","kill","Limpe a rua onde os veículos foram abandonados.",6],
      ["Carga desaparecida","search","Vasculhe quatro locais em busca da carga médica.",4],
      ["Canal de emergência","inspect","Anote a frequência deixada pela escolta."],
      ["O último chamado","inspect","Transmita a frequência e descubra a origem do pedido de socorro."]]},
    {name:"Vozes no rádio", at:[53,6], tasks:[
      ["Torre de Rádio","inspect","Localize o painel de controle da torre."],
      ["Antena cercada","kill","Elimine os infectados ao redor da torre.",8],
      ["Peças de reposição","search","Procure componentes em cinco locais do setor.",5],
      ["Sinal restaurado","inspect","Reative o transmissor de emergência."],
      ["Mensagem da prisão","inspect","Decifre a mensagem e anote o destino da escolta."]]},
    {name:"Pavilhão fechado", at:[54,19], tasks:[
      ["Portaria da prisão","inspect","Leia o registro de entrada dos detentos e da escolta."],
      ["Pátio tomado","kill","Elimine os infectados no setor da prisão.",10],
      ["Chaves do pavilhão","search","Vasculhe seis locais atrás das chaves e dos registros.",6],
      ["Ala de isolamento","inspect","Recupere o expediente sobre os primeiros infectados."],
      ["Transferência clandestina","inspect","Descubra quem mandou transferir os detentos para o laboratório."]]},
    {name:"Amostra zero", at:[47,18], tasks:[
      ["Laboratório do Dique","inspect","Localize o terminal de controle de amostras."],
      ["Contenção rompida","kill","Elimine os infectados que cercam o laboratório.",12],
      ["Cadeia de custódia","search","Vasculhe sete locais à procura de caixas lacradas.",7],
      ["Amostra zero","inspect","Copie o registro da primeira amostra infectada."],
      ["Ordens da Pedreira","inspect","Identifique a unidade que guardou o estoque final."]]},
    {name:"Fronteira Morta", at:[56,26], tasks:[
      ["Forte da Pedreira","inspect","Registre a chegada ao depósito militar."],
      ["Última linha","kill","Elimine os infectados no setor do forte.",16],
      ["Depósito selado","search","Vasculhe oito locais em busca do código do cofre.",8],
      ["Protocolo de abertura","inspect","Registre o código e recupere a ordem final de quarentena."],
      ["Fim da quarentena","inspect","Envie a prova e libere os estoques militares de Serralume."]]}
  ];
  const missions = chapters.flatMap((chapter, index) => chapter.tasks.map(([title, event, description, goal = 1], point) =>
    ({title, event, description, goal, at:chapter.at, chapter:index, point})));
  const extraGroups = [["AI1","casa",7,7,6,20,"Casas abandonadas","Rua sem saída","Atrás da barricada","Rádio quebrado","Frequência de socorro","Módulo de Rádio"],["hospital","hospital",8,8,8,25,"Estoque de emergência","Triagem tomada","Último plantão","Reserva lacrada","Remédio a caminho","Maleta de Antibióticos"],["AK4","veiculos",7,9,6,30,"Pela rota da escolta","Estrada congestionada","Motorista desaparecido","Último destino","Carga rastreada","Manifesto de Carga"],["BC20","prisao",10,10,10,35,"Armários da portaria","Corredor interditado","Cela de proteção","Chave mestra","Registro sob custódia","Chaveiro do Carcereiro"],["bunker","bunker",9,9,10,40,"Abrigo sem energia","Acesso comprometido","Quem manteve as luzes","Peça de reposição","Gerador de volta","Regulador de Tensão"],["AV19","rua",11,11,12,45,"Amostras abandonadas","Perímetro contaminado","Pesquisadora isolada","Prova da origem","Transporte selado","Frasco D-17"],["BE27","rua",11,11,12,50,"Rações da última linha","Portão sob pressão","Batedor perdido","Ordem de retirada","Mensagem ao comando","Ordem de Evacuação"],["AW2","rua",11,8,15,60,"Suprimentos para a travessia","Limpe a rota final","Último operador","O núcleo do farol","Serralume no ar","Núcleo do Transmissor"]];
  for (const group of extraGroups) {
    const [origin,kind,safe,delivery,search,kill,lootTitle,killTitle,rescueTitle,huntTitle,deliveryTitle,item] = group;
    const cells = [...serralumeParts.values()];
    const site = cells.find(cell => cell.code === origin) ||
      cells.filter(cell => cell.landmark === origin).sort((a,b) => a.tier-b.tier)[0];
    if (!site) throw Error("Setor de missão indisponível: " + origin);
    const base = OUTPOSTS[delivery], safeBase = OUTPOSTS[safe], at=[site.cx,site.cy];
    missions.push(
      {title:lootTitle,event:"search",description:"Vasculhe "+search+(kind==="veiculos"?" veículos abandonados.":kind==="rua"?" pontos do setor.":" pontos em "+kind+"."),goal:search,at,kind,extra:true},
      {title:killTitle,event:"kill",description:"Elimine "+kill+" infectados no setor.",goal:kill,at,damage:20,extra:true},
      {title:rescueTitle,event:"rescue",description:"Resgate o sobrevivente e escolte-o até "+safeBase.name+".",goal:2,at,kind,safe,speed:10,extra:true},
      {title:huntTitle,event:"hunt",description:"Encontre "+item+" no ponto marcado.",goal:1,at,kind,item,extra:true},
      {title:deliveryTitle,event:"delivery",description:"Entregue "+item+" em "+base.name+".",goal:1,at:[base.cx,base.cy],delivery,item,damage:50,speed:25,extra:true}
    );
  }
  const implantChance = .0005;
  const legendaryChance = .02;
  const normalize = state => {
    const index = Math.max(0, Math.min(missions.length, Number.isInteger(state?.index) ? state.index : 0));
    const goal = missions[index]?.goal || 1;
    const count = Math.max(0, Math.min(goal - 1, Number.isInteger(state?.count) ? state.count : 0));
    return {index, count};
  };
  function advance(state, event, x, y) {
    const mission = missions[state.index];
    if (!mission || mission.event !== event || (event !== "rescue" || state.count === 0) && (mission.at[0] !== x || mission.at[1] !== y)) return state;
    return state.count + 1 >= mission.goal ? {index:state.index + 1, count:0} : {index:state.index, count:state.count + 1};
  }
  function creditPools(catalog) {
    const eligible = Object.entries(catalog)
      .filter(([, item]) => item.price > 0 && !item.mimic && !item.kitOnly && !item.craftOnly && !item.event && !item.noTrade)
      .sort(([a, x], [b, y]) => x.price - y.price || a.localeCompare(b));
    return [eligible.filter(([, item]) => !item.tier).slice(0,3),
      eligible.filter(([, item]) => item.tier === 2).slice(0,2),
      Object.entries(catalog).filter(([, item]) => item.tier === 3 && !item.err && !item.mimic && !item.event && !item.kitOnly && !item.noTrade).sort(([a], [b]) => a.localeCompare(b)).slice(0,2)].map(pool => pool.map(([id]) => id));
  }
  function reward(index, requiredChapter, implantRoll, weaponRoll, hunter = 0) {
    const weaponBonus = Math.min(100, Math.max(0, Number(hunter) || 0));
    const chapter = Math.floor(index / 5);
    return {tier: chapter < requiredChapter ? 0 : chapter >= 5 ? 3 : chapter >= 3 ? 2 : chapter >= 1 ? 1 : 0,
      legendary: chapter >= 6 && chapter >= requiredChapter && weaponRoll < legendaryChance * (1 + weaponBonus / 100),
      implant: implantRoll < implantChance, permitted:chapter >= requiredChapter};
  }
  return {chapters, missions, normalize, advance, creditPools, reward, implantChance, legendaryChance};
})();
if (typeof module !== "undefined") module.exports = serralumeCampaign;

const serralumeConvoyCargo = (() => {
  // Cada peso é uma chance por carga em 10.000. Um sorteio, no máximo um prêmio.
  const prizes = [
    ["weapon", "besta", "Besta", 35],
    ["implant", "implante_24", "Tambor do Caos", 20],
    ["mat", "cofre1m", "Cofre 1.000.000", 15],
    ["implant", "implante_10", "Coluna de Titânio", 20],
    ["implant", "implante_23", "Máscara da Folia", 33],
    ["clothing", "mask_vendetta", "Máscara Vendetta", 99],
    ["clothing", "cape_hood", "Capa com Capuz", 89],
    ["mat", "reset_stats", "Cartão de Reset", 9],
    ["weapon", "vingador_saque", "Sniper do Vingador (Saqueada)", 4],
    ["implant", "x_salvage", "X-Salvage", 9]
  ].map(([kind,id,name,weight])=>Object.freeze({kind,id,name,weight}));
  function select(ticket) {
    if (!Number.isInteger(ticket) || ticket < 0 || ticket >= 10000) throw new RangeError("Sorteio da carga inválido");
    let remaining = ticket;
    for (const prize of prizes) {
      if (remaining < prize.weight) return prize;
      remaining -= prize.weight;
    }
    return null;
  }
  return Object.freeze({prizes:Object.freeze(prizes),select});
})();
if (typeof module !== "undefined") module.exports = serralumeConvoyCargo;

// Evento disponível somente na prévia de Serralume.
function installSerralumeConvoy(campaignProgress) {
  const params = new URLSearchParams(location.search);
  const accountCheckpoint = typeof serralumeUsesCheckpoint !== "undefined" && serralumeUsesCheckpoint;
  const demo = false;
  
  const key = "fm-serralume-comboio-v1" + (demo ? "-demo" : "");
  const sector = cellAt(36, 3);
  const cargoValue = 1800, bonusValue = 1200, guardCount = 4;
  const stages = ["cargo", "choice", "rescue", "done", "rescued"];
  const {prizes, select} = serralumeConvoyCargo;
  let state = {stage:"cargo", kills:0, prize:-1, collected:false};

  try {
    const saved = accountCheckpoint ? {
      stage:stages[save.stats?.serralumeConvoyStage],
      kills:save.stats?.serralumeConvoyKills,
      prize:save.stats?.serralumeConvoyPrize,
      collected:save.stats?.serralumeConvoyCollected === 1
    } : JSON.parse(localStorage.getItem(key));
    if (stages.includes(saved?.stage)) state = {
      stage:saved.stage, kills:Math.min(guardCount, Math.max(0, saved.kills | 0)),
      prize:Number.isInteger(saved.prize) && prizes[saved.prize] ? saved.prize : -1,
      collected:saved.collected === true
    };
  } catch {}
  let announced = false;
  let payoutPending = false;
  let activeWorld, cargo, driver;
  let guards = new Set();
  const panel = document.createElement("aside");
  panel.setAttribute("aria-label", "Rádio do comboio");
  Object.assign(panel.style, {position:"fixed", right:"14px", bottom:"22px", zIndex:30,
    width:"min(350px, 48vw)", background:"#141812ed", border:"1px solid #b08b49", borderRadius:"8px",
    padding:"10px 12px", color:"#f4e8cc", font:"14px system-ui", pointerEvents:"none"});
  const heading = document.createElement("strong");
  heading.textContent = "Rádio · Comboio Perdido";
  const message = document.createElement("p");
  message.setAttribute("role", "status");
  message.style.margin = "6px 0";
  const choices = document.createElement("div");
  function button(label, action) {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = label;
    node.style.cssText = "margin:3px 6px 0 0;pointer-events:auto";
    node.onclick = action;
    choices.append(node);
    return node;
  }
  const leave = button("Ficar com a carga", () => choose(false));
  const rescue = button("Procurar o motorista", () => choose(true));
  const rare = document.createElement("div");
  const claim = document.createElement("button");
  claim.type = "button";
  claim.style.pointerEvents = "auto";
  claim.onclick = collectPrize;
  rare.append(claim);
  panel.append(heading, message, choices, rare);
  document.body.append(panel);

  function persist() {
    if (accountCheckpoint) {
      save.stats ||= {};
      save.stats.serralumeConvoyStage = stages.indexOf(state.stage);
      save.stats.serralumeConvoyKills = state.kills;
      save.stats.serralumeConvoyPrize = state.prize;
      save.stats.serralumeConvoyCollected = Number(state.collected);
    } else {
      try { localStorage.setItem(key, JSON.stringify(state)); } catch {}
    }
  }
  function eligible() { return demo || campaignProgress() >= 5; }
  function atSite() { return world.cell === sector && !game.inside; }
  function closeTo(point) { return point && Math.hypot(player.x - point.x, player.y - point.y) <= 42; }
  function freePoint(origin, min, max, enemy = false) {
    for (let radius = min; radius <= max; radius += 16)
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        const x = origin.x + Math.cos(angle) * radius, y = origin.y + Math.sin(angle) * radius;
        if (x >= 45 && y >= 45 && x < WORLD_W - 45 && y < WORLD_H - 45 &&
            walkable(x, y, 18) && (!enemy || (serralumeStreetSpawnClear(x,y,120) &&
              ![...guards].some(guard => Math.hypot(guard.x-x,guard.y-y)<40)))) return {x, y};
      }
    return null;
  }
  function sites() {
    const center = {x:MID_X, y:MID_Y};
    const car = world.cars.filter(car => Number.isFinite(car.x) && Number.isFinite(car.y))
      .sort((a,b) => Math.hypot(a.x-center.x, a.y-center.y) - Math.hypot(b.x-center.x, b.y-center.y))[0];
    cargo = freePoint(car || center, 40, 136) || freePoint(center, 0, 320);
    driver = cargo && (freePoint(cargo, 210, 386) || freePoint(cargo, 90, 194));
  }
  function reconcileGuards() {
    for (const guard of guards) if (!zombies.includes(guard) || guard.dead) guards.delete(guard);
    if (state.stage !== "rescue" || !driver) return;
    const missing = guardCount - state.kills - guards.size;
    for (let i = 0; i < missing; i++) {
      const zone = 80 + (i + guards.size) * 24;
      const pos = freePoint(driver, zone, zone + 128, true);
      if (!pos) break;
      const guard = makeZombie(pos.x, pos.y, "walker", world.cell.zone);
      // Os infectados ficam perto do motorista e começam fora da interação.
      zombies.push(guard);
      guards.add(guard);
    }
  }
  function claimPending() {
    const amount = state.stage === "cargo" ? 0 : cargoValue + (state.stage === "rescued" ? bonusValue : 0);
    const ledger = demo ? "serralumeConvoyDemoPaid" : "serralumeConvoyPaid";
    save.stats ||= {};
    const paid = Number(save.stats[ledger]) || 0;
    const delta = amount - paid;
    if (delta <= 0 || payoutPending) return;
    payoutPending = true;
    game.money += delta;
    save.stats[ledger] = amount;
    logMoney("Missão", ledger, delta);
    const convoyEntry = save.dinLog.at(-1);
    checkpoint("recompensa do Comboio Perdido").then(ok => {
      if (ok) return;
      game.money -= delta;
      save.stats[ledger] = paid;
      const entryIndex = save.dinLog.indexOf(convoyEntry);
      if (entryIndex >= 0) save.dinLog.splice(entryIndex, 1);
    }).finally(() => { payoutPending = false; });
  }
  function collectPrize() {
    const prize = prizes[state.prize];
    if (!prize || state.collected || !atSite() || !closeTo(cargo) || payoutPending) return;
    if (prize.kind === "weapon") {
      const inst = newInst(prize.id);
      inst.loot = true;
      if (!addWeapon(inst)) { toast("Mochila cheia. O prêmio continua na carga."); return; }
      registerWeapon(inst.id);
    } else if (prize.kind === "implant") {
      if (player.bag.length >= BAG_MAX || packUsed() >= packCapacity()) {
        toast("Abra espaço para o implante. O prêmio continua na carga.");
        return;
      }
      player.bag.push(newImplant(prize.id));
    } else if (prize.kind === "mat") {
      if (!addMat(prize.id, 1)) { toast("Mochila cheia. O prêmio continua na carga."); return; }
    } else {
      save.clothesOwned ||= {};
      save.clothesOwned[prize.id] = true;
    }
    state.collected = true;
    persist();
    checkpoint("prêmio da carga do Comboio Perdido");
    toast("Prêmio da carga: " + prize.name);
    update();
  }
  function choose(findDriver) {
    if (!atSite() || !closeTo(cargo) || state.stage !== "choice" || (findDriver && !driver)) return;
    state.stage = findDriver ? "rescue" : "done";
    persist();
    reconcileGuards();
    toast(findDriver ? "Rádio: o motorista está adiante. Elimine os infectados que o cercam." :
      "Rádio: carga recuperada. Você pode voltar ao refúgio.");
    update();
  }
  function direction(point) {
    if (!point) return "";
    if (closeTo(point)) return " · E para interagir";
    const dx = point.x - player.x, dy = point.y - player.y;
    const bearing = [Math.abs(dx)>25 && (dx>0 ? "leste" : "oeste"), Math.abs(dy)>25 && (dy>0 ? "sul" : "norte")].filter(Boolean).join(" / ");
    return " · " + bearing + " · " + Math.round(Math.hypot(dx,dy)) + " m";
  }
  function update() {
    panel.hidden = !eligible() || world.cell.cx < firstColumn || !!game.menu ||
      ((state.stage === "done" || state.stage === "rescued") && !atSite());
    if (panel.hidden) return;
    if (!announced && state.stage === "cargo") {
      announced = true;
      toast("Rádio: comboio perdido em " + sector.code + ". Carga abandonada. Motorista desaparecido.");
    }
    if (atSite() && activeWorld !== world) {
      activeWorld = world;
      sites();
    }
    if (atSite()) reconcileGuards();
    claimPending();
    choices.hidden = state.stage !== "choice" || !atSite() || !closeTo(cargo);
    rescue.disabled = !driver;
    const prize = prizes[state.prize];
    rare.hidden = !prize || state.collected || !atSite() || !closeTo(cargo);
    claim.textContent = prize ? "Recolher " + prize.name : "";
    claim.disabled = payoutPending;
    leave.disabled = payoutPending;
    message.textContent = state.stage === "cargo" ? "Localize a carga do comboio em " + sector.code + (atSite() ? direction(cargo) : "") :
      state.stage === "choice" ? "Carga recuperada · $1.800. Parta ou procure o motorista por mais $1.200." + (atSite() && !closeTo(cargo) ? direction(cargo) : "") :
      state.stage === "rescue" ? "Resgate o motorista em " + sector.code + " · Infectados " + state.kills + "/" + guardCount + (atSite() ? direction(driver) : "") :
      state.stage === "rescued" ? "Motorista resgatado · $3.000 em recompensas." : "Comboio encerrado · $1.800 pela carga.";
  }

  const priorInteract = interact;
  interact = function () {
    if (eligible() && atSite() && !game.menu && !game.found) {
      if (state.stage === "cargo" && closeTo(cargo)) {
        const prize = select(Math.floor(Math.random() * 10000));
        state.prize = prize ? prizes.indexOf(prize) : -1;
        state.stage = "choice";
        persist();
        update();
        return;
      }
      if (state.stage === "rescue" && closeTo(driver)) {
        if (state.kills < guardCount) toast("O motorista está cercado. Elimine os infectados primeiro.");
        else {
          state.stage = "rescued";
          persist();
          toast("Motorista resgatado · bônus de $1.200");
          update();
        }
        return;
      }
    }
    return priorInteract();
  };
  const priorKill = killZombie;
  killZombie = function (enemy, ...args) {
    const tagged = guards.has(enemy) && !enemy.dead;
    const result = priorKill(enemy, ...args);
    if (tagged && enemy.dead && state.stage === "rescue") {
      guards.delete(enemy);
      state.kills++;
      persist();
      update();
    }
    return result;
  };
  const priorWorld = drawWorld;
  drawWorld = function () {
    priorWorld();
    if (!eligible() || !atSite()) return;
    const target = state.stage === "rescue" ? driver : ["cargo","choice"].includes(state.stage) ? cargo : null;
    if (!target) return;
    ctx.save();
    ctx.strokeStyle = "#ffda7d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y, 17, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    txt(state.stage === "rescue" ? "MOTORISTA" : "CARGA DO COMBOIO", target.x, target.y - 21, 11, "#ffe1a2", "center", true);
    ctx.restore();
  };

  if (demo) {
    gotoCell(sector, () => { sites(); return cargo || {x:MID_X,y:MID_Y}; });
    updateCam(0);
  }
  setInterval(update, 250);
  update();
}

(() => {
  const {missions, normalize, advance, creditPools, reward} = serralumeCampaign;
  const storageKey = "fm-serralume-campanha-v1";
  const accountCheckpoint = typeof serralumeUsesCheckpoint !== "undefined" && serralumeUsesCheckpoint;
  let state = accountCheckpoint ? normalize({
    index:save.stats?.serralumeMission, count:save.stats?.serralumeMissionCount
  }) : normalize(null);
  if (!accountCheckpoint) { try { state = normalize(JSON.parse(localStorage.getItem(storageKey))); } catch {} }
  function syncTraining() {
    game.serralumeTraining = missions.slice(30,state.index).reduce((sum,mission) => ({
      damage:sum.damage+(mission.damage || 0),speed:sum.speed+(mission.speed || 0)
    }),{damage:0,speed:0});
  }
  syncTraining();
  const pools = creditPools(IMP);
  const legendary = SERRALUME_GOLD_WEAPONS;
  const reducedMissionMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const missionStyle = document.createElement("style");
  missionStyle.textContent = "@keyframes fmSerralumeMissionGlow{50%{box-shadow:0 0 20px #e7a7358c,inset 0 0 12px #8b662b4d}}.fm-serralume-mission-active{box-shadow:0 0 12px #e7a73552,inset 0 0 8px #8b662b38;animation:fmSerralumeMissionGlow 2s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.fm-serralume-mission-active{animation:none}}";
  document.head.append(missionStyle);
  const hud = document.createElement("aside");
  Object.assign(hud.style, {position:"fixed", zIndex:30, width:"206px", maxHeight:"38px",
    boxSizing:"border-box", overflowY:"auto", scrollbarWidth:"thin", overscrollBehavior:"contain",
    transformOrigin:"top left", background:"#141812ed", border:"1px solid #b08b49",
    borderRadius:"5px", padding:"3px 6px", color:"#f4e8cc", font:"10px/1.25 system-ui"});
  hud.setAttribute("aria-label", "Missão de Serralume");
  document.body.append(hud);
  function positionMissionHud() {
    const box = document.getElementById("game").getBoundingClientRect();
    const scale = box.width / UI_W;
    const inHub = game.hub && !game.over;
    hud.style.width = inHub ? "606px" : "206px";
    hud.style.left = (box.left + (inHub ? 311 : 523) * scale) + "px";
    hud.style.top = (box.top + (inHub ? 552 : 8) * box.height / UI_H) + "px";
    hud.style.transform = "scale(" + scale + ")";
  }
  new ResizeObserver(() => {
    hud.style.pointerEvents = hud.scrollHeight > hud.clientHeight ? "auto" : "none";
  }).observe(hud);
  new ResizeObserver(positionMissionHud).observe(document.getElementById("game"));
  window.addEventListener("resize", positionMissionHud);
  const inRegion = () => world?.cell?.cx >= firstColumn;
  const isHere = mission => mission && world.cell.cx === mission.at[0] && world.cell.cy === mission.at[1];
  // Ajuda somente visual: não altera o progresso nem os saves da campanha.
  const MISSION_HINT_DELAY_MS = 120000;
  let hintEnteredAt = null;
  let hintMissionIndex = -1;
  function missionHintActive(mission) {
    if (!mission || !isHere(mission)) {
      hintEnteredAt = null;
      hintMissionIndex = state.index;
      return false;
    }
    if (hintMissionIndex !== state.index || hintEnteredAt === null) {
      hintMissionIndex = state.index;
      hintEnteredAt = Date.now();
    }
    return Date.now() - hintEnteredAt >= MISSION_HINT_DELAY_MS;
  }
  function objective(mission) {
    if (!isHere(mission) || game.inside) return null;
    const houses = world.buildings.filter(building => building.door);
    if (!houses.length) return null;
    const site = mission.chapter === 0 && mission.point === 0 ? houses.find(b => b.quarantine) : null;
    const prison = mission.chapter === 3 && mission.point === 0 ? houses.find(b => b.type === "prisao") : null;
    const house = site || prison || houses[Math.min(houses.length - 1, mission.point)];
    const door = doorFront(house);
    if (prison) {
      const direction = prison.facing === "up" ? -1 : 1;
      for (const distance of [68, 56, 44]) {
        const y = door.y + direction * distance;
        if (walkable(door.x, y, player.r + 4)) return {x:door.x,y};
      }
    }
    return door;
  }
  function updateHud() {
    setupExtraMission();
    hud.hidden = !inRegion() || !!game.menu;
    if (hud.hidden) return;
    positionMissionHud();
    const mission = missions[state.index];
    hud.classList.toggle("fm-serralume-mission-active", !!mission);
    activeSerralumeMissionSector = mission ? cellCode(...((mission.event === "rescue" && state.count) ? [OUTPOSTS[mission.safe].cx,OUTPOSTS[mission.safe].cy] : mission.at)) : null;
    if (!mission) {
      hud.textContent = "Campanha concluída · Estoques militares liberados · Dano +5,60% · Velocidade +2,80%";
      return;
    }
    const sector = cellCode(...((mission.event === "rescue" && state.count) ? [OUTPOSTS[mission.safe].cx,OUTPOSTS[mission.safe].cy] : mission.at));
    const hint = missionHintActive(mission);
    const target = mission.event === "inspect" && objective(mission);
    let action = "";
    if (hint) {
      action = mission.event === "inspect"
        ? (target ? " · AJUDA: procure o círculo dourado no chão e pressione E."
          : " · AJUDA: procure a entrada de um prédio no setor e pressione E no marcador.")
        : mission.event === "kill" ? " · AJUDA: elimine infectados neste setor."
        : " · AJUDA: vasculhe os locais deste setor.";
    }
    if (target && !hint) {
      const dx = target.x - player.x, dy = target.y - player.y;
      if (Math.hypot(dx, dy) <= 42) action = " · E para investigar";
      else action = " · " + [Math.abs(dx) > 26 && (dx > 0 ? "leste" : "oeste"),
        Math.abs(dy) > 26 && (dy > 0 ? "sul" : "norte")].filter(Boolean).join(" / ");
    }
    hud.textContent = `${state.index + 1}/${missions.length} · ${mission.title} · ${sector} — ${mission.description}` +
      (mission.goal > 1 ? " " + state.count + "/" + mission.goal : "") + action +
      (mission.damage || mission.speed ? " · Recompensa: " + [mission.damage && "+"+(mission.damage/100).toFixed(2)+"% dano",mission.speed && "+"+(mission.speed/100).toFixed(2)+"% velocidade"].filter(Boolean).join(" · ") : "") +
      (state.index >= 30 ? " · Dano +" + (game.serralumeTraining.damage/100).toFixed(2) + "% · Velocidade +" + (game.serralumeTraining.speed/100).toFixed(2) + "%" : "");
  }
  function record(event) {
    if (!inRegion()) return;
    const next = advance(state, event, world.cell.cx, world.cell.cy);
    if (next === state) return;
    if (next.index !== state.index) toast("Missão concluída: " + missions[state.index].title);
    state = next;
    syncTraining();
    hintEnteredAt = null;
    hintMissionIndex = state.index;
    if (accountCheckpoint) {
      save.stats ||= {};
      save.stats.serralumeMission = state.index;
      save.stats.serralumeMissionCount = state.count;
      checkpoint("campanha de Serralume");
    } else {
      try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
    }
    updateHud();
  }
  function matchesExtraSearch(mission, spot) {
    if (!mission?.extra || mission.event !== "search" || !isHere(mission)) return false;
    if (mission.kind === "veiculos") return !game.inside && spot.kind === "car";
    return mission.kind === "rua" || game.inside?.type === mission.kind;
  }
  function extraBuilding(mission) {
    const candidates = world.buildings.filter(h => h.enter && !h.safe && h.door);
    return candidates.find(h => h.type === mission.kind) || candidates.find(h => h.type === "casa") || candidates[0];
  }
  function extraTarget(mission) {
    if (mission.event === "delivery" || (mission.event === "rescue" && state.count)) {
      const id = mission.delivery ?? mission.safe;
      const base = OUTPOSTS[id];
      if (world.cell.cx !== base.cx || world.cell.cy !== base.cy || game.inside) return null;
      const building = world.outposts[id];
      return building ? doorFront(building) : null;
    }
    if (!isHere(mission)) return null;
    if (mission.event === "hunt" && mission.kind === "veiculos") {
      const car = !game.inside && world.cars.find(spot => spot.kind === "car");
      return car ? {x:car.x+car.w/2,y:car.y+car.h/2} : null;
    }
    if (mission.event === "rescue" || mission.event === "hunt") {
      const building = extraBuilding(mission);
      if (!game.inside) return building ? doorFront(building) : null;
      if (game.inside !== building || game.inside.level !== 0) return null;
      const npc = game.inside.interior.find(s => s.serralumeMission === state.index);
      if (mission.event === "rescue") return npc && {x:npc.x+14,y:npc.y+14};
      return missionInteriorPoint(building);
    }
    if (mission.event === "search" && !game.inside && !["rua","veiculos"].includes(mission.kind)) {
      const building = extraBuilding(mission);
      return building ? doorFront(building) : null;
    }
    const points = mission.event === "kill" ? Zs().filter(z=>z.hp>0&&!z.boss&&!z.dead) :
      (game.inside ? game.inside.interior : world.lootList).filter(spot=>spot.table && !spot.opened &&
        spot.searchable!==false && matchesExtraSearch(mission,spot))
        .map(spot=>({x:spot.x+spot.w/2,y:spot.y+spot.h/2}));
    if (!points.length && mission.event === "search" && mission.kind === "rua" && !game.inside) { const h=extraBuilding(mission); if(h)return doorFront(h); }
    return points.reduce((nearest,point)=>!nearest ||
      Math.hypot(point.x-player.x,point.y-player.y)<Math.hypot(nearest.x-player.x,nearest.y-player.y)?point:nearest,null);
  }
  function missionInteriorPoint(h) {
    const level=h.levels[0];
    if (!level.serralumePoints) level.serralumePoints = new Map();
    if (!level.serralumePoints.has(state.index)) {
      const point=interiorSpot(level.interior,level.iw,level.ih);
      if (point) level.serralumePoints.set(state.index,point);
    }
    return level.serralumePoints.get(state.index);
  }
  const beforeExtraSurvivor = placeSurvivor;
  placeSurvivor = function(h) {
    beforeExtraSurvivor(h);
    const mission=missions[state.index];
    if (mission?.event!=="rescue" || !mission.extra || state.count || !isHere(mission) || h!==extraBuilding(mission)) return;
    const p=missionInteriorPoint(h);
    const list=h.levels[0].interior;
    if(p && !list.some(s=>s.serralumeMission===state.index))
      list.push({x:p.x-14,y:p.y-14,w:28,h:28,kind:"survivor",name:"Sobrevivente",opened:false,items:[],serralumeMission:state.index});
  };
  const beforeExtraPickup = pickupSurvivor;
  pickupSurvivor = function(spot) {
    const hadEscort=!!game.escort;
    beforeExtraPickup(spot);
    if(!hadEscort && game.escort && spot.serralumeMission===state.index){
      game.escort.serralumeMission=state.index;
      record("rescue");
    }
  };
  const beforeExtraDeliver = deliverSurvivor;
  deliverSurvivor = function() {
    if(game.escort?.serralumeMission!==state.index) return beforeExtraDeliver();
    const mission=missions[state.index];
    if(game.inside?.outpost!==mission.safe) {toast("Leve o sobrevivente a "+OUTPOSTS[mission.safe].name+".");return;}
    game.escort=null;
    record("rescue");
  };
  function setupExtraMission() {
    const mission=missions[state.index];
    if(!game.serralumeTraining) syncTraining();
    if(!mission?.extra) return;
    if(mission.event==="rescue"&&state.count&&!game.escort)
      game.escort={x:player.x,y:player.y,ang:0,stepDist:0,moving:false,serralumeMission:state.index};
    if(mission.event==="search"&&mission.kind==="veiculos"&&isHere(mission))
      for(const car of world.cars.slice(0,mission.goal)) {
        car.searchable=true;
        if(!world.lootList.includes(car)) lootable(world,car);
      }
  }
  function handleExtraInteract(mission) {
    if (game.menu || game.found) return false;
    if (mission.event !== "hunt" && mission.event !== "delivery") return false;
    if (mission.event==="hunt"&&!game.inside&&mission.kind!=="veiculos") return false;
    const target=extraTarget(mission);
    if(!target||Math.hypot(player.x-target.x,player.y-target.y)>42) return false;
    const item=mission.item;
    record(mission.event);
    toast(mission.event==="hunt"?item+" guardado para a entrega.":item+" entregue.");
    return true;
  }

  const drawBeforeMission = drawSerralumeGate;
  drawSerralumeGate = function () {
    drawBeforeMission();
    paintSerralumeMissionMarker();
  };
  const drawBeforeInteriorMission = drawInterior;
  drawInterior = function() {drawBeforeInteriorMission();paintSerralumeMissionMarker();};
  function paintSerralumeMissionMarker() {
    const mission = missions[state.index];
    if (!mission || (!mission.extra && (!isHere(mission) || game.inside))) return;
    let target = mission.event === "inspect" ? objective(mission) : null;
    if (mission.extra) target = extraTarget(mission);
    else if (mission.event !== "inspect") {
      const points = mission.event === "kill" ? zombies.filter(z => z.hp > 0 && !z.dead && !z.boss) :
        world.lootList.filter(spot => spot.table && !spot.opened && spot.searchable !== false && !SAFE_KINDS.includes(spot.kind))
          .map(spot => ({x:spot.x + spot.w / 2, y:spot.y + spot.h / 2}));
      target = points.reduce((nearest,point) => !nearest ||
        Math.hypot(point.x-player.x,point.y-player.y) < Math.hypot(nearest.x-player.x,nearest.y-player.y) ? point : nearest, null);
    }
    if (!target || !inView(target.x-53,target.y-35,106,70)) return;
    const pulse = reducedMissionMotion.matches ? .9 : .86 + Math.sin(game.time / 300) * .12;
    ctx.save();
    ctx.strokeStyle = "#ffe173";
    ctx.fillStyle = "rgba(249,176,49,.25)";
    ctx.lineWidth = 5;
    ctx.shadowColor = "#ffb841";
    ctx.shadowBlur = 19;
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y + 6, 40, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    const actionable = mission.event === "inspect" || mission.event === "delivery" || (mission.event === "hunt" && (game.inside || mission.kind === "veiculos")) || (mission.event === "rescue" && game.inside && !state.count);
    const close = actionable && Math.hypot(player.x-target.x,player.y-target.y) <= 42;
    txt(close ? "E · INVESTIGAR" : "MISSÃO", target.x, target.y - 24, 15, "#fff2b3", "center", true);
    ctx.restore();
  };
  const priorInteract = interact;
  interact = function () {
    const mission = missions[state.index];
    if (mission?.extra && handleExtraInteract(mission)) return;
    const target = inRegion() && mission?.event === "inspect" && objective(mission);
    const nearby = target && mission.chapter === 3 && mission.point === 0 ? nearSpot() : null;
    const atPrisonDoor = nearby?.kind === "door" && nearby.house?.type === "prisao";
    if (target && !game.menu && !game.found && (atPrisonDoor || Math.hypot(player.x-target.x, player.y-target.y) <= 42)) {
      record("inspect");
      return;
    }
    return priorInteract();
  };
  const priorProgress = missionProgress;
  missionProgress = function (event, ...args) {
    const result = priorProgress(event, ...args);
    if (event === "kill" || (event === "search" && !missions[state.index]?.extra)) record(event);
    return result;
  };
  const priorOpen = openSpot;
  const priorPrepared = spotLootPrepared;
  let opening = null;
  openSpot = function (spot) {
    if (!inRegion() || spot.opened || game.found || !spot.table) return priorOpen(spot);
    opening = spot;
    try {
      const canCount = matchesExtraSearch(missions[state.index],spot);
      const result = priorOpen(spot);
      if (canCount && spot.opened) record("search");
      return result;
    } finally { opening = null; }
  };
  spotLootPrepared = function (spot, interior) {
    const items = priorPrepared(spot, interior);
    if (spot !== opening || (spot.table === "boss" && BOSSES[spot.bossId]?.model)) return items;
    const tier = serralumeTier(world.cell.cx - firstColumn, world.cell.cy);
    const chapterRequired = Math.min(5, Math.floor(tier * 6 / 9));
    const rules = reward(state.index, chapterRequired, Math.random(), Math.random(), player.fx.hunter);
    const grade = rules.permitted ? Math.min(3, Math.floor(state.index / 10) + 1) : 1;
    const cleaned = items.filter(item => {
      if (item.type === "implant") return false;
      if (item.type === "weapon") return (WDEF[item.inst?.id]?.rar ?? 4) <= grade;
      if (item.type === "vest") return rules.permitted && state.index >= 5;
      if (item.type === "mat" && item.id === "nucleo") return rules.permitted && state.index >= 20;
      return true;
    });
    if (rules.implant && rules.tier) {
      const areaTier = Math.min(rules.tier, 1 + Math.floor(chapterRequired / 2));
      const pool = pools[areaTier - 1];
      if (pool.length) cleaned.unshift({type:"implant", im:newImplant(pick(pool))});
    }
    if (rules.legendary && legendary.length) cleaned.unshift({type:"weapon", inst:newInst(pick(legendary))});
    if (!rules.permitted && !cleaned.length) cleaned.push({type:"mat", id:"sucata", amt:1});
    return cleaned;
  };
  setInterval(updateHud, 180);
  updateHud();
  installSerralumeConvoy(() => state.index);
  window.fmSerralumeCampaign = () => ({
    ...state, missions:missions.length, pools:pools.map(pool => pool.map(id => IMP[id].name)),
    sector:world.cell.code,
    target:missions[state.index]?.extra ? extraTarget(missions[state.index]) : missions[state.index] ? objective(missions[state.index]) : null
  });
})();


{
const adminDroneTrial = canUseMarcosMinigun();
const droneWorkshopMode=true, droneCraftDemo=false;
const storedDronePreview = adminDroneTrial ? save.marcosDroneTrial || {} : save.companionRobots || {active:save.combatDrone?.active ? 2 : -1,robots:[null,null,save.combatDrone?.robot]};
const previewDroneOwned=[0,1,2].map(i => adminDroneTrial || storedDronePreview.owned?.[i] === true || (i===2 && save.combatDrone?.owned === true));
let workshopEquippedDrone=previewDroneOwned[storedDronePreview.active] ? storedDronePreview.active : adminDroneTrial?0:-1;
const dronePreviewState=[],dronePreviewStatus=[];
const droneImplantSlots=[0,1,2].map(i=>{
  const item=storedDronePreview.implants?.[i];
  return item===true||item?.legacy===true?{legacy:true}:IMP[item?.id]?item:null;
});
const robotImplantFx=index=>{
  const item=droneImplantSlots[index];
  if(item?.legacy)return index===1?{searchSpeed:100/0.85-100}:{firepower:10};
  return item?implantFx(item,0,[item]):{};
};
const robotStatMultiplier=bonus=>Math.max(0,1+(Number(bonus)||0)/100);
const robotDamageMultiplier=index=>robotStatMultiplier(robotImplantFx(index).firepower);
const busterMasteryTiers = [
  {items:0, seconds:50, share:0},
  {items:250, seconds:45, share:25},
  {items:750, seconds:40, share:50},
  {items:1500, seconds:35, share:70}
];
const storedBusterDeliveries = storedDronePreview.robots?.[1]?.deliveries;
let busterDeliveries = Number.isSafeInteger(storedBusterDeliveries) ? Math.max(0, storedBusterDeliveries) : 0;
const busterMastery = () => busterMasteryTiers.findLast(tier => busterDeliveries >= tier.items);
window.fmBusterSharedBonus = () => {
  if (!isWorkshopDroneActive(1)) return {};
  const fraction = busterMastery().share / 100;
  if (!fraction) return {};
  return Object.fromEntries(Object.entries(robotImplantFx(1))
    .filter(([key, value]) => STAT_KEYS.includes(key) && Number.isFinite(value) && value > 0)
    .map(([key, value]) => [key, value * fraction]));
};
const robotImplantDef=index=>{
  const item=droneImplantSlots[index];
  return item?.legacy?{name:["Módulo do bípedo","Módulo do Buster","Módulo de combate"][index],art:["t2_violence","t2_salvage","t2_violence"].map(id=>IMP[id].art)[index]}:IMP[item?.id];
};
function saveDronePreview(){
  if (!adminDroneTrial) {
    if (previewDroneOwned.some(Boolean)) save.companionRobots = {owned:[...previewDroneOwned],active:workshopEquippedDrone,implants:droneImplantSlots,robots:dronePreviewState.map(snapshot=>snapshot?.())};
    else delete save.companionRobots;
    return;
  }
  save.marcosDroneTrial={active:workshopEquippedDrone,implants:droneImplantSlots,robots:dronePreviewState.map(snapshot=>snapshot?.())};
}
function isWorkshopDroneActive(index){return previewDroneOwned[index]&&workshopEquippedDrone===index;}
function installBipedCompanionPreview() {
  
  const repairDemo=false;
  let art=null, drone=null, maxHp=1500, hp=repairDemo?0:1500;
  const armor=40, repairScrap=25, bites=new WeakMap(), patrolRadius=125;
  const biteProtectionMs=250;
  let lastBiteAt=-Infinity;
  const maxBattery=3600000, energyItem="Célula de Energia";
  const baseCargoSlots=15, cargo=[];
  const slotPrices=[50,500,950,1450,2050];
  const savedBiped=storedDronePreview.robots?.[0];
  let slotUpgrades=Number.isInteger(savedBiped?.slotUpgrades)?clamp(savedBiped.slotUpgrades,0,slotPrices.length):0;
  const permanentSlots=()=>baseCargoSlots+slotUpgrades;
  let battery=Number.isFinite(savedBiped?.battery)?clamp(savedBiped.battery,0,maxBattery):maxBattery;
  let cargoBag=fmBackpacks.find(bag=>bag.id===savedBiped?.bag)||null;
  if(savedBiped){
    hp=Number.isFinite(savedBiped.hp)?clamp(savedBiped.hp,0,1000)/1000*maxHp:hp;
    if(Array.isArray(savedBiped.cargo))cargo.push(...savedBiped.cargo.slice(0,permanentSlots()+(cargoBag?.slots||0)));
  }
  dronePreviewState[0]=()=>({battery,hp:hp/maxHp*1000,bag:cargoBag?.id,cargo,slotUpgrades});
  dronePreviewStatus[0]=()=>{
    const percentage=Math.floor(100*battery/maxBattery);
    const warning=hp<=0?"Quebrado":!battery?"Sem bateria":percentage<=15?"Bateria baixa":"";
    return {detail:"Bateria "+percentage+"%",warning};
  };
  let equipmentDrone=0, workshopMode=false;
  const inventory=document.createElement("dialog");
  inventory.style.cssText="width:min(620px,95vw);max-height:85vh;box-sizing:border-box;background:#171f18;color:#ffda84;border:1px solid #a18752;padding:16px;border-radius:8px";
  inventory.innerHTML=`
    <h2 data-drone-equipment-title style="margin:0 0 8px"></h2>
    <section data-drone-cargo><div data-biped-count></div><div data-biped-slots style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px;margin:8px 0"></div></section>
    <div style="display:flex;gap:18px;flex-wrap:wrap">
      <section data-drone-bag-panel>
        <div>Bolsa do robô</div><div data-biped-bag style="margin:5px 0;text-align:center"></div>
        <select aria-label="Escolher bolsa"></select>
        <button type="button" data-biped-equip>Equipar bolsa</button>
        <button type="button" data-biped-remove>Retirar bolsa</button>
      </section>
      <section>
        <div>Implante do robô</div><div data-drone-implant style="margin:5px 0;text-align:center"></div>
        <select aria-label="Implante da mochila" data-drone-implant-choice></select> <button type="button" data-drone-implant-equip>Equipar implante</button>
        <button type="button" data-drone-implant-remove>Retirar implante</button>
      </section>
    </div>
    <div data-drone-cargo-action style="margin-top:12px"><label>Item da mochila do Roger <select data-biped-item></select></label> <button type="button" data-biped-store>Guardar no robô</button></div>
    <div data-biped-battery style="margin-top:12px"><span data-biped-energy></span> <button type="button" data-biped-recharge>Recarregar bateria</button></div>
    <div data-biped-upgrades style="margin-top:12px"><div data-biped-upgrade-summary></div><button type="button" data-biped-upgrade>Desbloquear espaço</button></div>
    <p data-drone-workshop-note>Para trocar a bolsa ou o implante, use a Oficina da base.</p>
    <button type="button" data-drone-equipment-close>Fechar</button>
    <div role="status" data-biped-message></div>`;
  document.body.append(inventory);
  const cargoCells=inventory.querySelector("[data-biped-slots]");
  const count=inventory.querySelector("[data-biped-count]");
  const bagSlot=inventory.querySelector("[data-biped-bag]");
  const bagChoice=inventory.querySelector('select[aria-label="Escolher bolsa"]');
  const equipBag=inventory.querySelector("[data-biped-equip]");
  const removeBag=inventory.querySelector("[data-biped-remove]");
  const itemChoice=inventory.querySelector("[data-biped-item]");
  const storeItem=inventory.querySelector("[data-biped-store]");
  const message=inventory.querySelector("[data-biped-message]");
  const implantSlot=inventory.querySelector("[data-drone-implant]");
  const implantChoice=inventory.querySelector("[data-drone-implant-choice]");
  const equipImplant=inventory.querySelector("[data-drone-implant-equip]");
  const removeImplant=inventory.querySelector("[data-drone-implant-remove]");
  const energy=inventory.querySelector("[data-biped-energy]");
  const recharge=inventory.querySelector("[data-biped-recharge]");
  const unlockSlot=inventory.querySelector("[data-biped-upgrade]");
  const canEquipDrone=()=>workshopMode&&game.hub&&game.menu==="craft"&&game.ctab===3;
  const cargoCapacity=()=>permanentSlots()+(cargoBag?.slots||0);
  const canOpenCargo=()=>isWorkshopDroneActive(0)&&!game.over&&(game.hub||drone?.cell===world.cell&&drone.room===(game.inside||null)&&Math.hypot(player.x-drone.x,player.y-drone.y)<155);
  const availableBags=()=>fmBackpacks.filter(bag=>save.clothesOwned[bag.id]===true&&save.clothing.pack!==bag.id&&!fmStashStoredClothing(bag.id));
  function cargoItemName(item){
    const name=item.kind==="weapon"?instName(item):item.kind==="vest"?VESTS[item.id]?.name:MATS[item.id]?.name;
    return (name||item.id)+(item.qty>1?" ×"+item.qty:"");
  }
  function refreshCargo(){
    const names=["Robô bípede","Buster","Drone de combate"];
    const module=robotImplantDef(equipmentDrone);
    const equipped=droneImplantSlots[equipmentDrone];
    const editing=canEquipDrone();
    inventory.querySelector("[data-drone-equipment-title]").textContent=(workshopMode?"Equipar · ":"Inventário · ")+names[equipmentDrone];
    inventory.querySelector("[data-drone-cargo]").hidden=workshopMode;
    inventory.querySelector("[data-drone-cargo-action]").hidden=workshopMode;
    inventory.querySelector("[data-drone-bag-panel]").hidden=equipmentDrone!==0;
    inventory.querySelector("[data-biped-battery]").hidden=equipmentDrone!==0;
    inventory.querySelector("[data-biped-upgrades]").hidden=equipmentDrone!==0||!editing;
    const nextPrice=slotPrices[slotUpgrades];
    const spent=slotPrices.slice(0,slotUpgrades).reduce((total,price)=>total+price,0);
    inventory.querySelector("[data-biped-upgrade-summary]").textContent=permanentSlots()+"/20 espaços permanentes · "+spent.toLocaleString("pt-BR")+"/5.000 créditos gastos";
    unlockSlot.textContent=nextPrice?"Liberar espaço "+(permanentSlots()+1)+" · "+nextPrice.toLocaleString("pt-BR")+" cr":"20 espaços liberados";
    unlockSlot.disabled=!editing||!previewDroneOwned[0]||!nextPrice||save.credits<nextPrice;
    inventory.querySelector("[data-drone-workshop-note]").hidden=editing;
    implantSlot.replaceChildren();
    if(module){
      const image=new Image(56,56);
      image.src=module.art;image.alt=module.name;
      implantSlot.append(image);
    }
    implantSlot.append(document.createTextNode(module?module.name:"Vazio"));
    if(module){
      const bonus=fxText(robotImplantFx(equipmentDrone));
      if(bonus)implantSlot.append(document.createTextNode(" · "+bonus));
    }
    implantChoice.replaceChildren(...player.bag.flatMap((item,index)=>IMP[item?.id]?
      [new Option(implantName(item),index)]:[]));
    implantChoice.hidden=!editing||Boolean(equipped);
    equipImplant.disabled=!editing||Boolean(equipped)||!implantChoice.options.length;
    removeImplant.disabled=!editing||!equipped||(!equipped.legacy&&player.bag.length>=BAG_MAX);
    const cells=Math.floor(player.reserve[energyItem]||0);
    energy.textContent="Bateria "+Math.floor(100*battery/maxBattery)+"% · Células de energia "+cells;
    recharge.disabled=!(canOpenCargo()||editing)||!cells||battery>=maxBattery;
    count.textContent=cargo.length+"/"+cargoCapacity()+" espaços";
    bagSlot.replaceChildren();
    if(cargoBag){
      const picture=document.createElement("canvas");
      picture.width=picture.height=60;
      picture.setAttribute("aria-label",cargoBag.name);
      const drawBag=()=>{
        if(!picture.isConnected)return;
        const oldCtx=ctx;
        ctx=picture.getContext("2d");ctx.clearRect(0,0,60,60);
        try{fmDrawBackpackIcon(cargoBag,0,0,60,60);}finally{ctx=oldCtx;}
      };
      bagSlot.append(picture);
      requestAnimationFrame(drawBag);
      if(!fmBackpackAtlas.complete)fmBackpackAtlas.addEventListener("load",drawBag,{once:true});
    }
    bagSlot.append(document.createTextNode(cargoBag?cargoBag.name+" · +"+cargoBag.slots:"Sem bolsa"));
    bagChoice.replaceChildren(new Option("Escolha uma bolsa",""));
    for(const bag of availableBags())bagChoice.add(new Option(bag.name+" · +"+bag.slots,bag.id));
    equipBag.disabled=!editing||bagChoice.options.length===1;
    removeBag.disabled=!editing||!cargoBag;
    bagChoice.disabled=!editing;
    itemChoice.replaceChildren(new Option("Escolha um item",""));
    player.pack.forEach((item,index)=>itemChoice.add(new Option(cargoItemName(item),String(index))));
    storeItem.disabled=cargo.length>=cargoCapacity()||!player.pack.length;
    cargoCells.replaceChildren();
    for(let i=0;i<cargoCapacity();i++){
      const entry=cargo[i], cell=document.createElement("button");
      cell.type="button";cell.disabled=!entry;
      cell.textContent=entry?cargoItemName(entry):"";
      cell.setAttribute("aria-label",entry?"Pegar "+cargoItemName(entry):"Slot "+(i+1));
      cell.style.cssText="aspect-ratio:1;width:100%;min-width:0;overflow-wrap:anywhere;background:#222b20;color:#eee6cf;border:1px solid #756b4d;border-radius:5px";
      cell.addEventListener("click",()=>{
        if(!canOpenCargo()||!cargo[i])return;
        if(packUsed()>=packCapacity()){message.textContent="Mochila do Roger cheia.";return;}
        player.pack.push(...cargo.splice(i,1));
        saveDronePreview();
        message.textContent="Item devolvido à mochila do Roger.";
        refreshCargo();
      });
      cargoCells.append(cell);
    }
  }
  equipBag.addEventListener("click",()=>{
    const bag=availableBags().find(item=>item.id===bagChoice.value);
    if(!canEquipDrone()||!bag)return;
    if(cargo.length>permanentSlots()+bag.slots){message.textContent="Libere espaço antes de trocar a bolsa.";return;}
    if(cargoBag)save.clothesOwned[cargoBag.id]=true;
    delete save.clothesOwned[bag.id];
    cargoBag=bag;
    saveDronePreview();
    message.textContent=bag.name+" equipada.";
    refreshCargo();
  });
  recharge.addEventListener("click",()=>{
    if(!(canOpenCargo()||canEquipDrone())||equipmentDrone!==0||battery>=maxBattery||!(player.reserve[energyItem]>=1))return;
    spendAmmo(energyItem,1);
    battery=Math.min(maxBattery,battery+maxBattery/10);
    saveDronePreview();
    refreshCargo();
  });
  unlockSlot.addEventListener("click",()=>{
    const price=slotPrices[slotUpgrades];
    if(!canEquipDrone()||equipmentDrone!==0||!previewDroneOwned[0]||!price||save.credits<price)return;
    save.credits-=price;
    slotUpgrades++;
    saveDronePreview();
    message.textContent="Espaço "+permanentSlots()+" liberado.";
    refreshCargo();
  });
  removeBag.addEventListener("click",()=>{
    if(!canEquipDrone()||!cargoBag)return;
    if(cargo.length>permanentSlots()){message.textContent="Libere os espaços extras antes de retirar a bolsa.";return;}
    if(packUsed()>=packCapacity()){message.textContent="Mochila do Roger cheia.";return;}
    save.clothesOwned[cargoBag.id]=true;
    cargoBag=null;
    saveDronePreview();
    message.textContent="Bolsa devolvida ao Roger.";
    refreshCargo();
  });
  equipImplant.addEventListener("click",()=>{
    if(!canEquipDrone()||droneImplantSlots[equipmentDrone])return;
    if(!implantChoice.options.length)return;
    const index=Number(implantChoice.value), item=player.bag[index];
    if(!IMP[item?.id])return;
    droneImplantSlots[equipmentDrone]=player.bag.splice(index,1)[0];
    recalcImplants();
    saveDronePreview();
    checkpoint("equipar implante no robô");
    refreshCargo();
  });
  removeImplant.addEventListener("click",()=>{
    if(!canEquipDrone())return;
    const item=droneImplantSlots[equipmentDrone];
    if(!item||(!item.legacy&&player.bag.length>=BAG_MAX))return;
    if(!item.legacy)player.bag.push(item);
    droneImplantSlots[equipmentDrone]=null;
    recalcImplants();
    saveDronePreview();
    checkpoint("retirar implante do robô");
    refreshCargo();
  });
  inventory.querySelector("[data-drone-equipment-close]").addEventListener("click",()=>inventory.close());
  const openDroneEquipment=index=>{
    if(!game.hub||game.menu!=="craft"||game.ctab!==3)return;
    equipmentDrone=index;workshopMode=true;message.textContent="";
    refreshCargo();inventory.showModal();
  };
  storeItem.addEventListener("click",()=>{
    if(!canOpenCargo()||itemChoice.value===""||cargo.length>=cargoCapacity())return;
    const index=Number(itemChoice.value);
    if(!player.pack[index])return;
    cargo.push(...player.pack.splice(index,1));
    saveDronePreview();
    message.textContent="Item guardado no robô.";
    refreshCargo();
  });
  window.addEventListener("keydown",event=>{
    if(inventory.open&&event.code==="Escape"){
      event.preventDefault();event.stopImmediatePropagation();inventory.close();return;
    }
    if(event.repeat||event.code!=="KeyV"||!isWorkshopDroneActive(0)&&!inventory.open||game.menu&&!inventory.open)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(inventory.open)inventory.close();
    else if(canOpenCargo()){equipmentDrone=0;workshopMode=false;message.textContent="";refreshCargo();inventory.showModal();}
    else toast("Chegue perto do robô bípede para abrir o inventário.");
  },true);
  function syncDroneStats(){
    const tier=world.cell?.tier ?? 0;
    const next=1500+tier*90;
    if(next!==maxHp){hp=hp/maxHp*next;maxHp=next;}
  }
  const respawn=respawnPlayer;
  respawnPlayer=function(){
    respawn();
    drone=null;
    attachDroneUi();
    placeDrone();
  };
  function repairDrone(){
    if(!previewDroneOwned[0]||game.menu!=="craft"||game.ctab!==3||hp>0||!atBase())return;
    if(matCount("sucata")<repairScrap){toast("Sucata insuficiente.");return;}
    takeMat("sucata",repairScrap);
    hp=maxHp;
    saveDronePreview();
    toast("Robô consertado.");
  }
  function attachDroneUi(){
    game.previewDroneEnabled=true;
    game.previewDroneRepair=repairDrone;
    game.previewDroneStatus=()=>({hp,maxHp,armor,repairScrap,battery,maxBattery,permanentSlots:permanentSlots()});
    game.previewDroneEquipment=openDroneEquipment;
    game.previewBipedWeapon=()=>({damage:weapon.dmg*robotDamageMultiplier(0),projectiles:3,interval:donor.delay*1.4/.8});
    game.previewDroneDrawEntry=drawDroneEntry;
    game.previewDroneDrawHub=(panelX,heroY)=>{
      if(!art||!isWorkshopDroneActive(0))return;
      art.portrait();
      const portraitSize=145, portraitX=panelX+118, portraitY=heroY-49;
      ctx.save();
      ctx.beginPath();
      ctx.rect(panelX+88,portraitY,66,137);
      ctx.clip();
      ctx.drawImage(art.image,portraitX-portraitSize/2,portraitY,portraitSize,portraitSize);
      ctx.restore();
      const status=hp>0?"Robô":"Robô quebrado";
      shadowTxt(status+" · "+Math.ceil(hp)+"/"+maxHp,portraitX,heroY+116,9,
        hp>0?"#ffe6ac":"#ffa38b","center",true,98);
    };
  }
  const donor=WDEF.minigun_inf, size=103, range=225;
  const weapon={...donor,id:"drone_bipede_teste",dmg:donor.dmg*.30};
  const active=()=>isWorkshopDroneActive(0)&&!inventory.open&&!game.inside&&!game.hub&&!game.paused&&!game.over&&!game.trans&&!game.menu&&!game.found&&!game.shop;
  const previousUpdate=update;
  function findSpace(x,y,radius){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6, px=x+Math.cos(a)*radius,py=y+Math.sin(a)*radius;
      if(px>25&&px<WORLD_W-25&&py>25&&py<WORLD_H-25&&walkable(px,py,14)&&losClear(x,y,px,py)) return {x:px,y:py};
    }
    return null;
  }
  function follow(dt){
    const gap=Math.hypot(player.x-drone.x,player.y-drone.y);
    if(gap>patrolRadius){
      const spot=findSpace(player.x,player.y,58);
      if(spot)Object.assign(drone,spot);
      drone.waypoint=null;
    }
    if(!drone.waypoint||game.time>=drone.patrolUntil||
       Math.hypot(drone.waypoint.x-player.x,drone.waypoint.y-player.y)>patrolRadius||
       Math.hypot(drone.waypoint.x-drone.x,drone.waypoint.y-drone.y)<8){
      for(let i=0;i<12;i++){
        const angle=(drone.patrolAngle||0)+i*Math.PI/6;
        const x=player.x+Math.cos(angle)*85,y=player.y+Math.sin(angle)*85;
        if(x<25||y<25||x>WORLD_W-25||y>WORLD_H-25||
           Math.hypot(x-drone.x,y-drone.y)<34||!walkable(x,y,14)||!losClear(drone.x,drone.y,x,y))continue;
        drone.waypoint={x,y};drone.patrolAngle=angle+1.7;drone.patrolUntil=game.time+2400;break;
      }
    }
    let moved=false;
    if(drone.waypoint){
      const dx=drone.waypoint.x-drone.x,dy=drone.waypoint.y-drone.y;
      const angle=Math.atan2(dy,dx),step=Math.min(Math.hypot(dx,dy),dt*.13);
      const x=drone.x+Math.cos(angle)*step,y=drone.y+Math.sin(angle)*step;
      if(walkable(x,y,12)&&Math.hypot(x-player.x,y-player.y)<=patrolRadius){
        Object.assign(drone,{x,y,body:angle,walk:drone.walk+step*.085});moved=step>0;
      }else drone.waypoint=null;
    }
    drone.blend+=(Number(moved)-drone.blend)*Math.min(1,dt/95);
  }
  function shoot(z, now){
    const aim=zCenter(z);
    drone.aim=Math.atan2(aim.y-drone.y,aim.x-drone.x);
    if(now<drone.nextShot)return;
    const offset=art.muzzle(drone.aim);
    const barrel={x:drone.x+offset.x*size,y:drone.y+offset.y*size};
    if(!losClear(drone.x,drone.y,barrel.x,barrel.y)||!losClear(barrel.x,barrel.y,aim.x,aim.y))return;
    const angle=Math.atan2(aim.y-barrel.y,aim.x-barrel.x);
    for(const variation of [-.045,0,.045]){
      const a=angle+variation;
      bullets.push({x:barrel.x,y:barrel.y,px:barrel.x,py:barrel.y,barrel,
        vx:Math.cos(a)*16,vy:Math.sin(a)*16,life:480,max:480,dmg:weapon.dmg*robotDamageMultiplier(0),hit:[],fx:weapon});
    }
    drone.nextShot=now+donor.delay*(1.4+.3*Math.sin(now*.001))/.8;
    drone.flashUntil=now+55;
    fmPlayNewShot({...donor,previewShotVolume:.72});
  }
  function placeDrone(){
    syncDroneStats();
    const room=game.inside||null;
    if(drone&&drone.cell===world.cell&&drone.room===room)return;
    const point=room ? {x:player.x+25,y:player.y} : findSpace(player.x,player.y,56);
    lastBiteAt=-Infinity;
    drone={...(point||{x:player.x+24,y:player.y}),cell:world.cell,room,body:player.angle,aim:player.angle,walk:0,blend:0,nextShot:0,flashUntil:0};
  }
  function takeZombieDamage(dt){
    for(const z of Zs()){
      if(!(z.hp>0)||z.dead||z.friendly||z.previewHarmless||z.stun>0)continue;
      if(Math.hypot(z.x-drone.x,z.y-drone.y)>zReach(z)+8||!losClear(z.x,z.y,drone.x,drone.y))continue;
      const due=bites.get(z)??game.time+Math.max(280,dt);
      if(game.time<due){bites.set(z,due);continue;}
      if(game.time-lastBiteAt<biteProtectionMs)continue;
      bites.set(z,game.time+Math.max(600,z.hitDelay||0));
      lastBiteAt=game.time;
      hp=Math.max(0,hp-z.dmg*(1-armor/100));
      if(!hp){toast("Robô quebrado. Conserte na Oficina.");break;}
    }
  }
  update=function(dt){
    const result=previousUpdate(dt);
    if(!art||game.over||game.trans)return result;
    placeDrone();
    if(!active()||hp<=0||battery<=0)return result;
    battery=Math.max(0,battery-dt);
    if(!battery){toast("Bateria do bípede descarregada.");return result;}
    follow(dt);
    takeZombieDamage(dt);
    if(hp<=0)return result;
    let target=null, nearest=range;
    for(const z of Zs()){
      if(!(z.hp>0)||z.dead||z.friendly)continue;
      const p=zCenter(z),distance=Math.hypot(p.x-drone.x,p.y-drone.y);
      if(distance>=nearest||!losClear(drone.x,drone.y,p.x,p.y))continue;
      target=z;nearest=distance;
    }
    if(target)shoot(target,game.time);
    else drone.aim=drone.body;
    return result;
  };
  function drawDroneEntry(){
    if(!art||!isWorkshopDroneActive(0)||!drone||drone.cell!==world.cell||drone.room!==(game.inside||null)||game.hub||game.over)return null;
    return {y:drone.y+.4,f:()=>{
      art.pose(drone.body,drone.aim,drone.walk,drone.blend);
      ctx.fillStyle="rgba(0,0,0,.3)";
      ellipse(drone.x+3,drone.y+4,16,9);
      ctx.drawImage(art.image,drone.x-art.offsetX*size,drone.y-art.offsetY*size,size,size);
      ctx.fillStyle="#211d15";ctx.fillRect(drone.x-20,drone.y-65,40,4);
      ctx.fillStyle="#84cd72";ctx.fillRect(drone.x-20,drone.y-65,40*hp/maxHp,4);
      txt(hp>0 ? Math.ceil(hp)+"/"+maxHp : "Quebrado",drone.x,drone.y-69,10,"#ffe6ac","center",true);
      ctx.fillStyle="#211d15";ctx.fillRect(drone.x-20,drone.y-77,40,4);
      ctx.fillStyle="#ffd264";ctx.fillRect(drone.x-20,drone.y-77,40*battery/maxBattery,4);
      if(!battery)txt("Sem bateria",drone.x,drone.y-82,10,"#ffe6ac","center",true);
      if(hp>0&&drone.flashUntil>game.time){
        const p=art.muzzle(drone.aim);
        drawMuzzleFlash(donor,drone.x+p.x*size,drone.y+p.y*size,drone.aim,drone.flashUntil-game.time);
      }
    }};
  };
  attachDroneUi();
  import("/robos-adm/drone-ingame.mjs").then(mod=>{art=mod.droneArt;}).catch(console.error);
}
installBipedCompanionPreview();

if (droneWorkshopMode||new URLSearchParams(location.search).has("buster")) {
  const dockOffset=32, dockDistance=35, capacity=10, cargo=[], searched=new WeakMap();
  const maxFuel=600000;
  const fuelItem="combustível", fuelPerCan=maxFuel/10;
  const weights=[["food",1900],["water",1400],["med",1200],["ammo",1600],["mat",1425],["vest",500],["1",900],["2",400],["3",230],["4",400],["implant",25],["blueprint",20]];
  const colors=["#eee6cf","#81dc83","#79baff","#d391ff","#ffcf61"];
  const labels={food:"Comida",water:"Água",med:"Remédios",ammo:"Munição",implant:"Implante"};
  let phase="launch", elapsed=0, x=0,y=0, angle=0, lift=0, target=null, frame=null, currentWorld=null, drag=null;
  let fuel=maxFuel, searchTime=0, waitingAtBase=false;
  const savedBuster=storedDronePreview.robots?.[1];
  if(savedBuster){
    if(Number.isFinite(savedBuster.fuel))fuel=clamp(savedBuster.fuel,0,maxFuel);
    if(Array.isArray(savedBuster.cargo))cargo.push(...savedBuster.cargo.slice(0,capacity));
  }
  dronePreviewState[1]=()=>({fuel,cargo,deliveries:busterDeliveries});
  dronePreviewStatus[1]=()=>{
    const percentage=Math.floor(100*fuel/maxFuel);
    const warning=cargo.length===capacity?"Inventário cheio":!fuel?"Sem combustível":percentage<=15?"Combustível baixo":"";
    return {detail:"Combustível "+percentage+"% · "+cargo.length+"/"+capacity+" itens",warning};
  };
  const findChance=Math.random()<.15?.2:.68;
  const dialog=document.createElement("dialog");
  dialog.style.cssText="width:min(460px,95vw);box-sizing:border-box;background:#171f18;color:#ffda84;border:1px solid #a18752;padding:12px 20px 20px;border-radius:10px";
  const slotGrid="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px";
  const slotStyle="box-sizing:border-box;width:100%;aspect-ratio:1;background:#222b20;border:1px solid #756b4d;border-radius:5px";
  dialog.innerHTML=`
    <h2 style="margin:0 0 8px">Inventário do Buster</h2>
    <div data-slots style="${slotGrid}"></div>
    <div style="${slotGrid};align-items:start;margin-top:10px">
      <div>
        <div style="font-size:12px;margin-bottom:5px">Implante do Buster</div>
        <div data-buster-implant role="img" aria-label="Encaixe de implante vazio" style="${slotStyle}"></div>
      </div>
      <span data-discard style="grid-column:span 2;border:1px dashed #a18752;padding:12px">Descarte</span>
      <div style="grid-column:span 2;display:grid;gap:5px">
        <span data-fuel-stock style="border:1px solid #756b4d;padding:12px"></span>
        <button type="button" data-refuel>Reabastecer</button>
      </div>
    </div>`;
  document.body.append(dialog);
  const discard=dialog.querySelector("[data-discard]");
  const fuelStock=dialog.querySelector("[data-fuel-stock]");
  const refuel=dialog.querySelector("[data-refuel]");
  function refreshFuel(){
    const stock=player.reserve[fuelItem]||0;
    const percent=Math.floor(100*fuel/maxFuel);
    fuelStock.textContent=stock>0?`⛽ ×${stock} · Tanque ${percent}%`:`Sem combustível · Tanque ${percent}%`;
    refuel.disabled=!near()||stock<1||fuel>=maxFuel;
  }
  refuel.addEventListener("click",()=>{
    if(!near()||!(player.reserve[fuelItem]>=1)||fuel>=maxFuel)return;
    player.reserve[fuelItem]--;
    fuel=Math.min(maxFuel,fuel+fuelPerCan);
    saveDronePreview();
    refreshFuel();
  });
  const notice=document.createElement("div");
  notice.setAttribute("role","status");
  notice.style.cssText="position:fixed;left:50%;bottom:12%;transform:translateX(-50%);background:#171f18;padding:8px 12px;border-radius:6px;z-index:50;pointer-events:none";
  notice.hidden=true;document.body.append(notice);
  let noticeTimer;
  function announce(message,color=colors[0]){
    notice.hidden=false;notice.style.color=color;notice.textContent=message;
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{notice.hidden=true},3500);
  }
  function near(){return !game.over&&(game.hub||(phase==="idle"&&!game.inside&&Math.hypot(x-player.x,y-player.y)<=dockDistance));}
  function dockAfterTransition(waitAtDoor){
    currentWorld=world;
    x=player.x+dockOffset;y=player.y;lift=23;target=null;elapsed=0;
    phase="idle";waitingAtBase=waitAtDoor;
  }
  const originalRespawn=respawnPlayer, originalLeaveHouse=leaveHouseNow;
  respawnPlayer=function(...args){
    const result=originalRespawn(...args);
    if(!game.hub){
      gotoCell(opCell(0),area=>doorFront(area.outposts[0]));
      enterHouse(world.outposts[0]);
    }
    attachBusterDraw();
    dockAfterTransition(false);
    return result;
  };
  leaveHouseNow=function(...args){
    const leavingBase=game.hub;
    const result=originalLeaveHouse(...args);
    if(leavingBase&&!game.inside)dockAfterTransition(true);
    return result;
  };
  function roll(){
    const zone=rowAt();
    const fx=robotImplantFx(1);
    const adjusted=weights.map(([kind,weight])=>{
      const bonus={vest:fx.armorFind,blueprint:(fx.blueprintFind||0)+(fx.miscBlueprintFind||0),implant:fx.implantLoot,mat:(fx.miscFind||0)+(fx.scavenger||0),food:fx.scavenger,water:fx.scavenger,med:fx.scavenger}[kind];
      return [kind,weight*robotStatMultiplier(Number(kind)?fx.hunter:bonus)];
    });
    const total=adjusted.reduce((sum,[,weight])=>sum+weight,0);
    let value=Math.random()*total;
    const [kind]=(adjusted.find(([,weight])=>(value-=weight)<0)||adjusted[0]);

    if(kind==="vest")return {...lootVest(zone),mcArmor:0};
    if(kind==="ammo"){
      const ammo=randomAmmoDrop(zone);
      return {type:"ammo",ammo,amt:Math.max(1,Math.round(lootAmt(REGULAR_LOOT.ammo)*AMMO[ammo].box*robotStatMultiplier(fx.ammoLoot)))};
    }
    if(kind==="blueprint"){
      const pool=Object.keys(MATS).filter(id=>MATS[id].blueprint && id !== "blueprint_drone_combate" && id !== "blueprint_destiny_dupla" && !id.includes("vulcao"));
      return pool.length?{type:"mat",id:pick(pool),amt:1}:null;
    }
    if(Number(kind)){
      const pool=Object.values(WDEF).filter(w=>w.rar===Number(kind)&&!w.noLoot&&!(w.credits>0)&&!w.id.includes("vingador"));
      return pool.length?{type:"weapon",inst:newInst(pick(pool).id)}:null;
    }
    return lootEntry(kind,REGULAR_LOOT,"comum",zone);
  }
  function nameOf(e){return WDEF[e.inst?.id]?.name||MATS[e.id]?.name||(e.type==="vest"?VESTS[e.idx]?.name:labels[e.type])||"Suprimentos";}
  function colorOf(e){return colors[WDEF[e.inst?.id]?.rar??MATS[e.id]?.rar??VESTS[e.idx]?.rar??(e.type==="implant"?3:0)]||colors[0];}
  function collect(e){
    if(e.type==="weapon")return addWeapon(e.inst);
    if(e.type==="mat")return addMat(e.id,e.amt,player.pack,PACK_MAX,true);
    if(e.type==="vest")return collectVestLoot(e);
    if(e.type==="food"||e.type==="water"||e.type==="med"){
      if(!(player[e.type]>0)&&packUsed()>=packCapacity())return false;
      if(e.type==="food")addFood(e.q||"comum",e.amt);
      else player[e.type]+=e.amt;
      return true;
    }
    if(e.type==="ammo"){
      e.amt-=addAmmo(e.ammo,e.amt);
      return e.amt===0;
    }
    if(e.type==="implant"&&player.bag.length<BAG_MAX){player.bag.push(e.im);return true;}
    return false;
  }
  function refresh(){
    const implant=dialog.querySelector("[data-buster-implant]");
    implant.replaceChildren();
    const module=robotImplantDef(1);
    if(module){
      const icon=new Image(42,42);
      icon.src=module.art;icon.alt="";
      implant.append(icon);
    }
    implant.setAttribute("aria-label",module?module.name:"Encaixe de implante vazio");
    refreshFuel();
    const slots=dialog.querySelector("[data-slots]");
    slots.replaceChildren();
    for(let i=0;i<capacity;i++){
      const item=cargo[i], button=document.createElement("button");
      button.style.cssText=slotStyle;
      button.disabled=!item;button.draggable=!!item;
      if(item){
        button.textContent=nameOf(item);button.style.color=colorOf(item);
        button.addEventListener("click",()=>{
          if(!near())return;
          if(collect(item)) {
            cargo.splice(i,1);
            const previousTier = busterMastery();
            busterDeliveries++;
            if (busterMastery() !== previousTier) recalcImplants();
            saveDronePreview();
            checkpoint("entrega de saque do Buster");
          } else {
            announce("Abra espaço na mochila do Roger.");
            saveDronePreview();
          }
          refresh();
        });
        button.addEventListener("dragstart",event=>{drag=item;event.dataTransfer.setData("text/plain",nameOf(item));});
        button.addEventListener("dragend",()=>{drag=null;});
      }
      slots.append(button);
    }
  }
  discard.addEventListener("dragover",event=>{if(near()&&drag)event.preventDefault();});
  discard.addEventListener("drop",event=>{
    event.preventDefault();
    if(!near()||!cargo.includes(drag))return;
    cargo.splice(cargo.indexOf(drag),1);drag=null;saveDronePreview();refresh();
  });
  dialog.addEventListener("close",()=>{drag=null;});
  window.addEventListener("keydown",event=>{
    if(!frame||!isWorkshopDroneActive(1)||game.menu||event.repeat||!["Digit4","Numpad4","KeyV"].includes(event.code))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.code==="KeyV"){
      if(dialog.open)dialog.close();
      else if(near()){refresh();dialog.showModal();}
      else announce("O Buster está longe. Aperte 4 para chamá-lo.");
    }else if(!dialog.open&&!game.hub&&!game.inside){
      if(near()){
        if(!fuel){announce("Buster sem gasolina. Reabasteça pelo inventário.");return;}
        if(cargo.length>=capacity){announce("Inventário cheio. Libere um espaço antes da busca.");return;}
        waitingAtBase=false;phase="launch";elapsed=0;target=null;
      }else if(phase!=="return"&&phase!=="arrive"){
        waitingAtBase=false;phase="return";
      }
    }
  },true);
  const oldUpdate=update;
  function flyTo(tx,ty,dt){
    const distance=Math.hypot(tx-x,ty-y);
    if(distance<8)return true;
    angle=Math.atan2(ty-y,tx-x);
    const step=Math.min(distance,dt*.42);
    x+=Math.cos(angle)*step;y+=Math.sin(angle)*step;
    return false;
  }
  update=function(dt){
    const result=oldUpdate(dt);
    if(!frame||!isWorkshopDroneActive(1)||game.hub||game.menu||game.over||game.trans||dialog.open)return result;
    const outsideRoger=game.inside?game.exitPos:player;
    if(currentWorld!==world){
      const returning=currentWorld&&phase!=="idle";
      currentWorld=world;target=null;elapsed=0;
      waitingAtBase=false;
      x=outsideRoger.x+(returning?180:dockOffset);y=outsideRoger.y;lift=returning?46:0;
      if(returning)phase="return";
    }
    elapsed+=dt;
    if(phase==="launch"){
      lift=23*Math.min(1,elapsed/650);
      if(elapsed>=650){phase="search";elapsed=0;}
    }else if(phase==="search"){
      fuel=Math.max(0,fuel-dt);
      searchTime+=dt;
      if(target?.opened)target=null;
      target??=world.lootList.find(spot=>spot.table&&["comum","car","trash"].includes(spot.table)&&!spot.opened&&spot.searchable!==false&&!searched.has(spot)&&Math.hypot(spot.x-outsideRoger.x,spot.y-outsideRoger.y)>100);
      if(target&&flyTo(target.x,target.y,dt)&&searchTime>=busterMastery().seconds*1000/Math.max(.1,robotStatMultiplier(robotImplantFx(1).searchSpeed))){
        target.opened=true;
        target.openedAt=game.time;
        searched.set(target,target.openedAt);target=null;searchTime=0;
        const item=Math.random()<Math.min(1,findChance*robotStatMultiplier(robotImplantFx(1).lootSpots))?roll():null;
        if(item){
          cargo.push(item);
          saveDronePreview();
          announce("Buster achou: "+nameOf(item),colorOf(item));
        }
      }
      if(cargo.length>=capacity||fuel===0)phase="return";
    }else if(phase==="return"){
      lift=Math.min(46,lift+dt*.045);
      if(flyTo(outsideRoger.x+dockOffset,outsideRoger.y,dt)){
        phase="arrive";elapsed=0;target=null;
      }
    }else if(phase==="arrive"){
      flyTo(outsideRoger.x+dockOffset,outsideRoger.y,dt);
      lift=Math.max(23,lift-dt*.045);
      if(lift===23&&Math.hypot(x-outsideRoger.x-dockOffset,y-outsideRoger.y)<8)phase="idle";
    }else if(phase==="idle"&&!waitingAtBase){x=outsideRoger.x+dockOffset;y=outsideRoger.y;}
    return result;
  };
  function drawBusterOutside(){
    if(!frame||!isWorkshopDroneActive(1)||currentWorld!==world||game.inside||game.over||game.hub)return null;
      let closest=null, closestDistance=65;
      for(const spot of world.loot.query(player.x-65,player.y-65,player.x+65,player.y+65)){
        if(!spot.opened||searched.get(spot)!==spot.openedAt)continue;
        const distance=Math.hypot(spot.x+spot.w/2-player.x,spot.y+spot.h/2-player.y);
        if(distance<closestDistance){closest=spot;closestDistance=distance;}
      }
      if(closest)txt("Saqueado pelo Buster",closest.x+closest.w/2,closest.y-12,12,"#ffe6ac","center",true);
      const bob=phase==="idle"?Math.sin(performance.now()*.005)*2:0;
      ctx.drawImage(frame(angle,performance.now()),x-33,y-40-lift+bob,66,66);
      ctx.fillStyle="#211d15";ctx.fillRect(x-25,y-43-lift,50,6);
      ctx.fillStyle=fuel<60000?"#ef855d":"#ffcc6a";
      ctx.fillRect(x-24,y-42-lift,48*fuel/maxFuel,4);
      const seconds=Math.ceil(fuel/1000);
      const timer=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
      txt(timer,x,y-48-lift,11,"#ffe6ac","center",true);
      if(phase==="idle"&&(cargo.length===capacity||!fuel))
        txt(cargo.length===capacity?"Inventário cheio":"Sem gasolina",x,y-62-lift,12,"#ffda84","center",true);
  }
  function drawBusterInBase(){
    if(!frame||!isWorkshopDroneActive(1))return;
    const px=207;
    ctx.drawImage(frame(Math.PI/2,performance.now(),true),px-47,277,94,94);
    txt("Buster · "+Math.floor(100*fuel/maxFuel)+"% gasolina",px-12,376,10,"#ffe6ac","center",true);
  }
  function attachBusterDraw(){
    game.previewFlyingCompanionDraw=drawBusterOutside;
    game.previewFlyingCompanionDrawHub=drawBusterInBase;
  }
  attachBusterDraw();
  if(!droneWorkshopMode){
    const restore=game.restoring;game.restoring=true;
    try {gotoCell(cellAt(34,0),{x:MID_X,y:MID_Y});game.hub=false;game.menu=null;}
    finally {game.restoring=restore;}
  }
  import("/robos-adm/buster-ingame-art.mjs").then(mod=>{
    frame=mod.busterFrame;
    if(!droneWorkshopMode)announce("Buster pronto · 4 chama · V abre o inventário");

  }).catch(error=>{console.error(error);announce("O modelo do Buster não carregou.");});
}

const sciFiDroneSpecs=Object.freeze({damageMultiplier:3, cadenceMultiplier:1.15, burstGap:420, burst:3, ammoType:".50", roundsPerShot:2, stack:30, slots:3, maxFuel:600000, damageXpMultiplier:.6});
if (droneWorkshopMode||new URLSearchParams(location.search).has("drone-combate")) {
  const donor=WDEF.ak47, {ammoType,maxFuel,stack,slots,burstGap}=sciFiDroneSpecs, fuelType="combustível";
  const ammo=Array(slots).fill(stack);
  const droneScale=.7, spriteSize=78*droneScale;
  const weapon={...donor,dmg:donor.dmg*sciFiDroneSpecs.damageMultiplier,damageXpMultiplier:sciFiDroneSpecs.damageXpMultiplier,ammo:ammoType,previewShotVolume:.45};
  let fuel=maxFuel,art=null,drone=null,nextShot=0,flashUntil=0,burst=0,target=null,returning=false;
  const savedCombat=storedDronePreview.robots?.[2];
  if(savedCombat){
    if(Number.isFinite(savedCombat.fuel))fuel=clamp(savedCombat.fuel,0,maxFuel);
    if(Array.isArray(savedCombat.ammo))for(let i=0;i<ammo.length;i++)ammo[i]=clamp(Math.floor(savedCombat.ammo[i]||0),0,stack);
  }
  dronePreviewState[2]=()=>({fuel,ammo});
  dronePreviewStatus[2]=()=>{
    const percentage=Math.floor(100*fuel/maxFuel), rounds=ammoTotal();
    const warning=!fuel?"Sem combustível":rounds<2?"Sem munição":percentage<=15?"Combustível baixo":rounds<=12?"Munição baixa":"";
    return {detail:"Combustível "+percentage+"% · "+rounds+" munições .50",warning};
  };
  const dialog=document.createElement("dialog");
  dialog.style.cssText="width:min(480px,93vw);padding:16px;background:#171f18;color:#ffda84;border:1px solid #a18752;border-radius:9px";
  dialog.innerHTML='<h2 style="margin:0 0 10px">Drone de combate</h2><div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px" data-slots></div><div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:12px"><div><div data-ammo></div><button type="button" data-load>Abastecer .50</button></div><div><div data-fuel></div><button type="button" data-refuel>Reabastecer</button></div></div>';
  document.body.append(dialog);
  const ammoStock=dialog.querySelector("[data-ammo]"),fuelStock=dialog.querySelector("[data-fuel]");
  const refill=dialog.querySelector("[data-refuel]"),reload=dialog.querySelector("[data-load]");
  const cells=Array.from({length:4},()=>{
    const cell=document.createElement("div");
    cell.style.cssText="display:grid;place-content:center;text-align:center;aspect-ratio:1;border:1px solid #756b4d;border-radius:5px;background:#222b20";
    dialog.querySelector("[data-slots]").append(cell);
    return cell;
  });
  cells[3].textContent="Implante · vazio";
  function ammoTotal(){return ammo.reduce((sum,amount)=>sum+amount,0);}
  function canOpen(){return art&&!game.over&&(game.hub||(!game.inside&&drone&&Math.hypot(player.x-drone.x,player.y-drone.y)<105));}
  function refresh(){
    ammo.forEach((amount,i)=>{cells[i].textContent=".50 · "+amount+"/"+stack;});
    cells[3].replaceChildren();
    const module=robotImplantDef(2);
    if(module){
      const icon=new Image(42,42);
      icon.src=module.art;icon.alt=module.name;
      cells[3].append(icon);
    }else cells[3].textContent="Implante · vazio";
    ammoStock.textContent="Mochila .50 · "+(player.reserve[ammoType]||0);
    fuelStock.textContent="⛽ ×"+(player.reserve[fuelType]||0)+" · Tanque "+Math.floor(100*fuel/maxFuel)+"%";
    reload.disabled=ammoTotal()===stack*ammo.length||!(player.reserve[ammoType]>0);
    refill.disabled=fuel>=maxFuel||!(player.reserve[fuelType]>0);
  }
  reload.addEventListener("click",()=>{
    if(!canOpen())return;
    for(let i=0;i<ammo.length;i++){
      const load=Math.min(stack-ammo[i],player.reserve[ammoType]||0);
      ammo[i]+=load;player.reserve[ammoType]-=load;
    }
    saveDronePreview();
    refresh();
  });
  refill.addEventListener("click",()=>{
    if(!canOpen()||fuel>=maxFuel||!(player.reserve[fuelType]>0))return;
    player.reserve[fuelType]--;
    fuel=Math.min(maxFuel,fuel+maxFuel/10);
    saveDronePreview();
    refresh();
  });
  window.addEventListener("keydown",event=>{
    if(event.code!=="KeyV"||event.repeat||!isWorkshopDroneActive(2)||game.menu)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(dialog.open)dialog.close();
    else if(canOpen()){refresh();dialog.showModal();}
    else toast("Aguarde o drone voltar para abrir o inventário.");
  },true);
  function place(x,y){
    drone={world,x,y,angle:player.angle};
    nextShot=0;flashUntil=0;burst=0;target=null;returning=false;
  }
  const oldRespawn=respawnPlayer,oldLeave=leaveHouseNow,oldUpdate=update;
  respawnPlayer=function(...args){
    const result=oldRespawn(...args);
    if(!game.hub){
      gotoCell(opCell(0),area=>doorFront(area.outposts[0]));
      enterHouse(world.outposts[0]);
    }
    if(game.hub&&game.exitPos)place(game.exitPos.x+46,game.exitPos.y);
    else place(player.x+46,player.y);
    attachDraw();
    return result;
  };
  leaveHouseNow=function(...args){
    const base=game.hub;
    const result=oldLeave(...args);
    if(base&&!game.inside)place(player.x+46,player.y);
    return result;
  };
  function moveTo(x,y,dt){
    const d=Math.hypot(x-drone.x,y-drone.y);
    if(d<1)return;
    const step=Math.min(1,dt*.2/d);
    drone.x+= (x-drone.x)*step;drone.y+=(y-drone.y)*step;
  }
  function barrels(angle){
    return [-11,11].map(side=>({
      x:drone.x+(Math.cos(angle)*20-Math.sin(angle)*side)*droneScale,
      y:drone.y+(Math.sin(angle)*20+Math.cos(angle)*side)*droneScale
    }));
  }
  function shoot(aim){
    const angle=drone.angle, muzzles=barrels(angle);
    if(muzzles.some(m=>!losClear(drone.x,drone.y,m.x,m.y)||!losClear(m.x,m.y,aim.x,aim.y)))return;
    for(const m of muzzles){
      const index=ammo.findIndex(amount=>amount>0);
      ammo[index]--;
      bullets.push({x:m.x,y:m.y,px:m.x,py:m.y,barrel:m,
        vx:Math.cos(angle)*18,vy:Math.sin(angle)*18,life:155,max:155,dmg:weapon.dmg*robotDamageMultiplier(2),hit:[],fx:weapon});
    }
    burst=(burst+1)%sciFiDroneSpecs.burst;
    nextShot=game.time+(burst?donor.delay:burstGap)/sciFiDroneSpecs.cadenceMultiplier;
    flashUntil=game.time+55;
    fmPlayNewShot(weapon);
  }
  update=function(dt){
    const result=oldUpdate(dt);
    wave.hidden=!adminDroneTrial||!isWorkshopDroneActive(2)||game.hub||!!game.inside;
    if(!art||!isWorkshopDroneActive(2)||game.inside||game.hub||game.over||game.trans||game.menu||game.paused||dialog.open)return result;
    if(!drone||drone.world!==world)place(player.x+46,player.y);
    fuel=Math.max(0,fuel-dt);
    const home={x:player.x+46,y:player.y-12};
    if(returning&&Math.hypot(drone.x-home.x,drone.y-home.y)<14)returning=false;
    if(target&&(!(target.hp>0)||target.dead||Math.hypot(target.x-player.x,target.y-player.y)>295||!fuel||ammoTotal()<2)){
      target=null;returning=true;
    }
    if(!target&&!returning&&fuel&&ammoTotal()>=2){
      let nearest=250;
      for(const z of Zs()){
        const distance=Math.hypot(z.x-player.x,z.y-player.y);
        if(z.hp>0&&!z.dead&&!z.friendly&&distance<nearest&&losClear(drone.x,drone.y,z.x,z.y)){
          target=z;nearest=distance;
        }
      }
    }
    if(!target){
      const dx=home.x-drone.x,dy=home.y-drone.y;
      if(Math.hypot(dx,dy)>3){
        const turn=Math.atan2(dy,dx)-drone.angle;
        drone.angle+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt/90);
      }
      moveTo(home.x,home.y,dt);
      return result;
    }
    const aim=zCenter(target);
    let dx=aim.x-drone.x,dy=aim.y-drone.y,distance=Math.hypot(dx,dy);
    const bearing=distance>1?Math.atan2(dy,dx):drone.angle;
    const goalX=aim.x-Math.cos(bearing)*83,goalY=aim.y-Math.sin(bearing)*83;
    if(losClear(drone.x,drone.y,goalX,goalY))moveTo(goalX,goalY,dt);
    dx=aim.x-drone.x;dy=aim.y-drone.y;distance=Math.hypot(dx,dy);
    const error=Math.atan2(Math.sin(Math.atan2(dy,dx)-drone.angle),Math.cos(Math.atan2(dy,dx)-drone.angle));
    drone.angle+=error*Math.min(1,dt/90);
    if(distance>=63&&distance<=115&&Math.abs(error)<.065&&game.time>=nextShot)shoot(aim);
    return result;
  };
  function attachDraw(){
    game.previewCombatDroneDraw=()=>{
      if(!art||!isWorkshopDroneActive(2)||!drone||drone.world!==world||game.inside||game.over)return;
      const bob=fuel?Math.sin(game.time*.007)*3:0;
      const active=game.time<flashUntil;
      const height=fuel?27+bob:10;
      ctx.drawImage(art(drone.angle,active),drone.x-spriteSize/2,drone.y-spriteSize/2-height,spriteSize,spriteSize);
      ctx.fillStyle="#211d15";ctx.fillRect(drone.x-25,drone.y-42-height,50,6);
      ctx.fillStyle="#ffcc6a";ctx.fillRect(drone.x-24,drone.y-41-height,48*fuel/maxFuel,4);
      if(!fuel||ammoTotal()<2)txt(!fuel?"Sem combustível":"Sem munição .50",drone.x,drone.y-48-height,11,"#ffe6ac","center",true);
    };
  }
  attachDraw();
  if(!droneWorkshopMode){
    const restore=game.restoring;game.restoring=true;
    try{gotoCell(cellAt(34,0),{x:MID_X,y:MID_Y});game.hub=false;game.menu=null;}
    finally{game.restoring=restore;}
  }

  const wave=document.createElement("button");
  wave.textContent="Invocar zumbis de teste";
  wave.style.cssText="position:fixed;right:15px;bottom:52px;z-index:20;padding:10px;background:#25291f;color:#ffdf9a;border:1px solid #b48b50;border-radius:6px";
  wave.disabled=true;
  wave.addEventListener("click",()=>{
    if(!adminDroneTrial||game.inside||game.over)return;
    let count=0;
    for(let i=0;i<24&&count<4;i++){
      const a=i*Math.PI/12,x=player.x+Math.cos(a)*155,y=player.y+Math.sin(a)*155;
      if(!walkable(x,y,18)||!losClear(player.x,player.y,x,y)||Zs().some(z=>z.hp>0&&Math.hypot(x-z.x,y-z.y)<30))continue;
      const z=makeZombie(x,y,pickZType(game.area),game.area);
      zombies.push(z);alertZombie(z);count++;
    }
    if(count)toast(count+" zumbis de teste próximos");
  });

  import("/robos-adm/sci-fi-drone-ingame-art.mjs").then(mod=>{
    art=mod.combatDroneFrame;wave.disabled=false;
    if(!droneWorkshopMode)toast("Drone de combate pronto · V abre o inventário");
  }).catch(error=>{console.error(error);toast("O modelo do drone não abriu.");});
}

if (droneWorkshopMode&&game.previewDroneEnabled) {
  const names=["Robô bípede","Buster","Drone de combate"];
  const roles=["Grind e suporte terrestre","Saque mais eficiente","Suporte aéreo contra zumbis"];
  const portraits=[];
  let selected=adminDroneTrial&&!droneCraftDemo?0:2;
  const format=(value,digits=0)=>value.toLocaleString("pt-BR",{maximumFractionDigits:digits});
  const shopProducts=[
    {id:0,price:8500,description:"Companheiro terrestre para grind e suporte. Usa células de energia."},
    {id:1,price:8700,description:"Companheiro de saque com dez espaços. Usa combustível."}
  ];
  const scrapPartsId="pecas_sucata";
  MATS[scrapPartsId]={name:"Peças de sucata",price:0};
  const combatRecipe={blueprint_drone_combate:4,nucleo:120,sucata:450,peca_ignicao:10,pecas:100};
  const combatCraftPrice=10000000;
  function craftCombatDrone(){
    if(!game.hub||game.menu!=="craft"||game.ctab!==3||previewDroneOwned[2]||game.updateSaving||game.marketBusy)return;
    if(!hasMats(combatRecipe)){toast("Materiais insuficientes para fabricar o drone.");return;}
    if(game.money<combatCraftPrice){toast("Dinheiro insuficiente na mochila.");return;}
    for(const [id,qty] of Object.entries(combatRecipe))takeMat(id,qty);
    game.money-=combatCraftPrice;
    previewDroneOwned[2]=true;
    saveDronePreview();
    sfx.buy();
    checkpoint("fabricação do Drone de Combate");
    toast("Drone de combate fabricado. Equipe na Oficina.");
  }

  game.previewDroneWorkshopKey=key=>{
    if(key==="w"||key==="arrowup")selected=(selected+names.length-1)%names.length;
    if(key==="s"||key==="arrowdown")selected=(selected+1)%names.length;
    if(key==="enter"&&selected===0)game.previewDroneRepair();
    if(key==="enter"&&selected===2&&!previewDroneOwned[2])craftCombatDrone();
  };
  function portrait(index,x,y,size){
    const image=portraits[index]?.();
    if(image)ctx.drawImage(image,x,y,size,size);
  }
  {
    game.previewDroneShopRows=()=>shopProducts.map(product=>({...product,kind:"drone",title:names[product.id],
      currency:"credits",owned:previewDroneOwned[product.id],equipped:workshopEquippedDrone===product.id}));
    game.previewDroneShopArt=(id,x,y,size)=>portrait(id,x-size/2,y-size/2,size);
    game.previewBuyDrone=async id=>{
      const product=shopProducts.find(item=>item.id===id);
      if(game.menu!=="creditshop"||game.shop||!atBase()||!product||previewDroneOwned[id]||game.marketBusy||game.updateSaving)return;
      if(save.credits<product.price){toast("Créditos insuficientes.");return;}
      save.credits-=product.price;
      previewDroneOwned[id]=true;
      saveDronePreview();
      const confirmed = checkpoint("compra de robô");
      game.marketBusy = true;
      try {
        if (!await confirmed) {
          previewDroneOwned[id]=false;
          save.credits+=product.price;
          saveDronePreview();
          return;
        }
      } finally {
        game.marketBusy = false;
      }
      sfx.buy();
      toast(names[id]+" adquirido. Equipe na Oficina.");
    };

  }
  const busterHelp = document.createElement("dialog");
  busterHelp.setAttribute("aria-labelledby", "buster-help-title");
  busterHelp.style.cssText = "max-width:min(520px,90vw);max-height:85vh;overflow:auto;padding:24px;border:1px solid #b58a52;border-radius:10px;background:#1b2119;color:#f6e6cb;font:15px/1.5 system-ui";
  busterHelp.innerHTML = `
    <h2 id="buster-help-title">Buster</h2>
    <p>Drone de saque sem armamento. Vasculha pontos externos por conta própria e carrega até 10 itens.</p>
    <ul>
      <li>Use <kbd>4</kbd> para mandar buscar ou chamar de volta. Use <kbd>V</kbd> para abrir o inventário quando ele estiver perto.</li>
      <li>O tanque cheio dura até 10 minutos de busca. Cada unidade de combustível repõe 10%.</li>
      <li>Sem implante, cada tentativa leva pelo menos 50 segundos, contando o voo até o local. Uma tentativa pode terminar sem item.</li>
    </ul>
    <h3>Maestria</h3>
    <p data-buster-mastery></p>
    <ul>
      <li>250 achados entregues · tentativa em 45 s · compartilha 25% do bônus do implante.</li>
      <li>750 achados entregues · tentativa em 40 s · o jogador recebe <strong>50% do bônus do implante equipado no Buster</strong>.</li>
      <li>1.500 achados entregues · tentativa em 35 s · compartilha 70% do bônus.</li>
    </ul>
    <p>A busca mais rápida vale para o Buster. O jogador recebe a fração do implante atual enquanto o Buster estiver equipado. Ao trocar o implante, o novo bônus substitui o anterior.</p>
    <form method="dialog"><button type="submit" autofocus>Fechar</button></form>`;
  busterHelp.addEventListener("keydown", event => event.stopPropagation());
  document.body.append(busterHelp);

  game.previewDroneWorkshopDraw=()=>{
    names.forEach((name,index)=>{
      const y=130+index*114;
      rowBox(40,y,293,103,index===selected);
      regClick(40,y,293,103,()=>{selected=index;});
      portrait(index,43,y+3,96);
      if(index===1) {
        ctx.fillStyle="#a72b30";
        rr(294,y+10,26,26,13);ctx.fill();
        txt("?",307,y+29,17,"#fff0e8","center",true);
        regClick(294,y+10,26,26,()=>{
          if (busterHelp.open) return;
          const tier = busterMastery();
          const next = busterMasteryTiers.find(entry => entry.items > busterDeliveries);
          busterHelp.querySelector("[data-buster-mastery]").textContent =
            format(busterDeliveries) + " achados entregues · " + tier.share + "% do bônus do implante" +
            (next ? " · Próximo marco em " + format(next.items) + " achados." : " · Maestria máxima.");
          busterHelp.showModal();
        });
      }
      const equipped=index===workshopEquippedDrone;
      txt(name,144,y+36,17,index===selected?"#ffd96a":"#e5e0c8","left",false,175);
      if(equipped)txt("Equipado",144,y+58,13,"#8fd796","left",false,175);
      txt(roles[index],144,y+(equipped?78:61),13,"#c2bc9f","left",false,175);
    });
    ctx.fillStyle="rgba(10,14,9,.58)";rr(355,130,561,382,9);ctx.fill();
    portrait(selected,370,140,144);
    txt(names[selected],523,165,25,"#ffd96a");
    txt(roles[selected],523,190,15,"#c2bc9f");
    if(!previewDroneOwned[selected]){
      if(selected===2){
        txt("Materiais",370,300,14,"#ffd96a");
        Object.entries(combatRecipe).forEach(([id,qty],index)=>{
          const y=314+index*24, have=matCount(id);
          txt(MATS[id].name,370,y,11,"#e5e0c8","left",false,143);
          txt(format(have)+"/"+format(qty),370,y+13,11,have>=qty?"#8fd796":"#f28a77");
        });
        txt("Custo · "+bankMoney(combatCraftPrice),370,445,11,game.money>=combatCraftPrice?"#8fd796":"#f28a77","left",false,143);
      }else txtWrap("Loja de Créditos · "+format(shopProducts[selected].price)+" cr",370,340,13,"#ffd96a",140,17,3);
    }
    let rows;
    if(selected===0){
      const {damage,projectiles,interval}=game.previewBipedWeapon();
      const {hp,maxHp,armor,repairScrap,battery,maxBattery,permanentSlots}=game.previewDroneStatus();
      const scrap=matCount("sucata");
      rows=[
        "Disparo automático · "+projectiles+" projéteis por rajada",
        "Munição infinita",
        "Dano base · "+format(damage,2)+" por projétil",
        "DPS teórico médio · "+format(damage*projectiles*1000/interval,1),
        "Intervalo médio · "+format(interval)+" ms",
        "Vida · "+Math.ceil(hp)+"/"+maxHp+"  ·  Armadura "+armor+"%",
        "Conserto · "+scrap+"/"+repairScrap+" sucatas",
        permanentSlots+"/20 slots permanentes e bolsa · Bateria "+Math.floor(100*battery/maxBattery)+"%",
        "Implante indicado · dano"
      ];
      btn(508,461,195,36,"Consertar (Enter)",game.previewDroneRepair,true,!previewDroneOwned[0]||hp>0||scrap<repairScrap);
    }else if(selected===1){
      rows=[
        "Drone de saque · sem armamento",
        "Munição · nenhuma",
        "Dano e DPS · não se aplicam",
        "10 slots de saque e 1 de implante",
        "Tanque · 10 min de busca",
        "Reabastecimento · 10% por unidade",
        "Implante indicado · busca mais rápida"
      ];
    }else{
      const spec=sciFiDroneSpecs, rifle=WDEF.ak47;
      const damage=rifle.dmg*spec.damageMultiplier*robotDamageMultiplier(2);
      const period=((spec.burst-1)*rifle.delay+spec.burstGap)/spec.cadenceMultiplier;
      rows=[
        "Rajada de "+spec.burst+" disparos · dois bocais",
        "Munição "+spec.ammoType+" · "+spec.roundsPerShot+" por disparo duplo",
        "Dano base · "+format(damage)+" por projétil · "+format(damage*spec.roundsPerShot)+" por disparo duplo",
        "DPS teórico · "+format(damage*spec.roundsPerShot*spec.burst*1000/period,1),
        "Intervalo · "+format(rifle.delay/spec.cadenceMultiplier)+" ms · pausa "+format(spec.burstGap/spec.cadenceMultiplier)+" ms",
        spec.slots+" slots de munição · "+(spec.slots*spec.stack)+" no total · 1 encaixe de implante",
        "Tanque · "+spec.maxFuel/60000+" min · XP por dano "+Math.round(spec.damageXpMultiplier*100)+"%",
        "Implante indicado · dano"
      ];
    }
    rows.forEach((line,index)=>txt(line,523,218+index*29,14,"#e5e0c8","left",false,380));
    const ownsSelected=previewDroneOwned[selected];
    const action=ownsSelected?(selected===workshopEquippedDrone?"Equipado":"Equipar robô"):selected===2?"Fabricar":"Comprar";
    btn(370,461,128,36,action,()=>{
      if(!ownsSelected){
        if(selected===2){craftCombatDrone();return;}
        openCreditShop();creditShopSelectSection("drones");game.creditCur=selected;
        return;
      }
      if(game.marketBusy||game.updateSaving)return;
      workshopEquippedDrone=selected;
      recalcImplants();
      saveDronePreview();
      checkpoint("equipar robô");
    },true,selected===workshopEquippedDrone||!ownsSelected&&selected===2&&(!hasMats(combatRecipe)||game.money<combatCraftPrice));
    btn(718,461,178,36,"Acessórios",()=>game.previewDroneEquipment(selected),true,!ownsSelected);
  };
  import("/robos-adm/drone-ingame.mjs").then(({droneArt})=>{
    portraits[0]=()=>{droneArt.portrait();return droneArt.image;};
  }).catch(console.error);
  import("/robos-adm/buster-ingame-art.mjs").then(({busterFrame})=>{
    portraits[1]=()=>busterFrame(Math.PI/2,performance.now(),true);
  }).catch(console.error);
  import("/robos-adm/sci-fi-drone-ingame-art.mjs").then(({combatDroneFrame})=>{
    portraits[2]=()=>combatDroneFrame(0,false,true);
  }).catch(console.error);

  const savedRoger=storedDronePreview.roger;
  if(savedRoger){
    if(Array.isArray(savedRoger.pack))player.pack=savedRoger.pack;
    for(const key of ["Célula de Energia","combustível",".50"]){
      if(Number.isFinite(savedRoger.reserve?.[key]))player.reserve[key]=Math.max(0,Math.floor(savedRoger.reserve[key]));
    }
    if(Array.isArray(savedRoger.ownedBags)){
      for(const bag of fmBackpacks){
        if(savedRoger.ownedBags.includes(bag.id))save.clothesOwned[bag.id]=true;
        else delete save.clothesOwned[bag.id];
      }
    }
  }
  if(droneCraftDemo&&!savedRoger){
    game.money=combatCraftPrice;
    for(const [id,qty] of Object.entries(combatRecipe))addMat(id,Math.max(0,qty-matCount(id)));
  }
  let previousWarning="";
  function notifyCompanionWarning(){
    const status=dronePreviewStatus[workshopEquippedDrone]?.();
    if(!status||game.hub||game.menu||game.over||document.querySelector("dialog[open]"))return;
    const warning=status.warning?names[workshopEquippedDrone]+" · "+status.warning:"";
    if(warning&&warning!==previousWarning)toast(warning);
    previousWarning=warning;
  }
  notifyCompanionWarning();
  setInterval(notifyCompanionWarning,300);
  recalcImplants();
  setInterval(saveDronePreview,5000);
  window.addEventListener("pagehide",saveDronePreview);
}

}
