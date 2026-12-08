---
sidebar_position: 1
description: Identity configuration in config v2
keywords: [Identity Provider, OIDC, SAML2, MFA]
---

# Identity

Browser-facing identity settings now live entirely below `identity`.

## Main Structure

```yaml
identity:
  session: {}
  frontend: {}
  mfa: {}
  mfa_policy: {}
  oidc: {}
  saml: {}
```

This replaces the older split where IdP-related options were spread across `idp` and `server.frontend`.

## Sections

- `identity.session`: remember-me/session behavior
- `identity.frontend`: templates, assets, links, localization, security headers
- `identity.mfa`: TOTP and WebAuthn settings, including WebAuthn related origins
- `identity.mfa_policy`: global mapping from MFA methods to assurance levels
- `identity.oidc`: native OpenID Connect provider, including hosted resources such as the read-only MCP support
  endpoint
- `identity.saml`: native SAML IdP

## Tenants

The global `identity` section is the implicit tenant `default`. One process can host further identity tenants under
`tenants.<name>`, each bound to its own domains with its own OIDC issuer, clients and signing keys, SAML entity,
WebAuthn relying party, TOTP issuer and frontend links. Named tenants inherit the protocol settings of `identity`, such
as token lifetimes, scopes and MFA policy, but never its issuer, clients, signing keys or SAML service providers.
IdP listeners select the tenant by the `Host` header. A deployment without `tenants` behaves as before.

See [HTTP Listeners, Tenants, and Domains](../listeners-and-tenants.md) and
[Hosting Several Tenants](../../guides/multi-tenancy.md).

## Example

```yaml
identity:
  session:
    remember_me_ttl: 720h
  frontend:
    enabled: true
    assets:
      html_static_content_path: "/etc/nauthilus/static"
      language_resources: "/etc/nauthilus/resources"
    localization:
      languages:
        - "en"
        - "de"
      default_language: "en"
    links:
      terms_of_service_url: "https://example.com/tos"
      privacy_policy_url: "https://example.com/privacy"
      password_forgotten_url: "https://example.com/forgot-password"
  mfa:
    totp:
      issuer: "Nauthilus"
      skew: 1
    webauthn:
      rp_display_name: "Nauthilus"
      rp_id: "idp.example.com"
      rp_origins:
        - "https://idp.example.com"
  mfa_policy:
    levels:
      recovery_codes: 1
      totp: 2
      webauthn: 3
  oidc:
    enabled: true
    issuer: "https://idp.example.com"
  saml:
    enabled: true
    entity_id: "https://idp.example.com/saml"
```

## Related Pages

- [HTTP Listeners, Tenants, and Domains](../listeners-and-tenants.md)
- [MFA Assurance Policy](mfa-assurance.md)
- [OIDC](oidc.md)
- [Hosted Resources](oidc.md#hosted-resources)
- [Read-only Support Access over MCP](../../guides/support-mcp-access.md)
- [SAML](saml2.md)
- [Reference](reference.md)
- [Templates](templates.md)
