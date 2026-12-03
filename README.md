# Expense Manager

Shared expense tracker for two users.

## Stack
- React + TypeScript + Vite
- Tailwind CSS
- Supabase (PostgreSQL, Auth, Realtime)
- PWA for Android, iOS and Web

## Development
Requires Node.js 22+.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`.

## Build
```bash
npm run build
npm run preview
```

## Cloudflare Pages
- Build command: `npm run build`
- Output directory: `dist`
- Node.js: `22`

Never expose a Supabase service-role key in the frontend.
