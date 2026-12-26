"""Prépare l'appli avant publication : liste des fichiers gardés hors connexion et numéro de version.

    python outils/appli.py            met à jour public/app/sw.js
    python outils/appli.py --verifier échoue si l'appli a changé sans relancer ce script

À relancer après chaque modification dans public/app/ : sans cela, les téléphones gardent l'ancienne version.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

PUB = Path(__file__).resolve().parent.parent / "public"
APP = PUB / "app"
POLICES = ["assets/fonts/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWu89U.woff2",
           "wp-content/themes/twentytwentyfive/assets/fonts/manrope/Manrope-VariableFont_wght.woff2"]
EXCLUS = {"sw.js", "img/partage.png"}


def liste():
    for f in sorted(APP.rglob("*")):
        rel = f.relative_to(APP).as_posix()
        if f.is_file() and rel not in EXCLUS and not rel.startswith("vendor/LICENSE"):
            yield ("/app/" if rel == "index.html" else f"/app/{rel}"), f
    for p in POLICES:
        yield "/" + p, PUB / p


def main():
    fichiers = list(liste())
    sw = APP / "sw.js"
    ancien = sw.read_text(encoding="utf-8")
    modele = re.sub(r"const (VERSION|FICHIERS) = .*;", "", ancien)
    h = hashlib.sha256(modele.replace("\r\n", "\n").encode())
    for url, f in fichiers:
        h.update(url.encode())
        octets = f.read_bytes()
        # Les fins de ligne peuvent changer entre Windows et Linux : elles ne comptent pas.
        h.update(octets if f.suffix in {".png", ".woff2"} else octets.replace(b"\r\n", b"\n"))
    nouveau = re.sub(r"const VERSION = .*;", f"const VERSION = '{h.hexdigest()[:10]}';", ancien)
    nouveau = re.sub(r"const FICHIERS = .*;", lambda _: f"const FICHIERS = {json.dumps([u for u, _ in fichiers])};", nouveau)
    if "--verifier" in sys.argv:
        if nouveau != ancien:
            sys.exit("L'appli a changé : lance python outils/appli.py")
        print("Appli à jour.")
        return
    sw.write_text(nouveau, encoding="utf-8", newline="\n")
    print(f"{len(fichiers)} fichiers gardés hors connexion.")


if __name__ == "__main__":
    main()
