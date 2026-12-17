const QA_EMAIL = "pass-expansion-release-qa@example.invalid";
const QA_HOST = "qa-hordas-passe.fronteiramorta.pages.dev";

function deny(status) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

export async function onRequest({ request, next }) {
  if (new URL(request.url).hostname !== QA_HOST) return deny(404);
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return deny(401);
  let user;
  try {
    const result = await fetch("https://udoxuzyvyuxrqektdrxf.supabase.co/auth/v1/user", {
      headers: { apikey: "sb_publishable_8serkqz1z5k9fZLnDxMNlQ_hv_PF88z", Authorization: authorization },
      cache: "no-store",
    });
    if (result.status === 401 || result.status === 403) return deny(401);
    if (!result.ok) return deny(503);
    user = await result.json();
  } catch {
    return deny(503);
  }
  if (user?.role !== "authenticated" || user.email !== QA_EMAIL || !user.email_confirmed_at) return deny(403);
  const response = await next();
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  return new Response(response.body, { status: response.status, headers });
}
