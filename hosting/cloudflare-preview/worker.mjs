const page = `<!doctype html>
<html lang="pl">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HOME SECURITY | Podgląd techniczny</title>
<h1>HOME SECURITY: podgląd techniczny</h1>
<p>To odizolowany test serwera Cloudflare, nie panel monitoringu.</p>
<p>Nie ma tu logowania, PIN-u, obrazu kamery ani danych użytkowników.</p>
<p><a href="/healthz">Stan środowiska testowego</a></p>
</html>`;

function reply(request, data, status, contentType, extraHeaders) {
  return new Response(request.method === "HEAD" ? null : data, {
    status,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
      ...extraHeaders,
    },
  });
}

export default {
  fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return reply(request, "Niedozwolona metoda.", 405, "text/plain; charset=utf-8", { Allow: "GET, HEAD" });
    }
    const { pathname } = new URL(request.url);
    if (pathname === "/") {
      return reply(request, page, 200, "text/html; charset=utf-8");
    }
    if (pathname === "/healthz") {
      const status = { status: "ok", environment: "isolated-preview", data: "none", production: false };
      return reply(request, JSON.stringify(status), 200, "application/json; charset=utf-8");
    }
    return reply(request, "Nie ma tej strony w podglądzie.", 404, "text/plain; charset=utf-8");
  },
};
