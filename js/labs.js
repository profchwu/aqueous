/* =========================================================
 * 互動實驗模組
 * 每個實驗：Labs.<name>(container, onInteract)
 * 數據說明（教學示意，取整數級距）：
 *  - 溶解度（每 100 公克水）：食鹽 20°C≈35.9 g、60°C≈37.1 g；
 *    蔗糖 20°C≈204 g、60°C≈287 g。以 1 mL 水 ≈ 1 g 計。
 *  - 紫色高麗菜汁：強酸紅、弱酸粉紅、中性紫、弱鹼藍~藍綠、強鹼綠~黃綠。
 *  - 石蕊試紙：酸性使藍色變紅，鹼性使紅色變藍，中性不變。
 * ========================================================= */
const Labs = (() => {
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  /* ---------- 共用：燒杯 SVG ---------- */
  function beakerSVG({ fill = '#bfe9f5', level = 0.62, pile = 0, bubbles = false, stir = false, label = '' }) {
    const top = 40 + (1 - level) * 150;
    const pileH = Math.min(pile, 1) * 34;
    let b = '';
    if (bubbles) for (let i = 0; i < 7; i++) {
      b += `<circle class="bub" cx="${70 + i * 15}" cy="${185 - (i % 3) * 10}" r="${3 + (i % 3)}" style="animation-delay:${i * 0.12}s"/>`;
    }
    return `
    <svg viewBox="0 0 220 230" class="beaker-svg" role="img" aria-label="燒杯">
      <defs>
        <clipPath id="bk"><path d="M45 30 L45 195 Q45 210 60 210 L160 210 Q175 210 175 195 L175 30 Z"/></clipPath>
      </defs>
      <g clip-path="url(#bk)">
        <rect x="40" y="${top}" width="140" height="${215 - top}" fill="${fill}" class="liquid"/>
        <path d="M40 ${top} q17 -6 35 0 t35 0 t35 0 t35 0 V${top + 8} H40Z" fill="#ffffff" opacity=".35" class="wave"/>
        ${pileH ? `<path d="M50 210 Q110 ${210 - pileH * 2} 170 210 Z" fill="#f8fafc" stroke="#cbd5e1"/>` : ''}
        ${b}
      </g>
      <path d="M45 30 L45 195 Q45 210 60 210 L160 210 Q175 210 175 195 L175 30" fill="none" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>
      <path d="M38 30 H52 M168 30 H182" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>
      ${[80, 120, 160].map(y => `<line x1="150" x2="170" y1="${y}" y2="${y}" stroke="#94a3b8" stroke-width="2"/>`).join('')}
      ${stir ? `<g class="stir"><rect x="104" y="8" width="7" height="190" rx="3" fill="#a16207" opacity=".85"/></g>` : ''}
      ${label ? `<text x="110" y="226" text-anchor="middle" class="svg-label">${label}</text>` : ''}
    </svg>`;
  }

  /* =======================================================
   * 1. 溶解實驗
   * ===================================================== */
  function dissolve(root, onInteract) {
    const SOL = { salt: { name: '食鹽', 20: 35.9, 60: 37.1 }, sugar: { name: '砂糖', 20: 204, 60: 287 } };
    const SCOOP = 5;
    const s = { sub: 'salt', vol: 50, temp: 20, added: 0, stir: false };
    const records = new Map();

    const ui = el(`
      <div class="lab lab-dissolve">
        <div class="lab-head"><span class="lab-badge">🔬 互動實驗</span><h4>溶解量模擬器</h4></div>
        <div class="lab-controls">
          <label>物質<select data-k="sub"><option value="salt">食鹽</option><option value="sugar">砂糖</option></select></label>
          <label>水量<select data-k="vol"><option value="50">50 mL</option><option value="100">100 mL</option></select></label>
          <label>水溫<select data-k="temp"><option value="20">20°C（室溫）</option><option value="60">60°C（溫水）</option></select></label>
        </div>
        <div class="lab-stage"><div class="stage-svg"></div><div class="stage-info" aria-live="polite"></div></div>
        <div class="lab-actions">
          <button type="button" class="btn-lab" data-a="1">＋ 加入 1 匙（5 g）並攪拌</button>
          <button type="button" class="btn-lab ghost" data-a="5">＋ 加入 5 匙</button>
          <button type="button" class="btn-lab ghost" data-a="reset">↺ 換一杯新的水</button>
        </div>
        <div class="lab-record"><div class="rec-title">📋 實驗紀錄（出現沉澱時自動記錄）</div><table><thead><tr><th>物質</th><th>水量</th><th>水溫</th><th>最多完全溶解</th></tr></thead><tbody></tbody></table></div>
        <p class="lab-note">＊每匙 5 公克；數值依常見溶解度資料換算，為教學示意。</p>
      </div>`);
    root.appendChild(ui);
    const stage = ui.querySelector('.stage-svg'), info = ui.querySelector('.stage-info'), tbody = ui.querySelector('tbody');

    function render() {
      const limit = SOL[s.sub][s.temp] * s.vol / 100;
      const total = s.added * SCOOP;
      const dis = Math.min(total, limit), un = Math.max(0, total - limit);
      const fill = s.temp === 60 ? '#a5e4f3' : '#c5ecf7';
      stage.innerHTML = beakerSVG({ fill, level: s.vol === 100 ? 0.78 : 0.45, pile: un / 40, stir: s.stir, label: `${SOL[s.sub].name}｜${s.vol} mL｜${s.temp}°C` });
      info.innerHTML = `
        <div class="kv"><span>已加入</span><b>${s.added} 匙（${total} g）</b></div>
        <div class="kv"><span>狀態</span><b class="${un ? 'warn' : 'ok'}">${s.added === 0 ? '清水' : un ? `杯底有溶不掉的${SOL[s.sub].name}` : '全部溶解，看不見顆粒'}</b></div>`;
      if (un > 0) {
        const key = `${s.sub}-${s.vol}-${s.temp}`;
        if (!records.has(key)) {
          records.set(key, true);
          const max = Math.floor(limit / SCOOP);
          tbody.insertAdjacentHTML('beforeend', `<tr><td>${SOL[s.sub].name}</td><td>${s.vol} mL</td><td>${s.temp}°C</td><td><b>${max} 匙</b>（約 ${Math.round(limit)} g）</td></tr>`);
        }
      }
    }
    ui.querySelectorAll('select').forEach(sel => sel.addEventListener('change', () => {
      s[sel.dataset.k] = sel.dataset.k === 'sub' ? sel.value : Number(sel.value);
      s.added = 0; onInteract(); render();
    }));
    ui.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.a;
      if (a === 'reset') s.added = 0; else s.added += Number(a);
      s.stir = a !== 'reset'; onInteract(); render();
      clearTimeout(s._t); s._t = setTimeout(() => { s.stir = false; render(); }, 900);
    }));
    render();
  }

  /* =======================================================
   * 2. 酸鹼指示劑實驗
   * ===================================================== */
  const SOLUTIONS = [
    { id: 'vinegar', name: '白醋', ph: 2.8, tint: '#fefce8' },
    { id: 'lemon', name: '檸檬汁', ph: 2.3, tint: '#fef9c3' },
    { id: 'soda', name: '汽水', ph: 3.5, tint: '#f0fdf4' },
    { id: 'salt', name: '食鹽水', ph: 7, tint: '#f0f9ff' },
    { id: 'sugar', name: '糖水', ph: 7, tint: '#f0f9ff' },
    { id: 'water', name: '蒸餾水', ph: 7, tint: '#f8fafc' },
    { id: 'baking', name: '小蘇打水', ph: 8.3, tint: '#f8fafc' },
    { id: 'soap', name: '肥皂水', ph: 10, tint: '#f1f5f9' },
    { id: 'lime', name: '石灰水', ph: 12.4, tint: '#f8fafc' }
  ];
  function cabbage(ph) {
    if (ph < 3) return { c: '#e11d48', n: '紅色' };
    if (ph < 6) return { c: '#ec4899', n: '粉紅色' };
    if (ph < 7.6) return { c: '#7c3aed', n: '紫色' };
    if (ph < 9) return { c: '#0e7490', n: '藍綠色' };
    if (ph < 11) return { c: '#0d9488', n: '藍綠色' };
    return { c: '#65a30d', n: '黃綠色' };
  }
  function litmus(paper, ph) {
    if (paper === 'red') return ph > 7.5 ? { c: '#2563eb', n: '變成藍色' } : { c: '#dc2626', n: '維持紅色（不變）' };
    return ph < 6.5 ? { c: '#dc2626', n: '變成紅色' } : { c: '#2563eb', n: '維持藍色（不變）' };
  }

  function indicator(root, onInteract) {
    const s = { sol: SOLUTIONS[0], tool: null };
    const ui = el(`
      <div class="lab lab-indicator">
        <div class="lab-head"><span class="lab-badge">🔬 互動實驗</span><h4>酸鹼指示劑檢測台</h4></div>
        <div class="chip-row" role="group" aria-label="選擇水溶液">${SOLUTIONS.map((x, i) => `<button type="button" class="chip ${i ? '' : 'on'}" data-s="${x.id}">${x.name}</button>`).join('')}</div>
        <div class="lab-stage"><div class="stage-svg"></div><div class="stage-info" aria-live="polite"></div></div>
        <div class="lab-actions">
          <button type="button" class="btn-lab tool-red" data-t="red">沾紅色石蕊試紙</button>
          <button type="button" class="btn-lab tool-blue" data-t="blue">沾藍色石蕊試紙</button>
          <button type="button" class="btn-lab tool-cab" data-t="cabbage">滴入紫色高麗菜汁</button>
        </div>
        <div class="lab-record"><div class="rec-title">📋 實驗紀錄</div><table><thead><tr><th>水溶液</th><th>紅色石蕊</th><th>藍色石蕊</th><th>高麗菜汁</th></tr></thead><tbody></tbody></table></div>
        <p class="lab-note">＊每換一杯，滴管與試紙都要換新或洗淨，避免互相污染。</p>
      </div>`);
    root.appendChild(ui);
    const stage = ui.querySelector('.stage-svg'), info = ui.querySelector('.stage-info'), tbody = ui.querySelector('tbody');
    const rec = {};

    function row(id) {
      const r = rec[id], name = SOLUTIONS.find(x => x.id === id).name;
      const cell = v => v ? `<span class="dot" style="background:${v.c}"></span>${v.n.replace('（不變）', '')}` : '—';
      let tr = tbody.querySelector(`[data-r="${id}"]`);
      if (!tr) { tr = document.createElement('tr'); tr.dataset.r = id; tbody.appendChild(tr); }
      tr.innerHTML = `<td>${name}</td><td>${cell(r.red)}</td><td>${cell(r.blue)}</td><td>${cell(r.cabbage)}</td>`;
    }
    function render() {
      const { sol, tool } = s;
      let fill = sol.tint, strip = '', msg = '請選擇一種檢測方式。';
      if (tool === 'cabbage') { const r = cabbage(sol.ph); fill = r.c; msg = `高麗菜汁呈現 <b style="color:${r.c}">${r.n}</b>`; }
      if (tool === 'red' || tool === 'blue') {
        const r = litmus(tool, sol.ph), base = tool === 'red' ? '#dc2626' : '#2563eb';
        strip = `<g class="strip"><rect x="98" y="-4" width="24" height="96" rx="3" fill="${base}"/><rect x="98" y="92" width="24" height="70" rx="3" fill="${r.c}"/></g>`;
        msg = `${tool === 'red' ? '紅' : '藍'}色石蕊試紙：<b style="color:${r.c}">${r.n}</b>`;
      }
      stage.innerHTML = beakerSVG({ fill, level: 0.5, label: sol.name }).replace('</svg>', strip + '</svg>');
      info.innerHTML = `<div class="kv"><span>水溶液</span><b>${sol.name}</b></div><div class="kv"><span>觀察</span><b>${msg}</b></div>`;
    }
    ui.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => {
      ui.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b));
      s.sol = SOLUTIONS.find(x => x.id === b.dataset.s); s.tool = null; onInteract(); render();
    }));
    ui.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => {
      s.tool = b.dataset.t; onInteract();
      const r = s.tool === 'cabbage' ? cabbage(s.sol.ph) : litmus(s.tool, s.sol.ph);
      (rec[s.sol.id] = rec[s.sol.id] || {})[s.tool] = r; row(s.sol.id); render();
    }));
    render();
  }

  /* =======================================================
   * 3. 導電性實驗（LED 簡易電路）
   * ===================================================== */
  function conduct(root, onInteract) {
    const LIQ = [
      { id: 'salt', name: '食鹽水', g: 1 }, { id: 'baking', name: '小蘇打水', g: 0.8 },
      { id: 'vinegar', name: '白醋', g: 0.45 }, { id: 'lemon', name: '檸檬汁', g: 0.55 },
      { id: 'sugar', name: '糖水', g: 0 }, { id: 'water', name: '蒸餾水', g: 0 }, { id: 'alcohol', name: '酒精', g: 0 }
    ];
    const s = { liq: null, dirty: false };
    const ui = el(`
      <div class="lab lab-conduct">
        <div class="lab-head"><span class="lab-badge">🔬 互動實驗</span><h4>水溶液導電測試器</h4></div>
        <div class="chip-row" role="group" aria-label="選擇液體">${LIQ.map(x => `<button type="button" class="chip" data-l="${x.id}">${x.name}</button>`).join('')}</div>
        <div class="lab-stage"><div class="stage-svg"></div><div class="stage-info" aria-live="polite"></div></div>
        <div class="lab-actions"><button type="button" class="btn-lab ghost" data-wash>🚿 用清水洗淨、擦乾電極</button></div>
        <div class="lab-record"><div class="rec-title">📋 實驗紀錄</div><table><thead><tr><th>液體</th><th>LED 燈</th><th>結果</th></tr></thead><tbody></tbody></table></div>
        <p class="lab-note">＊電路：2 顆電池＋LED＋電線＋2 支電極。真實實驗請在老師指導下進行，不可使用家用插座電源。</p>
      </div>`);
    root.appendChild(ui);
    const stage = ui.querySelector('.stage-svg'), info = ui.querySelector('.stage-info'), tbody = ui.querySelector('tbody');

    function render() {
      const g = s.liq ? s.liq.g : 0, on = g > 0;
      const glow = on ? `<circle cx="110" cy="38" r="${18 + g * 18}" fill="#fde047" opacity="${0.25 + g * 0.45}" class="glow"/>` : '';
      stage.innerHTML = `
      <svg viewBox="0 0 220 260" class="beaker-svg" role="img" aria-label="導電電路">
        <path d="M60 150 V60 H95 M125 60 H160 V150" fill="none" stroke="#334155" stroke-width="3"/>
        <rect x="18" y="80" width="30" height="56" rx="4" fill="#475569"/><rect x="26" y="74" width="14" height="7" fill="#475569"/>
        <text x="33" y="112" text-anchor="middle" fill="#fff" font-size="11">電池</text>
        <path d="M48 108 H60" stroke="#334155" stroke-width="3"/>
        ${glow}
        <path d="M97 60 V40 a13 13 0 0 1 26 0 V60 Z" fill="${on ? '#facc15' : '#e2e8f0'}" stroke="#64748b" stroke-width="2"/>
        <text x="110" y="82" text-anchor="middle" class="svg-label">LED</text>
        <g transform="translate(0,40)">
          <clipPath id="bk2"><path d="M45 100 L45 195 Q45 210 60 210 L160 210 Q175 210 175 195 L175 100 Z"/></clipPath>
          <rect x="45" y="${s.liq ? 125 : 210}" width="130" height="90" fill="#cdeefa" clip-path="url(#bk2)"/>
          <path d="M45 100 L45 195 Q45 210 60 210 L160 210 Q175 210 175 195 L175 100" fill="none" stroke="#64748b" stroke-width="4"/>
          <rect x="55" y="105" width="10" height="80" fill="#94a3b8"/><rect x="155" y="105" width="10" height="80" fill="#94a3b8"/>
        </g>
        <text x="110" y="256" text-anchor="middle" class="svg-label">${s.liq ? s.liq.name : '請選擇液體'}</text>
      </svg>`;
      const level = g === 0 ? '不亮' : g > 0.7 ? '明亮' : '微亮';
      info.innerHTML = s.liq
        ? `<div class="kv"><span>LED 燈</span><b class="${on ? 'ok' : 'warn'}">${level}</b></div><div class="kv"><span>判斷</span><b>${on ? '可以導電' : '不易導電'}</b></div>${s.dirty ? '<div class="tip">⚠️ 換液體前記得先洗淨電極喔！</div>' : ''}`
        : '<div class="kv"><span>提示</span><b>點選上方液體，把電極放入測試</b></div>';
    }
    ui.querySelectorAll('[data-l]').forEach(b => b.addEventListener('click', () => {
      const next = LIQ.find(x => x.id === b.dataset.l);
      s.dirty = !!(s.liq && s.liq.id !== next.id && s.used);
      ui.querySelectorAll('[data-l]').forEach(x => x.classList.toggle('on', x === b));
      s.liq = next; s.used = true; onInteract(); render();
      let tr = tbody.querySelector(`[data-r="${next.id}"]`);
      if (!tr) { tr = document.createElement('tr'); tr.dataset.r = next.id; tbody.appendChild(tr); }
      tr.innerHTML = `<td>${next.name}</td><td>${next.g === 0 ? '不亮' : next.g > 0.7 ? '明亮' : '微亮'}</td><td>${next.g ? '可導電' : '不易導電'}</td>`;
    }));
    ui.querySelector('[data-wash]').addEventListener('click', () => { s.used = false; s.dirty = false; onInteract(); render(); });
    render();
  }

  /* =======================================================
   * 4. 酸鹼中和實驗
   * ===================================================== */
  function neutralize(root, onInteract) {
    const s = { ml: 0, bub: false };
    const hist = [];
    const ui = el(`
      <div class="lab lab-neutral">
        <div class="lab-head"><span class="lab-badge">🔬 互動實驗</span><h4>酸鹼中和觀察</h4></div>
        <p class="lab-desc">燒杯中有 20 mL 白醋，已滴入紫色高麗菜汁。慢慢加入小蘇打水，觀察顏色變化。</p>
        <div class="lab-stage"><div class="stage-svg"></div><div class="stage-info" aria-live="polite"></div></div>
        <div class="lab-actions">
          <button type="button" class="btn-lab" data-a="add">＋ 加入 4 mL 小蘇打水</button>
          <button type="button" class="btn-lab ghost" data-a="reset">↺ 重新開始</button>
        </div>
        <div class="lab-record"><div class="rec-title">📋 顏色變化紀錄</div><div class="hist"></div></div>
        <p class="lab-note">＊小蘇打水和白醋反應會產生二氧化碳氣泡；顏色變化為教學示意。</p>
      </div>`);
    root.appendChild(ui);
    const stage = ui.querySelector('.stage-svg'), info = ui.querySelector('.stage-info'), histEl = ui.querySelector('.hist');
    function ph(ml) { return ml < 8 ? 2.8 + ml * 0.15 : ml < 16 ? 4 + (ml - 8) * 0.35 : ml < 24 ? 7 : 8.3; }
    function render() {
      const p = ph(s.ml), c = cabbage(p);
      stage.innerHTML = beakerSVG({ fill: c.c, level: 0.35 + Math.min(s.ml, 40) / 100, bubbles: s.bub && p < 8, label: `已加入 ${s.ml} mL` });
      const nature = p < 6.5 ? '酸性' : p < 7.6 ? '接近中性' : '鹼性';
      info.innerHTML = `<div class="kv"><span>顏色</span><b style="color:${c.c}">${c.n}</b></div><div class="kv"><span>性質</span><b>${nature}</b></div>`;
      histEl.innerHTML = hist.map(h => `<span class="swatch" style="background:${h.c}" title="${h.ml} mL：${h.n}"><em>${h.ml}</em></span>`).join('<i>→</i>');
    }
    ui.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.a === 'reset') { s.ml = 0; hist.length = 0; }
      else { s.ml = Math.min(s.ml + 4, 40); s.bub = true; clearTimeout(s._t); s._t = setTimeout(() => { s.bub = false; render(); }, 1400); }
      const c = cabbage(ph(s.ml));
      if (!hist.length || hist[hist.length - 1].n !== c.n) hist.push({ ml: s.ml, ...c });
      onInteract(); render();
    }));
    hist.push({ ml: 0, ...cabbage(ph(0)) });
    render();
  }

  return { dissolve, indicator, conduct, neutralize };
})();
