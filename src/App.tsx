import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, LoaderCircle, LockKeyhole, Mail, Trash2, UserPlus, Wallet } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type Workspace = { id: string; name: string; role: string }
type Member = { userId: string; email: string; role: string; joinedAt: string }

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [membersLoading, setMembersLoading] = useState(false)
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [password, setPassword] = useState('')
  const [workspaceName, setWorkspaceName] = useState('Cassa comune')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setError(error.message)
      setSession(data.session)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user) { setWorkspace(null); return }
    let active = true
    const loadWorkspace = async () => {
      setLoading(true)
      const { data, error: queryError } = await supabase
        .from('workspace_members')
        .select('role, workspaces(id, name)')
        .eq('user_id', session.user.id)
        .limit(1)
        .maybeSingle()
      if (!active) return
      if (queryError) setError(queryError.message)
      const related = data?.workspaces as unknown as { id: string; name: string } | null
      setWorkspace(related ? { ...related, role: data?.role ?? 'member' } : null)
      setLoading(false)
    }
    void loadWorkspace()
    return () => { active = false }
  }, [session])

  useEffect(() => {
    if (!supabase || !workspace || workspace.role !== 'owner') { setMembers([]); return }
    let active = true
    setMembersLoading(true)
    supabase.functions.invoke('manage-members', {
      body: { action: 'list', workspaceId: workspace.id },
    }).then(({ data, error: invokeError }) => {
      if (!active) return
      if (invokeError) setError(invokeError.message)
      else setMembers((data?.members ?? []) as Member[])
      setMembersLoading(false)
    })
    return () => { active = false }
  }, [workspace])

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError(''); setMessage('')
    const result = mode === 'signup'
      ? await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (result.error) setError(result.error.message)
    else if (mode === 'signup' && !result.data.session) setMessage('Registrazione ricevuta. Controlla la casella email e conferma l’indirizzo prima di accedere.')
    setBusy(false)
  }

  const createWorkspace = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !session?.user) return
    setBusy(true); setError('')
    const { data, error: insertError } = await supabase
      .from('workspaces')
      .insert({ name: workspaceName.trim() || 'Cassa comune', created_by: session.user.id })
      .select('id, name')
      .single()
    if (insertError) setError(insertError.message)
    else setWorkspace({ ...data, role: 'owner' })
    setBusy(false)
  }

  const inviteMember = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !workspace) return
    setBusy(true); setError(''); setMessage('')
    const { data, error: invokeError } = await supabase.functions.invoke('manage-members', {
      body: { action: 'invite', workspaceId: workspace.id, email: inviteEmail.trim() },
    })
    if (invokeError) setError(invokeError.message)
    else if (data?.error) setError(data.error)
    else {
      setMessage(data?.message ?? 'Invito inviato.')
      setInviteEmail('')
      const refreshed = await supabase.functions.invoke('manage-members', { body: { action: 'list', workspaceId: workspace.id } })
      if (!refreshed.error) setMembers((refreshed.data?.members ?? []) as Member[])
    }
    setBusy(false)
  }

  const removeMember = async (member: Member) => {
    if (!supabase || !workspace || !window.confirm(`Rimuovere ${member.email} dalla cassa?`)) return
    setBusy(true); setError(''); setMessage('')
    const { data, error: invokeError } = await supabase.functions.invoke('manage-members', {
      body: { action: 'remove', workspaceId: workspace.id, userId: member.userId },
    })
    if (invokeError) setError(invokeError.message)
    else if (data?.error) setError(data.error)
    else {
      setMembers(current => current.filter(item => item.userId !== member.userId))
      setMessage('Membro rimosso.')
    }
    setBusy(false)
  }

  const signOut = async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setWorkspace(null)
    setMembers([])
  }

  if (!isSupabaseConfigured || !supabase) {
    return <main className="grid min-h-screen place-items-center bg-slate-950 p-6 text-slate-100"><section className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-7"><Wallet className="mb-5 text-emerald-400" size={30}/><h1 className="text-2xl font-semibold">Expense Manager</h1><p className="mt-3 text-sm leading-6 text-slate-400">Configurazione Supabase mancante. Inserisci VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nelle variabili d’ambiente del progetto.</p></section></main>
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 px-5 py-10 text-slate-100">
      <div className="w-full max-w-lg">
        <header className="mb-8 flex items-center gap-3"><div className="rounded-2xl bg-emerald-400/10 p-3 text-emerald-400"><Wallet size={24}/></div><div><p className="text-xs font-semibold tracking-[0.2em] text-emerald-400">GESTIONE CONDIVISA</p><h1 className="text-xl font-semibold">Expense Manager</h1></div></header>
        <section className="rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl sm:p-8">
          {loading ? <div className="flex items-center gap-3 py-8 text-sm text-slate-400"><LoaderCircle className="animate-spin" size={18}/> Caricamento…</div> : !session ? <>
            <h2 className="text-2xl font-semibold">{mode === 'login' ? 'Accedi' : 'Crea un account'}</h2>
            <p className="mt-2 text-sm text-slate-400">Accedi alla tua cassa condivisa.</p>
            <form onSubmit={submitAuth} className="mt-7 space-y-4">
              <label className="block text-sm text-slate-300">Email<div className="mt-2 flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-950 px-3"><Mail size={17} className="text-slate-500"/><input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="w-full bg-transparent py-3 outline-none placeholder:text-slate-600" placeholder="nome@email.com"/></div></label>
              <label className="block text-sm text-slate-300">Password<div className="mt-2 flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-950 px-3"><LockKeyhole size={17} className="text-slate-500"/><input required minLength={6} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={e=>setPassword(e.target.value)} className="w-full bg-transparent py-3 outline-none" placeholder="Almeno 6 caratteri"/></div></label>
              <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-slate-950 disabled:opacity-60">{busy ? <LoaderCircle className="animate-spin" size={18}/> : <ArrowRight size={18}/>} {mode === 'login' ? 'Accedi' : 'Registrati'}</button>
            </form>
            <button onClick={()=>{setMode(mode === 'login' ? 'signup' : 'login');setError('');setMessage('')}} className="mt-5 w-full text-sm text-slate-400 hover:text-white">{mode === 'login' ? 'Non hai un account? Registrati' : 'Hai già un account? Accedi'}</button>
          </> : workspace ? <>
            <p className="text-xs font-semibold tracking-[0.18em] text-emerald-400">ACCESSO EFFETTUATO</p>
            <h2 className="mt-3 text-2xl font-semibold">{workspace.name}</h2>
            <p className="mt-2 text-sm text-slate-400">Ruolo: {workspace.role === 'owner' ? 'Proprietario' : 'Membro'}</p>
            {workspace.role === 'owner' && <>
              <div className="mt-7 border-t border-slate-800 pt-6">
                <h3 className="font-semibold">Membri della cassa</h3>
                <p className="mt-1 text-sm text-slate-400">Invita altre persone tramite email. Non è previsto un limite fisso.</p>
                <form onSubmit={inviteMember} className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <input required type="email" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} placeholder="email da invitare" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm outline-none focus:border-emerald-400"/>
                  <button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 disabled:opacity-60"><UserPlus size={17}/> Invita</button>
                </form>
                <div className="mt-5 space-y-2">
                  {membersLoading ? <p className="text-sm text-slate-500">Caricamento membri…</p> : members.map(member => <div key={member.userId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 px-3 py-3"><div className="min-w-0"><p className="truncate text-sm">{member.email}</p><p className="mt-1 text-xs text-slate-500">{member.role === 'owner' ? 'Proprietario' : 'Membro'}</p></div>{member.role !== 'owner' && <button type="button" disabled={busy} onClick={()=>void removeMember(member)} aria-label={`Rimuovi ${member.email}`} title="Rimuovi membro" className="rounded-lg p-2 text-slate-500 hover:bg-red-950 hover:text-red-300 disabled:opacity-40"><Trash2 size={17}/></button>}</div>)}
                  {!membersLoading && members.length === 0 && <p className="text-sm text-slate-500">Nessun membro trovato.</p>}
                </div>
              </div>
            </>}
            {workspace.role !== 'owner' && <p className="mt-6 rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm text-slate-300">Sei membro di questa cassa. La gestione dei membri è riservata al proprietario.</p>}
            <button onClick={signOut} className="mt-7 text-sm text-slate-400 hover:text-white">Esci</button>
          </> : <>
            <h2 className="text-2xl font-semibold">Crea la tua cassa</h2><p className="mt-2 text-sm leading-6 text-slate-400">Non risulti ancora membro di una cassa. Crea il workspace iniziale; potrai condividerlo tramite invito email.</p>
            <form onSubmit={createWorkspace} className="mt-6 space-y-4"><label className="block text-sm text-slate-300">Nome cassa<input value={workspaceName} onChange={e=>setWorkspaceName(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 outline-none focus:border-emerald-400"/></label><button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-slate-950 disabled:opacity-60">{busy ? <LoaderCircle className="animate-spin" size={18}/> : null} Crea cassa</button></form>
          </>}
          {message && <p role="status" className="mt-5 rounded-xl border border-emerald-900 bg-emerald-950/40 p-3 text-sm text-emerald-300">{message}</p>}
          {error && <p role="alert" className="mt-5 rounded-xl border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">{error}</p>}
        </section>
        <p className="mt-6 text-center text-xs text-slate-600">I dati sono accessibili solo agli utenti autorizzati.</p>
      </div>
    </main>
  )
}
