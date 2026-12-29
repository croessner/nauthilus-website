---
title: App Passwords
description: Let users create a separate password for each mail program and device
keywords: [Configuration, App Passwords, MFA, Self-Service, LDAP, Management API]
sidebar_position: 6
---

# App Passwords

Available since Nauthilus 4.3.5.

Many mail and calendar programs cannot ask for a second factor. With app passwords, each of them gets a random password
of its own. The main password is no longer stored on devices, and a lost phone costs one app password, not all of them.

An app password looks like `nap-` followed by 25 characters, five of them a checksum. Nauthilus recognizes it by this
form. Every other password takes the usual path, also one that merely starts with `nap-`. App passwords never open the
browser login of the identity provider and are refused for master-user logins.

## Configuration

```yaml
auth:
  app_passwords:
    enabled: true
    max_per_account: 20
    max_lifetime: 0s
    areas:
      - name: mail
        label: "Mail"
        protocols: [imap, imaps, sieve, submission, smtps]
      - name: calendar
        label: "Calendars and contacts"
        protocols: [caldav, carddav]
```

| Key | Meaning |
|-----|---------|
| `enabled` | Switches the feature on. Default: `false`. |
| `max_per_account` | Largest number of app passwords per account, 1 to 100. Default: `20`. |
| `max_lifetime` | Longest validity, at least `1h`. `0s`, the default, needs no expiry; users may still set a date. |
| `areas` | What users can choose. An app password works only for the protocols of its areas. |

An area must not contain the protocols `idp`, `oidc`, `saml` or `account-provider`. You can add protocols to an area
later; existing app passwords then work for them as well.

### LDAP

Load `nauthilusAppPassword` and `nauthilusAppPasswordAccount` from `contrib/ldap/nauthilus.schema` or `nauthilus.ldif`.
Then extend the search that serves protocol `idp` and every search that serves a protocol of an area:

```yaml
auth:
  backends:
    ldap:
      search:
        - protocol: [imap, imaps]
          filter:
            app_password: "(!(pwdAccountLockedTime=000001010000Z))"
          mapping:
            app_password_field: nauthilusAppPassword
            app_password_object_class: nauthilusAppPasswordAccount
```

:::warning Locked accounts
A login with an app password does not bind to the directory, so a lock that shows only in the bind has no effect. The
filter `app_password` replaces it: an entry that does not match cannot log in. It is mandatory. Write the condition that
means "not locked" in your directory, and test it with a locked account. After an unlock, a login can fail until
`negative_cache_ttl` has passed.
:::

Only the bind identity of Nauthilus may read and write the attribute. In particular, users must not write it, because
that would bypass the second factor:

```text
olcAccess: {0}to attrs=nauthilusAppPassword
  by dn.exact="cn=nauthilus,dc=example,dc=org" write
  by * none
```

### Lua and Go plugins

A Lua backend script defines `nauthilus_backend_get_app_passwords`, `nauthilus_backend_add_app_password` and
`nauthilus_backend_delete_app_password`; the bundled `backend.lua` shows all three with an SQL table. A Go plugin
implements the optional interface `AppPasswordBackend`. For a login, both must return records only if the account may log
in.

### Split deployment

The authority stores the records and checks the logins. An edge needs the same `app_passwords` section to offer the
management, `app_password_read` and `app_password_write` in `allowed_operations`, and the scopes
`nauthilus:app_password_read` and `nauthilus:app_password_write` for its service token.

Upgrade the authority first, then change the edge configuration, then upgrade the edges. Create app passwords only after
every edge runs 4.3.5, because an older edge caches them like normal passwords.

## Several protocols in one check

Since 4.4.0, a proxy in front of several products can ask with one password for all of them. It names the protocols of
the other products in `further_protocols`, at most eight, next to `protocol`. The check succeeds if the password is good
for at least one of them, and `accepted_protocols` lists which ones. This works for the main password as well.

```bash
curl https://auth.example.org/api/v1/auth/json \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"username": "alice@example.org", "password": "…", "protocol": "jmap", "further_protocols": ["caldav", "carddav"]}'
```

- The first named protocol for which the password is good decides the login. Brute-force protection, policy and history
  see one attempt with that protocol. Name every protocol of the products in the brute-force settings.
- A further protocol is accepted only if it finds the same account with the same unique user ID. A backend without that
  ID never yields more than one accepted protocol.
- A policy rule that refuses a further protocol only at the authentication is not asked. Refuse a protocol for an
  account through its search, or through a rule that also holds for lookups.
- `no_store` tells the caller not to keep a successful answer. It is set for app passwords, because they can be revoked
  at any time.
- Every named protocol costs one more lookup, and one more search for an app password. A lookup that fails for the
  moment makes the whole check a temporary failure.

An edge with the `remote` backend cannot look up app passwords for several protocols; there they work for the first
named protocol only. Ask the authority directly instead.

## Self-service

The page `/mfa/app-passwords` is linked from the self-service portal. Users name the device, choose the areas and may set
an end date. The password appears once. Creating and deleting need a second factor that is registered and was used
recently; without one, the page explains how to set it up.

## Administration

| Request | Scope | Purpose |
|---------|-------|---------|
| `POST /api/v1/app-passwords/list` | `nauthilus:app_password_read` | List the app passwords of an account |
| `POST /api/v1/app-passwords` | `nauthilus:app_password_write` | Create one; the answer contains it once |
| `DELETE /api/v1/app-passwords` | `nauthilus:app_password_write` | Delete one by `id`, or all with `"all": true` |

`nauthilus:admin` includes both scopes. Whoever may write can create a password and log in as that user in the chosen
areas, so give out this scope sparingly.

:::warning Password resets
Changing the main password does not revoke app passwords. If you reset a password because an account was taken over, also
delete its app passwords:

```bash
curl -X DELETE https://auth.example.org/api/v1/app-passwords \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"username": "alice@example.org", "all": true}'
```
:::

## Load

Logins with app passwords are not cached, so a deleted one stops working at once. Each login costs at least two LDAP
searches. Size the lookup pool accordingly.
