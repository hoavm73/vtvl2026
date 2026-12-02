'use client';

import React from 'react';
import { PRE_SUBMIT_VERBATIM_CRITERIA } from '@/configs/hcmute-audit-criteria';
import { AUDIT_RULES_CATALOG } from '@/services/excel-audit/audit-engine';

export function PreSubmitCriteriaTable() {
  const badgeCls = (level: string) => {
    if (level === 'Phải sửa') return 'bg-[#fdeceb] text-[#b42318] border-[#f8b4af]';
    if (level === 'Cần bổ sung căn cứ') return 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]';
    return 'bg-[#fef9c3] text-[#a16207] border-[#fde047]';
  };

  return (
    <div role="tabpanel" className="space-y-5">
      <div className="space-y-2.5">
        <div className="rounded-[10px] bg-[#f8fbff] border border-[#dbe8f5] px-3.5 py-2.5 text-xs text-[#004776]">
          <strong>Mục 8.1 — Tự kiểm tra tại đơn vị (Trưởng đơn vị tổ chức kiểm tra trước khi gửi):</strong>{' '}
          trích nguyên văn theo Công văn hướng dẫn rà soát, hoàn thiện vị trí việc làm, xác định nhu cầu nhân lực giai đoạn 2027–2031.
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] overflow-hidden bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[680px]">
              <thead className="bg-[#f1f6fc] text-[#004776] border-b border-[#dbe8f5]">
                <tr>
                  <th className="py-2.5 px-3 font-bold w-12 text-center">STT</th>
                  <th className="py-2.5 px-3 font-bold w-24">Mã</th>
                  <th className="py-2.5 px-3 font-bold min-w-[340px]">Nội dung tiêu chí kiểm tra trước khi gửi (nguyên văn)</th>
                  <th className="py-2.5 px-3 font-bold w-44">Biểu liên quan</th>
                  <th className="py-2.5 px-3 font-bold w-36 text-right">Mức độ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0] text-[#004776]">
                {PRE_SUBMIT_VERBATIM_CRITERIA.map((item) => (
                  <tr key={item.code} className="hover:bg-[#f8fbff]/80">
                    <td className="py-2.5 px-3 text-center font-mono font-semibold tabular-nums text-[#20446c]">{item.stt}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#006cee] whitespace-nowrap">{item.code}</td>
                    <td className="py-2.5 px-3 font-medium leading-relaxed text-[#004776]">{item.textVerbatim}</td>
                    <td className="py-2.5 px-3 text-[#20446c] whitespace-nowrap">{item.sheet}</td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badgeCls(item.level)}`}>
                        {item.level}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-bold text-[#0072BC]">Quy tắc đối soát kỹ thuật tự động kèm theo ({AUDIT_RULES_CATALOG.length} nhóm)</h3>
        <div className="border-t border-[#e2e8f0] divide-y divide-[#e2e8f0]">
          {AUDIT_RULES_CATALOG.map((r) => (
            <div key={r.code} className="py-2.5 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#0072BC]">{r.code} ({r.sheet})</span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#f1f5f9] text-[#004776]">{r.level}</span>
              </div>
              <p className="text-[#004776]">{r.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
