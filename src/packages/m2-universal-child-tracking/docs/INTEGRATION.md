# M2 Universal Child Tracking Module — Integration Guide

- **Command**: `M2-CMD-UCTM-001`
- **Internal Technical ID**: `m2UniversalChildTrackingModule`
- **Display Name**: `M2 Child Tracking`
- **Module Code**: `MOD-14`
- **Version**: `1.0.0`

## 1. Zero-Coupling Portability Principle

`@m2/universal-child-tracking` (`src/packages/m2-universal-child-tracking/`) has **zero** imports or assumptions tied to any specific child app (`M2 Schools`, `M2 Ledger Book`, `M2 Hotels`, `M2 Transit`). Each host application injects three lightweight adapter interfaces:

1. **`UctmStorageAdapter`** — persists configuration, encrypted/opaque tokens, offline queue, and history (`createLocalStorageAdapter()` in browser/PWA, AsyncStorage/SecureStore in mobile, or `createMemoryStorageAdapter()` in tests).
2. **`UctmEndpointProvider`** — supplies the approved default Tracking API endpoint configured for the host application (never hardcoded credentials).
3. **`UctmIdentityAdapter`** — binds the child app's domain user/child/guardian model (`validateChildEntity`, `verifyGuardianIdentity`, `getActiveIdentityContext`).

## 2. Integrating Into Any Child App

```ts
import {
  M2UniversalChildTrackingModule,
  createLocalStorageAdapter,
} from '@m2/universal-child-tracking';

const tracking = new M2UniversalChildTrackingModule({
  storage: createLocalStorageAdapter('m2_ledger_book:'),
  endpointProvider: {
    getDefaultApiEndpoint: () => approvedMasterConfig.trackingApiUrl,
  },
  identity: {
    getActiveIdentityContext: () => ({
      tenantId: activeBusiness.id,
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
    }),
    validateChildEntity: async (childId, tenantId) => lookupDomainSubject(childId, tenantId),
    verifyGuardianIdentity: async (guardianId, familyId, tenantId) =>
      lookupAuthorizedGuardian(guardianId, familyId, tenantId),
  },
  initialConfig: {
    childAppName: 'M2 Ledger Book',
    childAppCategory: 'finance',
    tenantId: activeBusiness.id,
  },
});

await tracking.initialize();
await tracking.connectTrackingApi();
await tracking.registerChildApp();
await tracking.pairDevice({ deviceName: 'Store POS Terminal 01', platform: 'android' });
```

## 3. Anti-Silent Tracking & Explicit Consent

- Location capture and transmission **always fail closed** with `UCTM_CONSENT_REQUIRED` or `UCTM_PERMISSION_DENIED` unless:
  1. `explicitUserConsent === true`
  2. `explicitGuardianConsent === true`
  3. OS/Browser foreground (and optional background) permission is `'granted'`

## 4. Portable ZIP Export / Import (`MOD-07` & Cross-App Registry)

Use `exportPortableZip()` to bundle `manifest.json`, `index.html`, `config.schema.json`, `compatibility.json`, and SHA-256 `integrity.json` into `m2-universal-child-tracking-v1.0.0.zip`. Import into any M2 host supporting ZIP or JSON manifest module registration.
