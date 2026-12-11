// Главный игровой контроллер «ПРОТОКОЛ РУНИ: WASD × Ctrl+AI»
(() => {
  const cfg = window.CONFIG;
  const Ent = window.Entities;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const $ = (id) => document.getElementById(id);

  const STORAGE = {
    bestScore: Number(localStorage.getItem('runi_best_score') || 0),
    campaignCleared: localStorage.getItem('runi_cleared') === '1',
    achievements: new Set(JSON.parse(localStorage.getItem('runi_achs') || '[]'))
  };

  const state = {
    mode: 'MENU',
    gameType: 'campaign',
    time: 0,
    runTime: 0,
    dpr: 1,
    viewW: window.innerWidth,
    viewH: window.innerHeight,
    zoom: 1,

    camera: { x: cfg.ARENA_W / 2, y: cfg.ARENA_H / 2 },
    shake: 0,
    rewindFx: 0,
    damageFx: 0,
    wireframeFactor: 0,
    stageBanner: null,
    runiBark: null,
    frogBark: null,

    keys: new Set(),
    mouseScreen: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    mouseWorld: { x: cfg.ARENA_W / 2, y: cfg.ARENA_H / 2 },
    mouseDown: false,
    autoAim: false, // По умолчанию ручной прицел мышкой + огонь на ЛКМ
    lockedTarget: null,

    player: null,
    clones: [],
    enemies: [],
    boss: null,
    bullets: [],
    hazards: [],
    pickups: [],
    particles: [],
    afterimages: [],
    lightningArcs: [],
    floatingTexts: [],

    stageIndex: 0,
    endlessWave: 1,
    stageKills: 0,
    stageTarget: 16,
    spawnTimer: 1.0,
    hazardTimer: 10.0,
    score: 0,
    combo: 1.0,
    comboTimer: 0,
    totalKills: 0,
    rewindsUsed: 0,
    promptsPicked: [],
    currentPromptChoices: [],
    aiAlertTimer: 0,
    introTimers: []
  };

  const helpers = {
    showRuniBark(text, dur = 2.1) { state.runiBark = { text, timer: dur }; },
    showFrogBark(text, dur = 2.5) { state.frogBark = { text, timer: dur }; },

    spawnParticles(x, y, color, count = 10, speed = 180, shape = 'circle') {
      if (state.particles.length > 260) return;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = speed * (0.35 + Math.random() * 0.85);
        const life = 0.25 + Math.random() * 0.35;
        state.particles.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          size: 2.5 + Math.random() * 4.5, color, shape, life, maxLife: life
        });
      }
    },

    spawnRing(x, y, color, size = 34) {
      state.particles.push({ x, y, vx: 0, vy: 0, size, color, shape: 'ring', life: 0.32, maxLife: 0.32 });
    },

    addFloatingText(x, y, text, color = '#ffffff', size = 15) {
      state.floatingTexts.push({
        x: x + (Math.random() - 0.5) * 18, y, vy: -55, text, color, size, life: 0.85, maxLife: 0.85
      });
    },

    showAiAlert(text) {
      $('ai-alert-text').textContent = text;
      $('ai-alert').classList.remove('hidden');
      state.aiAlertTimer = 3.2;
      window.SFX.aiAlert();
    },

    spawnEnemyBullet(x, y, angle, speed, damage, color = '#ff3366', radius = 6) {
      state.bullets.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        radius, damage, fromPlayer: false, color, life: 4.5, dead: false
      });
    },

    spawnEnemyNear(x, y, kind) {
      const pad = cfg.WALL_PAD + 30;
      const sx = Ent.clamp(x, pad, cfg.ARENA_W - pad);
      const sy = Ent.clamp(y, pad, cfg.ARENA_H - pad);
      const scale = state.gameType === 'endless' ? 1 + (state.endlessWave - 1) * 0.16 : 1 + state.stageIndex * 0.12;
      state.enemies.push(Ent.createEnemy(kind, sx, sy, scale));
      this.spawnRing(sx, sy, cfg.COLORS.magenta, 28);
    },

    spawnHazard(kind) {
      const p = state.player;
      const pad = cfg.WALL_PAD + 10;

      if (kind === 'laser_grid') {
        this.showAiAlert('AI_CORE > генерирую: ЛАЗЕРНУЮ СЕТКУ!');
        const horizontal = Math.random() < 0.5;
        const count = state.boss ? 2 : 1;
        for (let i = 0; i < count; i++) {
          if (horizontal) {
            const ly = Ent.clamp(p.y + (i === 0 ? 0 : (Math.random() - 0.5) * 340), pad + 60, cfg.ARENA_H - pad - 60);
            state.hazards.push({
              kind: 'laser_grid', x1: pad, y1: ly, x2: cfg.ARENA_W - pad, y2: ly,
              width: 24, elapsed: 0, warnTime: 1.15, activeTime: 0.5, active: false, damage: 18
            });
          } else {
            const lx = Ent.clamp(p.x + (i === 0 ? 0 : (Math.random() - 0.5) * 380), pad + 60, cfg.ARENA_W - pad - 60);
            state.hazards.push({
              kind: 'laser_grid', x1: lx, y1: pad, x2: lx, y2: cfg.ARENA_H - pad,
              width: 24, elapsed: 0, warnTime: 1.15, activeTime: 0.5, active: false, damage: 18
            });
          }
        }
      } else if (kind === 'glitch_zone' || kind === 'meteor_spam') {
        this.showAiAlert(kind === 'meteor_spam' ? 'AI_CORE > спам: МЕТЕОРЫ ПРОМПТОВ!' : 'AI_CORE > баг: ГЛИТЧ-ЗОНА!');
        const cnt = kind === 'meteor_spam' ? 3 : 2;
        for (let i = 0; i < cnt; i++) {
          const zx = Ent.clamp(p.x + (Math.random() - 0.5) * 380, pad + 90, cfg.ARENA_W - pad - 90);
          const zy = Ent.clamp(p.y + (Math.random() - 0.5) * 300, pad + 90, cfg.ARENA_H - pad - 90);
          state.hazards.push({
            kind, x: zx, y: zy, radius: kind === 'meteor_spam' ? 74 : 92,
            elapsed: 0, warnTime: 1.25, activeTime: 0.4, active: false, damaged: false, damage: 20
          });
        }
      }
    },

    damagePlayer(amount) {
      const p = state.player;
      if (!p || !p.alive || p.invuln > 0 || p.dashTimer > 0) return;

      p.hp = Math.max(0, p.hp - amount);
      p.hitFlash = 0.25;
      p.invuln = 0.72;
      state.damageFx = 0.85;
      state.shake = Math.max(state.shake, 10);
      state.combo = 1.0;
      state.comboTimer = 0;

      window.SFX.playerHit();
      this.spawnParticles(p.x, p.y, cfg.COLORS.danger, 12, 200);
      this.addFloatingText(p.x, p.y - 44, `-${Math.round(amount)}`, '#ff3366', 17);

      if (p.hp > 0 && p.hp <= 45 && p.rewindCd <= 0) {
        this.showFrogBark('Жми E (Ctrl+Z)!', 2.0);
      }

      if (p.hp <= 0) {
        p.alive = false;
        this.spawnParticles(p.x, p.y, cfg.COLORS.purple, 34, 280, 'square');
        setTimeout(() => endGame(false), 650);
      }
    },

    damageEnemy(e, amount, isCrit = false, ignoreShield = false) {
      if (e.hp <= 0) return;

      if (e.kind === 'tank' && !ignoreShield && e.stunTimer <= 0 && state.player) {
        const hitFrom = Math.atan2(state.player.y - e.y, state.player.x - e.x);
        if (Math.abs(Ent.angleDiff(e.facingAngle, hitFrom)) < 0.78) {
          amount *= 0.3;
          this.addFloatingText(e.x, e.y - 28, 'ЩИТ!', cfg.COLORS.cyan, 12);
          this.spawnParticles(e.x, e.y, cfg.COLORS.cyan, 4, 130);
        }
      }

      e.hp -= amount;
      e.hitFlash = 0.12;
      window.SFX.hit(isCrit);
      this.spawnParticles(e.x, e.y, isCrit ? cfg.COLORS.lime : cfg.COLORS.magenta, isCrit ? 9 : 4, 150);
      this.addFloatingText(
        e.x, e.y - e.radius - 8,
        isCrit ? `${Math.round(amount)}!` : `${Math.round(amount)}`,
        isCrit ? cfg.COLORS.lime : '#ffffff',
        isCrit ? 17 : 13
      );

      if (isCrit && state.player.mods.critBlast) {
        this.spawnRing(e.x, e.y, cfg.COLORS.lime, 58);
        for (const other of state.enemies) {
          if (other !== e && other.hp > 0 && Ent.dist(e.x, e.y, other.x, other.y) < 92) {
            other.hp -= amount * 0.45;
            other.hitFlash = 0.1;
            if (other.hp <= 0) this.onEnemyKilled(other);
          }
        }
      }

      if (!ignoreShield && state.player.mods.chainLightning) {
        state.player.shotsHitCount++;
        if (state.player.shotsHitCount % 3 === 0) {
          this.triggerChainLightning(e.x, e.y, e, amount * 0.65);
        }
      }

      if (e.hp <= 0) this.onEnemyKilled(e);
    },

    damageBoss(amount, isCrit = false) {
      const b = state.boss;
      if (!b || !b.alive) return;
      if (b.phaseInvuln > 0) {
        this.addFloatingText(b.x, b.y - 54, 'ЩИТ ФАЗЫ', cfg.COLORS.lime, 13);
        return;
      }

      b.hp -= amount;
      b.hitFlash = 0.09;
      window.SFX.hit(isCrit);
      this.spawnParticles(b.x + (Math.random() - 0.5) * 40, b.y + (Math.random() - 0.5) * 40, isCrit ? cfg.COLORS.lime : cfg.COLORS.cyan, 5, 160);
      this.addFloatingText(b.x + (Math.random() - 0.5) * 40, b.y - 50, `${Math.round(amount)}`, isCrit ? cfg.COLORS.lime : '#ffffff', isCrit ? 18 : 14);

      if (b.hp <= 0) {
        b.hp = 0;
        b.alive = false;
        state.score += Math.round(b.score * state.combo);
        state.totalKills++;
        state.shake = 22;
        state.wireframeFactor = 0;
        window.SFX.victory();
        this.spawnParticles(b.x, b.y, cfg.COLORS.lime, 48, 360, 'square');
        this.spawnParticles(b.x, b.y, cfg.COLORS.cyan, 38, 300);
        this.spawnRing(b.x, b.y, cfg.COLORS.lime, 150);
        this.showRuniBark('Прод спасён. GG.', 2.5);
        this.showFrogBark('GG WP! 🏆', 3.0);
        unlockAchievement('boss_slayer');

        for (const bl of state.bullets) {
          if (!bl.fromPlayer) bl.dead = true;
        }
        for (const en of state.enemies) en.hp = 0;
        state.hazards = [];

        if (state.gameType === 'campaign') {
          STORAGE.campaignCleared = true;
          localStorage.setItem('runi_cleared', '1');
          setTimeout(() => endGame(true), 1300);
        } else {
          state.stageKills = state.stageTarget;
        }
      }
    },

    triggerChainLightning(x, y, skipEnemy, dmg) {
      let hits = 0;
      for (const other of state.enemies) {
        if (other === skipEnemy || other.hp <= 0) continue;
        if (Ent.dist(x, y, other.x, other.y) < 230 && hits < 3) {
          other.hp -= dmg;
          other.hitFlash = 0.12;
          state.lightningArcs.push({ x1: x, y1: y, x2: other.x, y2: other.y, life: 0.16, maxLife: 0.16 });
          if (other.hp <= 0) this.onEnemyKilled(other);
          hits++;
        }
      }
    },

    onEnemyKilled(e) {
      if (e._counted) return;
      e._counted = true;
      window.SFX.kill();
      state.shake = Math.max(state.shake, 4.5);
      this.spawnParticles(e.x, e.y, cfg.COLORS.danger, 12, 200, 'square');
      this.spawnRing(e.x, e.y, cfg.COLORS.purple, 28);

      state.combo = Math.min(8.0, Number((state.combo + 0.25).toFixed(2)));
      state.comboTimer = 4.2;
      state.score += Math.round(e.score * state.combo);
      state.totalKills++;
      state.stageKills++;

      unlockAchievement('first_blood');
      if (state.combo >= 5.0) unlockAchievement('combo_master');
      if (state.score >= 35000) unlockAchievement('endless_pro');

      const p = state.player;
      if (p && p.alive && p.mods.vampKills) {
        p.killsForVamp++;
        if (p.killsForVamp % 6 === 0 && p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + 5);
          this.addFloatingText(p.x, p.y - 44, '+5 HP', cfg.COLORS.lime, 14);
        }
      }

      if (Math.random() < 0.13 && p && p.hp < p.maxHp * 0.85) {
        state.pickups.push({ x: e.x, y: e.y, heal: 18, life: 14 });
      }
    }
  };

  function triggerDash() {
    const p = state.player;
    if (!p || !p.alive || p.dashCd > 0 || p.dashTimer > 0) return;

    let dx = 0, dy = 0;
    if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) dy -= 1;
    if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) dy += 1;
    if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) dx -= 1;
    if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) dx += 1;

    if (dx === 0 && dy === 0) {
      dx = Math.cos(p.aimAngle);
      dy = Math.sin(p.aimAngle);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len; dy /= len;
    }

    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTimer = cfg.PLAYER.dashDuration;
    p.dashCd = p.dashCooldown;
    p.dashHitIds.clear();
    p.castGlow = 1.0;

    state.shake = Math.max(state.shake, 7);
    window.SFX.dash();
    helpers.spawnParticles(p.x, p.y, cfg.COLORS.cyan, 10, 190);
    helpers.addFloatingText(p.x, p.y - 54, 'CTRL+X!', cfg.COLORS.cyan, 14);

    if (p.mods.dashBurst) {
      for (let i = 0; i < 6; i++) {
        spawnPlayerBullet(p.x, p.y, (i * Math.PI * 2) / 6, p.damage * 0.9, false, false);
      }
    }
  }

  function triggerClone() {
    const p = state.player;
    if (!p || !p.alive || p.cloneCd > 0) return;

    p.cloneCd = p.cloneCooldown;
    p.castGlow = 1.0;
    window.SFX.clone();
    unlockAchievement('copypaste');

    for (let i = 0; i < p.mods.cloneCount; i++) {
      const offA = p.aimAngle + (i === 0 ? 0.5 : -0.5);
      const cx = Ent.clamp(p.x + Math.cos(offA) * 62, cfg.WALL_PAD + 28, cfg.ARENA_W - cfg.WALL_PAD - 28);
      const cy = Ent.clamp(p.y + Math.sin(offA) * 62, cfg.WALL_PAD + 28, cfg.ARENA_H - cfg.WALL_PAD - 28);
      state.clones.push(Ent.createClone(cx, cy, p.mods.clonePower));
      helpers.spawnRing(cx, cy, cfg.COLORS.cyan, 38);
      helpers.spawnParticles(cx, cy, cfg.COLORS.cyan, 12, 140);
    }
    helpers.addFloatingText(p.x, p.y - 56, 'CTRL+C / CTRL+V!', cfg.COLORS.cyan, 14);
  }

  function triggerRewind() {
    const p = state.player;
    if (!p || !p.alive || p.rewindCd > 0 || p.history.length < 3) return;

    const snap = p.history[0];
    const oldX = p.x;
    const oldY = p.y;
    const healed = Math.max(0, Math.round(snap.hp - p.hp));

    // Красивая вспышка из 5 лаймовых силуэтов по пути отката (исчезает за 0.35 сек!)
    for (let k = 0; k < 5; k++) {
      const t = k / 4;
      state.afterimages.push({
        x: oldX + (snap.x - oldX) * t,
        y: oldY + (snap.y - oldY) * t,
        vx: 0, vy: 0, aimAngle: p.aimAngle, scale: p.scale,
        walkPhase: p.walkPhase, capeSwayX: 0, capeSwayY: 0,
        alpha: 0.55 - t * 0.25, life: 0.35, isRewind: true
      });
    }

    if (p.mods.rewindBomb) {
      state.hazards.push({
        kind: 'time_bomb', x: oldX, y: oldY, radius: 145,
        elapsed: 0, warnTime: 0.45, activeTime: 0.1, active: false, damaged: false
      });
    }

    p.x = snap.x;
    p.y = snap.y;
    if (snap.hp > p.hp) p.hp = Math.min(p.maxHp, snap.hp);
    p.invuln = 0.9;
    p.rewindCd = p.rewindCooldown;
    p.castGlow = 1.0;
    p.history = [{ x: p.x, y: p.y, hp: p.hp }];

    state.rewindsUsed++;
    state.rewindFx = 0.95;
    state.shake = Math.max(state.shake, 11);
    window.SFX.rewind();

    if (healed >= 20) unlockAchievement('time_lord');
    if (healed > 0) helpers.showRuniBark('Откатил коммит.');

    helpers.spawnRing(oldX, oldY, cfg.COLORS.cyan, 60);
    helpers.spawnRing(p.x, p.y, cfg.COLORS.lime, 110);
    helpers.spawnParticles(p.x, p.y, cfg.COLORS.lime, 20, 250);
    helpers.addFloatingText(
      p.x, p.y - 56,
      healed > 0 ? `CTRL+Z  +${healed} HP!` : 'CTRL+Z // ОТКАТ!',
      cfg.COLORS.lime, 18
    );

    for (const e of state.enemies) {
      if (Ent.dist(p.x, p.y, e.x, e.y) < 230) {
        e.stunTimer = 2.0;
        helpers.damageEnemy(e, 26, false, true);
      }
    }
    for (const b of state.bullets) {
      if (!b.fromPlayer && Ent.dist(p.x, p.y, b.x, b.y) <= 200) b.dead = true;
    }
  }

  function spawnPlayerBullet(x, y, angle, damage, isCrit, isClone) {
    const p = state.player;
    state.bullets.push({
      x, y, vx: Math.cos(angle) * p.bulletSpeed, vy: Math.sin(angle) * p.bulletSpeed,
      radius: isCrit ? 7.5 : 5.8, damage, fromPlayer: true, isCrit, isClone,
      ricochetLeft: isClone ? 0 : p.mods.ricochet, hitIds: new Set(), life: 1.8, dead: false
    });
  }

  function firePlayerWeapon(shooter, angle, isClone = false) {
    const p = state.player;
    const isCrit = !isClone && Math.random() < p.critChance;
    const dmg = (isClone ? p.damage * 0.58 * shooter.power : p.damage) * (isCrit ? p.critMult : 1);
    const total = isClone ? 1 : 1 + p.mods.extraProjectiles;
    const spreadStep = 0.14;

    for (let i = 0; i < total; i++) {
      const offset = (i - (total - 1) / 2) * spreadStep;
      spawnPlayerBullet(
        shooter.x + Math.cos(angle) * 24,
        shooter.y - 16 + Math.sin(angle) * 24,
        angle + offset, dmg, isCrit, isClone
      );
    }
    shooter.castGlow = 0.8;
    if (!isClone) window.SFX.shoot();
  }

  function findNearestTarget(x, y) {
    let best = null, bestD = Infinity;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      const d = Ent.dist(x, y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (state.boss && state.boss.alive) {
      const d = Ent.dist(x, y, state.boss.x, state.boss.y);
      if (d < bestD) { bestD = d; best = state.boss; }
    }
    return best;
  }

  function startStage(index) {
    state.stageIndex = index;
    state.stageKills = 0;
    state.enemies = [];
    state.bullets = [];
    state.hazards = [];
    state.boss = null;
    state.wireframeFactor = 0;

    if (state.gameType === 'campaign') {
      const st = cfg.STAGES[index];
      state.stageTarget = st.killsTarget;
      state.spawnTimer = 0.7;
      state.hazardTimer = st.hazardInterval;
      state.stageBanner = { title: st.name, subtitle: st.subtitle, timer: 2.6, maxTimer: 2.6 };
      $('hud-stage-name').textContent = st.name;

      if (index === 0) {
        helpers.showRuniBark('Так, где тут баги...');
        helpers.showFrogBark('GL HF, Руни!', 3.0);
      } else if (index === 2) {
        helpers.showRuniBark('Щиты? Прорежу Ctrl+X.');
      }

      if (st.isBoss) {
        state.boss = Ent.createBoss(1.0);
        $('stage-pill').classList.add('hidden');
        $('boss-hud').classList.remove('hidden');
        helpers.showRuniBark('Ого, большая LLM-ка.');
        helpers.showFrogBark('БОСС! Осторожно!', 3.0);
        window.SFX.setMusic('boss');
        window.SFX.bossPhase();
      } else {
        $('stage-pill').classList.remove('hidden');
        $('boss-hud').classList.add('hidden');
        window.SFX.setMusic('battle');
      }
    } else {
      const w = state.endlessWave;
      const isBossWave = w % 4 === 0;
      state.stageTarget = isBossWave ? 1 : 12 + w * 4;
      state.spawnTimer = 0.65;
      state.hazardTimer = Math.max(5.5, 11 - w * 0.5);

      const title = isBossWave ? `ВОЛНА ${w} // НЕЙРО-БОСС` : `ВОЛНА ${w} // БЕСКОНЕЧНЫЙ ПРОМПТ`;
      state.stageBanner = { title, subtitle: isBossWave ? 'Ядро пересобралось сильнее!' : 'Выдержи натиск галлюцинаций', timer: 2.3, maxTimer: 2.3 };
      $('hud-stage-name').textContent = title;

      if (isBossWave) {
        state.boss = Ent.createBoss(0.85 + w * 0.14);
        $('stage-pill').classList.add('hidden');
        $('boss-hud').classList.remove('hidden');
        window.SFX.setMusic('boss');
      } else {
        $('stage-pill').classList.remove('hidden');
        $('boss-hud').classList.add('hidden');
        window.SFX.setMusic('battle');
      }
    }
  }

  function openPromptSelection() {
    state.mode = 'PROMPT';
    window.SFX.promptPick();

    const pool = [...cfg.PROMPTS].sort(() => Math.random() - 0.5).slice(0, 3);
    state.currentPromptChoices = pool;

    $('prompt-title').textContent = state.gameType === 'campaign'
      ? `ЭТАП ${state.stageIndex + 1} ЗАЧИЩЕН! ВЫБЕРИ ПРОМПТ`
      : `ВОЛНА ${state.endlessWave} ПРОЙДЕНА! ВЫБЕРИ ПРОМПТ`;

    const box = $('prompt-cards');
    box.innerHTML = '';
    pool.forEach((pr, idx) => {
      const card = document.createElement('button');
      card.className = 'prompt-card';
      card.innerHTML = `
        <div class="prompt-card-top">
          <span class="prompt-icon">${pr.icon}</span>
          <span class="prompt-hotkey">[${idx + 1}]</span>
        </div>
        <div class="prompt-cmd">${pr.cmd}</div>
        <h3>${pr.title}</h3>
        <p>${pr.desc}</p>
        <div class="prompt-tag">${pr.tag}</div>
      `;
      card.onclick = () => selectPrompt(idx);
      box.appendChild(card);
    });

    $('screen-prompt').classList.remove('hidden');
  }

  function selectPrompt(idx) {
    if (state.mode !== 'PROMPT') return;
    const pr = state.currentPromptChoices[idx];
    if (!pr) return;

    window.SFX.promptPick();
    pr.apply(state.player);
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 25);
    state.promptsPicked.push(pr);

    if (state.promptsPicked.length >= 3) unlockAchievement('prompt_engineer');

    renderActivePromptsHUD();
    $('screen-prompt').classList.add('hidden');
    state.mode = 'PLAYING';

    if (state.gameType === 'campaign') startStage(state.stageIndex + 1);
    else { state.endlessWave++; startStage(0); }
  }

  function renderActivePromptsHUD() {
    $('active-prompts').innerHTML = state.promptsPicked
      .map((p) => `<span class="prompt-chip">${p.icon} ${p.title}</span>`)
      .join('');
  }

  function updateGame(dt) {
    const p = state.player;
    if (!p) return;

    state.runTime += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 36);
    if (state.rewindFx > 0) state.rewindFx = Math.max(0, state.rewindFx - dt * 1.9);
    if (state.damageFx > 0) state.damageFx = Math.max(0, state.damageFx - dt * 2.4);
    if (state.stageBanner && state.stageBanner.timer > 0) state.stageBanner.timer -= dt;
    if (state.runiBark && state.runiBark.timer > 0) state.runiBark.timer -= dt;
    if (state.frogBark && state.frogBark.timer > 0) state.frogBark.timer -= dt;
    if (state.aiAlertTimer > 0) {
      state.aiAlertTimer -= dt;
      if (state.aiAlertTimer <= 0) $('ai-alert').classList.add('hidden');
    }

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1.0;
    }

    if (p.alive) {
      if (p.hitFlash > 0) p.hitFlash -= dt;
      if (p.invuln > 0) p.invuln -= dt;
      if (p.castGlow > 0) p.castGlow = Math.max(0, p.castGlow - dt * 2.8);
      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
      if (p.cloneCd > 0) p.cloneCd = Math.max(0, p.cloneCd - dt);
      if (p.rewindCd > 0) p.rewindCd = Math.max(0, p.rewindCd - dt);

      if (p.dashTimer > 0) {
        p.dashTimer -= dt;
        p.vx = p.dashDirX * cfg.PLAYER.dashSpeed;
        p.vy = p.dashDirY * cfg.PLAYER.dashSpeed;

        state.afterimages.push({
          x: p.x, y: p.y, vx: p.vx, vy: p.vy, aimAngle: p.aimAngle,
          scale: p.scale, walkPhase: p.walkPhase, capeSwayX: p.capeSwayX, capeSwayY: p.capeSwayY,
          alpha: 0.42, life: 0.18
        });

        let sliced = 0;
        for (const b of state.bullets) {
          if (!b.dead && !b.fromPlayer && Ent.dist(p.x, p.y, b.x, b.y) < p.radius + b.radius + 20) {
            b.dead = true;
            helpers.spawnParticles(b.x, b.y, cfg.COLORS.cyan, 4, 140);
            sliced++;
          }
        }
        if (sliced > 0) unlockAchievement('slice_bullets');
      } else {
        let mx = 0, my = 0;
        if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) my -= 1;
        if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) my += 1;
        if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) mx -= 1;
        if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) mx += 1;
        if (mx !== 0 && my !== 0) { mx *= Math.SQRT1_2; my *= Math.SQRT1_2; }
        p.vx += (mx * p.speed - p.vx) * Math.min(1, dt * 15);
        p.vy += (my * p.speed - p.vy) * Math.min(1, dt * 15);
      }

      const pad = cfg.WALL_PAD + p.radius;
      p.x = Ent.clamp(p.x + p.vx * dt, pad, cfg.ARENA_W - pad);
      p.y = Ent.clamp(p.y + p.vy * dt, pad, cfg.ARENA_H - pad);

      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 15) p.walkPhase += dt * (spd / 52);
      p.capeSwayX += (Ent.clamp(p.vx * 0.032, -13, 13) - p.capeSwayX) * Math.min(1, dt * 9);
      p.capeSwayY += (Ent.clamp(p.vy * 0.025, -8, 8) - p.capeSwayY) * Math.min(1, dt * 9);

      p.historyTimer += dt;
      if (p.historyTimer >= 0.08) {
        p.historyTimer = 0;
        p.history.push({ x: p.x, y: p.y, hp: p.hp });
        const maxFrames = Math.round(cfg.PLAYER.rewindSeconds / 0.08);
        if (p.history.length > maxFrames) p.history.shift();
      }

      state.mouseWorld.x = state.camera.x + (state.mouseScreen.x - state.viewW / 2) / state.zoom;
      state.mouseWorld.y = state.camera.y + (state.mouseScreen.y - state.viewH / 2) / state.zoom;

      const nearest = findNearestTarget(p.x, p.y);
      state.lockedTarget = nearest;

      let shouldFire = false;
      if (state.mouseDown) {
        p.aimAngle = Math.atan2(state.mouseWorld.y - (p.y - 16), state.mouseWorld.x - p.x);
        shouldFire = true;
      } else if (state.autoAim && nearest) {
        p.aimAngle = Math.atan2(nearest.y - (p.y - 16), nearest.x - p.x);
        shouldFire = true;
      } else {
        p.aimAngle = Math.atan2(state.mouseWorld.y - (p.y - 16), state.mouseWorld.x - p.x);
      }

      p.fireTimer -= dt;
      if (shouldFire && p.fireTimer <= 0 && p.dashTimer <= 0) {
        p.fireTimer = p.fireRate;
        firePlayerWeapon(p, p.aimAngle, false);
      }

      if (p.mods.orbitals > 0) {
        for (let i = 0; i < p.mods.orbitals; i++) {
          const ang = state.time * 3.4 + (i * Math.PI * 2) / p.mods.orbitals;
          const ox = p.x + Math.cos(ang) * 70;
          const oy = p.y - 14 + Math.sin(ang) * 52;

          for (const b of state.bullets) {
            if (!b.dead && !b.fromPlayer && Ent.dist(ox, oy, b.x, b.y) < 18 + b.radius) {
              b.dead = true;
              helpers.spawnParticles(b.x, b.y, cfg.COLORS.lime, 3, 100);
            }
          }

          for (const e of state.enemies) {
            if (e.hp > 0 && Ent.dist(ox, oy, e.x, e.y) < e.radius + 14) {
              const last = p.orbitalHitCd.get(e.id) || 0;
              if (state.time - last > 0.35) {
                p.orbitalHitCd.set(e.id, state.time);
                helpers.damageEnemy(e, p.damage * 0.75, false, true);
              }
            }
          }
          if (state.boss && state.boss.alive && Ent.dist(ox, oy, state.boss.x, state.boss.y) < state.boss.radius + 14) {
            const last = p.orbitalHitCd.get(state.boss.id) || 0;
            if (state.time - last > 0.35) {
              p.orbitalHitCd.set(state.boss.id, state.time);
              helpers.damageBoss(p.damage * 0.7, false);
            }
          }
        }
      }
    }

    for (let i = state.clones.length - 1; i >= 0; i--) {
      const cl = state.clones[i];
      cl.life -= dt;
      const target = findNearestTarget(cl.x, cl.y);
      if (target) {
        cl.aimAngle = Math.atan2(target.y - cl.y, target.x - cl.x);
        cl.fireTimer -= dt;
        if (cl.fireTimer <= 0) {
          cl.fireTimer = p.fireRate * 1.35;
          firePlayerWeapon(cl, cl.aimAngle, true);
        }
      }
      if (cl.life <= 0) {
        helpers.spawnRing(cl.x, cl.y, cfg.COLORS.cyan, 95);
        helpers.spawnParticles(cl.x, cl.y, cfg.COLORS.cyan, 18, 220);
        const blastDmg = 48 * cl.power;
        for (const e of state.enemies) {
          if (e.hp > 0 && Ent.dist(cl.x, cl.y, e.x, e.y) < 140) helpers.damageEnemy(e, blastDmg, true, true);
        }
        if (state.boss && state.boss.alive && Ent.dist(cl.x, cl.y, state.boss.x, state.boss.y) < 170) {
          helpers.damageBoss(blastDmg, true);
        }
        state.clones.splice(i, 1);
      }
    }

    const isBossStage = !!state.boss;
    if (!isBossStage) {
      const st = state.gameType === 'campaign' ? cfg.STAGES[state.stageIndex] : null;
      const maxAlive = st ? st.maxAlive : Math.min(13, 6 + state.endlessWave);
      const spawnInt = st ? st.spawnInterval : Math.max(0.6, 1.3 - state.endlessWave * 0.07);
      const remaining = state.stageTarget - state.stageKills - state.enemies.length;

      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && remaining > 0 && state.enemies.length < maxAlive) {
        state.spawnTimer = spawnInt;
        const pool = st ? st.pool : ['bug', 'turret', 'phantom', 'tank'];
        const kind = pool[Math.floor(Math.random() * pool.length)];

        let sx = 0, sy = 0;
        for (let tries = 0; tries < 10; tries++) {
          sx = cfg.WALL_PAD + 55 + Math.random() * (cfg.ARENA_W - (cfg.WALL_PAD + 55) * 2);
          sy = cfg.WALL_PAD + 55 + Math.random() * (cfg.ARENA_H - (cfg.WALL_PAD + 55) * 2);
          if (Ent.dist(sx, sy, p.x, p.y) > 320) break;
        }
        helpers.spawnEnemyNear(sx, sy, kind);
      }

      state.hazardTimer -= dt;
      if (state.hazardTimer <= 0) {
        const hzList = st ? st.hazards : ['laser_grid', 'glitch_zone', 'meteor_spam'];
        state.hazardTimer = st ? st.hazardInterval : Math.max(6, 11 - state.endlessWave * 0.4);
        helpers.spawnHazard(hzList[Math.floor(Math.random() * hzList.length)]);
      }
    }

    Ent.updateEnemies(dt, state, helpers);
    if (state.boss && state.boss.alive) Ent.updateBoss(dt, state, helpers);

    for (let i = 0; i < state.bullets.length; i++) {
      const b = state.bullets[i];
      if (!b || b.dead) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0 || b.x < cfg.WALL_PAD || b.x > cfg.ARENA_W - cfg.WALL_PAD || b.y < cfg.WALL_PAD || b.y > cfg.ARENA_H - cfg.WALL_PAD) {
        b.dead = true;
        continue;
      }

      if (b.fromPlayer) {
        let hit = false;
        for (const e of state.enemies) {
          if (e.hp <= 0 || b.hitIds.has(e.id)) continue;
          if (Ent.dist(b.x, b.y, e.x, e.y) < b.radius + e.radius) {
            b.hitIds.add(e.id);
            helpers.damageEnemy(e, b.damage, b.isCrit);

            if (b.ricochetLeft > 0) {
              b.ricochetLeft--;
              let next = null, nd = 340;
              for (const cand of state.enemies) {
                if (cand.hp > 0 && !b.hitIds.has(cand.id)) {
                  const d = Ent.dist(b.x, b.y, cand.x, cand.y);
                  if (d < nd) { nd = d; next = cand; }
                }
              }
              if (next) {
                const a = Math.atan2(next.y - b.y, next.x - b.x);
                const sp = Math.hypot(b.vx, b.vy);
                b.vx = Math.cos(a) * sp;
                b.vy = Math.sin(a) * sp;
              } else hit = true;
            } else hit = true;
            break;
          }
        }

        if (!hit && state.boss && state.boss.alive && Ent.dist(b.x, b.y, state.boss.x, state.boss.y) < b.radius + state.boss.radius) {
          helpers.damageBoss(b.damage, b.isCrit);
          hit = true;
        }
        if (hit) b.dead = true;
      } else {
        if (p.alive && Ent.dist(b.x, b.y, p.x, p.y) < b.radius + p.radius - 4) {
          helpers.damagePlayer(b.damage);
          b.dead = true;
        }
      }
    }

    state.bullets = state.bullets.filter((b) => b && !b.dead);
    state.enemies = state.enemies.filter((e) => e.hp > 0);

    for (let i = state.hazards.length - 1; i >= 0; i--) {
      const hz = state.hazards[i];
      hz.elapsed += dt;
      if (!hz.active && hz.elapsed >= hz.warnTime) {
        hz.active = true;
        if (hz.kind === 'time_bomb') {
          helpers.spawnRing(hz.x, hz.y, cfg.COLORS.lime, 130);
          helpers.spawnParticles(hz.x, hz.y, cfg.COLORS.lime, 20, 250);
          for (const e of state.enemies) {
            if (Ent.dist(hz.x, hz.y, e.x, e.y) < hz.radius) helpers.damageEnemy(e, 75, true, true);
          }
          if (state.boss && state.boss.alive && Ent.dist(hz.x, hz.y, state.boss.x, state.boss.y) < hz.radius + state.boss.radius) {
            helpers.damageBoss(85, true);
          }
        } else {
          state.shake = Math.max(state.shake, 7);
        }
      }

      if (hz.active && p.alive && hz.kind !== 'time_bomb') {
        if (hz.kind === 'laser_grid') {
          const d = Ent.pointToSegmentDist(p.x, p.y, hz.x1, hz.y1, hz.x2, hz.y2);
          if (d < (hz.width / 2) + p.radius - 4) helpers.damagePlayer(hz.damage);
        } else if (!hz.damaged && Ent.dist(p.x, p.y, hz.x, hz.y) < hz.radius + p.radius - 6) {
          hz.damaged = true;
          helpers.damagePlayer(hz.damage);
        }
      }

      if (hz.elapsed >= hz.warnTime + hz.activeTime) state.hazards.splice(i, 1);
    }

    for (let i = state.pickups.length - 1; i >= 0; i--) {
      const pk = state.pickups[i];
      pk.life -= dt;
      if (p.alive && Ent.dist(p.x, p.y, pk.x, pk.y) < p.radius + 20) {
        p.hp = Math.min(p.maxHp, p.hp + pk.heal);
        window.SFX.promptPick();
        helpers.addFloatingText(p.x, p.y - 44, `+${pk.heal} HP`, cfg.COLORS.lime, 16);
        helpers.spawnParticles(pk.x, pk.y, cfg.COLORS.lime, 10, 150);
        state.pickups.splice(i, 1);
        continue;
      }
      if (pk.life <= 0) state.pickups.splice(i, 1);
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= 0.94; pt.vy *= 0.94;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.afterimages.length - 1; i >= 0; i--) {
      state.afterimages[i].life -= dt;
      state.afterimages[i].alpha *= 0.88;
      if (state.afterimages[i].life <= 0) state.afterimages.splice(i, 1);
    }
    for (let i = state.lightningArcs.length - 1; i >= 0; i--) {
      state.lightningArcs[i].life -= dt;
      if (state.lightningArcs[i].life <= 0) state.lightningArcs.splice(i, 1);
    }
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y += ft.vy * dt; ft.life -= dt;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }

    const visW = state.viewW / state.zoom;
    const visH = state.viewH / state.zoom;
    const camX = visW >= cfg.ARENA_W
      ? cfg.ARENA_W / 2
      : Ent.clamp(p.x + p.vx * 0.14, visW / 2 - 40, cfg.ARENA_W - visW / 2 + 40);
    const camY = visH >= cfg.ARENA_H
      ? cfg.ARENA_H / 2
      : Ent.clamp(p.y + p.vy * 0.14, visH / 2 - 40, cfg.ARENA_H - visH / 2 + 40);
    state.camera.x += (camX - state.camera.x) * Math.min(1, dt * 7);
    state.camera.y += (camY - state.camera.y) * Math.min(1, dt * 7);

    if (p.alive && state.stageKills >= state.stageTarget && state.enemies.length === 0 && (!state.boss || !state.boss.alive)) {
      if (state.gameType === 'campaign' && state.stageIndex < cfg.STAGES.length - 1) openPromptSelection();
      else if (state.gameType === 'endless') openPromptSelection();
    }

    updateHUD();
  }

  function updateHUD() {
    const p = state.player;
    if (!p) return;

    const hpPct = (p.hp / p.maxHp) * 100;
    const fill = $('hud-hp-fill');
    fill.style.width = `${hpPct}%`;
    fill.classList.toggle('healthy', hpPct > 40);
    $('hud-hp-ghost').style.width = `${hpPct}%`;
    $('hud-hp-text').textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;

    $('hud-score').textContent = state.score.toLocaleString('ru-RU');
    const comboEl = $('hud-combo');
    if (state.combo > 1.05) {
      comboEl.textContent = `x${state.combo.toFixed(1)}`;
      comboEl.classList.remove('hidden');
    } else comboEl.classList.add('hidden');

    if (state.boss && state.boss.alive) {
      $('boss-hp-fill').style.width = `${(state.boss.hp / state.boss.maxHp) * 100}%`;
      $('boss-phase').textContent = `ФАЗА ${state.boss.phase}/3`;
    } else {
      const pct = Math.min(100, (state.stageKills / Math.max(1, state.stageTarget)) * 100);
      $('hud-stage-fill').style.width = `${pct}%`;
      $('hud-stage-count').textContent = `${Math.min(state.stageKills, state.stageTarget)}/${state.stageTarget}`;
    }

    updateSkillCard('skill-dash', 'cd-dash', p.dashCd, p.dashCooldown);
    updateSkillCard('skill-clone', 'cd-clone', p.cloneCd, p.cloneCooldown);
    updateSkillCard('skill-rewind', 'cd-rewind', p.rewindCd, p.rewindCooldown);

    const healBadge = $('rewind-heal-badge');
    const snap = p.history[0];
    const healAmt = snap ? Math.round(snap.hp - p.hp) : 0;
    if (healAmt >= 8 && p.rewindCd <= 0) {
      healBadge.textContent = `+${healAmt} HP`;
      healBadge.classList.remove('hidden');
      $('skill-rewind').classList.add('ready-glow');
    } else {
      healBadge.classList.add('hidden');
      $('skill-rewind').classList.remove('ready-glow');
    }
  }

  function updateSkillCard(cardId, cdId, cd, maxCd) {
    const card = $(cardId);
    const overlay = $(cdId);
    if (cd > 0) {
      card.classList.add('on-cooldown');
      overlay.style.height = `${Math.min(100, (cd / maxCd) * 100)}%`;
    } else {
      card.classList.remove('on-cooldown');
      overlay.style.height = '0%';
    }
  }

  function unlockAchievement(id) {
    if (STORAGE.achievements.has(id)) return;
    const ach = cfg.ACHIEVEMENTS.find((a) => a.id === id);
    if (!ach) return;

    STORAGE.achievements.add(id);
    localStorage.setItem('runi_achs', JSON.stringify([...STORAGE.achievements]));
    window.SFX.achievement();

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `
      <span style="font-size:24px">${ach.icon}</span>
      <div>
        <div class="toast-label">АЧИВКА РАЗБЛОКИРОВАНА!</div>
        <div class="toast-name">${ach.title}</div>
      </div>
    `;
    $('toast-container').appendChild(toast);
    setTimeout(() => toast.remove(), 3600);
    refreshMenuStats();
  }

  function buildStatsHtml() {
    const mins = Math.floor(state.runTime / 60);
    const secs = String(Math.floor(state.runTime % 60)).padStart(2, '0');
    return `
      <div class="res-stat"><span>СЧЁТ</span><strong class="accent-lime">${state.score.toLocaleString('ru-RU')}</strong></div>
      <div class="res-stat"><span>ДЕБАГНУТО БАГОВ</span><strong>${state.totalKills}</strong></div>
      <div class="res-stat"><span>ВРЕМЯ ЗАБЕГА</span><strong>${mins}:${secs}</strong></div>
      <div class="res-stat"><span>ОТКАТОВ CTRL+Z</span><strong class="accent-cyan">${state.rewindsUsed}</strong></div>
    `;
  }

  function endGame(isVictory) {
    state.mode = isVictory ? 'VICTORY' : 'GAMEOVER';
    $('hud').classList.add('hidden');
    $('ai-alert').classList.add('hidden');

    if (state.score > STORAGE.bestScore) {
      STORAGE.bestScore = state.score;
      localStorage.setItem('runi_best_score', String(STORAGE.bestScore));
    }
    refreshMenuStats();

    if (isVictory) {
      window.SFX.setMusic('menu');
      const grade = state.score >= 52000 ? 'S+' : state.score >= 34000 ? 'S' : state.score >= 20000 ? 'A' : 'B';
      $('victory-grade').textContent = grade;
      $('victory-stats').innerHTML = buildStatsHtml();
      $('screen-victory').classList.remove('hidden');
    } else {
      window.SFX.setMusic('menu');
      const quotes = [
        '«Нейросеть оказалась хитрее... Совет: жми E (Ctrl+Z) сразу после удара, чтобы вернуть HP!»',
        '«Баги захватили сервер. Попробуй чаще бросать клона (Q) — враги отвлекаются на него!»',
        '«Синтаксическая ошибка! Помни: рывок SPACE (Ctrl+X) режет пули насквозь.»'
      ];
      $('gameover-quote').textContent = quotes[Math.floor(Math.random() * quotes.length)];
      $('gameover-stats').innerHTML = buildStatsHtml();
      $('screen-gameover').classList.remove('hidden');
    }
  }

  function hideAllScreens() {
    ['screen-menu', 'screen-intro', 'screen-prompt', 'screen-pause', 'screen-gameover', 'screen-victory', 'modal-controls', 'modal-achievements']
      .forEach((id) => $(id).classList.add('hidden'));
  }

  function beginRun(gameType, skipIntro = false) {
    window.SFX.init();
    state.gameType = gameType;
    state.player = Ent.createPlayer();
    state.clones = [];
    state.enemies = [];
    state.boss = null;
    state.bullets = [];
    state.hazards = [];
    state.pickups = [];
    state.particles = [];
    state.afterimages = [];
    state.lightningArcs = [];
    state.floatingTexts = [];
    state.score = 0;
    state.combo = 1.0;
    state.comboTimer = 0;
    state.runTime = 0;
    state.totalKills = 0;
    state.rewindsUsed = 0;
    state.promptsPicked = [];
    state.endlessWave = 1;
    state.wireframeFactor = 0;
    state.runiBark = null;
    state.frogBark = null;
    state.camera.x = state.player.x;
    state.camera.y = state.player.y;
    renderActivePromptsHUD();

    hideAllScreens();
    if (gameType === 'campaign' && !skipIntro) playIntro();
    else launchGameplay();
  }

  function playIntro() {
    state.mode = 'INTRO';
    const body = $('intro-lines');
    body.innerHTML = '';
    $('screen-intro').classList.remove('hidden');
    window.SFX.setMusic('menu');

    state.introTimers.forEach(clearTimeout);
    state.introTimers = [];

    cfg.INTRO_LINES.forEach((line, idx) => {
      const t = setTimeout(() => {
        const div = document.createElement('div');
        div.className = `intro-line ${line.cls}`;
        div.textContent = line.text;
        body.appendChild(div);
        window.SFX.hit(line.cls === 'ok');
      }, idx * 600);
      state.introTimers.push(t);
    });
  }

  function launchGameplay() {
    state.introTimers.forEach(clearTimeout);
    state.introTimers = [];
    hideAllScreens();
    $('hud').classList.remove('hidden');
    state.mode = 'PLAYING';
    startStage(0);
  }

  function returnToMenu() {
    hideAllScreens();
    $('hud').classList.add('hidden');
    state.mode = 'MENU';
    window.SFX.setMusic('menu');
    refreshMenuStats();
    $('screen-menu').classList.remove('hidden');
  }

  function togglePause() {
    if (state.mode === 'PLAYING') {
      state.mode = 'PAUSED';
      $('screen-pause').classList.remove('hidden');
    } else if (state.mode === 'PAUSED') {
      state.mode = 'PLAYING';
      $('screen-pause').classList.add('hidden');
    }
  }

  function setAutoAim(enabled) {
    state.autoAim = enabled;
    $('btn-autoaim').classList.toggle('active', enabled);
    $('autoaim-label').textContent = enabled ? 'АВТО' : 'МЫШЬ';
    $('menu-autoaim-check').checked = enabled;
  }

  function updateMuteUI() {
    const m = window.SFX.muted;
    $('btn-mute').textContent = m ? '🔇' : '🔊';
    $('btn-menu-mute').textContent = m ? '🔇 Звук: ВЫКЛ' : '🔊 Звук: ВКЛ';
  }

  function refreshMenuStats() {
    $('menu-best-score').textContent = STORAGE.bestScore.toLocaleString('ru-RU');
    $('menu-ach-count').textContent = `${STORAGE.achievements.size}/${cfg.ACHIEVEMENTS.length}`;
    const st = $('menu-campaign-status');
    st.textContent = STORAGE.campaignCleared ? 'ДЕБАГНУТО ✓' : 'ЗАРАЖЕНО';
    st.className = `mono-num ${STORAGE.campaignCleared ? 'accent-lime' : 'accent-purple'}`;
  }

  function openAchievementsModal() {
    $('achievements-list').innerHTML = cfg.ACHIEVEMENTS.map((a) => {
      const ok = STORAGE.achievements.has(a.id);
      return `
        <div class="ach-card ${ok ? 'unlocked' : ''}">
          <div class="ach-icon">${a.icon}</div>
          <div>
            <div class="ach-title">${a.title}</div>
            <div class="ach-desc">${a.desc}</div>
          </div>
        </div>
      `;
    }).join('');
    $('modal-achievements').classList.remove('hidden');
  }

  function resize() {
    state.viewW = window.innerWidth;
    state.viewH = window.innerHeight;
    state.dpr = state.viewW >= 1920 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    state.zoom = Ent.clamp(Math.min(state.viewW / 1520, state.viewH / 980), 0.85, 1.32);

    canvas.width = Math.floor(state.viewW * state.dpr);
    canvas.height = Math.floor(state.viewH * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('keydown', (e) => {
    window.SFX.init();
    state.keys.add(e.code);

    if (state.mode === 'INTRO' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault(); launchGameplay(); return;
    }
    if (state.mode === 'PROMPT') {
      if (e.code === 'Digit1') selectPrompt(0);
      if (e.code === 'Digit2') selectPrompt(1);
      if (e.code === 'Digit3') selectPrompt(2);
      return;
    }
    if (state.mode === 'GAMEOVER' && e.code === 'KeyR') {
      beginRun(state.gameType, true); return;
    }
    if (e.code === 'Escape') {
      if (!$('modal-controls').classList.contains('hidden')) $('modal-controls').classList.add('hidden');
      else if (!$('modal-achievements').classList.contains('hidden')) $('modal-achievements').classList.add('hidden');
      else if (state.mode === 'PLAYING' || state.mode === 'PAUSED') togglePause();
      return;
    }
    if (e.code === 'KeyM') {
      window.SFX.toggleMute(); updateMuteUI(); return;
    }
    if (state.mode !== 'PLAYING') return;

    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      e.preventDefault(); triggerDash();
    } else if (e.code === 'KeyQ') triggerClone();
    else if (e.code === 'KeyE') triggerRewind();
    else if (e.code === 'Tab') { e.preventDefault(); setAutoAim(!state.autoAim); }
  });

  window.addEventListener('keyup', (e) => state.keys.delete(e.code));
  window.addEventListener('blur', () => state.keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    state.mouseScreen.x = e.clientX;
    state.mouseScreen.y = e.clientY;
  });

  canvas.addEventListener('mousedown', (e) => {
    window.SFX.init();
    if (e.button === 0) state.mouseDown = true;
    if (e.button === 2 && state.mode === 'PLAYING') triggerClone();
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) state.mouseDown = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  $('btn-play-campaign').onclick = () => beginRun('campaign', false);
  $('btn-play-endless').onclick = () => beginRun('endless', true);
  $('btn-skip-intro').onclick = () => launchGameplay();
  $('btn-resume').onclick = () => togglePause();
  $('btn-pause').onclick = () => togglePause();
  $('btn-pause-restart').onclick = () => beginRun(state.gameType, true);
  $('btn-pause-menu').onclick = () => returnToMenu();
  $('btn-retry').onclick = () => beginRun(state.gameType, true);
  $('btn-gameover-menu').onclick = () => returnToMenu();
  $('btn-victory-endless').onclick = () => beginRun('endless', true);
  $('btn-victory-replay').onclick = () => beginRun('campaign', true);
  $('btn-victory-menu').onclick = () => returnToMenu();

  $('btn-open-controls').onclick = () => $('modal-controls').classList.remove('hidden');
  $('btn-close-controls').onclick = () => $('modal-controls').classList.add('hidden');
  $('btn-open-achievements').onclick = () => openAchievementsModal();
  $('btn-close-achievements').onclick = () => $('modal-achievements').classList.add('hidden');

  $('btn-autoaim').onclick = () => setAutoAim(!state.autoAim);
  $('menu-autoaim-check').onchange = (e) => setAutoAim(e.target.checked);

  const onMuteClick = () => { window.SFX.init(); window.SFX.toggleMute(); updateMuteUI(); };
  $('btn-mute').onclick = onMuteClick;
  $('btn-menu-mute').onclick = onMuteClick;

  $('skill-dash').onclick = () => state.mode === 'PLAYING' && triggerDash();
  $('skill-clone').onclick = () => state.mode === 'PLAYING' && triggerClone();
  $('skill-rewind').onclick = () => state.mode === 'PLAYING' && triggerRewind();

  let lastTs = performance.now();
  function loop(ts) {
    requestAnimationFrame(loop);
    try {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      state.time += dt;

      if (state.mode === 'MENU' || state.mode === 'INTRO') {
        window.Renderer.renderMenuScene(ctx, state.viewW, state.viewH, state.time, state.mouseScreen.x, state.mouseScreen.y);
      } else {
        if (state.mode === 'PLAYING') updateGame(dt);
        window.Renderer.renderGame(ctx, state.viewW, state.viewH, state);
      }
    } catch (err) {
      console.error('Frame error:', err);
    }
  }

  refreshMenuStats();
  updateMuteUI();
  setAutoAim(false);
  requestAnimationFrame(loop);
})();