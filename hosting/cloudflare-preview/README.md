# Publiczny podgląd HOME SECURITY na Cloudflare

Katalog zawiera konfigurację odrębnego Workera Static Assets. Nie ma połączeń z bazą, sekretów, DNS, funkcji płatnych ani automatu publikowania. Istniejąca kopia Pages `home-security-preview.pages.dev` jest osobnym wcześniejszym wdrożeniem.

Z katalogu głównego repozytorium:

```sh
npm install --no-save --no-package-lock sharp@0.34.5 esbuild@0.25.12
node hosting/cloudflare-preview/build.mjs
npx wrangler dev --config hosting/cloudflare-preview/wrangler.jsonc
```

Skrypt korzysta z istniejącego generatora publicznej prezentacji i uruchamia jego weryfikator. Przy kolejnym buildzie użyj czystego katalogu roboczego albo usuń wyłącznie wygenerowany `hosting/cloudflare-preview/dist/`.

Lokalnie sprawdź stronę główną, dokumenty, pobieranie, kod 404 i nagłówek `X-Robots-Tag`. Odnośniki konta w prezentacji prowadzą do dotychczasowego adresu. W próbie podglądu nie loguj się do konta produkcyjnego i nie używaj prawdziwych nagrań. Test Google, PIN i odbiór z Windows wymagają osobnego środowiska z kontami i danymi testowymi.

Po lokalnej walidacji można wdrożyć wyłącznie odrębny Worker poleceniem `npx wrangler deploy --config hosting/cloudflare-preview/wrangler.jsonc`. Zweryfikuj adres `workers.dev` i zachowaj poprzednie wdrożenie. Przy regresji przywróć poprzednią wersję Workera. Nie jest to przełączenie domeny projektu.

[Konfiguracja Static Assets](https://developers.cloudflare.com/workers/static-assets/binding/)
