import { beginDesktopAccessClock } from "./desktop-update-overlay.mjs?v=5";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js?v=34";
import { deriveKey, b64 } from "./pin.js?v=14";
import { desktopGoogleCode, desktopNeonVerifier, beginDesktopNeonAuthorization } from './desktop-oauth.mjs?v=3';
import { unlockSecurity, rotatedSecurity } from './account-security.mjs?v=1';
import { isNeonAccountRoute, createNeonWebAccountClient, getMappedNeonUser, withinNeonDeadline } from "./neon-web-account.mjs?v=3";

import { recentAccounts } from "./recent-accounts.mjs?v=1";

const { createClient } = window.supabase;
export const usesNeonAccounts = window.chrome?.webview
  ? window.__HOME_SECURITY_NEON_OAUTH__ === true
  : isNeonAccountRoute(location.search, navigator.userAgent);
const startNeonAccount=()=>createNeonWebAccountClient().catch(error=>{
  // Do not release the session/PIN gate or switch identity provider on failure.
  window.dispatchEvent(new Event("hs-neon-unavailable"));
  throw error;
});
export const accountClient = usesNeonAccounts ? await startNeonAccount() : createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: window.chrome?.webview ? "pkce" : "implicit", storageKey: "home-security-account-v1" },
});

const $ = id => document.getElementById(id);
const clean = value => String(value || "").trim();
const message = (text, bad = false) => { const el = $("authMessage"); el.textContent = text || ""; el.classList.toggle("bad", !!bad); };
const section = name => {
  document.querySelectorAll("[data-auth-step]").forEach(el => {
    el.hidden = el.dataset.authStep !== name || (usesNeonAccounts && ["loginForm", "authToRegister", "forgotPasswordBtn"].includes(el.id));
  });
  const google = $("googleLoginBtn");
  if (google) {
    google.firstElementChild.nextSibling.textContent = usesNeonAccounts && accountChoice === "other"
      ? " Użyj innego konta Google" : " Zaloguj się przez Google";
  }
};
const savedAccounts = recentAccounts(() => window.localStorage, usesNeonAccounts ? "neon" : "supabase");
let accountChoice = "";
const GOOGLE_CHOICE = "hs-google-choice-v1";
function saveGoogleChoice(email = "") {
  try {
    if (email) sessionStorage.setItem(GOOGLE_CHOICE, JSON.stringify({ email, at: Date.now() }));
    else sessionStorage.removeItem(GOOGLE_CHOICE);
  } catch { /* Google still verifies the account without local storage. */ }
}
function requestedGoogleEmail() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(GOOGLE_CHOICE) || "null");
    const age = Date.now() - saved?.at;
    return age >= 0 && age < 600000 && typeof saved.email === "string" ? saved.email : "";
  } catch { return ""; }
}
export function rememberSignedOutAccount(user) {
  const google = usesNeonAccounts || user?.app_metadata?.provider === "google" ||
    (user?.identities?.some(identity => identity.provider === "google") &&
      !user.identities.some(identity => identity.provider === "email"));
  savedAccounts.remember(user?.email, google ? "google" : "password");
}
function showLogin() {
  const { entries, disabled } = savedAccounts.read();
  const accounts = $("recentAccountList");
  accountChoice = "";
  if (accounts) accounts.replaceChildren();
  for (const { email, method } of entries) {
    const row = document.createElement("div");
    row.className = "authForm";
    const choose = document.createElement("button");
    choose.type = "button";
    choose.className = "authSecondary";
    choose.textContent = email;
    choose.addEventListener("click", () => {
      if (method === "google") {
        // Neon’s adapter still delegates final account selection to Google.
        accountChoice = "";
        section("login");
        void signInWithGoogle(email);
      } else {
        const form = $("loginForm");
        if (!form) return;
        section("login");
        form.elements.email.value = email;
        form.elements.password.value = "";
        form.elements.password.focus();
      }
    });
    const forget = document.createElement("button");
    forget.type = "button";
    forget.className = "authTextBtn";
    forget.textContent = "Usuń z listy";
    forget.setAttribute("aria-label", "Usuń konto " + email + " z listy");
    forget.addEventListener("click", () => {
      savedAccounts.forget(email);
      showLogin();
      (accounts.querySelector("button") || $("googleLoginBtn"))?.focus();
    });
    row.append(choose, forget);
    accounts?.append(row);
  }
  $("rememberRecentAccounts").checked = !disabled;
  $("recentAccountBack").hidden = !entries.length;
  section(entries.length ? "accounts" : "login");
}
$("recentAccountOther")?.addEventListener("click", () => {
  accountChoice = "other";
  saveGoogleChoice();
  const form = $("loginForm");
  if (form) form.reset();
  section("login");
  (usesNeonAccounts ? $("googleLoginBtn") : form?.elements.email)?.focus();
});
$("recentAccountBack")?.addEventListener("click", () => {
  showLogin();
  $("recentAccountList")?.querySelector("button")?.focus();
});
$("rememberRecentAccounts")?.addEventListener("change", event => {
  savedAccounts.enable(event.currentTarget.checked);
  showLogin();
  message(event.currentTarget.checked ? "Konto będzie zapamiętane po wylogowaniu." : "Lista kont na tym urządzeniu została wyczyszczona.");
});
// Zostawiamy adres bez parametrów. Jest zgodny z dozwolonym adresem strony
// w Supabase, a po potwierdzeniu zdarzenie SIGNED_IN otworzy konfigurację.
// Keep the existing allow-listed callback URL. The public entry forwards account returns.
const callbackUrl = () => new URL(usesNeonAccounts ? "./panel.html?auth=login&konto=neon" : "./", location.href).href;
const postCode = value => /^\d{2}-\d{3}$/.test(value);
let pendingConfirmationEmail = "";
const ENTRY_TICKET = "hs-device-entry-v1";
const GOOGLE_REGISTRATION = "hs-google-registration-v1";
const registrationParams = new URLSearchParams(location.search);
const registrationRoute = registrationParams.get("auth") === "register";
const returnedRegistration = registrationParams.get("registration");
let googleEnrollment;

function rememberGoogleRegistration() {
  try {
    const id = crypto.randomUUID();
    sessionStorage.setItem(GOOGLE_REGISTRATION, JSON.stringify({ id, started: Date.now() }));
    return id;
  } catch {
    return null;
  }
}

function clearGoogleRegistration() {
  try { sessionStorage.removeItem(GOOGLE_REGISTRATION); } catch { /* storage blocked */ }
}

function takeGoogleRegistration() {
  if (!returnedRegistration) return false;
  try {
    const attempt = JSON.parse(sessionStorage.getItem(GOOGLE_REGISTRATION) || "null");
    if (attempt?.id !== returnedRegistration) return false;
    clearGoogleRegistration();
    const age = Date.now() - attempt.started;
    return age >= 0 && age < 10 * 60 * 1000;
  } catch {
    return false;
  }
}
const recoveryReturn = new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery';
let returnedWithEmailToken = !recoveryReturn && location.hash.includes("access_token");
let recoveryUntil = 0, recoveryUserId = null, resetBusy = false;
let resetRequestedAt = 0;
let continuing = false;
let googleLoginPending = false;

let googleLoginController = null;
async function signInWithGoogle(email = "") {
  if (googleLoginPending) return;
  const native = !!window.chrome?.webview;
  if (native && window.__HOME_SECURITY_ACCOUNT_OAUTH__ !== true) {
    message("Zaktualizuj HOME SECURITY Desktop, aby zalogować się przez Google.", true);
    return;
  }
  const redirect = new URL(callbackUrl());
  if (usesNeonAccounts && !native) {
    clearGoogleRegistration();
    const registration = registrationRoute ? rememberGoogleRegistration() : null;
    if (registrationRoute && !registration) {
      message("Przeglądarka zablokowała zapis sesji rejestracji. Zezwól na zapisywanie danych witryny i spróbuj ponownie.", true);
      return;
    }
    if (registration) redirect.searchParams.set("registration", registration);
  }
  saveGoogleChoice(email);
  googleLoginPending = true;
  googleLoginController = new AbortController();
  const button = $("googleLoginBtn"), cancel = $("cancelGoogleLogin");
  if (button) button.disabled = true;
  if (cancel) cancel.hidden = !native;
  message(email && usesNeonAccounts ? `W Google wybierz konto ${email}. Panel nadal wymaga PIN-u.` : native ? "Dokończ logowanie Google w otwartej przeglądarce. Następnie wróć do programu i wpisz PIN." : "Przekierowuję do Google. Po potwierdzeniu konta nadal wymagany będzie PIN.");
  try {
    if (native && usesNeonAccounts) {
      const signal = googleLoginController.signal;
      const authorizeUrl = await beginDesktopNeonAuthorization({ signal });
      const verifier = await desktopNeonVerifier(authorizeUrl, { signal });
      const url = new URL(location.href);
      url.searchParams.set("neon_auth_session_verifier", verifier);
      history.replaceState(history.state, "", url.href);
      try {
        const result = await accountClient.auth.getSession({ forceFetch: true });
        if (result.error) throw result.error;
        if (!result.data?.session) throw new Error("Nie potwierdzono sesji konta Google.");
      } finally {
        url.searchParams.delete("neon_auth_session_verifier");
        history.replaceState(history.state, "", url.href);
      }
      await continueWithSession();
      return;
    }
    const { data, error } = await accountClient.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirect.href, scopes: "openid email profile", queryParams: email && !native ? { login_hint: email } : { prompt: "select_account" }, skipBrowserRedirect: native },
    });
    if (error) throw error;
    if (native) {
      const code = await desktopGoogleCode(data.url,{signal:googleLoginController.signal});
      const result = await accountClient.auth.exchangeCodeForSession(code,data.flowId ? {flowId:data.flowId} : undefined);
      if (result.error) throw result.error;
      if (!result.data?.user || !result.data?.session) throw new Error('Nie potwierdzono sesji konta Google.');
      await continueWithSession(result.data.user);
    }
  } catch (error) { clearGoogleRegistration(); saveGoogleChoice(); message(explainAuthError(error), true); }
  finally {
    googleLoginPending = false;
    googleLoginController = null;
    if (button) button.disabled = false;
    if (cancel) cancel.hidden = true;
  }
}
$("cancelGoogleLogin")?.addEventListener('click',()=>googleLoginController?.abort());
$("authClose")?.addEventListener('click',()=>googleLoginController?.abort());

$("googleLoginBtn")?.addEventListener("click", () => void signInWithGoogle());
function takeDeviceEntry(user) {
  let ticket = null;
  try { ticket = JSON.parse(sessionStorage.getItem(ENTRY_TICKET) || "null"); sessionStorage.removeItem(ENTRY_TICKET); } catch (_) {}
  return !!ticket && ticket.userId === user.id && Date.now() - ticket.at >= 0 && Date.now() - ticket.at < 120000
    && ["desktop", "phone"].includes(ticket.device)
    && (ticket.device !== "phone" || ["iphone", "android"].includes(ticket.platform));
}

function explainAuthError(error) {
  if (error?.code === "HS_NEON_UNAVAILABLE") return "Neon nie odpowiedział na czas. Konto nie zostało potwierdzone. Spróbuj ponownie.";
  const raw = String(error?.message || error?.error_description || error || "Nieznany błąd logowania.");
  const text = raw.toLowerCase();
  if (text.includes("invalid login credentials")) return "Nieprawidłowy e-mail lub hasło.";
  if (text.includes("email not confirmed")) return "Konto nie zostało jeszcze potwierdzone. Otwórz link wysłany e-mailem.";
  if (text.includes("provider is not enabled") || text.includes("unsupported provider")) return "Logowanie Google nie jest jeszcze włączone w konfiguracji kont HOME SECURITY. Użyj e-maila i hasła.";
  if (text.includes("access_denied")) return "Logowanie Google zostało anulowane albo dostęp nie został przyznany. Spróbuj ponownie lub użyj e-maila i hasła.";
  if (text.includes("redirect") || text.includes("redirect_to")) return "Link potwierdzający wymaga konfiguracji adresu powrotu. Konto nie zostało jeszcze utworzone.";
  if (text.includes("already registered") || text.includes("already been registered")) return "Ten adres ma już konto. Zaloguj się albo użyj odzyskiwania hasła.";
  if (text.includes("network") || text.includes("fetch")) return "Nie udało się połączyć z usługą kont. Sprawdź internet i spróbuj ponownie.";
  return `Nie udało się wykonać operacji: ${raw}`;
}

async function hashText(value) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(buf)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
function randomSalt() { const bytes = crypto.getRandomValues(new Uint8Array(24)); return b64(bytes); }

const accountRead = read => usesNeonAccounts ? withinNeonDeadline(read) : read();

export async function currentAccountUser() {
  return accountRead(async () => {
    const { data: { user }, error } = await accountClient.auth.getUser();
    // Only an explicit anonymous state can be treated as signed out.
    if (error?.name === 'AuthSessionMissingError' || (usesNeonAccounts && error?.code === "session_not_found")) return null;
    if (error) throw error;
    const googleIdentity = user?.identities?.some(identity => identity.provider === "google");
    if (googleIdentity && !user.email_confirmed_at) throw new Error("Adres e-mail konta Google nie został potwierdzony przez usługę logowania.");
    if (!usesNeonAccounts) return user || null;
    const expectedEmail = requestedGoogleEmail();
    const matchesChoice = !expectedEmail || expectedEmail.toLowerCase() === (user?.email || "").toLowerCase();
    if (user && matchesChoice && takeGoogleRegistration()) {
      googleEnrollment = accountClient.rpc("enroll_google_account");
    }
    if (googleEnrollment) {
      const { error: enrollmentError } = await googleEnrollment;
      if (enrollmentError) throw enrollmentError;
    }
    return getMappedNeonUser(accountClient, user);
  });
}
export async function accessRoleForCurrentUser() {
  const user = await currentAccountUser();
  if (!user) return null;
  const { data, error } = await accountRead(() => accountClient.from("user_access_roles").select("role").eq("user_id", user.id).maybeSingle());
  if (error) throw error;
  return data?.role || "viewer";
}
export async function securityForCurrentUser() {
  const user = await currentAccountUser();
  if (!user) return null;
  return securityFor(user);
}
async function securityFor(user) {
  const { data, error } = await accountRead(() => accountClient.from("user_security").select("pin_salt,pin_hash,pin_wrapped_access_key,failed_attempts,locked_until").eq("user_id", user.id).maybeSingle());
  if (error) throw error;
  return data || null;
}
export async function verifyAccountPin(pin) {
  const user = await currentAccountUser();
  if (!user) return null;
  const security = await securityFor(user);
  return unlockSecurity(pin, security, user.id);
}
export async function changeCurrentPin(currentPin, nextPin, expectedUserId) {
  const user = await currentAccountUser();
  if (!user || user.id !== expectedUserId) throw new Error('Sesja konta zmieniła się. Otwórz profil ponownie.');
  const security = await securityFor(user);
  if (!security) throw new Error('Brak skonfigurowanego PIN-u.');
  const values = await rotatedSecurity(currentPin,nextPin,security,user.id);
  const {data,error} = await accountClient.from('user_security').update(values).eq('user_id',user.id).eq('pin_hash',security.pin_hash).select('user_id').single();
  if (error || !data) throw new Error('Nie potwierdzono zmiany PIN-u. Otwórz profil ponownie i sprawdź bieżący PIN.');
}
export async function requestPasswordReset(email) {
  const address = clean(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new Error('Podaj poprawny adres e-mail.');
  if (Date.now() - resetRequestedAt < 60000) throw new Error('Poczekaj minutę przed ponownym wysłaniem linku.');
  const {error} = await accountClient.auth.resetPasswordForEmail(address,{redirectTo:callbackUrl()});
  if (error) throw new Error(explainAuthError(error));
  resetRequestedAt = Date.now();
}

async function savePin(pin) {
  const user = await currentAccountUser();
  if (!user) throw new Error("Sesja logowania wygasła. Zaloguj się ponownie.");
  const salt = randomSalt();
  const key = await deriveKey(pin, salt);
  const { error } = await accountClient.from("user_security").upsert({ user_id: user.id, pin_salt: salt, pin_hash: await hashText(key), pin_updated_at: new Date().toISOString(), failed_attempts: 0, locked_until: null });
  if (error) throw error;
}
async function profileFor(user) {
  const { data, error } = await accountRead(() => accountClient.from("user_profiles").select("*").eq("user_id", user.id).maybeSingle());
  if (error) throw error;
  return data || null;
}
async function saveProfile(form) {
  const user = await currentAccountUser();
  if (!user) throw new Error("Sesja logowania wygasła.");
  const first = clean(form.first_name.value), last = clean(form.last_name.value), address = clean(form.address_line.value), code = clean(form.postal_code.value), phone = clean(form.phone.value);
  if (!first || !last || !address || !postCode(code)) throw new Error("Uzupełnij imię, nazwisko, adres i kod w formacie 00-000.");
  const { error } = await accountClient.from("user_profiles").upsert({ user_id: user.id, display_name: `${first} ${last}`.slice(0, 80), first_name: first, last_name: last, address_line: address, postal_code: code, phone: phone || null, privacy_accepted_at: new Date().toISOString(), terms_accepted_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  if (error) throw error;
}
async function saveDevice(device, platform) {
  const user = await currentAccountUser();
  const { error } = await accountClient.from("user_profiles").update({ preferred_device: device, phone_platform: platform || null, updated_at: new Date().toISOString() }).eq("user_id", user.id);
  if (error) throw error;
}
function enterPanel() { $("authDialog").hidden = true; window.__openSecurePanel?.(); }

async function continueWithSession(signedInUser = null) {
  if (continuing) return;
  continuing = true;
  try {
  // signInWithPassword zwraca użytkownika potwierdzonego przez usługę Auth.
  // Korzystamy z niego od razu, aby drugi odczyt sesji nie cofał logowania.
  const user = signedInUser || await currentAccountUser();
  if (!user) {
    showLogin();
    message("");
    return;
  }
  const expectedEmail = requestedGoogleEmail();
  if (expectedEmail && expectedEmail.toLowerCase() !== (user.email || "").toLowerCase()) {
    const { error } = await accountClient.auth.signOut({ scope: "local" });
    if (error) throw error;
    saveGoogleChoice();
    showLogin();
    message("Google potwierdził inne konto. Wybierz właściwe konto w Google lub użyj opcji „Użyj innego konta”.", true);
    return;
  }
  saveGoogleChoice();
  const profile = await profileFor(user);
  const missingProfile = !profile || !profile.first_name || !profile.last_name || !profile.address_line || !profile.postal_code;
  const missingConsent = !profile?.privacy_accepted_at || !profile?.terms_accepted_at;
  if (missingProfile || missingConsent) {
    const form = $("profileForm"); if (form.dataset) form.dataset.profileSetup = String(missingProfile); const meta = user.user_metadata || {};
    form.first_name.value = profile?.first_name || meta.first_name || ""; form.last_name.value = profile?.last_name || meta.last_name || "";
    form.address_line.value = profile?.address_line || meta.address_line || ""; form.postal_code.value = profile?.postal_code || meta.postal_code || ""; form.phone.value = profile?.phone || meta.phone || "";
    section("profile");
    message(missingProfile
      ? "Konto zostało potwierdzone. Uzupełnij dane profilu i zaakceptuj dokumenty, aby przejść do PIN-u. Układ dopasuje się automatycznie."
      : "Logowanie powiodło się. Dane profilu są już zapisane; brakuje jedynie akceptacji Regulaminu i Polityki prywatności. Przeczytaj dokumenty, zaznacz zgodę i kliknij Dalej. Twój dotychczasowy PIN pozostaje bez zmian.");
    return;
  }
  const security = await securityFor(user);
  // Device layout is presentation, not an authentication factor. The account,
  // profile/consent and PIN checks remain mandatory; no device-choice round trip.
  if (!security?.pin_hash) { section("pin"); message(""); return; }
  enterPanel();
  } finally { continuing = false; }
}

window.__ensureAccountReady = async () => {
  const user = await currentAccountUser();
  if (!user) throw new Error("Sesja konta wygasła. Zaloguj się ponownie.");
  return user;
};
window.__showAccount = async () => {
  $("authDialog").hidden = false; message("");
  if (recoveryUntil > Date.now()) { section("reset-password"); return; }
  if (recoveryReturn) { section("forgot-password"); message("Otwórz nowy link resetujący z wiadomości e-mail.", true); return; }
  const callback = new URLSearchParams(location.hash.slice(1));
  const callbackFailure = callback.get("error_description") || callback.get("error");
  if (callbackFailure) { showLogin(); message("Nie udało się zakończyć logowania: " + callbackFailure, true); return; }
  try { await continueWithSession(); }
  catch (error) { showLogin(); message(explainAuthError(error), true); }
};
// Osobny adres ?auth=register otwiera formularz niezależnie od skryptów strony głównej.
// Pozwala to wkleić link bezpośrednio w przeglądarce lub aplikacji Windows.
window.__showRegistration = async () => { if (usesNeonAccounts) return window.__showAccount(); $("authDialog").hidden = false; message(""); section("register"); };
window.__showPasswordReset = () => { if (usesNeonAccounts) return window.__showAccount(); $('authDialog').hidden = false; message(''); section('forgot-password'); };

window.addEventListener("hs-auth-request", () => window.__showAccount());

$("authClose")?.addEventListener("click", () => { $("authDialog").hidden = true; });
$("authToRegister")?.addEventListener("click", () => { message(""); section("register"); });
document.querySelectorAll(".authToLogin").forEach(button => button.addEventListener("click", () => { message(""); section("login"); }));
$("loginForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('[type="submit"]');
  if (submit?.disabled) return;
  if (submit) submit.disabled = true;
  saveGoogleChoice();
  message("Sprawdzam dane logowania…");
  try {
    const { data, error } = await accountClient.auth.signInWithPassword({ email: clean(form.email.value), password: form.password.value });
    if (error) throw error;
    if (!data?.user || !data?.session?.access_token) throw new Error("Usługa kont nie zwróciła aktywnej sesji. Zaloguj się ponownie.");
    await continueWithSession(data.user);
    form.password.value = "";
  } catch (error) { message(explainAuthError(error), true); }
  finally { if (submit) submit.disabled = false; }
});
$("registerForm")?.addEventListener("submit", async event => {
  event.preventDefault(); const form = event.currentTarget;
  const first = clean(form.first_name.value), last = clean(form.last_name.value), address = clean(form.address_line.value), code = clean(form.postal_code.value), phone = clean(form.phone.value), email = clean(form.email.value);
  if (!first || !last || !address || !postCode(code)) return message("Uzupełnij imię, nazwisko, adres i kod w formacie 00-000.", true);
  if (form.password.value.length < 10) return message("Hasło powinno mieć co najmniej 10 znaków.", true);
  if (form.password.value !== form.password_repeat.value) return message("Hasła nie są identyczne.", true);
  if (!form.terms.checked) return message("Zaakceptuj Regulamin i Politykę prywatności.", true);
  const submit = form.querySelector('[type="submit"]');
  if (submit?.disabled) return;
  if (submit) submit.disabled = true;
  message("Tworzę konto i wysyłam link potwierdzający…");
  const clock = beginDesktopAccessClock("signup");
  try {
    const { error } = await accountClient.auth.signUp({ email, password: form.password.value, options: { emailRedirectTo: callbackUrl(), data: { first_name: first, last_name: last, address_line: address, postal_code: code, phone } } });
    if (error) return message(explainAuthError(error), true);
    pendingConfirmationEmail = email;
    section("confirm");
    message("Dziękujemy za rejestrację. Potwierdź konto z wiadomości e-mail.");
  } catch (error) { message(explainAuthError(error), true); }
  finally { clock.finish(); if (submit) submit.disabled = false; }
});
$("resendConfirmation")?.addEventListener("click", async () => {
  if (!pendingConfirmationEmail) return message("Wpisz adres e-mail w formularzu rejestracji, aby wysłać link ponownie.", true);
  message("Wysyłam nowy link potwierdzający…");
  try {
    const { error } = await accountClient.auth.resend({ type: "signup", email: pendingConfirmationEmail, options: { emailRedirectTo: callbackUrl() } });
    if (error) return message(explainAuthError(error), true);
    message("Nowy link został wysłany. Sprawdź skrzynkę oraz folder Spam.");
  } catch (error) { message(explainAuthError(error), true); }
});
$("verificationCodeForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const token = clean($("verificationCode")?.value);
  if (!/^\d{6,8}$/.test(token)) return message("Wpisz pełny kod z wiadomości e-mail (6–8 cyfr).", true);
  if (!pendingConfirmationEmail) return message("Wróć do rejestracji i wpisz adres e-mail, aby potwierdzić kod.", true);
  const submit = event.currentTarget.querySelector('[type="submit"]');
  if (submit?.disabled) return;
  if (submit) submit.disabled = true;
  message("Potwierdzam kod…");
  const clock = beginDesktopAccessClock("confirm");
  try {
    const { error } = await accountClient.auth.verifyOtp({ email: pendingConfirmationEmail, token, type: "signup" });
    if (error) return message(explainAuthError(error), true);
    clock.profile();
    await continueWithSession();
  } catch (error) { message(explainAuthError(error), true); }
  finally { clock.finish(); if (submit) submit.disabled = false; }
});
$("profileForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.terms.checked) return message("Zaakceptuj Regulamin i Politykę prywatności.", true);
  const submit = form.querySelector('[type="submit"]');
  if (submit?.disabled) return;
  if (submit) submit.disabled = true;
  const clock = beginDesktopAccessClock(form.dataset.profileSetup === "true" ? "profile" : "profileUpdate");
  try { await saveProfile(form); await continueWithSession(); }
  catch (error) { message(error.message, true); }
  finally { clock.finish(); if (submit) submit.disabled = false; }
});
document.querySelectorAll("[data-device]").forEach(button => button.addEventListener("click", () => {
  document.querySelectorAll("[data-device]").forEach(item => { const active = item === button; item.classList.toggle("selected", active); item.setAttribute("aria-pressed", String(active)); });
  $("deviceValue").value = button.dataset.device;
  $("platformValue").value = "";
  document.querySelectorAll("[data-platform]").forEach(item => { item.classList.remove("selected"); item.setAttribute("aria-pressed", "false"); });
  $("platformChoices").hidden = button.dataset.device !== "phone";
  message("");
}));
document.querySelectorAll("[data-platform]").forEach(button => button.addEventListener("click", () => { document.querySelectorAll("[data-platform]").forEach(item => { const active = item === button; item.classList.toggle("selected", active); item.setAttribute("aria-pressed", String(active)); }); $("platformValue").value = button.dataset.platform; }));
$("deviceForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const device = $("deviceValue").value, platform = $("platformValue").value;
  if (!["desktop", "phone"].includes(device) || (device === "phone" && !["iphone", "android"].includes(platform))) return message("Wybierz urządzenie, a przy telefonie także Android albo iPhone.", true);
  const submit = event.currentTarget.querySelector('[type="submit"]');
  submit.disabled = true;
  message("Przygotowuję wybrany panel…");
  try {
    const user = await currentAccountUser();
    if (!user) throw new Error("Sesja wygasła. Zaloguj się ponownie.");
    await saveDevice(device, device === "phone" ? platform : null);
    // Jednorazowe wznowienie po przeładowaniu nie przechowuje PIN-u ani uprawnień.
    sessionStorage.setItem(ENTRY_TICKET, JSON.stringify({ userId: user.id, device, platform, at: Date.now() }));
    localStorage.setItem("hs-ui-mode", device === "phone" ? "phone" : "computer");
    localStorage.setItem("hs-phone-platform", device === "phone" ? platform : "");
    const url = new URL(location.href);
    ["auth", "view", "desktop", "app", "wroc"].forEach(key => url.searchParams.delete(key));
    url.searchParams.set("ui", device === "phone" ? "phone" : "computer");
    url.hash = "";
    location.replace(url.toString());
  } catch (error) { submit.disabled = false; message(error.message, true); }
});
$("pinSetupForm")?.addEventListener("submit", async event => { event.preventDefault(); const pin = $("setupPin").value, repeat = $("setupPinRepeat").value; if (!/^\d{4}$|^\d{6}$/.test(pin)) return message("PIN musi mieć dokładnie 4 albo 6 cyfr.", true); if (pin !== repeat) return message("Numery PIN nie są identyczne.", true); try { await savePin(pin); message("PIN zapisany. Otwieram bezpieczny panel…"); setTimeout(enterPanel, 280); } catch (error) { message(error.message, true); } });

accountClient.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session?.user) {
    recoveryUntil = Date.now() + 10 * 60000; recoveryUserId = session.user.id;
    returnedWithEmailToken = false;
    $('publicHome').hidden = true; $('authDialog').hidden = false; section('reset-password');
    message('Link został potwierdzony. Ustaw nowe hasło.'); return;
  }
  if (event === 'SIGNED_OUT') { recoveryUntil = 0; recoveryUserId = null; }
  const returnedFromEmail = event === "SIGNED_IN" && returnedWithEmailToken && !!session;
  let pendingEntry = false;
  try { pendingEntry = !!sessionStorage.getItem(ENTRY_TICKET); } catch (_) {}
  const confirmedRoute = new URLSearchParams(location.search).get("auth") === "confirmed";
  if (event === "INITIAL_SESSION" && !session && pendingEntry) {
    // Przeterminowana przepustka urządzenia nie może w kółko uruchamiać logowania.
    try { sessionStorage.removeItem(ENTRY_TICKET); } catch (_) {}
  }
  if (returnedFromEmail || (event === "INITIAL_SESSION" && (pendingEntry || confirmedRoute))) {
    returnedWithEmailToken = false;
    $("authDialog").hidden = false;
    setTimeout(async () => {
      try {
        const user = await currentAccountUser();
        if (user && pendingEntry) takeDeviceEntry(user);
        await continueWithSession(user);
      } catch (error) { showLogin(); message(explainAuthError(error), true); }
    }, 0);
  }
});
document.getElementById('forgotPasswordBtn')?.addEventListener('click',()=>{section('forgot-password');message('');});
document.getElementById('forgotPasswordForm')?.addEventListener('submit',async event=>{
  event.preventDefault(); const button=event.currentTarget.querySelector('button[type=submit]'); button.disabled=true;
  try { await requestPasswordReset(event.currentTarget.elements.email.value); message('Jeśli dla tego adresu istnieje konto, otrzymasz link do ustawienia nowego hasła. Sprawdź też Spam.'); }
  catch(error){message(error.message,true);} finally{button.disabled=false;}
});
document.getElementById('resetPasswordForm')?.addEventListener('submit',async event=>{
  event.preventDefault();if(resetBusy)return;
  const form=event.currentTarget, password=form.elements.password.value, repeat=form.elements.password_repeat.value;
  if(!recoveryUserId || Date.now()>=recoveryUntil)return message('Link wygasł lub nie został potwierdzony. Poproś o nowy link.',true);
  if(password.length<10 || password.length>128 || password!==repeat)return message('Wpisz dwa identyczne hasła o długości od 10 do 128 znaków.',true);
  resetBusy=true;const button=form.querySelector('button[type=submit]');button.disabled=true;
  try {
    const user=await currentAccountUser(); if(!user || user.id!==recoveryUserId)throw new Error('Sesja odzyskiwania konta wygasła.');
    const {error}=await accountClient.auth.updateUser({password});if(error)throw error;
    recoveryUntil=0;recoveryUserId=null;form.reset();section('login');
    message('Nowe hasło zostało zapisane. Wróć do logowania. PIN nie został zmieniony.');
  }catch(error){message(explainAuthError(error),true);}finally{resetBusy=false;button.disabled=false;}
});
// Sygnalizuje stronie głównej, że kliknięcie „Zaloguj się” może już otworzyć okno.
window.__authReadyResolve?.();
