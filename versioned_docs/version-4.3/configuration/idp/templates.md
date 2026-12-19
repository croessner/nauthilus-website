---
title: Identity Templates
description: Frontend template and asset configuration in config v2
keywords: [Identity, Templates, Frontend]
sidebar_position: 5
---

# Identity Templates

The browser-facing templates and static assets are configured through `identity.frontend`.

## Template Location

Use:

- `identity.frontend.assets.html_static_content_path`

to point Nauthilus at your template and static asset directory.

Language resource files are configured through:

- `identity.frontend.assets.language_resources`

## Related Frontend Settings

- `identity.frontend.enabled`
- `identity.frontend.localization.languages`
- `identity.frontend.localization.default_language`
- `identity.frontend.links.terms_of_service_url`
- `identity.frontend.links.privacy_policy_url`
- `identity.frontend.links.password_forgotten_url`
- `identity.frontend.security_headers.enabled`

## Customization

The recommended workflow is:

1. copy the shipped templates into your own directory
2. set `identity.frontend.assets.html_static_content_path`
3. keep your changes outside the application binary or container image

This keeps UI customization separate from runtime logic and matches the current config-v2 structure.

## Tenants

Templates, static assets and language resources are shared by all tenants. Only the frontend links, the TOTP issuer
and the WebAuthn display name are configured per tenant (see
[HTTP Listeners, Tenants, and Domains](../listeners-and-tenants.md#tenants)).

Every IdP page names its tenant in a meta tag next to the client name. The shipped `idp_header.html` renders:

```html
<meta content="{{ .IDPClientName }}" name="idp-client-name">
<meta content="{{ .Tenant }}" name="idp-tenant">
```

The value is the tenant name, or `default` for the default tenant. Keep both tags when you customize the header, so
scripts in your templates can give each tenant its own look and feel:

```html
<script nonce="{{ cspNonce . }}">
  const tenant = document.querySelector('meta[name="idp-tenant"]')?.content ?? 'default';
  document.documentElement.dataset.tenant = tenant;
</script>
<style>
  html[data-tenant="acme"] { --brand-color: #c2410c; }
</style>
```

The default Content Security Policy admits scripts only from the IdP itself or with the per-request nonce, so give
inline scripts the `nonce="{{ cspNonce . }}"` attribute as the shipped templates do.
