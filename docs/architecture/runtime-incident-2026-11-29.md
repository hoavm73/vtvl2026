# Runtime incident, 29 November 2026

Read-only diagnostics found the Node.js event loop saturated while PostgreSQL had no waiting locks or deadlocks. An eight-second CPU profile attributed about 68% of samples to repeated active-unit directory resolution in coordination relationship projections. Both health endpoints exceeded ten seconds. Google discovery and TLS worked from an independent process in the same container (under 300 ms), so provider credentials were not changed.

The active-unit directory now reuses a server-side snapshot for at most one second. Saving or resetting units invalidates it immediately; browser localStorage lookup behavior is unchanged. This bounds repeated normalization and circular server-module lookup overhead within coordination projections.

Repeated assignment lookups also forced a fresh download of every unit workbook, including large JSON snapshots, although most modes do not need workbook data. Assignment and account-list reads now skip workbook loading. Catalog and recipient-preview modes fetch only their requested units and reuse the existing short-lived workbook cache. This reduces repeated Prisma JSON processing without changing assignments or workbook contents.

Ticket creation retries a unique constraint error only when the conflict is on the primary ID. A conflict on the unit and work-code business key returns HTTP 409; it does not overwrite another ticket or change the uniqueness constraint.

Version allocation reads the persisted maximum version number before appending history. In production, 738 ticket rows had a current-version field behind persisted history; a partially populated history cache could therefore reuse an existing number. Existing history remains immutable. Database errors mentioning the table name are no longer automatically classified as missing-schema errors.

After event-loop recovery, intermittent OAuth connection errors remained. The container resolves Google to both IPv4 and IPv6, but an explicit IPv6 connection fails with ENETUNREACH while IPv4 discovery succeeds in about 250 ms. GoogleProvider now uses a reusable IPv4 HTTPS agent and a bounded ten-second HTTP timeout; TLS and OAuth state checks remain enabled. A missing-state-cookie callback was also observed. NEXTAUTH_URL is the primary domain while the alternate domain proxies the same app; fresh sign-in should begin on the primary domain. The affected browser callback has not been reproduced with a real Google account, and alternate-domain routing was not changed.

Deployment must replace only the application container, retain the previous image for rollback, and perform no migrations, schema edits, resets, or production test-data writes. Regression checks use mocked persistence or isolated local stores.
