/* ================= three.js 場景（動畫、相機、滑鼠／觸控控制、頻閃點） ================= */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { niceStep, fmtNum } from './motion.js';

const COL = { s:'#ffd166', v:'#5ee6d6', a:'#ff8fb1' };

/** 繪製解像度：最少 2 倍（普通螢幕亦會超取樣，邊緣更平滑），最多 3 倍 */
const renderScale = () => Math.min(3, Math.max(2, window.devicePixelRatio || 1));

function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x+r, y);
  ctx.arcTo(x+w, y, x+w, y+h, r); ctx.arcTo(x+w, y+h, x, y+h, r);
  ctx.arcTo(x, y+h, x, y, r);     ctx.arcTo(x, y, x+w, y, r);
  ctx.closePath();
}
function disposeObj(o){
  o.traverse(c=>{
    if (c.geometry && !c.isSprite) c.geometry.dispose();
    if (c.material){ (Array.isArray(c.material)?c.material:[c.material]).forEach(m=>{ if (m.map) m.map.dispose(); m.dispose(); }); }
  });
}

export class MotionScene {
  constructor(el){
    this.el = el;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
    r.setPixelRatio(renderScale());
    r.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(r.domElement);
    this.maxAniso = r.capabilities.getMaxAnisotropy();

    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c181c);
    scene.fog = new THREE.Fog(0x0c181c, 60, 170);
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
    scene.add(new THREE.HemisphereLight(0xcff6ff, 0x16262a, 1.0));
    const dl = new THREE.DirectionalLight(0xffffff, 1.3); dl.position.set(6,14,10); scene.add(dl);
    this.grid = new THREE.GridHelper(160, 80, 0x1f4048, 0x142a2f);
    this.grid.position.y = -0.4; scene.add(this.grid);

    /* 滑鼠：滾輪縮放、左鍵移動、右鍵（或 Shift＋左鍵）旋轉；觸控：單指移動、雙指縮放＋旋轉 */
    const c = this.controls = new OrbitControls(this.camera, r.domElement);
    c.enableDamping = true; c.dampingFactor = 0.12;
    c.screenSpacePanning = true;
    c.zoomToCursor = true;
    c.minDistance = 3; c.maxDistance = 90;
    c.mouseButtons = { LEFT:THREE.MOUSE.PAN, MIDDLE:THREE.MOUSE.DOLLY, RIGHT:THREE.MOUSE.ROTATE };
    c.touches = { ONE:THREE.TOUCH.PAN, TWO:THREE.TOUCH.DOLLY_ROTATE };
    c.addEventListener('start', () => { this.userMoved = true; });

    this.world = null; this.markerGroup = null; this.refs = {}; this.mode = null; this.R = null;
    this.mapS = s => s; this.worldL = 18; this.userMoved = false;

    new ResizeObserver(() => this.resize()).observe(el);
  }

  /* ---------- 相機 ---------- */
  resize(){
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.renderer.setPixelRatio(renderScale());
    this.renderer.setSize(w, h);
    this.camera.aspect = w/h; this.camera.updateProjectionMatrix();
    if (!this.userMoved) this.fitView();
  }
  fitView(){
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    const cam = this.camera, c = this.controls;
    cam.aspect = w/h; cam.updateProjectionMatrix();
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov/2));
    if (this.mode === 'ball'){
      const D = Math.max((this.worldL+3)/(2*tanH), 9/(2*tanH*cam.aspect));
      cam.position.set(0, 1.2, D); c.target.set(0, 0, 0);
      c.maxPolarAngle = Math.PI*0.85;
    } else {
      const D = Math.max((this.worldL+4.5)/(2*tanH*cam.aspect), 9);
      cam.position.set(0, D*0.36, D); c.target.set(0, 0.5, 0);
      c.maxPolarAngle = Math.PI*0.48;          // 不讓相機轉到地面以下
    }
    c.maxDistance = Math.max(90, cam.position.distanceTo(c.target)*2.5);
    c.update();
    this.userMoved = false;
  }
  resetView(){ this.fitView(); }
  setInteractive(on){
    this.controls.enabled = on;
    this.renderer.domElement.style.touchAction = on ? 'none' : 'pan-y';   // 鎖定時可在畫面上捲動頁面
  }
  render(){
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /* ---------- 高清文字標籤（永遠畫在最上層，不會被格線遮擋） ---------- */
  makeLabel(text, { color='#d8eef0', size=0.42, bold=false, bg=true } = {}){
    const fsz = 128, padX = bg ? fsz*0.38 : fsz*0.12, H = Math.ceil(fsz*(bg ? 1.45 : 1.25));
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    const font = `${bold?700:500} ${fsz}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`;
    ctx.font = font;
    const W = Math.ceil(ctx.measureText(text).width + padX*2);
    cv.width = W; cv.height = H;
    if (bg){
      ctx.fillStyle = 'rgba(7,16,19,0.84)'; roundRect(ctx, 0, 0, W, H, H*0.28); ctx.fill();
      ctx.strokeStyle = 'rgba(143,184,191,0.35)'; ctx.lineWidth = 4; roundRect(ctx, 2, 2, W-4, H-4, H*0.28-2); ctx.stroke();
    }
    ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color; ctx.fillText(text, W/2, H/2 + fsz*0.05);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true, depthTest:false, depthWrite:false }));
    sp.scale.set(size*W/H, size, 1);
    sp.renderOrder = 10;
    return sp;
  }

  _makeArrow(color){
    const mat = new THREE.MeshBasicMaterial({ color, side:THREE.DoubleSide });
    const sg = new THREE.CylinderGeometry(0.07,0.07,1,24); sg.translate(0,0.5,0); sg.rotateZ(-Math.PI/2);
    const hg = new THREE.ConeGeometry(0.2,1,32);          hg.translate(0,0.5,0); hg.rotateZ(-Math.PI/2);
    const shaft = new THREE.Mesh(sg, mat), head = new THREE.Mesh(hg, mat);
    const g = new THREE.Group(); g.add(shaft, head); g.userData = { shaft, head }; return g;
  }
  _setArrow(arrow, label, x, val, len, off, show){
    if (!show || len < 0.04){ arrow.visible = false; if (label) label.visible = false; return; }
    arrow.visible = true; if (label) label.visible = true;
    const d = Math.sign(val) || 1, hl = Math.min(0.42, len*0.45), sl = Math.max(0.001, len-hl);
    arrow.position.set(x, off.y, off.z);
    arrow.userData.shaft.scale.set(d*sl, 1, 1);
    arrow.userData.head.scale.set(d*hl, 1, 1);
    arrow.userData.head.position.x = d*sl;
    if (label) label.position.set(x + d*(len+0.4), off.y, off.z);
  }

  /* ---------- 建立場景 ---------- */
  build({ mode, R, resetView = false }){
    const modeChanged = mode !== this.mode;
    this.mode = mode; this.R = R;
    if (this.world){ this.scene.remove(this.world); disposeObj(this.world); }
    this.markerGroup = null;
    const world = this.world = new THREE.Group(); this.scene.add(world);
    const refs = this.refs = {};
    const vert = mode === 'ball';
    this.worldL = vert ? 11 : 18;
    let lo = R.sMin, hi = R.sMax;
    if (hi-lo < 4){ const c=(hi+lo)/2; lo=c-2; hi=c+2; }
    const k = this.worldL/(hi-lo), sc = (hi+lo)/2;
    const mapS = this.mapS = s => (s-sc)*k;
    const L = this.worldL;
    const step = niceStep(hi-lo, vert?7:9);
    const i0 = Math.ceil(lo/step - 1e-9), i1 = Math.floor(hi/step + 1e-9);

    if (!vert){
      this.grid.visible = true;
      const track = new THREE.Mesh(new THREE.BoxGeometry(L+4,0.14,3), new THREE.MeshStandardMaterial({ color:0x1b3439, roughness:.85 }));
      track.position.y = -0.07; world.add(track);
      const lane = new THREE.Mesh(new THREE.BoxGeometry(L+4,0.005,0.06), new THREE.MeshBasicMaterial({ color:0x3b6a72 }));
      lane.position.set(0,0.004,0); world.add(lane);
      for (let i=i0; i<=i1; i++){
        const v = i*step, x = mapS(v), zero = i===0;
        const tick = new THREE.Mesh(new THREE.BoxGeometry(zero?0.08:0.04,0.02,zero?3:0.55), new THREE.MeshBasicMaterial({ color: zero?0xffd166:0x8fb8bf }));
        tick.position.set(x,0.01,zero?0:1.22); world.add(tick);
        // 標籤放在格線（y = −0.4）之上，並位於跑道前方
        const lb = this.makeLabel(zero ? '0 m' : fmtNum(v)+' m', { color: zero?COL.s:'#cfe5e7', size:0.46, bold:zero });
        lb.position.set(x, 0.05, 2.05); world.add(lb);
      }
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,1.4,20), new THREE.MeshStandardMaterial({ color:0xffd166, emissive:0x553d00 }));
      post.position.set(mapS(0),0.7,-1.35); world.add(post);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.3,0.03), new THREE.MeshStandardMaterial({ color:0xffd166, emissive:0x553d00 }));
      flag.position.set(mapS(0)+0.25,1.25,-1.35); world.add(flag);
      const rl = this.makeLabel('參考點 s = 0', { color:COL.s, size:0.42, bold:true });
      rl.position.set(mapS(0), 1.85, -1.35); world.add(rl);

      const pa = this._makeArrow(0xffe14d); this._setArrow(pa, null, 0, 1, 1.6, {y:0,z:0}, true);
      pa.position.set(L/2-1.2, 0.08, -1.25); world.add(pa);
      const pl = this.makeLabel('+ 正方向', { color:'#ffe14d', size:0.48, bold:true });
      pl.position.set(L/2-0.4, 0.65, -1.25); world.add(pl);

      const car = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.7,0.45,0.95), new THREE.MeshStandardMaterial({ color:0xff9f43, roughness:.45, metalness:.1 }));
      body.position.y = 0.47; car.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.9,0.38,0.82), new THREE.MeshStandardMaterial({ color:0x2a4a55, roughness:.2, metalness:.3 }));
      cab.position.set(-0.12,0.88,0); car.add(cab);
      [0.3,-0.3].forEach(z=>{
        const hlm = new THREE.Mesh(new THREE.BoxGeometry(0.04,0.1,0.18), new THREE.MeshBasicMaterial({ color:0xfff3b0 }));
        hlm.position.set(0.86,0.5,z); car.add(hlm);
      });
      const wheels = [];
      const wg = new THREE.CylinderGeometry(0.24,0.24,0.16,40); wg.rotateX(Math.PI/2);
      const wm = new THREE.MeshStandardMaterial({ color:0x111618, roughness:.9 });
      const sm = new THREE.MeshBasicMaterial({ color:0xcfd8da });
      [[0.55,0.5],[0.55,-0.5],[-0.55,0.5],[-0.55,-0.5]].forEach(([x,z])=>{
        const w = new THREE.Mesh(wg, wm); w.position.set(x,0.24,z);
        w.add(new THREE.Mesh(new THREE.BoxGeometry(0.36,0.05,0.17), sm));
        car.add(w); wheels.push(w);
      });
      world.add(car); refs.car = car; refs.wheels = wheels;
      refs.vOff = { y:1.65, z:0 }; refs.aOff = { y:2.35, z:0 };
      refs.markerOff = { y:0.14, z:1.0 };
      refs.vMax = 3.4; refs.aMax = 2.6;
    } else {
      this.grid.visible = false;
      world.rotation.z = Math.PI/2;           // 本地 x 軸 → 世界 y 軸（向上）
      const pole = new THREE.Mesh(new THREE.BoxGeometry(L+2,0.18,0.18), new THREE.MeshStandardMaterial({ color:0x2a4a52 }));
      pole.position.set(0,0,-0.8); world.add(pole);
      for (let i=i0; i<=i1; i++){
        const v = i*step, x = mapS(v), zero = i===0;
        const tick = new THREE.Mesh(new THREE.BoxGeometry(zero?0.07:0.04, zero?4.2:0.5, 0.04), new THREE.MeshBasicMaterial({ color: zero?0xffd166:0x8fb8bf }));
        tick.position.set(x, zero?0.3:1.55, -0.6); world.add(tick);
        const lb = this.makeLabel(zero ? '0 m（參考點）' : fmtNum(v)+' m', { color: zero?COL.s:'#cfe5e7', size:0.44, bold:zero });
        lb.position.set(x, zero?3.5:2.5, -0.6); world.add(lb);
      }
      const gS = Math.min(0, R.sMin);
      const ground = new THREE.Mesh(new THREE.BoxGeometry(0.12,9,5), new THREE.MeshStandardMaterial({ color:0x24443f, roughness:.9 }));
      ground.position.set(mapS(gS)-0.45-0.06, 0, 0); world.add(ground);
      const pa = this._makeArrow(0xffe14d); this._setArrow(pa, null, 0, 1, 1.6, {y:0,z:0}, true);
      pa.position.set(L/2-1.8, -3.0, 0); world.add(pa);
      const pl = this.makeLabel('+ 正方向', { color:'#ffe14d', size:0.48, bold:true });
      pl.position.set(L/2-2.4, -3.0, 0); world.add(pl);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.45,48,32), new THREE.MeshStandardMaterial({ color:0xff9f43, roughness:.35, emissive:0x2a1200 }));
      world.add(ball); refs.ball = ball;
      refs.vOff = { y:-1.25, z:0 }; refs.aOff = { y:-2.05, z:0 };
      refs.markerOff = { y:0.95, z:0 };
      refs.vMax = 3.0; refs.aMax = 2.4;
    }

    refs.vArrow = this._makeArrow(0x5ee6d6); refs.aArrow = this._makeArrow(0xff8fb1);
    refs.vLabel = this.makeLabel('v', { color:COL.v, size:0.6, bold:true, bg:false });
    refs.aLabel = this.makeLabel('a', { color:COL.a, size:0.6, bold:true, bg:false });
    world.add(refs.vArrow, refs.aArrow, refs.vLabel, refs.aLabel);

    if (resetView || modeChanged || !this.userMoved) this.fitView();
  }

  /* ---------- 頻閃點（可單獨重建，不用重建整個場景） ---------- */
  buildMarkers(motion, dT, stateAt){
    if (!this.world) return;
    if (this.markerGroup){ this.world.remove(this.markerGroup); disposeObj(this.markerGroup); }
    const g = this.markerGroup = new THREE.Group(); this.world.add(g);
    const geo  = new THREE.SphereGeometry(0.14, 20, 14);
    const mPos  = new THREE.MeshBasicMaterial({ color:0x5ee6d6, transparent:true, opacity:.85 });
    const mNeg  = new THREE.MeshBasicMaterial({ color:0xff9f5a, transparent:true, opacity:.85 });
    const mZero = new THREE.MeshBasicMaterial({ color:0xcfd8da, transparent:true, opacity:.85 });
    const off = this.refs.markerOff;
    for (let i=0; i*dT <= motion.T + 1e-9; i++){
      const tt = i*dT, st = stateAt(Math.min(tt, motion.T));
      const m = new THREE.Mesh(geo, Math.abs(st.v) < 0.005 ? mZero : (st.v > 0 ? mPos : mNeg));
      m.position.set(this.mapS(st.s), off.y, off.z);
      m.userData.t = tt; g.add(m);
    }
  }

  /* ---------- 每格更新 ---------- */
  update(st, t, opt){
    const r = this.refs, R = this.R; if (!r.vArrow) return;
    const x = this.mapS(st.s);
    if (r.car){ r.car.position.x = x; r.wheels.forEach(w => w.rotation.z = -x/0.24); }
    if (r.ball) r.ball.position.x = x;
    this._setArrow(r.vArrow, r.vLabel, x, st.v, R.vAbs>1e-9 ? Math.abs(st.v)/R.vAbs*r.vMax : 0, r.vOff, opt.arrows);
    this._setArrow(r.aArrow, r.aLabel, x, st.a, R.aAbs>1e-9 ? Math.abs(st.a)/R.aAbs*r.aMax : 0, r.aOff, opt.arrows);
    if (this.markerGroup) for (const m of this.markerGroup.children) m.visible = opt.strobe && m.userData.t <= t + 1e-9;
  }
}