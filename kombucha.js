// The measuring schedule on the recipe Kombucha: one row per time to measure, with guide values and fields for his own
// Brix and pH. Saved in the browser (localStorage "kombucha": [{id, start: "YYYY-MM-DD", v: {row: {b, p}}, note}], newest
// last). A batch is stored first when something is entered. showRecipe asks for the HTML through KOMBUCHA.html(id).
window.KOMBUCHA = (function(){
  const ID = "448e56f5972281539eedf2b8e4aae71d", KEY = "kombucha";
  // key, days from the start (null: when it is time), title, guide for Brix, guide for pH ("" has no field)
  const ROWS = [
    ["te", 0, "Sött te", "ca 6", ""],
    ["start", 0, "Med backslop", "5,5–6", "högst 4,5"],
    ["d3", 3, "Dag 3", "5–6", "3,3–4"],
    ["d5", 5, "Dag 5", "4,5–5,5", "3–3,6"],
    ["d7", 7, "Dag 7", "4–5", "2,8–3,5"],
    ["d9", 9, "Dag 9", "3,5–4,5", "2,7–3,4"],
    ["klar", null, "Klar", "3–5", "2,5–3,5", "När smaken är rätt"],
    ["flaska", null, "Flaskad", "nytt värde", "2,5–3,5", "Med smaksättning"],
    ["test", null, "Testflaska", "−1 som mest", "", "Efter 2–4 dygn"]
  ];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const num = s => { const m = String(s ?? "").trim().replace(",", "."); return /^\d+(\.\d+)?$/.test(m) ? +m : null; };
  const show = n => String(Math.round(n*10)/10).replace(".", ",");
  const isDay = s => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(new Date(s+"T12:00"));
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-"); };
  const fresh = () => ({ id: Date.now().toString(36), start: today(), v: {}, note: "" });
  let list = [], failed = false;
  function load(){
    if (failed) return; // what could not be stored lives here until the app is closed
    try { const v = JSON.parse(localStorage.getItem(KEY)); list = Array.isArray(v) ? v.filter(s => s && s.id && isDay(s.start) && s.v && typeof s.v === "object") : []; } catch(e){ list = []; }
  }
  load();
  let open = list[list.length-1] || fresh();
  function save(){
    load();
    const i = list.findIndex(s => s.id === open.id);
    if (i < 0) list.push(open); else list[i] = open;
    store();
  }
  function store(){ try { localStorage.setItem(KEY, JSON.stringify(list)); failed = false; } catch(e){ failed = true; } }
  const all = () => list.some(s => s.id === open.id) ? list : [...list, open];
  const date = (start, days) => { const d = new Date(start+"T12:00"); d.setDate(d.getDate()+days); return d.toLocaleDateString("sv-SE", { weekday: "short", day: "numeric", month: "short" }); };
  const val = (s, row, k) => num((s.v[row] || {})[k]);

  // What the numbers mean: [text, warning]
  function advice(){
    const out = [], first = val(open, "start", "b") ?? val(open, "te", "b");
    const p0 = val(open, "start", "p");
    if (p0 > 4.5) out.push(["pH är över 4,5 vid start. Häll i mer backslop och mät igen.", true]);
    for (const k of ["d7", "d9", "klar"]) if (val(open, k, "p") > 4.2) { out.push(["pH ska vara högst 4,2 senast dag 7. Mät om. Stämmer det, släng satsen.", true]); break; }
    const last = ["klar", "d9", "d7", "d5", "d3"].find(k => val(open, k, "b") != null);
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
  function inner(){
    const sats = all();
    return `<p class="label block-label">Brix och pH</p>
      ${sats.length > 1 ? `<div class="kb-sats" role="group" aria-label="Sats">${sats.map((s, i) => `<button class="chip${s.id === open.id ? " on" : ""}" data-kb-open="${esc(s.id)}" aria-pressed="${s.id === open.id}">Sats ${i+1}</button>`).reverse().join("")}</div>` : ""}
      <label class="kb-start"><span>Start</span><input type="date" data-kb-start value="${open.start}"></label>
      <div data-kb-goal>${goal()}</div>
      <div class="kb-row kb-head"><span>När</span><span>Brix</span><span>pH</span></div>
      ${ROWS.map(([key, day, title, b, p, sub]) => `<div class="kb-row"><div><b>${title}</b><small${day == null ? "" : ` data-kb-day="${day}"`}>${day == null ? sub : date(open.start, day)}</small></div>${field(key, "b", b, title)}${field(key, "p", p, title)}</div>`).join("")}
      <p class="kb-tip">Det grå är riktvärden. Smaken bestämmer.</p>
      <div data-kb-say aria-live="polite">${advice()}</div>
      <textarea class="kb-note" data-kb-note rows="2" maxlength="2000" placeholder="Anteckning: te, smak, temperatur" aria-label="Anteckning">${esc(open.note || "")}</textarea>
      <div class="kb-btns"><button class="chip" data-kb-new>Ny sats</button>${list.some(s => s.id === open.id) ? `<button class="link kb-del" data-kb-del>Ta bort satsen</button>` : ""}</div>`;
  }
  const box = () => document.querySelector("#app .kb");
  const draw = () => { const el = box(); if (el) el.innerHTML = inner(); };
  const react = () => { const el = box(); el.querySelector("[data-kb-say]").innerHTML = advice(); el.querySelector("[data-kb-goal]").innerHTML = goal(); };

  document.addEventListener("input", e => {
    const t = e.target, d = t.dataset;
    if (!d || !t.closest(".kb")) return;
    if (d.kb) { (open.v[d.kb] = open.v[d.kb] || {})[d.kbK] = t.value.trim(); save(); react(); }
    else if (d.kbNote != null) { open.note = t.value; save(); }
    else if (d.kbStart != null && isDay(t.value)) {
      open.start = t.value; save(); react();
      box().querySelectorAll("[data-kb-day]").forEach(x => { x.textContent = date(open.start, +x.dataset.kbDay); });
    }
  });
  document.addEventListener("click", e => {
    const b = e.target.closest(".kb button"); if (!b) return;
    const d = b.dataset;
    if (d.kbOpen) { open = all().find(s => s.id === d.kbOpen) || open; draw(); }
    else if (d.kbNew != null) { if (list.some(s => s.id === open.id)) { open = fresh(); save(); draw(); } }
    else if (d.kbDel != null) {
      if (d.kbDel !== "1") { d.kbDel = "1"; b.textContent = "Tryck igen för att ta bort"; return; }
      load(); list = list.filter(s => s.id !== open.id); store();
      open = list[list.length-1] || fresh(); draw();
    }
  });
  const style = document.createElement("style");
  style.textContent = `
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
