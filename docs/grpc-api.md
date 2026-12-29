---
title: gRPC Authority APIs
description: Typed gRPC authentication and authority backend APIs for Nauthilus
keywords: [API, gRPC, Protobuf, Authentication, AuthService, IdentityBackendService, Authority]
sidebar_position: 11
---

# gRPC Authority APIs

Nauthilus exposes typed protobuf APIs on the authority listener. The same listener can serve two use cases:

- external backchannel clients that call `nauthilus.auth.v1.AuthService`;
- Nauthilus edge instances that use `nauthilus.auth.v1.AuthService` and `nauthilus.identity.v1.IdentityBackendService` as a remote authority backend.

The AuthService reuses the same authentication pipeline as `/api/v1/auth/json` and `/api/v1/auth/cbor`: backend selection, policy evaluation, brute-force handling, Lua subject sources, post-actions, metrics, logging, cache behavior, and list-account semantics stay aligned.

The identity backend service is an internal authority surface for split edge/authority deployments. Browser clients and ordinary service clients should not call it directly.

## Listener Configuration

```yaml
runtime:
  servers:
    grpc:
      authority:
        enabled: true
        address: "127.0.0.1:9444"
        backend_refs:
          enabled: false
        keep_alive:
          max_connection_age: 5m
          max_connection_age_grace: 60s
          max_connection_idle: 0s
          min_ping_interval: 10s
          permit_without_stream: true
        tls:
          enabled: false
          cert: ""
          key: ""
          client_ca: ""
          min_tls_version: "TLS1.2"
          require_client_cert: false
```

The default address is loopback-only. Plaintext gRPC is only accepted on loopback addresses. Use TLS and usually mTLS before exposing the listener to another host or container network.

Enabling the listener always registers `nauthilus.auth.v1.AuthService`. Backend references are opt-in and default to disabled. Set `runtime.servers.grpc.authority.backend_refs.enabled: true` only when this listener must also serve `nauthilus.identity.v1.IdentityBackendService`, as required by a split edge/authority deployment. Enabling backend references requires Redis; startup fails if no Redis-backed or injected backend-reference store is available.

`min_tls_version` accepts `TLS1.2` and `TLS1.3`; unset values default to `TLS1.2`. The gRPC listener always advertises HTTP/2 through ALPN and does not expose configurable cipher suites.

The listener sends an HTTP/2 GOAWAY after `keep_alive.max_connection_age` (default `5m`, with +/-10% jitter) and closes
the connection forcibly after `max_connection_age_grace` (default `60s`). Clients finish in-flight RPCs, reconnect, and
re-resolve the target, so connection-level load balancers such as a Kubernetes `ClusterIP` service can spread clients
over all replicas. Clients may send keepalive pings every `min_ping_interval` (default `10s`), also without active RPCs;
clients that ping more often are disconnected with `too_many_pings`. For an even per-RPC distribution, resolve all
replicas (for example a headless service with a `dns:///` target) and use the `round_robin` load-balancing policy. See
[Connection Ageing and Keepalive](configuration/server-configuration.md#connection-ageing-and-keepalive).

With `runtime.servers.http.middlewares.limit` enabled, the HTTP API and the gRPC listener draw on one shared concurrency
budget of `auth.pipeline.max_concurrent_requests`. A call beyond the budget is answered with `RESOURCE_EXHAUSTED`
(`Too many concurrent requests`) before tracing, logging, and caller authentication run, so it costs almost nothing.
Clients should back off and retry. See
[Concurrency Limit](configuration/server-configuration.md#concurrency-limit).

Timeouts are shared with HTTP authentication:

```yaml
runtime:
  timeouts:
    redis_read: 1s
    redis_write: 2s
    ldap_search: 3s
    ldap_bind: 3s
    ldap_modify: 5s
    lua_backend: 5s
    lua_script: 30s
```

## Caller Authentication

The gRPC listener uses the backchannel caller-auth configuration:

```yaml
auth:
  backchannel:
    basic_auth:
      enabled: true
      users:
        - username: "backchannel"
          password: "replace-with-a-long-random-secret"
          scopes:
            - "nauthilus:authenticate"
    oidc_bearer:
      enabled: true
```

Clients send credentials through gRPC metadata:

```text
authorization: Basic <base64(username:password)>
authorization: Bearer <access-token>
```

Scoped Basic credentials under `auth.backchannel.basic_auth.users` (since 4.1.0) hold exactly the scopes configured for them and need
the scopes of each RPC like a Bearer token. The optional top-level `username` and `password` form the unrestricted Basic
credential, which passes every scope check of the listener and is announced with a warning at startup; see the [Authority Scope Matrix](#authority-scope-matrix) and
[Backchannel Basic Credentials](rest-api.md#backchannel-basic-credentials).

Caller-auth failures are transport errors such as `Unauthenticated` or `PermissionDenied`. User authentication failures are domain decisions inside successful RPC responses.

Callers are never locked out. A rejected caller receives `UNAUTHENTICATED` after a fixed 300 ms delay. Unlike the HTTP
API, the gRPC listener has no per-client-IP failure budget. When the token
state or signing keys cannot be read, the listener answers `UNAVAILABLE` instead of a rejection, so clients should retry
that status. See [Backchannel Caller Rejections](rest-api.md#backchannel-caller-rejections).

Policy-localized status messages use gRPC metadata. A client can send language preference metadata:

```text
accept-language: de-DE,de;q=0.9,en;q=0.8
```

If an auth policy selected `response_message.from: i18n`, Nauthilus resolves the key at the gRPC response boundary. A policy-selected `response_language` takes precedence over incoming `accept-language`. The response field `status_message` carries the rendered text, and Nauthilus sends response metadata when localization selected a language:

```text
content-language: de
```

## Tenant Metadata

On a server with several [tenants](configuration/listeners-and-tenants.md), an authority call names its tenant in the
gRPC metadata `x-nauthilus-tenant`:

```text
x-nauthilus-tenant: acme
```

- Absent metadata means the implicit tenant `default`. Single-tenant callers send nothing.
- An unknown tenant, or more than one `x-nauthilus-tenant` value, fails the call with `InvalidArgument`.
- An authority pinned with `runtime.servers.grpc.authority.tenant` serves that tenant only and ignores the metadata,
  even a repeated or unknown value; a value naming another tenant is logged at debug level. See
  [Edge and authority](configuration/listeners-and-tenants.md#edge-and-authority).
- The metadata is removed from the request metadata that policies and plugins see.

The request then walks only the tenant's backends and uses its tenant-qualified caches. TOTP enrollment and validation
on the authority use the TOTP issuer and skew of the tenant. An edge with a
[`remote` backend](configuration/database-backends/remote.md) forwards a named tenant this way and omits the default
tenant, so single-tenant edges stay compatible with older authorities. See
[Edge and authority](configuration/listeners-and-tenants.md#edge-and-authority).

## AuthService

```proto
package nauthilus.auth.v1;

service AuthService {
  rpc Authenticate(AuthRequest) returns (AuthResponse);
  rpc LookupIdentity(LookupIdentityRequest) returns (AuthResponse);
  rpc ListAccounts(ListAccountsRequest) returns (ListAccountsResponse);
}
```

### Authenticate

`Authenticate` mirrors the JSON and CBOR auth request model. `username` and `password` are required for normal password authentication. Optional request fields carry the same protocol, client, TLS, OIDC, and login-attempt metadata as the REST request fields.

Since 4.4.0, `further_protocols` asks in the same check which other protocols the password is good for. See
[Several protocols in one check](configuration/app-passwords.md#several-protocols-in-one-check).

Authentication failures return `decision=AUTH_DECISION_FAIL` with `ok=false`. Temporary backend or policy failures return `decision=AUTH_DECISION_TEMPFAIL`. Unexpected server errors are reported as gRPC transport errors.

### LookupIdentity

`LookupIdentity` resolves identity data without a password check. It is used by flows that already have a trusted session or need account and attribute materialization after another authority operation. In split edge/authority deployments it lets the edge resolve user attributes without local LDAP or Lua backend access.

### ListAccounts

`ListAccounts` is the gRPC equivalent of `mode=list-accounts`. It does not emulate HTTP query parameters.

### AuthResponse

```proto
enum AuthDecision {
  AUTH_DECISION_UNSPECIFIED = 0;
  AUTH_DECISION_OK = 1;
  AUTH_DECISION_FAIL = 2;
  AUTH_DECISION_TEMPFAIL = 3;
}

message AuthResponse {
  bool ok = 1;
  AuthDecision decision = 2;
  string session = 3;
  string account_field = 4;
  string totp_secret_field = 5;
  uint32 backend = 6;
  map<string, nauthilus.common.v1.AttributeValues> attributes = 7;
  string status_message = 8;
  string error = 9;
  nauthilus.common.v1.BackendRef backend_ref = 10;
  string totp_recovery_field = 11;
  string unique_user_id_field = 12;
  string display_name_field = 13;
  repeated string groups = 14;
  repeated string group_dns = 15;
  repeated string accepted_protocols = 16;
  bool no_store = 17;
}
```

`account_field`, `unique_user_id_field` and `display_name_field` name attributes; the values are in `attributes`. A name is
empty when the backend sets none. See [Account and unique user ID](rest-api.md#account-and-unique-user-id).

`backend_ref` is present when the authority wants the caller to continue later operations against the same authority-side backend selection. The edge stores it as an opaque handle and sends it back for MFA, WebAuthn, and identity follow-up operations.

### ListAccountsResponse

```proto
message ListAccountsResponse {
  repeated string accounts = 1;
  string session = 2;
}
```

## IdentityBackendService

This service is registered only when `runtime.servers.grpc.authority.backend_refs.enabled` is explicitly set to `true`. Leaving the setting unset keeps the listener usable for `AuthService` clients without exposing the persistent identity/MFA continuation surface.

```proto
package nauthilus.identity.v1;

service IdentityBackendService {
  rpc ResolveUser(ResolveUserRequest) returns (UserSnapshotResponse);
  rpc GetMFAState(GetMFAStateRequest) returns (MFAStateResponse);
  rpc BeginTOTPRegistration(BeginTOTPRegistrationRequest) returns (BeginTOTPRegistrationResponse);
  rpc FinishTOTPRegistration(FinishTOTPRegistrationRequest) returns (MFAWriteResponse);
  rpc VerifyTOTP(VerifyTOTPRequest) returns (VerifyTOTPResponse);
  rpc DeleteTOTP(DeleteTOTPRequest) returns (MFAWriteResponse);
  rpc GenerateRecoveryCodes(GenerateRecoveryCodesRequest) returns (GenerateRecoveryCodesResponse);
  rpc UseRecoveryCode(UseRecoveryCodeRequest) returns (UseRecoveryCodeResponse);
  rpc DeleteRecoveryCodes(DeleteRecoveryCodesRequest) returns (MFAWriteResponse);
  rpc GetWebAuthnCredentials(GetWebAuthnCredentialsRequest) returns (WebAuthnCredentialsResponse);
  rpc SaveWebAuthnCredential(SaveWebAuthnCredentialRequest) returns (MFAWriteResponse);
  rpc UpdateWebAuthnCredential(UpdateWebAuthnCredentialRequest) returns (MFAWriteResponse);
  rpc DeleteWebAuthnCredential(DeleteWebAuthnCredentialRequest) returns (MFAWriteResponse);
}
```

This service exposes persistent identity and MFA data operations to trusted edge instances. It never returns TOTP secrets except during a fresh registration response, and it returns recovery codes only once when a new set is generated.

| RPC | Purpose |
| --- | --- |
| `ResolveUser` | Resolve released identity data, groups, attributes, MFA state, and an updated backend reference. |
| `GetMFAState` | Read public MFA state and optional public WebAuthn credential descriptors. |
| `BeginTOTPRegistration` | Create pending TOTP setup material with an idempotency key. |
| `FinishTOTPRegistration` | Verify the setup code and persist the TOTP secret on the authority side. |
| `VerifyTOTP` | Verify a TOTP code against authority-owned state. |
| `DeleteTOTP` | Remove TOTP state. |
| `GenerateRecoveryCodes` | Generate and persist a fresh recovery-code set. |
| `UseRecoveryCode` | Consume one recovery code and return the remaining count. |
| `DeleteRecoveryCodes` | Remove all recovery codes for the user. |
| `GetWebAuthnCredentials` | Read public WebAuthn credentials for ceremony setup. |
| `SaveWebAuthnCredential` | Persist a new WebAuthn credential after registration. |
| `UpdateWebAuthnCredential` | Update a credential, including sign-count changes after login. |
| `DeleteWebAuthnCredential` | Delete a credential by credential id. |

### Request Context

Identity backend requests include a `RequestContext`. It carries transport-neutral metadata from the edge:

- username and protocol metadata;
- client IP, port, hostname, and user-agent fields;
- TLS client certificate fields when available;
- OIDC client id and SAML entity id;
- login-attempt counter;
- arbitrary safe metadata attributes;
- `edge_instance`, `edge_request_id`, and `requested_language`.

The authority uses this context for logging, policy decisions, backend-reference validation, and localized safe messages.

### User Snapshot

`ResolveUser` returns a `UserSnapshot`:

| Field | Meaning |
| --- | --- |
| `username` | Resolved username. |
| `account` | Account value selected by the authority. |
| `unique_user_id` | Stable user id for IdP subject materialization. |
| `display_name` | Released display name. |
| `attributes` | Released attributes requested by the edge and allowed by policy. |
| `groups` | Released group names. |
| `group_dns` | Released group DNs. |
| `backend` | Updated backend reference. |
| `mfa` | Public MFA state. |

The `AttributeRequest` inside `ResolveUserRequest` lets the edge request specific attributes, standard identity fields, group names, group DNs, and missing-attribute diagnostics.

### MFA State

`MFAState` contains public state only:

| Field | Meaning |
| --- | --- |
| `has_totp` | Whether a TOTP secret exists. |
| `recovery_code_count` | Number of remaining recovery codes. |
| `has_webauthn` | Whether at least one WebAuthn credential exists. |
| `webauthn_credentials` | Public WebAuthn credential descriptors. |
| `preferred_method` | Authority-selected preferred MFA method. |

`WebAuthnCredential` contains credential id, public key, sign count, transports, backup flags, attestation type, display name, last-used timestamp, raw JSON, and relying-party ID (`rp_id`). It does not contain private key material.

`rp_id` (field 11) names the WebAuthn relying party the credential was registered for. It is empty for credentials
stored before Nauthilus recorded it; such credentials count for every relying party and are bound to the relying party
of their next successful login. Nauthilus uses it to scope every passkey use to the relying party of the request
tenant, see [Passkeys](configuration/listeners-and-tenants.md#passkeys). The authority stores and returns it unchanged.

## Backend References

```proto
message BackendRef {
  string type = 1;
  string name = 2;
  string protocol = 3;
  string authority = 4;
  string opaque_token = 5;
}
```

The opaque token is a handle to authority Redis state. It is not a serialized backend credential. The authority validates it on every follow-up operation.

The authority issues opaque backend-reference tokens only while `runtime.servers.grpc.authority.backend_refs.enabled` is `true`. The default-disabled mode returns normal `AuthService` results without creating authority-side backend-reference state.

Backend references bind to the authority-side backend, username, operation family, caller identity, and edge metadata. Missing, expired, malformed, or wrong-purpose references fail closed. Edges must not reconstruct backend state locally.

## Operation Status

Identity backend responses use a safe domain status:

```proto
enum OperationResult {
  OPERATION_RESULT_UNSPECIFIED = 0;
  OPERATION_RESULT_OK = 1;
  OPERATION_RESULT_FAIL = 2;
  OPERATION_RESULT_TEMPFAIL = 3;
  OPERATION_RESULT_DENIED = 4;
  OPERATION_RESULT_NOT_FOUND = 5;
  OPERATION_RESULT_CONFLICT = 6;
}

message OperationStatus {
  OperationResult result = 1;
  string error_code = 2;
  string safe_message = 3;
  string edge_request_id = 4;
  string authority_request_id = 5;
  repeated ErrorDetail details = 6;
}
```

Transport errors mean the RPC itself could not be accepted or completed. `OperationStatus` describes an accepted authority operation and is safe to expose to logs or user-facing error mapping when appropriate.

`AuthService` and the Policy `PolicyDecisionService` share one mapping for failures of the decision service. Public
status messages never contain wrapped diagnostic details.

| Failure category | gRPC status |
| --- | --- |
| Disabled decision route | `UNIMPLEMENTED` |
| Decision caller credentials rejected | `UNAUTHENTICATED` |
| Request-size, fact-count, concurrency, or rate limit exceeded | `RESOURCE_EXHAUSTED` |
| Other admission rejection (caller or invocation not permitted) | `PERMISSION_DENIED` |
| Caller authentication temporarily unavailable, runtime generation unavailable, or missing service dependency | `UNAVAILABLE` |

Earlier releases answered admission limits on `AuthService` with `INTERNAL`. Only the classified limits map to
`RESOURCE_EXHAUSTED`; treat other statuses as their own category rather than as capacity exhaustion.

### Recovery-Code Consumption Conflicts

`IdentityBackendService.UseRecoveryCode` consumes codes of replacement-only backends, such as Lua, under a Redis guard
per backend and identity (see [MFA Writes and Cached Identity State](developer/server-internals/mfa-cache-consistency.md)).
Two guard outcomes are transport errors:

| Condition | gRPC status | Meaning |
| --- | --- | --- |
| Another use of the same identity's recovery codes is still in progress after 5 s | `UNAVAILABLE` | Nothing was consumed. Retry later. |
| The guard expired before or during the write-back of the remaining codes | `ABORTED` | The consumption failed closed and the code is refused. If the guard expired during the write-back, the code is used up anyway. |

For both, the authority releases the idempotency key of the call, so a retry with the same `idempotency_key` is
accepted instead of failing as a replay with `ALREADY_EXISTS`.

## Authority Scope Matrix

When caller auth uses OIDC bearer tokens or scoped Basic credentials, the authority checks scopes independently from the edge's local `allowed_operations` list. The unrestricted Basic credential holds all of them.

| Scope | Typical RPCs |
| --- | --- |
| `nauthilus:authenticate` | `AuthService.Authenticate` |
| `nauthilus:lookup_identity` | `AuthService.LookupIdentity`, `IdentityBackendService.ResolveUser` |
| `nauthilus:list_accounts` | `AuthService.ListAccounts` |
| `nauthilus:mfa_read` | `GetMFAState`, MFA state included in `ResolveUser` |
| `nauthilus:mfa_verify` | `VerifyTOTP`, `UseRecoveryCode` |
| `nauthilus:mfa_write` | `BeginTOTPRegistration`, `FinishTOTPRegistration`, `DeleteTOTP`, `GenerateRecoveryCodes`, `UseRecoveryCode`, `DeleteRecoveryCodes` |
| `nauthilus:webauthn_read` | `GetWebAuthnCredentials`, WebAuthn credentials included in `GetMFAState` |
| `nauthilus:webauthn_write` | `SaveWebAuthnCredential`, `UpdateWebAuthnCredential`, `DeleteWebAuthnCredential` |
| `nauthilus:app_password_read` | `ListAppPasswords` |
| `nauthilus:app_password_write` | `AddAppPassword`, `DeleteAppPasswords` |
| `nauthilus:attribute_read` | Attribute release through `ResolveUser` |

Scope requirements are cumulative. The authority checks every scope required for an RPC, so listing an RPC in more than one row means AND semantics, not alternatives. In particular, `IdentityBackendService.UseRecoveryCode` requires both `nauthilus:mfa_verify` and `nauthilus:mfa_write`: it verifies the submitted code and consumes persistent recovery-code state. A caller holding only one of these scopes is denied with `PERMISSION_DENIED` and `missing required scope: ...`.

Grant only the scopes the caller needs. For a split edge, keep the local remote backend `allowed_operations` list aligned with the authority scopes.

## grpcurl Examples

Plaintext loopback listener with Basic backchannel authentication:

```bash
grpcurl \
  -plaintext \
  -H "authorization: Basic $(printf 'backchannel:replace-with-a-long-random-secret' | base64)" \
  -d '{
    "username": "alice@example.test",
    "password": "secret",
    "clientIp": "198.51.100.10",
    "protocol": "imap",
    "method": "plain",
    "authLoginAttempt": 1
  }' \
  127.0.0.1:9444 \
  nauthilus.auth.v1.AuthService/Authenticate
```

Lookup identity:

```bash
grpcurl \
  -plaintext \
  -H "authorization: Bearer ${ACCESS_TOKEN}" \
  -d '{
    "username": "alice@example.test",
    "clientIp": "198.51.100.10",
    "protocol": "oidc"
  }' \
  127.0.0.1:9444 \
  nauthilus.auth.v1.AuthService/LookupIdentity
```

List accounts:

```bash
grpcurl \
  -plaintext \
  -H "authorization: Bearer ${ACCESS_TOKEN}" \
  -d '{
    "username": "alice@example.test",
    "clientIp": "198.51.100.10",
    "protocol": "account-provider"
  }' \
  127.0.0.1:9444 \
  nauthilus.auth.v1.AuthService/ListAccounts
```

## Related Documentation

- [Split Identity Proxy Configuration](configuration/identity-proxy.md)
- [Remote Authority Backend](configuration/database-backends/remote.md)
- [Building a Distributed Identity Proxy](guides/distributed-identity-proxy.md)
