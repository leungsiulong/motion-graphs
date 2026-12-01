/* ================= 主程式：介面、預設情況、編輯器、主迴圈 ================= */
import { MotionScene } from './scene3d.js';
import { buildMotion, sampleMotion, stateAt, areasAt, computeRanges, autoStrobeInterval, fmtNum, fs, fu } from './motion.js';
import { initGraphs, drawGraph } from './graphs.js';

const $ = id => document.getElementById(id);

/* ================= 預設情況 ================= */
const PRESETS = [
 { cat:'勻速運動', items:[
  { name:'靜止', s0:8, u:0, stages:[{a:0,dt:6}],
    desc:'物體停在 s = 8 m。s–t 線圖是<b>水平線</b>（斜率 = 0 → v = 0），v–t 和 a–t 線圖都貼着時間軸。留意：s 不是零，但物體是靜止的。'},
  { name:'向正方向勻速', s0:0, u:3, stages:[{a:0,dt:6}],
    desc:'v = +3 m s⁻¹ 保持不變。s–t 線圖是向上傾斜的<b>直線</b>（斜率不變），v–t 線圖是時間軸上方的水平線，a = 0。頻閃點間距相等。'},
  { name:'向負方向勻速', s0:18, u:-3, stages:[{a:0,dt:6}],
    desc:'v = −3 m s⁻¹。s–t 線圖斜率為<b>負</b>；v–t 線圖在時間軸<b>下方</b>，面積為負，代表位移指向負方向。'},
 ]},
 { cat:'勻加速運動', items:[
  { name:'從靜止加快', s0:0, u:0, stages:[{a:2,dt:5}],
    desc:'a = +2 m s⁻²。s–t 線圖是<b>愈來愈斜</b>的曲線；v–t 線圖是通過原點的直線（斜率 = a）；a–t 線圖是時間軸上方的水平線。頻閃點間距愈來愈大。'},
  { name:'勻減速至靜止', s0:0, u:10, stages:[{a:-2,dt:5}],
    desc:'u = +10 m s⁻¹、a = −2 m s⁻²：a 與 v <b>異號</b>，所以減慢。s–t 曲線愈來愈平，t = 5 s 時斜率變成零。'},
  { name:'向負方向加快', s0:0, u:0, stages:[{a:-2,dt:5}],
    desc:'a = −2 m s⁻²，但物體正在<b>加快</b>！因為 v 也是負數（a 與 v 同號）。加速度為負數不一定代表減慢。'},
  { name:'向負方向減慢', s0:25, u:-10, stages:[{a:2,dt:5}],
    desc:'a = +2 m s⁻²，但物體正在<b>減慢</b>，因為 v 是負數（a 與 v 異號）。v–t 線圖從時間軸下方升向時間軸。'},
 ]},
 { cat:'改變運動方向', items:[
  { name:'減速後反向', s0:0, u:8, stages:[{a:-2,dt:8}],
    desc:'a 一直是 −2 m s⁻²。t = 4 s 時 v = 0（瞬時靜止），之後向負方向加快。v–t 線圖<b>穿過時間軸</b>代表運動方向改變；同一刻 s–t 線圖到達最高點（切線水平）。'},
  { name:'沿斜面上下的小車', s0:0, u:3, stages:[{a:-1,dt:5}],
    desc:'小車被推上光滑斜面（取沿斜面向上為正）。t = 3 s 到達最高點後下滑。v–t 圖：正面積 4.5 m、負面積 −2 m → 位移 = 2.5 m，移動距離 = 6.5 m。'},
  { name:'向上拋球', mode:'ball', s0:0, u:15, stages:[{a:-9.81,dt:3.058}],
    desc:'取向上為正，a = −9.81 m s⁻²（一直向下）。在最高點 v = 0 但 a <b>仍然</b>是 −9.81 m s⁻²。v–t 線圖是一條直線，正面積 = 負面積，所以球回到起點時位移為零。'},
  { name:'自由下落', mode:'ball', s0:20, u:0, stages:[{a:-9.81,dt:2.019}],
    desc:'小球從 20 m 高處靜止釋放（取向上為正）。v 愈來愈負，s–t 曲線向下彎而且愈來愈斜。'},
 ]},
 { cat:'多階段運動', items:[
  { name:'列車：加速→勻速→減速', s0:0, u:0, stages:[{a:1.5,dt:4},{a:0,dt:6},{a:-2,dt:3}],
    desc:'0–4 s 勻加速、4–10 s 勻速、10–13 s 勻減速至靜止。a–t 線圖由三段水平線組成；v–t 線圖下方的總面積（梯形）就是兩站之間的距離。'},
  { name:'前進→停下→後退', s0:0, u:2, stages:[{a:0,dt:4},{a:0,dt:4,setV:true,v:0},{a:0,dt:8,setV:true,v:-1.5}],
    desc:'每段都是勻速，速度在階段之間突然改變（理想化）。s–t 線圖由三段直線組成：斜率 正 → 零 → 負。最後位移 = −4 m，但移動距離 = 20 m。'},
  { name:'來回運動（a 改變正負號）', s0:0, u:0, stages:[{a:2,dt:3},{a:-2,dt:6},{a:2,dt:3}],
    desc:'a = +2 → −2 → +2 m s⁻²。t = 3 s 時 a 變號，但物體<b>沒有</b>改變方向（仍然向正方向，只是開始減慢）；t = 6 s 時 v = 0，離起點最遠（18 m），之後才反向，最後回到起點。'},
 ]},
];

/* ================= 狀態 ================= */
let cfg, motion, smp, R, t = 0, playing = false, speed = 1, dirty = false, activePreset = null;
const opt = { tangent:true, area:true, full:false, strobe:true, arrows:true };
const strobe = { mode:'auto', value:0.5 };      // mode: 'auto' | 'fixed'
const MAX_MARKERS = 300;

const view = new MotionScene($('scene'));
const graphs = initGraphs();
const stAt = tq => stateAt(motion, tq);

/* ================= 重建 ================= */
function rebuild(resetView = false){
  motion = buildMotion(cfg); smp = sampleMotion(motion); R = computeRanges(cfg, smp);
  t = Math.min(t, motion.T);
  view.build({ mode:cfg.mode, R, resetView });
  applyStrobe(); buildKeys(); updateStageRanges();
}

/* ================= 頻閃點間隔 ================= */
function applyStrobe(){
  if (!motion) return;
  const T = motion.T;
  let d = strobe.mode === 'auto' ? autoStrobeInterval(T) : strobe.value, note = '';
  if (!(d > 0)) d = autoStrobeInterval(T);
  if (T/d > MAX_MARKERS){ d = Math.ceil(T/MAX_MARKERS*100)/100; note = '（間隔太細，已自動調整）'; }
  const n = Math.floor(T/d + 1e-9) + 1;
  view.buildMarkers(motion, d, stAt);
  $('strobeDt').textContent = `每 ${fmtNum(d)} s`;
  $('strobeInfo').textContent = `${strobe.mode==='auto' ? `= ${fmtNum(d)} s，` : ''}共 ${n} 點${note}`;
}
$('strobeSel').onchange = e => {
  const v = e.target.value;
  $('strobeCustomWrap').hidden = v !== 'custom';
  if (v === 'auto') strobe.mode = 'auto';
  else if (v === 'custom'){ strobe.mode = 'fixed'; strobe.value = +$('strobeCustom').value || 0.5; }
  else { strobe.mode = 'fixed'; strobe.value = +v; }
  applyStrobe();
};
$('strobeCustom').oninput = e => {
  const v = +e.target.value;
  if (v > 0){ strobe.value = v; applyStrobe(); }
};

/* ================= 介面更新 ================= */
function describe(st){
  const pw = cfg.mode==='ball' ? '向上' : '向右', nw = cfg.mode==='ball' ? '向下' : '向左';
  const vz = Math.abs(st.v) < 0.005, az = Math.abs(st.a) < 1e-9;
  const dir = st.v > 0 ? `向正方向（${pw}）` : `向負方向（${nw}）`;
  let title, hint, cls;
  if (vz && az){ title='靜止'; cls='rest'; hint='v = 0、a = 0：s–t 線圖是水平線，v–t 和 a–t 線圖貼着時間軸。'; }
  else if (vz){ title='瞬時靜止'; cls='rest'; hint='v = 0 但 a ≠ 0：物體只在這一刻靜止，速度會隨即改變；s–t 線圖的切線在此刻是水平的。'; }
  else if (az){ title=dir+'勻速運動'; cls='uni'; hint='a = 0：速度不變 → s–t 線圖是直線，v–t 線圖是水平線。'; }
  else if (Math.sign(st.a) === Math.sign(st.v)){ title=dir+'加快'; cls='up'; hint='a 與 v 同號 → 速率增加：s–t 線圖愈來愈斜，v–t 線圖遠離時間軸。'; }
  else { title=dir+'減慢'; cls='down'; hint='a 與 v 異號 → 速率減少：s–t 線圖愈來愈平，v–t 線圖趨向時間軸。'; }
  const sv = vz ? 'v = 0' : (st.v>0 ? 'v > 0' : 'v < 0'), sa = az ? 'a = 0' : (st.a>0 ? 'a > 0' : 'a < 0');
  return { title, hint, cls, badge:`${sv}  ·  ${sa}` };
}
function setGauge(el, val, max){
  const f = Math.min(1, Math.abs(val)/(max||1)) * 50;
  el.style.width = f + '%'; el.style.left = val >= 0 ? '50%' : (50-f) + '%';
}
let lastTitle = '';
function updateUI(st, ar){
  const d = describe(st);
  if (d.title !== lastTitle){ $('stateTitle').textContent = d.title; lastTitle = d.title; }
  $('stateBadge').textContent = d.badge; $('stateBadge').className = 'badge ' + d.cls;
  $('stateHint').textContent = d.hint;
  $('roT').innerHTML = `${t.toFixed(2)}<small>s</small>`;
  $('roS').innerHTML = `${fs(st.s)}<small>m</small>`;
  $('roV').innerHTML = `${fs(st.v)}<small>m s⁻¹</small>`;
  $('roA').innerHTML = `${fs(st.a)}<small>m s⁻²</small>`;
  $('roSp').innerHTML = `${fu(st.v)}<small>m s⁻¹</small>`;
  $('roD').innerHTML = `${fu(ar.dist)}<small>m</small>`;
  const vert = cfg.mode==='ball';
  $('vDir').textContent = Math.abs(st.v)<0.005 ? '' : (st.v>0 ? (vert?'↑ 向上':'→ 向右') : (vert?'↓ 向下':'← 向左'));
  $('dirNote').textContent = `正方向：${vert?'向上 ↑':'向右 →'}　·　參考點：s = 0　·　初始位置 s₀ = ${fs(cfg.s0)} m`;
  setGauge($('gS'), st.s, R.sAbs); setGauge($('gV'), st.v, R.vAbs); setGauge($('gA'), st.a, R.aAbs);
  $('rT1').textContent = t.toFixed(2); $('rT2').textContent = t.toFixed(2);
  $('r1').textContent = fs(st.v); $('r2').textContent = fs(st.a);
  $('r3p').textContent = fs(ar.pos); $('r3n').textContent = fs(ar.neg);
  $('r3').textContent = fs(st.s - cfg.s0); $('r3d').textContent = fu(ar.dist);
  $('timeSlider').value = Math.round(t/motion.T*1000);
  $('timeLabel').textContent = `${t.toFixed(2)} / ${motion.T.toFixed(2)} s`;
  $('playBtn').textContent = playing ? '❚❚' : '▶';
}

/* ================= 重要時刻 ================= */
function buildKeys(){
  const arr = [{ t:0, label:'開始' }];
  motion.segs.forEach((g,i)=>{
    if (i>0) arr.push({ t:g.t0, label:`階段 ${i+1}` });
    if (Math.abs(g.a) > 1e-9){
      const tau = -g.v0/g.a;
      if (tau > 1e-6 && tau < g.t1-g.t0-1e-6) arr.push({ t:g.t0+tau, label:'v = 0' });
    }
  });
  arr.push({ t:motion.T, label:'結束' });
  arr.sort((a,b)=>a.t-b.t);
  const keys = arr.filter((k,i)=> i===0 || Math.abs(k.t-arr[i-1].t) > 1e-3);
  const box = $('keyMoments'); box.innerHTML = '';
  keys.forEach(k=>{
    const b = document.createElement('button');
    b.innerHTML = `${k.label}<small>${k.t.toFixed(2)} s</small>`;
    b.onclick = () => { t = k.t; playing = false; };
    box.appendChild(b);
  });
}

/* ================= 預設情況（可摺疊） ================= */
const presetFrame = $('presetFrame'), presetToggle = $('presetToggle');
function setPresetCollapsed(c){
  presetFrame.classList.toggle('collapsed', c);
  presetToggle.setAttribute('aria-expanded', String(!c));
  try { localStorage.setItem('motionGraphs.presetCollapsed', c ? '1' : '0'); } catch(e){}
}
presetToggle.onclick = () => setPresetCollapsed(!presetFrame.classList.contains('collapsed'));
(() => { let c = false; try { c = localStorage.getItem('motionGraphs.presetCollapsed') === '1'; } catch(e){} setPresetCollapsed(c); })();

function renderPresets(){
  const box = $('presetGroups'); box.innerHTML = '';
  PRESETS.forEach(cat=>{
    const g = document.createElement('div'); g.className = 'pgroup';
    g.innerHTML = `<h4>${cat.cat}</h4>`;
    cat.items.forEach(p=>{
      const b = document.createElement('button'); b.textContent = p.name + (p.mode==='ball' ? '（垂直）' : '');
      b.onclick = () => loadPreset(p); p._btn = b; g.appendChild(b);
    });
    box.appendChild(g);
  });
}
function updatePresetUI(){
  PRESETS.forEach(c=>c.items.forEach(p=>p._btn.classList.toggle('active', p===activePreset)));
  $('presetCur').textContent = activePreset ? `目前：${activePreset.name}` : '目前：自訂情況';
  $('presetDesc').innerHTML = activePreset
    ? `<b style="color:var(--yellow)">${activePreset.name}</b>　${activePreset.desc}`
    : `<b style="color:var(--yellow)">自訂情況</b>　調整下方數值，觀察 s–t、v–t、a–t 三幅線圖怎樣一起改變。可以暫停在某一刻再拖動數值，比較不同情況。`;
}
function loadPreset(p){
  cfg = { mode:p.mode||'car', s0:p.s0, u:p.u,
          stages:p.stages.map(s=>({ a:s.a, dt:s.dt, setV:!!s.setV, v:s.v ?? 0 })) };
  activePreset = p; t = 0; playing = true;
  rebuild(true); renderEditor(); updatePresetUI();
}
function changed(){ if (activePreset){ activePreset = null; updatePresetUI(); } dirty = true; }

/* ================= 編輯器 ================= */
function paramRow(label, unit, val, min, max, step, onChange){
  const row = document.createElement('div'); row.className = 'prow';
  row.innerHTML = `<label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}"><input type="number" step="any"><span class="unit">${unit}</span>`;
  const [r, n] = row.querySelectorAll('input'); r.value = val; n.value = val;
  r.oninput = () => { n.value = r.value; onChange(+r.value); };
  n.oninput = () => { if (n.value !== '' && !isNaN(+n.value)){ r.value = n.value; onChange(+n.value); } };
  return row;
}
function renderEditor(){
  const ed = $('editor'); ed.innerHTML = '';
  const mr = document.createElement('div'); mr.className = 'modeRow';
  mr.innerHTML = `<span>動畫物體：</span>`;
  [['car','汽車（水平，正方向向右）'],['ball','小球（垂直，正方向向上）']].forEach(([m,txt])=>{
    const b = document.createElement('button'); b.textContent = txt; if (cfg.mode===m) b.classList.add('active');
    b.onclick = () => { cfg.mode = m; changed(); renderEditor(); }; mr.appendChild(b);
  });
  ed.appendChild(mr);

  const g = document.createElement('div'); g.className = 'egrid';
  g.appendChild(paramRow('初始位置 s₀', 'm', cfg.s0, -30, 30, 0.5, v=>{ cfg.s0 = v; changed(); }));
  g.appendChild(paramRow('初速度 u', 'm s⁻¹', cfg.u, -15, 15, 0.5, v=>{ cfg.u = v; changed(); }));
  ed.appendChild(g);

  const sw = document.createElement('div'); sw.className = 'stages';
  cfg.stages.forEach((st,i)=>{
    const c = document.createElement('div'); c.className = 'stage';
    const sh = document.createElement('div'); sh.className = 'sh';
    sh.innerHTML = `<b>階段 ${i+1}</b><span id="stR${i}"></span>`;
    if (cfg.stages.length > 1){
      const del = document.createElement('button'); del.textContent = '✕ 刪除'; del.style.padding = '2px 8px';
      del.onclick = () => { cfg.stages.splice(i,1); changed(); renderEditor(); }; sh.appendChild(del);
    }
    c.appendChild(sh);
    c.appendChild(paramRow('加速度 a', 'm s⁻²', st.a, -10, 10, 0.1, v=>{ st.a = v; changed(); }));
    c.appendChild(paramRow('經歷時間 Δt', 's', st.dt, 0.5, 20, 0.1, v=>{ st.dt = Math.max(0.1, v); changed(); }));
    if (i > 0){
      const ck = document.createElement('div'); ck.className = 'chk';
      ck.innerHTML = `<label><input type="checkbox" ${st.setV?'checked':''}> 此階段開始時，速度突然變為：</label>`;
      const vr = paramRow('新速度', 'm s⁻¹', st.v, -15, 15, 0.5, v=>{ st.v = v; changed(); });
      if (!st.setV) vr.classList.add('disabled');
      ck.querySelector('input').onchange = e => { st.setV = e.target.checked; vr.classList.toggle('disabled', !st.setV); changed(); };
      c.appendChild(ck); c.appendChild(vr);
    } else {
      const note = document.createElement('div'); note.className = 'chk'; note.style.color = 'var(--muted)';
      note.textContent = '階段 1 從初速度 u 開始；之後各階段的速度預設會接續上一階段。';
      c.appendChild(note);
    }
    sw.appendChild(c);
  });
  ed.appendChild(sw);

  const f = document.createElement('div'); f.className = 'edfoot';
  if (cfg.stages.length < 4){
    const add = document.createElement('button'); add.textContent = '＋ 加入階段';
    add.onclick = () => { cfg.stages.push({ a:0, dt:3, setV:false, v:0 }); changed(); renderEditor(); };
    f.appendChild(add);
  }
  const sp = document.createElement('span'); sp.id = 'totalT'; f.appendChild(sp);
  ed.appendChild(f);
  updateStageRanges();
}
function updateStageRanges(){
  motion.segs.forEach((g,i)=>{ const el = $('stR'+i); if (el) el.textContent = `t = ${fmtNum(+g.t0.toFixed(3))} – ${fmtNum(+g.t1.toFixed(3))} s`; });
  const tt = $('totalT'); if (tt) tt.textContent = `總時間 = ${motion.T.toFixed(2)} s（最多 4 個階段）`;
}

/* ================= 控制 ================= */
$('playBtn').onclick = () => { if (!playing && t >= motion.T - 1e-9) t = 0; playing = !playing; };
$('resetBtn').onclick = () => { t = 0; playing = false; };
$('timeSlider').oninput = e => { t = (+e.target.value)/1000*motion.T; playing = false; };
$('speedSel').onchange = e => speed = +e.target.value;
[['optTangent','tangent'],['optArea','area'],['optFull','full'],['optStrobe','strobe'],['optArrows','arrows']]
  .forEach(([id,k]) => $(id).onchange = e => opt[k] = e.target.checked);

$('viewReset').onclick = () => view.resetView();
let locked = false;
$('lockBtn').onclick = () => {
  locked = !locked;
  view.setInteractive(!locked);
  $('lockBtn').textContent = locked ? '🔒 已鎖定' : '🔓 可拖動';
  $('lockBtn').classList.toggle('active', locked);
};

window.addEventListener('keydown', e => {
  const tag = document.activeElement?.tagName;
  if (e.code === 'Space' && !['INPUT','SELECT','BUTTON','TEXTAREA'].includes(tag)){
    e.preventDefault(); $('playBtn').click();
  }
});

/* ================= 主迴圈 ================= */
let last = performance.now();
function loop(now){
  const dt = Math.min(0.05, (now-last)/1000); last = now;
  if (dirty){ rebuild(false); dirty = false; }
  if (playing){ t += dt*speed; if (t >= motion.T){ t = motion.T; playing = false; } }
  const st = stAt(t), ar = areasAt(smp, t, st);
  view.update(st, t, opt);
  const data = { t, st, motion, smp, R, cfg, opt };
  graphs.forEach(G => drawGraph(G, data));
  updateUI(st, ar);
  view.render();
  requestAnimationFrame(loop);
}

renderPresets();
loadPreset(PRESETS[1].items[0]);   // 預設：從靜止加快
requestAnimationFrame(loop);