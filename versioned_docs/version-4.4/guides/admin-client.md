---
title: Admin Client
description: Operate the protected Nauthilus REST API with the bundled Python client
keywords: [Administration, REST API, OIDC, Cache, Brute Force, Sessions, Tenants, WebAuthn, Managed Resources, Configuration]
sidebar_position: 30
---

# Admin Client

`contrib/client/nauthilus-admin.py` is a dependency-free Python 3 client for Nauthilus backchannel operations. It can
obtain an OIDC Client Credentials token, use a pre-issued Bearer token, or authenticate with configured backchannel
Basic credentials.

Run it from a Nauthilus source checkout:

```bash
python3 contrib/client/nauthilus-admin.py --help
```

The client supports token-cache inspection, OpenAPI download, cache flushes, brute-force administration, asynchronous
job polling, OIDC session administration, WebAuthn device administration, reputation administration, read-only
support history lookups, JSON authentication tests, and arbitrary management requests. On a multi-tenant server, the
cache flush, brute-force listing, OIDC session, and WebAuthn commands accept a [tenant](#tenants).

## Authentication Configuration

Settings can come from command-line flags, process environment variables, or an env-style file. Precedence is command
line, process environment, env file, then built-in default.

### OIDC Client Credentials

Create a confidential OIDC client with the `client_credentials` grant. Each route family asks only for its own scopes
(see [OIDC Bearer Access](../rest-api.md#oidc-bearer-access-for-apiv1)); grant only the scopes of the commands the
operator uses. `nauthilus:authenticate` is needed for `auth` tests and the OpenAPI download, `nauthilus:security_read`
for listings, and `nauthilus:security_write` for flushes and session deletion; the wider `nauthilus:security` and
`nauthilus:admin` include both security scopes. The [WebAuthn device](#webauthn-devices) commands need
`nauthilus:webauthn_read` to list and `nauthilus:webauthn_write` to delete; `nauthilus:admin` covers both.

Example `/etc/nauthilus/admin-client.env`:

```dotenv
NAUTHILUS_URL=https://nauthilus.example.com
NAUTHILUS_TOKEN_URL=https://nauthilus.example.com/oidc/token
NAUTHILUS_CLIENT_ID=operations-client
NAUTHILUS_CLIENT_SECRET_FILE=/etc/nauthilus/secrets/operations-client-secret
NAUTHILUS_CLIENT_AUTH_METHOD=basic
NAUTHILUS_SCOPES=nauthilus:authenticate nauthilus:admin nauthilus:security
```

Protect both files from other users:

```bash
chmod 0600 /etc/nauthilus/admin-client.env
chmod 0600 /etc/nauthilus/secrets/operations-client-secret
```

`NAUTHILUS_CLIENT_AUTH_METHOD` accepts `basic` and `post`. Do not add `openid` to the client-credentials scope list.
Without `NAUTHILUS_SCOPES`, the client requests `nauthilus:authenticate nauthilus:admin nauthilus:security`. The
[support history](#support-history) commands need `nauthilus:history_read` (and optionally
`nauthilus:history_detail`) in that list; administrative scopes do not grant history access.

Run a command with the file:

```bash
python3 contrib/client/nauthilus-admin.py \
  --env-file /etc/nauthilus/admin-client.env \
  openapi json
```

You can also set `NAUTHILUS_ENV_FILE` instead of repeating `--env-file`.

### Pre-issued Bearer Token

Use `--bearer-token-file` or `NAUTHILUS_BEARER_TOKEN_FILE` to read a token without placing it in the process arguments:

```dotenv
NAUTHILUS_URL=https://nauthilus.example.com
NAUTHILUS_BEARER_TOKEN_FILE=/run/secrets/nauthilus-admin-token
```

### Backchannel Basic Authentication

For deployments that use `auth.backchannel.basic_auth`, configure:

```dotenv
NAUTHILUS_URL=https://nauthilus.example.com
NAUTHILUS_BASIC_USER=operator
NAUTHILUS_BASIC_PASSWORD_FILE=/etc/nauthilus/secrets/admin-basic-password
```

The server decides what the user may do. The unrestricted credential (`auth.backchannel.basic_auth.username`) is an
administrative credential and is not restricted by scopes. A scoped credential (an entry of
`auth.backchannel.basic_auth.users`) holds exactly the scopes configured for it and is authorized like a Bearer token
with those scopes. Prefer a scoped credential or a least-privilege OIDC client where scope separation is required; see
[Backchannel Basic Credentials](../rest-api.md#backchannel-basic-credentials).

## TLS and Address Overrides

TLS certificate verification is enabled by default. `--insecure` or `NAUTHILUS_INSECURE=true` disables it and should be
limited to isolated development environments.

If the client must connect to an internal address while verifying the public certificate and preserving TLS SNI, use a
resolve override:

```dotenv
NAUTHILUS_RESOLVE=nauthilus.example.com:443:192.0.2.10
```

The format is `host:port:address`. Multiple CLI `--resolve` flags or comma-separated environment values are supported.
Repeated `--resolve` flags replace `NAUTHILUS_RESOLVE` instead of adding to it; without CLI overrides, the process
environment takes precedence over the env file.

## Token Cache

OIDC access tokens are cached until shortly before expiry. The default cache path is:

- `$XDG_RUNTIME_DIR/nauthilus-admin-token.json` when `XDG_RUNTIME_DIR` is available;
- otherwise `~/.cache/nauthilus-admin/token.json`.

The client writes the cache with mode `0600`. Override it with `--token-cache` or `NAUTHILUS_TOKEN_CACHE`; use `off` to
disable caching.

```bash
# Show metadata without printing the access token.
python3 contrib/client/nauthilus-admin.py \
  --env-file /etc/nauthilus/admin-client.env \
  token status

# Remove the cached token.
python3 contrib/client/nauthilus-admin.py \
  --env-file /etc/nauthilus/admin-client.env \
  token clear
```

## Common Operations

The examples below omit the repeated `--env-file /etc/nauthilus/admin-client.env` option for readability.

### OpenAPI

```bash
python3 contrib/client/nauthilus-admin.py openapi json
python3 contrib/client/nauthilus-admin.py --output body openapi yaml
```

### Cache Flush

```bash
# Synchronous single-user flush.
python3 contrib/client/nauthilus-admin.py cache flush alice@example.test

# Enqueue and wait for an asynchronous flush.
python3 contrib/client/nauthilus-admin.py \
  cache flush alice@example.test --async --wait

# Read users from a file, show live progress, and aggregate failures.
python3 contrib/client/nauthilus-admin.py \
  cache flush-file users.txt \
  --async --wait --live --continue-on-error
```

Use `-` instead of the filename to read users from standard input. `--pending-ok` leaves unfinished batch jobs as
`PENDING` instead of turning them into timeout failures.

### Brute-force State

```bash
python3 contrib/client/nauthilus-admin.py \
  bruteforce list --account alice@example.test --limit 100

python3 contrib/client/nauthilus-admin.py \
  bruteforce flush \
  --ip 203.0.113.10 \
  --rule rule-a \
  --protocol imap
```

Add `--async --wait` to enqueue a brute-force flush and wait for its result.

`bruteforce list` requests a bounded page of 100 entries by default. The IP and account filters apply to separate
result sections, so `--ip` alone still lists affected accounts. An unbounded account listing can exceed a reverse
proxy's response-header timeout. For an incident, use both filters, or inspect `page.has_more` and request further
pages with `--limit 100 --offset 100` and then the returned `next_offset` values. A page is not the complete list.
Affected accounts age out: an account stays listed for at least
`auth.controls.brute_force.affected_accounts.retention` (default `24h`) after its last counted failed or blocked
request, and while it still has an IP history.

By default, `--account` names are checked literally. With `--via-mapping`, the client asks the server to also check
the accounts Nauthilus stored for each login name (`account_resolution: account_mapping`, 1 to 100 names, at least
one `--account`):

```bash
python3 contrib/client/nauthilus-admin.py \
  bruteforce list --account alias@example.test --via-mapping
```

The JSON response stays on standard output. Standard error receives one line per name that leads with whether
brute-force state was found, followed by the mapping status: a stored mapping to an account, `AMBIGUOUS` (all mapped
accounts were checked; verify the owner), no stored mapping (only the literal name was checked), or `UNDECIDED` (the
mapping could not be read). A stored mapping exists only for names that were used for a login and is not re-verified
against the backend; an alias that was never used, or a different spelling, is reported as unmapped. The client exits
with status 1 when a name stays undecided (an HTTP 500 body is still printed), when the server reports no resolution
for a requested name, when the server ignores the mode, or when an older server rejects it.

### Asynchronous Jobs

```bash
python3 contrib/client/nauthilus-admin.py async status JOB_ID
python3 contrib/client/nauthilus-admin.py async wait JOB_ID
```

`--wait-timeout` and `--wait-interval` control polling.

### OIDC Sessions

```bash
# List token-safe session metadata for a user.
python3 contrib/client/nauthilus-admin.py oidc sessions list alice

# Delete all sessions for a user.
python3 contrib/client/nauthilus-admin.py oidc sessions delete alice

# Delete one session using the non-secret id returned by the list command.
python3 contrib/client/nauthilus-admin.py \
  oidc sessions delete alice --token "$SESSION_ID"
```

The option remains named `--token` for compatibility, but its value is the non-secret session-list `id`. Raw access
tokens are not returned by the management API. Use the all-sessions delete operation for complete user-wide access and
refresh-token revocation, including dynamic-client token families.

### Tenants

On a server with several [tenants](../configuration/listeners-and-tenants.md), `--tenant NAME` restricts
`cache flush`, `cache flush-file`, `bruteforce list`, and `oidc sessions list|delete` to one tenant. `default` names
the implicit default tenant. Without `--tenant`, these commands act on every tenant.

```bash
python3 contrib/client/nauthilus-admin.py \
  cache flush alice@example.test --tenant acme

python3 contrib/client/nauthilus-admin.py \
  bruteforce list --account alice@example.test --tenant acme

python3 contrib/client/nauthilus-admin.py \
  oidc sessions delete alice --tenant acme
```

- A restricted flush removes only that tenant's account mappings, positive-cache entries, account brute-force state,
  and OIDC tokens. Network buckets and bans of the flushed addresses are global and are flushed as before.
- A restricted brute-force listing shows only that tenant's password-history addresses. Ban entries stay global.
- The session commands see only that tenant's sessions. Without `--tenant`, the listing merges the sessions of all
  tenants, and each session names its `tenant`.

An unknown tenant is rejected with HTTP 400. On a
[pinned listener](../configuration/listeners-and-tenants.md#pinned-listeners) these commands act on the pinned tenant
only, with or without `--tenant`. `bruteforce flush` acts on network state and has no tenant option. See
[Administrative requests](../configuration/listeners-and-tenants.md#administrative-requests) for the server side.

### WebAuthn Devices

`mfa webauthn` manages the WebAuthn devices of one user through the MFA backchannel, without a browser session:

```bash
# List the devices of a user.
python3 contrib/client/nauthilus-admin.py mfa webauthn list alice@example.test

# Delete one device, using the id returned by the list command.
python3 contrib/client/nauthilus-admin.py \
  mfa webauthn delete alice@example.test --device-id "$DEVICE_ID"

# Delete every device of a user stored in the LDAP backend.
python3 contrib/client/nauthilus-admin.py \
  mfa webauthn delete alice@example.test --all --backend ldap

# Look the user up in the tenant acme.
python3 contrib/client/nauthilus-admin.py \
  mfa webauthn list alice@acme.test --tenant acme
```

`list` shows each device with its `id`, name, relying party (`rp_id`, absent for older devices), last use, sign count,
and authenticator metadata; key material is never returned. The `id` is the unpadded base64url encoding of the
credential ID, the same ID the self-service portal shows. `delete` requires exactly one of `--device-id` and `--all`,
so a missing device ID never deletes every device. An unknown device ID answers 404. After a removal, the cached
WebAuthn user is dropped in every tenant and the positive cache of the identity is purged, so a removed device stops
working at the next login.

| Option | Meaning |
| --- | --- |
| `--backend` | MFA backend type: `lua`, `ldap`, or `plugin`. The server defaults to `lua`. |
| `--backend-name` | Named backend instance. The server defaults to the default backend. |
| `--tenant` | Tenant in which the user is looked up, sent as the `X-Nauthilus-Tenant` header. Without it, the server uses the tenant of the listener (`default_tenant`, else `default`). A pinned listener (`tenant`) ignores it and always uses its own tenant. |

Unlike the commands above, `--tenant` here does not widen to every tenant when omitted: the identity always belongs to
one tenant. The client always uses the default header name, even when the server renames it with
`auth.request.headers.tenant`. Listing needs `nauthilus:webauthn_read`, deleting `nauthilus:webauthn_write`;
`nauthilus:admin` covers both. The identity travels in the JSON body and never appears in URLs or access logs.

### Reputation

The `reputation` commands call the management operations of the bundled reputation plugin below
`/api/v1/custom/reputation/`. They require a bearer token or OIDC client credentials with `nauthilus:admin`; the client
refuses to send backchannel Basic credentials for them.

```bash
# Inspect one exact subject (kinds: ip, network, asn, dns_domain, account, service).
python3 contrib/client/nauthilus-admin.py reputation lookup ip 192.0.2.8
python3 contrib/client/nauthilus-admin.py reputation lookup account --subject-file /run/private/account.txt

# Set an audited operator override; --ttl-seconds 0 means no expiry.
python3 contrib/client/nauthilus-admin.py reputation override put ip 192.0.2.8 \
  --band blocked --ttl-seconds 3600 --reason incident --origin operator --audit-id ticket-123

# Remove it; --previous-audit must name the current override's audit ID.
python3 contrib/client/nauthilus-admin.py reputation override delete ip 192.0.2.8 \
  --previous-audit ticket-123 --reason resolved --origin operator --audit-id ticket-124

# Apply the overrides of a reputation-static-import.v1 artifact; add --continue-on-error to keep going after a failure.
python3 contrib/client/nauthilus-admin.py reputation override import /run/private/static-import.json

# Inspect or drain the allocation before a manifest-key rotation.
python3 contrib/client/nauthilus-admin.py reputation allocation status
python3 contrib/client/nauthilus-admin.py reputation allocation drain \
  --reason key_rotation --origin operator --audit-id rotation-123
```

`--band` accepts `blocked`, `trusted`, or `neutral`, and `--ttl-seconds` accepts `0` to `31536000`. `--subject-file`
keeps the subject out of process arguments and shell history; it must contain 1 to 512 UTF-8 bytes, and one trailing
newline is removed. Override commands address the active key generation by default; `--slot previous` addresses the
previous one. The client never retries a mutation: after a transport error or timeout it reports that the outcome may
be unknown, so inspect the state with `lookup` or `allocation status` before repeating the same change. See
[Reputation Operations](./reputation-operations.md) for the operational procedures.

### Support History

The `support` commands are read-only lookups in the recorded authentication and brute-force ban history of the
[Support Authentication History](./support-authentication-history.md) API. Each command sends one `POST` with a JSON
body below `/api/v1/support/`; logins, accounts, addresses, and filters never appear in the URL.

They need the `nauthilus:history_read` scope. `nauthilus:history_detail` widens the projection, allows
`attempts detail` without `--login` or `--account`, and allows `--login` or `--account` in `bans search`. A bearer
token, OIDC client credentials, or a scoped Basic credential (`auth.backchannel.basic_auth.users`) may hold these
scopes; the server rejects the unrestricted Basic credential and callers that hold only `nauthilus:admin`. The client
refuses client credentials without `nauthilus:history_read` in the requested scopes before sending anything:

```dotenv
NAUTHILUS_SCOPES=nauthilus:history_read
```

With `--basic-user` and `--basic-password` (or `NAUTHILUS_BASIC_USER` and `NAUTHILUS_BASIC_PASSWORD_FILE`), the scopes
are the ones configured for that user on the server.

```bash
# Attempts of one login during the last two hours.
python3 contrib/client/nauthilus-admin.py \
  support attempts search --login alice@example.test --since 2h

# One attempt; --around is any instant of it, for example started_at from the search.
python3 contrib/client/nauthilus-admin.py \
  support attempts detail --attempt-id fl1.0123456789abcdef0123456789abcdef \
  --around 2026-11-17T08:15:02Z --login alice@example.test

# Telephone support: why was the attempt rejected, and which recorded attempts fed the ban?
python3 contrib/client/nauthilus-admin.py \
  support attempts search --login kunde@example.test --since 30m \
  --client-ip 203.0.113.42 --include-ban-context --response-mode compact

# Bans of one client IP during the last week, all pages.
python3 contrib/client/nauthilus-admin.py \
  support bans search --ip 203.0.113.10 --since 7d --all

# Bans of one network in a fixed window, linked to a ticket in the server audit log.
python3 contrib/client/nauthilus-admin.py \
  support bans search --network 203.0.113.0/24 \
  --from 2026-11-01T00:00:00Z --until 2026-11-08T00:00:00Z --audit-reference INC-4711
```

| Option | Commands | Meaning |
| --- | --- | --- |
| `--login` or `--account` | all | Mutually exclusive subject; required for `attempts search`. |
| `--since DURATION` | `attempts search`, `bans search` | Window from now minus `30m`, `2h`, `7d`, … until now. |
| `--from`, `--until` | `attempts search`, `bans search` | RFC 3339 window instead of `--since`; `--from` must be earlier than `--until`. |
| `--client-ip`, `--protocol`, `--oidc-client-id`, `--saml-entity-id` | `attempts search` | Optional filters. |
| `--include-ban-context` | `attempts search` | Ask the server to link every brute-force rejected attempt to the ban that was recorded at that time (`ban_contexts`). |
| `--response-mode MODE` | `attempts search` | `detailed` asks the server for the full attempts; `compact` asks for `attempt_summaries` with an empty `attempts` list. |
| `--attempt-id`, `--around` | `attempts detail` | `fl1.<32 hex>` or `rq1.<request id>`, and any instant of the attempt. |
| `--ip` or `--network`, `--ban-ref` | `bans search` | Exactly one target; optional ban instance (32 hex characters). |
| `--limit` | `attempts search`, `bans search` | 1 to 50 attempts or 1 to 20 bans per page. |
| `--cursor` | `attempts search`, `bans search` | `next_cursor` of an earlier page of the same query. |
| `--all` | `attempts search`, `bans search` | Follow `next_cursor` for at most 20 pages and print one merged answer. |
| `--audit-reference` | all | Ticket reference matching `[A-Za-z0-9._:/-]{1,64}`. |
| `--summary` | `attempts search`, `attempts detail` | Local text rendering instead of JSON. It does not replace `--response-mode`. |

`--include-ban-context` and `--response-mode` are request fields that the server evaluates; they are sent in the body and
never change the token's rights. The server answers them as described in
[Ban context and compact answers](./support-authentication-history.md#ban-context-and-compact-answers).

The client checks the window locally: it must not exceed 31 days. `--all` deduplicates attempts by `attempt_id` and
bans by `ban_ref`, takes the other blocks from the last page, keeps `history` `partial` if any page was partial, and
adds `"pages": n`. With the two options above, `attempt_summaries` are deduplicated by `attempt_id` and `ban_contexts` by
`request_id`; a partial `ban_history` block prints a warning on standard error but does not change the exit code. When
20 pages are not enough, a warning on standard error names the cursor to continue with.

| Exit code | Meaning |
| --- | --- |
| `0` | Processed and `history.availability` is `available`. |
| `3` | Processed, but the history is `partial`; a warning on standard error lists `history.conditions`. |
| `4` | History unavailable or busy (HTTP 503 or 429). |
| `5` | Query too broad (HTTP 422); narrow the window or add filters. |
| `1` | Any other error: local validation, HTTP 400, 401, 403, or 500, or a transport error. |
| `2` | Command-line usage error. |

The JSON `error.code` decides the exit code when the server sends one; the message is only displayed. A login failure
recorded in the history is data, never a non-zero exit by itself. An empty search result, or a detail lookup without an
attempt, prints a note with `result_basis` and `history.conditions` on standard error: it does not prove that no login
or ban happened.

`--summary` renders the JSON answer as text locally; the `--response-mode` option, by contrast, changes what the server
returns. `--summary` prints a header line (`result_basis`, `availability`, `completion_since`), one line per attempt with
`outcome/outcome_basis`, `final`, `progress`, the four steps (`primary`, `second_factor`, `code_issuance`,
`code_redemption`), the OIDC `completion` state and `authentication`, finding codes, and known gaps, and for `detail`
one line per event with stage, code, the stored decision status (`answered`, `message`), and the committed `transport`
status. A field that the answer does not carry, for example from an older server, prints as `-`; it never defaults to
a success. `completion=tokens_issued` means Nauthilus redeemed the code and issued tokens; a webmail session is not
observed. `redemption_pending` and `code_expired_redemption_not_observed` mean that no redemption was observed, never
proof of an abort, and `not_recorded` means the flow predates completion recording. `answered=200 message="OK"` is
the stored host decision status, not the HTTP status the browser received (`transport`, for example `302`). A compact
answer prints one line per `attempt_summaries` entry, and every ban context prints a `ban-context` line followed by one
`ban` line with the network, rule, activation, planned end, end reason, relation, attribution code, other contributors,
subject and other-account counts, completeness, and limitations.

The JSON output always carries the complete answer. A `jq` view of the same fields that also copes with older answers:

```bash
python3 contrib/client/nauthilus-admin.py --output json \
  support attempts search --login alice@example.test --since 2h |
  jq -r '.attempts[] | [.attempt_id, .outcome, .outcome_basis, .progress,
         (.completion.state // "-"), (.completion.authentication // "-"),
         ((.recording.known_gaps // []) | join(",") | if . == "" then "-" else . end)] | @tsv'
```

### Authentication Test

Avoid passwords in shell history. Use `--ask-pass` or `--password-file`:

```bash
python3 contrib/client/nauthilus-admin.py \
  auth json \
  --user alice@example.test \
  --ask-pass \
  --protocol imap \
  --method plain
```

The same helper can test `--mode no-auth` or `--mode list-accounts`. `--no-cache` and `--no-memory` disable the
corresponding lookup layers for the request.

## Dynamic Configuration

These commands drive the configuration state of an instance and the managed resources that the dynamic
configuration guides describe, starting with the [managed resource store](./dynamic-configuration/managed-resource-store.md). They need the scopes `nauthilus:config_read` and
`nauthilus:config_write`; the routes of a resource kind answer `404` while that kind is off.

### Configuration State and Control

The `config` commands read the configuration state of one instance and make it
check or reload its configuration document. They return no configuration
content. Each command acts on the instance that answers the request: behind a
load balancer, address every instance on its own.

```sh
# Active configuration generation and the result of the last reload
./nauthilus-admin.py config status
# Would a reload publish the document on disk? Nothing is changed.
./nauthilus-admin.py config validate
# Reload the document, like SIGHUP, and get the result
./nauthilus-admin.py config reload
```

`config validate` and `config reload` need `nauthilus:config_write`.
`config status` needs `nauthilus:config_read` or `nauthilus:config_write`; the
reasons of the last reload (`errors`) are shown only with the write scope,
because they are error text of the document, of plugins, and of components.
`nauthilus:admin` includes both scopes, `nauthilus:security` neither. The
unrestricted Basic credential (`auth.backchannel.basic_auth.username`) passes
every management scope check and can therefore reload as well. An entry point
that belongs to one tenant, through a pinned listener or a tenant host name,
refuses the commands, because the configuration belongs to the whole process.

`validate` runs every step of a reload up to the commit: the document is
decoded and validated, compared with the configuration the process started
with, checked by the reloadable native plugins, and the policy generation is
prepared and discarded. It is no reload: nothing is published, the last reload
result stays as it is, and native plugins count no reload for it.

The report names every restart-bound configuration class of the restart
baseline in which the document differs from the configuration the process
started with, not only the first one; a restart-bound change that a native
plugin declares appears in `errors` only. Such a document is not published.
`restart required` means that every reason found is a restart-bound change. It
does not promise that a restart accepts the document: a restart-bound document
is refused before its policy is prepared, so check the document again after
the restart-bound part is settled, or start the instance with it in a test
environment. A document that is invalid and also changes restart-bound
configuration is `rejected`, with the classes listed.

`duration_seconds` is the time the instance held its operations gate. A
validation holds it like a reload; reloads, restarts, and other validations
wait for it. A reload runs to its end on the server even when the client gives
up: with the default `--timeout`, a reload that takes longer ends the command
with exit code 1, and `config status` shows its result afterwards.

| Exit code | Meaning |
| --- | --- |
| 0 | The document is valid (`validate`) or is the active configuration (`reload`) |
| 6 | Restart required; nothing was published (HTTP 409) |
| 7 | Rejected: the document is invalid; nothing was published (HTTP 422) |
| 8 | Applied with errors: the document is active, but a component failed to apply it |
| 1 | Any other error |

The report is printed on standard output for every one of these outcomes; the
reasons are repeated as notes on standard error.

### Managed Lists

The `lists` commands read and change the named lists that are kept in the
managed resource store. They need `auth.controls.managed_lists.enabled` and
`storage.etcd`. The policy, the brute-force allowlists and the static relay
domains reference a list as `@list.<name>`. A change reaches every instance
without a reload. Lists are global, so no
command takes `--tenant`.

```sh
./nauthilus-admin.py lists list
./nauthilus-admin.py lists show relay_domains
# Create from a file of elements, one per line; the type is fixed from now on
./nauthilus-admin.py lists create relay_domains --type domains --elements-file domains.txt
# Replace every element; the type stays
./nauthilus-admin.py lists replace relay_domains --elements-file domains.txt
# Add or remove single elements; the list is replaced at the revision read
./nauthilus-admin.py lists add relay_domains example.org example.net
./nauthilus-admin.py lists remove relay_domains example.net
./nauthilus-admin.py lists history relay_domains
./nauthilus-admin.py lists rollback relay_domains --to 1234
./nauthilus-admin.py lists delete relay_domains
./nauthilus-admin.py lists export --file lists.json
./nauthilus-admin.py lists import lists.json --prune
```

A list has the type `strings`, `networks` or `domains`. The server stores the
elements in canonical form: a network as its masked prefix, an address in its
standard form, a domain in lower case without a final dot. `add` skips an
element the list already holds in another spelling and `remove` finds it; both
note an element that changed nothing. When another caller changed the list in
between, they read it again, unless `--revision` binds them, and they keep the
description of the list; `replace` sets the description it is given and clears
it without `--description`. An IPv4-mapped address or network counts as the
IPv4 one it maps. Standard input carries either `--data-file -` or
`--elements-file -`, not both. The document of `export` and `import` lists the
lists under `lists`. See `server/docs/managed_lists.md`.

### Managed SAML Service Providers

The `saml service-providers` commands work like `oidc clients` (below) for the
SAML service providers that are kept in the managed resource store. They need
`identity.saml.managed_service_providers.enabled` and `storage.etcd`. A service
provider is named by its entity ID; the commands send it as the `entity_id`
query parameter, so a URL or a URN needs no escaping on the command line.

```sh
./nauthilus-admin.py saml service-providers list
./nauthilus-admin.py saml service-providers show https://sp.example.test/saml/metadata
# Create from a JSON object; the certificate comes from a PEM file
./nauthilus-admin.py saml service-providers create https://sp.example.test/saml/metadata \
  --data-file sp.json --cert-file sp.pem
./nauthilus-admin.py saml service-providers replace https://sp.example.test/saml/metadata --data-file sp.json
./nauthilus-admin.py saml service-providers history https://sp.example.test/saml/metadata
./nauthilus-admin.py saml service-providers rollback https://sp.example.test/saml/metadata --to 1234
./nauthilus-admin.py saml service-providers delete https://sp.example.test/saml/metadata
./nauthilus-admin.py saml service-providers export --file service-providers.json
./nauthilus-admin.py saml service-providers import service-providers.json --prune
```

The settings carry the keys of `identity.saml.service_providers`, such as
`name`, `acs_url`, `slo_url` and `allowed_attributes`; their URLs and
attributes must lie within the bounds of the file. `replace`, `delete` and
`rollback` read the revision first, as for clients. The document of `export`
and `import` lists the service providers under
`identity.saml.service_providers`. See
`server/docs/managed_saml_service_providers.md`.

### Managed OIDC Clients

The `oidc clients` commands read and change the OIDC clients that are kept in
the managed resource store instead of the configuration file. They work on an
instance that has `identity.oidc.managed_clients.enabled` and `storage.etcd`
set; elsewhere the server answers 404. Without `--tenant` they act in the
default tenant.

```sh
# Clients of both owners; file clients are listed by identifier and owner only
./nauthilus-admin.py oidc clients list
./nauthilus-admin.py oidc clients show app-one
# Create from a JSON object; the server generates the secret and shows it once
./nauthilus-admin.py oidc clients create --data-file app-one.json
# Check a request without changing anything
./nauthilus-admin.py oidc clients create --data-file app-one.json --dry-run
# Edit the output of show and send it back
./nauthilus-admin.py oidc clients show app-one > app-one.json
./nauthilus-admin.py oidc clients replace app-one --data-file app-one.json
./nauthilus-admin.py oidc clients delete app-one
# A client that signs in with private_key_jwt: its public key comes from a PEM file
./nauthilus-admin.py oidc clients create --data-file app-one.json --public-key-file app-one.pub.pem
# Change that key: the file takes the place of the key in the settings
./nauthilus-admin.py oidc clients replace app-one --data-file app-one.json --public-key-file new.pub.pem
# New secret: generated by the server, or supplied without an argument
./nauthilus-admin.py oidc clients secret rotate app-one
./nauthilus-admin.py oidc clients secret set app-one --secret-file /run/secrets/app-one
# The newest versions of a client, and back to one of them; the secret stays
./nauthilus-admin.py oidc clients history app-one
./nauthilus-admin.py oidc clients rollback app-one --to 1234 --dry-run
./nauthilus-admin.py oidc clients rollback app-one --to 1234
# All managed clients as one document, and back
./nauthilus-admin.py oidc clients export --file clients.json
./nauthilus-admin.py oidc clients import clients.json --dry-run
./nauthilus-admin.py oidc clients import clients.json
# Make the server equal to the document: also delete what it does not name
./nauthilus-admin.py oidc clients import clients.json --prune
```

The settings are a JSON object with the fields of the API, for example:

```json
{
  "client_id": "app-one",
  "name": "Example application",
  "redirect_uris": ["https://app.example.test/callback"],
  "scopes": ["openid", "profile"],
  "grant_types": ["authorization_code", "refresh_token"]
}
```

A managed client is restricted by the bounds of
`identity.oidc.managed_clients`: redirect and logout URIs must match an allowed
pattern, scopes must be allowed, and the `client_credentials` grant is never
available. A request outside the bounds is refused with the fields it breaks;
the message names fields and rules and repeats no value.

Secrets:

- A client that signs in with a secret and is created without `--secret-file` or `--ask-secret` gets
  a secret the server generates. The answer of `create` and of `secret rotate`
  shows it once; the server keeps only its digest, and no command reads a
  secret back.
- A supplied secret has at least 32 characters. It comes from a prompt
  (`--ask-secret`, or `secret set` without options), from a file, or from
  standard input with `--secret-file -`, and is never an argument. `--data`
  refuses a `client_secret` field for the same reason; a settings file may
  carry one.
- `replace` keeps the secret. Use the `secret` commands to change it.

`replace` and `delete` are conditional: the command reads the revision of the
client first and sends it as `If-Match`, so that a change made in between is
refused with `revision-mismatch` instead of being overwritten. `--revision N`
names the revision instead, for example the one a script read earlier.

`delete` ends the client at once: its tokens and the consents users gave it are
no longer accepted. The identifier stays unusable for the grace period of the
instance (`deletion_grace_period`, 15 minutes by default); a `create` in that
time is refused and names the time the identifier is free.

`export` fetches the managed clients of a tenant as one JSON document in the
syntax of the configuration file (`identity.oidc.clients`). It carries the
digests of the client secrets and no secret, so a confidential client keeps its
secret through an export and an import. `--file` writes the document for its
owner alone (mode 0600) and replaces an existing file as a whole; without it the
document goes to standard output. Clients of the configuration file are no part
of it.

`import` sends such a document, from a file or from standard input with `-`.
The server creates the clients it does not hold, replaces those that differ and
leaves the others alone; the document decides, whatever another caller stored
in the meantime (a change stored a moment before that the instance has not
seen yet can escape one run; the next run catches it). `--prune` also deletes the managed clients the document does
not name, and all of them when its client list is empty. `--dry-run` reports
what would happen and changes nothing. A document that breaks a rule changes
nothing either: the error lists the fields by their place, such as
`identity.oidc.clients[3].redirect_uris[0]`. A JSON text that names a key
twice is refused before anything is sent, for `import` as for `create` and
`replace`: the parser would keep the last one, and a repeated, empty client
list would prune everything.

An import is a series of single writes, not one transaction. The server cuts a
long one short after a few seconds, and stops it when the store stops
answering; the command repeats it as long as clients were skipped and the last
run made progress, in at most 100 requests, and says so; a run that only failed
clients is not repeated. A client that cannot be stored,
for example because a deleted client still holds its identifier, does not stop
the others. When clients are left in the end, the command prints the report,
names the clients that failed and counts those it did not get to on standard
error, and exits with status 9. Running the same import again finishes the work. A client that
an import creates is a new client: the secret works as before, tokens and
consents of an earlier client of that identifier do not, except what was issued
up to a minute before the import; after the loss of the store, import two
minutes later or more.

Reads need `nauthilus:config_read` or `nauthilus:config_write`, writes need
`nauthilus:config_write`; `nauthilus:admin` includes both. `export` counts as a
write, because of the digests.

### Client Secret Digest

`oidc clients digest` prints the value of the configuration key
`client_secret_digest` for a client secret, so that a configuration can carry
the digest instead of the secret (`sha256:` and the hexadecimal SHA-256
digest). The digest is computed locally: no server is contacted, and the
management configuration and its credentials are not read.

The secret is never an argument, which would leave it in the shell history
and the process list. Without options the command asks for it twice without
echo. `--secret-file FILE` reads it from a file and `--secret-file -` from
standard input, which must not be a terminal. The bytes are hashed as they
are, except for one line break at the end, which the command leaves out and
reports on stderr. An empty secret has no digest.

The server compares the secret byte for byte and trims nothing. The command
therefore warns on stderr when the secret still contains a line break or
control character, starts with a byte order mark, or has white space at its
edge: a client that reads or trims its secret differently would present
another value. Pipe only the line that holds the secret.

```sh
./nauthilus-admin.py oidc clients digest
./nauthilus-admin.py oidc clients digest --secret-file /run/secrets/m2m-client
pass show nauthilus/m2m-client | head -n 1 | ./nauthilus-admin.py oidc clients digest --secret-file -
```

A plain digest is only as strong as the secret behind it: use a long random
secret, for example `openssl rand -hex 32`. A secret of letters and digits also
needs no encoding when a client sends it with HTTP Basic.

## Raw Requests

The `raw` command reaches a management route that does not yet have a convenience subcommand:

```bash
python3 contrib/client/nauthilus-admin.py \
  raw GET /api/v1/openapi.json

python3 contrib/client/nauthilus-admin.py \
  raw DELETE /api/v1/cache/flush \
  --data '{"user":"alice@example.test"}'
```

Use `--data-file` for sensitive or larger JSON bodies, repeat `--query key=value` for query parameters, and repeat
`--header key=value` for extra headers. `--no-auth` deliberately suppresses the authorization header.

## Output Formats

`--output` accepts:

- `pretty`: formatted JSON or text, the default;
- `json`: compact JSON;
- `body`: response body only;
- `headers`: status and response headers as JSON.

For route requirements and response contracts, see [REST API](../rest-api.md) and the generated
[API Reference](../api-reference/index.md).

## Installing a Standalone Copy

Operators who run the client outside a source checkout, for example as `/usr/local/sbin/nauthilus-admin`, can
replace that copy with `contrib/client/install-admin-client.sh`. The script replaces exactly one existing file;
wrappers, env files, and token caches are never touched. Every step is guarded by SHA-256 hashes:

```bash
# Verify and print the plan only.
contrib/client/install-admin-client.sh install \
  --source contrib/client/nauthilus-admin.py \
  --target /usr/local/sbin/nauthilus-admin \
  --expect-source "$NEW_SHA256" \
  --expect-current "$CURRENT_SHA256" \
  --dry-run

# Install; the output prints the matching rollback command.
contrib/client/install-admin-client.sh install \
  --source contrib/client/nauthilus-admin.py \
  --target /usr/local/sbin/nauthilus-admin \
  --expect-source "$NEW_SHA256" \
  --expect-current "$CURRENT_SHA256"

# Check the installed copy.
contrib/client/install-admin-client.sh check \
  --target /usr/local/sbin/nauthilus-admin \
  --expect-current "$NEW_SHA256"
```

`install` checks both hashes and that the new client parses and answers `--help` and `bruteforce list --help` without
network access. It keeps a copy of the current file as `<target>.previous-<UTC timestamp>`, replaces the target
atomically, and restores the backup automatically when the post-install check fails. `rollback --target PATH --backup
PATH --expect-backup SHA256 --expect-current SHA256` restores a saved copy. `--owner` (default `root:root`), `--mode`
(default `0755`), and `--python` (default `python3`) adjust the installed file and the interpreter used for the
checks. The script refuses symbolic-link targets and does not create a new installation.
