# 01 / HOME SECURITY — główne repozytorium projektu

**Oficjalny kod:** https://github.com/DominikSolorz/dominiksolorz.github.io  
**Gałąź robocza i źródłowa:** `main`  
**Publiczna aplikacja, panel, PWA, kanał aktualizacji:** https://dominiksolorz.github.io/kamera/  
**Osobna witryna informacyjna Vercel:** https://home-security-dominik-solorz.vercel.app

To repozytorium zawiera cały system monitoringu HOME SECURITY: aplikację Windows, kamerę/nagrania, panel na telefon, stronę informacyjną, połączenia, agenta systemowego, migracje bazy i mechanizm publikacji. Nie jest repozytorium LinkTalk i nie przechowuje jego wydań.

**Zacznij tutaj:** [Instrukcja HOME SECURITY od A do Z](docs/INSTRUKCJA-A-Z.md) obejmuje uruchomienie kamery, podgląd telefonu, konfigurację Neon oraz publikację i testy.

**Publiczne wydania, środowiska testowe i powrót:** [Mapa kanałów](docs/RELEASE-MAP.md#test-i-powrót-dla-każdego-kanału).

**Gdzie działa serwer i gdzie są bazy:** [Mapa infrastruktury: GitHub Pages, Cloudflare, Neon, Supabase](docs/INFRASTRUKTURA.md).

## Numerowany spis projektu

[**Otwórz numerowany katalog plików**](docs/KATALOG-PLIKOW.md). Numery służą do nawigacji. Spis wygenerowano 6 grudnia 2026 r. z drzewa tej gałęzi: obejmuje 1170 śledzonych plików, bez plików lokalnych lub zmian z innych gałęzi. Do pracy według kanału użyj [mapy źródeł](docs/REPO-MAP.md).

| Nr | Dział | Punkt wejścia |
| --- | --- | --- |
| 01 | Windows | [Kod programu, agent i instalator](aplikacja-desktopowa/README.md) |
| 02 | Telefon | [PWA i projekty mobilne](aplikacja-mobilna/README.md) |
| 03 | WWW | [Strona, szablony i hosting](strona-www/README.md) |
| 04 | Kamera, nagrania i czujniki | [Detekcja i czujniki: co działa](docs/INSTRUKCJA-A-Z.md#41-detekcja-i-czujniki) · [pliki kamery i nagrań](docs/KATALOG-PLIKOW.md#04-kamera-i-nagrania) |
| 05 | Konto i Neon | [Baza, logowanie i migracje](neon/README.md) |
| 06 | Testy i publikacja | [Mapa testów](tests/README.md) · [GitHub Actions](.github/workflows/README.md) |
| 07 | Wydania | [Wersje, instalatory i aktualizacje](docs/RELEASE-MAP.md) |
| 08 | Dokumentacja i projekt | [Instrukcje i materiały](docs/README.md) |
| 09 | Osobne i historyczne | [Starsze ścieżki i inne projekty](docs/KATALOG-PLIKOW.md#09-osobne-i-historyczne) |

Automaty GitHub mają ten sam podział w [.github/workflows/README.md](.github/workflows/README.md) i polskie prefiksy nazw w GitHub Actions.

## Dokąd wejść

| Chcę zmienić | Dokładny punkt wejścia |
| --- | --- |
| Stronę główną, ofertę, menu publiczne | `kamera/index.html`, `kamera/marketing.css`, `scripts/build-marketing.mjs` |
| Panel po zalogowaniu, uprawnienia i nagrania | `kamera/panel.html`, `kamera/app.js`, `kamera/auth.js` |
| Wygląd panelu (komputer, telefon/PWA, Windows) | `kamera/panel.css` — jedyny arkusz panelu; zasady w [docs/PANEL-CSS.md](docs/PANEL-CSS.md) |
| Widok na telefonie / PWA | `kamera/mobile.js`, `kamera/panel.css`, `kamera/sw.js` |
| Ekran PIN | `kamera/lock.js`, `kamera/access.js`, `kamera/account-security.mjs` |
| Odblokowanie Windows z telefonu | `kamera/remote-unlock-host.mjs`, `kamera/remote-unlock-phone.mjs`, `kamera/remote-unlock-protocol.mjs` |
| Windows: instalator, aktualizacje, uruchamianie | `desktop-client/Program.cs`, `desktop-client/installer/`, `.github/workflows/desktop-scheduled-release.yml` |
| Lokalny agent, nagrywanie i Dysk Google | `agent/`, `agent-client/`, `agent-contracts/`, `drive-sync/` |
| Stronę wyłącznie informacyjną Vercel | `hosting/public-site/`, `vercel.json` |
| Konto i sygnalizacja kamery w Neon | [neon/README.md](neon/README.md) · `kamera/neon-web-account.mjs` · `kamera/core/neon-signal-client.mjs` |
| Testy i publikację | `tests/`, `scripts/`, `.github/workflows/` |

**Krótkie nazwy zadań dla agentów:** [AGENT-SHORTCUTS.md](AGENT-SHORTCUTS.md).

**Pełna mapa:** [docs/REPO-MAP.md](docs/REPO-MAP.md). **Arkusz CSS panelu:** [docs/PANEL-CSS.md](docs/PANEL-CSS.md). **Wersje, adresy i proces publikacji:** [docs/RELEASE-MAP.md](docs/RELEASE-MAP.md). **Zasady dla Codexa i innych agentów:** [AGENTS.md](AGENTS.md).

## Ważne

`app.js` w katalogu głównym **nie jest** tym samym plikiem co `kamera/app.js`. Podawaj agentowi pełną ścieżkę, a nie tylko nazwę pliku. Nie przenoś ani nie zmieniaj nazw działających plików, instalatorów lub manifestów bez poprawienia wszystkich importów, ścieżek, konfiguracji i testów.

Repozytoria **02 / LinkTalk** i **03 / LinkTalk-Releases** są odrębne. Tutaj wersja Windows nie jest wersją PWA ani wersją informacyjnej witryny Vercel. Zajrzyj do mapy wydań przed publikacją.
