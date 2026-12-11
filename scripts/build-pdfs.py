#!/usr/bin/env python3
"""Régénère les 4 PDF de docs/pdf/ depuis les sources Markdown du dépôt.

Prérequis : Python 3.11+ avec `markdown` et `pypdf`
(pip install markdown pypdf) et Chrome installé pour l'impression.
Usage : python scripts/build-pdfs.py
"""
import re
import subprocess
import sys
from pathlib import Path

import markdown
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs" / "pdf" / "_src"
OUT = ROOT / "docs" / "pdf"
SRC.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)
CHROME_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
]
CHROME = next((p for p in CHROME_CANDIDATES if Path(p).exists()), CHROME_CANDIDATES[0])

# Capture du logo dans une page qui le fait remplir tout le cadre 480x480.
LOGO_PNG = SRC / "logo-band.png"
logo_svg_uri = (ROOT / "public" / "logos" / "logo-1-sealed-link.svg").as_uri()
(SRC / "logo-shot.html").write_text(
    "<!doctype html><meta charset='utf-8'><style>"
    "html,body{margin:0;padding:0;background:#F7F5F0}"
    "img{display:block;width:480px;height:480px}</style>"
    f'<img src="{logo_svg_uri}">',
    encoding="utf-8",
)
subprocess.run(
    [CHROME, "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
     "--window-size=480,480", f"--screenshot={LOGO_PNG}", (SRC / "logo-shot.html").as_uri()],
    capture_output=True, text=True, timeout=120, check=False,
)
LOGO_URI = LOGO_PNG.as_uri()
LOGOS_DIR_URI = (ROOT / "public" / "logos").as_uri()
BANNER_URI = (ROOT / "docs" / "branding" / "banner.svg").as_uri()

CSS = """
@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700;800&family=JetBrains+Mono:wght@400;600&family=Source+Sans+3:wght@400;600;700&display=swap');
@page {
  size: A4;
  margin: 19mm 16mm 17mm 16mm;
  @bottom-center {
    content: "Afindrafindrao · page " counter(page) " sur " counter(pages);
    font-family: "JetBrains Mono", ui-monospace, monospace;
    font-size: 8pt;
    color: #5C5A55;
  }
}
* { box-sizing: border-box; }
body { font-family: "Source Sans 3", "Segoe UI", system-ui, sans-serif; font-size: 11pt; line-height: 1.62; color: #141413; margin: 0; background: #FFFFFF; }
.band { display: flex; justify-content: space-between; align-items: center; gap: 16px; border-bottom: 2px solid #141413; padding-bottom: 10px; margin-bottom: 26px; }
.band-brand { display: inline-flex; align-items: center; gap: 11px; }
.band-logo { height: 44px; width: 44px; border: 1px solid #DCD7CE; background: #F7F5F0; object-fit: cover; }
.band-name { font-family: "Bricolage Grotesque", "Segoe UI", sans-serif; font-weight: 800; font-size: 15pt; }
.band-meta { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 8.5pt; color: #5C5A55; text-align: right; }
body > h1 { font-family: "Bricolage Grotesque", "Segoe UI", sans-serif; font-weight: 800; font-size: 26pt; line-height: 1.16; overflow-wrap: break-word; margin: 0 0 20px; padding-bottom: 13px; border-bottom: 1px solid #DCD7CE; break-after: avoid; }
h2 { font-family: "Bricolage Grotesque", "Segoe UI", sans-serif; font-weight: 700; font-size: 14.5pt; line-height: 1.28; margin: 32px 0 10px; padding-left: 11px; border-left: 3px solid #D9381E; overflow-wrap: break-word; break-after: avoid; }
h3 { font-family: "Bricolage Grotesque", "Segoe UI", sans-serif; font-weight: 700; font-size: 12pt; margin: 24px 0 8px; break-after: avoid; }
p { margin: 0 0 15px; overflow-wrap: break-word; }
li { overflow-wrap: break-word; margin-bottom: 5px; }
ul, ol { margin: 10px 0 16px; }
a { color: #B82B14; overflow-wrap: anywhere; }
table { border-collapse: collapse; width: 100%; margin: 14px 0 18px; font-size: 9.5pt; }
th, td { border: 1px solid #DCD7CE; padding: 7px 9px; text-align: left; vertical-align: top; }
th { background: #EFECE6; font-weight: 700; }
tr { break-inside: avoid; }
code { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 9.5pt; background: #EFECE6; padding: 1px 4px; }
pre { background: #F7F5F0; border: 1px solid #DCD7CE; padding: 12px; overflow-x: auto; margin: 14px 0 18px; }
pre code { background: none; padding: 0; font-size: 9pt; }
blockquote { border-left: 3px solid #DCD7CE; margin: 14px 0; padding: 4px 14px; color: #5C5A55; }
img { max-width: 100%; height: auto; }
hr { border: none; border-top: 3px solid #D9381E; width: 64px; margin: 26px 0; }
.page-break { break-before: page; }
.card, .swatch { break-inside: avoid; }
"""

MERMAID_PLAIN = """Navigateur
   │
   ▼
Astro SSR sur Worker Cloudflare (pages + API)
   ├──► D1 (SQLite) : partages, comptes, sessions, limites de débit
   ├──► R2 (stockage objet) : fichiers déposés, sites extraits
   ├──► KV : sessions Astro
   └──► Worker bundle externe : bundles multi-fichiers"""

BAND = (
    '<div class="band">'
    '<span class="band-brand">'
    f'<img class="band-logo" src="{LOGO_URI}" alt="Logo Afindrafindrao">'
    '<span class="band-name">Afindrafindrao</span>'
    "</span>"
    '<span class="band-meta">Équipe Afindrafindrao, décembre 2026</span>'
    "</div>\n"
)


def md_to_html(text: str) -> str:
    text = re.sub(r"```mermaid\n.*?```", "```\n" + MERMAID_PLAIN + "\n```", text, flags=re.S)
    text = text.replace('src="docs/branding/banner.svg"', f'src="{BANNER_URI}"')
    return markdown.markdown(text, extensions=["tables", "fenced_code", "sane_lists"])


def wrap(title: str, body_html: str, extra_css: str = "") -> str:
    return f"""<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>{title}</title>
<style>{CSS}{extra_css}</style>
</head>
<body>
{BAND}{body_html}
</body>
</html>
"""


def print_pdf(html_path: Path, pdf_path: Path) -> None:
    url = html_path.as_uri()
    for extra in (["--no-pdf-header-footer"], []):
        cmd = [CHROME, "--headless=new", "--disable-gpu", "--no-sandbox", *extra,
               "--virtual-time-budget=8000", f"--print-to-pdf={pdf_path}", url]
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
        if pdf_path.exists() and pdf_path.stat().st_size > 0:
            break
    else:
        print(f"ECHEC {pdf_path.name}: {r.stderr[-800:]}", file=sys.stderr)
        raise SystemExit(1)
    reader = PdfReader(str(pdf_path))
    text = "\n".join((p.extract_text() or "") for p in reader.pages)
    flags = []
    if chr(8212) in text:
        flags.append("tirets longs")
    if "[Nom" in text or "à compléter" in text:
        flags.append("PLACEHOLDER")
    print(f"{pdf_path.name} : {len(reader.pages)} page(s), {pdf_path.stat().st_size // 1024} Ko"
          + (f"  [!] {', '.join(flags)}" if flags else "  [OK]"))


def build(name: str, html: str, pdf_name: str) -> None:
    html_path = SRC / f"{name}.html"
    html_path.write_text(html, encoding="utf-8")
    print_pdf(html_path, OUT / pdf_name)


# 1. Veille (2 pages imposées) ---------------------------------------------------
veille = (ROOT / "docs" / "veille-technologique.md").read_text(encoding="utf-8")
VEILLE_CSS = """
@page { margin: 11mm 12mm 12mm 12mm; }
body { font-size: 10pt; line-height: 1.35; }
body > h1 { font-size: 19pt; margin-bottom: 10px; padding-bottom: 8px; }
h2 { font-size: 12pt; margin: 13px 0 6px; }
p { margin: 0 0 8px; }
ul, ol { margin: 5px 0 9px; }
li { margin-bottom: 2px; }
table { font-size: 8.6pt; margin: 7px 0 10px; }
th, td { padding: 4px 6px; }
hr { margin: 10px 0; }
.band { margin-bottom: 12px; padding-bottom: 6px; }
.band-logo { height: 36px; width: 36px; }
"""
build("veille", wrap("Fiche de veille technologique : Afindrafindrao", md_to_html(veille), VEILLE_CSS),
      "1-veille-technologique.pdf")

# 2. Dossier technique --------------------------------------------------------
readme = (ROOT / "README.md").read_text(encoding="utf-8")
openapi = (ROOT / "docs" / "api" / "openapi.yaml").read_text(encoding="utf-8")
compose = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
annexe = (
    "\n\n---\n\n# Annexe : spécification OpenAPI\n\n```yaml\n" + openapi +
    "\n```\n\n---\n\n# Annexe : conteneurisation (Dockerfile et docker-compose.yml)\n\n```dockerfile\n" + dockerfile +
    "\n```\n\n```yaml\n" + compose + "\n```\n"
)
build("technique", wrap("Dossier technique : Afindrafindrao", md_to_html(readme + annexe)),
      "2-dossier-technique.pdf")

# 3. Publication ----------------------------------------------------------------
article = (ROOT / "docs" / "article-blog.md").read_text(encoding="utf-8")
article = re.sub(r"\A---\n.*?---\n", "", article, flags=re.S)
demo = (ROOT / "docs" / "demo-video.md").read_text(encoding="utf-8")
pub_html = md_to_html(article) + '\n<div class="page-break"></div>\n' + md_to_html(demo)
build("publication", wrap("Publication : Afindrafindrao", pub_html), "3-publication.pdf")

# 4. Branding : images en URI absolues, fond de la planche neutralisé ----------
charte = (ROOT / "docs" / "branding" / "charte-graphique.md").read_text(encoding="utf-8")
board = (ROOT / "docs" / "branding" / "brand-board.html").read_text(encoding="utf-8")
board_style = re.search(r"<style>(.*?)</style>", board, flags=re.S).group(1)
board_body = re.search(r"<body>(.*)</body>", board, flags=re.S).group(1)
board_body = board_body.replace('src="banner.svg"', f'src="{BANNER_URI}"')
board_body = board_body.replace('src="../../public/logos/', f'src="{LOGOS_DIR_URI}/')
BOARD_OVERRIDE = """
body { background: #FFFFFF !important; }
main { max-width: none !important; margin: 0 !important; padding: 0 !important; }
main h1 { font-size: 28pt !important; }
h2 { margin: 24px 0 10px !important; }
.card { break-inside: auto !important; padding: 18px !important; }
.card.keep { break-inside: avoid !important; }
.swgroup { break-inside: avoid; }
.stack { gap: 14px !important; }
"""
brand_html = md_to_html(charte) + '\n<div class="page-break"></div>\n' + board_body
build("branding", wrap("Charte graphique : Afindrafindrao", brand_html, extra_css=board_style + BOARD_OVERRIDE),
      "4-branding.pdf")

print("Termine.")
