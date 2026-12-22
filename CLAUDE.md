# CG Grocers frontend (Chennai Grocers)

Goal: build the Chennai Grocers storefront as plain HTML/CSS/vanilla JS here, then convert it
into a Zoho Commerce Liquid theme and upload it to the live store.

## Hard rules
- Plain HTML, CSS and vanilla JavaScript only. No React/Vue, no Tailwind build, no npm bundler.
  Zoho Commerce serves static assets only.
- One self-contained HTML block per section (header, hero, category tiles, product grid,
  product page, cart, footer). Each block becomes one Liquid section later.
- Only show data Zoho Commerce can provide (product, category, variant, cart, customer).
- Cart, search, filters, login and checkout use Zoho widgets, never custom logic.
- Use real Chennai Grocers products and photos in mock data (from the Zoho exports).
- Zoho Liquid is NOT Shopify Liquid. Before writing any .liquid file, read the reference in
  `E:\CG_Handoff_Naresh\Zoho_Commerce_Theme\_docs\` (theme-structure, sections, pages,
  reference_filters, reference_global-objects, reference_tags, reference_schema-types, widgets-development).
- Product lists must paginate or use the listing widget; a big Liquid loop blanks the page.
- Test uploads on a theme copy, never the live theme. No change to the live Zoho store without the user's OK.

## Zoho hosted-renderer rules (learned from real upload errors, 18 Dec 2026)
The `zcommerce theme dev` preview is more lenient than the live store. Write Liquid ONLY as the
Zoho docs show it, never from Shopify habit. Confirmed failures on the hosted editor:
- `{%- liquid ... -%}` blocks: the trim dash on the closing `-%}` (and opening) breaks the parser
  ("could not read the character"). Always `{% liquid` ... `%}` with no dashes.
- `t` filter with parameters (`| t: count: n`, `| t: name: x`) returns null and blanks the page.
  Keep i18n values flat strings with `[placeholder]` tokens and fill them with `| replace: '[x]', val`.
  No plural `one/other` objects.
- `{% cycle %}` is not supported; use `forloop.index0 | modulo: n`.
- Before every build: grep filters/tags used against `_docs/reference_filters.md` and
  `_docs/reference_tags.md`; anything not listed there must be rewritten. Only `.mp4`-free assets.
- Every upload error from the editor names file + line: fix that construct everywhere, not once.
- `position:sticky` on a theme section's own element (e.g. `.header{position:sticky}`) computes
  correctly (`getComputedStyle` shows it) but never visually engages on the live hosted store.
  The CLI preview doesn't reproduce this. Cause: the hosted renderer wraps every theme section in
  its own `<section data-zcommerce-component="...">` element that our CSS doesn't target. Fix:
  also make that wrapper sticky, e.g. `section:has(>.header){position:sticky;top:0;z-index:50}`
  (`:has()` is supported in the hosted store). Confirmed live, 22 Dec 2026.
- "Upload New Version" on an *already-live* custom theme does NOT update it in place — it silently
  creates a separate installed theme named "Updated version of &lt;name&gt;", left inactive. You must
  then explicitly "Set as Live Theme" on that new entry, or the uploaded fix never reaches
  customers even though Zoho reports "Theme installed successfully." Confirmed 22 Dec 2026.

## Skills to use, by stage
1. Design direction and build: `hallmark` (new pages), `ui-ux-pro-max` (palette, fonts, UX rules),
   `impeccable` (design system DESIGN.md, critique, polish), `design-taste-frontend` (final gate).
2. Motion: `emil-kowalski-skills` for what/when to animate, `gsap-skills` only if GSAP is chosen.
3. Review: `unslop-anything` to remove generic/AI-looking UI; `unslop` for site copy.
4. Preview and testing: `built-in-browser` (preview_start on this folder).
5. Liquid conversion: `zoho-commerce-help` (Zoho knowledge base at
   `E:\CG_Handoff_Naresh\Zoho_Commerce_Help\`) plus the `_docs` folder above.
   `liquid-skills:*` are Shopify-based; use them only for HTML/CSS/a11y patterns, not for
   objects, filters or schema (check those against the Zoho docs).
6. Skip for this project: superdesign, genjutsu, threejs-skills (no 3D), docs/pptx/xlsx unless asked.

## Folder layout
- `site/_src/`  page sources (index, collection, product) + partials header.html / footer.html
- `site/*.html` built pages: run `python _work/build_site.py` after editing anything in `_src/`
- `site/css/tokens.css` brand tokens (4 colours, fonts, radii); `site/css/site.css` all styles
- `site/js/site.js` cards, mega menu, hero carousel, filters, product page, cart drawer (localStorage stand-in)
- `site/data/products.json` + `products.js` (240 real Zoho products with photos); `site/img/` logo, products, categories, store photos
- Preview: dev server config in `D:\.claude\launch.json` (name `cg-site`, python http.server on port 8765)
- `zoho-theme/` the Zoho Commerce Liquid theme (package name `chennai`): layouts, sections, snippets, pages, settings, i18n,
  assets (style.css = tokens + site.css + shared UI; theme.js; network-adapter.js). Build the upload zip with
  `powershell _work/build_theme.ps1` (runs `zcommerce theme build`, output `zoho-theme/chennai.zip`). Local preview
  with Zoho mock data: launch.json name `cg-zoho` (`_work/dev_theme.cmd`, port 3100). The hero video is uploaded
  through the section's media picker in the editor (.mp4 is not an allowed theme asset); `hero-poster.jpg` shows until then.
  Base for cart/account/checkout/search pages: the earlier theme at `E:\CG_Handoff_Naresh\Zoho_Commerce_Theme\chennai-grocers\`.
- `_work/`     scripts and notes (BRAND_ASSETS_ANALYSIS.md = brand facts and colours)
- Design reference: foodstories.shop layout (announcement bar, logo + big search + location, menu bar with mega menus,
  hero carousel, round category row, trending, collection bands with sub-category chips, brand row), in CG colours only.
- Local preview of the Our stores page: `http://localhost:3100/page/our-stores` (the CLI mock page at
  `…\@zohofinance\commerce\ts-dist\mocks\page.js` was pointed at handle `our-stores`; original saved as `page.js.orig`).
  The theme ships the photo wall inside `pages/page.json`, restricted to that handle, so on Zoho the merchant only creates
  a page with handle `our-stores`.
- `select` settings: options are `{ "value", "label" }`; the saved value (page JSON, defaults) is an object
  `{ "display_name", "value" }` and is read in Liquid as `setting.value`. A plain string saved value raises
  "The saved value for the … setting is invalid" in the editor. Never use an empty-string option value.
- Theme JS on the hosted store: assets are served under fingerprinted names, so a static
  `import './network-adapter.js'` 404s and the whole theme.js module silently dies (no-js stays, no cart drawer,
  no tabs). Use `globalThis.zcAdapter` (set by Zoho's common-assets network-adapter.js, and by ours for the CLI
  preview). The CLI build runs terser without module mode: no top-level await.
- Zoho allows 5 installed themes; "Upload New Version" on a theme also needs a free slot.
- `render` parameters on the hosted store: a STRING LITERAL argument (`name: 'menu'`, `class: 'x'`) and a
  property path (`b.icon.value`) arrive EMPTY in the snippet; only a plain variable arrives (the CLI preview
  passes all of them, so it hides this). Always `{% assign ic = 'menu' %}{% render 'icon', icon: ic %}`.
  Found 18 Dec 2026: every icon rendered the empty fallback svg, so the mobile hamburger and WhatsApp icons vanished.

## Findings from the 21 Dec 2026 feedback pass (live-store checks)
- `html,body{overflow-x:clip}` (a Hallmark floor rule) silently breaks `position:sticky` on the
  header, since a non-`visible` overflow on `body` turns it into the scrolling container the sticky
  element sticks inside, not the viewport. Confirmed live: the header scrolled away completely on
  both the home and collection pages. Fix: put `overflow-x:clip` on `html` only, never on `body`
  (or any ancestor of a sticky element), and keep that in mind for future Hallmark-built pages here.
- Zoho Commerce has **no vendor/brand object** in Liquid (`reference_global-objects.md` lists
  `all_vendors` under "Removed — not exposed"), and the live store's own `/search` route returned
  **zero results for exact product-title words** ("Almond" against a product literally named
  "...Almond Milk..."), so search is not usable to filter by brand today and needs a Zoho-side check
  (Settings > Online Store > Search, or a ticket to Zoho) before building on it. There is also no
  documented JSON/autosuggest search endpoint (`/search.json` 404s) — only the full-page `/search?q=`
  route exists, so predictive-as-you-type search cannot be built against a stable API yet.
- Decorative home-page blocks (`category-row`, `category-grid`, `collection-band` chips and its own
  product source, `brand-row`) are Liquid-correct but were **all data-wired to `collections/all-products`**
  in `pages/index.json`. The real collection/category tree (handles, not labels) only exists in the
  live Zoho menu — read it from the rendered mega menu, not from any file in this repo, before editing
  tile links again. A few of the merchant's own category links are themselves broken in Zoho admin
  (e.g. "Beef & Pork" -> `/home`, two collection handles that are garbled full URLs) — that is a Zoho
  menu-admin fix, not a theme fix.
- Stock: `variant.available_stock` is the real numeric field (not exposed on `product`/`variant`
  objects dumped elsewhere in the docs index, but documented under the variant section). `product.available`
  / `variant.available` are booleans only, no count. `product-form.liquid` + `theme.js` now read
  `available_stock` to show "Only N left" and cap the quantity input's `max`; there is no cart-level
  enforcement beyond this, so a race (two tabs) still relies on Zoho's own backend rejecting the order.
- Checkout (`content_for_checkout`) is 100% Zoho's own hosted widget; the theme only wraps it in a
  `<section>` and patches CSS bleed from Zoho's Bootstrap. Editing cart quantities at checkout and
  whether payment happens in-page or redirects to the gateway are **not theme-controllable** — don't
  attempt a CSS/JS fix for either without confirming first what Zoho's widget itself supports.
