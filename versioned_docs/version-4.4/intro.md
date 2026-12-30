---
title: Nauthilus
description: Open source policy engine that decides every login for mail servers, web apps and APIs in one place
keywords: [Policy engine, Authentication, Authorization, Identity provider, Brute-force protection]
sidebar_position: 1
---
# Nauthilus

Nauthilus is an open source policy engine for authentication and authorization, written in Go. It decides every login
for your mail servers, web apps and APIs in one place.

## The problem it solves

Without a central service, every IMAP server, SMTP relay, web app and API checks logins on its own. Brute-force
protection, MFA, blocklists and access rules are configured service by service, and they drift apart. An attacker who
is blocked on one protocol simply tries the next one.

Nauthilus answers one question for all of them: may this login go through? Services send the facts they know, such
as the username, password, client IP and protocol. Nauthilus adds what it knows, such as the directory entry, network
reputation, login history and MFA state, evaluates your rules and returns allow, deny or a temporary failure.

## What you get

- One decision for IMAP, POP3, SMTP, HTTP, OIDC and SAML logins
- Brute-force protection, realtime blocklists and leaked-password checks on every protocol
- A built-in OIDC and SAML 2.0 identity provider with consent, TOTP, WebAuthn and recovery codes
- LDAP, Active Directory, Lua and remote backends, with Redis-backed caches
- Declarative policies per checkpoint, with an observe mode before they enforce
- Prometheus metrics, OpenTelemetry tracing and Grafana dashboards for every decision

## Try it

The quickstart starts Nauthilus, Valkey and an OpenLDAP server with one demo user in Docker, then checks a login
with `curl`. It takes about two minutes:

- [Quickstart on the home page](/#quickstart)
- [`contrib/quickstart`](https://github.com/croessner/nauthilus/tree/main/contrib/quickstart) in the repository

## Where to go next

| You want to … | Read |
|---|---|
| Turn the demo into your own setup | [Getting started](about/getting-started.mdx) |
| Install Nauthilus for production | [Docker](installation/docker.md), [binaries](installation/using-binaries.md) or [compiling](installation/compiling.md) |
| Connect SwitchPost and ShardPost | [Mail servers of the family](guides/switchpost-shardpost.md) |
| Connect the calendar server SyncBinder | [Connect SyncBinder](guides/syncbinder.md) |
| Connect Postfix, Dovecot or a mail proxy | [Tutorial: mail infrastructure](guides/tutorial-mail-infrastructure.md) |
| Write authentication rules | [Authentication policy](configuration/auth-policy.md) |
| Sign users in to web apps | [OIDC](configuration/idp/oidc.md) |
| Look up every option | [Configuration reference](configuration/reference.md) |

## Community

You can subscribe to a mailing list. Available lists can be found here:

[https://lists.nauthilus.org](https://lists.nauthilus.org)

## Support Nauthilus

Nauthilus is maintained as an independent open source project. If it saves you time or runs in your infrastructure, you
can support ongoing development through:

- [GitHub Sponsors](https://github.com/sponsors/croessner) for one-time or recurring sponsorships
- [PayPal](https://www.paypal.com/donate/?hosted_button_id=3XLD5KEJD7AQ8) for one-time or recurring donations

Sponsorships and donations help sustain maintenance, security work, protocol compatibility, testing, documentation,
release engineering, and long-term design. They are appreciated, but never required to use Nauthilus under the GPLv3
license.

## Commercial support

If you are looking for professional and dedicated assistance with **Nauthilus**, commercial support is available.
This support ensures you have access to expert advice, guidance, and reliable solutions tailored to your specific
needs. Whether you require help with integration, troubleshooting, or customization, commercial support can provide
you with peace of mind by ensuring smooth operations.

If you are interested in purchasing commercial support for **Nauthilus**, please contact us at [support@nauthilus.com](mailto:support@nauthilus.com)

## License

This project is licensed under the GPLv3 License - see the [LICENSE](https://www.gnu.org/licenses/gpl-3.0.txt) file for details.
