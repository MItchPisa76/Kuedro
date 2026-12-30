// The buttons of Google and Facebook, made with their own scripts (loaded only when one chooses them in the door, gate.ts: they may use cookies of their own, as privacy.html says). Each one gives `done` what the
// server checks (auth.ts enter), or null when the person gave up. They reject when the script does not load.

interface GoogleId { initialize(o: { client_id: string; callback: (r: { credential: string }) => void }): void; renderButton(at: HTMLElement, look: Record<string, unknown>): void }
interface FacebookSdk {
  init(o: { appId: string; version: string }): void;
  login(done: (r: { authResponse?: { accessToken: string } | null }) => void, o: { scope: string; auth_type: string }): void;
}
declare global { interface Window { google?: { accounts: { id: GoogleId } }; FB?: FacebookSdk } }

const GOOGLE = "https://accounts.google.com/gsi/client", FACEBOOK = "https://connect.facebook.net/it_IT/sdk.js", GRAPH = "v27.0";

const load = (src: string) => new Promise<void>((ok, no) => {
  const s = document.createElement("script");
  s.src = src; s.async = true; s.crossOrigin = src === FACEBOOK ? "anonymous" : null;
  s.onload = () => ok();
  s.onerror = () => { s.remove(); no(new Error("not loaded: " + src)); };
  document.head.append(s);
});

/** Puts Google's button in `at`. */
export async function googleButton(at: HTMLElement, clientId: string, done: (credential: string) => void): Promise<void> {
  if (!window.google?.accounts) await load(GOOGLE);
  const { id } = window.google!.accounts;
  id.initialize({ client_id: clientId, callback: (r) => done(r.credential) });
  id.renderButton(at, { theme: "outline", size: "large", text: "signin_with", locale: "it", width: 280 });
}

/** Makes Facebook's button work; it stays off until its script is ready, or the browser would block the window it opens. */
export async function facebookButton(button: HTMLButtonElement, appId: string, done: (accessToken: string | null) => void): Promise<void> {
  if (!window.FB) await load(FACEBOOK);
  const FB = window.FB!;
  FB.init({ appId, version: GRAPH });
  // rerequest: asks for the email again, if it was refused once
  button.onclick = () => FB.login((r) => done(r.authResponse?.accessToken ?? null), { scope: "email", auth_type: "rerequest" });
  button.disabled = false;
}
