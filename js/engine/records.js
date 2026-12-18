/* =====================================================================
 * records.js — UnitRecords：單元的遊玩紀錄與解鎖（主選單與任務頁共用）
 * ---------------------------------------------------------------------
 * 存檔格式：{ unit: 目前單元, cleared: { 0: 完成時間, … }, done: 全部完成 }
 * 第一個單元一開始就開放；完成一個單元後，開放下一個。
 * ===================================================================== */
(function () {
  'use strict';

  class UnitRecords {
    constructor(mission) {
      this.key = mission.saveKey;
      this.total = mission.units.length;
    }
    read() {
      let v = null;
      try { v = JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { /* 忽略 */ }
      if (!v || typeof v !== 'object') return { unit: 0, cleared: {}, started: false };
      let cleared = v.cleared;
      if (!cleared) { // 舊存檔只記目前單元：之前的單元視為已完成
        cleared = {};
        for (let i = 0; i < (v.done ? this.total : v.unit || 0); i++) cleared[i] = 0;
      }
      return { unit: v.unit >= 0 && v.unit < this.total ? v.unit : 0, cleared, started: true };
    }
    write(v) {
      const done = Object.keys(v.cleared).length >= this.total;
      try { localStorage.setItem(this.key, JSON.stringify({ unit: v.unit, cleared: v.cleared, done })); } catch (e) { /* 忽略 */ }
    }
    hasAny() { return this.read().started; }
    isCleared(i) { return this.read().cleared[i] !== undefined; }
    isUnlocked(i) { return i === 0 || this.isCleared(i - 1) || this.isCleared(i); }
    /** 開始某單元 */
    start(i) { const v = this.read(); v.unit = i; this.write(v); }
    /** 完成某單元 */
    clear(i) { const v = this.read(); v.cleared[i] = Date.now(); this.write(v); }
    /** 'cleared' 已完成｜'playing' 進行中｜'open' 可開始｜'locked' 未解鎖 */
    status(i) {
      const v = this.read();
      if (v.cleared[i] !== undefined) return 'cleared';
      if (!this.isUnlocked(i)) return 'locked';
      return v.started && v.unit === i ? 'playing' : 'open';
    }
    clearedAt(i) { return this.read().cleared[i] || null; }
    count() { return Object.keys(this.read().cleared).length; }
  }

  window.UnitRecords = UnitRecords;
})();
