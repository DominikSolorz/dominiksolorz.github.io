// Neon Data API transport for the existing WebRTC signalling protocol.
// Each subscription is scoped to the authenticated HOME SECURITY account.
export function createNeonSignalClient({
  api,
  pollMs = 1800,
  sender = () => crypto.randomUUID(),
  schedule = setTimeout,
  cancel = clearTimeout,
}) {
  async function rpc(name, args) {
    const { data, error } = await api.rpc(name, args);
    if (error) throw error;
    return data;
  }

  return {
    channel(topic) {
      const senderId = sender();
      let active = false;
      let timer = null;
      let cursor = 0;
      let receive = () => {};
      let notify = () => {};
      let sendQueue = Promise.resolve();

      const args = { channel_topic: topic, sender_id: senderId };

      function position(value) {
        const id = Number(value);
        if (!Number.isSafeInteger(id) || id < 0) throw new Error("Nieprawidłowa pozycja kanału kamery.");
        return id;
      }

      function fail(error) {
        if (!active) return;
        active = false;
        notify("CHANNEL_ERROR", error);
      }

      function schedulePoll() {
        if (active) timer = schedule(poll, pollMs);
      }

      async function poll() {
        timer = null;
        if (!active) return;
        try {
          const events = await rpc("signal_receive", { ...args, after_id: cursor });
          if (!active) return;
          for (const event of events) {
            cursor = position(event.id);
            receive({ payload: event.payload });
          }
          schedulePoll();
        } catch (error) {
          fail(error);
        }
      }

      const channel = {
        on(type, filter, handler) {
          if (type !== "broadcast" || filter.event !== "signal") throw new Error("Nieobsługiwane zdarzenie kanału kamery.");
          receive = handler;
          return channel;
        },
        subscribe(callback) {
          if (active) return channel;
          active = true;
          notify = callback;
          void rpc("signal_cursor", { channel_topic: topic }).then(value => {
            if (!active) return;
            cursor = position(value);
            notify("SUBSCRIBED");
            schedulePoll();
          }).catch(fail);
          return channel;
        },
        send({ type, event, payload }) {
          if (!active || type !== "broadcast" || event !== "signal") return Promise.resolve("error");
          // Preserve the order of WebRTC sends from the current peer.
          sendQueue = sendQueue.then(async () => {
            if (!active) return "error";
            await rpc("signal_send", { ...args, event_payload: payload });
            return "ok";
          }).catch(error => {
            fail(error);
            return "error";
          });
          return sendQueue;
        },
        unsubscribe() {
          active = false;
          if (timer !== null) cancel(timer);
          timer = null;
          return Promise.resolve("ok");
        },
      };
      return channel;
    },
    removeChannel(channel) {
      return channel.unsubscribe();
    },
  };
}
