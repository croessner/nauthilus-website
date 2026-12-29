---
title: Brute Force Protection
description: Configuration for auth.controls.brute_force
keywords: [Configuration, Brute Force, Protection]
sidebar_position: 8
---

# Brute Force Protection

Brute-force protection is configured under `auth.controls.brute_force` and activated by listing `brute_force` in `auth.controls.enabled`.

```yaml
auth:
  controls:
    enabled:
      - brute_force
```

## Main Paths

- `auth.controls.brute_force.protocols`
- `auth.controls.brute_force.ip_allowlist`
- `auth.controls.brute_force.buckets`
- `auth.controls.brute_force.learning`
- `auth.controls.brute_force.custom_tolerations`
- `auth.controls.brute_force.ip_scoping`
- `auth.controls.brute_force.tolerate_ttl`
- `auth.controls.brute_force.tolerate_percent`
- `auth.controls.brute_force.adaptive_toleration`
- `auth.controls.brute_force.min_tolerate_percent`
- `auth.controls.brute_force.max_tolerate_percent`
- `auth.controls.brute_force.scale_factor`
- `auth.controls.brute_force.rwp_window`
- `auth.controls.brute_force.rwp_allowed_unique_hashes`
- `auth.controls.brute_force.affected_accounts.retention`
- `auth.controls.brute_force.affected_accounts.cleanup_enabled`
- `auth.controls.brute_force.pw_history_for_known_accounts`
- `auth.controls.brute_force.verification_lease_ttl`
- `auth.controls.brute_force.affinity.enabled`
- `auth.controls.brute_force.affinity.retention`
- `auth.controls.brute_force.affinity.budget_window`
- `auth.controls.brute_force.affinity.record_interval`
- `auth.controls.brute_force.affinity.max_known_networks`
- `auth.controls.brute_force.affinity.login_failure_budget`
- `auth.controls.brute_force.affinity.network_failure_budget`
- `auth.controls.brute_force.affinity.facts`

## Example

```yaml
auth:
  controls:
    enabled:
      - brute_force
    brute_force:
      protocols:
        - imap
        - smtp
        - submission
      ip_allowlist:
        - 127.0.0.0/8
        - ::1
      buckets:
        - name: "login_rule"
          period: 10m
          ban_time: 4h
          cidr: 24
          ipv4: true
          ipv6: false
          failed_requests: 5
      learning:
        - rbl
        - relay_domains
        - lua
      tolerate_percent: 20
      tolerate_ttl: 48h
      custom_tolerations:
        - ip_address: "192.168.1.0/24"
          tolerate_percent: 30
          tolerate_ttl: 72h
      ip_scoping:
        rwp_ipv6_cidr: 64
        tolerations_ipv6_cidr: 64
      adaptive_toleration: true
      affected_accounts:
        retention: 24h
        cleanup_enabled: true
      pw_history_for_known_accounts: true
      affinity:
        enabled: true
```

## Bucket Filters

A bucket rule applies to every request by default. Three optional lists restrict it:

| Key | Applies the rule to | Request without the value |
|---|---|---|
| `filter_by_protocol` | the listed protocols | the rule applies |
| `filter_by_oidc_cid` | the listed OIDC client IDs | the rule applies |
| `filter_by_tenant` | the listed [tenants](listeners-and-tenants.md); `default` names the default tenant | the request belongs to `default` |

When a request matches a filter, the matching value becomes part of the bucket's identity, so each listed protocol,
client, or tenant counts in its own bucket. Rules without a filter keep one bucket per network.

```yaml
auth:
  controls:
    brute_force:
      buckets:
        - name: "acme_login"
          period: 10m
          cidr: 24
          ipv4: true
          failed_requests: 5
          filter_by_tenant:
            - acme
        - name: "default_login"
          period: 10m
          cidr: 24
          ipv4: true
          failed_requests: 10
          filter_by_tenant:
            - default
```

Every `filter_by_tenant` entry must be `default` or a configured tenant; an unknown name stops the configuration from
loading. Filters separate the counting, not the ban: the ban of a network is shared, see [Tenants](#tenants).

## Counting and Bans

Only credential evidence counts into the buckets and the [repeating-wrong-password](#repeating-wrong-passwords) window:

- A password the backend rejected is counted.
- A password the backend accepted is never counted, also when a later rule denies the request.
- A request rejected because of an active ban is never counted: its password was not checked and may be correct.
- A request rejected before its credentials were checked by `rbl`, by `relay_domains`, or by a Lua environment control
  is counted only when `learning` lists the rejecting control. With learning, the repeating-wrong-password window damps
  a client that keeps retrying one password.

The counted failure that leaves a bucket over its limit writes the ban of the bucket's network, unless the request
already hit a ban or [toleration](#toleration) applies. A ban is never extended. `ban_time` (default `8h`) bounds the
ban, not the counting window `period`.

Since 4.2.4 the ban also resets the bucket that triggered it. That bucket is sealed until the ban ends:

- It is not incremented, its counters keep their expiry, and no new window counter appears, also under parallel
  requests and an [affinity pass-through](#account-affinity-pass-through). A wrong password that an affinity let
  through counts into the other matching buckets, but not into the sealed one.
- Its current and previous window counters expire no later than the ban. After the ban the bucket starts over with a
  fresh quota, also when its `period` is longer than `ban_time`.
- Rules with the same `period`, `cidr`, `failed_requests`, address family, and filters share one bucket and therefore
  its seal. Other buckets keep their own windows, and one of them can still be full when the ban ends.

When a ban ends while another bucket still holds enough counted failures, the network is verified again:

- A request that meets a bucket over its limit while no ban is active gets its credentials checked. A correct password
  passes.
- The next verified failure re-activates the ban at once.
- One verification lease per network keeps a single credential check in flight. The lease lasts at most
  `verification_lease_ttl` (default `5s`, `1s` to `60s`) and is released when the request ends, so a backend check
  slower than the lease lets the next request in. A burst
  of parallel guesses after an expiry therefore gets one verified guess before the ban returns.
- The other requests of the network are rejected, but they met no ban and were not verified: they write no ban, no
  ban-hit event, no L1 block, no affected account, and no password history, and they are not counted. Busy shared
  addresses therefore still see some rejections while a bucket stays full.

The brute-force flush of an address also removes its verification lease and the seals of its buckets, so the flushed
buckets count again at once. Delete a ban through the flush, not with a manual Redis `DEL`: a seal left behind keeps
its bucket frozen until the deleted ban would have ended.

:::warning Behavior change

Earlier releases counted every request that hit an active ban and recorded its unverified password in the
repeating-wrong-password window. Rejected retries kept a ban alive on their own, so innocent users behind a shared
address kept their network banned, and their logs showed `rwp=true` for passwords that were never checked. Requests
behind a ban are now neither counted nor recorded. Until 4.2.3 listing `brute_force` in `learning` still counted
them; since 4.2.4 that value is retired. It is still accepted, has no effect, and logs
`deprecated configuration parameter` at load time; remove it. A later major release rejects it.

Earlier releases also wrote a ban on the next request that met a bucket over its limit, before its credentials were
checked. The counted failure now writes the ban itself, and a ban that expired on a still-full bucket returns only after
a verified failure.

:::

## Account-Affinity Pass-Through

Available since 4.2.3, off by default.

### The idea behind it

A ban is a statement about a **network**: too many wrong passwords came from here. It says nothing about any single
user. On a shared or reassigned address the ban also hits people who never guessed a password: neighbors behind
carrier-grade NAT, colleagues behind an office gateway, mobile users who share a carrier's egress, or the next customer
who receives a dynamic address. Without more evidence Nauthilus has only two bad choices: keep the ban and lock out
innocent users, or tolerate the network and let the attacker keep guessing.

The affinity pass-through adds a second piece of evidence: the **history of the login itself**. A login that has
already proven its password from this network is most likely its owner coming back. An attacker who works through a
list of accounts from a fresh network has no such history for the logins they attack. At an active ban the question
therefore changes from

> Is this network banned?

to

> Is this network banned, and has *this login* authenticated successfully *from here* before?

Four rules keep this safe:

1. **Earned trust only buys a password check, never a login.** An admitted request still needs the correct password. A
   wrong one is counted like any other failure.
2. **Everyone without history stays blocked without a credential check.** For every login that never succeeded from
   the attacker's network, the ban works exactly as before, so it gives no password oracle.
3. **Budgets bound the worst case.** If an attacker shares a network with a victim, the attacker can try at most
   `login_failure_budget` distinct passwords per login and at most `network_failure_budget` passwords across all
   logins of that network per `budget_window`. Then the pass-through closes and the ban applies to everyone again.
4. **Failing closed is the fallback.** A store error, an exhausted budget, or an undecidable state keeps the request
   blocked. An attacker who spends the budgets only switches the pass-through off, which leaves users no worse off than
   without it.

### How a request moves through it

1. **Learning.** After a verified password success of a regular login, Nauthilus stores the client's network for that
   login (username, protocol, and OIDC client), and, with [affinity facts](#fact-keyed-affinity), the values of the
   configured facts. A known network or value stays known for `retention` after the latest success. Cached positive
   results, master-user, no-auth, and list-accounts requests learn nothing.
2. **Ban hit.** A request from a banned network is checked against the known networks of its login. Unknown network
   and no known fact values: rejected at once, as without the pass-through.
3. **Admission.** Known network: Nauthilus reserves one unit of the login budget and one unit of the network budget.
   Both reserved: the request goes on to its credential check. A budget is exhausted: rejected.
4. **Settlement.** When the request ends, a verified wrong password uses up its units and counts as a normal failure.
   A success, a temporary failure, or a request that never reached the backend returns its units.

Example: Alice signed in successfully from `203.0.113.17`, so `203.0.113.0/24` is known for her IMAP login. Days later
an attacker behind the same carrier-grade NAT gets the address banned.

- Alice's mail client reconnects: banned, but her network is known and the budgets have room, so her password is
  checked and she is signed in.
- Bob never signed in from there: rejected without a credential check, as before.
- The attacker guesses Alice's password: each distinct wrong password uses one of her three login units and one of the
  network's ten units. After the third, Alice's pass-through is closed for the rest of the window and the ban applies
  to her too. The attacker got three guesses instead of none, and nobody else's account got a guess.

### Configuration

```yaml
auth:
  controls:
    brute_force:
      verification_lease_ttl: 5s
      ip_scoping:
        affinity_ipv4_cidr: 24
        affinity_ipv6_cidr: 56
      affinity:
        enabled: true
        retention: 1080h
        budget_window: 24h
        record_interval: 1h
        max_known_networks: 20
        login_failure_budget: 3
        network_failure_budget: 10
```

| Key | Default | Meaning |
|---|---|---|
| `affinity.enabled` | `false` | Enables the pass-through. |
| `affinity.retention` | `1080h` (45 days) | How long a verified success keeps a network or fact value known, `24h` to `8760h`. |
| `affinity.budget_window` | `24h` | Sliding window of every failure budget, `1h` to `720h`. |
| `affinity.record_interval` | `1h` | Per-instance write throttle per login and network or value, `1m` to `24h`. |
| `affinity.max_known_networks` | `20` | Known networks per login; the oldest is dropped first, `1` to `1000`. |
| `affinity.login_failure_budget` | `3` | Distinct wrong passwords per username and window through bans, `1` to `100`. |
| `affinity.network_failure_budget` | `10` | Wrong passwords per known client network and window through bans, `1` to `10000`. |
| `affinity.facts[]` | none | Optional [fact-keyed affinity](#fact-keyed-affinity). |
| `ip_scoping.affinity_ipv4_cidr` | `24` | IPv4 prefix length of a known network, `8` to `32`. |
| `ip_scoping.affinity_ipv6_cidr` | `56` | IPv6 prefix length of a known network, `16` to `128`. |

The known-network prefixes live in `ip_scoping` next to the other scope contexts, so the Lua
`scoped_ip("affinity", ip)` helper and the native plugin helper return the same network the affinity stores.

Choosing values:

- **`retention`** should outlast your longest bucket `period`, so that a user who signs in only now and then is still
  known when a long ban hits. It must be at least `24h`, the longest `record_interval`.
- **The prefixes** decide what "the same place" means. A /24 (IPv4) and a /56 (IPv6, a typical customer delegation)
  survive most address changes within one connection without merging unrelated customers. Narrower prefixes are
  stricter but forget users on every reconnect.
- **`login_failure_budget`** is how many guesses you give an attacker who shares the network with a known user. Keep it
  small; it only needs to absorb the typos of the real user.
- **`network_failure_budget`** caps what all logins of one network together may try. Because it follows the client's
  known network and not the banned bucket network, a ban on a /16 is spread over many /24 budgets, while all /32 bans
  inside one /24 share one budget.
- **`record_interval`** trades Redis writes for freshness. After a user flush an instance may re-record a known network
  up to one interval later.

The login budget counts per username across protocols and OIDC clients, so a person's budget is not multiplied by the
number of their clients. A client retrying one password reuses its unit.

### Fact-keyed affinity

A network is often too narrow. Mobile users and dynamic DSL customers change their /24 on every reconnect, so their new
network is unknown when a ban hits it. What usually stays the same is their **provider**, the autonomous system (ASN).
`affinity.facts` lets a login pass a ban when it authenticated before with the same value of a fact, for example
`plugin.geoip.asn` from the [GeoIP plugin](../developer/go-plugins/reference-plugins/geoip.md).

```yaml
auth:
  controls:
    brute_force:
      affinity:
        enabled: true
        facts:
          - fact: plugin.geoip.asn
            when: affinity_asn_usable
            failure_budget: 10
            max_known_values: 5

policy:
  namespaces:
    authn:
      conditions:
        affinity_asn_usable:
          all:
            - attribute: plugin.geoip.matched
              is: true
            - attribute: plugin.geoip.data_stale
              is: false
            - attribute: plugin.geoip.privacy_data_stale
              is: false
            - attribute: plugin.geoip.is_hosting_network
              is: false
            - attribute: plugin.geoip.privacy_detected
              is: false
```

| Key | Default | Meaning |
|---|---|---|
| `facts[].fact` | required | A declared, `server_observed` integer or string fact. Each fact at most once. |
| `facts[].when` | none | Optional [named condition](auth-policy.md#named-conditions) of namespace `authn`. It must hold when a value is learned and when it is used. |
| `facts[].failure_budget` | `10` | Wrong passwords per known value and window through bans, shared by all logins with that value, `1` to `10000`. |
| `facts[].max_known_values` | `5` | Known values of this fact per login; the oldest is dropped first, `1` to `100`. |

An ASN is far coarser than a network: everyone at the same provider shares it. Three things compensate for that.

- **The value must not be choosable by the client.** If an attacker could send the value, they would simply send the
  victim's. The load therefore accepts only facts declared `server_observed`, such as the ASN that GeoIP derives from the
  host-resolved client address with the server's own database. A user agent, a client identifier, or any value taken
  from request input is rejected. See [fact provenance](../developer/go-plugins/api-reference/policy.md#declared-fact-provenance).
- **The value must mean something.** Hosting, VPN, Tor, proxy, and relay networks are shared by unrelated parties, so a
  known ASN there would let strangers through. The `when` condition in the example learns and uses the ASN only for
  current GeoIP data of a regular access network. The same condition is evaluated when the value is learned and when it
  is used, and a missing fact never matches, so stale or missing data neither teaches nor admits.
- **Each value has its own budget.** `failure_budget` caps the wrong passwords of all logins with that value per window,
  so a whole provider cannot become a guessing channel. Values are stored only as hashes, never in clear text.

When a login with known fact values hits a ban from an unknown network, the request is admitted if one of its known
values matches, its `when` condition holds, and one unit of the login budget and of that value's budget can be reserved.
A value with an exhausted budget yields to the next known value. A login without known fact values is rejected at once.

### Where the decision is made

The network check needs nothing but the client address, so it is decided inside the brute-force check. A fact usually
comes from a provider that runs later, for example the GeoIP plugin in the same `pre_auth` checkpoint. A ban hit of a
login with known fact values therefore stays **pending**: the brute-force check does not reject it,
`auth.brute_force.triggered` stays false, and the log field `bf_affinity` shows `pending`.

The pending hit is decided at the latest right before the first backend, which never checks a password while a ban hit
is undecided or after its ban was enforced. The optional provider `authn/builtin/brute_force_affinity` (the affinity
gate) decides it earlier, at its own slot; the built-in `authenticate` plan schedules it in `auth_decision`. When the
ban is enforced, the checkpoint ends with the normal brute-force rejection, answered by the built-in brute-force rules.

The configuration load (start and reload) fails unless every configured fact

- is declared for every target that schedules the brute-force check,
- is an integer or string fact declared `server_observed`, and
- is produced before the decision point: a host fact before it, an evaluator provider such as GeoIP in an earlier
  checkpoint than the gate or the first backend, whichever runs first.

A gate, when scheduled, must run after `authn/builtin/brute_force`, and a `when` condition must not read facts that are
produced only later. Placement follows the scheduler's order: checkpoint order, then dependencies, then declaration
order. With GeoIP in `pre_auth` and the LDAP or Lua backend in `auth_backend`, no gate is needed.

### Visibility

- Policy attribute `auth.brute_force.pass_through`; see [Policy Attributes](#policy-attributes) for how admitted
  requests appear to custom rules.
- Log field `bf_affinity` with the decision.
- Metrics (see [Metrics](metrics.md#brute-force-metrics)):
  - `bruteforce_affinity_decisions_total{verdict}`: `admitted`, `no_affinity`, `login_budget_exhausted`,
    `network_budget_exhausted`, `fact_budget_exhausted`, `error`.
  - `bruteforce_affinity_matches_total{key,family}`: admissions by `network` (family `ipv4`/`ipv6`) or by fact name.
  - `bruteforce_affinity_records_total{outcome,key}`: learning by `network` or fact name, `recorded`, `throttled`,
    `skipped`, `error`.
  - `bruteforce_affinity_budget_total{kind,outcome}`: `login`, `network`, `fact` budgets.
  - `bruteforce_verification_lease_total{outcome}` and `bruteforce_ban_activations_total{bucket,kind}`.

  A Prometheus setup that keeps only selected metric families must add these to its keep list.

An admitted request skips the ban-hit side effects: the ban-hit diagnostic event, `bruteforce_rejected_total`, the
affected account, the blocked password hash, the L1 block, and the brute-force environment name.

### Flush, errors, and limits

- **User flush** (`/api/v1/cache/flush`) deletes the known networks and fact values of every login identity of the
  flushed username and its login budget, so a place that an attacker authenticated from after a compromise stops
  passing bans. Aliases that map to the same account are cleared only when they are flushed themselves. An instance can
  re-record a known network or value up to `record_interval` later.
- **Brute-force flush** of an address deletes its network budget. Fact-value budgets are shared by all logins with that
  value and expire with their window. Known values of a fact removed from the configuration expire with `retention`.
- **Errors:** when the affinity state cannot be read or reserved, the request stays blocked. A crash or a Redis error
  between admission and settlement can leave a held unit until the window ends; clients cannot cause this. Parallel
  requests cannot exceed a budget, and a flush is never undone by a request that was still in flight.
- **Known limits:** a new login, or a login right after a provider change, has no known network or value yet. The
  timing of a backend round trip versus an immediate reject reveals which logins have affinity on a shared address. A
  neighbor on the same network can spend a login's budget, and anyone with a few known logins can spend a network or
  fact-value budget and switch the pass-through off for all neighbors for the rest of the window. Everyone in a known
  ASN reaches the credential check of the logins that know it, bounded by the login and fact-value budgets. Admitted
  traffic reaches the backend and its own lockout counters.

## Toleration

Toleration keeps a shared address, for example a corporate proxy or a NAT gateway, from being banned because a few of
the users behind it mistype their passwords. Nauthilus counts two values per client address (IPv6 grouped by
`ip_scoping.tolerations_ipv6_cidr`) within `tolerate_ttl`:

- **positive** is the number of *distinct accounts* that authenticated successfully from the address. Repeated logins
  of one account count once, and login names that resolve to the same account count once, so a valid account cannot
  buy failed attempts by logging in repeatedly.
- **negative** is the number of *failed login attempts* from the address, whichever account they target. Ten failures
  against one account count ten times.

An address is tolerated while `positive > 0` and `negative <= floor(percent * positive / 100)`. A tolerated address is
not banned when a bucket exceeds its limit, and `auth.brute_force.toleration.suppressed_block` reports the suppressed
ban. As soon as the failures exceed the allowance, toleration ends and the regular bucket limits apply again, so an
attack from a shared address is stopped once it outgrows the share of failures that the legitimate accounts behind it
justify.

Only `authenticate` requests with a host-verified credential outcome are counted: a request answered with success after
the backend verified the password is a positive, and a request answered as a failed login after the backend rejected
the password is a negative. A [repeating wrong password](#repeating-wrong-passwords) is not counted, exactly like in
the buckets. Temporary failures, pre-authentication rejections such as an existing ban, identity lookups, and no-auth
requests are not counted either.

Both values are counted on read over exactly the window, so every instance sees the same values and successes age out
even while an address stays quiet. At most 10,000 failures are retained per address, and a saturated count is never
tolerated. When the counters cannot be read, the address is not tolerated for that request and the regular bucket
limits apply.

| Key | Default | Meaning |
|---|---|---|
| `tolerate_ttl` | unset | Counting window, at most `8760h`. Without a window from this key or a matching `custom_tolerations` entry, tolerations are disabled for the address. |
| `tolerate_percent` | `0` | Static share of tolerated failures relative to `positive`. |
| `adaptive_toleration` | `false` | Derive the share from `positive` instead of `tolerate_percent`. |
| `min_tolerate_percent` | `10` | Lower bound of the adaptive share. |
| `max_tolerate_percent` | `50` | Upper bound of the adaptive share. |
| `scale_factor` | `1.0` | Growth of the adaptive share, `0.1` to `10`. |
| `ip_scoping.tolerations_ipv6_cidr` | `128` | IPv6 prefix length that groups addresses for toleration counting. |

With `adaptive_toleration` the share is calculated from the distinct successful accounts:

```text
factor  = min(1, ln(positive + 1) / ln(100) * scale_factor)
percent = floor(min_tolerate_percent + (max_tolerate_percent - min_tolerate_percent) * factor)
```

With the default bounds, one account allows no failure (16 %), 5 accounts allow 1 failure (25 %), 10 accounts allow 3
(30 %), 50 accounts allow 22 (44 %), and 100 or more accounts reach the 50 % cap. An attacker who controls ten valid
accounts and attacks an eleventh from the same address therefore gets three failed attempts within the window; the
fourth ends the toleration, logging in again with the same ten accounts does not raise the allowance, and the
successes age out after `tolerate_ttl` even while the attack continues.

A `custom_tolerations` entry overrides these settings for a matching `ip_address` (address or CIDR). `ip_address`,
`tolerate_ttl`, and `tolerate_percent` are required. `min_tolerate_percent`, `max_tolerate_percent`, and
`scale_factor` of the entry apply when the entry sets `adaptive_toleration: true`.

The same windowed `positive` count also raises the bucket limits of an address with recent successful logins by the
toleration share; the global `tolerate_percent` or adaptive settings determine that share. The bucket fact
`effective_limit` reports the applied limit.

:::warning Behavior change in 4.1.0

Toleration works again. Since the Policy cutover before v4.0.0 no request recorded toleration observations, so
`tolerate_percent`, `custom_tolerations`, `adaptive_toleration`, and the reputation-scaled bucket limits had no effect
on v4.0.x. In addition, negatives now count every failed attempt instead of distinct failing accounts: before, valid
logins of a few accounts kept an address tolerated while a single other account was attacked without limit. Review
`tolerate_ttl`, `tolerate_percent`, `min_tolerate_percent`, `max_tolerate_percent`, `adaptive_toleration`, and
`custom_tolerations` before the upgrade. Networks with recent successful logins get higher effective limits again,
while shared addresses with many failures reach the end of their toleration sooner.

The counters now live only in the sorted sets `bf:tr:{<scoped ip>}:P` and `bf:tr:{<scoped ip>}:N` below
`storage.redis.prefix`. Counter hashes `bf:tr:{<scoped ip>}` from earlier versions are no longer read and expire on
their own. The brute-force and user flush endpoints now remove these sets; earlier releases targeted keys that were
never written, so a flush did not reset the toleration counters.

:::

## Repeating Wrong Passwords

Repeating-wrong-password (RWP) handling keeps a user who retries the same wrong password, for example a mail client
with a stale stored password, from filling the buckets. It works per account and scoped client IP:

- Only a failed password hash that is already recorded for this account and scoped IP counts as a repeat. A repeat
  refreshes its timestamp but does not increment the buckets.
- Every newly encountered wrong password increments the matching buckets from its first occurrence, including the
  first failure for a known account. Distinct wrong passwords are never free guesses.
- The classification and the recording of a failed hash are one atomic Redis operation, so concurrent requests cannot
  exempt a distinct failure.
- Only a password the backend rejected is recorded. An unverified password is recorded and counted only when
  `learning` lists the rejecting control, and a password the backend accepted is never recorded; see
  [Counting and Bans](#counting-and-bans). Skipped updates show up as
  `bruteforce_rwp_decisions_total{verdict="skipped_unverified"}` and `{verdict="skipped_authenticated"}`.

| Key | Default | Meaning |
|---|---|---|
| `rwp_window` | `15m` | How long a recorded failed hash is recognized as a repeat. Retention is rounded up to whole seconds. |
| `rwp_allowed_unique_hashes` | `3` | Maximum number of failed hashes remembered per account and scoped IP. It bounds the retained history; it is not a number of tolerated distinct passwords. |

`ip_scoping.rwp_ipv6_cidr` controls how IPv6 addresses are grouped for RWP. IPv4-mapped IPv6 addresses are normalized
to IPv4 first.

:::note Behavior change from earlier v4 prereleases

Earlier releases tolerated up to `rwp_allowed_unique_hashes` distinct wrong passwords within `rwp_window` before any
bucket was incremented, and then raised the buckets to a catch-up floor. Now every distinct wrong password counts
immediately, and the catch-up floor is gone. Buckets therefore reach their limits after the configured number of
distinct failures. Review bucket limits that were tuned around the old grace period.

:::

### Unavailable Brute-Force State

When Redis cannot answer during the pre-authentication brute-force check, the request fails with a temporary
authentication failure and the policy fact `auth.brute_force.error` is set. An unavailable repeat check never grants an allowance.

When the RWP commit after a failed password cannot reach Redis, the verdict is undecided. Nauthilus then does not
increment any bucket and answers the request with a temporary failure (`auth.backend.tempfail` is true for the policy),
so a degraded store neither bans legitimate clients nor reports a wrong password. Brute-force accounting is blind while
the store is unavailable; watch `bruteforce_rwp_decisions_total{verdict="undecided"}` and
`bruteforce_rwp_window_duration_seconds` (see [Metrics](metrics.md#brute-force-metrics)).

### Password Hashes in Redis

Redis password state uses only the full 64-hex password hash, which includes `storage.redis.password_nonce`. Password
history sets (`pw_hist`, `pw_hist_ips`), the RWP allowance sets, and the positive password cache ignore the eight-hex
short hashes that earlier v4 prereleases wrote. No cleanup is required: stray short members expire with their TTL, and
until then a short member only misses a one-time known-password hint and a short positive-cache value is a cache miss.

### Redis Round Trips

Brute-force protection runs on the hot authentication path, so data-independent Redis commands share explicit
pipelines instead of sequential round trips:

- The pre-authentication check reads the RWP window, every candidate ban key, and the windowed reputation count in one
  pipeline. The count is skipped when tolerations are disabled for the address. A normal check therefore needs this
  pipeline plus the bucket-counter evaluation, also when a cached L1 block decision is served.
- Password histories are loaded in one pipeline on the read handle.
- A counted failed login needs the RWP commit plus two round trips, independent of the number of matching rules: one
  reputation read and one pipeline that increments every selected bucket.
- The affected account is written with one pipeline, and on the blocked path the failed password hash with another.
- The management listing reads the password-history IPs of the listed accounts in bounded pipelines of at most 256
  accounts per round trip.
- With the [affinity pass-through](#account-affinity-pass-through), a request that hits an active ban additionally
  reads the known networks of its login and reserves its budget units; requests that do not hit a ban pay nothing for
  it.

`bruteforce_redis_roundtrips_total` counts every pipeline with its `kind` label:

| `kind` label | Pipeline |
|---|---|
| `pipeline_pw_hist_load` | Password-history reads |
| `pipeline_preauth_check` | RWP check, candidate ban keys, and reputation before authentication |
| `pipeline_eval_bucket_counter` | Read-side evaluation of all matched buckets |
| `pipeline_eval_bucket_counter_save` | Counter increments of a counted failed login |
| `pipeline_affected_account` | Affected-account write with its retention deadline, on a counted failed login or a blocked request |
| `pipeline_affected_account_history` | Management listing: password-history IPs of one batch of at most 256 accounts; Redis Cluster fans it out to one round trip per owning node |
| `pipeline_pw_hist_save` | Password-history writes into the account and IP sets |
| `pipeline_exists_ban_preresult` | Fallback ban-key read without a pre-authentication prefetch |
| `pipeline_exists_ban_policy_facts` | Fallback ban-key read of the Policy facts without a prefetch |
| `pipeline_exists_ban_is_blocked` | Ban-key read of the IP block check |
| `lua_increment_and_expire` | Burst gate of the blocked path (single script) |

On the regular authentication path the two fallback labels stay flat. `redis_write_total` counts every pipelined
script exactly once, and the `bf_update_loop_total` function-duration task observes the batched failed-login write once
per failed login. Since 4.1.0 `redis_write_total` counts each of the three commands of the affected-account write and of
the affected-account flush instead of one per pipeline, so dashboards show a step at the upgrade. These pipelines do
not depend on the optional client-side `storage.redis.batching` hook, which should stay disabled; see
[Redis Subsystems](server-configuration.md#redis-subsystems).

### Bucket Time Precision

Bucket periods are whole seconds, rounded to the nearest second with a minimum of one second. Bucket keys, window
weighting, and counter retention use this same effective period, and counters are retained for two effective windows,
including for sub-second configuration values.

## Affected Accounts

The management listing (`/api/v1/bruteforce/list`) reports affected accounts: accounts with a counted failed login or
a blocked request, together with the client IPs of their password history. A failure that only repeats a recorded
wrong password does not mark an account as affected. No authentication, ban, counter, repeat, or toleration decision
reads this list, so its lifecycle does not change the protection.

Since 4.1.0 affected accounts age out per account. Earlier releases kept every entry until an explicit flush, so the
list grew without bound. An account now stays listed while it had counted activity within the retention R, and as long
as it still has a password-history IP list:

| Key | Default | Meaning |
|---|---|---|
| `affected_accounts.retention` | `24h` | Minimum visibility after the last counted failed or blocked request, at most `8760h`. |
| `affected_accounts.cleanup_enabled` | `true` | Runs the background maintenance that removes due accounts. |

R is the largest of `affected_accounts.retention`, `storage.redis.negative_cache_ttl`, `rwp_window`, `tolerate_ttl`
including every custom toleration, and the longest bucket `ban_time` plus twice the longest bucket `period`. Bans,
counters, and tolerations are kept per network, not per account, and the maintenance never touches them.

- Every counted failed login and every blocked request moves the account's deadline forward, also while the cleanup is
  disabled, so enabling it later starts from current deadlines.
- The maintenance runs once per minute outside the authentication path. A short Redis lease lets one instance work per
  tick, every step handles at most 256 accounts, and all reads go to the primary. An account whose password-history IP
  list still exists gets its deadline moved to the end of that history instead of being removed.
- Accounts written by an earlier release have no deadline. After the upgrade they stay listed for at least R. The same
  re-arm runs whenever the maintenance has not run for more than ten minutes, for example after a rollback or while
  `cleanup_enabled` was `false`.
- `cleanup_enabled: false` stops removals. The flush endpoints still remove an account immediately.
- The lifecycle needs Redis 6.2 or newer. Its keys share the hash slot of the affected-account set and start with
  `storage.redis.prefix`, so prefix-scoped ACLs keep working. When the prefix contains braces that prevent a same-slot
  key, the maintenance removes nothing, logs a warning, and counts the step `refused`.

The maintenance reports `bruteforce_affected_accounts_maintenance_total{action}`,
`bruteforce_affected_accounts_maintenance_errors_total{step}`, and `bruteforce_affected_accounts_members{key}`; see
[Metrics](metrics.md#brute-force-metrics). During a rolling upgrade, keep old and new instances side by side for less
than R.

## Listing and Flushing by Login Name

Brute-force state is attributed to the account that authentication resolved for a login name. When a backend finds a
user, also on a wrong password, Nauthilus stores a mapping from the login name, per protocol and OIDC client, to that
account. An alias address therefore maps to the account of its mailbox.

`POST /api/v1/bruteforce/list` checks the names in `accounts` literally by default (`account_resolution` omitted or
`none`). Since 4.1.0 the request can also check the accounts stored for each name:

```json
{
  "accounts": ["alias@example.test"],
  "account_resolution": "account_mapping"
}
```

- `account_mapping` requires 1 to 100 distinct `accounts`. Fewer or more names, a request without `accounts`, and an
  unknown mode are answered with HTTP `400`.
- Every name is checked literally and together with its mapped accounts. The account section of the response echoes
  `account_resolution` and adds `resolutions`, one entry per requested name and independent of paging, with `input`,
  `status`, `source`, `accounts`, `checked`, `matched`, `literal_match`, and `error`.
- `status` is `mapped` (one stored account), `unmapped` (none; only the literal name was checked), `ambiguous`
  (several; all were checked), or `error` (the mappings could not be read). An `error` leaves the result undecided: the
  listing sets `error` and is answered with HTTP `500`.
- `accounts` keeps its meaning, and paging applies to the matched accounts. IP filters keep working on the separate IP
  section; the listing links no IP address to an account.
- The listing only reads. It does not call the Lua cache-flush callback and flushes, counts, or writes nothing.

A mapping exists only for login names that were used for a login, for example not for an alias known only to LDAP. It
is a cache that is not re-verified against the backend and can be stale after renames or removals. Names are compared
byte-exact without case folding. The resolution scans the user-hash shard on the Redis primary that owns it, also when
reads are otherwise routed to replicas, and one Redis read deadline bounds it. The admin client exposes the mode as
`bruteforce list --via-mapping`; see the [admin client guide](../guides/admin-client.md).

The user cache flush (`/api/v1/cache/flush`) uses the same mappings when no Lua cache-flush callback returns an
account. Since 4.1.0 a failed mapping read stops the flush before any account or brute-force state is removed and is
answered with HTTP `503` `Account mapping lookup failed`; the asynchronous variant marks its job failed. Earlier
releases silently flushed only the literal name in that case. A retry is safe. The flush also no longer removes the
mapping fields and accounts of other users whose login names start with the flushed name followed by `|`.

## Tenants

With [tenants](listeners-and-tenants.md), brute-force protection splits its state into network state and account
state.

| State | Scope |
|---|---|
| Network buckets | Global, unless the bucket rule sets `filter_by_tenant`: then each listed tenant counts in its own bucket. |
| Bans, verification leases, tolerations, and the address-wide password history | Global. They protect the client network, whatever tenant the request named. |
| Account-scoped password history (`pw_hist:{<tenant>\x1f<account>:<ip>}:...`) | Tenant-qualified. |
| Address set of an account (`pw_hist_ips:<tenant>\x1f<account>`) | Tenant-qualified. |
| Repeating-wrong-password window of a request without a username | Tenant-qualified. |
| Pass-through login budget of the [account affinity](#account-affinity-pass-through) | Tenant-qualified. |
| Burst gate of a login (username or account, scoped client IP, protocol, and OIDC client) | Tenant-qualified. |

A ban is written per network and not per tenant. When a tenant-filtered bucket bans a network, the ban also applies
to requests of other tenants whenever one of their active rules has the same `cidr`. Give tenant-specific rules a
`cidr` of their own if a tenant must not inherit the bans of another one. The network-based brute-force flush removes
the buckets of every tenant; the user cache flush restricted to one tenant removes only that tenant's filtered buckets.

Account state is qualified like the positive cache, so equal account names of different tenants never share it. The
default tenant keeps its existing keys, so a deployment without named tenants sees no change. Affinity windows, known
networks, and known facts of a named login follow its account-mapping field, which is tenant-qualified already.

The [affected-account index](#affected-accounts) holds plain account names. Its listing shows the addresses of all
tenants, its maintenance keeps a name while any tenant still has history for it, and the administrative user flush
removes the account state of every tenant.

### Restricting management requests to one tenant

`POST /api/v1/bruteforce/list` accepts an optional `tenant` field (`default` names the implicit default tenant):

```json
{
  "accounts": ["alice@example.test"],
  "tenant": "acme"
}
```

- A restricted listing shows only the tenant's password-history addresses. Accounts stay listed with an empty list
  when they have no history in that tenant, because the index cannot tell which tenant an expired history belonged to.
- Ban entries stay global.
- With `account_resolution: account_mapping`, login names resolve only through the tenant's own account mappings.
- An unknown tenant is answered with HTTP `400`. Without `tenant`, the listing covers every tenant.

The user cache flush (`/api/v1/cache/flush` and its `/async` variant) accepts the same optional `tenant` field. A
restricted flush removes only the tenant's account mappings and the accounts they map to, its positive-cache entries,
its account brute-force state, and its OIDC tokens. The network buckets and bans of the flushed history addresses are
global and are flushed as before. The account leaves the affected-account index only when no other tenant still has
history for it.

The network-based brute-force flush (`/api/v1/bruteforce/flush`) has no tenant field. The
[admin client](../guides/admin-client.md) exposes the tenant restriction as `--tenant` for `cache flush`,
`cache flush-file`, and `bruteforce list`.

## Policy Attributes

When a checkpoint schedules `authn/builtin/brute_force`, Nauthilus exports both global brute-force facts and generated per-bucket facts. Bucket names become policy-safe identifier segments:

| Bucket name | Policy segment | Example attribute |
|---|---|---|
| `login_rule` | `login_rule` | `auth.brute_force.bucket.login_rule.ratio` |
| `IMAP Short` | `imap_short` | `auth.brute_force.bucket.imap_short.over_limit` |
| `24h` | `b_24h` | `auth.brute_force.bucket.b_24h.repeating` |

The generated bucket attributes include:

- `matched`
- `count`
- `limit`
- `effective_limit`
- `remaining`
- `ratio`
- `over_limit`
- `already_banned`
- `repeating`

Global brute-force policy attributes also include toleration facts:

| Attribute | Meaning |
|---|---|
| `auth.brute_force.toleration.active` | The address is tolerated. |
| `auth.brute_force.toleration.mode` | `disabled` (no `tolerate_ttl` for the address), `static`, or `adaptive`. A failed counter read reports `static` and is not tolerated. |
| `auth.brute_force.toleration.custom` | A `custom_tolerations` entry matched the address. |
| `auth.brute_force.toleration.positive` | Distinct accounts with a successful login within the window. |
| `auth.brute_force.toleration.negative` | Failed login attempts within the window. |
| `auth.brute_force.toleration.max_negative` | Tolerated failures, `floor(percent * positive / 100)`. |
| `auth.brute_force.toleration.percent` | Applied toleration share. |
| `auth.brute_force.toleration.ttl_seconds` | Applied window. |
| `auth.brute_force.toleration.suppressed_block` | Toleration prevented a ban that would otherwise have been applied. |

Use these when a policy needs to distinguish "bucket pressure exists" from "the request was tolerated by reputation".
See [Toleration](#toleration) for the counting rules.

`auth.brute_force.pass_through` is true when the [affinity pass-through](#account-affinity-pass-through) admitted the
request through an active ban to its credential check. For such a request `auth.brute_force.triggered` is false, while
the bucket facts and `auth.brute_force.repeating` still describe the banned network. A custom rule that denies on
`repeating` therefore also denies admitted requests; deny on `triggered` instead.

Normalized bucket identifiers must be unique. If two bucket names normalize to the same policy segment, the policy snapshot fails validation. For the full attribute list and YAML examples, see [Auth Policy Reference](auth-policy.md) and [Auth Policy Configuration Guide](../guides/auth-policy-configuration.md).

## Policy-Owned Side Effects

`authn/builtin/brute_force` emits read-only policy facts. Mutable side effects are owned by the selected policy
decision.

The effect `authn/brute_force_update` updates the brute-force state without dispatching Lua actions. The built-in
`authn/standard_auth` RBL, relay-domain, and Lua environment rejects select it with the rejecting control as `feature`
and `environment`, so the update counts the unverified request only when `learning` lists that control:

```yaml
then:
  decision: deny
  obligations:
    - id: authn/brute_force_update
      parameters:
        feature: rbl
        environment: rbl
```

The built-in brute-force reject selects no update since 4.2.4: a request rejected by an active ban is never counted;
see [Counting and Bans](#counting-and-bans). A custom rule that replaces it should not select
`authn/brute_force_update` either; the effect would count nothing for such a request. Without the effect, a policy
can still deny or tempfail, but it does not update brute-force state. Lua actions such as a
`brute_force` action type run only when a rule selects their `authn/lua_action_<name>` effect. In `mode: observe`,
Nauthilus reports planned obligations but does not execute mutable side effects.

A request answered by a built-in rule carries only the built-in effects. A post-action listed on a configured rule,
for example a login log, therefore never runs for a brute-force reject after a ban hit closed the remaining pre-auth
providers. Declare such post-actions as [terminal post-actions](auth-policy.md#terminal-post-actions) of the target;
they run once for every answered request, whichever rule answered it.

## Notes

- `ip_allowlist` is the current canonical name.
- `protocols` now belongs inside the brute-force block.
- learning names use the current control names, for example `rbl`, not `realtime_blackhole_lists`.
- `brute_force` as a learning name is retired since 4.2.4: it has no effect and logs a deprecation warning.
- old neural-network configuration is not part of the current public configuration model.
- The Redis keys of brute-force protection, their types, and their lifetimes are listed under
  [Brute-Force Protection](../developer/data-stores/redis-keyspace.md#31-brute-force-protection) in the Redis Keyspace
  Reference. The evidence that the ClickHouse plugin records for bans, counted increments, and ban hits is described in
  the [ClickHouse Data Model Reference](../developer/data-stores/clickhouse-data-model.md#43-nauthilusbruteforce_lifecycle).
