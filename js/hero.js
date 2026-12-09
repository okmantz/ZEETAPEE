// "Choose Your Hero" screen. Resolves with a race key, or null if the player goes back.
import { RACES, RACE_KEYS, UNITS, RES } from './data.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const img = (f) => new URL('assets/races/' + f, document.baseURI).href;

export function heroSelect({ campaign = 'New Realm', players = 1, max = 4, start = null, bg = null } = {}) {
  return new Promise((resolve) => {
    let sel = start && RACES[start] ? start : RACE_KEYS[Math.floor(Math.random() * RACE_KEYS.length)];
    const el = document.createElement('div'); el.className = 'hs'; if (bg) el.style.setProperty('--hsbg', `url(${bg})`);
    el.innerHTML = `
      <div class="hs-in">
        <button class="hs-back" data-back aria-label="Back">←</button>
        <header><h1>CHOOSE YOUR HERO</h1><p>Every legend begins with a single choice…</p>
          <div class="hs-camp"><span>Campaign: <b>${esc(campaign)}</b></span><span>Players <b>${players}/${max}</b></span></div></header>
        <main>
          <section class="hs-portrait"><div class="pic"></div><div class="who"><h2></h2><p class="role"></p></div></section>
          <section class="hs-info"><p class="desc"></p><ul class="perks"></ul></section>
        </main>
        <div class="hs-cards" role="listbox" aria-label="Races">${RACE_KEYS.map((k) => { const r = RACES[k]; return `<button class="rc" role="option" data-r="${k}" style="--c:${r.color}"><i style="background-image:url(${img(r.img)})"></i><b>${esc(r.n)}</b><small>${esc(r.short)}</small></button>`; }).join('')}</div>
        <footer><button class="btn ghost" data-more>View Details</button><button class="btn ghost" data-rand>🎲 Random Hero</button><button class="btn gold" data-ok>Confirm Selection</button></footer>
      </div>`;
    document.body.appendChild(el);
    const done = (v) => { el.remove(); resolve(v); };
    const paint = () => {
      const r = RACES[sel];
      el.style.setProperty('--hc', r.color);
      el.querySelector('.pic').style.backgroundImage = `url(${img(r.img)})`;
      el.querySelector('.who h2').textContent = `${r.e} ${r.n}`; el.querySelector('.who .role').textContent = r.role;
      el.querySelector('.desc').textContent = r.d;
      el.querySelector('.perks').innerHTML = r.perks.map((p) => `<li>${esc(p)}</li>`).join('');
      el.querySelectorAll('.rc').forEach((c) => { const on = c.dataset.r === sel; c.classList.toggle('on', on); c.setAttribute('aria-selected', on); if (on) c.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); });
    };
    const details = () => {
      const r = RACES[sel]; const kit = [...Object.entries(r.start.res || {}).map(([k, v]) => `+${v}${RES[k].e}`), ...Object.entries(r.start.army || {}).map(([k, v]) => `+${v} ${(UNITS[k] || {}).e || ''} ${(UNITS[k] || {}).n || k}`)];
      const m = document.createElement('div'); m.className = 'hs-modal';
      m.innerHTML = `<div class="box" style="--hc:${r.color}"><button class="x" data-x>✕</button><div class="pic" style="background-image:url(${img(r.img)})"></div><h2>${r.e} ${esc(r.n)}</h2><p class="role">${esc(r.role)}</p><p>${esc(r.d)}</p>
        <h4>Racial strengths</h4><ul class="perks">${r.perks.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        <h4>Starting bonus</h4><p>${kit.length ? kit.join(' · ') : 'Standard kit — pure talent.'}</p><button class="btn gold" data-pick>Choose ${esc(r.n)}</button></div>`;
      m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-x]')) m.remove(); if (e.target.closest('[data-pick]')) { m.remove(); done(sel); } });
      el.appendChild(m);
    };
    el.addEventListener('click', (e) => {
      const c = e.target.closest('.rc'); if (c) { sel = c.dataset.r; paint(); return; }
      if (e.target.closest('[data-back]')) return done(null);
      if (e.target.closest('[data-more]')) return details();
      if (e.target.closest('[data-rand]')) { let n; do { n = RACE_KEYS[Math.floor(Math.random() * RACE_KEYS.length)]; } while (n === sel); sel = n; paint(); return; }
      if (e.target.closest('[data-ok]')) return done(sel);
    });
    paint();
  });
}
