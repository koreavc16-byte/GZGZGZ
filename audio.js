try {
class AudioEngine {

  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.bgmInterval = null;
    this.bgmTempo = 135; // BPM
    this.bgmStep = 0;
    this.bgmPlaying = false;
  }

  init() {
    if (this.ctx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      this.ctx = new AudioContextClass();
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled && this.bgmPlaying) {
      this.stopBGM();
    } else if (this.enabled && !this.bgmPlaying) {
      this.startBGM();
    }
    return this.enabled;
  }

  playShoot() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(800, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.15);
    
    gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.start();
    osc.stop(this.ctx.currentTime + 0.15);
  }

  playExplosion(type = 'normal') {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    
    const duration = type === 'boss' ? 1.5 : 0.4;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    
    // Noise generation or low rumble frequency sweep
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(type === 'boss' ? 120 : 200, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + duration);
    
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'boss' ? 300 : 500, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(type === 'boss' ? 50 : 80, this.ctx.currentTime + duration);
    
    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
    
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playPowerup() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    
    const now = this.ctx.currentTime;
    const notes = [330, 440, 550, 660, 880];
    
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      
      gain.gain.setValueAtTime(0.12, now + i * 0.06);
      gain.gain.linearRampToValueAtTime(0.01, now + i * 0.06 + 0.15);
      
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.15);
    });
  }

  playHit() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(50, this.ctx.currentTime + 0.08);
    
    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.start();
    osc.stop(this.ctx.currentTime + 0.08);
  }

  playBossWarning() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    
    const duration = 2.0;
    const now = this.ctx.currentTime;
    
    for (let i = 0; i < 4; i++) {
      const time = now + i * 0.5;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, time);
      osc.frequency.linearRampToValueAtTime(90, time + 0.35);
      
      gain.gain.setValueAtTime(0.25, time);
      gain.gain.linearRampToValueAtTime(0.01, time + 0.35);
      
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      
      osc.start(time);
      osc.stop(time + 0.4);
    }
  }

  startBGM() {
    if (!this.enabled) return;
    this.init();
    if (this.bgmPlaying) return;
    
    this.bgmPlaying = true;
    const stepTime = 60 / this.bgmTempo / 2; // 8th notes
    
    // Procedural simple bassline loop
    const bassline = [
      110, 110, 130, 110, 165, 165, 146, 130,
      110, 110, 130, 110, 98, 98, 82, 98
    ];
    
    this.bgmInterval = setInterval(() => {
      if (!this.enabled || !this.ctx) return;
      
      const note = bassline[this.bgmStep % bassline.length];
      
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note, this.ctx.currentTime);
      
      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + stepTime * 0.85);
      
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      
      osc.start();
      osc.stop(this.ctx.currentTime + stepTime);
      
      this.bgmStep++;
    }, stepTime * 1000);
  }

  stopBGM() {
    this.bgmPlaying = false;
    if (this.bgmInterval) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  }
}

const audio = new AudioEngine();
window.audio = audio;

} catch (e) {
  const errDiv = document.getElementById('error-display');
  if (errDiv) {
    errDiv.style.display = 'block';
    errDiv.innerText = 'Audio JS Error:\n' + e.message + '\n\nStack:\n' + e.stack;
  }
}

