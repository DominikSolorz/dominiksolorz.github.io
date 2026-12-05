# HOME SECURITY: zaproszenia dla gości

Status: projekt funkcji i prototyp serwerowego generatora QR. Dokument nie jest regulaminem, nie aktywuje dostępu i nie zmienia produkcji. Nie wdrażaj prototypu bez bramki uprawnień, weryfikacji dokumentów i prób między dwiema sieciami.

## 1. Dwie różne funkcje

- **Parowanie telefonu właściciela**: istniejący mechanizm odblokowania aplikacji Windows przez konto właściciela. Nie przenosimy go na gości.
- **Zaproszenie gościa**: konkretna osoba loguje się na własne konto i przyjmuje dostęp od właściciela. Nie dostaje PIN-u, klucza właściciela ani uprawnień do nadawania. Nadaje tylko komputer Windows.

## 2. Windows: zapraszanie i zarządzanie

1. Właściciel wybiera kamerę, osobę, czas dostępu i uprawnienia. Domyślna propozycja: tylko obraz na żywo, ograniczony czas, bez mikrofonu, archiwum i edycji. Można jawnie udzielić dostępu do dźwięku, nagrań lub konkretnych ustawień.
2. Kliknięcie **Utwórz zaproszenie** od razu tworzy QR i kod do przepisania, bez wpisywania kodu przez właściciela. Ponowne otwarcie widoku tego samego aktywnego zaproszenia nie tworzy nowego. Przycisk **Wygeneruj nowy kod** unieważnia stary kod i tworzy całkowicie nowe zaproszenie. Nie losujemy w tle w czasie, gdy ktoś skanuje.
3. Proponowany czas ważności samego zaproszenia: 15 minut. Czas przyznanego dostępu ustala właściciel niezależnie. Widok zarządzania pokazuje: oczekujące, przyjęte, wygasłe i cofnięte; ma pojedynczy przycisk **Cofnij dostęp**.
4. Edycja ma wskazywać konkretne dozwolone ustawienia. Model nie deleguje PIN-u i konta, uprawnień gości, eksportu nagrań, zmiany miejsca przechowywania czy wyłączenia ochrony. Nie obiecujemy, że da się zablokować wszystkie zdjęcia ekranu.

## 3. Gość: iPhone, Android, tablet

- iPhone: panel WWW/PWA; nie instalować APK. Android: Chrome/PWA, a APK dopiero po teście Neon na realnym urządzeniu.
- QR prowadzi do oficjalnego panelu i przenosi jednorazowy sekret bez umieszczania go w logach, telemetryce i nagłówku Referer. Ręczny kod jest alternatywą, nie PIN-em właściciela. Obie drogi odnoszą się do tego samego zaproszenia: pomyślne użycie jednej zamyka drugą.
- Po zalogowaniu: pokaż nadawcę, nazwę kamery, zakres i termin. Przed aktywacją: pełne dokumenty z nawigacją po rozdziałach, opcją zapisania oraz osobne, niezaznaczone pola. „Akceptuję Regulamin”, „Zapoznałem(-am) się z Polityką prywatności” i „Zapoznałem(-am) się z informacją RODO”. Checkbox dokumentu to oświadczenie użytkownika, nie dowód, że przeczytał każdą stronę, i nie zbiorcza zgoda na przetwarzanie.
- Dopiero zatwierdzenie przez właściwego odbiorcę, przy aktualnych wersjach wymaganych dokumentów, zużywa zaproszenie. Jeśli gość zrezygnuje, widok nie uruchamia obrazu. Po odebraniu uprawnień zamykamy aktualną sesję gościa i unieważniamy jej tokeny, nie przerywając lokalnego zapisu.

## 4. Jak zapewnić niepowtarzalny QR

- Nie zapisuj obrazu QR ani sekretu jawnie. Współdzielony serwer pobiera liczbę z niecyklicznej sekwencji PostgreSQL, dodaje 32 losowe bajty i zapisuje skrót sekretu wraz z identyfikatorem i terminem. Sekwencja zapewnia rozróżnienie nawet przy identycznym wyniku generatora losowego. Rezerwacja identyfikatora oraz indeksy unikatowe działają również przy równoczesnych żądaniach. Bezwzględnie nie resetuj sekwencji; przy przywracaniu kopii utrzymaj jej monotoniczność albo zmień przestrzeń wydawania i unieważnij poprzednią.
- Nie emituj QR przed trwałą rezerwacją. Przy błędzie nie pokazuj starego kodu jako nowego. Właściwa implementacja dobiera nowy identyfikator tylko przy uzasadnionym konflikcie, a przy trwałym błędzie pokazuje stan awarii. Ręczny kod wymaga odrębnego wydawania, ograniczeń prób i powiązania z zalogowanym, wskazanym odbiorcą.
- Zużycie musi być atomowe: ważne, niecofnięte, niewykorzystane, właściwy odbiorca i prawidłowe dokumenty, a przyznanie dostępu następuje w tej samej transakcji. Elementów tych nie zastępuje kontrola przycisku w przeglądarce.
- Kod i test: `node --test neon/prototypes/guest-qr.test.mjs`. Prototyp wydaje sekret i testuje unikatowość, nie generuje jeszcze obrazu QR w panelu, nie implementuje odczytu dokumentów, jednorazowego przyjęcia ani nadawania uprawnień.

## 5. Różne sieci i warunki uruchomienia

Neon może obsłużyć zaproszenia i sygnalizację, ale nie jest automatycznie pośrednikiem wideo. Testuj Windows na domowym Wi-Fi oraz telefon z Wi-Fi wyłączonym (LTE/5G) lub na innej sieci. Jeśli bezpośrednia ścieżka WebRTC jest niedostępna, potrzebny jest poprawnie skonfigurowany TURN z krótkotrwałymi uprawnieniami. Pokazuj osobno „zaproszenie przyjęte” i „kamera połączona”.

Przed premierą sprawdź co najmniej: 1) poprawne QR w dwóch sieciach, 2) ręczny kod przy wyłączonej kamerze telefonu, 3) brak dostępu z innego konta i po wygaśnięciu, 4) równoczesne przyjęcie QR oraz kodu, 5) zablokowane polecenie spoza przyznanych uprawnień, 6) cofnięcie gościa podczas aktywnego podglądu, 7) ciągłość lokalnego nagrania i brak uprawnień nadajnika na urządzeniu gościa, 8) iPhone i tablet w przeglądarce oraz fizyczny Android z APK, 9) cofnięcie zaproszenia przy regeneracji i utratę dostępu na istniejącym połączeniu, 10) dostęp do dokumentów z klawiatury i czytnika.

## 6. Dokumenty do przygotowania przed publikacją

Pełny regulamin, polityka i informacja RODO wymagają potwierdzonych danych: kto jest usługodawcą i administratorem w danych sytuacjach, kontakt, cele i podstawy, dane konta i monitoringu, odbiorcy i dostawcy, ewentualne transfery, okresy przechowywania, procedura skargi i reklamacji, obsługa praw, informacja o obowiązkowości danych, zasady udostępniania i usuwania. Nie publikuj placeholders jako faktów. Rozdziel zarejestrowanego odbiorcę zaproszenia od osób, które mogą znaleźć się w kadrze. Zaznaczenie przez gościa nie zastępuje wymaganej informacji dla osoby nagrywanej. Nie stosuj zapisu „wejście oznacza zgodę na wszystko”; jeśli opcjonalna funkcja wymaga zgody, daj oddzielny wybór i możliwość wycofania.

Źródła do dalszej redakcji: [RODO, zwłaszcza art. 5–7 i 12–14](https://eur-lex.europa.eu/eli/reg/2016/679/oj/pol), [EDPB: wytyczne 3/2019 o monitoringu](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-32019-processing-personal-data-through-video_pl), [ELI: ustawa o świadczeniu usług drogą elektroniczną](https://eli.gov.pl/eli/DU/2002/1204), [ELI: Prawo komunikacji elektronicznej](https://eli.gov.pl/eli/DU/2024/1221/ogl/pol). Ustal aktualne obowiązki dla rzeczywistego sposobu świadczenia usługi; ten plan nie jest gotowym oświadczeniem o zgodności.
