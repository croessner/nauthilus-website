---
title: "Connect SwitchPost and ShardPost"
description: Let the mail transfer agent SwitchPost and the mailbox server ShardPost ask Nauthilus for every login over gRPC
keywords: [SwitchPost, ShardPost, Mail, SMTP AUTH, IMAP, LMTP, gRPC, Nauthilus]
sidebar_position: 14
---

# Connect SwitchPost and ShardPost

[SwitchPost](https://switchpost.de/) transports mail and [ShardPost](https://shardpost.de/) stores it. Both ask
Nauthilus who may sign in, so one set of rules covers sending and reading. This guide connects them:

| Program | Asks Nauthilus when | `protocol` in the request |
|---|---|---|
| SwitchPost | a user logs in to send mail (SMTP AUTH) | `smtp` |
| ShardPost | a user logs in to read mail | `imap`, `pop3`, `jmap`, `sieve` |
| ShardPost | a message arrives and its account must be found | `lmtp` |

Both use the typed [gRPC API](../grpc-api.md) and speak to `AuthService`. The configuration below was run with
Nauthilus 4.3.2, ShardPost 0.55.1 and SwitchPost of December 2026: a user logged in at SwitchPost, sent a message, and
read it from ShardPost over IMAP.

## 1. Open the gRPC listener in Nauthilus

Nauthilus offers `AuthService` on its authority listener. Give it a certificate, because passwords travel over this
connection:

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

Make the port reachable for the two mail servers only.

## 2. Give each server its own credential

Each caller gets a name, a secret and only the scopes it needs. ShardPost looks up recipients without a password and
therefore needs `nauthilus:lookup_identity`:

```yaml
auth:
  backchannel:
    basic_auth:
      enabled: true
      users:
        - username: "switchpost"
          password: "replace-with-a-long-random-secret"
          scopes:
            - "nauthilus:authenticate"
        - username: "shardpost"
          password: "replace-with-another-long-random-secret"
          scopes:
            - "nauthilus:authenticate"
            - "nauthilus:lookup_identity"
```

SwitchPost needs `nauthilus:lookup_identity` too if a service such as ShardPost may send in the name of a user
(`smtpd.auth_proxy_accounts` in SwitchPost).

## 3. Answer for the mail protocols

Nauthilus picks the LDAP search by protocol. List every protocol of the table above, and let the filter find a user by
name and by mail address, because LMTP asks with the address:

```yaml
auth:
  backends:
    ldap:
      search:
        - protocol: ["smtp", "imap", "pop3", "jmap", "sieve", "lmtp"]
          cache_name: "mail"
          base_dn: "ou=people,dc=example,dc=org"
          filter:
            user: "(|(uid=%L{user})(mail=%L{user}))"
          mapping:
            account_field: "uid"
            unique_user_id_field: "uid"
          attribute: ["uid", "mail"]
```

The value of `account_field` becomes the name of the mailbox account in ShardPost. Choose an attribute that never
changes. The [database backends](../configuration/database-backends/index.md) page explains the connection settings.

## 4. Point SwitchPost to Nauthilus

```yaml
# switchpost.yaml
tls.profiles:
  nauthilus-client:
    tls.ca_file: /etc/switchpost/tls/internal-ca.pem
nauthilus.profiles:
  users:
    nauthilus.password:
      nauthilus.endpoint: "auth.example.org:9444"
      nauthilus.tls_profile_ref: nauthilus-client
      nauthilus.service_auth:
        nauthilus.method: basic
        nauthilus.username: "${file:/etc/switchpost/nauthilus-user}"
        nauthilus.password: "${file:/etc/switchpost/nauthilus-password}"
core.instances:
  mail:
    smtpd.authentication:
      smtpd.auth_profile_ref: users
```

The SwitchPost handbook shows [the submission ports and the sender rules](https://switchpost.de/handbook/submission/)
that go with it.

## 5. Point ShardPost to Nauthilus

```yaml
# server.yaml
server:
  auth_backend: nauthilus
nauthilus:
  transport: grpc
  grpc_addr: "auth.example.org:9444"
  grpc_ca: /etc/shardpost/tls/internal-ca.pem
  user: shardpost
  password_file: /run/secrets/nauthilus-password
```

ShardPost keeps a successful login for 30 seconds before it asks again. Its
[configuration reference](https://shardpost.de/docs/configuration/#auth-cache-auth) describes the cache.

## 6. Check it

Log in with a correct and a wrong password. `mail.example.org` stands for your ShardPost server:

```bash
curl -u alice 'imaps://mail.example.org/'
```

`curl` asks for the password. The right one lists the mailboxes, a wrong one ends with `Login denied`. The Nauthilus
log shows a line for every request, with the protocol, the client address and the result.

| You see | Look at |
|---|---|
| Every login is a temporary failure | The address, the certificate name and the CA of the gRPC connection, then the caller's name and secret |
| Logins work, but recipients are unknown | `lmtp` in the search protocols, the `mail` part of the filter, and the scope `nauthilus:lookup_identity` |
| Reading works, sending does not | `smtp` in the search protocols |

## Other mail servers

Nauthilus works just as well with the mail server you already run. The
[mail infrastructure tutorial](tutorial-mail-infrastructure.md) connects Postfix and Dovecot, and the
[examples](../examples/nginx-mail-plugin.md) cover Nginx and others.
