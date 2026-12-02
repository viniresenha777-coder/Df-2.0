"use strict";

// M134G: rob762x51, Freesound #165042, CC0.
const previousInfernalShot = sfx.shot;
let infernalBuffer, infernalLoad, infernalVoice, infernalRelease;
const weaponShotFiles = {
  shotgun: "escopeta-184418.mp3",
  rifle: "vingador-369782.mp3",
  thunder: "trovao-505113.wav",
  crossbow: "empaladora-219456.mp3",
  pistol: "pistola-427592.mp3",
  knife: "faca-742832.mp3",
  blade: "lamina-876166.mp3",
  quietBow: "besta-178873.mp3",
  colt: "colt-835199.wav",
  glock: "glock-855652.mp3",
  revolver: "revolver-683175.mp3",
  desert: "deagle-151071.mp3",
  silenced: "silenciada-100465.mp3",
  mp5: "mp5-698867.mp3",
  ak: "ak47-136399.wav",
  m4: "m4-259758.wav",
  p90: "p90-740896.mp3",
  spas: "spas-882375.mp3",
  m249: "m249-417688.wav",
  hunt: "caca-431831.wav",
  doubleBarrel: "canoduplo-405504.mp3",
  scar: "scar-519623.mp3",
  basicRifle: "sniper-163460.mp3",
  barrett: "barrett-855596.mp3",
  bat: "taco-802458.mp3",
  machete: "facao-60006.mp3",
  katana: "katana-403235.wav",
  axe: "machado-514162.mp3",
  hammer: "marreta-367182.mp3",
  saw: "serra-402752.mp3",
  flame: "chamas-490166.wav",
  launcher: "lancador-163458.mp3",
  zap: "choque-881272.mp3"
};
const weaponSingleShotCues = {
  pistola: ["pistol", { start: 0.09, duration: 0.58, volume: 0.32, cutoff: 5300 }],
  faca: ["knife", { start: 0, duration: 0.38, volume: 0.35, cutoff: 6400 }],
  lamina: ["blade", { start: 0.02, duration: 0.38, volume: 0.32, rate: 0.90, cutoff: 5200 }],
  escopeta: ["shotgun", { start: 2.985, duration: 0.58, volume: 0.40, cutoff: 5700 }],
  besta: ["quietBow", { start: 0, duration: 0.43, volume: 0.22, cutoff: 4800 }],
  dominadora_x10: ["shotgun", { start: 0.985, duration: 0.39, volume: 0.44, rate: 0.88, cutoff: 5200 }],
  empaladora_rr10: ["crossbow", { start: 0, duration: 0.30, volume: 0.32, rate: 1.06 }],
  vingador: ["rifle", { start: 0, duration: 0.70, volume: 0.42, rate: 0.90 }],
  colt: ["colt", { start: 0.001, duration: 0.44, volume: 0.39, cutoff: 5200 }],
  glock: ["glock", { start: 0.012, duration: 0.18, volume: 0.29, cutoff: 5900 }],
  revolver: ["revolver", { start: 0.037, duration: 0.43, volume: 0.40, rate: 0.94, cutoff: 5100 }],
  deagle: ["desert", { start: 0.038, duration: 0.48, volume: 0.48, cutoff: 5400 }],
  silenciada: ["silenced", { start: 0, duration: 0.20, volume: 0.23, cutoff: 4600 }],
  pistola_natal: ["desert", { start: 0.038, duration: 0.37, volume: 0.38, rate: 1.14, cutoff: 6200 }],
  uzi: ["glock", { start: 0.015, duration: 0.12, volume: 0.26, rate: 1.17, cutoff: 5100 }],
  mp5: ["mp5", { start: 0, duration: 0.15, volume: 0.36, cutoff: 5400 }],
  ak47: ["ak", { start: 0.001, duration: 0.20, volume: 0.46, cutoff: 5500 }],
  m4: ["m4", { start: 0.001, duration: 0.105, volume: 0.29, cutoff: 5700 }],
  p90: ["p90", { start: 0, duration: 0.108, volume: 0.34, cutoff: 5700 }],
  vector: ["p90", { start: 0, duration: 0.087, volume: 0.37, rate: 0.93, cutoff: 4400 }],
  fal: ["ak", { start: 0.001, duration: 0.16, volume: 0.47, rate: 0.89, cutoff: 4550 }],
  scar: ["scar", { start: 0, duration: 0.13, volume: 0.38, rate: 0.94, cutoff: 5400 }],
  m249: ["m249", { start: 0.001, duration: 0.095, volume: 0.35, cutoff: 4700 }],
  canoduplo: ["doubleBarrel", { start: 0.045, duration: 0.54, volume: 0.46, rate: 0.89, cutoff: 5000 }],
  spas: ["spas", { start: 0, duration: 0.53, volume: 0.30, cutoff: 5500 }],
  aa12: ["shotgun", { start: 0.985, duration: 0.27, volume: 0.35, rate: 1.15, cutoff: 5300 }],
  caca: ["hunt", { start: 0.001, duration: 0.62, volume: 0.40, cutoff: 5600 }],
  sniper: ["basicRifle", { start: 0, duration: 0.36, volume: 0.41, cutoff: 5700 }],
  barrett: ["barrett", { start: 0, duration: 0.78, volume: 0.37, cutoff: 4700 }],
  taco: ["bat", { start: 0.030, duration: 0.17, volume: 0.29, cutoff: 3900 }],
  facao: ["machete", { start: 0, duration: 0.27, volume: 0.41, cutoff: 6500 }],
  katana: ["katana", { start: 0.010, duration: 0.27, volume: 0.34, cutoff: 6000 }],
  machado: ["axe", { start: 0.135, duration: 0.26, volume: 0.35, cutoff: 4600 }],
  marreta: ["hammer", { start: 0.105, duration: 0.37, volume: 0.30, rate: 0.88, cutoff: 3950 }],
  espada: ["blade", { start: 0.01, duration: 0.38, volume: 0.30, rate: 0.83, cutoff: 5700 }],
  ak_ouro: ["ak", { start: 0.001, duration: 0.145, volume: 0.45, rate: 1.045, cutoff: 6100 }],
  katana_dragao: ["katana", { start: 1.800, duration: 0.33, volume: 0.36, rate: 0.94, cutoff: 5400 }],
  lancador: ["launcher", { start: 0, duration: 0.37, volume: 0.38, cutoff: 4400 }],
  pistolalamina: ["doubleBarrel", { start: 0.045, duration: 0.36, volume: 0.42, rate: 1.13, cutoff: 5750 }],
  dose: ["spas", { start: 0, duration: 0.34, volume: 0.28, rate: 1.18, cutoff: 5300 }]
};
const weaponLayeredCues = {
  trovao: [
    ["rifle", { start: 0, duration: 0.40, volume: 0.36, rate: 0.90 }],
    ["thunder", { start: 0.010, duration: 1.20, volume: 0.39, delay: 0.045, cutoff: 2500 }]
  ],
  incendiaria: [
    ["shotgun", { start: 0.985, duration: 0.31, volume: 0.37, cutoff: 4900 }],
    ["flame", { start: 0.010, duration: 0.27, volume: 0.13, delay: 0.04, cutoff: 2800 }]
  ],
  choque: [
    ["basicRifle", { start: 0, duration: 0.26, volume: 0.30, cutoff: 5400 }],
    ["zap", { start: 0, duration: 0.24, volume: 0.29, delay: 0.015, cutoff: 6200 }]
  ],
  espadafogo: [
    ["blade", { start: 0.01, duration: 0.34, volume: 0.28, rate: 0.91, cutoff: 5500 }],
    ["flame", { start: 0.050, duration: 0.29, volume: 0.16, delay: 0.035, cutoff: 3100 }]
  ]
};
const weaponContinuousCues = {
  minigun: { cutoff: 3500, volume: 0.20, rate: 0.94 },
  minigun_inf: { cutoff: 4200, volume: 0.24, rate: 1 },
  minigun_inf_oficina: { cutoff: 3800, volume: 0.22, rate: 1 },
  serra: { key: "saw", cutoff: 4200, volume: 0.42, rate: 1.10, holdTrigger: true },
  espadaserra: { key: "saw", cutoff: 3100, volume: 0.46, rate: 0.90, releaseMs: 185 },
  lancachamas: { key: "flame", cutoff: 3400, volume: 0.17, rate: 1, releaseMs: 230 }
};
const weaponShotBuffers = {};
const weaponLoopBuffers = {};
const weaponLoopRanges = { saw: [3.58, 0.72], flame: [0.34, 0.90] };
const weaponSoundLoads = new Map();
let lastPreparedWeapon;

function loadWeaponRecording(key) {
  if (!SND.ac || !Object.hasOwn(weaponShotFiles, key) || weaponSoundLoads.has(key)) return;
  const file = weaponShotFiles[key];
  weaponSoundLoads.set(key, fetch("audio/armas/" + file)
    .then(response => {
      if (!response.ok) throw new Error(file);
      return response.arrayBuffer();
    })
    .then(bytes => SND.ac.decodeAudioData(bytes))
    .then(recording => {
      weaponShotBuffers[key] = recording;
      if (weaponLoopRanges[key]) weaponLoopBuffers[key] = makeGameSoundLoop(recording, ...weaponLoopRanges[key]);
    })
    .catch(error => console.warn("Som de arma:", error.message)));
}
function prepareWeaponAudio(weapon) {
  if (!SND.ac || !weapon) return;
  const continuous = weaponContinuousCues[weapon.id];
  if (continuous && !continuous.key) { loadInfernalSound(); return; }
  if (continuous) loadWeaponRecording(continuous.key);
  const single = weaponSingleShotCues[weapon.id];
  if (single) loadWeaponRecording(single[0]);
  for (const [key] of weaponLayeredCues[weapon.id] || []) loadWeaponRecording(key);
}
function tickWeaponAudio() {
  const weapon = curW();
  if (SND.ac && weapon.id !== lastPreparedWeapon) {
    lastPreparedWeapon = weapon.id;
    prepareWeaponAudio(weapon);
  }
  if (mouse.down || infernalVoice?.weaponId === "serra") syncHeldSaw();
}

function playGameWeaponCue(key, { start, duration, volume, rate = 1, delay = 0, cutoff = 6500 }) {
  const ac = SND.ac, buffer = weaponShotBuffers[key];
  if (!ac || SND.muted || !buffer || start >= buffer.duration) return false;
  const source = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
  const length = Math.min(duration, buffer.duration - start), at = ac.currentTime + delay;
  const end = at + length / rate;
  source.buffer = buffer;
  source.playbackRate.value = rate;
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.006);
  gain.gain.setValueAtTime(volume, Math.max(at + 0.006, end - 0.06));
  gain.gain.linearRampToValueAtTime(0, end);
  source.connect(filter).connect(gain).connect(SND.master);
  source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  source.start(at, start, length);
  return true;
}

function playGameCustomShot(weapon) {
  const batchCue = weaponSingleShotCues[weapon.id];
  if (batchCue) return playGameWeaponCue(...batchCue);
  const layers = weaponLayeredCues[weapon.id];
  if (layers?.every(([key]) => weaponShotBuffers[key])) {
    layers.forEach(cue => playGameWeaponCue(...cue));
    return true;
  }
  return false;
}

function makeGameSoundLoop(recording, offset, duration) {
  const rate = recording.sampleRate, start = Math.round(rate * offset);
  const frames = Math.round(rate * duration), blend = Math.round(rate * 0.04);
  if (start + frames + blend > recording.length) throw new Error("Trecho de som contínuo incompleto");
  const loop = SND.ac.createBuffer(recording.numberOfChannels, frames, rate);
  for (let channel = 0; channel < recording.numberOfChannels; channel++) {
    const input = recording.getChannelData(channel), output = loop.getChannelData(channel);
    output.set(input.subarray(start, start + frames));
    for (let i = 0; i < blend; i++) {
      const mix = i / blend;
      output[i] = input[start + frames + i] * (1 - mix) + output[i] * mix;
    }
  }
  return loop;
}
function loadInfernalSound() {
  if (!SND.ac || infernalLoad) return;
  infernalLoad = fetch("audio/armas/m134g-rob762x51-cc0.wav")
    .then(response => {
      if (!response.ok) throw new Error("Gravação da M134G indisponível");
      return response.arrayBuffer();
    })
    .then(data => SND.ac.decodeAudioData(data))
    .then(recording => { infernalBuffer = makeGameSoundLoop(recording, 0.01, 1.6); })
    .catch(error => console.warn("Som da Minigun:", error.message));
}
function stopInfernalSound() {
  if (!infernalVoice) return;
  clearTimeout(infernalRelease);
  const { source, gain } = infernalVoice, now = SND.ac.currentTime;
  infernalVoice = null;
  gain.gain.cancelAndHoldAtTime(now);
  gain.gain.linearRampToValueAtTime(0, now + 0.085);
  source.stop(now + 0.09);
}
function stopHeldSaw() {
  if (infernalVoice?.weaponId === "serra") stopInfernalSound();
}
function syncHeldSaw() {
  const weapon = curW();
  if (weapon.id !== "serra" || !mouse.down || !canUse(weapon) || SND.muted ||
      game.menu || game.shop || game.paused || game.trans || game.updateSaving ||
      game.over || game.hub || game.found || game.quitting) {
    stopHeldSaw();
    return;
  }
  if (weaponLoopBuffers[weaponContinuousCues.serra.key] && infernalVoice?.weaponId !== "serra") sfx.shot(weapon);
}
function fmInstallWeaponAudio() {
  canvas.addEventListener("mousedown", event => {
    if (event.button === 0) syncHeldSaw();
  });
  window.addEventListener("mouseup", event => { if (event.button === 0) stopHeldSaw(); });
  window.addEventListener("blur", stopHeldSaw);
}
sfx.shot = function (weapon, fromNetwork = false) {
  const continuous = weaponContinuousCues[weapon?.id];
  if (continuous && fromNetwork) return previousInfernalShot.call(this, weapon);
  prepareWeaponAudio(weapon);
  if (!continuous) {
    if (weapon && playGameCustomShot(weapon)) { fmShellDrop(weapon); return; }
    return previousInfernalShot.call(this, weapon);
  }
  const buffer = continuous.key ? weaponLoopBuffers[continuous.key] : infernalBuffer;
  if (!buffer) return previousInfernalShot.call(this, weapon);
  if (SND.muted || (continuous.holdTrigger && (!mouse.down || curW().id !== weapon.id))) return;
  if (infernalVoice && infernalVoice.weaponId !== weapon.id) stopInfernalSound();
  if (!infernalVoice) {
    const ac = SND.ac, source = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = continuous.rate;
    filter.type = "lowpass";
    filter.frequency.value = continuous.cutoff;
    filter.Q.value = 0.7;
    gain.gain.setValueAtTime(0, ac.currentTime);
    gain.gain.linearRampToValueAtTime(continuous.volume, ac.currentTime + 0.022);
    source.connect(filter).connect(gain).connect(SND.master);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start();
    infernalVoice = { source, gain, weaponId: weapon.id };
  }
  clearTimeout(infernalRelease);
  if (!continuous.holdTrigger) infernalRelease = setTimeout(stopInfernalSound, continuous.releaseMs ?? 115);
};
