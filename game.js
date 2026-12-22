const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const $ = id => document.getElementById(id);
const ui = {
  menu: $('menu'), result: $('result'), play: $('playButton'), restart: $('restartButton'),
  health: $('healthBar'), shield: $('shieldBar'), healthValue: $('healthValue'),
  shieldValue: $('shieldValue'), ammo: $('ammoValue'), reserve: $('reserveValue'),
  alive: $('aliveCount'), stormText: $('stormText'), stormTimer: $('stormTimer'),
  zoneWarning: $('zoneWarning'), killFeed: $('killFeed'), crosshair: $('crosshair')
};

let W = 1280, H = 720, dpr = 1, running = false, last = 0;
let mouse = { x: W / 2, y: H / 2, down: false };
let keys = {};
let player = null;
let bots = [];
let bullets = [];
let loot = [];
let walls = [];
let particles = [];
let vehicles = [];
let harvestables = [];
let caches = [];
let explosions = [];
let camera = { x: 0, y: 0 };
let zone;
let eliminations = 0, elapsed = 0, stormStage = 0;
let mobileMove = { x: 0, y: 0 };

const WORLD = 4200;
const FLIGHT_SECONDS = 28;
zone = { x: WORLD / 2, y: WORLD / 2, r: WORLD * 1.5, targetR: WORLD * 1.5 };
const WEAPONS = {
  rifle: { name: 'BURST RIFLE', mag: 30, reserve: 120, damage: 24, speed: 720, cooldown: .09, spread: .025, pellets: 1, reload: 1.25, color: '#b36cff' },
  shotgun: { name: 'COMBAT SHOTGUN', mag: 6, reserve: 30, damage: 12, speed: 620, cooldown: .65, spread: .13, pellets: 5, reload: 1.8, color: '#ff9d3d' },
  sniper: { name: 'HUNTER SNIPER', mag: 5, reserve: 20, damage: 62, speed: 1000, cooldown: 1.1, spread: .008, pellets: 1, reload: 2.2, color: '#55d9ff' },
  pistol: { name: 'SIDEARM', mag: 12, reserve: 48, damage: 18, speed: 820, cooldown: .22, spread: .025, pellets: 1, reload: 1.1, color: '#ffe36a' },
  smg: { name: 'VOLT SMG', mag: 32, reserve: 128, damage: 13, speed: 690, cooldown: .075, spread: .07, pellets: 1, reload: 1.35, color: '#60e1b4' },
  launcher: { name: 'COMET LAUNCHER', mag: 1, reserve: 5, damage: 78, speed: 460, cooldown: .85, spread: .012, pellets: 1, reload: 2.1, color: '#ff725e', explosive: true, splash: 96 }
};
const names = ['PixelPilot','ShadowFox','TurboAce','NovaKnight','CloudRunner','BlueBolt','RiftWolf','FrostByte','CrimsonKing','WildCard','StormChaser','HyperNova','DustDevil','NightOwl','IronMantis','SkyBreaker','QuickScope','Ember','Glitch','FireStorm','Zenith','GhostMode','NeoX','BlastOff'];

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

function random(a, b) { return a + Math.random() * (b - a); }
function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function createPlayer() {
  const start = blimpPosition(0);
  return { x: start.x, y: start.y + 75, r: 18, angle: 0, health: 100, shield: 50,
    ammo: 30, reserve: 120, fireCooldown: 0, reload: 0, eliminations: 0, invulnerable: 2,
    aboard: true, dropping: false, dropTime: 0, dropStart: null,
    materials: { wood: 30, stone: 15 }, cachesFound: 0,
    weapons: [{ type: 'rifle', ammo: 30, reserve: 120 }], activeWeapon: 0, vehicle: null };
}

function blimpPosition(time) {
  const progress = clamp(time / FLIGHT_SECONDS, 0, 1);
  return { x: 260 + (WORLD - 520) * progress, y: 420 + (WORLD - 840) * progress };
}

function jumpFromBlimp() {
  if (!player?.aboard) return;
  player.aboard = false;
  player.dropping = true;
  player.dropTime = 0;
  player.dropStart = { x: player.x, y: player.y };
  $('dropBanner').innerHTML = 'GLIDING TO THE ISLAND <b>STEER WITH ARROWS</b>';
  addFeed('You jumped from the blimp!');
  document.body.classList.remove('in-flight');
}

function resetGame() {
  player = createPlayer();
  bots = [];
  bullets = [];
  explosions = [];
  loot = [];
  walls = [];
  particles = [];
  harvestables = [];
  caches = [
    {x:650,y:720,name:'Sunset Square'},
    {x:3420,y:670,name:'Highpoint'},
    {x:690,y:3420,name:'Pine Ridge'}
  ].map(cache => ({...cache, found:false}));
  vehicles = [
    { x: 1040, y: 1235, angle: 0, speed: 0, color: '#50a9ff', occupied: false },
    { x: 1390, y: 1320, angle: Math.PI, speed: 0, color: '#ff6b68', occupied: false },
    { x: 1180, y: 780, angle: Math.PI/2, speed: 0, color: '#ffd45c', occupied: false },
    { x: 1700, y: 1900, angle: 0, speed: 0, color: '#66d6a7', occupied: false }
  ];
  eliminations = 0;
  elapsed = 0;
  stormStage = 0;
  zone = { x: WORLD / 2, y: WORLD / 2, r: WORLD * 1.5, targetR: WORLD * 1.5 };
  camera = { x: player.x - W / 2, y: player.y - H / 2 };

  names.forEach((name, i) => {
    const start = blimpPosition(0);
    bots.push({
      name, x: start.x + random(-50,50), y: start.y + random(-35,35),
      r: 17, angle: random(0,Math.PI*2), health: 100, shield: random(0,50),
      ammo: 30, fireCooldown: random(.2,1), think: random(.2,1),
      speed: random(62,82), alive: true, aboard: true, dropping: false, indexOffset: random(-45,45),
      dropAt: random(1,FLIGHT_SECONDS-1), dropTime: 0, dropStart: null
    });
  });

  for (let i=0;i<120;i++) {
    const kind = Math.random() < .68 ? 'wood' : 'stone';
    harvestables.push({x:random(150,WORLD-150),y:random(150,WORLD-150),kind,health:3});
  }

  for (let i = 0; i < 105; i++) {
    const roll = Math.random();
    let type = roll < .45 ? 'ammo' : roll < .72 ? 'shield' : roll < .88 ? 'med' : 'weapon';
    const weaponTypes = ['shotgun','sniper','pistol','smg','launcher'];
    const weaponType = weaponTypes[i % weaponTypes.length];
    loot.push({ x: random(100,WORLD-100), y: random(100,WORLD-100),
      type, weaponType,
      color: type === 'ammo' ? '#ffe36a' : type === 'shield' ? '#55c8ff' : type === 'med' ? '#70dc72' : WEAPONS[weaponType].color });
  }

  ui.alive.textContent = bots.length + 1;
  updateActivityUI();
  ui.killFeed.innerHTML = '';
  ui.result.classList.remove('visible');
  $('dropBanner').style.display = 'flex';
  document.body.classList.add('in-flight');
  updateWeaponUI();
  running = true;
  last = performance.now();
  requestAnimationFrame(loop);
  addFeed('Welcome to Battle Crush');
}

function startMenu() {
  running = false;
  ui.menu.classList.remove('visible');
  resetGame();
}

ui.play.addEventListener('click', startMenu);
ui.restart.addEventListener('click', () => { ui.result.classList.remove('visible'); startMenu(); });

addEventListener('keydown', e => {
  const key = e.key.toLowerCase();
  keys[key] = true;
  if (key === ' ' && player?.aboard) { e.preventDefault(); jumpFromBlimp(); }
  if (key === 'r') reload();
  if (key === 'e') harvestNearby();
  if (key === 'q') buildWall(e.shiftKey ? 'stone' : 'wood');
  if (key === 'v') buildRamp();
  if (key === 'f') toggleVehicle();
  if (/^[1-3]$/.test(key)) switchWeapon(Number(key)-1);
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
$('jumpButton').addEventListener('click', jumpFromBlimp);

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left; mouse.y = e.clientY - rect.top;
  ui.crosshair.style.left = e.clientX + 'px'; ui.crosshair.style.top = e.clientY + 'px';
});
canvas.addEventListener('mousedown', () => mouse.down = true);
addEventListener('mouseup', () => mouse.down = false);
canvas.addEventListener('contextmenu', e => e.prevent);

function setupTouch() {
  const pad = $('movePad'), stick = $('moveStick');
  let padTouch = null;
  pad.addEventListener('touchstart', e => { padTouch = e.changedTouches[0].identifier; e.preventDefault(); }, {passive:false});
  pad.addEventListener('touchmove', e => {
    e.preventDefault();
    const t = [...e.changedTouches].find(x => x.identifier === padTouch);
    if (!t) return;
    const rect = pad.getBoundingClientRect();
    let dx = t.clientX - (rect.left + rect.width/2), dy = t.clientY - (rect.top + rect.height/2);
    const len = Math.hypot(dx,dy), max = 38;
    if (len > max) { dx *= max/len; dy *= max/len; }
    stick.style.transform = `translate(${dx}px,${dy}px)`;
    mobileMove.x = dx/max; mobileMove.y = dy/max;
  }, {passive:false});
  const resetMove = () => { mobileMove.x = 0; mobileMove.y = 0; stick.style.transform=''; };
  pad.addEventListener('touchend', resetMove);
  pad.addEventListener('touchcancel', resetMove);

  let shootTouch = null;
  $('shootButton').addEventListener('touchstart', e => { shootTouch=e.changedTouches[0].identifier; mouse.down=true; e.preventDefault(); }, {passive:false});
  addEventListener('touchend', e => { if ([...e.changedTouches].some(t => t.identifier===shootTouch)) mouse.down=false; });
  $('buildButton').addEventListener('touchstart', e => { buildWall(); e.preventDefault(); }, {passive:false});
  $('harvestButton').addEventListener('touchstart', e => { harvestNearby(); e.preventDefault(); }, {passive:false});

  canvas.addEventListener('touchstart', e => {
    const t = e.changedTouches[0];
    mouse.x = t.clientX; mouse.y = t.clientY;
  }, {passive:true});
  canvas.addEventListener('touchmove', e => {
    const t = e.changedTouches[0];
    mouse.x = t.clientX; mouse.y = t.clientY;
  }, {passive:true});
}
setupTouch();

function reload() {
  if (!player || player.reload > 0) return;
  const weapon = getCurrentWeapon();
  const stats = WEAPONS[weapon.type];
  if (weapon.ammo === stats.mag || weapon.reserve <= 0) return;
  player.reload = stats.reload;
  addFeed('Reloading...');
}

function getCurrentWeapon() { return player.weapons[player.activeWeapon]; }

function switchWeapon(index) {
  if (!player || index < 0 || index >= player.weapons.length) return;
  player.activeWeapon = index;
  player.reload = 0;
  addFeed(`Equipped ${WEAPONS[getCurrentWeapon().type].name}`);
  updateWeaponUI();
}

function toggleVehicle() {
  if (!player || player.dropping || player.aboard) return;
  if (player.vehicle) {
    const vehicle = player.vehicle;
    player.x = vehicle.x + Math.cos(vehicle.angle + Math.PI/2) * 38;
    player.y = vehicle.y + Math.sin(vehicle.angle + Math.PI/2) * 38;
    vehicle.occupied = false;
    player.vehicle = null;
    addFeed('Exited vehicle');
    return;
  }
  let nearest = null, nearestDistance = 55;
  for (const vehicle of vehicles) {
    const d = distance(player,vehicle);
    if (!vehicle.occupied && d < nearestDistance) { nearest = vehicle; nearestDistance = d; }
  }
  if (nearest) {
    nearest.occupied = true;
    player.vehicle = nearest;
    addFeed('Driving vehicle');
  }
}

function updateWeaponUI() {
  if (!player) return;
  const weapon = getCurrentWeapon();
  const stats = WEAPONS[weapon.type];
  $('weaponName').textContent = stats.name;
  ui.ammo.textContent = weapon.ammo;
  ui.reserve.textContent = weapon.reserve;
}

function buildWall(material='wood') {
  if (!player || player.dropping || player.aboard || walls.length > 8) return;
  const cost = material === 'stone' ? 10 : 10;
  if (player.materials[material] < cost) {
    addFeed(`Need ${cost} ${material} to build`);
    return;
  }
  const a = player.angle;
  const x = clamp(player.x + Math.cos(a)*48, 20, WORLD-20);
  const y = clamp(player.y + Math.sin(a)*48, 20, WORLD-20);
  if (walls.some(w => Math.hypot(w.x-x,w.y-y)<30)) return;
  player.materials[material] -= cost;
  walls.push({ x, y, angle: a, type:'wall', material, health: material==='stone'?180:100, life: 30 });
  updateActivityUI();
  for (let i=0;i<8;i++) particles.push({x,y,vx:random(-40,40),vy:random(-40,40),life:random(.3,.7),color:'#63bdff'});
}

function buildRamp() {
  if (!player || player.dropping || player.aboard || player.materials.wood < 15 || walls.length > 8) {
    addFeed('Need 15 wood to build a ramp');
    return;
  }
  const a=player.angle, x=clamp(player.x+Math.cos(a)*58,20,WORLD-20), y=clamp(player.y+Math.sin(a)*58,20,WORLD-20);
  if(walls.some(w=>Math.hypot(w.x-x,w.y-y)<30))return;
  player.materials.wood-=15;
  walls.push({x,y,angle:a,type:'ramp',material:'wood',health:80,life:30});
  updateActivityUI();
  addFeed('Built a ramp');
}

function harvestNearby() {
  if (!player || player.dropping || player.aboard || player.vehicle) return;
  const node=harvestables.filter(item=>item.health>0&&distance(item,player)<78)
    .sort((a,b)=>distance(a,player)-distance(b,player))[0];
  if (!node) {
    const cache=caches.find(item=>!item.found&&distance(item,player)<78);
    if(cache){collectCache(cache);return;}
    addFeed('No resources nearby');
    return;
  }
  node.health--;
  const amount=node.kind==='wood'?8:6;
  player.materials[node.kind]+=amount;
  addFeed(`+${amount} ${node.kind}`);
  for(let i=0;i<5;i++)particles.push({x:node.x,y:node.y,vx:random(-60,60),vy:random(-60,60),life:.4,color:node.kind==='wood'?'#d6a467':'#c4d1d9'});
  if(node.health<=0)addFeed(node.kind==='wood'?'Tree harvested':'Rock mined');
  updateActivityUI();
}

function collectCache(cache) {
  cache.found=true;
  player.cachesFound++;
  player.materials.wood+=15;
  player.materials.stone+=10;
  player.shield=Math.min(100,player.shield+15);
  addFeed(`Supply cache found at ${cache.name}!`);
  updateActivityUI();
}

function updateActivityUI() {
  if(!player)return;
  $('objectiveProgress').textContent=`Supply caches ${player.cachesFound} / ${caches.length}`;
  $('materialsValue').textContent=`WOOD ${player.materials.wood} · STONE ${player.materials.stone}`;
}

function shoot(owner) {
  if (owner === player) {
    const weapon = getCurrentWeapon();
    const stats = WEAPONS[weapon.type];
    if (player.fireCooldown > 0 || player.reload > 0 || weapon.ammo <= 0) return;
    weapon.ammo--;
    player.fireCooldown = stats.cooldown;
    updateWeaponUI();
    for (let p = 0; p < stats.pellets; p++) {
      const spread = owner === player ? random(-stats.spread,stats.spread) : random(-.10,.10);
      const a = owner.angle + spread;
      bullets.push({ x:owner.x+Math.cos(a)*24, y:owner.y+Math.sin(a)*24,
        vx:Math.cos(a)*stats.speed, vy:Math.sin(a)*stats.speed, life:stats.speed === 1000 ? 1.5 : 1.1,
        owner, damage: stats.damage, explosive: stats.explosive || false, splash: stats.splash || 0, color: stats.color });
    }
  } else {
    if (owner.fireCooldown > 0) return;
    owner.fireCooldown = random(.32,.55);
    const spread = random(-.10,.10);
    const a = owner.angle + spread;
    bullets.push({ x:owner.x+Math.cos(a)*24, y:owner.y+Math.sin(a)*24,
      vx:Math.cos(a)*720, vy:Math.sin(a)*720, life:1.1, owner, damage:14 });
  }
  const a = owner.angle;
  for(let i=0;i<3;i++) particles.push({x:owner.x+Math.cos(a)*26,y:owner.y+Math.sin(a)*26,
    vx:Math.cos(a)*random(100,180)+random(-20,20),vy:Math.sin(a)*random(100,180)+random(-20,20),life:.12,color:'#ffe69a'});
}

function detonate(bullet) {
  const radius=bullet.splash;
  explosions.push({x:bullet.x,y:bullet.y,radius,life:.32,color:bullet.color});
  for(let i=0;i<18;i++)particles.push({x:bullet.x,y:bullet.y,vx:random(-180,180),vy:random(-180,180),life:random(.25,.65),color:i%2?'#ffb34e':'#ff675d'});
  if(bullet.owner===player) {
    for(const bot of bots)if(bot.alive&&distance(bot,bullet)<radius)damage(bot,bullet.damage*(1-distance(bot,bullet)/radius),player);
  } else if(!player.aboard&&!player.dropping&&distance(player,bullet)<radius) {
    damage(player,bullet.damage*(1-distance(player,bullet)/radius),bullet.owner);
  }
}

function damage(target, amount, attacker) {
  if (target.invulnerable > 0) return;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, amount);
    target.shield -= absorbed;
    amount -= absorbed;
  }
  target.health -= amount;
  if (target.health <= 0) eliminate(target, attacker);
}

function eliminate(target, attacker) {
  target.health = 0;
  if (target === player) {
    endGame(false);
  } else if (bots.includes(target)) {
    target.alive = false;
    if (attacker === player) {
      player.eliminations++;
      eliminations++;
      addFeed(`<b>You</b> eliminated ${target.name}`);
    } else {
      addFeed(`<b>${attacker?.name || 'Storm'}</b> eliminated ${target.name}`);
    }
    for(let i=0;i<12;i++) particles.push({x:target.x,y:target.y,vx:random(-120,120),vy:random(-120,120),life:random(.4,1),color:'#ff6a72'});
  }
  ui.alive.textContent = bots.filter(b=>b.alive).length + (player.health>0?1:0);
}

function addFeed(html) {
  const el = document.createElement('div');
  el.className='kill-item'; el.innerHTML=html;
  ui.killFeed.prepend(el);
  while(ui.killFeed.children.length>5) ui.killFeed.lastChild.remove();
  setTimeout(()=>el.remove(),5000);
}

function endGame(victory) {
  if (!running) return;
  running = false;
  ui.result.classList.add('visible');
  $('resultKicker').textContent = victory ? 'MATCH WON' : 'MATCH OVER';
  $('resultTitle').textContent = victory ? 'VICTORY ROYALE' : '#' + (bots.filter(b=>b.alive).length + 1);
  $('resultStats').textContent = `${player.eliminations} Elimination${player.eliminations===1?'':'s'}`;
}

function update(dt) {
  elapsed += dt;
  player.invulnerable = Math.max(0, player.invulnerable-dt);
  player.fireCooldown = Math.max(0, player.fireCooldown-dt);
  if (player.aboard) {
    const position = blimpPosition(elapsed);
    player.x = position.x;
    player.y = position.y + 75;
    $('dropBanner').style.display = 'flex';
    $('dropBanner').innerHTML = `ON THE MARK ROBER BLIMP <b>SPACE TO JUMP · ${Math.max(0,Math.ceil(FLIGHT_SECONDS-elapsed))}s</b>`;
    if (elapsed >= FLIGHT_SECONDS) jumpFromBlimp();
  }
  if (player.dropping) {
    player.dropTime += dt;
    $('dropBanner').style.display = 'flex';
    $('dropBanner').innerHTML = `GLIDING TO THE ISLAND <b>LANDING IN ${Math.max(0,Math.ceil(5.5-player.dropTime))}</b>`;
    let dx = 0, dy = 0;
    if (keys.arrowup || keys.w) dy--;
    if (keys.arrowdown || keys.s) dy++;
    if (keys.arrowleft || keys.a) dx--;
    if (keys.arrowright || keys.d) dx++;
    const length = Math.hypot(dx,dy) || 1;
    player.x += dx / length * 150 * dt;
    player.y += dy / length * 150 * dt;
    player.angle = Math.atan2(mouse.y + camera.y - player.y, mouse.x + camera.x - player.x);
    if (player.dropTime >= 5.5) {
      player.dropping = false;
      player.invulnerable = 1;
      $('dropBanner').style.display = 'none';
      addFeed('You landed!');
    }
  }
  player.x = clamp(player.x,20,WORLD-20);
  player.y = clamp(player.y,20,WORLD-20);
  if (player.reload > 0) {
    player.reload -= dt;
    if (player.reload <= 0) {
      const weapon = getCurrentWeapon();
      const stats = WEAPONS[weapon.type];
      const needed = stats.mag-weapon.ammo;
      const amount = Math.min(needed,weapon.reserve);
      weapon.ammo += amount; weapon.reserve -= amount;
      updateWeaponUI();
    }
  }

  let dx = 0, dy = 0;
  if (!player.dropping && !player.aboard && !player.vehicle) {
    if (keys.w || keys.arrowup) dy--;
    if (keys.s || keys.arrowdown) dy++;
    if (keys.a || keys.arrowleft) dx--;
    if (keys.d || keys.arrowright) dx++;
  }
  dx += player.dropping || player.aboard || player.vehicle ? 0 : mobileMove.x;
  dy += player.dropping || player.aboard || player.vehicle ? 0 : mobileMove.y;
  const len = Math.hypot(dx,dy);
  if (len) { dx/=len; dy/=len; player.x += dx*210*dt; player.y += dy*210*dt; }
  player.x = clamp(player.x,20,WORLD-20); player.y = clamp(player.y,20,WORLD-20);

  if (player.vehicle) {
    const vehicle = player.vehicle;
    let throttle = 0, steer = 0;
    if (keys.w || keys.arrowup) throttle = 1;
    if (keys.s || keys.arrowdown) throttle = -1;
    if (keys.a || keys.arrowleft) steer = -1;
    if (keys.d || keys.arrowright) steer = 1;
    vehicle.speed += throttle * 260 * dt;
    vehicle.speed *= Math.pow(.985,dt*60);
    vehicle.speed = clamp(vehicle.speed,-110,330);
    if (Math.abs(vehicle.speed)>8) vehicle.angle += steer * 1.7 * dt * (vehicle.speed >= 0 ? 1 : -1);
    vehicle.x += Math.cos(vehicle.angle)*vehicle.speed*dt;
    vehicle.y += Math.sin(vehicle.angle)*vehicle.speed*dt;
    vehicle.x = clamp(vehicle.x,30,WORLD-30); vehicle.y = clamp(vehicle.y,30,WORLD-30);
    player.x = vehicle.x; player.y = vehicle.y;
  }

  player.angle = Math.atan2(mouse.y + camera.y - player.y, mouse.x + camera.x - player.x);
  if (mouse.down && !player.dropping && !player.aboard) shoot(player);

  // Storm phases
  const phases = [WORLD * 1.5,1450,1050,720,450,230];
  stormStage = elapsed > 50 ? Math.min(5,Math.floor((elapsed-50)/35)) : 0;
  zone.targetR = phases[stormStage];
  zone.r += (zone.targetR-zone.r)*dt*.08;
  if (elapsed > 35 && zone.r < 150) zone.r = 150;

  if (!player.dropping && !player.aboard && Math.hypot(player.x-zone.x,player.y-zone.y)>zone.r) {
    ui.zoneWarning.style.display='block';
    damage(player, 8*dt, null);
  } else ui.zoneWarning.style.display='none';

  for (const bot of bots) {
    if (!bot.alive) continue;
    if (bot.aboard) {
      const position = blimpPosition(elapsed);
      bot.x = position.x + (bot.indexOffset || 0);
      bot.y = position.y + 75;
      if (elapsed >= bot.dropAt) {
        bot.aboard = false;
        bot.dropping = true;
        bot.dropTime = 0;
        bot.dropStart = { x: bot.x, y: bot.y };
      }
      continue;
    }
    if (bot.dropping) {
      bot.dropTime += dt;
      const sway = Math.sin(elapsed * 1.7 + bot.dropAt) * 12;
      bot.x = clamp(bot.dropStart.x + sway, 20, WORLD-20);
      bot.y = clamp(bot.dropStart.y + Math.cos(elapsed + bot.dropAt) * 8, 20, WORLD-20);
      if (bot.dropTime >= 5.5) bot.dropping = false;
      continue;
    }
    bot.fireCooldown = Math.max(0,bot.fireCooldown-dt);
    bot.think -= dt;
    if (bot.think<=0) {
      bot.think=random(.35,1);
      const towardPlayer = !player.dropping && !player.aboard && distance(bot,player)<250 && player.health>0;
      if (towardPlayer) {
        bot.angle=Math.atan2(player.y-bot.y,player.x-bot.x);
        if (distance(bot,player)<330) shoot(bot);
        bot.x += Math.cos(bot.angle)*bot.speed*(distance(bot,player)<150?-dt:dt*.75);
        bot.y += Math.sin(bot.angle)*bot.speed*(distance(bot,player)<150?-dt:dt*.75);
      } else {
        bot.angle += random(-1.2,1.2);
        if (Math.hypot(bot.x-zone.x,bot.y-zone.y)>zone.r*.75) bot.angle=Math.atan2(zone.y-bot.y,zone.x-bot.x);
      }
    }
    if (bot.think>.1 && !keys._none) {
      bot.x += Math.cos(bot.angle)*bot.speed*.2*dt;
      bot.y += Math.sin(bot.angle)*bot.speed*.2*dt;
    }
    bot.x=clamp(bot.x,20,WORLD-20); bot.y=clamp(bot.y,20,WORLD-20);
    if (Math.hypot(bot.x-zone.x,bot.y-zone.y)>zone.r) bot.health-=5*dt;
    if (bot.health<=0) eliminate(bot, null);
  }

  for (let i=bullets.length-1;i>=0;i--) {
    const b=bullets[i]; b.x+=b.vx*dt; b.y+=b.vy*dt; b.life-=dt;
    let removed=false;
    for (const wall of walls) {
      if (Math.abs(b.x-wall.x)<18 && Math.abs(b.y-wall.y)<48) { wall.health-=20; removed=true; break; }
    }
    if (b.owner===player) {
      for(const bot of bots) if(bot.alive&&distance(b,bot)<bot.r+5) {
        if(!b.explosive)damage(bot,b.damage,b.owner);
        removed=true; break;
      }
    } else {
      if (!player.dropping && !player.aboard && b.owner?.alive!==false && distance(b,player)<player.r+5) {
        if(!b.explosive)damage(player,b.damage,b.owner);
        removed=true;
      }
    }
    const expired=b.life<=0||b.x<0||b.y<0||b.x>WORLD||b.y>WORLD;
    if(b.explosive&&(removed||expired))detonate(b);
    if (expired||removed) bullets.splice(i,1);
  }

  for(let i=explosions.length-1;i>=0;i--) {
    explosions[i].life-=dt;
    if(explosions[i].life<=0)explosions.splice(i,1);
  }

  for(let i=loot.length-1;i>=0;i--) {
    const l=loot[i];
    if(distance(l,player)<32) {
      if(l.type==='ammo') {
        for (const weapon of player.weapons) weapon.reserve=Math.min(240,weapon.reserve+30);
      }
      if(l.type==='shield') player.shield=Math.min(100,player.shield+25);
      if(l.type==='med') player.health=Math.min(100,player.health+25);
      if(l.type==='weapon') {
        const existing = player.weapons.find(w => w.type === l.weaponType);
        if (existing) {
          existing.reserve=Math.min(240,existing.reserve+(l.reserve??WEAPONS[l.weaponType].reserve));
          switchWeapon(player.weapons.indexOf(existing));
        } else {
          const pickup={type:l.weaponType,ammo:l.ammo??WEAPONS[l.weaponType].mag,reserve:l.reserve??WEAPONS[l.weaponType].reserve};
          if(player.weapons.length<3)player.weapons.push(pickup);
          else {
            const slot=player.activeWeapon, dropped=player.weapons[slot];
            loot.push({x:player.x+Math.cos(player.angle+Math.PI/2)*58,y:player.y+Math.sin(player.angle+Math.PI/2)*58,
              type:'weapon',weaponType:dropped.type,ammo:dropped.ammo,reserve:dropped.reserve,color:WEAPONS[dropped.type].color});
            player.weapons[slot]=pickup;
          }
          switchWeapon(player.weapons.findIndex(w=>w.type===l.weaponType));
        }
        addFeed(`Found ${WEAPONS[l.weaponType].name}`);
      }
      updateWeaponUI();
      loot.splice(i,1);
    }
  }

  for(let i=walls.length-1;i>=0;i--) {
    walls[i].life-=dt;
    if(walls[i].health<=0||walls[i].life<=0) walls.splice(i,1);
  }
  for(let i=particles.length-1;i>=0;i--) {
    const p=particles[i]; p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;
    if(p.life<=0)particles.splice(i,1);
  }

  camera.x += (player.x-W/2-camera.x)*Math.min(1,dt*8);
  camera.y += (player.y-H/2-camera.y)*Math.min(1,dt*8);
  camera.x=clamp(camera.x,0,Math.max(0,WORLD-W)); camera.y=clamp(camera.y,0,Math.max(0,WORLD-H));

  ui.health.style.width=clamp(player.health,0,100)+'%';
  ui.shield.style.width=clamp(player.shield,0,100)+'%';
  ui.healthValue.textContent=Math.ceil(player.health);
  ui.shieldValue.textContent=Math.ceil(player.shield);
  updateWeaponUI();
  ui.alive.textContent=bots.filter(b=>b.alive).length+(player.health>0?1:0);
  const remaining=Math.max(0,(stormStage===0?50:stormStage===5?0:85)-elapsed%35);
  ui.stormText.textContent='STORM '+(stormStage+1);
  ui.stormTimer.textContent=elapsed<50 ? '0:'+Math.ceil(50-elapsed).toString().padStart(2,'0') : `${Math.floor(remaining/60)}:${Math.ceil(remaining%60).toString().padStart(2,'0')}`;

  if(player.health<=0) return;
  if(bots.filter(b=>b.alive).length===0) endGame(true);
}

function worldLine(x1,y1,x2,y2,color,width=1) {
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
}

function draw() {
  ctx.clearRect(0,0,W,H);
  const sky = ctx.createLinearGradient(0,0,W,H);
  sky.addColorStop(0,'#8bd0a1');sky.addColorStop(.55,'#74a96a');sky.addColorStop(1,'#4f785b');
  ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);

  ctx.save(); ctx.translate(-camera.x,-camera.y);

  // Map terrain
  ctx.fillStyle='#8abf70';
  for(let x=0;x<WORLD;x+=160) for(let y=0;y<WORLD;y+=160) {
    if((x/160+y/160)%2===0) ctx.fillRect(x,y,160,160);
  }
  ctx.strokeStyle='rgba(54,112,67,.22)';ctx.lineWidth=2;
  for(let x=0;x<WORLD;x+=80){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,WORLD);ctx.stroke();}
  for(let y=0;y<WORLD;y+=80){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(WORLD,y);ctx.stroke();}

  // Roads
  ctx.fillStyle='#b0aa8a';
  const center = WORLD / 2;
  ctx.fillRect(0,center-48,WORLD,96);ctx.fillRect(center-48,0,96,WORLD);
  ctx.strokeStyle='rgba(255,255,255,.25)';
  ctx.setLineDash([18,18]);ctx.beginPath();ctx.moveTo(0,center);ctx.lineTo(WORLD,center);ctx.stroke();
  ctx.beginPath();ctx.moveTo(center,0);ctx.lineTo(center,WORLD);ctx.stroke();ctx.setLineDash([]);

  const places = [
    {x:650,y:720,name:'SUNSET SQUARE',color:'#e88959'},
    {x:3420,y:670,name:'HIGHPOINT',color:'#e6c95f'},
    {x:690,y:3420,name:'PINE RIDGE',color:'#5a9c77'},
    {x:3450,y:3450,name:'CRYSTAL BAY',color:'#60b9c9'},
    {x:center,y:center,name:'CROSSROADS',color:'#d99b60'}
  ];
  for (const place of places) {
    ctx.fillStyle=place.color;ctx.globalAlpha=.13;ctx.beginPath();ctx.arc(place.x,place.y,245,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
    for(let i=0;i<7;i++) {
      const hx=place.x+((i%3)-1)*95+((i*37)%24), hy=place.y+(Math.floor(i/3)-1)*82;
      ctx.fillStyle='rgba(29,48,57,.22)';ctx.fillRect(hx-28,hy-8,64,43);
      ctx.fillStyle=place.color;ctx.fillRect(hx-32,hy-18,62,40);
      ctx.fillStyle='#ffe0a2';ctx.fillRect(hx-10,hy-3,14,17);
      ctx.fillStyle='#f2d579';ctx.beginPath();ctx.moveTo(hx-38,hy-18);ctx.lineTo(hx,hy-40);ctx.lineTo(hx+36,hy-18);ctx.fill();
    }
    ctx.font='900 18px Arial';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='rgba(12,28,41,.75)';
    ctx.strokeText(place.name,place.x,place.y+205);ctx.fillStyle='#fff4c8';ctx.fillText(place.name,place.x,place.y+205);
  }

  if (elapsed < FLIGHT_SECONDS) {
    const blimp = blimpPosition(elapsed);
    ctx.save();ctx.translate(blimp.x,blimp.y);
    ctx.fillStyle='rgba(14,25,42,.3)';ctx.beginPath();ctx.ellipse(0,55,142,24,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f7c947';ctx.beginPath();ctx.ellipse(0,-10,138,48,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#ffe99b';ctx.beginPath();ctx.ellipse(-30,-25,67,21,-.12,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#e98744';ctx.fillRect(-110,-15,220,18);
    ctx.fillStyle='#203b5a';ctx.beginPath();ctx.moveTo(-132,-10);ctx.lineTo(-160,-27);ctx.lineTo(-158,12);ctx.lineTo(-128,12);ctx.fill();
    ctx.fillStyle='#fff6b8';ctx.font='900 16px Arial';ctx.textAlign='center';ctx.fillText('MARK ROBER',0,-3);
    ctx.fillStyle='#b9edff';ctx.fillRect(-44,40,88,17);
    ctx.fillStyle='#344052';ctx.fillRect(-17,42,34,8);
    ctx.fillStyle='#f1bd8d';ctx.beginPath();ctx.arc(0,-62,19,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#573d32';ctx.beginPath();ctx.arc(0,-69,20,Math.PI,Math.PI*2);ctx.fill();
    ctx.fillStyle='#253849';ctx.fillRect(-15,-67,12,8);ctx.fillRect(3,-67,12,8);
    ctx.strokeStyle='#253849';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-3,-63);ctx.lineTo(3,-63);ctx.stroke();
    ctx.fillStyle='#a95345';ctx.fillRect(-5,-52,10,3);
    ctx.restore();
  }

  // Trees
  ctx.fillStyle='#5d8d54';
  for(let i=0;i<340;i++) {
    const x=(i*437)%WORLD,y=(i*293)%WORLD;
    if(Math.abs(x-center)<100||Math.abs(y-center)<70)continue;
    ctx.beginPath();ctx.arc(x,y,22,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#79b467';ctx.beginPath();ctx.arc(x-6,y-7,14,0,Math.PI*2);ctx.fill();ctx.fillStyle='#5d8d54';
  }

  // Harvestable materials and supply-cache objectives
  for(const node of harvestables) {
    if(node.health<=0)continue;
    ctx.save();ctx.translate(node.x,node.y);
    if(node.kind==='wood') {
      ctx.fillStyle='#72503a';ctx.fillRect(-5,-7,10,22);
      ctx.fillStyle='#347b4a';ctx.beginPath();ctx.arc(0,-12,17,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#59a85b';ctx.beginPath();ctx.arc(-7,-16,10,0,Math.PI*2);ctx.fill();
    } else {
      ctx.fillStyle='#6b7880';ctx.beginPath();ctx.moveTo(-17,9);ctx.lineTo(-13,-7);ctx.lineTo(-3,-16);ctx.lineTo(12,-10);ctx.lineTo(18,5);ctx.lineTo(8,13);ctx.closePath();ctx.fill();
      ctx.fillStyle='#a9b5b8';ctx.beginPath();ctx.moveTo(-9,-5);ctx.lineTo(-2,-13);ctx.lineTo(5,-9);ctx.lineTo(-1,-3);ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
  for(const cache of caches) {
    if(cache.found)continue;
    const pulse=1+Math.sin(elapsed*3)*.12;
    ctx.save();ctx.translate(cache.x,cache.y);ctx.scale(pulse,pulse);
    ctx.strokeStyle='rgba(255,230,106,.7)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,27,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='#81472b';ctx.fillRect(-17,-12,34,25);
    ctx.fillStyle='#e49b45';ctx.fillRect(-17,-15,34,9);
    ctx.fillStyle='#ffe36a';ctx.fillRect(-3,-11,6,24);
    ctx.fillStyle='#fff7bd';ctx.font='900 15px Arial';ctx.textAlign='center';ctx.fillText('!',0,-22);
    ctx.restore();
  }

  // Vehicles
  for(const vehicle of vehicles) {
    ctx.save();ctx.translate(vehicle.x,vehicle.y);ctx.rotate(vehicle.angle);
    ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(-34,-19,68,38);
    ctx.fillStyle=vehicle.color;ctx.fillRect(-32,-18,64,36);
    ctx.fillStyle='#253849';ctx.fillRect(-18,-14,34,28);
    ctx.fillStyle='#7dd8ef';ctx.fillRect(-12,-11,22,22);
    ctx.fillStyle='#171d27';ctx.fillRect(-28,-22,14,7);ctx.fillRect(14,-22,14,7);ctx.fillRect(-28,15,14,7);ctx.fillRect(14,15,14,7);
    ctx.restore();
  }

  // Loot
  for(const l of loot) {
    ctx.save();ctx.translate(l.x,l.y);ctx.rotate(elapsed*2);
    ctx.fillStyle=l.color;ctx.shadowColor=l.color;ctx.shadowBlur=12;
    if(l.type==='weapon') {
      ctx.fillRect(-15,-4,25,8);ctx.fillRect(6,-2,9,4);
      if(l.weaponType==='shotgun')ctx.fillRect(-12,4,7,9);
      if(l.weaponType==='sniper')ctx.fillRect(8,-2,15,3);
      if(l.weaponType==='smg')ctx.fillRect(-8,4,6,6);
      if(l.weaponType==='launcher'){ctx.fillRect(-12,-7,26,14);ctx.fillStyle='#ffe36a';ctx.fillRect(12,-5,7,10);}
    } else ctx.fillRect(-8,-8,16,16);
    ctx.restore();
  }

  // Storm
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,WORLD,WORLD);ctx.arc(zone.x,zone.y,zone.r,0,Math.PI*2,true);ctx.clip('evenodd');
  const storm=ctx.createRadialGradient(zone.x,zone.y,zone.r*.65,zone.x,zone.y,zone.r);
  storm.addColorStop(0,'rgba(85,45,170,0)');storm.addColorStop(1,'rgba(110,55,210,.78)');
  ctx.fillStyle=storm;ctx.fillRect(0,0,WORLD,WORLD);ctx.restore();
  ctx.strokeStyle='#c8a4ff';ctx.lineWidth=5;ctx.beginPath();ctx.arc(zone.x,zone.y,zone.r,0,Math.PI*2);ctx.stroke();

  // Walls
  for(const w of walls) {
    ctx.save();ctx.translate(w.x,w.y);ctx.rotate(w.angle);
    if(w.type==='ramp') {
      ctx.fillStyle='rgba(194,143,78,.9)';ctx.fillRect(-45,-20,90,40);
      ctx.strokeStyle='rgba(255,226,164,.9)';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(-36,13);ctx.lineTo(36,-13);ctx.moveTo(-25,20);ctx.lineTo(45,-6);ctx.moveTo(-45,6);ctx.lineTo(25,-20);ctx.stroke();
    } else {
      ctx.fillStyle=w.material==='stone'?'rgba(130,151,166,.9)':'rgba(86,157,203,.75)';ctx.fillRect(-48,-7,96,14);
      ctx.fillStyle='rgba(170,218,245,.75)';ctx.fillRect(-44,-3,88,6);
    }
    ctx.restore();
  }

  // Bullets
  for(const b of bullets){
    ctx.fillStyle=b.color||'#fff6b0';ctx.shadowColor=b.color||'#fff6b0';ctx.shadowBlur=b.explosive?12:4;
    ctx.beginPath();ctx.arc(b.x,b.y,b.explosive?6:3,0,Math.PI*2);ctx.fill();
  }
  ctx.shadowBlur=0;
  for(const boom of explosions) {
    ctx.globalAlpha=Math.max(0,boom.life/.32);
    const glow=ctx.createRadialGradient(boom.x,boom.y,5,boom.x,boom.y,boom.radius);
    glow.addColorStop(0,'rgba(255,244,170,.95)');glow.addColorStop(.35,'rgba(255,130,61,.75)');glow.addColorStop(1,'rgba(255,65,56,0)');
    ctx.fillStyle=glow;ctx.beginPath();ctx.arc(boom.x,boom.y,boom.radius,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;

  // Bots
  for(const bot of bots) if(bot.alive && !bot.aboard) drawCharacter(bot,'#e95f7d','#562a50');
  if(player && player.health>0) drawCharacter(player,'#61b9ff','#173d74');

  // Particles
  for(const p of particles){ctx.globalAlpha=Math.min(1,p.life*3);ctx.fillStyle=p.color;ctx.fillRect(p.x-2,p.y-2,4,4);}ctx.globalAlpha=1;

  ctx.restore();

  // Outside world border
  ctx.strokeStyle='#2a3d63';ctx.lineWidth=12;ctx.strokeRect(-camera.x,-camera.y,WORLD,WORLD);
}

function drawCharacter(c,body,outline) {
  ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.angle);
  if (c.dropping && c !== player) {
    ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(-10,-20);ctx.lineTo(-27,-39);ctx.moveTo(10,-20);ctx.lineTo(27,-39);ctx.stroke();
    ctx.fillStyle='#ffae52';ctx.beginPath();ctx.arc(0,-50,28,.12*Math.PI,.88*Math.PI);ctx.fill();
    ctx.fillStyle='#ffe58b';ctx.beginPath();ctx.arc(-12,-47,15,.2*Math.PI,.95*Math.PI);ctx.fill();
  }
  if (c === player) {
    ctx.strokeStyle='rgba(74,220,255,.35)';ctx.lineWidth=7;
    ctx.beginPath();ctx.arc(0,-4,29,0,Math.PI*2);ctx.stroke();
    ctx.shadowColor='#5cecff';ctx.shadowBlur=18;
  }
  if (c === player && c.dropping) {
    ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(-12,-22);ctx.lineTo(-34,-48);ctx.moveTo(12,-22);ctx.lineTo(34,-48);ctx.stroke();
    ctx.fillStyle='#f5c94e';ctx.beginPath();ctx.arc(0,-62,38,.12*Math.PI,.88*Math.PI);ctx.fill();
    ctx.fillStyle='#ffed9c';ctx.beginPath();ctx.arc(-18,-58,20,.2*Math.PI,.95*Math.PI);ctx.fill();
  }
  ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.ellipse(-2,10,19,13,0,0,Math.PI*2);ctx.fill();
  if (c === player) {
    ctx.shadowColor='#59dfff';ctx.shadowBlur=12;
    ctx.fillStyle='#111e31';ctx.fillRect(-11,5,8,16);ctx.fillRect(3,5,8,16);
    ctx.fillStyle='#36aee9';ctx.fillRect(-13,-19,26,31);
    ctx.fillStyle='#112842';ctx.fillRect(-15,-19,30,8);
    ctx.fillStyle='#66e5ff';ctx.fillRect(-3,-15,6,25);
    ctx.fillStyle='#55ddff';ctx.beginPath();ctx.arc(-10,-10,5,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(10,-10,5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f1bd8d';ctx.beginPath();ctx.arc(7,-10,8,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#26384d';ctx.fillRect(13,-15,24,7);
    ctx.fillStyle='#8ea2b7';ctx.fillRect(30,-14,10,5);
    ctx.shadowBlur=0;
  } else {
    ctx.fillStyle='#26384d';ctx.fillRect(-10,7,7,14);ctx.fillRect(3,7,7,14);
    ctx.fillStyle=outline;ctx.fillRect(-14,-16,28,27);
    ctx.fillStyle=body;ctx.fillRect(-12,-14,24,23);
    ctx.fillStyle='#f1bd8d';ctx.beginPath();ctx.arc(7,-10,8,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#26384d';ctx.fillRect(13,-5,24,7);
  }
  ctx.restore();

  if(c!==player&&c.alive!==undefined) {
    ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(c.x-22,c.y-c.r-18,44,5);
    ctx.fillStyle='#70dc72';ctx.fillRect(c.x-22,c.y-c.r-18,44*Math.max(0,c.health)/100,5);
  }
}

function loop(now) {
  if(!running)return;
  const dt=Math.min(.033,(now-last)/1000||0);last=now;
  update(dt);draw();
  if(running)requestAnimationFrame(loop);
}

draw();
