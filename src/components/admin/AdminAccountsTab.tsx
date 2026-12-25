'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Search, RefreshCw, ShieldCheck, AlertCircle, CheckCircle2, Users } from 'lucide-react';
import { ShadcnSelect } from '@/components/ui/ShadcnSelect';
import { Button } from '@/components/ui/Button';
import { AdminAccountCreateForm } from '@/components/admin/AdminAccountCreateForm';
import { AdminAccountRow } from '@/components/admin/AdminAccountRow';
import { AccountVtvlAssignModal } from '@/components/admin/AccountVtvlAssignModal';
import { ListPaginationBar } from '@/components/ui/ListPaginationBar';
import { UserVtvlAssignment } from '@/types/staff-ticket';
import { getFlatHcmuteUnitOptions } from '@/configs/hcmute-units';
import { useActiveHcmuteUnits } from '@/services/units/use-active-units';
import { usePersistedListState } from '@/services/query/use-persisted-list-state';
import { getCurrentOperatorSession, saveCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { UserRole, UserAccountRecord, ROLE_OPTIONS, getRoleLabel, adminUpdateUserRoleOnServer } from '@/services/auth/account-client';

export function AdminAccountsTab() {
  const [accounts, setAccounts] = useState<UserAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [updatingEmail, setUpdatingEmail] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [assignmentsByEmail, setAssignmentsByEmail] = useState<Record<string, UserVtvlAssignment[]>>({});
  const [assigningAccount, setAssigningAccount] = useState<UserAccountRecord | null>(null);
  const { state: listState, setField: setListField } = usePersistedListState('admin-accounts-list', { limit: 10 });

  const activeUnits = useActiveHcmuteUnits();
  const unitOptions = useMemo(() => getFlatHcmuteUnitOptions(), [activeUnits]);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const cur = getCurrentOperatorSession();
      const headers: Record<string, string> = {};
      if (cur?.accessToken) headers.Authorization = `Bearer ${cur.accessToken}`;
      if (cur?.email) headers['x-actor-email'] = cur.email;

      const [res, assignRes] = await Promise.all([
        fetch('/api/admin/accounts', { headers, cache: 'no-store' }),
        fetch('/api/vtvl-assignments?mode=accounts', { headers, cache: 'no-store' })
      ]);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'Không thể tải danh sách tài khoản.');
        setAccounts([]);
      } else {
        setAccounts(json.accounts || []);
      }
      if (assignRes.ok) {
        const aJson = await assignRes.json().catch(() => ({}));
        const grouped: Record<string, UserVtvlAssignment[]> = {};
        for (const item of (aJson.assignments || []) as UserVtvlAssignment[]) {
          const key = item.userEmail.toLowerCase();
          grouped[key] = [...(grouped[key] || []), item];
        }
        setAssignmentsByEmail(grouped);
      }
    } catch {
      setError('Lỗi kết nối mạng khi tải danh sách tài khoản.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAccounts(); }, [loadAccounts]);

  const roleCounts = useMemo(() => {
    const counts: Record<UserRole, number> = { admin: 0, bgh: 0, unit_leader: 0, staff: 0 };
    accounts.forEach((a) => { counts[a.role] = (counts[a.role] || 0) + 1; });
    return counts;
  }, [accounts]);

  const googleCount = useMemo(() => accounts.filter((a) => a.authProvider === 'google').length, [accounts]);
  const filteredAccounts = useMemo(() => {
    return accounts.filter((acc) => {
      if (roleFilter === 'google') {
        if (acc.authProvider !== 'google') return false;
      } else if (roleFilter !== 'all' && acc.role !== roleFilter) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return [acc.email, acc.displayName, acc.unitCode, acc.unitNameVi].some((s) => s.toLowerCase().includes(q));
    });
  }, [accounts, roleFilter, searchQuery]);

  const handleUpdateAccount = async (
    target: UserAccountRecord,
    patch: { role?: UserRole; unitCode?: string; title?: string; status?: 'active' | 'suspended' }
  ) => {
    setUpdatingEmail(target.email); setFeedback(null); setError(null);
    const cur = getCurrentOperatorSession();
    const res = await adminUpdateUserRoleOnServer(
      { email: target.email, role: patch.role || target.role, unitCode: patch.unitCode || target.unitCode, title: patch.title ?? target.title, status: patch.status ?? target.status },
      cur
    );
    setUpdatingEmail(null);
    if (!res.ok || !res.account) {
      setError(res.error || 'Không thể cập nhật phân quyền.');
      return;
    }
    setAccounts((prev) => prev.map((a) => (a.email === res.account!.email ? res.account! : a)));
    if (patch.unitCode && patch.unitCode !== target.unitCode) {
      await loadAccounts();
    }
    if (cur && cur.email === res.account.email) {
      saveCurrentOperatorSession(res.account.email, res.account.unitCode, res.account.title, {
        displayName: res.account.displayName,
        avatarUrl: cur.avatarUrl,
        authProvider: cur.authProvider,
        accessToken: cur.accessToken,
        role: res.account.role
      });
    }
    setFeedback(`Đã cập nhật tài khoản ${res.account.email}: ${getRoleLabel(res.account.role)} · ${res.account.status === 'suspended' ? 'Tạm khóa' : 'Đang hoạt động'}.`);
  };

  const handleSetPassword = async (target: UserAccountRecord) => {
    const newPassword = window.prompt(`Nhập mật khẩu mới cho tài khoản ${target.email} (tối thiểu 8 ký tự):`);
    if (newPassword === null) return;
    if (newPassword.trim().length < 8) {
      setError('Mật khẩu phải có tối thiểu 8 ký tự.');
      return;
    }
    setUpdatingEmail(target.email); setFeedback(null); setError(null);
    const cur = getCurrentOperatorSession();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cur?.accessToken) headers.Authorization = `Bearer ${cur.accessToken}`;
    if (cur?.email) headers['x-actor-email'] = cur.email;
    try {
      const res = await fetch('/api/admin/accounts', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ email: target.email, role: target.role, unitCode: target.unitCode, password: newPassword.trim() })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || 'Không thể đặt mật khẩu.');
      else setFeedback(`Đã đặt mật khẩu đăng nhập cho tài khoản ${target.email}.`);
    } catch {
      setError('Lỗi kết nối khi đặt mật khẩu.');
    } finally {
      setUpdatingEmail(null);
    }
  };

  const handleDeleteAccount = async (email: string) => {
    if (!confirm(`Bạn có chắc muốn xóa tài khoản ${email} khỏi danh sách phân quyền?`)) return;
    const cur = getCurrentOperatorSession();
    const headers: Record<string, string> = {};
    if (cur?.accessToken) headers.Authorization = `Bearer ${cur.accessToken}`;
    if (cur?.email) headers['x-actor-email'] = cur.email;

    const res = await fetch(`/api/admin/accounts?email=${encodeURIComponent(email)}`, { method: 'DELETE', headers });
    if (res.ok) {
      setAccounts((prev) => prev.filter((a) => a.email !== email));
      setFeedback(`Đã xóa tài khoản ${email}.`);
    } else {
      const json = await res.json().catch(() => ({}));
      setError(json.error || 'Không thể xóa tài khoản.');
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      <AdminAccountCreateForm
        unitOptions={unitOptions}
        currentUserRole={getCurrentOperatorSession()?.role}
        currentUserUnit={getCurrentOperatorSession()?.unitCode}
        onCreated={async (msg) => { setError(null); setFeedback(msg); await loadAccounts(); }}
        onError={(msg) => { setFeedback(null); setError(msg); }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5 w-full min-w-0">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0 w-full sm:w-auto">
          <div className="relative w-full sm:flex-1 sm:max-w-sm min-w-0">
            <Search className="w-4 h-4 text-[#476885] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setListField('limit', e.target.value.trim() ? filteredAccounts.length || 100 : 10); }}
              placeholder="Tìm theo email, họ tên, mã đơn vị..."
              className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-[#cbd5e1] rounded-xl text-[#004776] font-medium focus:ring-2 focus:ring-[#004776]/25 focus:outline-none"
            />
          </div>
          <div className="w-full sm:w-64 min-w-0">
            <ShadcnSelect
              value={roleFilter}
              onValueChange={(v) => { setRoleFilter(v); setListField('limit', 10); }}
              options={[
                { value: 'all', label: `Tất cả vai trò (${accounts.length})` },
                ...ROLE_OPTIONS.map((r) => ({ value: r.value, label: `${r.label} (${roleCounts[r.value] || 0})` })),
                { value: 'google', label: `Google OAuth (${googleCount})` }
              ]}
              size="md"
            />
          </div>
        </div>
        <Button type="button" variant="outline" size="default" onClick={loadAccounts} disabled={loading} className="w-full sm:w-auto">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </Button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {filteredAccounts.length === 0 ? (
        <div className="p-10 rounded-xl border border-[#cbd5e1] bg-white text-center text-[#476885] space-y-2">
          <Users className="w-9 h-9 text-[#cbd5e1] mx-auto" />
          <p className="text-sm font-bold text-[#004776]">Chưa có tài khoản phù hợp với bộ lọc.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#cbd5e1] shadow-2xs w-full max-w-full min-w-0 overflow-hidden">
          <div className="w-full max-w-full overflow-x-auto lg:overflow-visible">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#cbd5e1] bg-[#f8fafc] text-[#004776]">
                  <th className="p-3 font-bold w-12 text-center border-r border-[#e2e8f0]">STT</th>
                  <th className="p-3 font-bold border-r border-[#e2e8f0]">Tài khoản cán bộ</th>
                  <th className="p-3 font-bold border-r border-[#e2e8f0] min-w-[200px]">Đơn vị công tác</th>
                  <th className="p-3 font-bold border-r border-[#e2e8f0] min-w-[180px]">Mã VTVL phân công</th>
                  <th className="p-3 font-bold border-r border-[#e2e8f0] min-w-[220px]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Vai trò / Chức danh</span>
                    </span>
                  </th>
                  <th className="p-3 font-bold border-r border-[#e2e8f0] min-w-[140px]">Trạng thái</th>
                  <th className="p-3 font-bold text-center w-24">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredAccounts.slice(0, listState.limit).map((acc, idx) => (
                  <AdminAccountRow
                    key={acc.email}
                    account={acc}
                    index={idx}
                    unitOptions={unitOptions}
                    assignedVtvls={assignmentsByEmail[acc.email.toLowerCase()] || []}
                    isUpdating={updatingEmail === acc.email}
                    currentUserRole={getCurrentOperatorSession()?.role}
                    onUpdate={handleUpdateAccount}
                    onOpenAssignVtvl={setAssigningAccount}
                    onSetPassword={handleSetPassword}
                    onDelete={handleDeleteAccount}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <ListPaginationBar
            totalCount={filteredAccounts.length}
            visibleCount={listState.limit}
            step={10}
            unitLabel="tài khoản"
            onChangeVisibleCount={(n) => setListField('limit', n)}
          />
        </div>
      )}

      <AccountVtvlAssignModal
        account={assigningAccount}
        initialAssignments={assigningAccount ? (assignmentsByEmail[assigningAccount.email.toLowerCase()] || []) : []}
        onClose={() => setAssigningAccount(null)}
        onSaved={(email, updated) => {
          setAssignmentsByEmail((prev) => ({ ...prev, [email.toLowerCase()]: updated }));
          setFeedback(`Đã cập nhật phân công VTVL cho ${email} (${updated.length} mã).`);
        }}
      />
    </div>
  );
}
