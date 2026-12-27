/* ADAPT 6.0 — Unified Glass Command Dock, Low Battery Mode, Proof Ring,
 * AI Adaptation Coach, Custom Reward Shop, Holographic Player Card & Data Backup.
 */
(function () {
  const V6_KEY = 'adapt_v6_state_v1';
  const SHOP_KEY = 'adapt_v4_rewards_v1';
  const STORE_KEY = 'adapt_app_v3';
  const HOLD_MS = 2200;
  const COOLDOWN_MS = 60 * 1000;

  const RANKS = [
    { key: 'seed', name: 'Seed', minLevel: 1, maxLevel: 4 },
    { key: 'spark', name: 'Spark', minLevel: 5, maxLevel: 9 },
    { key: 'builder', name: 'Builder', minLevel: 10, maxLevel: 19 },
    { key: 'flow', name: 'Flow', minLevel: 20, maxLevel: 34 },
    { key: 'vanguard', name: 'Vanguard', minLevel: 35, maxLevel: 49 },
    { key: 'apex', name: 'Apex', minLevel: 50, maxLevel: Infinity }
  ];

  const ARCS = [
    { id: 'comeback', name: 'Arc 1 · The Ground Floor', starter: '5-minute Ignition Sprint' },
    { id: 'focus', name: 'Arc 2 · Clarity Protocol', starter: 'Phone in other room (5 min)' },
    { id: 'discipline', name: 'Arc 3 · Unbroken Rhythm', starter: 'One promise kept before noon' },
    { id: 'balance', name: 'Arc 4 · Calm Rebuild', starter: '2-minute breath & stretch' }
  ];

  const STRATEGIES = {
    calm: {
      energy: 'Your battery is low, not broken. Flip Low Battery Mode and shrink today to a 2-minute win—showing up at 10% keeps the comeback alive.',
      focus: 'Set the phone face-down out of reach and run one 5-minute Ignition Sprint. Calm momentum beats forcing two hours.',
      environment: 'Clear just one square foot of space or lay the tool out tonight so tomorrow takes zero willpower.',
      fear: 'You do not need the whole staircase. Snap in one tiny piece right now—your situation is not permanent.'
    },
    lockin: {
      energy: 'Low energy is normal. The old version of you waits to feel ready—give me five focused minutes and shift the state.',
      focus: 'Cut the noise. Five-minute sprint, zero switching, three-word proof note when done. No negotiation.',
      environment: 'If the room pulls you off track, reset it in 30 seconds or move. Own your space.',
      fear: 'Doubt dies under real reps. Shatter the hesitation and lock in one verified piece now.'
    }
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(V6_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          tone: parsed.tone || 'calm',
          lowBattery: Boolean(parsed.lowBattery),
          arcId: parsed.arcId || 'comeback',
          verifiedXp: Number(parsed.verifiedXp) || 0,
          shards: Number(parsed.shards) || 0,
          verifiedCount: Number(parsed.verifiedCount) || 0,
          recoveryTokens: Number(parsed.recoveryTokens ?? 1),
          lastVisit: Number(parsed.lastVisit) || Date.now(),
          lastVerifyAt: Number(parsed.lastVerifyAt) || 0,
          comebackActive: Boolean(parsed.comebackActive),
          activePiece: parsed.activePiece || '5-minute Ignition Sprint',
          lastAdvice: parsed.lastAdvice || '',
          reasons: parsed.reasons || { energy: 0, focus: 0, environment: 0, fear: 0 }
        };
      }
    } catch {}
    return {
      tone: 'calm',
      lowBattery: false,
      arcId: 'comeback',
      verifiedXp: 0,
      shards: 0,
      verifiedCount: 0,
      recoveryTokens: 1,
      lastVisit: Date.now(),
      lastVerifyAt: 0,
      comebackActive: false,
      activePiece: '5-minute Ignition Sprint',
      lastAdvice: '',
      reasons: { energy: 0, focus: 0, environment: 0, fear: 0 }
    };
  }

  function saveState(s) {
    try { localStorage.setItem(V6_KEY, JSON.stringify(s)); } catch {}
  }

  function loadShop() {
    try {
      const raw = localStorage.getItem(SHOP_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return {
      spent: 0,
      items: [
        { id: 'r1', title: 'Guilt-free episode', cost: 2 },
        { id: 'r2', title: 'Favorite coffee / treat', cost: 3 },
        { id: 'r3', title: '1 hour gaming', cost: 5 }
      ]
    };
  }

  function saveShop(shop) {
    try { localStorage.setItem(SHOP_KEY, JSON.stringify(shop)); } catch {}
  }

  function getLegacyXp() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return 0;
      const p = JSON.parse(raw);
      return Math.max(0, Number(p?.xp || p?.lifetimeStats?.totalXp || 0));
    } catch {
      return 0;
    }
  }

  function getLevelFromXp(totalXp) {
    let remaining = Math.max(0, Math.floor(Number(totalXp) || 0));
    let level = 1;
    while (remaining >= 100 * level) {
      remaining -= 100 * level;
      level += 1;
    }
    return level;
  }

  function getRank(totalXp) {
    const level = getLevelFromXp(totalXp);
    const rank = RANKS.find((r) => level >= r.minLevel && level <= r.maxLevel) || RANKS[0];
    return { ...rank, level };
  }

  function getTopPattern(reasons) {
    const entries = Object.entries(reasons || {}).filter(([, v]) => v > 0);
    if (!entries.length) return 'Log one setback in Coach to unlock Pattern Sight.';
    entries.sort((a, b) => b[1] - a[1]);
    const [k, v] = entries[0];
    const map = {
      energy: `Energy is your #1 blocker (${v}×). Try morning pieces or Low Battery Mode.`,
      focus: `Focus drift hits most (${v}×). Use 5-min Ignition Sprints before deep work.`,
      environment: `Environment trips you up most (${v}×). Pre-set your space the night before.`,
      fear: `Doubt/perfectionism shows up most (${v}×). Hit "Shrink It" to start smaller.`
    };
    return map[k] || 'Keep logging reps to sharpen Pattern Sight.';
  }

  function init() {
    if (document.getElementById('v6-cmd-dock')) return;

    const initial = loadState();
    const now = Date.now();
    if (now - initial.lastVisit > 5 * 24 * 60 * 60 * 1000) {
      initial.comebackActive = true;
    }
    initial.lastVisit = now;
    saveState(initial);
    document.body.classList.toggle('v6-low-battery', initial.lowBattery);

    const dock = document.createElement('nav');
    dock.id = 'v6-cmd-dock';
    dock.className = 'v6-cmd-dock';
    dock.setAttribute('aria-label', 'ADAPT 6 Command Dock');
    dock.innerHTML = `
      <button type="button" class="v6-dock-btn is-primary" data-v6-open="core">ADAPT Core</button>
      <button type="button" class="v6-dock-btn" data-v6-open="coach">Coach</button>
      <button type="button" class="v6-dock-btn" data-v6-open="rewards">Rewards</button>
      <button type="button" class="v6-dock-btn" data-v6-open="card">Player Card</button>
      <button type="button" class="v6-dock-btn" id="v6-sound-btn" aria-label="Toggle sound">Sound</button>
    `;

    const backdrop = document.createElement('div');
    backdrop.className = 'v6-sheet-backdrop';
    backdrop.id = 'v6-sheet-backdrop';

    const sheet = document.createElement('div');
    sheet.className = 'v6-sheet';
    sheet.id = 'v6-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'ADAPT 6.0 Core');

    let activeTab = 'core';
    let holdTimer = null;
    let lastTick = 0;

    function updateSoundLabel() {
      const btn = dock.querySelector('#v6-sound-btn');
      if (!btn || !window.ADAPT_V6_AUDIO) return;
      btn.textContent = window.ADAPT_V6_AUDIO.isMuted() ? 'Muted' : 'Sound';
    }

    function openSheet(tab) {
      activeTab = tab || 'core';
      backdrop.classList.add('is-open');
      sheet.classList.add('is-open');
      if (window.ADAPT_V6_AUDIO) window.ADAPT_V6_AUDIO.click();
      renderSheet();
    }

    function closeSheet() {
      if (holdTimer) {
        clearInterval(holdTimer);
        holdTimer = null;
      }
      backdrop.classList.remove('is-open');
      sheet.classList.remove('is-open');
    }

    function renderSheet() {
      const s = loadState();
      const totalXp = getLegacyXp() + s.verifiedXp;
      const rank = getRank(totalXp);
      const crest = window.ADAPT_V6_CRESTS ? window.ADAPT_V6_CRESTS[rank.key] : null;
      const arc = ARCS.find((a) => a.id === s.arcId) || ARCS[0];
      const cooldownLeft = Math.max(0, Math.ceil((s.lastVerifyAt + COOLDOWN_MS - Date.now()) / 1000));
      const shop = loadShop();
      const shardBalance = Math.max(0, s.shards - (shop.spent || 0));

      let bodyHtml = '';

      if (activeTab === 'core') {
        const circ = 2 * Math.PI * 48;
        bodyHtml = `
          <div style="display:flex;align-items:center;gap:14px;padding:12px;border-radius:16px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);margin-bottom:14px;">
            <div class="v6-momentum-orb" aria-hidden="true"></div>
            <div style="flex:1;min-width:0;">
              <div style="font-size:0.72rem;letter-spacing:0.06em;text-transform:uppercase;color:#7dd3fc;">${esc(arc.name)}</div>
              <div style="font-family:var(--font-display);font-weight:700;font-size:1.1rem;">Lvl ${rank.level} · ${esc(rank.name)} <span class="v6-num" style="font-size:0.86rem;color:#7dd3fc;">(${totalXp} XP)</span></div>
              <div style="font-size:0.76rem;color:#94a3b8;">${s.shards} Shards · ${s.recoveryTokens} Recovery Token${s.recoveryTokens === 1 ? '' : 's'}</div>
            </div>
            <button type="button" class="v6-dock-btn ${s.lowBattery ? 'is-primary' : ''}" id="v6-battery-btn" style="border:1px solid rgba(255,255,255,0.16);font-size:0.72rem;">
              ${s.lowBattery ? 'Low Batt ON' : 'Low Batt'}
            </button>
          </div>
          ${s.comebackActive ? `<div style="padding:9px 12px;border-radius:12px;background:rgba(52,211,153,0.12);border:1px solid rgba(52,211,153,0.4);color:#6ee7b7;font-size:0.8rem;margin-bottom:12px;">Comeback Arc Active — 2× XP &amp; Shards on your next verified piece.</div>` : ''}
          <div style="padding:14px;border-radius:16px;background:rgba(15,23,42,0.65);border:1px solid rgba(255,255,255,0.08);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <strong style="font-size:0.86rem;">Next Verified Piece</strong>
              <button type="button" class="v6-dock-btn" id="v6-shrink-btn" style="border:1px solid rgba(255,255,255,0.14);padding:4px 10px;font-size:0.72rem;">Shrink It</button>
            </div>
            <div style="font-size:0.9rem;color:#e0f2fe;margin-bottom:10px;">${esc(s.activePiece)}</div>
            <input type="text" id="v6-proof-note" class="v5-proof-input" placeholder="3-word proof note (e.g. desk clear, wiped)" />
            <div class="v6-ring-wrap">
              <button type="button" class="v6-hold-ring-btn" id="v6-hold-ring" ${cooldownLeft > 0 ? 'disabled' : ''}>
                <svg viewBox="0 0 112 112" aria-hidden="true">
                  <circle cx="56" cy="56" r="48" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="5"/>
                  <circle id="v6-ring-arc" cx="56" cy="56" r="48" fill="none" stroke="#00d4ff" stroke-width="5" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${circ}"/>
                </svg>
                <span class="v6-ring-label" id="v6-ring-label">${cooldownLeft > 0 ? `WAIT<br>${cooldownLeft}s` : 'HOLD TO<br>VERIFY'}</span>
              </button>
              <span style="font-size:0.74rem;color:#94a3b8;" id="v6-hold-hint">${cooldownLeft > 0 ? 'ADAPT Core counts real reps, not fast taps.' : 'Hold 2.2s after adding your 3-word proof'}</span>
            </div>
          </div>
          <div style="display:flex;gap:8px;margin-top:12px;">
            <select id="v6-arc-select" class="select" style="flex:1;font-size:0.8rem;" aria-label="Choose your Arc">
              ${ARCS.map((a) => `<option value="${a.id}" ${a.id === s.arcId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
            </select>
            <button type="button" class="v6-dock-btn" id="v6-export-btn" style="border:1px solid rgba(255,255,255,0.16);font-size:0.75rem;">Export JSON</button>
          </div>
        `;
      } else if (activeTab === 'coach') {
        bodyHtml = `
          <div style="margin-bottom:10px;">
            <div style="font-size:0.78rem;color:#94a3b8;margin-bottom:6px;">Coach Tone</div>
            <div class="v5-tone-toggle">
              <button type="button" class="v5-tone-btn ${s.tone === 'calm' ? 'active' : ''}" data-v6-tone="calm">Calm Rebuild</button>
              <button type="button" class="v5-tone-btn ${s.tone === 'lockin' ? 'active' : ''}" data-v6-tone="lockin">Lock-In</button>
            </div>
          </div>
          <div style="font-size:0.8rem;color:#cbd5e1;margin-bottom:6px;">What blocked you? Shatter &amp; rebuild:</div>
          <div class="v5-reason-grid">
            <button type="button" class="v5-reason-btn" data-v6-reason="energy">Energy</button>
            <button type="button" class="v5-reason-btn" data-v6-reason="focus">Focus Drift</button>
            <button type="button" class="v5-reason-btn" data-v6-reason="environment">Environment</button>
            <button type="button" class="v5-reason-btn" data-v6-reason="fear">Doubt / Fear</button>
          </div>
          ${s.lastAdvice ? `<div class="v5-advice-box">${esc(s.lastAdvice)}</div>` : ''}
          <div style="margin-top:14px;padding:12px;border-radius:14px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);">
            <div style="font-size:0.72rem;letter-spacing:0.06em;text-transform:uppercase;color:#a5b4fc;margin-bottom:4px;">Pattern Sight</div>
            <div style="font-size:0.82rem;color:#e2e8f0;">${esc(getTopPattern(s.reasons))}</div>
          </div>
        `;
      } else if (activeTab === 'rewards') {
        bodyHtml = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <strong style="font-size:0.9rem;">Verified Reward Shop</strong>
            <span class="v6-chip v6-num">${shardBalance} Shard${shardBalance === 1 ? '' : 's'} available</span>
          </div>
          <div style="font-size:0.76rem;color:#94a3b8;margin-bottom:10px;">Only verified pieces mint Shards—so real-life rewards stay earned.</div>
          ${shop.items.map((it) => `
            <div class="v4-shop-row">
              <div>
                <div style="font-size:0.86rem;font-weight:500;">${esc(it.title)}</div>
                <div style="font-size:0.74rem;color:#94a3b8;">${it.cost} Shard${it.cost === 1 ? '' : 's'}</div>
              </div>
              <button type="button" class="v6-dock-btn ${shardBalance >= it.cost ? 'is-primary' : ''}" data-v6-redeem="${esc(it.id)}" ${shardBalance < it.cost ? 'disabled style="opacity:0.45;"' : ''}>Redeem</button>
            </div>
          `).join('')}
          <form class="v4-shop-form" id="v6-shop-form">
            <input type="text" id="v6-shop-title" placeholder="Custom real-life reward..." required style="flex:1;" />
            <input type="number" id="v6-shop-cost" min="1" value="2" required style="width:62px;" />
            <button type="submit" class="v6-dock-btn is-primary">Add</button>
          </form>
        `;
      } else if (activeTab === 'card') {
        bodyHtml = `
          <div class="v6-holo-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;">
              <div>
                <div style="font-size:0.68rem;letter-spacing:0.1em;text-transform:uppercase;color:#7dd3fc;">ADAPT 8.0 · PLAYER CARD</div>
                <div style="font-family:var(--font-display);font-size:1.55rem;font-weight:700;margin-top:2px;">Lvl ${rank.level} · ${esc(rank.name)}</div>
                <div style="font-size:0.78rem;color:#cbd5e1;">${esc(arc.name)}</div>
              </div>
              <div style="width:58px;height:58px;">${crest ? crest.svg : ''}</div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding-top:14px;border-top:1px solid rgba(255,255,255,0.12);">
              <div>
                <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Total XP</div>
                <div class="v6-num" style="font-family:var(--font-display);font-size:1.15rem;font-weight:700;">${totalXp}</div>
              </div>
              <div>
                <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Verified</div>
                <div class="v6-num" style="font-family:var(--font-display);font-size:1.15rem;font-weight:700;">${s.verifiedCount}</div>
              </div>
              <div>
                <div style="font-size:0.68rem;color:#94a3b8;text-transform:uppercase;">Shards</div>
                <div class="v6-num" style="font-family:var(--font-display);font-size:1.15rem;font-weight:700;">${s.shards}</div>
              </div>
            </div>
          </div>
          <p style="font-size:0.76rem;color:#94a3b8;margin:12px 0 0;text-align:center;">Privacy-safe card: zero private notes or photos shown. Screenshot to share your arc.</p>
        `;
      }

      sheet.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-family:var(--font-display);font-size:1.08rem;">ADAPT <span style="color:var(--accent);">8.0</span></strong>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="v7-theme-toggle" id="v7-sheet-theme-btn" data-v7-theme-toggle style="min-height:30px;padding:4px 10px;font-size:0.74rem;"></button>
            <button type="button" class="v6-dock-btn" id="v6-close-sheet" aria-label="Close">Close</button>
          </div>
        </div>
        <div class="v6-sheet-tabs" role="tablist">
          <button type="button" class="v6-sheet-tab ${activeTab === 'core' ? 'active' : ''}" data-v6-tab="core">Core</button>
          <button type="button" class="v6-sheet-tab ${activeTab === 'coach' ? 'active' : ''}" data-v6-tab="coach">Coach</button>
          <button type="button" class="v6-sheet-tab ${activeTab === 'rewards' ? 'active' : ''}" data-v6-tab="rewards">Rewards</button>
          <button type="button" class="v6-sheet-tab ${activeTab === 'card' ? 'active' : ''}" data-v6-tab="card">Card</button>
        </div>
        ${bodyHtml}
      `;

      wireSheetEvents();
    }

    function wireSheetEvents() {
      const closeBtn = sheet.querySelector('#v6-close-sheet');
      if (closeBtn) closeBtn.addEventListener('click', closeSheet);

      const sheetThemeBtn = sheet.querySelector('#v7-sheet-theme-btn');
      if (sheetThemeBtn && window.ADAPT_V7_THEME) {
        window.ADAPT_V7_THEME.applyTheme(window.ADAPT_V7_THEME.getTheme(), false);
        sheetThemeBtn.addEventListener('click', () => window.ADAPT_V7_THEME.toggleTheme());
      }

      sheet.querySelectorAll('[data-v6-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          activeTab = b.dataset.v6Tab;
          if (window.ADAPT_V6_AUDIO) window.ADAPT_V6_AUDIO.click();
          renderSheet();
        });
      });

      const battBtn = sheet.querySelector('#v6-battery-btn');
      if (battBtn) {
        battBtn.addEventListener('click', () => {
          const cur = loadState();
          cur.lowBattery = !cur.lowBattery;
          if (cur.lowBattery) cur.activePiece = '2-minute recovery win (keep the ember lit)';
          saveState(cur);
          document.body.classList.toggle('v6-low-battery', cur.lowBattery);
          if (window.ADAPT_V6_AUDIO) window.ADAPT_V6_AUDIO.click();
          renderSheet();
        });
      }

      const shrinkBtn = sheet.querySelector('#v6-shrink-btn');
      if (shrinkBtn) {
        shrinkBtn.addEventListener('click', () => {
          const cur = loadState();
          cur.activePiece = '2-minute starter step (no pressure)';
          saveState(cur);
          if (window.ADAPT_V6_AUDIO) window.ADAPT_V6_AUDIO.click();
          renderSheet();
        });
      }

      const arcSel = sheet.querySelector('#v6-arc-select');
      if (arcSel) {
        arcSel.addEventListener('change', () => {
          const cur = loadState();
          const chosen = ARCS.find((a) => a.id === arcSel.value);
          if (chosen) {
            cur.arcId = chosen.id;
            cur.activePiece = chosen.starter;
            saveState(cur);
            renderSheet();
          }
        });
      }

      const exportBtn = sheet.querySelector('#v6-export-btn');
      if (exportBtn) {
        exportBtn.addEventListener('click', () => {
          const backup = {
            exportedAt: new Date().toISOString(),
            adaptV6: loadState(),
            rewards: loadShop(),
            appStoreRaw: localStorage.getItem(STORE_KEY) || null
          };
          const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `adapt-6-backup-${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
      }

      sheet.querySelectorAll('[data-v6-tone]').forEach((b) => {
        b.addEventListener('click', () => {
          const cur = loadState();
          cur.tone = b.dataset.v6Tone;
          saveState(cur);
          if (window.ADAPT_V6_AUDIO) window.ADAPT_V6_AUDIO.click();
          renderSheet();
        });
      });

      sheet.querySelectorAll('[data-v6-reason]').forEach((b) => {
        b.addEventListener('click', () => {
          const cur = loadState();
          const r = b.dataset.v6Reason;
          cur.reasons[r] = (cur.reasons[r] || 0) + 1;
          cur.lastAdvice = STRATEGIES[cur.tone][r] || '';
          saveState(cur);
          if (window.ADAPT_V6_AUDIO) window.ADAPT_V6_AUDIO.snap();
          renderSheet();
        });
      });

      sheet.querySelectorAll('[data-v6-redeem]').forEach((b) => {
        b.addEventListener('click', () => {
          const cur = loadState();
          const shop = loadShop();
          const item = shop.items.find((x) => x.id === b.dataset.v6Redeem);
          if (!item || cur.shards - (shop.spent || 0) < item.cost) return;
          shop.spent = (shop.spent || 0) + item.cost;
          saveShop(shop);
          if (window.ADAPT_V6_AUDIO) window.ADAPT_V6_AUDIO.snap();
          if (window.ADAPT_V6_MOTION) window.ADAPT_V6_MOTION.triggerSigilBurst();
          renderSheet();
        });
      });

      const shopForm = sheet.querySelector('#v6-shop-form');
      if (shopForm) {
        shopForm.addEventListener('submit', (e) => {
          e.preventDefault();
          const title = sheet.querySelector('#v6-shop-title').value.trim();
          const cost = Math.max(1, Math.floor(Number(sheet.querySelector('#v6-shop-cost').value) || 1));
          if (!title) return;
          const shop = loadShop();
          shop.items.push({ id: 'r_' + Date.now(), title, cost });
          saveShop(shop);
          renderSheet();
        });
      }

      const ringBtn = sheet.querySelector('#v6-hold-ring');
      const ringArc = sheet.querySelector('#v6-ring-arc');
      const ringLbl = sheet.querySelector('#v6-ring-label');
      const hint = sheet.querySelector('#v6-hold-hint');
      if (ringBtn && !ringBtn.disabled && ringArc) {
        const circ = 2 * Math.PI * 48;
        const stop = () => {
          if (holdTimer) {
            clearInterval(holdTimer);
            holdTimer = null;
          }
          ringArc.style.strokeDashoffset = String(circ);
        };
        const start = () => {
          const noteEl = sheet.querySelector('#v6-proof-note');
          const words = (noteEl ? noteEl.value.trim() : '').split(/\s+/).filter(Boolean);
          if (words.length < 3) {
            if (hint) hint.textContent = 'Add at least 3 words describing what you finished.';
            if (window.ADAPT_V6_AUDIO) window.ADAPT_V6_AUDIO.click();
            return;
          }
          const t0 = Date.now();
          stop();
          holdTimer = setInterval(() => {
            const pct = Math.min(100, ((Date.now() - t0) / HOLD_MS) * 100);
            ringArc.style.strokeDashoffset = String(circ * (1 - pct / 100));
            if (Date.now() - lastTick > 190 && window.ADAPT_V6_AUDIO) {
              lastTick = Date.now();
              window.ADAPT_V6_AUDIO.chargeTick(pct);
            }
            if (pct >= 100) {
              stop();
              const cur = loadState();
              const mult = cur.comebackActive ? 2 : 1;
              cur.verifiedXp += 35 * mult;
              cur.shards += 1 * mult;
              cur.verifiedCount += 1;
              cur.lastVerifyAt = Date.now();
              cur.comebackActive = false;
              cur.lastAdvice = `Verified! +${35 * mult} XP and +${1 * mult} Shard locked in.`;
              saveState(cur);
              if (navigator.vibrate) navigator.vibrate([25, 35, 55]);
              if (window.ADAPT_V6_AUDIO) window.ADAPT_V6_AUDIO.levelUp();
              if (window.ADAPT_V6_MOTION) window.ADAPT_V6_MOTION.triggerSigilBurst();
              if (ringLbl) ringLbl.innerHTML = 'LOCKED<br>IN!';
              renderSheet();
            }
          }, 30);
        };
        ringBtn.addEventListener('pointerdown', start);
        ringBtn.addEventListener('pointerup', stop);
        ringBtn.addEventListener('pointerleave', stop);
        ringBtn.addEventListener('pointercancel', stop);
      }
    }

    dock.querySelectorAll('[data-v6-open]').forEach((b) => {
      b.addEventListener('click', () => openSheet(b.dataset.v6Open));
    });
    const soundBtn = dock.querySelector('#v6-sound-btn');
    if (soundBtn) {
      soundBtn.addEventListener('click', () => {
        if (!window.ADAPT_V6_AUDIO) return;
        window.ADAPT_V6_AUDIO.setMuted(!window.ADAPT_V6_AUDIO.isMuted());
        updateSoundLabel();
        if (!window.ADAPT_V6_AUDIO.isMuted()) window.ADAPT_V6_AUDIO.click();
      });
    }
    backdrop.addEventListener('click', closeSheet);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSheet();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSheet('core');
      }
    });

    document.body.appendChild(dock);
    document.body.appendChild(backdrop);
    document.body.appendChild(sheet);
    updateSoundLabel();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
