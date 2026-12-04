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
    false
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
