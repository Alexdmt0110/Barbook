# December VPS release dependency refresh

The December 20 audit of the qualified commit ce39be73 failed on both lockfiles. The VPS has staged sources and Node only; publication stays closed while the original audit commands fail.

Prefer compatible same-major updates and exact, scoped overrides where transitive manifests pin a vulnerable version. Preserve Angular, NestJS and Prisma versions and the audit threshold. The backend build and migration tooling run on the release host, so distinguish production and development dependency paths without excluding either from qualification.

Frontend critical CSS and archive tooling require separate compatibility checks: the fixed css-select and tar lines cross major versions. Test the actual Angular production build and the archive consumers; a zero-count audit alone is insufficient. Verify the existing glob/minimatch integration behavior as well as the new versions. Reject the patch if build, dependency compatibility, integration or either audit fails.

Release after the refreshed commit passes full CI (including PostgreSQL, Chromium and Windows delivery). Re-run the same audits on the actual VPS before opening Barbook.

Local evidence: clean npm ci on both applications, both complete audit:security commands report zero, Linux lint/build/unit and dependency compatibility pass. Chromium, PostgreSQL integration and Windows delivery are checked by the pull request gates. No changes were made to the VPS during this refresh.
