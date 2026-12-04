import request from 'supertest';
import { createApp, AppContainer } from '../app';
import { loadEnvConfig } from '../config/env';
import { MfaSettings, User } from '../domain/entities/user';
import { EmailMfaOtp, OtpState } from '../domain/entities/email-mfa-otp';
import { CryptoRandomProvider } from '../infrastructure/crypto-random.provider';

describe('SVC-001 Auth & MFA HTTP API surface', () => {
  let container: AppContainer;

  beforeEach(() => {
    container = createApp(
      loadEnvConfig({
        SERVICE_NAME: 'SVC-001',
        OTP_LENGTH: '6',
        OTP_VALIDITY_SECONDS: '300',
        OTP_CLOCK_SKEW_SECONDS: '30',
        ABUSE_MAX_FAILED_ATTEMPTS_WINDOW: '3',
      }),
    );
  });

  afterEach(async () => {
    await container.close();
  });

  describe('POST /api/auth/login', () => {
    it('returns 400 validation_error on invalid payload', async () => {
      const res = await request(container.app)
        .post('/api/auth/login')
        .set('X-Correlation-Id', 'trace-login-400')
        .send({ username: '', password: 'short' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
      expect(res.body.traceId).toBe('trace-login-400');
      expect(res.body.details).toHaveProperty('username');
      expect(res.body.details).toHaveProperty('password');
    });

    it('returns 401 invalid_credentials without leaking user existence', async () => {
      const res = await request(container.app)
        .post('/api/auth/login')
        .send({ username: 'nonexistent@example.com', password: 'ValidPassword123!' });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('invalid_credentials');
    });

    it('returns 423 account_locked for locked accounts', async () => {
      const hash = await container.passwordHasher.hash('ValidPassword123!');
      await container.userRepository.save(
        new User('u-locked', 'lockeduser', hash, new MfaSettings(false), true, true),
      );

      const res = await request(container.app)
        .post('/api/auth/login')
        .send({ username: 'lockeduser', password: 'ValidPassword123!' });

      expect(res.status).toBe(423);
      expect(res.body.error).toBe('account_locked');
    });

    it('returns 200 LoginSuccessResponse when MFA is disabled', async () => {
      const hash = await container.passwordHasher.hash('ValidPassword123!');
      await container.userRepository.save(
        new User(
          'u-1',
          'alice',
          hash,
          new MfaSettings(false, 'alice@example.com', true),
          false,
          true,
        ),
      );

      const res = await request(container.app)
        .post('/api/auth/login')
        .send({ username: 'alice', password: 'ValidPassword123!' });

      expect(res.status).toBe(200);
      expect(res.body.result).toBe('success');
      expect(typeof res.body.accessToken).toBe('string');
      expect(res.body.tokenType).toBe('Bearer');
      expect(typeof res.body.expiresIn).toBe('number');
      expect(typeof res.body.refreshToken).toBe('string');
    });

    it('returns 202 LoginMfaRequiredResponse when email MFA is enabled and does not issue tokens', async () => {
      const hash = await container.passwordHasher.hash('ValidPassword123!');
      await container.userRepository.save(
        new User('u-2', 'bob', hash, new MfaSettings(true, 'bob@example.com', true), false, true),
      );

      const res = await request(container.app)
        .post('/api/auth/login')
        .send({ username: 'bob', password: 'ValidPassword123!' });

      expect(res.status).toBe(202);
      expect(res.body.result).toBe('mfa_required');
      expect(typeof res.body.loginTransactionId).toBe('string');
      expect(res.body.mfaChannel).toBe('email');
      expect(res.body.accessToken).toBeUndefined();
      expect(container.emailFacade.getSentMetadata().length).toBe(1);
    });
  });

  describe('POST /api/auth/mfa/verify', () => {
    it('returns 404 not_found when loginTransactionId does not exist', async () => {
      const res = await request(container.app)
        .post('/api/auth/mfa/verify')
        .send({ loginTransactionId: 'missing-tx', otpCode: '123456' });

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('not_found');
    });

    it('verifies OTP lifecycle, single-use semantics, abuse recording, and never logs raw OTP', async () => {
      const hash = await container.passwordHasher.hash('ValidPassword123!');
      await container.userRepository.save(
        new User(
          'u-3',
          'carol',
          hash,
          new MfaSettings(true, 'carol@example.com', true),
          false,
          true,
        ),
      );

      const loginRes = await request(container.app)
        .post('/api/auth/login')
        .send({ username: 'carol', password: 'ValidPassword123!' });
      expect(loginRes.status).toBe(202);
      const txId = loginRes.body.loginTransactionId as string;

      // Capture the generated OTP hash by replacing it with a known test OTP via repository
      const otps = await container.emailMfaOtpRepository.findAllByTransactionId(txId);
      expect(otps.length).toBe(1);

      // Wrong OTP -> 401 otp_incorrect, no internalResult exposed
      const wrongRes = await request(container.app)
        .post('/api/auth/mfa/verify')
        .send({ loginTransactionId: txId, otpCode: '000000' });
      expect(wrongRes.status).toBe(401);
      expect(wrongRes.body.error).toBe('otp_incorrect');
      expect(wrongRes.body.internalResult).toBeUndefined();
      expect(container.abuseEventPublisher.getPublishedAttempts().length).toBe(1);

      // Verify raw OTP is never present in audit logs or published attempt events
      const serializedAudit = JSON.stringify(container.auditLogger.getRecordedEntries());
      const serializedAttempts = JSON.stringify(
        container.abuseEventPublisher.getPublishedAttempts(),
      );
      expect(serializedAudit).not.toContain('000000');
      expect(serializedAttempts).not.toContain('000000');

      // Verify OTP record is issued
      const expiredTx = await container.loginTransactionRepository.findById(txId);
      expect(expiredTx).not.toBeNull();
      const otpRecord = otps[0];
      expect(otpRecord.state).toBe(OtpState.ISSUED);

      // Save a known OTP hash for the transaction and verify happy path (200 MfaVerifySuccessResponse)
      const cryptoProvider = new CryptoRandomProvider();
      const knownCode = '654321';
      await container.emailMfaOtpRepository.save(
        new EmailMfaOtp(
          'otp-known-1',
          txId,
          'u-3',
          cryptoProvider.hashSecret(knownCode),
          OtpState.ISSUED,
          new Date(),
          new Date(Date.now() + 300_000),
        ),
      );

      const validRes = await request(container.app)
        .post('/api/auth/mfa/verify')
        .send({ loginTransactionId: txId, otpCode: knownCode });
      expect(validRes.status).toBe(200);
      expect(validRes.body.result).toBe('success');
      expect(typeof validRes.body.accessToken).toBe('string');
      expect(validRes.body.tokenType).toBe('Bearer');

      // Reusing the completed login transaction returns 404 not_found
      const replayRes = await request(container.app)
        .post('/api/auth/mfa/verify')
        .send({ loginTransactionId: txId, otpCode: knownCode });
      expect(replayRes.status).toBe(404);
      expect(replayRes.body.error).toBe('not_found');
    });

    it('emits abuse signal after reaching failed attempt threshold without blocking locally', async () => {
      const hash = await container.passwordHasher.hash('ValidPassword123!');
      await container.userRepository.save(
        new User(
          'u-abuse',
          'eve',
          hash,
          new MfaSettings(true, 'eve@example.com', true),
          false,
          true,
        ),
      );

      const loginRes = await request(container.app)
        .post('/api/auth/login')
        .send({ username: 'eve', password: 'ValidPassword123!' });
      const txId = loginRes.body.loginTransactionId as string;

      for (let i = 0; i < 3; i += 1) {
        const res = await request(container.app)
          .post('/api/auth/mfa/verify')
          .send({ loginTransactionId: txId, otpCode: '999999' });
        expect(res.status).toBe(401);
        expect(res.body.error).toBe('otp_incorrect');
      }

      expect(container.abuseEventPublisher.getPublishedSignals().length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('GET/PUT /api/users/me/mfa-settings, POST /api/auth/refresh, POST /api/auth/logout', () => {
    it('returns 409 conflict when enabling email MFA without a verified email', async () => {
      const hash = await container.passwordHasher.hash('ValidPassword123!');
      await container.userRepository.save(
        new User(
          'u-unverified',
          'frank',
          hash,
          new MfaSettings(false, 'frank@example.com', false),
          false,
          true,
        ),
      );

      const loginRes = await request(container.app)
        .post('/api/auth/login')
        .send({ username: 'frank', password: 'ValidPassword123!' });
      const { accessToken } = loginRes.body as { accessToken: string };

      const putRes = await request(container.app)
        .put('/api/users/me/mfa-settings')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ emailMfaEnabled: true });

      expect(putRes.status).toBe(409);
      expect(putRes.body.error).toBe('conflict');
    });
    it('supports authenticated MFA settings read/update, token refresh, and logout', async () => {
      const hash = await container.passwordHasher.hash('ValidPassword123!');
      await container.userRepository.save(
        new User(
          'u-4',
          'dave',
          hash,
          new MfaSettings(false, 'dave@example.com', true),
          false,
          true,
        ),
      );

      // Unauthenticated GET -> 401
      const unauthRes = await request(container.app).get('/api/users/me/mfa-settings');
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.error).toBe('unauthorized');

      // Login
      const loginRes = await request(container.app)
        .post('/api/auth/login')
        .send({ username: 'dave', password: 'ValidPassword123!' });
      expect(loginRes.status).toBe(200);
      const { accessToken, refreshToken } = loginRes.body as {
        accessToken: string;
        refreshToken: string;
      };

      // GET /api/users/me/mfa-settings
      const getRes = await request(container.app)
        .get('/api/users/me/mfa-settings')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body).toEqual({
        emailMfaEnabled: false,
        email: 'dave@example.com',
        emailVerified: true,
      });

      // PUT /api/users/me/mfa-settings
      const putRes = await request(container.app)
        .put('/api/users/me/mfa-settings')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ emailMfaEnabled: true });
      expect(putRes.status).toBe(200);
      expect(putRes.body.emailMfaEnabled).toBe(true);

      // POST /api/auth/refresh
      const refreshRes = await request(container.app)
        .post('/api/auth/refresh')
        .send({ refreshToken });
      expect(refreshRes.status).toBe(200);
      expect(typeof refreshRes.body.accessToken).toBe('string');
      expect(refreshRes.body.tokenType).toBe('Bearer');

      // POST /api/auth/logout -> 204
      const logoutRes = await request(container.app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({});
      expect(logoutRes.status).toBe(204);

      // Revoked token rejected -> 401
      const afterLogoutRes = await request(container.app)
        .get('/api/users/me/mfa-settings')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(afterLogoutRes.status).toBe(401);
      expect(afterLogoutRes.body.error).toBe('unauthorized');
    });
  });
});
