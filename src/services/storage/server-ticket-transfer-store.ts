import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Prisma } from '@prisma/client';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { WorkSurveyUnitTransferRecord } from '@/types/ticket-transfer';
import { StaffWorkTicket } from '@/types/staff-ticket';
import { shouldPersistLocalJson, writeJsonFileAtomic } from './atomic-json-file';
import { isDatabaseConfigured, prisma, toIsoString } from './prisma';
import { isIsolatedLocalMode } from './server-ticket-db';
import { normalizeEmail } from './server-workbook-store';

const DATA_DIR = process.env.VERCEL ? '/tmp/vtvl_data' : path.join(process.cwd(), '.data');
const TRANSFERS_FILE = path.join(DATA_DIR, 'work_survey_unit_transfers.json');

let memoryTransfers: Map<string, WorkSurveyUnitTransferRecord> | null = null;
let lastDbSyncAt = 0;

export function resetTransferMemoryStore(): void {
  memoryTransfers = null;
  lastDbSyncAt = 0;
}

function enrichUnitNames(rec: WorkSurveyUnitTransferRecord): WorkSurveyUnitTransferRecord {
  return {
    ...rec,
    fromUnitNameVi: rec.fromUnitNameVi || findHcmuteUnit(rec.fromUnitCode).nameVi,
    toUnitNameVi: rec.toUnitNameVi || findHcmuteUnit(rec.toUnitCode).nameVi
  };
}

export function loadLocalTransfers(): Map<string, WorkSurveyUnitTransferRecord> {
  if (memoryTransfers) return memoryTransfers;
  const map = new Map<string, WorkSurveyUnitTransferRecord>();
  try {
    if (fs.existsSync(TRANSFERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TRANSFERS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.id) map.set(item.id, enrichUnitNames(item as WorkSurveyUnitTransferRecord));
        }
      }
    }
  } catch { /* ignore */ }
  memoryTransfers = map;
  return map;
}

function persistLocalTransfers(): void {
  if (!shouldPersistLocalJson() || !memoryTransfers) return;
  writeJsonFileAtomic(TRANSFERS_FILE, Array.from(memoryTransfers.values()), true);
}

interface DbTransferRow {
  id: string;
  survey_id: string;
  from_unit_code: string;
  to_unit_code: string;
  old_mission_code: string;
  new_mission_code: string;
  old_work_code: string;
  new_work_code: string;
  old_vtvl_code: string;
  new_vtvl_code: string;
  old_owner_email: string;
  old_owner_name: string;
  new_owner_email: string;
  new_owner_name: string;
  moved_owner_account: boolean;
  target_status: string;
  reason: string;
  snapshot: unknown;
  transferred_by: string;
  transferred_at: Date | string;
}

function mapDbRowToTransfer(r: DbTransferRow): WorkSurveyUnitTransferRecord {
  return enrichUnitNames({
    id: r.id,
    surveyId: r.survey_id,
    fromUnitCode: r.from_unit_code.toUpperCase(),
    toUnitCode: r.to_unit_code.toUpperCase(),
    oldMissionCode: r.old_mission_code,
    newMissionCode: r.new_mission_code,
    oldWorkCode: r.old_work_code,
    newWorkCode: r.new_work_code,
    oldVtvlCode: r.old_vtvl_code,
    newVtvlCode: r.new_vtvl_code,
    oldOwnerEmail: normalizeEmail(r.old_owner_email),
    oldOwnerName: r.old_owner_name,
    newOwnerEmail: normalizeEmail(r.new_owner_email),
    newOwnerName: r.new_owner_name,
    movedOwnerAccount: Boolean(r.moved_owner_account),
    targetStatus: r.target_status === 'draft' ? 'draft' : r.target_status === 'approved' ? 'approved' : 'submitted',
    reason: r.reason,
    snapshot: (r.snapshot && typeof r.snapshot === 'object' ? r.snapshot : {}) as Partial<StaffWorkTicket>,
    transferredBy: normalizeEmail(r.transferred_by),
    transferredAt: toIsoString(r.transferred_at) || new Date().toISOString()
  });
}

export async function syncUnitTransfersFromDb(force = false): Promise<void> {
  if (isIsolatedLocalMode() || !isDatabaseConfigured()) return;
  if (!force && lastDbSyncAt > 0 && Date.now() - lastDbSyncAt < 3000) return;
  try {
    const rows = await prisma.work_survey_unit_transfers.findMany({
      orderBy: { transferred_at: 'desc' },
      take: 1000
    });
    const store = loadLocalTransfers();
    store.clear();
    for (const r of rows) {
      const mapped = mapDbRowToTransfer(r as unknown as DbTransferRow);
      store.set(mapped.id, mapped);
    }
    persistLocalTransfers();
    lastDbSyncAt = Date.now();
  } catch {
    // Bảng chưa kịp migrate ở môi trường dev cục bộ -> giữ bản nhớ tạm
  }
}

export async function recordUnitTransfer(
  input: Omit<WorkSurveyUnitTransferRecord, 'id' | 'transferredAt' | 'fromUnitNameVi' | 'toUnitNameVi'> & { id?: string; transferredAt?: string }
): Promise<WorkSurveyUnitTransferRecord> {
  const nowIso = input.transferredAt || new Date().toISOString();
  const id = input.id || `trf-${input.fromUnitCode.toUpperCase()}-${input.toUnitCode.toUpperCase()}-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`;
  const rec = enrichUnitNames({
    ...input,
    id,
    fromUnitCode: input.fromUnitCode.toUpperCase(),
    toUnitCode: input.toUnitCode.toUpperCase(),
    oldOwnerEmail: normalizeEmail(input.oldOwnerEmail),
    newOwnerEmail: normalizeEmail(input.newOwnerEmail),
    transferredBy: normalizeEmail(input.transferredBy),
    transferredAt: nowIso
  });

  if (!isIsolatedLocalMode() && isDatabaseConfigured()) {
    await prisma.work_survey_unit_transfers.create({
      data: {
        id: rec.id,
        survey_id: rec.surveyId,
        from_unit_code: rec.fromUnitCode,
        to_unit_code: rec.toUnitCode,
        old_mission_code: rec.oldMissionCode,
        new_mission_code: rec.newMissionCode,
        old_work_code: rec.oldWorkCode,
        new_work_code: rec.newWorkCode,
        old_vtvl_code: rec.oldVtvlCode,
        new_vtvl_code: rec.newVtvlCode,
        old_owner_email: rec.oldOwnerEmail,
        old_owner_name: rec.oldOwnerName,
        new_owner_email: rec.newOwnerEmail,
        new_owner_name: rec.newOwnerName,
        moved_owner_account: rec.movedOwnerAccount,
        target_status: rec.targetStatus,
        reason: rec.reason,
        snapshot: (rec.snapshot || {}) as unknown as Prisma.InputJsonValue,
        transferred_by: rec.transferredBy,
        transferred_at: new Date(rec.transferredAt)
      }
    });
  }

  const store = loadLocalTransfers();
  store.set(rec.id, rec);
  persistLocalTransfers();
  return rec;
}

export function getTransfersBySurveyId(surveyId: string): WorkSurveyUnitTransferRecord[] {
  return Array.from(loadLocalTransfers().values())
    .filter((t) => t.surveyId === surveyId)
    .sort((a, b) => b.transferredAt.localeCompare(a.transferredAt));
}

export function getTransfersOutOfUnit(unitCode: string): WorkSurveyUnitTransferRecord[] {
  const uc = (unitCode || '').trim().toUpperCase();
  return Array.from(loadLocalTransfers().values())
    .filter((t) => (uc === 'ALL' || t.fromUnitCode === uc) && t.toUnitCode !== t.fromUnitCode)
    .sort((a, b) => b.transferredAt.localeCompare(a.transferredAt));
}

export function getTransfersOutForStaffOwner(ownerEmail: string, currentUnitCode: string): WorkSurveyUnitTransferRecord[] {
  const norm = normalizeEmail(ownerEmail);
  const uc = (currentUnitCode || '').trim().toUpperCase();
  return Array.from(loadLocalTransfers().values())
    .filter((t) => t.oldOwnerEmail === norm && t.fromUnitCode === uc && t.toUnitCode !== uc)
    .sort((a, b) => b.transferredAt.localeCompare(a.transferredAt));
}
