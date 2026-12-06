// Use Neon by default for web owner and sign-in links, including existing
// shortcuts without konto=neon. The native WebView selects its own backend.
export function isNeonAccountRoute(search, userAgent = "") {
  // The installed Android WebView blocks external OAuth navigation and
  // has no handoff back to this panel yet. Keep its existing account flow.
  if (/\bHomeSecurityNative\/\S+ Android\b/.test(userAgent)) return false;
  const params = new URLSearchParams(search);
  if (params.has("odbiorca")) return false;
  if (params.has("konto")) return params.get("konto") === "neon";
  // Keep legacy password recovery separate from Google account entry.
  if (params.has("code") || params.has("access_token")) return false;
  const auth = params.get("auth");
  if (auth !== null) return auth === "login" || auth === "register";
  return ["owner", "wlasciciel"].includes(params.get("panel"));
}

const neonUrl = "https://ep-super-water-bh3zxt4a.c-10.eu-central-1.aws.neon.tech/homesecurity";
const sdkUrl = "https://esm.sh/@neon/neon-js@0.10.2/supabase?bundle";
const appAccountId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export class NeonUnavailableError extends Error {
  constructor() {
    super("Nie udało się połączyć z usługą logowania Neon. Spróbuj ponownie.");
    this.name = "NeonUnavailableError";
    this.code = "HS_NEON_UNAVAILABLE";
  }
}

// Bound only start-up and read-only identity checks, not login mutations.
// A late result cannot complete the operation after the caller received a timeout.
export async function withinNeonDeadline(read, timeoutMs = 8000) {
  let timer;
  const stalled = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new NeonUnavailableError()), timeoutMs);
  });
  try { return await Promise.race([Promise.resolve().then(read), stalled]); }
  finally { clearTimeout(timer); }
}

export async function createNeonWebAccountClient({loadSDK = () => import(sdkUrl), timeoutMs = 8000} = {}) {
  let sdk;
  try { sdk = await withinNeonDeadline(loadSDK, timeoutMs); }
  catch { throw new NeonUnavailableError(); }
  const client = sdk.createClient(neonUrl);
  const api = client.schema("hs_api");

  return {
    auth: client.auth,
    from: api.from.bind(api),
    rpc: api.rpc.bind(api),
  };
}

export async function getMappedNeonUser(client, user) {
  if (!user) return null;
  const { data: id, error } = await client.rpc("account_id");
  if (error) throw error;
  if (typeof id !== "string" || !appAccountId.test(id)) {
    throw new Error("To konto Google nie jest powiązane z istniejącym kontem HOME SECURITY.");
  }
  return { ...user, id };
}
