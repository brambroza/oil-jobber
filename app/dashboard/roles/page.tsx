'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { RestartAltOutlined, SaveOutlined } from '@mui/icons-material';
import { ROLE_LABELS, type AppModule } from '@/lib/auth/permissions';
import { useCurrentUser } from '@/components/layout/CurrentUserProvider';
import type { UserRole } from '@/types/database';

type MenuRow = { key: string; label: string; group: string; href: string; module: AppModule };
type Matrix = Record<string, Record<string, boolean>>;
type ApiData = {
  menus: MenuRow[];
  roles: UserRole[];
  defaults: Matrix;
  overrides: Matrix;
  table_ready: boolean;
  table_error: string | null;
};

/** Effective visibility per role: stored override, else default. */
function buildEffective(data: ApiData): Matrix {
  const out: Matrix = {};
  for (const role of data.roles) {
    out[role] = {};
    for (const m of data.menus) out[role][m.key] = data.overrides[role]?.[m.key] ?? data.defaults[role]?.[m.key] ?? false;
  }
  return out;
}

/** True when two visibility maps differ on any menu. */
function differs(menus: MenuRow[], a: Record<string, boolean> | undefined, b: Record<string, boolean> | undefined): boolean {
  return menus.some((m) => Boolean(a?.[m.key]) !== Boolean(b?.[m.key]));
}

/** SUPER_ADMIN screen: which sidebar menus each role sees (and may use). */
export default function RoleMenuPermissionsPage() {
  const me = useCurrentUser();
  const [data, setData] = useState<ApiData | null>(null);
  const [saved, setSaved] = useState<Matrix>({});
  const [draft, setDraft] = useState<Matrix>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/role-menu-permissions', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'โหลดสิทธิ์เมนูไม่สำเร็จ');
      const effective = buildEffective(json as ApiData);
      setData(json as ApiData);
      setSaved(effective);
      setDraft(effective);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'โหลดสิทธิ์เมนูไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (me?.role === 'SUPER_ADMIN') void load();
    else setLoading(false);
  }, [load, me?.role]);

  const groups = useMemo(() => {
    const out: Array<{ title: string; menus: MenuRow[] }> = [];
    for (const m of data?.menus ?? []) {
      const g = out.find((x) => x.title === m.group);
      if (g) g.menus.push(m);
      else out.push({ title: m.group, menus: [m] });
    }
    return out;
  }, [data]);

  const dirtyRoles = useMemo(
    () => (data ? data.roles.filter((r) => differs(data.menus, draft[r], saved[r])) : []),
    [data, draft, saved],
  );

  if (me?.role !== 'SUPER_ADMIN') {
    return <Alert severity='warning'>เฉพาะ SUPER_ADMIN เท่านั้นที่จัดการสิทธิ์เมนูได้</Alert>;
  }

  const toggle = (role: string, key: string) => {
    setNotice('');
    setDraft((prev) => ({ ...prev, [role]: { ...prev[role], [key]: !prev[role]?.[key] } }));
  };

  const setColumn = (role: string, value: boolean) => {
    if (!data) return;
    setNotice('');
    setDraft((prev) => ({ ...prev, [role]: Object.fromEntries(data.menus.map((m) => [m.key, value])) }));
  };

  const save = async () => {
    if (!data || !dirtyRoles.length) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      for (const role of dirtyRoles) {
        const res = await fetch('/api/role-menu-permissions', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role, visible: draft[role] }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(`${ROLE_LABELS[role]}: ${json.error || 'บันทึกไม่สำเร็จ'}`);
      }
      setNotice(`บันทึกสิทธิ์เมนูแล้ว (${dirtyRoles.map((r) => ROLE_LABELS[r]).join(', ')}) — ผู้ใช้จะเห็นผลเมื่อรีเฟรชหน้า`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const resetRole = async (role: UserRole) => {
    if (!window.confirm(`คืนค่าสิทธิ์เมนูของ "${ROLE_LABELS[role]}" เป็นค่าเริ่มต้นของระบบ?`)) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/role-menu-permissions?role=${encodeURIComponent(role)}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'คืนค่าไม่สำเร็จ');
      setNotice(`คืนค่าเริ่มต้นของ ${ROLE_LABELS[role]} แล้ว`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'คืนค่าไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} justifyContent='space-between'>
        <Box>
          <Typography variant='h4'>สิทธิ์เมนูตามบทบาท</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.25 }}>
            ติ๊กเพื่อให้บทบาทนั้นเห็นและใช้งานเมนูได้ — SUPER_ADMIN เห็นทุกเมนูเสมอ
          </Typography>
        </Box>
        <Stack direction='row' spacing={1}>
          <Button disabled={!dirtyRoles.length || saving} onClick={() => setDraft(saved)}>ยกเลิกการแก้ไข</Button>
          <Button
            variant='contained'
            startIcon={saving ? <CircularProgress size={14} color='inherit' /> : <SaveOutlined />}
            disabled={!dirtyRoles.length || saving || !data?.table_ready}
            onClick={() => void save()}
          >
            บันทึก{dirtyRoles.length ? ` (${dirtyRoles.length} บทบาท)` : ''}
          </Button>
        </Stack>
      </Stack>

      {error ? <Alert severity='error' onClose={() => setError('')}>{error}</Alert> : null}
      {notice ? <Alert severity='success' onClose={() => setNotice('')}>{notice}</Alert> : null}
      {data && !data.table_ready ? (
        <Alert severity='warning'>
          ยังไม่ได้สร้างตาราง role_menu_permissions ในฐานข้อมูล (migration 20261201100000) — ระบบใช้สิทธิ์ค่าเริ่มต้นอยู่ และยังบันทึกไม่ได้
        </Alert>
      ) : null}
      <Alert severity='info'>
        เปิดเมนูให้บทบาทที่ค่าเริ่มต้นไม่มีสิทธิ์ (ช่องมีขอบสีส้ม) จะให้สิทธิ์ใช้ข้อมูลของโมดูลนั้นด้วย
        · ปิดเมนูจะซ่อนเมนูและกันเข้าหน้านั้น แต่หน้าอื่นที่ต้องใช้ข้อมูลร่วม (เช่น เลือกลูกค้าในใบสั่งขาย) ยังทำงานได้ตามปกติ
      </Alert>

      <Card>
        {loading || !data ? (
          <Box sx={{ p: 4, textAlign: 'center' }}><CircularProgress size={24} /></Box>
        ) : (
          <TableContainer sx={{ maxHeight: 'calc(100vh - 300px)' }}>
            <Table size='small' stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ minWidth: 200, fontWeight: 700 }}>เมนู</TableCell>
                  {data.roles.map((role) => {
                    const customized = Object.keys(data.overrides[role] ?? {}).length > 0;
                    const allOn = data.menus.every((m) => draft[role]?.[m.key]);
                    return (
                      <TableCell key={role} align='center' sx={{ minWidth: 118, verticalAlign: 'top' }}>
                        <Stack spacing={0.5} alignItems='center'>
                          <Typography sx={{ fontSize: 12, fontWeight: 700 }}>{ROLE_LABELS[role]}</Typography>
                          <Typography sx={{ fontSize: 10, color: 'text.disabled' }}>{role}</Typography>
                          {dirtyRoles.includes(role) ? (
                            <Chip size='small' color='warning' label='ยังไม่บันทึก' sx={{ height: 18, fontSize: 10 }} />
                          ) : customized ? (
                            <Chip size='small' color='primary' variant='outlined' label='กำหนดเอง' sx={{ height: 18, fontSize: 10 }} />
                          ) : (
                            <Chip size='small' variant='outlined' label='ค่าเริ่มต้น' sx={{ height: 18, fontSize: 10 }} />
                          )}
                          <Stack direction='row' spacing={0.25}>
                            <Button size='small' sx={{ minWidth: 0, fontSize: 10, px: 0.5 }} onClick={() => setColumn(role, !allOn)}>
                              {allOn ? 'ปิดทั้งหมด' : 'เปิดทั้งหมด'}
                            </Button>
                            <Tooltip title='คืนค่าเริ่มต้น'>
                              <span>
                                <Button
                                  size='small'
                                  sx={{ minWidth: 0, px: 0.5 }}
                                  disabled={!customized || saving || !data.table_ready}
                                  onClick={() => void resetRole(role)}
                                >
                                  <RestartAltOutlined sx={{ fontSize: 16 }} />
                                </Button>
                              </span>
                            </Tooltip>
                          </Stack>
                        </Stack>
                      </TableCell>
                    );
                  })}
                </TableRow>
              </TableHead>
              <TableBody>
                {groups.map((group) => (
                  <Fragment key={group.title}>
                    <TableRow>
                      <TableCell colSpan={data.roles.length + 1} sx={{ bgcolor: '#f8fafc', py: 0.6, fontSize: 11, letterSpacing: '.06em', color: 'text.secondary' }}>
                        {group.title}
                      </TableCell>
                    </TableRow>
                    {group.menus.map((menu) => (
                      <TableRow key={menu.key} hover>
                        <TableCell>
                          <Typography sx={{ fontSize: 13 }}>{menu.label}</Typography>
                          <Typography sx={{ fontSize: 10, color: 'text.disabled' }}>{menu.href}</Typography>
                        </TableCell>
                        {data.roles.map((role) => {
                          const checked = Boolean(draft[role]?.[menu.key]);
                          const byDefault = Boolean(data.defaults[role]?.[menu.key]);
                          const grantsModule = checked && !byDefault;
                          return (
                            <TableCell key={role} align='center' sx={{ p: 0.25 }}>
                              <Tooltip title={grantsModule ? `ค่าเริ่มต้นไม่มีสิทธิ์ — เปิดแล้วจะให้สิทธิ์โมดูล ${menu.module}` : checked !== byDefault ? 'ต่างจากค่าเริ่มต้น' : ''}>
                                <Checkbox
                                  size='small'
                                  checked={checked}
                                  onChange={() => toggle(role, menu.key)}
                                  inputProps={{ 'aria-label': `${ROLE_LABELS[role]} - ${menu.label}` }}
                                  sx={grantsModule ? { outline: '2px solid #f59e0b', outlineOffset: -6, borderRadius: 1 } : undefined}
                                />
                              </Tooltip>
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </Stack>
  );
}
