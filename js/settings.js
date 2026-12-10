// Zeetapee — Settings page: guides, downloads, display options, account.
const KEY = 'zp:prefs';
const DEFAULTS = { map: 'continent', frontier: false, calm: false, big: false, tips: true };

export function prefs(patch) {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* ignore */ }
  p = { ...DEFAULTS, ...p };
  if (patch) { p = { ...p, ...patch }; try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ } applyPrefs(p); }
  return p;
}
export function applyPrefs(p = prefs()) {
  const c = document.documentElement.classList;
  c.toggle('calm', !!p.calm); c.toggle('big', !!p.big);
}

const DOCS = [
  { id: 'manual', e: '📖', t: 'Instruction Manual', d: 'Every rule, spell, creature and structure — the complete guide to the realm.', href: 'manual.html', pdf: 'downloads/Zeetapee-Manual.pdf' },
  { id: 'text', e: '💬', t: 'Play Over Text', d: 'Zeetapee began as a text-message race from Z to P. Play it with nothing but emoji.', href: 'text-guide.html', pdf: 'downloads/Zeetapee-Text-Play-Guide.pdf' },
];

export function renderSettings({ app, store, toast, openGuide, esc }) {
  const p = prefs();
  const sw = (id, label, sub, on) => `<label class="set-row"><span><b>${label}</b><small>${sub}</small></span><input type="checkbox" class="sw" data-p="${id}" ${on ? 'checked' : ''}><i class="sw-ui"></i></label>`;
  app.innerHTML = `<div class="page"><div class="page-in">
    <header class="page-h"><a class="back" href="#/" aria-label="Back">←</a><div><small>Zeetapee</small><h1>Settings</h1></div></header>

    <section class="pcard"><h2>Guides &amp; manuals</h2>
      ${DOCS.map((d) => `<div class="doc"><i>${d.e}</i><div class="grow"><b>${d.t}</b><small>${d.d}</small>
        <div class="doc-a"><a class="btn sm gold" href="${d.href}">Read</a><a class="btn sm ghost" href="${d.pdf}" download>⬇ Download PDF</a></div></div></div>`).join('')}
      <button class="btn ghost full" id="sGuide">🎓 Replay the quick tutorial</button>
    </section>

    <section class="pcard"><h2>The map</h2>
      <div class="seg" id="sMap"><button data-m="continent" class="${p.map === 'continent' ? 'on' : ''}">🗺️ The Continent</button><button data-m="celestial" class="${p.map === 'celestial' ? 'on' : ''}">☁️ Floating Realms</button></div>
      <p class="muted mini">Two paintings of the same 26 territories. The keyboard geography never changes.</p>
      ${sw('frontier', 'Show the borderlands', 'Reveal the in-between spaces where new places can be founded.', p.frontier)}
    </section>

    <section class="pcard"><h2>Display</h2>
      ${sw('calm', 'Calm mode', 'Fewer animations and floating particles.', p.calm)}
      ${sw('big', 'Larger text', 'Bigger type and tap targets across the app.', p.big)}
    </section>

    <section class="pcard"><h2>Account</h2>
      <p class="muted" style="margin:0 0 8px">Playing as <b style="color:var(--gold)">${esc(store.name || 'Wanderer')}</b> · ${store.kind === 'online' ? 'online realms' : 'local sandbox on this device'}</p>
      ${store.kind === 'online' && store.isGuest ? '<button class="btn ghost full" id="sSign">🔐 Save my account with Google</button>' : ''}
    </section>

    <section class="pcard"><h2>About</h2>
      <p class="muted" style="margin:0"><b>26 original territories. Infinite possibilities within them. One journey from Z to P.</b></p>
      <p class="muted mini" style="margin:8px 0 0">Zeetapee: The Last Key. Imagination is the resource.</p>
    </section>
  </div></div>`;
  app.querySelectorAll('.sw').forEach((c) => c.onchange = () => prefs({ [c.dataset.p]: c.checked }));
  app.querySelectorAll('#sMap button').forEach((b) => b.onclick = () => { prefs({ map: b.dataset.m }); app.querySelectorAll('#sMap button').forEach((x) => x.classList.toggle('on', x === b)); });
  app.querySelector('#sGuide').onclick = () => openGuide();
  const sg = app.querySelector('#sSign'); if (sg) sg.onclick = async () => { try { await store.signInGoogle(); toast('Account saved ✔', 'good'); renderSettings({ app, store, toast, openGuide, esc }); } catch (e) { toast(e.message, 'bad'); } };
}
