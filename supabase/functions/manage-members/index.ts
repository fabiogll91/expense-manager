import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const appUrl = Deno.env.get("APP_URL")
const allowedOrigin = (origin: string | null) => {
  if (!origin) return appUrl ?? "null"
  if (appUrl && origin === new URL(appUrl).origin) return origin
  if (/^http:\/\/localhost(:\d+)?$/.test(origin)) return origin
  return "null"
}
const corsHeadersFor = (origin: string | null) => ({
  "Access-Control-Allow-Origin": allowedOrigin(origin),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
})

Deno.serve(async (req) => {
  const corsHeaders = corsHeadersFor(req.headers.get("Origin"))
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders })
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)

  const authorization = req.headers.get("Authorization")
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Autenticazione richiesta" }, 401)

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: { user }, error: authError } = await callerClient.auth.getUser()
  if (authError || !user) return json({ error: "Sessione non valida" }, 401)

  let body: { action?: string; workspaceId?: string; email?: string; userId?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: "Richiesta non valida" }, 400)
  }

  const workspaceId = body.workspaceId
  if (!workspaceId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId)) {
    return json({ error: "Workspace non valido" }, 400)
  }

  const { data: callerMembership, error: membershipError } = await admin
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (membershipError || callerMembership?.role !== "owner") {
    return json({ error: "Solo il proprietario può gestire i membri" }, 403)
  }

  if (body.action === "list") {
    const { data: memberships, error } = await admin
      .from("workspace_members")
      .select("user_id, role, joined_at")
      .eq("workspace_id", workspaceId)
      .order("joined_at", { ascending: true })
    if (error) return json({ error: "Impossibile caricare i membri" }, 500)

    const members = await Promise.all((memberships ?? []).map(async (membership) => {
      const { data } = await admin.auth.admin.getUserById(membership.user_id)
      return {
        userId: membership.user_id,
        email: data.user?.email ?? "Email non disponibile",
        role: membership.role,
        joinedAt: membership.joined_at,
      }
    }))
    return json({ members })
  }

  if (body.action === "invite") {
    const email = body.email?.trim().toLowerCase()
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "Inserisci un indirizzo email valido" }, 400)
    }
    if (email === user.email?.toLowerCase()) return json({ error: "Sei già proprietario di questa cassa" }, 400)

    const { data: users, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
    if (usersError) return json({ error: "Impossibile verificare l'account invitato" }, 500)
    const existing = users.users.find((candidate) => candidate.email?.toLowerCase() === email)
    if (existing) {
      return json({ error: "Questa email ha già un account. L'invito automatico è disponibile per nuovi account." }, 409)
    }

    const { data: invitation, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: Deno.env.get("APP_URL") ?? undefined,
      data: { invited_to_workspace: workspaceId },
    })
    if (inviteError || !invitation.user) {
      return json({ error: inviteError?.message ?? "Invito non riuscito" }, 400)
    }

    const { error: insertError } = await admin.from("workspace_members").insert({
      workspace_id: workspaceId,
      user_id: invitation.user.id,
      role: "member",
    })
    if (insertError) {
      // Do not leave an invited account silently attached to no workspace.
      await admin.auth.admin.deleteUser(invitation.user.id)
      return json({ error: "Email di invito inviata ma associazione alla cassa non riuscita. Contatta l'amministratore." }, 500)
    }
    return json({ ok: true, message: "Invito inviato. L'accesso sarà attivo dopo l'accettazione dell'email." })
  }

  if (body.action === "remove") {
    const targetUserId = body.userId
    if (!targetUserId || targetUserId === user.id) return json({ error: "Non puoi rimuovere il proprietario" }, 400)
    const { data: target, error: targetError } = await admin
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", workspaceId)
      .eq("user_id", targetUserId)
      .maybeSingle()
    if (targetError || !target) return json({ error: "Membro non trovato" }, 404)
    if (target.role === "owner") return json({ error: "Non puoi rimuovere un proprietario" }, 400)

    const { error } = await admin.from("workspace_members")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("user_id", targetUserId)
    if (error) return json({ error: "Rimozione del membro non riuscita" }, 500)
    return json({ ok: true })
  }

  return json({ error: "Azione non riconosciuta" }, 400)
})
