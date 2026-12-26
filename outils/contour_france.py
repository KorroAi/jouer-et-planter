"""Fabrique public/app/js/france.js, le fond de carte dessiné de l'appli (contour et départements simplifiés).

    python outils/contour_france.py departements.geojson

Source : https://github.com/gregoiredavid/france-geojson (departements-version-simplifiee.geojson),
d'après les données ouvertes de l'IGN et de l'INSEE. À relancer seulement si on veut un autre niveau de détail.
"""
import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

DETAIL = 0.014  # degrés


def alleger(p, e=DETAIL):
    if len(p) < 3:
        return p
    (x1, y1), (x2, y2) = p[0], p[-1]
    longueur, loin, k = math.hypot(x2 - x1, y2 - y1), 0, 0
    for i in range(1, len(p) - 1):
        x, y = p[i]
        d = abs((y2 - y1) * x - (x2 - x1) * y + x2 * y1 - y2 * x1) / longueur if longueur else math.hypot(x - x1, y - y1)
        if d > loin:
            loin, k = d, i
    return alleger(p[: k + 1], e)[:-1] + alleger(p[k:], e) if loin > e else [p[0], p[-1]]


def main():
    boucles, voisins = [], defaultdict(set)
    for f in json.load(open(sys.argv[1], encoding="utf-8"))["features"]:
        g = f["geometry"]
        for poly in [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]:
            r = [tuple(round(c, 5) for c in q) for q in poly[0]]
            boucles.append(r[:-1])
            for a, b in zip(r, r[1:]):
                voisins[a].add(b)
                voisins[b].add(a)
    noeuds = {q for q, v in voisins.items() if len(v) > 2}
    arcs, iles = Counter(), []
    for r in boucles:
        n = [i for i, q in enumerate(r) if q in noeuds]
        if not n:
            if max(abs(q[0] - r[0][0]) + abs(q[1] - r[0][1]) for q in r) > 0.12:
                m = len(r) // 2
                iles.append(alleger(r[: m + 1])[:-1] + alleger(r[m:] + r[:1]))
            continue
        r = r[n[0]:] + r[: n[0]]
        coupes = [i for i, q in enumerate(r) if q in noeuds] + [len(r)]
        r = r + r[:1]
        for a, b in zip(coupes, coupes[1:]):
            s = r[a: b + 1]
            arcs[tuple(s if s[0] < s[-1] else s[::-1])] += 1
    bord = [alleger(list(a)) for a, v in arcs.items() if v == 1]
    limites = [alleger(list(a)) for a, v in arcs.items() if v > 1]
    contours = iles
    while bord:
        c = bord.pop()
        while c[0] != c[-1]:
            for i, a in enumerate(bord):
                if c[-1] in (a[0], a[-1]):
                    bord.pop(i)
                    c += (a if a[0] == c[-1] else a[::-1])[1:]
                    break
            else:
                break
        contours.append(c)

    def texte(p):
        x = y = 0
        sortie = []
        for lng, lat in p:
            a, b = round(lng * 100), round(lat * 100)
            if (a, b) != (x, y):
                sortie.append(f"{a - x},{b - y}")
                x, y = a, b
        return " ".join(sortie)

    js = ("// Fait par outils/contour_france.py (données ouvertes IGN et INSEE). Ne pas modifier à la main.\n"
          "const lire = (t) => t.split('|').map((l) => { let x = 0, y = 0; return l.split(' ').map((p) => { const [a, b] = p.split(','); x += +a; y += +b; return [y / 100, x / 100]; }); });\n"
          f"/** Listes de points [latitude, longitude]. */\nexport const CONTOUR = lire('{'|'.join(map(texte, contours))}');\n"
          f"export const LIMITES = lire('{'|'.join(map(texte, limites))}');\n")
    (Path(__file__).resolve().parent.parent / "public/app/js/france.js").write_text(js, encoding="utf-8", newline="\n")
    print(len(contours), "contours,", len(limites), "limites,", len(js), "caractères")


if __name__ == "__main__":
    main()
