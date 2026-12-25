'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { WorkbookReviewProgressStepper } from '@/components/workbooks/WorkbookReviewProgressStepper';
import { UnitSummaryRow } from '@/components/overview/UnitMonitoringTypes';
import { SubmissionHistoryEntry } from '@/services/workbooks/workbook-history-service';
import { getCanonicalWorkbookId } from '@/services/context/workbook-context';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { getSystemReadCache, setSystemReadCache } from '@/services/query/system-read-cache';

interface UnitReviewStatusWidgetProps {
  unitCode: string;
}

export function UnitReviewStatusWidget({ unitCode }: UnitReviewStatusWidgetProps) {
  const cleanUnit = (unitCode || '').trim().toUpperCase();
  const cacheKey = `wb-review-status:${cleanUnit}`;
  const initCache = cleanUnit ? getSystemReadCache<{ summary: UnitSummaryRow | null; logs: SubmissionHistoryEntry[] }>(cacheKey, 90_000) : null;
  const [summary, setSummary] = useState<UnitSummaryRow | null>(() => initCache?.summary || null);
  const [logs, setLogs] = useState<SubmissionHistoryEntry[]>(() => initCache?.logs || []);
  const [loading, setLoading] = useState(() => !initCache);

  const loadStatus = useCallback(async () => {
    const clean = (unitCode || '').trim().toUpperCase();
    if (!clean) return;
    const key = `wb-review-status:${clean}`;
    const hit = getSystemReadCache<{ summary: UnitSummaryRow | null; logs: SubmissionHistoryEntry[] }>(key, 90_000);
    if (hit) {
      setSummary(hit.summary);
      setLogs(hit.logs);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const op = getCurrentOperatorSession();
      const headers: Record<string, string> = {};
      if (op?.accessToken) headers.Authorization = `Bearer ${op.accessToken}`;
      if (op?.email) headers['x-actor-email'] = op.email;
      const wbId = getCanonicalWorkbookId(clean);
      const res = await fetch(`/api/workbooks/${encodeURIComponent(wbId)}/history`, {
        headers,
        cache: 'no-store'
      });
      if (!res.ok) return;
      const json = await res.json();
      const nextSummary = json?.unitSummary || null;
      const nextLogs = Array.isArray(json?.reviewMeta?.submissionLogs) ? json.reviewMeta.submissionLogs : [];
      if (nextSummary) setSummary(nextSummary);
      setLogs(nextLogs);
      setSystemReadCache(key, { summary: nextSummary, logs: nextLogs });
    } catch {
      // ignore network error
    } finally {
      setLoading(false);
    }
  }, [unitCode]);

  useEffect(() => {
    void loadStatus();
    const onRefresh = () => void loadStatus();
    window.addEventListener('vtvl-unit-session-updated', onRefresh);
    window.addEventListener('vtvl-operator-changed', onRefresh);
    return () => {
      window.removeEventListener('vtvl-unit-session-updated', onRefresh);
      window.removeEventListener('vtvl-operator-changed', onRefresh);
    };
  }, [loadStatus]);

  return (
    <WorkbookReviewProgressStepper
      unitCode={summary?.unitCode || unitCode}
      unitNameVi={summary?.unitNameVi}
      status={summary?.reviewStatus}
      statusLabel={summary?.reviewStatusLabel}
      submittedBy={summary?.submittedBy}
      submittedByName={summary?.submittedByName}
      submittedAt={summary?.submittedAt}
      submittedRevision={summary?.submittedRevision}
      submissionCount={summary?.submissionCount}
      reviewerEmail={summary?.reviewerEmail}
      reviewerName={summary?.reviewerName}
      reviewedAt={summary?.reviewedAt}
      reviewNote={summary?.reviewNote}
      submissionLogs={logs}
      loading={loading}
    />
  );
}
