
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceKey) {
      console.error("admin-delete-account: required Supabase environment variables are missing");
      return json({ error: "Account deletion is not configured on the server." }, 500);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!token) {
      return json({ error: "Please sign in again before deleting an account." }, 401);
    }

    // Verify the signed-in caller before checking administrator privileges.
    const caller = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: callerData, error: callerError } = await caller.auth.getUser(token);

    if (callerError || !callerData.user) {
      return json({ error: "Your session has expired. Please sign in again." }, 401);
    }

    const body = await req.json().catch(() => null);
    const targetId = typeof body?.userId === "string" ? body.userId : "";

    if (!UUID_PATTERN.test(targetId)) {
      return json({ error: "Choose a valid customer to delete." }, 400);
    }

    if (callerData.user.id === targetId) {
      return json({ error: "You cannot delete your own administrator account." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Read the administrator flag with the service role only after the caller's
    // access token has been verified by Supabase Auth.
    const { data: adminProfile, error: adminError } = await admin
      .from("profiles")
      .select("is_admin")
      .eq("id", callerData.user.id)
      .maybeSingle();

    if (adminError) throw adminError;

    if (!adminProfile?.is_admin) {
      return json({ error: "Admin access required" }, 403);
    }

    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id_document_path")
      .eq("id", targetId)
      .maybeSingle();

    if (targetError) throw targetError;

    if (!target) {
      return json({ error: "That customer no longer exists." }, 404);
    }

    if (target.id_document_path && target.id_document_path !== "admin/none") {
      const { error: removeError } = await admin.storage
        .from("id-documents")
        .remove([target.id_document_path]);

      if (removeError) throw removeError;
    }

    // Deleting the Auth user cascades to the profile and its dependent records.
    const { error: deleteError } = await admin.auth.admin.deleteUser(targetId);

    if (deleteError) throw deleteError;

    return json({ ok: true });
  } catch (err) {
    console.error("admin-delete-account failed", err);
    return json(
      { error: "The account could not be deleted. Please try again." },
      500
    );
  }
});
