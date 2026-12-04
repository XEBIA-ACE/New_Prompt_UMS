# Tasks: SCAFFOLD-SVC-001

The following tasks express implementation work as ordered, independently reviewable items derived from the approved implementation specification. They preserve all acceptance criteria and evidence references.

- [ ] T001 Set up the project skeleton for this stack: dependency manifest, entrypoint, and linting/formatting config.
- [ ] T002 Add environment-based configuration loading (no hardcoded secrets or endpoints).
- [ ] T003 Add a health-check endpoint so the service can be verified as running locally.
- [ ] T004 Add a database connection helper for the stack's datastore, configured via environment variables.
- [ ] T005 Align scaffolded components and endpoints with existing C3/C4 architecture elements (AuthController, AuthApplicationService, MfaChallengeOrchestrator, OtpVerificationService, AbuseSignalService, User, MfaSettings, EmailMfaOtp, LoginTransaction, OtpLifecyclePolicy) and the documented API endpoints (GET /health, POST /api/auth/login, POST /api/auth/mfa/verify, GET /api/users/me/mfa-settings, PUT /api/users/me/mfa-settings, POST /api/auth/refresh, POST /api/auth/logout) as captured in `references/SVC-001.md`.
- [ ] T006 Verify AC-1 end-to-end: "Scaffold the Account Management Service (business) per its approved architecture. Technology stack: Node.js, OAuth 2.0, JWT, PostgreSQL, Express.js. Responsibilities: User authentication and authorization; Account registration and management; OAuth 2.0 flow management; Token generation and validation. Ground the generated spec in this service's own C3/C4 diagrams and API spec already on file in Architecture, not just this summary." Capture and store the **test result for AC-1** as immutable evidence.
