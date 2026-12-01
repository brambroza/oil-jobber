import type { UserRole } from '@/types/database';
import { canAccess, type AppModule } from '@/lib/auth/permissions';

/**
 * Sidebar menu catalogue (pure data, safe for client and server).
 * `key` is what gets stored in `role_menu_permissions.menu_key`, so never
 * rename a key once it is in use; labels/hrefs may change freely.
 */
export type MenuDefinition = {
  key: string;
  label: string;
  href: string;
  group: string;
  /** Module whose APIs the page calls. Showing the menu also grants this module. */
  module: AppModule;
  /** Visible to SUPER_ADMIN only and not configurable (e.g. the permission screen itself). */
  superAdminOnly?: boolean;
};

export const MENU_DEFINITIONS: MenuDefinition[] = [
  { key: 'dashboard', label: 'แดชบอร์ด', href: '/dashboard', group: 'หลัก', module: 'dashboard' },
  { key: 'ocr-upload', label: 'ราคาน้ำมัน อ่านจากภาพ', href: '/dashboard/prices/ocr-upload', group: 'หลัก', module: 'ocr' },
  { key: 'oil-products', label: 'ข้อมูลน้ำมัน', href: '/dashboard/oil-products', group: 'หลัก', module: 'settings' },
  { key: 'prices', label: 'ราคาน้ำมัน', href: '/dashboard/prices', group: 'หลัก', module: 'prices' },
  { key: 'selling-prices', label: 'แสดงราคาขาย', href: '/dashboard/selling-prices', group: 'หลัก', module: 'prices' },

  { key: 'quotations', label: 'ใบเสนอราคา', href: '/dashboard/quotations', group: 'ปฏิบัติการ', module: 'orders' },
  { key: 'orders', label: 'ใบสั่งขาย', href: '/dashboard/orders', group: 'ปฏิบัติการ', module: 'orders' },
  { key: 'invoices', label: 'ใบกำกับภาษี', href: '/dashboard/accounting/invoices', group: 'ปฏิบัติการ', module: 'accounting' },
  { key: 'accounting', label: 'บัญชี', href: '/dashboard/accounting', group: 'ปฏิบัติการ', module: 'accounting' },
  { key: 'customers', label: 'ลูกค้า', href: '/dashboard/customers', group: 'ปฏิบัติการ', module: 'customers' },
  { key: 'reports', label: 'รายงานการขาย', href: '/dashboard/reports', group: 'ปฏิบัติการ', module: 'reports' },
  { key: 'customer-vehicles', label: 'รถขนส่ง', href: '/dashboard/customer-vehicles', group: 'ปฏิบัติการ', module: 'vehicles' },
  { key: 'refineries', label: 'โรงกลั่น', href: '/dashboard/refineries', group: 'ปฏิบัติการ', module: 'refineries' },
  { key: 'depots', label: 'คลังน้ำมัน', href: '/dashboard/depots', group: 'ปฏิบัติการ', module: 'depots' },

  { key: 'line-news', label: 'ส่งข่าวสาร LINE', href: '/dashboard/line/news', group: 'LINE', module: 'line' },
  { key: 'line-chat', label: 'แชท LINE', href: '/dashboard/line/chat', group: 'LINE', module: 'line' },

  { key: 'settings-selling-prices', label: 'กำหนดราคาขาย', href: '/dashboard/settings/selling-prices', group: 'ระบบ', module: 'settings' },
  { key: 'settings-company', label: 'ข้อมูลบริษัท', href: '/dashboard/settings/company', group: 'ระบบ', module: 'settings' },
  { key: 'users', label: 'โปรไฟล์ผู้ใช้', href: '/dashboard/users', group: 'ระบบ', module: 'users' },
  { key: 'role-menus', label: 'สิทธิ์เมนูตามบทบาท', href: '/dashboard/roles', group: 'ระบบ', module: 'users', superAdminOnly: true },
];

/** Roles whose menu visibility can be configured (SUPER_ADMIN always sees everything). */
export const CONFIGURABLE_ROLES: UserRole[] = ['ADMIN', 'OWNER', 'SALES_MANAGER', 'SALES', 'ACCOUNTING', 'OPERATION'];

/** Menus that appear in the permission matrix. */
export const CONFIGURABLE_MENUS: MenuDefinition[] = MENU_DEFINITIONS.filter((m) => !m.superAdminOnly);

const CONFIGURABLE_MENU_KEYS = new Set(CONFIGURABLE_MENUS.map((m) => m.key));

/** Stored overrides for one role: menu key → visible. Missing key = role default. */
export type MenuOverrides = Record<string, boolean>;

/** True when `key` is a menu that may be stored in `role_menu_permissions`. */
export function isConfigurableMenuKey(key: string): boolean {
  return CONFIGURABLE_MENU_KEYS.has(key);
}

/** True when the role may be configured on the permission screen. */
export function isConfigurableRole(role: string): role is UserRole {
  return (CONFIGURABLE_ROLES as string[]).includes(role);
}

/** Default visibility before any override: derived from the hardcoded role → module matrix. */
export function defaultMenuVisible(role: string | null | undefined, menu: MenuDefinition): boolean {
  if (menu.superAdminOnly) return role === 'SUPER_ADMIN';
  return canAccess(role, menu.module);
}

/**
 * Effective menu keys the role sees in the sidebar.
 * @param role - staff role (unknown/null → nothing)
 * @param overrides - stored overrides for this role (ignored for SUPER_ADMIN)
 */
export function resolveVisibleMenuKeys(role: string | null | undefined, overrides: MenuOverrides = {}): string[] {
  if (!role) return [];
  if (role === 'SUPER_ADMIN') return MENU_DEFINITIONS.map((m) => m.key);
  return MENU_DEFINITIONS.filter((m) => {
    if (m.superAdminOnly) return false;
    const override = overrides[m.key];
    return typeof override === 'boolean' ? override : defaultMenuVisible(role, m);
  }).map((m) => m.key);
}

/**
 * Module access after overrides: the hardcoded default, plus any module that
 * a menu switched on for this role needs. Hiding a menu never revokes module
 * access, because other pages call that module's APIs too (e.g. the order
 * form loads customers).
 */
export function canAccessWithOverrides(role: string | null | undefined, module: AppModule, overrides: MenuOverrides = {}): boolean {
  if (canAccess(role, module)) return true;
  if (!role) return false;
  const visible = new Set(resolveVisibleMenuKeys(role, overrides));
  return MENU_DEFINITIONS.some((m) => m.module === module && visible.has(m.key));
}

/**
 * Menu that owns a dashboard path, by longest href prefix. `/dashboard`
 * itself matches only exactly, so pages outside the menu are never treated
 * as "the dashboard menu".
 */
export function findMenuForPath(pathname: string): MenuDefinition | null {
  let best: MenuDefinition | null = null;
  for (const m of MENU_DEFINITIONS) {
    const matches = m.href === '/dashboard'
      ? pathname === '/dashboard' || pathname === '/dashboard/'
      : pathname === m.href || pathname.startsWith(m.href + '/');
    if (matches && (!best || m.href.length > best.href.length)) best = m;
  }
  return best;
}
