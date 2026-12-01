import { supabaseAdmin } from '@/lib/supabase/server';
import { isConfigurableMenuKey, type MenuOverrides } from '@/lib/auth/menu';

/**
 * Loads stored menu visibility overrides for one role of a company.
 * SUPER_ADMIN is never configurable, so it always gets `{}`. Any query error
 * (including the table not existing before its migration is applied) falls
 * back to `{}`, i.e. the hardcoded role defaults.
 *
 * @param companyId - company of the logged-in staff user
 * @param role - staff role
 */
export async function loadMenuOverrides(companyId: string | null | undefined, role: string | null | undefined): Promise<MenuOverrides> {
  if (!companyId || !role || role === 'SUPER_ADMIN') return {};
  try {
    const { data, error } = await supabaseAdmin
      .from('role_menu_permissions')
      .select('menu_key, is_visible')
      .eq('company_id', companyId)
      .eq('role', role)
      .eq('is_deleted', false);
    if (error || !data) return {};
    return toOverrides(data);
  } catch {
    return {};
  }
}

/** Converts raw rows into an override map, dropping unknown menu keys. */
export function toOverrides(rows: Array<{ menu_key: unknown; is_visible: unknown }>): MenuOverrides {
  const out: MenuOverrides = {};
  for (const row of rows) {
    const key = String(row.menu_key ?? '');
    if (isConfigurableMenuKey(key) && typeof row.is_visible === 'boolean') out[key] = row.is_visible;
  }
  return out;
}
