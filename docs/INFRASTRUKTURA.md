# HOME SECURITY: mapa infrastruktury

Stan sprawdzenia: **6 grudnia 2026 r.** Ta mapa opisuje aktualny układ i osobno plan dla Cloudflare. **Nie przełączono produkcji na Cloudflare:** publiczny adres GitHub Pages, adresy logowania, kanały instalatorów i obie bazy pozostają odrębne. Ta dokumentacja nie uruchamia migracji ani wdrożenia.

## 1. Gdzie co działa

| Usługa | Rola | Co sprawdzić w GitHubie |
| --- | --- | --- |
| **GitHub + GitHub Actions** | Główne repozytorium kodu, weryfikacja zmian i tworzenie wydań. Gałąź źródłowa: `main`. | [Katalog plików](KATALOG-PLIKOW.md), [wykaz automatyzacji](../.github/workflows/README.md), [wydania](RELEASE-MAP.md). |
| **GitHub Pages** | Obecny publiczny adres [/kamera/](https://dominiksolorz.github.io/kamera/). Serwuje WWW, dokumenty, pliki panelu/PWA i stronę pobierania. Sam nie wykonuje zapytań do bazy ani nie nagrywa obrazu. | [Strona](../kamera/index.html), [panel](../kamera/panel.html), [publikacja Pages](../.github/workflows/pages.yml), [manifest aktualizacji Windows](../kamera/desktop-update.json). |
| **Cloudflare** | **Docelowa warstwa serwerowa**: Cloudflare Workers dla uzgodnionych funkcji HTTP; publiczne HTML/CSS/obrazy można wystawić przez Workers Static Assets. Nie potwierdzono, że ruch produkcyjny tego projektu już przechodzi przez Cloudflare. Nie jest to zamiennik PostgreSQL. | Brak konfiguracji Workers/Wrangler na sprawdzonym `main`. [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/). |
| **Neon** | Baza PostgreSQL i ścieżka konta właściciela, m.in. dla [logowania WWW](https://dominiksolorz.github.io/kamera/panel.html?auth=login&konto=neon). Klient łączy tożsamość Google z kontem projektu. Baza służy też do wymiany sygnałów potrzebnych do zestawienia połączenia i może zapisywać preferencje przewodnika. To nie magazyn surowych nagrań. | [Instrukcja Neon](../neon/README.md), [migracje](../neon/migrations), [klient konta](../kamera/neon-web-account.mjs), [sygnalizacja](../kamera/core/neon-signal-client.mjs). |
| **Supabase** | Druga, starsza usługa bazy i logowania. Nadal występuje w kodzie ścieżek zgodności, w publicznym Android APK 0.3.7 jako starsza ścieżka konta oraz w kodzie funkcji kontaktu i pomocy. Obecność kodu nie dowodzi, że każda funkcja jest dziś wdrożona lub sprawna. Nie jest automatycznym przełącznikiem awaryjnym dla kont Neon. | [Wybór usługi logowania](../kamera/auth.js), [migracje Supabase](../supabase/migrations), [funkcje](../supabase/functions). |
| **Vercel** | Oddzielna kopia informacyjna. Nie jest publicznym adresem panelu, dostawcą logowania ani bazą. Utrzymanie tej kopii jest niezależne od decyzji o Cloudflare. | [Kod budowania kopii](../hosting/public-site/README.md), [konfiguracja](../vercel.json). |

### Wyniki kontroli publicznych adresów z 6 grudnia 2026 r.

- [GitHub Pages](https://dominiksolorz.github.io/kamera/) odpowiada HTTP 200 dla WWW, panelu, service workera i manifestu PWA. [Manifest wersji](https://dominiksolorz.github.io/kamera/version.json) podaje **306**. Publikacja Pages z `main` zakończyła się powodzeniem w [uruchomieniu 47592380910](https://github.com/DominikSolorz/dominiksolorz.github.io/actions/runs/47592380910).
- [Windows](https://dominiksolorz.github.io/kamera/desktop-update.json) **1.4.170**. Pobrany EXE z odnośnika na stronie i ZIP z manifestu mają zgodne sumy SHA-256. EXE nie ma Authenticode. [Uruchomienie wydania Windows](https://github.com/DominikSolorz/dominiksolorz.github.io/actions/runs/47628070143).
- [Android](https://dominiksolorz.github.io/kamera/android-update.json) **0.3.7**, kod **3014**, pakiet `pl.solorz.homesecurity`. SHA-256 pobranego APK i certyfikat podpisu zgadzają się z manifestem. Certyfikat zgadza się też z [Android App Links](https://dominiksolorz.github.io/.well-known/assetlinks.json). [Uruchomienie wydania Androida](https://github.com/DominikSolorz/dominiksolorz.github.io/actions/runs/47434954980).
- [Vercel](https://home-security-dominik-solorz.vercel.app/kamera/) odpowiada HTTP 200. Jego [manifest wersji](https://home-security-dominik-solorz.vercel.app/kamera/version.json) podaje **245**, odrębnie od GitHub Pages.
- [Cloudflare Pages](https://home-security-preview.pages.dev/kamera/) odpowiada HTTP 200 i ma nagłówek `X-Robots-Tag: noindex, nofollow`. To kopia publicznych podstron. Wejście do panelu i pliki aktualizacji kieruje na GitHub Pages. Neon odrzuca inicjację logowania z origin tej kopii (HTTP 403). Podgląd nie korzysta z osobnych danych testowych konta, dlatego na nim sprawdzamy tylko publiczny frontend. Nagłówek noindex ogranicza indeksowanie, ale nie jest kontrolą dostępu: do kopii nie dodajemy prywatnego panelu, danych ani sekretów.
- Neon przyjmuje rozpoczęcie Google OAuth z obecnego adresu GitHub Pages. Publiczne `kamera/app.js` używa modułu sygnalizacji Neon. Supabase Management API raportuje projekt starszej ścieżki jako `ACTIVE_HEALTHY`. Te pomiary nie potwierdzają pełnej sesji użytkownika ani transmisji obrazu.

W tej kontroli nie instalowano paczek i nie sprawdzano PIN-u ani odbioru z innej sieci na fizycznych urządzeniach.

## 2. Jak przebiega korzystanie z systemu

1. **WWW i telefon w przeglądarce:** użytkownik pobiera stronę z GitHub Pages. Publiczne strony prawne nie potrzebują sesji Neon ani Supabase. Przejście do panelu uruchamia właściwą ścieżkę konta; otwarcie formularza nie oznacza jeszcze udanego logowania ani dostępu do nagrań.
2. **Windows:** komputer właściciela jest jedynym nadajnikiem. Obsługuje kamerę i lokalny zapis. Telefon jest odbiornikiem; zapis plików i ewentualna osobna synchronizacja na Dysk Google nie są funkcjami bazy. Zobacz [aplikację Windows](../aplikacja-desktopowa/README.md), [agenta](../agent/README.md) i [synchronizację](../drive-sync/README.md).
3. **Połączenie:** baza sygnalizacyjna pomaga uzgodnić połączenie WebRTC, ale nie przesyła klatek kamery. Gdy urządzenia nie mogą połączyć się bezpośrednio, ewentualny TURN jest **oddzielną** usługą przekazywania mediów. Wdrożenie Cloudflare nie włącza TURN automatycznie. Ewentualny [Cloudflare Realtime TURN](https://developers.cloudflare.com/realtime/turn/) wymaga osobnego sprawdzenia limitów, zasad naliczania kosztów i testu z dwóch sieci.
4. **Android:** [publiczny APK](https://dominiksolorz.github.io/kamera/pobierz.html#android) nie obsługuje kont Neon. Dla tej ścieżki używa się przeglądarki. Kod aplikacji jest w [native-mobile/](../native-mobile/), wydanie w [Android Actions](../.github/workflows/android-release.yml). Test emulatora nie potwierdza logowania Google i powrotu do podpisanej aplikacji na fizycznym telefonie.

## 3. Jeśli Cloudflare ma przejąć serwer

**Dwa osobne podglądy:** istniejący projekt **Cloudflare Pages** `home-security-preview.pages.dev` to kopia informacyjna. Cloudflare nazywa jej aktywny kanał „production”, ale te słowa odnoszą się wyłącznie do projektu podglądowego bez podpiętej domeny produkcyjnej HOME SECURITY. [PR #338](https://github.com/DominikSolorz/dominiksolorz.github.io/pull/338) przygotowuje inny, lokalny podgląd **Cloudflare Workers**. Nie publikuje Workera i nie korzysta z istniejącego projektu Pages.

1. Wykorzystać istniejący adres testowy Cloudflare bez zmiany DNS i bez zastępowania publicznego GitHub Pages. Ustalić, które funkcje mają działać w Workerze; nie przenosić automatycznie tożsamości, baz ani całej zawartości repozytorium.
2. Rozdzielić publiczny frontend od API. Worker ma używać tylko uprawnień potrzebnych do konkretnej operacji. Poświadczenia serwerowe trzymać w sekretach środowiska; nie kopiować ich do JavaScriptu strony, GitHuba, APK ani instalatora. Ścieżki Neon i Supabase mają pozostać jawnie rozdzielone, bez kopiowania sesji i bez zapisywania tych samych danych do obu baz domyślnie.
3. Na danych testowych sprawdzić osobno: WWW i dokumenty przy niedostępnej bazie, przekierowanie Google i powrót do właściwej domeny, PIN i uprawnienia odbiorcy, odbiór obrazu z Windows z innej sieci, oraz linki aktualizacji. Dla nowej domeny osobno zweryfikować App Links przed zmianą adresu w Androidzie.
4. Dopiero po tych próbach ustalić, co przełączyć produkcyjnie i jak wrócić do poprzedniego adresu. Nie zatrzymywać nagrywania ani nie wymuszać ponownej instalacji programu.

Do szybkiej diagnozy: **brak strony** → GitHub Pages (lub Cloudflare po przełączeniu); **nie wchodzi Google/PIN** → ścieżka konta i panel; **konto działa, nie ma obrazu** → nadajnik Windows i sygnalizacja/WebRTC; **brak pliku nagrania** → zapis lokalny lub skonfigurowana synchronizacja. Te awarie nie muszą mieć tej samej przyczyny.
**Gdzie sprawdzić konkretne wdrożenie?** [Mapa wydań i stan publikacji](RELEASE-MAP.md#gdzie-sprawdzić-wdrożenia-i-ich-stan).
