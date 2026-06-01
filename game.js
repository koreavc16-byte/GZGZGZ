try {
// Canvas setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');


// Game state variables
let isRunning = false;
let score = 0;
let highScore = 0;
try {
  highScore = parseInt(localStorage.getItem('highScore')) || 0;
} catch (e) {
  console.warn("LocalStorage is disabled or blocked:", e);
}
let level = 1;
let lastTime = 0;
let keys = {};
let touchX = null;
let touchY = null;
let isTouching = false;
let shakeTime = 0;
let shakeMagnitude = 0;

// Update UI High Score
document.getElementById('high-score-val').innerText = highScore.toString().padStart(6, '0');

// Entity arrays
let player;
let bullets = [];
let enemyBullets = [];
let enemies = [];
let powerups = [];
let particles = [];
let clouds = [];
let stars = [];

// Game boundaries
const WIDTH = 480;
const HEIGHT = 720;
canvas.width = WIDTH;
canvas.height = HEIGHT;

// Web Audio API toggle helper
const muteBtn = document.getElementById('mute-btn');
muteBtn.addEventListener('click', () => {
  if (window.audio) {
    const enabled = window.audio.toggle();
    muteBtn.innerText = enabled ? '🔊' : '🔇';
    muteBtn.style.color = enabled ? '#fff' : '#444';
  }
});

// Initialize canvas background layers
function initBackground() {
  stars = [];
  clouds = [];
  for (let i = 0; i < 40; i++) {
    stars.push({
      x: Math.random() * WIDTH,
      y: Math.random() * HEIGHT,
      size: Math.random() * 2,
      speed: 0.5 + Math.random() * 1.5
    });
  }
  for (let i = 0; i < 5; i++) {
    clouds.push({
      x: Math.random() * WIDTH,
      y: Math.random() * HEIGHT - HEIGHT,
      size: 60 + Math.random() * 80,
      speed: 0.8 + Math.random() * 1.0,
      opacity: 0.05 + Math.random() * 0.1
    });
  }
}

// Particle System
class Particle {
  constructor(x, y, color, size, speedX, speedY, life) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.size = size;
    this.speedX = speedX;
    this.speedY = speedY;
    this.life = life;
    this.maxLife = life;
  }
  update(dt) {
    this.x += this.speedX * dt * 60;
    this.y += this.speedY * dt * 60;
    this.life -= dt;
  }
  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function spawnExplosion(x, y, color = '#ff3300', count = 15, baseSize = 4) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 4;
    particles.push(new Particle(
      x, y,
      color,
      Math.random() * baseSize + 1,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      0.3 + Math.random() * 0.5
    ));
  }
}

// Player Class
class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.width = 44;
    this.height = 40;
    this.speed = 300;
    this.hp = 100;
    this.maxHp = 100;
    this.lives = 3;
    this.powerLevel = 1;
    this.shootCooldown = 0.15;
    this.shootTimer = 0;
    this.invulnerable = 0; // seconds remaining
    this.shieldActive = false;
    this.shieldTimer = 0;
  }

  update(dt) {
    // Input Handling (Keyboard)
    let dx = 0;
    let dy = 0;
    if (keys['ArrowLeft'] || keys['KeyA']) dx = -1;
    if (keys['ArrowRight'] || keys['KeyD']) dx = 1;
    if (keys['ArrowUp'] || keys['KeyW']) dy = -1;
    if (keys['ArrowDown'] || keys['KeyS']) dy = 1;

    // Normalize diagonal speed
    if (dx !== 0 && dy !== 0) {
      dx *= 0.7071;
      dy *= 0.7071;
    }

    this.x += dx * this.speed * dt;
    this.y += dy * this.speed * dt;

    // Mouse / Touch Dragging
    if (isTouching && touchX !== null && touchY !== null) {
      const targetX = touchX;
      // offset touch slightly higher so finger doesn't block player plane view
      const targetY = touchY - 40;
      
      const angle = Math.atan2(targetY - this.y, targetX - this.x);
      const dist = Math.hypot(targetX - this.x, targetY - this.y);
      
      if (dist > 5) {
        this.x += Math.cos(angle) * Math.min(this.speed * dt, dist);
        this.y += Math.sin(angle) * Math.min(this.speed * dt, dist);
      }
    }

    // Keep on screen
    this.x = Math.max(this.width/2, Math.min(WIDTH - this.width/2, this.x));
    this.y = Math.max(this.height/2, Math.min(HEIGHT - this.height/2, this.y));

    // Timers
    if (this.shootTimer > 0) this.shootTimer -= dt;
    if (this.invulnerable > 0) this.invulnerable -= dt;
    if (this.shieldTimer > 0) {
      this.shieldTimer -= dt;
      this.shieldActive = true;
    } else {
      this.shieldActive = false;
    }

    // Auto shoot or space bar shoot
    if (this.shootTimer <= 0) {
      this.shoot();
      this.shootTimer = this.shootCooldown;
    }

    // Engine flames
    if (Math.random() < 0.3) {
      particles.push(new Particle(
        this.x, this.y + this.height/2,
        Math.random() > 0.5 ? '#ff9900' : '#ff0033',
        2 + Math.random() * 2,
        -0.5 + Math.random(),
        2 + Math.random() * 2,
        0.2
      ));
    }
  }

  shoot() {
    if (window.audio) window.audio.playShoot();
    const bY = this.y - this.height/2;

    switch (this.powerLevel) {
      case 1:
        // Single central bullet
        bullets.push(new Bullet(this.x, bY, 0, -600));
        break;
      case 2:
        // Dual bullets
        bullets.push(new Bullet(this.x - 10, bY, 0, -600));
        bullets.push(new Bullet(this.x + 10, bY, 0, -600));
        break;
      case 3:
        // Triple shot (angled)
        bullets.push(new Bullet(this.x, bY, 0, -650));
        bullets.push(new Bullet(this.x - 12, bY, -100, -600));
        bullets.push(new Bullet(this.x + 12, bY, 100, -600));
        break;
      default:
        // Quad shot + rapid fire
        this.shootCooldown = 0.11;
        bullets.push(new Bullet(this.x - 15, bY, -50, -700));
        bullets.push(new Bullet(this.x - 5, bY, 0, -750));
        bullets.push(new Bullet(this.x + 5, bY, 0, -750));
        bullets.push(new Bullet(this.x + 15, bY, 50, -700));
        break;
    }
  }

  takeDamage(amount) {
    if (this.invulnerable > 0) return;
    if (this.shieldActive) {
      this.shieldActive = false;
      this.shieldTimer = 0;
      this.invulnerable = 1.5;
      if (window.audio) window.audio.playHit();
      return;
    }

    this.hp -= amount;
    shakeTime = 0.3;
    shakeMagnitude = 8;
    if (window.audio) window.audio.playHit();

    if (this.hp <= 0) {
      this.lives--;
      spawnExplosion(this.x, this.y, '#ffffff', 30, 6);
      if (window.audio) window.audio.playExplosion('normal');
      
      document.getElementById('lives-indicator').innerHTML = '<div class="life-icon"></div>'.repeat(Math.max(0, this.lives));

      if (this.lives <= 0) {
        gameOver();
      } else {
        // Respawn
        this.hp = this.maxHp;
        this.x = WIDTH / 2;
        this.y = HEIGHT - 100;
        this.invulnerable = 2.5;
        this.powerLevel = Math.max(1, this.powerLevel - 1);
      }
    }
    
    // Update health HUD
    document.getElementById('score-val').innerText = score.toString().padStart(6, '0');
  }

  draw(ctx) {
    // Flickering check for invulnerability
    if (this.invulnerable > 0 && Math.floor(Date.now() / 50) % 2 === 0) return;

    ctx.save();
    // Shadow glow
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#00ffcc';

    // Player plane drawing (futuristic jet)
    ctx.fillStyle = '#00ffcc';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;

    ctx.beginPath();
    // Nose
    ctx.moveTo(this.x, this.y - this.height/2);
    // Left Wing
    ctx.lineTo(this.x - this.width/2, this.y + this.height/4);
    ctx.lineTo(this.x - this.width/4, this.y + this.height/6);
    // Left Thruster
    ctx.lineTo(this.x - this.width/6, this.y + this.height/2);
    // Right Thruster
    ctx.lineTo(this.x + this.width/6, this.y + this.height/2);
    // Right Wing
    ctx.lineTo(this.x + this.width/4, this.y + this.height/6);
    ctx.lineTo(this.x + this.width/2, this.y + this.height/4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Jet cockpit window
    ctx.fillStyle = '#ff0055';
    ctx.beginPath();
    ctx.moveTo(this.x, this.y - this.height/4);
    ctx.lineTo(this.x - 5, this.y);
    ctx.lineTo(this.x, this.y + 5);
    ctx.lineTo(this.x + 5, this.y);
    ctx.closePath();
    ctx.fill();

    // HP Bar drawn directly below the player
    ctx.restore();
    ctx.fillStyle = 'rgba(0, 255, 0, 0.4)';
    ctx.fillRect(this.x - 20, this.y + this.height/2 + 8, 40 * (this.hp / this.maxHp), 4);
    ctx.strokeStyle = '#333';
    ctx.strokeRect(this.x - 20, this.y + this.height/2 + 8, 40, 4);

    // Draw Shield bubble
    if (this.shieldActive) {
      ctx.save();
      ctx.strokeStyle = '#ff00aa';
      ctx.lineWidth = 3;
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#ff00aa';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.width * 0.9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

// Bullet Class
class Bullet {
  constructor(x, y, speedX, speedY, isEnemy = false, radius = 4) {
    this.x = x;
    this.y = y;
    this.speedX = speedX;
    this.speedY = speedY;
    this.isEnemy = isEnemy;
    this.radius = radius;
  }
  update(dt) {
    this.x += this.speedX * dt;
    this.y += this.speedY * dt;
  }
  draw(ctx) {
    ctx.save();
    ctx.shadowBlur = 8;
    if (this.isEnemy) {
      ctx.fillStyle = '#ff3300';
      ctx.shadowColor = '#ff3300';
    } else {
      ctx.fillStyle = '#ffff00';
      ctx.shadowColor = '#ffff00';
    }
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Enemy Base Class
class Enemy {
  constructor(x, y, type = 'fighter') {
    this.x = x;
    this.y = y;
    this.type = type;
    this.active = true;

    // Custom stats per type
    if (type === 'fighter') {
      this.width = 32;
      this.height = 28;
      this.speedY = 120;
      this.speedX = 0;
      this.hp = 1;
      this.scoreVal = 100;
      this.color = '#ff3300';
      this.fireTimer = Math.random() * 2 + 1;
    } else if (type === 'bomber') {
      this.width = 54;
      this.height = 42;
      this.speedY = 60;
      this.speedX = 40; // zig zag
      this.hp = 5;
      this.scoreVal = 300;
      this.color = '#aa00ff';
      this.fireTimer = 1.0;
    } else if (type === 'kamikaze') {
      this.width = 24;
      this.height = 22;
      this.speedY = 220;
      this.speedX = 0;
      this.hp = 1;
      this.scoreVal = 150;
      this.color = '#ff9900';
      this.fireTimer = 999; // kamikazes don't shoot
    }
  }

  update(dt) {
    if (this.type === 'fighter') {
      this.y += this.speedY * dt;
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        enemyBullets.push(new Bullet(this.x, this.y + this.height/2, 0, 250, true));
        this.fireTimer = Math.random() * 3 + 2;
      }
    } else if (this.type === 'bomber') {
      this.y += this.speedY * dt;
      this.x += this.speedX * dt;
      // zig zag bounce on walls
      if (this.x < this.width || this.x > WIDTH - this.width) {
        this.speedX = -this.speedX;
      }
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        // burst shoot 3 angled bullets at player
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        const angle = Math.atan2(dy, dx);
        
        enemyBullets.push(new Bullet(this.x, this.y + this.height/2, Math.cos(angle - 0.2) * 200, Math.sin(angle - 0.2) * 200, true));
        enemyBullets.push(new Bullet(this.x, this.y + this.height/2, Math.cos(angle) * 220, Math.sin(angle) * 220, true));
        enemyBullets.push(new Bullet(this.x, this.y + this.height/2, Math.cos(angle + 0.2) * 200, Math.sin(angle + 0.2) * 200, true));
        
        this.fireTimer = 2.5;
      }
    } else if (this.type === 'kamikaze') {
      this.y += this.speedY * dt;
      // track player x slightly
      if (this.x < player.x) this.x += 60 * dt;
      if (this.x > player.x) this.x -= 60 * dt;
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.shadowBlur = 6;
    ctx.shadowColor = this.color;
    ctx.fillStyle = this.color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;

    ctx.beginPath();
    if (this.type === 'fighter') {
      ctx.moveTo(this.x, this.y + this.height/2);
      ctx.lineTo(this.x - this.width/2, this.y - this.height/4);
      ctx.lineTo(this.x + this.width/2, this.y - this.height/4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (this.type === 'bomber') {
      // big heavy retro shape
      ctx.fillRect(this.x - this.width/2, this.y - this.height/3, this.width, this.height * 0.6);
      ctx.fillRect(this.x - this.width/4, this.y + this.height/6, this.width/2, this.height * 0.3);
      // wings decoration lines
      ctx.fillStyle = '#ff00aa';
      ctx.fillRect(this.x - this.width/2, this.y - this.height/6, 6, this.height/3);
      ctx.fillRect(this.x + this.width/2 - 6, this.y - this.height/6, 6, this.height/3);
    } else if (this.type === 'kamikaze') {
      // sharp wedge shape
      ctx.moveTo(this.x, this.y + this.height/2);
      ctx.lineTo(this.x - this.width/2, this.y - this.height/2);
      ctx.lineTo(this.x, this.y - this.height/4);
      ctx.lineTo(this.x + this.width/2, this.y - this.height/2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

// Boss Class
class Boss {
  constructor() {
    this.x = WIDTH / 2;
    this.y = -100; // flies in from top
    this.targetY = 120;
    this.width = 120;
    this.height = 80;
    this.hp = 120;
    this.maxHp = 120;
    this.speedX = 60;
    this.fireTimer = 1.0;
    this.state = 'intro'; // intro, battle, phase2, phase3, dead
    this.active = true;
    this.bulletPatternStep = 0;
  }

  update(dt) {
    if (this.state === 'intro') {
      this.y += 40 * dt;
      if (this.y >= this.targetY) {
        this.y = this.targetY;
        this.state = 'battle';
        document.getElementById('boss-hud').style.display = 'flex';
      }
      return;
    }

    if (this.state === 'dead') {
      shakeTime = 0.5;
      shakeMagnitude = 12;
      return;
    }

    // Side to side movement
    this.x += this.speedX * dt;
    if (this.x < this.width || this.x > WIDTH - this.width) {
      this.speedX = -this.speedX;
    }

    // Change phases based on hp
    if (this.hp <= 40 && this.state !== 'phase3') {
      this.state = 'phase3';
      this.speedX = (this.speedX > 0 ? 120 : -120);
    } else if (this.hp <= 80 && this.hp > 40 && this.state !== 'phase2') {
      this.state = 'phase2';
      this.speedX = (this.speedX > 0 ? 90 : -90);
    }

    // Attack timer & bullet logic
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.attack();
      // Speed up fire rate based on phases
      this.fireTimer = this.state === 'phase3' ? 0.35 : (this.state === 'phase2' ? 0.6 : 1.1);
    }
  }

  attack() {
    // Multi patterns
    this.bulletPatternStep++;
    const numBullets = 12;
    const now = Date.now();

    if (this.state === 'phase3') {
      // Circular spiral pattern
      const startAngle = (now / 150) % (Math.PI * 2);
      for (let i = 0; i < 8; i++) {
        const angle = startAngle + (i * Math.PI / 4);
        enemyBullets.push(new Bullet(this.x, this.y + 20, Math.cos(angle) * 180, Math.sin(angle) * 180, true, 5));
      }
    }

    if (this.state === 'phase2' || this.state === 'phase3') {
      // Target player + spread shot
      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const angle = Math.atan2(dy, dx);
      for (let offset = -2; offset <= 2; offset++) {
        enemyBullets.push(new Bullet(
          this.x, this.y + 30,
          Math.cos(angle + offset * 0.15) * 220,
          Math.sin(angle + offset * 0.15) * 220,
          true
        ));
      }
    } else {
      // Phase 1: Simple circular wave
      for (let i = 0; i < numBullets; i++) {
        const angle = (i / numBullets) * Math.PI * 2;
        enemyBullets.push(new Bullet(
          this.x, this.y + 10,
          Math.cos(angle) * 150,
          Math.sin(angle) * 150,
          true
        ));
      }
    }
  }

  takeDamage(amount) {
    if (this.state === 'intro' || this.state === 'dead') return;
    this.hp -= amount;
    if (window.audio) window.audio.playHit();

    // Update Boss Health Bar
    const hpPct = Math.max(0, (this.hp / this.maxHp) * 100);
    document.getElementById('boss-health-bar').style.width = `${hpPct}%`;

    if (this.hp <= 0) {
      this.state = 'dead';
      document.getElementById('boss-hud').style.display = 'none';
      if (window.audio) window.audio.playExplosion('boss');
      
      // Dramatic explosion sequence
      for (let i = 0; i < 6; i++) {
        setTimeout(() => {
          spawnExplosion(this.x - 40 + Math.random() * 80, this.y - 30 + Math.random() * 60, '#ffffff', 20, 7);
        }, i * 200);
      }
      setTimeout(() => {
        score += 2000;
        victory();
      }, 1500);
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#ff0055';
    ctx.fillStyle = '#ff0055';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;

    // Heavy main body
    ctx.beginPath();
    ctx.moveTo(this.x - this.width/2, this.y - this.height/3);
    ctx.lineTo(this.x - this.width/3, this.y + this.height/2);
    ctx.lineTo(this.x + this.width/3, this.y + this.height/2);
    ctx.lineTo(this.x + this.width/2, this.y - this.height/3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Giant wings
    ctx.fillStyle = '#550022';
    ctx.beginPath();
    ctx.moveTo(this.x - this.width/2, this.y - this.height/4);
    ctx.lineTo(this.x - this.width, this.y);
    ctx.lineTo(this.x - this.width/2, this.y + this.height/4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(this.x + this.width/2, this.y - this.height/4);
    ctx.lineTo(this.x + this.width, this.y);
    ctx.lineTo(this.x + this.width/2, this.y + this.height/4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cannons
    ctx.fillStyle = '#222';
    ctx.fillRect(this.x - 20, this.y + this.height/2, 8, 15);
    ctx.fillRect(this.x + 12, this.y + this.height/2, 8, 15);

    ctx.restore();
  }
}

// PowerUp Class
class PowerUp {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.type = type; // 'power', 'shield', 'heal'
    this.radius = 12;
    this.speedY = 90;
    this.color = type === 'power' ? '#ffff00' : (type === 'shield' ? '#ff00aa' : '#00ff66');
    this.label = type === 'power' ? 'P' : (type === 'shield' ? 'S' : 'H');
  }

  update(dt) {
    this.y += this.speedY * dt;
    // wave movement sideways
    this.x += Math.sin(Date.now() / 200) * 1.5;
  }

  draw(ctx) {
    ctx.save();
    ctx.shadowBlur = 10;
    ctx.shadowColor = this.color;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    
    // Label
    ctx.fillStyle = '#000';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.label, this.x, this.y);
    ctx.restore();
  }
}

// Spawning Variables
let spawnTimer = 0;
let levelDuration = 0;
let bossSpawned = false;
let bossEntity = null;

function updateSpawn(dt) {
  if (bossSpawned) return;

  levelDuration += dt;
  spawnTimer -= dt;

  // Boss alert trigger at score 5000 or level progress
  if (score >= 5000 && !bossSpawned) {
    bossSpawned = true;
    if (window.audio) window.audio.playBossWarning();
    bossEntity = new Boss();
    enemies.push(bossEntity);
    return;
  }

  if (spawnTimer <= 0) {
    // Generate type based on random odds and score
    const rand = Math.random();
    let type = 'fighter';
    
    if (score > 1500 && rand < 0.25) {
      type = 'bomber';
    } else if (score > 600 && rand > 0.75) {
      type = 'kamikaze';
    }

    enemies.push(new Enemy(
      Math.random() * (WIDTH - 60) + 30,
      -30,
      type
    ));

    // Faster spawn logic as game progresses
    const rate = Math.max(0.6, 2.0 - (score / 4000));
    spawnTimer = rate;
  }
}

// Check AABB collision
function checkAABB(a, b) {
  return Math.abs(a.x - b.x) * 2 < (a.width + b.width) &&
         Math.abs(a.y - b.y) * 2 < (a.height + b.height);
}

// Check Circle/Point collision
function checkCirclePoint(c, pX, pY, radius = 0) {
  const dist = Math.hypot(c.x - pX, c.y - pY);
  return dist < (c.radius + radius);
}

function handleCollisions() {
  // Player bullets against enemies
  for (let b = bullets.length - 1; b >= 0; b--) {
    const bullet = bullets[b];
    for (let e = enemies.length - 1; e >= 0; e--) {
      const enemy = enemies[e];
      
      let isHit = false;
      if (enemy instanceof Boss) {
        isHit = checkCirclePoint(bullet, enemy.x, enemy.y, enemy.width * 0.4);
      } else {
        isHit = Math.abs(bullet.x - enemy.x) < enemy.width/2 &&
                Math.abs(bullet.y - enemy.y) < enemy.height/2;
      }

      if (isHit) {
        bullets.splice(b, 1);
        enemy.takeDamage(1);

        if (enemy.hp <= 0 && !(enemy instanceof Boss)) {
          // Drop PowerUp on chance
          if (Math.random() < 0.22) {
            const types = ['power', 'shield', 'heal'];
            const chosenType = types[Math.floor(Math.random() * types.length)];
            powerups.push(new PowerUp(enemy.x, enemy.y, chosenType));
          }
          
          score += enemy.scoreVal;
          spawnExplosion(enemy.x, enemy.y, enemy.color, 12, 3.5);
          if (window.audio) window.audio.playExplosion('normal');
          enemies.splice(e, 1);
        }
        break;
      }
    }
  }

  // Enemy bullets against player
  for (let eb = enemyBullets.length - 1; eb >= 0; eb--) {
    const bullet = enemyBullets[eb];
    if (checkCirclePoint(player, bullet.x, bullet.y, bullet.radius)) {
      enemyBullets.splice(eb, 1);
      player.takeDamage(15);
    }
  }

  // Enemies crash into player
  for (let e = enemies.length - 1; e >= 0; e--) {
    const enemy = enemies[e];
    
    let crash = false;
    if (enemy instanceof Boss) {
      crash = checkCirclePoint(player, enemy.x, enemy.y, enemy.width * 0.4);
    } else {
      crash = checkAABB(player, enemy);
    }

    if (crash) {
      if (!(enemy instanceof Boss)) {
        enemies.splice(e, 1);
        spawnExplosion(enemy.x, enemy.y, enemy.color, 15, 4);
        if (window.audio) window.audio.playExplosion('normal');
      }
      player.takeDamage(30);
    }
  }

  // Player collects powerups
  for (let p = powerups.length - 1; p >= 0; p--) {
    const power = powerups[p];
    if (checkCirclePoint(power, player.x, player.y, player.width/2)) {
      powerups.splice(p, 1);
      if (window.audio) window.audio.playPowerup();

      if (power.type === 'power') {
        player.powerLevel = Math.min(4, player.powerLevel + 1);
      } else if (power.type === 'shield') {
        player.shieldTimer = 8.0;
        player.shieldActive = true;
      } else if (power.type === 'heal') {
        player.hp = Math.min(player.maxHp, player.hp + 35);
      }
    }
  }
}

// Screen Shake helper
function drawScreenShake() {
  if (shakeTime > 0) {
    const dx = (Math.random() - 0.5) * shakeMagnitude;
    const dy = (Math.random() - 0.5) * shakeMagnitude;
    ctx.translate(dx, dy);
  }
}

// Background Drawing
function drawBackground(dt) {
  // Clear canvas
  ctx.fillStyle = '#050512';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Parallax Stars
  ctx.fillStyle = '#ffffff';
  stars.forEach(star => {
    star.y += star.speed * dt * 60;
    if (star.y > HEIGHT) {
      star.y = 0;
      star.x = Math.random() * WIDTH;
    }
    ctx.fillRect(star.x, star.y, star.size, star.size);
  });

  // Parallax Clouds
  clouds.forEach(cloud => {
    cloud.y += cloud.speed * dt * 60;
    if (cloud.y > HEIGHT + cloud.size) {
      cloud.y = -cloud.size * 2;
      cloud.x = Math.random() * WIDTH;
    }
    ctx.save();
    ctx.fillStyle = 'rgba(100, 200, 255, 1)';
    ctx.globalAlpha = cloud.opacity;
    ctx.beginPath();
    ctx.arc(cloud.x, cloud.y, cloud.size, 0, Math.PI * 2);
    ctx.arc(cloud.x + cloud.size * 0.5, cloud.y + 10, cloud.size * 0.8, 0, Math.PI * 2);
    ctx.arc(cloud.x - cloud.size * 0.5, cloud.y + 10, cloud.size * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

// Main Game Loop
function loop(time) {
  if (!isRunning) return;

  const now = time || performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;


  // Calculations
  updateSpawn(dt);
  player.update(dt);

  bullets.forEach(b => b.update(dt));
  enemyBullets.forEach(b => b.update(dt));
  enemies.forEach(e => e.update(dt));
  powerups.forEach(p => p.update(dt));
  particles.forEach(p => p.update(dt));

  // Remove offscreen elements
  bullets = bullets.filter(b => b.y > -20);
  enemyBullets = enemyBullets.filter(b => b.y < HEIGHT + 20);
  enemies = enemies.filter(e => e.y < HEIGHT + 50 && e.active);
  powerups = powerups.filter(p => p.y < HEIGHT + 50);
  particles = particles.filter(p => p.life > 0);

  // Collision handling
  handleCollisions();

  // Draw Sequence
  ctx.save();
  if (shakeTime > 0) {
    drawScreenShake();
    shakeTime -= dt;
  }

  drawBackground(dt);

  // Entities
  powerups.forEach(p => p.draw(ctx));
  bullets.forEach(b => b.draw(ctx));
  enemyBullets.forEach(b => b.draw(ctx));
  enemies.forEach(e => e.draw(ctx));
  player.draw(ctx);
  particles.forEach(p => p.draw(ctx));

  ctx.restore();

  // Score HUD update
  document.getElementById('score-val').innerText = score.toString().padStart(6, '0');

  requestAnimationFrame(loop);
}

// Game states management
function startGame() {
  // Reset vars
  score = 0;
  level = 1;
  lastTime = performance.now();
  bullets = [];
  enemyBullets = [];
  enemies = [];
  powerups = [];
  particles = [];
  bossSpawned = false;
  bossEntity = null;

  player = new Player(WIDTH / 2, HEIGHT - 100);
  document.getElementById('lives-indicator').innerHTML = '<div class="life-icon"></div>'.repeat(player.lives);

  initBackground();

  // Hide overlays
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('game-over-screen').classList.add('hidden');
  document.getElementById('victory-screen').classList.add('hidden');
  document.getElementById('boss-hud').style.display = 'none';

  if (window.audio) {
    window.audio.init();
    window.audio.startBGM();
  }

  isRunning = true;
  requestAnimationFrame(loop);
}

function gameOver() {
  isRunning = false;
  if (window.audio) window.audio.stopBGM();
  
  if (score > highScore) {
    highScore = score;
    try {
      localStorage.setItem('highScore', highScore);
    } catch (e) {
      console.warn("Could not save highscore:", e);
    }
    document.getElementById('high-score-val').innerText = highScore.toString().padStart(6, '0');
  }

  document.getElementById('final-score-over').innerText = score;
  document.getElementById('game-over-screen').classList.remove('hidden');
}

function victory() {
  isRunning = false;
  if (window.audio) window.audio.stopBGM();

  if (score > highScore) {
    highScore = score;
    try {
      localStorage.setItem('highScore', highScore);
    } catch (e) {
      console.warn("Could not save highscore:", e);
    }
    document.getElementById('high-score-val').innerText = highScore.toString().padStart(6, '0');
  }

  document.getElementById('final-score-win').innerText = score;
  document.getElementById('victory-screen').classList.remove('hidden');
}


// Keyboard controls event listeners
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  // Prevent space/arrows scrolling
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
});
window.addEventListener('keyup', e => {
  keys[e.code] = false;
});

// Mouse/Touch Drag controls event listeners
canvas.addEventListener('mousedown', e => {
  isTouching = true;
  updateTouchPosition(e);
});
canvas.addEventListener('mousemove', e => {
  if (isTouching) {
    updateTouchPosition(e);
  }
});
window.addEventListener('mouseup', () => {
  isTouching = false;
  touchX = null;
  touchY = null;
});

canvas.addEventListener('touchstart', e => {
  isTouching = true;
  updateTouchPosition(e.touches[0]);
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  if (isTouching) {
    updateTouchPosition(e.touches[0]);
  }
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchend', () => {
  isTouching = false;
  touchX = null;
  touchY = null;
});

function updateTouchPosition(e) {
  const rect = canvas.getBoundingClientRect();
  // scale inputs to internal WIDTH and HEIGHT coordinates
  touchX = ((e.clientX - rect.left) / rect.width) * WIDTH;
  touchY = ((e.clientY - rect.top) / rect.height) * HEIGHT;
}

// Button Events
document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', startGame);
document.getElementById('restart-win-btn').addEventListener('click', startGame);

} catch (e) {
  const errDiv = document.getElementById('error-display');
  if (errDiv) {
    errDiv.style.display = 'block';
    errDiv.innerText = 'Game JS Error:\n' + e.message + '\n\nStack:\n' + e.stack;
  }
}

