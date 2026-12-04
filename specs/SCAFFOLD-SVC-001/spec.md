# Feature Specification: SCAFFOLD-SVC-001

## User Scenarios & Testing

_No additional user scenarios or detailed test cases were provided beyond AC-1 in the source artifacts. This section intentionally reflects that gap without inventing new content._

## Functional Requirements

- **AC-1**: Scaffold the Account Management Service (business) per its approved architecture. Technology stack: Node.js, OAuth 2.0, JWT, PostgreSQL, Express.js. Responsibilities: User authentication and authorization; Account registration and management; OAuth 2.0 flow management; Token generation and validation. Ground the generated spec in this service's own C3/C4 diagrams and API spec already on file in Architecture, not just this summary.

## Success Criteria
- **AC-1**: Scaffold the Account Management Service (business) per its approved architecture. Technology stack: Node.js, OAuth 2.0, JWT, PostgreSQL, Express.js. Responsibilities: User authentication and authorization; Account registration and management; OAuth 2.0 flow management; Token generation and validation. Ground the generated spec in this service's own C3/C4 diagrams and API spec already on file in Architecture, not just this summary.

## Traceability

- Clause traceability:
  - AC-1 → criterion_id `AC-1` (from implementation_specification.clause_traceability).
- Test plan obligations:
  - AC-1 → "Scaffold the Account Management Service (business) per its approved architecture. Technology stack: Node.js, OAuth 2.0, JWT, PostgreSQL, Express.js. Responsibilities: User authentication and authorization; Account registration and management; OAuth 2.0 flow management; Token generation and validation. Ground the generated spec in this service's own C3/C4 diagrams and API spec already on file in Architecture, not just this summary."
- Traceability matrix:
  - criterion_id `AC-1` → functional_spec_ref `spec_functional`, accepted_impact_hash `null`.

## Constraints & Obligations

### Implementation Constraints
- Technology stack: Node.js with NestJS or Express, or Java with Spring Boot, or .NET 8 with ASP.NET Core, RESTful HTTP APIs with JSON payloads, JWT or opaque session tokens with secure cookies, PostgreSQL or MySQL for user data and MFA configuration, Redis for MFA challenge storage with TTL, OpenTelemetry SDKs for tracing and metrics.
- Platform: backend.
- Set up the project skeleton for this stack: dependency manifest, entrypoint, and linting/formatting config.
- Add environment-based configuration loading (no hardcoded secrets or endpoints).
- Add a health-check endpoint so the service can be verified as running locally.
- Add a database connection helper for the stack's datastore, configured via environment variables.
- Existing class (C4): AuthController.
- Existing class (C4): AuthApplicationService.
- Existing class (C4): MfaChallengeOrchestrator.
- Existing class (C4): OtpVerificationService.
- Existing class (C4): AbuseSignalService.
- Existing class (C4): User.
- Existing class (C4): MfaSettings.
- Existing class (C4): EmailMfaOtp.
- Existing class (C4): LoginTransaction.
- Existing class (C4): OtpLifecyclePolicy.
- Existing API endpoint: GET /health -- Returns basic health status for the Auth & MFA Service.
- Existing API endpoint: POST /api/auth/login -- Authenticates user credentials. If MFA is disabled for the user, issues a session token. If email MFA is enabled, creates (or reuses) a temporary login transaction and OTP, sends or triggers sending of OTP email via internal components, and returns an intermediate login transaction reference instead of a session.
- Existing API endpoint: POST /api/auth/mfa/verify -- Verifies a one-time password (OTP) previously sent to the user’s email for a specific temporary login transaction. Enforces lifecycle rules (issued/valid, used, expired, invalidated), single-use, incorrect/invalidated classifications, and records verification attempts for abuse detection. On valid verification, marks OTP as used and issues a session token.
- Existing API endpoint: GET /api/users/me/mfa-settings -- Returns the authenticated user’s MFA configuration, including whether email-based MFA is enabled.
- Existing API endpoint: PUT /api/users/me/mfa-settings -- Enables or disables email-based MFA for the authenticated user. Changes are reflected on subsequent logins. Caller must already be authenticated; service may require recent authentication depending on policy (not modeled here).
- Existing API endpoint: POST /api/auth/refresh -- Issues a new access token using a valid refresh token. Does not re-trigger MFA. Included because the service is responsible for token/session issuance for all clients.
- Existing API endpoint: POST /api/auth/logout -- Invalidates the caller’s access token (and optionally its underlying session/refresh token).

### Quality Attribute Obligations
- The scaffolded service must start successfully and its health-check endpoint must respond, using only environment-based configuration.

### Security Obligations
- Validate credential and personal-data handling against the story's acceptance criteria.

### Migration Concerns
- No migration concerns were specified in the source implementation specification.

### Permitted Decision Space
- No explicit permitted decision space constraints were specified beyond the technology stack and implementation constraints above.

## Evidence and Gaps

- Expected evidence:
  - "test result for AC-1".
- No additional evidence artifacts were provided in the source implementation specification.
- Any further gaps or open issues must be captured in future revisions; this export does not invent them.

## Provenance
- **Policy version**: `ace-spec-format/v1`
- **Repository baseline commit**: `6c342dc4248be55aeaa6222f8360fba085e07577`
- **Requirement source**: `ace_context` (story `SCAFFOLD-SVC-001`).
