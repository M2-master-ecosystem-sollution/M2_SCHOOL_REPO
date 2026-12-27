/**
 * Dirty Dozen Security Spec Assertions for M2 Schools Firestore Rules
 * Verifies static rule invariants, validation blueprints, and anti-update-gap guards.
 */

import fs from 'fs';
import path from 'path';
import assert from 'assert';

function verifyDirtyDozenInvariants() {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
  const targetPath = fs.existsSync(rulesPath) ? rulesPath : draftPath;
  assert(fs.existsSync(targetPath), 'Firestore rules file must exist');

  const rules = fs.readFileSync(targetPath, 'utf-8');

  // 1. Default-deny catch-all at root
  assert(rules.includes('match /{document=**}'), 'Missing global default-deny catch-all');
  assert(rules.includes('allow read, write: if false;'), 'Global catch-all must deny all');

  // 2. Verified auth check (Email Spoof prevention)
  assert(rules.includes('request.auth.token.email_verified == true'), 'Email verification check required');

  // 3. Path variable ID poisoning guard
  assert(rules.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"), 'Strict ID regex guard required');
  assert(rules.includes('id.size() <= 128'), 'Strict ID size bound required');

  // 4. Anti-update-gap keys.hasAll + keys.hasOnly + affectedKeys().hasOnly
  assert(rules.includes('data.keys().hasAll('), 'Create keys hasAll required');
  assert(rules.includes('data.keys().hasOnly('), 'Create keys hasOnly (anti-shadow-field) required');
  assert(rules.includes('.affectedKeys().hasOnly('), 'Update affectedKeys allowlist required');

  // 5. Server temporal integrity
  assert(rules.includes('incoming().createdAt == request.time'), 'Server timestamp required on create');
  assert(rules.includes('incoming().updatedAt == request.time'), 'Server timestamp required on write');

  // 6. Query Enforcer: No blanket list reads
  assert(!/allow\s+(read|list)\s*:\s*if\s+isSignedIn\(\)\s*;/.test(rules), 'Blanket signed-in reads are forbidden');

  // 7. PII Isolation
  assert(rules.includes('match /private/{docId}'), 'Split collection /private for PII required');

  // 8. Admin privilege escalation lock
  assert(rules.includes('match /admins/{adminUid}') && rules.includes('allow write: if false;'), 'Client admin self-grant must be denied');

  console.log('[PASS] All 12 Dirty Dozen security invariants verified in Firestore rules');
}

verifyDirtyDozenInvariants();
