/* ================= s–t / v–t / a–t 線圖（Canvas 2D） ================= */
import { niceStep, fmtNum, fs, valIn } from './motion.js';

export const COL = { s:'#ffd166', v:'#5ee6d6', a:'#ff8fb1', neg:'#ff9f5a' };

function hexA(hex, a){ const n = parseInt(hex.slice(1),16); return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`; }

function setupCanvas(G){
  const r = G.cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 3);
  G.cv.width = Math.max(1, Math.round(r.width*dpr)); G.cv.height = Math.max(1, Math.round(r.height*dpr));
  G.ctx = G.cv.getContext('2d'); G.ctx.setTransform(dpr,0,0,dpr,0,0); G.w = r.width; G.h = r.height;
}

export function initGraphs(){
  const graphs = [
    { key:'s', cv:document.getElementById('cvS'), color:COL.s, ylab:'s / m',      tangentKey:'v' },
    { key:'v', cv:document.getElementById('cvV'), color:COL.v, ylab:'v / m s⁻¹',  tangentKey:'a', area:true, aUnit:'m' },
    { key:'a', cv:document.getElementById('cvA'), color:COL.a, ylab:'a / m s⁻²' },   // a–t：不顯示面積
  ];
  graphs.forEach(G => { setupCanvas(G); new ResizeObserver(() => setupCanvas(G)).observe(G.cv); });
  return graphs;
}

export function drawGraph(G, D){
  const { t, st, motion, smp, R, cfg, opt } = D;
  const ctx = G.ctx, w = G.w, h = G.h; if (!ctx || w < 20) return;
  ctx.clearRect(0,0,w,h);
  const narrow = w < 340;
  const P = { l: narrow?46:54, r:14, t:22, b:36 }, pw = w-P.l-P.r, ph = h-P.t-P.b;
  const T = motion.T, rg = R[G.key], key = G.key;
  const X = tt => P.l + tt/T*pw, Y = v => P.t + (rg.hi-v)/(rg.hi-rg.lo)*ph;
  ctx.font = '11px Consolas, monospace'; ctx.lineWidth = 1;

  // 網格與刻度
  const xs = niceStep(T, narrow ? 4 : 6);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (let i=0; i*xs <= T+1e-9; i++){
    const tt = i*xs, x = X(tt);
    ctx.strokeStyle = '#173238'; ctx.beginPath(); ctx.moveTo(x,P.t); ctx.lineTo(x,P.t+ph); ctx.stroke();
    ctx.fillStyle = '#8fb1b6'; ctx.fillText(fmtNum(tt), x, P.t+ph+5);
  }
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  const ny = Math.round((rg.hi-rg.lo)/rg.step);
  for (let i=0; i<=ny; i++){
    const v = rg.lo + i*rg.step, y = Y(v);
    ctx.strokeStyle = '#173238'; ctx.beginPath(); ctx.moveTo(P.l,y); ctx.lineTo(P.l+pw,y); ctx.stroke();
    ctx.fillStyle = '#8fb1b6'; ctx.fillText(fmtNum(v), P.l-6, y);
  }
  // 階段分界
  ctx.save(); ctx.setLineDash([2,4]); ctx.strokeStyle = 'rgba(255,225,77,.25)';
  motion.segs.forEach((g,i)=>{ if (i>0){ const x = X(g.t0); ctx.beginPath(); ctx.moveTo(x,P.t); ctx.lineTo(x,P.t+ph); ctx.stroke(); } });
  ctx.restore();
  // 軸
  ctx.strokeStyle = '#8fb1b6'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(P.l, Y(0)); ctx.lineTo(P.l+pw, Y(0)); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(P.l, P.t); ctx.lineTo(P.l, P.t+ph); ctx.stroke();
  ctx.fillStyle = '#cfe5e7'; ctx.font = 'italic 12px "Noto Sans TC",sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(G.ylab, 6, P.t-6);
  ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText('t / s', P.l+pw, P.t+ph+20);

  // 曲線路徑（逐段）
  const buildPath = (tc, closeArea) => {
    const path = new Path2D();
    if (closeArea) path.moveTo(X(0), Y(0));
    motion.segs.forEach((g,i)=>{
      if (g.t0 > tc + 1e-12) return;
      const pts = smp.segPts[i]; let started = closeArea;
      for (const p of pts){
        if (p.t > tc) break;
        const x = X(p.t), y = Y(p[key]);
        if (!started){ path.moveTo(x,y); started = true; } else path.lineTo(x,y);
      }
      if (tc < g.t1){ const v = valIn(g, tc-g.t0, key); if (!started) path.moveTo(X(tc),Y(v)); else path.lineTo(X(tc), Y(v)); }
    });
    if (closeArea){ path.lineTo(X(tc), Y(0)); path.closePath(); }
    return path;
  };
  const drawJumps = (tc, alpha) => {
    ctx.save(); ctx.setLineDash([4,4]); ctx.strokeStyle = hexA(G.color, alpha*0.8); ctx.lineWidth = 1.5;
    motion.segs.forEach((g,i)=>{
      if (i===0 || g.t0 > tc + 1e-12) return;
      const pg = motion.segs[i-1], v1 = valIn(pg, pg.t1-pg.t0, key), v2 = valIn(g, 0, key);
      if (Math.abs(v1-v2) > 1e-9){ ctx.beginPath(); ctx.moveTo(X(g.t0),Y(v1)); ctx.lineTo(X(g.t0),Y(v2)); ctx.stroke(); }
    });
    ctx.restore();
  };

  // 面積（只限 v–t 線圖）
  if (G.area && opt.area && t > 0){
    const path = buildPath(t, true), y0 = Y(0);
    ctx.save(); ctx.beginPath(); ctx.rect(P.l, P.t, pw, Math.max(0,y0-P.t)); ctx.clip();
    ctx.fillStyle = hexA(G.color, 0.22); ctx.fill(path); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(P.l, y0, pw, Math.max(0,P.t+ph-y0)); ctx.clip();
    ctx.fillStyle = hexA(COL.neg, 0.25); ctx.fill(path); ctx.restore();
  }
  // 完整預覽
  if (opt.full){
    ctx.save(); ctx.globalAlpha = 0.25; ctx.strokeStyle = G.color; ctx.lineWidth = 2;
    ctx.stroke(buildPath(T, false)); ctx.restore(); drawJumps(T, 0.3);
  }
  // 已走過的曲線
  ctx.save(); ctx.strokeStyle = G.color; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
  ctx.shadowColor = G.color; ctx.shadowBlur = 6; ctx.stroke(buildPath(t, false)); ctx.restore();
  drawJumps(t, 1);

  const val = st[key], px = X(t), py = Y(val);
  // 目前時刻
  ctx.save(); ctx.setLineDash([3,4]); ctx.strokeStyle = 'rgba(255,255,255,.28)';
  ctx.beginPath(); ctx.moveTo(px,P.t); ctx.lineTo(px,P.t+ph); ctx.stroke(); ctx.restore();

  // 切線
  if (G.tangentKey && opt.tangent){
    const m = st[G.tangentKey], kx = pw/T, ky = ph/(rg.hi-rg.lo);
    let dx = kx, dy = -m*ky; const len = Math.hypot(dx,dy); dx/=len; dy/=len;
    const tl = narrow ? 55 : 75;
    ctx.save(); ctx.beginPath(); ctx.rect(P.l,P.t,pw,ph); ctx.clip();
    ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = .85; ctx.lineWidth = 1.6; ctx.setLineDash([7,4]);
    ctx.beginPath(); ctx.moveTo(px-dx*tl, py-dy*tl); ctx.lineTo(px+dx*tl, py+dy*tl); ctx.stroke(); ctx.restore();
    ctx.fillStyle = G.tangentKey==='v' ? COL.v : COL.a;
    ctx.font = 'bold 12px "Noto Sans TC",sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText(`斜率 = ${fs(m)} ${G.tangentKey==='v'?'(= v)':'(= a)'}`, P.l+pw-4, P.t+2);
  }
  // 面積數值（v–t：面積 = 位移）
  if (G.area && opt.area){
    ctx.fillStyle = COL.s; ctx.font = 'bold 12px "Noto Sans TC",sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(`面積 = ${fs(st.s - cfg.s0)} ${G.aUnit}`, P.l+6, P.t + (narrow ? 18 : 2));
  }
  // 點
  ctx.save(); ctx.fillStyle = '#fff'; ctx.shadowColor = G.color; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI*2); ctx.fill(); ctx.restore();
  ctx.fillStyle = G.color; ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI*2); ctx.fill();
  ctx.font = 'bold 12px Consolas, monospace'; ctx.textBaseline = 'bottom';
  const lbl = `${key} = ${fs(val)}`, right = px > P.l + pw - 90;
  ctx.textAlign = right ? 'right' : 'left'; ctx.fillStyle = G.color;
  ctx.fillText(lbl, px + (right?-8:8), py - 6);
}