# HOME SECURITY: izolowany podgląd Cloudflare

To osobny projekt Workers w katalogu `hosting/cloudflare-preview/`. Nie jest drugim panelem HOME SECURITY i nie zastępuje GitHub Pages. Bez konta Cloudflare można sprawdzić w lokalnym runtime obsługę HTTP, izolację od produkcji i pakowanie Workera.

## Uruchomienie lokalne

Wymaga Node.js 24 i npm. Z katalogu głównego repozytorium:

```sh
cd hosting/cloudflare-preview
npm ci
npm test
npm run build
npm run dev -- --port 8876
```

Otwórz `http://127.0.0.1:8876/` lub sprawdź `curl -fsS http://127.0.0.1:8876/healthz`. Sprawdzenie `/healthz` dotyczy tylko podglądu; nie odpytuje innych usług. Strony panelu, pliki aktualizacji, logowanie i API nie są serwowane: `/kamera/panel.html` zwraca 404, a `POST /healthz` zwraca 405.

Na GitHubie [kontrola podglądu](../../.github/workflows/cloudflare-preview-local.yml) uruchamia testy, kompilację i próbne zapytania do lokalnego Workera przy zmianach w tym katalogu. Nie pobiera sekretów ani nie publikuje wersji.

## Granice tego etapu

- Worker nie importuje kodu panelu ani plików z innych części repozytorium. Nie łączy się z Neon, Supabase, Vercel, Google, kamerą ani magazynem nagrań. Nie przyjmuje formularzy i nie tworzy sesji.
- Konfiguracja nie deklaruje DNS, domen, routingu ani powiązań z bazami. Adres `workers.dev` i zdalne adresy wersji są wyłączone. Nie ma procesu automatycznej publikacji ani polecenia wdrożenia w skryptach pakietu.
- Projekt używa [Cloudflare CLI](https://developers.cloudflare.com/cf/) i [programowej konfiguracji](https://developers.cloudflare.com/cf/projects/cloudflare-config/). Używa przypiętych wersji pakietów, w tym aktualnego wydania kandydującego CLI. Zmiany wersji należy ponownie sprawdzić przed użyciem w CI i wdrożeniem.

## Kolejność przed zdalnym wdrożeniem

1. Uzgodnić zakres docelowego Workera: w pierwszym etapie publiczny frontend bez panelu i baz, albo wybrane API z odrębnymi interfejsami Neon i Supabase. Nie podłączać produkcyjnych baz do tego podglądu.
2. Zweryfikować konto projektu i bezpłatny zakres. Dopiero wtedy przygotować osobną konfigurację zdalnego podglądu i przeprowadzić próby na syntetycznych danych. Nie dodawać domen produkcyjnych, płatnych zasobów ani sekretów do tego PR.
3. Dla realnej migracji osobno sprawdzić routing i działanie WWW bez bazy, OAuth i PIN przy nowym adresie, App Links podpisanego APK oraz odbiór obrazu z innej sieci. Ponowny upload samego frontendu nie jest migracją bazy ani potwierdzeniem działania kamery.
4. Dopiero po oddzielnej akceptacji ustalić datę i warunki przełączenia produkcji. Do wycofania podglądu wystarczy go odłączyć od planu wdrożeniowego; działający GitHub Pages pozostaje punktem powrotu przed zmianą domeny.

Repozytorium: [mapa wydań](../../docs/RELEASE-MAP.md), [kanał produkcyjny](https://dominiksolorz.github.io/kamera/).
