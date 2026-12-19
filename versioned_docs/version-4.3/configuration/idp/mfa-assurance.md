---
title: MFA Assurance Policy
description: Configure MFA enrollment, challenge selection, and assurance levels for OIDC and SAML
keywords: [Identity Provider, MFA, Assurance, Step-up, OIDC, SAML2]
sidebar_position: 1.5
---

# MFA Assurance Policy

Nauthilus separates MFA enrollment from the strength of the MFA proof used for the current browser session. This lets
an application require a registered factor, restrict the factors it offers, and require a minimum assurance level
without conflating those decisions.

## The Three Policy Axes

| Setting | Scope | Meaning |
| --- | --- | --- |
| `require_mfa` | OIDC client or SAML service provider | Enrollment policy: factors that must be registered before a successful protocol response is issued. |
| `supported_mfa` | OIDC client or SAML service provider | Challenge-offer policy: registered methods that may be shown for login, registration, or step-up. |
| `required_mfa_level` | OIDC client or SAML service provider | Assurance policy: minimum level of the fresh MFA proof in the browser session. |

The supported method names are:

- `recovery_codes`
- `totp`
- `webauthn`
- `passwordless`: a user-verified security-key proof, earned by a [passwordless login](#passwordless-login) or by a
  WebAuthn step-up that only the `passwordless` level satisfies, whose ceremony then requires user verification. It is valid in `supported_mfa` and `mfa_policy.levels`,
  not in `require_mfa`: enrollment stays `require_mfa: ["webauthn"]`.

Unknown and duplicate method names are rejected for static OIDC clients, SAML service providers, and the dynamic client
registration profile alike. Since passwordless login, this also applies to static clients and service providers that
an earlier release accepted with such entries.

These settings answer different questions. Having WebAuthn registered does not satisfy `required_mfa_level: 3` until
the user has actually completed a method whose effective level is at least 3. Conversely, a strong current proof does
not bypass a `require_mfa` enrollment requirement for another factor.

When `supported_mfa` is empty, all registered and available methods remain eligible. When both `require_mfa` and
`supported_mfa` are configured, every required method must also be supported; invalid combinations are rejected during
configuration validation.

`require_mfa` enforces registration of **every** listed method; it is not an either/or selection.

Dynamically registered OIDC clients use the same three settings from the operator-owned
`identity.oidc.dynamic_client_registration` profile. They apply to all dynamic clients, including already registered
ones. See [MFA Enrollment for Dynamic Clients](../../guides/oidc-dynamic-client-registration.md#mfa-enrollment-for-dynamic-clients).

## Default Assurance Levels

The built-in mapping is:

```yaml
identity:
  mfa_policy:
    levels:
      recovery_codes: 1
      totp: 2
      webauthn: 3
      passwordless: 4
```

You do not need to repeat this block to use the defaults. Configure `identity.mfa_policy.levels` only to change the
mapping.

Levels must be non-negative integers and the method name must be one of the four supported names. A custom mapping
keeps `passwordless: 4` unless it sets that method itself, also when it raises `webauthn` above it. `required_mfa_level:
4` leaves users without a security key no method. A client or service
provider with a positive `required_mfa_level` must allow at least one method whose effective level reaches the required
value; otherwise startup validation fails.

## Global and Local Policies

An OIDC client or SAML service provider can override individual method levels. Local entries merge over the global
mapping; omitted methods retain their global level.

```yaml
identity:
  mfa_policy:
    levels:
      recovery_codes: 1
      totp: 2
      webauthn: 3

  oidc:
    clients:
      - name: "Security Console"
        client_id: "security-console"
        client_secret: "change-me"
        redirect_uris:
          - "https://security.example.com/callback"
        scopes: ["openid", "profile"]
        grant_types: ["authorization_code"]
        token_endpoint_auth_method: "client_secret_basic"
        require_mfa: ["webauthn"]
        supported_mfa: ["webauthn"]
        required_mfa_level: 3

      - name: "Equal Rank Application"
        client_id: "equal-rank-app"
        client_secret: "change-me"
        redirect_uris:
          - "https://app.example.com/callback"
        scopes: ["openid", "profile"]
        grant_types: ["authorization_code"]
        token_endpoint_auth_method: "client_secret_basic"
        supported_mfa: ["totp", "webauthn"]
        required_mfa_level: 2
        mfa_policy:
          levels:
            webauthn: 2

  saml:
    service_providers:
      - name: "Operations Portal"
        entity_id: "https://ops.example.com/saml/metadata"
        acs_url: "https://ops.example.com/saml/acs"
        require_mfa: ["totp"]
        supported_mfa: ["totp", "webauthn"]
        required_mfa_level: 2
```

In this example, the Security Console requires an actual level-3 WebAuthn proof and requires WebAuthn enrollment. The
Equal Rank Application accepts either TOTP or WebAuthn because its local mapping ranks both at level 2. The SAML
Operations Portal requires TOTP enrollment but also permits a WebAuthn challenge.

## Browser SSO and Step-up

Nauthilus stores the completed MFA method, time, scope, and effective level with the browser session. On a later OIDC or
SAML request it evaluates the target application's effective policy:

1. Determine the registered methods allowed by `supported_mfa`.
2. If `required_mfa_level` is positive, require a fresh proof at or above that level. An existing proof counts only if
   its method is allowed by `supported_mfa`; `require_mfa` does not restrict which proof is accepted.
3. If the proof is missing or too weak, present an eligible MFA challenge. The challenge offers only registered methods
   that are allowed by `supported_mfa` and whose effective level, including local `mfa_policy.levels` overrides,
   reaches the required level. Weaker factors are hidden.
4. After assurance succeeds, enforce missing registrations from `require_mfa`.
5. Issue the OIDC or SAML response only after both gates succeed.

If no registered method of the user satisfies the policy, the browser shows an "Authentication method unavailable" page
with HTTP `409` that asks the user to contact the administrator. The page exposes no account or flow data; the server
logs a warning with the reason `no_eligible_mfa_method`.

If `required_mfa_level` is zero or omitted, it imposes no numeric assurance threshold. Compatibility behavior allows a
fresh MFA-backed browser session to satisfy ordinary SSO even when a previous application named different enrollment
methods. Explicit freshness checks for security-sensitive self-service mutations remain separate and can still require
a new step-up.

### Example: Visible Step-up

Suppose application A accepts TOTP at level 2 and application B requires level 3. A user who completed TOTP for A must
see another challenge before entering B. Merely having WebAuthn registered is not enough; the user must complete an
eligible level-3 method.

TOTP and recovery-code challenges share a per-identity budget of ten attempts in five minutes. See
[Code verification attempt budget](../../guides/mfa-self-service.md#code-verification-attempt-budget).

## Passkeys in Several Tenants

With several [tenants](../listeners-and-tenants.md#passkeys), a passkey counts as a registered WebAuthn factor only for
the relying party it was registered for. A passkey of another tenant's relying party is not an available second factor
here: a user whose only second factor is such a passkey signs in with the password alone, unless `require_mfa` applies,
which leads the user through enrollment for this tenant.

## Delayed First-factor Responses

An OIDC client or SAML service provider may use `delayed_response: true` to avoid revealing the first-factor result until
after MFA. Dynamically registered OIDC clients inherit the setting from
`identity.oidc.dynamic_client_registration.delayed_response`. This setting changes when the password result is disclosed. It does not change `supported_mfa`, enrollment
requirements, the level mapping, or the required assurance level.

## Passwordless Login

An OIDC client or SAML service provider with `passwordless_login: true` lets users sign in with only their account name
and a registered security key confirmed with its PIN or biometric. The login form shows **Sign in with a security key**;
the credentials are the ones registered as WebAuthn factor, no discoverable credential is needed.

```yaml
identity:
  mfa:
    webauthn:
      passwordless_login: false  # default for clients and service providers; the self-service portal follows it
  oidc:
    clients:
      - client_id: "webmail"
        passwordless_login: true
        supported_mfa: ["totp", "webauthn", "passwordless", "recovery_codes"]
```

- The setting is opt-in. Clients and service providers without their own `passwordless_login` inherit
  `identity.mfa.webauthn.passwordless_login`, a tenant sets its own default with
  `tenants.<name>.identity.webauthn.passwordless_login`, and dynamic clients follow
  `identity.oidc.dynamic_client_registration.passwordless_login`. The login of the
  [MFA self-service](../../guides/mfa-self-service.md) portal follows the effective default directly.
- The button appears only when the tenant has a WebAuthn relying party, the flow is no OIDC device verification, and
  the effective policy accepts `passwordless` at its required level: a set `supported_mfa` names `passwordless`, and
  its level is not below `required_mfa_level`. The configuration loads without this; the button is then simply
  missing.
- A successful login carries the method `passwordless` (level 4 by default), scoped to the client or service provider.
  Security-sensitive [MFA self-service](../../guides/mfa-self-service.md) changes still ask for their own step-up.
- A passwordless login to the self-service portal is scoped to self-service instead: the security key is the portal's
  entry confirmation, so the portal opens without a second prompt, and changes need no further step-up while the
  proof is fresh (ten minutes).
- **Use password instead** returns to the password form. After five rejected security keys the login falls back to the
  password form as well.
- Accounts that cannot sign in this way get the same pages and a decoy challenge that never succeeds. Answer times
  can still differ, as on the password path. An account can still be told apart when its security keys were
  registered without transport hints or with uncommon ones, announce different transports, or number more than
  three.
- Starts and security-key attempts are rate-limited per client IP and per instance. Failed attempts do not count
  toward the account's MFA attempt budget or brute-force buckets.
- In a split edge/authority deployment, authority-side policy sees passwordless identity lookups as ordinary MFA
  backend lookups.

## Validation Checklist

- Use only `recovery_codes`, `totp`, `webauthn`, and `passwordless` as policy keys and method names, and do not
  repeat a method; `require_mfa` accepts only `recovery_codes`, `totp`, and `webauthn`.
- Keep all levels and `required_mfa_level` values at or above zero.
- If `supported_mfa` is set, make `require_mfa` a subset of it.
- Ensure a positive required level is reachable by at least one supported method.
- Treat `require_mfa` as registration policy, not proof that the method was used in this session.
- Test transitions between applications with different levels, not only the initial login.

See [MFA Self-Service](../../guides/mfa-self-service.md) for the direct portal and mutation flows, and see
[OIDC](oidc.md) and [SAML](saml2.md) for protocol-specific client and service-provider examples.
