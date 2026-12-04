import express, { Express, Request, Response } from 'express';
import { AbuseSignalService } from './application/abuse-signal.service';
import { AuthApplicationService } from './application/auth-application.service';
import { MfaChallengeOrchestrator } from './application/mfa-challenge.orchestrator';
import { OtpVerificationService } from './application/otp-verification.service';
import { UserMfaSettingsService } from './application/user-mfa-settings.service';
import { ConfigProvider } from './config/config-provider';
import { AppEnvConfig, loadEnvConfig } from './config/env';
import { createPostgresConnectionHelper, DatabaseConnectionHelper } from './db/postgres';
import { createRedisConnectionHelper, RedisConnectionHelper } from './db/redis';
import { MfaPolicyEngine } from './domain/services/mfa-policy.engine';
import { EmailMfaProviderStrategy } from './domain/services/mfa-provider.strategy';
import { OtpGenerator } from './domain/services/otp-generator';
import { OtpLifecycleService } from './domain/services/otp-lifecycle.service';
import { PasswordAuthenticationService } from './domain/services/password-auth.service';
import { SessionTokenIssuer } from './domain/services/session-token.issuer';
import { AbuseEventPublisher } from './infrastructure/abuse-event.publisher';
import { AuditLogger } from './infrastructure/audit-logger';
import { AuthorizationAccessControl } from './infrastructure/authorization.guard';
import { CryptoRandomProvider } from './infrastructure/crypto-random.provider';
import { EmailFacade } from './infrastructure/email.facade';
import { MfaEmailBuilder } from './infrastructure/mfa-email.builder';
import { LoggingObservabilityAdapter } from './infrastructure/observability.adapter';
import { PasswordHasher } from './infrastructure/password-hasher';
import { AuthController } from './presentation/auth.controller';
import { globalErrorHandler, sendError } from './presentation/error-handler';
import { createRoutes } from './presentation/routes';
import {
  EmailMfaOtpRepository,
  EmailMfaOtpRepositoryRedisImpl,
} from './repositories/email-mfa-otp.repository';
import {
  LoginTransactionRepository,
  LoginTransactionRepositoryRedisImpl,
} from './repositories/login-transaction.repository';
import { UserRepository, UserRepositoryJpaImpl } from './repositories/user.repository';

export interface AppContainer {
  app: Express;
  envConfig: AppEnvConfig;
  configProvider: ConfigProvider;
  dbHelper: DatabaseConnectionHelper;
  redisHelper: RedisConnectionHelper;
  userRepository: UserRepository;
  loginTransactionRepository: LoginTransactionRepository;
  emailMfaOtpRepository: EmailMfaOtpRepository;
  passwordHasher: PasswordHasher;
  sessionTokenIssuer: SessionTokenIssuer;
  auditLogger: AuditLogger;
  abuseEventPublisher: AbuseEventPublisher;
  emailFacade: EmailFacade;
  authController: AuthController;
  close(): Promise<void>;
}

export function createApp(envConfig: AppEnvConfig = loadEnvConfig()): AppContainer {
  const configProvider = new ConfigProvider(envConfig);
  const dbHelper = createPostgresConnectionHelper(envConfig.database);
  const redisHelper = createRedisConnectionHelper(envConfig.redis);

  const userRepository = new UserRepositoryJpaImpl(dbHelper);
  const loginTransactionRepository = new LoginTransactionRepositoryRedisImpl(redisHelper);
  const emailMfaOtpRepository = new EmailMfaOtpRepositoryRedisImpl(
    redisHelper,
    configProvider.getOtpConfig().clockSkewToleranceSeconds,
  );

  const cryptoRandomProvider = new CryptoRandomProvider();
  const passwordHasher = new PasswordHasher();
  const auditLogger = new AuditLogger();
  const abuseEventPublisher = new AbuseEventPublisher(envConfig.external.eventBusEndpoint);
  const mfaEmailBuilder = new MfaEmailBuilder();
  const emailFacade = new EmailFacade(configProvider.getEmailProviderConfig());
  const authzComponent = new AuthorizationAccessControl();
  const observabilityAdapter = new LoggingObservabilityAdapter(
    envConfig.external.otelExporterOtlpEndpoint,
  );

  const otpGenerator = new OtpGenerator(cryptoRandomProvider, configProvider);
  const otpLifecycleService = new OtpLifecycleService(emailMfaOtpRepository, configProvider);
  const abuseSignalService = new AbuseSignalService(
    abuseEventPublisher,
    auditLogger,
    configProvider,
  );
  const otpVerificationService = new OtpVerificationService(
    emailMfaOtpRepository,
    otpLifecycleService,
    cryptoRandomProvider,
    abuseSignalService,
    auditLogger,
    observabilityAdapter,
  );

  const emailMfaProviderStrategy = new EmailMfaProviderStrategy(
    otpGenerator,
    otpLifecycleService,
    emailMfaOtpRepository,
    mfaEmailBuilder,
    emailFacade,
    auditLogger,
    configProvider,
    otpVerificationService,
  );

  const mfaChallengeOrchestrator = new MfaChallengeOrchestrator(
    [emailMfaProviderStrategy],
    loginTransactionRepository,
    otpLifecycleService,
    auditLogger,
    abuseEventPublisher,
    observabilityAdapter,
  );

  const passwordAuthService = new PasswordAuthenticationService(userRepository, passwordHasher);
  const mfaPolicyEngine = new MfaPolicyEngine(userRepository, configProvider);
  const sessionTokenIssuer = new SessionTokenIssuer(envConfig.token);

  const authApplicationService = new AuthApplicationService(
    passwordAuthService,
    mfaPolicyEngine,
    mfaChallengeOrchestrator,
    otpVerificationService,
    sessionTokenIssuer,
    userRepository,
    loginTransactionRepository,
    configProvider,
    auditLogger,
    abuseEventPublisher,
    observabilityAdapter,
  );

  const userMfaSettingsService = new UserMfaSettingsService(
    userRepository,
    authzComponent,
    auditLogger,
  );

  const authController = new AuthController(
    authApplicationService,
    userMfaSettingsService,
    sessionTokenIssuer,
    dbHelper,
    redisHelper,
    envConfig,
  );

  const app = express();
  app.use(express.json());
  app.use(createRoutes(authController));

  app.use((req: Request, res: Response) => {
    const rawCorrelationId = req.header('X-Correlation-Id');
    const traceId =
      rawCorrelationId && rawCorrelationId.length <= 128 ? rawCorrelationId : undefined;
    sendError(res, 404, 'not_found', 'Resource not found.', { traceId });
  });

  app.use(globalErrorHandler);

  return {
    app,
    envConfig,
    configProvider,
    dbHelper,
    redisHelper,
    userRepository,
    loginTransactionRepository,
    emailMfaOtpRepository,
    passwordHasher,
    sessionTokenIssuer,
    auditLogger,
    abuseEventPublisher,
    emailFacade,
    authController,
    async close(): Promise<void> {
      await Promise.all([dbHelper.close(), redisHelper.close()]);
    },
  };
}
