"use strict";

function advanceBullet(b, k) {
  const step = b.range ? Math.hypot(b.vx, b.vy) * k / 2 : 0;
  const factor = step ? Math.min(1, Math.max(0, b.range - b.travel) / step) : 1;
  b.x += (b.vx * k * factor) / 2;
  b.y += (b.vy * k * factor) / 2;
  if (b.range) b.travel += step * factor;
}

function bulletTouchesZombie(bullet, zombie, bodyDistance) {
  return zombie.hp > 0 && !bullet.hit.includes(zombie) &&
    bodyDistance(zombie, bullet.x, bullet.y) < zombie.r + (bullet.fire ? 8 : 3);
}

function pelletFanAngle(center, spread, index, total) {
  return total > 1 ? center + spread * (2 * index / (total - 1) - 1) : center;
}
