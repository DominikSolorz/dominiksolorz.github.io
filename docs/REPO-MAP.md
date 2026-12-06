# Mapa plików HOME SECURITY (repo 01)

Obowiązują pełne ścieżki od katalogu głównego. Ten dokument opisuje przeznaczenie, a nie przenosi plików. Ścieżki wykonywalne zachowujemy dla istniejących adresów i automatycznych aktualizacji.

| Obszar | Pliki / katalogi | Modyfikować przy |
| --- | --- | --- |
| Oficjalny publiczny HOME SECURITY | `kamera/index.html`, `kamera/o-systemie.html`, `kamera/pobierz.html`, `kamera/kontakt.html`, `kamera/pomoc.html`, `kamera/marketing*.css`, `kamera/marketing*.mjs` | teksty, układ publicznych podstron, stopka, menu, pobieranie |
| Generator publicznej strony | `scripts/build-marketing.mjs`, `scripts/harden-public-pages.mjs`, `scripts/verify-live-marketing.mjs` | wspólne zmiany na wielu generowanych stronach |
| Panel właściciela | `kamera/panel.html`, `kamera/app.js`, `kamera/panel.css` (jedyny arkusz panelu, [PANEL-CSS.md](PANEL-CSS.md)) | nawigacja po zalogowaniu, kamery, sterowanie, integracja UI |
| Telefon / PWA | `kamera/mobile.js`, sekcje telefonu w `kamera/panel.css`, `kamera/manifest.webmanifest`, `kamera/sw.js` | widok mobilny, krajobraz, cache, powiadomienie o aktualizacji |
| Uwierzytelnianie | `kamera/auth.js`, `kamera/lock.js`, `kamera/pin.js`, `kamera/access.js`, `kamera/account-security.mjs` | konto, lokalny PIN, ekran blokady |
| Zdalne odblokowanie | `kamera/remote-unlock-host.mjs`, `kamera/remote-unlock-phone.mjs`, `kamera/remote-unlock-crypto.mjs`, `kamera/remote-unlock-protocol.mjs`, `kamera/remote-unlock-device-store.mjs` | parowanie, dowód PIN, zaufane urządzenia |
| Detekcja z kamery i mikrofonu | [kamera/detect.js](../kamera/detect.js), [kamera/panel.html](../kamera/panel.html) | wykrywanie ruchu obrazu, głośnego dźwięku i czułość; nie sterowniki czujników zewnętrznych |
| Nagrywanie i archiwum | `kamera/recording-*.mjs`, `kamera/recstore.js`, `kamera/recproto.js`, `kamera/dvr-ui.js`, `kamera/recording-storage.mjs` | fragmenty nagrań, odzyskiwanie i odtwarzanie |
| Desktop Windows | `desktop-client/Program.cs`, `desktop-client/HomeSecurityDesktop.csproj`, `desktop-client/BundledPanel.cs`, `desktop-client/installer/` | okno WinForms/WebView2, instalacja, aktualizacje |
| Agent komputera i komunikacja | `agent/`, `agent-client/`, `agent-contracts/`, `agent-tests/` | lokalne zadania i nagrywanie, kontrakty IPC |
| Google Drive | `drive-sync/`, `agent/DriveUploadQueue.cs`, `agent/GoogleDriveApi.cs` | synchronizacja nagrań i uprawnienia |
| Android APK | `native-mobile/android/`, `.github/workflows/android-release.yml` | projekt natywny i podpisany pakiet wydania |
| iPhone/iPad | `kamera/panel.html`, `kamera/mobile.js`, `kamera/manifest.webmanifest`, `kamera/sw.js` | kanał WWW/PWA. Kod w `native-mobile/ios/` jest odrębnym prototypem |
| Neon: baza konta i sygnalizacja | [migracje Neon](../neon/migrations) i [kolejność odtwarzania](../neon/README.md), `kamera/neon-web-account.mjs`, `kamera/core/neon-signal-client.mjs` | schemat konta, uwierzytelnianie właściciela i sygnalizacja |
| Supabase: zgodność historyczna | `supabase/migrations/`, `supabase/functions/` | tylko utrzymanie starszej ścieżki, nie podstawowe wdrożenie Neon |
| Osobna witryna informacyjna Vercel | `hosting/public-site/`, `vercel.json` | tylko statyczna publiczna prezentacja |
| Publikacja i testy | `.github/workflows/`, `scripts/`, `tests/`, `kamera/tests/` | walidacja, wydania, CI |
| Dokumentacja i projekty | `docs/`, `design/` | opisy, koncepcje, plany i zrzuty |
| Inny projekt we wspólnym historycznym drzewie | `nextup/`, `nextup-import.html`, `nextup-base44.html` | NIE edytować podczas prac nad kamerą bez osobnego zlecenia |

## Źródło, wynik generatora i pliki publiczne

| Kategoria | Gdzie szukać | Zasada |
| --- | --- | --- |
| Szablony marketingowe | `design/marketing/`, np. [Pobierz](../design/marketing/pobierz.html) | Zmieniaj tutaj, następnie uruchom generator. |
| Publiczny wynik strony | `kamera/pobierz.html` i inne strony `/kamera/` | Zachowaj istniejące adresy. Nie poprawiaj tylko wyniku generatora. |
| Źródła aplikacji | `desktop-client/`, `kamera/`, `agent/`, `neon/` | Jedno źródło. Katalogi `aplikacja-desktopowa/`, `aplikacja-mobilna/` i `strona-www/` są drogowskazami. |
| Paczki instalatora i aktualizacji | `kamera/downloads/`, `kamera/updates/` | Tworzy je workflow. Nie przenoś ich przy porządkowaniu. |
| Testy i dokumentacja | [tests/](../tests/README.md), [docs/](README.md) | Trzymaj instrukcje i testy osobno od kodu publikowanego na stronie. |

**Aktualny indeks kanałów:** odsyłacze poniżej prowadzą do materiałów utrzymywanych dla danego kanału, niezależnie od daty wygenerowania pełnego katalogu.

- **WWW / iPhone i PWA:** [proces budowania i publikacji Pages](../.github/workflows/pages.yml), [manifest przeglądarkowy PWA](../kamera/manifest.webmanifest).
- **Windows:** [wydanie EXE i ZIP](../.github/workflows/desktop-scheduled-release.yml), [manifest aktualizatora](../kamera/desktop-update.json).
- **Android:** [wydanie podpisanego APK](../.github/workflows/android-release.yml), [manifest APK](../kamera/android-update.json).
- **Vercel / Cloudflare:** [instrukcja budowania witryny Vercel](../hosting/public-site/README.md), [plan i granice kopii Cloudflare](INFRASTRUKTURA.md#3-jeśli-cloudflare-ma-przejąć-serwer).
- **Neon / Supabase:** [kolejność migracji Neon](../neon/README.md), [starsze migracje Supabase](../supabase/migrations).

Mapy uzupełniają się: [katalog plików](KATALOG-PLIKOW.md) daje dokładną ścieżkę, [mapa wydań](RELEASE-MAP.md) wskazuje proces budowy, test, publiczny numer i powrót, a [mapa infrastruktury](INFRASTRUKTURA.md) odróżnia publiczną stronę od usług kont i podglądu Cloudflare.

## Własne nazwy a kolizje

- `/app.js` ≠ `/kamera/app.js`; `/index.html` ≠ `/kamera/index.html` ≠ `/nextup/index.html`.
- `/kamera/desktop-update.json` to manifest aktualizacji zainstalowanego Windows. `/kamera/version.json` dotyczy web/PWA. `/hosting/public-site/release.json` dotyczy osobnej witryny Vercel.
- `/kamera/downloads/*.exe` oznacza instalatory. `/kamera/updates/*.zip` oznacza pakiety wymiany i rollbacku. Nie zmieniaj ich nazw po opublikowaniu.
- `/kamera/marketing.css` steruje stroną publiczną; `/kamera/panel.css` steruje panelem użytkownika; `/kamera/style.css` już tylko dokumentami i `nagrania.html`. Łączenie ich bez audytu może zepsuć PIN lub kamerę.

## Jak zlecać zmiany agentowi

Najlepszy wzór: „Repo: `DominikSolorz/dominiksolorz.github.io`; gałąź bazowa: `main`; plik: `kamera/mobile.js`; cel: …; zachowaj: PIN, DVR, nagrywanie; przetestuj: …; wynik: PR i potwierdzone wdrożenie”. Jeśli nie znasz pliku, wybierz obszar z powyższej tabeli; nie pozwalaj agentowi zgadywać repozytorium.
