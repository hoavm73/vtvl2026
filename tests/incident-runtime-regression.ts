import assert from 'node:assert/strict';

async function main() {
  // All persistence calls below are mocked; never inherit a production DSN.
  process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:1/incident_test';
  process.env.VTVL_ISOLATED_LOCAL_STORE = 'true';
  const units = await import('../src/configs/hcmute-units');
  const unitStore = await import('../src/services/storage/server-unit-store');
  const { prisma } = await import('../src/services/storage/prisma');
  const tickets = await import('../src/services/storage/server-ticket-db');
  const versions = await import('../src/services/storage/server-ticket-version-store');
  process.env.GOOGLE_CLIENT_ID = 'incident-test-client';
  process.env.GOOGLE_CLIENT_SECRET = 'incident-test-secret';
  const { getAuthOptions } = await import('../src/services/auth/auth-options');
  const google = getAuthOptions().providers.find((p) => p.id === 'google') as any;
  assert.equal(google.options.httpOptions.agent.options.family, 4);
  assert.equal(google.options.httpOptions.timeout, 10000);
  console.log('PASS: Google OAuth transport uses IPv4 and a bounded ten-second timeout');

  units.invalidateActiveHcmuteUnitsCache();
  const snapshot = units.getActiveHcmuteUnits();
  for (let i = 0; i < 10000; i++) assert.equal(units.getActiveHcmuteUnits(), snapshot);
  const custom = { ...snapshot[0], code: 'INCIDENT_QA', nameVi: 'Đơn vị kiểm thử' };
  await unitStore.saveServerUnitsList([...snapshot, custom]);
  assert(units.getActiveHcmuteUnits().some((u) => u.code === custom.code));
  await unitStore.saveServerUnitsList(snapshot);
  assert(!units.getActiveHcmuteUnits().some((u) => u.code === custom.code));
  console.log('PASS: repeated directory lookups reuse one snapshot; unit edits invalidate immediately');

  const ticket = {
    id: 'incident-ticket', unitCode: 'CNTT', ownerEmail: 'incident@example.invalid',
    ownerName: 'Test', ownerTitle: 'Test', status: 'Nháp', maNhiemVu: 'QA',
    maCongViec: 'QA.CV01', maVtvl: 'QA', tenCongViec: 'Test',
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  } as any;
  const create = prisma.staff_work_tickets.create;
  const upsert = prisma.staff_work_tickets.upsert;
  const aggregate = prisma.work_survey_versions.aggregate;
  const createVersion = prisma.work_survey_versions.create;
  let retries = 0;
  try {
    prisma.staff_work_tickets.upsert = (async () => { retries++; return ticket; }) as any;
    prisma.staff_work_tickets.create = (async () => {
      throw Object.assign(new Error('Unique constraint failed on the fields: (`unit_code`,`ma_cong_viec`)'), {
        code: 'P2002', meta: { target: ['unit_code', 'ma_cong_viec'] }
      });
    }) as any;
    process.env.VTVL_ISOLATED_LOCAL_STORE = 'false';
    await assert.rejects(tickets.persistTicketToSupabase(ticket, true), (e: any) =>
      e.code === 'DUPLICATE_BUSINESS_CODE' && e.status === 409);
    assert.equal(retries, 0);
    prisma.staff_work_tickets.create = (async () => {
      throw Object.assign(new Error('Unique constraint failed on id'), { code: 'P2002', meta: { target: ['id'] } });
    }) as any;
    await tickets.persistTicketToSupabase(ticket, true);
    assert.equal(retries, 1);
    console.log('PASS: business-code collisions return 409 without retry; ID collisions retain the retry');

    // A partially populated local history must not reuse an existing DB version.
    versions.commitAllSurveyVersionsSnapshot({ 'incident-ticket': [{ versionNo: 1 } as any] });
    prisma.work_survey_versions.aggregate = (async () => ({ _max: { version_no: 7 } })) as any;
    let allocated = 0;
    prisma.work_survey_versions.create = (async ({ data }: any) => { allocated = data.version_no; return data; }) as any;
    const next = await versions.createImmutableSurveyVersion({
      surveyId: 'incident-ticket', ticket: { ...ticket, currentVersionNo: 2 },
      submittedBy: ticket.ownerEmail, submittedAt: ticket.createdAt
    });
    assert.equal(next.versionNo, 8);
    assert.equal(allocated, 8);
    console.log('PASS: version allocation consults persisted maximum when ticket and history caches lag');
  } finally {
    process.env.VTVL_ISOLATED_LOCAL_STORE = 'true';
    prisma.staff_work_tickets.create = create;
    prisma.staff_work_tickets.upsert = upsert;
    prisma.work_survey_versions.aggregate = aggregate;
    prisma.work_survey_versions.create = createVersion;
    await prisma.$disconnect();
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
