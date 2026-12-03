# Deploy gestione membri

La UI chiama la Supabase Edge Function `manage-members`. La chiave `service_role` viene letta esclusivamente nell'ambiente server della funzione: non inserirla mai nelle variabili `VITE_*` né nel frontend.

## 1. Configura URL e email

Nel progetto Supabase:

1. Apri **Project Settings → Authentication → URL Configuration**.
2. Imposta il Site URL sull'URL pubblico della PWA.
3. Aggiungi lo stesso URL (e gli eventuali URL locali di sviluppo) alla Redirect URLs allow list.
4. Configura **Authentication → SMTP Settings** con un provider email. Il servizio email predefinito di Supabase è limitato e non è adatto a un uso reale.

## 2. Distribuisci la funzione

Con Supabase CLI installata e autenticata:

```bash
supabase link --project-ref ipsfvpnywrkcanzfdstn
supabase functions deploy manage-members
supabase secrets set APP_URL=https://IL-TUO-DOMINIO
```

Sostituisci `https://IL-TUO-DOMINIO` con l'URL effettivo della PWA, senza slash finale. Le variabili `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` sono fornite all'ambiente Edge Functions da Supabase. Non copiarle nel codice client.

Per test locale, la funzione accetta origini `http://localhost`.

## 3. Comportamento

- Solo il proprietario può elencare, invitare e rimuovere membri.
- L'invito viene spedito da Supabase Auth; il nuovo utente viene associato alla cassa e ottiene accesso dopo aver accettato l'email.
- Gli account già esistenti non vengono aggiunti automaticamente: in questa prima versione l'invito è per nuovi account.
- Rimuovere un membro revoca il suo accesso alla cassa, ma non elimina il suo account Supabase.
- Non è previsto un limite fisso al numero di membri.

## 4. Verifica

Dopo il deploy, accedi come proprietario, invia un invito a un indirizzo email nuovo e verifica la ricezione del messaggio. Accetta l'invito, crea la password se richiesto e accedi. Verifica poi che il membro compaia nell'elenco e che il proprietario possa rimuoverlo.
