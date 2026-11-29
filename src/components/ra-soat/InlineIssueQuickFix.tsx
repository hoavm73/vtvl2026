'use client';

import React, { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { AuditIssue } from '@/types/vtvl';

const QUICK_EDITABLE_FIELDS = new Set([
  'deNghiDieuChinh',
  'bienCheGiao',
  'nguonGiaiTrinh',
  'nguon',
  'giaiTrinhKhacChuan',
  'noiDungThayDoi',
  'canCuNguon'
]);

interface Props {
  issue: AuditIssue;
  onSaveFix: (issue: AuditIssue, newValue: string) => Promise<void>;
}

export function InlineIssueQuickFix({ issue, onSaveFix }: Props) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(issue.currentValue === 'Trống' ? '' : issue.currentValue);
  const [saving, setSaving] = useState(false);

  if (!issue.rowId || !issue.field || !QUICK_EDITABLE_FIELDS.has(issue.field)) {
    return null;
  }

  const actionLabel = issue.severity === 'evidence' ? 'Bổ sung' : 'Sửa';

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setVal(issue.currentValue === 'Trống' ? '' : issue.currentValue);
          setEditing(true);
        }}
        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[8px] bg-[#eef5ff] hover:bg-[#dcebff] text-xs font-semibold text-[#004776] cursor-pointer transition-colors"
      >
        <Pencil className="w-3 h-3 text-[#006cee]" />
        <span>{actionLabel}</span>
      </button>
    );
  }

  const isNumeric = issue.field === 'deNghiDieuChinh' || issue.field === 'bienCheGiao';
  const handleConfirm = async () => {
    setSaving(true);
    try {
      await onSaveFix(issue, val);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full sm:w-auto mt-1.5 sm:mt-0 p-2 rounded-[10px] border border-[#006cee]/40 bg-[#f8fbff] flex flex-col gap-1.5">
      <div className="text-[11px] text-[#20446c] font-medium">
        <span>{issue.unitCode} · Biểu {issue.sheet} · {issue.cellRef} · Trường: <strong>{issue.field}</strong></span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type={isNumeric ? 'number' : 'text'}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={isNumeric ? '0 nếu giữ nguyên; +/- nếu đổi' : 'Nhập nội dung bổ sung...'}
          aria-label={`${actionLabel} ${issue.cellRef}`}
          autoFocus
          className="h-8 px-2.5 rounded-[8px] border border-[#006cee] bg-white text-xs text-[#004776] w-48 sm:w-56"
        />
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleConfirm()}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[8px] bg-[#13653f] hover:bg-[#0e4f31] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{saving ? 'Đang lưu...' : 'Lưu'}</span>
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => setEditing(false)}
          aria-label="Hủy"
          className="inline-flex items-center justify-center h-8 w-8 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] text-[#476885] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
