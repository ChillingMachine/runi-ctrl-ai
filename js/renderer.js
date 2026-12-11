// Движок рендеринга «ПРОТОКОЛ РУНИ» — 60+ FPS кибер-графика, 4 ракурса Руни, реплики и пасхалки
window.Renderer = {
  renderGame(ctx, w, h, state) {
    const cfg = window.CONFIG;
    const cam = state.camera;
    const zoom = state.zoom || 1;

    ctx.save();
    ctx.fillStyle = cfg.COLORS.bg;
    ctx.fillRect(0, 0, w, h);

    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 2 : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 2 : 0;

    ctx.save();
    ctx.translate(Math.round(w / 2 + shakeX), Math.round(h / 2 + shakeY));
    ctx.scale(zoom, zoom);
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    // 1. Арена
    this.drawArena(ctx, state);

    // 2. Угрозы и пикапы
    for (const hz of state.hazards) this.drawHazard(ctx, hz, state.time);
    for (const pk of state.pickups) this.drawPickup(ctx, pk, state.time);

    // 3. Послеобразы рывка CTRL+X и перемотки CTRL+Z (чисто и эффектно, без вечного хвоста!)
    for (const af of state.afterimages) {
      this.drawRuni(ctx, af, state.time, {
        isAfterimage: true,
        isRewind: !!af.isRewind,
        alpha: af.alpha
      });
    }

    // 4. Y-сортировка 2.5D сущностей
    const drawList = [];
    if (state.player && state.player.alive) drawList.push({ y: state.player.y, type: 'player', obj: state.player });
    for (const cl of state.clones) drawList.push({ y: cl.y, type: 'clone', obj: cl });
    for (const en of state.enemies) drawList.push({ y: en.y, type: 'enemy', obj: en });
    if (state.boss && state.boss.alive) drawList.push({ y: state.boss.y, type: 'boss', obj: state.boss });
    drawList.sort((a, b) => a.y - b.y);

    for (const item of drawList) {
      if (item.type === 'player') this.drawRuni(ctx, item.obj, state.time, { isClone: false });
      else if (item.type === 'clone') this.drawRuni(ctx, item.obj, state.time, { isClone: true });
      else if (item.type === 'enemy') this.drawEnemy(ctx, item.obj, state.time);
      else if (item.type === 'boss') this.drawBoss(ctx, item.obj, state.time);
    }

    // 5. Орбитальные застёжки-руны
    if (state.player && state.player.alive && state.player.mods.orbitals > 0) {
      this.drawOrbitals(ctx, state.player, state.time);
    }

    // 6. Молнии, пули, частицы, тексты
    for (const arc of state.lightningArcs) this.drawLightning(ctx, arc);
    for (const b of state.bullets) this.drawBullet(ctx, b, state.time);
    for (const pt of state.particles) this.drawParticle(ctx, pt);
    for (const ft of state.floatingTexts) this.drawFloatingText(ctx, ft);

    // 7. Живая реплика над Руни
    if (state.player && state.player.alive && state.runiBark && state.runiBark.timer > 0) {
      this.drawSpeechBubble(ctx, state.player.x, state.player.y - 84, state.runiBark.text, cfg.COLORS.lime, state.runiBark.timer);
    }

    // 8. Прицел
    if (state.player && state.player.alive && state.mode === 'PLAYING') {
      this.drawAimIndicator(ctx, state);
    }

    ctx.restore();
    this.drawScreenFX(ctx, w, h, state);
    ctx.restore();
  },

  // ==================== ГЛАВНОЕ МЕНЮ: ЧЁТКИЙ ГЕРОЙСКИЙ РУНИ ====================
  renderMenuScene(ctx, w, h, time, mouseX, mouseY) {
    const cfg = window.CONFIG;
    ctx.save();

    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 50, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    grad.addColorStop(0, '#231340');
    grad.addColorStop(0.55, '#110a22');
    grad.addColorStop(1, '#07050e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(157, 78, 221, 0.14)';
    ctx.lineWidth = 1;
    const gridStep = 64;
    const offset = (time * 24) % gridStep;
    ctx.beginPath();
    for (let x = 0; x < w; x += gridStep) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = offset; y < h; y += gridStep) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();

    const glyphs = ['WASD', 'CTRL+AI', '01', '♦', 'RUNI', 'CTRL+Z', 'PROMPT'];
    ctx.font = '700 13px "JetBrains Mono", monospace';
    for (let i = 0; i < 18; i++) {
      const px = ((i * 211 + time * (14 + (i % 5) * 4)) % (w + 140)) - 70;
      const py = ((i * 139 + Math.sin(time + i) * 32) % h + h) % h;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(200, 245, 66, 0.15)' : 'rgba(0, 245, 212, 0.14)';
      ctx.fillText(glyphs[i % glyphs.length], px, py);
    }

    if (w > 980) {
      const rx = Math.max(140, Math.min(w * 0.17, (w - 630) * 0.48));
      const ry = h * 0.62;
      const aimAngle = Math.atan2(mouseY - (ry - 65), mouseX - rx);

      // Прожектор позади Руни
      const spot = ctx.createRadialGradient(rx, ry - 52, 10, rx, ry - 52, 165);
      spot.addColorStop(0, 'rgba(157, 78, 221, 0.4)');
      spot.addColorStop(0.55, 'rgba(0, 245, 212, 0.1)');
      spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = spot;
      ctx.beginPath();
      ctx.arc(rx, ry - 52, 165, 0, Math.PI * 2);
      ctx.fill();

      // Рунический постамент
      ctx.save();
      ctx.translate(rx, ry + 30);
      ctx.scale(1, 0.36);
      ctx.strokeStyle = 'rgba(157, 78, 221, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 74 + Math.sin(time * 2) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(200, 245, 66, 0.55)';
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, 56, time * 0.7, time * 0.7 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const demoRuni = {
        x: rx, y: ry, vx: Math.sin(time * 1.4) * 30, vy: 0, aimAngle,
        scale: 2.25, hitFlash: 0, invuln: 0, dashTimer: 0,
        castGlow: 0.4 + Math.sin(time * 2.5) * 0.25,
        walkPhase: 0, capeSwayX: Math.sin(time * 2.1) * 5, capeSwayY: Math.cos(time * 1.6) * 1.5
      };
      this.drawRuni(ctx, demoRuni, time, { isClone: false });

      ctx.font = '800 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = cfg.COLORS.lime;
      ctx.fillText('РУНИ // МАСКОТ WASD', rx, ry + 76);
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText('готов дебажить реальность', rx, ry + 94);

      // Справа — чёткая пасхалка: плюшевая лягушка
      const fx = Math.min(w - 140, w - (w - 630) * 0.48);
      const fy = h * 0.62;
      const fSpot = ctx.createRadialGradient(fx, fy, 5, fx, fy, 110);
      fSpot.addColorStop(0, 'rgba(200, 245, 66, 0.24)');
      fSpot.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = fSpot;
      ctx.beginPath(); ctx.arc(fx, fy, 110, 0, Math.PI * 2); ctx.fill();

      this.drawPlushFrog(ctx, fx, fy, 1.85, time);
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(200, 245, 66, 0.72)';
      ctx.fillText('GL HF, ИГРОК!', fx, fy + 64);
    }

    ctx.restore();
  },

  drawArena(ctx, state) {
    const cfg = window.CONFIG;
    const W = cfg.ARENA_W;
    const H = cfg.ARENA_H;
    const wf = state.wireframeFactor || 0;
    const pad = cfg.WALL_PAD;

    ctx.save();
    const floorGrad = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, W * 0.68);
    if (wf > 0.4) {
      floorGrad.addColorStop(0, '#0a2229');
      floorGrad.addColorStop(1, '#040a10');
    } else {
      floorGrad.addColorStop(0, '#191130');
      floorGrad.addColorStop(0.65, '#100b1e');
      floorGrad.addColorStop(1, '#090612');
    }
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 0, W, H);

    const cell = 80;
    ctx.strokeStyle = wf > 0.35 ? `rgba(0, 245, 212, ${0.16 + wf * 0.16})` : cfg.COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = cell; x < W; x += cell) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = cell; y < H; y += cell) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();

    // Фирменные клавиши W A S D по углам пола
    const cornerKeys = [
      { ch: 'W', x: pad + 72, y: pad + 72 },
      { ch: 'A', x: pad + 72, y: H - pad - 72 },
      { ch: 'S', x: W - pad - 72, y: H - pad - 72 },
      { ch: 'D', x: W - pad - 72, y: pad + 72 }
    ];
    ctx.font = '900 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ck of cornerKeys) {
      ctx.strokeStyle = wf > 0.35 ? 'rgba(0, 245, 212, 0.16)' : 'rgba(157, 78, 221, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(ck.x - 24, ck.y - 24, 48, 48, 10);
      ctx.stroke();
      ctx.fillStyle = wf > 0.35 ? 'rgba(0, 245, 212, 0.2)' : 'rgba(200, 245, 66, 0.14)';
      ctx.fillText(ck.ch, ck.x, ck.y + 1);
    }
    ctx.textBaseline = 'alphabetic';

    // Центральная эмблема арены
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.strokeStyle = wf > 0.35 ? 'rgba(0, 245, 212, 0.28)' : 'rgba(157, 78, 221, 0.26)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 175, 0, Math.PI * 2); ctx.stroke();

    ctx.strokeStyle = 'rgba(200, 245, 66, 0.16)';
    ctx.setLineDash([16, 12]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 140, state.time * 0.18, state.time * 0.18 + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(229, 173, 99, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -48); ctx.lineTo(36, 0); ctx.lineTo(0, 48); ctx.lineTo(-36, 0);
    ctx.closePath(); ctx.stroke();

    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = wf > 0.35 ? 'rgba(0, 245, 212, 0.22)' : 'rgba(255, 255, 255, 0.08)';
    ctx.fillText('WASD × CTRL+AI', 0, 84);
    if (wf > 0.35) {
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(0, 245, 212, 0.35)';
      ctx.fillText('RENDER_MODE: WIREFRAME_OVERRIDE', 0, -76);
    }
    ctx.restore();

    // Двойная неоновая рамка (без тормозов)
    const wallCol = wf > 0.35 ? cfg.COLORS.cyan : cfg.COLORS.purple;
    ctx.strokeStyle = wf > 0.35 ? 'rgba(0, 245, 212, 0.22)' : 'rgba(157, 78, 221, 0.25)';
    ctx.lineWidth = 12;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
    ctx.strokeStyle = wallCol;
    ctx.lineWidth = 3;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

    const corners = [
      [pad + 16, pad - 18], [W - pad - 56, pad - 18],
      [pad + 16, H - pad + 6], [W - pad - 56, H - pad + 6]
    ];
    for (let i = 0; i < corners.length; i++) {
      const [cx, cy] = corners[i];
      ctx.fillStyle = '#1b1530';
      ctx.fillRect(cx, cy, 40, 12);
      ctx.fillStyle = (Math.floor(state.time * 4 + i) % 2 === 0) ? cfg.COLORS.lime : cfg.COLORS.cyan;
      ctx.fillRect(cx + 6, cy + 4, 6, 4);
      ctx.fillStyle = cfg.COLORS.magenta;
      ctx.fillRect(cx + 16, cy + 4, 14, 4);
    }

    const frogX = W - pad - 135;
    const frogY = pad - 18;
    this.drawPlushFrog(ctx, frogX, frogY, 0.92, state.time);
    if (state.frogBark && state.frogBark.timer > 0) {
      this.drawSpeechBubble(ctx, frogX, frogY - 30, state.frogBark.text, cfg.COLORS.cyan, state.frogBark.timer);
    }

    ctx.restore();
  },

  drawSpeechBubble(ctx, x, y, text, accent, timer) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, timer * 2.2);
    ctx.font = '700 12px "JetBrains Mono", monospace';
    const tw = ctx.measureText(text).width + 18;
    ctx.fillStyle = 'rgba(14, 10, 26, 0.94)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, y - 14, tw, 24, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 2);
    ctx.restore();
  },

  drawPlushFrog(ctx, x, y, scale, time) {
    ctx.save();
    ctx.translate(x, y + Math.sin(time * 2.5) * 1.5);
    ctx.scale(scale, scale);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath(); ctx.ellipse(0, 18, 18, 6, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#483b8a';
    ctx.beginPath(); ctx.roundRect(-13, 2, 26, 15, 6); ctx.fill();

    ctx.fillStyle = '#73b369';
    ctx.beginPath();
    ctx.ellipse(-12, 16, 5, 4, -0.3, 0, Math.PI * 2);
    ctx.ellipse(12, 16, 5, 4, 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7ec274';
    ctx.beginPath(); ctx.ellipse(0, -6, 17, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-10, -17, 6.5, 0, Math.PI * 2); ctx.arc(10, -17, 6.5, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#2d2442';
    ctx.beginPath(); ctx.arc(-10, -17, 4.2, 0, Math.PI * 2); ctx.arc(10, -17, 4.2, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = '#c8f542';
    ctx.lineWidth = 1.5;
    [-10, 10].forEach((ex) => {
      ctx.beginPath();
      ctx.moveTo(ex - 2, -19); ctx.lineTo(ex + 2, -15);
      ctx.moveTo(ex + 2, -19); ctx.lineTo(ex - 2, -15);
      ctx.stroke();
    });

    ctx.strokeStyle = '#2d3b29';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, -5, 8, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.restore();
  },

  // ==================== МАСКОТ РУНИ (СТРОГО ПО РЕФЕРЕНСУ — ВЫТЯНУТЫЙ СИЛУЭТ!) ====================
  drawRuni(ctx, p, time, opts = {}) {
    const cfg = window.CONFIG;
    const isClone = !!opts.isClone;
    const isAfterimage = !!opts.isAfterimage;
    const isRewind = !!opts.isRewind;
    const scale = p.scale || 1.32;

    const aim = p.aimAngle || 0;
    const cosA = Math.cos(aim);
    const sinA = Math.sin(aim);
    let view = 'front';
    let flipX = 1;
    if (sinA < -0.68) view = 'back';
    else if (sinA > 0.58) view = 'front';
    else { view = 'side'; flipX = cosA < 0 ? -1 : 1; }

    const speed = Math.hypot(p.vx || 0, p.vy || 0);
    const isMoving = speed > 18;
    const bob = isMoving ? Math.abs(Math.sin((p.walkPhase || 0) * 2)) * -3.5 : Math.sin(time * 3.0) * 1.5;
    const swayX = (p.capeSwayX || 0) * flipX;
    const swayY = p.capeSwayY || 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    if (isAfterimage) ctx.globalAlpha = opts.alpha ?? 0.35;
    else if (isClone) ctx.globalAlpha = 0.8 + Math.sin(time * 26) * 0.08;
    else if (p.invuln > 0 && Math.floor(time * 20) % 2 === 0 && p.dashTimer <= 0) ctx.globalAlpha = 0.55;

    if (!isAfterimage) {
      ctx.fillStyle = isClone ? 'rgba(0, 245, 212, 0.14)' : 'rgba(157, 78, 221, 0.16)';
      ctx.beginPath(); ctx.ellipse(0, 13 * scale, 21 * scale, 9 * scale, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.beginPath(); ctx.ellipse(0, 14 * scale, 15 * scale, 6 * scale, 0, 0, Math.PI * 2); ctx.fill();
    }

    ctx.scale(scale * flipX, scale);
    ctx.translate(0, bob);

    const cloakDark = isRewind ? '#204a2b' : isAfterimage ? '#3c1e70' : isClone ? '#0a3a44' : cfg.COLORS.runiCloakDark;
    const cloakMid = isRewind ? '#478f3c' : isAfterimage ? '#7b2cbf' : isClone ? '#116e7a' : cfg.COLORS.runiCloakMid;
    const cloakEdge = isRewind ? '#c8f542' : isAfterimage ? '#00f5d4' : isClone ? '#00f5d4' : cfg.COLORS.runiCloakEdge;
    const claspCol = isClone ? '#00f5d4' : cfg.COLORS.runiClasp;

    // 1. Стройные сапоги с отворотами (как на референсе)
    const legSwing = isMoving ? Math.sin((p.walkPhase || 0) * 2) * 5.2 : 0;
    ctx.fillStyle = isClone ? '#082c34' : '#08090f';
    ctx.beginPath(); ctx.roundRect(-7.5 + legSwing * 0.5, 0, 5.4, 14, 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-5.2 + legSwing * 0.5, 13.5, 4.8, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.roundRect(2.1 - legSwing * 0.5, 0, 5.4, 14, 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4.8 - legSwing * 0.5, 13.5, 4.8, 2.5, 0, 0, Math.PI * 2); ctx.fill();

    // 2. Длинная задняя подкладка плаща с острым вырезом
    ctx.fillStyle = cloakDark;
    ctx.beginPath();
    ctx.moveTo(-10, -27);
    ctx.lineTo(10, -27);
    ctx.quadraticCurveTo(17 - swayX * 0.6, -5, 18 - swayX, 10 + swayY * 0.4);
    ctx.lineTo(0 - swayX * 0.8, 5);
    ctx.lineTo(-18 - swayX, 10 + swayY * 0.4);
    ctx.quadraticCurveTo(-17 - swayX * 0.6, -5, -10, -27);
    ctx.closePath();
    ctx.fill();

    // 3. Чёрная внутренняя туника и пояс
    if (view !== 'back') {
      ctx.fillStyle = isClone ? '#062028' : '#08090f';
      ctx.beginPath();
      ctx.moveTo(-6.5, -26); ctx.lineTo(6.5, -26); ctx.lineTo(7.5, 3); ctx.lineTo(-7.5, 3);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = isClone ? '#0f5c66' : '#1b2236';
      ctx.fillRect(-7, -11, 14, 3);
    }

    // 4. Длинные распахнутые полы плаща и широкие рукава (точный крой с референса!)
    ctx.fillStyle = cloakMid;
    ctx.strokeStyle = cloakEdge;
    ctx.lineWidth = 1.35;

    if (view === 'back') {
      ctx.beginPath();
      ctx.moveTo(-11, -28); ctx.lineTo(11, -28);
      ctx.lineTo(20 - swayX, 9 + swayY * 0.3);
      ctx.lineTo(0 - swayX * 0.7, 3);
      ctx.lineTo(-20 - swayX, 9 + swayY * 0.3);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-12, -26); ctx.quadraticCurveTo(0, -17, 12, -26);
      ctx.lineTo(8, -32); ctx.lineTo(-8, -32);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (view === 'front') {
      // Широкие рукава
      ctx.beginPath();
      ctx.moveTo(-10, -26); ctx.lineTo(-19 - swayX * 0.3, -8); ctx.lineTo(-13 - swayX * 0.2, -5); ctx.lineTo(-7, -18);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(10, -26); ctx.lineTo(19 - swayX * 0.3, -8); ctx.lineTo(13 - swayX * 0.2, -5); ctx.lineTo(7, -18);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // Две длинные расходящиеся полы плаща
      ctx.beginPath();
      ctx.moveTo(-9, -26); ctx.lineTo(-2.5, -24); ctx.lineTo(-6.5 - swayX * 0.5, 9); ctx.lineTo(-18 - swayX * 0.85, 8);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(9, -26); ctx.lineTo(2.5, -24); ctx.lineTo(6.5 - swayX * 0.5, 9); ctx.lineTo(18 - swayX * 0.85, 8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-10, -27); ctx.lineTo(8, -26); ctx.lineTo(12 - swayX * 0.4, 8); ctx.lineTo(-17 - swayX, 10);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(2, -23); ctx.lineTo(16, -14); ctx.lineTo(12, -6); ctx.lineTo(-2, -14);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      if (!isAfterimage && (p.castGlow > 0.05 || p.dashTimer > 0)) {
        const gCol = isClone ? cfg.COLORS.cyan : cfg.COLORS.lime;
        ctx.fillStyle = isClone ? 'rgba(0, 245, 212, 0.35)' : 'rgba(200, 245, 66, 0.35)';
        ctx.beginPath(); ctx.arc(16, -11, 6 + (p.castGlow || 0) * 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = gCol;
        ctx.beginPath(); ctx.arc(16, -11, 2.8 + (p.castGlow || 0) * 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 5. Культовая полая бронзовая ромбовидная застёжка ♦ на воротнике
    if (view !== 'back') {
      const claspX = view === 'side' ? 6.5 : 0;
      ctx.save();
      ctx.translate(claspX, -25.5);
      // Воротниковая складка
      ctx.fillStyle = cloakMid;
      ctx.strokeStyle = cloakEdge;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, 0, view === 'side' ? 7 : 11, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Полый ромб-застёжка
      ctx.fillStyle = '#090a12';
      ctx.strokeStyle = claspCol;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(0, -4.8); ctx.lineTo(3.8, 0); ctx.lineTo(0, 4.8); ctx.lineTo(-3.8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Блик металла
      ctx.fillStyle = '#fff5d6';
      ctx.fillRect(-0.8, -4, 1.6, 1.5);
      ctx.restore();
    }

    // 6. Остроконечный высокий капюшон Руни
    ctx.fillStyle = cloakMid;
    ctx.strokeStyle = cloakEdge;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (view === 'side') {
      ctx.moveTo(-12, -26);
      ctx.quadraticCurveTo(-15, -42, -3, -50);
      ctx.quadraticCurveTo(9, -51, 15, -39);
      ctx.lineTo(11, -26);
      ctx.closePath();
    } else {
      ctx.moveTo(-14, -26);
      ctx.quadraticCurveTo(-15, -43, 0, -51);
      ctx.quadraticCurveTo(15, -43, 14, -26);
      ctx.quadraticCurveTo(0, -22, -14, -26);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();

    // 7. Лицо в тени + культовые белые полуприкрытые глаза
    if (view !== 'back') {
      ctx.fillStyle = isClone ? '#041c24' : cfg.COLORS.runiShadow;
      ctx.beginPath();
      if (view === 'side') ctx.ellipse(6.5, -36, 6.2, 8.6, 0.1, 0, Math.PI * 2);
      else ctx.ellipse(0, -36.5, 9.2, 9.0, 0, 0, Math.PI * 2);
      ctx.fill();

      const blinkCycle = (time + (isClone ? 1.5 : 0)) % 3.8;
      const isBlinking = blinkCycle > 3.68 && !p.hitFlash && p.dashTimer <= 0;

      if (!isBlinking && !isAfterimage) {
        const lookX = Math.max(-2, Math.min(2, cosA * flipX * 2));
        const lookY = Math.max(-1.6, Math.min(1.6, sinA * 1.6));
        const eyeColor = p.hitFlash > 0
          ? '#ff8aa8'
          : isClone ? cfg.COLORS.cyan
            : (p.dashTimer > 0 || p.castGlow > 0.65) ? cfg.COLORS.lime : cfg.COLORS.runiEyes;

        ctx.fillStyle = eyeColor;
        const eyeH = p.hitFlash > 0 ? 3.8 : (p.dashTimer > 0 ? 2.1 : 3.2);

        if (view === 'side') {
          this._drawRuniEye(ctx, 8.2 + lookX * 0.5, -36 + lookY, 3.8, eyeH, 0.12);
        } else {
          this._drawRuniEye(ctx, -4.1 + lookX, -36.2 + lookY, 3.6, eyeH, 0.14);
          this._drawRuniEye(ctx, 4.1 + lookX, -36.2 + lookY, 3.6, eyeH, -0.14);
        }
      }
    }

    if (p.hitFlash > 0 && !isAfterimage) {
      ctx.fillStyle = `rgba(255, 51, 102, ${Math.min(0.45, p.hitFlash * 2)})`;
      ctx.beginPath(); ctx.ellipse(0, -20, 18, 32, 0, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();

    if (isClone && !isAfterimage) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.45)';
      ctx.lineWidth = 1;
      for (let sy = -56; sy < 14; sy += 7) {
        ctx.beginPath(); ctx.moveTo(-20, sy); ctx.lineTo(20, sy); ctx.stroke();
      }
      ctx.font = '800 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = cfg.COLORS.cyan;
      ctx.fillText('[CTRL+V]', 0, -68);
      const ratio = Math.max(0, (p.life || 0) / (p.maxLife || 1));
      ctx.fillStyle = 'rgba(0, 245, 212, 0.25)';
      ctx.fillRect(-18, -63, 36, 3);
      ctx.fillStyle = cfg.COLORS.cyan;
      ctx.fillRect(-18, -63, 36 * ratio, 3);
      ctx.restore();
    }
  },

  _drawRuniEye(ctx, cx, cy, rx, ry, tilt) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  },

  drawOrbitals(ctx, player, time) {
    const count = player.mods.orbitals;
    const cfg = window.CONFIG;
    for (let i = 0; i < count; i++) {
      const ang = time * 3.4 + (i * Math.PI * 2) / count;
      const ox = player.x + Math.cos(ang) * 70;
      const oy = player.y - 14 + Math.sin(ang) * 52;

      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(time * 5 + i);

      ctx.fillStyle = 'rgba(200, 245, 66, 0.28)';
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = cfg.COLORS.lime;
      ctx.strokeStyle = cfg.COLORS.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -11); ctx.lineTo(8, 0); ctx.lineTo(0, 11); ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  },

  drawEnemy(ctx, e, time) {
    const cfg = window.CONFIG;
    ctx.save();
    ctx.translate(e.x, e.y);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath(); ctx.ellipse(0, e.radius * 0.72, e.radius * 0.9, e.radius * 0.36, 0, 0, Math.PI * 2); ctx.fill();

    if (e.hitFlash > 0 || e.stunTimer > 0) {
      ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3);
    }

    const flash = e.hitFlash > 0;
    const stunned = e.stunTimer > 0;

    if (e.kind === 'bug') {
      const wobble = Math.sin(time * 18 + e.seed) * 3;
      ctx.strokeStyle = stunned ? cfg.COLORS.cyan : '#ff3366';
      ctx.lineWidth = 2;
      for (let side of [-1, 1]) {
        for (let l = -1; l <= 1; l++) {
          ctx.beginPath();
          ctx.moveTo(side * 9, l * 5);
          ctx.lineTo(side * 21, l * 8 + wobble * (l === 0 ? -1 : 1));
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(0, 245, 212, 0.35)';
      ctx.beginPath(); ctx.ellipse(-2.5, -2, 14, 11, 0, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = flash ? '#ffffff' : stunned ? '#1d4d5c' : '#2a1026';
      ctx.strokeStyle = flash ? '#ffffff' : '#ff3366';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, -2, 14, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = stunned ? cfg.COLORS.cyan : '#ffea00';
      ctx.fillRect(-6, -5, 4, 4); ctx.fillRect(2, -5, 4, 4);

    } else if (e.kind === 'turret') {
      ctx.translate(0, Math.sin(time * 4.5 + e.seed) * 4 - 8);
      ctx.save();
      ctx.rotate(time * 2.2 + e.seed);
      ctx.strokeStyle = stunned ? cfg.COLORS.cyan : cfg.COLORS.magenta;
      ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      ctx.fillStyle = flash ? '#ffffff' : '#21133b';
      ctx.strokeStyle = stunned ? cfg.COLORS.cyan : '#e040fb';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -20); ctx.lineTo(18, 0); ctx.lineTo(0, 20); ctx.lineTo(-18, 0);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = flash ? '#111' : '#ff6b9d';
      ctx.fillText('404', 0, 3);

    } else if (e.kind === 'phantom') {
      ctx.translate(0, Math.sin(time * 7 + e.seed) * 4 - 6);
      ctx.fillStyle = flash ? '#ffffff' : 'rgba(157, 78, 221, 0.35)';
      ctx.beginPath();
      ctx.moveTo(0, -26); ctx.lineTo(18, 6); ctx.lineTo(6, 15); ctx.lineTo(0, 9); ctx.lineTo(-6, 15); ctx.lineTo(-18, 6);
      ctx.closePath(); ctx.fill();

      ctx.fillStyle = flash ? '#ffffff' : '#180a29';
      ctx.strokeStyle = stunned ? cfg.COLORS.cyan : '#ff3366';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -23); ctx.lineTo(14, 6); ctx.lineTo(-14, 6); ctx.closePath();
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#ff3366';
      ctx.fillRect(-6, -12, 4.5, 2.8); ctx.fillRect(1.5, -12, 4.5, 2.8);

    } else if (e.kind === 'tank') {
      const pulse = Math.sin(time * 4 + e.seed) * 2;
      ctx.translate(0, -6);
      ctx.fillStyle = flash ? '#ffffff' : '#1f1636';
      ctx.strokeStyle = stunned ? cfg.COLORS.cyan : '#b57cff';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(-22, -22, 44, 44, 7); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#3f2a68';
      ctx.fillRect(-22, -22, 10, 10); ctx.fillRect(12, -22, 10, 10);
      ctx.fillRect(-22, 12, 10, 10); ctx.fillRect(12, 12, 10, 10);

      ctx.strokeStyle = '#ff3366'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 9 + pulse * 0.4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ff3366';
      ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();

      if (!stunned) {
        const ang = e.facingAngle || 0;
        ctx.strokeStyle = 'rgba(0, 245, 212, 0.3)'; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.arc(0, 0, 32, ang - 0.85, ang + 0.85); ctx.stroke();
        ctx.strokeStyle = '#00f5d4'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(0, 0, 32, ang - 0.85, ang + 0.85); ctx.stroke();
      }
    }

    if (stunned) {
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = cfg.COLORS.cyan;
      ctx.fillText('FROZEN', 0, -e.radius - 16);
    }

    if (e.hp < e.maxHp) {
      const bw = Math.max(30, e.radius * 1.6);
      const by = -e.radius - 16;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)'; ctx.fillRect(-bw / 2, by, bw, 4);
      ctx.fillStyle = '#ff3366'; ctx.fillRect(-bw / 2, by, bw * Math.max(0, e.hp / e.maxHp), 4);
    }
    ctx.restore();
  },

  drawBoss(ctx, b, time) {
    const cfg = window.CONFIG;
    ctx.save();
    ctx.translate(b.x, b.y);

    const hover = Math.sin(time * 2.6) * 8;
    const phase = b.phase || 1;
    const coreColor = phase === 3 ? '#ff3366' : phase === 2 ? '#00f5d4' : '#e040fb';
    const flash = b.hitFlash > 0;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath(); ctx.ellipse(0, 72, 78, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, hover);

    ctx.fillStyle = phase === 3 ? 'rgba(255, 51, 102, 0.16)' : phase === 2 ? 'rgba(0, 245, 212, 0.16)' : 'rgba(224, 64, 251, 0.16)';
    ctx.beginPath(); ctx.arc(0, 0, 92, 0, Math.PI * 2); ctx.fill();

    for (let r = 0; r < 3; r++) {
      ctx.save();
      const rad = 54 + r * 19;
      const dir = r % 2 === 0 ? 1 : -1;
      ctx.rotate(time * (0.7 + r * 0.35 + phase * 0.25) * dir);

      ctx.strokeStyle = flash ? '#ffffff' : (r === 1 ? cfg.COLORS.lime : coreColor);
      ctx.globalAlpha = 0.5 + r * 0.15;
      ctx.lineWidth = r === 0 ? 3 : 2;
      ctx.setLineDash([18, 12]);
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);

      const nodes = 4 + r * 2;
      for (let n = 0; n < nodes; n++) {
        const na = (n * Math.PI * 2) / nodes;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(Math.cos(na) * rad, Math.sin(na) * rad, 3.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    if (b.phaseInvuln > 0) {
      ctx.strokeStyle = cfg.COLORS.lime; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, 74 + Math.sin(time * 24) * 4, 0, Math.PI * 2); ctx.stroke();
    }

    ctx.fillStyle = flash ? '#ffffff' : '#140b24';
    ctx.strokeStyle = flash ? '#ffffff' : coreColor;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    const lookAngle = b.lookAngle || 0;
    const lx = Math.cos(lookAngle) * 10;
    const ly = Math.sin(lookAngle) * 10;

    ctx.fillStyle = coreColor;
    ctx.beginPath(); ctx.ellipse(lx * 0.4, ly * 0.4, 25, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#07040d';
    ctx.beginPath(); ctx.ellipse(lx, ly, phase === 3 ? 6 : 9, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(lx - 3, ly - 5, 3, 0, Math.PI * 2); ctx.fill();

    if (phase >= 2) {
      [-28, 28].forEach((ox) => {
        ctx.fillStyle = '#090612'; ctx.strokeStyle = cfg.COLORS.lime; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ox, -30, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = cfg.COLORS.danger;
        ctx.beginPath(); ctx.arc(ox + lx * 0.25, -30 + ly * 0.25, 4, 0, Math.PI * 2); ctx.fill();
      });
    }
    ctx.restore();
  },

  drawHazard(ctx, hz, time) {
    const cfg = window.CONFIG;
    ctx.save();

    if (hz.kind === 'laser_grid') {
      const progress = Math.min(1, hz.elapsed / hz.warnTime);
      if (!hz.active) {
        ctx.strokeStyle = `rgba(255, 51, 102, ${0.32 + progress * 0.65})`;
        ctx.lineWidth = 2 + progress * 4;
        ctx.setLineDash([12, 8]);
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(hz.x2, hz.y2); ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = 'rgba(255, 51, 102, 0.32)'; ctx.lineWidth = (hz.width || 22) * 1.9;
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(hz.x2, hz.y2); ctx.stroke();
        ctx.strokeStyle = cfg.COLORS.danger; ctx.lineWidth = hz.width || 22;
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(hz.x2, hz.y2); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = (hz.width || 22) * 0.36;
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(hz.x2, hz.y2); ctx.stroke();
      }
    } else if (hz.kind === 'glitch_zone' || hz.kind === 'meteor_spam') {
      const progress = Math.min(1, hz.elapsed / hz.warnTime);
      ctx.translate(hz.x, hz.y);
      if (!hz.active) {
        ctx.fillStyle = `rgba(255, 51, 102, ${0.08 + progress * 0.18})`;
        ctx.beginPath(); ctx.arc(0, 0, hz.radius, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = cfg.COLORS.danger; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, hz.radius, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = cfg.COLORS.lime; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, hz.radius * progress, 0, Math.PI * 2); ctx.stroke();
      } else {
        const fade = Math.max(0, 1 - (hz.elapsed - hz.warnTime) / hz.activeTime);
        ctx.fillStyle = `rgba(255, 51, 102, ${fade * 0.55})`;
        ctx.beginPath(); ctx.arc(0, 0, hz.radius, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(0, 245, 212, ${fade * 0.8})`;
        for (let i = 0; i < 6; i++) {
          ctx.fillRect((Math.random() - 0.5) * hz.radius * 1.2, (Math.random() - 0.5) * hz.radius * 1.2, 14, 4);
        }
      }
    } else if (hz.kind === 'time_bomb') {
      const pulse = 1 + Math.sin(time * 18) * 0.12;
      ctx.translate(hz.x, hz.y);
      ctx.strokeStyle = cfg.COLORS.lime; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, 0, hz.radius * (hz.elapsed / hz.warnTime) * pulse, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  },

  drawBullet(ctx, b, time) {
    const cfg = window.CONFIG;
    ctx.save();
    ctx.translate(b.x, b.y);

    if (b.fromPlayer) {
      ctx.rotate(Math.atan2(b.vy, b.vx));
      const col = b.isCrit ? cfg.COLORS.lime : b.isClone ? cfg.COLORS.cyan : '#c792ff';

      ctx.fillStyle = col;
      ctx.globalAlpha = 0.28;
      ctx.beginPath(); ctx.ellipse(-4, 0, b.radius + 9, b.radius + 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.radius + 5, 0); ctx.lineTo(0, b.radius * 0.85);
      ctx.lineTo(-b.radius - 2, 0); ctx.lineTo(0, -b.radius * 0.85);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      const r = b.radius * (1 + Math.sin(time * 22 + b.x) * 0.1);
      const col = b.color || cfg.COLORS.danger;
      ctx.fillStyle = col; ctx.globalAlpha = 0.3;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  },

  drawPickup(ctx, pk, time) {
    const cfg = window.CONFIG;
    ctx.save();
    ctx.translate(pk.x, pk.y + Math.sin(time * 6 + pk.x) * 4);
    ctx.fillStyle = 'rgba(200, 245, 66, 0.25)';
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cfg.COLORS.lime;
    ctx.beginPath(); ctx.roundRect(-10, -10, 20, 20, 6); ctx.fill();
    ctx.fillStyle = '#0d0917';
    ctx.fillRect(-6, -2, 12, 4); ctx.fillRect(-2, -6, 4, 12);
    ctx.restore();
  },

  drawLightning(ctx, arc) {
    ctx.save();
    ctx.strokeStyle = '#00f5d4';
    ctx.lineWidth = 2.8 * (arc.life / arc.maxLife);
    ctx.beginPath();
    ctx.moveTo(arc.x1, arc.y1);
    ctx.lineTo((arc.x1 + arc.x2) / 2 + (Math.random() - 0.5) * 28, (arc.y1 + arc.y2) / 2 + (Math.random() - 0.5) * 28);
    ctx.lineTo(arc.x2, arc.y2);
    ctx.stroke();
    ctx.restore();
  },

  drawParticle(ctx, pt) {
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    if (pt.shape === 'ring') {
      ctx.strokeStyle = pt.color; ctx.lineWidth = 3 * a;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * (1.8 - a), 0, Math.PI * 2); ctx.stroke();
    } else if (pt.shape === 'square') {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * a, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  },

  drawFloatingText(ctx, ft) {
    const a = Math.max(0, ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `800 ${ft.size || 15}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000'; ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
    ctx.fillStyle = ft.color || '#ffffff'; ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  },

  drawAimIndicator(ctx, state) {
    const cfg = window.CONFIG;
    if (state.autoAim && state.lockedTarget) {
      const t = state.lockedTarget;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(state.time * 3.5);
      ctx.strokeStyle = cfg.COLORS.lime; ctx.lineWidth = 2;
      const r = (t.radius || 20) + 12;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath(); ctx.arc(0, 0, r, a + 0.2, a + 0.7); ctx.stroke();
      }
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(state.mouseWorld.x, state.mouseWorld.y);
      ctx.strokeStyle = cfg.COLORS.cyan; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = cfg.COLORS.lime;
      ctx.beginPath(); ctx.arc(0, 0, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  },

  drawScreenFX(ctx, w, h, state) {
    const cfg = window.CONFIG;

    if (state.rewindFx > 0) {
      const p = state.rewindFx;
      ctx.save();
      ctx.fillStyle = `rgba(0, 245, 212, ${p * 0.14})`;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `rgba(200, 245, 66, ${p * 0.24})`;
      for (let i = 0; i < 7; i++) ctx.fillRect(0, Math.random() * h, w, 3 + Math.random() * 10);
      ctx.font = '900 32px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(200, 245, 66, ${Math.min(1, p * 1.4)})`;
      ctx.fillText('<< REWIND // CTRL+Z', w / 2, h * 0.22);
      ctx.restore();
    }

    if (state.damageFx > 0) {
      ctx.save();
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
      grad.addColorStop(0, 'rgba(255, 51, 102, 0)');
      grad.addColorStop(1, `rgba(255, 51, 102, ${state.damageFx * 0.52})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (state.stageBanner && state.stageBanner.timer > 0) {
      const b = state.stageBanner;
      const alpha = Math.min(1, b.timer * 1.6, (b.maxTimer - b.timer) * 4 + 0.2);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = 'rgba(12, 9, 24, 0.84)';
      ctx.fillRect(0, h * 0.36, w, 92);
      ctx.fillStyle = cfg.COLORS.lime;
      ctx.fillRect(0, h * 0.36, w, 2);
      ctx.fillRect(0, h * 0.36 + 90, w, 2);

      ctx.textAlign = 'center';
      ctx.font = '900 28px "Rubik", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(b.title, w / 2, h * 0.36 + 42);
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillStyle = cfg.COLORS.cyan;
      ctx.fillText(b.subtitle, w / 2, h * 0.36 + 68);
      ctx.restore();
    }
  }
};