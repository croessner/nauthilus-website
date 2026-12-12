---
title: HTTP Listeners, Tenants, and Domains
description: Serve several HTTP listeners from one process and host several identity tenants on their own domains
keywords: [Configuration, Listeners, Tenants, Multi-Tenancy, Domains, OIDC, SAML, WebAuthn, TOTP, Host dispatch]
sidebar_position: 3.5
---

# HTTP Listeners, Tenants, and Domains

One Nauthilus process can serve several HTTP listeners and host several identity tenants, each on its own domains.
A deployment without these settings behaves exactly as before: one listener, one identity, unchanged Redis keys and
cookies.

- **Listeners** split the HTTP routes by role, for example a public listener for the IdP and the authentication API
  and an internal one for metrics and profiling.
- **Tenants** give each customer, brand, or organization its own identity: OIDC issuer, clients and signing keys,
  SAML entity, WebAuthn relying party, TOTP issuer, and frontend links, bound to a set of domains and an optional
  subset of the backends.

For a step-by-step setup, see [Hosting Several Tenants](../guides/multi-tenancy.md).

## HTTP listeners

`runtime.servers.http.listeners` is a map of named listeners. Each listener has its own address and TLS material and
serves only the route groups of its roles.

```yaml
runtime:
  servers:
    http:
      trusted_proxies: [10.0.0.0/8]   # stays global, like haproxy_v2 and http3
      listeners:
        public:
          address: "[::]:9443"
          roles: [idp, auth, health]
          tls:
            enabled: true
            cert: /etc/nauthilus/tls/public.crt
            key: /etc/nauthilus/tls/public.key
            min_tls_version: "TLS1.3"
        auth:
          address: "10.0.0.5:9080"
          roles: [auth]
          default_tenant: acme        # callers may still name another tenant
        auth-acme:
          address: "10.0.0.5:9081"
          roles: [auth]
          tenant: acme                # pinned: callers cannot choose another tenant
        internal:
          address: "127.0.0.1:9080"
          roles: [metrics, health, pprof]
```

| Field | Description |
|---|---|
| `address` | Listen address, for example `[::]:9443`. |
| `roles` | Route groups this listener serves, see the table below. |
| `tls` | TLS settings of this listener, with the same fields as the top-level `runtime.servers.http.tls` block (`enabled`, `cert`, `key`, `ca_file`, `min_tls_version`, `cipher_suites`, `skip_verify`). |
| `default_tenant` | Tenant that authentication requests on this listener use when they do not name one. Callers may still name another tenant. |
| `tenant` | Pins the listener to one tenant: every request it accepts belongs to that tenant, whatever the caller sends. See [Pinned listeners](#pinned-listeners). Mutually exclusive with `default_tenant`. |

| Role | Routes |
|---|---|
| `idp` | OIDC, SAML, login, consent, MFA, the frontend assets and `security.txt`. Requires the frontend to be enabled. |
| `auth` | The `/api/v1/*` backchannel, custom hooks, custom aliases and `security.txt`. |
| `metrics` | `/metrics`. |
| `health` | `/ping`, `/livez` and `/healthz`. |
| `pprof` | `/debug/pprof`. At most one listener may carry it. |

Rules:

- With `listeners` set, the top-level `runtime.servers.http.address` and the top-level `tls` block must be empty; TLS
  is configured per listener. `trusted_proxies`, `haproxy_v2` and `http3` stay global.
- Without `listeners`, Nauthilus builds an implicit listener named `default` with all roles from the top-level
  fields. Existing configurations keep working unchanged.
- Every listener binds before any of them serves. A bind error stops startup with a clear error.
- Listen addresses must not collide with each other, with the gRPC authority listener or with the MCP support
  listener.
- Without a listener that has the `idp` role, the IdP is not built on this instance, and its signing-key rotation
  does not run there.
- `tenant` and `default_tenant` must name `default` or a configured tenant.
- Changing listeners requires a restart.

### Pinned listeners

`tenant` fixes the tenant of a listener. Use it when the network decides the tenant, not the client: a reverse
proxy, a VIP or a network segment that only one tenant's mail servers reach.

- The tenant header is ignored, not rejected. On `/api/v1/auth/*` and `/api/v1/mfa-backchannel/*` a header that
  names another tenant is logged at debug level (module `auth`).
- Administrative requests act on the pinned tenant only, see [Administrative requests](#administrative-requests).
- Custom hooks see the pinned tenant.
- A pinned listener with the `idp` role serves the IdP of its tenant under every `Host` and has no Host dispatch, so
  [`tenancy.strict_hosts`](#host-dispatch) does not apply to it. The issuer, the WebAuthn `rp_id` and the host-only
  cookies of the tenant still have to match the host under which browsers reach the listener.
- Without `tenant`, the listener behaves as described for `default_tenant` and Host dispatch.

The [gRPC authority](#edge-and-authority) can be pinned the same way.

:::tip Per-deployment addresses
Keep the listener map in the configuration file and set values that differ per deployment through `${NAME}`
placeholders, for example `address: "${NAUTHILUS_HTTP_LISTEN_ADDRESS}"`. See
[Includes and placeholders](includes.md). `NAUTHILUS_RUNTIME_SERVERS_HTTP_ADDRESS` sets the top-level address, which
must stay empty once listeners are configured.
:::

## Tenants

A tenant is an identity bound to a set of domains, plus an optional subset of the global backend order.

```yaml
tenancy:
  strict_hosts: true   # optional, see Host dispatch

tenants:
  acme:
    domains: [login.acme.example]
    identity:
      oidc:
        issuer: https://login.acme.example
        signing_keys: [...]
        clients: [...]
      saml:
        enabled: true
        entity_id: https://login.acme.example/saml/metadata
        cert_file: /etc/nauthilus/saml/acme.crt
        key_file: /etc/nauthilus/saml/acme.key
        service_providers: [...]
      webauthn:
        rp_id: login.acme.example
        rp_display_name: ACME
        rp_origins: [https://login.acme.example]
      totp_issuer: ACME
      links:
        terms_of_service_url: https://acme.example/terms
        privacy_policy_url: https://acme.example/privacy
        password_forgotten_url: https://acme.example/password-reset
    auth:
      backends:
        order: [ldap(acme)]
```

| Path | Description |
|---|---|
| `tenancy.strict_hosts` | Serve only the hosts of the tenants on IdP listeners and answer the IdP routes of every other host with `421 Misdirected Request`. Default `false`; see [Host dispatch](#host-dispatch). |
| `tenants.<name>.domains` | Host names this tenant owns. |
| `tenants.<name>.identity.oidc.issuer` | OIDC issuer of the tenant. |
| `tenants.<name>.identity.oidc.signing_keys` | Signing keys of the tenant, with the same shape as the global [`identity.oidc.signing_keys`](idp/oidc.md). |
| `tenants.<name>.identity.oidc.clients` | OIDC clients of the tenant. |
| `tenants.<name>.identity.oidc.enabled` | Overrides the global `identity.oidc.enabled` for this tenant; unset inherits it. |
| `tenants.<name>.identity.saml` | SAML identity provider of the tenant, with the same shape as the global SAML block (see [SAML2](idp/saml2.md)). It replaces the global block as a whole; without it the tenant has no SAML. |
| `tenants.<name>.identity.webauthn` | WebAuthn relying party of the tenant, see [WebAuthn](#webauthn). |
| `tenants.<name>.identity.totp_issuer` | Issuer name shown in authenticator apps for TOTP secrets enrolled in this tenant. |
| `tenants.<name>.identity.links` | `terms_of_service_url`, `privacy_policy_url` and `password_forgotten_url` of the tenant's login pages. When the block is set, it replaces all three global links. |
| `tenants.<name>.auth.backends.order` | Backends this tenant walks, in this order. Every entry must exist in the global `auth.backends.order`; unset uses the global order. |

Rules:

- The global `identity` section is the implicit tenant `default`. Named tenants inherit its protocol settings
  (lifetimes, scopes, MFA policy) but never its issuer, clients, signing keys or SAML service providers.
- Tenant names match `^[a-z0-9][a-z0-9-]{0,62}$`. `default` is reserved.
- A domain belongs to one tenant only and must not be a host of the default tenant (see [Host dispatch](#host-dispatch)),
  such as the host of the global OIDC issuer or of the global SAML `entity_id`.
- The issuer must be an absolute `https` URL on a tenant domain; `http` is accepted in developer mode only. Issuers
  and SAML entity IDs are unique across all tenants.
- Changing tenants requires a restart.

### Host dispatch

IdP listeners select the tenant by the `Host` header only. `X-Forwarded-Host` is never trusted for this, so a reverse
proxy in front of Nauthilus must preserve `Host`. A host that no named tenant lists goes to the default tenant.

`tenancy.strict_hosts: true` narrows that fallback to the hosts of the default tenant:

- the host of the global OIDC issuer, while OIDC is enabled;
- the host of the global SAML `entity_id`, while SAML is enabled;
- the hosts of the configured global WebAuthn `rp_origins` and `related_origins`; the built-in fallback origin
  `https://localhost` does not count;
- with related origins, the host of the global `rp_id`, which browsers ask for `/.well-known/webauthn`; while `rp_id`
  is unset, this is the issuer host, as for the relying party, and the built-in fallback `rp_id` `localhost` does not
  count.

The setting applies without named tenants as well. If the default tenant then has none of these hosts, the IdP routes
of unpinned listeners reach no host, and startup logs a warning.

Any other host keeps the host-independent route groups of the listener (`auth`, `health`, `metrics`, `pprof`),
served for the default tenant as on a listener without the `idp` role, so health probes and authentication callers
may use any `Host`. Every other route of such a host, the IdP routes included, gets `421 Misdirected Request`.
Browsers that coalesce HTTP/2 connections across names may retry such a request on a new connection.

Pinned listeners have no Host dispatch, so `strict_hosts` does not apply to them.

### Separated identity state

Tokens, codes, consents, signing keys, dynamic client registrations, SAML logout state and browser sessions of a
named tenant live under `<redis prefix>tenant:<name>:`. The default tenant keeps the unprefixed keys. Browser cookies
are host-only, so sessions never cross tenant domains.

JWTs are checked for the `iss` of the serving tenant before any token state is read, so tenants that share a static
signing key still cannot accept each other's tokens.

### WebAuthn

The WebAuthn relying-party ID (`rp_id`) of a tenant defaults to the host of its OIDC issuer, provided OIDC is enabled
for the tenant. It must equal a tenant domain or a parent domain of one.

- A tenant `webauthn` block overrides only the fields it sets. The authenticator settings come from the global
  `identity.mfa.webauthn` block, the origins from the issuer.
- Every `rp_origins` entry must be on the `rp_id` domain. Neither an origin nor a related origin may be on another
  tenant's domain.
- A tenant without `rp_id` and without an enabled OIDC issuer has no WebAuthn. Its ceremonies fail closed, and it offers no passkey
  factor.
- `webauthn.passwordless_login` sets the tenant's default for the
  [passwordless login](idp/mfa-assurance.md#passwordless-login); unset, the tenant inherits
  `identity.mfa.webauthn.passwordless_login`. A tenant without a relying party never offers it.

#### Related origins

A passkey is bound to its `rp_id`. Login hosts below that domain can use it directly. Hosts on other registrable
domains need [WebAuthn Related Origin Requests](https://passkeys.dev/docs/advanced/related-origins/): the browser
fetches `https://<rp_id>/.well-known/webauthn` and accepts the ceremony when the calling origin is listed there.

```yaml
identity:
  mfa:
    webauthn:
      rp_id: example.com
      rp_origins: [https://login.example.com]
      related_origins: [https://login.example.net, https://login.example.org]

tenants:
  acme:
    identity:
      webauthn:
        rp_id: login.acme.example
        related_origins: [https://login.acme-group.example]
```

- `related_origins` lists bare `https` origins (`http` in developer mode only, no trailing slash), each once. They need
  a relying party, so a tenant without `rp_id` and without an enabled OIDC issuer cannot set them. Named tenants never inherit
  the global list.
- Neither a related origin nor an `rp_origins` entry may be on a host that [Host dispatch](#host-dispatch) assigns to
  another tenant: a named tenant's domain or a host of the default tenant, which include the hosts of the global
  `rp_origins` and `related_origins`. A shared parent `rp_id` claims no host; only the global `rp_id` host counts,
  once global related origins are set. Named tenants may share an origin on a host that no tenant claims, that is,
  neither a tenant domain nor a host of the default tenant.
- The relying party accepts both `rp_origins` and `related_origins`.
- Every IdP listener serves `GET /.well-known/webauthn` with `{"origins": [...]}` (all accepted origins) for the tenant
  that its `Host` header selects, but only when that tenant lists related origins.
- Browsers fetch the document from the `rp_id` host itself. That host must reach the tenant's IdP: make it a tenant
  domain, or let the web server that owns it proxy this one path with the `Host` header of a tenant domain. For the
  default tenant, `strict_hosts` keeps its `rp_id` host served once related origins are set.
- Nauthilus does not check the browser limit of five distinct registrable domains; browsers ignore origins beyond it.

## The tenant of an authentication request

The tenant is a typed field of every authentication request. Only the transport adapters set it.

| Entry point | Tenant |
|---|---|
| HTTP `/api/v1/auth/*` | On a [pinned listener](#pinned-listeners) always the pinned tenant; the header is ignored. Otherwise the header named by `auth.request.headers.tenant` (default `X-Nauthilus-Tenant`), else the listener `default_tenant`, else `default`. An unknown tenant gets 400. On a Host-dispatched IdP engine the engine tenant wins, and a contradicting header gets 400. |
| HTTP `/api/v1/mfa-backchannel/*` | As for `/api/v1/auth/*`. The target identity is looked up and changed in that tenant. |
| Custom hooks (Lua and native) | The pinned tenant of the listener, else the engine tenant on a Host-dispatched engine, else the listener `default_tenant`, else `default`. The tenant header is not honored, because hooks have their own authorization. |
| IdP login and MFA flows | The tenant of the serving engine: the pinned tenant, else the tenant that owns the `Host`, else `default`. |
| gRPC authority | With `runtime.servers.grpc.authority.tenant` always that tenant; the metadata is ignored, even when it is repeated or names an unknown tenant, and logged at debug level when it names another tenant. Otherwise the metadata `x-nauthilus-tenant`; absent means `default`. An unknown or repeated value fails with `InvalidArgument`. |

The tenant header and metadata are removed from the request metadata that policies and plugins see.

With a tenant, the request:

- walks only the tenant's backends;
- resolves OIDC clients among the tenant's clients;
- uses tenant-qualified account mappings and positive-cache entries, so equal account names of different tenants
  never share cached state (see [Cache Namespaces](database-backends/cache-namespaces.md));
- passes its tenant to LDAP filters and modify targets as the macro `%{tenant}` (`default` for the default tenant), so
  tenants that share a directory can select their own entries, for example `(&(uid=%{user})(o=%{tenant}))`;
- caches its WebAuthn user per tenant and uses only the passkeys of its relying party (see
  [Shared user backends](#shared-user-backends));
- logs the key `tenant`, and exposes `request.tenant` to Lua and `RequestSnapshot.Tenant` to native Go plugins.
  `request.redis_prefix` stays the global prefix.

### Brute-force protection

Network buckets, bans, verification leases, tolerations and the address-wide password history stay global. They
protect the client network, whatever tenant the request named.

Account state is tenant-qualified like the positive cache, so equal account names of different tenants never share
it: the account-scoped password history, the address set of an account, the repeating-wrong-password window of a
request without a username, and the pass-through login budget of account affinity. The default tenant keeps its
keys. See [Brute Force Protection](brute-force.md).

### Administrative requests

The administrative user flush and the OIDC session API act on all tenants unless the request names one: a flushed
account loses its tokens in every tenant, and the session listing merges the sessions of all tenants and labels each
with its `tenant`.

`DELETE /api/v1/cache/flush`, its `/async` variant and `POST /api/v1/bruteforce/list` accept an optional `tenant`
field, and the OIDC session routes `/api/v1/oidc/sessions/{user_id}[/{token}]` an optional `tenant` query parameter
(`default` names the implicit default tenant). An unknown tenant gets 400.

On a [pinned listener](#pinned-listeners) these requests always act on the pinned tenant only: the `tenant` field or
parameter is ignored and, when it names another tenant, logged at debug level. The result of the synchronous flush names
the tenant the flush applied to.

- A restricted cache flush removes only the tenant's account mappings and the accounts they map to, its positive-cache
  entries, its account brute-force state and its OIDC tokens. Network buckets and bans of the flushed addresses are
  global and are flushed as before.
- A restricted brute-force listing shows only the tenant's password-history addresses. Ban entries stay global.
- A restricted session request lists, deletes or flushes only the sessions of that tenant.

The network-based brute-force flush (`/api/v1/bruteforce/flush`) has no tenant field and acts network-wide on a
pinned listener as well. Pinning selects the tenant of requests; it does not limit what management credentials may
do. The [admin client](../guides/admin-client.md) exposes all of this as `--tenant`.

## Edge and authority

An edge with a [`remote` backend](database-backends/remote.md) forwards a named tenant to the authority as gRPC
metadata `x-nauthilus-tenant`. The default tenant is not sent, so single-tenant edges stay compatible with older
authorities.

The authority must define the same tenant names, and at least the backend orders and OIDC clients that the edge's
requests reference. TOTP enrollment and validation on the authority use the TOTP issuer and skew of the forwarded
tenant, so the authority also needs each tenant's `totp_issuer`. See [Split Identity Proxy](identity-proxy.md).

An authority that serves a single tenant can be pinned to it:

```yaml
runtime:
  servers:
    grpc:
      authority:
        enabled: true
        tenant: acme   # optional; every authority call belongs to acme
```

The pinned authority ignores the metadata of its callers, so edges of other tenants cannot reach another tenant's
state through it. The value must name `default` or a configured tenant and is validated even while the authority is
disabled. A pinned tenant that is missing at runtime fails the call with `FailedPrecondition`.

## Shared user backends

TOTP secrets, recovery codes and WebAuthn credentials live in the user backend (LDAP attributes, the Lua backend or a
native plugin's WebAuthn backend), not in a tenant. Tenants that list the same backend see the same stored factors
for a user.

### Passkeys

A passkey only works for the relying party it was registered for. Nauthilus therefore records the relying-party ID
with each credential (`rpId` in the stored JSON of LDAP and Lua backends, `rp_id` on the gRPC identity contract,
`RPID` in the native plugin API) and scopes every use to the relying party of the request tenant:

- Login and registration ceremonies offer and exclude only the user's passkeys of that relying party.
- WebAuthn counts as an available second factor only when the user holds such a passkey. A passkey registered for
  another tenant cannot sign in here, so it does not count here: a user whose only second factor is such a passkey
  signs in with the password alone, unless `require_mfa` applies, which leads them through enrollment for this tenant
  as usual.
- The self-service device list shows passkeys of other relying parties read-only, labelled with their `rp_id`, and
  refuses to rename or delete them. "Delete all" removes only the tenant's own passkeys.

Passkeys stored before Nauthilus recorded the relying party have no `rpId`. They count for every relying party, as
before, and are bound to the relying party of their next successful login. Every passkey login drops the cached
WebAuthn users of every tenant, so other tenants stop counting a newly bound passkey as their own at once.

A named tenant without a relying party (no `webauthn.rp_id` and no enabled OIDC issuer) owns no passkey: it offers no
WebAuthn factor, and its portal shows every stored passkey read-only.

### TOTP and recovery codes

Tenants that share a backend share TOTP secrets and recovery codes: a TOTP secret enrolled in one tenant's portal
works, and can be deleted, in the other, and generating recovery codes in one tenant replaces them for both. To keep
these factors apart, give a tenant its own backend, or with LDAP its own user entries selected through `%{tenant}`.

## Limitations

- Templates and languages are shared. Only links, the TOTP issuer and the WebAuthn display name are per tenant. Every
  IdP page names its tenant in `<meta name="idp-tenant">`, so scripts in customized templates can give each tenant its
  own look and feel. See [Templates](idp/templates.md).
- Management bearer tokens (backchannel, gRPC caller authentication) are validated by the default tenant's IdP.
- Custom hooks learn their tenant but keep the global configuration and Redis prefix. A hook that keeps per-tenant data
  must qualify it with `request.tenant` itself.
