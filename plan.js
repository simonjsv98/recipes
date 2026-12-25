// PLAN: Simon's own menus and day plans. A plan is a list of recipes, own text lines and headings, in his order.
// Saved in the browser (localStorage "plans") and, through moln.js, in Simon's private repo. Loaded before the app's own script, which reaches it through
// window.PLANS and works without it; everything of the app's used here is looked up when a page is drawn.
window.PLANS = (function(){
  /* Data: [{id, name, items: [{u, k:"r", id, title} | {u, k:"t", text} | {u, k:"h", text}]}], newest plan first.
     Read from storage before every change, so two open windows do not overwrite each other's plans. */
  const KEY = "plans";
  let memory = [], unsaved = false;
  function read(){
    if (unsaved) return memory; // the storage is full or blocked: the latest version is only here
    try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) memory = v.filter(p=>p && p.id && Array.isArray(p.items)); } catch(e){}
    return memory;
  }
  function store(list){ memory = list; try { localStorage.setItem(KEY,JSON.stringify(list)); unsaved = false; } catch(e){ unsaved = true; } }
  const cloud = () => window.PLANS && PLANS.cloud; // moln.js, when it has loaded
  function write(list){ store(list); if (cloud()) cloud().changed(); }
  const warning = () => unsaved ? `<p class="plan-note" role="alert">Kunde inte spara i webbläsaren. Ändringarna försvinner när appen stängs.</p>` : "";
  const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,7);
  const get = id => read().find(p=>p.id===id);
  function change(id,fn){ const list = read(), p = list.find(x=>x.id===id); if (p){ fn(p); write(list); } return p; }
  function create(name,items = []){ const p = {id:uid(),name,items}; write([p,...read()]); return p; }
  const recipeItem = r => ({u:uid(),k:"r",id:r.id,title:r.title});
  // A line is stored from the moment he starts writing it, so it can be empty for a while.
  const filled = x => x.k==="r" || !!x.text.trim();
  const has = (p,id) => p.items.some(x=>x.k==="r" && x.id===id);
  // New lines go last, or last under a heading when they are added from its plus.
  function insert(p,item,under){
    const at = under ? p.items.findIndex(x=>x.u===under) : -1;
    let end = p.items.length;
    if (at>=0){ const next = p.items.findIndex((x,i)=>i>at && x.k==="h"); if (next>=0) end = next; }
    p.items.splice(end,0,item);
  }
  // The heading a recipe stands under, or undefined.
  function headOf(p,id){ let h; for (const x of p.items){ if (x.k==="h") h = x; else if (x.k==="r" && x.id===id) return h; } }
  // Chosen from a heading's plus, a recipe counts as added only when it stands there; from another place it is moved.
  // A heading that was left empty is gone: then anywhere in the plan counts.
  const isOn = (p,id,under) => has(p,id) && (!under || !p.items.some(x=>x.u===under) || (headOf(p,id)||{}).u===under);
  function toggle(id,r,under){ change(id,p => { const on = isOn(p,r.id,under); p.items = p.items.filter(x=>!(x.k==="r" && x.id===r.id)); if (!on) insert(p,recipeItem(r),under); }); }

  /* Pages. They are nodes on the app's trail like the lists, so back, swipe and reload work the same way. */
  const root = { key:"PLAN", title:"PLAN", render:showList };
  const node = id => ({ key:id, planId:id, get title(){ const p = get(id); return p ? esc(p.name) : "PLAN"; }, render:showPlan });
  // Finds the page again after a reload.
  const child = (parent,key) => parent===root ? (get(key) ? node(key) : null) : key==="PLAN" ? root : null;
  const current = () => { const n = trail[trail.length-1]; return !recipe && n.planId || null; };

  const count = (n,one,many) => `${n} ${n===1?one:many}`;
  function summary(p){
    const r = p.items.filter(x=>x.k==="r").length, t = p.items.filter(x=>x.k==="t" && filled(x)).length;
    return [r && `${r} recept`, t && count(t,"egen rad","egna rader")].filter(Boolean).join(" · ") || "Tom";
  }
  function showList(n,parent){
    const list = read();
    app.innerHTML = `${navBar(parent.title,"data-back")}
    <div class="scroll gutter"><div class="wrap">
      <div class="plan-top"><h1 class="home-title" style="padding-top:16px">PLAN</h1>${cloud()?cloud().pill():""}</div>
      ${warning()}<form class="shop-add plan-new" data-plan-create><input class="search" name="name" placeholder="Ny plan, t.ex. Julbord" aria-label="Namn på ny plan" autocomplete="off" maxlength="80" enterkeyhint="done"><button class="chip" type="submit">Skapa</button></form>
      ${list.length ? `<ul class="recipes">${list.map(p=>`<li><button class="node-row" data-plan-open="${p.id}"><span class="link-text"><span>${esc(p.name)}</span><span class="row-meta">${summary(p)}</span></span><span class="mark">›</span></button></li>`).join("")}</ul>`
        : `<p class="no-hits">Samla recept och egna rader till en meny eller en dag. Skriv ett namn och tryck på Skapa.</p>`}
      <div class="home-bottom"></div>
    </div></div>`;
    app.querySelector(".scroll").scrollTop = n.scrollPos || 0;
  }

  let arranging = false, confirmDelete = false;
  const X = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`;
  const PLUS = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;
  const GRIP = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14"/></svg>`;
  const label = x => x.k==="r" ? ((RECIPES.find(r=>r.id===x.id)||{}).title || esc(plainTitle(x.title))) : esc(x.text);
  const plainTitle = t => t.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&amp;/g,"&"); // recipe titles are stored as HTML
  function nameHtml(x){
    if (x.k==="h") return `<button class="plan-h" data-plan-edit="${x.u}">${esc(x.text)}</button>`;
    if (x.k==="t") return `<button class="plan-t" data-plan-edit="${x.u}"><span class="row-name"><span class="row-icon row-emoji plan-dot" aria-hidden="true"></span><span>${esc(x.text)}</span></span></button>`;
    const r = RECIPES.find(r=>r.id===x.id);
    if (!r) return `<div class="plan-gone"><span class="row-name">${emoji("")}<span>${esc(plainTitle(x.title))}</span></span></div>`; // the recipe has left the app
    let f = 1; try { f = JSON.parse(localStorage.getItem("factor:"+r.id)) || 1; } catch(e){}
    const meta = [metaFor(r), f!==1 && `${String(f).replace(".",",")}x`].filter(Boolean).join(" · ");
    const name = `<span class="row-name">${emoji(r.icon)}<span class="link-text"><span>${r.title}</span>${meta?`<span class="row-meta">${meta}</span>`:""}</span></span>`;
    return arranging ? `<div class="plan-r">${name}</div>` : `<button class="recipe-row" data-open="${r.id}">${name}<span class="mark">›</span></button>`;
  }
  function itemHtml(x){
    const plus = x.k==="h" && !arranging ? `<button class="icon-btn plan-plus" data-plan-add="${x.u}" aria-label="Lägg till under ${esc(x.text)}">${PLUS}</button>` : "";
    return `<li class="plan-item ${x.k==="h"?"plan-head":""}" data-u="${x.u}">${arranging?`<span class="icon-btn plan-grip" role="button" tabindex="0" aria-label="Flytta ${label(x)}, pil upp eller ner">${GRIP}</span>`:""}${nameHtml(x)}${plus}${arranging?`<button class="icon-btn plan-x" data-plan-remove="${x.u}" aria-label="Ta bort ${label(x)}">${X}</button>`:""}</li>`;
  }
  function showPlan(n,parent){
    live = null;
    const p = get(n.planId);
    if (!p){ trail = trail.slice(0,-1); return showNode(); }
    app.innerHTML = `${navBar(parent.title,"data-back")}
    <div class="scroll gutter"><div class="wrap">
      ${arranging ? `<textarea class="home-title plan-name" data-plan-name data-before="${esc(p.name)}" rows="1" aria-label="Planens namn" autocomplete="off" maxlength="80" enterkeyhint="done">${esc(p.name)}</textarea>` : `<h1 class="home-title plan-title">${esc(p.name)}</h1>`}
      <div class="plan-bar"><span class="row-meta" id="plan-sum">${summary(p)}</span>${cloud()?cloud().pill():""}<button class="chip ${arranging?"on":""}" data-plan-arrange>${arranging?"Klar":"Ändra"}</button></div>
      ${warning()}<ul class="recipes plan-rows ${arranging?"arranging":""}">${p.items.filter(filled).map(itemHtml).join("")}</ul>
      ${arranging ? `<button class="link plan-delete" data-plan-delete>${confirmDelete?"Tryck igen för att ta bort hela planen":"Ta bort planen"}</button>` : `<div class="plan-actions">
        <button class="ing-btn" data-plan-add="">Lägg till recept</button>
        <div class="factor-row"><button class="chip" data-plan-line="t">Egen rad</button><button class="chip" data-plan-line="h">Rubrik</button></div>
      </div>`}
      <div class="home-bottom"></div>
    </div></div>`;
    const name = app.querySelector(".plan-name"); if (name) grow(name);
    app.querySelector(".scroll").scrollTop = n.scrollPos || 0;
  }
  // The writing fields are as tall as their text, so a long line looks the same while it is written.
  function grow(el){ el.style.height = "auto"; el.style.height = `${el.scrollHeight+el.offsetHeight-el.clientHeight}px`; }
  const redraw = () => { saveScroll(); showNode(); };
  function refreshSummary(){ const p = get(current()), el = document.getElementById("plan-sum"); if (p && el) el.textContent = summary(p); }

  /* Writing: a tapped text line or heading turns into a field in place. Every letter is saved; leaving the field
     only draws the line again, so a page change in the middle of writing is harmless. */
  let live = null; // {plan, u, k, el, fresh, last}: last is the line's text as this field last read or stored it
  function edit(u,fresh){
    finish();
    const plan = current(), x = (get(plan)||{items:[]}).items.find(i=>i.u===u), old = app.querySelector(`[data-plan-edit="${u}"]`);
    if (!x || !old) return;
    const el = document.createElement("textarea");
    el.rows = 1;
    el.className = `plan-input ${x.k==="h"?"plan-h":"plan-t"}`;
    el.value = x.text; el.maxLength = 200; el.autocomplete = "off";
    el.placeholder = x.k==="h" ? "Rubrik, t.ex. Varmt" : "T.ex. Sill och knäckebröd";
    el.setAttribute("aria-label",x.k==="h"?"Rubrik":"Egen rad");
    el.enterKeyHint = fresh && x.k==="t" ? "next" : "done";
    live = {plan,u,k:x.k,el,fresh,last:x.text};
    old.replaceWith(el);
    grow(el);
    el.focus();
    el.setSelectionRange(el.value.length,el.value.length);
  }
  function finish(){
    if (!live) return;
    const {plan,u,el,last} = live, li = el.closest(".plan-item");
    live = null;
    let p = get(plan);
    const stored = p && p.items.find(x=>x.u===u), text = el.value.replace(/\s+/g," ").trim();
    // A newer text from another device or window is left alone.
    if (stored && stored.text===last && (text!==last || !text)) p = change(plan,p => { if (text) p.items.find(x=>x.u===u).text = text; else p.items = p.items.filter(x=>x.u!==u); });
    const x = p && p.items.find(i=>i.u===u);
    if (li && !x) li.remove();
    else if (li){
      // Only the field is replaced: the handle or cross beside it may be under the finger right now.
      const fresh = document.createElement("ul"); fresh.innerHTML = itemHtml(x);
      li.querySelectorAll(".icon-btn").forEach((b,i) => b.setAttribute("aria-label",fresh.querySelectorAll(".icon-btn")[i].getAttribute("aria-label")));
      el.replaceWith(fresh.querySelector("[data-plan-edit]"));
    }
    refreshSummary();
  }
  function typed(){
    const {plan,u,k,el} = live;
    live.last = el.value;
    change(plan,p => {
      const x = p.items.find(x=>x.u===u);
      if (x) x.text = el.value;
      else if (el.value.trim()){ // removed elsewhere meanwhile, but he is still writing: it comes back after the line above
        const above = el.closest(".plan-item").previousElementSibling, at = above ? p.items.findIndex(x=>x.u===above.dataset.u) : -1;
        p.items.splice(at+1,0,{u,k,text:el.value});
      }
    });
  }
  function addLine(k){
    finish();
    const x = {u:uid(),k,text:""}, p = change(current(),p=>p.items.push(x));
    if (!p) return;
    app.querySelector(".plan-rows").insertAdjacentHTML("beforeend",itemHtml(x));
    edit(x.u,true);
  }

  /* Picking recipes: a panel with search on top; before he types it shows the latest, the FEAST menus and all recipes. */
  const panel = document.createElement("div");
  panel.id = "plan-panel"; panel.className = "search-panel"; panel.hidden = true;
  panel.innerHTML = `<div class="gutter"><div class="wrap search-panel-head"><input id="plan-search" class="search" type="search" placeholder="Sök recept eller skriv en egen rad" aria-label="Sök recept eller skriv en egen rad" autocomplete="off" spellcheck="false" enterkeyhint="search"><button class="search-close" data-plan-done>Klar</button></div></div>
    <div class="scroll gutter"><div class="wrap" id="plan-hits"></div></div>`;
  document.body.appendChild(panel);
  ["touchstart","touchmove","touchend"].forEach(t => panel.addEventListener(t, e => e.stopPropagation(), {passive:true}));
  panel.querySelector(".scroll").addEventListener("touchmove", () => document.getElementById("plan-search").blur(), {passive:true});
  let target = null; // {plan, under}
  function pickRow(r,p){
    const on = isOn(p,r.id,target.under), head = !on && has(p,r.id) && headOf(p,r.id);
    const place = on || !has(p,r.id) ? placeOf(r.id) : head ? `Ligger under ${esc(head.text)}. Tryck för att flytta hit.` : "Ligger redan i planen. Tryck för att flytta hit.";
    return `<li><button class="recipe-row" data-plan-pick="${r.id}" aria-pressed="${on}"><span class="row-name">${emoji(r.icon)}<span class="link-text"><span>${r.title}</span><span class="row-meta">${place}</span></span></span><span class="plan-tick" aria-hidden="true"></span></button></li>`;
  }
  function renderPicker(note = ""){
    const q = document.getElementById("plan-search").value.trim(), box = document.getElementById("plan-hits"), p = get(target.plan);
    if (!p) return closePicker();
    const list = (name,rs) => rs.length ? `${name?`<p class="label unit-section">${name}</p>`:""}<ul class="recipes">${rs.map(r=>pickRow(r,p)).join("")}</ul>` : "";
    if (q){
      const found = search(q).map(it=>it.recipe).filter(Boolean);
      box.innerHTML = `<button class="chip plan-own" data-plan-own>Lägg till ”${esc(q)}” som egen rad</button>${list("",found) || `<p class="no-hits">Inget recept matchar sökningen.</p>`}`;
    } else {
      let recent = []; try { recent = JSON.parse(localStorage.getItem("recent")) || []; } catch(e){}
      const byId = id => RECIPES.find(r=>r.id===id);
      const feast = TREE.sections[0].rows.find(n=>n.title==="FEAST").sections.flatMap(s=>s.rows).reverse(); // the newest menu first
      box.innerHTML = `${note?`<p class="plan-note" role="status">${note}</p>`:""}${list("Senast",recent.map(byId).filter(Boolean))}${feast.map(n=>list(n.title,n.sections.flatMap(s=>s.rows).map(row=>recipeFor(row[1])).filter(Boolean))).join("")}${list("Alla recept",[...RECIPES].sort((a,b)=>a.title.localeCompare(b.title,"sv")))}`;
    }
  }
  function openPicker(under){
    finish(); saveScroll();
    target = {plan:current(),under};
    document.getElementById("plan-search").value = "";
    renderPicker();
    panel.hidden = false;
    panel.querySelector(".scroll").scrollTop = 0;
  }
  function closePicker(){ if (panel.hidden) return; panel.hidden = true; target = null; if (current()) showNode(); }

  /* From a recipe: "Lägg till i plan" opens a sheet with the plans. */
  const planRows = id => read().map(p=>`<li><button class="recipe-row" data-plan-put="${p.id}" aria-pressed="${has(p,id)}"><span class="link-text"><span>${esc(p.name)}</span><span class="row-meta">${summary(p)}</span></span><span class="plan-tick" aria-hidden="true"></span></button></li>`).join("");
  function sheetHtml(id){ return `<ul class="recipes" id="plan-put">${planRows(id)}</ul><form class="shop-add plan-new" data-plan-create="${id}"><input class="search" name="name" placeholder="Ny plan" aria-label="Namn på ny plan" autocomplete="off" maxlength="80" enterkeyhint="done"><button class="chip" type="submit">Skapa</button></form>`; }
  function recipeButton(){
    const html = `<button class="chip shop-btn plan-btn" data-plan-sheet>Lägg till i plan</button>`;
    const shop = app.querySelector("[data-shop-add]"), foot = app.querySelector(".foot");
    if (shop) shop.insertAdjacentHTML("afterend",html); else if (foot) foot.insertAdjacentHTML("beforebegin",`<div class="plan-alone">${html}</div>`);
  }

  function openPlan(id){ arranging = confirmDelete = false; saveScroll();
    if (!get(id).items.every(filled)) change(id,p => { p.items = p.items.filter(filled); });
    trail = [...trail,node(id)]; transition("f",showNode); }
  // While a line is written, a button on the page must not take the focus from it: the list could jump under the finger
  // and the tap be lost. The click closes the field instead.
  document.addEventListener("mousedown", e => { if (live && e.target.closest("#app button")) e.preventDefault(); });
  document.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (live && b.closest("#app")) finish();
    if ("planRoot" in d){ saveScroll(); root.scrollPos = 0; trail = [TREE,root]; transition("f",showNode); }
    else if (d.planOpen) openPlan(d.planOpen);
    else if (d.planEdit) edit(d.planEdit);
    else if (d.planLine) addLine(d.planLine);
    else if ("planAdd" in d) openPicker(d.planAdd);
    else if ("planArrange" in d){ finish(); arranging = !arranging; confirmDelete = false; redraw(); }
    else if (d.planRemove){ finish(); change(current(),p => { p.items = p.items.filter(x=>x.u!==d.planRemove); }); const li = app.querySelector(`.plan-item[data-u="${d.planRemove}"]`); if (li) li.remove(); refreshSummary(); }
    else if ("planDelete" in d){
      if (!confirmDelete || Date.now()-confirmDelete<600){ confirmDelete = confirmDelete || Date.now(); // a double tap is not a yes
        b.textContent = "Tryck igen för att ta bort hela planen"; return; }
      const id = current(); arranging = confirmDelete = false;
      write(read().filter(p=>p.id!==id));
      trail = trail.slice(0,-1); transition("b",showNode);
    }
    else if (d.planPick){
      toggle(target.plan,RECIPES.find(r=>r.id===d.planPick),target.under);
      const p = get(target.plan), r = RECIPES.find(r=>r.id===d.planPick);
      if (p) panel.querySelectorAll(`[data-plan-pick="${d.planPick}"]`).forEach(x => { x.closest("li").outerHTML = pickRow(r,p); });
    }
    else if ("planOwn" in d){
      const input = document.getElementById("plan-search"), text = input.value.trim();
      change(target.plan,p=>insert(p,{u:uid(),k:"t",text},target.under));
      input.value = "";
      renderPicker(`”${esc(text)}” är tillagd.`);
      panel.querySelector(".scroll").scrollTop = 0;
    }
    else if ("planDone" in d) closePicker();
    else if ("planSheet" in d) openSheet("Lägg till i plan",sheetHtml(recipe.id));
    else if (d.planPut){ toggle(d.planPut,recipe); document.getElementById("plan-put").innerHTML = planRows(recipe.id); }
  });
  document.addEventListener("submit", e => {
    if (!e.target.matches("[data-plan-create]")) return;
    e.preventDefault();
    const input = e.target.elements.name, name = input.value.trim(), id = e.target.dataset.planCreate;
    if (!name) return input.focus();
    const r = id && RECIPES.find(x=>x.id===id), p = create(name,r?[recipeItem(r)]:[]);
    if (r){ input.value = ""; input.blur(); document.getElementById("plan-put").innerHTML = planRows(id); }
    else { input.blur(); openPlan(p.id); }
  });
  document.addEventListener("input", e => {
    if (e.target.id==="plan-search" && target){ renderPicker(); panel.querySelector(".scroll").scrollTop = 0; }
    else if (live && e.target===live.el){ typed(); grow(live.el); }
    else if (e.target.matches("[data-plan-name]")){ change(current(),p => { p.name = e.target.value.replace(/\s+/g," ").trim() || e.target.dataset.before; }); grow(e.target); }
  });
  // Not when a swipe back lifts the page: the field may be under the finger, and the swipe would lose it.
  document.addEventListener("focusout", e => { if (live && e.target===live.el && !app.classList.contains("swiping")) finish(); });
  document.addEventListener("keydown", e => {
    if (e.key==="Escape" && !panel.hidden) return closePicker();
    if (e.isComposing) return;
    if (live && e.target===live.el && (e.key==="Enter" || e.key==="Escape")){
      e.preventDefault();
      const more = e.key==="Enter" && live.fresh && live.el.classList.contains("plan-t") && live.el.value.trim();
      more ? addLine("t") : finish();
    }
    else if (e.key==="Enter" && e.target.matches("[data-plan-name],#plan-search")){ e.preventDefault(); e.target.blur(); }
    else if (e.target.matches(".plan-grip") && (e.key==="ArrowUp" || e.key==="ArrowDown")){
      e.preventDefault();
      const li = e.target.closest(".plan-item"), other = e.key==="ArrowUp" ? li.previousElementSibling : li.nextElementSibling;
      if (!other) return;
      e.key==="ArrowUp" ? li.after(other) : li.before(other);
      saveOrder();
    }
  });

  /* Moving a line by its handle. The dragged line stays put in the document and its neighbours move past it,
     since a moved element would lose the finger. Near the top or bottom edge the page scrolls along. */
  function saveOrder(){
    const order = [...app.querySelectorAll(".plan-item")].map(li=>li.dataset.u);
    // A line that came from the cloud but is not drawn yet keeps its place.
    change(current(),p => { const moved = order.map(u=>p.items.find(x=>x.u===u)).filter(Boolean); p.items = p.items.map(x=>order.includes(x.u) ? moved.shift() : x); });
  }
  document.addEventListener("pointerdown", e => {
    const grip = e.target.closest(".plan-grip");
    if (!grip || (e.pointerType==="mouse" && e.button)) return;
    e.preventDefault(); finish();
    if (!grip.isConnected) return; // it was the empty line being written
    const li = grip.closest(".plan-item"), scroll = app.querySelector(".scroll"), hold = e.clientY-li.getBoundingClientRect().top;
    let y = e.clientY, frame = 0, over = false;
    grip.setPointerCapture(e.pointerId);
    li.classList.add("dragging");
    const place = () => {
      li.style.transform = "";
      const top = y-hold, h = li.offsetHeight;
      for (let o; (o = li.previousElementSibling) && top < o.getBoundingClientRect().top+o.offsetHeight/2;) li.after(o);
      for (let o; (o = li.nextElementSibling) && top+h > o.getBoundingClientRect().top+o.offsetHeight/2;) li.before(o);
      li.style.transform = `translateY(${top-li.getBoundingClientRect().top}px)`;
    };
    const tick = () => {
      if (over) return;
      if (!grip.isConnected) return end(); // the page was drawn again
      const box = scroll.getBoundingClientRect(), up = box.top+70-y, down = y-(box.bottom-70);
      if (up>0 || down>0){ const before = scroll.scrollTop; scroll.scrollTop += up>0 ? -Math.min(12,up/5) : Math.min(12,down/5); if (scroll.scrollTop!==before) place(); }
      frame = requestAnimationFrame(tick);
    };
    const move = ev => { if (ev.pointerId===e.pointerId){ y = ev.clientY; place(); } };
    const end = () => {
      if (over) return;
      over = true; cancelAnimationFrame(frame);
      li.classList.remove("dragging"); li.style.transform = "";
      grip.removeEventListener("pointermove",move);
      if (li.isConnected) saveOrder();
    };
    grip.addEventListener("pointermove",move);
    ["pointerup","pointercancel","lostpointercapture"].forEach(t => grip.addEventListener(t,end,{once:true}));
    frame = requestAnimationFrame(tick);
  });

  /* New plans from the cloud or another window: draw the page again, but not under his finger, while the page moves or
     while he writes. Then it waits; the data is already right. */
  let waiting = null, fingers = 0, mouse = false, lastTouch = 0, lastScroll = 0;
  ["touchstart","touchmove","touchend","touchcancel"].forEach(t=>addEventListener(t,e=>{ fingers = e.touches.length; lastTouch = Date.now(); },{capture:true,passive:true}));
  ["pointerdown","pointermove","pointerup"].forEach(t=>addEventListener(t,e=>{ if (e.pointerType==="mouse"){ if (mouse && !e.buttons) lastTouch = Date.now(); mouse = e.buttons>0; } },{capture:true,passive:true}));
  addEventListener("scroll",()=>{ lastScroll = Date.now(); },{capture:true,passive:true});
  function busy(){
    const now = Date.now(), a = document.activeElement;
    return mouse || now-lastTouch<(fingers ? 4000 : 400) || now-lastScroll<250 || swipeTop || swipeDone || (live && a===live.el) || app.querySelector(".dragging") || (a && a.matches(".plan-name,.plan-new input"));
  }
  function refresh(){
    if (typeof trail==="undefined") return; // the app is not drawn yet
    if (live){ // the field shows the line's newest text, so the next letter does not bring the old one back
      const p = get(live.plan), x = p && p.items.find(x=>x.u===live.u);
      if (x && x.text!==live.last){ live.el.value = live.last = x.text; grow(live.el); }
    }
    clearTimeout(waiting); waiting = null;
    if (busy()){ waiting = setTimeout(refresh,300); return; }
    const n = trail[trail.length-1], label = app.querySelector(".tile-plan .tile-count"), put = document.getElementById("plan-put");
    if (label) label.textContent = tileText();
    if (put && recipe) put.innerHTML = planRows(recipe.id);
    if (!panel.hidden && !get(target.plan)) closePicker();
    if (!panel.hidden){ const box = panel.querySelector(".scroll"), y = box.scrollTop; renderPicker(); box.scrollTop = y; }
    else if (!recipe && n.render){
      const name = (app.querySelector(".plan-new input")||{}).value;
      redraw();
      const field = app.querySelector(".plan-new input"); if (field && name) field.value = name;
    }
  }
  addEventListener("storage",e=>{ if (e.key===KEY || e.key===null) refresh(); });

  // The tile on the start page: three soft stones in balance, like the dishes of a menu.
  const ART = `<svg viewBox="0 0 2048 2048" aria-hidden="true"><path fill="#4A2212" d="M405 1450C390 1270 560 1150 830 1130C1130 1108 1480 1150 1610 1290C1700 1395 1655 1560 1480 1625C1250 1705 790 1712 570 1640C460 1602 412 1545 405 1450Z"/><path fill="#FFC9D6" d="M520 985C480 850 610 740 800 712C1010 682 1240 735 1290 860C1332 975 1220 1062 1030 1085C820 1110 565 1110 520 985Z"/><path fill="#E63B1F" d="M930 520C925 400 1040 325 1180 335C1320 345 1412 430 1395 535C1378 640 1275 690 1155 680C1030 670 935 625 930 520Z"/></svg>`;
  const tileText = () => { const n = read().length; return n ? count(n,"plan","planer") : "Menyer och dagar"; };
  const tile = () => `<button class="tile tile-plan" data-plan-root>${ART}<span class="tile-label"><span class="tile-name">PLAN</span><span class="tile-count">${tileText()}</span></span></button>`;

  const style = document.createElement("style");
  style.textContent = `
    .tile-plan { background: #F9E27D; color: #4A2212; }
    [data-section="plan"] { --accent: #4A2212; --cover: #F9E27D; --on-cover: #4A2212; --dot: #F2C94C; }
    .plan-new { margin: 0 0 24px; }
    .plan-title { padding-block: 16px 4px; overflow-wrap: anywhere; }
    .plan-name { display: block; width: 100%; resize: none; overflow: hidden; padding: 16px 0 4px; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: none; color: var(--accent); outline: none; }
    .plan-name:focus { border-color: var(--accent); }
    .plan-bar { position: sticky; top: 0; z-index: 4; background: var(--bg); padding-block: 6px; display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
    .plan-top { display: flex; align-items: baseline; justify-content: space-between; }
    .plan-bar .row-meta { flex: 1; min-width: 0; margin: 0; font-size: .95rem; }
    .plan-item { display: flex; align-items: center; border-top: 1px solid var(--line); background: var(--bg); }
    .plan-item:last-child { border-bottom: 1px solid var(--line); }
    .plan-rows .plan-item:last-child > * { border-bottom: 0; }
    .plan-rows .plan-item > :is(button, div, textarea):not(.icon-btn) { flex: 1; width: auto; min-width: 0; border: 0; padding-block: 16px; font-size: 1.15rem; line-height: 1.3; overflow-wrap: anywhere; }
    .plan-rows .icon-btn { flex: none; width: 44px; padding: 0; border: 0; justify-content: center; align-items: center; }
    .plan-rows .plan-plus, .plan-rows .plan-x { margin-right: -11px; }
    .plan-rows .plan-x { color: var(--muted); }
    .plan-rows .plan-x svg { width: 19px; height: 19px; }
    .plan-dot::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); opacity: .55; }
    .plan-gone { color: var(--muted); }
    .plan-rows .plan-head { margin-top: 26px; border-top: 0; }
    .plan-rows .plan-head:first-child { margin-top: 0; }
    .plan-rows .plan-head > .plan-h:not(.icon-btn) { padding-block: 10px; font: 600 1.35rem/1.2 var(--display); color: var(--accent); }
    .plan-rows.arranging .plan-head { margin-top: 0; border-top: 1px solid var(--line); }
    .plan-rows .plan-input { display: block; margin: 0; padding-inline: 0; resize: none; overflow: hidden; background: none; color: var(--ink); font-family: inherit; outline: none; border-radius: 0; box-shadow: inset 0 -2px var(--accent); }
    .plan-rows .plan-input.plan-t:not(.icon-btn) { padding-left: calc(1.875em + 12px); }
    .plan-rows .plan-input::placeholder { color: var(--muted); opacity: .7; }
    #app .plan-grip { touch-action: none; cursor: grab; color: var(--muted); margin-left: -11px; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    .plan-item.dragging { position: relative; z-index: 3; background: var(--surface); box-shadow: 0 6px 20px rgba(20, 18, 10, .16); border-radius: 12px; }
    .plan-actions { margin-top: 24px; }
    .plan-delete { margin-top: 20px; }
    .plan-tick { flex: none; width: 26px; height: 26px; border: 1.5px solid var(--muted); border-radius: 50%; display: flex; align-items: center; justify-content: center; }
    [aria-pressed="true"] > .plan-tick { background: var(--ink); border-color: var(--ink); }
    [aria-pressed="true"] > .plan-tick::after { content: ""; width: 6px; height: 11px; margin-top: -3px; border: solid var(--bg); border-width: 0 2px 2px 0; transform: rotate(45deg); }
    .plan-own { margin-bottom: 14px; text-align: left; padding-block: 8px; overflow-wrap: anywhere; }
    .plan-note { padding-block: 4px 12px; color: var(--muted); }
    [data-shop-add] { margin-right: 8px; }
    .plan-alone .plan-btn { margin: 24px 0; }
    #sheet .plan-new { margin-block: 20px 8px; }
  `;
  document.head.appendChild(style);
  return { tile, child, recipeButton, store: { read, replace(list){ store(list); refresh(); } } };
})();
