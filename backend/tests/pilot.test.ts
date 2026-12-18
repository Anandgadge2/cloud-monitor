import { TOTP, Secret } from 'otpauth';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Role } from '@prisma/client';
test(
  'shared pilot: ordering, reconciliation, disputes, access and settlement',
  { skip: !process.env.PILOT_TEST_DATABASE },
  async (t) => {
    const db = new URL(process.env.PILOT_TEST_DATABASE!);
    assert.equal(db.hostname, '127.0.0.1');
    process.env.DATABASE_URL = db.href;
    process.env.VERCEL = '1';
    process.env.JWT_SECRET = randomUUID();
    const { default: app } = await import('../src/index');
    const { prisma } = await import('../src/lib/prisma');
    const { hashPassword } = await import('../src/lib/auth');
    const server = app.listen(0, '127.0.0.1');
    t.after(async () => {
      server.close();
      await prisma.$disconnect();
    });
    const uid = randomUUID().slice(0, 8),
      password = randomUUID(),
      passwordHash = await hashPassword(password);
    const dept = await prisma.department.create({
      data: {
        code: uid,
        name: 'Pilot',
        status: 'APPROVED',
        allocatedBudget: 100000,
      },
    });
    const project = await prisma.project.create({
      data: {
        code: uid,
        name: 'Pilot',
        departmentId: dept.id,
        sanctionedBudget: 50000,
        status: 'APPROVED',
      },
    });
    const csp = await prisma.cloudProvider.create({
      data: {
        code: uid,
        name: 'Cloud',
        meityEmpanelmentNo: uid,
        contactEmail: 'test@example.org',
        status: 'APPROVED',
      },
    });
    await prisma.rateCardItem.create({
      data: {
        cloudProviderId: csp.id,
        skuCode: 'VM',
        serviceName: 'Server',
        serviceCategory: 'Compute',
        unit: 'month',
        unitRate: 1000,
        isApproved: true,
      },
    });
    const cookies: Record<string, string> = {};
    const url =
      'http://127.0.0.1:' +
      (server.address() as { port: number }).port +
      '/api/';
    async function call(
      role: string,
      path: string,
      body?: object,
      method = body ? 'POST' : 'GET',
      fail = false
    ) {
      const id = path.match(/^invoices\/([^/]+)\//)?.[1];
      if (id && body) {
        const row = await prisma.invoice.findUniqueOrThrow({ where: { id } });
        body = { reviewedAt: row.updatedAt.toISOString(), ...body };
      }
      const response = await fetch(url + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          cookie: cookies[role] || '',
        },
        body: body && JSON.stringify(body),
      });
      const json = await response.json();
      assert(
        fail
          ? [400, 403, 409, 401, 404].includes(response.status)
          : response.ok,
        path + ' ' + role + ' ' + JSON.stringify(json).slice(0, 220)
      );
      if (path === 'auth/login' && response.ok)
        cookies[role] = response.headers.get('set-cookie')!.split(';')[0];
      return json.data;
    }
    const [n, a, c, r, f, m, viewer] = [
      'DEPT_NODAL_OFFICER',
      'DEPT_APPROVING_AUTH',
      'CSP_PROVIDER',
      'MAHAIT_REVIEWER',
      'MAHAIT_FINANCE',
      'MAHAIT_ADMIN',
      'AUDITOR',
    ];
    for (const role of Object.values(Role)) {
      const email = (role + uid + '@example.org').toLowerCase();
      await prisma.user.create({
        data: {
          name: role,
          email,
          role,
          passwordHash,
          departmentId: role.startsWith('DEPT') ? dept.id : null,
          cloudProviderId: role === c ? csp.id : null,
        },
      });
      await call(role, 'auth/login', { email, password });
    }
    const { termEnd } = await import('../src/lib/workflow');
    assert.equal(
      termEnd(new Date('2028-01-31'), 1).toISOString().slice(0, 10),
      '2028-02-29'
    );
    assert.equal(
      termEnd(new Date('2027-12-31'), 2).toISOString().slice(0, 10),
      '2028-02-29'
    );
    const blocked = await fetch(url + 'health', {
      headers: { origin: 'https://cloud-monitor-untrusted.vercel.app' },
    });
    assert.equal(blocked.status, 403);
    await call(
      n,
      'departments',
      { name: 'Unrelated', code: uid + 'x' },
      'POST',
      true
    );
    const pending = (
      await call(m, 'projects', {
        code: uid + 'p',
        name: 'New project',
        departmentId: dept.id,
        validUntil: '2099-12-31',
        budgetHead: 'Health',
        ddoCode: 'Pilot',
        sanctionedBudget: '1000',
      })
    ).project;
    assert.equal(pending.status, 'PENDING');
    const approve = { reviewedAt: pending.updatedAt, status: 'APPROVED' };
    await call(m, 'projects/' + pending.id + '/verify', approve, 'PATCH', true);
    await call(r, 'projects/' + pending.id + '/verify', approve, 'PATCH');
    const rates = 'providers/' + csp.id + '/rate-cards';
    const before = (await call(r, rates)).rateCards[0];
    const sku = {
      skuCode: 'VM',
      serviceName: 'Server',
      unitRate: '1000',
      unit: 'month',
      serviceCategory: 'Compute',
    };
    await call(c, rates, { items: [sku] });
    const verifyPrice = rates + '/' + before.id + '/verify';
    await call(
      r,
      verifyPrice,
      { isApproved: true, reviewedAt: before.updatedAt },
      'PATCH',
      true
    );
    const current = (await call(r, rates)).rateCards[0];
    assert.equal(current.isApproved, false);
    await call(
      r,
      verifyPrice,
      { isApproved: true, reviewedAt: current.updatedAt },
      'PATCH'
    );
    const req = {
      projectId: project.id,
      cloudProviderId: csp.id,
      title: 'Pilot VM',
      durationMonths: 3,
      submitImmediately: true,
      lineItems: [
        { skuCode: 'VM', serviceName: 'Server', unitRate: '1', quantity: 2 },
      ],
    };
    await call(n, 'requisitions', req, 'POST', true);
    req.lineItems[0].unitRate = '1000';
    const path =
      'requisitions/' + (await call(n, 'requisitions', req)).requisition.id;
    assert.equal(
      (await call(a, 'dashboard/summary')).requestCounts
        .SUBMITTED_TO_APPROVING_AUTH,
      1
    );
    const review = {
      decision: 'TECH_APPROVED',
      scrutinyRemarks: 'Checked rates',
    };
    await call(r, path + '/mahait-review', review, 'PATCH', true);
    await call(a, path, { action: 'DEPT_APPROVE' }, 'PATCH');
    await call(a, path + '/sanction', {}, 'PATCH', true);
    await call(r, path + '/mahait-review', review, 'PATCH');
    await call(f, path + '/sanction', {}, 'PATCH', true);
    await call(
      a,
      path + '/sanction',
      { validTo: '2099-01-01T00:00:00.000Z' },
      'PATCH',
      true
    );
    const wo = (await call(a, path + '/sanction', {}, 'PATCH')).workOrder;
    await call(a, path + '/sanction', {}, 'PATCH', true);
    const history = (await call(a, path)).auditLogs;
    assert.equal(history.length, 4);
    assert.equal(history[0].actorEmail, undefined);
    assert.deepEqual((await call(c, path)).auditLogs, []);
    const day = new Date().toISOString().slice(0, 10);
    const usage = {
      workOrderId: wo.id,
      start: day,
      end: day,
      items: [{ skuCode: 'VM', quantity: '3' }],
    };
    await call(c, 'usage', usage, 'POST', true);
    usage.items[0].quantity = '1';
    await call(c, 'usage', usage);
    async function upload() {
      const data = new FormData();
      data.append(
        'file',
        new Blob(['%PDF-1.7 sample'], { type: 'application/pdf' }),
        'invoice.pdf'
      );
      const r = await fetch(url + 'upload', {
        method: 'POST',
        headers: { cookie: cookies[c] },
        body: data,
      });
      assert.equal(r.status, 201);
      return (await r.json()).data.url;
    }
    for (const role of [c, n, a, viewer])
      assert((await call(role, 'dashboard/summary')).issuedWorkOrders >= 1);
    const other = await prisma.department.create({
      data: { name: 'Other', code: 'other' + uid },
    });
    const outsider = await call(m, 'users', {
      name: 'Other officer',
      role: n,
      email: 'other' + uid + '@example.org',
      password,
      isActive: true,
      departmentId: other.id,
      cloudProviderId: null,
    });
    await call('outsider', 'auth/login', {
      email: outsider.user.email,
      password,
    });
    const inv = {
      invoiceNo: uid,
      workOrderId: wo.id,
      billingPeriodStart: day,
      billingPeriodEnd: day,
      baseAmount: '1200',
      invoiceDocUrl: await upload(),
    };
    await call(c, 'invoices', inv, 'POST', true);
    inv.baseAmount = '1000';
    const invoice = 'invoices/' + (await call(c, 'invoices', inv)).invoice.id;
    await call(
      c,
      'invoices',
      { ...inv, invoiceNo: 'copy' + uid },
      'POST',
      true
    );
    const fileLink = url + inv.invoiceDocUrl.slice(5);
    for (const role of [r, n, c, 'outsider']) {
      const resp = await fetch(fileLink, {
        headers: { cookie: cookies[role] },
      });
      assert.equal(resp.status, role === 'outsider' ? 404 : 200);
    }
    assert.equal((await call('outsider', 'analytics')).rows.length, 0);
    assert.equal((await call('outsider', 'usage')).usage.length, 0);
    await call(
      n,
      invoice + '/verify',
      { action: 'CONFIRM_RECEIPT', reviewedAt: '2020-01-01T00:00:00.000Z' },
      'PATCH',
      true
    );
    const verify = invoice + '/verify';
    await call(
      a,
      invoice + '/leg1-remittance',
      { deptPaymentRef: 'test' },
      'PATCH',
      true
    );
    await call(r, verify, { action: 'MATCH_RATES' }, 'PATCH', true);
    await call(
      n,
      verify,
      { action: 'DISPUTE', disputeReason: 'Wrong attachment' },
      'PATCH'
    );
    await call(
      c,
      verify,
      { action: 'RESUBMIT', invoiceDocUrl: await upload() },
      'PATCH'
    );
    await call(n, verify, { action: 'CONFIRM_RECEIPT' }, 'PATCH');
    await call(r, verify, { action: 'MATCH_RATES' }, 'PATCH');
    assert(
      (await call(a, verify, { action: 'APPROVE_DELIVERY' }, 'PATCH')).invoice
        .adviceNo
    );
    const original = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.split('/')[1] },
    });
    const { id: originalId, ...copy } = original;
    await prisma.invoice.create({
      data: {
        ...copy,
        invoiceNo: 'fixture' + uid,
        usageId: null,
        adviceNo: 'fixture' + uid,
        status: 'DEPT_PAID_TO_MAHAIT',
        deptPaymentRef: 'prior' + uid,
        billingPeriodStart: new Date('2020-01-01'),
        billingPeriodEnd: new Date('2020-01-31'),
      },
    });
    await call(
      a,
      invoice + '/leg1-remittance',
      { deptPaymentRef: ('prior' + uid).toUpperCase() },
      'PATCH',
      true
    );
    assert.equal(
      (await prisma.invoice.findUniqueOrThrow({ where: { id: originalId } }))
        .status,
      'APPROVED_FOR_PAYMENT'
    );
    await call(
      a,
      invoice + '/leg1-remittance',
      { deptPaymentRef: 'dept' + uid },
      'PATCH'
    );
    await call(
      f,
      invoice + '/leg2-disbursement',
      { mahaitDisbursementRef: uid },
      'PATCH'
    );
    await call(
      f,
      invoice + '/leg2-disbursement',
      { mahaitDisbursementRef: uid },
      'PATCH',
      true
    );
    assert(
      (await call(viewer, 'analytics')).rows.some(
        (x: { code: string; paid: string }) =>
          x.code === uid && Number(x.paid) === 1140
      )
    );
    const legacyDay = new Date(day);
    legacyDay.setUTCMonth(legacyDay.getUTCMonth() - 1, 1);
    const date = legacyDay.toISOString().slice(0, 10);
    const oldOrder = await prisma.workOrder.update({
      where: { id: wo.id },
      data: { validFrom: legacyDay },
    });
    const existing = await prisma.invoice.create({
      data: {
        ...inv,
        invoiceNo: 'legacy' + uid,
        cloudProviderId: csp.id,
        billingPeriodStart: legacyDay,
        billingPeriodEnd: legacyDay,
        status: 'DEPT_PAID_TO_MAHAIT',
        grossAmount: 1180,
        gstAmount: 180,
        itTdsAmount: 20,
        gstTdsAmount: 20,
        netPayableToCsp: 1140,
        deptPaymentRef: uid + 'prior',
        deptPaidAmount: 1180,
      },
    });
    await call(c, 'usage', {
      ...usage,
      start: date,
      end: date,
      workOrderId: oldOrder.id,
    });
    const legacyPath = 'invoices/' + existing.id + '/verify';
    await call(
      c,
      legacyPath,
      { action: 'RESUBMIT', invoiceDocUrl: await upload() },
      'PATCH'
    );
    await call(n, legacyPath, { action: 'CONFIRM_RECEIPT' }, 'PATCH');
    await call(r, legacyPath, { action: 'MATCH_RATES' }, 'PATCH');
    const restored = await call(
      a,
      legacyPath,
      { action: 'APPROVE_DELIVERY' },
      'PATCH'
    );
    assert.equal(restored.invoice.status, 'DEPT_PAID_TO_MAHAIT');
    assert.equal(restored.invoice.deptPaymentRef, uid + 'prior');
    const ticket = (
      await call(n, 'tickets', {
        workOrderId: wo.id,
        subject: 'Service',
        description: 'Check uptime',
      })
    ).ticket;
    await call(
      r,
      'tickets/' + ticket.id,
      { resolution: 'Restored service' },
      'PATCH'
    );
    const user = (
      await call(m, 'users', {
        name: 'Pilot auditor',
        email: uid + '@example.org',
        role: viewer,
        departmentId: null,
        cloudProviderId: null,
        isActive: true,
        password,
      })
    ).user;
    await call('preEnrolment', 'auth/login', { email: user.email, password });
    const otp = new TOTP({ secret: new Secret() });
    process.env.PORTAL_TOTP_KEYS = JSON.stringify({
      [user.id]: otp.secret.base32,
    });
    await call('preEnrolment', 'auth/me', undefined, 'GET', true);
    const challenge = await fetch(url + 'auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password }),
    });
    assert.equal(challenge.status, 401);
    assert.equal(challenge.headers.get('set-cookie'), null);
    assert.equal((await challenge.json()).details.code, 'MFA_REQUIRED');
    const creds = { email: user.email, password, otp: otp.generate() };
    await call('guest', 'auth/login', creds);
    await call('guest', 'auth/login', creds, 'POST', true);
    await call(m, 'users/' + user.id, { ...user, isActive: false }, 'PATCH');
    await call('outsider', 'users', undefined, 'GET', true);
    await call('guest', 'auth/me', undefined, 'GET', true);
    const otherVendor = await prisma.cloudProvider.create({
      data: {
        code: 'other' + uid,
        name: 'Second provider',
        meityEmpanelmentNo: 'other' + uid,
        contactEmail: 'sample@example.org',
      },
    });
    const account = await prisma.user.findUniqueOrThrow({
      where: { email: (c + uid + '@example.org').toLowerCase() },
    });
    await call(
      m,
      'users/' + account.id,
      {
        email: account.email,
        name: account.name,
        role: c,
        cloudProviderId: otherVendor.id,
        departmentId: null,
        isActive: true,
      },
      'PATCH'
    );
    await call(c, 'auth/login', { email: account.email, password });
    assert.equal(
      (await fetch(fileLink, { headers: { cookie: cookies[c] } })).status,
      404
    );
    const { ownsFiles } = await import('../src/lib/workflow');
    assert.equal(
      await ownsFiles(
        {
          sub: account.id,
          name: account.name,
          email: account.email,
          role: Role.CSP_PROVIDER,
          cloudProviderId: otherVendor.id,
          departmentId: null,
        },
        [inv.invoiceDocUrl]
      ),
      false
    );
    await call(viewer, 'auth/logout', {}, 'POST');
    await call(viewer, 'auth/me', undefined, 'GET', true);
  }
);
