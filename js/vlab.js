/* =========================================================
 * 虛擬水溶液實驗室（自由探究，不計分）
 * Canvas 粒子模擬：溶解／飽和／加熱蒸發再結晶／指示劑擴散／
 * 酸鹼中和產生 CO2 氣泡／pH 計／導電 LED
 *
 * 模型與資料（教學簡化）：
 *  溶解度 g/100 g 水（線性內插）：
 *    食鹽 NaCl   0°C 35.7、20°C 35.9、40°C 36.4、60°C 37.1、80°C 38.0、100°C 39.2
 *    蔗糖        0°C 179、20°C 204、40°C 238、60°C 287、80°C 362、100°C 487
 *    小蘇打 NaHCO3 0°C 6.9、20°C 9.6、40°C 12.7、60°C 16.4（>60°C 以 16.4 計）
 *  白醋：醋酸約 0.83 mol/L（pKa 4.76）；檸檬汁：以檸檬酸當量約 0.9 eq/L（pKa 3.1）
 *  石灰水：Ca(OH)2 飽和約 0.04 eq/L（pH 約 12.4）
 *  小蘇打 84 g/mol，與酸 1:1 反應產生 CO2。
 * ========================================================= */
const VirtualLab = (() => {
  const SOL = {
    salt: [[0, 35.7], [20, 35.9], [40, 36.4], [60, 37.1], [80, 38.0], [100, 39.2]],
    sugar: [[0, 179], [20, 204], [40, 238], [60, 287], [80, 362], [100, 487]],
    soda: [[0, 6.9], [20, 9.6], [40, 12.7], [60, 16.4], [100, 16.4]]
  };
  const interp = (tab, t) => { for (let i = 1; i < tab.length; i++) if (t <= tab[i][0]) { const [a, b] = [tab[i - 1], tab[i]]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); } return tab[tab.length - 1][1]; };
  const NAMES = { salt: '食鹽', sugar: '砂糖', soda: '小蘇打' };

  function cabbageRGB(ph) {
    const stops = [[1, [220, 20, 60]], [3, [236, 72, 153]], [5, [192, 80, 190]], [7, [124, 58, 237]], [8.3, [37, 99, 235]], [10, [13, 148, 136]], [12, [101, 163, 13]], [13.5, [202, 202, 40]]];
    if (ph <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) if (ph <= stops[i][0]) {
      const [p0, c0] = stops[i - 1], [p1, c1] = stops[i], f = (ph - p0) / (p1 - p0);
      return c0.map((v, k) => Math.round(v + (c1[k] - v) * f));
    }
    return stops[stops.length - 1][1];
  }
  const cabbageName = ph => ph < 3 ? '紅色' : ph < 6 ? '粉紅色' : ph < 7.6 ? '紫色' : ph < 9 ? '藍色' : ph < 11.5 ? '藍綠色' : '黃綠色';

  function mount(root) {
    root.innerHTML = `
    <div class="vlab">
      <div class="vlab-head">
        <a class="back" href="#">← 回首頁</a>
        <h1>🌟 虛擬水溶液實驗室</h1>
        <p class="muted">自由加入物質、攪拌、加熱、滴指示劑、測導電，觀察真實比例的變化。（不計分）</p>
      </div>
      <div class="vlab-grid">
        <div class="vlab-stage">
          <canvas id="vl-canvas" aria-label="虛擬燒杯模擬畫面"></canvas>
          <div class="vl-hud">
            <div class="hud-i"><span>🌡️ 水溫</span><b id="h-temp">20°C</b></div>
            <div class="hud-i"><span>💧 水量</span><b id="h-vol">100 mL</b></div>
            <div class="hud-i" id="hud-ph" hidden><span>pH 計</span><b id="h-ph">7.0</b></div>
            <div class="hud-i"><span>沉澱／未溶</span><b id="h-un">0 g</b></div>
          </div>
          <div class="vl-msg" id="vl-msg" aria-live="polite">一杯 100 mL、20°C 的清水，開始實驗吧！</div>
        </div>
        <div class="vlab-panel">
          <div class="vp-sec">
            <h3>① 加入固體（每次）</h3>
            <div class="vp-row">
              <button class="vbtn" data-add="salt" data-g="10">🧂 食鹽 10 g</button>
              <button class="vbtn" data-add="sugar" data-g="50">🍬 砂糖 50 g</button>
              <button class="vbtn" data-add="soda" data-g="2">🥄 小蘇打 2 g</button>
            </div>
          </div>
          <div class="vp-sec">
            <h3>② 加入液體</h3>
            <div class="vp-row">
              <button class="vbtn" data-liq="vinegar" data-ml="5">🍶 白醋 5 mL</button>
              <button class="vbtn" data-liq="lemon" data-ml="5">🍋 檸檬汁 5 mL</button>
              <button class="vbtn" data-liq="lime" data-ml="10">🥛 石灰水 10 mL</button>
              <button class="vbtn" data-liq="water" data-ml="20">💧 清水 20 mL</button>
            </div>
          </div>
          <div class="vp-sec">
            <h3>③ 操作</h3>
            <div class="vp-row">
              <button class="vbtn" id="vl-stir">🥢 按住攪拌</button>
              <button class="vbtn" data-ind="cabbage">🟣 滴紫色高麗菜汁</button>
              <button class="vbtn" data-paper="red">🟥 紅色石蕊試紙</button>
              <button class="vbtn" data-paper="blue">🟦 藍色石蕊試紙</button>
            </div>
            <label class="vslider">🔥 加熱板目標溫度 <b id="t-val">20°C（關）</b>
              <input type="range" id="vl-heat" min="20" max="100" step="5" value="20">
            </label>
            <div class="vp-row toggles">
              <label class="tg"><input type="checkbox" id="vl-probe"> 💡 放入導電電極</label>
              <label class="tg"><input type="checkbox" id="vl-phm"> 📟 放入 pH 計</label>
              <label class="tg"><input type="checkbox" id="vl-fast"> ⏩ 時間快轉</label>
            </div>
            <button class="vbtn danger" id="vl-reset">↺ 倒掉，換一杯清水</button>
          </div>
          <div class="vp-sec">
            <h3>🎯 實驗任務</h3>
            <ul class="missions" id="missions"></ul>
          </div>
          <div class="vp-sec">
            <h3>📒 燒杯內容物</h3>
            <div id="vl-contents" class="contents"></div>
          </div>
        </div>
      </div>
    </div>`;

    /* ---------------- 狀態 ---------------- */
    const S = {
      water: 100, temp: 20, target: 20,
      solid: { salt: 0, sugar: 0, soda: 0 },      // 未溶解 g
      diss: { salt: 0, sugar: 0, soda: 0 },       // 已溶解 g
      acid: { vinegar: 0, lemon: 0 },             // 剩餘酸當量 mol
      acetate: 0, citrate: 0, base: 0,            // 共軛鹼、強鹼當量
      cabbage: 0, mix: 1,                         // 指示劑量、混合程度 0~1
      stirring: false, probe: false, phm: false, fast: false,
      paper: null, paperT: 0, co2: 0,
      log: [], done: new Set()
    };
    const MISSIONS = [
      ['sat', '讓食鹽水「飽和」：杯底出現溶不掉的食鹽'],
      ['heatsugar', '利用加熱，讓原本溶不掉的砂糖繼續溶解'],
      ['recryst', '加熱到 100°C 讓水蒸發，看到結晶重新出現'],
      ['purple', '用酸鹼中和，讓高麗菜汁回到「紫色」（接近中性）'],
      ['co2', '讓白醋與小蘇打反應，產生大量氣泡'],
      ['led', '讓 LED 燈「明亮」：找出最容易導電的水溶液'],
      ['sugarled', '證明糖水不易導電：只有糖水時 LED 不亮']
    ];

    const $ = s => root.querySelector(s);
    const cv = $('#vl-canvas'), ctx = cv.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    function resize() {
      const r = cv.parentElement.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = Math.max(320, Math.min(r.width * 0.9, 560));
      cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    const ro = new ResizeObserver(resize); ro.observe(cv.parentElement);

    /* ---------------- 幾何 ---------------- */
    const geo = () => {
      const bw = Math.min(W * 0.56, 300), bh = H * 0.62, bx = (W - bw) / 2, by = H * 0.2;
      const cap = 250; // 燒杯滿刻度 mL
      const lvl = by + bh - (bh * Math.min(S.water, cap) / cap);
      return { bx, by, bw, bh, lvl, bottom: by + bh };
    };
    
    /* ---------------- 粒子 ---------------- */
    const crystals = [], ions = [], bubbles = [], steam = [], drops = [];
    function spawnCrystal(type, grams) {
      const n = Math.min(60, Math.max(3, Math.round(grams * (type === 'sugar' ? 0.6 : type === 'soda' ? 3 : 2.2))));
      const g = geo();
      for (let i = 0; i < n; i++) crystals.push({ type, x: g.bx + g.bw * (0.3 + Math.random() * 0.4), y: g.by - 30 - Math.random() * 40, vy: 0, vx: (Math.random() - .5) * 0.6, s: type === 'sugar' ? 4.2 : 3.2, m: grams / n, rot: Math.random() * 6 });
    }
    function spawnIons(type, k) {
      const g = geo();
      for (let i = 0; i < k && ions.length < 900; i++) ions.push({ type, x: g.bx + 10 + Math.random() * (g.bw - 20), y: g.lvl + 8 + Math.random() * (g.bottom - g.lvl - 16), vx: 0, vy: 0, life: 1 });
    }
    function dropRain(color, k = 18) {
      const g = geo();
      for (let i = 0; i < k; i++) drops.push({ x: g.bx + g.bw * (0.42 + Math.random() * .16), y: g.by - 40 - i * 6, vy: 2 + Math.random(), color });
    }

    /* ---------------- 化學計算 ---------------- */
    function pH() {
      const L = (S.water) / 1000;
      const HA = S.acid.vinegar / L, A = S.acetate / L, HC = S.acid.lemon / L, C = S.citrate / L, OH = S.base / L;
      const bic = S.diss.soda / 84 / L;
      if (OH > 1e-5) return Math.min(13, 14 + Math.log10(OH));
      if (HC > 1e-6) return C > 1e-6 ? Math.min(7.2, 3.1 + Math.log10(C / HC)) : 0.5 * (3.1 - Math.log10(HC));
      if (HA > 1e-6) return A > 1e-6 ? Math.min(7.2, Math.max(2.4, 4.76 + Math.log10(A / HA))) : 0.5 * (4.76 - Math.log10(HA));
      if (bic > 1e-5) return 8.3;
      if (A > 1e-6 || C > 1e-6) return 7.2;
      return 7.0;
    }
    function conductance() {
      const L = S.water / 1000;
      const ion = (S.diss.salt / 58.4) * 2 + (S.diss.soda / 84) * 1.4 + S.acetate * 1.2 + S.citrate * 1.2 + S.base * 2.5 + S.acid.vinegar * 0.012 + S.acid.lemon * 0.06;
      return ion / L; // 約為離子濃度
    }
    const ledLevel = () => { const c = conductance(); return c < 0.004 ? 0 : Math.min(1, 1 - Math.exp(-c * 6)); };

    /* ---------------- 互動 ---------------- */
    const msg = (t) => { $('#vl-msg').innerHTML = t; };
    root.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.add, g = Number(b.dataset.g);
      S.solid[t] += g; spawnCrystal(t, g); msg(`加入 ${NAMES[t]} ${g} g，試試攪拌讓它溶解得更快。`);
    }));
    root.querySelectorAll('[data-liq]').forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.liq, ml = Number(b.dataset.ml);
      S.water += ml; S.mix = Math.min(S.mix, 0.35);
      if (t === 'vinegar') { S.acid.vinegar += ml * 0.00083; dropRain('rgba(255,255,230,.9)'); }
      if (t === 'lemon') { S.acid.lemon += ml * 0.0009; dropRain('rgba(253,240,150,.95)'); }
      if (t === 'lime') { S.base += ml * 0.00004; dropRain('rgba(240,248,255,.95)'); }
      if (t === 'water') dropRain('rgba(190,230,255,.9)');
      neutralize();
      msg(`加入${b.textContent.replace(/^\S+\s/, '')}。`);
    }));
    root.querySelector('[data-ind]').addEventListener('click', () => { S.cabbage += 1; S.mix = Math.min(S.mix, 0.15); dropRain('rgba(124,58,237,.95)', 24); msg('滴入紫色高麗菜汁，觀察它在水中擴散與變色！'); });
    root.querySelectorAll('[data-paper]').forEach(b => b.addEventListener('click', () => { S.paper = b.dataset.paper; S.paperT = 0; }));
    const stir = $('#vl-stir');
    const on = () => { S.stirring = true; stir.classList.add('on'); }, off = () => { S.stirring = false; stir.classList.remove('on'); };
    stir.addEventListener('pointerdown', e => { e.preventDefault(); on(); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => stir.addEventListener(ev, off));
    stir.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); on(); } });
    stir.addEventListener('keyup', off);
    const heat = $('#vl-heat');
    heat.addEventListener('input', () => { S.target = Number(heat.value); $('#t-val').textContent = S.target <= 20 ? '20°C（關）' : `${S.target}°C`; });
    $('#vl-probe').addEventListener('change', e => S.probe = e.target.checked);
    $('#vl-phm').addEventListener('change', e => { S.phm = e.target.checked; $('#hud-ph').hidden = !S.phm; });
    $('#vl-fast').addEventListener('change', e => S.fast = e.target.checked);
    $('#vl-reset').addEventListener('click', () => {
      Object.assign(S, { water: 100, temp: 20, solid: { salt: 0, sugar: 0, soda: 0 }, diss: { salt: 0, sugar: 0, soda: 0 }, acid: { vinegar: 0, lemon: 0 }, acetate: 0, citrate: 0, base: 0, cabbage: 0, mix: 1, paper: null, co2: 0 });
      crystals.length = ions.length = bubbles.length = steam.length = drops.length = 0;
      msg('換了一杯 100 mL 的清水。');
    });

    function neutralize() {
      // 強鹼先中和
      for (const k of ['lemon', 'vinegar']) {
        const r = Math.min(S.base, S.acid[k]); S.base -= r; S.acid[k] -= r;
        if (k === 'lemon') S.citrate += r; else S.acetate += r;
      }
    }

    /* ---------------- 物理更新 ---------------- */
    let last = performance.now(), raf = 0, statT = 0;
    function step(dt) {
      const g = geo();
      // 溫度
      const tgt = S.target <= 20 ? 20 : S.target;
      S.temp += (tgt - S.temp) * (1 - Math.exp(-dt * 0.25));
      // 蒸發
      if (S.temp > 98.5 && S.water > 15) { const ev = dt * 1.2; S.water = Math.max(15, S.water - ev); if (Math.random() < 0.5) steam.push({ x: g.bx + Math.random() * g.bw, y: g.lvl, a: .6, r: 6 + Math.random() * 8 }); }
      else if (S.temp > 60 && Math.random() < (S.temp - 60) / 200) steam.push({ x: g.bx + Math.random() * g.bw, y: g.lvl, a: .35, r: 5 + Math.random() * 6 });
      // 沸騰氣泡
      if (S.temp > 98.5 && Math.random() < 0.6) bubbles.push({ x: g.bx + 10 + Math.random() * (g.bw - 20), y: g.bottom - 4, r: 2 + Math.random() * 4, vy: 0, steam: true });

      // 溶解／再結晶
      const stirF = S.stirring ? 4 : 1, tF = 1 + (S.temp - 20) / 30;
      for (const t of ['salt', 'sugar', 'soda']) {
        const cap = interp(SOL[t], S.temp) * S.water / 100;
        if (S.solid[t] > 0 && S.diss[t] < cap) {
          const settled = crystals.some(c => c.type === t && c.y > g.lvl);
          if (settled) {
            const rate = Math.min(S.solid[t], cap - S.diss[t], dt * 2.2 * stirF * tF * (t === 'sugar' ? 4 : t === 'soda' ? 0.4 : 1));
            S.solid[t] -= rate; S.diss[t] += rate;
            if (Math.random() < rate * 3) spawnIons(t, 2);
          }
        } else if (S.diss[t] > cap + 0.05) { // 過飽和 → 析出
          const out = Math.min(S.diss[t] - cap, dt * 2);
          S.diss[t] -= out; S.solid[t] += out;
          if (Math.random() < out * 2) { crystals.push({ type: t, x: g.bx + 15 + Math.random() * (g.bw - 30), y: g.lvl + 10 + Math.random() * 20, vy: 0, vx: 0, s: 3.4, m: 0.2, rot: Math.random() * 6, grown: true }); }
        }
      }
      // 小蘇打與酸反應 → CO2
      const sodaMol = S.diss.soda / 84;
      for (const k of ['lemon', 'vinegar']) {
        if (S.acid[k] > 1e-7 && sodaMol > 1e-7) {
          const r = Math.min(S.acid[k], S.diss.soda / 84, dt * 0.004 * stirF);
          S.acid[k] -= r; S.diss.soda -= r * 84; if (k === 'lemon') S.citrate += r; else S.acetate += r;
          S.co2 += r;
          const nb = Math.min(8, r * 6000);
          for (let i = 0; i < nb; i++) bubbles.push({ x: g.bx + 10 + Math.random() * (g.bw - 20), y: g.bottom - 6 - Math.random() * 20, r: 1.5 + Math.random() * 3, vy: 0 });
        }
      }
      // 未溶小蘇打遇酸直接反應（強烈冒泡）
      for (const k of ['lemon', 'vinegar']) {
        if (S.acid[k] > 1e-7 && S.solid.soda > 0) {
          const r = Math.min(S.acid[k], S.solid.soda / 84, dt * 0.01 * stirF);
          S.acid[k] -= r; S.solid.soda -= r * 84; if (k === 'lemon') S.citrate += r; else S.acetate += r; S.co2 += r;
          for (let i = 0; i < Math.min(14, r * 8000); i++) bubbles.push({ x: g.bx + g.bw * (.3 + Math.random() * .4), y: g.bottom - 6, r: 2 + Math.random() * 3.5, vy: 0 });
        }
      }
      // 混合
      S.mix = Math.min(1, S.mix + dt * (S.stirring ? 0.9 : 0.12) * (1 + (S.temp - 20) / 60));
      if (S.paper) S.paperT = Math.min(1, S.paperT + dt * 1.5);

      // 晶體
      const solidTot = (t) => S.solid[t];
      for (let i = crystals.length - 1; i >= 0; i--) {
        const c = crystals[i];
        if (c.y < g.lvl) { c.vy += 0.35; } else { c.vy = c.vy * 0.85 + 0.06; if (S.stirring) { c.vx += (Math.random() - .5) * 0.8; c.vy -= Math.random() * 0.25; } }
        c.y += c.vy * dt * 60 * 0.5; c.x += c.vx * dt * 60 * 0.5; c.vx *= 0.95; c.rot += c.vx * 0.05;
        const floor = g.bottom - c.s - 2 - (i % 6) * 1.2;
        if (c.y > floor) { c.y = floor; c.vy = 0; }
        c.x = Math.max(g.bx + 8, Math.min(g.bx + g.bw - 8, c.x));
      }
      // 依剩餘未溶量刪減晶體
      for (const t of ['salt', 'sugar', 'soda']) {
        const want = Math.ceil(solidTot(t) * (t === 'sugar' ? 0.6 : t === 'soda' ? 3 : 2.2));
        let have = crystals.filter(c => c.type === t).length;
        while (have > want) { const idx = crystals.findIndex(c => c.type === t && c.y > g.lvl); if (idx < 0) break; const c = crystals.splice(idx, 1)[0]; ions.length < 900 && ions.push({ type: t, x: c.x, y: c.y, vx: 0, vy: -0.5, life: 1 }); have--; }
      }
      // 離子布朗運動
      const ionTarget = Math.min(600, Math.round((S.diss.salt * 6 + S.diss.sugar * 1.2 + S.diss.soda * 6)));
      while (ions.length < ionTarget * 0.6) spawnIons(['salt', 'sugar', 'soda'][Math.floor(Math.random() * 3)], 1);
      if (ions.length > ionTarget) ions.length = ionTarget;
      const jig = 0.6 + S.temp / 40;
      for (const p of ions) {
        p.vx += (Math.random() - .5) * jig * 0.4; p.vy += (Math.random() - .5) * jig * 0.4;
        if (S.stirring) { const cx = g.bx + g.bw / 2; p.vx += (p.y - (g.lvl + g.bottom) / 2) * 0.004; p.vy -= (p.x - cx) * 0.004; }
        p.vx *= 0.9; p.vy *= 0.9; p.x += p.vx; p.y += p.vy;
        if (p.x < g.bx + 6) p.x = g.bx + 6; if (p.x > g.bx + g.bw - 6) p.x = g.bx + g.bw - 6;
        if (p.y < g.lvl + 4) p.y = g.lvl + 4; if (p.y > g.bottom - 4) p.y = g.bottom - 4;
      }
      for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; b.vy -= 0.08; b.y += b.vy; b.x += Math.sin((b.y + i) * 0.1) * 0.3; if (b.y < g.lvl) { bubbles.splice(i, 1); } }
      if (bubbles.length > 400) bubbles.splice(0, bubbles.length - 400);
      for (let i = steam.length - 1; i >= 0; i--) { const s = steam[i]; s.y -= 0.6; s.r += 0.15; s.a -= 0.006; if (s.a <= 0) steam.splice(i, 1); }
      for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.vy += 0.3; d.y += d.vy; if (d.y > g.lvl) drops.splice(i, 1); }
    }

    /* ---------------- 繪圖 ---------------- */
    function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function draw(t) {
      const g = geo(), ph = pH();
      ctx.clearRect(0, 0, W, H);
      // 背景桌面
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#eef9fc'); bg.addColorStop(1, '#dbeef5');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#c7dde6'; ctx.fillRect(0, g.bottom + 26, W, H);
      // 加熱板
      const hot = Math.max(0, (S.temp - 20) / 80);
      rr(g.bx - 20, g.bottom + 6, g.bw + 40, 22, 6); ctx.fillStyle = '#475569'; ctx.fill();
      rr(g.bx - 8, g.bottom + 2, g.bw + 16, 8, 3); ctx.fillStyle = `rgb(${120 + hot * 135},${90 - hot * 40},${80 - hot * 50})`; ctx.fill();
      if (hot > 0.05) { ctx.fillStyle = `rgba(255,90,40,${hot * 0.25})`; ctx.fillRect(g.bx - 8, g.bottom - 6, g.bw + 16, 10); }

      // 液體
      ctx.save();
      rr(g.bx, g.by, g.bw, g.bh, 14); ctx.clip();
      let base = [214, 240, 250];
      if (S.cabbage > 0) {
        const c = cabbageRGB(ph), k = Math.min(1, 0.45 + S.cabbage * 0.25);
        base = base.map((v, i) => Math.round(v + (c[i] - v) * k));
      }
      // 混合中：上方原色、下方擴散
      const lg = ctx.createLinearGradient(0, g.lvl, 0, g.bottom);
      const lemonTint = S.acid.lemon > 0 || S.citrate > 0 ? 0.08 : 0;
      const top = S.cabbage > 0 ? base : [214 - lemonTint * 100, 240, 250 - lemonTint * 300];
      lg.addColorStop(0, `rgba(${top},.88)`);
      lg.addColorStop(1, `rgba(${base.map(v => Math.round(v * 0.88))},.95)`);
      ctx.fillStyle = lg; ctx.fillRect(g.bx, g.lvl, g.bw, g.bottom - g.lvl);
      // 指示劑擴散漩渦
      if (S.cabbage > 0 && S.mix < 1) {
        const c = cabbageRGB(ph);
        for (let i = 0; i < 6; i++) {
          const a = (1 - S.mix) * 0.45, rad = 20 + S.mix * g.bw * 0.6 + i * 8;
          ctx.beginPath(); ctx.fillStyle = `rgba(${c},${a / (i + 1)})`;
          ctx.ellipse(g.bx + g.bw / 2 + Math.sin(t / 700 + i) * 14, g.lvl + 20 + S.mix * (g.bottom - g.lvl) * 0.5 + i * 6, rad, rad * 0.5, Math.sin(t / 900 + i), 0, 7); ctx.fill();
        }
      }
      // 水面波紋
      ctx.beginPath(); ctx.moveTo(g.bx, g.lvl);
      for (let x = 0; x <= g.bw; x += 8) ctx.lineTo(g.bx + x, g.lvl + Math.sin(x / 18 + t / (S.stirring ? 120 : 500)) * (S.stirring ? 3 : 1.4));
      ctx.lineTo(g.bx + g.bw, g.lvl - 6); ctx.lineTo(g.bx, g.lvl - 6); ctx.closePath();
      ctx.fillStyle = bg; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.beginPath();
      for (let x = 0; x <= g.bw; x += 8) ctx.lineTo(g.bx + x, g.lvl + Math.sin(x / 18 + t / (S.stirring ? 120 : 500)) * (S.stirring ? 3 : 1.4)); ctx.stroke();
      // 離子
      for (const p of ions) { ctx.fillStyle = p.type === 'sugar' ? 'rgba(255,255,255,.65)' : p.type === 'soda' ? 'rgba(186,230,253,.9)' : 'rgba(255,255,255,.85)'; ctx.fillRect(p.x, p.y, p.type === 'sugar' ? 2.2 : 1.6, p.type === 'sugar' ? 2.2 : 1.6); }
      // 氣泡
      for (const b of bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fill(); }
      ctx.restore();
      // 掉落的晶體與液滴（杯外也要畫）
      for (const c of crystals) {
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
        ctx.fillStyle = c.type === 'sugar' ? '#fffdf5' : c.type === 'soda' ? '#f8fafc' : '#ffffff';
        ctx.strokeStyle = c.grown ? '#7dd3fc' : '#cbd5e1'; ctx.lineWidth = 1;
        if (c.type === 'soda') { ctx.beginPath(); ctx.arc(0, 0, c.s * 0.6, 0, 7); ctx.fill(); ctx.stroke(); }
        else { ctx.fillRect(-c.s / 2, -c.s / 2, c.s, c.s); ctx.strokeRect(-c.s / 2, -c.s / 2, c.s, c.s); }
        ctx.restore();
      }
      for (const d of drops) { ctx.beginPath(); ctx.fillStyle = d.color; ctx.ellipse(d.x, d.y, 3, 5, 0, 0, 7); ctx.fill(); }
      // 燒杯玻璃
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(100,116,139,.9)';
      ctx.beginPath(); ctx.moveTo(g.bx - 10, g.by); ctx.lineTo(g.bx, g.by + 6); ctx.lineTo(g.bx, g.bottom - 14); ctx.quadraticCurveTo(g.bx, g.bottom, g.bx + 14, g.bottom);
      ctx.lineTo(g.bx + g.bw - 14, g.bottom); ctx.quadraticCurveTo(g.bx + g.bw, g.bottom, g.bx + g.bw, g.bottom - 14); ctx.lineTo(g.bx + g.bw, g.by + 6); ctx.lineTo(g.bx + g.bw + 6, g.by); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(g.bx + 10, g.by + 14, 8, g.bh - 40);
      // 刻度
      ctx.fillStyle = '#64748b'; ctx.font = '11px "Noto Sans TC",sans-serif'; ctx.textAlign = 'right';
      for (let m = 50; m <= 200; m += 50) { const y = g.by + g.bh - g.bh * m / 250; ctx.fillRect(g.bx + g.bw - 22, y, 16, 1.5); ctx.fillText(m + ' mL', g.bx + g.bw - 26, y + 4); }
      // 蒸氣
      for (const s of steam) { ctx.beginPath(); ctx.fillStyle = `rgba(255,255,255,${s.a})`; ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); }
      // 攪拌棒
      if (S.stirring) {
        const sx = g.bx + g.bw / 2 + Math.sin(t / 90) * g.bw * 0.25;
        ctx.save(); ctx.translate(sx, g.by - 40); ctx.rotate(Math.sin(t / 90) * 0.12);
        ctx.fillStyle = 'rgba(203,213,225,.9)'; rr(-4, 0, 8, g.bh + 26, 4); ctx.fill(); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
      }
      // 導電電極與 LED
      if (S.probe) {
        const lv = ledLevel(), ex1 = g.bx + g.bw * 0.22, ex2 = g.bx + g.bw * 0.78, ly = Math.max(28, g.by - 60);
        ctx.fillStyle = '#334155'; ctx.fillRect(ex1 - 3, ly + 20, 6, g.bottom - ly - 45); ctx.fillRect(ex2 - 3, ly + 20, 6, g.bottom - ly - 45);
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(ex1, ly + 20); ctx.lineTo(ex1, ly); ctx.lineTo(W / 2 - 14, ly); ctx.moveTo(W / 2 + 14, ly); ctx.lineTo(ex2, ly); ctx.lineTo(ex2, ly + 20); ctx.stroke();
        if (lv > 0) { const rg = ctx.createRadialGradient(W / 2, ly - 6, 2, W / 2, ly - 6, 30 + lv * 40); rg.addColorStop(0, `rgba(255,240,120,${0.5 + lv * 0.5})`); rg.addColorStop(1, 'rgba(255,240,120,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(W / 2, ly - 6, 30 + lv * 40, 0, 7); ctx.fill(); }
        ctx.beginPath(); ctx.arc(W / 2, ly - 6, 11, Math.PI, 0); ctx.lineTo(W / 2 + 11, ly + 4); ctx.lineTo(W / 2 - 11, ly + 4); ctx.closePath();
        ctx.fillStyle = lv > 0 ? `rgb(255,${200 + lv * 40},${60 + lv * 60})` : '#e2e8f0'; ctx.fill(); ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#0f172a'; ctx.textAlign = 'center'; ctx.font = 'bold 12px "Noto Sans TC",sans-serif';
        ctx.fillText(lv === 0 ? 'LED 不亮' : lv > 0.6 ? 'LED 明亮' : 'LED 微亮', W / 2, ly + 22);
      }
      // 石蕊試紙
      if (S.paper) {
        const px = g.bx + g.bw + 26 > W - 30 ? g.bx + g.bw - 30 : g.bx + g.bw + 26, py = g.by + 10;
        const baseC = S.paper === 'red' ? [220, 38, 38] : [37, 99, 235];
        let res = baseC;
        if (S.paper === 'red' && ph > 8.0) res = [37, 99, 235];
        if (S.paper === 'blue' && ph < 5.5) res = [220, 38, 38];
        const k = S.paperT, col = baseC.map((v, i) => Math.round(v + (res[i] - v) * k));
        ctx.fillStyle = `rgb(${baseC})`; ctx.fillRect(px, py, 16, 60);
        ctx.fillStyle = `rgb(${col})`; ctx.fillRect(px, py + 60, 16, 46);
        ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.strokeRect(px, py, 16, 106);
      }
    }

    /* ---------------- HUD、任務 ---------------- */
    function hud() {
      const ph = pH(), un = S.solid.salt + S.solid.sugar + S.solid.soda;
      root.querySelector('#h-temp').textContent = `${Math.round(S.temp)}°C`;
      root.querySelector('#h-vol').textContent = `${Math.round(S.water)} mL`;
      root.querySelector('#h-ph').textContent = ph.toFixed(1);
      root.querySelector('#h-un').textContent = `${un.toFixed(1)} g`;
      const parts = [];
      for (const t of ['salt', 'sugar', 'soda']) {
        const cap = interp(SOL[t], S.temp) * S.water / 100;
        if (S.diss[t] + S.solid[t] > 0.01) parts.push(`<div><b>${NAMES[t]}</b>已溶 ${S.diss[t].toFixed(1)} g／最多 ${cap.toFixed(1)} g${S.solid[t] > 0.05 ? `<em>（未溶 ${S.solid[t].toFixed(1)} g）</em>` : ''}</div>`);
      }
      if (S.acid.vinegar > 1e-6) parts.push('<div><b>白醋</b>（酸性）</div>');
      if (S.acid.lemon > 1e-6) parts.push('<div><b>檸檬汁</b>（酸性）</div>');
      if (S.base > 1e-6) parts.push('<div><b>石灰水</b>（鹼性）</div>');
      if (S.co2 > 1e-5) parts.push(`<div><b>產生二氧化碳</b> 約 ${(S.co2 * 24000).toFixed(0)} mL</div>`);
      if (S.cabbage) parts.push(`<div><b>高麗菜汁顏色</b><span class="dot" style="background:rgb(${cabbageRGB(ph)})"></span>${cabbageName(ph)}</div>`);
      root.querySelector('#vl-contents').innerHTML = parts.join('') || '<div class="muted">只有清水</div>';

      // 任務判定
      const chk = (id, cond) => { if (cond && !S.done.has(id)) { S.done.add(id); msg(`🎉 任務完成：${MISSIONS.find(m => m[0] === id)[1]}`); } };
      chk('sat', S.solid.salt > 0.5 && S.diss.salt >= interp(SOL.salt, S.temp) * S.water / 100 - 0.1);
      S._sugarStuck = S._sugarStuck || (S.solid.sugar > 1 && S.temp < 30);
      chk('heatsugar', S._sugarStuck && S.temp > 40 && S.solid.sugar < 0.5 && S.diss.sugar > 0);
      chk('recryst', S.temp > 98 && crystals.some(c => c.grown));
      chk('purple', S.cabbage > 0 && S.co2 + S.acetate + S.citrate > 1e-5 && ph >= 6 && ph < 7.6);
      chk('co2', S.co2 * 24000 > 40);
      chk('led', S.probe && ledLevel() > 0.6);
      chk('sugarled', S.probe && S.diss.sugar > 5 && ledLevel() === 0 && S.diss.salt + S.diss.soda < 0.01 && S.acid.vinegar + S.acid.lemon + S.base + S.acetate + S.citrate < 1e-6);
      root.querySelector('#missions').innerHTML = MISSIONS.map(([id, txt]) => `<li class="${S.done.has(id) ? 'done' : ''}">${S.done.has(id) ? '✅' : '⬜'} ${txt}</li>`).join('');
    }

    function loop(now) {
      if (!root.isConnected) { cancelAnimationFrame(raf); ro.disconnect(); return; }
      let dt = Math.min(0.05, (now - last) / 1000); last = now;
      const n = S.fast ? 5 : 1;
      for (let i = 0; i < n; i++) step(dt);
      draw(now);
      statT += dt; if (statT > 0.2) { statT = 0; hud(); }
      raf = requestAnimationFrame(loop);
    }
    hud();
    raf = requestAnimationFrame(loop);
  }

  return { mount };
})();
