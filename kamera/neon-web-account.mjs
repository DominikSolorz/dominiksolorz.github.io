// Use Neon by default for web owner and sign-in links, including existing
// shortcuts without konto=neon. The native WebView selects its own backend.
export function isNeonAccountRoute(search, userAgent = "", androidHandoffAvailable = false) {
  const params = new URLSearchParams(search);
  // Only an opt-in, verified Android App Link build can select Neon.
  if (/\bHomeSecurityNative\/\S+ Android\b/.test(userAgent)) {
    return androidHandoffAvailable === true && !params.has("odbiorca") &&
      !params.has("code") && !params.has("access_token") &&
      params.getAll("konto").join() === "neon" && params.getAll("panel").join() === "owner";
  }
  if (params.has("odbiorca")) return false;
  if (params.has("konto")) return params.get("konto") === "neon";
  // Keep the legacy sign-up and recovery routes separate from owner login.
  if (params.has("code") || params.has("access_token")) return false;
  const auth = params.get("auth");
  if (auth !== null) return auth === "login";
  return ["owner", "wlasciciel"].includes(params.get("panel"));
}

const neonUrl = "https://ep-super-water-bh3zxt4a.c-10.eu-central-1.aws.neon.tech/homesecurity";
const sdkUrl = "https://esm.sh/@neon/neon-js@0.10.2/supabase?bundle";
const appAccountId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function createNeonWebAccountClient() {
  const { createClient } = await import(sdkUrl);
  const client = createClient(neonUrl);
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
