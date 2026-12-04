// Opt in to the migrated account flow without affecting the desktop WebView.
export function isNeonAccountRoute(search) {
  const params = new URLSearchParams(search);
  return params.get("konto") === "neon" && !params.has("odbiorca");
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
