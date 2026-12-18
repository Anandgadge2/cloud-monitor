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
    const review = {
      decision: 'TECH_APPROVED',
      scrutinyRemarks: 'Checked rates',
    };
    await call(r, path + '/mahait-review', review, 'PATCH', true);
    await call(a, path, { action: 'DEPT_APPROVE' }, 'PATCH');
    await call(a, path + '/sanction', {}, 'PATCH', true);
    await call(r, path + '/mahait-review', review, 'PATCH');
    await call(f, path + '/sanction', {}, 'PATCH', true);
    const wo = (await call(a, path + '/sanction', {}, 'PATCH')).workOrder;
    await call(a, path + '/sanction', {}, 'PATCH', true);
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
    const otp = new TOTP({ secret: new Secret() });
    process.env.PORTAL_TOTP_KEYS = JSON.stringify({
      [user.id]: otp.secret.base32,
    });
    const creds = { email: user.email, password, otp: otp.generate() };
    await call('guest', 'auth/login', creds);
    await call('guest', 'auth/login', creds, 'POST', true);
    await call(m, 'users/' + user.id, { ...user, isActive: false }, 'PATCH');
    await call('outsider', 'users', undefined, 'GET', true);
    await call('guest', 'auth/me', undefined, 'GET', true);
  }
);
