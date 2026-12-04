---
title: Brute Force Protection
description: How to manage brute force protection in Nauthilus
keywords: [brute force, protection, security, API, cache, flush]
sidebar_position: 8
---

# Brute Force Protection in Nauthilus

This document explains how brute force protection works in Nauthilus and provides detailed instructions on how administrators can free users from brute force protection when necessary.

## How Brute Force Protection Works

Nauthilus implements brute force protection to prevent attackers from guessing user credentials through repeated login attempts. When a user fails to authenticate multiple times, Nauthilus will block further authentication attempts from the IP address that was used for these failed attempts.

The brute force protection system works as follows:

1. Nauthilus tracks failed authentication attempts by IP address. Only passwords the backend rejected count. A
   request rejected because of an active ban never counts; one rejected by another control before its credentials
   were checked counts only when `brute_force.learning` lists that control.
2. When a counted failure exceeds a configured threshold within a specified time period, the network of the IP address
   is blocked for the bucket's `ban_time`. The bucket that triggered the ban is frozen until the ban ends and then
   starts over. See [Counting and Bans](configuration/brute-force.md#counting-and-bans).
3. Blocked IP addresses are stored in Redis with information about which brute force rule triggered the block.
4. User accounts that have been affected by brute force attempts are also tracked in Redis. Since 4.1.0 these entries
   age out per account; see [Affected Accounts](configuration/brute-force.md#affected-accounts).
5. Optionally, logins that authenticated successfully from the same network, or with the same server-observed fact
   such as their ASN, before can pass an active ban to their credential check within failure budgets; see
   [Account-Affinity Pass-Through](configuration/brute-force.md#account-affinity-pass-through).

Only authentication decisions are counted. A backend that could not decide, for example because LDAP timed out or the
authority was unavailable, produces a temporary failure that never increments the buckets. A user who repeats the same
wrong password is counted once; every distinct wrong password is counted from its first occurrence. See
[Repeating Wrong Passwords](configuration/brute-force.md#repeating-wrong-passwords) and
[Backend Failures and Temporary Failures](configuration/auth-pipeline.md#backend-failures-and-temporary-failures).

## Adaptive Toleration

Nauthilus provides an adaptive toleration mechanism that dynamically adjusts the tolerance threshold for failed authentication attempts based on the volume of successful authentications.

### How Adaptive Toleration Works

Unlike static toleration, which uses a fixed percentage, adaptive toleration scales the tolerance threshold according to the authentication patterns observed from a specific IP address:

- IP addresses with few successful authentications are allowed only a small number of failures
- IP addresses with many successful authentications (like corporate proxies) are allowed a higher number of failures

This approach is particularly beneficial for:
- Corporate environments where multiple users share the same IP address
- Situations where some users might have incorrect passwords among many legitimate users
- Reducing false positives while maintaining security

Positives are distinct accounts with a successful login, negatives are failed attempts, both within `tolerate_ttl`;
see [Toleration](configuration/brute-force.md#toleration).

### Configuration

Adaptive toleration can be enabled globally in the configuration file:

```yaml
auth:
  controls:
    brute_force:
      tolerate_ttl: 24h         # No tolerate_ttl disables tolerations
      adaptive_toleration: true
      min_tolerate_percent: 10  # Default: 10%
      max_tolerate_percent: 50  # Default: 50%
      scale_factor: 1.0         # Default: 1.0
```

You can also configure adaptive toleration for specific IP addresses or networks:

```yaml
auth:
  controls:
    brute_force:
      custom_tolerations:
        - ip_address: "192.168.1.0/24"
          tolerate_percent: 20
          tolerate_ttl: 24h
          adaptive_toleration: true
          min_tolerate_percent: 15
          max_tolerate_percent: 60
          scale_factor: 1.5
```

Toleration decisions are reported by `bruteforce_toleration_decisions_total{mode}` and `bruteforce_toleration_percent`;
see [Metrics](configuration/metrics.md#brute-force-metrics).

## Freeing Users from Brute Force Protection

There are two main ways to free users from brute force protection:

1. **By User Account**: Remove all brute force protection associated with a specific user account.
2. **By IP Address**: Remove brute force protection for a specific IP address, optionally filtered by rule name, protocol, or OIDC Client ID.

### Freeing a User by Account

To free a user by account, you can use the `/api/v1/cache/flush` endpoint. This will remove all brute force protection associated with the user, including all IP addresses that have been blocked due to failed login attempts for this user.

#### Example

```bash
curl -X DELETE -H "Content-Type: application/json" -d '{"user": "username@example.com"}' http://nauthilus-server/api/v1/cache/flush
```

This will:
1. Find the user account in the cache
2. Get all IP addresses associated with the user
3. Remove all brute force rules for those IP addresses
4. Remove the user's password history
5. Remove the user from the affected accounts list
6. Remove the known networks, the known fact values, and the login budget of the
   [account-affinity pass-through](configuration/brute-force.md#account-affinity-pass-through)
7. Remove the user from the cache

If the stored account mappings cannot be read, the flush stops before removing anything and answers HTTP 503
`Account mapping lookup failed`; retry later.

#### Response

```json
{
  "guid": "unique-identifier",
  "object": "cache",
  "operation": "flush",
  "result": {
    "user": "username@example.com",
    "removed_keys": [
      "nauthilus:bf:3600:32:5:4:192.168.1.0/32",
      "nauthilus:pw_hist_ips:username@example.com",
      "nauthilus:affected_accounts",
      "nauthilus:UCP:__default__:username@example.com"
    ],
    "status": "4 keys flushed"
  }
}
```

### Freeing a User by IP Address

To free a user by IP address, you can use the `/api/v1/bruteforce/flush` endpoint. This will remove brute force protection for a specific IP address, optionally filtered by rule name, protocol, or OIDC Client ID.

#### Example 1: Flush all rules for an IP address

```bash
curl -X DELETE -H "Content-Type: application/json" -d '{"ip_address": "192.168.1.100", "rule_name": "*"}' http://nauthilus-server/api/v1/bruteforce/flush
```

This will remove all brute force rules for the specified IP address.

#### Example 2: Flush a specific rule for an IP address

```bash
curl -X DELETE -H "Content-Type: application/json" -d '{"ip_address": "192.168.1.100", "rule_name": "default"}' http://nauthilus-server/api/v1/bruteforce/flush
```

This will remove only the "default" brute force rule for the specified IP address.

#### Example 3: Flush a rule with specific protocol and OIDC Client ID

```bash
curl -X DELETE -H "Content-Type: application/json" -d '{"ip_address": "192.168.1.100", "rule_name": "default", "protocol": "http", "oidc_cid": "client123"}' http://nauthilus-server/api/v1/bruteforce/flush
```

This will remove the "default" brute force rule for the specified IP address, but only for the "http" protocol and "client123" OIDC Client ID.

#### Response

```json
{
  "guid": "unique-identifier",
  "object": "bruteforce",
  "operation": "flush",
  "result": {
    "ip_address": "192.168.1.100",
    "rule_name": "default",
    "protocol": "http",
    "oidc_cid": "client123",
    "removed_keys": [
      "nauthilus:bf:3600:32:5:4:192.168.1.0/32:http:oidc:client123",
      "nauthilus:bruteforce"
    ],
    "status": "2 keys flushed"
  }
}
```

## Recommended Approach

When freeing users from brute force protection, we recommend the following approach:

1. **First, identify the affected user and IP addresses**:
   - Use the `/api/v1/bruteforce/list` endpoint to list all blocked IP addresses and affected accounts.
   - For an alias, use `POST /api/v1/bruteforce/list` with `"account_resolution": "account_mapping"`.
   - Example: `curl -X GET http://nauthilus-server/api/v1/bruteforce/list`

2. **If you know the user account**:
   - Use the `/api/v1/cache/flush` endpoint to remove all brute force protection for that user.
   - This is the simplest approach if you know which user is affected.

3. **If you only know the IP address**:
   - Use the `/api/v1/bruteforce/flush` endpoint with `"rule_name": "*"` to remove all brute force rules for that IP address.
   - This is useful if you don't know which user is affected but know the IP address.

4. **For more targeted removal**:
   - If you know the specific rule, protocol, or OIDC Client ID, you can use the `/api/v1/bruteforce/flush` endpoint with those parameters.
   - This is useful for more granular control over which brute force rules are removed.

## The `/api/v1/cache/flush` Endpoint

The `/api/v1/cache/flush` endpoint is particularly useful for freeing users from brute force protection because it:

1. Removes all brute force rules for all IP addresses associated with the user
2. Removes the user's password history
3. Removes the user from the affected accounts list
4. Removes the user's positive password cache entries (UCP) of all configured cache namespaces, including native
   backend plugin namespaces
5. Invalidates the LDAP identity lookup cache (UCI)

Identity cache invalidation rotates a shared generation, so a user flush makes **all** identity cache entries under the
Redis prefix cold, not only those of the flushed user. If that rotation fails, the endpoint answers `503` with
`Identity cache invalidation failed`, and the asynchronous variant `/api/v1/cache/flush/async` reports the job as
failed. See [Identity Lookup Cache](configuration/server-configuration.md#identity-lookup-cache).

This makes it a comprehensive solution for freeing a user from brute force protection, as it removes all traces of the user's failed login attempts.

### Request Format

```json
{
  "user": "username@example.com"
}
```

### Response Format

```json
{
  "guid": "unique-identifier",
  "object": "cache",
  "operation": "flush",
  "result": {
    "user": "username@example.com",
    "removed_keys": [
      "nauthilus:bf:3600:32:5:4:192.168.1.0/32",
      "nauthilus:pw_hist_ips:username@example.com",
      "nauthilus:affected_accounts",
      "nauthilus:UCP:__default__:username@example.com"
    ],
    "status": "4 keys flushed"
  }
}
```

## Conclusion

Nauthilus provides flexible and powerful tools for managing brute force protection. By understanding how these tools work, administrators can effectively free users from brute force protection when necessary, ensuring that legitimate users can regain access to their accounts while maintaining security against actual brute force attacks.
