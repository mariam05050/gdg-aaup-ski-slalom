import Phaser from 'phaser';
import { GAME } from './config.js';
import { createRound, stepRound, scoreOf, pauseRound, resumeRound } from './mechanics.js';

function project(x, distance) {
  const progress = 1 - distance / GAME.viewDistance;
  const scale = Math.max(0.15, 0.25 + progress * 0.75);
  return {
    x: GAME.width / 2 + x * scale - (1 - progress) * 110,
    y: GAME.horizonY + (GAME.skierY - GAME.horizonY) * Math.max(0, progress) ** 1.6,
    scale,
  };
}

export function mountSkiGame(host, { onSnapshot = () => {}, onFinish = () => {}, getControl = () => null } = {}) {
  let disposed = false;
  let scene;
  const held = new Set();

  function togglePause() {
    if (!scene?.round) return;
    held.clear();
    if (scene.round.phase === 'paused' && getControl()?.valid !== false) resumeRound(scene.round);
    else pauseRound(scene.round);
  }
  function pause() { held.clear(); if (scene?.round) pauseRound(scene.round); }
  function keyDown(event) {
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(event.code)) {
      event.preventDefault();
      held.add(event.code);
    }
    if (event.code === 'KeyP' && !event.repeat) togglePause();
  }
  function keyUp(event) { held.delete(event.code); }
  function visibility() { if (document.hidden) pause(); }

  class SkiScene extends Phaser.Scene {
    constructor() { super('SkiScene'); }
    create() {
      scene = this;
      this.round = createRound();
      this.ink = this.add.graphics();
      this.finishedReported = false;
      this.game.canvas.setAttribute('aria-label', 'Ski slope. Steer with left/right arrows or A/D. Press P to pause.');
      this.game.canvas.setAttribute('role', 'img');
    }
    update() {
      if (disposed) return;
      const control = getControl();
      if (control?.valid === false) pause();
      const direction = control ? (control.valid ? control.direction : 0)
        : Number(held.has('ArrowRight') || held.has('KeyD')) - Number(held.has('ArrowLeft') || held.has('KeyA'));
      stepRound(this.round, performance.now(), direction);
      const round = this.round;
      onSnapshot({ phase: round.phase, score: scoreOf(round), gatesPassed: round.gatesPassed,
        activeMs: round.activeMs, remainingMs: GAME.roundMs - round.activeMs,
        speed: round.speed, x: round.x, countdown: Math.ceil(round.countdownMs / 1000), reason: round.reason,
        actionBonus: round.actionBonus, jumpsCleared: round.jumpsCleared, nearMisses: round.nearMisses,
        airborne: round.airborneMs > 0, sliding: round.sliding, recovering: round.recovering,
        feedback: round.feedback, crashType: round.crashType });
      this.drawSlope(direction);
      if (round.phase === 'finished' && !this.finishedReported) {
        this.finishedReported = true;
        const result = Object.freeze({ score: scoreOf(round), gatesPassed: round.gatesPassed,
          missedGates: round.missedGates, activeMs: round.activeMs, reason: round.reason,
          actionBonus: round.actionBonus, jumpsCleared: round.jumpsCleared,
          nearMisses: round.nearMisses, crashType: round.crashType });
        // Brief frozen crash/finish feedback before the accessible results screen.
        this.time.delayedCall(800, () => { if (!disposed) onFinish(result); });
      }
    }
    drawSlope(direction) {
      const g = this.ink;
      const round = this.round;
      g.clear();
      g.fillStyle(0xf7fcff).fillRect(0, 0, GAME.width, GAME.height);
      // Layered icy-blue course shading creates depth without textures or 3D.
      g.fillStyle(0xeaf6fc, 0.5).fillTriangle(0, GAME.height, 340, GAME.horizonY, 255, GAME.height);
      g.fillStyle(0xffffff, 0.72).fillTriangle(255, GAME.height, 450, GAME.horizonY, 650, GAME.height);
      g.fillStyle(0xe7f3fa, 0.48).fillTriangle(650, GAME.height, 560, GAME.horizonY, GAME.width, GAME.height);
      g.fillStyle(0xd9edf8, 0.55).fillRect(0, GAME.horizonY - 4, GAME.width, 8);
      g.fillStyle(0xe0eff9).fillTriangle(0, 100, 140, 5, 310, 100);
      g.fillStyle(0xe9f4fb).fillTriangle(400, 100, 640, -25, 850, 100);
      g.fillStyle(0xffffff).fillTriangle(105, 30, 140, 5, 180, 30);
      g.fillStyle(0xffffff).fillTriangle(590, 2, 640, -25, 697, 2);
      g.lineStyle(2, 0xd7e8f4, 0.7);
      for (const x of [-GAME.courseHalfWidth - 35, GAME.courseHalfWidth + 35]) {
        const top = project(x, GAME.viewDistance);
        const bottom = project(x, -200);
        g.lineBetween(top.x, top.y, bottom.x, bottom.y);
      }
      g.lineStyle(2, 0xffffff, 0.85);
      for (const x of [-GAME.courseHalfWidth - 42, GAME.courseHalfWidth + 42]) {
        const top = project(x, GAME.viewDistance);
        const bottom = project(x, -200);
        g.lineBetween(top.x, top.y, bottom.x, bottom.y);
      }
      // Original deterministic snow marks scroll with traveled course distance.
      g.lineStyle(2, 0xcbdfea, 0.65);
      for (let i = 0; i < 65; i += 1) {
        const d = ((i * 137 - round.distance) % GAME.viewDistance + GAME.viewDistance) % GAME.viewDistance;
        const p = project(((i * 193) % 860) - 430, d);
        g.lineBetween(p.x, p.y, p.x + 9 * p.scale, p.y - 3 * p.scale);
      }
      // Fixed-count sparkles move with the terrain and stay inexpensive.
      for (let i = 0; i < 26; i += 1) {
        const d = ((i * 211 - round.distance * 0.72) % GAME.viewDistance + GAME.viewDistance) % GAME.viewDistance;
        const p = project(((i * 307) % 820) - 410, d);
        const radius = Math.max(1, 2.5 * p.scale);
        g.fillStyle(i % 3 === 0 ? 0xffffff : 0xb9dced, 0.78).fillCircle(p.x, p.y, radius);
      }
      const ordered = [...round.entities].sort((a, b) => b.at - a.at);
      for (const entity of ordered.filter((item) => item.at >= round.distance)) this.drawEntity(entity);
      this.drawSkier(direction);
      for (const entity of ordered.filter((item) => item.at < round.distance)) this.drawEntity(entity);
      if (round.reason === 'crash') {
        const p = project(round.x, 0);
        g.fillStyle(0xea4335, 0.1).fillRect(0, 0, GAME.width, GAME.height);
        g.lineStyle(7, 0xffffff, 0.92).strokeCircle(p.x, p.y - 18, 48);
        g.lineStyle(5, 0xea4335).strokeCircle(p.x, p.y - 18, 44);
        g.lineBetween(p.x - 18, p.y - 34, p.x + 18, p.y + 2);
        g.lineBetween(p.x + 18, p.y - 34, p.x - 18, p.y + 2);
        g.lineStyle(3, 0x4285f4, 0.75);
        for (let i = 0; i < 8; i += 1) {
          const angle = i * Math.PI / 4;
          g.lineBetween(p.x + Math.cos(angle) * 52, p.y - 18 + Math.sin(angle) * 52,
            p.x + Math.cos(angle) * 68, p.y - 18 + Math.sin(angle) * 68);
        }
      }
    }
    drawEntity(entity) {
      const g = this.ink;
      const d = entity.at - this.round.distance;
      const p = project(entity.x, d);
      const s = p.scale;
      if (entity.type === 'tree') {
        g.fillStyle(0xcbdfea, 0.65).fillEllipse(p.x + 15 * s, p.y + 3 * s, 64 * s, 15 * s);
        g.fillStyle(0x6d4933).fillRect(p.x - 5 * s, p.y - 23 * s, 10 * s, 23 * s);
        g.fillStyle(0x1b7548).fillTriangle(p.x, p.y - 95 * s, p.x - 30 * s, p.y - 14 * s, p.x + 30 * s, p.y - 14 * s);
        g.fillStyle(0x34a853).fillTriangle(p.x, p.y - 105 * s, p.x - 24 * s, p.y - 44 * s, p.x + 24 * s, p.y - 44 * s);
        g.fillStyle(0xffffff).fillTriangle(p.x, p.y - 105 * s, p.x - 9 * s, p.y - 82 * s, p.x + 9 * s, p.y - 82 * s);
      } else if (entity.type === 'rock') {
        g.fillStyle(0xabc3d1, 0.62).fillEllipse(p.x + 8 * s, p.y + 3 * s, 62 * s, 15 * s);
        g.fillStyle(0x445963).fillCircle(p.x, p.y - 14 * s, 28 * s);
        g.fillStyle(0x6f8792).fillTriangle(p.x - 25 * s, p.y - 10 * s, p.x - 5 * s, p.y - 43 * s, p.x + 7 * s, p.y - 8 * s);
        g.fillStyle(0x91a6ae).fillTriangle(p.x - 4 * s, p.y - 40 * s, p.x + 24 * s, p.y - 10 * s, p.x + 4 * s, p.y - 7 * s);
        g.fillStyle(0xffffff, 0.75).fillTriangle(p.x - 5 * s, p.y - 43 * s, p.x - 12 * s, p.y - 30 * s, p.x + 1 * s, p.y - 31 * s);
      } else if (entity.type === 'log') {
        const left = project(entity.x - entity.width / 2, d);
        const right = project(entity.x + entity.width / 2, d);
        g.fillStyle(0xabc3d1, 0.55).fillEllipse(p.x + 12 * s, p.y + 5 * s, (right.x - left.x) + 40 * s, 16 * s);
        g.lineStyle(Math.max(5, 18 * s), 0x5d3a27).lineBetween(left.x, p.y - 8 * s, right.x, p.y - 8 * s);
        g.lineStyle(Math.max(3, 11 * s), 0x8d5b3b).lineBetween(left.x, p.y - 10 * s, right.x, p.y - 10 * s);
        g.fillStyle(0xc99061).fillCircle(left.x, p.y - 10 * s, Math.max(3, 8 * s));
        g.fillStyle(0xc99061).fillCircle(right.x, p.y - 10 * s, Math.max(3, 8 * s));
      } else if (entity.type === 'ramp') {
        const left = project(entity.x - entity.width / 2, d);
        const right = project(entity.x + entity.width / 2, d);
        const farLeft = project(entity.x - entity.width * 0.36, d + 70);
        const farRight = project(entity.x + entity.width * 0.36, d + 70);
        g.fillStyle(0x245cb7, 0.22).fillTriangle(left.x, p.y + 5 * s, right.x, p.y + 5 * s, farLeft.x, farLeft.y);
        g.fillTriangle(right.x, p.y + 5 * s, farLeft.x, farLeft.y, farRight.x, farRight.y);
        g.fillStyle(0xfbbc05).fillTriangle(left.x, p.y, right.x, p.y, farLeft.x, farLeft.y - 4 * s);
        g.fillTriangle(right.x, p.y, farLeft.x, farLeft.y - 4 * s, farRight.x, farRight.y - 4 * s);
        g.lineStyle(Math.max(1, 3 * s), 0xffffff, 0.9).lineBetween(farLeft.x, farLeft.y - 5 * s, farRight.x, farRight.y - 5 * s);
      } else if (entity.type === 'ice') {
        const nearLeft = project(entity.x - entity.width / 2, d);
        const nearRight = project(entity.x + entity.width / 2, d);
        const farLeft = project(entity.x - entity.width / 2, d + entity.length);
        const farRight = project(entity.x + entity.width / 2, d + entity.length);
        g.fillStyle(0x9edcf5, 0.5).fillTriangle(nearLeft.x, nearLeft.y, nearRight.x, nearRight.y, farLeft.x, farLeft.y);
        g.fillTriangle(nearRight.x, nearRight.y, farLeft.x, farLeft.y, farRight.x, farRight.y);
        g.lineStyle(Math.max(1, 2 * s), 0xffffff, 0.88);
        g.lineBetween(nearLeft.x, nearLeft.y, farLeft.x, farLeft.y);
        g.lineBetween(nearRight.x, nearRight.y, farRight.x, farRight.y);
        g.lineBetween(p.x - 15 * s, p.y, p.x + 18 * s, p.y - 15 * s);
        g.lineBetween(p.x + 7 * s, p.y + 4 * s, p.x + 34 * s, p.y - 8 * s);
      } else if (entity.type === 'gate') {
        const color = entity.judged ? 0x82959f : entity.color === 'red' ? 0xea4335 : 0x4285f4;
        const left = project(entity.x - entity.width / 2, d);
        const right = project(entity.x + entity.width / 2, d);
        g.fillStyle(0xcbdfea, 0.58).fillEllipse(p.x + 10 * s, p.y + 4 * s, (right.x - left.x) + 42 * s, 10 * s);
        g.lineStyle(Math.max(1, 3 * s), 0xffffff, 0.95);
        g.lineBetween(left.x, p.y, right.x, p.y);
        g.lineStyle(Math.max(1, 2 * s), color, 0.68);
        for (let x = left.x; x < right.x; x += 16 * s) g.lineBetween(x, p.y, Math.min(x + 8 * s, right.x), p.y);
        for (const [index, pole] of [left, right].entries()) {
          g.lineStyle(Math.max(2, 7 * s), 0xffffff).lineBetween(pole.x, p.y, pole.x, p.y - 62 * s);
          g.lineStyle(Math.max(2, 4 * s), color).lineBetween(pole.x, p.y, pole.x, p.y - 62 * s);
          const inward = index === 0 ? 1 : -1;
          g.fillStyle(color).fillTriangle(pole.x, p.y - 62 * s, pole.x + inward * 30 * s, p.y - 52 * s, pole.x, p.y - 42 * s);
          g.lineStyle(Math.max(1, 2 * s), 0xffffff, 0.9).lineBetween(pole.x, p.y - 28 * s, pole.x, p.y - 39 * s);
          g.fillStyle(0xcbdfea).fillEllipse(pole.x + 5 * s, p.y + 3 * s, 18 * s, 5 * s);
        }
      }
    }
    drawSkier(direction) {
      const g = this.ink;
      const ground = project(this.round.x, 0);
      const jumpPhase = this.round.airborneTotalMs
        ? 1 - this.round.airborneMs / this.round.airborneTotalMs : 0;
      const lift = this.round.airborneMs > 0 ? Math.sin(Math.PI * jumpPhase) * 78 : 0;
      const p = { x: ground.x, y: ground.y - lift };
      const lean = this.round.phase === 'playing' ? direction * (this.round.airborneMs > 0 ? 8 : 5) : 0;
      const shadowScale = this.round.airborneMs > 0 ? 0.58 : 1;
      g.fillStyle(0x9fbfd1, 0.62).fillEllipse(ground.x + 10, ground.y + 9, 58 * shadowScale, 17 * shadowScale);
      if (this.round.sliding || this.round.recovering) {
        g.lineStyle(3, 0x72c7eb, 0.8);
        g.lineBetween(ground.x - 22, ground.y + 8, ground.x - 50 - Math.sign(this.round.slideVelocity || 1) * 18, ground.y + 16);
        g.lineBetween(ground.x + 18, ground.y + 8, ground.x + 38 - Math.sign(this.round.slideVelocity || 1) * 18, ground.y + 19);
      }
      if (this.round.feedback?.text === 'LANDED') {
        g.fillStyle(0xffffff, 0.95);
        for (const offset of [-34, -23, 24, 37]) g.fillCircle(ground.x + offset, ground.y + 5 - Math.abs(offset) * 0.08, 5);
      }
      g.lineStyle(7, 0xffffff, 0.95);
      g.lineBetween(p.x - 14, p.y - 8, p.x - 6 + lean, p.y + 23);
      g.lineBetween(p.x + 5, p.y - 11, p.x + 13 + lean, p.y + 20);
      g.lineStyle(5, 0x245cb7);
      g.lineBetween(p.x - 12, p.y - 9, p.x - 5 + lean, p.y + 21);
      g.lineBetween(p.x + 4, p.y - 12, p.x + 11 + lean, p.y + 18);
      g.lineStyle(5, 0x202124).lineBetween(p.x - 5, p.y - 14, p.x - 4, p.y + 3);
      g.lineBetween(p.x + 6, p.y - 14, p.x + 7, p.y + 1);
      g.fillStyle(0x202124).fillRoundedRect(p.x - 15 + lean, p.y - 43, 30, 35, 9);
      g.fillStyle(0xea4335).fillRoundedRect(p.x - 12 + lean, p.y - 40, 24, 29, 7);
      g.fillStyle(0xffffff, 0.9).fillRect(p.x - 10 + lean, p.y - 28, 20, 5);
      g.lineStyle(3, 0x202124).lineBetween(p.x - 22 + lean, p.y - 27, p.x - 27, p.y + 6);
      g.lineBetween(p.x + 22 + lean, p.y - 27, p.x + 27, p.y + 6);
      g.lineStyle(6, 0xea4335).lineBetween(p.x - 8 + lean, p.y - 33, p.x - 22 + lean, p.y - 27);
      g.lineBetween(p.x + 8 + lean, p.y - 33, p.x + 22 + lean, p.y - 27);
      g.fillStyle(0x202124).fillCircle(p.x + lean, p.y - 48, 15);
      g.fillStyle(0xfbbc05).fillCircle(p.x + lean, p.y - 48, 12);
      g.fillStyle(0x202124).fillRoundedRect(p.x - 9 + lean, p.y - 51, 18, 7, 3);
      g.fillStyle(0x4285f4).fillTriangle(p.x - 10 + lean, p.y - 40, p.x - 30 - lean, p.y - 37, p.x - 12 + lean, p.y - 32);
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: host, width: GAME.width, height: GAME.height,
    backgroundColor: '#f7fcff', scene: SkiScene,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true }, input: { keyboard: false },
    render: { antialias: true },
  });
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', visibility);
  return {
    pause,
    togglePause,
    destroy() {
      disposed = true;
      held.clear();
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', visibility);
      game.destroy(true);
    },
  };
}
