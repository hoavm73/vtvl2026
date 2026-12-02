'use client';

import React, { useMemo } from 'react';
import { CheckCircle2, AlertOctagon, AlertTriangle, ClipboardCheck } from 'lucide-react';
import { PRE_SUBMIT_VERBATIM_CRITERIA, PreSubmitEvalStatus } from '@/configs/hcmute-audit-criteria';
import { AUDIT_RULES_CATALOG } from '@/services/excel-audit/audit-engine';
import { evaluatePreSubmitCriteriaFromReport } from '@/services/ra-soat/evaluate-pre-submit-criteria';
import { AuditReportResult } from '@/types/vtvl';

interface PreSubmitCriteriaTableProps {
  report: AuditReportResult;
}

function getEvalBadge(status: PreSubmitEvalStatus, issueCount: number) {
  if (status === 'pass') {
    return { label: 'Đạt', cls: 'bg-[#e6f9f1] text-[#008f5d] border-[#a7f3d0]', Icon: CheckCircle2 };
  }
  if (status === 'fail') {
    return { label: `Chưa đạt (${issueCount})`, cls: 'bg-[#fdeceb] text-[#b42318] border-[#f8b4af]', Icon: AlertOctagon };
  }
  if (status === 'warning') {
    return { label: `Cần rà soát (${issueCount})`, cls: 'bg-[#fef3c7] text-[#92400e] border-[#fcd34d]', Icon: AlertTriangle };
  }
  return { label: 'Tự xác nhận', cls: 'bg-[#eef5ff] text-[#006cee] border-[#bfdbfe]', Icon: ClipboardCheck };
}

export function PreSubmitCriteriaTable({ report }: PreSubmitCriteriaTableProps) {
  const evalMap = useMemo(() => {
    const list = report.criteriaEvaluations && report.criteriaEvaluations.length > 0
      ? report.criteriaEvaluations
      : evaluatePreSubmitCriteriaFromReport(report);
    return new Map(list.map((e) => [e.code, e]));
  }, [report]);

  const counts = useMemo(() => {
    let pass = 0, fail = 0, warning = 0, manual = 0;
    for (const c of PRE_SUBMIT_VERBATIM_CRITERIA) {
      const st = evalMap.get(c.code)?.status || 'manual';
      if (st === 'pass') pass += 1;
      else if (st === 'fail') fail += 1;
      else if (st === 'warning') warning += 1;
      else manual += 1;
    }
    return { pass, fail, warning, manual };
  }, [evalMap]);

  return (
    <div role="tabpanel" className="space-y-5">
      <div className="space-y-2.5">
        <div className="rounded-[10px] bg-[#f8fbff] border border-[#dbe8f5] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#004776]">
          <span>
            <strong>Mục 8.1 — Tự kiểm tra tại đơn vị (Trưởng đơn vị tổ chức kiểm tra trước khi gửi):</strong>{' '}
            nguyên văn theo Công văn hướng dẫn giai đoạn 2027–2031, kèm đối chiếu nhận xét tự động theo dữ liệu thực tế.
          </span>
          <div className="flex flex-wrap items-center gap-1.5 font-semibold tabular-nums">
            <span className="px-2 py-0.5 rounded-full bg-[#e6f9f1] text-[#008f5d] border border-[#a7f3d0]">Đạt: {counts.pass}/15</span>
            {counts.fail > 0 && <span className="px-2 py-0.5 rounded-full bg-[#fdeceb] text-[#b42318] border border-[#f8b4af]">Chưa đạt: {counts.fail}</span>}
            {counts.warning > 0 && <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e] border border-[#fcd34d]">Cần rà soát: {counts.warning}</span>}
            {counts.manual > 0 && <span className="px-2 py-0.5 rounded-full bg-[#eef5ff] text-[#006cee] border border-[#bfdbfe]">Tự xác nhận: {counts.manual}</span>}
          </div>
        </div>

        <div className="rounded-[12px] border border-[#e2e8f0] overflow-hidden bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[860px]">
              <thead className="bg-[#f1f6fc] text-[#004776] border-b border-[#dbe8f5]">
                <tr>
                  <th className="py-2.5 px-3 font-bold w-12 text-center">STT</th>
                  <th className="py-2.5 px-3 font-bold w-20">Mã</th>
                  <th className="py-2.5 px-3 font-bold min-w-[290px]">Nội dung tiêu chí kiểm tra trước khi gửi (nguyên văn)</th>
                  <th className="py-2.5 px-3 font-bold w-36">Kết quả</th>
                  <th className="py-2.5 px-3 font-bold min-w-[260px]">Nhận xét tự động theo dữ liệu đơn vị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0] text-[#004776]">
                {PRE_SUBMIT_VERBATIM_CRITERIA.map((item) => {
                  const ev = evalMap.get(item.code);
                  const status: PreSubmitEvalStatus = ev?.status || 'manual';
                  const badge = getEvalBadge(status, ev?.issueCount || 0);
                  const BadgeIcon = badge.Icon;
                  const rowBg = status === 'fail' ? 'bg-[#fff8f8]' : status === 'warning' ? 'bg-[#fffdf5]' : 'bg-white';
                  return (
                    <tr key={item.code} className={`${rowBg} hover:bg-[#f8fbff]/80`}>
                      <td className="py-2.5 px-3 text-center font-mono font-semibold tabular-nums text-[#20446c]">{item.stt}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#006cee] whitespace-nowrap">{item.code}</td>
                      <td className="py-2.5 px-3 leading-relaxed">
                        <div className="font-medium text-[#004776]">{item.textVerbatim}</div>
                        <div className="text-[11px] text-[#476885] mt-0.5">Biểu: {item.sheet}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums ${badge.cls}`}>
                          <BadgeIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{badge.label}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[#20446c] leading-relaxed">
                        {ev?.remark || 'Đang chờ dữ liệu đối chiếu.'}
                      </td>
                    </tr>
                  );
                })}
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
