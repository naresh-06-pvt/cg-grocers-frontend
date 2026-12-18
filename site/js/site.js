/* Chennai Grocers storefront - vanilla JS. Everything here becomes Zoho widgets / Liquid later. */
(function () {
  const D = window.CG_DATA || { products: [], brands: [], categories: {} };
  const P = D.products;
  const money = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
  const slug = (s) => String(s).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const q = (sel, root = document) => root.querySelector(sel);
  const qa = (sel, root = document) => [...root.querySelectorAll(sel)];
  const base = document.body.dataset.base || "";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* parent category -> brand colour + tile image + nav grouping */
  const PARENTS = {
    "Fresh Produce": { color: "green", tile: "01-fresh-fruits-and-veggies" },
    "Dairy & Cheese": { color: "mustard", tile: "05-artisanal-cheese" },
    "Meat & Seafood": { color: "red", tile: "02-meat-and-seafood" },
    "Snacks & Beverages": { color: "marsala", tile: "07-chips-and-snacks" },
    "The Pantry": { color: "green", tile: "18-sauces-and-dips" },
    "Breakfast Cereals & Spreads": { color: "mustard", tile: "22-breakfast-and-spreads" },
    "Baking Ingredients & Mixes": { color: "mustard", tile: "15-baking-essentials" },
    "Health & Wellness": { color: "green", tile: "26-health-and-wellness" },
    "Household & Baby": { color: "marsala", tile: "28-personal-care" },
    "Water & Sparkling": { color: "marsala", tile: "12-cold-drinks-and-juices" },
  };
  const COLOR = { green: "var(--c-green)", mustard: "var(--c-mustard)", marsala: "var(--c-marsala)", red: "var(--c-red)" };

  /* ---------- cart + wishlist (localStorage stand-ins for the Zoho cart widget) ---------- */
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("cg_" + k)) ?? d; } catch { return d; } },
    set(k, v) { localStorage.setItem("cg_" + k, JSON.stringify(v)); },
  };
  let cart = store.get("cart", {});
  let wish = store.get("wish", []);
  const bySku = (sku) => P.find((p) => p.sku === sku);

  function toast(msg) {
    let t = q(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 1800);
  }
  function cartCount() { return Object.values(cart).reduce((a, b) => a + b, 0); }
  function syncBadges() {
    const n = cartCount();
    qa("[data-cart-count]").forEach((el) => { el.textContent = n; el.hidden = n === 0; });
    qa("[data-wish-count]").forEach((el) => { el.textContent = wish.length; el.hidden = wish.length === 0; });
    qa(".card, .pdp").forEach((card) => {
      const sku = card.dataset.sku; if (!sku) return;
      const add = q(".add, .cta-add", card); if (!add) return;
      renderAdd(add, sku);
    });
  }
  function setQty(sku, n) {
    if (n <= 0) delete cart[sku]; else cart[sku] = n;
    store.set("cart", cart); syncBadges(); renderDrawer();
  }
  function renderAdd(el, sku) {
    const n = cart[sku] || 0;
    const big = el.classList.contains("cta-add");
    if (!n) {
      el.innerHTML = `<button class="btn ${big ? "btn-primary" : "btn-outline btn-sm"}" data-add="${sku}">${big ? "Add to cart" : "Add"}</button>`;
    } else {
      el.innerHTML = `<span class="qty"><button data-dec="${sku}" aria-label="Decrease">−</button><output>${n}</output><button data-inc="${sku}" aria-label="Increase">+</button></span>`;
    }
  }
  function toggleWish(sku, btn) {
    const i = wish.indexOf(sku);
    if (i >= 0) wish.splice(i, 1); else wish.push(sku);
    store.set("wish", wish);
    qa(`[data-wish="${sku}"]`).forEach((b) => b.classList.toggle("on", wish.includes(sku)));
    toast(wish.includes(sku) ? "Saved to your wishlist" : "Removed from wishlist");
    syncBadges();
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-add],[data-inc],[data-dec],[data-wish],[data-open-cart],[data-close-cart]");
    if (!t) return;
    if (t.dataset.add) { setQty(t.dataset.add, 1); toast("Added to cart"); }
    else if (t.dataset.inc) setQty(t.dataset.inc, (cart[t.dataset.inc] || 0) + 1);
    else if (t.dataset.dec) setQty(t.dataset.dec, (cart[t.dataset.dec] || 0) - 1);
    else if (t.dataset.wish) toggleWish(t.dataset.wish, t);
    else if (t.hasAttribute("data-open-cart")) { e.preventDefault(); openDrawer(); }
    else if (t.hasAttribute("data-close-cart")) closeDrawer();
  });

  /* ---------- cart drawer ---------- */
  function drawer() {
    let d = q(".drawer");
    if (d) return d;
    d = document.createElement("div"); d.className = "drawer"; d.setAttribute("aria-hidden", "true");
    d.innerHTML = `<div class="scrim" data-close-cart></div><aside class="panel" role="dialog" aria-label="Your cart"><header><h3>Your cart</h3><button class="icon-btn" data-close-cart aria-label="Close cart">${ICON.close}</button></header><div class="items"></div><footer><div class="total"><span>Subtotal</span><span data-subtotal>₹0</span></div><small style="color:var(--c-ink-3);font-size:var(--fs-xs)">Delivery and GST calculated at checkout. Free delivery across Chennai on orders above ₹999.</small><a class="btn btn-primary btn-lg" href="#">Checkout</a></footer></aside>`;
    document.body.appendChild(d); return d;
  }
  function renderDrawer() {
    const d = q(".drawer"); if (!d) return;
    const items = q(".items", d); const skus = Object.keys(cart);
    if (!skus.length) { items.innerHTML = `<div class="empty">Your cart is empty.<br><a class="link" href="${base}collection.html">Start shopping</a></div>`; }
    else items.innerHTML = skus.map((s) => { const p = bySku(s); if (!p) return ""; return `<div class="cart-line"><img src="${base}${p.img}" alt=""><div><b>${esc(p.name)}</b><small>${esc(p.brand)} · ${money(p.price)}</small></div><span class="qty"><button data-dec="${s}" aria-label="Decrease">−</button><output>${cart[s]}</output><button data-inc="${s}" aria-label="Increase">+</button></span></div>`; }).join("");
    q("[data-subtotal]", d).textContent = money(skus.reduce((a, s) => a + (bySku(s)?.price || 0) * cart[s], 0));
  }
  function openDrawer() { const d = drawer(); renderDrawer(); d.classList.add("open"); d.setAttribute("aria-hidden", "false"); }
  function closeDrawer() { const d = q(".drawer"); if (d) { d.classList.remove("open"); d.setAttribute("aria-hidden", "true"); } }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });

  /* ---------- icons ---------- */
  const ICON = {
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  };

  /* ---------- product card ---------- */
  function badges(p) {
    const out = [];
    if (p.mrp > p.price) out.push(`<span class="tag-pill off">${Math.round((1 - p.price / p.mrp) * 100)}% off</span>`);
    if (/^veg$/i.test(p.veg)) out.push(`<span class="tag-pill veg">Veg</span>`);
    if (p.origin && !/india|not listed/i.test(p.origin)) out.push(`<span class="tag-pill imp">${esc(p.origin)}</span>`);
    return out.join("");
  }
  function size(p) {
    const m = p.name.match(/(\d+(?:\.\d+)?)\s?(kg|gm|g|ml|ltr|l|pcs|pc|pack)\b/i);
    if (m) return `${m[1]} ${m[2].toLowerCase().replace(/^gm$/, "g").replace(/^ltr$/, "L").replace(/^l$/, "L")}`;
    const w = parseFloat(p.weight); return w ? `${w % 1 ? w : Math.round(w)} ${p.wunit || ""}`.trim() : "";
  }
  function card(p) {
    return `<article class="card" data-sku="${p.sku}">
      <div class="media"><a href="${base}product.html?sku=${p.sku}"><img src="${base}${p.img}" alt="${esc(p.name)}" loading="lazy"></a>
        <div class="tags">${badges(p)}</div>
        <button class="wish ${wish.includes(p.sku) ? "on" : ""}" data-wish="${p.sku}" aria-label="Save ${esc(p.name)}">${ICON.heart}</button></div>
      <div class="body"><span class="brand">${esc(p.brand || "Chennai Grocers")}</span>
        <h3><a href="${base}product.html?sku=${p.sku}">${esc(p.name)}</a></h3>
        <span class="size">${esc(size(p))}</span>
        <div class="price"><b>${money(p.price)}</b>${p.mrp > p.price ? `<s>${money(p.mrp)}</s><em>Save ${money(p.mrp - p.price)}</em>` : ""}</div>
        <div class="add"></div></div></article>`;
  }
  function renderCards(el, list) { el.innerHTML = list.map(card).join(""); syncBadges(); }

  /* ---------- mega menu (built from data so Liquid can do the same) ---------- */
  function buildMega() {
    const host = q("[data-mega]"); if (!host) return;
    const parents = Object.keys(D.categories);
    host.innerHTML = parents.map((par) => {
      const c = PARENTS[par]?.color || "green";
      return `<div><h4><i style="background:${COLOR[c]}"></i>${esc(par)}</h4><ul>${D.categories[par].map((s) => `<li><a href="${base}collection.html?cat=${encodeURIComponent(s)}">${esc(s)}</a></li>`).join("")}<li><a href="${base}collection.html?parent=${encodeURIComponent(par)}"><strong>Shop all ${esc(par.toLowerCase())}</strong></a></li></ul></div>`;
    }).join("") + `<a class="promo-sm" href="${base}collection.html"><img src="${base}img/store/cheese.jpg" alt=""><div>The cheese counter at Poes Garden</div></a>`;
  }
  qa("[data-sub-mega]").forEach((el) => {
    const par = el.dataset.subMega; const subs = D.categories[par] || [];
    el.innerHTML = `<div><h4><i style="background:${COLOR[PARENTS[par]?.color || "green"]}"></i>${esc(par)}</h4><ul>${subs.map((s) => `<li><a href="${base}collection.html?cat=${encodeURIComponent(s)}">${esc(s)}</a></li>`).join("")}</ul></div><div><h4>Popular brands</h4><ul>${[...new Set(P.filter((p) => p.parent === par && p.brand).map((p) => p.brand))].slice(0, 8).map((b) => `<li><a href="${base}collection.html?brand=${encodeURIComponent(b)}">${esc(b)}</a></li>`).join("")}</ul></div>`;
  });

  /* ---------- home ---------- */
  function home() {
    buildMega();
    const row = q("[data-trending]");
    if (row) renderCards(row, [...P].sort((a, b) => (b.mrp - b.price) - (a.mrp - a.price) || b.price - a.price).slice(0, 14));
    qa("[data-collection]").forEach((el) => {
      const par = el.dataset.collection; const list = P.filter((p) => p.parent === par);
      const chips = q(".chips", el.closest(".coll-band"));
      if (chips) chips.innerHTML = (D.categories[par] || []).map((s) => `<a class="chip" href="${base}collection.html?cat=${encodeURIComponent(s)}">${esc(s)}</a>`).join("");
      renderCards(el, list.slice(0, 10));
    });
    const br = q("[data-brands]");
    if (br) br.innerHTML = D.brands.slice(0, 18).map((b) => { const p = P.find((x) => x.brand === b); const n = P.filter((x) => x.brand === b).length; return `<a class="brand-tile" href="${base}collection.html?brand=${encodeURIComponent(b)}"><img src="${base}${p.img}" alt=""><b>${esc(b)}</b><small>${n} products</small></a>`; }).join("");
    hero();
    videoHero();
    intro();
  }
  function intro() {
    const el = q("[data-intro]"); if (!el) return;
    const body = document.body;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || sessionStorage.getItem("cg_intro")) { el.remove(); return; }
    sessionStorage.setItem("cg_intro", "1");
    window.scrollTo(0, 0);
    body.classList.add("intro-on");
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("show")));
    setTimeout(() => body.classList.add("reveal-hero"), 1900);
    setTimeout(() => { body.classList.remove("intro-on", "reveal-hero"); el.remove(); }, 3200);
  }
  function videoHero() {
    const frame = q(".vhero-frame"), vid = q(".vhero-video"), btn = q("[data-video-toggle]");
    if (!frame || !vid || !btn) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    vid.play().catch(() => frame.classList.add("paused"));
    btn.addEventListener("click", () => {
      if (vid.paused) { vid.play(); frame.classList.remove("paused"); btn.setAttribute("aria-label", "Pause video"); }
      else { vid.pause(); frame.classList.add("paused"); btn.setAttribute("aria-label", "Play video"); }
    });
  }
  function hero() {
    const track = q(".hero-track"); if (!track) return;
    const slides = qa(".slide", track); const dots = q(".hero-nav");
    if (dots) dots.innerHTML = slides.map((_, i) => `<button aria-label="Slide ${i + 1}" data-go="${i}" ${i === 0 ? 'aria-current="true"' : ""}></button>`).join("");
    let i = 0, timer;
    const go = (n) => { i = (n + slides.length) % slides.length; track.scrollTo({ left: track.clientWidth * i, behavior: "smooth" }); qa("button", dots).forEach((b, k) => b.toggleAttribute("aria-current", k === i) || b.setAttribute("aria-current", k === i)); };
    const auto = () => { clearInterval(timer); if (!matchMedia("(prefers-reduced-motion: reduce)").matches) timer = setInterval(() => go(i + 1), 6000); };
    q(".hero").addEventListener("click", (e) => { const b = e.target.closest("[data-go],.hero-arrow"); if (!b) return; if (b.dataset.go !== undefined) go(+b.dataset.go); else go(i + (b.classList.contains("next") ? 1 : -1)); auto(); });
    track.addEventListener("scroll", () => { const n = Math.round(track.scrollLeft / track.clientWidth); if (n !== i) { i = n; qa("button", dots).forEach((b, k) => k === i ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")); } }, { passive: true });
    auto();
  }

  /* ---------- collection ---------- */
  function collection() {
    buildMega();
    const u = new URLSearchParams(location.search);
    const st = { cat: u.get("cat") || "", parent: u.get("parent") || "", brand: u.get("brand") ? [u.get("brand")] : [], veg: "", sort: "featured", q: u.get("q") || "", min: 0, max: Infinity, page: 1, cats: [] };
    const PER = 24;
    const titleEl = q("[data-coll-title]"), subEl = q("[data-coll-sub]"), crumbEl = q("[data-crumb]");
    const scope = () => P.filter((p) => (!st.parent || p.parent === st.parent) && (!st.cat || p.category === st.cat) && (!st.q || (p.name + " " + p.brand + " " + p.category).toLowerCase().includes(st.q.toLowerCase())));
    function head() {
      const t = st.q ? `Results for “${st.q}”` : st.brand.length && !st.cat && !st.parent ? st.brand[0] : st.cat || st.parent || "Shop all";
      titleEl.textContent = t; document.title = t + " | Chennai Grocers";
      const par = st.parent || (st.cat ? bySubParent(st.cat) : "");
      crumbEl.innerHTML = `<span><a href="${base}index.html">Home</a></span><span><a href="${base}collection.html">Shop</a></span>${par ? `<span><a href="${base}collection.html?parent=${encodeURIComponent(par)}">${esc(par)}</a></span>` : ""}${st.cat ? `<span><b>${esc(st.cat)}</b></span>` : ""}`;
      const subs = par ? D.categories[par] : Object.keys(D.categories);
      q("[data-sub-row]").innerHTML = subs.map((s) => { const p = P.find((x) => (par ? x.category : x.parent) === s); if (!p) return ""; const href = par ? `?cat=${encodeURIComponent(s)}` : `?parent=${encodeURIComponent(s)}`; return `<a href="${base}collection.html${href}"><span class="ring"><img src="${base}${p.img}" alt=""></span><span>${esc(s)}</span></a>`; }).join("");
    }
    const bySubParent = (sub) => Object.keys(D.categories).find((k) => D.categories[k].includes(sub)) || "";
    function filters() {
      const list = scope();
      const cnt = (f) => list.reduce((m, p) => { const k = f(p); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
      const cats = cnt((p) => p.category), brands = cnt((p) => p.brand);
      const group = (title, obj, name, sel, limit = 8) => { const keys = Object.keys(obj).sort((a, b) => obj[b] - obj[a]); if (keys.length < 2) return ""; return `<div class="fgroup" data-group="${name}"><h4>${title}</h4>${keys.map((k, i) => `<label class="${i >= limit ? "hidden-extra" : ""}"><input type="checkbox" name="${name}" value="${esc(k)}" ${sel.includes(k) ? "checked" : ""}>${esc(k)}<span class="count">${obj[k]}</span></label>`).join("")}${keys.length > limit ? `<button class="more" data-more>+ ${keys.length - limit} more</button>` : ""}</div>`; };
      q("[data-filters]").innerHTML = (st.cat ? "" : group("Category", cats, "cats", st.cats)) + group("Brand", brands, "brand", st.brand, 8) +
        `<div class="fgroup"><h4>Diet</h4>${["", "Veg", "Non Veg"].map((v) => `<label><input type="radio" name="veg" value="${v}" ${st.veg === v ? "checked" : ""}>${v || "All"}</label>`).join("")}</div>
         <div class="fgroup"><h4>Price</h4>${[["", "Any"], ["0-250", "Under ₹250"], ["250-500", "₹250 – ₹500"], ["500-1000", "₹500 – ₹1,000"], ["1000-", "Over ₹1,000"]].map(([v, l]) => `<label><input type="radio" name="price" value="${v}" ${(st.min + "-" + (st.max === Infinity ? "" : st.max)) === v || (!v && !st.min && st.max === Infinity) ? "checked" : ""}>${l}</label>`).join("")}</div>`;
    }
    function apply() {
      let list = scope().filter((p) => (!st.cats.length || st.cats.includes(p.category)) && (!st.brand.length || st.brand.includes(p.brand)) && (!st.veg || (p.veg || "").toLowerCase() === st.veg.toLowerCase()) && p.price >= st.min && p.price <= st.max);
      const S = { "price-asc": (a, b) => a.price - b.price, "price-desc": (a, b) => b.price - a.price, "name": (a, b) => a.name.localeCompare(b.name), "discount": (a, b) => (b.mrp - b.price) / b.mrp - (a.mrp - a.price) / a.mrp };
      if (S[st.sort]) list = [...list].sort(S[st.sort]);
      q("[data-count]").textContent = `${list.length} product${list.length === 1 ? "" : "s"}`;
      const chips = [...st.cats.map((c) => ["cats", c]), ...st.brand.map((b) => ["brand", b]), ...(st.veg ? [["veg", st.veg]] : []), ...(st.min || st.max !== Infinity ? [["price", `₹${st.min}${st.max === Infinity ? "+" : " – ₹" + st.max}`]] : [])];
      q("[data-active]").innerHTML = chips.map(([k, v]) => `<button class="chip" data-clear="${k}" data-val="${esc(v)}">${esc(v)} ✕</button>`).join("") + (chips.length ? `<button class="chip" data-clear="all">Clear all</button>` : "");
      const grid = q("[data-grid]"); const show = list.slice(0, PER * st.page);
      if (!show.length) grid.innerHTML = `<div class="empty">No products match these filters.</div>`; else renderCards(grid, show);
      q("[data-pager]").innerHTML = list.length > show.length ? `<button class="btn btn-outline" data-more-page>Load ${Math.min(PER, list.length - show.length)} more</button>` : "";
    }
    q("[data-filters]").addEventListener("change", (e) => {
      const i = e.target; if (!i.name) return;
      if (i.name === "cats" || i.name === "brand") { const arr = st[i.name]; i.checked ? arr.push(i.value) : arr.splice(arr.indexOf(i.value), 1); }
      else if (i.name === "veg") st.veg = i.value;
      else if (i.name === "price") { const [a, b] = i.value.split("-"); st.min = +a || 0; st.max = b === undefined || b === "" ? (a ? Infinity : Infinity) : +b; if (!i.value) { st.min = 0; st.max = Infinity; } }
      st.page = 1; apply();
    });
    document.addEventListener("click", (e) => {
      const m = e.target.closest("[data-more]"); if (m) { m.closest(".fgroup").classList.add("expanded"); m.remove(); return; }
      const mp = e.target.closest("[data-more-page]"); if (mp) { st.page++; apply(); return; }
      const c = e.target.closest("[data-clear]"); if (!c) return;
      const k = c.dataset.clear;
      if (k === "all") { st.cats = []; st.brand = []; st.veg = ""; st.min = 0; st.max = Infinity; }
      else if (k === "veg") st.veg = ""; else if (k === "price") { st.min = 0; st.max = Infinity; } else st[k].splice(st[k].indexOf(c.dataset.val), 1);
      st.page = 1; filters(); apply();
    });
    q("[data-sort]").addEventListener("change", (e) => { st.sort = e.target.value; apply(); });
    q("[data-filter-toggle]")?.addEventListener("click", () => q(".filters").classList.toggle("open"));
    head(); filters(); apply();
  }

  /* ---------- product ---------- */
  function product() {
    buildMega();
    const sku = new URLSearchParams(location.search).get("sku") || P[0].sku;
    const p = bySku(sku) || P[0];
    document.title = `${p.name} | Chennai Grocers`;
    const root = q(".pdp"); root.dataset.sku = p.sku;
    q("[data-crumb]").innerHTML = `<span><a href="${base}index.html">Home</a></span><span><a href="${base}collection.html?parent=${encodeURIComponent(p.parent)}">${esc(p.parent)}</a></span><span><a href="${base}collection.html?cat=${encodeURIComponent(p.category)}">${esc(p.category)}</a></span><span><b>${esc(p.name)}</b></span>`;
    q("[data-main-img]").innerHTML = `<img src="${base}${p.img}" alt="${esc(p.name)}"><div class="tags">${badges(p)}</div>`;
    q("[data-thumbs]").innerHTML = [0, 1, 2].map((i) => `<button aria-current="${i === 0}" aria-label="Image ${i + 1}"><img src="${base}${p.img}" alt=""></button>`).join("");
    q("[data-brand]").innerHTML = p.brand ? `<a href="${base}collection.html?brand=${encodeURIComponent(p.brand)}">${esc(p.brand)}</a>` : "Chennai Grocers";
    q("[data-title]").textContent = p.name;
    const meta = [];
    if (/non/i.test(p.veg)) meta.push(`<span class="pill nonveg">Non-veg</span>`); else if (/veg/i.test(p.veg)) meta.push(`<span class="pill veg">Veg</span>`);
    if (/yes/i.test(p.vegan)) meta.push(`<span class="pill">Vegan</span>`);
    if (p.storage && !/not/i.test(p.storage)) meta.push(`<span class="pill">${esc(p.storage)}</span>`);
    if (p.origin && !/not listed/i.test(p.origin)) meta.push(`<span class="pill">From ${esc(p.origin)}</span>`);
    q("[data-meta]").innerHTML = meta.join("");
    q("[data-price]").innerHTML = `<b>${money(p.price)}</b>${p.mrp > p.price ? `<s>MRP ${money(p.mrp)}</s><em>${Math.round((1 - p.price / p.mrp) * 100)}% off</em>` : ""}<small>Inclusive of all taxes · ${esc(size(p))}</small>`;
    q("[data-wish-lg]").dataset.wish = p.sku; q("[data-wish-lg]").classList.toggle("on", wish.includes(p.sku));
    q("[data-desc]").innerHTML = p.desc ? esc(p.desc) : `${esc(p.name)}${p.brand ? " by " + esc(p.brand) : ""}, stocked at Chennai Grocers, Poes Garden. Product description to be filled from Zoho.`;
    q("[data-spec]").innerHTML = [["SKU", p.sku], ["Brand", p.brand], ["Category", p.category], ["Pack size", size(p)], ["Storage", p.storage], ["Country of origin", p.origin], ["Diet", p.veg]].filter(([, v]) => v && !/not (listed|specified)/i.test(v)).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
    const pairs = P.filter((x) => x.category === p.category && x.sku !== p.sku).slice(0, 10);
    const more = P.filter((x) => x.brand && x.brand === p.brand && x.sku !== p.sku).slice(0, 10);
    const same = P.filter((x) => x.parent === p.parent && x.category !== p.category).slice(0, 10);
    renderCards(q("[data-pairs]"), pairs.length ? pairs : same);
    const mb = q("[data-more-brand]");
    if (more.length) renderCards(mb, more); else { mb.closest("section").hidden = true; }
    renderCards(q("[data-also]"), same);
    syncBadges();
  }

  /* ---------- shared ---------- */
  function search() {
    qa("form.search").forEach((f) => f.addEventListener("submit", (e) => { e.preventDefault(); const v = q("input", f).value.trim(); location.href = `${base}collection.html?q=${encodeURIComponent(v)}`; }));
    const ph = ["Search “cheese”", "Search “truffle oil”", "Search “kombucha”", "Search “dark chocolate”", "Search “sourdough”"]; let k = 0;
    const inp = q("form.search input"); if (inp && !matchMedia("(prefers-reduced-motion: reduce)").matches) setInterval(() => { if (document.activeElement !== inp) inp.placeholder = ph[k = (k + 1) % ph.length]; }, 3200);
  }
  function reveal() {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    qa(".reveal").forEach((el) => io.observe(el));
    setTimeout(() => qa(".reveal:not(.in)").forEach((el) => { if (el.getBoundingClientRect().top < innerHeight) el.classList.add("in"); }), 1200);
  }

  document.documentElement.classList.remove("no-js");
  const page = document.body.dataset.page;
  if (page === "home") home(); else if (page === "collection") collection(); else if (page === "product") product();
  search(); reveal(); syncBadges();
  qa("[data-open-cart]").forEach(() => drawer());
})();

/* Store photo wall: location tabs + a shared lightbox for every [data-store-gallery] on the page. */
function initStoreGallery(root) {
  const tabs = Array.from(root.querySelectorAll('[data-loc-tab]'));
  const grid = root.querySelector('[data-gallery-grid]');
  tabs.forEach((b) => b.addEventListener('click', () => {
    tabs.forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
    if (grid) grid.dataset.loc = b.dataset.locTab;
  }));
  let box = document.querySelector('[data-lightbox]');
  if (!box) {
    box = document.createElement('div');
    box.className = 'lightbox'; box.hidden = true; box.setAttribute('data-lightbox', ''); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    box.innerHTML = '<button type="button" class="lightbox__close" aria-label="Close">&times;</button><figure><img alt=""><figcaption></figcaption></figure>';
    document.body.appendChild(box);
    const close = () => { box.hidden = true; document.body.style.overflow = ''; };
    box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.lightbox__close')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) close(); });
  }
  root.querySelectorAll('figure[data-full]').forEach((f) => {
    f.tabIndex = 0; f.setAttribute('role', 'button');
    const open = () => {
      const img = box.querySelector('img'); const cap = box.querySelector('figcaption'); const src = f.querySelector('img');
      img.src = f.dataset.full; img.alt = src ? src.alt : '';
      const fc = f.querySelector('figcaption'); const small = fc ? fc.querySelector('small') : null; const title = fc ? Array.from(fc.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim() : ''; cap.textContent = small && small.textContent.trim() ? (title ? title + ' · ' + small.textContent.trim() : small.textContent.trim()) : title;
      box.hidden = false; document.body.style.overflow = 'hidden'; box.querySelector('.lightbox__close').focus();
    };
    f.addEventListener('click', open);
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
}
document.querySelectorAll('[data-store-gallery]').forEach(initStoreGallery);
