'use client';

import React, { useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import { AuditIssue } from '@/types/vtvl';

const QUICK_EDITABLE_FIELDS = new Set(['deNghiDieuChinh', 'bienCheGiao', 'nguonGiaiTrinh']);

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
        <span>Sửa ngay</span>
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
    <div className="inline-flex items-center gap-1.5">
      <input
        type={isNumeric ? 'number' : 'text'}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        placeholder={isNumeric ? 'Nhập 0 hoặc +/-' : 'Nhập nguồn/giải trình...'}
        aria-label={`Sửa ${issue.cellRef}`}
        className="h-8 px-2 rounded-[8px] border border-[#006cee] bg-white text-xs text-[#004776] w-36 sm:w-44"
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
    </div>
  );
}
