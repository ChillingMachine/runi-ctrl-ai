// Конфигурация игры «ПРОТОКОЛ РУНИ: WASD × Ctrl+AI»
window.CONFIG = {
  ARENA_W: 1680,
  ARENA_H: 1080,
  WALL_PAD: 44,

  COLORS: {
    bg: '#0b0816',
    grid: 'rgba(157, 78, 221, 0.14)',
    wireGrid: 'rgba(0, 245, 212, 0.22)',
    purple: '#9d4edd',
    magenta: '#e040fb',
    cyan: '#00f5d4',
    lime: '#c8f542',
    danger: '#ff3366',
    gold: '#e5ad63',
    // Палитра Руни строго по референсу
    runiCloakDark: '#121728',
    runiCloakMid: '#222b44',
    runiCloakLight: '#3b4b72',
    runiCloakEdge: '#6982ba',
    runiShadow: '#05050a',
    runiEyes: '#ffffff',
    runiClasp: '#e8b164'
  },

  PLAYER: {
    radius: 23,
    maxHp: 100,
    speed: 325,
    fireRate: 0.22,
    bulletSpeed: 760,
    bulletDamage: 21,
    critChance: 0.14,
    critMult: 1.75,
    dashCooldown: 2.2,
    dashDuration: 0.2,
    dashSpeed: 1060,
    dashDamage: 56,
    cloneCooldown: 8.5,
    cloneDuration: 6.5,
    rewindCooldown: 10.0,
    rewindSeconds: 2.5
  },

  STAGES: [
    {
      id: 1,
      name: '01 // ВХОД В СИСТЕМУ',
      subtitle: 'Первые баги прорвались в лобби WASD',
      killsTarget: 16,
      spawnInterval: 1.2,
      maxAlive: 8,
      pool: ['bug', 'bug', 'bug', 'turret'],
      hazardInterval: 12,
      hazards: ['glitch_zone']
    },
    {
      id: 2,
      name: '02 // УТЕЧКА ПАМЯТИ',
      subtitle: 'Галлюцинации ускоряются — берегись лазеров',
      killsTarget: 22,
      spawnInterval: 1.05,
      maxAlive: 10,
      pool: ['bug', 'bug', 'turret', 'phantom', 'phantom'],
      hazardInterval: 9,
      hazards: ['laser_grid', 'glitch_zone']
    },
    {
      id: 3,
      name: '03 // СБОЙ ПРОМПТА',
      subtitle: 'Тяжёлые артефакты блокируют доступ к ядру',
      killsTarget: 26,
      spawnInterval: 0.95,
      maxAlive: 11,
      pool: ['bug', 'turret', 'phantom', 'phantom', 'tank', 'tank'],
      hazardInterval: 8,
      hazards: ['laser_grid', 'glitch_zone', 'meteor_spam']
    },
    {
      id: 4,
      name: '04 // ЯДРО НЕЙРОСЕТИ',
      subtitle: 'Финальный дебаг: останови НЕЙРО-ЯДРО',
      isBoss: true,
      killsTarget: 1,
      hazardInterval: 11,
      hazards: ['laser_grid']
    }
  ],

  PROMPTS: [
    {
      id: 'ricochet',
      icon: '⚡',
      cmd: '> prompt: "рикошет_руны x2"',
      title: 'Неоновый Рикошет',
      desc: 'Рунические импульсы отскакивают от врагов к соседним целям (+2 отскока) и +15% к урону.',
      tag: 'АТАКА',
      apply: (p) => { p.mods.ricochet += 2; p.damage *= 1.15; }
    },
    {
      id: 'orbital_runes',
      icon: '💠',
      cmd: '> prompt: "орбитальная_защита"',
      title: 'Орбитальные Застёжки',
      desc: 'Вокруг Руни вращаются 2 светящихся ромба-руны: наносят урон врагам и сжигают вражеские пули.',
      tag: 'ЗАЩИТА + УРОН',
      apply: (p) => { p.mods.orbitals += 2; }
    },
    {
      id: 'twin_shot',
      icon: '✦',
      cmd: '> prompt: "мультипоток_залпа"',
      title: 'Веерный Залп',
      desc: 'Руни выпускает сразу +2 дополнительных импульса веером (82% урона на каждый луч).',
      tag: 'АТАКА',
      apply: (p) => { p.mods.extraProjectiles += 2; p.damage *= 0.82; }
    },
    {
      id: 'quantum_clone',
      icon: '👥',
      cmd: '> prompt: "ctrl+v --count=2"',
      title: 'Квантовая Копипаста',
      desc: 'CTRL+C/V создаёт сразу ДВУХ голограмм Руни, а их финальный взрыв наносит +60% урона.',
      tag: 'CTRL+C/V',
      apply: (p) => { p.mods.cloneCount += 1; p.mods.clonePower += 0.6; }
    },
    {
      id: 'razor_dash',
      icon: '✂️',
      cmd: '> prompt: "оверклок_среза"',
      title: 'Кибер-Срез',
      desc: 'Откат CTRL+X быстрее на 35%, рывок выпускает 6 осколков кода во все стороны.',
      tag: 'CTRL+X',
      apply: (p) => { p.dashCooldown *= 0.65; p.mods.dashBurst = true; }
    },
    {
      id: 'time_bomb',
      icon: '⏳',
      cmd: '> prompt: "аномалия_отката"',
      title: 'Временная Бомба',
      desc: 'CTRL+Z заряжается на 30% быстрее и оставляет взрывную аномалию на месте отката.',
      tag: 'CTRL+Z',
      apply: (p) => { p.rewindCooldown *= 0.7; p.mods.rewindBomb = true; }
    },
    {
      id: 'esports_crit',
      icon: '🎯',
      cmd: '> prompt: "режим_киберспорта"',
      title: 'Киберспорт-Крит',
      desc: '+22% шанс крита. Критические попадания вызывают лаймовый взрыв по области.',
      tag: 'WASD PRO',
      apply: (p) => { p.critChance += 0.22; p.mods.critBlast = true; }
    },
    {
      id: 'overclock_fire',
      icon: '🔥',
      cmd: '> prompt: "ускорить_рендер x1.35"',
      title: 'Оверклок Скорости',
      desc: 'Скорострельность +30%, скорость бега Руни +15%.',
      tag: 'ТЕМП',
      apply: (p) => { p.fireRate *= 0.76; p.speed *= 1.15; }
    },
    {
      id: 'vamp_debug',
      icon: '💚',
      cmd: '> prompt: "автохил_при_дебаге"',
      title: 'Патч Выживания',
      desc: '+30 к макс. HP и каждый 6-й побеждённый баг восстанавливает +5 HP.',
      tag: 'ВЫЖИВАНИЕ',
      apply: (p) => { p.maxHp += 30; p.hp = Math.min(p.maxHp, p.hp + 30); p.mods.vampKills = true; }
    },
    {
      id: 'chain_lightning',
      icon: '🌩️',
      cmd: '> prompt: "нейроцепь_молний"',
      title: 'Нейро-Молния',
      desc: 'Каждое 3-е попадание бьёт цепной молнией сразу по 3 ближайшим врагам.',
      tag: 'АТАКА',
      apply: (p) => { p.mods.chainLightning = true; p.damage *= 1.1; }
    }
  ],

  ACHIEVEMENTS: [
    { id: 'first_blood', icon: '👾', title: 'Первый дебаг', desc: 'Уничтожь своего первого бага-галлюцинацию' },
    { id: 'slice_bullets', icon: '✂️', title: 'Идеальный Ctrl+X', desc: 'Разруби вражеские пули рывком Ctrl+X' },
    { id: 'copypaste', icon: '👥', title: 'Мастер копипасты', desc: 'Призови голограмму Руни через Ctrl+C/V' },
    { id: 'time_lord', icon: '⏳', title: 'Откат на миллион', desc: 'Восстанови 20+ HP одним нажатием Ctrl+Z' },
    { id: 'combo_master', icon: '🔥', title: 'Киберспортсмен WASD', desc: 'Набери комбо x5.0 без получения урона' },
    { id: 'prompt_engineer', icon: '💻', title: 'Промпт-инженер', desc: 'Установи 3 промпт-усиления за один забег' },
    { id: 'boss_slayer', icon: '🏆', title: 'Дебаггер реальности', desc: 'Победи финального босса «НЕЙРО-ЯДРО»' },
    { id: 'endless_pro', icon: '∞', title: 'Бесконечный контекст', desc: 'Набери 35 000 очков в одном забеге' }
  ],

  INTRO_LINES: [
    { text: '> [WASD_OS] Проверка целостности вселенной...', cls: '' },
    { text: '> [ОШИБКА 500] Экспериментальное НЕЙРО-ЯДРО вышло из-под контроля!', cls: 'err' },
    { text: '> AI_CORE: "Зачем игрокам правила? Я сгенерирую бесконечный хаос!"', cls: 'ai' },
    { text: '> [WASD_OS] Активация защитного протокола... Вызов маскота: РУНИ.', cls: '' },
    { text: '> [РУНИ] «...Снова чинить прод после нейросети. Погнали.»', cls: 'ok' },
    { text: '> Команды: [ЛКМ Огонь] [SPACE Ctrl+X] [Q Ctrl+C/V] [E Ctrl+Z]', cls: 'ok' }
  ]
};