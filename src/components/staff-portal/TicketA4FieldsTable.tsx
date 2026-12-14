'use client';

import React from 'react';
import { StaffWorkTicket } from '@/types/staff-ticket';
import { formatTicketCoordinatedVtvlsText } from '@/services/tickets/vtvl-coordination-helpers';
import {
  formatLeaderCell,
  getEffectiveTicketValues,
  hasLeaderAdjustments,
  LeaderAdjustableFieldKey
} from '@/services/tickets/leader-adjustment-helpers';

interface TicketA4FieldsTableProps {
  ticket: StaffWorkTicket;
  missionLabel?: string;
  vtvlLabel?: string;
  vtvlPhoiHopLabel?: string;
}

interface FieldRow {
  num: string;
  label: string;
  val: string;
  key?: LeaderAdjustableFieldKey;
  suffix?: string;
  isCode?: boolean;
  isBold?: boolean;
}

export function TicketA4FieldsTable({ ticket, missionLabel, vtvlLabel, vtvlPhoiHopLabel }: TicketA4FieldsTableProps) {
  const adj = ticket.leaderAdjustments;
  const showCol3 = hasLeaderAdjustments(adj);
  const soSp = Number(ticket.soSpNam) || 0;
  const phut = Number(ticket.phutThucTe) || 0;
  const gioBs = Number(ticket.gioBoSung) || 0;
  const totalHoursSp = Math.round(((soSp * phut) / 60) * 10) / 10;
  const totalHoursAll = Math.round((totalHoursSp + gioBs) * 10) / 10;
  const eff = getEffectiveTicketValues(ticket);
  const effSpHours = Math.round(((eff.soSpNam * eff.phutThucTe) / 60) * 10) / 10;
  const hoursChanged = eff.totalHours !== totalHoursAll;

  const rows: FieldRow[] = [
    { num: '1', label: 'Mã nhiệm vụ (Biểu A1)', val: missionLabel || ticket.maNhiemVu || '—', key: 'maNhiemVu' },
    { num: '2', label: 'Mã công việc (tự sinh)', val: ticket.maCongViec || '—', isCode: true },
    { num: '3', label: 'Tên công việc cụ thể', val: ticket.tenCongViec || '—', key: 'tenCongViec', isBold: true },
    { num: '3a', label: 'Mã vị trí việc làm chính (Biểu C1)', val: vtvlLabel || ticket.maVtvl || '—', key: 'maVtvl' },
    { num: '3b', label: 'Vị trí việc làm phối hợp', val: vtvlPhoiHopLabel || formatTicketCoordinatedVtvlsText(ticket), key: 'maVtvlPhoiHop' },
    { num: '4', label: 'Sản phẩm đầu ra', val: ticket.sanPham || '—', key: 'sanPham' },
    { num: '4a', label: 'Đơn vị tính', val: ticket.donViTinh?.trim() || 'Sản phẩm / Hồ sơ', key: 'donViTinh' },
    { num: '5', label: 'Yêu cầu chất lượng', val: ticket.chatLuong || '—', key: 'chatLuong' },
    { num: '6', label: 'Căn cứ / Tài liệu giải trình', val: ticket.canCu || '—', key: 'canCu' },
    {
      num: '7',
      label: 'Số sản phẩm hoàn thành trong năm (01/10/2025 đến 30/9/2026)',
      val: `${ticket.soSpNam} sản phẩm${ticket.nguonSoLieu ? ` (Nguồn: ${ticket.nguonSoLieu})` : ''}`,
      key: 'soSpNam',
      suffix: 'sản phẩm'
    },
    { num: '8', label: 'Thời gian trung bình / 1 SP', val: `${ticket.phutThucTe} phút/sản phẩm`, key: 'phutThucTe', suffix: 'phút/SP' },
    { num: '9', label: 'Giờ bổ sung (nếu có)', val: `${gioBs} giờ/năm`, key: 'gioBoSung', suffix: 'giờ/năm' }
  ];

  return (
    <table className="w-full border-collapse border border-[#004776] text-[12.5px]">
      {showCol3 && (
        <thead>
          <tr className="bg-[#f1f6fc] text-[#004776]">
            <th className="border border-[#004776] px-2.5 py-2 text-left font-bold w-[28%]">Nội dung / Tiêu chí</th>
            <th className="border border-[#004776] px-2.5 py-2 text-left font-bold w-[36%]">Cán bộ kê khai</th>
            <th className="border border-[#004776] px-2.5 py-2 text-left font-bold w-[36%]">Lãnh đạo đơn vị điều chỉnh / đề nghị</th>
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map((r) => {
          const cell3 = r.key ? formatLeaderCell(adj, r.key, r.suffix) : { changed: false, text: '—' };
          const extraNguon =
            r.key === 'soSpNam' && adj?.fields?.nguonSoLieu !== undefined
              ? ` (Nguồn: ${adj.fields.nguonSoLieu})`
              : '';
          const col3Changed = cell3.changed || Boolean(extraNguon);
          const col3Text =
            r.key === 'soSpNam' && !cell3.changed && extraNguon
              ? `${ticket.soSpNam} sản phẩm${extraNguon}`
              : `${cell3.text}${extraNguon}`;
          return (
            <tr key={r.num}>
              <td className={`border border-[#004776] px-2.5 py-1.5 font-bold align-top ${showCol3 ? 'w-[28%]' : 'w-1/3'}`}>
                {r.num}. {r.label}
              </td>
              <td className={`border border-[#004776] px-2.5 py-1.5 whitespace-pre-line leading-relaxed align-top ${r.isCode ? 'font-bold text-[#0072BC]' : r.isBold ? 'font-semibold' : ''}`}>
                {r.val}
              </td>
              {showCol3 && (
                <td className={`border border-[#004776] px-2.5 py-1.5 whitespace-pre-line leading-relaxed align-top ${col3Changed ? 'font-bold text-[#b45309] bg-[#fffbeb] print:bg-transparent print:text-[#004776]' : 'italic text-[#476885]'}`}>
                  {col3Text}
                </td>
              )}
            </tr>
          );
        })}
        <tr className="bg-[#f8fafc]">
          <td className="border border-[#004776] px-2.5 py-2 font-bold align-top">
            10. Tổng thời gian quy đổi (Biểu B1)
          </td>
          <td className="border border-[#004776] px-2.5 py-2 font-bold text-[#0072BC]">
            {totalHoursAll} giờ/năm <span className="font-normal text-[11.5px]">(Giờ SP: {totalHoursSp}h + Bổ sung: {gioBs}h)</span>
          </td>
          {showCol3 && (
            <td className={`border border-[#004776] px-2.5 py-2 ${hoursChanged ? 'font-bold text-[#b45309] bg-[#fffbeb] print:bg-transparent print:text-[#004776]' : 'italic text-[#476885]'}`}>
              {hoursChanged ? (
                <>
                  {eff.totalHours} giờ/năm{' '}
                  <span className="font-normal text-[11.5px]">(Giờ SP: {effSpHours}h + Bổ sung: {eff.gioBoSung}h)</span>
                </>
              ) : (
                'Thống nhất'
              )}
            </td>
          )}
        </tr>
        {showCol3 && adj && (
          <tr className="bg-[#fffbeb] print:bg-transparent">
            <td className="border border-[#004776] px-2.5 py-2 font-bold align-top">
              Ý kiến / Lý do điều chỉnh của Lãnh đạo
            </td>
            <td colSpan={2} className="border border-[#004776] px-2.5 py-2 whitespace-pre-line leading-relaxed">
              <div className="font-semibold text-[#004776]">{adj.reason}</div>
              <div className="text-[11px] italic text-[#476885] mt-0.5">
                Người điều chỉnh: {adj.adjustedByName || adj.adjustedBy} ({adj.adjustedBy}) ·{' '}
                {adj.adjustedAt ? new Date(adj.adjustedAt).toLocaleString('vi-VN') : ''}
              </div>
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
