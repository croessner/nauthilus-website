---
title: Macros
description: Macro definitions for backend queries in config v2
keywords: [Configuration, Macros, Queries]
sidebar_position: 3
---

# Macros

Backend queries can use Dovecot-style macros such as `%L{user}`.

## Example

```yaml
auth:
  backends:
    ldap:
      search:
        - protocol:
            - imap
          base_dn: "ou=people,dc=example,dc=com"
          filter:
            user: |
              (&
                (objectClass=inetOrgPerson)
                (uid=%L{user})
              )
```

The macro `%L{user}` inserts the lowercase version of the supplied username.

## Tenant Macro

The macro `%{tenant}` inserts the name of the request tenant, or `default` for the implicit default tenant. It works
in every LDAP search filter and in the filters that select the entry of an LDAP modify operation, so tenants that share
a directory can select their own entries:

```yaml
auth:
  backends:
    ldap:
      search:
        - protocol:
            - imap
          base_dn: "ou=people,dc=example,dc=com"
          filter:
            user: "(&(objectClass=inetOrgPerson)(uid=%L{user})(o=%{tenant}))"
```

Like every macro value, the tenant is LDAP-filter-escaped before it is inserted. The case modifiers apply as usual:
`%L{tenant}` inserts it in lowercase and `%U{tenant}` in uppercase, for example `(o=%U{tenant})` for directories that
store the tenant in uppercase. Tenant names already consist of lowercase letters, digits and hyphens only.

See [HTTP Listeners, Tenants, and Domains](../listeners-and-tenants.md) for how a request gets its tenant.
