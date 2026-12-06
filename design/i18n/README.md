# HOME SECURITY: plan jakości dla 32 języków

Domyślny język interfejsu: angielski. `priorities.json` zawiera 32 kody docelowe (24 języki urzędowe UE oraz osiem dalszych). `core-labels.json` dostarcza 11 wspólnych etykiet na język. To punkt wyjścia, **nie kompletne pakiety i nie konfiguracja produkcyjnego wyboru języka**.

## Co uznajemy za gotową wersję językową

- Ten sam język na ekranie startowym, w logowaniu lub rejestracji, przy PIN-ie i w ustawieniach po zalogowaniu. Zmiana języka nie wylogowuje, nie resetuje PIN-u i nie przerywa zapisu.
- Tekst na kolejnych kartach, etykiety, komunikaty, podpisy i etykiety dla czytników ekranu odpowiadają wybranemu językowi. Szablony znają znaczenie komunikatu, np. „Brak obrazu” to nie „Brak połączenia”. Wyszukiwarka przyjmuje nazwę rodzimą i kod; nie przenosi na domenę tłumacza.
- Głos lektora jest osobną właściwością. W razie braku głosu pozostawiamy tekst, nie czytamy go w niewłaściwym języku. Dla arabskiego sprawdzamy kierunek pisma i przyciski; kolejność zdarzeń i znane skróty techniczne zachowują swoje znaczenie.
- Do tłumaczenia trafiają wyłącznie statyczne, opisane klucze interfejsu. Nazwy kamer i nagrań, dane użytkownika, PIN-y, pliki, komunikaty techniczne zawierające dane i nagrania nie są wysyłane do tłumacza.
- WWW, Android i Windows przechodzą oddzielne sprawdzenie przełączenia języka. Zgodność listy kluczy i obecność języka w menu nie wystarcza do oznaczenia go jako gotowego. Zewnętrzny ekran Google i okna systemowe pozostają zależne od ustawień ich dostawców.
