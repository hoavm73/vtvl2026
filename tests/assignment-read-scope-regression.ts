import assert from 'node:assert/strict';

async function main() {
  process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:1/incident_test';
  process.env.VTVL_ISOLATED_LOCAL_STORE = 'true';
  const { NextRequest } = await import('next/server');
  const { prisma } = await import('../src/services/storage/prisma');
  const { generateUserSessionToken } = await import('../src/services/storage/server-auth-guard');
  const { resetWorkbookMemoryStore } = await import('../src/services/storage/server-workbook-store');
  const { GET } = await import('../src/app/api/vtvl-assignments/route');
  const originals = {
    accounts: prisma.user_accounts.findMany,
    assignments: prisma.user_vtvl_assignments.findMany,
    workbooks: prisma.t_tien_do.findMany,
    unit: prisma.t_tien_do.findUnique
  };
  const now = new Date().toISOString();
  let globalLoads = 0;
  const scopedLoads: string[] = [];
  try {
    prisma.user_accounts.findMany = (async () => [{
      email: 'tcns@hcmute.edu.vn', unit_code: 'TCNS', display_name: 'QA', role: 'admin',
      title: 'QA', auth_provider: 'email', status: 'active', created_at: new Date()
    }]) as any;
    prisma.user_vtvl_assignments.findMany = (async () => []) as any;
    prisma.t_tien_do.findMany = (async () => { globalLoads++; return []; }) as any;
    prisma.t_tien_do.findUnique = (async ({ where }: any) => {
      scopedLoads.push(where.ma_don_vi);
      return { ma_don_vi: 'CNTT', du_lieu_ho_so_json: { serverWorkbook: {
        id: 'wb_CNTT_2026', unitId: 'CNTT', status: 'draft', currentRevision: 99999,
        data: { C1: [{ maVtvl: 'QA-V', tenVtvl: 'QA catalog name' }] },
        participants: [], revisions: [], touchedCells: [], createdAt: now, updatedAt: now
      } } };
    }) as any;
    resetWorkbookMemoryStore();
    process.env.VTVL_ISOLATED_LOCAL_STORE = 'false';
    const token = generateUserSessionToken({ email: 'tcns@hcmute.edu.vn', role: 'admin', unitCode: 'TCNS' });
    const req = (query: string) => new NextRequest('http://localhost/api/vtvl-assignments' + query, {
      headers: { Authorization: 'Bearer ' + token }
    });
    assert.equal((await GET(req(''))).status, 200);
    assert.equal((await GET(req('?mode=accounts'))).status, 200);
    assert.equal(globalLoads, 0);
    assert.deepEqual(scopedLoads, []);
    const catalog = await GET(req('?mode=unit-catalog&unitCode=CNTT'));
    assert.equal(catalog.status, 200);
    assert.deepEqual((await catalog.json()).options, [{ maVtvl: 'QA-V', tenVtvl: 'QA catalog name' }]);
    const preview = await GET(req('?mode=preview&targets=CNTT::QA-V'));
    assert.equal(preview.status, 200);
    assert.equal((await preview.json()).previews[0].tenVtvl, 'QA catalog name');
    assert.deepEqual(scopedLoads, ['CNTT']);
    assert.equal(globalLoads, 0);
    console.log('PASS: assignment reads skip global workbooks; catalog/preview share only the requested unit');
  } finally {
    process.env.VTVL_ISOLATED_LOCAL_STORE = 'true';
    prisma.user_accounts.findMany = originals.accounts;
    prisma.user_vtvl_assignments.findMany = originals.assignments;
    prisma.t_tien_do.findMany = originals.workbooks;
    prisma.t_tien_do.findUnique = originals.unit;
    await prisma.$disconnect();
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
