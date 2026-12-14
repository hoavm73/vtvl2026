import type { StaffWorkTicket } from './staff-ticket';

export interface WorkSurveyUnitTransferRecord {
  id: string;
  surveyId: string;
  fromUnitCode: string;
  fromUnitNameVi?: string;
  toUnitCode: string;
  toUnitNameVi?: string;
  oldMissionCode: string;
  newMissionCode: string;
  oldWorkCode: string;
  newWorkCode: string;
  oldVtvlCode: string;
  newVtvlCode: string;
  oldOwnerEmail: string;
  oldOwnerName: string;
  newOwnerEmail: string;
  newOwnerName: string;
  movedOwnerAccount: boolean;
  targetStatus: 'draft' | 'submitted' | 'approved';
  reason: string;
  snapshot: Partial<StaffWorkTicket>;
  transferredBy: string;
  transferredAt: string;
}
