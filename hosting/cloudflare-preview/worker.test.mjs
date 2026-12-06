import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.mjs";

function request(path, init) {
  return worker.fetch(new Request("https://preview.invalid" + path, init));
}

test("landing page is labeled preview and cannot submit forms or load external resources", async () => {
  const response = request("/");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /odizolowany test/);
  assert.match(response.headers.get("content-security-policy"), /default-src 'none'.*form-action 'none'/);
  assert.match(response.headers.get("x-robots-tag"), /noindex/);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("health reports only the preview, not production health", async () => {
  assert.deepEqual(await request("/healthz").json(), {
    status: "ok", environment: "isolated-preview", data: "none", production: false,
  });
});

test("panel, API, downloads, service worker and callback are not served or redirected", () => {
  for (const path of ["/panel.html", "/kamera/panel.html", "/api/test", "/sw.js", "/callback", "/downloads/setup.exe"]) {
    const response = request(path);
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get("location"), null);
  }
});

test("mutating methods are rejected and HEAD does not send a body", async () => {
  for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
    const response = request("/healthz", { method });
    assert.equal(response.status, 405, method);
    assert.equal(response.headers.get("allow"), "GET, HEAD");
  }
  const response = request("/healthz", { method: "HEAD" });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "");
});

test("query strings and credentials are not reflected and do not establish sessions", async () => {
  const response = request("/healthz?code=not-a-real-code", {
    headers: { Cookie: "session=not-a-real-session", Authorization: "Bearer not-a-real-token" },
  });
  assert.doesNotMatch(await response.text(), /not-a-real-/);
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
});
