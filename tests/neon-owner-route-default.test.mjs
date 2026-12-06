import test from "node:test";
import assert from "node:assert/strict";
import { isNeonAccountRoute } from "../kamera/neon-web-account.mjs";

const cases = [
  [
    "?auth=login",
    true
  ],
  [
    "?panel=owner&ui=phone&mobileView=home",
    true
  ],
  [
    "?panel=owner&ui=phone&mobileView=recordings",
    true
  ],
  [
    "?panel=wlasciciel",
    true
  ],
  [
    "?auth=login&konto=neon",
    true
  ],
  [
    "?panel=owner&konto=supabase",
    false
  ],
  [
    "?auth=register&panel=owner",
    true
  ],
  [
    "?auth=confirmed",
    false
  ],
  [
    "?panel=owner&code=legacy",
    false
  ],
  [
    "?panel=owner&access_token=legacy",
    false
  ],
  [
    "?konto=neon&odbiorca=placeholder",
    false
  ],
  [
    "?panel=owner&odbiorca=placeholder",
    false
  ],
  [
    "?app=mobile-home",
    false
  ],
  [
    "",
    false
  ]
];
for (const [query, expected] of cases) {
  test(`Neon selection for ${query || "the landing page"}`, () => {
    assert.equal(isNeonAccountRoute(query), expected);
  });
}

test("installed Android wrapper keeps the pre-existing login", () => {
  const agent = "Mozilla/5.0 (Linux; Android 15) HomeSecurityNative/0.3.5 Android";
  assert.equal(isNeonAccountRoute("?auth=login&panel=owner", agent), false);
  assert.equal(isNeonAccountRoute("?auth=login&konto=neon", agent), false);
  assert.equal(isNeonAccountRoute("?auth=login&panel=owner", "Mozilla/5.0 (Linux; Android 15) Chrome/141"), true);
});
