// The only public code. The dashboard itself arrives after sign-in.
const API = "https://dadmucolstbfrjqeekbj.supabase.co";
// Publishable key: made to be public. It gives no access to data without a permitted sign-in.
const sb = window.supabase.createClient(API, "sb_publishable_CKhLwZW4hng_Rg16DQUrcw_sbPc_4II");
const $ = (id) => document.getElementById(id);

function show(name, message = "") {
  for (const id of ["login", "frame", "app"]) $(id).hidden = id !== name;
  $("message").textContent = message;
  $("submit").disabled = false;
}

async function open(session) {
  show("frame");
  let res;
  try {
    res = await fetch(`${API}/functions/v1/app`, { headers: { authorization: `Bearer ${session.access_token}` } });
  } catch {
    return show("login", "Can't reach the server. Check your connection and try again.");
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) await sb.auth.signOut({ scope: "local" });
    return show("login", res.status === 403 ? "This account doesn't have access. Ask an owner."
      : res.status === 401 ? "Please sign in again." : "The dashboard couldn't load. Please try again.");
  }
  const url = URL.createObjectURL(new Blob([await res.text()], { type: "text/javascript" }));
  try {
    const { default: start } = await import(url);
    show("app");
    start({ root: $("app"), sb });
  } finally {
    URL.revokeObjectURL(url);
  }
}

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("submit").disabled = true;
  $("message").textContent = "";
  const { data, error } = await sb.auth.signInWithPassword({ email: $("email").value.trim(), password: $("password").value });
  $("password").value = "";
  if (error) return show("login", error.status === 400 ? "Wrong email or password." : "Sign-in failed. Please try again.");
  open(data.session);
});

sb.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT" && !$("app").hidden) location.reload();
});
sb.auth.getSession().then(({ data }) => (data.session ? open(data.session) : show("login")));
