// Сущности игры: Руни, Голограммы-клоны, 4 типа врагов, 3-фазный Босс с фазовым щитом
window.Entities = {
  clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  },

  dist(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  },

  angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  },

  pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  },

  createPlayer() {
    const cfg = window.CONFIG;
    const P = cfg.PLAYER;
    return {
      x: cfg.ARENA_W / 2,
      y: cfg.ARENA_H / 2 + 120,
      vx: 0,
      vy: 0,
      radius: P.radius,
      hp: P.maxHp,
      maxHp: P.maxHp,
      speed: P.speed,
      fireRate: P.fireRate,
      fireTimer: 0,
      damage: P.bulletDamage,
      bulletSpeed: P.bulletSpeed,
      critChance: P.critChance,
      critMult: P.critMult,
      aimAngle: -Math.PI / 2,
      scale: 1.32,
      alive: true,

      walkPhase: 0,
      capeSwayX: 0,
      capeSwayY: 0,
      hitFlash: 0,
      invuln: 0,
      castGlow: 0,

      dashCooldown: P.dashCooldown,
      dashCd: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: 0,
      dashHitIds: new Set(),

      cloneCooldown: P.cloneCooldown,
      cloneCd: 0,

      rewindCooldown: P.rewindCooldown,
      rewindCd: 0,
      history: [],
      historyTimer: 0,

      shotsHitCount: 0,
      killsForVamp: 0,
      orbitalHitCd: new Map(),

      mods: {
        ricochet: 0,
        orbitals: 0,
        extraProjectiles: 0,
        cloneCount: 1,
        clonePower: 1.0,
        dashBurst: false,
        rewindBomb: false,
        critBlast: false,
        vampKills: false,
        chainLightning: false
      }
    };
  },

  createClone(x, y, power = 1.0) {
    const P = window.CONFIG.PLAYER;
    return {
      x, y, vx: 0, vy: 0, radius: 22, aimAngle: 0, scale: 1.24,
      walkPhase: 0, capeSwayX: 0, capeSwayY: 0, hitFlash: 0, dashTimer: 0,
      castGlow: 0.5, life: P.cloneDuration, maxLife: P.cloneDuration, fireTimer: 0.2, power
    };
  },

  createEnemy(kind, x, y, scaleMult = 1.0) {
    const id = Math.random().toString(36).slice(2);
    const base = {
      id, kind, x, y, vx: 0, vy: 0, seed: Math.random() * 100,
      hitFlash: 0, stunTimer: 0, facingAngle: 0,
      attackTimer: 0.8 + Math.random() * 1.1, lungeTimer: 0
    };

    if (kind === 'bug') {
      return {
        ...base, radius: 17, hp: Math.round(48 * scaleMult), maxHp: Math.round(48 * scaleMult),
        speed: 205 + Math.random() * 35, touchDamage: 12, score: 120
      };
    }
    if (kind === 'turret') {
      return {
        ...base, radius: 22, hp: Math.round(78 * scaleMult), maxHp: Math.round(78 * scaleMult),
        speed: 85, touchDamage: 14, score: 200, attackTimer: 1.35 + Math.random() * 0.7
      };
    }
    if (kind === 'phantom') {
      return {
        ...base, radius: 20, hp: Math.round(68 * scaleMult), maxHp: Math.round(68 * scaleMult),
        speed: 162, touchDamage: 16, score: 220, attackTimer: 1.7 + Math.random() * 0.7
      };
    }
    return {
      ...base, radius: 26, hp: Math.round(165 * scaleMult), maxHp: Math.round(165 * scaleMult),
      speed: 80, touchDamage: 20, score: 340, attackTimer: 1.9 + Math.random() * 0.6
    };
  },

  createBoss(scaleMult = 1.0) {
    const cfg = window.CONFIG;
    const maxHp = Math.round(2400 * scaleMult);
    return {
      id: 'boss_' + Date.now(),
      x: cfg.ARENA_W / 2,
      y: 260,
      radius: 58,
      hp: maxHp,
      maxHp,
      phase: 1,
      phaseInvuln: 0,
      alive: true,
      hitFlash: 0,
      lookAngle: Math.PI / 2,
      moveTime: 0,
      attackTimer: 1.4,
      spiralTimer: 0,
      spiralAngle: 0,
      summonTimer: 7.0,
      score: 4500
    };
  },

  updateEnemies(dt, state, helpers) {
    const cfg = window.CONFIG;
    const pad = cfg.WALL_PAD + 22;
    const player = state.player;

    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.vx *= 0.85; e.vy *= 0.85;
        e.x += e.vx * dt; e.y += e.vy * dt;
        continue;
      }

      let target = player;
      let bestDist = this.dist(e.x, e.y, player.x, player.y);
      for (const cl of state.clones) {
        const d = this.dist(e.x, e.y, cl.x, cl.y);
        if (d < bestDist * 1.15) { bestDist = d; target = cl; }
      }

      const ang = Math.atan2(target.y - e.y, target.x - e.x);
      e.facingAngle = ang;

      if (e.kind === 'bug') {
        const zig = Math.sin(state.time * 7 + e.seed) * 0.55;
        e.vx = Math.cos(ang + zig) * e.speed;
        e.vy = Math.sin(ang + zig) * e.speed;
      } else if (e.kind === 'turret') {
        if (bestDist > 340) { e.vx = Math.cos(ang) * e.speed; e.vy = Math.sin(ang) * e.speed; }
        else if (bestDist < 190) { e.vx = -Math.cos(ang) * e.speed * 0.8; e.vy = -Math.sin(ang) * e.speed * 0.8; }
        else { e.vx = Math.cos(ang + Math.PI / 2) * e.speed * 0.7; e.vy = Math.sin(ang + Math.PI / 2) * e.speed * 0.7; }

        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = 2.0 + Math.random() * 0.45;
          for (const spread of [-0.22, 0, 0.22]) {
            helpers.spawnEnemyBullet(e.x, e.y, ang + spread, 340, 12, '#e040fb');
          }
        }
      } else if (e.kind === 'phantom') {
        if (e.lungeTimer > 0) {
          e.lungeTimer -= dt;
        } else {
          e.vx = Math.cos(ang + 0.35) * e.speed;
          e.vy = Math.sin(ang + 0.35) * e.speed;
          e.attackTimer -= dt;
          if (e.attackTimer <= 0 && bestDist < 430) {
            e.attackTimer = 2.1;
            e.lungeTimer = 0.38;
            e.vx = Math.cos(ang) * 480;
            e.vy = Math.sin(ang) * 480;
            helpers.spawnParticles(e.x, e.y, '#ff3366', 6, 110);
          }
        }
      } else if (e.kind === 'tank') {
        e.vx = Math.cos(ang) * e.speed;
        e.vy = Math.sin(ang) * e.speed;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = 2.3;
          for (let i = -1; i <= 1; i++) {
            helpers.spawnEnemyBullet(e.x, e.y, ang + i * 0.3, 290, 15, '#ff3366', 7.5);
          }
        }
      }

      for (const other of state.enemies) {
        if (other === e || other.hp <= 0) continue;
        const dx = e.x - other.x, dy = e.y - other.y;
        const d = Math.hypot(dx, dy);
        const minD = e.radius + other.radius + 4;
        if (d > 0.01 && d < minD) {
          const push = ((minD - d) / minD) * 140;
          e.vx += (dx / d) * push;
          e.vy += (dy / d) * push;
        }
      }

      e.x = this.clamp(e.x + e.vx * dt, pad, cfg.ARENA_W - pad);
      e.y = this.clamp(e.y + e.vy * dt, pad, cfg.ARENA_H - pad);

      if (player.alive && this.dist(e.x, e.y, player.x, player.y) < e.radius + player.radius - 3) {
        if (player.dashTimer > 0) {
          if (!player.dashHitIds.has(e.id)) {
            player.dashHitIds.add(e.id);
            helpers.damageEnemy(e, cfg.PLAYER.dashDamage + player.damage * 0.85, true, true);
          }
        } else {
          helpers.damagePlayer(e.touchDamage);
        }
      }
    }
  },

  updateBoss(dt, state, helpers) {
    const b = state.boss;
    if (!b || !b.alive) return;
    const cfg = window.CONFIG;
    const player = state.player;

    if (b.hitFlash > 0) b.hitFlash -= dt;
    if (b.phaseInvuln > 0) b.phaseInvuln -= dt;
    b.moveTime += dt;

    const hpRatio = b.hp / b.maxHp;
    const targetPhase = hpRatio <= 0.34 ? 3 : hpRatio <= 0.67 ? 2 : 1;
    if (targetPhase > b.phase) {
      b.phase = targetPhase;
      b.phaseInvuln = 1.25;
      window.SFX.bossPhase();
      state.shake = Math.max(state.shake, 16);
      helpers.spawnRing(b.x, b.y, cfg.COLORS.lime, 140);
      helpers.spawnParticles(b.x, b.y, '#00f5d4', 36, 320, 'square');

      for (const bl of state.bullets) {
        if (!bl.fromPlayer) bl.dead = true;
      }

      if (b.phase === 2) {
        helpers.showAiAlert('AI_CORE > СМЕНА РЕНДЕРА: WIREFRAME_CODE_MODE!');
        helpers.addFloatingText(b.x, b.y - 75, 'ФАЗА 2 // WIREFRAME!', '#00f5d4', 22);
        helpers.showRuniBark('Эй, верни текстуры!');
      } else if (b.phase === 3) {
        helpers.showAiAlert('AI_CORE > КРИТИЧЕСКИЙ ПЕРЕГРЕВ! ПРОТОКОЛ ХАОСА!');
        helpers.addFloatingText(b.x, b.y - 75, 'ФАЗА 3 // OVERCLOCK!', '#ff3366', 24);
        helpers.showRuniBark('Финальный дебаг!');
        helpers.showFrogBark('ДАВАЙ, РУНИ!');
        state.pickups.push({ x: cfg.ARENA_W / 2, y: cfg.ARENA_H - 220, heal: 30, life: 25 });
      }
    }

    const desiredWf = b.phase >= 2 ? 1 : 0;
    state.wireframeFactor += (desiredWf - state.wireframeFactor) * Math.min(1, dt * 2.5);

    const speedMult = b.phase === 3 ? 1.45 : b.phase === 2 ? 1.2 : 0.88;
    const targetX = cfg.ARENA_W / 2 + Math.sin(b.moveTime * 0.75 * speedMult) * 430;
    const targetY = 300 + Math.sin(b.moveTime * 1.5 * speedMult) * 140;
    b.x += (targetX - b.x) * Math.min(1, dt * 3.2);
    b.y += (targetY - b.y) * Math.min(1, dt * 3.2);
    b.lookAngle = Math.atan2(player.y - b.y, player.x - b.x);

    b.attackTimer -= dt;
    if (b.attackTimer <= 0 && b.phaseInvuln <= 0) {
      if (b.phase === 1) {
        b.attackTimer = 1.55;
        if (Math.random() < 0.5) {
          for (let i = -2; i <= 2; i++) {
            helpers.spawnEnemyBullet(b.x, b.y, b.lookAngle + i * 0.2, 350, 14, '#e040fb', 7);
          }
        } else {
          const count = 14;
          for (let i = 0; i < count; i++) {
            helpers.spawnEnemyBullet(b.x, b.y, (i * Math.PI * 2) / count + b.moveTime, 280, 13, '#ff3366', 6.5);
          }
        }
      } else if (b.phase === 2) {
        b.attackTimer = 1.35;
        const count = 16;
        for (let i = 0; i < count; i++) {
          helpers.spawnEnemyBullet(b.x, b.y, (i * Math.PI * 2) / count + b.moveTime * 1.4, 310, 14, '#00f5d4', 6.5);
        }
        if (Math.random() < 0.6) helpers.spawnHazard('laser_grid');
      } else {
        b.attackTimer = 1.1;
        for (let i = -3; i <= 3; i++) {
          helpers.spawnEnemyBullet(b.x, b.y, b.lookAngle + i * 0.17, 385, 15, '#ff3366', 7);
        }
        if (Math.random() < 0.55) helpers.spawnHazard('glitch_zone');
      }
    }

    if (b.phase >= 2 && b.phaseInvuln <= 0) {
      b.spiralTimer -= dt;
      if (b.spiralTimer <= 0) {
        b.spiralTimer = b.phase === 3 ? 0.22 : 0.32;
        b.spiralAngle += 0.42;
        helpers.spawnEnemyBullet(b.x, b.y, b.spiralAngle, 265, 12, '#e040fb', 6);
        helpers.spawnEnemyBullet(b.x, b.y, b.spiralAngle + Math.PI, 265, 12, '#e040fb', 6);
      }
    }

    b.summonTimer -= dt;
    if (b.summonTimer <= 0 && state.enemies.length < 3) {
      b.summonTimer = b.phase === 3 ? 5.8 : 8.0;
      const kind = b.phase >= 2 ? 'phantom' : 'bug';
      helpers.spawnEnemyNear(b.x + (Math.random() - 0.5) * 220, b.y + 90, kind);
      helpers.spawnEnemyNear(b.x + (Math.random() - 0.5) * 220, b.y + 90, 'bug');
    }

    if (player.alive && this.dist(b.x, b.y, player.x, player.y) < b.radius + player.radius - 4) {
      if (player.dashTimer > 0) {
        if (!player.dashHitIds.has(b.id)) {
          player.dashHitIds.add(b.id);
          helpers.damageBoss(cfg.PLAYER.dashDamage + player.damage, true);
        }
      } else {
        helpers.damagePlayer(18);
      }
    }
  }
};