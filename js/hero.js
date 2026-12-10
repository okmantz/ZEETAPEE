// "Choose Your Hero" — a gallery of eight uniformly framed portraits. Resolves with a race key, or null if the player goes back.
import { RACES, RACE_KEYS, UNITS, RES } from './data.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const img = (f) => new URL('assets/' + f, document.baseURI).href;

export function heroSelect({ campaign = 'New Realm', players = 1, max = 4, start = null, bg = null } = {}) {
  return new Promise((resolve) => {
    let sel = start && RACES[start] ? start : RACE_KEYS[Math.floor(Math.random() * RACE_KEYS.length)];
    const el = document.createElement('div'); el.className = 'hs'; if (bg) el.style.setProperty('--hsbg', `url(${bg})`);
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Choose your hero');
    el.innerHTML = `
      <div class="hs-in">
        <header><button class="hs-back" data-back aria-label="Back">←</button><div><small>${esc(campaign)} · ${players}/${max} heroes</small><h1>Choose your hero</h1></div></header>
        <div class="hs-cards" role="listbox" aria-label="Heroes">${RACE_KEYS.map((k) => { const r = RACES[k]; return `<button class="rc" role="option" data-r="${k}" style="--c:${r.color}" aria-label="${esc(r.n)}"><i style="background-image:url(${img(r.img)})"></i><b>${esc(r.n)}</b></button>`; }).join('')}</div>
        <div class="hs-scroll">
          <section class="hs-stage"><div class="hs-frame"><div class="pic"></div><div class="hs-name"><h2></h2><p class="role"></p></div></div>
            <div class="hs-text"><p class="desc"></p><ul class="perks"></ul><div class="kit"></div></div></section>
        </div>
        <footer><button class="btn ghost" data-rand>🎲 Surprise me</button><button class="btn gold" data-ok>Choose <span id="hsn"></span></button></footer>
      </div>`;
    document.body.appendChild(el);
    const done = (v) => { el.remove(); resolve(v); };
    const paint = () => {
      const r = RACES[sel]; el.style.setProperty('--hc', r.color);
      const pic = el.querySelector('.pic'); pic.style.backgroundImage = `url(${img(r.img)})`; pic.classList.remove('in'); void pic.offsetWidth; pic.classList.add('in');
      el.querySelector('.hs-name h2').textContent = r.n; el.querySelector('.role').textContent = r.role;
      el.querySelector('.desc').textContent = r.d; el.querySelector('.perks').innerHTML = r.perks.map((p) => `<li>${esc(p)}</li>`).join('');
      const kit = [...Object.entries(r.start.res || {}).map(([k, v]) => `+${v}${RES[k].e}`), ...Object.entries(r.start.army || {}).map(([k, v]) => `+${v} ${(UNITS[k] || {}).e || ''}`)];
      el.querySelector('.kit').innerHTML = kit.length ? `<small>Starting bonus</small> ${kit.map((x) => `<span>${x}</span>`).join('')}` : '';
      el.querySelector('#hsn').textContent = r.n;
      el.querySelectorAll('.rc').forEach((c) => { const on = c.dataset.r === sel; c.classList.toggle('on', on); c.setAttribute('aria-selected', on); if (on && c.parentNode.scrollWidth > c.parentNode.clientWidth) c.parentNode.scrollTo({ left: c.offsetLeft - (c.parentNode.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' }); });
    };
    el.addEventListener('click', (e) => {
      const c = e.target.closest('.rc'); if (c) { sel = c.dataset.r; paint(); return; }
      if (e.target.closest('[data-back]')) return done(null);
      if (e.target.closest('[data-rand]')) { let n; do { n = RACE_KEYS[Math.floor(Math.random() * RACE_KEYS.length)]; } while (n === sel); sel = n; paint(); return; }
      if (e.target.closest('[data-ok]')) return done(sel);
    });
    paint();
  });
}
