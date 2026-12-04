#!/usr/bin/env python3
"""Regenerate docs/KATALOG-PLIKOW.md from Git's tracked paths (Python 3)."""

import argparse
from collections import defaultdict
import json
from pathlib import Path, PurePosixPath
import subprocess
from urllib.parse import quote

OUTPUT = "docs/KATALOG-PLIKOW.md"
GENERATOR = "scripts/catalog-files.py"
AREAS = {
    "01": ("Windows", "Aplikacja zainstalowana, agent, konfiguracja i instalator."),
    "02": ("Telefon", "PWA i natywne projekty mobilne. Urządzenia odbierają podgląd."),
    "03": ("WWW", "Publiczne strony, szablony, pliki graficzne i wersja Vercel."),
    "04": ("Kamera i nagrania", "Panel, obraz, dźwięk, detekcja, siatka i pliki nagrań."),
    "05": ("Konto i Neon", "Dostęp, PIN, uwierzytelnianie i migracje."),
    "06": ("Testy i publikacja", "Testy, automaty GitHub i skrypty utrzymaniowe."),
    "07": ("Wydania", "Manifesty, instalatory oraz paczki aktualizacji, także starsze."),
    "08": ("Dokumentacja i projekt", "Instrukcje, dokumentacja, makiety i zrzuty ekranów."),
    "09": ("Osobne i historyczne", "Inne projekty lub ścieżki zgodności; nie zastępują bieżącej aplikacji."),
}
KNOWN = {
    "README.md": "Strona startowa repozytorium i numerowany spis działów.",
    "docs/README.md": "Punkt wejścia do dokumentacji.",
    OUTPUT: "Numerowany spis wszystkich śledzonych plików.",
    GENERATOR: "Generator katalogu plików na podstawie listy Git.",
    "docs/INSTRUKCJA-A-Z.md": "Kroki uruchomienia, konfiguracji i publikacji.",
    "docs/REPO-MAP.md": "Wskazuje, które źródła należy edytować.",
    "desktop-client/Program.cs": "Okno Windows, WebView2 i aktualizator.",
    "desktop-client/BundledPanel.cs": "Obsługuje panel dołączany do aplikacji Windows.",
    "kamera/desktop.js": "Układ pulpitu, lewe menu i widoki aplikacji Windows.",
    "kamera/mobile.js": "Nawigacja i obsługa panelu na telefonie.",
    "kamera/sw.js": "Service worker: przechowywanie zasobów i aktualizacja PWA.",
    "kamera/manifest.webmanifest": "Definicja instalacji PWA na telefonie.",
    "kamera/panel.html": "Prywatny panel kamery po odblokowaniu.",
    "kamera/panel.css": "Główny arkusz stylów prywatnego panelu.",
    "kamera/detect.js": "Detekcja zmian obrazu i głośnego dźwięku.",
    "kamera/app.js": "Sterowanie kamerą, transmisją, nagrywaniem i zdarzeniami.",
    "kamera/neon-web-account.mjs": "Wybór konta właściciela w Neon i dostęp do API.",
    "kamera/core/neon-signal-client.mjs": "Sygnalizacja połączenia kamery przez Neon.",
    "kamera/face-local/face-overlay.mjs": "Siatka twarzy i liczniki na lokalnym podglądzie.",
    "kamera/desktop-update.json": "Publiczny manifest aktualizacji Windows z sumami plików.",
    "kamera/version.json": "Numer publicznego panelu i PWA.",
    "kamera/android-update.json": "Metadane kanału Android; nie dowodzą publikacji w sklepie.",
    "hosting/public-site/release.json": "Niezależna wersja informacyjnej witryny Vercel.",
    "design/marketing/pobierz.html": "Szablon, który należy edytować przy zmianie strony Pobierz.",
    "kamera/pobierz.html": "Publiczna, generowana strona z linkami do pobrania.",
    ".github/workflows/pages.yml": "Weryfikuje i publikuje stronę GitHub Pages.",
    ".github/workflows/desktop-scheduled-release.yml": "Buduje, sprawdza i publikuje wydania Windows.",
    "app.js": "Skrypt w korzeniu repozytorium; nie jest plikiem kamera/app.js.",
}
PUBLIC = {
    "index.html","dla-firm.html","dokumenty.html","galeria.html","jak-dziala.html",
    "kontakt.html","mozliwosci.html","o-systemie.html","plany.html","pobierz.html",
    "polityka-prywatnosci.html","pomoc.html","prezentacja.html","pytania.html",
    "regulamin.html","rodo.html","sitemap.xml","usun-konto.html","wymagania.html",
    "zasady-korzystania.html","stan-projektu.html","przygotowanie.html","instrukcja.html",
}
AUTH = ("access.", "account-", "auth", "desktop-auth", "desktop-neon-auth",
        "desktop-oauth", "lock.", "neon-web-", "pin.", "remote-unlock-")


def classify(path):
    name = PurePosixPath(path).name
    if path.startswith(("supabase/", "nextup")):
        return ("09", "Zgodność ze starszym Supabase." if path.startswith("supabase/") else "Osobny projekt NextUp.")
    if path.startswith(("kamera/downloads/", "kamera/updates/")) or path in {
        "kamera/desktop-update.json", "kamera/android-update.json", "kamera/version.json", "hosting/public-site/release.json",
    }:
        if path.startswith("kamera/downloads/"):
            return ("07", "Plik dystrybucyjny w publicznym katalogu pobierania.")
        if path.startswith("kamera/updates/"):
            return ("07", "Paczka aktualizacji lub powrotu do wcześniejszego wydania.")
        return ("07", "Metadane wydania.")
    if path.startswith(("tests/", "kamera/tests/", ".github/workflows/", "scripts/", "agent-tests/")):
        return ("06", "Workflow GitHub Actions." if name.endswith((".yml", ".yaml")) else "Test lub zasób używany przez testy." if "/tests/" in "/" + path or path.startswith("agent-tests/") else "Skrypt utrzymaniowy lub dokumentacja testów.")
    if path.startswith("neon/") or path.startswith("kamera/") and (name.startswith(AUTH) or name == "neon-signal-client.mjs"):
        return ("05", "Migracja Neon." if name.endswith(".sql") else "Obsługa konta, dostępu lub połączeń Neon.")
    if path.startswith(("docs/", "design/", "aplikacja-desktopowa/", "aplikacja-mobilna/", "strona-www/")) and not path.startswith("design/marketing/") or name.endswith(".md") and not "/" in path:
        return ("08", "Dokumentacja / indeks." if name.endswith(".md") else "Makieta, raport lub materiał do dokumentacji.")
    if path.startswith(("desktop-client/", "agent/", "agent-client/", "agent-contracts/", "drive-sync/")) or name in {"desktop.js","desktop-update-presentation.mjs","kamera-autostart.vbs","kamera-instaluj.bat"}:
        return ("01", "Plik aplikacji Windows, agenta lub synchronizacji.")
    if path.startswith("native-mobile/") or path.startswith("kamera/") and (name.startswith(("mobile", "android-install")) or name in {"sw.js","manifest.webmanifest"}):
        return ("02", "Kod mobilny lub zasób PWA.")
    if (path.startswith(("design/marketing/", "hosting/", "kamera/blog/")) or path.startswith("kamera/") and (name in PUBLIC or name.startswith(("marketing-", "gallery-", "public-entry"))) or name in {"vercel.json","index.html",".nojekyll","robots.txt","pages-ready.txt"}):
        return ("03", "Szablon marketingowy lub zasób generatora." if path.startswith("design/marketing/") else "Strona publiczna, jej zasób lub konfiguracja hostingu.")
    if path.startswith("kamera/"):
        if path.startswith("kamera/assets/") or path.startswith("kamera/icons/"):
            return ("04", "Grafika lub ikona używana przez interfejs.")
        if path.startswith("kamera/vendor/"):
            return ("04", "Biblioteka dostarczana razem z panelem.")
        if path.startswith("kamera/face-local/"):
            return ("04", "Lokalna analiza twarzy lub plik modelu.")
        if name.startswith(("rec", "dvr", "diskstore", "local-retention", "close-recording")):
            return ("04", "Kod zapisu, archiwum lub odtwarzania nagrań.")
        if name.startswith(("audio", "noise-gate")) or "worklet" in name:
            return ("04", "Kod przetwarzania dźwięku.")
        return ("04", "Plik panelu, podglądu lub obsługi urządzenia.")
    if path.startswith("browser-") or name.endswith(("-report.json", ".png")):
        return ("08", "Raport lub zrzut ekranu z weryfikacji.")
    if path == ".gitignore":
        return ("06", "Reguły ignorowania lokalnych i generowanych plików.")
    return ("09", "Plik w korzeniu repozytorium, odrębny od panelu kamera/.")


def render(paths):
    groups = defaultdict(list)
    for path in sorted(set(paths), key=lambda x: (x.casefold(), x)):
        area, fallback = classify(path)
        groups[area].append((path, KNOWN.get(path, fallback)))
    rows = [
        "# Numerowany katalog plików HOME SECURITY", "",
        f"**{sum(map(len, groups.values()))} plików śledzonych przez Git.** Każdy ma numer, dokładną nazwę i opis. Numery są do nawigacji, nie zmieniają nazw ani adresów. Opis konkretnego pliku podano tam, gdzie jest znany; pozostałe opisano według ich roli w katalogu.", "",
        "Nie ma tu lokalnych plików poza Git. Sekcja 09 oddziela starsze ścieżki i inne projekty. Starsze instalatory w 07 nie są rekomendacją instalowania starej wersji.", "",
        "Aby odświeżyć katalog po zmianie listy plików, dodaj nowe pliki do indeksu Git i w katalogu projektu uruchom: `python3 scripts/catalog-files.py`.", "",
        "## Spis działów", "",
        "| Nr | Dział | Pliki |", "| --- | --- | ---: |",
    ]
    for n, (label, _) in AREAS.items():
        anchor = label.lower().replace(" ", "-")
        rows.append(f"| {n} | [{label}](#{n}-{anchor}) | {len(groups[n])} |")
    for n, (label, hint) in AREAS.items():
        rows += ["", f"## {n} {label}", "", hint, "", "| Numer | Plik | Przeznaczenie |", "| --- | --- | --- |"]
        for i, (path, note) in enumerate(groups[n], 1):
            shown = path.replace("|", "&#124;")
            rows.append(f"| {n}.{i:03d} | [`{shown}`](../{quote(path, safe='/')}) | {note} |")
    return "\n".join(rows) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tree", type=Path, help="Użyj pełnej odpowiedzi GitHub Trees API zamiast Git")
    parser.add_argument("--output", type=Path, default=Path(OUTPUT))
    args = parser.parse_args()
    if args.tree:
        tree = json.loads(args.tree.read_text(encoding="utf-8"))
        if tree.get("truncated"):
            parser.error("Pobrane drzewo jest niepełne.")
        paths = [entry["path"] for entry in tree["tree"] if entry["type"] != "tree"]
        paths.extend((OUTPUT, GENERATOR))
    else:
        paths = [p for p in subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0") if p]
    args.output.write_text(render(paths), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
