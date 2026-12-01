-- Per-company menu visibility per staff role, managed by SUPER_ADMIN on
-- /dashboard/roles. A row overrides the hardcoded default in
-- lib/auth/permissions.ts (ROLE_MODULES); no row = default.
-- Turning a menu on also grants the module its page needs (API access);
-- turning it off hides the menu and blocks the page.
-- SUPER_ADMIN is never stored here: it always sees every menu.
-- Safe to deploy code first: when this table is missing the app uses the defaults.

create table if not exists public.role_menu_permissions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  role text not null,
  menu_key text not null,
  is_visible boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.users_profile(id),
  updated_by uuid references public.users_profile(id),
  is_deleted boolean not null default false,
  constraint role_menu_permissions_role_chk
    check (role in ('ADMIN', 'OWNER', 'SALES_MANAGER', 'SALES', 'ACCOUNTING', 'OPERATION')),
  constraint role_menu_permissions_key_chk check (menu_key ~ '^[a-z0-9-]{1,64}$'),
  constraint role_menu_permissions_uniq unique (company_id, role, menu_key)
);

alter table public.role_menu_permissions enable row level security;

drop policy if exists role_menu_permissions_company_read on public.role_menu_permissions;
create policy role_menu_permissions_company_read on public.role_menu_permissions
  for select using (
    company_id in (select up.company_id from public.users_profile up where up.id = auth.uid() and up.is_deleted = false)
  );
-- Writes go through /api/role-menu-permissions with the service role only.
