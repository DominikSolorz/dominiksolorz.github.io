// Browsers use Neon by default. Existing receiver URLs and the Android
// wrapper keep their current transport; Windows selects its native bridge.
export function isNeonAccountRoute(search, userAgent = "") {
  const params = new URLSearchParams(search);
  return !params.has("odbiorca") && params.get("konto") !== "supabase" &&
    !userAgent.includes("HomeSecurityNative/");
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

const waitForIdentity = delay => new Promise(resolve => setTimeout(resolve, delay));

export async function getMappedNeonUser(client, user, { allowEnrollment = false, wait = waitForIdentity } = {}) {
  if (!user) return null;
  // The Auth callback can finish just before the Data API sees the new session.
  // Never pick a profile using email or caller-supplied identity metadata.
  for (const delay of [0, 250, 750]) {
    if (delay) await wait(delay);
    const { data, error } = await client.rpc("account_access");
    if (error) throw error;
    const id = data?.[0]?.account_id;
    if (typeof id === "string" && appAccountId.test(id)) return { ...user, id };
  }
  if (allowEnrollment) {
    const { data: id, error } = await client.rpc("enroll_google_account");
    if (error) throw error;
    if (typeof id === "string" && appAccountId.test(id)) return { ...user, id };
  }
  throw new Error("To konto Google nie ma przypisanego profilu HOME SECURITY. Wybierz wcześniej używane konto lub użyj opcji „Utwórz konto przez Google”.");
}
