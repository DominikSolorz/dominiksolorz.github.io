# Mapa: zgoda Android
APK prosi wyłącznie o przybliżoną lokalizację podczas używania aplikacji. Prośba systemowa może pojawić się dopiero po rozpoczęciu lokalizacji w prywatnym panelu HTTPS. Aplikacja nie zapamiętuje zgody dla witryny w WebView. Zmiana nie dodaje dostępu w tle i nie wpływa na ustawienie zapisu tras w panelu. Możesz odmówić i nadal korzystać z pozostałych funkcji.

## Próba przed wydaniem
1. Otwórz aktualizację testową na Androidzie. W systemie włącz usługi lokalizacji. Nie korzystaj z prywatnego nagrania na emulatorze.
2. Przed otwarciem mapy aplikacja nie może prosić o pozycję. Wejdź w „Mapa” i dotknij „Zezwól”. Wybierz „Nie zezwalaj”. Mapa powinna opisać odmowę; podgląd i archiwum nie mogą się rozłączyć.
3. Zezwól na lokalizację przybliżoną podczas używania aplikacji w ustawieniach Androida i spróbuj ponownie. Mapa pokazuje punkt i obszar dokładności, nie udaje pozycji GPS.
4. Zamknij mapę i cofnij zgodę w systemie. Po ponownym wejściu aplikacja nie może używać wcześniejszej decyzji WebView. Nie testuj na rzeczywistym adresie w opublikowanych logach.

Logowanie Google/Neon wewnątrz APK jest oddzielnym zakresem. Test WebView nie oznacza potwierdzenia logowania Neon ani dostępu do prywatnych nagrań.
