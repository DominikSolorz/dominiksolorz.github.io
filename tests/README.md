# Testy HOME SECURITY

Uruchamiaj z katalogu głównego repozytorium. Najpierw test związany ze zmianą, potem odpowiedni [workflow w GitHub Actions](../.github/workflows/README.md).

| Zmiana | Zacznij od |
| --- | --- |
| Wygląd i logika menu Windows | [desktop-concept-220.test.mjs](desktop-concept-220.test.mjs), [workspace-ui.test.mjs](workspace-ui.test.mjs), [test pakietu Windows](../.github/workflows/desktop-ui-preview.yml) |
| Czerwone „Pobierz” | [download-page-red-theme.test.mjs](download-page-red-theme.test.mjs) oraz generator strony |
| Uwierzytelnianie i połączenie z Neon | [neon-owner-route-default.test.mjs](neon-owner-route-default.test.mjs), [neon-signal-diagnostics.test.mjs](neon-signal-diagnostics.test.mjs) |
| Warstwa stylów panelu | [panel-css-single-source.test.mjs](panel-css-single-source.test.mjs), [reguły panelu](../docs/PANEL-CSS.md) |
| Instalator, aktualizacja i mechanizm wydania | [desktop-update-center.test.mjs](desktop-update-center.test.mjs), [workflow wydania](../.github/workflows/desktop-scheduled-release.yml) |

Przykład: `node --test tests/neon-owner-route-default.test.mjs tests/neon-signal-diagnostics.test.mjs`.

Test, scalony kod i publiczny instalator to trzy różne stany. Ostatni krok wykonaj na właściwym sprzęcie: po dobrowolnej aktualizacji sprawdź REC, zapis, obraz na iPhonie i opcjonalną siatkę twarzy. Nie zamieniaj nagrań ani danych produkcyjnych na próbki testowe.
