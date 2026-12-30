# Deploy Barbook on the OVH VPS

This workflow is independent of the existing SSH check. It is manual, runs
from `main`, and requires successful CI, integration and dependency audit
runs for the exact commit before requesting approval in `production`.
It reuses the SSH secret and pinned host key configured for the SSH check.
It does not enable recipe purge or modify Nginx, the backup timer or SSH daemon.

## Install on the VPS once, after review

Review both scripts at the approved commit before installing them. Use the
existing administrator account `alex`, not the deploy key, for these steps.
Do not start if there is another deployment in progress.

1. Check that the existing systemd unit is active, uses user `barbook`,
   runs Node from `/opt/barbook/node`, and serves the built frontend from
   `/opt/barbook/frontend` on port 3000. Inspect the unit and its drop-ins
   locally. Keep any unrelated overrides. Check that the Prisma database
   is `barbook` on loopback port 5432, and its password comes from
   `/etc/barbook/barbook.env`. Do not copy the password into the repo.
2. Check that `/opt/barbook-releases`, `/opt/barbook-deploy-tools`,
   `/var/backups/barbook-deploy` and the files below do not already exist.
   Install the reviewed files as follows, from a checkout at the approved
   commit (the build account must not already exist):

   ```sh
   sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin barbook-build
   sudo install -d -o root -g root -m 0755 /opt/barbook-releases /opt/barbook-releases/releases
   sudo install -d -o root -g root -m 0700 /var/backups/barbook-deploy
   sudo ln -s /opt/barbook /opt/barbook-releases/current
   sudo install -o root -g root -m 0755 scripts/linux/barbook-release /usr/local/sbin/barbook-release
   sudo install -o root -g root -m 0755 scripts/linux/barbook-release-ssh /usr/local/sbin/barbook-release-ssh
   ```

3. Install a root-owned copy of the trusted Node distribution including npm
   at `/opt/barbook-deploy-tools`. Its `bin/node` must match the version
   of `/opt/barbook/node`, and its `bin/npm` must be runnable by
   `barbook-build`. Keep this directory read-only to both service accounts.
4. Add a dedicated systemd drop-in for `barbook.service`:

   ```ini
   [Unit]
   ConditionPathExists=!/opt/barbook-releases/migration-recovery-required

   [Service]
   WorkingDirectory=/opt/barbook-releases/current/backend
   ExecStart=
   ExecStart=/opt/barbook/node /opt/barbook-releases/current/backend/dist/main.js
   EnvironmentFile=/etc/barbook/release.env
   ```

   The root-owned `/etc/barbook/release.env` contains only
   `FRONTEND_DIST_DIR=/opt/barbook-releases/current/frontend`. Apply
   `systemctl daemon-reload` and check that all original environment files
   are still listed. The initial symlink resolves to the existing release,
   so this step does not require restarting Barbook. If an existing unit
   has extra arguments or overrides, reconcile them before enabling deployment.
5. Use `sudo visudo -f /etc/sudoers.d/barbook-release` to allow exactly this
   invocation (the final empty quoted argument means “no arguments”):

   ```sudoers
   barbook-deploy ALL=(root) NOPASSWD: /usr/local/sbin/barbook-release ""
   ```

6. Keep the existing deploy public key and its `restrict` option in
   `/var/lib/barbook-deploy/.ssh/authorized_keys`. After backing up the
   file, replace only its forced command with
   `command="/usr/local/sbin/barbook-release-ssh"`. The file and its
   parent directories must remain root-owned and non-writable by
   `barbook-deploy`. Rerun the existing **Barbook VPS SSH check** before
   attempting a release. This still sends `true` and must receive
   `barbook-deploy-ready`.

## Run a release

Use **Actions → Deploy Barbook → Run workflow → main**. Leave the migration
option off unless the approved release includes pending schema migrations.
Check the revision and the value of the migration option, then approve
`production`. If main has advanced before the VPS fetches it, run the
workflow for the new revision once its checks pass.

The build runs as `barbook-build` while the old application is running.
The release files are made root-owned before publication. The deploy key
can only run the test or submit a release request; it cannot send files or
open a shell. Prisma runs in a separate transient service with its own
systemd-managed user (`barbook-migrate`), so it can run while the app is
stopped. The host checks Prisma status before stopping the app, creates a separate private PostgreSQL backup after stopping it, and
verifies the archive can be listed before applying migrations. Then it
switches the `current` symlink and checks the local API and frontend.
The success line includes the revision; the existing backup timer stays on.

## If a release fails

- Check `sudo journalctl -u barbook-release.service -n 100 --no-pager`
  and `sudo journalctl -u barbook.service -n 100 --no-pager` on the VPS.
- Before a migration is attempted, a failed cutover returns to the previous
  release and checks that it starts. A failed build never stops the app.
- If a migration was attempted and an error occurred, the old release path
  is restored and the service is kept stopped. The recovery marker also
  prevents an automatic start after reboot. Inspect the Prisma migration
  state, select a release compatible with the database, and verify any
  restoration in a separate database before changing production. Remove
  the recovery marker only after choosing the recovery path.
- The script does not automatically restore data. Keep the previous
  release and the pre-deploy dump at least until the new release is
  verified. Release directories and pre-deploy dumps have no automatic
  expiration yet; check disk space and prune confirmed unused copies
  manually.
