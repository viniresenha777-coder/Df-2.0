export function onRequestGet() {
  return Response.json({ authorized: true, sector: "D13" }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
