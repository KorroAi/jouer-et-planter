"""Retouches du 06/12/2026 : plus de challenges sur le site (sauf les points bleus des cartes), deux nouvelles newsletters.

Modifie directement public/ (source du site), puis il faut relancer outils/pages.py.
Relançable : chaque étape vérifie si elle est déjà faite.
    python outils/retouches/2026-12-06-sans-challenges.py
    python outils/pages.py
"""
import json
import re
import shutil
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
PUB = RACINE / "public"
DONNEES = json.loads((RACINE / "outils" / "contenu" / "site.json").read_text(encoding="utf-8"))

MODELE = PUB / "2026" / "11" / "09" / "challenge-2-bains-deau-froide" / "index.html"
A_SUPPRIMER = [
    "challenges",
    "2026/07/22/challenges-1er",
    "2026/10/08/1er-challenges",
    "2026/11/09/challenge-2-bains-deau-froide",
    "category",
    "tag",
    "author",
]

DATE_ISO = "2026-12-06T12:00:00+01:00"
DATE = "6 décembre 2026"
SACHETS = {
    "url": "/2026/12/06/plus-de-120-sachets-de-graines/",
    "titre": "Plus de 120 sachets de graines donnés !",
    "extrait": "Jouer et Planter a donné plus de 120 sachets de graines à différents citoyens. "
               "Des graines de plantes comestibles, pour l’autonomie alimentaire de nos villages.",
    "image": "/images/sachet-graines-jouer-et-planter.jpg",
    "image_alt": "Un sachet de graines Jouer et Planter, fermé par l’étiquette de l’association",
}
ARTISTES = {
    "url": "/2026/12/06/21-evenements-d-arts/",
    "titre": "21 événements d’arts joués par nos artistes",
    "extrait": "Nos artistes sont allés jouer dans 21 événements d’arts, dans différentes villes. "
               "Retrouve les en points orange sur notre carte.",
    "image": "/wp-content/uploads/2026/07/1000010723-edited.png",
    "image_alt": "Jouer et Planter",
}

PHOTO_FERME = '<img alt="Un sachet de graines Jouer et Planter, fermé par l’étiquette de l’association" decoding="async" height="1328" src="/images/sachet-graines-jouer-et-planter.jpg" width="1000"/>'
PHOTO_OUVERT = '<img alt="Un sachet de graines Jouer et Planter ouvert, avec ses graines" decoding="async" height="1328" src="/images/sachet-graines-ouvert.jpg" width="1000"/>'


def lire(p):
    return p.read_text(encoding="utf-8")


def ecrire(p, t):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(t, encoding="utf-8")


def bloc_div(t, debut):
    """Renvoie (début, fin) du <div> qui commence à l'index debut."""
    prof = 0
    for m in re.finditer(r"<div\b|</div>", t[debut:]):
        prof += 1 if m.group(0) == "<div" else -1
        if prof == 0:
            return debut, debut + m.end()
    raise ValueError("div non fermé")


def remplacer(t, ancien, nouveau, obligatoire=True):
    if ancien in t:
        return t.replace(ancien, nouveau, 1)
    if obligatoire and nouveau not in t:
        raise ValueError(f"introuvable : {ancien[:80]}")
    return t


# ---------- Corps communs des newsletters ----------
AIDE = """<h2 class="wp-block-heading">Comment nous aider</h2>
<p class="wp-block-paragraph">Transformer chaque don en graine de bonheur.</p>
<div class="wp-block-buttons is-layout-flex wp-block-buttons-is-layout-flex">
<div class="wp-block-button"><a class="wp-block-button__link has-text-color has-background wp-element-button" href="/faire-un-dons/" style="color:#1d2410;background-color:#fd9a08">Faire un don</a></div>
<div class="wp-block-button"><a class="wp-block-button__link has-text-color has-background wp-element-button" href="https://whatsapp.com/channel/0029VbEFFdm3LdQMiE0TdR1c" style="color:#ffffff;background-color:#2f6b17">Suis notre chaîne WhatsApp</a></div>
</div>
<p class="wp-block-paragraph">À très vite,<br/>L’équipe Jouer et Planter</p>
<figure class="wp-block-image size-full is-resized"><a href="/"><img alt="Jouer et Planter" decoding="async" height="262" src="/wp-content/uploads/2026/09/logo-jouer-et-planter-email.png" style="width:90px;height:auto" width="378"/></a></figure>
"""

CORPS_SACHETS = f"""
<p class="wp-block-paragraph">Bonjour à toutes et à tous !</p>
<p class="wp-block-paragraph">Grâce à vous, Jouer et Planter a donné <strong>plus de 120 sachets de graines</strong> à différents citoyens !</p>
<div class="jp2-photos"><figure>{PHOTO_FERME}</figure><figure>{PHOTO_OUVERT}</figure></div>
<h2 class="wp-block-heading">Des graines pour nourrir nos villages</h2>
<p class="wp-block-paragraph">Nous donnons dans chaque village des graines de plantes comestibles, afin de rendre une autonomie alimentaire à nos villages.</p>
<p class="wp-block-paragraph">Tu as reçu un sachet ? Plante tes graines et regarde les pousser !</p>
{AIDE}"""

villes = [l["nom"] for l in DONNEES["carte"]["lieux"] if "artistes" in l["cat"]]
liste_villes = ", ".join(villes[:-1]) + " et " + villes[-1]
CORPS_ARTISTES = f"""
<p class="wp-block-paragraph">Bonjour à toutes et à tous !</p>
<p class="wp-block-paragraph">Nos artistes sont allés jouer dans <strong>21 événements d’arts</strong>, dans différentes villes !</p>
<h2 class="wp-block-heading">Les villes où nos artistes ont joué</h2>
<p class="wp-block-paragraph">{liste_villes}.</p>
<p class="wp-block-paragraph">Retrouve toutes ces villes en <strong>points orange</strong> sur notre carte.</p>
<!--jp2:carte--><!--/jp2:carte-->
<h2 class="wp-block-heading">Merci à nos étoiles</h2>
<p class="wp-block-paragraph">L’association ne serait rien sans nos étoiles, nos artistes. Musiciens, théâtres, conteurs et artistes qui jouent dans nos rues et nos villages en France.</p>
<p class="wp-block-paragraph">De l’art dans nos villes et nos villages, et des sachets de graines donnés, participant à notre autonomie alimentaire.</p>
{AIDE}"""


def li_publication(a, nouveau=False):
    cls = "jp2-article-nouveau " if nouveau else ""
    return (
        f'<li class="{cls}wp-block-post post type-post status-publish format-standard hentry">\n'
        '<div class="wp-block-group alignfull is-content-justification-space-between is-nowrap is-layout-flex wp-container-core-group-is-layout-cba70755 wp-block-group-is-layout-flex" style="border-bottom-color:var(--wp--preset--color--accent-6);border-bottom-width:1px;padding-top:var(--wp--preset--spacing--30);padding-bottom:var(--wp--preset--spacing--30)">\n'
        f'<h3 class="wp-block-post-title has-large-font-size"><a href="{a["url"]}" target="_self">{a["titre"]}</a></h3>\n'
        f'<div class="has-text-align-right wp-block-post-date"><a href="{a["url"]}"><time datetime="{DATE_ISO}">{DATE}</time></a></div>\n'
        "</div>\n</li>"
    )


def article(modele, a, corps, precedent, suivant):
    t = modele
    t = re.sub(r'<h1 class="wp-block-post-title">.*?</h1>', f'<h1 class="wp-block-post-title">{a["titre"]}</h1>', t, count=1)
    t = re.sub(r'<div class="taxonomy-category wp-block-post-terms" style="font-weight:300">.*?</div>',
               '<div class="taxonomy-category wp-block-post-terms" style="font-weight:300">Newsletter</div>', t, count=1, flags=re.S)
    debut = t.index('<p class="wp-block-paragraph">Bonjour à toutes et à tous !</p>')
    debut = t.rindex(">", 0, debut) + 1
    fin = t.index('<figure class="wp-block-image size-full is-resized"><a href="/">', debut)
    fin = t.index("</figure>", fin) + len("</figure>")
    t = t[:debut] + corps + t[fin:]
    prec = (f'<span aria-hidden="true" class="wp-block-post-navigation-link__arrow-previous is-arrow-arrow">←</span>'
            f'<a href="{precedent["url"]}" rel="prev">{precedent["titre"]}</a>') if precedent else ""
    suiv = (f'<a href="{suivant["url"]}" rel="next">{suivant["titre"]}</a>'
            f'<span aria-hidden="true" class="wp-block-post-navigation-link__arrow-next is-arrow-arrow">→</span>') if suivant else ""
    t = re.sub(r'<div class="post-navigation-link-previous wp-block-post-navigation-link">.*?</div>',
               f'<div class="post-navigation-link-previous wp-block-post-navigation-link">{prec}</div>', t, count=1, flags=re.S)
    t = re.sub(r'<div class="post-navigation-link-next wp-block-post-navigation-link">.*?</div>',
               f'<div class="post-navigation-link-next wp-block-post-navigation-link">{suiv}</div>', t, count=1, flags=re.S)
    # « Plus de publications » : les deux newsletters, la plus récente en tête
    k = t.index(">Plus de publications</h2>")
    u = t.index("<ul", k)
    u = t.index(">", u) + 1
    v = t.index("</ul>", u)
    t = t[:u] + li_publication(ARTISTES, True) + li_publication(SACHETS) + t[v:]
    # images de partage
    base = "https://joueretplanter.com"
    for motif, valeur in (
        (r'<meta content="[^"]*" property="og:image"/>', f'<meta content="{base}{a["image"]}" property="og:image"/>'),
        (r'<meta content="[^"]*" property="og:image:width"/>', ""),
        (r'<meta content="[^"]*" property="og:image:height"/>', ""),
        (r'<meta content="[^"]*" property="og:image:alt"/>', f'<meta content="{a["image_alt"]}" property="og:image:alt"/>'),
        (r'<meta content="[^"]*" name="twitter:text:title"/>', f'<meta content="{a["titre"]}" name="twitter:text:title"/>'),
        (r'<meta content="[^"]*" name="twitter:image"/>', f'<meta content="{base}{a["image"]}" name="twitter:image"/>'),
        (r'<meta content="[^"]*" name="twitter:image:alt"/>', f'<meta content="{a["image_alt"]}" name="twitter:image:alt"/>'),
    ):
        t = re.sub(motif, lambda m: valeur, t, count=1)
    t = t.replace("postid-247 ", "")
    return t


# ---------- 1. Les deux newsletters (créées à partir de l'ancien article, avant de le supprimer) ----------
if MODELE.exists():
    modele = lire(MODELE)
    ecrire(PUB / SACHETS["url"].strip("/") / "index.html", article(modele, SACHETS, CORPS_SACHETS, None, ARTISTES))
    ecrire(PUB / ARTISTES["url"].strip("/") / "index.html", article(modele, ARTISTES, CORPS_ARTISTES, SACHETS, None))

# ---------- 2. Pages challenges, anciens articles et archives WordPress (étiquettes, catégories, auteur) ----------
for rel in A_SUPPRIMER:
    d = PUB / rel
    if d.exists():
        shutil.rmtree(d)
for d in sorted(PUB.glob("2026/*/*"), reverse=True):  # dossiers de dates devenus vides
    if d.is_dir() and not any(d.rglob("*")):
        d.rmdir()
for d in sorted(PUB.glob("2026/*"), reverse=True):
    if d.is_dir() and not any(d.rglob("*")):
        d.rmdir()

# ---------- 3. Accueil ----------
p = PUB / "index.html"
t = lire(p)
# « Jouons et plantons » : nouveaux textes, plus de bouton vers les challenges
t = remplacer(t,
              "Nous offrons des jeux de société et faisons intervenir des artistes gratuitement dans les écoles. Nous transformons les places de villages en lieux de fête, où la joie et les repas partagés sont totalement gratuits.",
              "Nous offrons des moments de jeu et des moments conviviaux d’arts. Nous transformons les places de villages en lieux de fête, où la joie et les repas sont partagés.")
t = remplacer(t,
              "Après la fête, vient le temps de l’action. Nous nous rendons dans chaque village pour donner des graines comestibles, afin de rendre une autonomie alimentaire à chacun de nos citoyens. En parallèle, nous cultivons nos propres plantations pour offrir des récoltes saines et gratuites lors de nos événements.",
              "Après la fête, vient le temps de l’action. Nous donnons dans chaque village des graines de plantes comestibles, afin de rendre une autonomie alimentaire à nos villages. En parallèle, nous cultivons nos propres plantations pour offrir des récoltes saines lors de nos événements.")
t = re.sub(r'<div class="wp-block-buttons is-layout-flex wp-block-buttons-is-layout-flex">\s*<div class="wp-block-button is-style-outline is-style-outline--3">'
           r'<a class="wp-block-button__link has-text-color wp-element-button" href="/challenges/" style="color:#1d2410">Voir nos challenges</a></div>\s*</div>\s*', "", t, count=1)
# « Nos engagements fondamentaux » : fond vert foncé, titre en blanc
h = t.index(">Nos engagements fondamentaux</h2>")
g = t.rindex('<div class="wp-block-group alignfull has-background', 0, h)
fin_balise = t.index(">", g)
balise = t[g:fin_balise]
balise = balise.replace("has-background has-global-padding", "has-text-color has-background has-global-padding", 1) if "has-text-color" not in balise else balise
balise = balise.replace('style="background-color:#eef6e8;', 'style="color:#ffffff;background-color:#2f6b17;', 1)
t = t[:g] + balise + t[fin_balise:]
t = t.replace('<h2 class="wp-block-heading has-text-align-center">Nos engagements fondamentaux</h2>',
              '<h2 class="wp-block-heading has-text-align-center has-text-color" style="color:#ffffff">Nos engagements fondamentaux</h2>', 1)
# bloc « Nos challenges » supprimé
i = t.find('<div class="wp-block-group alignfull jp-challenges-accueil')
if i != -1:
    a, b = bloc_div(t, i)
    t = t[:a] + t[b:].lstrip("\n")
# Blog : les deux newsletters à la place des articles challenges, photo du sachet à la place de l'affiche
k = t.index(">Blog associatif</h2>")
u = t.index('<ul class="wp-block-latest-posts__list', k)
u = t.index(">", u) + 1
v = t.index("</ul>", u)


def li_blog(a, nouveau=False):
    cls = ' class="jp2-article-nouveau"' if nouveau else ""
    return (f'<li{cls}><a class="wp-block-latest-posts__post-title" href="{a["url"]}">{a["titre"]}</a>'
            f'<time class="wp-block-latest-posts__post-date" datetime="{DATE_ISO}">{DATE}</time>'
            f'<div class="wp-block-latest-posts__post-excerpt">{a["extrait"]} <a class="wp-block-latest-posts__read-more" href="{a["url"]}">Lire la suite</a></div></li>')


t = t[:u] + li_blog(ARTISTES, True) + li_blog(SACHETS) + t[v:]
t = re.sub(r'<figure class="wp-block-image size-large jp-affiche"><a href="[^"]*"><img alt="Affiche du Challenge[^>]*/></a></figure>',
           lambda m: f'<figure class="wp-block-image size-large jp-affiche"><a href="{SACHETS["url"]}">{PHOTO_OUVERT}</a></figure>', t, count=1)
ecrire(p, t)

# ---------- 4. FAQ ----------
p = PUB / "faq" / "index.html"
t = lire(p)
t = t.replace("Tout ce qu’il faut savoir sur l’association, nos actions, nos challenges et la façon de nous rejoindre.",
              "Tout ce qu’il faut savoir sur l’association, nos actions et la façon de nous rejoindre.")
t = t.replace('<h2 class="wp-block-heading jp-theme-faq">Nos actions et nos challenges</h2>', '<h2 class="wp-block-heading jp-theme-faq">Nos actions</h2>')
for question in ("C’est quoi, un challenge impossible ?", "Pourquoi se déguiser en lapin ?", "Quel est le prochain challenge ?"):
    t = re.sub(r'<details class="wp-block-details jp-question[^"]*"><summary>' + re.escape(question) + r"</summary>.*?</details>\s*", "", t, count=1, flags=re.S)
t = t.replace(" Les récits de nos challenges sont aussi publiés sur le blog.", "")
ecrire(p, t)

# ---------- 5. Vérification : plus aucun « challenge » ni « lapin » visible, hors légende des cartes et nouvelle page Planter ----------
for f in sorted(PUB.rglob("*.html")):
    x = lire(f)
    x = re.sub(r"<style.*?</style>", "", x, flags=re.S)
    x = re.sub(r'<script type="application/json" class="jp2-carte-data">.*?</script>', "", x, flags=re.S)
    x = x.replace("<b>Nos challenges</b> (pour dépasser nos limites ensemble)", "")
    x = x.replace('href="/challenges/"', "")
    reste = re.findall(r".{0,60}(?:challenge|lapin).{0,60}", x, flags=re.I)
    if reste:
        print(f.relative_to(PUB), reste[:4])
print("retouches appliquées")
