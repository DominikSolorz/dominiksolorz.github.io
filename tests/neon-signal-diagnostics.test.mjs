import test from "node:test";
import assert from "node:assert/strict";
import { createReconnectingChannel } from "../kamera/core/reconnecting-channel.mjs";

test("passes channel failure reason to diagnostics and retries only once", () => {
  const err = Object.assign(new Error("signal rejected"), { code: "42501" });
  let current;
  const pending = [], seen = [];
  const connection = createReconnectingChannel({
    client: { channel: () => ({ on() {}, subscribe(callback) { current = callback; } }), removeChannel() {} },
    name: "test",
    onSubscribed() {},
    onSignal() {},
    onRetry: (...args) => seen.push(args),
    schedule: fn => { pending.push(fn); return pending.length; },
  });
  connection.start();
  current("CHANNEL_ERROR", err);
  current("CHANNEL_ERROR", err);
  assert.deepEqual(seen, [[2000, "CHANNEL_ERROR", err]]);
  assert.equal(pending.length, 1);
  pending[0]();
  current("SUBSCRIBED");
  current("TIMED_OUT");
  assert.deepEqual(seen[1], [2000, "TIMED_OUT", undefined]);
});

test("passes synchronous connection errors to diagnostics too", () => {
  const err = new Error("client failed");
  let diagnostic;
  const connection = createReconnectingChannel({
    client: { channel() { throw err; } }, name: "test", onSubscribed() {}, onSignal() {},
    onRetry: (_delay, _status, cause) => { diagnostic = cause; },
    schedule() { return 1; },
  });
  connection.start();
  assert.equal(diagnostic, err);
});
