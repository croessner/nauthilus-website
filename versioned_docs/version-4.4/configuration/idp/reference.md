---
sidebar_position: 4
description: Current identity section reference
keywords: [Identity Provider, Configuration Reference, OIDC, SAML2, WebAuthn]
---

# Identity Reference

The current identity tree is:

```yaml
identity:
  session:
    remember_me_ttl: duration
  frontend:
    enabled: bool
    encryption_secret: string
    assets:
      html_static_content_path: string
      language_resources: string
    localization:
      languages: [string]
      default_language: string
    links:
      terms_of_service_url: string
      privacy_policy_url: string
      password_forgotten_url: string
    security_headers:
      enabled: bool
  mfa:
    totp:
      issuer: string
      skew: int
    webauthn:
      rp_display_name: string
      rp_id: string
      rp_origins: [string]
      related_origins: [string]
      authenticator_attachment: string
      resident_key: string
      user_verification: string
      passwordless_login: bool
  mfa_policy:
    levels:
      recovery_codes: int
      totp: int
      webauthn: int
      passwordless: int
  oidc: { ... }
  saml: { ... }
```

The global `identity` section is the implicit tenant `default`. Named tenants under `tenants.<name>.identity` override
`oidc` (issuer, clients, signing keys, `enabled`), `saml`, `webauthn`, `totp_issuer` and `links`, and inherit the
protocol settings. See [HTTP Listeners, Tenants, and Domains](../listeners-and-tenants.md#tenants).

## Important Migrations

| Old path | Current path |
|---|---|
| `idp.remember_me_ttl` | `identity.session.remember_me_ttl` |
| `server.frontend.enabled` | `identity.frontend.enabled` |
| `server.frontend.html_static_content_path` | `identity.frontend.assets.html_static_content_path` |
| `server.frontend.language_resources` | `identity.frontend.assets.language_resources` |
| `server.frontend.languages` | `identity.frontend.localization.languages` |
| `server.frontend.default_language` | `identity.frontend.localization.default_language` |
| `server.frontend.totp_issuer` | `identity.mfa.totp.issuer` |
| `server.frontend.totp_skew` | `identity.mfa.totp.skew` |
| `idp.webauthn` | `identity.mfa.webauthn` |
| `idp.oidc` | `identity.oidc` |
| `idp.saml2` | `identity.saml` |

## WebAuthn

`identity.mfa.webauthn` controls the Relying Party configuration used during registration and login ceremonies.

| Field | Meaning |
| --- | --- |
| `rp_display_name` | Relying-party name shown by the browser and authenticator. |
| `rp_id` | Relying-party ID. A passkey works only for the relying party it was registered for. |
| `rp_origins` | Origins that may run ceremonies for this relying party. |
| `related_origins` | Additional origins on other registrable domains, announced through WebAuthn Related Origin Requests. |
| `authenticator_attachment` | `platform` or `cross-platform`. |
| `resident_key` | `discouraged`, `preferred`, or `required`. |
| `user_verification` | `discouraged`, `preferred`, or `required`. |
| `passwordless_login` | Default `false`. Default for OIDC clients and SAML service providers without their own `passwordless_login`, and the setting of the MFA self-service portal; see [Passwordless Login](mfa-assurance.md#passwordless-login). |

### Related Origins

A passkey is bound to its `rp_id`. Login hosts below that domain can use it directly; hosts on other registrable
domains need [WebAuthn Related Origin Requests](https://passkeys.dev/docs/advanced/related-origins/). List them in
`related_origins`:

```yaml
identity:
  mfa:
    webauthn:
      rp_id: example.com
      rp_origins: [https://login.example.com]
      related_origins: [https://login.example.net, https://login.example.org]
```

- Entries are bare `https` origins (`http` in developer mode only) without path or trailing slash, each listed once.
- Related origins need a relying party, so `rp_id` must be set.
- The relying party accepts both `rp_origins` and `related_origins`.
- When related origins are configured, every IdP listener serves `GET /.well-known/webauthn` with
  `{"origins": [...]}`, listing all accepted origins of the tenant its `Host` header selects.
- Browsers fetch this document from `https://<rp_id>/.well-known/webauthn`. That host must reach the Nauthilus IdP,
  either as an IdP domain itself or through a web server that proxies this one path with the `Host` header of an IdP
  domain.
- Browsers honor at most five distinct registrable domains; Nauthilus does not check this limit.

Named tenants have their own relying party and never inherit the global `related_origins`. See
[WebAuthn](../listeners-and-tenants.md#webauthn) for the tenant rules.

## MFA Assurance

`identity.mfa_policy.levels` defines the global method-to-assurance mapping. The built-in levels are
`recovery_codes: 1`, `totp: 2`, `webauthn: 3`, and `passwordless: 4`.

OIDC clients and SAML service providers support these related fields:

| Field | Meaning |
| --- | --- |
| `require_mfa` | Methods that must be registered before issuing a successful response. |
| `supported_mfa` | Methods eligible for challenges and registration. An empty list permits all available methods. |
| `required_mfa_level` | Minimum level of the fresh MFA proof for browser SSO. |
| `mfa_policy.levels` | Per-client or per-service-provider overrides merged over the global mapping. |
| `passwordless_login` | Offers the security-key login without a password; unset inherits `identity.mfa.webauthn.passwordless_login`. |

See [MFA Assurance Policy](mfa-assurance.md) for evaluation order, validation, and examples.

## Frontend Encryption Secret

`identity.frontend.encryption_secret` authenticates and encrypts the browser session cookie. It is required when the
frontend is enabled and must be at least 32 bytes long; multibyte characters count with their encoded length.
Configuration validation and `--config-check` reject a shorter value, and since 4.2.1 a server whose enabled frontend
and IdP cannot be built does not start. Changing the value invalidates existing browser session cookies.

## Frontend Assets

Use `identity.frontend.assets` for template and language-resource paths.

## OIDC and SAML

Selected OIDC keys that are easy to miss:

| Path | Default | Meaning |
| --- | --- | --- |
| `identity.oidc.clients[].allow_backchannel_introspection` | `false` | Lets a static confidential client introspect other clients' `nauthilus:backchannel` service tokens. See [Token Introspection Authorization](oidc.md#token-introspection-authorization). |
| `identity.oidc.clients[].token_introspection.resources` | `[]` | RFC 8707 resource indicators owned by a static confidential resource-server client. See [Resource Servers and Resource Indicators](oidc.md#resource-servers-and-resource-indicators). |
| `identity.oidc.clients[].token_introspection.clients` | `[]` | Static clients whose plain user access tokens the resource server may introspect and which may request its resources. |
| `identity.oidc.clients[].token_introspection.dynamic_client_profiles` | `[]` | Dynamic client registration profiles (`mail-client-v1`, `open-client-v1`) treated like `clients`. |
| `identity.oidc.clients[].token_introspection.reads` | `[]` | Resources of other clients whose user access tokens this client may introspect as well. Since 4.4.0. |
| `identity.oidc.clients[].token_introspection.published` | `[]` | Own resources that the provider metadata names in `protected_resources`. Since 4.4.0. |
| `identity.oidc.dynamic_client_registration.access_token_type` | `opaque` | `opaque` or `jwt` access tokens for dynamic clients. |
| `identity.oidc.dynamic_client_registration.skip_consent` | `false` | Waives the consent page for all dynamic clients; `prompt=consent` still forces it. |
| `identity.oidc.dynamic_client_registration.delayed_response` | `false` | Delayed login-failure presentation for all dynamic clients, like the per-client option of static clients. |
| `identity.oidc.dynamic_client_registration.passwordless_login` | inherited | Security-key login without a password for all dynamic clients. See [Passwordless Login](mfa-assurance.md#passwordless-login). |
| `identity.oidc.dynamic_client_registration.require_mfa` | `[]` | MFA methods every dynamic client user must have registered before authorization. |
| `identity.oidc.dynamic_client_registration.supported_mfa` | `[]` | MFA methods usable by dynamic clients; empty permits all. |
| `identity.oidc.dynamic_client_registration.default_scopes` | `[]` | Scopes registered when a client omits both `scope` and `grant_types`. |
| `identity.oidc.dynamic_client_registration.implied_scopes` | `[]` | Registered scopes added to every authorization of a dynamic client. |
| `identity.oidc.dynamic_client_registration.id_token_claims.mappings` | `[]` | ID-token claim mappings applied to all dynamic clients. |
| `identity.oidc.dynamic_client_registration.access_token_claims.mappings` | `[]` | Access-token claim mappings applied to all dynamic clients. |
| `identity.oidc.hosted_resources[].resource` | required | Resource indicator and token audience of a protected resource that Nauthilus serves itself, such as the read-only MCP support endpoint. See [Hosted Resources](oidc.md#hosted-resources). |
| `identity.oidc.hosted_resources[].scopes` | required | Support scopes the resource gates: `nauthilus:history_read`, `nauthilus:history_detail`, `nauthilus:operations_read`. |
| `identity.oidc.hosted_resources[].static_clients` | required | The only static clients admitted to the resource; dynamically registered clients never are. |
| `identity.oidc.hosted_resources[].user_right.from` | required | `groups` or `group_dns`, evaluated at authorization from a fresh backend lookup. |
| `identity.oidc.hosted_resources[].user_right.any_of` | required | Directory groups that entitle a user. |
| `identity.oidc.hosted_resources[].max_authentication_age` | `12h` | Forces a new login at authorization and refuses code exchange and refresh after this login age; `5m` to `720h`. |
| `identity.oidc.hosted_resources[].max_access_token_lifetime` | `15m` | Access-token lifetime ceiling for the resource; `1m` to `1h`. |

See:

- [HTTP Listeners, Tenants, and Domains](../listeners-and-tenants.md)
- [MFA Assurance Policy](mfa-assurance.md)
- [OIDC](oidc.md)
- [Operating OIDC Dynamic Client Registration](../../guides/oidc-dynamic-client-registration.md)
- [Read-only Support Access over MCP](../../guides/support-mcp-access.md)
- [SAML](saml2.md)
