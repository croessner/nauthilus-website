---
title: Policy
description: Lua API for emitting request-local policy attributes
keywords: [Lua, Policy, Attributes]
sidebar_position: 21
---

# Policy

```lua
local nauthilus_policy = require("nauthilus_policy")
```

The `nauthilus_policy` module is available to request-time Lua environment and subject sources. It emits Lua-owned custom attributes into the active policy decision context.

Registry scripts also use the global `nauthilus_policy.register_attribute(...)` function during policy snapshot compilation. Runtime plugins use the module function documented here.

Since 4.2.3 `register_attribute` accepts an optional `provenance` field with the same vocabulary as native plugin
descriptors: `server_observed` (derived only from data the server observed, such as the host-resolved client address
and server-side lookups keyed by it), `request_derived` (the client can choose or influence the value), or omitted (no
claim, the default). Any other value fails the registry script. Host features that key a security boundary on a fact
value, such as the [brute-force account affinity](../configuration/brute-force.md#fact-keyed-affinity), accept only
`server_observed` facts. Response-detail facts never inherit the claim.

```lua
nauthilus_policy.register_attribute({
  id = "lua.network.asn",
  stage = "pre_auth",
  category = "environment",
  type = "string",
  provenance = "server_observed",
  description = "ASN of the host-resolved client address",
})
```

## nauthilus\_policy.emit\_attribute

Records one registered Lua-owned policy attribute.

### Syntax

```lua
nauthilus_policy.emit_attribute({
  id = "lua.plugin.example.risky",
  value = true,
  details = {
    status_message = "Policy violation",
  },
})
```

### Parameters

- `id` (string): Registered attribute ID.
- `value` (boolean/string/number/table): Attribute value. The Lua value must match the registered attribute type.
- `details` (table, optional): Detail values keyed by registered detail name.

### Types

| Registry type | Lua value | Runtime value |
|---|---|---|
| `bool` | boolean | boolean |
| `string` | string | string |
| `string_list` | array table of strings | string list |
| `number` | number | number |
| `ip` | string | IP address |
| `cidr` | string | network prefix |
| `datetime` | RFC3339 string | timestamp |

### Validation

Emission fails if:

- the attribute is not registered in the active policy snapshot;
- the attribute is not Lua-owned;
- the registered stage does not match the current Lua runtime stage;
- the active operation is not listed in the registry definition;
- the value or detail type does not match the registry definition;
- a detail exceeds its registered `max_length`.

Failures abort the Lua execution like other Lua runtime errors.

### Test Mode

`--test-lua` provides a fixture-aware mock for `nauthilus_policy.emit_attribute`. The mock records emitted attributes for `policy.expected_calls`, but it does not build or validate a real policy snapshot. See [Lua Test Framework](../guides/lua-test-framework.md#policy).

### Example

Registry script:

```lua
nauthilus_policy.register_attribute({
  id = "lua.plugin.geoip.rejected",
  stage = "subject_analysis",
  operations = { "authenticate" },
  category = "environment",
  type = "bool",
  description = "GeoIP rejection flag",
  details = {
    status_message = {
      type = "string",
      sensitivity = "public",
      purpose = "response_message",
      max_length = 256,
    },
  },
})
```

Subject source script:

```lua
local nauthilus_policy = require("nauthilus_policy")

nauthilus_policy.emit_attribute({
  id = "lua.plugin.geoip.rejected",
  value = true,
  details = {
    status_message = "Policy violation",
  },
})
```

Policy rule:

```yaml
policy:
  namespaces:
    authn:
      schema_contributions:
        lua:
          registry_scripts:
            - "/etc/nauthilus/lua-plugins.d/policy/registry.lua"
      policy_sets:
        configured:
          visibility: private
          rules:
            - name: deny_geoip_rejection
              checkpoint: auth_decision
              actions: [authenticate]
              if:
                attribute: lua.plugin.geoip.rejected
                is: true
              then:
                decision: deny
                response_marker: auth.response.fail
                response_message:
                  from: attribute_detail
                  attribute: lua.plugin.geoip.rejected
                  detail: status_message
                  fallback: "Invalid login or password"
```

For the bundled plugin attributes, see [Lua Policy Plugins](../guides/lua-policy-plugins.md).

## Localized Policy Response Pattern

Lua should emit stable facts, not i18n keys derived from free text. Keep `nauthilus_builtin.status_message_set(...)` as fallback text for existing non-localized behavior, then map the emitted fact to `response_message.from: i18n` in YAML.

Lua:

```lua
local policy = require("nauthilus_policy")

if account_status == "locked" then
  nauthilus_builtin.status_message_set("Login failed because the account is locked.")
  policy.emit_attribute({
    id = "lua.company.account_status",
    value = "locked",
  })
end
```

Policy:

```yaml
then:
  decision: deny
  response_marker: auth.response.fail
  response_message:
    from: i18n
    i18n_key: policy.company.account_locked
    fallback: "Login failed because the account is locked."
```

Lua can also emit a language candidate:

```lua
policy.emit_attribute({
  id = "lua.company.preferred_language",
  value = "en",
})
```

Policy decides whether that value becomes response-rendering metadata:

```yaml
then:
  decision: deny
  response_marker: auth.response.fail
  response_language:
    from: attribute
    attribute: lua.company.preferred_language
    fallback: en
  response_message:
    from: i18n
    i18n_key: policy.company.account_locked
    fallback: "Login failed because the account is locked."
```

For complete examples, see [Auth Policy I18N Guide](../guides/auth-policy-i18n.md). For Lua-owned localization helpers, see [I18N](i18n.md).
