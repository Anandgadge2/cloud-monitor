import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getWebhookSecret,
  isSandboxGatewayEnabled,
  signWebhookPayload,
  verifyWebhookSignature,
} from '../src/routes/payments';
import { enrolment } from '../src/lib/auth';
import { changePasswordSchema, safeDocUrlSchema } from '../src/lib/validations';
import { escapeCsvCell, toSafeCsv } from '../src/lib/csv';

test('webhook secret fails closed in production when missing or weak', () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET;
  const prevSandbox = process.env.ENABLE_SANDBOX_GATEWAY;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET;
    assert.equal(getWebhookSecret(), null);
    assert.equal(isSandboxGatewayEnabled(), false);

    process.env.ENABLE_SANDBOX_GATEWAY = 'true';
    assert.equal(isSandboxGatewayEnabled(), false);

    process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET = 'short';
    assert.equal(getWebhookSecret(), null);

    process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET =
      'dev-mahait-sandbox-secret-padding-1234567890';
    assert.equal(getWebhookSecret(), null);

    process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET =
      'replace-with-a-real-secret-value-1234567890';
    assert.equal(getWebhookSecret(), null);

    process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET =
      '9f8e7d6c5b4a3210fedcba9876543210abcdef1234567890';
    assert.equal(
      getWebhookSecret(),
      '9f8e7d6c5b4a3210fedcba9876543210abcdef1234567890'
    );
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevSecret === undefined) delete process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET;
    else process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET = prevSecret;
    if (prevSandbox === undefined) delete process.env.ENABLE_SANDBOX_GATEWAY;
    else process.env.ENABLE_SANDBOX_GATEWAY = prevSandbox;
  }
});

test('raw-body HMAC webhook signature verification rejects tampering and formatting drift', () => {
  const secret = 'test-webhook-secret-with-plenty-of-entropy-12345';
  const raw = Buffer.from('{ "amount" : "100.00", "invoiceId": "inv-1" }');
  const sig = signWebhookPayload(raw, secret);

  assert.equal(verifyWebhookSignature(raw, sig, secret), true);
  assert.equal(
    verifyWebhookSignature(
      Buffer.from('{"amount":"100.00","invoiceId":"inv-1"}'),
      sig,
      secret
    ),
    false
  );
  assert.equal(verifyWebhookSignature(raw, 'bad-sig', secret), false);
  assert.equal(verifyWebhookSignature(undefined, sig, secret), false);
  assert.equal(verifyWebhookSignature(raw, undefined, secret), false);
});

test('PORTAL_TOTP_KEYS cache updates cleanly when env changes and rejects malformed JSON', () => {
  const prevKeys = process.env.PORTAL_TOTP_KEYS;
  const prevJwt = process.env.JWT_SECRET;
  try {
    process.env.JWT_SECRET = 'unit-test-jwt-secret-1234567890abcdef';
    process.env.PORTAL_TOTP_KEYS = JSON.stringify({
      userA: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',
    });
    const first = enrolment('userA');
    assert.equal(first.secret, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567');
    assert.ok(first.factor);
    assert.equal(enrolment('__proto__').secret, undefined);

    process.env.PORTAL_TOTP_KEYS = JSON.stringify({
      userA: '234567ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    });
    const second = enrolment('userA');
    assert.equal(second.secret, '234567ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    assert.notEqual(second.factor, first.factor);

    process.env.PORTAL_TOTP_KEYS = '{not-json';
    assert.throws(() => enrolment('userA'));
  } finally {
    if (prevKeys === undefined) delete process.env.PORTAL_TOTP_KEYS;
    else process.env.PORTAL_TOTP_KEYS = prevKeys;
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});

test('safeDocUrlSchema accepts internal upload UUIDs and HTTPS only', () => {
  assert.equal(
    safeDocUrlSchema.safeParse('/api/upload/123e4567-e89b-12d3-a456-426614174000')
      .success,
    true
  );
  assert.equal(
    safeDocUrlSchema.safeParse('https://res.cloudinary.com/demo/doc.pdf').success,
    true
  );
  assert.equal(
    safeDocUrlSchema.safeParse('http://example.com/doc.pdf').success,
    false
  );
  assert.equal(safeDocUrlSchema.safeParse('javascript:alert(1)').success, false);
  assert.equal(
    safeDocUrlSchema.safeParse('/api/upload/not-a-uuid').success,
    false
  );
});

test('changePasswordSchema enforces 14+ chars and rejects unchanged password', () => {
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'old-password-1234',
      newPassword: 'short',
    }).success,
    false
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'same-long-password-123',
      newPassword: 'same-long-password-123',
    }).success,
    false
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'old-password-1234',
      newPassword: 'new-strong-passphrase-5678',
    }).success,
    true
  );
});

test('CSV export neutralizes spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+1+1'), `"'+1+1"`);
  assert.equal(escapeCsvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(escapeCsvCell('normal text'), '"normal text"');
  const csv = toSafeCsv(['Col'], [['=1+1']]);
  assert.ok(csv.startsWith('\uFEFF"Col"\r\n"\'=1+1"'));
});
