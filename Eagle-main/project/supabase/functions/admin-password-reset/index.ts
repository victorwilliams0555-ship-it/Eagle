import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    const body = await req.json().catch(() => null);
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const code = typeof body?.code === "string" ? body.code : "";
    const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

    if (!username || !code || newPassword.length < 8) {
      return json({ error: "Enter your username, recovery code, and a new password of at least 8 characters." }, 400);
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: adminId, error: consumeError } = await admin.rpc("consume_admin_recovery_code", {
      p_username: username,
      p_code: code,
    });
    if (consumeError) throw consumeError;

    if (!adminId) {
      return json(
        { error: "The username or recovery code is not correct, or the code is no longer valid. Generate a new code from the admin panel." },
        401,
      );
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(String(adminId), { password: newPassword });
    if (updateError) throw updateError;

    return json({ ok: true });
  } catch (err) {
    console.error("admin-password-reset failed", err);
    return json({ error: "We could not reset your password right now. Please try again." }, 500);
  }
});
