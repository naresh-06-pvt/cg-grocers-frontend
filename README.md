# Chennai Grocers storefront

Everyday-gourmet grocery store in Poes Garden, Chennai. This repository holds the new storefront in two forms.

## 1. `site/` – the design prototype (hosted on GitHub Pages)

Plain HTML, CSS and vanilla JavaScript. Shows the full design with 240 real products:
announcement bar, header with search and mega menus, video hero with brand intro,
category row, trending products, collection bands, category grid, brand row,
Bite café band, product listing with filters, and the product page.
Cart, filters and wishlist are browser stand-ins for review only.

Open `site/index.html`, or run a static server on the `site` folder.
Pages are built from `site/_src/` with `python _work/build_site.py`.

## 2. `zoho-theme/` – the Zoho Commerce theme (the real shop)

The same design as a Zoho Commerce Liquid theme (package name `chennai`).
Products, categories, menus, cart, search, login, checkout and account pages
are served by Zoho. Sections are editable in the Zoho theme customiser.

Build the upload zip with:

```powershell
powershell _work/build_theme.ps1
```

Output: `zoho-theme/chennai.zip`. Install it on the store as a **new theme**
(never "Upload New Version" on the live theme), then in the customiser pick the
real menu and categories for each section and upload the hero video through the
Video hero section's media picker.

## Brand

Colours: asparagus green `#959759`, mustard `#C7A046`, marsala `#986868`, chilli red `#BF2026`.
Fonts: Outfit (display) and Montserrat (body).
