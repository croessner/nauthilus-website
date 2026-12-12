---
title: Upcoming Release
description: Changes on the Nauthilus development branch that the next release will contain, starting with passwordless login
keywords: [Release Notes, Nauthilus, Upcoming, Passwordless, Passkey, WebAuthn, Security Key, MFA]
sidebar_position: -7
---

# Upcoming Release

:::info Not released yet
This page collects changes on the `features` branch that no tag contains yet. The version number and the complete
list of changes follow with the release; until then, entries may still change.
:::

## Passwordless Login with a Security Key

Users can sign in with a security key or passkey instead of the password. They enter the username, then confirm the
login on the key with user verification (PIN or biometrics). The password login stays unchanged and remains the
fallback through **Use password instead**. Usernameless login with discoverable credentials is not part of this
change.

- **Opt-in.** `identity.mfa.webauthn.passwordless_login` (default `false`) sets the default. OIDC clients and SAML
  service providers can override it with their own `passwordless_login`, and dynamic clients inherit
  `identity.oidc.dynamic_client_registration.passwordless_login`. An update changes nothing until you enable it.
- **MFA self-service portal.** The portal login follows the identity default (or the tenant's default) and has no
  option of its own. A key login there counts as the fresh confirmation for self-service changes, so the portal opens
  without a second key prompt.
- **Assurance method `passwordless`.** A user-verified key login earns the new method `passwordless`, default level
  `4`. It is valid in `supported_mfa` and `mfa_policy.levels`, but not in `require_mfa`; require `webauthn` to enforce
  a security key. A `passwordless` assurance also satisfies a `supported_mfa` list that names `webauthn`.
- **Account privacy.** Unknown accounts and accounts without a usable key get a decoy ceremony of the same shape, and
  the allow list is padded to three entries, so the start does not reveal whether an account exists or has keys.
- **Limits.** The start is limited per client IP, and one login allows five failed key attempts. Key attempts do not
  count into the account-wide MFA budget or the brute-force buckets, so nobody can lock a user out by knowing the
  username.

See [Passwordless Login](../configuration/idp/mfa-assurance.md#passwordless-login) and
[MFA Self-Service](../guides/mfa-self-service.md).

### Upgrade effects

- **Stricter MFA method lists.** `require_mfa` and `supported_mfa` of global OIDC clients and SAML service providers
  now reject unknown and duplicate method names. Before, these lists were not checked per entry. A configuration with
  such an entry no longer loads.
- **`require_mfa` and `passwordless`.** `passwordless` in a `require_mfa` list is rejected with a hint to require
  `webauthn` instead.

**Action:**

- Check `require_mfa` and `supported_mfa` of every OIDC client and SAML service provider for typos and duplicates
  before the update, for example with `nauthilus --config <file> --config-check` on the new release.
- Enable `passwordless_login` where you want the security-key login.
