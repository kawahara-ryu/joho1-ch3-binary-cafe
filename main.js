/**
 * 2進数・16進数と脱力バイナリカフェ (main.js)
 * 高校「情報I」第3章 体験シミュレーター ＋ 見開き共通テスト演習 ＋ LegoSuite全マシマシ完全体
 */

// ==================== 1. 独立音声エンジン（BGM初期OFF / SE初期ON / preload="none"） ====================
class CafeSound {
    constructor() {
        this.ctx = null;
        this.bgmEnabled = false;
        this.seEnabled = true;
        this.currentScene = 'title';
        this.bgmTitle = this._makeAudio('./bgm_title.mp3', 0.25);
        this.bgmMain = this._makeAudio('./bgm_main.mp3', 0.22);
    }

    _makeAudio(src, vol) {
        try {
            const a = new Audio();
            a.preload = 'none';
            a.loop = true;
            a.volume = vol;
            a.src = src;
            return a;
        } catch (_) {
            return null;
        }
    }

    initCtx() {
        if (!this.ctx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) this.ctx = new Ctx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    setScene(scene) {
        this.currentScene = scene;
        if (!this.bgmEnabled) return;
        const target = scene === 'main' ? this.bgmMain : this.bgmTitle;
        const other = scene === 'main' ? this.bgmTitle : this.bgmMain;
        if (other && !other.paused) other.pause();
        if (target && target.paused) target.play().catch(() => {});
    }

    toggleBgm(btn) {
        this.bgmEnabled = !this.bgmEnabled;
        if (btn) {
            btn.textContent = this.bgmEnabled ? '🎵 BGM:ON' : '🎵 BGM:OFF';
            btn.classList.toggle('is-on', this.bgmEnabled);
        }
        if (this.bgmEnabled) {
            this.initCtx();
            this.setScene(this.currentScene);
        } else {
            if (this.bgmTitle && !this.bgmTitle.paused) this.bgmTitle.pause();
            if (this.bgmMain && !this.bgmMain.paused) this.bgmMain.pause();
        }
    }

    toggleSe(btn) {
        this.seEnabled = !this.seEnabled;
        if (btn) {
            btn.textContent = this.seEnabled ? '🔊 SE:ON' : '🔇 SE:OFF';
            btn.classList.toggle('is-on', this.seEnabled);
        }
        if (this.seEnabled) this.playClick();
    }

    playTone(freq, duration = 0.12, type = 'sine', gainVal = 0.18) {
        if (!this.seEnabled) return;
        this.initCtx();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, now);
            g.gain.setValueAtTime(gainVal, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + duration);
            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(now);
            osc.stop(now + duration);
        } catch (_) {}
    }

    playClick() { this.playTone(680, 0.055, 'triangle', 0.16); }
    playPour() {
        this.playTone(520, 0.06, 'sine', 0.16);
        setTimeout(() => this.playTone(780, 0.08, 'triangle', 0.16), 45);
    }
    playSuccess() {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            setTimeout(() => this.playTone(f, 0.12, 'triangle', 0.2), i * 55);
        });
    }
    playHarisen() {
        this.playTone(170, 0.09, 'sawtooth', 0.22);
        setTimeout(() => this.playTone(540, 0.11, 'square', 0.15), 45);
    }
    playFanfare() {
        const notes = [
            { f: 523.25, t: 0, d: 0.13 },
            { f: 659.25, t: 110, d: 0.13 },
            { f: 783.99, t: 220, d: 0.14 },
            { f: 1046.5, t: 350, d: 0.42 }
        ];
        notes.forEach(n => setTimeout(() => this.playTone(n.f, n.d, 'triangle', 0.24), n.t));
    }
}

const sound = new CafeSound();

// ==================== 2. アプリ状態管理 ====================
const WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1];

const state = {
    score: 0,
    combo: 0,
    maxCombo: 0,
    stage: 1,
    cleared: { 1: false, 2: false, 3: false, 4: false },
    bits: [0, 0, 0, 0, 0, 0, 0, 0], // MSB(128) -> LSB(1)
    s1: {
        step: 0,
        orders: [
            { dec: 13, hint: '8 + 4 + 1（下位4bitで 1101）' },
            { dec: 42, hint: '32 + 8 + 2（0010 1010）' },
            { dec: 200, hint: '128 + 64 + 8（1100 1000）' }
        ]
    },
    s2: {
        step: 0,
        orders: [
            { hex: '5E', dec: 94, hint: '上位4bit=5(0101) ／ 下位4bit=E[14](1110)' },
            { hex: 'A9', dec: 169, hint: '上位4bit=A[10](1010) ／ 下位4bit=9(1001)' }
        ]
    },
    s3: { leftShifts: 0, quizMounted: false },
    s4: { srcVal: 5, step: 0, quizMounted: false }
};

let calloutTimer = null;

function triggerFlash() {
    const f = document.getElementById('cafe-flash');
    if (!f) return;
    f.classList.add('fire');
    requestAnimationFrame(() => setTimeout(() => f.classList.remove('fire'), 45));
}

function showCallout(main, sub, isMiss = false) {
    const el = document.getElementById('judge-callout');
    const m = document.getElementById('judge-main');
    const s = document.getElementById('judge-sub');
    if (!el || !m || !s) return;
    m.textContent = main;
    s.textContent = sub;
    el.classList.toggle('miss', isMiss);
    el.classList.add('show');
    if (calloutTimer) clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

function addScore(pts, title, sub) {
    state.score += pts;
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    updateHud();
    if (title) showCallout(title, sub || `+${pts} PT`, false);
    if (window.cafeSuite) window.cafeSuite.syncVisuals();
}

function registerMiss(title, sub) {
    state.combo = 0;
    updateHud();
    if (title) showCallout(title, sub || 'もう一度確認しよう！', true);
}

function setMascotMsg(msg) {
    const el = document.getElementById('lab-mascot-msg');
    if (el) el.textContent = msg;
}

function getCurrentDec() {
    return state.bits.reduce((sum, b, idx) => sum + b * WEIGHTS[idx], 0);
}

function setDecToBits(val) {
    const v = Math.max(0, Math.min(255, val));
    for (let i = 0; i < 8; i++) {
        state.bits[i] = (v >> (7 - i)) & 1;
    }
}

function updateHud() {
    const scEl = document.getElementById('hud-score');
    if (scEl) scEl.textContent = state.score.toLocaleString();
    const doneCnt = Object.values(state.cleared).filter(Boolean).length;
    const prEl = document.getElementById('hud-progress');
    if (prEl) prEl.textContent = `${doneCnt} / 4`;

    for (let i = 1; i <= 4; i++) {
        const tab = document.getElementById(`tab-stage-${i}`);
        const mk = document.getElementById(`mark-s${i}`);
        if (tab) {
            tab.classList.toggle('active', state.stage === i);
            tab.classList.toggle('cleared', state.cleared[i]);
        }
        if (mk) mk.textContent = state.cleared[i] ? '済' : '未';
    }
    const nxt = document.getElementById('btn-next-stage');
    if (nxt) {
        if (state.stage < 4) nxt.textContent = `STAGE ${state.stage + 1} へ進む ▶`;
        else nxt.textContent = doneCnt >= 4 ? '🏆 閉店＆認定免許証を受け取る！' : '🏆 クリア画面を見る';
    }
    const prev = document.getElementById('btn-prev-stage');
    if (prev) prev.disabled = state.stage <= 1;
}

function switchScreen(name) {
    ['title', 'cafe', 'clear'].forEach(id => {
        const el = document.getElementById(`screen-${id}`);
        if (el) el.classList.toggle('active', id === name);
    });
    sound.setScene(name === 'cafe' ? 'main' : 'title');
    if (name === 'cafe') {
        renderCurrentStage();
    } else if (name === 'clear' && window.cafeSuite) {
        sound.playFanfare();
        window.cafeSuite.mountClearExtras({
            licenseSlotId: 'clear-license-slot',
            karteSlotId: 'clear-karte-slot',
            stampChipId: 'stamp-synced-chip',
            passcodeSlotId: 'clear-passcode-slot',
            maxCombo: state.maxCombo
        });
    }
}

// ==================== 3. 8bit スイッチ盤 ＆ 2の補数マシン描画 ====================
function render8BitBoard() {
    const hiWrap = document.getElementById('bits-hi');
    const loWrap = document.getElementById('bits-lo');
    if (!hiWrap || !loWrap) return;

    const makeBtn = (idx) => {
        const on = state.bits[idx] === 1;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `bit-cup ${on ? 'on' : ''}`;
        b.dataset.bitIdx = String(idx);
        const subWt = idx < 4 ? WEIGHTS[idx + 4] : WEIGHTS[idx];
        const wtLabel = state.stage === 2 ? `${subWt}` : `${WEIGHTS[idx]}`;
        b.innerHTML = `<span class="b-wt mono">${wtLabel}</span><span class="b-ico">${on ? '☕' : '🫙'}</span><span class="b-val mono">${on ? '1' : '0'}</span>`;
        b.onclick = () => {
            sound.playPour();
            state.bits[idx] = state.bits[idx] ? 0 : 1;
            render8BitBoard();
        };
        return b;
    };

    hiWrap.innerHTML = '';
    loWrap.innerHTML = '';
    for (let i = 0; i < 4; i++) hiWrap.appendChild(makeBtn(i));
    for (let i = 4; i < 8; i++) loWrap.appendChild(makeBtn(i));

    const dec = getCurrentDec();
    const hiNib = (dec >> 4) & 0xF;
    const loNib = dec & 0xF;
    const hiHex = hiNib.toString(16).toUpperCase();
    const loHex = loNib.toString(16).toUpperCase();
    const hexStr = hiHex + loHex;
    const binHi = state.bits.slice(0, 4).join('');
    const binLo = state.bits.slice(4, 8).join('');

    const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
    setTxt('hi-hex-val', `HEX: ${hiHex} (${hiNib})`);
    setTxt('lo-hex-val', `HEX: ${loHex} (${loNib})`);
    setTxt('read-bin', `${binHi} ${binLo}`);
    setTxt('read-dec', String(dec));
    setTxt('read-hex', `${hexStr} (16)`);
    setTxt('s1-cur-num', String(dec));
    setTxt('s2-cur-hex', hexStr);

    const activeWeights = WEIGHTS.filter((_, i) => state.bits[i] === 1);
    if (state.stage === 2) {
        setTxt('calc-formula-strip', `16進展開：${hiHex}(${hiNib}) × 16 + ${loHex}(${loNib}) × 1 ＝ ${dec}(10)`);
    } else if (activeWeights.length) {
        setTxt('calc-formula-strip', `合計式：${activeWeights.join(' + ')} ＝ ${dec}（16進：${hexStr}）`);
    } else {
        setTxt('calc-formula-strip', '合計式：0（カップをタップして ON＝1 にしよう！）');
    }
}

function updateOrderTicketUI() {
    const o1 = state.s1.orders[Math.min(state.s1.step, state.s1.orders.length - 1)];
    const s1Step = document.getElementById('s1-step-lbl');
    const s1Num = document.getElementById('s1-target-num');
    const s1Hint = document.getElementById('s1-hint-tag');
    if (s1Step) s1Step.textContent = `${Math.min(state.s1.step + 1, 3)} / 3`;
    if (s1Num) s1Num.textContent = state.cleared[1] ? '✅ 全3品完遂!' : String(o1.dec);
    if (s1Hint) s1Hint.textContent = state.cleared[1] ? 'クリア済み！' : `ヒント：${o1.hint}`;

    const o2 = state.s2.orders[Math.min(state.s2.step, state.s2.orders.length - 1)];
    const s2Step = document.getElementById('s2-step-lbl');
    const s2Hex = document.getElementById('s2-target-hex');
    const s2Hint = document.getElementById('s2-hint-tag');
    if (s2Step) s2Step.textContent = `${Math.min(state.s2.step + 1, 2)} / 2`;
    if (s2Hex) s2Hex.textContent = state.cleared[2] ? '✅ 全2品完遂!' : `${o2.hex} (16)`;
    if (s2Hint) s2Hint.textContent = state.cleared[2] ? 'クリア済み！' : o2.hint;
}

function renderTwosMachine() {
    const v = state.s4.srcVal;
    const orig = v.toString(2).padStart(4, '0');
    const inv = orig.split('').map(c => (c === '0' ? '1' : '0')).join('');
    const addVal = ((~v) + 1) & 0xF;
    const addBin = addVal.toString(2).padStart(4, '0');

    const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
    setTxt('tw-orig-bits', orig);
    setTxt('tw-orig-dec', `= +${v}`);

    const st = state.s4.step;
    setTxt('tw-inv-bits', st >= 1 ? inv : '----');
    setTxt('tw-inv-dec', st >= 1 ? '全ビット反転済' : '待機中');
    setTxt('tw-add-bits', st >= 2 ? addBin : '----');
    setTxt('tw-add-dec', st >= 2 ? `= -${v} 完成!` : '待機中');
    setTxt('tw-chk-bits', st >= 3 ? '(1)0000' : '----');
    setTxt('tw-chk-dec', st >= 3 ? `= 0 (桁上り無視)` : '待機中');

    const rInv = document.getElementById('tw-row-inv');
    const rAdd = document.getElementById('tw-row-add');
    const rChk = document.getElementById('tw-row-chk');
    if (rInv) rInv.className = `twos-row ${st >= 1 ? 'done' : ''}`;
    if (rAdd) rAdd.className = `twos-row ${st >= 2 ? 'done' : ''}`;
    if (rChk) rChk.className = `twos-row ${st >= 3 ? 'active' : ''}`;

    const bAdd = document.getElementById('btn-tw-add');
    const bChk = document.getElementById('btn-tw-chk');
    if (bAdd) bAdd.disabled = st < 1;
    if (bChk) bChk.disabled = st < 2;
}

function renderCurrentStage() {
    for (let i = 1; i <= 4; i++) {
        const p = document.getElementById(`panel-stage-${i}`);
        if (p) p.classList.toggle('active', state.stage === i);
    }
    const b8 = document.getElementById('board-8bit');
    const b2 = document.getElementById('board-twos');
    const sb = document.getElementById('shift-bar');
    if (b8) b8.classList.toggle('hidden', state.stage === 4);
    if (b2) b2.classList.toggle('hidden', state.stage !== 4);
    if (sb) sb.classList.toggle('hidden', state.stage !== 3);

    const mb = document.getElementById('mach-badge');
    if (mb) {
        const names = {
            1: 'STAGE 1 // 8-BIT 2進↔10進スイッチ',
            2: 'STAGE 2 // 4bit×2 16進(0-F)マジック',
            3: 'STAGE 3 // ビットシフト(×2 / ÷2)ラボ'
        };
        mb.textContent = names[state.stage] || '';
    }
    if (state.stage === 3 && getCurrentDec() === 0) {
        setDecToBits(5);
    }
    render8BitBoard();
    updateOrderTicketUI();
    renderTwosMachine();
    updateHud();
}

// ==================== 4. 各ステージのイベント＆確認クイズ ====================
function mountInlineQuiz(qElId, optsElId, qText, opts, ansIdx, onOk, onNg) {
    const qEl = document.getElementById(qElId);
    const wrap = document.getElementById(optsElId);
    if (!qEl || !wrap) return;
    qEl.textContent = qText;
    wrap.innerHTML = '';
    opts.forEach((txt, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chk-opt-btn';
        b.textContent = `${idx + 1}. ${txt}`;
        b.onclick = () => {
            if (idx === ansIdx) {
                b.classList.add('ok');
                wrap.querySelectorAll('button').forEach(x => { x.disabled = true; });
                onOk();
            } else {
                b.classList.add('ng');
                onNg(txt);
            }
        };
        wrap.appendChild(b);
    });
}

// リセットボタン
const clearBitsBtn = document.getElementById('btn-clear-bits');
if (clearBitsBtn) {
    clearBitsBtn.addEventListener('click', () => {
        sound.playClick();
        setDecToBits(0);
        render8BitBoard();
    });
}

// STAGE 1 サーブ
const s1ServeBtn = document.getElementById('btn-s1-serve');
if (s1ServeBtn) {
    s1ServeBtn.addEventListener('click', () => {
        if (state.cleared[1]) {
            sound.playPour();
            showCallout('FREE BREW!!', 'すでにMISSION 1 完遂済み！自由に2進数を作れるブロ！');
            return;
        }
        const cur = getCurrentDec();
        const target = state.s1.orders[state.s1.step];
        if (cur === target.dec) {
            sound.playSuccess();
            triggerFlash();
            state.s1.step++;
            if (state.s1.step >= state.s1.orders.length) {
                state.cleared[1] = true;
                addScore(400, 'MISSION 1 CLEAR!!', '2進↔10進 3連オーダー完全達成 +400');
                setMascotMsg('完璧ブロ！128・64・32・16・8・4・2・1 の重み足し算、完全に体に入ったブロ！');
            } else {
                addScore(150, `ORDER ${state.s1.step}/3 OK!!`, `${target.dec} 調合成功 +150`);
                setDecToBits(0);
                setMascotMsg(`ナイス抽出ブロ！次は10進数「${state.s1.orders[state.s1.step].dec}」を作るブロ！`);
            }
            render8BitBoard();
            updateOrderTicketUI();
            updateHud();
        } else {
            sound.playHarisen();
            registerMiss('数値が違うブロ！', `現在 ${cur} ≠ お題 ${target.dec}（${target.hint}）`);
        }
    });
}

// STAGE 2 16進サーブ
const s2ServeBtn = document.getElementById('btn-s2-serve');
if (s2ServeBtn) {
    s2ServeBtn.addEventListener('click', () => {
        if (state.cleared[2]) {
            sound.playPour();
            showCallout('FREE HEX!!', 'すでにMISSION 2 完遂済み！4bit区切りを自由に遊べるブロ！');
            return;
        }
        const cur = getCurrentDec();
        const target = state.s2.orders[state.s2.step];
        if (cur === target.dec) {
            sound.playSuccess();
            triggerFlash();
            state.s2.step++;
            if (state.s2.step >= state.s2.orders.length) {
                state.cleared[2] = true;
                addScore(400, 'MISSION 2 CLEAR!!', '4bit区切り16進(0-F)完全マスター +400');
                setMascotMsg('お見事ブロ！2進4桁＝16進1桁（A=10〜F=15）、もう一瞬で変換できるブロ！');
            } else {
                addScore(180, `HEX ${state.s2.step}/2 OK!!`, `${target.hex}(16) 調合成功 +180`);
                setDecToBits(0);
                setMascotMsg(`次は16進数「${state.s2.orders[state.s2.step].hex}」を上位4bit・下位4bitで作るブロ！`);
            }
            render8BitBoard();
            updateOrderTicketUI();
            updateHud();
        } else {
            sound.playHarisen();
            registerMiss('16進が違うブロ！', target.hint);
        }
    });
}

// STAGE 3 シフト操作＆2026追試 問1aクイズ
const slBtn = document.getElementById('btn-shift-left');
const srBtn = document.getElementById('btn-shift-right');
const srstBtn = document.getElementById('btn-shift-reset');

if (slBtn) {
    slBtn.addEventListener('click', () => {
        sound.playPour();
        const before = getCurrentDec();
        const after = (before << 1) & 0xFF;
        setDecToBits(after);
        render8BitBoard();
        state.s3.leftShifts++;
        const cntEl = document.getElementById('s3-shift-cnt');
        const logEl = document.getElementById('s3-shift-log');
        if (cntEl) cntEl.textContent = `左シフト実行：${Math.min(state.s3.leftShifts, 2)} / 2回`;
        if (logEl) logEl.textContent = `◀ 左シフト！ ${before} ➔ ${after}（ちょうど2倍！右端に0が入った！）`;
        if (state.s3.leftShifts >= 2 && !state.s3.quizMounted) {
            state.s3.quizMounted = true;
            setMascotMsg('左へ1回で2倍・2回で4倍を目撃したブロ！そのまま2026共通テスト追試 問1aを解くブロ！');
            mountInlineQuiz(
                's3-quiz-q', 's3-quiz-opts',
                '🎯 2026共通テスト追試 問1a型：24時間制の時(24通り)と分(60通り)を別々に表す最小ビット数の和 h + m は？',
                ['9ビット', '10ビット', '11ビット', '12ビット'],
                2,
                () => {
                    state.cleared[3] = true;
                    sound.playSuccess();
                    triggerFlash();
                    addScore(400, 'MISSION 3 CLEAR!!', '時(5bit) + 分(6bit) = 11bit 完全撃破 +400');
                    setMascotMsg('大正解ブロ！24通り≦2^5(32)で5bit、60通り≦2^6(64)で6bit、合計11bitだブロ！');
                },
                () => {
                    sound.playHarisen();
                    registerMiss('2の累乗を確認ブロ！', '24通りは5bit(32まで)、60通りは6bit(64まで)！足すと？');
                }
            );
        }
    });
}
if (srBtn) {
    srBtn.addEventListener('click', () => {
        sound.playClick();
        const before = getCurrentDec();
        const after = before >> 1;
        setDecToBits(after);
        render8BitBoard();
        const logEl = document.getElementById('s3-shift-log');
        if (logEl) logEl.textContent = `▶ 右シフト！ ${before} ➔ ${after}（1/2倍・小数点以下切捨て！）`;
    });
}
if (srstBtn) {
    srstBtn.addEventListener('click', () => {
        sound.playClick();
        setDecToBits(5);
        render8BitBoard();
    });
}

// STAGE 4 2の補数マシン
document.querySelectorAll('.twos-src-btns .mini-reset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        sound.playClick();
        state.s4.srcVal = Number(btn.dataset.src);
        state.s4.step = 0;
        document.querySelectorAll('.twos-src-btns .mini-reset-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderTwosMachine();
    });
});

const twInvBtn = document.getElementById('btn-tw-inv');
const twAddBtn = document.getElementById('btn-tw-add');
const twChkBtn = document.getElementById('btn-tw-chk');

if (twInvBtn) {
    twInvBtn.addEventListener('click', () => {
        sound.playClick();
        state.s4.step = Math.max(state.s4.step, 1);
        renderTwosMachine();
        setMascotMsg('0と1が全部ひっくり返ったブロ（これが1の補数）！絶対に忘れちゃいけない「② +1」を押すブロ！');
    });
}
if (twAddBtn) {
    twAddBtn.addEventListener('click', () => {
        sound.playPour();
        state.s4.step = Math.max(state.s4.step, 2);
        renderTwosMachine();
        setMascotMsg(`2の補数（-${state.s4.srcVal}）が完成したブロ！③検算ボタンで本当に元の数と足して0になるか確かめるブロ！`);
    });
}
if (twChkBtn) {
    twChkBtn.addEventListener('click', () => {
        sound.playSuccess();
        state.s4.step = 3;
        renderTwosMachine();
        setMascotMsg('おおっ！(1)0000 になって桁上がりを捨てるとピッタリ0だブロ！これで引き算を足し算でできるブロ！');
        if (!state.s4.quizMounted) {
            state.s4.quizMounted = true;
            mountInlineQuiz(
                's4-quiz-q', 's4-quiz-opts',
                '🎯 最終ミッション（2025第1回模試型）：4bitの2の補数表現で表せる整数の最小値と最大値の範囲は？',
                ['-7 〜 +7', '-8 〜 +7', '-8 〜 +8', '-15 〜 +15'],
                1,
                () => {
                    state.cleared[4] = true;
                    sound.playFanfare();
                    triggerFlash();
                    addScore(500, 'ALL 4 ORDERS CLEAR!!', '4bit 2の補数範囲 -8〜+7 完全制覇 +500');
                    setMascotMsg('全4ステージ完全制覇だブロ！！右下のボタンから認定免許証を受け取ってコタツへ帰るブロ！');
                },
                () => {
                    sound.playHarisen();
                    registerMiss('最小値に注意ブロ！', '最大値は 0111(+7)、最小値は 1000(-8) だブロ！');
                }
            );
        }
    });
}

// ステージ切替
document.querySelectorAll('.stage-tab').forEach(t => {
    t.addEventListener('click', () => {
        sound.playClick();
        state.stage = Number(t.dataset.stage);
        renderCurrentStage();
    });
});
const prevStageBtn = document.getElementById('btn-prev-stage');
if (prevStageBtn) {
    prevStageBtn.addEventListener('click', () => {
        if (state.stage > 1) { sound.playClick(); state.stage--; renderCurrentStage(); }
    });
}
const nextStageBtn = document.getElementById('btn-next-stage');
if (nextStageBtn) {
    nextStageBtn.addEventListener('click', () => {
        sound.playClick();
        if (state.stage < 4) { state.stage++; renderCurrentStage(); }
        else switchScreen('clear');
    });
}

// ==================== 5. 虎の巻モーダル ====================
function openGuideModal() {
    sound.playClick();
    let bd = document.getElementById('cafe-guide-modal');
    if (!bd) {
        bd = document.createElement('div');
        bd.id = 'cafe-guide-modal';
        bd.className = 'lego-modal-backdrop';
        bd.innerHTML = `
            <div class="lego-modal-window lego-modal-wide" role="dialog" aria-modal="true">
                <div class="lego-modal-header">
                    <h3>📖 2進数・16進数・基数変換＆2の補数 必勝虎の巻</h3>
                    <button type="button" class="lego-modal-close" data-close="1">✖</button>
                </div>
                <div class="lego-modal-body" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:12px;">
                    <div class="ls-rescue-card">
                        <strong>① 重み足し算＆最小ビット数</strong>
                        ・右から <b>1, 2, 4, 8, 16, 32, 64, 128</b>。<br>
                        ・nビットで表せる通り数 ＝ <b>2<sup>n</sup> 通り</b>（1バイト8bit＝256通り）。<br>
                        ・24通り→5bit(32)、60通り→6bit(64)！
                    </div>
                    <div class="ls-rescue-card">
                        <strong>② 4bit区切り16進マジック</strong>
                        ・2進数は右から<b>4桁ずつ区切る</b>と16進1桁にピッタリ対応！<br>
                        ・<b>A=10, B=11, C=12, D=13, E=14, F=15</b>。<br>
                        ・例：5E(16) → 0101 1110(2) ＝ 5×16+14 ＝ 94(10)。
                    </div>
                    <div class="ls-rescue-card">
                        <strong>③ ビットシフト（掛け算・割り算）</strong>
                        ・左へ k ビットシフト（右端に0）＝ <b>2<sup>k</sup> 倍</b>（1回で2倍・2回で4倍）。<br>
                        ・右へ k ビットシフト ＝ <b>1 / 2<sup>k</sup> 倍</b>（整数切捨）。
                    </div>
                    <div class="ls-rescue-card">
                        <strong>④ 2の補数（マイナス表現）</strong>
                        ・作り方：<b>全ビット反転（1の補数）＋ 1</b>！<br>
                        ・nビットの範囲：<b>-2<sup>n-1</sup> 〜 +2<sup>n-1</sup> - 1</b>（4bitは -8〜+7、8bitは -128〜+127）。
                    </div>
                </div>
                <div class="lego-modal-footer">
                    <button type="button" class="lego-tab-btn" data-close="1">閉じる</button>
                </div>
            </div>`;
        document.body.appendChild(bd);
        bd.addEventListener('click', (e) => {
            if (e.target === bd || e.target.dataset.close === '1') {
                sound.playClick();
                bd.classList.remove('active');
            }
        });
    }
    bd.classList.add('active');
}

// ==================== 6. LegoSuite 全マシマシ完全体統合 ====================
const cafeSuite = LegoSuite.create({
    appId: 'ch3-binary-cafe',
    appTitle: '2進数・16進数と脱力バイナリカフェ',
    unitTitle: '2進数・16進数・基数変換＆2の補数',
    shortUnit: '基数変換',
    chapter: 3,
    charName: '虚無ブロッコリー＆タコさんウインナー',
    mascotSrc: './binary_broccoli_avatar.jpg',
    mascotQuote: '4bit＝16進1桁、2の補数は「反転して＋1」、左シフトは2倍！これだけで本番満点ブロ！',
    passcode: '4ビット区切りで16進にして2の補数は反転プラス1だブロ',
    sound,
    showBitHelper: true,
    getScore: () => state.score,
    addScore,
    onMiss: registerMiss,
    jobLadder: [
        { minScore: 0, title: '時給1,100円 深夜見習い' },
        { minScore: 900, title: '16進バリスタリーダー' },
        { minScore: 2200, title: '2の補数シニア店長' },
        { minScore: 4000, title: '名誉コタツ喫茶オーナー' }
    ],
    epithets: [
        '4bit区切りで16進を秒殺するバリスタ',
        '反転プラス1を忘れない補数の魔術師',
        '128・64・32を暗算する深夜のカフェ王',
        '左シフトで売上を2倍にする虚無店主'
    ],
    onSyncVisuals: (accEmoji, jobTitle) => {
        document.querySelectorAll('.js-char-acc').forEach(el => { el.textContent = accEmoji; });
        document.querySelectorAll('.js-char-job').forEach(el => { el.textContent = jobTitle; });
        const hj = document.getElementById('hud-job');
        if (hj) hj.textContent = jobTitle;
    },
    cramFormulas: [
        { head: '① 2進重み＆nビットの通り数', body: '重み：128・64・32・16・8・4・2・1 ／ nビット＝2^n通り（8bit＝1バイト＝256通り）' },
        { head: '② 4bit区切り16進数（0〜9, A〜F）', body: '2進4桁＝16進1桁！ A=10, B=11, C=12, D=13, E=14, F=15。上位桁×16＋下位桁で10進化！' },
        { head: '③ ビットシフト ＆ 最小ビット数', body: '左k桁シフト＝2^k倍（左2回＝4倍）。時刻：時24通り(5bit)＋分60通り(6bit)＝11bit！' },
        { head: '④ 2の補数（負数）＆ 表現範囲', body: '2の補数＝全ビット反転＋1！ 4bitは -8〜+7、8bitは -128〜+127（範囲超え＝オーバーフロー）' }
    ],

    // 誤答パターン別『つまずき病名カルテ』
    diagnoseMistake: (q, chosenTxt) => {
        if (q.diagId === 'twos_plus1' && chosenTxt === '1010') {
            return { id: 'plus1_miss', name: '2の補数「＋1忘れ」病（全国1位！）', tip: '全ビット反転だけだと「1の補数」！最後に必ず「＋1」を足して 1011(-5) にしよう！' };
        }
        if (q.diagId === 'hex_conv') {
            return { id: 'hex_abc', name: '16進アルファベット(A=10)ズレ病', tip: 'A=10, B=11, C=12, D=13, E=14, F=15！2進4桁ずつ区切って変換すれば絶対にミスらない！' };
        }
        if (q.diagId === 'min_bit') {
            return { id: 'bit_pow', name: '2の累乗カウント不足病', tip: '2^4=16, 2^5=32, 2^6=64！24通りは16を超えるので5bit、60通りは32を超えるので6bit！' };
        }
        if (q.diagId === 'shift') {
            return { id: 'shift_dec', name: '10進シフト(×10)勘違い病', tip: '2進数なので左1桁シフトで2倍、2桁で4倍（2^k倍）！10倍になるのは10進数だけ！' };
        }
        if (q.diagId === 'range') {
            return { id: 'sym_range', name: '最小値「-7」対称思い込み病', tip: '0が「0000」1個だけなので、負の方が1つ多く表せる！4bit=-8〜+7、8bit=-128〜+127！' };
        }
        return { id: 'radix_core', name: '基数変換うっかり病', tip: '「128|64|32|16|8|4|2|1」と4bit区切りをメモ帳に書いて指差し確認しよう！' };
    },

    // 厳選2類題（見開き2カラム共通テスト実戦演習）
    problemSets: [
        {
            shortName: '類題1（基本）：2進・10進・16進の基数変換＆最小ビット数編',
            badge: '7空欄 · 教科書＆2026追試問1a型',
            rescueSteps: [
                { head: 'STEP 1：2進↔10進の重み', body: '右から <code>1, 2, 4, 8, 16, 32</code>。<code>101101</code> = 32+8+4+1 = <b>45</b>！' },
                { head: 'STEP 2：16進↔2進（4bit区切り）', body: '60＝3×16+12(C)＝<b>3C</b>。5E＝<code>0101</code>(5) + <code>1110</code>(E=14)！' },
                { head: 'STEP 3：シフト＆2026追試', body: '左2シフト＝2<sup>2</sup>＝<b>4倍</b>。24通り＝5bit、60通り＝6bit → 和は<b>11bit</b>！' }
            ],
            passageHtml: `
                <p><strong>図1</strong>の重みカードより、2進数 <code>101101(2)</code> を10進数で表すと <span class="ls-blank-chip" id="ls-chip-0">ア</span> になる。また、<strong>表1</strong>の16進対応表を使うと、10進数 <code>60(10)</code> の16進数は <span class="ls-blank-chip" id="ls-chip-1">イ</span> であり、16進数 <code>5E(16)</code> の8ビット2進数は <span class="ls-blank-chip" id="ls-chip-2">ウ</span> である。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">☕ 図1：重みカード ＆ 表1：2進4bit ⇔ 16進1桁 対応表</div>
                    <div class="ls-img-figure">
                        <img src="./binary_cafe_hero.jpg" alt="脱力バイナリカフェ" class="ls-img-thumb">
                        <div>
                            <div class="ls-fig-cap" style="margin-bottom:4px;">2進数 101101(2) の重みカード ＝ ［ア］</div>
                            <div class="ls-bit-strip">
                                <div class="ls-bit-cell on"><small>32</small><strong>1</strong></div>
                                <div class="ls-bit-cell"><small>16</small><strong>0</strong></div>
                                <div class="ls-bit-cell on"><small>8</small><strong>1</strong></div>
                                <div class="ls-bit-cell on"><small>4</small><strong>1</strong></div>
                                <div class="ls-bit-cell"><small>2</small><strong>0</strong></div>
                                <div class="ls-bit-cell on"><small>1</small><strong>1</strong></div>
                            </div>
                        </div>
                    </div>
                    <table class="ls-table" style="margin-top:6px;">
                        <thead><tr><th>16進</th><th>5</th><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th><th>F</th></tr></thead>
                        <tbody>
                            <tr><td><b>10進</b></td><td>5</td><td>10</td><td>11</td><td>12</td><td>13</td><td>14</td><td>15</td></tr>
                            <tr><td><b>2進4bit</b></td><td>0101</td><td>1010</td><td>1011</td><td>1100</td><td>1101</td><td>1110</td><td>1111</td></tr>
                        </tbody>
                    </table>
                    <div class="ls-mini-note" style="margin-top:4px;">💡 <code>60(10) = 3×16 + 12</code> ➔ <b>［イ］</b> ／ <code>5E(16) = [5:上位4bit] + [E:下位4bit]</code> ➔ <b>［ウ］</b></div>
                </div>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">⏩ 図2：左2ビットシフト図 ＆ 表2：時刻（2026追試型）最小ビット数</div>
                    <div class="ls-fig-grid2">
                        <div class="ls-fig-sub">
                            <div class="ls-fig-cap">左2ビットシフト（右端に0挿入）</div>
                            <div class="ls-svg-dark">
                                <svg viewBox="0 0 210 88" role="img" aria-label="左2ビットシフト図">
                                    <text x="105" y="22" fill="#94A3B8" font-family="JetBrains Mono" font-size="11.5" font-weight="800" text-anchor="middle">元: 0 0 1 1 0 1 (13)</text>
                                    <text x="105" y="44" fill="#FACC15" font-size="11" font-weight="900" text-anchor="middle">◀◀ 左へ2桁シフト（×［エ］）</text>
                                    <text x="105" y="68" fill="#6EE7B7" font-family="JetBrains Mono" font-size="12" font-weight="900" text-anchor="middle">後: 1 1 0 1 0 0 (52)</text>
                                </svg>
                            </div>
                        </div>
                        <div class="ls-fig-sub">
                            <div class="ls-fig-cap">表2：2の累乗と最小ビット数</div>
                            <table class="ls-table">
                                <thead><tr><th>対象</th><th>通り数</th><th>最小bit</th></tr></thead>
                                <tbody>
                                    <tr><td>時 (0〜23)</td><td>24通り (≦2<sup>5</sup>=32)</td><td>h = 5</td></tr>
                                    <tr><td>分 (0〜59)</td><td>60通り (≦2<sup>6</sup>=64)</td><td>m = 6</td></tr>
                                    <tr><td><b>合計 h+m</b></td><td>別々表現</td><td class="hl-blank">［カ］</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <p><strong>図2</strong>より、左へ2ビットシフトすると元の数の <span class="ls-blank-chip" id="ls-chip-3">エ</span> になる。1バイト（8ビット）では計 <span class="ls-blank-chip" id="ls-chip-4">オ</span> の状態を表現でき、<strong>表2</strong>の24時間制時刻の合計最小ビット数 <code>h + m</code> は <span class="ls-blank-chip" id="ls-chip-5">カ</span> である。なお、人間が長い2進数を16進数で表記する最大の理由は <span class="ls-blank-chip" id="ls-chip-6">キ</span> である。</p>`,
            blanks: [
                {
                    label: 'ア', title: '2進数 101101(2) を10進数に変換した値', diagId: 'radix',
                    opts: ['43', '45', '47', '53'], ans: 1,
                    hint: '左から重み 32・16・8・4・2・1 を乗せて「1」の位だけ足し算しよう！',
                    exp: '32 + 0 + 8 + 4 + 0 + 1 = <strong>45</strong> です！'
                },
                {
                    label: 'イ', title: '10進数 60(10) を16進数に変換した値（教科書p.7例題）', diagId: 'hex_conv',
                    opts: ['3A', '3C', '3E', '4C'], ans: 1,
                    hint: '60 を 16 で割ると「商 3・余り 12」。16進数で 12 は A・B・C のどれ？',
                    exp: '60 = 3 × 16 + 12。12 は <strong>C</strong> なので、16進数は <strong>3C</strong> です！'
                },
                {
                    label: 'ウ', title: '16進数 5E(16) を8ビットの2進数で表したもの', diagId: 'hex_conv',
                    opts: ['01011100', '01011110', '01101110', '10101110'], ans: 1,
                    hint: '上位4bitが 5 (= 4+1 = 0101)、下位4bitが E=14 (= 8+4+2 = 1110)！',
                    exp: '5 = <code>0101</code>、E(14) = <code>1110</code> を並べて <strong>01011110</strong>！'
                },
                {
                    label: 'エ', title: '2進数を左へ2ビットシフト（右端に0挿入）すると元の何倍か', diagId: 'shift',
                    opts: ['2倍', '4倍', '8倍', '16倍'], ans: 1,
                    hint: '左1ビットシフトで2倍！それを2回行うので 2 × 2 ＝ 何倍？',
                    exp: '左へ k ビットシフトすると 2<sup>k</sup> 倍！2ビットシフトなので 2<sup>2</sup> = <strong>4倍</strong>（13 → 52）！'
                },
                {
                    label: 'オ', title: '1バイト（8ビット）で表現できる状態の総数', diagId: 'min_bit',
                    opts: ['64通り', '128通り', '256通り', '512通り'], ans: 2,
                    hint: '1bit=2通り → 8bit は 2 の 8 乗通り！（0〜255の個数）',
                    exp: '2<sup>8</sup> = <strong>256通り</strong>（0〜255）です！RGB各色や1バイト文字の基本数！'
                },
                {
                    label: 'カ', title: '24時間制の時(24通り)と分(60通り)の最小ビット数の和（2026追試 問1a）', diagId: 'min_bit',
                    opts: ['9ビット', '10ビット', '11ビット', '12ビット'], ans: 2,
                    hint: '24通りは 2^5=32 なので h=5bit、60通りは 2^6=64 なので m=6bit！',
                    exp: 'h = 5 bit（2<sup>4</sup>=16 ＜ 24 ≦ 32）、m = 6 bit（2<sup>5</sup>=32 ＜ 60 ≦ 64）。合計 5 + 6 = <strong>11ビット</strong>！'
                },
                {
                    label: 'キ', title: '人間が長い2進数を16進数で表記する最大の理由', diagId: 'hex_conv',
                    opts: [
                        '2進4桁が16進1桁にちょうど対応し短いから',
                        '2進8桁が16進1桁にちょうど対応し短いから',
                        '10進2桁が16進1桁にちょうど対応し短いから',
                        'コンピュータ内部の回路が16進で動くためだ'
                    ],
                    ans: 0,
                    hint: '2^4 = 16！だから2進数を右から何桁ごとに区切ると16進1桁になる？',
                    exp: '2<sup>4</sup> = 16 より、<strong>2進4桁が16進1桁にピッタリ対応</strong>して変換しやすく短く書けるためです！'
                }
            ]
        },
        {
            shortName: '類題2（応用）：2の補数・表現範囲＆偶数パリティ編',
            badge: '6空欄 · 2025第1回模試＆進研模試型',
            rescueSteps: [
                { head: 'STEP 1：2の補数の手順', body: '①全ビット反転（0⇄1）→ ②<b>＋1</b>！ <code>0101(+5)</code> → 反転<code>1010</code> → +1 → <b>1011(-5)</b>！' },
                { head: 'STEP 2：負数読み戻し＆範囲', body: '先頭1の負数を10進に戻すときも「反転＋1」で絶対値を出す！範囲は <code>-2^(n-1) 〜 +2^(n-1)-1</code>。' },
                { head: 'STEP 3：偶数パリティ', body: 'ビット列全体の「1の個数」が<b>偶数</b>になるように 0 か 1 を1ビット足す！' }
            ],
            passageHtml: `
                <p>コンピュータで負の整数を扱う際は<strong>表1</strong>の「2の補数」が使われる。4ビット表現において、<code>0101(2)</code>（+5）の2の補数は <span class="ls-blank-chip" id="ls-chip-0">ア</span> である。4ビット2の補数表現の最小値 <code>1000(2)</code> は10進数の <span class="ls-blank-chip" id="ls-chip-1">イ</span> であり、<code>1100(2)</code> が表す10進数は <span class="ls-blank-chip" id="ls-chip-2">ウ</span> である。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">🔄 表1：4ビット2の補数 3ステップ手順 ＆ 図1：4bit循環範囲図（-8〜+7）</div>
                    <div class="ls-fig-grid2">
                        <table class="ls-table">
                            <thead><tr><th>ステップ</th><th>+5 の負数化</th><th>1100 の読み戻し</th></tr></thead>
                            <tbody>
                                <tr><td>元の4bit</td><td>0101 (+5)</td><td>1100 (先頭1=負)</td></tr>
                                <tr><td>① 全ビット反転</td><td>1010</td><td>0011</td></tr>
                                <tr><td>② ＋1する</td><td class="hl-blank">［ア］ (-5)</td><td class="hl-blank">0100 (=4) ➔ ［ウ］</td></tr>
                            </tbody>
                        </table>
                        <div class="ls-fig-sub">
                            <div class="ls-fig-cap">図1：4bit 2の補数 表現範囲と桁あふれ</div>
                            <div class="ls-svg-dark">
                                <svg viewBox="0 0 216 106" role="img" aria-label="4ビット2の補数範囲図">
                                    <rect x="8" y="6" width="200" height="26" rx="5" fill="rgba(251,113,133,0.22)" stroke="#FB7185"/>
                                    <text x="108" y="23" fill="#FECDD3" font-family="JetBrains Mono" font-size="10.2" font-weight="900" text-anchor="middle">負：1000(［イ］) 〜 1111(-1)</text>
                                    <rect x="8" y="38" width="200" height="26" rx="5" fill="rgba(52,211,153,0.22)" stroke="#34D399"/>
                                    <text x="108" y="55" fill="#A7F3D0" font-family="JetBrains Mono" font-size="10.2" font-weight="900" text-anchor="middle">0〜正：0000(0) 〜 0111(+7)</text>
                                    <rect x="8" y="72" width="200" height="26" rx="5" fill="rgba(250,204,21,0.14)" stroke="#FACC15" stroke-dasharray="3 2"/>
                                    <text x="108" y="89" fill="#FEF08A" font-family="JetBrains Mono" font-size="9.5" font-weight="900" text-anchor="middle">3+6 = 1001(-7) ➔ ［エ］発生!</text>
                                </svg>
                            </div>
                        </div>
                    </div>
                </div>

                <p><strong>図1</strong>のように <code>3 + 6 = -7</code> となる現象を <span class="ls-blank-chip" id="ls-chip-3">エ</span> という。ビット幅を8ビットに広げた場合、2の補数表現で表せる整数の範囲は <span class="ls-blank-chip" id="ls-chip-4">オ</span> になる。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">📡 図2：偶数パリティ検査パケット（全体の「1」の個数を偶数にする）</div>
                    <div class="ls-bit-strip">
                        <div class="ls-bit-cell on"><small>d1</small><strong>1</strong></div>
                        <div class="ls-bit-cell"><small>d2</small><strong>0</strong></div>
                        <div class="ls-bit-cell on"><small>d3</small><strong>1</strong></div>
                        <div class="ls-bit-cell on"><small>d4</small><strong>1</strong></div>
                        <div class="ls-bit-cell"><small>d5</small><strong>0</strong></div>
                        <div class="ls-bit-cell on"><small>d6</small><strong>1</strong></div>
                        <div class="ls-bit-cell"><small>d7</small><strong>0</strong></div>
                        <div class="ls-bit-cell hi"><small>パリティ</small><strong>［カ］</strong></div>
                    </div>
                    <div class="ls-mini-note" style="margin-top:4px;">7ビットデータ内の「1」の個数を数えて、8ビット全体で偶数になるよう 0 か 1 を付加！</div>
                </div>

                <p><strong>図2</strong>の「偶数パリティ」方式で、7ビットデータ <code>1011010</code> に付加するパリティビットは <span class="ls-blank-chip" id="ls-chip-5">カ</span> である。</p>`,
            blanks: [
                {
                    label: 'ア', title: '4ビット 0101 (+5) の2の補数（2025第1回模試 空欄オ型）', diagId: 'twos_plus1',
                    opts: ['1010', '1011', '1101', '1110'], ans: 1,
                    hint: '0101 を全ビット反転すると 1010。そこに必ず +1 を足そう！',
                    exp: '0101 → 反転 1010 → +1 ＝ <strong>1011</strong>（検算：0101 + 1011 = (1)0000）！'
                },
                {
                    label: 'イ', title: '4ビット2の補数表現の最小値 1000(2) の10進数（2025第1回模試 空欄カ型）', diagId: 'range',
                    opts: ['-16', '-9', '-8', '-7'], ans: 2,
                    hint: '1000 を反転すると 0111(+7)、+1 すると 1000(8)！だから -8！',
                    exp: '4ビット2の補数の最小値は 1000(2) ＝ <strong>-8</strong>（-2<sup>3</sup>）です！'
                },
                {
                    label: 'ウ', title: '4ビット2の補数表現で 1100(2) が表す10進数', diagId: 'twos_plus1',
                    opts: ['-12', '-6', '-4', '-3'], ans: 2,
                    hint: '先頭が1なので負数！1100 を反転(0011)＋1 ＝ 0100 (=4) なのでマイナスをつけて？',
                    exp: '1100 → 反転 0011 → +1 = 0100 (4)。よって 1100(2) ＝ <strong>-4</strong>！'
                },
                {
                    label: 'エ', title: '4ビット2の補数で 3 + 6 = -7 となる現象（2025第1回模試型）', diagId: 'range',
                    opts: ['オーバーフロー', 'アンダーフロー', '情報落ち誤差', '丸め処理誤差'], ans: 0,
                    hint: '表せる最大値(+7)を超えて桁があふれてしまった現象！',
                    exp: '最大値を超えて正しい計算結果が得られなくなる現象を<strong>オーバーフロー（桁あふれ）</strong>といいます。'
                },
                {
                    label: 'オ', title: '8ビットの2の補数表現で表せる整数の範囲', diagId: 'range',
                    opts: ['-127 〜 +127', '-128 〜 +127', '-128 〜 +128', '-255 〜 +255'], ans: 1,
                    hint: '8bitは全部で256通り（負が128個、0が1個、正が127個）！',
                    exp: '-2<sup>7</sup> 〜 2<sup>7</sup> - 1 ＝ <strong>-128 〜 +127</strong> です！'
                },
                {
                    label: 'カ', title: '偶数パリティで 1011010 に付加するパリティビット（2025進研模試型）', diagId: 'radix',
                    opts: ['0', '1', '2', '4'], ans: 0,
                    hint: '1011010 の中にある「1」の個数を数えよう（4個＝すでに偶数！）。偶数に保つには？',
                    exp: '<code>1011010</code> には 1 が 4個（偶数）あるため、偶数パリティを保つには <strong>0</strong> を付加します！'
                }
            ]
        }
    ],

    // ① 脱力キャラの『盛大な勘違い答案』赤ペン添削（全3問）
    redPenCases: [
        {
            id: 'rp-hex10',
            tab: '答案1：16進数のAと10',
            intro: '虚無ブロッコリーが16進数のアルファベットと桁上がりを大混同した！間違いをタップして論破せよ！',
            student: '🥦 答案提出者：虚無ブロッコリー（寝不足）',
            segments: [
                { text: '16進数では0〜9の10個に加えてA〜Fの英字を使うため、', isWrong: false },
                { text: '16進数の「10」は10進数の10と同じで、「A」は11を表す！', isWrong: true },
                { text: 'また、2進数4桁で16進数1桁を表すことができる。', isWrong: false }
            ],
            tsukkomiPrompt: '🖍️ ブロッコリーの16進勘違いにズバッと赤ペンを入れろ！',
            tsukkomiOpts: [
                'Aは10を表し、16進数の「10」は10進数の16だよ！',
                'Aは10を表し、16進数の「10」は10進数の15だよ！',
                'Aは16を表し、16進数の「10」は10進数の10だよ！',
                'Aは11を表し、16進数の「10」は10進数の16だよ！'
            ],
            tsukkomiAns: 0,
            exp: '16進数では 9 の次が <strong>A(=10)</strong>〜<strong>F(=15)</strong> で、16で桁上がりするため <strong>10(16) ＝ 16(10)</strong> です！',
            diag: { id: 'hex_abc', name: '16進アルファベット(A=10)ズレ病', tip: 'A=10〜F=15、そして 10(16)＝16(10)！' }
        },
        {
            id: 'rp-shift',
            tab: '答案2：左シフトと10倍',
            intro: 'タコさんウインナーが2進数の左シフトを10進数と勘違いしてドヤ顔している！間違いに赤ペンを入れろ！',
            student: '🐙 答案提出者：タコさんウインナー（焼かれ気味）',
            segments: [
                { text: '2進数のビット列を左へ1桁ずらして右端に0を入れる操作を左シフトといい、', isWrong: false },
                { text: '1桁左へシフトすると値は10倍になり、2桁左へシフトすると100倍になる！', isWrong: true },
                { text: '逆に右へシフトすると値は小さくなる。', isWrong: false }
            ],
            tsukkomiPrompt: '🖍️ ウインナーの10進脳をビシッと論破せよ！',
            tsukkomiOpts: [
                '2進数なので左1桁シフトで2倍、2桁で4倍になるよ！',
                '2進数なので左1桁シフトで4倍、2桁で8倍になるよ！',
                '2進数なので左1桁シフトで半分、2桁で1/4倍になるよ！',
                '2進数なので左1桁シフトで16倍、2桁で256倍になるよ！'
            ],
            tsukkomiAns: 0,
            exp: '2進数は1桁上がるごとに<strong>2倍</strong>！だから左1桁シフト＝<strong>2倍</strong>、2桁シフト＝<strong>4倍</strong>（2<sup>k</sup>倍）です！',
            diag: { id: 'shift_dec', name: '10進シフト(×10)勘違い病', tip: '2進の左k桁シフト＝2^k倍！' }
        },
        {
            id: 'rp-twos',
            tab: '答案3：2の補数「+1」忘れ',
            intro: 'ブロッコリーが全国ワースト1位の「2の補数ミス」を堂々と書いてしまった！今すぐ添削せよ！',
            student: '🥦 答案提出者：虚無ブロッコリー（閉店5分前）',
            segments: [
                { text: '4ビットで 0101(+5) のマイナス表現(-5)を2の補数で作るには、', isWrong: false },
                { text: '0と1を全部ひっくり返して「1010」にするだけで2の補数が完成する！', isWrong: true },
                { text: '元の数と2の補数を足すと桁上がりして下位4桁が0000になる。', isWrong: false }
            ],
            tsukkomiPrompt: '🖍️ 全国ワースト1位のうっかりミスをズバッと指摘せよ！',
            tsukkomiOpts: [
                '全ビット反転は1の補数！さらに1を足して1011だよ！',
                '全ビット反転は1の補数！さらに1を引いて1001だよ！',
                '先頭の1ビットだけ反転すれば1101で2の補数だよ！',
                '全ビット反転のあと左に1シフトして0100にするよ！'
            ],
            tsukkomiAns: 0,
            exp: '反転だけは「1の補数」（0101+1010=1111で0にならない）！最後に必ず<strong>＋1</strong>して <strong>1011</strong> にします！',
            diag: { id: 'plus1_miss', name: '2の補数「＋1忘れ」病（全国1位！）', tip: '2の補数＝全ビット反転＋1！必ず元と足して0000か検算！' }
        }
    ],

    // ⑤ 60秒スピード検定（動的ランダム生成）
    generateSpeedQ: () => {
        const mode = Math.floor(Math.random() * 5);
        const shuffleOpts = (opts, ansIdx) => {
            const correct = opts[ansIdx];
            const dists = opts.filter((_, i) => i !== ansIdx).sort(() => Math.random() - 0.5);
            const slot = Math.floor(Math.random() * opts.length);
            const res = [];
            let d = 0;
            for (let i = 0; i < opts.length; i++) res.push(i === slot ? correct : dists[d++]);
            return { opts: res, ans: slot };
        };

        if (mode === 0) {
            const v = 5 + Math.floor(Math.random() * 25);
            const bin = v.toString(2).padStart(5, '0');
            const s = shuffleOpts([String(v), String(v + 2), String(Math.max(1, v - 2)), String(v + 4)], 0);
            return { tag: '2進→10進', text: `2進数 ${bin}(2) を10進数に変換すると？`, ...s };
        }
        if (mode === 1) {
            const pairs = [
                { h: 'A', d: '10', b: '1010' }, { h: 'B', d: '11', b: '1011' },
                { h: 'C', d: '12', b: '1100' }, { h: 'D', d: '13', b: '1101' },
                { h: 'E', d: '14', b: '1110' }, { h: 'F', d: '15', b: '1111' }
            ];
            const p = pairs[Math.floor(Math.random() * pairs.length)];
            const others = pairs.filter(x => x.h !== p.h).sort(() => Math.random() - 0.5).slice(0, 3);
            if (Math.random() < 0.5) {
                return { tag: '16進→2進', text: `16進数の「${p.h}」を4ビットの2進数で表すと？`, ...shuffleOpts([p.b, ...others.map(x => x.b)], 0) };
            }
            return { tag: '16進→10進', text: `16進数の「${p.h}」を10進数で表すと？`, ...shuffleOpts([p.d, ...others.map(x => x.d)], 0) };
        }
        if (mode === 2) {
            const qs = [
                { t: '2進数を左へ1ビットシフト（右端0）すると元の何倍？', o: ['2倍', '4倍', '10倍', '1/2倍'], a: 0 },
                { t: '2進数を左へ2ビットシフト（右端0）すると元の何倍？', o: ['4倍', '2倍', '8倍', '100倍'], a: 0 },
                { t: '2進数を左へ3ビットシフト（右端0）すると元の何倍？', o: ['8倍', '6倍', '4倍', '16倍'], a: 0 },
                { t: '1バイト（8ビット）で表せる状態の総数は？', o: ['256通り', '128通り', '64通り', '512通り'], a: 0 }
            ];
            const p = qs[Math.floor(Math.random() * qs.length)];
            return { tag: 'シフト＆桁数', text: p.t, ...shuffleOpts(p.o, p.a) };
        }
        if (mode === 3) {
            const cases = [
                { n: '12通り（月）', ans: '4ビット', d: ['3ビット', '5ビット', '6ビット'] },
                { n: '24通り（時）', ans: '5ビット', d: ['4ビット', '6ビット', '8ビット'] },
                { n: '31通り（日）', ans: '5ビット', d: ['4ビット', '6ビット', '7ビット'] },
                { n: '60通り（分・秒）', ans: '6ビット', d: ['5ビット', '7ビット', '8ビット'] },
                { n: '100通り', ans: '7ビット', d: ['6ビット', '8ビット', '10ビット'] }
            ];
            const p = cases[Math.floor(Math.random() * cases.length)];
            return { tag: '最小ビット数', text: `${p.n} をすべて区別して表すのに必要な最小ビット数は？`, ...shuffleOpts([p.ans, ...p.d], 0) };
        }
        const qs = [
            { t: '4bit 2進数 0011(+3) の2の補数（-3）は？', o: ['1101', '1100', '1011', '1110'], a: 0 },
            { t: '4bit 2進数 0101(+5) の2の補数（-5）は？', o: ['1011', '1010', '1101', '1111'], a: 0 },
            { t: '4bit 2の補数表現で表せる整数の範囲は？', o: ['-8 〜 +7', '-7 〜 +7', '-8 〜 +8', '-16 〜 +15'], a: 0 },
            { t: '8bit 2の補数表現で表せる整数の範囲は？', o: ['-128 〜 +127', '-127 〜 +127', '-128 〜 +128', '-256 〜 +255'], a: 0 }
        ];
        const p = qs[Math.floor(Math.random() * qs.length)];
        return { tag: '2の補数', text: p.t, ...shuffleOpts(p.o, p.a) };
    },

    // ⑩ 先生用『教室プロジェクター投影ライブバトル』
    projectorQuestions: [
        {
            badge: '☕ 第1問 // 2026共通テスト追試 第1問 問1a',
            q: '24時間制の時刻で「時(0〜23)」を最小 h ビット、「分(0〜59)」を最小 m ビットで別々に表すとき、h + m はいくつ？',
            choices: ['A. 9ビット', 'B. 10ビット', 'C. 11ビット（5 + 6）', 'D. 12ビット'],
            ans: 2,
            exp: '24通り ≦ 2<sup>5</sup>(32) より h=5、60通り ≦ 2<sup>6</sup>(64) より m=6。合計 <strong>11ビット</strong>！'
        },
        {
            badge: '☕ 第2問 // 4bit区切り 16進数マジック',
            q: '16進数の「5E(16)」を8ビットの2進数で表したとき、正しいビット列はどれ？',
            choices: ['A. 0101 1100', 'B. 0101 1110', 'C. 0110 1110', 'D. 1010 1110'],
            ans: 1,
            exp: '5＝<code>0101</code>、E(14)＝8+4+2＝<code>1110</code>！くっつけて <strong>0101 1110</strong>！'
        },
        {
            badge: '☕ 第3問 // ビットシフトの罠',
            q: '2進数「001101」(13) を左へ2ビットシフト（空いた右端に0）すると、10進数では元の何倍になる？',
            choices: ['A. 2倍', 'B. 4倍', 'C. 20倍', 'D. 100倍'],
            ans: 1,
            exp: '2進数の左1桁シフトは2倍！2桁シフトなので 2<sup>2</sup>＝<strong>4倍</strong>（13×4＝52）！'
        },
        {
            badge: '☕ 第4問 // 2025第1回共テ模試 2の補数',
            q: '4ビットの2進数「0101」(+5) に対する2の補数（-5）はどれ？（全国ワースト1位の「+1忘れ」に注意！）',
            choices: ['A. 1010', 'B. 1011', 'C. 1101', 'D. 1110'],
            ans: 1,
            exp: '0101 を全ビット反転すると 1010（1の補数）。最後に必ず +1 して <strong>1011</strong>！'
        },
        {
            badge: '☕ 第5問 // 4ビット符号付き表現の最小値',
            q: '4ビットの2の補数表現で表せる整数の「最小値（1000）」と「最大値（0111）」の範囲は？',
            choices: ['A. -7 〜 +7', 'B. -8 〜 +7', 'C. -8 〜 +8', 'D. -15 〜 +15'],
            ans: 1,
            exp: '0(0000)が1個分使われるため負の方が1つ広い！最小 <strong>-8</strong> 〜 最大 <strong>+7</strong>！'
        }
    ]
});
window.cafeSuite = cafeSuite;

// ==================== 7. グローバルボタン結線 ====================
function bindClick(id, fn) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
}

bindClick('btn-to-title', () => { sound.playClick(); switchScreen('title'); });
bindClick('btn-start-cafe', () => { sound.playPour(); triggerFlash(); switchScreen('cafe'); });
bindClick('btn-open-mock', () => cafeSuite.openMock());
bindClick('btn-title-mock', () => cafeSuite.openMock());
bindClick('btn-clear-mock', () => cafeSuite.openMock());
bindClick('btn-open-hub', () => cafeSuite.openHub());
bindClick('btn-title-redpen', () => cafeSuite.openRedPen());
bindClick('btn-clear-redpen', () => cafeSuite.openRedPen());
bindClick('btn-title-speed', () => cafeSuite.openSpeed());
bindClick('btn-clear-speed', () => cafeSuite.openSpeed());
bindClick('btn-title-wardrobe', () => cafeSuite.openWardrobe());
bindClick('btn-open-memo', () => cafeSuite.toggleScratchpad());
bindClick('btn-open-proj', () => cafeSuite.openProjector());
bindClick('btn-open-guide', openGuideModal);
bindClick('btn-clear-back', () => { sound.playClick(); switchScreen('cafe'); });
bindClick('btn-toggle-bgm', () => sound.toggleBgm(document.getElementById('btn-toggle-bgm')));
bindClick('btn-toggle-se', () => sound.toggleSe(document.getElementById('btn-toggle-se')));

// 初期化
cafeSuite.syncVisuals();
updateHud();
renderCurrentStage();
