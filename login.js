// The only public code. The dashboard itself arrives after sign-in.
const API = "https://dadmucolstbfrjqeekbj.supabase.co";
// Publishable key: made to be public. It gives no access to data without a permitted sign-in.
const link = new URLSearchParams(location.hash.slice(1));
const badLink = link.has("error_code");
if (badLink) history.replaceState(null, "", location.pathname);
const sb = window.supabase.createClient(API, "sb_publishable_CKhLwZW4hng_Rg16DQUrcw_sbPc_4II");
const $ = (id) => document.getElementById(id);

function show(name, message = "") {
  for (const id of ["login", "frame", "app"]) $(id).hidden = id !== name;
  $("message").textContent = message;
  $("submit").disabled = false;
}

// The one form has three uses: signing in, asking for a reset link, and choosing a new password.
const MODES = {
  signin: { title: "Sign in", button: "Sign in", other: "Forgot password?" },
  forgot: { title: "Reset your password", button: "Send reset link", other: "Back to sign in", hint: "Enter your email and we'll send you a link to choose a new password." },
  reset: { title: "Choose a new password", button: "Save password", hint: "Use at least 10 characters." },
};
let mode = "signin";
function setMode(next) {
  mode = next;
  const m = MODES[mode];
  $("title").textContent = m.title;
  $("hint").textContent = m.hint ?? "";
  $("submit").textContent = m.button;
  $("switch").textContent = m.other ?? "";
  $("switch").hidden = !m.other;
  $("email-row").hidden = $("email").disabled = mode === "reset";
  $("password-row").hidden = $("password").disabled = mode === "forgot";
  $("password-label").textContent = mode === "reset" ? "New password" : "Password";
  $("password").autocomplete = mode === "reset" ? "new-password" : "current-password";
  $("password").minLength = mode === "reset" ? 10 : 0;
  $("message").textContent = "";
  $("message").className = "";
  peek(false);
}
function peek(on) {
  $("password").type = on ? "text" : "password";
  $("peek").textContent = on ? "Hide" : "Show";
  $("peek").setAttribute("aria-label", on ? "Hide password" : "Show password");
  $("peek").setAttribute("aria-pressed", on);
}
$("peek").addEventListener("click", () => peek($("password").type === "password"));
$("switch").addEventListener("click", () => { setMode(mode === "signin" ? "forgot" : "signin"); $("email").focus(); });

// The dashboard's code stays in this browser until the person signs out, so it is only downloaded again after a change.
const KEPT = ["av-version", "av-app"];
const kept = () => { try { const [version, source] = KEPT.map((k) => localStorage.getItem(k)); return version && source ? { version, source } : null; } catch { return null; } };
const keep = (...values) => { try { KEPT.forEach((k, i) => (values[i] ? localStorage.setItem(k, values[i]) : localStorage.removeItem(k))); } catch { try { localStorage.removeItem(KEPT[0]); } catch {} } };
async function load(source) {
  const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
  try { return (await import(url)).default; } finally { URL.revokeObjectURL(url); }
}

async function open() {
  show("frame");
  const mine = kept(), early = mine && load(mine.source).catch(() => null);
  const { data, error, status } = await sb.rpc("app_start", { have: mine?.version ?? null });
  if (error && !status) return show("login", "Can't reach the server. Check your connection and try again.");
  if (status === 401 || (!error && !data)) {
    await sb.auth.signOut({ scope: "local" });
    keep();
    return show("login", data === null && !error ? "This account doesn't have access. Ask an admin." : "Please sign in again.");
  }
  if (error) return show("login", "The dashboard couldn't load. Please try again.");
  if (data.source) keep(data.version, data.source);
  try {
    const start = data.source ? await load(data.source) : (await early) ?? (await load(mine.source));
    show("app");
    start({ root: $("app"), sb, me: data.me });
  } catch (e) {
    keep(); // so that the next try downloads it again
    show("login", "The dashboard couldn't load. Please try again.");
    throw e;
  }
}

async function sendLink() {
  const { error } = await sb.auth.resetPasswordForEmail($("email").value.trim(), { redirectTo: location.origin + location.pathname });
  $("submit").disabled = false;
  if (error?.status === 429) return void ($("message").textContent = "Too many reset emails were sent. Try again in an hour, or ask your admin to set a new password.");
  if (error && !error.status) return void ($("message").textContent = "Can't reach the server. Check your connection and try again.");
  // The same answer for every address, so nobody can find out who has an account.
  $("message").className = "fine";
  $("message").textContent = "If this email has access, a reset link is on its way. If nothing arrives in a few minutes, check spam or ask your admin to set a new password.";
}
async function savePassword() {
  const { error } = await sb.auth.updateUser({ password: $("password").value });
  $("submit").disabled = false;
  if (error) return void ($("message").textContent = error.code === "same_password" ? "That is your current password. Choose a different one."
    : error.code === "weak_password" ? "That password is too easy to guess. Choose a longer one." : "The password couldn't be saved. Ask for a new reset link and try again.");
  $("password").value = "";
  setMode("signin");
  open();
}
$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("submit").disabled = true;
  $("message").textContent = "";
  $("message").className = "";
  if (mode === "forgot") return sendLink();
  if (mode === "reset") return savePassword();
  const { data, error } = await sb.auth.signInWithPassword({ email: $("email").value.trim(), password: $("password").value });
  if (error) return show("login", error.status === 400 ? "Wrong email or password." : "Sign-in failed. Please try again.");
  $("password").value = "";
  peek(false);
  open();
});

sb.auth.onAuthStateChange((event) => {
  if (event !== "SIGNED_OUT") return;
  keep();
  if (!$("app").hidden) location.reload();
});
sb.auth.getSession().then(({ data }) => {
  if (badLink) { setMode("forgot"); return show("login", "That reset link has expired or was already used. Ask for a new one."); }
  if (data.session && link.get("type") === "recovery") { setMode("reset"); return show("login"); }
  data.session ? open() : show("login");
});
