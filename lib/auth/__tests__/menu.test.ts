import { describe, expect, it } from 'vitest';
import {
  CONFIGURABLE_MENUS,
  MENU_DEFINITIONS,
  canAccessWithOverrides,
  findMenuForPath,
  isConfigurableMenuKey,
  resolveVisibleMenuKeys,
} from '@/lib/auth/menu';
import { canAccess } from '@/lib/auth/permissions';

describe('MENU_DEFINITIONS', () => {
  it('has unique keys and hrefs', () => {
    expect(new Set(MENU_DEFINITIONS.map((m) => m.key)).size).toBe(MENU_DEFINITIONS.length);
    expect(new Set(MENU_DEFINITIONS.map((m) => m.href)).size).toBe(MENU_DEFINITIONS.length);
  });

  it('keys satisfy the DB check constraint', () => {
    for (const m of MENU_DEFINITIONS) expect(m.key).toMatch(/^[a-z0-9-]{1,64}$/);
  });

  it('excludes super-admin-only menus from the configurable list', () => {
    expect(CONFIGURABLE_MENUS.some((m) => m.key === 'role-menus')).toBe(false);
    expect(isConfigurableMenuKey('role-menus')).toBe(false);
    expect(isConfigurableMenuKey('orders')).toBe(true);
    expect(isConfigurableMenuKey('nope')).toBe(false);
  });
});

describe('resolveVisibleMenuKeys', () => {
  it('returns nothing for a missing role', () => {
    expect(resolveVisibleMenuKeys(null)).toEqual([]);
  });

  it('gives SUPER_ADMIN every menu and ignores overrides', () => {
    const keys = resolveVisibleMenuKeys('SUPER_ADMIN', { orders: false });
    expect(keys).toHaveLength(MENU_DEFINITIONS.length);
    expect(keys).toContain('role-menus');
    expect(keys).toContain('orders');
  });

  it('uses role module defaults without overrides', () => {
    const keys = resolveVisibleMenuKeys('OPERATION');
    expect(keys).toEqual(expect.arrayContaining(['dashboard', 'orders', 'quotations', 'depots', 'refineries', 'customer-vehicles']));
    expect(keys).not.toContain('accounting');
    expect(keys).not.toContain('role-menus');
  });

  it('never shows the permission screen to ADMIN, even by override', () => {
    expect(resolveVisibleMenuKeys('ADMIN', { 'role-menus': true })).not.toContain('role-menus');
  });

  it('applies hide and show overrides', () => {
    const keys = resolveVisibleMenuKeys('SALES', { orders: false, depots: true });
    expect(keys).not.toContain('orders');
    expect(keys).toContain('quotations');
    expect(keys).toContain('depots');
  });
});

describe('canAccessWithOverrides', () => {
  it('matches the default matrix with no overrides', () => {
    expect(canAccessWithOverrides('OPERATION', 'accounting')).toBe(canAccess('OPERATION', 'accounting'));
    expect(canAccessWithOverrides('SALES', 'orders')).toBe(true);
  });

  it('grants a module when one of its menus is switched on', () => {
    expect(canAccessWithOverrides('OPERATION', 'accounting', { invoices: true })).toBe(true);
    expect(canAccessWithOverrides('OPERATION', 'line', { invoices: true })).toBe(false);
  });

  it('does not revoke default module access when menus are hidden', () => {
    expect(canAccessWithOverrides('SALES', 'customers', { customers: false })).toBe(true);
  });

  it('denies unknown roles', () => {
    expect(canAccessWithOverrides(null, 'orders', { orders: true })).toBe(false);
  });
});

describe('findMenuForPath', () => {
  it('picks the longest matching href', () => {
    expect(findMenuForPath('/dashboard/accounting/invoices/abc')?.key).toBe('invoices');
    expect(findMenuForPath('/dashboard/accounting')?.key).toBe('accounting');
    expect(findMenuForPath('/dashboard/prices/ocr-upload')?.key).toBe('ocr-upload');
    expect(findMenuForPath('/dashboard/prices')?.key).toBe('prices');
  });

  it('matches the dashboard menu only on the exact path', () => {
    expect(findMenuForPath('/dashboard')?.key).toBe('dashboard');
    expect(findMenuForPath('/dashboard/settings/payment-conditions')).toBeNull();
  });

  it('does not match on a partial segment', () => {
    expect(findMenuForPath('/dashboard/ordersX')).toBeNull();
  });
});
