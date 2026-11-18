import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.119.0";

type Client = SupabaseClient;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, data: unknown) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

// Dependencies are injected so tests never delete a real account.
export function createDeleteAccountHandler({ admin, verifyPassword }: {
  admin: Client;
  verifyPassword: (email: string, password: string) => Promise<boolean>;
}) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return json(405, { error: "Use POST." });
    const jwt = request.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!jwt) return json(401, { error: "Entre na sua conta para excluí-la." });
    let body;
    try {
      const raw = await request.text();
      if (raw.length > 4096) return json(413, { error: "Solicitação muito grande." });
      body = JSON.parse(raw);
    } catch { return json(400, { error: "Solicitação inválida." }); }
    if (body?.confirmation !== "EXCLUIR" || typeof body.password !== "string" || !body.password || body.password.length > 200) {
      return json(400, { error: "Informe sua senha atual e digite EXCLUIR." });
    }
    let touchedMedia = false;
    try {
      // A live Auth lookup rejects expired tokens and tokens for deleted users.
      // Never take an owner ID or email from the request body or user metadata.
      const identity = await admin.auth.getUser(jwt);
      const user = identity.data.user;
      if (identity.error || !user?.email || !/^[0-9a-f-]{36}$/i.test(user.id)) return json(401, { error: "Sua sessão expirou. Entre novamente." });
      if (!(await verifyPassword(user.email, body.password))) return json(401, { error: "A senha atual está incorreta." });
      let bucket = admin.storage.from("character-portraits");
      let requestsLeft = 3000;
      async function removeFolder(folder: string, depth = 0): Promise<void> {
        if (depth > 10) throw Error("Media depth limit");
        while (true) {
          if (--requestsLeft < 0) throw Error("Media request limit");
          // Always re-list page zero after removing children, avoiding skipped objects.
          const listed = await bucket.list(folder, { limit: 100, offset: 0, sortBy: { column: "name", order: "asc" } });
          if (listed.error) throw listed.error;
          if (!listed.data?.length) return;
          const files: string[] = [];
          for (const item of listed.data) {
            if (!item.name || item.name.includes("/") || item.name === "." || item.name === "..") throw Error("Invalid media path");
            const path = `${folder}/${item.name}`;
            if (item.id) files.push(path); else await removeFolder(path, depth + 1);
          }
          if (files.length) {
            touchedMedia = true;
            const removed = await bucket.remove(files);
            if (removed.error) throw removed.error;
          }
        }
      }
      // Supabase cannot delete Auth users who still own Storage objects.
      await removeFolder(user.id);
      bucket = admin.storage.from("campaign-documents");
      await removeFolder(user.id);
      const revoked = await admin.auth.admin.signOut(jwt, "global");
      if (revoked.error) throw revoked.error;
      // characters/system_presets cascade via their existing auth.users foreign keys.
      const deleted = await admin.auth.admin.deleteUser(user.id, false);
      if (deleted.error) throw deleted.error;
      return json(200, { deleted: true, userId: user.id });
    } catch {
      return json(503, { error: touchedMedia
        ? "A exclusão não foi concluída. Algumas fotos podem já ter sido removidas. Tente novamente; se necessário, entre novamente na conta."
        : "Não foi possível concluir a exclusão. Verifique a conexão e tente novamente." });
    }
  };
}

// Hosted entry point. Privileged keys are read only inside the Edge Function.
const envKey = (name: string, legacy: string) => {
  const dictionary = Deno.env.get(name);
  return (dictionary ? JSON.parse(dictionary).default : undefined) || Deno.env.get(legacy) || "";
};
const url = Deno.env.get("SUPABASE_URL") || "";
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, envKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"), options);
Deno.serve(createDeleteAccountHandler({
  admin,
  verifyPassword: async (email, password) => {
    // Isolated client: reauthentication cannot replace the app session or admin client.
    const verifier = createClient(url, envKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"), options);
    const result = await verifier.auth.signInWithPassword({ email, password });
    if (result.error) {
      if (result.error.code === "invalid_credentials") return false;
      throw result.error;
    }
    const valid = result.data.user?.email?.toLowerCase() === email.toLowerCase();
    const signedOut = await verifier.auth.signOut({ scope: "local" });
    if (signedOut.error) throw signedOut.error;
    return valid;
  },
}));

