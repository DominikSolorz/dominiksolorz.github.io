import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createNeonSignalClient } from "../kamera/core/neon-signal-client.mjs";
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


test("sender and viewer resolve the Neon topic after PIN unlock, never sending a null topic", async () => {
  let topic = null;
  let subscribed = 0;
  let nextTimer = 0;
  const calls = [];
  const neon = createNeonSignalClient({
    api: {
      async rpc(method, args) {
        calls.push([method, args.channel_topic]);
        return /^cam-[a-f0-9]{32}$/.test(args.channel_topic)
          ? { data: 0 }
          : { error: { code: "42501" } };
      },
    },
    sender: () => "00000000-0000-4000-8000-000000000001",
    schedule: () => ++nextTimer,
    cancel() {},
  });
  const create = () => createReconnectingChannel({
    client: neon,
    getName: () => topic,
    onSubscribed() { subscribed++; },
    onSignal() {},
    schedule: () => ++nextTimer,
    cancel() {},
  });
  const sender = create(), viewer = create();
  assert.deepEqual(calls, []);
  // Constructed before the PIN is entered, just like both app controllers.
  // An early attempt must not send a malformed request.
  viewer.start();
  assert.deepEqual(calls, []);
  topic = "cam-" + "a".repeat(32);
  sender.start();
  viewer.reconnect();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(subscribed, 2);
  assert.deepEqual(calls, [["signal_cursor", topic], ["signal_cursor", topic]]);
  topic = "cam-" + "b".repeat(32);
  viewer.reconnect();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(subscribed, 3);
  assert.deepEqual(calls.at(-1), ["signal_cursor", topic]);
  sender.stop();
  viewer.stop();
  const app = await readFile(new URL("../kamera/app.js", import.meta.url), "utf8");
  assert.match(app, /getName: \(\) => CHANNEL/);
  assert.doesNotMatch(app, /name: CHANNEL/);
});
