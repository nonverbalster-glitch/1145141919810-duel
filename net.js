// 連線對戰與派系排行（Firebase Realtime Database）。
// 這份設定本來就是公開的；資料由 database.rules.json 的安全規則保護。
window.NET = (() => {
const CFG = {
  apiKey: 'AIzaSyAy9PzeGex60CLxRSr3WVxtyQnI8pfn3ek',
  authDomain: 'duel-932d5.firebaseapp.com',
  databaseURL: 'https://duel-932d5-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'duel-932d5',
  appId: '1:593343207199:web:565d7fa5e436e19769422a'
};
let db, uid, ref, code, live = () => {}, ready;
const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(Error('load')); }; document.head.append(s); });
const stamp = () => firebase.database.ServerValue.TIMESTAMP;
const signIn = async () => { firebase.initializeApp(CFG); db = firebase.database(); uid = (await firebase.auth().signInAnonymously()).user.uid; };
// 需要連線時才載入 SDK 並匿名登入
const connect = () => ready ??= (async () => {
  if (!window.firebase) for (const f of ['app', 'auth', 'database']) await load(`vendor/firebase-${f}-compat.js`);
  if (firebase.apps.length) await firebase.app().delete();
  await signIn();
})().catch(e => { ready = null; throw e; });
const limit = (p, ms = 12000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('timeout')), ms))]);

// 監看房間；斷線會留下 left 記號，重新連上就收回
const watch = (c, cb) => {
  stop(); code = c; live = cb; ref = db.ref('rooms/' + c);
  const mine = ref.child('left/' + uid);
  const con = db.ref('.info/connected');
  const onCon = s => { if (s.val() && joined) mine.onDisconnect().set(true).then(() => mine.remove()).catch(() => {}); };
  let joined = false;
  const onRoom = s => { const r = s.val(); if (r?.p2 && !joined) { joined = true; rest(); con.on('value', onCon); } live(r, uid); };
  ref.on('value', onRoom, () => live(null, uid));
  watch.off = () => { rest(); ref.off('value', onRoom); con.off('value', onCon); mine.onDisconnect().cancel().catch(() => {}); };
};
const stop = () => { watch.off?.(); watch.off = null; live = () => {}; };

// 隨機配對等待中：每 4 秒更新等候格，關掉頁面就會自動過期
let beat = 0;
const mineOrFree = s => !s || s.uid === uid ? null : undefined;
const clearSlot = () => db.ref('lobby').transaction(mineOrFree, undefined, false).catch(() => {});
const rest = () => { if (beat) { clearInterval(beat); beat = 0; clearSlot(); } };
const queue = (c, offset) => {
  const tick = () => db.ref('lobby').transaction(s => !s || s.uid === uid || s.t < Date.now() + offset - 12000 ? { room: c, uid, t: stamp() } : undefined, undefined, false).catch(() => {});
  beat = setInterval(tick, 4000);
};
const drop = c => db.ref('rooms/' + c).remove().catch(() => {});
const make = async (c, me, qs, v) => db.ref('rooms/' + c).set({ t: stamp(), v, qs, p1: { uid, ...me } });
const enter = async (c, me, v) => {
  const r = (await db.ref('rooms/' + c).get()).val();
  if (!r) throw Error('none');
  if (r.p1.uid === uid) throw Error('self');
  if (r.p2) throw Error('full');
  if (r.v !== v) throw Error('version');
  await db.ref(`rooms/${c}/p2`).set({ uid, ...me }).catch(() => { throw Error('full'); });
};
const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');

return {
  // 開房：回傳四位數房號
  async create(me, qs, v, cb, alive) {
    await limit(connect());
    for (let i = 0; i < 8; i++) {
      const c = String(crypto.getRandomValues(new Uint16Array(1))[0] % 10000).padStart(4, '0');
      try { await limit(make(c, me, qs, v)); } catch (e) { if (e.message === 'timeout') throw e; continue; }
      if (!alive()) { drop(c); return; }
      watch(c, cb); return c;
    }
    throw Error('busy');
  },
  async join(c, me, v, cb, alive) {
    await limit(connect()); if (!alive()) return;
    await limit(enter(c, me, v));
    if (!alive()) { db.ref(`rooms/${c}/left/${uid}`).set(true).catch(() => {}); return; }
    watch(c, cb);
  },
  // 隨機配對：等候格有人就加入，沒有就自己排進去
  async random(me, qs, v, cb, alive) {
    await limit(connect());
    for (let i = 0; i < 4; i++) {
      if (!alive()) return;
      const c = rand(); let found = null;
      await limit(make(c, me, qs, v));
      const slot = db.ref('lobby');
      const offset = (await db.ref('.info/serverTimeOffset').once('value')).val() || 0, now = Date.now() + offset;
      const tx = await limit(slot.transaction(s => {
        found = null;
        if (s && s.uid !== uid && s.t > now - 12000) { found = s.room; return null; }
        return { room: c, uid, t: stamp() };
      }, undefined, false).catch(() => ({ committed: false })));
      if (!alive()) { drop(c); if (tx.committed && !found) clearSlot(); return; }
      if (tx.committed && !found) { watch(c, cb); queue(c, offset); return; }
      drop(c);
      if (tx.committed) try {
        await limit(enter(found, me, v));
        if (!alive()) { db.ref(`rooms/${found}/left/${uid}`).set(true).catch(() => {}); return; }
        watch(found, cb); return;
      } catch {}
    }
    throw Error('busy');
  },
  // 取消等待：收掉還沒有對手的房間
  cancel() {
    if (!ref) return; const c = code; stop();
    ref = null; drop(c); clearSlot();
  },
  answer: (i, pts) => ref.child(`a/${i}/${uid}`).set(pts),
  // 把這場的派系積分寫進排行，每人每場只能一次
  award(team, pts) {
    return limit(db.ref().update({ [`rooms/${code}/claim/${uid}`]: pts, [`teams/${team}/n`]: firebase.database.ServerValue.increment(pts), [`teams/${team}/r`]: code }));
  },
  leave() { if (!ref) return; ref.child('left/' + uid).set(true).catch(() => {}); stop(); },
  stop,
  // 匿名場次：只把數字加一，不登入、不記錄是誰
  count(kind) {
    if (!location.hostname.endsWith('.github.io')) return;
    fetch(`${CFG.databaseURL}/plays/${kind}.json`, { method: 'PUT', body: '{".sv":{"increment":1}}', keepalive: true }).catch(() => {});
  },
  async plays() {
    const r = await fetch(CFG.databaseURL + '/plays.json'); if (!r.ok) throw Error(r.status);
    const d = await r.json() || {}; return (Number(d.solo) || 0) + (Number(d.duel) || 0);
  },
  async teams() {
    const r = await fetch(CFG.databaseURL + '/teams.json'); if (!r.ok) throw Error(r.status);
    const d = await r.json() || {}; return [0, 1, 2, 3].map(i => Number(d[i]?.n) || 0);
  }
};
})();
