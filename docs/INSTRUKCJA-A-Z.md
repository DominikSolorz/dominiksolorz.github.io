# HOME SECURITY od A do Z

Instrukcja dla właściciela i osób utrzymujących projekt. Najpierw uruchom i sprawdź system; niżej są procedury dla GitHuba, Neon i Vercela. Numery wydań zmieniają się: zawsze sprawdzaj publiczne manifesty, nie numer zapisany w starszej instrukcji.

## 1. Który adres i które urządzenie?

| Rola | Co otworzyć |
| --- | --- |
| Komputer z kamerą | Zainstalowana aplikacja HOME SECURITY Desktop na Windows x64, jedyny nadajnik |
| iPhone, Android, tablet lub przeglądarka na komputerze | [Panel właściciela Neon](https://dominiksolorz.github.io/kamera/panel.html?konto=neon&panel=owner), tylko odbiór |
| Pobieranie i instalacja PWA | [Oficjalne Pobierz](https://dominiksolorz.github.io/kamera/pobierz.html) |
| Strona informacyjna | [Vercel](https://home-security-dominik-solorz.vercel.app/); logowanie i PWA pozostają na GitHub Pages |

Wersja instalowana na iPhonie z Safari to **PWA**, czyli aplikacja internetowa zapisana na ekranie początkowym. Nie oznacza wydania w App Store. Osobny kod natywnych aplikacji jest w [native-mobile](../native-mobile); publikacja PWA nie aktualizuje APK ani aplikacji ze sklepu.

## 2. Windows: pierwszy start, zapis i aktualizacje

1. Na komputerze z kamerą pobierz aktualny instalator z oficjalnej strony. Windows musi widzieć kamerę, a aplikacja korzysta z Microsoft Edge WebView2.
2. Otwórz **aplikację Windows**, nie kartę w przeglądarce. Zaloguj się do konta projektu (Neon), a następnie odblokuj panel swoim PIN-em. Nie przekazuj PIN-u ani kodów logowania.
3. Włącz kamerę. Jeśli aplikacja zapyta o dostęp do plików, wybierz folder przeznaczony na nagrania i zatwierdź dostęp do tego folderu. Naciśnij **Start** i sprawdź, czy licznik **REC** rośnie. Otwórz zapisany fragment w **Nagrania**, żeby potwierdzić zapis na dysku, a nie tylko obecność obrazu.
4. Pełne ustawienia programu znajdziesz w **Mój profil → Ustawienia**. Nie szukaj osobnego „Ustawienia” obok Podglądu, Zdarzeń i Nagrań.
5. Aplikacja sama sprawdza aktualizacje. Samo powiadomienie nie instaluje wersji. Na aktualizację i restart zdecyduj się wtedy, kiedy możesz pozwolić na krótką przerwę. Po restarcie sprawdź numer wersji, stan REC i folder nagrań.

## 3. Telefon: podgląd bez nadawania

1. Zostaw włączoną aplikację Windows, upewnij się, że pokazuje kamerę i lokalnie nagrywa.
2. Na iPhonie otwórz podany wyżej panel w Safari, zaloguj się na to samo konto Neon, odblokuj panel i wybierz **Kamery**. Użyj **Start**, jeśli widok o to prosi. Nie włączaj telefonu jako źródła obrazu.
3. Jeśli chcesz mieć ikonę, użyj menu udostępniania Safari i wybierz **Dodaj do ekranu początkowego**. Na Androidzie otwórz ten sam panel w przeglądarce. Instalacja PWA jest opcjonalna. Osobny APK 0.3.5 nie obsługuje kont Neon, więc do podglądu przez Neon wybierz przeglądarkę lub PWA.
4. **Sparuj telefon** dotyczy zdalnego odblokowania Windows. Nie jest wymagane do oglądania kamery. Podgląd przetestuj także poza Wi-Fi, gdy zależy Ci na odbiorze z innej sieci.

## 4. Siatka twarzy na Windows

W aplikacji Windows włącz **Analiza jednej twarzy**. Masz zwykły obraz, obraz z nakładką i tryb **Tylko siatka** na ciemnym tle. Kadr powinien obejmować jedną twarz z widocznymi obojgiem oczu. Sprawdź kilka świadomych krótkich mrugnięć, otwarć ust i chwilę poza kadrem. Gdy oczu nie widać, licznik nie powinien zgadywać. Full HD nie gwarantuje czułości przy słabym świetle, małej twarzy w kadrze lub niskiej liczbie klatek.

Siatka jest podglądem punktów twarzy, nie skanem siatkówki ani rozpoznawaniem tożsamości. Analiza i opcjonalna historia są domyślnie wyłączone. Analiza odbywa się lokalnie i nie zmienia nagrania ani transmisji. Opcjonalna lokalna historia zapisuje czas i typ zdarzenia, nie obraz ani punkty twarzy. Telefon nadal jest odbiornikiem; ręce i nogi nie należą do tej funkcji.

### 4.1 Detekcja i czujniki

W aplikacji Windows otwórz **Mój profil → Ustawienia → Detekcja**. Zdarzenia zobaczysz w **Zdarzeniach**.

| Nr | Funkcja | Co wykrywa | Plik |
| --- | --- | --- | --- |
| 04.1 | Ruch z kamery | Zmianę obrazu między klatkami. Zmiana światła również może wywołać zdarzenie. | [`kamera/detect.js`](../kamera/detect.js) |
| 04.2 | Głośny dźwięk | Opcjonalnie: wzrost głośności względem tła, jeżeli dostępny jest mikrofon. Nie rozpoznaje kroków ani głosów. | [`kamera/detect.js`](../kamera/detect.js) |
| 04.3 | Analiza jednej twarzy | Lokalnie: punkty twarzy, mrugnięcia i otwarcia ust. Nie rozpoznaje tożsamości. | [`kamera/face-local/`](../kamera/face-local/) |
| 04.4 | Zewnętrzne czujniki | Nie ma gotowej integracji z PIR, czujnikami otwarcia ani dymu przez Zigbee/MQTT. | Nie dotyczy |

Detekcja z kamery i mikrofonu nie zastępuje sprzętowego czujnika dymu ani systemu alarmowego.

## 5. GitHub: od pobrania kodu do PR

1. Otwórz [repozytorium HOME SECURITY](https://github.com/DominikSolorz/dominiksolorz.github.io). `main` to gałąź źródłowa. Nie używaj repozytoriów LinkTalk.
2. Do pracy lokalnej użyj Git i Node.js 22 (zgodnie z CI). Budowa instalatora wymaga środowiska Windows oraz zależności wskazanych w workflow; nie trzeba ich instalować na komputerze nagrywającym.
3. Sklonuj i utwórz własną gałąź:

   ```bash
   git clone https://github.com/DominikSolorz/dominiksolorz.github.io.git
   cd dominiksolorz.github.io
   git switch main
   git pull --ff-only
   git switch -c opis-zmiany
   ```

4. Wybierz właściwe źródło: [mapa plików](REPO-MAP.md), [panel i CSS](PANEL-CSS.md), [Windows](../aplikacja-desktopowa/README.md), [telefon](../aplikacja-mobilna/README.md), [WWW](../strona-www/README.md). Główne `app.js` nie jest panelem `kamera/app.js`. Edytuj szablon strony „Pobierz” w `design/marketing/pobierz.html`, a nie tylko wygenerowany HTML. Prywatny panel ma jeden arkusz `kamera/panel.css`.
5. Po zmianie szablonu uruchom generator oraz odpowiednie testy. Przykład dla „Pobierz”:

   ```bash
   node scripts/build-marketing.mjs
   node --test tests/download-page-red-theme.test.mjs
   git diff --check
   ```

6. Użyj `git status`, przejrzyj diff, dodaj tylko wybrane pliki przez `git add <ścieżki>`, zrób commit i wypchnij gałąź: `git push -u origin opis-zmiany`. Na GitHubie otwórz **Pull requests → New pull request**, ustaw **base: main**, wybierz swoją gałąź. Opisz zakres, wynik testów, kanały publikacji i test, który jeszcze zostaje na fizycznym sprzęcie. Przed scaleniem sprawdź wyniki **Checks** dla najnowszego commita. Przy zmianach panelu sprawdź także telefon, PIN, nagrywanie i aktualizator, a nie tylko wygląd.

## 6. Neon: konto, baza i przeniesienie środowiska

Na działającym projekcie niczego nie inicjalizuj od nowa. Poniższe kroki dotyczą odtworzenia albo świadomej migracji na osobnej gałęzi Neon. Wdrożenie HTML nie zmienia schematu bazy.

1. W konsoli Neon wybierz właściwy projekt i gałąź testową. Przy odtwarzaniu istniejącej instalacji potrzebujesz zatwierdzonego prywatnego archiwum oraz powiązań kont Google. Nie przechowuj ich w repozytorium i nie używaj losowego konta produkcyjnego do testu.
2. Skonfiguruj logowanie Google dla właściwego projektu. Porównaj ustawienia OAuth z adresem zwrotnym wskazanym przez usługę uwierzytelniania i ze zaufanym adresem aplikacji `https://dominiksolorz.github.io`. [Oficjalna dokumentacja Neon](https://neon.com/docs/) opisuje konfigurację dla wybranego środowiska. Nie kopiuj prywatnego panelu ani produkcyjnych sekretów do Vercela. Klucz administracyjny, hasło Postgresa i sekret Google nie mogą trafić do GitHuba, JavaScriptu ani instrukcji.
3. Jeżeli odtwarzasz tę konkretną bazę z kopii, kolejność repozytorium to [API konta](../neon/migrations/20261204_home_security_api.sql), [sygnalizacja kamery](../neon/migrations/20261204_camera_signalling.sql), [zgodność adresów odbiorców](../neon/migrations/20261204_viewer_signalling.sql). **Pierwszy skrypt nie jest instalatorem pustej bazy:** oczekuje prywatnego schematu archiwum i powiązań identyfikatorów kont Google opisanych w SQL. Nie uruchamiaj go w produkcji w ciemno. Po migracji udostępnij przez Data API tylko schemat aplikacji zgodnie z migracją; schemat archiwum i wewnętrzny schemat sygnalizacji pozostają prywatne. Nie obchodź kontroli dostępu. Sprawdź logowanie i PIN, brak danych dla niezalogowanego oraz działanie własnej kamery na dwóch urządzeniach.
4. Punkty wejścia w kodzie to [wybór konta Neon](../kamera/neon-web-account.mjs) i [sygnalizacja WebRTC przez Neon](../kamera/core/neon-signal-client.mjs). Starsze pliki Supabase mogą pozostać w repo ze względu na zgodność; nie są podstawą tego wdrożenia. Kopia na Dysk Google to osobna integracja. Nie jest potrzebna do lokalnego nagrania ani do kamer na iPhonie.

## 7. Publikacja po scaleniu: trzy oddzielne kanały

| Kanał | Co śledzić na GitHubie | Jak potwierdzić publikację |
| --- | --- | --- |
| WWW, panel i PWA | [Workflow Pages](../.github/workflows/pages.yml), w **Settings → Pages** źródło: **GitHub Actions** | [version.json](https://dominiksolorz.github.io/kamera/version.json), właściwy panel oraz działająca strona „Pobierz” |
| Windows | [Workflow wydania Windows](../.github/workflows/desktop-scheduled-release.yml) | [desktop-update.json](https://dominiksolorz.github.io/kamera/desktop-update.json), zgodne wersją publiczne EXE i ZIP, zgodne SHA-256 |
| Informacyjny Vercel | [Konfiguracja projektu](../vercel.json), [instrukcja budowania](../hosting/public-site/README.md), projekt `home-security-dominik-solorz` | W Vercelu wybierz **Production**, sprawdź **Ready**, SHA commita i faktyczne publiczne „Pobierz”. Panel ma kierować na GitHub Pages |

1. Przygotuj zmiany na osobnej gałęzi i scal po zaliczeniu kontroli. W **Actions** sprawdź wykonanie odnoszące się do nowego commita na `main`. Sukces PR nie oznacza jeszcze publikacji.
2. Dla Windows workflow tworzy wersję tylko w razie wykrytej zmiany aplikacji, buduje pakiet i instalator, sprawdza pakiety i publikuje spójny commit. Potem sprawdź również **następne** wdrożenie Pages, już z commita wydania. Nie podmieniaj ręcznie plików EXE, ZIP ani sum w manifeście. Istniejące pliki potrzebne do powrotu do wcześniejszej wersji zostaw.
3. Przy ręcznej kontroli pobierz EXE i ZIP z oficjalnych adresów. W PowerShellu uruchom `Get-FileHash -Algorithm SHA256 <ścieżka-do-pliku>`; porównaj EXE z `installerSha256`, ZIP z `sha256` w publicznym manifeście. To sprawdzenie pliku na dysku, nie polecenie instalacji.
4. Vercel jest połączony z repo i gałęzią `main`. Jeśli publiczna kopia jest stara, sprawdź **Deployments** i wdrożenie **dokładnego, przetestowanego commita**, zamiast przebudowy starszego wdrożenia. Nie uznawaj nowej kopii po samym statusie Ready: otwórz publiczny adres, sprawdź czerwony motyw i wersję odnośnika dla Windows oraz dokąd faktycznie prowadzi logowanie. Dopóki to się nie zgadza, używaj oficjalnej strony GitHub Pages. Wersja marketingowa Vercela w `hosting/public-site/release.json` jest niezależna od numeru PWA.
5. Zapisz cztery osobne wyniki: **zmiana scalona**, **testy zaliczone**, **pliki dostępne publicznie**, **test na urządzeniach wykonany**. Więcej szczegółów: [mapa wydań](RELEASE-MAP.md), [aktualizacje Windows](UPDATE-POLICY.md).

## 8. Test po aktualizacji i szybka diagnostyka

| Objaw | Co sprawdzić w pierwszej kolejności |
| --- | --- |
| Jest obraz na Windows, ale nic się nie zapisuje | Licznik REC, wybrany folder, dostęp do folderu i miejsce na dysku. Potwierdź odtwarzanie zapisanego fragmentu. |
| Windows nagrywa, iPhone czeka na obraz | Czy telefon jest w „Kamery” na właściwym koncie Neon, czy Windows nadaje i czy obydwa urządzenia mają internet. Lokalne nagranie nie dowodzi zdalnego odbioru. |
| Neon zgłasza `42501` | Zapisz dokładny komunikat, wersję, godzinę, typ urządzenia i rolę; sprawdź, czy obie strony używają poprawnej sesji po PIN-ie. Nie zdejmuj zabezpieczeń ani nie kopiuj PIN-u, tokenu lub pełnego kanału do issue. |
| Telefon widzi stary panel | Porównaj numer w „Aktualizacje i wersja” z publicznym manifestem i otwórz właściwy adres w Safari. Nie czyść danych przeglądarki ani nie resetuj PIN-u jako pierwszego kroku. |
| Siatka znika lub nie łapie delikatnego mrugnięcia | Jedna twarz na wprost, oboje oczu w kadrze, dobre światło. Zapisz liczbę świadomych prób i trafień; nie publikuj nagrań twarzy. |
| Po aktualizacji coś działa gorzej | Nie usuwaj danych aplikacji ani nagrań. Zapisz objaw i wersję, sprawdź zachowanie bez opcjonalnej nakładki i porównaj z ostatnim sprawdzonym wydaniem. Ewentualny powrót zaplanuj poza nagrywaniem. |

**Odbiór wydania na własnym sprzęcie:** po dobrowolnej aktualizacji sprawdź w kolejności: rosnący REC i zapis → obraz w „Kamery” na iPhonie → „Tylko siatka” i liczniki na Windows. Żaden wynik CI nie zastępuje tych prób.
