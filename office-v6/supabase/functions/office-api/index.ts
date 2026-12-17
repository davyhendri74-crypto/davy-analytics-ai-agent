import { withSupabase } from "npm:@supabase/server";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Vary": "Origin",
};

function json(data: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, ...extra, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export default {
  fetch: async (req: Request) => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    return withSupabase({ auth: "user" }, async (request: Request, ctx: { userClaims?: { sub?: string; role?: string } }) => {
      const url = new URL(request.url);
      if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { Allow: "GET, OPTIONS" });
      if (url.pathname.endsWith("/health")) return json({
        service: "Davy AI Office API", version: "0.1.0", status: "operational",
        authentication: "required", timestamp: new Date().toISOString(),
      });
      if (url.pathname.endsWith("/v1/session")) return json({
        authenticated: true, subject: ctx.userClaims?.sub ?? null,
        role: ctx.userClaims?.role ?? null, service: "Davy AI Office",
      });
      return json({ error: "not_found", message: "Endpoint tidak tersedia." }, 404);
    })(req);
  },
};
