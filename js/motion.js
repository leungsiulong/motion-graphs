/* ================= 運動模型與數學工具（純 JavaScript，不依賴 three.js） ================= */

export function niceStep(range, target){
  const raw = range/target, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw/mag;
  return (n<1.5?1:n<3?2:n<7?5:10)*mag;
}
export function niceRange(min, max){
  if (max-min < 1e-9){ min -= 1; max += 1; }
  const step = niceStep(max-min, 5);
  if (min<0 && -min < 0.03*step) min = 0;
  if (max>0 && max < 0.03*step) max = 0;
  if (max-min < 1e-9){ max = min + step; }
  return { lo: Math.floor(min/step+1e-9)*step, hi: Math.ceil(max/step-1e-9)*step, step };
}
export const fmtNum = x => String(+x.toFixed(6));
export function fs(x, d=2){ if (Math.abs(x) < 0.5*Math.pow(10,-d)) x = 0; const s = x.toFixed(d); return x>0 ? '+'+s : s; }
export function fu(x, d=2){ if (Math.abs(x) < 0.5*Math.pow(10,-d)) x = 0; return Math.abs(x).toFixed(d); }

export function buildMotion(c){
  const segs = []; let tt = 0, s = c.s0, v = c.u;
  c.stages.forEach((st,i)=>{
    const jump = i>0 && st.setV;
    if (jump) v = st.v;
    const dt = Math.max(0.1, st.dt);
    segs.push({ t0:tt, t1:tt+dt, s0:s, v0:v, a:st.a, jump });
    s = s + v*dt + 0.5*st.a*dt*dt; v = v + st.a*dt; tt += dt;
  });
  return { segs, T:tt };
}
export function valIn(g, tau, key){
  if (key==='s') return g.s0 + g.v0*tau + 0.5*g.a*tau*tau;
  if (key==='v') return g.v0 + g.a*tau;
  return g.a;
}
export function stateAt(motion, tq){
  const S = motion.segs; let idx = S.length-1;
  for (let i=0;i<S.length;i++){ if (tq < S[i].t1 || i===S.length-1){ idx=i; break; } }
  const g = S[idx], tau = Math.max(0, Math.min(tq, g.t1) - g.t0);
  return { s:valIn(g,tau,'s'), v:valIn(g,tau,'v'), a:g.a, idx };
}
export function sampleMotion(motion){
  const segPts = [], flat = []; let pos = 0, neg = 0;
  motion.segs.forEach(g=>{
    const n = Math.max(2, Math.ceil((g.t1-g.t0)/0.01)), pts = [];
    for (let k=0;k<=n;k++){
      const tau = (g.t1-g.t0)*k/n, s = valIn(g,tau,'s');
      if (flat.length){ const ds = s - flat[flat.length-1].s; if (ds>0) pos += ds; else neg += ds; }
      const p = { t:g.t0+tau, s, v:valIn(g,tau,'v'), a:g.a, pos, neg };
      pts.push(p); flat.push(p);
    }
    segPts.push(pts);
  });
  return { segPts, flat };
}
/** v–t 線圖下方的正 / 負面積及移動距離 */
export function areasAt(smp, tq, st){
  const F = smp.flat; let lo = 0, hi = F.length-1;
  while (lo<hi){ const m = (lo+hi+1)>>1; if (F[m].t <= tq) lo = m; else hi = m-1; }
  const p = F[lo], ds = st.s - p.s;
  let pos = p.pos, neg = p.neg; if (ds>0) pos += ds; else neg += ds;
  return { pos, neg, dist: pos - neg };
}
export function computeRanges(cfg, smp){
  let sMin=Math.min(0,cfg.s0), sMax=Math.max(0,cfg.s0), vMin=0, vMax=0, aMin=0, aMax=0;
  for (const p of smp.flat){
    sMin=Math.min(sMin,p.s); sMax=Math.max(sMax,p.s);
    vMin=Math.min(vMin,p.v); vMax=Math.max(vMax,p.v);
    aMin=Math.min(aMin,p.a); aMax=Math.max(aMax,p.a);
  }
  return { s:niceRange(sMin,sMax), v:niceRange(vMin,vMax), a:niceRange(aMin,aMax),
           sMin, sMax, sAbs:Math.max(Math.abs(sMin),Math.abs(sMax),1e-9),
           vAbs:Math.max(Math.abs(vMin),Math.abs(vMax)), aAbs:Math.max(Math.abs(aMin),Math.abs(aMax)) };
}
/** 自動選擇頻閃間隔（大約不多於 30 點） */
export function autoStrobeInterval(T){
  for (const d of [0.2,0.25,0.5,1,2,5]) if (T/d <= 30) return d;
  return 10;
}