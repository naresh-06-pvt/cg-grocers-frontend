"""Stitch site/_src/*.html with the shared header/footer partials into site/*.html.
Run:  python _work/build_site.py
The partials become Liquid snippets in the Zoho conversion stage."""
import os, re
ROOT = os.path.join(os.path.dirname(__file__), "..", "site")
SRC = os.path.join(ROOT, "_src")
parts = {n: open(os.path.join(SRC, n + ".html"), encoding="utf-8").read() for n in ("header", "footer")}
for f in os.listdir(SRC):
    if f in ("header.html", "footer.html") or not f.endswith(".html"):
        continue
    html = open(os.path.join(SRC, f), encoding="utf-8").read()
    html = re.sub(r"\{\{(\w+)\}\}", lambda m: parts[m.group(1)], html)
    open(os.path.join(ROOT, f), "w", encoding="utf-8").write(html)
    print("built", f, len(html))
