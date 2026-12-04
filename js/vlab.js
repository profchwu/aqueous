/* =========================================================
 * 虛擬水溶液實驗室（自由探究，不計分）
 * 巨觀：燒杯、湯匙、試劑瓶、滴管、溫度計、加熱板、石蕊試紙、
 *       pH 計、LED 電路、氣泡、蒸氣、結晶
 * 微觀：放大鏡內顯示水分子、Na⁺／Cl⁻ 離子、糖分子、醋酸分子、
 *       H⁺／OH⁻、HCO₃⁻ 的數量與運動（示意）
 * 觀察日誌：每個現象自動記錄並說明原因
 *
 * 資料（教學簡化）：
 *  溶解度 g/100 g 水（線性內插）：
 *    食鹽 0°C 35.7、20°C 35.9、40°C 36.4、60°C 37.1、80°C 38.0、100°C 39.2
 *    蔗糖 0°C 179、20°C 204、40°C 238、60°C 287、80°C 362、100°C 487
 *    小蘇打 0°C 6.9、20°C 9.6、40°C 12.7、60°C 16.4（加熱會分解，>60°C 以 16.4 計）
 *  白醋：醋酸約 0.83 mol/L（pKa 4.76）；檸檬汁：約 0.9 eq/L（pKa 3.1）
 *  石灰水：Ca(OH)2 飽和約 0.04 eq/L；小蘇打 84 g/mol，與酸 1:1 反應產生 CO2。
 * ========================================================= */
const VirtualLab = (() => {
  const SOL = {
    salt: [[0, 35.7], [20, 35.9], [40, 36.4], [60, 37.1], [80, 38.0], [100, 39.2]],
    sugar: [[0, 179], [20, 204], [40, 238], [60, 287], [80, 362], [100, 487]],
    soda: [[0, 6.9], [20, 9.6], [40, 12.7], [60, 16.4], [100, 16.4]]
  };
  const interp = (tab, t) => { for (let i = 1; i < tab.length; i++) if (t <= tab[i][0]) { const [a, b] = [tab[i - 1], tab[i]]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); } return tab[tab.length - 1][1]; };
  const NAMES = { salt: '食鹽', sugar: '砂糖', soda: '小蘇打' };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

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
  const nature = ph => ph < 6 ? '酸性' : ph < 7.6 ? '接近中性' : '鹼性';

  /* 微觀粒子種類 */
  const SPECIES = {
    na: { name: 'Na⁺ 鈉離子', c: '#8b5cf6', t: '+', r: 7 },
    cl: { name: 'Cl⁻ 氯離子', c: '#16a34a', t: '−', r: 8 },
    sugar: { name: '糖分子（不帶電）', c: '#f59e0b', t: '', r: 9, hex: true },
    hac: { name: '醋酸分子（大多不解離）', c: '#fb923c', t: 'HA', r: 8, box: true },
    h: { name: 'H⁺ 氫離子（酸性）', c: '#ef4444', t: 'H⁺', r: 6 },
    oh: { name: 'OH⁻ 氫氧根（鹼性）', c: '#2563eb', t: 'OH', r: 7 },
    hco3: { name: 'HCO₃⁻ 碳酸氫根', c: '#0d9488', t: '−', r: 8 },
    ac: { name: '醋酸根離子', c: '#94a3b8', t: '−', r: 7 },
    ca: { name: 'Ca²⁺ 鈣離子', c: '#64748b', t: '2+', r: 8 }
  };

  function mount(root) {
    root.innerHTML = `
    <div class="vlab">
      <div class="vlab-head">
        <a class="back" href="#">← 回首頁</a>
        <h1>虛擬水溶液實驗室</h1>
        <p class="muted">動手加物質、攪拌、加熱、滴指示劑、測導電。左上角放大鏡可以看到水中「看不見的粒子」。（不計分）</p>
      </div>
      <div class="vlab-grid">
        <div class="vlab-stage">
          <canvas id="vl-canvas" aria-label="虛擬燒杯模擬畫面"></canvas>
          <div class="vl-hud">
            <div class="hud-i"><span>🌡️ 水溫</span><b id="h-temp">20°C</b></div>
            <div class="hud-i"><span>💧 水量</span><b id="h-vol">100 mL</b></div>
            <div class="hud-i"><span>酸鹼性</span><b id="h-ph">—</b></div>
            <div class="hud-i"><span>沉澱／未溶</span><b id="h-un">0 g</b></div>
          </div>
          <div class="vl-msg" id="vl-msg" aria-live="polite">一杯 100 mL、20°C 的清水，開始實驗吧！</div>
          <div class="vl-legend" id="vl-legend"></div>
        </div>
        <div class="vlab-panel">
          <div class="vp-sec">
            <h3>① 用湯匙加入固體</h3>
            <div class="vp-row">
              <button class="vbtn" data-add="salt" data-g="10">🧂 食鹽 10 g</button>
              <button class="vbtn" data-add="sugar" data-g="50">🍬 砂糖 50 g</button>
              <button class="vbtn" data-add="soda" data-g="2">🥄 小蘇打 2 g</button>
            </div>
          </div>
          <div class="vp-sec">
            <h3>② 倒入液體</h3>
            <div class="vp-row">
              <button class="vbtn" data-liq="vinegar" data-ml="5">🍶 白醋 5 mL</button>
              <button class="vbtn" data-liq="lemon" data-ml="5">🍋 檸檬汁 5 mL</button>
              <button class="vbtn" data-liq="lime" data-ml="10">🥛 石灰水 10 mL</button>
              <button class="vbtn" data-liq="water" data-ml="20">💧 清水 20 mL</button>
            </div>
          </div>
          <div class="vp-sec titr">
            <h3>③ 中和滴定（一滴一滴加）</h3>
            <p class="hint-s">先倒白醋、滴高麗菜汁，再用小蘇打水一滴一滴加、邊攪拌邊看顏色，讓它停在<b>紫色</b>。加過頭了，就補一滴白醋。</p>
            <div class="vp-row">
              <button class="vbtn" data-drop="bicarb">💧 小蘇打水 1 mL</button>
              <button class="vbtn" data-drop="vinegar">💧 白醋 1 mL</button>
            </div>
            <div class="phbar" aria-hidden="true"><span class="phmark" id="phmark"></span></div>
            <div class="phlabels"><span>酸 紅</span><span>粉紅</span><span>中性 紫</span><span>藍</span><span>鹼 綠</span></div>
            <p class="hint-s" id="phnow">滴入紫色高麗菜汁後，這裡會顯示目前顏色。</p>
          </div>
          <div class="vp-sec">
            <h3>④ 操作與檢測</h3>
            <div class="vp-row">
              <button class="vbtn" id="vl-stir">🥢 按住攪拌</button>
              <button class="vbtn" data-ind="cabbage">🟣 滴紫色高麗菜汁</button>
              <button class="vbtn" data-paper="red">🟥 浸紅色石蕊試紙</button>
              <button class="vbtn" data-paper="blue">🟦 浸藍色石蕊試紙</button>
            </div>
            <label class="vslider">🔥 加熱板目標溫度 <b id="t-val">20°C（關）</b>
              <input type="range" id="vl-heat" min="20" max="100" step="5" value="20">
            </label>
            <div class="vp-row toggles">
              <label class="tg"><input type="checkbox" id="vl-micro" checked> 🔬 微觀放大鏡</label>
              <label class="tg"><input type="checkbox" id="vl-probe"> 💡 導電電路</label>
              <label class="tg"><input type="checkbox" id="vl-phm"> 📟 pH 計</label>
              <label class="tg"><input type="checkbox" id="vl-fast"> ⏩ 時間快轉</label>
            </div>
            <button class="vbtn danger" id="vl-reset">↺ 倒掉，換一杯清水</button>
          </div>
          <div class="vp-sec">
            <h3>📓 觀察日誌</h3>
            <button type="button" class="ai-inline" id="vl-ai"><span class="ai-ava sm" aria-hidden="true">師</span>請 AI 老師看看我的實驗，問我一個預測問題</button>
            <ol class="vlog" id="vl-log"><li class="muted">做任何操作，這裡會記錄你看到的現象和原因。</li></ol>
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
    const fresh = () => ({
      water: 100, temp: 20, target: S ? S.target : 20,
      solid: { salt: 0, sugar: 0, soda: 0 }, diss: { salt: 0, sugar: 0, soda: 0 },
      acid: { vinegar: 0, lemon: 0 }, acetate: 0, citrate: 0, base: 0, ca: 0,
      cabbage: 0, mix: 1, stirring: false, co2: 0, co2Rate: 0,
      paper: null, paperT: 0, flags: {}, sugarStuck: false
    });
    let S = null; S = fresh();
    const opt = { micro: true, probe: false, phm: false, fast: false };
    const done = new Set();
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
    let W = 0, H = 0;
    function resize() {
      const r = cv.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = clamp(W * 0.92, 400, 600);
      cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    const ro = new ResizeObserver(resize); ro.observe(cv.parentElement);

    /* ---------------- 幾何 ---------------- */
    function geo() {
      const mr = clamp(W * 0.15, 54, 96);
      const bw = Math.min(W * 0.48, 290), bh = H * 0.5;
      const by = Math.max(H * 0.33, opt.micro ? mr * 2 + 26 : 0), bx = (W - bw) / 2 + (W > 560 ? W * 0.04 : 0);
      const cap = 250, ry = bw * 0.08;
      const lvl = by + bh - bh * Math.min(S.water, cap) / cap;
      return { bx, by, bw, bh, lvl, bottom: by + bh, cx: bx + bw / 2, ry, mr };
    }

    /* ---------------- 粒子 ---------------- */
    const crystals = [], dots = [], bubbles = [], steam = [], drops = [], anims = [], micro = [];
    const perG = t => t === 'sugar' ? 0.5 : t === 'soda' ? 3 : 2;
    function spawnCrystals(type, grams, x, y) {
      const n = Math.min(50, Math.max(3, Math.round(grams * perG(type))));
      for (let i = 0; i < n; i++) crystals.push({ type, x: x + (Math.random() - .5) * 14, y: y + Math.random() * 6, vy: Math.random() * .5, vx: (Math.random() - .5) * 1.2, s: type === 'sugar' ? 4.4 : 3.2, rot: Math.random() * 6 });
    }
    function rain(color, x, y, k) { for (let i = 0; i < k; i++) drops.push({ x: x + (Math.random() - .5) * 4, y: y - i * 7, vy: 1.5 + Math.random(), color }); }

    /* ---------------- 化學 ---------------- */
    const L = () => S.water / 1000;
    function pH() {
      const l = L(), HA = S.acid.vinegar / l, A = S.acetate / l, HC = S.acid.lemon / l, C = S.citrate / l, OH = S.base / l, bic = S.diss.soda / 84 / l;
      if (OH > 1e-5) return Math.min(13, 14 + Math.log10(OH));
      if (HC > 1e-6) return C > 1e-6 ? Math.min(7.2, 3.1 + Math.log10(C / HC)) : 0.5 * (3.1 - Math.log10(HC));
      if (HA > 1e-6) return A > 1e-6 ? Math.min(7.2, Math.max(2.4, 4.76 + Math.log10(A / HA))) : 0.5 * (4.76 - Math.log10(HA));
      if (bic > 1e-5) return (A > 1e-6 || C > 1e-6) ? Math.min(8.3, 7.0 + 1.3 * Math.min(1, bic / 0.03)) : 8.3;
      if (A > 1e-6 || C > 1e-6) return 7.2;
      return 7.0;
    }
    function conductance() {
      const ion = (S.diss.salt / 58.4) * 2 + (S.diss.soda / 84) * 1.4 + S.acetate * 1.2 + S.citrate * 1.2 + S.base * 2.5 + S.ca * 1.5 + S.acid.vinegar * 0.012 + S.acid.lemon * 0.06;
      return ion / L();
    }
    const ledLevel = () => { const c = conductance(); return c < 0.004 ? 0 : Math.min(1, 1 - Math.exp(-c * 6)); };
    function neutralizeStrong() {
      for (const k of ['lemon', 'vinegar']) { const r = Math.min(S.base, S.acid[k]); S.base -= r; S.acid[k] -= r; if (k === 'lemon') S.citrate += r; else S.acetate += r; }
    }

    /* ---------------- 日誌 ---------------- */
    const logEl = $('#vl-log'), logs = [];
    function log(msg, key) {
      if (key) { if (S.flags[key]) return; S.flags[key] = true; }
      const d = new Date(), t = `${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
      logs.unshift({ t, msg }); logs.length = Math.min(logs.length, 12);
      logEl.innerHTML = logs.map(l => `<li><time>${l.t}</time>${l.msg}</li>`).join('');
      $('#vl-msg').innerHTML = msg;
    }

    /* ---------------- 互動 ---------------- */
    root.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
      anims.push({ kind: 'spoon', t: 0, dur: 1.3, sub: b.dataset.add, g: Number(b.dataset.g), done: false });
    }));
    const LIQ = {
      vinegar: { name: '白醋', color: 'rgba(255,250,225,.95)', bottle: '#f5f0dc', apply: ml => { S.acid.vinegar += ml * 0.00083; } },
      lemon: { name: '檸檬汁', color: 'rgba(253,230,120,.95)', bottle: '#fde68a', apply: ml => { S.acid.lemon += ml * 0.0009; } },
      lime: { name: '石灰水', color: 'rgba(241,245,249,.95)', bottle: '#e2e8f0', apply: ml => { S.base += ml * 0.00004; S.ca += ml * 0.00002; } },
      water: { name: '清水', color: 'rgba(186,230,253,.95)', bottle: '#bae6fd', apply: () => {} }
    };
    root.querySelectorAll('[data-liq]').forEach(b => b.addEventListener('click', () => {
      anims.push({ kind: 'pour', t: 0, dur: 1.4, liq: b.dataset.liq, ml: Number(b.dataset.ml), done: false });
    }));
    root.querySelectorAll('[data-drop]').forEach(b => b.addEventListener('click', () => anims.push({ kind: 'drop1', t: 0, dur: 0.9, what: b.dataset.drop, done: false })));
    root.querySelector('[data-ind]').addEventListener('click', () => anims.push({ kind: 'dropper', t: 0, dur: 1.3, done: false }));
    root.querySelectorAll('[data-paper]').forEach(b => b.addEventListener('click', () => { S.paper = b.dataset.paper; S.paperT = 0; S.paperLogged = false; }));
    const stir = $('#vl-stir');
    const on = () => { S.stirring = true; stir.classList.add('on'); }, off = () => { S.stirring = false; stir.classList.remove('on'); };
    stir.addEventListener('pointerdown', e => { e.preventDefault(); on(); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => stir.addEventListener(ev, off));
    stir.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); on(); } });
    stir.addEventListener('keyup', off);
    const heat = $('#vl-heat');
    heat.addEventListener('input', () => { S.target = Number(heat.value); $('#t-val').textContent = S.target <= 20 ? '20°C（關）' : `${S.target}°C`; });
    $('#vl-micro').addEventListener('change', e => { opt.micro = e.target.checked; });
    $('#vl-probe').addEventListener('change', e => { opt.probe = e.target.checked; S.flags.ledState = null; });
    $('#vl-phm').addEventListener('change', e => { opt.phm = e.target.checked; });
    $('#vl-fast').addEventListener('change', e => { opt.fast = e.target.checked; });
    $('#vl-ai').addEventListener('click', () => {
      if (!window.AITeacher) return;
      const strip = h => h.replace(/<[^>]+>/g, '');
      const ctx = `學生正在操作「虛擬水溶液實驗室」（模擬實驗）。\n燒杯目前狀態：水 ${Math.round(S.water)} mL、${Math.round(S.temp)}°C；${strip($('#vl-contents').innerHTML.replace(/<\/div>/g, '；'))}\n` +
        (opt.probe ? `導電電路：LED ${ledLevel() === 0 ? '不亮' : ledLevel() > 0.6 ? '明亮' : '微亮'}。\n` : '') +
        `最近的觀察日誌：\n${logs.slice(0, 6).map(l => '・' + strip(l.msg)).join('\n') || '（尚無）'}\n請根據這些內容回應，用「預測→觀察→解釋」的方式引導學生。`;
      AITeacher.open({ context: ctx, label: '🔬 AI 老師正在看你的實驗', prefill: '請看看我現在的實驗：發生了什麼事？再問我一個「接下來會怎樣」的預測問題。', auto: true, suggest: '我猜：' });
    });
    $('#vl-reset').addEventListener('click', () => {
      S = fresh(); crystals.length = dots.length = bubbles.length = steam.length = drops.length = anims.length = micro.length = 0;
      log('倒掉燒杯，換了一杯 100 mL 的清水。');
    });

    /* ---------------- 動畫（湯匙／試劑瓶／滴管） ---------------- */
    function updateAnims(dt) {
      const g = geo();
      for (let i = anims.length - 1; i >= 0; i--) {
        const a = anims[i]; a.t += dt;
        if (a.kind === 'spoon' && !a.done && a.t > 0.55) {
          a.done = true; S.solid[a.sub] += a.g; spawnCrystals(a.sub, a.g, g.cx - g.bw * 0.08, g.by - 18);
          log(`用湯匙加入 ${NAMES[a.sub]} ${a.g} g，顆粒沉入水中。`);
        }
        if (a.kind === 'pour') {
          const lq = LIQ[a.liq];
          if (a.t > 0.45 && a.t < 1.0 && Math.random() < 0.9) rain(lq.color, g.bx + g.bw * 0.72, g.by - 8, 1);
          if (!a.done && a.t > 0.5) {
            a.done = true; S.water += a.ml; S.mix = Math.min(S.mix, 0.35); lq.apply(a.ml); neutralizeStrong();
            log(`倒入${lq.name} ${a.ml} mL。` + (a.liq === 'lime' ? '石灰水是鹼性，含 Ca²⁺ 與 OH⁻。' : a.liq === 'vinegar' ? '白醋是酸性，裡面的醋酸大多以分子存在，只有少數變成離子。' : a.liq === 'lemon' ? '檸檬汁含檸檬酸，是酸性。' : ''));
          }
        }
        if (a.kind === 'drop1') {
          if (!a.done && a.t > 0.35) {
            a.done = true; S.water += 1; S.mix = Math.min(S.mix, 0.5);
            rain(a.what === 'bicarb' ? 'rgba(226,240,250,.95)' : 'rgba(255,250,225,.95)', g.cx + g.bw * 0.12, g.by - 30, 1);
            if (a.what === 'bicarb') S.diss.soda += 0.084; else { S.acid.vinegar += 0.00083; neutralizeStrong(); }
            log(a.what === 'bicarb' ? '滴入 1 mL 小蘇打水（鹼性）。' : '滴入 1 mL 白醋（酸性）。');
          }
        }
        if (a.kind === 'dropper') {
          if (a.t > 0.35 && a.t < 0.95 && Math.random() < 0.25) rain('rgba(124,58,237,.95)', g.cx, g.by - 30, 1);
          if (!a.done && a.t > 0.5) { a.done = true; S.cabbage += 1; S.mix = Math.min(S.mix, 0.12); log('滴入紫色高麗菜汁，看它慢慢擴散、變色（攪拌會更快）。'); S.flags.cab = null; }
        }
        if (a.t > a.dur) anims.splice(i, 1);
      }
    }

    /* ---------------- 物理與化學更新 ---------------- */
    function step(dt) {
      const g = geo();
      const tgt = S.target <= 20 ? 20 : S.target;
      S.temp += (tgt - S.temp) * (1 - Math.exp(-dt * 0.25));
      if (S.temp > 98.5 && S.water > 15) {
        S.water = Math.max(15, S.water - dt * 1.2);
        if (Math.random() < 0.6) steam.push({ x: g.bx + Math.random() * g.bw, y: g.lvl - 4, a: .6, r: 6 + Math.random() * 8 });
        if (Math.random() < 0.7) bubbles.push({ x: g.bx + 10 + Math.random() * (g.bw - 20), y: g.bottom - 4, r: 2 + Math.random() * 4, vy: 0 });
      } else if (S.temp > 60 && Math.random() < (S.temp - 60) / 200) steam.push({ x: g.bx + Math.random() * g.bw, y: g.lvl - 4, a: .35, r: 5 + Math.random() * 6 });

      const stirF = S.stirring ? 4 : 1, tF = 1 + (S.temp - 20) / 30;
      for (const t of ['salt', 'sugar', 'soda']) {
        const cap = interp(SOL[t], S.temp) * S.water / 100;
        if (S.solid[t] > 0 && S.diss[t] < cap) {
          if (crystals.some(c => c.type === t && c.y > g.lvl)) {
            const r = Math.min(S.solid[t], cap - S.diss[t], dt * 2.2 * stirF * tF * (t === 'sugar' ? 4 : t === 'soda' ? 0.4 : 1));
            S.solid[t] -= r; S.diss[t] += r;
          }
        } else if (S.diss[t] > cap + 0.05) {
          const out = Math.min(S.diss[t] - cap, dt * 2);
          S.diss[t] -= out; S.solid[t] += out;
          if (Math.random() < out * 2) crystals.push({ type: t, x: g.bx + 15 + Math.random() * (g.bw - 30), y: g.lvl + 6 + Math.random() * 16, vy: 0, vx: 0, s: 3.4, rot: Math.random() * 6, grown: true });
        }
      }
      let rate = 0;
      for (const k of ['lemon', 'vinegar']) {
        if (S.acid[k] > 1e-7 && S.diss.soda > 1e-5) {
          const r = Math.min(S.acid[k], S.diss.soda / 84, dt * 0.004 * stirF);
          S.acid[k] -= r; S.diss.soda -= r * 84; if (k === 'lemon') S.citrate += r; else S.acetate += r; S.co2 += r; rate += r;
        }
        if (S.acid[k] > 1e-7 && S.solid.soda > 0) {
          const r = Math.min(S.acid[k], S.solid.soda / 84, dt * 0.01 * stirF);
          S.acid[k] -= r; S.solid.soda -= r * 84; if (k === 'lemon') S.citrate += r; else S.acetate += r; S.co2 += r; rate += r;
        }
      }
      S.co2Rate = rate / Math.max(dt, 1e-3);
      const nb = Math.min(14, rate * 7000);
      for (let i = 0; i < nb; i++) bubbles.push({ x: g.bx + 12 + Math.random() * (g.bw - 24), y: g.bottom - 6 - Math.random() * 18, r: 1.5 + Math.random() * 3.5, vy: 0 });
      S.mix = Math.min(1, S.mix + dt * (S.stirring ? 0.9 : 0.12) * (1 + (S.temp - 20) / 60));
      if (S.paper) S.paperT = Math.min(1, S.paperT + dt * 0.8);

      for (const c of crystals) {
        if (c.y < g.lvl) c.vy += 0.35; else { c.vy = c.vy * 0.85 + 0.06; if (S.stirring) { c.vx += (Math.random() - .5) * 0.8; c.vy -= Math.random() * 0.25; } }
        c.y += c.vy * dt * 30; c.x += c.vx * dt * 30; c.vx *= 0.95; c.rot += c.vx * 0.05;
        const floor = g.bottom + g.ry * 0.4 - c.s - (crystals.indexOf(c) % 6) * 1.1;
        if (c.y > floor) { c.y = floor; c.vy = 0; }
        c.x = clamp(c.x, g.bx + 8, g.bx + g.bw - 8);
      }
      for (const t of ['salt', 'sugar', 'soda']) {
        const want = Math.ceil(S.solid[t] * perG(t));
        let have = crystals.filter(c => c.type === t).length;
        while (have > want) { const idx = crystals.findIndex(c => c.type === t && c.y > g.lvl); if (idx < 0) break; crystals.splice(idx, 1); have--; }
      }
      const dotTarget = Math.min(500, Math.round(S.diss.salt * 5 + S.diss.sugar * 1 + S.diss.soda * 5));
      while (dots.length < dotTarget) dots.push({ x: g.bx + 10 + Math.random() * (g.bw - 20), y: g.lvl + 6 + Math.random() * (g.bottom - g.lvl - 10), vx: 0, vy: 0 });
      if (dots.length > dotTarget) dots.length = dotTarget;
      const jig = 0.5 + S.temp / 50;
      for (const p of dots) {
        p.vx += (Math.random() - .5) * jig * 0.4; p.vy += (Math.random() - .5) * jig * 0.4;
        if (S.stirring) { p.vx += (p.y - (g.lvl + g.bottom) / 2) * 0.004; p.vy -= (p.x - g.cx) * 0.004; }
        p.vx *= 0.9; p.vy *= 0.9; p.x = clamp(p.x + p.vx, g.bx + 6, g.bx + g.bw - 6); p.y = clamp(p.y + p.vy, g.lvl + 4, g.bottom - 2);
      }
      for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; b.vy -= 0.08; b.y += b.vy; b.x += Math.sin((b.y + i) * 0.1) * 0.3; if (b.y < g.lvl) bubbles.splice(i, 1); }
      if (bubbles.length > 400) bubbles.splice(0, bubbles.length - 400);
      for (let i = steam.length - 1; i >= 0; i--) { const s = steam[i]; s.y -= 0.6; s.r += 0.15; s.a -= 0.006; if (s.a <= 0) steam.splice(i, 1); }
      for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.vy += 0.3; d.y += d.vy; if (d.y > g.lvl) drops.splice(i, 1); }
    }

    /* ---------------- 微觀粒子 ---------------- */
    function microTargets() {
      const l = L(), ph = pH(), t = {};
      const saltM = S.diss.salt / 58.4 / l, sodaM = S.diss.soda / 84 / l, sugarM = S.diss.sugar / 342 / l;
      const salt = Math.round(Math.min(10, saltM * 1.8)), soda = Math.round(Math.min(5, sodaM * 4));
      const acM = S.acetate / l + S.citrate / l, ac = Math.round(Math.min(5, acM * 60));
      t.na = Math.min(14, salt + soda + ac); t.cl = salt; t.hco3 = soda; t.ac = ac;
      t.sugar = S.diss.sugar > 0.5 ? Math.ceil(Math.min(8, sugarM * 14)) : 0;
      t.hac = Math.round(Math.min(7, (S.acid.vinegar + S.acid.lemon) / l * 90));
      t.h = ph < 6.5 ? Math.round(clamp((6.5 - ph) * 1.2, 1, 6)) : 0;
      t.oh = ph > 8 ? Math.round(clamp((ph - 7.6) * 1.3, 1, 7)) : 0;
      t.ca = S.ca > 1e-6 ? Math.round(clamp(S.ca / l * 60, 1, 3)) : 0;
      return t;
    }
    function updateMicro(dt) {
      const t = microTargets(), sc = clamp(geo().mr / 90, 0.55, 1);
      for (const k in t) t[k] = Math.round(t[k] * sc);
      for (const sp of Object.keys(SPECIES)) {
        let have = micro.filter(m => m.sp === sp).length;
        while (have < (t[sp] || 0)) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 0.75; micro.push({ sp, x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0, rot: Math.random() * 6 }); have++; }
        while (have > (t[sp] || 0)) { micro.splice(micro.findIndex(m => m.sp === sp), 1); have--; }
      }
      const k = (0.6 + S.temp / 60) * dt;
      for (const m of micro) {
        m.vx += (Math.random() - .5) * k * 1.4; m.vy += (Math.random() - .5) * k * 1.4; m.vx *= 0.92; m.vy *= 0.92;
        m.x += m.vx * 0.3; m.y += m.vy * 0.3; m.rot += m.vx;
        const d = Math.hypot(m.x, m.y); if (d > 0.78) { m.x *= 0.78 / d; m.y *= 0.78 / d; m.vx *= -0.5; m.vy *= -0.5; }
      }
    }

    /* ---------------- 繪圖 ---------------- */
    function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function liquidPath(g) {
      ctx.beginPath(); ctx.moveTo(g.bx, g.lvl); ctx.lineTo(g.bx, g.bottom);
      ctx.ellipse(g.cx, g.bottom, g.bw / 2, g.ry, 0, Math.PI, 0, true);
      ctx.lineTo(g.bx + g.bw, g.lvl); ctx.ellipse(g.cx, g.lvl, g.bw / 2, g.ry, 0, 0, Math.PI, false); ctx.closePath();
    }
    function liquidRGB(ph) {
      let base = [205, 236, 248];
      if (S.cabbage > 0) { const c = cabbageRGB(ph), k = Math.min(1, 0.5 + S.cabbage * 0.22) * S.mix; base = base.map((v, i) => Math.round(v + (c[i] - v) * k)); }
      if (S.acid.lemon + S.citrate > 1e-6 && S.cabbage === 0) base = [238, 240, 205];
      return base;
    }

    function draw(time) {
      const g = geo(), ph = pH(), rgb = liquidRGB(ph);
      ctx.clearRect(0, 0, W, H);
      // 背景：牆面＋實驗桌
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#f2f6f8'); bg.addColorStop(1, '#e3ecef');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      const deskY = g.bottom + g.ry + 26;
      const dk = ctx.createLinearGradient(0, deskY, 0, H); dk.addColorStop(0, '#c9b79c'); dk.addColorStop(1, '#a8916f');
      ctx.fillStyle = dk; ctx.fillRect(0, deskY, W, H - deskY);
      ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.fillRect(0, deskY, W, 3);
      // 加熱板
      const hot = Math.max(0, (S.temp - 20) / 80);
      rr(g.bx - 24, g.bottom + g.ry + 4, g.bw + 48, deskY - g.bottom - g.ry + 4, 8); ctx.fillStyle = '#3f4b5b'; ctx.fill();
      ctx.fillStyle = hot > 0.02 ? `rgb(${150 + hot * 105},${70 - hot * 30},${50 - hot * 30})` : '#64748b';
      ctx.beginPath(); ctx.ellipse(g.cx, g.bottom + g.ry + 6, g.bw / 2 + 10, g.ry * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = S.target > 20 ? '#f97316' : '#94a3b8'; ctx.beginPath(); ctx.arc(g.bx + g.bw + 10, deskY - 8, 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#e2e8f0'; ctx.font = '11px "Noto Sans TC",sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(S.target > 20 ? `加熱 ${S.target}°C` : '加熱板 關', g.bx - 14, deskY - 4);
      if (hot > 0.05) { const hg = ctx.createRadialGradient(g.cx, g.bottom + g.ry, 4, g.cx, g.bottom + g.ry, g.bw * 0.7); hg.addColorStop(0, `rgba(255,120,50,${hot * 0.35})`); hg.addColorStop(1, 'rgba(255,120,50,0)'); ctx.fillStyle = hg; ctx.fillRect(g.bx - 40, g.bottom - 40, g.bw + 80, 80); }

      // 燒杯背面
      ctx.strokeStyle = 'rgba(100,116,139,.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(g.cx, g.by, g.bw / 2, g.ry, 0, Math.PI, 0); ctx.stroke();
      // 液體
      ctx.save(); liquidPath(g);
      const lg = ctx.createLinearGradient(g.bx, 0, g.bx + g.bw, 0);
      lg.addColorStop(0, `rgba(${rgb.map(v => v * 0.82 | 0)},.95)`); lg.addColorStop(0.35, `rgba(${rgb},.9)`); lg.addColorStop(1, `rgba(${rgb.map(v => v * 0.78 | 0)},.95)`);
      ctx.fillStyle = lg; ctx.fill(); ctx.clip();
      if (S.cabbage > 0 && S.mix < 1) {
        const c = cabbageRGB(ph);
        for (let i = 0; i < 6; i++) {
          const a = (1 - S.mix) * 0.5, rad = 16 + S.mix * g.bw * 0.6 + i * 8;
          ctx.beginPath(); ctx.fillStyle = `rgba(${c},${a / (i + 1)})`;
          ctx.ellipse(g.cx + Math.sin(time / 700 + i) * 14, g.lvl + 18 + S.mix * (g.bottom - g.lvl) * 0.5 + i * 6, rad, rad * 0.5, Math.sin(time / 900 + i), 0, 7); ctx.fill();
        }
      }
      for (const p of dots) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(p.x, p.y, 1.6, 1.6); }
      for (const b of bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill(); }
      ctx.restore();
      // 水面
      const wob = S.stirring ? 3 : 1.2;
      ctx.beginPath(); ctx.ellipse(g.cx, g.lvl + Math.sin(time / 300) * wob * 0.3, g.bw / 2 - 1, g.ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgb.map(v => Math.min(255, v + 30))},.85)`; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.5; ctx.stroke();
      // 晶體
      for (const c of crystals) {
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
        ctx.fillStyle = c.type === 'sugar' ? '#fffdf5' : '#ffffff'; ctx.strokeStyle = c.grown ? '#38bdf8' : '#94a3b8'; ctx.lineWidth = 1;
        if (c.type === 'soda') { ctx.beginPath(); ctx.arc(0, 0, c.s * 0.6, 0, 7); ctx.fill(); ctx.stroke(); }
        else { ctx.fillRect(-c.s / 2, -c.s / 2, c.s, c.s); ctx.strokeRect(-c.s / 2, -c.s / 2, c.s, c.s); }
        ctx.restore();
      }
      for (const d of drops) { ctx.beginPath(); ctx.fillStyle = d.color; ctx.ellipse(d.x, d.y, 2.6, 4.2, 0, 0, 7); ctx.fill(); }
      // 溫度計
      const tx = g.bx + 18, ttop = g.by - 14, tbot = g.bottom - 16;
      rr(tx - 5, ttop, 10, tbot - ttop, 5); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill(); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.stroke();
      const colH = (tbot - ttop - 16) * clamp(S.temp / 110, 0.05, 1);
      ctx.fillStyle = '#dc2626'; ctx.fillRect(tx - 2, tbot - 6 - colH, 4, colH); ctx.beginPath(); ctx.arc(tx, tbot - 4, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#0f172a'; ctx.font = 'bold 12px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center';
      const tlx = W < 560 ? tx + 30 : tx, tly = W < 560 ? ttop + 30 : ttop - 9; rr(tlx - 20, tly - 13, 40, 18, 5); ctx.fillStyle = '#fff'; ctx.fill(); ctx.fillStyle = '#b91c1c'; ctx.fillText(`${Math.round(S.temp)}°C`, tlx, tly);
      // 燒杯玻璃（正面）
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(100,116,139,.9)';
      ctx.beginPath(); ctx.moveTo(g.bx, g.by); ctx.lineTo(g.bx, g.bottom); ctx.ellipse(g.cx, g.bottom, g.bw / 2, g.ry, 0, Math.PI, 0, true); ctx.lineTo(g.bx + g.bw, g.by); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(g.cx, g.by, g.bw / 2, g.ry, 0, 0, Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(g.bx - 2, g.by - 1); ctx.lineTo(g.bx - 12, g.by - 8); ctx.stroke();
      const gl = ctx.createLinearGradient(g.bx, 0, g.bx + g.bw, 0); gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(0.12, 'rgba(255,255,255,.45)'); gl.addColorStop(0.2, 'rgba(255,255,255,0)'); gl.addColorStop(0.85, 'rgba(255,255,255,0)'); gl.addColorStop(0.9, 'rgba(255,255,255,.3)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gl; ctx.fillRect(g.bx, g.by, g.bw, g.bh);
      ctx.fillStyle = '#64748b'; ctx.font = '11px "Noto Sans TC",sans-serif'; ctx.textAlign = 'right';
      for (let m = 50; m <= 200; m += 50) { const y = g.by + g.bh - g.bh * m / 250; ctx.fillRect(g.bx + g.bw - 26, y, 18, 1.5); ctx.fillText(m + ' mL', g.bx + g.bw - 30, y + 4); }
      for (const s of steam) { ctx.beginPath(); ctx.fillStyle = `rgba(255,255,255,${s.a})`; ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); }
      // 攪拌棒
      if (S.stirring) {
        const sx = g.cx + Math.sin(time / 90) * g.bw * 0.25;
        ctx.save(); ctx.translate(sx, g.by - 44); ctx.rotate(Math.sin(time / 90) * 0.12);
        const rg = ctx.createLinearGradient(-4, 0, 4, 0); rg.addColorStop(0, '#cbd5e1'); rg.addColorStop(.5, '#f8fafc'); rg.addColorStop(1, '#94a3b8');
        ctx.fillStyle = rg; rr(-4, 0, 8, g.bh + 34, 4); ctx.fill(); ctx.restore();
      }
      // 石蕊試紙（夾子吊著浸入）
      if (S.paper) {
        const px = g.bx + g.bw * 0.76, top = g.by - 24, dip = ease(0, 0.35, S.paperT), bottomY = top + 40 + dip * (g.lvl - top + 10);
        const baseC = S.paper === 'red' ? [220, 38, 38] : [37, 99, 235];
        let res = baseC; if (S.paper === 'red' && ph > 8.0) res = [37, 99, 235]; if (S.paper === 'blue' && ph < 5.5) res = [220, 38, 38];
        const k = ease(0.35, 0.9, S.paperT), col = baseC.map((v, i) => Math.round(v + (res[i] - v) * k));
        ctx.fillStyle = `rgb(${baseC})`; ctx.fillRect(px - 5, top, 10, bottomY - top);
        const wet = Math.max(0, bottomY - g.lvl + 10);
        ctx.fillStyle = `rgb(${col})`; ctx.fillRect(px - 5, bottomY - wet, 10, wet);
        ctx.fillStyle = '#475569'; ctx.fillRect(px - 8, top - 6, 16, 8);
        if (k > 0.95) { ctx.fillStyle = '#0f172a'; ctx.font = 'bold 12px "Noto Sans TC",sans-serif'; ctx.textAlign = 'left'; ctx.textAlign = 'center'; ctx.fillText(res === baseC ? '試紙不變色' : (S.paper === 'red' ? '試紙 紅→藍' : '試紙 藍→紅'), px, top - 12); }
      }
      // 湯匙／試劑瓶／滴管
      for (const a of anims) {
        if (a.kind === 'spoon') {
          const tilt = ease(0.15, 0.5, a.t) * 1.15 - ease(0.8, 1.2, a.t) * 1.15, alpha = 1 - ease(1.0, 1.3, a.t), slide = 1 - ease(0, 0.2, a.t);
          ctx.save(); ctx.globalAlpha = alpha; ctx.translate(g.cx - g.bw * 0.08 + 70 + slide * 60, g.by - 30); ctx.rotate(-tilt);
          ctx.fillStyle = '#cbd5e1'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5;
          rr(0, -4, 90, 8, 4); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(-10, 0, 22, 11, 0, 0, 7); ctx.fill(); ctx.stroke();
          if (a.t < 0.55) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-10, -4, 17, 7, 0, Math.PI, 0); ctx.fill(); ctx.strokeStyle = '#e2e8f0'; ctx.stroke(); }
          ctx.fillStyle = '#334155'; ctx.font = 'bold 12px "Noto Sans TC",sans-serif'; ctx.textAlign = 'left'; ctx.fillText(NAMES[a.sub], 26, -10);
          ctx.restore();
        }
        if (a.kind === 'pour') {
          const lq = LIQ[a.liq], tilt = ease(0.1, 0.45, a.t) * 1.9 - ease(1.0, 1.35, a.t) * 1.9, alpha = 1 - ease(1.15, 1.4, a.t);
          ctx.save(); ctx.globalAlpha = alpha; ctx.translate(g.bx + g.bw * 0.72 + 34, g.by - 40); ctx.rotate(-tilt);
          rr(-16, -48, 32, 52, 6); ctx.fillStyle = lq.bottle; ctx.fill(); ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = '#475569'; ctx.fillRect(-7, -60, 14, 13);
          ctx.fillStyle = '#fff'; ctx.fillRect(-12, -34, 24, 18); ctx.fillStyle = '#0f172a'; ctx.font = 'bold 10px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center'; ctx.fillText(lq.name, 0, -21);
          ctx.restore();
          if (a.t > 0.42 && a.t < 1.02) { ctx.strokeStyle = lq.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(g.bx + g.bw * 0.72 - 6, g.by - 52); ctx.quadraticCurveTo(g.bx + g.bw * 0.72, g.by - 20, g.bx + g.bw * 0.72, g.lvl); ctx.stroke(); }
        }
        if (a.kind === 'drop1') {
          const alpha = Math.min(ease(0, 0.15, a.t), 1 - ease(0.7, 0.9, a.t));
          ctx.save(); ctx.globalAlpha = alpha; ctx.translate(g.cx + g.bw * 0.12, g.by - 34);
          ctx.fillStyle = 'rgba(226,232,240,.9)'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(-4, -40); ctx.lineTo(4, -40); ctx.lineTo(1.5, 0); ctx.lineTo(-1.5, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = a.what === 'bicarb' ? '#0ea5e9' : '#f59e0b'; ctx.beginPath(); ctx.ellipse(0, -50, 8, 11, 0, 0, 7); ctx.fill();
          ctx.fillStyle = '#334155'; ctx.font = 'bold 11px "Noto Sans TC",sans-serif'; ctx.textAlign = 'left'; ctx.fillText(a.what === 'bicarb' ? '小蘇打水' : '白醋', 12, -46);
          ctx.restore();
        }
        if (a.kind === 'dropper') {
          const alpha = Math.min(ease(0, 0.2, a.t), 1 - ease(1.0, 1.3, a.t)), sq = Math.sin(clamp((a.t - 0.35) / 0.6, 0, 1) * Math.PI * 3) * 0.5 + 0.5;
          ctx.save(); ctx.globalAlpha = alpha; ctx.translate(g.cx, g.by - 34);
          ctx.fillStyle = 'rgba(226,232,240,.9)'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(-5, -50); ctx.lineTo(5, -50); ctx.lineTo(2, 0); ctx.lineTo(-2, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#7c3aed'; ctx.fillRect(-3.5, -40, 7, 30);
          ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.ellipse(0, -62, 10 - sq * 2.5, 14, 0, 0, 7); ctx.fill();
          ctx.restore();
        }
      }
      // pH 計
      if (opt.phm) {
        const bx2 = Math.min(W - 84, g.bx + g.bw + 18), by2 = W < 560 ? g.by + g.bh * 0.18 : g.by - 6;
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(bx2 + 20, by2 + 56); ctx.quadraticCurveTo(g.bx + g.bw - 30, by2 + 40, g.bx + g.bw - 34, g.lvl + 30); ctx.stroke();
        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(g.bx + g.bw - 38, g.lvl + 18, 8, 22);
        rr(bx2, by2, 78, 58, 10); ctx.fillStyle = '#facc15'; ctx.fill(); ctx.strokeStyle = '#a16207'; ctx.stroke();
        rr(bx2 + 8, by2 + 8, 62, 28, 5); ctx.fillStyle = '#ecfccb'; ctx.fill();
        ctx.fillStyle = '#14532d'; ctx.font = 'bold 18px "Courier New",monospace'; ctx.textAlign = 'center'; ctx.fillText(ph.toFixed(1), bx2 + 39, by2 + 29);
        ctx.fillStyle = '#713f12'; ctx.font = 'bold 10px "Noto Sans TC",sans-serif'; ctx.fillText('pH 計', bx2 + 39, by2 + 50);
      }
      // 導電電路
      if (opt.probe) {
        const lv = ledLevel(), ex1 = g.bx + g.bw * 0.3, ex2 = g.bx + g.bw * 0.62, ty = Math.max(30, g.by - 62);
        const lx = ex1 + (ex2 - ex1) * 0.32, batX = ex1 + (ex2 - ex1) * 0.62;
        ctx.fillStyle = '#334155'; ctx.fillRect(ex1 - 3, ty, 6, g.bottom - ty - 26); ctx.fillRect(ex2 - 3, ty, 6, g.bottom - ty - 26);
        ctx.strokeStyle = lv > 0 ? '#b45309' : '#334155'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(ex1, ty); ctx.lineTo(lx - 10, ty); ctx.moveTo(lx + 10, ty); ctx.lineTo(batX - 15, ty); ctx.moveTo(batX + 15, ty); ctx.lineTo(ex2, ty); ctx.stroke();
        rr(batX - 15, ty - 9, 30, 18, 3); ctx.fillStyle = '#1f2937'; ctx.fill(); ctx.fillStyle = '#f59e0b'; ctx.fillRect(batX + 7, ty - 9, 8, 18);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('3V', batX - 4, ty + 4);
        const lyy = ty;
        if (lv > 0) { const rg = ctx.createRadialGradient(lx, lyy - 6, 2, lx, lyy - 6, 26 + lv * 44); rg.addColorStop(0, `rgba(255,236,120,${0.55 + lv * 0.45})`); rg.addColorStop(1, 'rgba(255,236,120,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(lx, lyy - 6, 26 + lv * 44, 0, 7); ctx.fill(); }
        ctx.beginPath(); ctx.arc(lx, lyy - 6, 10, Math.PI, 0); ctx.lineTo(lx + 10, lyy + 4); ctx.lineTo(lx - 10, lyy + 4); ctx.closePath();
        ctx.fillStyle = lv > 0 ? `rgb(255,${205 + lv * 40},${70 + lv * 80})` : '#e2e8f0'; ctx.fill(); ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#0f172a'; ctx.textAlign = 'center'; ctx.font = 'bold 12px "Noto Sans TC",sans-serif';
        ctx.fillText(lv === 0 ? 'LED 不亮' : lv > 0.6 ? 'LED 明亮' : 'LED 微亮', lx, lyy - 22);
        if (lv > 0) { // 電流流動的小點
          const ph2 = (time / 400) % 1;
          ctx.fillStyle = '#f59e0b';
          for (let i = 0; i < 4; i++) { const f = (ph2 + i / 4) % 1; ctx.beginPath(); ctx.arc(ex1 + (ex2 - ex1) * f, g.bottom - 34 - Math.sin(f * Math.PI) * 10, 2.5, 0, 7); ctx.fill(); }
        }
      }
      // 微觀放大鏡
      if (opt.micro) drawMicro(g);
    }

    function drawMicro(g) {
      const r = g.mr, cx = r + 14, cy = r + 14;
      // 鏡柄與指向線
      ctx.strokeStyle = 'rgba(30,41,59,.35)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(cx + r * 0.7, cy + r * 0.7); ctx.lineTo(g.bx + g.bw * 0.35, (g.lvl + g.bottom) / 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
      const rgb = liquidRGB(pH());
      ctx.fillStyle = `rgb(${rgb.map(v => Math.min(255, v + 18))})`; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      // 水分子（背景）
      const n = 22;
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996 + performance.now() / 4000 * (i % 2 ? 1 : -1), rad = Math.sqrt((i + 0.5) / n) * r * 0.92;
        const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
        ctx.fillStyle = 'rgba(56,189,248,.55)'; ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(x - 3, y + 2.4, 1.6, 0, 7); ctx.arc(x + 3, y + 2.4, 1.6, 0, 7); ctx.fill();
      }
      // 未溶晶體（格子）
      if (S.solid.salt > 0.5) {
        for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
          const x = cx - 20 + i * 10, y = cy + r * 0.62 + j * 10, isNa = (i + j) % 2 === 0;
          ctx.fillStyle = isNa ? SPECIES.na.c : SPECIES.cl.c; ctx.beginPath(); ctx.arc(x, y, isNa ? 4 : 5, 0, 7); ctx.fill();
        }
      }
      // 離子與分子
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const m of micro) {
        const sp = SPECIES[m.sp], x = cx + m.x * r, y = cy + m.y * r, s = sp.r * clamp(r / 80, 0.8, 1.15);
        ctx.fillStyle = sp.c;
        if (sp.hex) { ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = m.rot + k * Math.PI / 3; ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1; ctx.stroke(); continue; }
        if (sp.box) { rr(x - s, y - s * 0.7, s * 2, s * 1.4, 4); ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#fff'; ctx.font = `bold ${sp.t.length > 1 ? 8 : 11}px sans-serif`; ctx.fillText(sp.t, x, y + 0.5);
      }
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
      ctx.lineWidth = 6; ctx.strokeStyle = '#1e293b'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, 7); ctx.stroke();
      ctx.fillStyle = '#1e293b'; rr(cx - 34, cy + r - 4, 68, 18, 9); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center'; ctx.fillText('微觀放大（示意）', cx, cy + r + 8);
    }

    /* ---------------- HUD、日誌事件、任務 ---------------- */
    function hud() {
      const ph = pH(), un = S.solid.salt + S.solid.sugar + S.solid.soda, nat = nature(ph);
      $('#h-temp').textContent = `${Math.round(S.temp)}°C`;
      $('#h-vol').textContent = `${Math.round(S.water)} mL`;
      $('#h-ph').textContent = opt.phm ? `${nat}（pH ${ph.toFixed(1)}）` : (S.cabbage ? nat : '需用指示劑');
      $('#h-un').textContent = `${un.toFixed(1)} g`;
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
      $('#vl-contents').innerHTML = parts.join('') || '<div class="muted">只有清水</div>';
      // 中和色條
      const mk = $('#phmark'), now = $('#phnow');
      if (S.cabbage) {
        mk.style.display = 'block'; mk.style.left = `${clamp((ph - 1) / 12.5, 0, 1) * 100}%`; mk.style.background = `rgb(${cabbageRGB(ph)})`;
        const nm = cabbageName(ph);
        now.innerHTML = `目前：<b style="color:rgb(${cabbageRGB(ph)})">${nm}</b>（${nature(ph)}）` + (nm === '紫色' ? '　🎯 剛好接近中性！' : nm === '紅色' || nm === '粉紅色' ? '　→ 再加小蘇打水' : '　→ 加過頭了，補白醋');
      } else { mk.style.display = 'none'; }
      if (S.cabbage && (S.acid.vinegar + S.acid.lemon > 1e-6) && !done.has('purple')) log('小提示：用「③ 中和滴定」的<b>小蘇打水 1 mL</b> 一滴一滴加，邊按住攪拌邊看顏色，停在紫色就成功了。', 'hint-neutral');
      // 微觀圖例
      const present = [...new Set(micro.map(m => m.sp))];
      $('#vl-legend').innerHTML = opt.micro ? `<b>放大鏡裡有：</b><span><i class="lg" style="background:#38bdf8"></i>水分子</span>` + present.map(sp => `<span><i class="lg${SPECIES[sp].hex ? ' hex' : ''}" style="background:${SPECIES[sp].c}"></i>${SPECIES[sp].name}</span>`).join('') + (S.solid.salt > 0.5 ? '<span><i class="lg" style="background:linear-gradient(90deg,#8b5cf6 50%,#16a34a 50%)"></i>食鹽晶體（離子排列整齊）</span>' : '') : '';

      // 日誌事件
      for (const t of ['salt', 'sugar', 'soda']) {
        if (S.diss[t] > 0.3) log(t === 'salt' ? '食鹽溶解了！晶體變小、消失，放大鏡裡可以看到它分開成 <b>Na⁺</b> 和 <b>Cl⁻</b> 離子，散布在水分子之間。' : t === 'sugar' ? '砂糖溶解了！放大鏡裡糖是一顆顆完整的 <b>糖分子</b>，不會分開成帶電的離子。' : '小蘇打溶解了，分開成 Na⁺ 和 HCO₃⁻；水溶液呈弱鹼性。', 'dis-' + t);
        const cap = interp(SOL[t], S.temp) * S.water / 100;
        if (S.solid[t] > 0.5 && S.diss[t] >= cap - 0.1 && crystals.some(c => c.type === t && !c.grown && c.y > geo().lvl)) log(`${NAMES[t]}達到<b>飽和</b>：${Math.round(S.water)} mL、${Math.round(S.temp)}°C 的水最多只能溶解約 ${cap.toFixed(1)} g，多的沉在杯底。`, 'sat-' + t);
        if (crystals.some(c => c.type === t && c.grown)) log(`水分蒸發後，能溶解的量變少，溶不下的${NAMES[t]}重新<b>析出成結晶</b>（像海水曬鹽）。`, 'rec-' + t);
      }
      if (S.solid.sugar > 1 && S.temp < 30) S.sugarStuck = true;
      if (S.sugarStuck && S.temp > 40 && S.solid.sugar < 0.5 && S.diss.sugar > 0) log('水溫升高後，原本溶不掉的砂糖又溶解了：<b>砂糖的溶解量會隨水溫明顯增加</b>。', 'heatsugar');
      if (S.temp > 98) log('水<b>沸騰</b>了：水快速變成水蒸氣，杯中的水量會越來越少。', 'boil');
      if (S.co2Rate > 1e-5) log('冒泡！<b>小蘇打（鹼）和酸反應</b>產生二氧化碳氣體，同時酸鹼互相減弱（中和）。', 'co2');
      if (S.cabbage) {
        const nm = cabbageName(ph);
        if (S.mix > 0.6 && S.flags.cab !== nm) { S.flags.cab = nm; log(`高麗菜汁變成 <b style="color:rgb(${cabbageRGB(ph)})">${nm}</b> → 水溶液是<b>${nature(ph)}</b>。`); }
      }
      if (opt.probe) {
        const lv = ledLevel(), st = lv === 0 ? 0 : lv > 0.6 ? 2 : 1;
        if (S.flags.ledState !== st) {
          S.flags.ledState = st;
          log(st === 2 ? 'LED <b>明亮</b>：水中有大量帶電的<b>離子</b>可以移動，電流容易通過。' : st === 1 ? 'LED <b>微亮</b>：水中只有少量離子（例如醋酸大多以分子存在），導電較弱。' : 'LED <b>不亮</b>：水中幾乎沒有離子。' + (S.diss.sugar > 0.5 ? '糖分子不帶電，所以糖水不易導電。' : ''));
        }
      }
      if (S.paper && S.paperT > 0.9 && !S.paperLogged) {
        S.paperLogged = true;
        const red = S.paper === 'red', changed = red ? ph > 8.0 : ph < 5.5;
        log(`${red ? '紅' : '藍'}色石蕊試紙${changed ? (red ? '<b>變藍</b> → 鹼性' : '<b>變紅</b> → 酸性') : '沒有變色'}${!changed ? (red ? '（表示不是鹼性）' : '（表示不是酸性）') : ''}。`);
      }

      // 任務
      const chk = (id, cond) => { if (cond && !done.has(id)) { done.add(id); log(`🎉 任務完成：${MISSIONS.find(m => m[0] === id)[1]}`); } };
      chk('sat', S.flags['sat-salt']);
      chk('heatsugar', S.flags.heatsugar);
      chk('recryst', S.temp > 98 && crystals.some(c => c.grown));
      chk('purple', S.cabbage > 0 && S.co2 + S.acetate + S.citrate > 1e-5 && ph >= 6 && ph < 7.6 && S.mix > 0.6);
      chk('co2', S.co2 * 24000 > 40);
      chk('led', opt.probe && ledLevel() > 0.6);
      chk('sugarled', opt.probe && S.diss.sugar > 5 && ledLevel() === 0 && S.diss.salt + S.diss.soda < 0.01 && S.acid.vinegar + S.acid.lemon + S.base + S.acetate + S.citrate < 1e-6);
      $('#missions').innerHTML = MISSIONS.map(([id, txt]) => `<li class="${done.has(id) ? 'done' : ''}">${done.has(id) ? '✅' : '⬜'} ${txt}</li>`).join('');
    }

    let last = performance.now(), raf = 0, statT = 0;
    function loop(now) {
      if (!root.isConnected) { cancelAnimationFrame(raf); ro.disconnect(); return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      updateAnims(dt);
      for (let i = 0, n = opt.fast ? 5 : 1; i < n; i++) step(dt);
      if (opt.micro) updateMicro(dt);
      draw(now);
      statT += dt; if (statT > 0.2) { statT = 0; hud(); }
      raf = requestAnimationFrame(loop);
    }
    hud();
    raf = requestAnimationFrame(loop);
  }

  return { mount };
})();
