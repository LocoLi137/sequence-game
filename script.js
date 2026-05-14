/**
 * 记忆序列 — Memory Sequence Game
 * Simon Says 风格记忆挑战，支持 PC 端（鼠标+键盘）与移动端（触摸）
 */

// ============================================================
// 音效引擎 — Web Audio API
// ============================================================
class SoundEngine {
    constructor() {
        this.ctx = null;
        this.enabled = true;
    }

    init() {
        if (this.ctx) return;
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        } catch {
            this.enabled = false;
        }
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    play(freq, duration = 0.28, type = 'sine', volume = 0.25) {
        if (!this.enabled || !this.ctx) return;
        this.resume();

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        gain.gain.setValueAtTime(volume, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

        osc.start(this.ctx.currentTime);
        osc.stop(this.ctx.currentTime + duration);
    }

    padTone(index) {
        const freqs = [261.63, 329.63, 392.00, 523.25]; // C E G C
        this.play(freqs[index], 0.3, 'sine', 0.22);
    }

    successChime(level) {
        const base = 400 + level * 20;
        this.play(base, 0.12, 'sine', 0.18);
        setTimeout(() => this.play(base * 1.25, 0.12, 'sine', 0.18), 80);
        setTimeout(() => this.play(base * 1.5, 0.2, 'sine', 0.18), 160);
    }

    errorBuzzer() {
        this.play(150, 0.4, 'sawtooth', 0.15);
        setTimeout(() => this.play(100, 0.5, 'sawtooth', 0.12), 200);
    }

    countdownBeep() {
        this.play(880, 0.12, 'sine', 0.12);
    }

    goBeep() {
        this.play(1320, 0.18, 'sine', 0.18);
    }
}

// ============================================================
// 粒子系统 — Canvas
// ============================================================
class ParticleSystem {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.particles = [];
        this.rafId = null;
        this.running = false;
        this.resize();
        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    emit(x, y, count, color, spread = 120) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 60 + Math.random() * spread;
            this.particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 40,
                life: 1,
                decay: 0.6 + Math.random() * 1.2,
                color,
                size: 2 + Math.random() * 4,
            });
        }
        if (!this.running) this.start();
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 120 * dt; // gravity
            p.life -= p.decay * dt;
            if (p.life <= 0) this.particles.splice(i, 1);
        }
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        for (const p of this.particles) {
            this.ctx.globalAlpha = Math.max(0, p.life);
            this.ctx.fillStyle = p.color;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            this.ctx.fill();
        }
        this.ctx.globalAlpha = 1;
    }

    start() {
        if (this.running) return;
        this.running = true;
        let last = performance.now();
        const loop = (now) => {
            const dt = Math.min((now - last) / 1000, 0.1);
            last = now;
            this.update(dt);
            this.draw();
            if (this.particles.length > 0) {
                this.rafId = requestAnimationFrame(loop);
            } else {
                this.running = false;
                this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            }
        };
        this.rafId = requestAnimationFrame(loop);
    }

    burstAtElement(el, count, color, spread = 100) {
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        this.emit(cx, cy, count, color, spread);
    }

    centerBurst(count, colors, spread = 140) {
        const cx = window.innerWidth / 2;
        const cy = window.innerHeight / 2;
        for (let i = 0; i < count; i++) {
            const color = colors[Math.floor(Math.random() * colors.length)];
            const angle = Math.random() * Math.PI * 2;
            const speed = 80 + Math.random() * spread;
            this.particles.push({
                x: cx, y: cy,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1,
                decay: 0.4 + Math.random() * 1.0,
                color,
                size: 3 + Math.random() * 5,
            });
        }
        if (!this.running) this.start();
    }
}

// ============================================================
// 数据持久化
// ============================================================
const Storage = {
    _key: 'memory_sequence_data',

    defaults: {
        highScore: 0,
        gamesPlayed: 0,
        todayDate: '',
        todayGames: 0,
        streak: 0,
        lastPlayDate: '',
        soundEnabled: true,
    },

    load() {
        try {
            const raw = localStorage.getItem(this._key);
            const data = raw ? JSON.parse(raw) : {};
            return { ...this.defaults, ...data };
        } catch {
            return { ...this.defaults };
        }
    },

    save(data) {
        try {
            localStorage.setItem(this._key, JSON.stringify(data));
        } catch { /* storage full, silently ignore */ }
    },
};

// ============================================================
// 分数 → 段位映射
// ============================================================
const RANKS = [
    { min: 0,  icon: '🌱', title: '记忆初识', msg: '万事开头难，继续加油！' },
    { min: 4,  icon: '🌿', title: '记忆新秀', msg: '你的大脑开始热身了！' },
    { min: 7,  icon: '🔥', title: '记忆达人', msg: '不错的成绩，已经超越大多数人！' },
    { min: 10, icon: '⚡', title: '记忆高手', msg: '你的工作记忆非常出色！' },
    { min: 14, icon: '💎', title: '记忆大师', msg: '惊人的记忆力，你是稀有物种！' },
    { min: 18, icon: '👑', title: '记忆王者', msg: '在这个星球上，没几个人能做到！' },
    { min: 22, icon: '🧠', title: '记忆之神', msg: '传说级别！你的大脑是超级计算机！' },
];

function getRank(score) {
    let rank = RANKS[0];
    for (const r of RANKS) {
        if (score >= r.min) rank = r;
    }
    return rank;
}

// ============================================================
// 主游戏类
// ============================================================
class MemoryGame {
    constructor() {
        // DOM 元素
        this.screens = {
            start: document.getElementById('start-screen'),
            game: document.getElementById('game-screen'),
            result: document.getElementById('result-screen'),
        };
        this.pads = document.querySelectorAll('.pad');
        this.gameBoard = document.getElementById('game-board');
        this.statusEl = document.getElementById('game-status');
        this.statusDot = this.statusEl.querySelector('.status-dot');
        this.statusText = this.statusEl.querySelector('.status-text');

        // 引擎
        this.sound = new SoundEngine();
        this.particles = new ParticleSystem(document.getElementById('particles-canvas'));

        // 持久化数据
        this.data = Storage.load();
        this.sound.enabled = this.data.soundEnabled;

        // 游戏状态
        this.sequence = [];
        this.playerIdx = 0;
        this.level = 0;
        this.state = 'idle'; // idle | countdown | showing | playing | success | failure | result
        this.countdownTimer = null;
        this.showTimer = null;
        this.inputTimer = null;

        // 音效切换按钮
        this.soundBtn = document.getElementById('sound-toggle');
        this.soundOnIcon = this.soundBtn.querySelector('.sound-on');
        this.soundOffIcon = this.soundBtn.querySelector('.sound-off');
        this.updateSoundIcon();

        this.init();
    }

    // -------------------------------------------------------
    // 初始化
    // -------------------------------------------------------
    init() {
        this.bindEvents();
        this.updateStartStats();
        this.showScreen('start');
    }

    bindEvents() {
        // 按钮
        document.getElementById('start-btn').addEventListener('click', () => this.startGame());
        document.getElementById('replay-btn').addEventListener('click', () => this.startGame());
        document.getElementById('home-btn').addEventListener('click', () => this.goHome());
        document.getElementById('share-btn').addEventListener('click', () => this.shareResult());
        this.soundBtn.addEventListener('click', () => this.toggleSound());

        // 游戏板点击
        this.pads.forEach((pad) => {
            pad.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                this.onPadTap(parseInt(pad.dataset.index));
            });
        });

        // 键盘输入
        document.addEventListener('keydown', (e) => this.onKeyDown(e));

        // 阻止双击缩放
        document.addEventListener('dblclick', (e) => {
            if (e.target.closest('.pad, button')) e.preventDefault();
        });
    }

    // -------------------------------------------------------
    // 屏幕切换
    // -------------------------------------------------------
    showScreen(name) {
        Object.values(this.screens).forEach((s) => s.classList.remove('active'));
        this.screens[name].classList.add('active');
    }

    // -------------------------------------------------------
    // 音效
    // -------------------------------------------------------
    toggleSound() {
        this.sound.init();
        this.sound.enabled = !this.sound.enabled;
        this.data.soundEnabled = this.sound.enabled;
        Storage.save(this.data);
        this.updateSoundIcon();

        if (this.sound.enabled) {
            this.sound.play(660, 0.1, 'sine', 0.12);
        }
    }

    updateSoundIcon() {
        if (this.sound.enabled) {
            this.soundOnIcon.classList.remove('hidden');
            this.soundOffIcon.classList.add('hidden');
        } else {
            this.soundOnIcon.classList.add('hidden');
            this.soundOffIcon.classList.remove('hidden');
        }
    }

    // -------------------------------------------------------
    // 更新数据（每日重置逻辑）
    // -------------------------------------------------------
    updateDailyStats() {
        const today = new Date().toISOString().split('T')[0];

        if (this.data.todayDate !== today) {
            this.data.todayDate = today;
            this.data.todayGames = 0;
        }

        this.data.todayGames++;
        this.data.gamesPlayed++;

        // 连续天数
        if (this.data.lastPlayDate) {
            const last = new Date(this.data.lastPlayDate);
            const now = new Date(today);
            const diffDays = Math.round((now - last) / (1000 * 60 * 60 * 24));

            if (diffDays === 1) {
                this.data.streak++;
            } else if (diffDays > 1) {
                this.data.streak = 1;
            }
            // diffDays === 0: same day, don't change streak
        } else {
            this.data.streak = 1;
        }

        this.data.lastPlayDate = today;
    }

    updateHighScore(score) {
        const isNew = score > this.data.highScore;
        if (isNew) {
            this.data.highScore = score;
        }
        Storage.save(this.data);
        return isNew;
    }

    // -------------------------------------------------------
    // 首页数据
    // -------------------------------------------------------
    updateStartStats() {
        document.getElementById('preview-best').textContent =
            this.data.highScore > 0 ? `${this.data.highScore} 关` : '--';
        document.getElementById('preview-streak').textContent =
            this.data.streak > 0 ? `${this.data.streak} 天` : '--';
    }

    // -------------------------------------------------------
    // 开始游戏
    // -------------------------------------------------------
    startGame() {
        this.sound.init();
        this.clearTimers();

        this.sequence = [];
        this.level = 0;
        this.playerIdx = 0;
        this.state = 'countdown';

        this.showScreen('game');
        this.setBoardEnabled(false);
        this.updateGameHUD();
        this.setStatus('watch', '准备...');
        this.resetPadStates();

        this.countdown(3, () => {
            this.nextRound();
        });
    }

    countdown(n, done) {
        if (n <= 0) {
            done();
            return;
        }
        this.setStatus('watch', `倒计时 ${n}...`);
        this.sound.countdownBeep();
        this.countdownTimer = setTimeout(() => this.countdown(n - 1, done), 600);
    }

    // -------------------------------------------------------
    // 下一轮 — 添加随机颜色到序列
    // -------------------------------------------------------
    nextRound() {
        this.level++;
        this.playerIdx = 0;
        this.state = 'showing';

        // 随机生成下一个颜色（不与上一个相同）
        let next;
        do {
            next = Math.floor(Math.random() * 4);
        } while (this.sequence.length > 0 && next === this.sequence[this.sequence.length - 1]);
        this.sequence.push(next);

        this.updateGameHUD();
        this.setBoardEnabled(false);
        this.setStatus('watch', '观察序列...');
        this.resetPadStates();

        // 延迟一小段再播放序列
        this.showTimer = setTimeout(() => this.playSequence(), 600);
    }

    // -------------------------------------------------------
    // 播放序列
    // -------------------------------------------------------
    playSequence() {
        const timing = this.getSequenceTiming();
        const { litDuration, gapDuration } = timing;

        this.sequence.forEach((padIdx, i) => {
            const delay = i * (litDuration + gapDuration);

            // 点亮
            setTimeout(() => {
                if (this.state !== 'showing') return;
                this.lightPad(padIdx);
                this.sound.padTone(padIdx);
            }, delay);

            // 熄灭
            setTimeout(() => {
                if (this.state !== 'showing') return;
                this.unlightPad(padIdx);
            }, delay + litDuration);
        });

        // 全部播完后，等待一小段再让玩家操作
        const totalDuration = this.sequence.length * (litDuration + gapDuration);
        this.showTimer = setTimeout(() => {
            if (this.state !== 'showing') return;
            this.state = 'playing';
            this.setBoardEnabled(true);
            this.setStatus('play', '轮到你了！');
            this.startInputTimeout();
        }, totalDuration + 400);
    }

    getSequenceTiming() {
        if (this.level <= 5)  return { litDuration: 500, gapDuration: 300 };
        if (this.level <= 10) return { litDuration: 400, gapDuration: 200 };
        if (this.level <= 15) return { litDuration: 300, gapDuration: 150 };
        if (this.level <= 20) return { litDuration: 250, gapDuration: 100 };
        return { litDuration: 200, gapDuration: 80 };
    }

    startInputTimeout() {
        this.clearInputTimer();
        const timeout = Math.max(5000, this.level * 1500 + 2000);
        this.inputTimer = setTimeout(() => {
            if (this.state === 'playing') {
                this.onWrongInput();
            }
        }, timeout);
    }

    // -------------------------------------------------------
    // 玩家输入
    // -------------------------------------------------------
    onPadTap(padIdx) {
        if (this.state !== 'playing') return;

        // 点击动画
        this.pressPad(padIdx);
        this.sound.padTone(padIdx);

        const expected = this.sequence[this.playerIdx];

        if (padIdx !== expected) {
            this.onWrongInput();
            return;
        }

        // 正确
        this.playerIdx++;
        this.particles.burstAtElement(
            this.pads[padIdx], 8,
            getComputedStyle(this.pads[padIdx]).backgroundColor,
            60
        );

        // 整个序列完成？
        if (this.playerIdx >= this.sequence.length) {
            this.onSequenceComplete();
        } else {
            // 重置输入超时
            this.startInputTimeout();
        }
    }

    onSequenceComplete() {
        this.clearInputTimer();
        this.state = 'success';
        this.setBoardEnabled(false);
        this.setStatus('play', '正确！');

        this.sound.successChime(this.level);

        // 撒花
        const colors = ['#ff5e5e', '#4dc9f6', '#5ef78c', '#ffcc4d', '#a78bfa'];
        this.particles.centerBurst(40 + this.level * 5, colors, 160);

        // 短暂延迟后进入下一轮
        this.showTimer = setTimeout(() => this.nextRound(), 800);
    }

    onWrongInput() {
        this.clearTimers();
        this.state = 'failure';
        this.setBoardEnabled(false);
        this.setStatus('wrong', '错误！');

        // 震动动画
        this.gameBoard.classList.add('shake');
        setTimeout(() => this.gameBoard.classList.remove('shake'), 400);

        this.sound.errorBuzzer();

        // 红色粒子
        this.particles.centerBurst(20, ['#f87171', '#ef4444', '#dc2626'], 100);

        // 最终得分 = 成功完成的序列长度
        const score = this.level - 1;

        // 更新记录
        this.updateDailyStats();
        const isNewHigh = this.updateHighScore(score);

        // 短暂延迟后显示结果
        setTimeout(() => this.showResult(score, isNewHigh), 800);
    }

    // -------------------------------------------------------
    // 键盘输入
    // -------------------------------------------------------
    onKeyDown(e) {
        // 忽略输入框内的按键
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        const keyMap = {
            'q': 0, 'Q': 0,
            'w': 1, 'W': 1,
            'a': 2, 'A': 2,
            's': 3, 'S': 3,
            '1': 0, '2': 1, '3': 2, '4': 3,
            'ArrowUp': 0, 'ArrowRight': 1, 'ArrowDown': 2, 'ArrowLeft': 3,
        };

        // 空格键：首页开始
        if (e.code === 'Space' && this.screens.start.classList.contains('active')) {
            e.preventDefault();
            this.startGame();
            return;
        }

        // 空格键 / Enter：再来一局
        if ((e.code === 'Space' || e.code === 'Enter') &&
            this.screens.result.classList.contains('active')) {
            e.preventDefault();
            this.startGame();
            return;
        }

        // 游戏中的方向键/字母键
        if (this.state === 'playing' && keyMap[e.key] !== undefined) {
            e.preventDefault();
            this.onPadTap(keyMap[e.key]);
        }
    }

    // -------------------------------------------------------
    // 辅助方法
    // -------------------------------------------------------
    lightPad(idx) {
        this.pads[idx].classList.add('lit');
    }

    unlightPad(idx) {
        this.pads[idx].classList.remove('lit');
    }

    pressPad(idx) {
        const pad = this.pads[idx];
        pad.classList.add('pressed');
        setTimeout(() => pad.classList.remove('pressed'), 120);
    }

    resetPadStates() {
        this.pads.forEach((p) => {
            p.classList.remove('lit', 'pressed');
        });
    }

    setBoardEnabled(enabled) {
        if (enabled) {
            this.gameBoard.classList.remove('disabled');
        } else {
            this.gameBoard.classList.add('disabled');
        }
    }

    setStatus(mode, text) {
        this.statusDot.className = 'status-dot';
        if (mode === 'watch') this.statusDot.classList.add('watch');
        if (mode === 'play') this.statusDot.classList.add('play');
        if (mode === 'wrong') this.statusDot.classList.add('wrong');
        this.statusText.textContent = text;
    }

    updateGameHUD() {
        document.getElementById('hud-level').textContent = this.level;
        document.getElementById('hud-best').textContent =
            this.data.highScore > 0 ? this.data.highScore : '--';
    }

    clearTimers() {
        clearTimeout(this.countdownTimer);
        clearTimeout(this.showTimer);
        this.clearInputTimer();
    }

    clearInputTimer() {
        clearTimeout(this.inputTimer);
    }

    // -------------------------------------------------------
    // 结果画面
    // -------------------------------------------------------
    showResult(score, isNewHigh) {
        this.state = 'result';
        this.showScreen('result');

        const rank = getRank(score);

        document.getElementById('result-icon').textContent = rank.icon;
        document.getElementById('result-rank').textContent = isNewHigh
            ? `🎉 ${rank.title}（新纪录！）`
            : rank.title;
        document.getElementById('result-score-num').textContent = score;
        document.getElementById('result-msg').textContent = rank.msg;
        document.getElementById('result-best').textContent =
            Math.max(score, this.data.highScore) + ' 关';
        document.getElementById('result-today').textContent = this.data.todayGames + ' 局';
        document.getElementById('result-streak').textContent =
            (this.data.streak || 1) + ' 天';

        this.updateStartStats();
    }

    goHome() {
        this.clearTimers();
        this.state = 'idle';
        this.showScreen('start');
    }

    // -------------------------------------------------------
    // 分享
    // -------------------------------------------------------
    shareResult() {
        const score = parseInt(document.getElementById('result-score-num').textContent) || 0;
        const rank = getRank(score);
        const url = window.location.href;
        const text = `🧠 我在「记忆序列」达到了第 ${score} 关，获得「${rank.title}」称号！\n你能超越我吗？ ${url}`;

        if (navigator.share) {
            navigator.share({ title: '记忆序列 — 挑战你的记忆力', text, url }).catch(() => {});
        } else {
            this.copyToClipboard(text);
        }
    }

    copyToClipboard(text) {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(text).then(() => this.showCopyFeedback());
        } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            this.showCopyFeedback();
        }
    }

    showCopyFeedback() {
        const btn = document.getElementById('share-btn');
        const orig = btn.textContent;
        btn.textContent = '✅ 已复制！';
        btn.style.borderColor = '#4ade80';
        btn.style.color = '#4ade80';
        setTimeout(() => {
            btn.textContent = orig;
            btn.style.borderColor = '';
            btn.style.color = '';
        }, 1800);
    }
}

// ============================================================
// 启动
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
    new MemoryGame();
});
