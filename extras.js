// Portion factor, ingredients under each step, latest and new recipes and shopping list.
// Wraps the app's render functions, so the recipe data and core navigation stay untouched.
(function(){
  const unsaved = {}; // what the browser refuses to store (full or blocked storage) works until the app is closed
  const store2 = {
    // A value of another kind than expected (d is what an empty browser gives) is ignored, so it cannot break the pages.
    get(k,d){ if (k in unsaved) return unsaved[k]; try { const v = JSON.parse(localStorage.getItem(k)); return v===null || typeof v!==typeof d || Array.isArray(v)!==Array.isArray(d) ? d : v; } catch(e){ return d; } },
    set(k,v){ try { localStorage.setItem(k,JSON.stringify(v)); delete unsaved[k]; } catch(e){ unsaved[k] = v; } }
  };
  const esc = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  const FRAC = {"½":.5,"¼":.25,"¾":.75,"⅓":1/3,"⅔":2/3,"⅛":.125};

  /* Portion factor */
  const fmt = n => {
    const r = n>=100 ? Math.round(n) : n>=10 ? Math.round(n*10)/10 : Math.round(n*100)/100;
    return String(r).replace(".",",");
  };
  const NUM = /(\d+(?:[.,]\d+)?)?\s?([½¼¾⅓⅔⅛])|(\d+)\s+(\d+)\/(\d+)|(\d+)\/(\d+)|\d+(?:[.,]\d+)?(?!\s?%)(?![\d,.])/g;
  // The words after the number follow it: "1 portioner" becomes "1 portion", "2 vitlöksklyfta" "2 vitlöksklyftor" and
  // "2 gul lök" "2 gula lökar". The nouns are endings, so compounds count too. Words that are not listed stay as written.
  const forms = s => s.split(" ").map(p=>p.split("/"));
  const NOUNS = forms("portion/portioner burk/burkar klyfta/klyftor kvist/kvistar skiva/skivor bit/bitar nypa/nypor kruka/krukor påse/påsar flaska/flaskor stjälk/stjälkar tärning/tärningar äggula/äggulor äggvita/äggvitor knippa/knippor knippe/knippen bukett/buketter matsked/matskedar riskopp/riskoppar droppe/droppar klick/klickar skvätt/skvättar cup/cups lök/lökar stång/stänger rot/rötter beta/betor citron/citroner tomat/tomater gurka/gurkor potatis/potatisar banan/bananer frukt/frukter dadel/dadlar äpple/äpplen chili/chili nejlika/nejlikor kapsel/kapslar huvud/huvuden pumpa/pumpor sida/sidor filé/filéer kyckling/kycklingar");
  const KINDS = forms("gul/gula röd/röda grön/gröna svart/svarta liten/små stor/stora medelstor/medelstora mellanstor/mellanstora hel/hela hackad/hackade finhackad/finhackade pressad/pressade skalad/skalade grillad/grillade");
  const FOLLOWS = new RegExp(`^(\\s?)((?:(?:${KINDS.flat().join("|")}) )*)(\\p{L}*?)(${NOUNS.flat().join("|")})(?!\\p{L})`,"u");
  const follow = (text,n) => text.replace(FOLLOWS,(m,sp,kinds,start,noun) => {
    if (kinds && /^(?:knippe|äpple|huvud)/.test(noun)) return m; // "ett litet knippe": other forms than those above
    const many = parseFloat(n.replace(",","."))>1 ? 1 : 0, form = (list,w) => list.find(p=>p.includes(w))[many];
    return sp+kinds.replace(/\p{L}+/gu,w=>form(KINDS,w))+start+form(NOUNS,noun);
  });
  function scaleAmount(text,f){
    if (f===1) return text;
    return text.replace(NUM,(m,whole,fr,mw,mn,md,n,d) => {
      let v;
      if (fr) v = (whole?parseFloat(whole.replace(",",".")):0)+FRAC[fr];
      else if (mw) v = +mw + mn/md;
      else if (n) v = n/d;
      else { v = parseFloat(m.replace(",",".")); if (/[.,](?:33|67|17|83)$/.test(m)) v = Math.round(v*6)/6; } // 0,33 is a third
      return fmt(v*f);
    }).replace(/(?<!\p{L})(?:en påse|två nävar|en stor tesked)/iu,m=>scaleWord(m,f)).replace(/(\d+(?:,\d+)?)( \D+)$/,(m,n,rest)=>n+follow(rest,n));
  }
  const getFactor = id => store2.get("factor:"+id,1);

  /* Amounts inside the text: "(5 dl)", "8 portioner", "Häll i 50 ml vatten". quantities() finds them, and only
     the number is replaced when the factor changes. Times, temperatures, sizes in cm, percentages and
     amounts per something ("3,75 dl per portion", "en kastrull på minst 1 L") stay as they are. */
  const N = "\\d+(?:[.,]\\d+)?", RANGE = `${N}(?:\\s?[–-]\\s?${N})?`, END = "(?![\\p{L}\\d]|-\\p{L})";
  const MEASURE = "(?:kg|hg|gram|g|ml|cl|dl|liter|l|L|matskedar|msk|tsk|krm|cups?|tbsp|tsp|oz|lb|sticks?|rk)";
  const COUNT = {
    intro: "(?:st|(?:rejäla )?bitar|muffins|kakor|kouign amann|croissanter|lår|till middagen|över)",
    name: "(?:st|pers|burk|large|(?:stora?|stort|små|liten|litet|hel)(?: \\p{L}+)?|(?:grönsaksbuljong)?tärning(?:ar)?|äggul(?:a|or)|äggvit(?:a|or)|blad|kryddnejlikor|salladslökar|vaniljstänger|stjärnanis|kanelstång|solovitlök|isbergssallad|Morteau|lime|citron)",
    step: "(?:st|biffar|stora köttbullar|frallor|(?:lika stora )?bitar|bambuspett|degremsor|fina skivor citron|portionsformar|port\\. formar|hackad lök|krossade|eller 12 delar|delar, (?:rulla|beroende))",
    note: "(?:ägg|finrivna vitlöksklyftor|citroner|apelsin|smorda)",
    plan: "kroppkakor"
  };
  const PEOPLE = "(?:portion(?:er)?|person(?:er)?|baguetter|skålar|tallrikar|delar(?=, forma avlånga))";
  // Amounts written as words, and how the noun reads when the number becomes 1 or more than 1.
  const WORDED = "en påse|ett paket|en dl|en limehalva|ett(?= pajskal i)|en halv(?= medelstor)|en bunt|en bunke(?= med purjolök)|halvt(?= huvud)|en äggula(?= och ett helt)|ett helt ägg|de två morötterna|två(?= av låren)";
  const WORDS = ["","en","två","tre","fyra","fem","sex","sju","åtta","nio","tio","elva","tolv"];
  const reFor = {};
  for (const k in COUNT) reFor[k] = new RegExp(`(?<![\\p{L}\\d.,×]|\\d ?[–-] ?|× )(?:(?<m>${RANGE})(?=\\s?${MEASURE}${END})|(?<p>(?:${RANGE}|${WORDS.slice(2).join("|")}) ${PEOPLE})${END}|(?<c>${RANGE})(?= ${COUNT[k]}${END})${k==="intro"?`|(?<=Serverar )(?<y>${RANGE})`:""}|(?<w>${WORDED})(?!\\p{L}))`,"giu");
  const PER = /^[^.;:()]{0,30}?(?<!\p{L})(?:per (?!degklump)|styck|vardera|i varje|var(?!\p{L}))/u;
  const FIXED = /(?:(?<!\p{L})[àá](?: ca)?|helst|form(?:en)? på(?: ca)?|formar \(ca|ugnsform med ca(?: \d+ g \()?|sifon på|Whip|paket|på cirka|bladen väger|finvåg \(|tog|blev)\s*$/iu;
  // Sentences that tell about the source or an earlier time, not about this batch.
  const ABOUT = /original(?!et: använd)|nedskalad|bokens|omräknat|ingredienslista har|Pajvikter|Axenhorn|välj |uppskattade|Körde /i;
  function quantities(text,kind){
    const out = [];
    for (const m of text.matchAll(reFor[kind])) {
      const s = m.index, before = text.slice(0,s), rest = text.slice(s+m[0].length);
      const sentence = (before.match(/(?:^|[.!?]\s)((?:(?![.!?]\s).)*)$/s)||["",""])[1] + m[0] + rest.split(/[.!?](?:\s|$)/)[0];
      if (FIXED.test(before) || (/minst $/.test(before) && /^\s?l/i.test(rest)) || PER.test(rest) || ABOUT.test(sentence)) continue;
      out.push({s,e:s+m[0].length,count:!m.groups.m});
    }
    return out;
  }
  // Counts are rounded to something you can count: 75 st becomes 38, not 37,5, and 3 st becomes 1,5.
  const round = v => v>=5 ? Math.round(v) : v>=1 ? Math.round(v*2)/2 : Math.max(.25,Math.round(v*4)/4);
  const WORDED_ALL = /^(?:en påse|ett paket|en dl|en limehalva|ett|en halv|en bunt|en bunke|halvt|en äggula|ett helt ägg|de två morötterna|två)$/i;
  // "en påse" becomes "0,5 påse" or "2 påsar".
  function scaleWord(text,f){
    if (text.startsWith("de två")) return round(2*f)>1 ? text.replace("två",fmt(round(2*f))) : "moroten";
    const [,w,noun] = text.match(/^(en halv|halvt|en|ett|två)(.*)$/i), v = ({"en halv":.5,halvt:.5,"två":2})[w.toLowerCase()]||1, n = round(v*f);
    return fmt(n)+(n>1 ? noun.replace("påse","påsar").replace("limehalva","limehalvor").replace("stor tesked","stora teskedar").replace("bunt","buntar").replace("bunke","bunkar").replace("äggula","äggulor").replace("helt ägg","hela ägg") : noun.replace("nävar","näve"));
  }
  function scaleQty(text,f,count){
    if (f===1) return text;
    if (!count) return scaleAmount(text,f);
    if (WORDED_ALL.test(text)) return scaleWord(text,f);
    const word = WORDS.indexOf(text.split(" ")[0].toLowerCase());
    let last = 0, first = null, out;
    if (word>0) {
      last = Math.max(1,Math.round(word*f));
      const w = WORDS[last]||String(last);
      out = text.replace(/^\S+/,/^\p{Lu}/u.test(text) ? w[0].toUpperCase()+w.slice(1) : w);
    } else {
      out = text.replace(new RegExp(N,"g"),m => { last = round(parseFloat(m.replace(",","."))*f); first ??= last; return fmt(last); });
      if (first===last) out = out.replace(/^(\S+?)\s?[–-]\s?\1(?=\s|$)/,"$1");
    }
    return last<=1 ? out.replace(/(portion|person)er$/,"$1").replace(/(skål|tallrik)ar$/,"$1").replace(/baguetter$/,"baguette").replace(/delar$/,"del") : out.replace(/(portion|person)$/,"$1er");
  }
  function scaleText(text,f,kind){
    let out = "", at = 0;
    if (f!==1) quantities(text,kind).forEach(q => { out += text.slice(at,q.s)+scaleQty(text.slice(q.s,q.e),f,q.count); at = q.e; });
    return out+text.slice(at);
  }
  // Wraps the amounts in an element in spans that applyScale fills in.
  function markQuantities(el,kind){
    const walker = document.createTreeWalker(el,NodeFilter.SHOW_TEXT), nodes = [];
    let at = 0;
    while (walker.nextNode()){ const n = walker.currentNode; nodes.push({n,s:at,e:at+=n.nodeValue.length}); }
    quantities(el.textContent,kind).reverse().forEach(q => {
      const t = nodes.find(x=>x.s<=q.s && q.e<=x.e);
      if (!t || t.n.parentNode.closest(".recipe-link")) return;
      const num = t.n.splitText(q.s-t.s), span = document.createElement("span");
      num.splitText(q.e-q.s);
      span.className = "qty"; span.dataset.o = num.nodeValue;
      if (q.count) span.dataset.count = "";
      num.replaceWith(span); span.appendChild(num);
    });
  }
  const markNames = root => root.querySelectorAll(".ing > span:not(.amt)").forEach(el=>markQuantities(el,"name"));
  function markText(page){
    page.querySelectorAll(".intro").forEach(el=>markQuantities(el,"intro"));
    page.querySelectorAll(".group > .label").forEach(el=>markQuantities(el,"name"));
    page.querySelectorAll(".step > .text").forEach(el=>markQuantities(el,"step"));
    page.querySelectorAll(".tlr-step").forEach(el=>markQuantities(el,"plan"));
    // "Bara 2 kouign amann" and the like describe a batch of their own.
    let own = false;
    page.querySelectorAll(".note-heading, .note-line").forEach(el => {
      if (el.matches(".note-heading")) own = /^Bara /.test(el.textContent);
      else if (!own) markQuantities(el,"note");
    });
  }
  function applyScale(root){
    if (!recipe) return;
    const f = getFactor(recipe.id);
    root.querySelectorAll(".qty").forEach(q => { const v = scaleQty(q.dataset.o,f,"count" in q.dataset); if (q.textContent!==v) q.textContent = v; }); // unchanged, "ett helt ägg" keeps the mark on its ingredient
    root.querySelectorAll(".ing .amt").forEach(a => {
      if (a.dataset.o===undefined) a.dataset.o = a.textContent;
      a.textContent = scaleAmount(a.dataset.o,f);
      const t = a.nextElementSibling && a.nextElementSibling.firstChild, n = a.textContent.match(/\d+(?:,\d+)?$/); // "4 | äggulor": the noun stands first in the name
      if (n && t && t.nodeType===3){ t.o ??= t.nodeValue; t.nodeValue = f===1 ? t.o : follow(t.o,n[0]); }
    });
  }
  function factorHtml(id){
    const f = getFactor(id), preset = [.5,1,2].includes(f);
    return `<div class="factor" id="factor">
      <span class="label">Portioner</span>
      <div class="factor-row">
        ${[.5,1,2].map(v=>`<button class="chip ${f===v?"on":""}" data-factor="${v}">${String(v).replace(".",",")}x</button>`).join("")}
        <label class="chip chip-input ${preset?"":"on"}"><svg class="pen" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19l-4 1Z"/></svg><input id="factor-input" inputmode="decimal" placeholder=" " aria-label="Egen faktor" value="${preset?"":String(f).replace(".",",")}"><span class="times">x</span></label>
      </div>
      <p class="factor-note" ${f===1?"hidden":""}>Alla mängder är omräknade, även i stegen. Tider, temperaturer och formens mått är desamma.</p>
    </div>`;
  }
  function setFactor(f){
    store2.set("factor:"+recipe.id,f);
    const row = document.getElementById("factor");
    row.querySelectorAll("[data-factor]").forEach(b=>b.classList.toggle("on",+b.dataset.factor===f));
    row.querySelector(".chip-input").classList.toggle("on",![.5,1,2].includes(f));
    row.querySelector(".factor-note").hidden = f===1;
    applyScale(document.getElementById("page"));
    if (!sheet.hidden) applyScale(sheet);
  }

  /* Tappable words */
  // Words that name no ingredient, in ingredient names and in steps: "och" is not gochugaru and "att" is not vatten.
  const SKIP = new Set(words("och med av eller till utan samt ev gärna färsk färska finriven riven rivet skivad skivade hackad hackade finhackad smulad torkad torkade neutral stor stora liten litet små vit vita röd röda grön gröna svart nymalen osaltat"
    + " att som för från får låt stå ska kan när ner all allt alt tar går ger per var del ett vik klä jäs hög låg kör häll strö mör över helt under lite hela bra fint ljus ljust panna kakan spisen rostad"));
  function ingredientKeys(r){
    const list = [];
    r.groups.forEach(g => g.items.forEach(it => {
      const clean = it[1].replace(/&amp;/g,"&").split(/[,(]/)[0];
      const keys = words(clean).filter(w=>w.length>=3 && !SKIP.has(w));
      if (keys.length) list.push({keys,amt:it[0],name:it[1],group:g.name});
    }));
    return list;
  }
  const stem = w => w.replace(/vattnet$/,"vatten").replace(/sockret$/,"socker").replace(/(orna|arna|erna|en|et|na|n)$/,"");
  const milk = w => w.includes("mjolk"), flour = w => w.includes("mjol") && !milk(w);
  function wordMatches(w,s,key){ // s is the word without its ending
    if (w===key) return true;
    if (key.startsWith("stekflask") && !w.includes("flask")) return false; // "Stek äggen" is not stekfläsk
    if (w.length<3 || (flour(w) && milk(key)) || (milk(w) && flour(key))) return false;
    if (w.startsWith(key) && key.length>=4 && w.length-key.length<=4) return true;
    if (s.length>=4 && (key.startsWith(s) && key.length-s.length<=3)) return true;
    if (s.length>=3 && key.endsWith(s) && key.length>s.length) return true;
    if (s.length>=3 && key.includes(s) && key.length-s.length<=6 && (w.length>3 || key.startsWith(s))) return true;
    return false;
  }
  // Each step gets the ingredients its text mentions. Tapping the step folds them out under the
  // text and marks the words in the text that point to them, so the list reads as part of the step.
  function addStepIngredients(r){
    const list = ingredientKeys(r);
    document.getElementById("page").querySelectorAll(".step").forEach(step => { // not the page a swipe has lifted aside
      const textEl = step.querySelector(".text"), found = new Set();
      const walker = document.createTreeWalker(textEl,NodeFilter.SHOW_TEXT), nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(node => {
        const html = esc(node.nodeValue).replace(/[\p{L}]+/gu, m => {
          if (m.length<3) return m;
          const w = norm(m), s = stem(w);
          if (SKIP.has(w)) return m;
          const hits = list.map((x,i)=>x.keys.some(k=>wordMatches(w,s,k))?i:-1).filter(i=>i>=0);
          hits.forEach(i=>found.add(i));
          return hits.length ? `<span class="hit">${m}</span>` : m;
        });
        if (html!==esc(node.nodeValue)){ const span = document.createElement("span"); span.innerHTML = html; node.replaceWith(span); }
      });
      const hits = list.filter((x,i)=>found.has(i));
      const box = document.createElement("div");
      box.className = hits.length ? "step-ings" : "step-ings empty";
      box.hidden = true;
      box.innerHTML = hits.length
        ? hits.map(x=>`<div ${ingClass(x.amt,x.name)}>${x.amt?`<span class="amt">${x.amt}</span>`:""}<span>${x.name}${x.group?` <span class="step-ings-group">${x.group}</span>`:""}</span></div>`).join("")
        : `<span class="step-ings-none" aria-label="Inga ingredienser">–</span>`;
      step.appendChild(box);
    });
  }

  /* Latest. Rows look like the recipe rows in the lists: Notion emoji, title and total time. */
  const startRow = r => { const meta = metaFor(r); return `<li><button class="recipe-row" data-open="${r.id}"><span class="row-name">${emoji(r.icon)}<span class="link-text"><span>${r.title}</span>${meta?`<span class="row-meta">${meta}</span>`:""}</span></span><span class="mark">›</span></button></li>`; };
  function remember(id){
    store2.set("recent",[id,...store2.get("recent",[]).filter(x=>x!==id)].slice(0,4));
  }
  function latestHtml(){
    const items = store2.get("recent",[]).map(id=>RECIPES.find(r=>r.id===id)).filter(Boolean);
    if (!items.length) return "";
    return `<div class="latest"><p class="label">Senast</p><ul class="recipes">${items.map(r=>`${startRow(r)}`).join("")}</ul></div>`;
  }

  /* New: the four most recently created recipes. Notion page ids grow with creation time, so the highest ids are the newest. */
  function newHtml(){
    const items = [...RECIPES].sort((a,b)=>b.id.localeCompare(a.id)).slice(0,4);
    return `<div class="latest"><p class="label">Nytt</p><ul class="recipes">${items.map(r=>`${startRow(r)}`).join("")}</ul></div>`;
  }

  /* Shopping list */
  const savedShop = () => store2.get("shop",[]).filter(x=>x && x.name);
  let shop = savedShop();
  const saveShop = () => { store2.set("shop",shop); updateBadges(); };
  // Another window changed the list.
  addEventListener("storage",e => { if (e.key!=="shop") return; shop = savedShop(); updateBadges(); if (!shopPanel.hidden) renderShop(); });
  function addToShop(r){
    const f = getFactor(r.id);
    r.groups.forEach(g=>g.items.forEach(it=>{
      const amt = scaleAmount(it[0],f), name = scaleText(it[1],f,"name"), n = f!==1 && amt.match(/\d+(?:,\d+)?$/);
      shop.push({id:Date.now()+"-"+Math.random().toString(36).slice(2,7),amt,name:n ? follow(name,n[0]) : name,src:r.title,done:false});
    }));
    saveShop();
  }
  const plain = s => s.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">");
  // Same ingredient in the same unit is added together, in whatever form it stands ("1 gul lök", "2 gula lökar"); everything else keeps its own line.
  function exportText(){
    const merged = new Map(), lines = [];
    shop.filter(x=>!x.done).forEach(x => {
      const m = x.amt.match(/^(\d+(?:[.,]\d+)?)\s?([\p{L}]*)$/u);
      const bare = x.name.replace(/\s*\((?:ca )?\d[^()%]*\)/g,""), key = norm(follow(bare,"1")); // "vispgrädde (5 dl)" and "vispgrädde (2,5 dl)" are the same
      if (m && key){
        const k = key+"|"+follow(m[2],"1").toLowerCase(), v = parseFloat(m[1].replace(",",".")), unit = m[2] ? " "+m[2] : "", e = merged.get(k);
        if (e) { e.v += v; e.text = follow(`${unit} ${bare}`,fmt(e.v)); }
        else { const e = {v,text:`${unit} ${x.name}`}; merged.set(k,e); lines.push(e); }
      } else lines.push({raw:(x.amt?x.amt+" ":"")+x.name});
    });
    return lines.map(l=>"- "+plain(l.raw || fmt(l.v)+l.text)).join("\n");
  }
  const shopPanel = document.createElement("div");
  shopPanel.id = "shop-panel";
  shopPanel.className = "search-panel";
  shopPanel.hidden = true;
  shopPanel.innerHTML = `<div class="gutter"><div class="wrap unit-head"><h2>Inköpslista</h2><button class="search-close" data-shop-close>Stäng</button></div></div>
    <div class="scroll gutter"><div class="wrap" id="shop-body"></div></div>`;
  document.body.appendChild(shopPanel);
  ["touchstart","touchmove","touchend"].forEach(t => shopPanel.addEventListener(t, e => e.stopPropagation(), {passive:true}));
  let confirmClear = false, exportFallback = "";
  function renderShop(){
    const groups = [...new Set(shop.map(x=>x.src))];
    const open = shop.filter(x=>!x.done).length, typed = (document.getElementById("shop-new")||{}).value || "";
    document.getElementById("shop-body").innerHTML = `
      <form class="shop-add" id="shop-add"><input id="shop-new" class="search" placeholder="Lägg till en vara" aria-label="Lägg till en vara" autocomplete="off"><button class="chip" type="submit">Lägg till</button></form>
      ${shop.length ? `<div class="shop-actions">
          <button class="ing-btn" data-shop-copy>Kopiera som text</button>
          ${navigator.share?`<button class="chip" data-shop-share>Dela</button>`:""}
        </div>
        <p class="factor-note">${open} kvar. Avbockade varor kommer inte med i texten.</p>` : `<p class="no-hits">Listan är tom. Öppna ett recept och tryck på "Lägg i inköpslista".</p>`}
      ${exportFallback?`<textarea id="shop-text" class="shop-text" readonly>${esc(exportFallback)}</textarea>`:""}
      ${groups.map(g=>`<p class="label unit-section">${g}</p>${shop.filter(x=>x.src===g).map(x=>`<div class="shop-item ${x.done?"done":""}">
          <button class="shop-check" data-shop-toggle="${x.id}" aria-pressed="${x.done}"><span class="box"></span><span>${x.amt?`<b>${x.amt}</b> `:""}${x.name}</span></button>
          <button class="shop-remove" data-shop-remove="${x.id}" aria-label="Ta bort">×</button>
        </div>`).join("")}`).join("")}
      ${shop.length?`<button class="link shop-clear" data-shop-clear>${confirmClear?"Tryck igen för att tömma listan":"Töm listan"}</button>`:""}`;
    document.getElementById("shop-new").value = typed;
    if (exportFallback){ const t = document.getElementById("shop-text"); t.focus(); t.select(); }
  }
  function updateBadges(){
    const n = shop.filter(x=>!x.done).length;
    document.querySelectorAll("[data-nav-shop] .badge").forEach(b => { b.textContent = n; b.hidden = !n; });
  }

  /* Decorating each rendered page */
  const CART = `<button class="icon-btn" data-nav-shop aria-label="Inköpslista"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/></svg><span class="badge" hidden></span></button>`;
  function addNavButton(){
    const right = document.querySelector("#app .nav-right");
    if (right && !right.querySelector("[data-nav-shop]")) right.insertAdjacentHTML("afterbegin",CART);
    updateBadges();
  }
  function decorateRecipe(){
    if (!recipe) return;
    const page = document.getElementById("page");
    const groups = page.querySelectorAll(":scope .wrap > .group");
    if (groups.length && page.querySelector(".ing")){
      const label = [...page.querySelectorAll(".block-label")].find(l=>l.textContent==="Ingredienser");
      label.insertAdjacentHTML("beforebegin",factorHtml(recipe.id));
      groups[groups.length-1].insertAdjacentHTML("afterend",`<button class="chip shop-btn" data-shop-add>Lägg i inköpslista</button>`);
    }
    if (window.PLANS) PLANS.recipeButton();
    markText(page);
    addStepIngredients(recipe);
    markNames(page);
    applyScale(page);
    remember(recipe.id);
  }

  const wrap = (name,after) => {
    const orig = window[name];
    window[name] = function(){ const out = orig.apply(this,arguments); after(); return out; };
  };
  const afterRecipe = () => { decorateRecipe(); addNavButton(); };
  const afterStart = () => {
    const tiles = document.querySelector(".home-tiles");
    if (tiles) tiles.insertAdjacentHTML("beforeend",latestHtml()+newHtml());
    addNavButton();
  };
  wrap("showRecipe",afterRecipe);
  wrap("showNode",addNavButton);
  wrap("showStart",afterStart);
  wrap("openSheet",() => {
    sheet.querySelectorAll(".group > .label").forEach(el=>markQuantities(el,"name"));
    markNames(sheet); applyScale(sheet);
  });

  document.addEventListener("click", async e => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.factor){ const input = document.getElementById("factor-input"); input.value = ""; setFactor(+d.factor); }
    else if ("shopAdd" in d){
      if (e.timeStamp-(d.shopAdd||-1e4)<700) return; // a double tap adds once
      d.shopAdd = e.timeStamp;
      addToShop(recipe); b.textContent = "Tillagt i inköpslistan";
    }
    else if ("navShop" in d){ confirmClear = false; exportFallback = ""; renderShop(); document.getElementById("shop-new").value = ""; shopPanel.hidden = false; }
    else if ("shopClose" in d) shopPanel.hidden = true;
    else if (d.shopToggle){ const x = shop.find(i=>i.id===d.shopToggle); x.done = !x.done; exportFallback = ""; saveShop(); renderShop(); }
    else if (d.shopRemove){ shop = shop.filter(i=>i.id!==d.shopRemove); exportFallback = ""; saveShop(); renderShop(); }
    else if ("shopClear" in d){
      if (confirmClear){ shop = []; confirmClear = false; exportFallback = ""; saveShop(); } else confirmClear = true;
      renderShop();
    }
    else if ("shopCopy" in d){
      const text = exportText();
      try { await navigator.clipboard.writeText(text); b.textContent = "Kopierat"; setTimeout(()=>{ if (b.isConnected) b.textContent = "Kopiera som text"; },1500); }
      catch(err){ exportFallback = text; renderShop(); }
    }
    else if ("shopShare" in d){
      try { await navigator.share({title:"Inköpslista",text:exportText()}); } catch(err){}
    }
  });
  document.addEventListener("input", e => {
    if (e.target.id!=="factor-input") return;
    const v = parseFloat(e.target.value.replace(",","."));
    if (v>0 && v<=1000) setFactor(v);
    else if (!e.target.value) setFactor(1);
  });
  // A number that was not accepted gives way to the factor in use when the field is left.
  document.addEventListener("focusout", e => {
    if (e.target.id!=="factor-input" || !recipe) return;
    const f = getFactor(recipe.id);
    e.target.value = [.5,1,2].includes(f) ? "" : String(f).replace(".",",");
  });
  document.addEventListener("submit", e => {
    if (e.target.id!=="shop-add") return;
    e.preventDefault();
    const input = document.getElementById("shop-new"), v = input.value.trim();
    if (!v) return;
    shop.push({id:Date.now()+"-"+Math.random().toString(36).slice(2,7),amt:"",name:esc(v),src:"Egna varor",done:false});
    input.value = "";
    saveShop(); renderShop();
    document.getElementById("shop-new").focus();
  });
  document.addEventListener("keydown", e => { if (e.key==="Escape") shopPanel.hidden = true; });

  const style = document.createElement("style");
  style.textContent = `
    .factor { margin-top: 28px; }
    .factor-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .chip { min-height: 44px; padding-inline: 16px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--line); border-radius: 22px; font-weight: 500; font-size: 1rem; background: none; color: var(--ink); font-family: inherit; }
    .chip.on { background: var(--ink); color: var(--bg); border-color: var(--ink); }
    .chip-input { padding-inline: 12px; gap: 2px; }
    .chip-input { cursor: pointer; }
    .chip-input input { width: 2.4em; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-size: 16px; outline: none; text-align: right; }
    .chip-input .pen { display: none; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linejoin: round; }
    .chip-input:has(input:placeholder-shown):not(:focus-within) .pen { display: block; }
    .chip-input:has(input:placeholder-shown):not(:focus-within) input { width: 0; }
    .chip-input:has(input:placeholder-shown):not(:focus-within) .times { display: none; }
    .factor-note { color: var(--muted); font-size: .88rem; margin-top: 8px; }
    .shop-btn { margin-top: 16px; }
    .step.open { background: color-mix(in srgb, var(--accent) 7%, var(--bg)); margin-inline: -12px; padding-inline: 12px; border-radius: 14px; border-top-color: transparent; }
    .step.open + .step { border-top-color: transparent; }
    .step.open .hit { color: var(--accent); text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; }
    .step-ings { grid-column: 2; margin-top: 14px; padding-left: 14px; border-left: 2px solid var(--accent); }
    .step-ings .ing { grid-template-columns: 5.2em minmax(0, 1fr); padding-block: 5px; border: 0; font-size: 1.05rem; }
    .step-ings .amt { color: var(--accent); }
    .step-ings.empty { border-left: 0; padding-left: 0; margin-top: 6px; }
    .step-ings-none { color: var(--muted); font-size: 1.3rem; }
    .step-ings-group { color: var(--muted); font-size: .85em; }
    .latest { flex: none; padding-top: 12px; }
    .latest .label { padding-bottom: 10px; }
    @media (orientation: landscape) { .latest { flex: 1 1 100%; } }
    [data-nav-shop] { position: relative; }
    .badge { position: absolute; top: 4px; right: 2px; min-width: 16px; height: 16px; padding-inline: 4px; border-radius: 8px; background: #E63B1F; color: #fff; font-size: 11px; line-height: 16px; font-weight: 600; text-align: center; }
    .shop-add { display: flex; gap: 8px; align-items: center; margin-top: 4px; }
    .shop-add .search { flex: 1; min-width: 0; margin: 0; }
    .shop-actions { display: flex; gap: 8px; margin-top: 14px; }
    .shop-actions .ing-btn { flex: 1; min-height: 52px; }
    .shop-text { width: 100%; min-height: 160px; margin-top: 12px; padding: 12px; border: 1px solid var(--line); border-radius: 12px; font: inherit; font-size: 16px; background: var(--surface); color: var(--ink); }
    .shop-item { display: flex; align-items: center; gap: 8px; border-bottom: 1px solid var(--line); }
    .shop-check { flex: 1; min-width: 0; display: flex; gap: 12px; align-items: flex-start; padding-block: 11px; }
    .shop-check b { font-weight: 600; }
    .box { flex: none; width: 20px; height: 20px; margin-top: 3px; border: 1.5px solid var(--muted); border-radius: 6px; }
    .shop-item.done .box { background: var(--ink); border-color: var(--ink); }
    .shop-item.done .shop-check > span:last-child { opacity: .4; text-decoration: line-through; }
    .shop-remove { flex: none; width: 40px; height: 44px; text-align: center; font-size: 1.4rem; color: var(--muted); }
    .shop-clear { margin-block: 18px 32px; }
  `;
  document.head.appendChild(style);

  // The first page was drawn before this file loaded, so it gets its additions here.
  if (recipe) afterRecipe();
  else if (trail.length===1) afterStart();
  else addNavButton();
})();
