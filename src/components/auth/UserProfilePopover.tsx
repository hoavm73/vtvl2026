'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  Building2, ChevronUp, ChevronDown, LogOut, RefreshCw, CheckCircle2, UserCog, ShieldCheck, Users
} from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent, PopoverClose } from '@/components/ui/Popover';
import { GoogleLogoSvg, GoogleOAuthButton } from '@/components/auth/GoogleOAuthButton';
import { AccountProfileModal } from '@/components/auth/AccountProfileModal';
import { UnitSelectionModal } from '@/components/auth/UnitSelectionModal';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { OperatorSession, getCurrentOperatorSession, setTcnsPreviewRole } from '@/services/telemetry/operator-session';
import { consumeGoogleOAuthCallback, performFullLogout } from '@/services/auth/google-auth';
import {
  UserRole, getRoleLabel, getRoleFromTitle, syncOperatorAccountWithServer,
  updateMyAccountOnServer, isEmailAlreadyOnboarded, markEmailAsOnboarded
} from '@/services/auth/account-client';

export interface UserProfilePopoverProps {
  placement?: 'header' | 'sidebar';
  collapsed?: boolean;
}

const QUICK_ROLES: Array<{ value: UserRole; short: string }> = [
  { value: 'admin', short: 'Quản trị' },
  { value: 'bgh', short: 'BGH' },
  { value: 'unit_leader', short: 'Lãnh đạo' },
  { value: 'staff', short: 'Cán bộ' }
];

const normText = (s?: string | null) => (s || '').replace(/[–—-]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
const ITEM_CLS =
  'w-full flex items-center gap-2.5 h-8.5 px-2.5 rounded-lg text-[12.5px] font-medium text-[#004776] hover:bg-[#eef6ff] hover:text-[#006cee] transition-colors cursor-pointer select-none';

export function UserProfilePopover({ placement = 'header', collapsed = false }: UserProfilePopoverProps = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<OperatorSession | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [roleUpdating, setRoleUpdating] = useState(false);
  const [isSyncing, setIsSyncing] = useState(true);

  const loadAndSync = async (overrideSession?: OperatorSession | null) => {
    setIsSyncing(true);
    const active = overrideSession ?? getCurrentOperatorSession();
    setSession(active);
    if (!active) { setIsAdmin(false); setIsSyncing(false); return; }
    const synced = await syncOperatorAccountWithServer(active);
    if (synced.account?.hasSelectedUnit || synced.account?.role === 'unit_leader' || synced.account?.role === 'admin' || synced.account?.role === 'bgh') {
      markEmailAsOnboarded(active.email);
    }
    setIsAdmin(synced.isAdmin || synced.account?.role === 'admin' || active.email === 'tcns@hcmute.edu.vn');
    setSession(getCurrentOperatorSession() || active);
    setIsSyncing(false);
  };

  useEffect(() => {
    void loadAndSync(consumeGoogleOAuthCallback());
    const handleSessionChange = (e: Event) => {
      const active = (e as CustomEvent<OperatorSession | null>).detail ?? getCurrentOperatorSession();
      setSession(active);
      if (active?.email === 'tcns@hcmute.edu.vn' || active?.role === 'admin') setIsAdmin(true);
    };
    window.addEventListener('vtvl-operator-changed', handleSessionChange);
    return () => window.removeEventListener('vtvl-operator-changed', handleSessionChange);
  }, []);

  const currentPath = pathname || '/bang-tinh';

  const handleLogout = async () => {
    setIsProfileOpen(false); setIsAdmin(false); setSession(null);
    await performFullLogout('/login');
  };

  const handleQuickRoleUpdate = async (newRole: UserRole) => {
    if (!session || roleUpdating || (session.role || 'staff') === newRole) return;
    if (session.email === 'tcns@hcmute.edu.vn') {
      setTcnsPreviewRole(newRole);
      setSession(getCurrentOperatorSession());
      if (newRole === 'bgh') router.push('/');
      return;
    }
    setRoleUpdating(true);
    const res = await updateMyAccountOnServer(session, { role: newRole });
    if (res.ok) {
      setSession(getCurrentOperatorSession());
      if (newRole === 'bgh') router.push('/');
    }
    setRoleUpdating(false);
  };

  const handleUnitConfirmed = async (unitCode: string, title: string) => {
    if (!session) return;
    markEmailAsOnboarded(session.email);
    await updateMyAccountOnServer(session, { unitCode, title, role: getRoleFromTitle(title), hasSelectedUnit: true });
    await loadAndSync();
    router.push('/');
  };

  const isAlreadyOnboarded = Boolean(
    session?.hasSelectedUnit || isEmailAlreadyOnboarded(session?.email || '') ||
    session?.role === 'admin' || session?.role === 'bgh' || session?.role === 'unit_leader' || session?.email === 'tcns@hcmute.edu.vn'
  );
  const needsUnitSelection = Boolean(!isSyncing && session && !isAlreadyOnboarded);

  if (!session) {
    return (
      <Popover>
        <PopoverTrigger ariaLabel="Mở menu đăng nhập tài khoản HCM-UTE" className="focus-visible:!outline-none group/trig">
          <span className="inline-flex items-center gap-2 h-9.5 px-3 rounded-xl border border-[#d8e3ef] bg-white hover:border-[#006cee] hover:bg-[#f5f9ff] group-focus-visible/trig:border-[#006cee] text-[13px] font-semibold text-[#004776] transition-colors cursor-pointer">
            <GoogleLogoSvg className="w-4 h-4" />
            <span className="hidden sm:inline">Đăng nhập</span>
          </span>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(300px,calc(100vw-24px))] !p-0 overflow-hidden divide-y divide-[#eef2f7]">
          <div className="p-3.5 space-y-2.5 bg-[#f8fbff]">
            <div className="space-y-0.5">
              <h4 className="text-[13.5px] font-bold text-[#0072BC]">Đăng nhập hệ thống HCM-UTE</h4>
              <p className="text-xs text-[#476885]">Sử dụng tài khoản công vụ để tiếp tục.</p>
            </div>
            <GoogleOAuthButton label="Tiếp tục với Google" loadingLabel="Đang kết nối…" redirectPath={currentPath} className="w-full justify-center font-semibold" />
          </div>
          <div className="p-1.5 space-y-0.5 bg-white">
            <PopoverClose><Link href="/login" className={ITEM_CLS}><Building2 className="w-3.5 h-3.5 text-[#476885]" /><span>Đăng nhập email &amp; mật khẩu</span></Link></PopoverClose>
            <PopoverClose><Link href="/login?redirect=/admin&admin=true" className={ITEM_CLS}><ShieldCheck className="w-3.5 h-3.5 text-[#0072BC]" /><span>Đăng nhập quản trị hệ thống</span></Link></PopoverClose>
          </div>
        </PopoverContent>
      </Popover>
    );
  }

  const label = session.displayName || session.email.split('@')[0];
  const initials = label.slice(0, 2).toUpperCase();
  const activeRole: UserRole = session.role || 'staff';
  const roleTitle = activeRole === 'admin' ? 'Quản trị viên' : getRoleLabel(activeRole);
  const activeUnit = findHcmuteUnit(session.unitCode);
  const unitCode = activeUnit?.code || session.unitCode;
  const unitNameVi = activeUnit?.nameVi || session.unitNameVi;
  const isLabelSameAsUnit = normText(label) === normText(unitNameVi);
  const hasDistinctJobTitle = Boolean(
    session.title && normText(session.title) !== normText(unitNameVi) && normText(session.title) !== normText(roleTitle)
  );
  const isSidebar = placement === 'sidebar';

  return (
    <>
      <Popover className={isSidebar ? 'w-full block' : ''}>
        <PopoverTrigger ariaLabel={`Mở hồ sơ tài khoản ${label}`} className={`${isSidebar ? 'w-full' : ''} focus-visible:!outline-none group/trig`}>
          <span
            className={
              isSidebar
                ? `w-full inline-flex items-center ${collapsed ? 'justify-center px-1.5' : 'justify-between gap-2 px-2.5'} h-11 rounded-xl border border-[#e2e8f0] bg-[#f8fbff] hover:border-[#b8d3f2] hover:bg-[#eef6ff] group-focus-visible/trig:border-[#006cee] transition-colors cursor-pointer`
                : 'inline-flex items-center gap-2 h-9.5 px-1.5 md:pl-1.5 md:pr-2.5 rounded-xl border border-[#e2e8f0] bg-white hover:border-[#b8d3f2] hover:bg-[#f5f9ff] group-focus-visible/trig:border-[#006cee] transition-colors cursor-pointer'
            }
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              {session.avatarUrl ? (
                <img src={session.avatarUrl} alt={label} className="w-7 h-7 rounded-full object-cover shrink-0 border border-[#dbe6f3]" />
              ) : (
                <span className="w-7 h-7 rounded-full bg-[#004776] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">{initials}</span>
              )}
              {(!isSidebar || !collapsed) && (
                <span className={`${isSidebar ? 'flex' : 'hidden md:flex'} flex-col text-left leading-tight min-w-0`}>
                  <span className={`text-[12.5px] font-bold text-[#004776] truncate ${isSidebar ? 'max-w-[162px]' : 'max-w-[180px] lg:max-w-[210px]'}`} title={label}>{label}</span>
                  <span className="text-[11px] font-medium text-[#476885] truncate">{unitCode} · {roleTitle}</span>
                </span>
              )}
            </span>
            {(!isSidebar || !collapsed) && (
              isSidebar
                ? <ChevronUp className="w-3.5 h-3.5 text-[#476885] shrink-0" />
                : <ChevronDown className="hidden sm:block w-3.5 h-3.5 text-[#476885] shrink-0" />
            )}
          </span>
        </PopoverTrigger>

        <PopoverContent
          align={isSidebar ? 'start' : 'end'}
          side={isSidebar ? 'top' : 'bottom'}
          sideOffset={6}
          className="w-[min(296px,calc(100vw-24px))] !p-0 overflow-hidden divide-y divide-[#eef2f7]"
        >
          {/* 1. Đầu mục danh tính & đơn vị tinh gọn (không lặp tên đơn vị, không lồng hộp) */}
          <div className="px-3.5 py-3 bg-[#f8fbff] space-y-2">
            <div className="flex items-center gap-2.5">
              {session.avatarUrl ? (
                <img src={session.avatarUrl} alt={label} className="w-9.5 h-9.5 rounded-full object-cover shrink-0 border border-[#d8e3ef]" />
              ) : (
                <span className="w-9.5 h-9.5 rounded-full bg-[#004776] text-white text-xs font-bold inline-flex items-center justify-center shrink-0">{initials}</span>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold text-[#004776] truncate" title={label}>{label}</div>
                <div className="text-[11.5px] text-[#476885] truncate" title={session.email}>{session.email}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#e8f2ff] text-[#0060b6] font-semibold">{roleTitle}</span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-[#e2e8f0] text-[#20446c] font-medium max-w-full truncate" title={`[${unitCode}] ${unitNameVi}`}>
                <Building2 className="w-3 h-3 text-[#0072BC] shrink-0" />
                <strong className="text-[#004776]">{unitCode}</strong>
                {!isLabelSameAsUnit && <span className="truncate">· {unitNameVi}</span>}
                {hasDistinctJobTitle && <span className="truncate text-[#476885]">· {session.title}</span>}
              </span>
              {session.authProvider === 'google' && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#e8fbf2] text-[#13653f] font-semibold"><CheckCircle2 className="w-3 h-3" /> Google</span>
              )}
            </div>
          </div>

          {/* 2. Chuyển nhanh chế độ vai trò 1 chạm dành cho Quản trị viên */}
          {isAdmin && (
            <div className="px-3.5 py-2.5 bg-white space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#476885]">
                <span>Chế độ vai trò</span>
                {roleUpdating && <span className="text-[#006cee]">Đang lưu…</span>}
              </div>
              <div role="radiogroup" aria-label="Vai trò hệ thống" className="grid grid-cols-4 gap-0.5 p-0.5 rounded-lg bg-[#eef3f9]">
                {QUICK_ROLES.map((r) => {
                  const selected = activeRole === r.value;
                  return (
                    <button
                      key={r.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={roleUpdating}
                      onClick={() => void handleQuickRoleUpdate(r.value)}
                      className={`h-7 text-[11.5px] rounded-md transition-colors cursor-pointer disabled:opacity-50 ${
                        selected ? 'bg-white text-[#004776] font-bold shadow-2xs' : 'text-[#476885] hover:text-[#004776] font-medium'
                      }`}
                    >
                      {r.short}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Danh mục chức năng phẳng (Flat Menu List) */}
          <div className="p-1.5 space-y-0.5 bg-white">
            <PopoverClose onClick={() => setIsProfileOpen(true)}>
              <span className={ITEM_CLS}><UserCog className="w-4 h-4 text-[#476885] shrink-0" /><span>Quản lý tài khoản cá nhân</span></span>
            </PopoverClose>
            {isAdmin ? (
              <>
                <PopoverClose><Link href="/admin" className={ITEM_CLS}><ShieldCheck className="w-4 h-4 text-[#006cee] shrink-0" /><span className="font-semibold">Bảng điều khiển quản trị</span></Link></PopoverClose>
                <PopoverClose><Link href="/admin?tab=accounts" className={ITEM_CLS}><Users className="w-4 h-4 text-[#476885] shrink-0" /><span>Quản trị tài khoản &amp; phân quyền</span></Link></PopoverClose>
                <PopoverClose onClick={() => window.dispatchEvent(new CustomEvent('vtvl-open-session-modal'))}>
                  <span className={ITEM_CLS}><RefreshCw className="w-4 h-4 text-[#476885] shrink-0" /><span>Chuyển đổi xem bảng tính đơn vị</span></span>
                </PopoverClose>
              </>
            ) : activeRole !== 'bgh' ? (
              <PopoverClose><Link href="/login?redirect=/admin&admin=true" className={ITEM_CLS}><ShieldCheck className="w-4 h-4 text-[#0072BC] shrink-0" /><span>Đăng nhập quản trị hệ thống</span></Link></PopoverClose>
            ) : null}
          </div>

          {/* 4. Đăng xuất tách riêng bằng đường phân cách mảnh */}
          <div className="p-1.5 bg-white">
            <PopoverClose onClick={handleLogout}>
              <span className="w-full flex items-center gap-2.5 h-8.5 px-2.5 rounded-lg text-[12.5px] font-semibold text-[#b42318] hover:bg-[#fdeceb]/80 transition-colors cursor-pointer select-none">
                <LogOut className="w-4 h-4 shrink-0" /><span>Đăng xuất</span>
              </span>
            </PopoverClose>
          </div>
        </PopoverContent>
      </Popover>

      <AccountProfileModal isOpen={isProfileOpen} session={session} isAdmin={isAdmin} onClose={() => setIsProfileOpen(false)} onUpdated={() => loadAndSync()} />
      <UnitSelectionModal isOpen={needsUnitSelection} session={session} onConfirmed={handleUnitConfirmed} />
    </>
  );
}
