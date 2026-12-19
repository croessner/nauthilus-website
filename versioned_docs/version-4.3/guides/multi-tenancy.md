---
title: Hosting Several Tenants
description: Step-by-step guide for serving several identity tenants on their own domains from one Nauthilus deployment
keywords: [Guide, Multi-Tenancy, Tenants, Listeners, Domains, OIDC, SAML, WebAuthn, LDAP, Host dispatch]
sidebar_position: 44
---

# Hosting Several Tenants

This guide turns a single-identity Nauthilus deployment into a multi-tenant one, where each tenant has its own login
domain, OIDC issuer, clients, passkeys and backends. The example adds one named tenant next to the existing identity;
further tenants are added the same way, and Nauthilus sets no limit on their number. The guide explains the decisions
you make on the way and how to verify the result. The reference for every setting is [HTTP Listeners, Tenants, and Domains](../configuration/listeners-and-tenants.md).

## When tenants are the right tool

Use tenants when several organizations, brands or customers should log in through one Nauthilus deployment but must
look like separate identity providers to their applications:

- each needs its own OIDC issuer and clients, its own SAML entity, or its own passkey relying party;
- their users may share account names, and cached state must never leak between them;
- some of them use their own user directory, others share one.

Tenants are not a security boundary between mutually hostile operators. They share one process, one configuration, the
templates, the Lua and plugin code, and the network-wide brute-force protection. Run separate deployments when the
operators of the tenants must not trust each other.

## The example

The existing deployment serves `login.example.com` with the global `identity` section. That identity stays the
implicit tenant `default`, so nothing changes for its clients, tokens, sessions or Redis keys.

A new tenant `acme` gets:

- the login domain `login.acme.example` with the issuer `https://login.acme.example`;
- its own OIDC clients and signing key;
- its own LDAP directory `ldap(acme)` for its users;
- its own passkey relying party `login.acme.example`.

Every further tenant repeats the steps below with its own name, domains, identity and, if needed, backends.

```mermaid
flowchart LR
  B1["Browser\nlogin.example.com"] --> P["Reverse proxy\n(preserves Host)"]
  B2["Browser\nlogin.acme.example"] --> P
  P --> N["Nauthilus\npublic listener"]
  N -->|"Host: login.example.com"| D["tenant default\nidentity, ldap"]
  N -->|"Host: login.acme.example"| A["tenant acme\nidentity, ldap(acme)"]
  M["Mail servers, apps"] -->|"X-Nauthilus-Tenant or\nlistener tenant"| N
```

## Step 1: Prepare DNS and TLS

Point `login.acme.example` at the same reverse proxy or load balancer as `login.example.com`, and issue a certificate
for it. Nauthilus selects the tenant from the `Host` header, so one TLS terminator can serve both names; Nauthilus
itself can terminate TLS as well, with one certificate that covers both names.

## Step 2: Split the listeners

You can keep a single listener. Splitting them by role keeps metrics and profiling off the public address, and a
dedicated authentication listener pinned to a tenant saves the callers from sending a tenant header:

```yaml
runtime:
  servers:
    http:
      trusted_proxies: [10.0.0.0/8]
      listeners:
        public:
          address: "[::]:9443"
          roles: [idp, health]
          tls:
            enabled: true
            cert: /etc/nauthilus/tls/public.crt
            key: /etc/nauthilus/tls/public.key
            min_tls_version: "TLS1.3"
        auth:
          address: "10.0.0.5:9080"
          roles: [auth, health]
        auth-acme:
          address: "10.0.0.5:9081"
          roles: [auth]
          tenant: acme
        internal:
          address: "127.0.0.1:9090"
          roles: [metrics, pprof]
```

Once `listeners` is set, remove the top-level `runtime.servers.http.address` and `tls` block; each listener carries
its own. Listener changes need a restart.

`tenant: acme` pins the listener: every request on it belongs to `acme`, and a tenant header is ignored. Use
`default_tenant: acme` instead when callers of that listener may still choose another tenant per request. The two
keys are mutually exclusive.

## Step 3: Add the backend of the tenant

Every backend a tenant uses must exist in the global backend order. Add the directory of `acme` as a named LDAP pool
under `auth.backends.ldap.pools`, give it search definitions with `pool_name: acme` (see
[LDAP](../configuration/database-backends/ldap.md)), and give the tenant its own order:

```yaml
auth:
  backends:
    order: [cache, ldap, ldap(acme)]
    ldap:
      pools:
        acme:
          server_uri: ["ldaps://ldap.acme.example:636"]
          bind_dn: "cn=nauthilus,dc=acme,dc=example"
          bind_pw: "${ACME_LDAP_BIND_PW}"
      search:
        - protocol: [default, idp, imap, smtp]
          cache_name: acme
          pool_name: acme
          base_dn: "ou=people,dc=acme,dc=example"
          filter:
            user: "(&(objectClass=inetOrgPerson)(uid=%L{user}))"
          mapping:
            account_field: uid

tenants:
  acme:
    auth:
      backends:
        order: [cache, ldap(acme)]
```

The `tenants.acme` block above is a fragment; Step 4 completes it with the domains and the identity of the tenant.

The default tenant walks the global order. Remove `ldap(acme)` from the global order if `default` must never see
`acme` users; keep it only when the default tenant should find them too.

### Alternative: one shared directory

When both tenants live in one directory, keep a single pool and let the LDAP search select the tenant's entries
through the macro `%{tenant}` (`default` for the default tenant):

```yaml
filter:
  user: "(&(objectClass=inetOrgPerson)(uid=%L{user})(o=%{tenant}))"
```

The macro works in every LDAP filter and modify target, see [Macros](../configuration/database-backends/macros.md).
Lua backends receive the tenant as `request.tenant` and native Go plugins as `RequestSnapshot.Tenant`.

Shared users also share their stored second factors: a TOTP secret or recovery codes enrolled in one tenant work in
the other. Read [Shared user backends](../configuration/listeners-and-tenants.md#shared-user-backends) before you
decide.

## Step 4: Give the tenant its identity

Generate a signing key for the tenant. Automatic rotation creates RSA-3072 keys; the generator prints 4096-bit keys by
default:

```sh
nauthilus --gen-oidc-key > /etc/nauthilus/keys/acme-oidc.pem
```

Then add the identity of the tenant:

```yaml
tenants:
  acme:
    domains: [login.acme.example]
    identity:
      oidc:
        issuer: https://login.acme.example
        signing_keys:
          - id: acme-2026
            key_file: /etc/nauthilus/keys/acme-oidc.pem
            algorithm: RS256
            active: true
        clients:
          - name: ACME Webmail
            client_id: acme-webmail
            client_secret: "${ACME_WEBMAIL_SECRET}"
            redirect_uris: [https://mail.acme.example/oidc/callback]
            scopes: [openid, profile, email]
      webauthn:
        rp_id: login.acme.example
        rp_display_name: ACME
      totp_issuer: ACME
      links:
        terms_of_service_url: https://acme.example/terms
        privacy_policy_url: https://acme.example/privacy
        password_forgotten_url: https://acme.example/password-reset
    auth:
      backends:
        order: [cache, ldap(acme)]
```

What the tenant inherits and what it does not:

- It inherits the protocol settings of the global `identity` section: token lifetimes, scopes, consent and MFA policy,
  the authenticator settings of WebAuthn.
- It never inherits the global issuer, clients, signing keys or SAML service providers. Add a `saml` block when the
  tenant needs SAML.
- A `links` block replaces all three global links, so list every link the tenant shows; an omitted one stays empty.
- Hosts that no tenant lists are served as the default tenant. Add `tenancy.strict_hosts: true` to answer their IdP
  routes with `421 Misdirected Request` instead. The default tenant keeps its own hosts, such as the host of its
  issuer (`login.example.com`), and health and authentication routes stay reachable under any `Host`, see [Host dispatch](../configuration/listeners-and-tenants.md#host-dispatch).

Tenant changes need a restart.

## Step 5: Configure the reverse proxy

IdP listeners select the tenant by the `Host` header only. `X-Forwarded-Host` is never used for this, so the proxy must
pass the original `Host`:

```nginx
server {
    listen 443 ssl;
    server_name login.example.com login.acme.example;

    location / {
        proxy_pass https://nauthilus_public;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Each login domain gets its own host-only cookies, so a browser session never crosses tenant domains.

## Step 6: Tell authentication callers the tenant

Mail servers and other callers of `/api/v1/auth/*` get their tenant in one of three ways:

- **Pinned listener:** point them at a listener with `tenant`, as `auth-acme` above. Nothing changes on the caller,
  and a caller cannot reach another tenant through it.
- **Per request:** send the header `X-Nauthilus-Tenant: acme` (rename it with `auth.request.headers.tenant`).
- **Listener default:** a listener with `default_tenant` uses that tenant when the request names none.

Without any of them, a request belongs to `default`. An unknown tenant gets 400. The same applies to the MFA
backchannel `/api/v1/mfa-backchannel/*`. Custom hooks ignore the header and use the listener tenant.

## Step 7: Passkeys across tenants

Each tenant with an `rp_id` is its own WebAuthn relying party. A passkey registered in one tenant does not work in
another, and Nauthilus does not count it as a second factor there: a user whose only second factor is a passkey of
another tenant signs in with the password, unless `require_mfa` applies, which leads them through enrollment for this
tenant. The self-service portal shows such passkeys read-only.

When one relying party should cover login hosts on different registrable domains, list them as
`related_origins` and make sure the `rp_id` host serves `/.well-known/webauthn` from the tenant, see
[Related origins](../configuration/listeners-and-tenants.md#related-origins).

## Step 8: Give each tenant its own look

Templates and translations are shared. Every IdP page names its tenant in a meta tag, so a customized template can
switch styles with a few lines of JavaScript:

```html
<script nonce="{{ cspNonce . }}">
  const tenant = document.querySelector('meta[name="idp-tenant"]')?.content ?? 'default';
  document.documentElement.dataset.tenant = tenant;
</script>
<style>
  html[data-tenant="acme"] { --brand-color: #c2410c; }
</style>
```

The default Content Security Policy allows inline scripts only with the request nonce, hence the `nonce` attribute.
See [Templates](../configuration/idp/templates.md) for the available meta tags.

## Step 9: Verify

Check that each domain answers as its own issuer:

```sh
curl -s https://login.example.com/.well-known/openid-configuration | jq -r .issuer
curl -s https://login.acme.example/.well-known/openid-configuration | jq -r .issuer
```

Check how an unknown host is treated. Without `strict_hosts` it gets the global issuer; with `strict_hosts: true` it
gets 421, while its health route still answers:

```sh
curl -s -o /dev/null -w '%{http_code}\n' -H 'Host: unknown.example' https://login.example.com/.well-known/openid-configuration
curl -s -o /dev/null -w '%{http_code}\n' -H 'Host: unknown.example' https://login.example.com/healthz
```

Check an authentication request in the tenant, once by header and once on the pinned listener (the log line carries
`tenant=acme`):

```sh
curl -s -H 'X-Nauthilus-Tenant: acme' -H 'Auth-User: alice' -H 'Auth-Pass: secret' \
  -H 'Auth-Protocol: imap' -H 'Client-IP: 192.0.2.10' http://10.0.0.5:9080/api/v1/auth/header
curl -s -H 'Auth-User: alice' -H 'Auth-Pass: secret' \
  -H 'Auth-Protocol: imap' -H 'Client-IP: 192.0.2.10' http://10.0.0.5:9081/api/v1/auth/header
```

Administrative actions accept a tenant, too. Without it, the cache, brute-force and session commands act on every
tenant, while `mfa webauthn` uses the tenant of the listener it reaches. On a pinned listener all of them act on the
pinned tenant only, whatever `--tenant` says:

```sh
python3 contrib/client/nauthilus-admin.py cache flush alice --tenant acme
python3 contrib/client/nauthilus-admin.py bruteforce list --account alice --tenant acme
python3 contrib/client/nauthilus-admin.py oidc sessions list alice --tenant acme
python3 contrib/client/nauthilus-admin.py mfa webauthn list alice --tenant acme
```

See the [admin client guide](admin-client.md).

## Edge and authority deployments

With a [distributed identity proxy](distributed-identity-proxy.md), configure the tenants on the edges and on the
authority. The edge forwards a named tenant as gRPC metadata `x-nauthilus-tenant`; the authority must know the same
tenant names, the backend orders and OIDC clients the edge's requests reference, and each tenant's `totp_issuer`.

An authority that serves only one tenant can be pinned with `runtime.servers.grpc.authority.tenant`. It then ignores
the tenant metadata of every edge, see
[Edge and authority](../configuration/listeners-and-tenants.md#edge-and-authority).

## What stays shared

Plan for these on purpose:

- **Brute-force protection of networks:** buckets, bans and the address-wide password history protect a client
  network for all tenants. Account-level state is kept per tenant.
- **Stored second factors in a shared backend:** TOTP secrets and recovery codes are stored per user, not per tenant.
- **Templates, translations, Lua scripts, plugins and hooks:** custom hooks learn their tenant but keep the global
  configuration and Redis prefix.
- **Management tokens:** backchannel and gRPC caller bearer tokens are validated by the default tenant's IdP. A
  pinned listener restricts the tenant of administrative requests, not what a management credential may do; the
  network-wide brute-force flush stays network-wide.

## Checklist

- [ ] Every login domain is listed under exactly one tenant, and DNS and TLS cover it.
- [ ] The reverse proxy passes the original `Host` header.
- [ ] `tenancy.strict_hosts: true` is set if hosts that no tenant lists must not reach the IdP.
- [ ] Each tenant has its own issuer, signing key and clients; issuers and SAML entity IDs are unique.
- [ ] Each tenant backend order lists only backends from the global order.
- [ ] Shared directories select the tenant through `%{tenant}`, or the shared second factors are accepted.
- [ ] Authentication callers reach a pinned listener, send `X-Nauthilus-Tenant`, or rely on a listener
      `default_tenant`.
- [ ] Edges and the authority define the same tenants.
