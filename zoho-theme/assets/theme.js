/* Zoho hosts theme assets under fingerprinted names, so a static `import './network-adapter.js'` 404s on the
   live store and the whole module dies. The platform exposes the adapter as `window.zcAdapter` (common-assets
   network-adapter.js); our own assets/network-adapter.js, loaded first, sets the same global for the CLI preview. */
const zcAdapter = globalThis.zcAdapter
  || { fetch: (r, i) => fetch(r, i), getStorefrontCart: () => fetch('/storefront/api/v1/cart'), getPortalUser: () => fetch('/storefront/api/v1/portal/user'), postWishlistVariants: () => Promise.reject(new Error('no adapter')) };

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const strings = (() => {
  try {
    return JSON.parse($('#ThemeStrings')?.textContent || '{}');
  } catch (e) {
    return {};
  }
})();
const t = (key, fallback) => strings[key] || fallback;

/* ---------- Toast ---------- */
let toastTimer;
function toast(message, link) {
  const el = $('[data-toast]');
  if (!el) return;
  el.textContent = message;
  if (link) {
    const a = document.createElement('a');
    a.href = link.href;
    a.textContent = link.label;
    el.appendChild(a);
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('show'); }, 3200);
}

/* ---------- Cart count ---------- */
async function refreshCartCount(knownCount) {
  let count = knownCount;
  if (typeof count !== 'number') {
    try {
      const res = await zcAdapter.getStorefrontCart();
      const data = await res.json();
      count = data.item_count ?? data.cart?.item_count ?? 0;
    } catch (e) {
      return;
    }
  }
  $$('[data-cart-count]').forEach((el) => {
    el.textContent = count;
    el.hidden = !count;
  });
}

/* ---------- Signed-in state ---------- */
async function refreshAccountLink() {
  const links = $$('[data-account-link]');
  if (!links.length) return;
  try {
    const res = await zcAdapter.getPortalUser();
    if (!res.ok) return;
    const data = await res.json();
    if (data && data.current_user) {
      window.CG_SIGNED_IN = true;
      links.forEach((link) => {
        link.href = '/account/profile';
        const label = $('[data-account-label]', link);
        if (label) label.textContent = t('account', 'My account');
      });
    }
  } catch (e) {
    /* signed-out or preview: keep the sign-in link */
  }
}

/* ---------- Add to cart ---------- */
async function addToCart(variantId, quantity, productId) {
  const body = new FormData();
  body.append('variant_id', variantId);
  body.append('quantity', String(quantity || 1));
  const res = await zcAdapter.fetch('/addtocart', { method: 'POST', body });
  let json = {};
  try { json = await res.json(); } catch (e) { /* non-JSON */ }
  if (!res.ok || (json.code !== undefined && json.code !== 0)) {
    throw new Error(json.message || t('error', 'Could not add to cart. Please try again.'));
  }
  if (typeof window.pushAddToCartEventToAnalytics === 'function' && productId) {
    window.pushAddToCartEventToAnalytics(variantId, quantity || 1, productId);
  }
  const count = json.cart?.item_count;
  refreshCartCount(typeof count === 'number' ? count : undefined);
  return json;
}

document.addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-add-to-cart]');
  if (!btn) return;
  event.preventDefault();
  btn.classList.add('is-loading');
  try {
    await addToCart(btn.dataset.variantId, 1, btn.dataset.productId);
    toast(t('added', 'Added to cart'), { href: '/cart', label: t('view_cart', 'View cart') });
  } catch (err) {
    toast(err.message);
  } finally {
    btn.classList.remove('is-loading');
  }
});

/* ---------- Quantity steppers ---------- */
document.addEventListener('click', (event) => {
  const step = event.target.closest('[data-qty-step]');
  if (!step) return;
  const input = $('input', step.closest('[data-qty]'));
  if (!input) return;
  const min = Number(input.min || 1);
  const max = input.max ? Number(input.max) : Infinity;
  const next = Math.min(max, Math.max(min, Number(input.value || min) + Number(step.dataset.qtyStep)));
  input.value = next;
  input.dispatchEvent(new Event('change', { bubbles: true }));
});

/* ---------- Product form (product page + featured product) ---------- */
function initProductForm(form) {
  const root = form.closest('[data-product]') || form;
  let product = null;
  try { product = JSON.parse($('[data-product-json]', root)?.textContent || 'null'); } catch (e) { product = null; }
  const idInput = $('[name="variant_id"]', form);
  const addBtn = $('[data-add-btn]', form);
  const buyBtn = $('[data-buy-btn]', form);

  const selectedOptions = () => $$('[data-option-index]', root).map((fs) => {
    const checked = $('input:checked', fs);
    return checked ? checked.value : null;
  });

  function applyVariant(variant) {
    if (!variant) return;
    idInput.value = variant.id;
    const price = $('[data-price]', root);
    if (price) price.textContent = variant.price_formatted || price.textContent;
    const compare = $('[data-compare-price]', root);
    if (compare) {
      const sale = Number(variant.label_price) > Number(variant.price);
      compare.textContent = sale ? variant.label_price_formatted : '';
      compare.hidden = !sale;
    }
    const available = variant.available !== false;
    [addBtn, buyBtn].forEach((b) => { if (b) b.disabled = !available; });
    if (addBtn) addBtn.textContent = available ? t('add_to_cart', 'Add to cart') : t('sold_out', 'Sold out');
    const stockCount = typeof variant.available_stock === 'number' ? variant.available_stock : null;
    const lowStock = available && stockCount !== null && stockCount > 0 && stockCount <= 10;
    const stock = $('[data-stock]', root);
    if (stock) {
      stock.className = 'stock ' + (available ? 'stock--in' : 'stock--out');
      stock.dataset.stockCount = stockCount ?? '';
      stock.textContent = lowStock
        ? t('only_left', 'Only [count] left').replace('[count]', stockCount)
        : (available ? t('in_stock', 'In stock') : t('sold_out', 'Sold out'));
    }
    const qtyInput = $('[data-qty] input[name="quantity"]', root);
    if (qtyInput) {
      if (stockCount !== null && stockCount > 0) {
        qtyInput.max = String(stockCount);
        if (Number(qtyInput.value || 1) > stockCount) qtyInput.value = String(stockCount);
      } else {
        qtyInput.removeAttribute('max');
      }
    }
    const media = variant.cover_media?.url;
    if (media) {
      const main = $('[data-main-media]', root);
      if (main) main.src = media;
    }
  }

  root.addEventListener('change', (event) => {
    if (!event.target.closest('[data-option-index]') || !product) return;
    const chosen = selectedOptions();
    const match = (product.variants || []).find((v) => (v.options || []).every((opt, i) => {
      const value = typeof opt === 'object' && opt !== null ? (opt.value ?? opt.name) : opt;
      return chosen[i] == null || String(value) === String(chosen[i]);
    }));
    applyVariant(match);
  });

  async function submit(buyNow) {
    const qtyField = $('[name="quantity"]', form);
    const qty = Number(qtyField?.value || 1);
    const max = qtyField?.max ? Number(qtyField.max) : null;
    if (max !== null && qty > max) {
      toast(t('insufficient_stock', 'Only [count] left in stock').replace('[count]', max));
      return;
    }
    const btn = buyNow ? buyBtn : addBtn;
    btn?.classList.add('is-loading');
    try {
      await addToCart(idInput.value, qty, product?.id || form.dataset.productId);
      if (buyNow) {
        window.location.href = '/checkout';
        return;
      }
      toast(t('added', 'Added to cart'), { href: '/cart', label: t('view_cart', 'View cart') });
    } catch (err) {
      toast(err.message);
    } finally {
      btn?.classList.remove('is-loading');
    }
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); submit(false); });
  buyBtn?.addEventListener('click', (event) => { event.preventDefault(); submit(true); });
}

/* ---------- Product gallery ---------- */
function initGallery(gallery) {
  const main = $('[data-main-media]', gallery);
  const counter = $('[data-media-counter]', gallery);
  const thumbs = $$('[data-thumb]', gallery);
  thumbs.forEach((thumb, i) => {
    thumb.addEventListener('click', () => {
      main.src = thumb.dataset.src;
      main.alt = thumb.dataset.alt || main.alt;
      thumbs.forEach((x) => x.setAttribute('aria-current', 'false'));
      thumb.setAttribute('aria-current', 'true');
      if (counter) counter.textContent = `${i + 1} / ${thumbs.length}`;
    });
  });
}

/* ---------- Header: mega menu, drawer, search placeholder ---------- */
function initHeader() {
  const megaItems = $$('[data-mega-item]');
  const hoverable = () => window.matchMedia('(hover: hover)').matches;
  const closeAll = (except) => megaItems.forEach((item) => {
    if (item === except) return;
    item.classList.remove('is-open');
    $('.menu-link', item)?.setAttribute('aria-expanded', 'false');
  });
  megaItems.forEach((item) => {
    const link = $('.menu-link', item);
    let timer;
    const open = () => { clearTimeout(timer); closeAll(item); item.classList.add('is-open'); link.setAttribute('aria-expanded', 'true'); };
    const close = () => { timer = setTimeout(() => { item.classList.remove('is-open'); link.setAttribute('aria-expanded', 'false'); }, 150); };
    /* keyboard and touch: first activation opens the menu, second follows the link */
    link.addEventListener('click', (e) => {
      if (hoverable() && item.classList.contains('is-open')) return;
      if (!item.classList.contains('is-open')) { e.preventDefault(); open(); }
    });
    item.addEventListener('mouseenter', () => { if (hoverable()) open(); });
    item.addEventListener('mouseleave', () => { if (hoverable()) close(); });
    item.addEventListener('focusout', (e) => { if (!item.contains(e.relatedTarget)) close(); });
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('[data-mega-item]')) closeAll(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeAll();
    $$('[data-drawer].is-open').forEach(closeDrawer);
  });

  /* mark the current page in the menu bar */
  const here = window.location.pathname.replace(/\/$/, '') || '/';
  $$('.menu-link[href]').forEach((a) => {
    const path = new URL(a.href, window.location.origin).pathname.replace(/\/$/, '') || '/';
    if (path === here && path !== '/') a.setAttribute('aria-current', 'page');
  });

  /* rotating search placeholder */
  const input = $('[data-search-input]');
  if (input && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const base = input.placeholder || '';
    const m = base.match(/^(.*?)[“"](.+)[”"]$/);
    if (m) {
      const words = [m[2], 'truffle oil', 'kombucha', 'dark chocolate', 'sourdough'];
      let k = 0;
      setInterval(() => {
        if (document.activeElement === input || input.value) return;
        k = (k + 1) % words.length;
        input.placeholder = `${m[1]}“${words[k]}”`;
      }, 3200);
    }
  }
}

function closeDrawer(drawer) {
  drawer.classList.remove('is-open');
  document.body.style.overflow = '';
  $$(`[data-drawer-open="${drawer.id}"]`).forEach((b) => b.setAttribute('aria-expanded', 'false'));
}

document.addEventListener('click', (event) => {
  const opener = event.target.closest('[data-drawer-open]');
  if (opener) {
    const drawer = document.getElementById(opener.dataset.drawerOpen);
    if (!drawer) return;
    drawer.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    opener.setAttribute('aria-expanded', 'true');
    $('button, a', $('.nav-drawer__panel', drawer))?.focus();
    return;
  }
  const closer = event.target.closest('[data-drawer-close]');
  if (closer) closeDrawer(closer.closest('[data-drawer]'));
  if (event.target.closest('[data-back-to-top]')) window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ---------- Collection filters & sort ---------- */
function initFilters(form) {
  const submit = () => {
    const params = new URLSearchParams();
    /* The store accepts ONE value per filter in the address: filter.v.brand=A works, but two values (repeated,
       comma, brackets) come back as "400 Bad Request". So set(), never append(). */
    new FormData(form).forEach((value, key) => { if (String(value).trim() !== '') params.set(key, value); });
    const url = new URL(window.location.href);
    url.search = params.toString();
    window.location.href = url.toString();
  };
  form.addEventListener('change', (e) => {
    if (e.target.matches('[data-no-autosubmit]')) return;
    /* ticking an option switches the filter to it (one choice per filter group) */
    if (e.target.matches('.filter-option input[type="checkbox"]') && e.target.checked) {
      $$('.filter-option input[type="checkbox"]', e.target.closest('.filter-group'))
        .forEach((box) => { if (box !== e.target && box.name === e.target.name) box.checked = false; });
    }
    submit();
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  /* ticked options go to the top of a long list so they are not lost in it */
  $$('.filter-group__body', form).forEach((body) => {
    const anchor = $('[data-filter-search]', body);
    $$('.filter-option', body).filter((opt) => $('input', opt).checked).reverse()
      .forEach((opt) => body.insertBefore(opt, anchor ? anchor.nextSibling : body.firstChild));
  });
  /* long filter lists (e.g. all brands) get a search box that only hides options on the page */
  form.addEventListener('input', (e) => {
    const box = e.target.closest('[data-filter-search]');
    if (!box) return;
    const body = box.parentElement;
    const q = box.value.trim().toLowerCase();
    let shown = 0;
    $$('.filter-option', body).forEach((opt) => {
      const name = (($('span', opt) || {}).textContent || '').toLowerCase();
      const keep = !q || $('input', opt).checked || name.includes(q);
      opt.hidden = !keep;
      if (keep) shown += 1;
    });
    const none = $('[data-filter-nomatch]', body);
    if (none) none.hidden = !(q && shown === 0);
  });
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('[data-filter-search]')) { e.preventDefault(); e.target.blur(); }
  });
}

/* ---------- Listing helpers: filter toggle, search terms, pagination ---------- */
document.addEventListener('click', (event) => {
  const toggle = event.target.closest('[data-toggle-open]');
  if (!toggle) return;
  const target = document.getElementById(toggle.dataset.toggleOpen);
  if (!target) return;
  toggle.setAttribute('aria-expanded', String(target.classList.toggle('is-open')));
});

function initListingUrls() {
  const params = new URLSearchParams(window.location.search);
  const terms = params.get('q') || '';
  $$('[data-search-terms]').forEach((input) => { input.value = terms; });
  $$('[data-pagination]').forEach((nav) => {
    const param = nav.dataset.param || 'page';
    $$('a[data-page]', nav).forEach((a) => {
      const next = new URLSearchParams(window.location.search);
      next.set(param, a.dataset.page);
      if (nav.dataset.perPage) next.set('per_page', nav.dataset.perPage);
      a.href = '?' + next.toString();
    });
  });
  $$('[data-clear-filters]').forEach((a) => {
    a.href = terms ? '?q=' + encodeURIComponent(terms) : window.location.pathname;
  });
}

/* ---------- Endless scroll on product listings ---------- */
/* The server still sends page 1 of the listing. When the shopper scrolls near the end, the next page is fetched with the
   same filters / sort in the URL and its product cards are added to the grid. After a few pages the shopper gets a
   "Load more" button so the footer stays reachable. Without JavaScript the numbered page links still work. */
function initInfinite(root) {
  const grid = $('[data-infinite-grid]', root);
  const sentinel = $('[data-infinite-sentinel]', root);
  if (!grid || !sentinel || !('IntersectionObserver' in window)) return;
  const status = $('[data-infinite-status]', root);
  const errorEl = $('[data-infinite-error]', root);
  const more = $('[data-infinite-more]', root);
  const end = $('[data-infinite-end]', root);
  const live = $('[data-infinite-live]', root);
  const param = root.dataset.param || 'page';
  const perPage = root.dataset.perPage || '';
  const listUrl = root.dataset.url || window.location.pathname;
  const total = Number(root.dataset.total) || 1;
  const AUTO_PAGES = 5; /* pages that load by themselves before the button takes over */
  const TIMEOUT_MS = 15000;
  const storeKey = 'cg-infinite:' + window.location.pathname + window.location.search;
  let current = Number(root.dataset.current) || 1;
  const startPage = current;
  let loading = false;
  let failed = false;
  let paused = false;
  let done = current >= total;
  let autoCount = 0;
  let observer;
  if (current === 1) root.classList.add('is-infinite'); /* hides the page links; they stay when a shopper lands on page 2+ */
  const show = (el, on) => { if (el) el.hidden = !on; };
  const announce = (text) => { if (live) live.textContent = text; };
  const countText = (n) => (n === 1 ? t('count_one', '1 product') : t('count_other', '[count] products').replace('[count]', String(n)));

  /* The store only honours the page number when per_page is sent with it. */
  async function fetchPage(n) {
    const params = new URLSearchParams(window.location.search);
    params.set(param, String(n));
    if (perPage) params.set('per_page', perPage);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await zcAdapter.fetch(listUrl + '?' + params.toString(), { credentials: 'same-origin', signal: ctrl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      return $$('[data-infinite-grid] > li', doc);
    } finally {
      clearTimeout(timer);
    }
  }

  function append(items) {
    const frag = document.createDocumentFragment();
    items.forEach((li) => frag.appendChild(document.importNode(li, true)));
    const first = frag.firstElementChild;
    grid.appendChild(frag);
    current += 1;
    root.dataset.current = String(current);
    return first;
  }

  function finish() {
    done = true;
    observer.disconnect();
    show(status, false);
    show(errorEl, false);
    show(more, false);
    if (startPage !== 1) return; /* the numbered links are still on the page; earlier pages were never loaded here */
    show(end, true);
    /* every product is on the page now, so the count can be exact */
    const countEl = $('[data-listing-count]');
    const n = grid.children.length;
    if (countEl) { countEl.textContent = countText(n); countEl.hidden = false; }
    announce(t('all_loaded', 'You have seen all the products.') + ' ' + countText(n));
  }

  function showFailure() {
    show(errorEl, true);
    show(more, true);
    announce(errorEl ? errorEl.textContent : '');
  }

  async function loadNext(manual) {
    if (loading || done) return;
    if (!manual && (failed || paused)) return;
    loading = true;
    failed = false;
    paused = false;
    if (manual) autoCount = 0;
    show(errorEl, false);
    if (manual && more) { more.disabled = true; more.setAttribute('aria-busy', 'true'); } else show(more, false);
    show(status, true);
    announce(t('loading_more', 'Loading more products…'));
    let first = null;
    try {
      const items = await fetchPage(current + 1);
      if (items.length) {
        first = append(items);
        if (!manual) autoCount += 1;
      } else {
        done = true;
      }
      /* pages can be short (search drops non-product results) and the store may list fewer products than its page
         count says, so only an empty page or the last page number ends the list */
      if (current >= total) done = true;
    } catch (e) {
      failed = true; /* no automatic retry: the shopper retries with the button */
    } finally {
      loading = false;
      show(status, false);
      if (more) { more.disabled = false; more.removeAttribute('aria-busy'); }
    }
    if (done) { finish(); return; }
    if (failed) { showFailure(); return; }
    announce(countText(grid.children.length));
    if (autoCount >= AUTO_PAGES) {
      paused = true;
      show(more, true);
      return;
    }
    if (manual && first) {
      const target = $('a, button', first);
      if (target) target.focus({ preventScroll: true });
    }
    /* if the new cards did not push the end of the list out of view, check again */
    requestAnimationFrame(() => { observer.unobserve(sentinel); observer.observe(sentinel); });
  }

  /* Back button: a shopper who opened a product and came back gets the same pages and scroll position again. */
  function saveState() {
    try {
      if (current > 1) sessionStorage.setItem(storeKey, JSON.stringify({ current, y: Math.round(window.scrollY) }));
      else sessionStorage.removeItem(storeKey);
    } catch (e) { /* storage blocked */ }
  }
  async function restore() {
    let saved = null;
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      if (nav && nav.type === 'back_forward') saved = JSON.parse(sessionStorage.getItem(storeKey) || 'null');
      sessionStorage.removeItem(storeKey);
    } catch (e) { saved = null; }
    if (startPage !== 1 || !saved || !(saved.current > 1)) return;
    loading = true;
    show(status, true);
    let previous = 'auto';
    try { previous = history.scrollRestoration; history.scrollRestoration = 'manual'; } catch (e) { /* ignore */ }
    try {
      while (current < Math.min(saved.current, total) && !done) {
        const items = await fetchPage(current + 1);
        if (!items.length) { done = true; break; }
        append(items);
      }
      if (current >= total) done = true;
    } catch (e) {
      failed = true;
    }
    loading = false;
    show(status, false);
    window.scrollTo({ top: saved.y || 0, left: 0, behavior: 'instant' }); /* the page has smooth scrolling on; a restore must jump */
    try { history.scrollRestoration = previous; } catch (e) { /* ignore */ }
  }

  observer = new IntersectionObserver((entries) => { if (entries.some((x) => x.isIntersecting)) loadNext(false); }, { rootMargin: '700px 0px' });
  if (more) more.addEventListener('click', () => loadNext(true));
  window.addEventListener('pagehide', saveState);
  if (done) return; /* landed on the last page: leave the numbered links alone */
  restore().then(() => {
    if (done) finish();
    else if (failed) showFailure();
    else observer.observe(sentinel);
  });
}

/* ---------- Cart page ---------- */
function initCart(cart) {
  const run = async (request) => {
    cart.classList.add('is-updating');
    try {
      const res = await request();
      let json = {};
      try { json = await res.json(); } catch (e) { /* ignore */ }
      if (!res.ok || (json.code !== undefined && json.code !== 0)) throw new Error(json.message || t('error', 'Something went wrong.'));
      window.location.reload();
    } catch (err) {
      cart.classList.remove('is-updating');
      toast(err.message);
    }
  };
  cart.addEventListener('change', (event) => {
    const input = event.target.closest('[data-line-qty]');
    if (!input) return;
    const delta = Number(input.value) - Number(input.dataset.current);
    if (!delta) return;
    const body = new FormData();
    body.append('variant_id', input.dataset.variantId);
    body.append('line_item_id', input.dataset.lineId);
    body.append('quantity', String(delta));
    run(() => zcAdapter.fetch('/cart/change', { method: 'PUT', body }));
  });
  cart.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-line-remove]');
    if (!remove) return;
    event.preventDefault();
    if (typeof window.pushRemoveFromCartToAnalytics === 'function') {
      window.pushRemoveFromCartToAnalytics(remove.dataset.variantId, Number(remove.dataset.qty || 1), remove.dataset.productId);
    }
    const q = new URLSearchParams({ variant_id: remove.dataset.variantId, line_item_id: remove.dataset.lineId });
    run(() => zcAdapter.fetch('/cart/change?' + q.toString(), { method: 'DELETE' }));
  });
}

/* ---------- Product recommendations ---------- */
async function initRecommendations(section) {
  const productId = section.dataset.productId;
  const template = $('template', section);
  const row = $('[data-recommendations-row]', section);
  if (!productId || !template || !row) return;
  try {
    const res = await zcAdapter.fetch(`/products/${productId}/recommendations`);
    const data = await res.json();
    const items = (data.recommendations || data.products || []).slice(0, Number(section.dataset.limit || 10));
    if (!items.length) return;
    items.forEach((p) => {
      const node = template.content.cloneNode(true);
      const variant = p.initial_variant || (p.variants || [])[0] || {};
      node.querySelectorAll('[data-r-url]').forEach((a) => { a.href = p.url || `/products/${p.handle || p.id}`; });
      const img = node.querySelector('[data-r-img]');
      if (img) {
        if (p.cover_media?.url) { img.src = p.cover_media.url; } else img.remove();
      }
      const brand = node.querySelector('[data-r-brand]');
      if (brand) brand.textContent = p.brand || p.vendor || '';
      const title = node.querySelector('[data-r-title]');
      if (title) title.textContent = p.title || '';
      const price = node.querySelector('[data-r-price]');
      if (price) price.textContent = variant.price_formatted || p.price_min_formatted || '';
      const btn = node.querySelector('[data-add-to-cart]');
      if (btn) {
        if ((p.variants || []).length > 1 || p.available === false) btn.parentElement.remove();
        else { btn.dataset.variantId = variant.id; btn.dataset.productId = p.id; }
      }
      row.appendChild(node);
    });
    section.hidden = false;
  } catch (e) {
    /* recommendations are optional */
  }
}

/* ---------- Wishlist hearts ---------- */
document.addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-wish]');
  if (!btn) return;
  event.preventDefault();
  if (!window.CG_SIGNED_IN) {
    toast(t('wishlist_login', 'Log in to save products to your wishlist'), { href: '/signin', label: t('sign_in', 'Log in') });
    return;
  }
  const body = new FormData();
  body.append('variant_ids', btn.dataset.variantId);
  try {
    const res = await zcAdapter.postWishlistVariants(body);
    if (!res.ok) throw new Error();
    btn.classList.add('on');
    toast(t('wishlist_saved', 'Saved to your wishlist'), { href: '/wishlists', label: t('view_cart', 'View').replace(/cart/i, 'wishlist') });
  } catch (e) {
    toast(t('error', 'Something went wrong. Please try again.'));
  }
});

/* ---------- Video hero + welcome intro ---------- */
function initVideoHero() {
  const frame = $('.vhero-frame');
  const vid = $('.vhero-video', frame || document);
  const btn = $('[data-video-toggle]');
  if (!frame || !vid || !btn || vid.tagName !== 'VIDEO') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { vid.pause(); frame.classList.add('paused'); return; }
  vid.play().catch(() => frame.classList.add('paused'));
  btn.addEventListener('click', () => {
    if (vid.paused) { vid.play(); frame.classList.remove('paused'); btn.setAttribute('aria-label', t('pause_video', 'Pause video')); }
    else { vid.pause(); frame.classList.add('paused'); btn.setAttribute('aria-label', t('play_video', 'Play video')); }
  });
}
function initIntro() {
  const el = $('[data-intro]');
  if (!el) return;
  const body = document.body;
  let seen = false;
  try { seen = !!sessionStorage.getItem('cg_intro'); } catch (e) { seen = false; }
  const editor = !!(globalThis._zcStorefrontDomain) || window.self !== window.top; /* never in the theme editor preview */
  if (seen || editor || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.remove(); return; }
  try { sessionStorage.setItem('cg_intro', '1'); } catch (e) { /* ignore */ }
  window.scrollTo(0, 0);
  body.classList.add('intro-on');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
  setTimeout(() => body.classList.add('reveal-hero'), 1900);
  setTimeout(() => { body.classList.remove('intro-on', 'reveal-hero'); el.remove(); }, 3200);
}

/* ---------- Reveal on scroll ---------- */
function initReveal() {
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach((el) => io.observe(el));
  setTimeout(() => $$('.reveal:not(.in)').forEach((el) => { if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('in'); }), 1200);
}

/* ---------- Boot ---------- */
document.documentElement.classList.remove('no-js');
initHeader();
initIntro();
initVideoHero();
initReveal();
initListingUrls();
refreshCartCount();
refreshAccountLink();
$$('[data-product-form]').forEach(initProductForm);
$$('[data-gallery]').forEach(initGallery);
$$('[data-filter-form]').forEach(initFilters);
$$('[data-infinite]').forEach(initInfinite);
$$('[data-cart]').forEach(initCart);
$$('[data-recommendations]').forEach(initRecommendations);

window.CG = { addToCart, refreshCartCount, toast };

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

/* Show / hide password on the sign-up form. The button text comes from the i18n strings in the markup. */
document.querySelectorAll('[data-pw-toggle]').forEach((btn) => {
  const input = document.getElementById(btn.getAttribute('data-pw-toggle'));
  if (!input) return;
  const show = btn.textContent.trim();
  const hide = btn.getAttribute('data-hide-label') || 'Hide';
  btn.addEventListener('click', () => {
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    btn.setAttribute('aria-pressed', reveal ? 'true' : 'false');
    btn.textContent = reveal ? hide : show;
    input.focus();
  });
});
