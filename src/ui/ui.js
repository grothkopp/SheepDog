// Interface layer. Quiet by design: it fades when nothing needs saying.
import { t, setLang, getLang } from './text.js';
import { store, save } from './store.js';
import { LEVELS, PLACES } from '../levels/index.js';
import { TIMES } from '../levels/days.js';
import { drawMap, INK } from './map.js';
import { sunDrawing } from './sun.js';
import { Ghost } from './ghost.js';
import pip from './pip.jpg';
import bailey from './bailey.jpg';
import wordmark from './wordmark.svg';
import { clamp } from '../core.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const svg = (d, vb = '0 0 48 48') => `<svg viewBox="${vb}" aria-hidden="true">${d}</svg>`;
const ICON = {
  sheep: svg('<path d="M12 27c-4-1-4-7 0-8 0-5 6-7 9-4 3-4 10-3 11 1 5-1 8 4 5 8 2 4-2 8-6 6-3 3-8 3-10 0-4 2-9 1-9-3z" fill="currentColor"/><path d="M17 31v7M22 32v6M29 32v6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M36 19c4-2 8 1 8 4s-3 4-6 3-5-5-2-7z" fill="currentColor" stroke="rgba(30,45,40,.55)" stroke-width="1.4"/>'),
  paw: svg('<path d="M24 24c5 0 11 7 11 12 0 6-6 5-11 4-5 1-11 2-11-4 0-5 6-12 11-12zM17 9c4-1 6 11 2 12s-6-11-2-12zM31 9c-4-1-6 11-2 12s6-11 2-12zM7 19c4-2 9 6 6 9s-10-7-6-9zM41 19c-4-2-9 6-6 9s10-7 6-9z" fill="currentColor"/>'),
  play: svg('<path d="M15 9.5c0-2 2-3 3.6-2L40 21.6c1.7 1.1 1.7 3.7 0 4.8L18.6 40.5c-1.6 1-3.6 0-3.600-2z" fill="currentColor"/>'),
  pause: svg('<path d="M18 14v20M30 14v20" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>'),
};

const FACES = { pip, bailey };
const count = (lv) => lv.sheep.reduce((a, g) => a + g.n, 0);

export class UI {
  constructor(on) {
    this.on = on; // callbacks from the game
    setLang(store.lang);
    this.root = document.getElementById('ui');
    this.idle = 0;
    this.#build();
  }

  #build() {
    this.root.replaceChildren();
    const L = t();
    // --- while playing ---
    const hud = (this.hud = el('div', 'hud'));
    this.count = el('div', 'count', `${ICON.sheep}<span></span>`);
    this.pauseBtn = el('button', 'pausebtn', ICON.pause);
    this.pauseBtn.ariaLabel = L.pause;
    this.mateBtn = el('button', 'matebtn', `<img alt="" src="${FACES.bailey}"><i></i>`);
    this.mateIs = 'bailey';
    this.mateBtn.ariaLabel = 'Bailey';
    this.compass = el('button', 'compass', `${svg('<circle cx="50" cy="50" r="40" class="ring"/><g class="needle"></g><g class="wool"></g><path d="M50 43l3.4 11-3.4-2.6-3.4 2.6z" class="me"/>', '0 0 100 100')}`);
    this.compass.ariaLabel = L.compass;
    this.hintBox = el('div', 'hint');
    this.stick = el('div', 'stick', '<i></i>');
    this.ghost = new Ghost();
    this.skip = el('button', 'plain skip', L.lesson.skip);
    hud.append(this.count, this.pauseBtn, this.mateBtn, this.compass, this.hintBox, this.stick, this.skip, this.ghost.el);
    this.toast = el('button', 'toast');
    this.card = el('div', 'arrive');
    this.pin = el('div', 'pin', svg('<path d="M15 15v20M33 15v20M15 20h18M15 28h18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>'));
    // --- signpost (title) ---
    this.title = el('div', 'title');
    this.day = el('div', 'sheet day');
    this.pauseMenu = el('div', 'sheet pausemenu');
    this.album = el('div', 'sheet album');
    this.done = el('div', 'done');
    this.rotate = el('div', 'rotate', `<div>${svg('<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="17" y="7" width="15" height="27" rx="3" opacity=".35"/><rect x="8" y="25" width="29" height="15" rx="3"/><path d="M38 12c4 2 6 6 5 11m0 0l-3-3m3 3l3-3"/></g>')}<p>${L.rotate}</p></div>`);
    this.veil = el('div', 'veil', `<p>${L.loading}</p>`);
    this.root.append(hud, this.pin, this.card, this.toast, this.title, this.done, this.day, this.pauseMenu, this.album, this.rotate, this.veil);
    const tap = (b, f) => b.addEventListener('click', (e) => { e.stopPropagation(); f(); });
    tap(this.pauseBtn, () => this.on.pause());
    tap(this.skip, () => this.on.skip());
    tap(this.compass, () => this.on.lookAtStray());
    tap(this.mateBtn, () => this.on.swap());
    tap(this.toast, () => this.showAlbum());
    this.#title();
  }

  // ---- title: an Irish fingerpost in the live landscape ----------------------------------

  #title() {
    const L = t(), box = this.title;
    box.replaceChildren();
    const name = el('div', 'name', `<h1><img src="${wordmark}" alt="A Sheepdog’s Tale"></h1><p>A Year on Ireland’s Wild Coast</p>`);
    name.lang = 'en'; // the name stays the same in every language
    const post = el('div', 'post');
    post.append(el('div', 'pole'));
    PLACES.forEach((p, i) => {
      const [ga, tr] = L.places[p.id], b = el('button', `finger f${i}`, `<span class="plate"><em lang="ga">${ga}</em><b>${tr}<small>${L.season[p.season]}</small></b></span><i class="km">${TIMES.map((t) => sunDrawing(t, store.done[`${p.id}-${t}`], true)).join('')}</i>`);
      b.addEventListener('click', () => this.showDay(p));
      post.append(b);
    });
    // one tap to where the year goes on
    const next = LEVELS.find((l) => !store.done[l.id]) || LEVELS[0], fresh = next === LEVELS[0];
    const go = el('button', 'go', `<i>${ICON.play}</i><span><b>${fresh ? L.play : L.on}</b><small>${L.places[next.place][1]}, ${L.time[next.time]}</small></span>`);
    go.addEventListener('click', () => this.on.play(next.id));
    const foot = el('div', 'foot');
    const add = (label, f) => { const b = el('button', 'plain', label); b.addEventListener('click', f); foot.append(b); return b; };
    add(L.album, () => this.showAlbum());
    add(L.settings, () => this.showSettings());
    add(getLang() === 'de' ? 'English' : 'Deutsch', () => { store.lang = store.tongue = getLang() === 'de' ? 'en' : 'de'; save(); setLang(store.lang); this.relabel(); });
    box.append(name, go, post, foot);
  }

  /** A day at one place: its map with the three ways, and beside it morning, noon and afternoon to choose from. */
  showDay(place) {
    const L = t(), [ga, tr] = L.places[place.id], d = this.day, list = el('div', 'hours');
    d.replaceChildren();
    list.append(el('h2', '', `<span lang="ga">${ga}</span><small>${tr} · ${L.season[place.season]}</small>`));
    for (const lv of LEVELS.filter((l) => l.place === place.id)) {
      const b = el('button', 'hour', `<i class="sun">${sunDrawing(lv.time, store.done[lv.id])}</i><span><b>${L.time[lv.time]}</b>${L.goal[lv.id]}</span><i class="n">${count(lv)}${ICON.sheep}</i>`);
      b.style.setProperty('--hue', INK[lv.time]);
      b.addEventListener('click', () => this.on.play(lv.id));
      list.append(b);
    }
    const back = el('button', 'plain back', L.close);
    back.addEventListener('click', () => this.show('title'));
    d.append(el('div', 'chart', drawMap(place)), list, back);
    this.show('day');
  }
  relabel() { const state = this.state === 'day' ? 'title' : this.state; this.#build(); this.show(state); this.veil.classList.remove('on'); }

  show(state) {
    this.state = state;
    const c = this.root.classList;
    c.remove('is-title', 'is-play', 'is-pause', 'is-done', 'is-album', 'is-set', 'is-day');
    c.add(`is-${state}`);
    if (state === 'title') this.#title();
    if (state === 'pause' || state === 'set') this.#pause();
    this.wake();
  }
  setVeil(on) {
    this.veil.classList.toggle('on', on);
    const first = !on && document.getElementById('splash'); // the picture from index.html, up until the first landscape is there
    if (first) { first.classList.add('gone'); setTimeout(() => first.remove(), 1500); }
  }

  arrive(level, low = false) {
    this.card.classList.toggle('low', low); // under the goal while the opening flight shows it
    const L = t(), [ga, tr] = L.places[level.place];
    this.card.innerHTML = `<em lang="ga">${ga}</em><b>${tr} · ${L.when(level.season, level.time)}</b><p>${L.goal[level.id]}</p>`;
    this.card.classList.add('on');
    clearTimeout(this.cardT);
    this.cardT = setTimeout(() => this.card.classList.remove('on'), 5600);
  }
  /** The same little gate as on the compass, standing over the place to go to during the opening flight. */
  pinAt(p) {
    this.pin.classList.toggle('on', Boolean(p));
    if (p) this.pin.style.transform = `translate(${(p.x * 0.5 + 0.5) * innerWidth}px, ${(0.5 - p.y * 0.5) * innerHeight}px)`;
  }
  /** The portrait of the other dog, always in the same corner: a tap takes him over. */
  pair(on) { this.root.classList.toggle('is-pair', on); }
  /** b: bearing on the screen when he is outside the picture, 0 is up. A dog on guard has a closed ring. */
  mate({ who, guard, b }) {
    const f = this.mateBtn;
    if (this.mateIs !== who) { this.mateIs = who; f.firstChild.src = FACES[who]; f.ariaLabel = who === 'bailey' ? 'Bailey' : 'Pip'; }
    f.classList.toggle('guard', Boolean(guard));
    f.classList.toggle('off', b != null);
    if (b != null) f.lastChild.style.transform = `rotate(${b.toFixed(2)}rad)`;
  }
  dismissCard() { this.card.classList.remove('on'); }

  /** The settings alone, from the signpost. */
  showSettings() { this.on.halt(true); this.show('set'); }

  #pause() {
    const L = t(), m = this.pauseMenu;
    m.replaceChildren();
    const col = el('div', 'col');
    const big = (label, f, cls = '') => { const b = el('button', `line ${cls}`, label); b.addEventListener('click', f); col.append(b); };
    if (this.state === 'set') big(L.close, () => { this.on.halt(false); this.show('title'); }, 'first');
    else {
      big(L.resume, () => this.on.resume(), 'first');
      big(L.restart, () => this.on.restart());
      big(L.album, () => this.showAlbum());
      big(L.map, () => this.on.map());
    }
    const set = el('div', 'col set');
    const sw = (label, val, f) => { const b = el('button', 'switch', `<span>${label}</span><span class="v">${val}</span>`); b.addEventListener('click', () => { f(); save(); this.on.settings(); this.#pause(); }); set.append(b); };
    const slide = (label, key, done) => {
      const b = el('label', 'slide', `<span>${label}</span><input type="range" min="0" max="100" step="1" value="${Math.round(store[key] * 100)}">`), i = b.lastChild;
      const paint = () => i.style.setProperty('--v', `${i.value}%`);
      i.addEventListener('input', () => { store[key] = i.value / 100; paint(); this.on.settings(); });
      i.addEventListener('change', () => { save(); done?.(); });
      paint();
      set.append(b);
    };
    slide(L.music, 'music');
    slide(L.sound, 'sound', () => this.on.listen()); // a sheep answers, to hear how loud it is
    sw(L.control, L.steer[store.control], () => { const all = Object.keys(L.steer); store.control = all[(all.indexOf(store.control) + 1) % all.length]; });
    sw(L.lesson.name, L.lesson.show, () => this.on.lesson());
    sw(L.quality, store.quality == null ? L.auto(L.q[this.on.quality()]) : L.q[store.quality], () => { store.quality = store.quality == null ? 0 : store.quality < 2 ? store.quality + 1 : null; });
    sw(L.language, getLang() === 'de' ? 'Deutsch' : 'English', () => { store.lang = store.tongue = getLang() === 'de' ? 'en' : 'de'; setLang(store.lang); setTimeout(() => this.relabel()); });
    const p = this.on.picture();
    set.append(el('p', 'fine', L.picture(p)));
    m.append(col, set);
  }

  showAlbum() {
    const L = t(), a = this.album, back = this.state;
    if (back === 'album') return;
    a.replaceChildren();
    this.on.halt(true);
    const kinds = Object.keys(L.seen).filter((k) => store.photos[k]);
    const b = el('button', 'plain back', L.close);
    b.addEventListener('click', () => { this.show(back); if (back !== 'pause') this.on.halt(false); });
    a.append(b);
    if (!kinds.length) a.append(el('p', 'empty', L.albumEmpty));
    else {
      const g = el('div', 'prints');
      kinds.forEach((k, i) => { const p = store.photos[k], f = el('figure', '', `<img alt="${L.seen[k]}" src="${p.src}"><figcaption>${L.seen[k]}<small lang="ga">${L.places[p.at]?.[0] || ''}</small></figcaption>`); f.style.setProperty('--r', `${((i * 37) % 5) - 2}deg`); g.append(f); });
      a.append(g);
    }
    this.show('album');
  }
  photo(kind, src) {
    this.toast.innerHTML = `<img alt="" src="${src}"><span>${t().seen[kind]}</span>`;
    this.toast.classList.add('on');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => this.toast.classList.remove('on'), 4200);
  }

  finish(level, total, next) {
    const L = t(), d = this.done;
    d.replaceChildren(el('h2', '', level.mate ? L.doneTwo : L.done), el('p', '', L.doneSub(total)));
    const row = el('div', 'row'), b1 = el('button', 'pill', L.stay);
    b1.addEventListener('click', () => this.on.stay());
    row.append(b1);
    const b2 = el('button', 'pill main', next ? `${L.next}<em>${next.place === level.place ? L.time[next.time] : L.places[next.place][1]}</em>` : L.map);
    b2.addEventListener('click', () => (next ? this.on.play(next.id) : this.on.map()));
    row.append(b2);
    d.append(row);
    this.show('done');
  }

  hint(key) {
    const text = key ? t().hint[key] : '';
    if (this.hintKey === key) return;
    this.hintKey = key;
    if (text) this.hintBox.textContent = text;
    this.hintBox.classList.toggle('on', Boolean(text));
    this.compass.classList.toggle('look', key === 'lost' || key === 'stray');
  }

  /** What the first lesson has to say, with three paw prints for its three parts. Nothing ends it. */
  teach(q) {
    this.root.classList.toggle('is-lesson', Boolean(q));
    if (!q) { this.mateBtn.classList.remove('call'); this.ghost.off(); this.hintKey = undefined; this.hint(null); return; }
    const key = `lesson-${q.key}`;
    if (this.hintKey === key) return;
    this.hintKey = key;
    this.root.classList.toggle('is-over', q.key === 'good' || Boolean(q.over));
    this.mateBtn.classList.toggle('call', Boolean(q.face));
    const L = t();
    this.hintBox.innerHTML = `<span class="paws">${[0, 1, 2].map((i) => `<i class="${i < q.n ? 'was' : ''}">${ICON.paw}</i>`).join('')}</span>${L.lesson[q.key] || L.hint[q.key]}`;
    this.hintBox.classList.add('on');
  }

  stickAt(s) {
    this.stick.classList.toggle('on', Boolean(s));
    if (!s) return;
    this.stick.style.left = `${s.x}px`; this.stick.style.top = `${s.y}px`;
    this.stick.firstChild.style.transform = `translate(${s.dx * 2.8}em, ${s.dy * 2.8}em)`;
  }

  wake() { this.idle = 0; this.root.classList.remove('is-idle'); }

  /** Called every frame while playing. bearings are screen-relative, 0 = up. */
  frame(dt, { home, total, strays, goal, yaw }) {
    this.idle += dt;
    if (this.idle > 14) this.root.classList.add('is-idle');
    const s = `${home} / ${total}`;
    if (this.lastCount !== s) {
      this.count.lastChild.textContent = s;
      if (this.lastCount) { this.count.classList.remove('tick'); void this.count.offsetWidth; this.count.classList.add('tick'); }
      this.lastCount = s;
    }
    this.cAcc = (this.cAcc || 0) + dt;
    if (this.cAcc < 0.08) return;
    this.cAcc = 0;
    const wool = this.compass.querySelector('.wool'), needle = this.compass.querySelector('.needle');
    const at = (b, r) => [50 + Math.sin(b) * r, 50 - Math.cos(b) * r];
    while (wool.childNodes.length < strays.length) wool.append(document.createElementNS('http://www.w3.org/2000/svg', 'circle'));
    while (wool.childNodes.length > strays.length) wool.lastChild.remove();
    strays.forEach((q, i) => {
      const c = wool.childNodes[i], [x, y] = at(q.b, clamp(12 + q.d * 0.42, 14, 40));
      c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); c.setAttribute('r', clamp(3 + Math.sqrt(q.n) * 1.1, 4, 8).toFixed(1));
    });
    const [gx, gy] = at(goal.b, clamp(12 + goal.d * 0.42, 14, 40));
    needle.innerHTML = `<path d="M${gx - 5.5} ${gy + 4.5}v-8M${gx + 5.5} ${gy + 4.5}v-8M${gx - 5.5} ${gy - 1.6}h11M${gx - 5.5} ${gy + 2}h11"/>`;
    this.compass.classList.toggle('needed', strays.some((q) => !q.seen));
    void yaw;
  }
}
