---
title: "Connect SyncBinder"
description: Let the calendar and contacts server SyncBinder ask Nauthilus for every login over gRPC
keywords: [SyncBinder, CalDAV, CardDAV, JMAP, calendar, contacts, gRPC, Nauthilus]
sidebar_position: 15
---

# Connect SyncBinder

[SyncBinder](https://syncbinder.de/) keeps calendars, tasks and contacts. It has no users of its own: Nauthilus checks
every login. SyncBinder names the entrance in the `protocol` of its request:

| A program uses | `protocol` in the request |
|---|---|
| CalDAV | `caldav` |
| CardDAV | `carddav` |
| JMAP for calendars and contacts | `jmap-groupware` |

The last one is not `jmap`, which belongs to the mail. A password can therefore open the calendars without opening the
mailbox. You need Nauthilus 4.4.0 or newer.

## 1. Open the gRPC listener

SyncBinder uses the typed [gRPC API](../grpc-api.md) on the authority listener. If you already
[connected SwitchPost and ShardPost](switchpost-shardpost.md), it is open. Otherwise:

```yaml
runtime:
  servers:
    grpc:
      authority:
        enabled: true
        address: "0.0.0.0:9444"
        tls:
          enabled: true
          cert: "/etc/nauthilus/tls/cert.pem"
          key: "/etc/nauthilus/tls/key.pem"
```

## 2. Give SyncBinder its own credential

```yaml
auth:
  backchannel:
    basic_auth:
      enabled: true
      users:
        - username: "syncbinder"
          password: "replace-with-a-long-random-secret"
          scopes:
            - "nauthilus:authenticate"
            - "nauthilus:lookup_identity"
```

Add `nauthilus:list_accounts` only if SyncBinder shall offer an
[address book with all people](https://syncbinder.de/handbook/directory/).

## 3. Answer for the calendar protocols

```yaml
auth:
  backends:
    ldap:
      search:
        - protocol: ["caldav", "carddav", "jmap-groupware"]
          cache_name: "groupware"
          base_dn: "ou=people,dc=example,dc=org"
          filter:
            user: "(|(uid=%L{user})(mail=%L{user}))"
          mapping:
            account_field: "uid"
            unique_user_id_field: "entryUUID"
            display_name_field: "cn"
          attribute: ["uid", "entryUUID", "cn", "mail"]
```

`unique_user_id_field` is required. All calendars of a person belong to its value, so choose an attribute that never
changes and is never given to somebody else, and decide before the first login. Programs that use JMAP for mail and
calendars together need the same attribute in both searches.

The [database backends](../configuration/database-backends/index.md) page explains the connection settings.

## 4. Point SyncBinder to Nauthilus

```yaml
# syncbinder.yaml, in the entry of your organization below tenants
login:
  nauthilus:
    endpoint: auth.example.org:9444
    tls:
      ca_file: /etc/syncbinder/tls/ca.pem
    user: syncbinder
    password_file: /etc/syncbinder/secrets/nauthilus
  passwords: [caldav, carddav, jmap]
```

## 5. Check it

`mail.example.org` stands for your SyncBinder server. `curl` asks for the password:

```bash
curl -u alice -X PROPFIND -H 'Depth: 0' -o /dev/null -w '%{http_code}\n' https://mail.example.org/caldav/
```

| Answer | Meaning |
|---|---|
| `207` | The login works. |
| `401` | Nauthilus refused. Look at the protocols and the filter of the search, then at the password. |
| `503` | Nauthilus did not answer, refused SyncBinder's own credential, or named no unique user ID. The log of SyncBinder says which. |

## A password for each device

Calendar programs usually store the password. With [app passwords](../configuration/app-passwords.md), each device gets
its own, which opens calendars and contacts only. Use the three protocols above for the area.

The [SyncBinder handbook](https://syncbinder.de/handbook/login/) continues with access tokens and the settings of
calendar programs.
