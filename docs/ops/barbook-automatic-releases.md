# Enable routine Barbook releases

Automatic deployment waits for the Integration workflow on a push to main
and checks CI, Integration and Dependency Security for the same commit.
It ignores PR runs and skips outdated revisions. A manual run on main is
also available to verify setup or retry after a transient failure.

The auto SSH key has its own forced command. It accepts a revision only
and sends `false` as the migration flag on the VPS. The release script
stops before changing production if Prisma reports a schema mismatch.
Keep the existing `production` environment and key for the manual
**Deploy Barbook** workflow, including reviewed migrations.

## One-time setup

1. On your computer, generate a fresh Ed25519 key for automatic deployment.
   Keep the private key local until saving it to GitHub. Do not copy the
   manual release key into the new environment.
2. On the VPS as `alex`, install the reviewed
   `scripts/linux/barbook-release-auto-ssh` as
   `/usr/local/sbin/barbook-release-auto-ssh`, owned by root, mode 0755.
   In the existing root-owned
   `/var/lib/barbook-deploy/.ssh/authorized_keys`, keep the manual key.
   Add a separate line with the new public key, prefixed with
   `restrict,command="/usr/local/sbin/barbook-release-auto-ssh"`.
   Keep the existing sudoers rule and ownership. An SSH test that sends
   `true` using the new key should return `barbook-auto-deploy-ready`.
3. Under Settings → Environments, create `production-auto`. Restrict
   deployment to the selected branch `main` only. Leave required reviewers
   unset for this environment. Add the new private key as environment
   secret `BARBOOK_AUTO_DEPLOY_SSH_KEY`, and the same pinned VPS host key
   as environment variable `BARBOOK_VPS_KNOWN_HOSTS`.
4. Only after the above is ready, create the **repository** Actions
   variable `BARBOOK_AUTO_DEPLOY_ENABLED` with value `true`. With it
   absent or set to any other value, the automatic workflow skips release.
5. On GitHub, run **Deploy Barbook automatically** once from `main`
   after its required checks succeed. It deploys the current main revision
   without migrations. Expect a `barbook-deployed` line and confirm
   the public site responds. Subsequent qualifying pushes need no click.

To pause new automatic releases, set `BARBOOK_AUTO_DEPLOY_ENABLED` to
`false`. This does not cancel an in-progress release. The existing
manual workflow and the recovery instructions in
[the VPS runbook](barbook-vps-release.md) still apply.
