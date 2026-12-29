---
title: Overview
description: See how Nauthilus is integrated into a larger IT ecosystem
keywords: [Overview, Components, Design, Architecture, Integration]
sidebar_position: 2
---
# The Big Picture

See how Nauthilus is integrated into a larger IT ecosystem.

## What is Nauthilus?

Nauthilus is an open source policy engine for authentication and authorization, written in Go. It serves as a central hub for handling various authentication requests from different services such as mail servers (SMTP, IMAP, POP3), web applications via the native Identity Provider (OIDC/SAML2), and custom applications through its flexible API.

## Components

Nauthilus interacts with a number of different services around it. To get an idea of how these components work together and what you can achieve with this software, the following diagram provides a detailed overview.

```mermaid
flowchart TB
    subgraph Example applications and their communication paths
        direction TB
        app(((Application))) --> ngx
        app --> dcot
        app --> postfix
        app --> keycloak
    end
    subgraph Nauthilus
        direction TB
        as(((Nauthilus)))
    end
    subgraph Keycloak
        direction TB
        keycloak[Keycloak OIDC/SAML] --> nauthiluskeycloak[Nauthilus-Keycloak]
        nauthiluskeycloak --> as
    end
    subgraph Resources
        as -. uses .-> redis[(Redis DB)]
        as -. may use .-> ldap[(LDAP)]
        as -. may use .-> lua[(Lua backend)]
        as -. loads .-> goplugins[Native Go plugins]
        as -. may use .-> dns[(DNS Resolver)]
    end
    subgraph Metrics
        prom[Prometheus] -. uses .-> as
    end
    subgraph Postfix
        direction LR
        postfix[Postfix] -. uses .-> pfxhttp
        pfxhttp --> as
    end
    subgraph Dovecot
        direction LR
        dcot[Dovecot] -. uses .-> luabackend[Lua backend]
        luabackend --> as
    end
    subgraph Nginx
        direction LR
        ngx[Nginx] -. uses .-> ngxmailplugin[Mail plugin]
        ngxmailplugin --> as
    end
    subgraph GeoIP Policyd
        as -. may use .-> geopol[GeoIP Policyd]
    end
    subgraph Blocklist
        as -. may use .-> blocklist[Blocklist service]
    end
```

## Key Features

Nauthilus provides a wide range of features, including:

- Multiple authentication backends (LDAP, Lua scripts, native Go plugins, remote authority)
- Redis-based caching for performance optimization
- Brute force attack protection
- Realtime blackhole list (RBL) checking
- Native Identity Provider (OIDC Authorization Code, Device Code, and Client Credentials) and SAML2 for Single Sign-On
- Multi-tenancy: several identity tenants on their own domains, each with its own OIDC, SAML, WebAuthn, and TOTP
  identity and backend subset ([Hosting Several Tenants](../guides/multi-tenancy.md))
- Extensibility through Lua scripts and the versioned native Go plugin API
- Comprehensive monitoring via Prometheus metrics

For a complete list of features, see the [Features](./current-features.md) page.

## Additional Notes

Built-in MySQL/MariaDB, PostgreSQL, and SQLite support is available by using the Lua backend.

## Related Projects

| Project             | Link                                                                                               |
|---------------------|----------------------------------------------------------------------------------------------------|
| nauthilus-keycloak  | [https://github.com/croessner/nauthilus-keycloak](https://github.com/croessner/nauthilus-keycloak) |
| pfxhttp             | [https://github.com/croessner/pfxhttp](https://github.com/croessner/pfxhttp)                       |
| geoip-policyd       | [https://github.com/croessner/geoip-policyd](https://github.com/croessner/geoip-policyd)           |
| blocklist           | Bundled with Nauthilus                                                                             |

## Getting Started

Ready to deploy Nauthilus? Check out our [Getting Started](./getting-started.mdx) guide for deployment options, configuration examples, and integration instructions.
