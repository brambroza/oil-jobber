import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaff, type GuardResult } from '@/lib/auth/api-guard';
import {
  CONFIGURABLE_MENUS,
  CONFIGURABLE_ROLES,
  defaultMenuVisible,
  isConfigurableMenuKey,
  type MenuOverrides,
} from '@/lib/auth/menu';
import { toOverrides } from '@/lib/services/menu-permissions';
import { supabaseAdmin } from '@/lib/supabase/server';
import { parseBody } from '@/lib/validation/common';

const TABLE = 'role_menu_permissions';

const roleSchema = z.enum(CONFIGURABLE_ROLES as [string, ...string[]], { errorMap: () => ({ message: 'บทบาทไม่ถูกต้อง' }) });

const saveSchema = z.object({
  role: roleSchema,
  visible: z
    .record(z.string(), z.boolean())
    .refine((v) => Object.keys(v).every(isConfigurableMenuKey), 'มีเมนูที่ไม่รู้จัก')
    .refine((v) => CONFIGURABLE_MENUS.every((m) => typeof v[m.key] === 'boolean'), 'ต้องระบุสิทธิ์ให้ครบทุกเมนู'),
});

/** Only SUPER_ADMIN may read or change menu permissions. */
async function requireSuperAdmin(): Promise<GuardResult> {
  const guard = await requireStaff();
  if (guard.response) return guard;
  if (guard.ctx.role !== 'SUPER_ADMIN') {
    return { response: NextResponse.json({ error: 'เฉพาะ SUPER_ADMIN เท่านั้นที่จัดการสิทธิ์เมนูได้' }, { status: 403 }) };
  }
  return guard;
}

/**
 * Returns the permission matrix: configurable menus, roles, hardcoded
 * defaults and the company's stored overrides per role.
 */
export async function GET() {
  const guard = await requireSuperAdmin();
  if (guard.response) return guard.response;

  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select('role, menu_key, is_visible')
    .eq('company_id', guard.ctx.companyId)
    .eq('is_deleted', false);

  const defaults: Record<string, MenuOverrides> = {};
  const overrides: Record<string, MenuOverrides> = {};
  for (const role of CONFIGURABLE_ROLES) {
    defaults[role] = Object.fromEntries(CONFIGURABLE_MENUS.map((m) => [m.key, defaultMenuVisible(role, m)]));
    overrides[role] = toOverrides((data ?? []).filter((row) => row.role === role));
  }

  return NextResponse.json({
    menus: CONFIGURABLE_MENUS.map(({ key, label, group, href, module }) => ({ key, label, group, href, module })),
    roles: CONFIGURABLE_ROLES,
    defaults,
    overrides,
    // Table missing = migration not applied yet; the page shows a warning and disables saving.
    table_ready: !error,
    table_error: error ? error.message : null,
  });
}

/** Saves the full menu visibility set of one role (upsert one row per menu). */
export async function PUT(req: NextRequest) {
  const guard = await requireSuperAdmin();
  if (guard.response) return guard.response;
  const { ctx } = guard;

  const parsed = parseBody(saveSchema, await req.json().catch(() => null));
  if (parsed.response) return parsed.response;
  const { role, visible } = parsed.data;

  const now = new Date().toISOString();
  const rows = CONFIGURABLE_MENUS.map((m) => ({
    company_id: ctx.companyId,
    role,
    menu_key: m.key,
    is_visible: visible[m.key],
    is_deleted: false,
    updated_at: now,
    updated_by: ctx.userId,
  }));

  const { error } = await supabaseAdmin
    .from(TABLE)
    .upsert(rows, { onConflict: 'company_id,role,menu_key' });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true, role, overrides: visible });
}

/** Resets one role back to the hardcoded defaults (soft delete of its overrides). */
export async function DELETE(req: NextRequest) {
  const guard = await requireSuperAdmin();
  if (guard.response) return guard.response;
  const { ctx } = guard;

  const role = roleSchema.safeParse(req.nextUrl.searchParams.get('role'));
  if (!role.success) return NextResponse.json({ error: 'บทบาทไม่ถูกต้อง' }, { status: 400 });

  const { error } = await supabaseAdmin
    .from(TABLE)
    .update({ is_deleted: true, updated_at: new Date().toISOString(), updated_by: ctx.userId })
    .eq('company_id', ctx.companyId)
    .eq('role', role.data)
    .eq('is_deleted', false);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true, role: role.data });
}
