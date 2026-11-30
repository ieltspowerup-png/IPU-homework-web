import { env } from "cloudflare:workers";

// The publishable Supabase key is designed for browser use. Access to records
// is still controlled by Supabase Auth + Row Level Security; secret/admin keys
// are never returned by this endpoint.
export async function GET() {
  const url = env.SUPABASE_URL as string | undefined;
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY as string | undefined;
  const authRequested = env.IPU_AUTH_ENABLED === "true";
  const configured = Boolean(url && publishableKey);
  const enabled = authRequested && configured;

  return Response.json(
    {
      enabled: Boolean(enabled && url && publishableKey),
      authRequested,
      configured,
      url: url ?? null,
      publishableKey: publishableKey ?? null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
