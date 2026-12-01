import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: {} }));

import { toOverrides } from '@/lib/services/menu-permissions';

describe('toOverrides', () => {
  it('keeps known keys with boolean values', () => {
    expect(toOverrides([
      { menu_key: 'orders', is_visible: false },
      { menu_key: 'depots', is_visible: true },
    ])).toEqual({ orders: false, depots: true });
  });

  it('drops unknown keys, super-admin-only keys and non-boolean values', () => {
    expect(toOverrides([
      { menu_key: 'unknown', is_visible: true },
      { menu_key: 'role-menus', is_visible: true },
      { menu_key: 'orders', is_visible: 'yes' },
      { menu_key: null, is_visible: true },
    ])).toEqual({});
  });
});
