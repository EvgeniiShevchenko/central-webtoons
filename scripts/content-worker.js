// Bundled with readResource and the verified catalog by export-content.ts.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/v1/")) {
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response(null, { status: 404 });
    }
    const headers = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, HEAD, OPTIONS" };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405, headers: {...headers, allow: "GET, HEAD, OPTIONS"} });
    try {
      const value = readResource(resources, url.pathname, url.searchParams);
      return new Response(request.method === "HEAD" ? null : JSON.stringify(value), {
        headers: { ...headers, "content-type": "application/json; charset=utf-8" },
      });
    } catch (error) {
      const status = error instanceof ContentError ? error.status : 500;
      return new Response(request.method === "HEAD" ? null : JSON.stringify({ error: status >= 500 ? "Unavailable" : error.message }), {
        status, headers: { ...headers, "content-type": "application/json; charset=utf-8" },
      });
    }
  }
};
