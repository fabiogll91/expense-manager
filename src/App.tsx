import { CalendarDays, ChartNoAxesCombined, CirclePlus, Wallet } from 'lucide-react'
import { isSupabaseConfigured } from './lib/supabase'

const features = [
  { icon: CalendarDays, label: 'Calendario', detail: 'Le spese giorno per giorno' },
  { icon: ChartNoAxesCombined, label: 'Statistiche', detail: 'Riepiloghi e categorie' },
  { icon: Wallet, label: 'Cassa comune', detail: 'Un unico totale condiviso' },
]

export default function App() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-5 py-8 sm:px-8">
        <header className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium tracking-wide text-emerald-400">GESTIONE CONDIVISA</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Expense Manager</h1>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-3 text-emerald-400">
            <Wallet size={22} />
          </div>
        </header>

        <section className="mt-12 rounded-3xl border border-slate-800 bg-slate-900/80 p-6 sm:p-8">
          <p className="text-sm text-slate-400">CASSA COMUNE · QUESTO MESE</p>
          <p className="mt-3 text-4xl font-semibold tracking-tight">€ 0,00</p>
          <p className="mt-2 text-sm text-slate-400">Le spese registrate appariranno qui.</p>
          <button
            type="button"
            disabled
            className="mt-6 inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-emerald-500/40 px-4 py-3 text-sm font-semibold text-white/70"
            title="Disponibile dopo la configurazione del database"
          >
            <CirclePlus size={18} />
            Aggiungi spesa
          </button>
        </section>

        <section className="mt-6 grid gap-3 sm:grid-cols-3">
          {features.map(({ icon: Icon, label, detail }) => (
            <article key={label} className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <Icon className="text-emerald-400" size={21} />
              <h2 className="mt-4 font-medium">{label}</h2>
              <p className="mt-1 text-sm text-slate-400">{detail}</p>
            </article>
          ))}
        </section>

        <div className="mt-auto pt-10">
          <p className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm text-slate-400">
            {isSupabaseConfigured
              ? 'Configurazione Supabase rilevata. Il database verrà collegato nella prossima fase.'
              : 'Configurazione Supabase mancante: aggiungi le variabili VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.'}
          </p>
          <p className="mt-5 text-center text-xs text-slate-600">Expense Manager · versione iniziale</p>
        </div>
      </div>
    </main>
  )
}
