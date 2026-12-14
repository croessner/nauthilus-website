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
- **Master users on the self-service portal.** The MFA self-service portal now refuses master-user logins as an
  ordinary invalid login. Before, the password was verified and the login then failed with an internal error. OIDC and
  SAML master-user logins are unchanged. See [Master User](../configuration/auth-pipeline.md#master-user).

**Action:**

- Check `require_mfa` and `supported_mfa` of every OIDC client and SAML service provider for typos and duplicates
  before the update, for example with `nauthilus --config <file> --config-check` on the new release.
- Enable `passwordless_login` where you want the security-key login.

## API Access Log Level

The `HTTP request` access log line of every request below `/api/v1` (authentication API, management API, hooks) is
now a NOTICE record instead of INFO, whatever its status. Rate limits stay at WARN and handler errors at ERROR. Other
paths, including hook aliases from `http_alias_location`, stay at INFO. With `observability.log.level: notice` the API calls stay visible without the IdP, health and metrics access
lines. See [HTTP Access Log Levels](../configuration/server-configuration.md#http-access-log-levels).

**Action:** Log queries and alerts that select these lines by `level=INFO` must also match NOTICE.
`observability.log.notice_ignore_fields` now applies to them as well.

## Fixes

- **Master-user logins through the authentication API.** Since v3.0.0 a master-user login through the authentication
  API (HTTP or gRPC `Authenticate`, for example from Dovecot) failed with `Invalid login or password`, even with the
  correct master password. The relay-domain step of the environment, which runs whether or not the `relay_domains`
  control is enabled, switched the backend into the wrong lookup mode before the password check; it now only reads
  the login. IdP logins were not affected.
- **Master-user login after a mistyped master password.** A failed master-user login stored the master as the account
  of the formatted login name. A correct master-user login in the following minute then failed on the IdP with
  `Invalid login or password`. A failed master-user login no longer changes the account mapping, and a corrected
  mapping now also replaces the entry of the in-process account cache (`account_local_cache`) at once. The password
  history of such a failed attempt now belongs to the master account, whose password it checked.
- **Master users behind an identity proxy.** An edge that resolves a master-user login through the authority now
  keeps working with the target account: the authority's backend reference accepts the resolved account as well as
  the typed login. Before, every follow-up identity operation (MFA state, security keys) failed with "backend
  reference username mismatch", so a passwordless start with a master-user name answered HTTP 503.
- **Master users in later backends.** With several password backends, a master user that the first backend did not
  know was never found: the next backend looked up the target account with the master's password instead. Every
  backend now starts with the master lookup.
- **Master-user sessions on the self-service portal.** An OIDC or SAML session of a master-user login could open the
  MFA self-service portal of the target account and, after confirming with the master's factor, change the target's
  second factors. The portal now answers such a session with HTTP 403 and the page "Self-Service Not Available". See
  [Master User](../configuration/auth-pipeline.md#master-user).
- **`require_mfa` and master-user logins.** The factors a client requires are now checked on the master account,
  which proves MFA. Before, a master-user login was sent to enroll the missing factor on the target account. If the
  master lacks a required factor, the login now ends with "Authentication method unavailable".
- **Language switch on the portal login.** Switching the language on the self-service login page or its security-key
  page no longer ends the login with an error; the portal opens in the new language.
- **WebAuthn failure answers.** A backend that refuses to store a security key after registration or after a login
  no longer sends its error text to the browser; the browser gets a generic temporary error and the detail stays in
  the log. A registration response that does not parse or verify now gets the localized message "The security key
  could not be registered. Please try again." instead of the library's validation details. Registration failures the
  browser or user caused (rejected response, oversized body, expired ceremony) are logged at info instead of error.
- **WebAuthn failure metrics.** A rejected security key is counted once in `idp_mfa_operations_total` and logged once,
  with the method of its ceremony (`passwordless` or `webauthn`). Before, each failure was also counted and logged a
  second time as `webauthn`. A finish whose ceremony expired now logs `canonical WebAuthn ceremony unavailable`
  instead of `WebAuthn session data is missing`.
- **Portal login records.** The password login on the MFA self-service portal no longer writes a `flow_ref` into
  `logins`. Its account events never carried one, so the reference joined nothing.
- **GeoIP refresh failure logs.** Failed ASN routing and registry downloads now log which source failed and why,
  with bounded fields only: `error_class` (`timeout`, `transport`, `http_status`, `parse`, …), `source_index`,
  `source_host`, `source_followed` and `http_status`. Database and privacy source refreshes log `timeout`, `canceled`
  or `unavailable`. Before, every failure logged just `error_class=unavailable`. URL paths, queries and raw errors
  stay out of the log, because source URLs may carry license keys. An ASN download that fails and is retried logs a warning with `consecutive_failures` and `retry_in`;
  only the third consecutive failure is an error. Pods that start together often see one transient failure that
  recovers on the first retry; it no longer shows up as an error. A privacy source refresh that a stop or
  reconfiguration cancels is no longer logged as a failure.
- **Expired login pages.** Opening a login page whose session has expired (for example a bookmarked or autocompleted
  `/login/totp/de`) returned an empty HTTP 409 without a content type, which browsers such as Safari offered as a file
  download named after the language. Pages now answer by their kind:
  - The entries `/`, `/login`, `/login/<lang>` and the pages of the MFA self-service portal lead with a single
    redirect to a fresh portal login page, or to the portal itself when the browser is still signed in. A portal page
    opened by a browser that is not signed in does the same; before, it sent the user back to an application. If the
    login page that follows is lost again, for example because the browser does not keep the session cookie, it shows
    an explanation instead of a redirect loop.
  - A step of a login (password, passkey, TOTP, WebAuthn, recovery code, MFA selection, required MFA registration),
    and any login page whose link names an expired login, shows the page "Login Expired" instead: an application may
    have started that login, and only the application can start it again. The page says so and links to the portal
    login. It neither redirects nor opens a new login. A password form submitted after its login expired shows this
    page too; before, it claimed that the login page can only be reached through an OIDC or SAML flow.

  A store or backend failure behind a login step, or behind a logout, shows a retry page instead of discarding the step
  or reporting a logout that revoked nothing. Any other IdP page navigation that ended in an error status without a
  body, or failed unexpectedly, now shows a localized error page. Script requests still receive the bare status, and
  no OIDC or SAML login continues without its session.
- **TOTP in the self-service portal.** The "Register TOTP" button of the MFA self-service portal works again: it sets
  up TOTP and returns to the portal home. Before, it answered with an empty HTTP 409, which browsers offered as a
  file download, and set nothing up. If TOTP is the account's first factor, the portal asks for one code to confirm
  it before it shows the portal home again.
- **Translations.** The "Authentication method unavailable" page is now translated in every shipped language; ten
  languages showed it in English.
- **Denied consent.** A user who denies consent on the OIDC consent page now returns to the application with
  `error=access_denied`, its `state` and `iss`, as RFC 6749 section 4.1.2.1 requires. Before, the browser stayed on a
  plain-text page "Consent denied" (HTTP 403) and the application never learned of the refusal. Applications that
  handle authorization errors at their redirect URI need no change.
- **Declined MFA registration.** A user who cancels a registration the application requires now ends only that
  login, as with a denied consent, and the application learns of it: an OIDC client gets `error=access_denied` with
  `state` and `iss`, a SAML service provider gets a signed Response with the status `Responder`/`RequestDenied` and no
  assertion, and a device of the device authorization grant gets `access_denied` on its next poll. Before, the user
  was signed out of every application, the refusing application heard nothing, and a device kept polling until its
  code expired.
- **Untranslated page texts.** The logout progress page, the SAML redirect page, the denied device page and a few
  other labels showed English text in every language; they are now translated into all shipped languages.
- **Device authorization with MFA.** A device login of a client that requires or supports MFA now completes: after a
  required registration or a factor proof the browser returns to the login page, which authorizes the device. Before,
  the registration did not start (HTTP 409) and a finished factor proof answered HTTP 503.
- **Slow SAML logins.** A SAML login that took longer than 90 seconds from the service provider's request, for example
  with a factor proof or a required registration, failed with "Invalid SAML AuthnRequest". The request age is now
  checked when the login starts; the login itself may take as long as the flow lives (10 minutes). A new request older
  than 90 seconds is still refused.
- **Unused security-key endpoint removed.** `DELETE /mfa/webauthn`, which deleted all security keys of an account at
  once, is gone. The portal has not offered it since v2.0.0; single keys are still deleted on the security-key page
  (`DELETE /mfa/webauthn/device/{id}`).
