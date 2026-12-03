-- Initial schema for Expense Manager
-- Apply with Supabase SQL Editor or Supabase CLI migrations.

create extension if not exists pgcrypto;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Cassa comune',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  color text not null default '#64748b',
  icon text not null default 'tag',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (workspace_id, name),
  unique (id, workspace_id)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category_id uuid,
  amount numeric(12,2) not null check (amount > 0),
  description text not null,
  expense_date date not null,
  paid_by uuid not null references auth.users(id) on delete restrict,
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expenses_category_workspace_fk
    foreign key (category_id, workspace_id)
    references public.categories(id, workspace_id)
    on delete set null (category_id)
);

create index expenses_workspace_date_idx
  on public.expenses (workspace_id, expense_date desc);
create index expenses_workspace_category_idx
  on public.expenses (workspace_id, category_id);
create index workspace_members_user_idx
  on public.workspace_members (user_id);

-- SECURITY DEFINER helpers avoid recursive RLS checks on workspace_members.
create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = target_workspace
      and wm.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_workspace_owner(target_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = target_workspace
      and wm.user_id = (select auth.uid())
      and wm.role = 'owner'
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.is_workspace_owner(uuid) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.is_workspace_owner(uuid) to authenticated;

-- Create the owner membership and default categories with each workspace.
create or replace function public.initialize_workspace()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.created_by, 'owner');

  insert into public.categories (workspace_id, name, color, icon, is_default)
  values
    (new.id, 'Casa', '#64748b', 'house', true),
    (new.id, 'Bollette', '#eab308', 'zap', true),
    (new.id, 'Supermercato', '#22c55e', 'shopping-cart', true),
    (new.id, 'Alimentari', '#16a34a', 'carrot', true),
    (new.id, 'Ristoranti', '#f97316', 'utensils', true),
    (new.id, 'Trasporti', '#0ea5e9', 'bus', true),
    (new.id, 'Automobile', '#6366f1', 'car', true),
    (new.id, 'Salute', '#ef4444', 'heart-pulse', true),
    (new.id, 'Shopping', '#a855f7', 'shopping-bag', true),
    (new.id, 'Abbonamenti', '#8b5cf6', 'repeat', true),
    (new.id, 'Viaggi', '#06b6d4', 'plane', true),
    (new.id, 'Svago', '#ec4899', 'ticket', true),
    (new.id, 'Altro', '#64748b', 'tag', true);

  return new;
end;
$$;

create trigger on_workspace_created
after insert on public.workspaces
for each row execute function public.initialize_workspace();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger expenses_set_updated_at
before update on public.expenses
for each row execute function public.set_updated_at();

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.categories enable row level security;
alter table public.expenses enable row level security;

revoke all on public.workspaces, public.workspace_members, public.categories, public.expenses from anon;
grant select, insert, update, delete on public.workspaces, public.workspace_members, public.categories, public.expenses to authenticated;

create policy "Members can view their workspaces"
on public.workspaces for select to authenticated
using (public.is_workspace_member(id));

create policy "Authenticated users can create a workspace for themselves"
on public.workspaces for insert to authenticated
with check (created_by = (select auth.uid()));

create policy "Owners can update their workspaces"
on public.workspaces for update to authenticated
using (public.is_workspace_owner(id))
with check (public.is_workspace_owner(id));

create policy "Owners can delete their workspaces"
on public.workspaces for delete to authenticated
using (public.is_workspace_owner(id));

create policy "Members can view workspace membership"
on public.workspace_members for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy "Owners can add workspace members"
on public.workspace_members for insert to authenticated
with check (public.is_workspace_owner(workspace_id));

create policy "Owners can change workspace member roles"
on public.workspace_members for update to authenticated
using (public.is_workspace_owner(workspace_id))
with check (public.is_workspace_owner(workspace_id));

create policy "Owners can remove workspace members"
on public.workspace_members for delete to authenticated
using (public.is_workspace_owner(workspace_id));

create policy "Members can view categories"
on public.categories for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy "Members can create categories"
on public.categories for insert to authenticated
with check (public.is_workspace_member(workspace_id));

create policy "Members can update categories"
on public.categories for update to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

create policy "Members can delete categories"
on public.categories for delete to authenticated
using (public.is_workspace_member(workspace_id));

create policy "Members can view expenses"
on public.expenses for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy "Members can create expenses"
on public.expenses for insert to authenticated
with check (
  public.is_workspace_member(workspace_id)
  and created_by = (select auth.uid())
  and exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = expenses.workspace_id
      and wm.user_id = expenses.paid_by
  )
);

create policy "Members can update expenses"
on public.expenses for update to authenticated
using (public.is_workspace_member(workspace_id))
with check (
  public.is_workspace_member(workspace_id)
  and exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = expenses.workspace_id
      and wm.user_id = expenses.paid_by
  )
);

create policy "Members can delete expenses"
on public.expenses for delete to authenticated
using (public.is_workspace_member(workspace_id));
