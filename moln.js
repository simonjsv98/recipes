// The cloud for PLAN (plan.js): the plans are also kept in a file in Simon's private GitHub repo, so they are the same on
// every device. It uses the key he connected on Katrin's page (localStorage "katrin-moln-v1", {repo, token}); the key is
// never part of the site, the page or the file. The plans are saved in the browser first and sent a moment after a change;
// on start, when the app comes back and when the net returns, the file is fetched and merged.
(function(){
  if (!window.PLANS) return;
  const { read, replace } = PLANS.store;
  const KEY = "katrin-moln-v1", OWN = "plans-moln", FILE = "recept-planer.json", REPO = "simonjsv98/weekly-data";
  const parse = k => { try { return JSON.parse(localStorage.getItem(k)); } catch(e){ return null; } };
  const put = (k,v) => { try { v ? localStorage.setItem(k,JSON.stringify(v)) : localStorage.removeItem(k); } catch(e){} };
  const valid = c => c && typeof c.repo==="string" && typeof c.token==="string" && c.token ? {repo:c.repo,token:c.token} : null;
  const conf = () => valid(parse(KEY)), same = (a,b) => !!a && !!b && a.repo===b.repo && a.token===b.token;
  // {repo, base, pending, at, error}: base is the plans as both sides had them last. pending is {id, plans} from just before
  // a file is sent: if the answer is lost, the id in the file tells next time that it arrived.
  const own = () => { const o = parse(OWN), c = conf(); return o && c && o.repo===c.repo ? o : {repo:c && c.repo}; };
  const keep = v => put(OWN,{...own(),...v});

  /* The file, and what is accepted from it */
  const line = x => x.k==="r" ? {u:x.u,k:"r",id:x.id,title:x.title} : {u:x.u,k:x.k,text:x.text};
  // A line that is still empty (being written) is not sent.
  const tidy = list => list.map(p=>({id:p.id,name:p.name,items:p.items.filter(x=>x.k==="r" || x.text.trim()).map(line)}));
  const canonical = (list,sent = []) => JSON.stringify({recept_planer:1,planer:list,...(sent.length?{sent}:{})},null,1);
  const isId = s => typeof s==="string" && /^[\w-]{1,60}$/.test(s);
  function clean(f){
    if (!f || f.recept_planer!==1 || !Array.isArray(f.planer)) return null;
    return f.planer.filter(p=>p && isId(p.id) && typeof p.name==="string" && Array.isArray(p.items)).map(p=>({id:p.id,name:p.name,
      items:p.items.filter(x=>x && isId(x.u) && (x.k==="r" ? isId(x.id) && typeof x.title==="string" : (x.k==="t" || x.k==="h") && typeof x.text==="string")).map(line)}));
  }

  /* Merging: each side is compared with the last common version. What only one side changed is taken from there. Changed on
     both, this device wins. Something removed on one side but changed on the other is kept, so nothing written is lost. */
  const byKey = (list,k) => new Map(list.map(x=>[x[k],x]));
  const text = x => x.k==="r" ? "" : x.text;
  function mergeItems(base,local,remote){
    const B = byKey(base,"u"), L = byKey(local,"u"), R = byKey(remote,"u"), out = new Map();
    for (const u of new Set([...L.keys(),...R.keys()])){
      const b = B.get(u), l = L.get(u), r = R.get(u);
      if (l && r) out.set(u,b && text(l)===text(b) ? r : l);
      else if (!b || text(l||r)!==text(b)) out.set(u,l||r);
    }
    // The same recipe added on both devices stands once.
    const seen = new Set();
    for (const x of [...local,...remote]) if (x.k==="r" && out.has(x.u)){ const first = [...seen].find(s=>s.id===x.id); if (first && first.u!==x.u) out.delete(x.u); else if (!first) seen.add({id:x.id,u:x.u}); }
    // The order comes from this device if it was changed here, else from the cloud; lines only the other has follow the line they stood after.
    const common = base.filter(x=>L.has(x.u)).map(x=>x.u), now = local.filter(x=>B.has(x.u)).map(x=>x.u);
    const [first,second] = common.join()!==now.join() ? [local,remote] : [remote,local];
    const order = first.map(x=>x.u).filter(u=>out.has(u));
    let before = -1;
    for (const x of second){
      if (!out.has(x.u)) continue;
      const at = order.indexOf(x.u);
      if (at>=0) before = at; else order.splice(++before,0,x.u);
    }
    return order.map(u=>out.get(u));
  }
  function merge(base,local,remote){
    const B = byKey(base,"id"), L = byKey(local,"id"), R = byKey(remote,"id"), out = [], str = p => JSON.stringify(tidy([p]));
    for (const id of new Set([...L.keys(),...R.keys()])){
      const b = B.get(id), l = L.get(id), r = R.get(id);
      if (l && r) out.push({id,name:b && l.name===b.name ? r.name : l.name,items:mergeItems(b ? b.items : [],l.items,r.items)});
      else if (!b || str(l||r)!==str(b)) out.push(l||r);
    }
    return out.sort((a,b)=>a.id<b.id?1:-1); // ids grow with time: the newest plan first
  }

  /* GitHub */
  class Refused extends Error {}  // shown to him, waits for him
  class Wait extends Error {}     // "offline" or "busy": tried again by itself
  function failed(res){
    const s = res.status;
    if (s===429 || s>=500 || (s===403 && (res.headers.get("x-ratelimit-remaining")==="0" || res.headers.get("retry-after")))) return new Wait("busy");
    if (s===401) return new Refused("Nyckeln fungerar inte. Den kan ha gått ut, eller så kom inte hela med. Lägg in en ny nedan.");
    if (s===403) return new Refused("Nyckeln får inte skriva i repot. Ge den rätten Contents: Read and write.");
    if (s===404) return new Refused("Hittar inte repot, eller så får nyckeln inte komma åt det. Kontrollera namnet och att repot är valt för nyckeln.");
    return new Refused(`GitHub svarade med fel ${s}.`);
  }
  async function gh(c,path,body){
    const stop = new AbortController(), timer = setTimeout(()=>stop.abort(),20000);
    try {
      const res = await fetch(`https://api.github.com/repos/${c.repo}${path}`,{cache:"no-store",signal:stop.signal,method:body?"PUT":"GET",body:body && JSON.stringify(body),
        headers:{Accept:"application/vnd.github+json",Authorization:`Bearer ${c.token}`,"X-GitHub-Api-Version":"2022-11-28",...(body?{"Content-Type":"application/json"}:{})}});
      const t = await res.text(); // read here, so the time limit covers it too
      return {ok:res.ok,status:res.status,headers:res.headers,json:()=>{ try { return JSON.parse(t); } catch(e){ throw new Wait("offline"); } }};
    } catch(e){ throw new Wait("offline"); }
    finally { clearTimeout(timer); }
  }
  const toB64 = s => { const b = new TextEncoder().encode(s); let bin = ""; for (let i = 0; i<b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i,i+0x8000)); return btoa(bin); };
  const fromB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0)));

  let extra = null; // kombucha.js: {sync(), info()}, its own file in the same repo, shown in the same pill and sheet
  const more = () => extra ? extra.info() : {at:1};
  let timer = null, syncing = false, again = false;
  const later = ms => { clearTimeout(timer); timer = conf() ? setTimeout(()=>{ timer = null; sync(); },ms) : null; };
  // One window at a time: two at once would compare a new base with an old file.
  const alone = f => navigator.locks ? navigator.locks.request("plans-moln",f) : f();
  async function sync(){
    if (!conf()) return;
    if (document.readyState==="loading") return later(600); // the app's own script has not run yet
    if (extra) extra.sync();
    if (syncing){ again = true; return; }
    clearTimeout(timer); timer = null; syncing = true; show();
    let retry = false;
    try { retry = await alone(round); }
    finally {
      syncing = false;
      if (again){ again = false; later(500); } else if (retry && !timer) later(60000);
      show();
    }
  }
  // Fetch, merge and send. Says whether to try again by itself.
  async function round(){
    const c = conf();
    if (!c) return false;
    try {
      for (let attempt = 0; ; attempt++){
        const o = own(), res = await gh(c,`/contents/${FILE}`);
        let remote = null, sha, sent = [];
        if (res.ok){
          const j = res.json(); sha = j.sha;
          try { const f = JSON.parse(fromB64(j.content||"")); remote = clean(f); if (Array.isArray(f.sent)) sent = f.sent.filter(isId); } catch(e){}
          if (!remote) throw new Refused(`Filen ${FILE} i repot går inte att läsa. Den lämnas orörd.`);
        } else if (res.status!==404) throw failed(res);
        else { const r = await gh(c,""); if (!r.ok) throw failed(r); } // no file yet: is the repo there?
        if (!same(conf(),c)) return false; // disconnected or changed meanwhile
        if (remote){
          const before = read(), base = o.pending && sent.includes(o.pending.id) ? o.pending.plans : o.base||[], merged = merge(base,before,remote);
          if (JSON.stringify(merged)!==JSON.stringify(before)) replace(merged);
          keep({base:remote,pending:null}); // from here on, what differs from the file is what this device has to send
        }
        const send = tidy(read());
        if (remote ? canonical(send)!==canonical(remote) : send.length){
          const id = Date.now().toString(36)+Math.random().toString(36).slice(2,8);
          keep({pending:{id,plans:send}});
          const res = await gh(c,`/contents/${FILE}`,{message:`Planer ${new Date().toLocaleDateString("sv-SE")}`,content:toB64(canonical(send,[...sent,id].slice(-20))),...(sha?{sha}:{})});
          if (res.status===409 || res.status===422){ // changed by another device in between
            if (attempt>=3) throw new Wait("busy");
            await new Promise(done=>setTimeout(done,300*(attempt+1)+Math.random()*300));
            continue;
          }
          if (!res.ok) throw failed(res);
        }
        if (!same(conf(),c)) return false;
        keep({base:send,pending:null,at:Date.now(),error:null});
        return false;
      }
    } catch(e){
      if (!same(conf(),c)) return false;
      const wait = e instanceof Wait;
      keep({error:wait || e instanceof Refused ? e.message : `Något gick fel när planerna sparades i molnet (${e && e.message}).`});
      return wait;
    }
  }

  /* What he sees: a pill as in WO and on Katrin's page, and the sheet "Molnet" */
  const waits = e => e==="offline" || e==="busy";
  function state(){
    const o = own(), x = more();
    if (!conf()) return ["off","Molnet","Inte kopplad till molnet"];
    if (syncing || x.busy) return ["busy","Sparar","Sparar i molnet"];
    if (o.error || x.error) return ["local","Lokalt","Sparat bara på den här enheten just nu"];
    if (timer || !o.at || x.waiting || !x.at) return ["busy","Sparar","Sparar i molnet"];
    return ["ok","Sparat","Allt är sparat i molnet"];
  }
  function statusText(){
    const x = more(), o = {...own()};
    o.error = o.error || x.error;
    if (syncing || x.busy) return "Sparar …";
    if (o.error==="offline") return "Ingen anslutning just nu. Allt finns kvar på den här enheten och sparas i molnet när nätet är tillbaka.";
    if (o.error==="busy") return "GitHub hinner inte just nu. Allt finns kvar på den här enheten och appen försöker igen.";
    if (o.error) return o.error;
    if (!o.at || !x.at || x.waiting) return "Sparar …";
    const d = new Date(o.at), today = d.toDateString()===new Date().toDateString();
    return `Senast sparat i molnet ${today ? "idag" : d.toLocaleDateString("sv-SE",{day:"numeric",month:"long"})} ${d.toLocaleTimeString("sv-SE",{hour:"2-digit",minute:"2-digit"})}.`;
  }
  const pill = () => { const s = state(); return `<button class="sync ${s[0]}" data-moln aria-label="${s[2]}. Visa molnet."><i aria-hidden="true"></i><span>${s[1]}</span></button>`; };
  function show(){
    const s = state();
    document.querySelectorAll("[data-moln]").forEach(el => { el.className = "sync "+s[0]; el.setAttribute("aria-label",s[2]+". Visa molnet."); el.lastChild.textContent = s[1]; });
    const el = document.getElementById("moln-status"); if (el) el.textContent = statusText();
  }
  const fields = repo => `<label class="moln-field">Repo<input class="search" id="moln-repo" value="${esc(repo)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label class="moln-field">Nyckel<input class="search" id="moln-token" type="password" placeholder="github_pat_…" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <button class="chip on" data-moln-connect>Anslut</button><p id="moln-msg" role="status"></p>
    <p><a href="https://github.com/settings/personal-access-tokens/new?name=RECIPES&description=Appen+RECIPES+sparar+planerna+i+recept-planer.json&target_name=simonjsv98&expires_in=366&contents=write" target="_blank" rel="noopener"><b>Skapa en nyckel på GitHub ↗</b></a>. Namn, ett års giltighet och rätten Contents: Read and write är redan ifyllda. Välj Only select repositories och bara weekly-data, tryck Generate token och klistra in nyckeln här.</p>`;
  let armed = 0;
  function body(){
    const c = conf(); armed = 0;
    if (c) return `<div class="moln"><p>Planerna och kombuchans mätvärden sparas också i det privata GitHub-repot <b>${esc(c.repo)}</b>, så att de är desamma på alla enheter med nyckeln.</p>
      <p id="moln-status" role="status">${esc(statusText())}</p><button class="chip" data-moln-now>Spara i molnet nu</button>
      <details ${own().error && !waits(own().error)?"open":""}><summary>Byt nyckel eller repo</summary>${fields(c.repo)}</details>
      <button class="link" data-moln-off>Koppla från molnet</button><p>Nyckeln delas med Katrins sida, så den kopplas också från. Allt finns kvar på den här enheten och i repot.</p></div>`;
    const wo = valid(parse("wo.cloud.v1"));
    return `<div class="moln"><p>Med nyckeln till ditt privata GitHub-repo syns samma planer och mätvärden på alla dina enheter. Lägg in den en gång på varje enhet.</p>
      ${wo?`<button class="chip on" data-moln-wo>Använd nyckeln från WO</button>`:""}${fields(REPO)}</div>`;
  }
  const redrawSheet = () => { const el = sheet.querySelector(".moln"); if (el) el.outerHTML = body(); };
  // Checks the key and the repo before anything is saved: it has to be reachable and private.
  async function connect(b,from){
    const repo = (from ? from.repo : document.getElementById("moln-repo").value).trim().replace(/^https:\/\/github\.com\//,"").replace(/\/+$/,"").replace(/\.git$/,"");
    const token = (from ? from.token : document.getElementById("moln-token").value).trim();
    const say = t => { const el = document.getElementById("moln-msg"); if (el) el.textContent = t; };
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return say("Skriv repot som ägare/namn, till exempel simonjsv98/weekly-data.");
    if (!/^[\x21-\x7e]+$/.test(token)) return say(token ? "Nyckeln innehåller tecken som inte hör dit. Kopiera den igen från GitHub." : "Klistra in nyckeln från GitHub.");
    b.disabled = true; say("Kontrollerar …");
    try {
      const res = await gh({repo,token},"");
      if (!res.ok) throw failed(res);
      if (!res.json().private) throw new Refused("Repot är publikt. Gör det privat på GitHub först.");
      put(KEY,{repo,token,at:0,error:null}); keep({error:null});
      sync(); redrawSheet();
    } catch(e){ say(e instanceof Refused ? e.message : e.message==="busy" ? "GitHub hinner inte just nu. Försök igen om en stund." : "Kunde inte nå GitHub. Kontrollera nätet och försök igen."); }
    finally { b.disabled = false; }
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("button"), d = b && b.dataset;
    if (!b) return;
    if ("moln" in d) openSheet("Molnet",body());
    else if ("molnConnect" in d) connect(b);
    else if ("molnWo" in d) connect(b,valid(parse("wo.cloud.v1")));
    else if ("molnNow" in d) sync();
    else if ("molnOff" in d){
      if (!armed){ armed = Date.now(); b.textContent = "Tryck igen för att koppla från"; }
      else if (Date.now()-armed>600){ put(KEY,null); clearTimeout(timer); timer = null; redrawSheet(); show(); }
    }
  });
  addEventListener("storage", e => { if (e.key===KEY || e.key===null){ show(); later(300); } else if (e.key===OWN) show(); });
  addEventListener("online", () => later(300));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState==="visible") later(300);
    else if (timer && !waits(own().error)) sync(); // send what is waiting before the phone puts the app to sleep
  });

  const style = document.createElement("style");
  style.textContent = `
    .sync { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 44px; font-size: .85rem; font-weight: 500; color: var(--ink); white-space: nowrap; }
    .sync i { flex: none; width: 9px; height: 9px; border-radius: 50%; background: #E5A800; }
    .sync.ok i { background: #2E9E5B; } .sync.local i { background: #D8432E; }
    .sync.off { color: var(--muted); } .sync.off i { background: transparent; border: 1.5px solid var(--muted); }
    .moln { padding-bottom: 12px; font-size: 1rem; }
    .moln p { margin-block: 8px 12px; color: var(--muted); } .moln p b, .moln #moln-status, .moln #moln-msg { color: var(--ink); }
    .moln summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; } .moln details { margin-top: 10px; }
    .moln-field { display: block; font-size: .85rem; color: var(--muted); } .moln-field .search { margin: 4px 0 12px; }
  `;
  document.head.appendChild(style);
  window.MOLN = { conf, same, gh, failed, Wait, Refused, isId, toB64, fromB64, pill, show, join(x){ extra = x; } };
  PLANS.cloud = { pill, changed:()=>{ later(3000); show(); } };
  document.readyState==="loading" ? addEventListener("DOMContentLoaded",()=>later(600)) : later(600);
})();
