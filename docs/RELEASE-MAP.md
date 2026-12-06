# Mapa wydań i adresów HOME SECURITY

Aktualne numery odczytuj z publicznych manifestów i porównuj z faktycznym linkiem na stronie. [Oficjalne Pobierz na GitHub Pages](https://dominiksolorz.github.io/kamera/pobierz.html) to punkt startowy dla Windows, Androida oraz panelu w przeglądarce.

| Co jest wydawane | Gdzie jest prawda o wersji | Źródło / pipeline | Dostęp publiczny |
| --- | --- | --- | --- |
| HOME SECURITY na Windows | `kamera/desktop-update.json` i `desktop-client/Program.cs` | `.github/workflows/desktop-scheduled-release.yml`, `scripts/desktop-release.mjs` | `kamera/pobierz.html`, `kamera/downloads/HOME-SECURITY-Desktop-Setup-<wersja>.exe` |
| ZIP natywnej aktualizacji / rollback | `kamera/desktop-update.json` (`packageUrl`, `sha256`) | wyżej wskazany pipeline | `kamera/updates/HomeSecurityDesktop-<wersja>-win-x64.zip` |
| Prywatny panel + PWA na telefon | `kamera/version.json`; odpowiadające odniesienia w `kamera/panel.html`, `kamera/sw.js`, `kamera/app.js` | `.github/workflows/pages.yml` | https://dominiksolorz.github.io/kamera/panel.html |
| Natywny APK Android | `versionName`, `versionCode`, SHA-256 i certyfikat w [publicznym manifeście Android](https://dominiksolorz.github.io/kamera/android-update.json) | `native-mobile/android/` → [GitHub Actions Android](../.github/workflows/android-release.yml): testy jednostkowe, lint, podpisanie, weryfikacja i próba aktualizacji | [GitHub Releases](https://github.com/DominikSolorz/dominiksolorz.github.io/releases). Do konta Neon użyj panelu WWW, dopóki bieżący podpisany APK nie ma potwierdzonej obsługi tego logowania. |
| Publiczne podstrony w GitHub Pages | SHA wdrożenia w Pages; numer `kamera/version.json` dotyczy panelu/PWA, nie każdej zmiany treści WWW | szablony `design/marketing/`, `scripts/build-marketing.mjs`, `.github/workflows/pages.yml` | https://dominiksolorz.github.io/kamera/ |
| Osobna kopia publicznej witryny Vercel | `hosting/public-site/release.json` i identyfikator wdrożenia Vercel | `hosting/public-site/vercel-build.mjs`, `vercel.json` | https://home-security-dominik-solorz.vercel.app |
| Neon: konto i sygnalizacja | SHA źródła i lista migracji rzeczywiście zastosowanych na wskazanej gałęzi bazy; bez wspólnego numeru z aplikacją | [Migracje Neon](../neon/README.md), klient konta i sygnalizacji | Oddzielna baza; użytkownik wchodzi przez panel WWW, nie przez adres bazy. |
| Supabase: ścieżka starsza | SHA źródła, historia zastosowanych migracji i wersje faktycznie wdrożonych funkcji | [Migracje Supabase](../supabase/migrations), [funkcje](../supabase/functions) | Wyłącznie dla istniejących integracji zgodności; nie zastępuje Neon. |

## Gdzie sprawdzić wdrożenia i ich stan

| Kanał | Kiedy startuje | Gdzie sprawdzić wynik |
| --- | --- | --- |
| **WWW / panel / PWA – produkcja** | Push do `main` lub ręczne uruchomienie `pages.yml`. | [GitHub Actions – Pages](https://github.com/DominikSolorz/dominiksolorz.github.io/actions/workflows/pages.yml): dla właściwego commita sprawdź `verify-frontend`, `verify-desktop` i `deploy`. Następnie sprawdź publiczny adres; samo scalone PR nie wystarczy. |
| **Windows – stabilne wydanie** | Zmiana plików aplikacji na `main`, harmonogram lub uruchomienie ręczne. Brak zmian w pakiecie nie tworzy duplikatu. | [GitHub Actions – Windows](https://github.com/DominikSolorz/dominiksolorz.github.io/actions/workflows/desktop-scheduled-release.yml): zbudowanie, test instalatora i startu, publikacja oraz potwierdzenie publicznego EXE i ZIP. Dostępność pliku nie oznacza instalacji na urządzeniu. |
| **Android – podpisany APK** | Zmiana ścieżek Androida na `main` lub uruchomienie ręczne. | [GitHub Actions – Android](https://github.com/DominikSolorz/dominiksolorz.github.io/actions/workflows/android-release.yml) → [Releases](https://github.com/DominikSolorz/dominiksolorz.github.io/releases) → publiczny manifest i pobieranie. Paczki debug, emulator i prywatne podglądy nie są kanałem produkcyjnym. |
| **Podglądy** | Osobne workflow testowe lub integracja Vercel z PR. | [Wykaz workflow](../.github/workflows/README.md). Podgląd nie podmienia publicznego wydania. Dla iPhone'a publiczny kanał opisany tutaj to WWW/PWA, nie dystrybucja podpisanego IPA. |
| **Vercel – kopia informacyjna** | Integracja Vercel z repozytorium. | Sprawdź stan i log budowania w Vercel oraz treść pod publicznym adresem. Błąd kopii nie oznacza nieudanego wdrożenia GitHub Pages. |
| **Cloudflare – plan** | Brak produkcyjnego workflow w tym repozytorium. | [Mapa infrastruktury](INFRASTRUKTURA.md#3-jeśli-cloudflare-ma-przejąć-serwer). Najpierw osobny podgląd; żadnego przełączania produkcji na podstawie samego PR. |
| **Neon / Supabase – migracje** | Zmiany SQL są osobne od publikacji strony i aplikacji. | [Neon](../neon/README.md) i [Supabase](../supabase/migrations). Sprawdź środowisko i wynik migracji; nie ponawiaj na produkcji tylko dlatego, że WWW lub kopia Vercel nie wstała. |

Czytaj statusy w tej kolejności: **kod scalony → testy i budowa → udane wdrożenie → adres lub plik faktycznie publiczny → instalacja albo logowanie na urządzeniu**. Przy błędzie zachowaj numer uruchomienia, commit i ostatni nieudany etap. Nie usuwaj działającego wdrożenia ani pakietu używanego do powrotu.

## Test i powrót dla każdego kanału

| Kanał | Środowisko testowe | Powrót |
| --- | --- | --- |
| WWW | Generator i testy w GitHub Actions, potem izolowana kopia Cloudflare. | Cofnij konkretną zmianę na `main` i przeprowadź cykl Pages. Potwierdź stronę po wdrożeniu. |
| Panel i iPhone/PWA | Panel w przeglądarce oraz Safari na fizycznym iPhonie. Sprawdź logowanie, PIN, odbiór i aktualizację service workera. | Wdróż przywrócony kod Pages, a następnie sprawdź wersję i odświeżenie cache na urządzeniu. |
| Windows | GitHub Actions z instalacją testową oraz osobne urządzenie Windows bez aktywnego nagrywania. | Użyj zweryfikowanego poprzedniego pakietu zgodnie z [polityką aktualizacji](UPDATE-POLICY.md). Zachowaj istniejące EXE i ZIP. |
| Android APK | Emulator do testów interfejsu oraz fizyczny Android do aktualizacji, Google i PIN-u. | Przy regresji wydaj poprawioną paczkę z wyższym numerem kompilacji, podpisaną tym samym kluczem. Starszy APK może nie zainstalować się na nowszej wersji. |
| Vercel | Podgląd z integracji GitHub i osobna kontrola publicznej prezentacji. | Przywróć poprzednie sprawdzone wdrożenie kopii w Vercel. |
| Neon | Oddzielna gałąź testowa z danymi testowymi: przećwicz migracje w kolejności z instrukcji i sprawdź Google/PIN, uprawnienia i sygnalizację. | Przed migracją ustal punkt odtworzenia. Przy regresji najpierw sprawdź zgodność poprzedniego klienta ze schematem; naprawę SQL lub odtworzenie przećwicz na osobnej gałęzi. Nie uruchamiaj automatycznie operacji usuwających dane. |
| Supabase | Oddzielne środowisko testowe ze starszą ścieżką logowania i testowymi funkcjami kontaktu/pomocy; bez wysyłania do prawdziwych odbiorców. | Zachowaj ostatnią działającą wersję funkcji i punkt odtworzenia bazy. Powrót funkcji i powrót schematu to osobne decyzje; awaria Neon nie uzasadnia przepięcia produkcji na Supabase. |
| Cloudflare | Oddzielna [kopia publicznych podstron](https://home-security-preview.pages.dev/kamera/). | Przywróć poprzednie wdrożenie kopii w Cloudflare. Kanał publiczny GitHub Pages działa pod osobnym adresem. |

## Co jest testem, a co produkcją

- Makieta, emulator, podpisany artefakt z testu ani adres Preview nie zastępują publicznego wydania. Podpis potwierdza pochodzenie pakietu, ale nie logowanie ani działanie kamery.
- Przy prywatnym panelu za dowód działania uznaj dopiero test na właściwym urządzeniu: Google → PIN → odbiór obrazu z Windows w innej sieci → odtworzenie nagrania z właściwymi uprawnieniami. Sprawdź równolegle, że licznik REC na Windows biegnie i że odbiornik nie przejął roli nadajnika. Brak takiego testu zapisuj jako „niepotwierdzone”, także po publikacji.
- Do protokołu wpisz datę, kanał, commit lub ID wdrożenia, wersję lub wykaz migracji, zakres testu i ostatnią sprawdzoną wersję do przywrócenia. Nie wpisuj PIN-ów, kluczy ani danych testowanych osób.

## Jak potwierdzić publikację

1. **Windows:** porównaj [manifest aktualizacji](https://dominiksolorz.github.io/kamera/desktop-update.json) z linkiem EXE na stronie Pobierz. Sprawdź pobranie obu plików (EXE i ZIP) i ich SHA-256 z manifestu.
2. **Panel/PWA:** odczytaj [publiczną wersję](https://dominiksolorz.github.io/kamera/version.json) i otwórz [panel Neon](https://dominiksolorz.github.io/kamera/panel.html?konto=neon&panel=owner). Instalacja PWA nie jest wymagana do korzystania z panelu.
3. **Android:** porównaj numer, SHA-256 i certyfikat podpisu APK z manifestem; sprawdź, czy paczka faktycznie obsługuje konto Neon. Podpis APK sam w sobie nie potwierdza zgodności z Neon.
4. **Vercel:** sprawdź [publiczną stronę Pobierz](https://home-security-dominik-solorz.vercel.app/kamera/pobierz.html), nie tylko stan wdrożenia. Jeśli pokazuje starszy EXE, aktualny pobierz z GitHub Pages.

## Podstawowe zasady

1. `main` zawiera kod i wersje zatwierdzone w repozytorium. Nie każdy commit jest instalatorem użytkownika.
2. Automatyczne tworzenie natywnego wydania i sprawdzanie dostępności przez zainstalowany program to dwie osobne rzeczy. Workflow może być uruchamiany cyklicznie, lecz Windows sprawdza manifest przy starcie, co 10 minut i po aktywacji okna.
3. Użytkownik wybiera „Zaktualizuj”. Pakiet jest pobierany i sprawdzany (SHA-256), przed ręczną instalacją EXE zakończ nagrywanie i zamknij program. Stabilny instalator nie zamyka sam działającego HOME SECURITY.
4. Nie kasuj nieużywanych na pierwszy rzut oka plików archiwalnych ZIP/EXE. Mogą być potrzebne do powrotu do poprzedniej wersji.
5. PWA i instalator mają różne numery. Aktualizacja plików PWA **nie dowodzi**, że na komputerze zainstalowano najnowszą wersję EXE.
6. Vercel służy tylko publicznej prezentacji. Nie jest automatycznie takim samym wdrożeniem jak GitHub Pages; prywatne konta i kamery nie są kopiowane na Vercel.
7. Po każdym wdrożeniu sprawdź faktyczny adres, wersję oraz testy CI; nie utożsamiaj stanu `merged` z `READY` ani instalacją fizyczną.

Zobacz także [UPDATE-POLICY.md](UPDATE-POLICY.md) i [AUTOMATIC-INSTALLER-RELEASES.md](AUTOMATIC-INSTALLER-RELEASES.md).

## Repozytoria niezwiązane z wydaniami HOME SECURITY

- `DominikSolorz/LinkTalk`: osobny produkt, kod aplikacji afiliacyjnej.
- `DominikSolorz/LinkTalk-Releases`: publiczne pliki Android LinkTalk, nie instalatory HOME SECURITY Windows.