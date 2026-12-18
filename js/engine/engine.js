/* =====================================================================
 * VNEngine — 劇情流程控制
 * ---------------------------------------------------------------------
 * 依序執行 story.js 的步驟，負責：
 *   - 逐字顯示、點擊補完、點擊推進
 *   - AUTO 自動播放、SKIP 跳過已讀
 *   - LOG 對話紀錄
 *   - 進度與已讀紀錄（localStorage）
 *   - 中途回主選單／重新開始時，安全地取消所有等待中的流程
 * ===================================================================== */
(function () {
  'use strict';

  /* localStorage 的鍵名。修改劇情結構時若需要作廢舊存檔，可把 v1 改成 v2。 */
  const KEYS = {
    progress: 'builder.prologue.progress.v1',
    read: 'builder.prologue.read.v1',
    done: 'builder.prologue.completed.v1'
  };

  /** localStorage 包裝：瀏覽器禁止儲存時不會讓遊戲壞掉 */
  const Store = {
    get(k, fallback) {
      try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; }
      catch (e) { return fallback; }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 忽略 */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* 忽略 */ } }
  };

  /** 流程被中止（回主選單、重新開始）時拋出，用來跳出 async 流程 */
  class Cancelled extends Error {
    constructor() { super('cancelled'); this.name = 'Cancelled'; }
  }

  class VNEngine {
    constructor(story, view) {
      this.story = story;
      this.view = view;
      this.session = 0;            // 每次 play/stop 遞增；舊流程看到不同 session 就停止
      this.pending = new Set();    // 所有等待中的計時器／點擊，可被一次取消
      this.typing = null;          // 逐字顯示中：{ finish }
      this.wait = null;            // 等待玩家推進：{ info, timer, resolve }
      this.choice = null;          // 等待玩家點擊終端
      this.currentKey = null;      // 目前台詞的已讀鍵
      this.auto = false;
      this.skip = false;
      this.running = false;
      this.logEntries = [];
      this.readSet = new Set(Store.get(KEYS.read, []));
      this.listeners = {};
    }

    /* ============ 事件 ============ */
    on(evt, fn) { (this.listeners[evt] || (this.listeners[evt] = [])).push(fn); }
    emit(evt, data) { (this.listeners[evt] || []).forEach((fn) => fn(data)); }

    /* ============ 存檔 ============ */
    getSavedProgress() {
      const p = Store.get(KEYS.progress, null);
      const scenes = this.story.scenes;
      if (!p || !scenes[p.scene] || !scenes[p.scene].steps[p.step]) return null;
      return p;
    }
    clearProgress() { Store.del(KEYS.progress); }
    isCompleted() { return !!Store.get(KEYS.done, false); }
    hasReadAny() { return this.readSet.size > 0; }
    markRead(key) {
      if (this.readSet.has(key)) return;
      this.readSet.add(key);
      Store.set(KEYS.read, [...this.readSet]);
    }

    /* ============ 可取消的等待 ============ */
    /**
     * 建立一個可被 stop() 取消的 Promise。
     * executor(done) 回傳清理函式；完成時呼叫 done(value)。
     */
    track(executor) {
      return new Promise((resolve, reject) => {
        let cleanup = () => {};
        const entry = {
          cancel: () => { cleanup(); reject(new Cancelled()); }
        };
        this.pending.add(entry);
        const done = (v) => {
          if (!this.pending.has(entry)) return;
          this.pending.delete(entry);
          cleanup();
          resolve(v);
        };
        cleanup = executor(done) || (() => {});
      });
    }

    /** 等待指定毫秒；SKIP 時會大幅縮短 */
    sleep(ms) {
      const d = this.skip ? Math.min(ms, 90) : ms;
      return this.track((done) => {
        const t = setTimeout(done, d);
        return () => clearTimeout(t);
      });
    }

    /* ============ 流程 ============ */
    /** 中止目前所有流程 */
    stop() {
      this.session++;
      const list = [...this.pending];
      this.pending.clear();
      list.forEach((p) => p.cancel());
      this.typing = this.wait = this.choice = null;
      this.running = false;
      this.setAuto(false);
      this.setSkip(false);
    }

    /** 從指定場景／步驟開始播放（續玩時會先無延遲重建該場景畫面） */
    async play(sceneIndex = 0, stepIndex = 0) {
      this.stop();
      const sess = this.session;
      this.running = true;
      this.logEntries = [];
      this.emit('log');
      const scenes = this.story.scenes;
      try {
        for (let s = sceneIndex; s < scenes.length; s++) {
          const scene = scenes[s];
          this.view.resetScene(scene, s);
          const start = s === sceneIndex ? stepIndex : 0;

          // 續玩：把存檔點之前的步驟「瞬間套用」，重建背景、角色、雨景等狀態
          for (let i = 0; i < start; i++) {
            await this.exec(scene.steps[i], { scene, instant: true });
          }

          for (let i = start; i < scene.steps.length; i++) {
            if (sess !== this.session) throw new Cancelled();
            const step = scene.steps[i];
            if (step.do === 'say' || step.do === 'choice') {
              Store.set(KEYS.progress, { scene: s, step: i, at: Date.now() });
            }
            await this.exec(step, { scene, instant: false });
          }
        }
      } catch (e) {
        if (!(e instanceof Cancelled)) console.error('[VNEngine]', e);
      } finally {
        if (sess === this.session) this.running = false;
      }
    }

    /** 執行單一步驟；instant = true 時只套用最終狀態、不等待 */
    async exec(step, ctx) {
      const v = this.view;
      const inst = ctx.instant;
      switch (step.do) {
        case 'bg': {
          const fade = step.fade ?? 800;
          const now = inst || step.instant;
          v.hideDialogue(inst);
          v.setBackground(step.id, { camera: step.camera, fade, instant: now });
          if (!now) await this.sleep(fade);
          break;
        }
        case 'camera':
          v.setCamera(step.move);
          break;
        case 'rain':
          v.setRain(step.on, step.intensity ?? 1, inst);
          break;
        case 'glow':
          v.setGlow(step.on, inst);
          break;
        case 'show': {
          const fade = step.fade ?? 600;
          v.showChar(step.who, step.pose, { at: step.at, anim: step.anim, fade, instant: inst });
          if (!inst) await this.sleep(fade);
          break;
        }
        case 'anim':
          v.animChar(step.who, step.anim, inst);
          if (!inst && step.ms) await this.sleep(step.ms);
          break;
        case 'hide':
          v.hideChar(step.who, { fade: step.fade ?? 500, instant: inst });
          if (!inst) await this.sleep(step.fade ?? 500);
          break;
        case 'caption':
          if (inst) break;
          v.hideDialogue();
          v.caption(step.text, step.ms ?? 2000);
          await this.sleep(step.ms ?? 2000);
          break;
        case 'wait':
          if (!inst) await this.sleep(step.ms ?? 500);
          break;
        case 'fade': {
          const ms = inst ? 0 : (step.ms ?? 1000);
          if (step.to === 'black') v.hideDialogue(inst);
          v.fade(step.to, ms);
          if (!inst) await this.sleep(ms);
          break;
        }
        case 'ui':
          await this.execUi(step, inst);
          break;
        case 'say':
          await this.say(step, ctx);
          break;
        case 'choice':
          if (!inst) await this.choose(step);
          break;
        case 'chapter':
          if (inst || !this.story.chapterCard) break;
          v.showChapter(this.story.chapterCard);
          await this.sleep(step.ms ?? 3600);
          v.hideChapter();
          await this.sleep(900);
          v.replaySceneLabel();
          break;
        case 'end':
          if (!inst) this.end();
          break;
        default:
          console.warn('[VNEngine] 未知的步驟類型：', step);
      }
    }

    /** 特殊畫面：終端、啟動畫面、預設立方體 */
    async execUi(step, inst) {
      const v = this.view;
      const now = inst || step.instant;
      const ui = this.story.ui;
      switch (step.name) {
        case 'terminal':
          if (step.show === false) v.hideTerminal(now);
          else v.showTerminal(ui.terminal, now);
          break;
        case 'splash':
          if (step.show === false) v.hideSplash(now);
          else v.showSplash(ui.splash, { instant: now, ms: step.ms ?? 2400 });
          break;
        case 'viewport':
          v.showViewport({ camera: step.camera, onlyIfMissing: step.onlyIfMissing, instant: now });
          break;
        default:
          console.warn('[VNEngine] 未知的 UI：', step.name);
      }
      if (!now && step.ms) await this.sleep(step.ms);
    }

    /* ============ 台詞 ============ */
    async say(step, ctx) {
      const style = step.style || 'dialogue';
      const name = step.who
        ? ((this.story.characters[step.who] || {}).name || step.who)
        : (step.name || '');
      const entry = { name, text: step.text, style };
      this.logEntries.push(entry);
      this.emit('log');
      if (ctx.instant) return;

      const key = `${ctx.scene.id}|${step.text}`;
      this.currentKey = key;
      const wasRead = this.readSet.has(key);
      if (this.skip && !wasRead) {
        this.setSkip(false);
        this.emit('toast', '已到達未讀劇情，SKIP 已停止。');
      }

      this.view.showLine(entry);
      if (this.skip && wasRead) this.view.setLineText(step.text);
      else await this.typeText(step.text);

      this.markRead(key);
      this.view.setWaiting(true);
      await this.waitAdvance({ key, len: [...step.text].length });
      this.view.setWaiting(false);
    }

    /** 逐字顯示；再次點擊會呼叫 typing.finish() 直接顯示完整句子 */
    typeText(text) {
      const chars = [...text];
      const speed = (this.story.settings && this.story.settings.textSpeed) || 40;
      return this.track((done) => {
        let i = 0;
        let timer = 0;
        const finish = () => {
          clearTimeout(timer);
          this.view.setLineText(text);
          this.typing = null;
          done();
        };
        const tick = () => {
          i++;
          this.view.setLineText(chars.slice(0, i).join(''));
          if (i >= chars.length) { this.typing = null; done(); return; }
          const c = chars[i - 1];
          // 標點後稍作停頓，讓節奏更自然
          const extra = '…。！？'.includes(c) ? speed * 2.5 : '，、'.includes(c) ? speed * 1.5 : 0;
          timer = setTimeout(tick, speed + extra);
        };
        this.typing = { finish };
        timer = setTimeout(tick, speed);
        return () => {
          clearTimeout(timer);
          if (this.typing && this.typing.finish === finish) this.typing = null;
        };
      });
    }

    /** 等待玩家推進（或 AUTO／SKIP 自動推進） */
    waitAdvance(info) {
      return this.track((done) => {
        const w = { info, timer: 0, resolve: done };
        this.wait = w;
        this.scheduleWait();
        return () => {
          clearTimeout(w.timer);
          if (this.wait === w) this.wait = null;
        };
      });
    }

    /** 依目前的 AUTO／SKIP 狀態排程自動推進；有視窗開啟時會延後 */
    scheduleWait() {
      const w = this.wait;
      if (!w) return;
      clearTimeout(w.timer);
      const fire = () => {
        if (this.wait !== w) return;
        if (this.view.isBlocking()) { w.timer = setTimeout(fire, 300); return; }
        w.resolve();
      };
      if (this.skip && this.readSet.has(w.info.key)) w.timer = setTimeout(fire, 70);
      else if (this.auto) w.timer = setTimeout(fire, 1400 + w.info.len * 75);
    }

    /** 玩家點擊／按鍵 */
    advance() {
      if (!this.running || this.view.isBlocking() || this.choice) return;
      if (this.typing) { this.typing.finish(); return; }
      if (this.wait) this.wait.resolve();
    }

    /* ============ 模式切換 ============ */
    setAuto(on) {
      this.auto = !!on;
      if (this.auto) this.skip = false;
      this.emit('mode', { auto: this.auto, skip: this.skip });
      this.scheduleWait();
    }

    setSkip(on) {
      this.skip = !!on && this.running;
      if (this.skip) {
        this.auto = false;
        if (this.typing && this.readSet.has(this.currentKey)) this.typing.finish();
      }
      this.emit('mode', { auto: this.auto, skip: this.skip });
      this.scheduleWait();
    }

    /* ============ 玩家操作：點擊終端上的軟體 ============ */
    async choose(step) {
      this.setSkip(false); // 互動點一律停止跳過
      this.view.showLine({ name: 'SYSTEM', style: 'system', text: step.hint });
      this.view.setLineText(step.hint);
      const picked = await this.track((done) => {
        this.choice = { pick: step.pick };
        const off = this.view.enableTerminalPick(step.pick, (id) => done(id));
        return () => { this.choice = null; off(); };
      });
      this.view.hideDialogue();
      this.view.flashTerminalApp(picked);
      await this.sleep(800);
    }

    /* ============ 結束 ============ */
    end() {
      this.clearProgress();
      Store.set(KEYS.done, true);
      this.setAuto(false);
      this.setSkip(false);
      this.running = false;
      this.view.showEnd(this.story.ending);
      this.emit('end');
    }
  }

  window.VNEngine = VNEngine;
})();
