# Implementation Plan: SCAFFOLD-SVC-001

## Technical Context
- Technology stack: Node.js with NestJS or Express, or Java with Spring Boot, or .NET 8 with ASP.NET Core, RESTful HTTP APIs with JSON payloads, JWT or opaque session tokens with secure cookies, PostgreSQL or MySQL for user data and MFA configuration, Redis for MFA challenge storage with TTL, OpenTelemetry SDKs for tracing and metrics.
- Platform: backend.
- Set up the project skeleton for this stack: dependency manifest, entrypoint, and linting/formatting config.
- Add environment-based configuration loading (no hardcoded secrets or endpoints).
- Add a health-check endpoint so the service can be verified as running locally.
- Add a database connection helper for the stack's datastore, configured via environment variables.
- Existing class (C4): AuthController (see [references/SVC-001.md](./references/SVC-001.md))
- Existing class (C4): AuthApplicationService (see [references/SVC-001.md](./references/SVC-001.md))
- Existing class (C4): MfaChallengeOrchestrator (see [references/SVC-001.md](./references/SVC-001.md))
- Existing class (C4): OtpVerificationService (see [references/SVC-001.md](./references/SVC-001.md))
- Existing class (C4): AbuseSignalService (see [references/SVC-001.md](./references/SVC-001.md))
- Existing class (C4): User (see [references/SVC-001.md](./references/SVC-001.md))
- Existing class (C4): MfaSettings (see [references/SVC-001.md](./references/SVC-001.md))
- Existing class (C4): EmailMfaOtp (see [references/SVC-001.md](./references/SVC-001.md))
- Existing class (C4): LoginTransaction (see [references/SVC-001.md](./references/SVC-001.md))
- Existing class (C4): OtpLifecyclePolicy (see [references/SVC-001.md](./references/SVC-001.md))
- Existing API endpoint: GET /health -- Returns basic health status for the Auth & MFA Service. (see [references/SVC-001.md](./references/SVC-001.md))
- Existing API endpoint: POST /api/auth/login -- Authenticates user credentials. If MFA is disabled for the user, issues a session token. If email MFA is enabled, creates (or reuses) a temporary login transaction and OTP, sends or triggers sending of OTP email via internal components, and returns an intermediate login transaction reference instead of a session. (see [references/SVC-001.md](./references/SVC-001.md))
- Existing API endpoint: POST /api/auth/mfa/verify -- Verifies a one-time password (OTP) previously sent to the user’s email for a specific temporary login transaction. Enforces lifecycle rules (issued/valid, used, expired, invalidated), single-use, incorrect/invalidated classifications, and records verification attempts for abuse detection. On valid verification, marks OTP as used and issues a session token. (see [references/SVC-001.md](./references/SVC-001.md))
- Existing API endpoint: GET /api/users/me/mfa-settings -- Returns the authenticated user’s MFA configuration, including whether email-based MFA is enabled. (see [references/SVC-001.md](./references/SVC-001.md))
- Existing API endpoint: PUT /api/users/me/mfa-settings -- Enables or disables email-based MFA for the authenticated user. Changes are reflected on subsequent logins. Caller must already be authenticated; service may require recent authentication depending on policy (not modeled here). (see [references/SVC-001.md](./references/SVC-001.md))
- Existing API endpoint: POST /api/auth/refresh -- Issues a new access token using a valid refresh token. Does not re-trigger MFA. Included because the service is responsible for token/session issuance for all clients. (see [references/SVC-001.md](./references/SVC-001.md))
- Existing API endpoint: POST /api/auth/logout -- Invalidates the caller’s access token (and optionally its underlying session/refresh token). (see [references/SVC-001.md](./references/SVC-001.md))

## Contract Changes
- No material API, event, or data contract change is evidenced.

## Security and Quality
- Validate credential and personal-data handling against the story's acceptance criteria
- The scaffolded service must start successfully and its health-check endpoint must respond, using only environment-based configuration.

## Verification Plan
- **AC-1**: Scaffold the Account Management Service (business) per its approved architecture. Technology stack: Node.js, OAuth 2.0, JWT, PostgreSQL, Express.js. Responsibilities: User authentication and authorization; Account registration and management; OAuth 2.0 flow management; Token generation and validation. Ground the generated spec in this service's own C3/C4 diagrams and API spec already on file in Architecture, not just this summary.

## Evidence and Gaps
- Expected evidence: test result for AC-1.
- No additional gaps or mitigation steps beyond those stated in the implementation specification are provided in source artifacts.
