// Quickstart commands shared by the home page and the getting started guide.
// The download follows latest-version.json, so it always matches the published release.
import latest from '@site/latest-version.json';

export const version = latest.version;

export const downloadCommand = `curl -sL https://github.com/croessner/nauthilus/archive/refs/tags/v${version}.tar.gz \\
  | tar xz --strip-components=2 nauthilus-${version}/contrib/quickstart && cd quickstart`;

export const startCommand = 'docker compose up -d --wait';

export const loginCommand = `curl -i -u quickstart:quickstart-secret http://127.0.0.1:9080/api/v1/auth/json \\
  -H 'Content-Type: application/json' \\
  -d '{"username":"alice","password":"alice-secret","client_ip":"192.0.2.10","protocol":"imap"}'`;
