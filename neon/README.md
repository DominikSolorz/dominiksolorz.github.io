# Neon: baza HOME SECURITY

Ten katalog zawiera migracje dla konta właściciela oraz sygnalizacji kamer. [Kroki konfiguracji i weryfikacji](../docs/INSTRUKCJA-A-Z.md#6-neon-konto-baza-i-przeniesienie-środowiska) są w instrukcji projektu.

| Kolejność odtwarzania na osobnej gałęzi | Plik |
| --- | --- |
| 1. API konta; wymaga wcześniej odtworzonego prywatnego archiwum i powiązań kont Google | [20261204_home_security_api.sql](migrations/20261204_home_security_api.sql) |
| 2. Sygnalizacja kamery właściciela | [20261204_camera_signalling.sql](migrations/20261204_camera_signalling.sql) |
| 3. Zgodność z odnośnikami odbiorców; sama migracja nie włącza dostępu gości | [20261204_viewer_signalling.sql](migrations/20261204_viewer_signalling.sql) |

Klient panelu jest w [neon-web-account.mjs](../kamera/neon-web-account.mjs), a transport sygnałów w [neon-signal-client.mjs](../kamera/core/neon-signal-client.mjs). Nie uruchamiaj migracji ponownie na produkcji bez audytu. Katalog `supabase/` to osobna ścieżka zgodności, nie miejsce na nowe migracje Neon. Nie dodawaj do repozytorium prywatnego zrzutu danych, kluczy ani plików środowiska.
