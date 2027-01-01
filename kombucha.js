// The measuring schedule on the recipe Kombucha: one row per time to measure, with guide values and fields for his own
// Brix and pH. Saved in the browser (localStorage "kombucha": [{id, start: "YYYY-MM-DD", v: {row: {b, p}}, note, t}], newest
// last) and, with the key from moln.js, in recept-kombucha.json in his private repo. A batch is stored first when something is entered. showRecipe asks for the HTML through KOMBUCHA.html(id).
window.KOMBUCHA = (function(){
  const ID = "448e56f5972281539eedf2b8e4aae71d", KEY = "kombucha";
  // key, days from the start (null: when it is time), title, guide for Brix, guide for pH ("" has no field)
  const ROWS = [
    ["te", 0, "Sött te", "ca 6", ""],
    ["start", 0, "Med backslop", "5,5–6", "högst 4,5"],
    ["d3", 3, "Dag 3", "5–6", "3,3–4"],
    ["d6", 6, "Dag 6", "4,5–5,5", "2,9–3,6"],
    ["d8", 8, "Dag 8", "4–5", "2,8–3,5"],
    ["d10", 10, "Dag 10", "3,5–4,5", "2,7–3,4"],
    ["klar", null, "Klar", "3–5", "2,5–3,5", "När smaken är rätt"],
    ["flaska", null, "Flaskad", "nytt värde", "2,5–3,5", "Med smaksättning"],
    ["test", null, "Testflaska", "−1 som mest", "", "Efter 3–10 dygn"]
  ];
  // Days of the first version, 1 January 2027: shown only in a batch that has a value there.
  const OLD = [["d5", 5, "Dag 5", "4,5–5,5", "3–3,6"], ["d7", 7, "Dag 7", "4–5", "2,8–3,5"], ["d9", 9, "Dag 9", "3,5–4,5", "2,7–3,4"]];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const num = s => { const m = String(s ?? "").trim().replace(",", "."); return /^\d+(\.\d+)?$/.test(m) ? +m : null; };
  const show = n => String(Math.round(n*10)/10).replace(".", ",");
  const isDay = s => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(new Date(s+"T12:00"));
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-"); };
  const fresh = () => ({ id: Date.now().toString(36), start: today(), v: {}, t: {}, note: "" });
  /* Stored: each field has the time it was last changed in t ("start", "note", "d7.b"), so two devices can be merged field
     by field, the latest change winning. A batch that is removed stays as {id, del} so that it is removed everywhere. */
  const FIELDS = ["start", "note", ...[...ROWS, ...OLD].flatMap(r => [r[0]+".b", r[0]+".p"])];
  const get = (s, f) => { if (!f.includes(".")) return s[f] ?? ""; const [row, k] = f.split("."); return (s.v[row] || {})[k] ?? ""; };
  const put = (s, f, x) => { if (!f.includes(".")) { s[f] = x; return; } const [row, k] = f.split("."); if (x || s.v[row]) (s.v[row] = s.v[row] || {})[k] = x; };
  const time = x => Number.isFinite(x) && x > 0 ? x : 0;
  // Only what belongs here is kept, from the browser as from the cloud.
  function clean(v){
    return (Array.isArray(v) ? v : []).filter(s => s && /^[\w-]{1,60}$/.test(s.id) && typeof s.id === "string" && isDay(s.start)).map(s => {
      const from = { ...s, v: s.v && typeof s.v === "object" ? s.v : {} }, t = s.t && typeof s.t === "object" ? s.t : {}, out = { id: s.id, start: s.start, note: "", v: {}, t: {} };
      for (const f of FIELDS) { const x = get(from, f); if (typeof x === "string") put(out, f, x.slice(0, f === "note" ? 2000 : 10)); if (time(t[f])) out.t[f] = time(t[f]); }
      if (time(s.del)) out.del = time(s.del);
      return out;
    });
  }
  const gone = s => s.del && !Object.values(s.t).some(t => t > s.del); // changed elsewhere after it was removed: it is kept
  function mergeTwo(a, b){
    const out = { id: a.id, start: a.start, note: "", v: {}, t: {} };
    for (const f of FIELDS) { const ta = a.t[f] || 0, tb = b.t[f] || 0, from = tb > ta || (tb === ta && !get(a, f)) ? b : a; put(out, f, get(from, f)); if (ta || tb) out.t[f] = Math.max(ta, tb); }
    const del = Math.max(a.del || 0, b.del || 0); if (del) out.del = del;
    return out;
  }
  function merge(a, b){
    const m = new Map(a.map(s => [s.id, s]));
    for (const s of b) m.set(s.id, m.has(s.id) ? mergeTwo(m.get(s.id), s) : s);
    return [...m.values()].sort((x, y) => x.start + x.id < y.start + y.id ? -1 : 1);
  }
  let list = [], failed = false;
  function load(){
    if (failed) return; // what could not be stored lives here until the app is closed
    try { list = merge([], clean(JSON.parse(localStorage.getItem(KEY)))); } catch(e){ list = []; }
  }
  const live = () => list.filter(s => !gone(s));
  const stored = () => live().some(s => s.id === open.id);
  const last = () => live().pop() || fresh();
  load();
  let open = last();
  const stamp = f => { open.t[f] = Math.max(Date.now(), (open.t[f] || 0) + 1, (open.del || 0) + 1); };
  function save(){
    load();
    if (!open.t.start) stamp("start");
    list = merge([open], list); store(); changed();
    open = list.find(s => s.id === open.id);
  }
  function store(){ try { localStorage.setItem(KEY, JSON.stringify(list)); failed = false; } catch(e){ failed = true; } }
  const all = () => stored() ? live() : [...live(), open];
  const date = (start, days) => { const d = new Date(start+"T12:00"); d.setDate(d.getDate()+days); return d.toLocaleDateString("sv-SE", { weekday: "short", day: "numeric", month: "short" }); };
  const val = (s, row, k) => num((s.v[row] || {})[k]);

  // What the numbers mean: [text, warning]
  function advice(){
    const out = [], first = val(open, "start", "b") ?? val(open, "te", "b");
    const p0 = val(open, "start", "p");
    if (p0 > 4.5) out.push(["pH är över 4,5 vid start. Häll i mer backslop och mät igen.", true]);
    if (val(open, "d6", "p") > 4.2 && val(open, "d8", "p") == null) out.push(["pH ska vara högst 4,2 senast dag 7. Mät igen i morgon.", true]);
    for (const k of ["d7", "d8", "d9", "d10", "klar"]) if (val(open, k, "p") > 4.2) { out.push(["pH ska vara högst 4,2 senast dag 7. Mät om. Stämmer det, släng satsen.", true]); break; }
    const last = ["klar", "d10", "d9", "d8", "d7", "d6", "d5", "d3"].find(k => val(open, k, "b") != null);
    if (first != null && last) { const d = first - val(open, last, "b"); out.push([d >= 0 ? `Brix har sjunkit ${show(d)} sedan start.` : "Brix är högre än vid start. Mät om.", d < 0]); }
    const f = val(open, "flaska", "b"), t = val(open, "test", "b");
    if (f != null && t != null) {
      const d = Math.round((f - t)*10)/10;
      if (d < 0) out.push(["Testflaskan är högre än vid flaskningen. Mät om.", true]);
      else if (d > 1) out.push([`Testflaskan har sjunkit ${show(d)}. Det är högt tryck. Kyl flaskorna nu och öppna försiktigt.`, true]);
      else if (d >= .8) out.push([`Testflaskan har sjunkit ${show(d)}. Ställ flaskorna i kylen nu.`, false]);
      else out.push([`Testflaskan har sjunkit ${show(d)}. Lite till går bra, kyl senast vid 1.`, false]);
    }
    return out.map(([s, w]) => `<p class="kb-say${w ? " warn" : ""}">${s}</p>`).join("");
  }
  function goal(){
    const old = all().filter(s => s.id !== open.id && s.start <= open.start && (val(s, "klar", "b") != null || val(s, "klar", "p") != null)).pop();
    if (!old) return "";
    const b = val(old, "klar", "b"), p = val(old, "klar", "p");
    return `<p class="kb-goal">Förra klara satsen: ${[b != null && `${String(b).replace(".", ",")} °Bx`, p != null && `pH ${String(p).replace(".", ",")}`].filter(Boolean).join(", ")}</p>`;
  }
  const field = (row, k, guide, title) => guide ? `<label class="kb-f"><input inputmode="decimal" autocomplete="off" maxlength="6" data-kb="${row}" data-kb-k="${k}" value="${esc((open.v[row] || {})[k] || "")}" aria-label="${title}, ${k === "b" ? "Brix" : "pH"}"><span>${guide}</span></label>` : `<span class="kb-f"></span>`;
  const rows = () => { const old = OLD.filter(r => get(open, r[0]+".b") || get(open, r[0]+".p")); return old.length ? [...ROWS, ...old].sort((a, b) => (a[1] ?? 99) - (b[1] ?? 99)) : ROWS; };
  function inner(){
    const sats = all();
    return `<div class="kb-top"><p class="label block-label">Brix och pH</p>${window.MOLN ? MOLN.pill() : ""}</div>
      ${sats.length > 1 ? `<div class="kb-sats" role="group" aria-label="Sats">${sats.map((s, i) => `<button class="chip${s.id === open.id ? " on" : ""}" data-kb-open="${esc(s.id)}" aria-pressed="${s.id === open.id}">Sats ${i+1}</button>`).reverse().join("")}</div>` : ""}
      <label class="kb-start"><span>Start</span><input type="date" data-kb-start value="${open.start}"></label>
      <div data-kb-goal>${goal()}</div>
      <div class="kb-row kb-head"><span>När</span><span>Brix</span><span>pH</span></div>
      ${rows().map(([key, day, title, b, p, sub]) => `<div class="kb-row"><div><b>${title}</b><small${day == null ? "" : ` data-kb-day="${day}"`}>${day == null ? sub : date(open.start, day)}</small></div>${field(key, "b", b, title)}${field(key, "p", p, title)}</div>`).join("")}
      <p class="kb-tip">Det grå är riktvärden. Smaken bestämmer.</p>
      <div data-kb-say aria-live="polite">${advice()}</div>
      <textarea class="kb-note" data-kb-note rows="2" maxlength="2000" placeholder="Anteckning: te, smak, temperatur" aria-label="Anteckning">${esc(open.note || "")}</textarea>
      <div class="kb-btns"><button class="chip" data-kb-new>Ny sats</button>${stored() ? `<button class="link kb-del" data-kb-del>Ta bort satsen</button>` : ""}</div>`;
  }
  const box = () => document.querySelector("#app .kb");
  const draw = () => { const el = box(); if (el) el.innerHTML = inner(); };
  const react = () => { const el = box(); el.querySelector("[data-kb-say]").innerHTML = advice(); el.querySelector("[data-kb-goal]").innerHTML = goal(); };

  document.addEventListener("input", e => {
    const t = e.target, d = t.dataset;
    if (!d || !t.closest(".kb")) return;
    if (d.kb) { const f = d.kb+"."+d.kbK; put(open, f, t.value.trim()); stamp(f); save(); react(); }
    else if (d.kbNote != null) { open.note = t.value; stamp("note"); save(); }
    else if (d.kbStart != null && isDay(t.value)) {
      open.start = t.value; stamp("start"); save(); react();
      box().querySelectorAll("[data-kb-day]").forEach(x => { x.textContent = date(open.start, +x.dataset.kbDay); });
    }
  });
  document.addEventListener("click", e => {
    const b = e.target.closest(".kb button"); if (!b) return;
    const d = b.dataset;
    if (d.kbOpen) { open = all().find(s => s.id === d.kbOpen) || open; draw(); }
    else if (d.kbNew != null) { if (stored()) { open = fresh(); save(); draw(); } }
    else if (d.kbDel != null) {
      if (d.kbDel !== "1") { d.kbDel = "1"; b.textContent = "Tryck igen för att ta bort"; return; }
      load();
      list = list.map(s => s.id === open.id ? { id: s.id, start: s.start, note: "", v: {}, t: {}, del: Math.max(Date.now(), ...Object.values(s.t)) + 1 } : s); store(); changed();
      open = last(); draw();
    }
  });
  /* The cloud: fetch, merge, send. The key, the pill and the sheet are those of moln.js, which also says when to fetch. */
  const FILE = "recept-kombucha.json", M = window.MOLN;
  let timer = null, busy = false, again = false, error = null, at = 0, stale = false;
  const later = ms => { clearTimeout(timer); timer = M && M.conf() ? setTimeout(sync, ms) : null; };
  function changed(){ if (M) { later(3000); M.show(); } }
  const canon = l => JSON.stringify({ recept_kombucha: 1, satser: l }, null, 1);
  // What came from another device is shown at once, but never under his fingers.
  const writing = () => { const el = box(), a = document.activeElement; return !!(el && a && el.contains(a) && a.matches("input, textarea")); };
  function arrived(){
    const was = open; open = stored() ? live().find(s => s.id === was.id) : Object.keys(was.t).length && writing() ? was : last();
    if (writing()) stale = true; else draw();
  }
  document.addEventListener("focusout", () => setTimeout(() => { if (stale && !writing()) { stale = false; draw(); } }, 400));
  async function sync(){
    const c = M && M.conf(); if (!c) return;
    if (busy) { again = true; return; }
    clearTimeout(timer); timer = null; busy = true; M.show();
    let retry = false;
    try { await (navigator.locks ? navigator.locks.request("kombucha-moln", () => round(c)) : round(c)); error = null; at = Date.now(); }
    catch(e) { retry = e instanceof M.Wait; error = retry || e instanceof M.Refused ? e.message : "Något gick fel när kombuchans mätvärden sparades i molnet."; }
    busy = false;
    if (again) { again = false; later(500); } else if (retry && !timer) later(60000);
    M.show();
  }
  async function round(c){
    for (let attempt = 0; ; attempt++) {
      const res = await M.gh(c, `/contents/${FILE}`);
      let remote = null, sha;
      if (res.ok) {
        const j = res.json(); sha = j.sha;
        try { const f = JSON.parse(M.fromB64(j.content || "")); if (f.recept_kombucha === 1 && Array.isArray(f.satser)) remote = clean(f.satser); } catch(e){}
        if (!remote) throw new M.Refused(`Filen ${FILE} i repot går inte att läsa. Den lämnas orörd.`);
      } else if (res.status !== 404) throw M.failed(res);
      else { const r = await M.gh(c, ""); if (!r.ok) throw M.failed(r); } // no file yet: is the repo there?
      if (!M.same(M.conf(), c)) return; // disconnected or changed meanwhile
      load();
      const before = canon(list);
      if (remote) { list = merge(list, remote); if (canon(list) !== before) { store(); arrived(); } }
      if (remote ? canon(list) === canon(merge([], remote)) : !list.length) return;
      const put = await M.gh(c, `/contents/${FILE}`, { message: `Kombucha ${today()}`, content: M.toB64(canon(list)), ...(sha ? { sha } : {}) });
      if (put.ok) return;
      if ((put.status !== 409 && put.status !== 422) || attempt >= 3) throw put.status === 409 || put.status === 422 ? new M.Wait("busy") : M.failed(put);
      await new Promise(done => setTimeout(done, 300*(attempt+1) + Math.random()*300)); // changed by another device in between
    }
  }
  if (M) M.join({ sync, info: () => ({ busy, error, at, waiting: !!timer }) });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible" && timer && !error) sync(); });
  addEventListener("storage", e => { if (e.key === KEY) { load(); arrived(); } });

  const style = document.createElement("style");
  style.textContent = `
    .kb-top { display: flex; align-items: flex-end; justify-content: space-between; }
    .kb-top .sync { margin-bottom: -6px; }
    .kb-sats { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .kb-start { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
    .kb input, .kb-note { border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--ink); font: inherit; font-size: 1.05rem; outline: none; -webkit-appearance: none; appearance: none; }
    .kb input:focus, .kb-note:focus { border-color: var(--accent); }
    .kb-start input { min-height: 44px; padding: 0 12px; }
    .kb-goal { padding-bottom: 8px; font-weight: 500; }
    .kb-row { display: grid; grid-template-columns: minmax(0, 1fr) 84px 84px; gap: 10px; align-items: start; padding: 10px 0; border-top: 1px solid var(--line); }
    .kb-head { border: 0; padding-block: 4px; color: var(--muted); font-size: .9rem; }
    .kb-head span + span { text-align: center; }
    .kb-row b { display: block; font-weight: 500; padding-top: 8px; }
    .kb-row small { display: block; color: var(--muted); font-size: .9rem; }
    .kb-f input { display: block; width: 100%; height: 44px; padding: 0 4px; text-align: center; }
    .kb-f span { display: block; margin-top: 3px; text-align: center; color: var(--muted); font-size: .82rem; white-space: nowrap; }
    .kb-tip { color: var(--muted); font-size: .9rem; padding: 10px 0; border-top: 1px solid var(--line); }
    .kb-say { padding-bottom: 8px; }
    .kb-say.warn { font-weight: 600; color: #B3261E; }
    .kb-note { display: block; width: 100%; padding: 10px 14px; margin-top: 4px; resize: vertical; }
    .kb-btns { display: flex; align-items: center; gap: 18px; margin-top: 12px; }
  `;
  document.head.appendChild(style);
  return { html: id => id === ID ? `<section class="kb">${inner()}</section>` : "" };
})();
