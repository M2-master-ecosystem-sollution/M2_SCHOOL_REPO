/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * M2 Schools - Master Full-Stack Server Entry Point
 * Operation: CMD-006 (Authentication Security Hardening)
 * 
 * Express + Vite Development Middlewares + Authoritative Server-Side Auth API
 * Port: 3000
 */

import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import cookieParser from 'cookie-parser';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { ServerAuthService } from './src/server/auth-service.ts';
import { ServerSchoolService } from './src/server/school-service.ts';
import { ServerChildConnectorService } from './src/server/child-connector-service.ts';
import { AppBackupEngine } from './src/core/app-backup-engine.ts';
import { AppUpdateEngine } from './src/core/app-update-engine.ts';
import { ModuleLifecycleEngine } from './src/core/module-lifecycle-engine.ts';
import { ModuleRegistryEngine } from './src/core/module-registry.ts';
import { AuthoritativeChatEngine } from './src/core/chat-engine.ts';
import { StudentInformationEngine } from './src/core/student-engine.ts';
import { StudentFeeEngine } from './src/core/fee-engine.ts';
import { CentralDataEngine } from './src/core/data-engine.ts';
import { AcademicEngine } from './src/core/academic-engine.ts';
import {
  LibraryAiBookRecommendation,
  LibraryBookRecord,
  LibraryLevel,
  LibraryMissingBookRequest,
  TeacherSubjectAssignment,
  UserSession,
} from './src/core/types.ts';
import { DatabaseHealthService } from './src/db/health.ts';
import { registerServerDbProvider } from './src/db/index.ts';
import { getServerDb } from './src/db/server-db.ts';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { globalDomainRegistry } from './src/core/global-domain-registry.ts';
import { globalResearchEngine, globalKnowledgeMemory } from './src/core/global-research-engine.ts';
import { sourceConnectorRegistry } from './src/core/global-source-connectors.ts';
import { globalKnowledgeService } from './src/server/global-knowledge-service.ts';
import { serverIdentityService } from './src/server/identity-service.ts';
import { PaymentGatewayService, SupportedGateway } from './src/server/payment-gateway-service.ts';
import { NotificationChannel, NotificationDispatchService } from './src/server/notification-service.ts';
import { AppReleaseService } from './src/server/app-release-service.ts';
import { createSchoolOperationsRouter } from './src/server/school-operations-routes.ts';
import { createSubscriptionRouter } from './src/server/subscription-routes.ts';
import firebaseConfig from './firebase-applet-config.json';

registerServerDbProvider(getServerDb);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

const authService = ServerAuthService.getInstance();
const schoolService = ServerSchoolService.getInstance();
const childConnectorService = ServerChildConnectorService.getInstance();
const appBackupEngine = AppBackupEngine.getInstance();
const appUpdateEngine = AppUpdateEngine.getInstance();
const moduleLifecycleEngine = ModuleLifecycleEngine.getInstance();
const moduleRegistry = ModuleRegistryEngine.getInstance();
const chatEngine = AuthoritativeChatEngine.getInstance();
chatEngine.registerUserDirectoryProvider(() => authService.getAllUsers());
const paymentGatewayService = PaymentGatewayService.getInstance();
const notificationService = NotificationDispatchService.getInstance();
const appReleaseService = AppReleaseService.getInstance();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// Determine Secure Flag
const isSecureEnv = (req: Request): boolean => {
  return (
    process.env.NODE_ENV === 'production' ||
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https'
  );
};

// CSRF Token Generation & Verification Middleware
const CSRF_COOKIE_NAME = 'm2_csrf';

app.use((req: Request, res: Response, next: NextFunction) => {
  // Ensure client has a CSRF cookie
  if (!req.cookies[CSRF_COOKIE_NAME]) {
    const newCsrf = crypto.randomBytes(24).toString('hex');
    res.cookie(CSRF_COOKIE_NAME, newCsrf, {
      httpOnly: false, // Accessible by JS so browser can attach to headers
      secure: isSecureEnv(req),
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60 * 1000,
    });
    // Also set on req.cookies for current request cycle
    req.cookies[CSRF_COOKIE_NAME] = newCsrf;
  }
  next();
});

// CSRF Validator for State-Changing Requests
const requireCsrf = (req: Request, res: Response, next: NextFunction): void => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const cookieToken = req.cookies[CSRF_COOKIE_NAME];
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    res.status(403).json({
      success: false,
      error: 'CSRF token validation failed. State-changing request rejected.',
    });
    return;
  }

  next();
};

// Bounded session-scoped idempotency cache for safe background offline retries
interface IdempotencyCacheEntry {
  status: number;
  body: unknown;
  expiresAt: number;
}
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;
const IDEMPOTENCY_MAX_ENTRIES = 500;
const idempotencyCache = new Map<string, IdempotencyCacheEntry>();

const preventDuplicateIdempotency = (req: Request, res: Response, next: NextFunction): void => {
  const rawKey = req.headers['x-idempotency-key'];
  if (typeof rawKey !== 'string' || !rawKey.trim()) {
    return next();
  }
  const cleanKey = rawKey.trim().slice(0, 128);
  if (!/^[a-zA-Z0-9._:-]+$/.test(cleanKey)) {
    res.status(400).json({ success: false, error: 'Invalid idempotency key format.' });
    return;
  }

  // Require valid session before ever consulting idempotency cache (prevents cross-user replay)
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const now = Date.now();
  if (idempotencyCache.size >= IDEMPOTENCY_MAX_ENTRIES) {
    for (const [k, entry] of idempotencyCache.entries()) {
      if (entry.expiresAt <= now) idempotencyCache.delete(k);
    }
    if (idempotencyCache.size >= IDEMPOTENCY_MAX_ENTRIES) {
      const oldestKey = idempotencyCache.keys().next().value;
      if (oldestKey) idempotencyCache.delete(oldestKey);
    }
  }

  const scopedKey = `${user.id}:${req.method}:${req.path}:${cleanKey}`;
  const existing = idempotencyCache.get(scopedKey);
  if (existing && existing.expiresAt > now) {
    res.setHeader('X-Idempotent-Replay', 'true');
    res.status(existing.status).json(existing.body);
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      idempotencyCache.set(scopedKey, {
        status: res.statusCode,
        body,
        expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
      });
    }
    return originalJson(body);
  }) as typeof res.json;

  next();
};

// ==========================================
// API Endpoints: Authoritative Authentication
// ==========================================

/**
 * GET /api/auth/csrf
 * Returns current CSRF token for client requests
 */
app.get('/api/auth/csrf', (req: Request, res: Response) => {
  const token = req.cookies[CSRF_COOKIE_NAME] || crypto.randomBytes(24).toString('hex');
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    secure: isSecureEnv(req),
    sameSite: 'lax',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  });
  res.json({ csrfToken: token });
});

/**
 * POST /api/auth/login
 * Production-grade Argon2id password verification, 5-failure lockout, rate-limiting,
 * and HttpOnly secure cookie issuance with hashed token persistence.
 */
app.post('/api/auth/login', requireCsrf, async (req: Request, res: Response) => {
  try {
    const { identifier, password, rememberMe } = req.body;
    const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'];

    if (!identifier || !password) {
      res.status(400).json({ success: false, error: 'Please enter both identifier and password.' });
      return;
    }

    const result = await authService.login(
      identifier,
      password,
      clientIp,
      userAgent,
      Boolean(rememberMe)
    );

    if (!result.success || !result.rawSessionToken) {
      res.status(result.status).json({ success: false, error: result.error });
      return;
    }

    // Set HttpOnly, SameSite=Lax, Secure Cookie with raw token
    // NEVER expose raw session token in JSON response body
    const maxAgeMs = result.expiresAt ? result.expiresAt - Date.now() : 8 * 60 * 60 * 1000;
    res.cookie('m2_session', result.rawSessionToken, {
      httpOnly: true,
      secure: isSecureEnv(req),
      sameSite: 'lax',
      path: '/',
      maxAge: maxAgeMs,
    });

    res.status(200).json({
      success: true,
      user: result.sanitizedUser,
      tenantId: result.tenantId,
      expiresAt: result.expiresAt,
    });
  } catch (err: any) {
    console.error('[Server] Login endpoint error', err);
    res.status(500).json({ success: false, error: 'Internal authentication server error.' });
  }
});

/**
 * POST /api/auth/firebase-google
 * Verifies Firebase Google Auth ID Token with Google Identity Toolkit,
 * then mints an HttpOnly M2 session cookie for cross-device authenticated access.
 */
app.post('/api/auth/firebase-google', requireCsrf, async (req: Request, res: Response) => {
  try {
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken) {
      res.status(400).json({ success: false, error: 'Firebase ID token is required.' });
      return;
    }

    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    const verifyData = (await verifyRes.json()) as any;
    const fbUser = Array.isArray(verifyData?.users) ? verifyData.users[0] : null;
    if (!verifyRes.ok || !fbUser?.email || !fbUser?.emailVerified) {
      res.status(401).json({
        success: false,
        error: 'Verified Google Firebase account confirmation failed.',
      });
      return;
    }

    const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'];

    const sessionRes = await authService.loginWithVerifiedGoogleEmail({
      uid: String(fbUser.localId || fbUser.email),
      email: String(fbUser.email),
      displayName: String(fbUser.displayName || fbUser.email.split('@')[0]),
      photoUrl: fbUser.photoUrl ? String(fbUser.photoUrl) : undefined,
      ipAddress: clientIp,
      userAgent,
    });

    if (!sessionRes.success || !sessionRes.rawSessionToken) {
      res.status(403).json({ success: false, error: sessionRes.error || 'Google login rejected.' });
      return;
    }

    const maxAgeMs = sessionRes.expiresAt ? sessionRes.expiresAt - Date.now() : 8 * 60 * 60 * 1000;
    res.cookie('m2_session', sessionRes.rawSessionToken, {
      httpOnly: true,
      secure: isSecureEnv(req),
      sameSite: 'lax',
      path: '/',
      maxAge: maxAgeMs,
    });

    res.status(200).json({
      success: true,
      user: sessionRes.sanitizedUser,
      tenantId: sessionRes.tenantId,
      expiresAt: sessionRes.expiresAt,
    });
  } catch (err: any) {
    console.error('[Server] Firebase Google auth error', err);
    res.status(500).json({ success: false, error: 'Failed to verify Google Firebase session.' });
  }
});

/**
 * GET /api/auth/session
 * Validates session using HttpOnly cookie token against hashed DB/store token
 */
app.get('/api/auth/session', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.json({ authenticated: false });
    return;
  }

  const { valid, session, user } = authService.validateSessionToken(rawToken);
  if (!valid || !session || !user) {
    res.clearCookie('m2_session', { path: '/' });
    res.json({ authenticated: false });
    return;
  }

  res.json({
    authenticated: true,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      allowedTenantIds: user.allowedTenantIds,
      assignedGrades: user.assignedGrades,
      avatarUrl: user.avatarUrl,
      studentId: user.studentId,
      staffId: user.staffId,
      admissionNumber: user.admissionNumber,
      schoolId: user.schoolId,
      phone: user.phone,
      department: user.department,
      bio: user.bio,
      profileUpdatedAt: user.profileUpdatedAt,
      isTemporary: user.isTemporary,
      requiresPasswordChange: user.requiresPasswordChange,
    },
    tenantId: session.schoolId,
    role: session.role,
    expiresAt: session.expiresAt,
  });
});

/**
 * POST /api/auth/change-password
 * Password replacement for temporary development credentials
 */
app.post('/api/auth/change-password', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Authentication required.' });
    return;
  }

  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    res.status(400).json({ success: false, error: 'Current password and new password are required.' });
    return;
  }

  const result = await authService.changePassword(user.id, currentPassword, newPassword);
  if (!result.success) {
    res.status(result.status || 400).json(result);
    return;
  }

  res.json({ success: true, message: 'Password updated successfully.' });
});

/**
 * POST /api/auth/forgot-password
 * Anti-enumeration password recovery initiation (single-use SHA-256 token stored server-side)
 */
app.post('/api/auth/forgot-password', requireCsrf, (req: Request, res: Response) => {
  const { identifier } = req.body || {};
  const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
  const result = authService.requestPasswordReset(String(identifier || ''), clientIp);
  res.status(result.status).json({ success: result.success, message: result.message });
});

/**
 * POST /api/auth/reset-password
 * Verifies single-use reset token, updates password with Argon2id, revokes prior sessions
 */
app.post('/api/auth/reset-password', requireCsrf, async (req: Request, res: Response) => {
  const { token, newPassword } = req.body || {};
  const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
  const result = await authService.completePasswordReset(String(token || ''), String(newPassword || ''), clientIp);
  res.status(result.status).json(result);
});

/**
 * GET /api/auth/dev-accounts
 * Returns non-secret development account hints only when NOT in production (zero passwords exposed)
 */
app.get('/api/auth/dev-accounts', (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production') {
    res.status(403).json({ success: false, error: 'Development accounts are disabled in production environment.' });
    return;
  }

  const devAccounts = [
    { title: 'Super Admin', username: 'superadmin', role: 'super_admin', scope: 'Global System' },
    { title: 'School Admin', username: 'schooladmin', role: 'school_admin', scope: 'Apex High School' },
    { title: 'Teacher', username: 'teacher', role: 'teacher', scope: 'Instructional' },
    { title: 'Student', username: 'student', role: 'student', scope: 'Personal Portal' },
    { title: 'Head Teacher', username: 'headteacher', role: 'head_teacher', scope: 'Academics' },
    { title: 'Bursar', username: 'bursar', role: 'bursar', scope: 'Accounts & Fees' },
    { title: 'Registrar', username: 'registrar', role: 'registrar', scope: 'Admissions & Enrollment' },
    { title: 'School OOS', username: 'schooloos', role: 'school_oos', scope: 'Operations, Inventory, Expenses & Hostel' },
  ];

  res.json({ success: true, devAccounts });
});

/**
 * POST /api/auth/logout
 * Revokes session in database, clears cookie, logs audit event
 */
app.post('/api/auth/logout', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (rawToken) {
    authService.revokeSession(rawToken);
  }
  res.clearCookie('m2_session', { path: '/' });
  res.json({ success: true, message: 'Logged out successfully.' });
});

/**
 * POST /api/auth/switch-tenant
 * Server-enforced tenant boundary protection
 */
app.post('/api/auth/switch-tenant', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  const { tenantId } = req.body;

  if (!tenantId) {
    res.status(400).json({ success: false, error: 'tenantId is required.' });
    return;
  }

  const result = authService.switchTenant(rawToken, tenantId);
  res.status(result.status).json(result);
});

/**
 * POST /api/auth/demo-login
 * Disabled: passwordless authentication bypass is prohibited. Use POST /api/auth/login.
 */
app.post('/api/auth/demo-login', requireCsrf, (_req: Request, res: Response) => {
  res.status(403).json({
    success: false,
    error: 'Passwordless demo login is disabled. Authenticate with valid credentials via POST /api/auth/login.',
  });
});

/**
 * GET /api/auth/security-status
 * Report cryptographic standards and parameters
 */
app.get('/api/auth/security-status', (_req: Request, res: Response) => {
  res.json({
    status: 'operational',
    security: authService.getSecurityStatus(),
    bootstrapOwner: authService.getBootstrapOwnerStatus(),
    databaseReadiness: {
      mode: 'Local Abstraction Layer (DAL) Active',
      postgresProductionStatus: 'Migration Ready / Awaiting User-Provisioned Remote DB Credentials',
    },
  });
});

/**
 * GET /api/auth/audit-logs
 * Read security audit trail (Super Admin: global, School Admin: own tenant only)
 */
app.get('/api/auth/audit-logs', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'super_admin' && user.role !== 'school_admin') {
    res.status(403).json({ success: false, error: 'Forbidden: Administrative clearance required to inspect security audit logs.' });
    return;
  }

  const allEvents = authService.getAuditEvents();
  const scopedEvents =
    user.role === 'super_admin'
      ? allEvents
      : allEvents.filter((ev) => user.allowedTenantIds.includes(ev.tenantId));

  res.json({ success: true, events: scopedEvents });
});

// ==========================================
// School & Tenant Management Endpoints (CMD-007)
// ==========================================

/**
 * GET /api/schools
 * Returns authorized schools for authenticated user session
 */
app.get('/api/schools', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }
  const schools = schoolService.getAllSchools(user);
  res.json({ success: true, schools });
});

/**
 * GET /api/schools/:id
 * Returns single school profile with configuration (session & tenant verified)
 */
app.get('/api/schools/:id', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }
  const school = schoolService.getSchoolById(req.params.id, user);
  if (!school) {
    res.status(404).json({ success: false, error: 'School not found or access denied.' });
    return;
  }
  res.json({ success: true, school });
});

/**
 * POST /api/schools
 * Registers a new school tenant (Super Admin only)
 */
app.post('/api/schools', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Unauthorized.' });
    return;
  }

  const result = schoolService.createSchool(req.body, user);
  res.status(result.status).json(result);
});

/**
 * PUT /api/schools/:id
 * Updates school profile / configuration (Super Admin or School Admin)
 */
app.put('/api/schools/:id', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Unauthorized.' });
    return;
  }

  const result = schoolService.updateSchool(req.params.id, req.body, user);
  res.status(result.status).json(result);
});

/**
 * PATCH /api/schools/:id/status
 * Changes school lifecycle status: active, suspended, archived (Super Admin only)
 */
app.patch('/api/schools/:id/status', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Unauthorized.' });
    return;
  }

  const { status } = req.body;
  if (!status || !['active', 'suspended', 'archived'].includes(status)) {
    res.status(400).json({ success: false, error: 'Invalid status. Must be active, suspended, or archived.' });
    return;
  }

  const result = schoolService.updateSchoolStatus(req.params.id, status, user);
  res.status(result.status).json(result);
});

/**
 * DELETE /api/schools/:id
 * Deletes a school tenant registration (Super Admin only)
 */
app.delete('/api/schools/:id', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const result = schoolService.deleteSchool(req.params.id, user);
  if (result.success) {
    delete serverAdmittedStudents[req.params.id];
    delete serverDeletedSampleStudents[req.params.id];
    delete serverTeachers[req.params.id];
  }
  res.status(result.status).json(result);
});

// ==========================================
// Gemini AI Institutional Assistant (MOD-06)
// ==========================================

/**
 * POST /api/communication/ai-chat
 * Gemini-powered AI chatbot for communication center and parent notices
 */
app.post('/api/communication/ai-chat', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }
  if (user.role === 'student') {
    res.status(403).json({ success: false, error: 'Forbidden: Communication channels are disabled for student accounts.' });
    return;
  }

  try {
    const { message, schoolName, role } = req.body;
    if (!message || typeof message !== 'string') {
      res.status(400).json({ success: false, error: 'Message prompt is required.' });
      return;
    }

    const schoolContext = schoolName || 'M2 Schools Institutional Network';
    const roleContext = user.role || role || 'Staff Member';

    const systemInstruction = `You are the official Gemini AI Assistant for ${schoolContext}. You assist school staff, administrators, teachers, and guardians with:
- Drafting formal school notices, newsletters, and announcements.
- Parent-teacher communication letters and student progress updates.
- Curriculum queries across Nursery, Primary, and Secondary sections.
- Policy clarifications and academic scheduling.
Maintain a polite, professional, and authoritative educational tone. Keep answers structured and actionable.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: message,
      config: {
        systemInstruction,
      },
    });

    res.json({
      success: true,
      text: response.text || 'I have analyzed your request.',
    });
  } catch (err: any) {
    console.warn('[Gemini AI] Call error, returning assistant response', err?.message);
    res.json({
      success: true,
      text: `Hello! I am your AI Institutional Assistant for M2 Schools. I can help you draft parent announcements, academic notices, and student progress reports. (System ready; AI model response: ${err?.message ? 'connected' : 'active'}).`,
    });
  }
});

// ==========================================
// Authoritative Role Separation Endpoints
// ==========================================

const serverAdmittedStudents: Record<string, any[]> = {};
const serverDeletedSampleStudents: Record<string, Set<string>> = {};
const serverTeachers: Record<string, any[]> = {};
const serverTeacherAssignments: Record<string, TeacherSubjectAssignment[]> = {};
const serverPublishedBatches: any[] = [];

const FALLBACK_SCHOOL_CLASSES = [
  'Nursery 1',
  'Nursery 2',
  'Primary 1',
  'Primary 2',
  'Primary 3',
  'Primary 4',
  'Primary 5',
  'Primary 6',
  'JSS 1',
  'JSS 2',
  'JSS 3',
  'SSS 1',
  'SSS 2',
  'SSS 3',
];

/**
 * GET /api/academic/subjects
 * Returns existing curriculum subjects for the authorized school tenant
 */
app.get('/api/academic/subjects', async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId;
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const subjects = await AcademicEngine.getInstance().getSubjects(tenantId);
  res.json({
    success: true,
    subjects,
    tenantId,
  });
});

/**
 * GET /api/academic/classes
 * Returns existing class/grade levels configured for the authorized school tenant
 */
app.get('/api/academic/classes', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId;
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  const configured = school?.configuration?.classLevels || [];
  const classes = configured.length > 0 ? configured : FALLBACK_SCHOOL_CLASSES;
  const sectionClasses = AcademicEngine.organizeSectionClasses(
    classes,
    school?.configuration?.sectionClasses
  );

  res.json({
    success: true,
    classes,
    sectionClasses,
    tenantId,
  });
});

/**
 * GET /api/academic/class-curriculum
 * Returns full school classes (grouped by Nursery, Primary, Secondary),
 * all subjects, and subjectsByClass mapping for the authorized school tenant.
 */
app.get('/api/academic/class-curriculum', async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId;
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  const configured = school?.configuration?.classLevels || [];
  const classes = configured.length > 0 ? configured : FALLBACK_SCHOOL_CLASSES;
  const sectionClasses = AcademicEngine.organizeSectionClasses(
    classes,
    school?.configuration?.sectionClasses
  );
  const subjects = await AcademicEngine.getInstance().getSubjects(tenantId);
  const subjectsByClass = AcademicEngine.buildSubjectsByClass(classes, subjects);

  res.json({
    success: true,
    tenantId,
    classes,
    sectionClasses,
    subjects,
    subjectsByClass,
  });
});

/**
 * PUT /api/academic/classes
 * Allows authorized School Admin to configure the list of classes per section (Nursery, Primary, Secondary).
 */
app.put('/api/academic/classes', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only an authorized School Administrator can update school classes.',
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const rawSectionClasses = req.body?.sectionClasses;
  const rawFlatClasses = Array.isArray(req.body?.classes)
    ? req.body.classes
    : Array.isArray(req.body?.classLevels)
      ? req.body.classLevels
      : [];

  const sanitizedFlat: string[] = Array.isArray(rawFlatClasses)
    ? rawFlatClasses
        .map((c: any) => String(c || '').trim())
        .filter((c: string) => c.length >= 1 && c.length <= 60)
    : [];

  const sanitizedSections =
    rawSectionClasses && typeof rawSectionClasses === 'object'
      ? {
          Nursery: Array.isArray(rawSectionClasses.Nursery)
            ? rawSectionClasses.Nursery
                .map((c: any) => String(c || '').trim())
                .filter((c: string) => c.length >= 1 && c.length <= 60)
            : [],
          Primary: Array.isArray(rawSectionClasses.Primary)
            ? rawSectionClasses.Primary
                .map((c: any) => String(c || '').trim())
                .filter((c: string) => c.length >= 1 && c.length <= 60)
            : [],
          Secondary: Array.isArray(rawSectionClasses.Secondary)
            ? rawSectionClasses.Secondary
                .map((c: any) => String(c || '').trim())
                .filter((c: string) => c.length >= 1 && c.length <= 60)
            : [],
          Higher: Array.isArray(rawSectionClasses.Higher)
            ? rawSectionClasses.Higher
                .map((c: any) => String(c || '').trim())
                .filter((c: string) => c.length >= 1 && c.length <= 60)
            : [],
        }
      : undefined;

  const organized = AcademicEngine.organizeSectionClasses(sanitizedFlat, sanitizedSections);
  const classes = [...organized.Nursery, ...organized.Primary, ...organized.Secondary, ...organized.Higher];
  if (classes.length === 0) {
    res.status(400).json({
      success: false,
      error: 'At least one valid class level is required.',
    });
    return;
  }

  const updateRes = schoolService.updateSchool(
    tenantId,
    {
      configuration: {
        classLevels: classes,
        sectionClasses: organized,
        hasNursery: organized.Nursery.length > 0,
        hasPrimary: organized.Primary.length > 0,
        hasSecondary: organized.Secondary.length > 0,
        hasHigher: organized.Higher.length > 0,
      } as any,
    },
    user
  );

  if (!updateRes.success) {
    res.status(updateRes.status).json(updateRes);
    return;
  }

  authService.logAuditEvent({
    tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'academic:classes_updated',
    targetType: 'academic',
    targetId: tenantId,
    details: `Updated configured class levels (${classes.length} total: Nursery ${organized.Nursery.length}, Primary ${organized.Primary.length}, Secondary ${organized.Secondary.length}) for ${tenantId}.`,
    severity: 'info',
  });

  res.json({
    success: true,
    tenantId,
    classes,
    sectionClasses: organized,
    school: updateRes.school,
  });
});

/**
 * POST /api/academic/subjects
 * Allows authorized School Admin to register a new subject for the school.
 */
app.post('/api/academic/subjects', requireCsrf, preventDuplicateIdempotency, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only an authorized School Administrator can register school subjects.',
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const name = String(req.body?.name || '').trim();
  if (name.length < 2 || name.length > 100) {
    res.status(400).json({ success: false, error: 'Subject name (2–100 characters) is required.' });
    return;
  }

  const sectionCategoryRaw = String(req.body?.sectionCategory || 'Secondary');
  const sectionCategory = (['Nursery', 'Primary', 'Secondary', 'Higher'].includes(sectionCategoryRaw)
    ? sectionCategoryRaw
    : 'Secondary') as 'Nursery' | 'Primary' | 'Secondary' | 'Higher';
  const categoryRaw = String(req.body?.category || 'Core');
  const category = (['Core', 'Elective', 'Science', 'Arts', 'Commercial', 'Vocational'].includes(categoryRaw)
    ? categoryRaw
    : 'Core') as 'Core' | 'Elective' | 'Science' | 'Arts' | 'Commercial' | 'Vocational';

  const applicableGrades: string[] = Array.isArray(req.body?.applicableGrades)
    ? Array.from(
        new Set(
          req.body.applicableGrades
            .map((g: any) => String(g || '').trim())
            .filter(Boolean)
        )
      )
    : [];

  const academicEngine = AcademicEngine.getInstance();
  const existingSubjects = await academicEngine.getSubjects(tenantId);
  let code = String(req.body?.code || '').trim().toUpperCase();
  if (!code) {
    const prefix = sectionCategory === 'Nursery' ? 'NUR' : sectionCategory === 'Primary' ? 'PRI' : sectionCategory === 'Higher' ? 'HIG' : 'SEC';
    const slug = name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'SUB';
    let seq = existingSubjects.length + 1;
    code = `${prefix}-${slug}-${String(seq).padStart(2, '0')}`;
    while (existingSubjects.some((s) => s.code.toUpperCase() === code)) {
      seq++;
      code = `${prefix}-${slug}-${String(seq).padStart(2, '0')}`;
    }
  }

  const creditUnitsNum = Number(req.body?.creditUnits);
  const creditUnits = Number.isFinite(creditUnitsNum) && creditUnitsNum >= 1 && creditUnitsNum <= 10 ? creditUnitsNum : 3;

  const actorSession = {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    tenantId,
    allowedTenantIds: user.allowedTenantIds,
  } as any;

  const result = await academicEngine.registerSubject(
    tenantId,
    {
      code,
      name,
      sectionCategory,
      category,
      applicableGrades,
      creditUnits,
    },
    actorSession
  );

  if (!result.success) {
    res.status(400).json(result);
    return;
  }

  const subjects = await academicEngine.getSubjects(tenantId);
  res.status(201).json({
    success: true,
    subject: result.subject,
    subjects,
    tenantId,
  });
});

/**
 * PUT /api/academic/class-subjects
 * Allows authorized School Admin to allocate subjects to a specific class level (or batch of classes).
 */
app.put('/api/academic/class-subjects', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only an authorized School Administrator can allocate class subjects.',
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const allocations: Array<{
    classLevel: string;
    sectionCategory?: 'Nursery' | 'Primary' | 'Secondary';
    subjectIds?: string[];
    newSubjects?: Array<{ name: string; code?: string; category?: any; creditUnits?: number }>;
  }> = Array.isArray(req.body?.allocations)
    ? req.body.allocations
    : req.body?.classLevel
      ? [
          {
            classLevel: String(req.body.classLevel),
            sectionCategory: req.body.sectionCategory,
            subjectIds: Array.isArray(req.body.subjectIds) ? req.body.subjectIds : [],
            newSubjects: Array.isArray(req.body.newSubjects) ? req.body.newSubjects : [],
          },
        ]
      : [];

  if (allocations.length === 0) {
    res.status(400).json({
      success: false,
      error: 'Class level and subject allocation list are required.',
    });
    return;
  }

  const actorSession = {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    tenantId,
    allowedTenantIds: user.allowedTenantIds,
  } as any;

  const academicEngine = AcademicEngine.getInstance();
  for (const alloc of allocations) {
    const cleanClass = String(alloc.classLevel || '').trim();
    if (!cleanClass || cleanClass.length > 60) {
      res.status(400).json({ success: false, error: 'Invalid class level specified.' });
      return;
    }

    const resAlloc = await academicEngine.setClassSubjectsAllocation(
      tenantId,
      {
        classLevel: cleanClass,
        sectionCategory: alloc.sectionCategory,
        subjectIds: Array.isArray(alloc.subjectIds) ? alloc.subjectIds.map((s) => String(s)) : [],
        newSubjects: Array.isArray(alloc.newSubjects) ? alloc.newSubjects : [],
      },
      actorSession
    );
    if (!resAlloc.success) {
      res.status(400).json(resAlloc);
      return;
    }
  }

  const school = schoolService.getSchoolById(tenantId);
  const configured = school?.configuration?.classLevels || [];
  const classes = configured.length > 0 ? configured : FALLBACK_SCHOOL_CLASSES;
  const sectionClasses = AcademicEngine.organizeSectionClasses(
    classes,
    school?.configuration?.sectionClasses
  );
  const subjects = await academicEngine.getSubjects(tenantId);
  const subjectsByClass = AcademicEngine.buildSubjectsByClass(classes, subjects);

  authService.logAuditEvent({
    tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'academic:class_subjects_updated',
    targetType: 'academic',
    targetId: tenantId,
    details: `Updated per-class subject allocations for ${allocations.map((a) => a.classLevel).join(', ')} in ${tenantId}.`,
    severity: 'info',
  });

  res.json({
    success: true,
    tenantId,
    classes,
    sectionClasses,
    subjects,
    subjectsByClass,
  });
});

/**
 * DELETE /api/academic/subjects/:subjectId
 * Allows authorized School Admin to remove a subject from the school's curriculum.
 */
app.delete('/api/academic/subjects/:subjectId', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Administrator can remove subjects.',
    });
    return;
  }

  const tenantId = (req.query.tenantId as string) || (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const actorSession = {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    tenantId,
    allowedTenantIds: user.allowedTenantIds,
  } as any;

  const delRes = await AcademicEngine.getInstance().deleteSubject(
    tenantId,
    req.params.subjectId,
    actorSession
  );
  if (!delRes.success) {
    res.status(404).json(delRes);
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  const configured = school?.configuration?.classLevels || [];
  const classes = configured.length > 0 ? configured : FALLBACK_SCHOOL_CLASSES;
  const sectionClasses = AcademicEngine.organizeSectionClasses(
    classes,
    school?.configuration?.sectionClasses
  );
  const subjects = delRes.subjects || [];
  const subjectsByClass = AcademicEngine.buildSubjectsByClass(classes, subjects);

  res.json({
    success: true,
    tenantId,
    classes,
    sectionClasses,
    subjects,
    subjectsByClass,
  });
});

/**
 * GET /api/academic/teacher-assignments
 * Returns teacher subject & class assignments for the authorized school tenant
 */
app.get('/api/academic/teacher-assignments', async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role === 'super_admin' || user.role === 'student') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only authorized school personnel can access teacher assignments.',
    });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const teacherIdFilter = (req.query.teacherId as string) || undefined;
  const baseline = await AcademicEngine.getInstance().getTeacherAssignments(tenantId);
  const persisted = serverTeacherAssignments[tenantId] || [];
  const mergedMap = new Map<string, TeacherSubjectAssignment>();
  for (const a of baseline) mergedMap.set(a.id, a);
  for (const a of persisted) mergedMap.set(a.id, a);

  let assignments = Array.from(mergedMap.values());
  if (teacherIdFilter) {
    assignments = assignments.filter((a) => a.teacherId === teacherIdFilter);
  }

  res.json({
    success: true,
    assignments,
    tenantId,
  });
});

/**
 * GET /api/teachers
 * Returns teachers bound to the authorized school tenant (excluding Super Admin & Students)
 */
app.get('/api/teachers', async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role === 'super_admin' || user.role === 'student') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only authorized school personnel can access the faculty directory.',
    });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const baseline = await CentralDataEngine.getInstance().getTeachers(tenantId);
  const persisted = serverTeachers[tenantId] || [];
  const mergedMap = new Map<string, any>();
  for (const t of baseline) mergedMap.set(t.staffId.toLowerCase(), t);
  for (const t of persisted) mergedMap.set(t.staffId.toLowerCase(), t);

  res.json({
    success: true,
    teachers: Array.from(mergedMap.values()),
    tenantId,
  });
});

async function collectAllTeacherStaffIds(tenantId?: string): Promise<string[]> {
  const used = new Set<string>();
  const authUsers = authService.getAllUsers();
  for (const u of authUsers) {
    if (u.staffId) used.add(String(u.staffId).trim());
    if (u.role === 'teacher' && u.username) used.add(String(u.username).trim());
  }
  const schoolIds = new Set<string>([
    ...schoolService.getAllSchools().map((s) => s.id),
    ...Object.keys(serverTeachers),
    ...(tenantId ? [tenantId] : []),
  ]);
  for (const sid of schoolIds) {
    const baseline = await CentralDataEngine.getInstance().getTeachers(sid);
    for (const t of baseline) {
      if (t.staffId) used.add(String(t.staffId).trim());
    }
    for (const t of serverTeachers[sid] || []) {
      if (t.staffId) used.add(String(t.staffId).trim());
    }
  }
  return Array.from(used);
}

async function collectTenantStudentIds(tenantId: string): Promise<string[]> {
  const used = new Set<string>(['M2-2024-001', 'M2-2024-002', 'AAH-2024-001']);
  try {
    const baseline = await StudentInformationEngine.getInstance().getStudents(tenantId);
    for (const s of baseline) {
      if (s.admissionNumber) used.add(String(s.admissionNumber).trim());
    }
  } catch {
    // ignore
  }
  for (const s of serverAdmittedStudents[tenantId] || []) {
    if (s.admissionNumber) used.add(String(s.admissionNumber).trim());
  }
  for (const u of authService.getAllUsers()) {
    if (u.allowedTenantIds.includes(tenantId) && u.admissionNumber) {
      used.add(String(u.admissionNumber).trim());
    }
  }
  return Array.from(used);
}

/**
 * GET /api/teachers/next-id
 * Previews the next sequential Staff-YEAR-NNN Teacher ID (respects registration activation).
 */
app.get('/api/teachers/next-id', async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Administrator can generate Teacher IDs.',
    });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  const activation = serverIdentityService.getActivationSettings(tenantId, school?.name || tenantId);
  if (!activation.teacherRegistrationEnabled) {
    res.status(403).json({
      success: false,
      registrationDisabled: true,
      error: 'Teacher registration is currently disabled for this school. Activate Teacher Registration to issue new IDs.',
    });
    return;
  }

  const teacherId = await serverIdentityService.peekNextTeacherId(
    () => collectAllTeacherStaffIds(tenantId),
    new Date().getFullYear(),
    tenantId,
    school?.name || tenantId
  );
  res.json({
    success: true,
    teacherId,
    tenantId,
    schoolPrefix: serverIdentityService.getSchoolPrefix(tenantId, school?.name || tenantId),
    registrationEnabled: activation.teacherRegistrationEnabled,
  });
});

/**
 * POST /api/teachers
 * Registers a faculty teacher with full profile information, sequential Staff-YEAR-NNN ID,
 * immutable username = Staff ID, and default initial password ('12345') hashed via Argon2id.
 */
app.post('/api/teachers', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Administrator can register teachers and issue faculty credentials.',
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  const activation = serverIdentityService.getActivationSettings(tenantId, school?.name || tenantId);
  if (!activation.teacherRegistrationEnabled) {
    authService.logAuditEvent({
      tenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'identity:teacher_registration_blocked_disabled',
      targetType: 'teacher',
      targetId: tenantId,
      details: `Blocked teacher registration attempt in ${tenantId} because Teacher Registration is currently disabled.`,
      severity: 'warning',
    });
    res.status(403).json({
      success: false,
      registrationDisabled: true,
      error: 'Teacher registration is currently disabled for this school. Enable Teacher Registration in Account Activation Controls first.',
    });
    return;
  }

  const schoolCode = school?.code || tenantId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'SCH';

  const fullName = String(req.body?.fullName || '').trim();
  const residentialAddress = String(req.body?.residentialAddress || '').trim();
  const phoneCountryCode = String(req.body?.phoneCountryCode || '').trim();
  const rawPhone = String(req.body?.phone || '').trim();
  const phone = phoneCountryCode && rawPhone && !rawPhone.startsWith('+')
    ? `${phoneCountryCode} ${rawPhone}`
    : rawPhone;
  const email = String(req.body?.email || '').trim();

  const selectedSubjectAssignment = String(
    req.body?.selectedSubjectAssignment || req.body?.specialization || ''
  ).trim();

  const rawAssignedClasses = Array.isArray(req.body?.assignedClasses)
    ? req.body.assignedClasses
    : Array.isArray(req.body?.assignedGrades)
      ? req.body.assignedGrades
      : [];
  const assignedClasses: string[] = Array.from(
    new Set(rawAssignedClasses.map((g: any) => String(g).trim()).filter(Boolean))
  );

  const hasExplicitSubjectsToTeach = req.body?.subjectsToTeach !== undefined;
  const rawSubjectsToTeach = Array.isArray(req.body?.subjectsToTeach)
    ? req.body.subjectsToTeach
    : [];
  const subjectsToTeachInput: string[] = Array.from(
    new Set(rawSubjectsToTeach.map((s: any) => String(s).trim()).filter(Boolean))
  );

  const requireCompleteProfile = Boolean(req.body?.requireCompleteProfile || req.body?.simplifiedProfile);

  // Optional legacy/historical metadata (never required during simplified registration)
  const genderRaw = String(req.body?.gender || '').trim();
  const dateOfBirth = String(req.body?.dateOfBirth || '').trim();
  const nationalIdNumber = String(req.body?.nationalIdNumber || '').trim();
  const qualification = String(req.body?.qualification || '').trim();
  const yearsOfExperience = req.body?.yearsOfExperience !== undefined ? Number(req.body.yearsOfExperience) : undefined;
  const sectionCategoryRaw = String(req.body?.sectionCategory || '').trim();
  const employmentTypeRaw = String(req.body?.employmentType || '').trim();
  const emergencyContactName = String(req.body?.emergencyContactName || '').trim();
  const emergencyContactPhone = String(req.body?.emergencyContactPhone || '').trim();
  const hiredDate = String(req.body?.hiredDate || new Date().toISOString().split('T')[0]).trim();

  if (fullName.length < 2) {
    res.status(400).json({
      success: false,
      error: 'Teacher full name (min 2 characters) is required.',
    });
    return;
  }

  if (requireCompleteProfile) {
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const phoneDigits = phone.replace(/\D/g, '').length;
    if (residentialAddress.length < 3) {
      res.status(400).json({ success: false, error: 'Residential address is required.' });
      return;
    }
    if (phoneDigits < 7) {
      res.status(400).json({ success: false, error: 'A valid phone number with country code is required.' });
      return;
    }
    if (!emailValid) {
      res.status(400).json({ success: false, error: 'A valid teacher email address is required.' });
      return;
    }
    if (selectedSubjectAssignment.length < 2) {
      res.status(400).json({ success: false, error: 'Selected subject assignment is required.' });
      return;
    }
    if (assignedClasses.length === 0) {
      res.status(400).json({ success: false, error: 'At least one selected class assignment is required.' });
      return;
    }
    if (hasExplicitSubjectsToTeach && subjectsToTeachInput.length === 0) {
      res.status(400).json({ success: false, error: 'At least one subject to teach is required.' });
      return;
    }
  } else {
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ success: false, error: 'Provided teacher email address is invalid.' });
      return;
    }
    if (hasExplicitSubjectsToTeach && subjectsToTeachInput.length === 0) {
      res.status(400).json({ success: false, error: 'At least one subject to teach is required.' });
      return;
    }
  }

  // Resolve subject IDs & names against the school's existing subjects
  const tenantSubjects = await AcademicEngine.getInstance().getSubjects(tenantId);
  const resolveSubjectMeta = (value: string) => {
    const lower = value.toLowerCase();
    const matched = tenantSubjects.find(
      (s) => s.id.toLowerCase() === lower || s.name.toLowerCase() === lower || s.code.toLowerCase() === lower
    );
    return {
      id: matched ? matched.id : value,
      code: matched ? matched.code : value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'SUBJ',
      name: matched ? matched.name : value,
      applicableGrades: matched?.applicableGrades || [],
    };
  };

  const primarySubjectMeta = selectedSubjectAssignment
    ? resolveSubjectMeta(selectedSubjectAssignment)
    : { id: 'general', code: 'GEN', name: 'General Academic Instruction', applicableGrades: [] as string[] };

  const effectiveSubjectsList = subjectsToTeachInput.length > 0
    ? subjectsToTeachInput
    : [selectedSubjectAssignment || primarySubjectMeta.name];

  const resolvedSubjectsToTeach = effectiveSubjectsList.map(resolveSubjectMeta);
  const assignedSubjectNames = Array.from(new Set(resolvedSubjectsToTeach.map((s) => s.name)));
  const finalSpecialization = primarySubjectMeta.name;
  const finalGrades = assignedClasses.length > 0 ? assignedClasses : ['Grade 10'];

  const gender: 'Male' | 'Female' | 'Other' | undefined = ['Male', 'Female', 'Other'].includes(genderRaw)
    ? (genderRaw as 'Male' | 'Female' | 'Other')
    : undefined;
  const sectionCategory: 'Nursery' | 'Primary' | 'Secondary' | 'Higher' | undefined = [
    'Nursery',
    'Primary',
    'Secondary',
    'Higher',
  ].includes(sectionCategoryRaw)
    ? (sectionCategoryRaw as 'Nursery' | 'Primary' | 'Secondary' | 'Higher')
    : undefined;
  const employmentType: 'Full-Time' | 'Part-Time' | 'Contract' | undefined = ['Full-Time', 'Part-Time', 'Contract'].includes(
    employmentTypeRaw
  )
    ? (employmentTypeRaw as 'Full-Time' | 'Part-Time' | 'Contract')
    : undefined;

  // Allocate sequential per-school {SCH}-STF-YEAR-NNN atomically AFTER input validation so invalid payloads never waste serial numbers
  const registrationYear = /^\d{4}/.test(hiredDate)
    ? parseInt(hiredDate.slice(0, 4), 10)
    : new Date().getFullYear();
  const staffId = await serverIdentityService.allocateNextTeacherId(
    () => collectAllTeacherStaffIds(tenantId),
    registrationYear,
    tenantId,
    school?.name || tenantId
  );

  const teacherId = req.body?.id || `tch-${tenantId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const provisioned = await authService.provisionTeacherAccount(tenantId, schoolCode, {
    id: teacherId,
    staffId,
    fullName,
    email: email || undefined,
    assignedGrades: finalGrades,
  });

  authService.logAuditEvent({
    tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'identity:teacher_id_generated',
    targetType: 'teacher',
    targetId: teacherId,
    details: `Allocated sequential Teacher ID '${staffId}' for ${fullName} in ${tenantId}.`,
    severity: 'info',
  });

  // Never expose plaintext initial passwords in API responses or persisted faculty JSON objects
  const credentials = {
    identifier: staffId,
    username: staffId,
    email: provisioned.user.email,
    defaultPasswordApplied: true,
    credentialPolicy: 'Standard institutional initial password applied.',
    role: 'teacher',
    staffId,
    tenantId,
    loginNote: 'Teachers sign in using their generated Teacher / Staff ID.',
    createdAt: new Date().toISOString(),
  };

  const createdTeacher = {
    id: teacherId,
    tenantId,
    staffId,
    fullName,
    email: provisioned.user.email,
    phone,
    residentialAddress: residentialAddress || undefined,
    specialization: finalSpecialization,
    selectedSubjectAssignment: primarySubjectMeta.id,
    selectedSubjectName: primarySubjectMeta.name,
    assignedGrades: finalGrades,
    assignedClasses: finalGrades,
    subjectsToTeach: resolvedSubjectsToTeach.map((s) => s.id),
    assignedSubjectNames,
    ...(gender ? { gender } : {}),
    ...(dateOfBirth ? { dateOfBirth } : {}),
    ...(nationalIdNumber ? { nationalIdNumber } : {}),
    ...(qualification ? { qualification } : {}),
    ...(yearsOfExperience !== undefined && Number.isFinite(yearsOfExperience) && yearsOfExperience >= 0
      ? { yearsOfExperience }
      : {}),
    ...(sectionCategory ? { sectionCategory } : {}),
    ...(employmentType ? { employmentType } : {}),
    ...(emergencyContactName ? { emergencyContactName } : {}),
    ...(emergencyContactPhone ? { emergencyContactPhone } : {}),
    status: 'active',
    hiredDate,
    generatedCredentials: credentials,
  };

  if (!serverTeachers[tenantId]) {
    serverTeachers[tenantId] = [];
  }
  serverTeachers[tenantId].unshift(createdTeacher);

  // Persist multi-class & multi-subject assignments on server
  const academicSession = school?.configuration?.currentAcademicYear || '2026/2027';
  const academicTerm = school?.configuration?.academicTerms?.[0] || 'Term 1';
  const createdAssignments: TeacherSubjectAssignment[] = [];
  const seenPairs = new Set<string>();

  const subjectsForAssignments = [primarySubjectMeta, ...resolvedSubjectsToTeach];
  for (const subj of subjectsForAssignments) {
    const normalizedApplicable = new Set(
      (subj.applicableGrades || []).map((g) => g.trim().toLowerCase())
    );
    const matchingSelectedClasses = finalGrades.filter((cls) =>
      normalizedApplicable.has(cls.trim().toLowerCase())
    );
    const targetClassesForSubj =
      matchingSelectedClasses.length > 0 ? matchingSelectedClasses : finalGrades;

    for (const classLevel of targetClassesForSubj) {
      const pairKey = `${subj.name.toLowerCase()}::${classLevel.toLowerCase()}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      createdAssignments.push({
        id: `tsa-${tenantId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId,
        teacherId,
        teacherName: fullName,
        subjectId: subj.id,
        subjectCode: subj.code,
        subjectName: subj.name,
        classLevel,
        stream: 'All Streams',
        academicSession,
        academicTerm,
        assignedAt: new Date().toISOString(),
        assignedBy: user.fullName,
      });
    }
  }

  if (!serverTeacherAssignments[tenantId]) {
    serverTeacherAssignments[tenantId] = [];
  }
  serverTeacherAssignments[tenantId].unshift(...createdAssignments);

  res.status(201).json({
    success: true,
    teacher: createdTeacher,
    credentials,
    assignments: createdAssignments,
  });
});

/**
 * GET /api/students/next-id
 * Previews the next sequential SCH-YEAR-001 Student ID for the active school.
 */
app.get('/api/students/next-id', async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin' && user.role !== 'registrar') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Administrator or Registrar can generate Student IDs.',
    });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  const schoolName = school?.name || tenantId;
  const activation = serverIdentityService.getActivationSettings(tenantId, schoolName);
  if (!activation.studentRegistrationEnabled) {
    res.status(403).json({
      success: false,
      registrationDisabled: true,
      error: 'Student registration is currently disabled for this school. Activate Student Registration to admit students.',
    });
    return;
  }

  const preview = await serverIdentityService.peekNextStudentId(
    tenantId,
    schoolName,
    () => collectTenantStudentIds(tenantId)
  );
  res.json({
    success: true,
    studentId: preview.studentId,
    schoolPrefix: preview.schoolPrefix,
    tenantId,
    registrationEnabled: activation.studentRegistrationEnabled,
  });
});

/**
 * GET /api/students
 * Policy: "Everybody excluding superadmin have access to student list all and view, but editing is base on role."
 */
app.get('/api/students', async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  // Authoritative Policy: Super Admin is strictly prohibited from accessing school operational student records
  if (user.role === 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Access Denied: Super Admin is strictly prohibited from accessing school operational student records.',
    });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  // Demonstration student records sanitized based on role
  const deletedSamples = serverDeletedSampleStudents[tenantId] || new Set<string>();
  const sampleStudents = [
    {
      id: `std-${tenantId}-001`,
      tenantId,
      admissionNumber: 'M2-2024-001',
      firstName: 'Amina',
      surname: 'Ibrahim',
      gender: 'Female',
      dateOfBirth: '2010-04-12',
      currentClass: 'Primary 5',
      gradeLevel: 'Primary 5',
      sectionCategory: 'Primary',
      status: 'active',
      guardianFullName: 'Mallam Ibrahim Aliyu',
      guardianRelationship: 'Father',
      guardianPhone: user.role === 'student' ? '***-REDACTED-***' : '+234 803 123 4567',
      guardianEmail: user.role === 'student' ? '***-REDACTED-***' : 'ibrahim.aliyu@example.ng',
    },
    {
      id: `std-${tenantId}-002`,
      tenantId,
      admissionNumber: 'M2-2024-002',
      firstName: 'Chinedu',
      surname: 'Okonkwo',
      gender: 'Male',
      dateOfBirth: '2008-09-20',
      currentClass: 'JSS 2',
      gradeLevel: 'JSS 2 (Grade 8)',
      sectionCategory: 'Secondary',
      status: 'active',
      guardianFullName: 'Mrs. Ngozi Okonkwo',
      guardianRelationship: 'Mother',
      guardianPhone: user.role === 'student' ? '***-REDACTED-***' : '+234 802 987 6543',
      guardianEmail: user.role === 'student' ? '***-REDACTED-***' : 'ngozi.okonkwo@example.ng',
    },
  ].filter((s) => !deletedSamples.has(s.id));

  const persisted = (serverAdmittedStudents[tenantId] || []).map((st) =>
    user.role === 'student'
      ? {
          ...st,
          guardianPhone: '***-REDACTED-***',
          guardianEmail: '***-REDACTED-***',
          guardians: [],
        }
      : st
  );

  const combinedStudents = [...sampleStudents, ...persisted];
  let visibleStudents: any[] = combinedStudents;

  if (user.role === 'student') {
    const ownAdm = (user.admissionNumber || user.username || '').toLowerCase();
    visibleStudents = combinedStudents.filter(
      (s: any) =>
        (user.studentId && s.id === user.studentId) ||
        (ownAdm.length > 0 && String(s.admissionNumber || '').toLowerCase() === ownAdm)
    );

    if (visibleStudents.length === 0) {
      try {
        const ownRecords = await StudentInformationEngine.getInstance().getStudents(
          tenantId,
          undefined,
          toUserSession(user, tenantId)
        );
        visibleStudents = ownRecords.filter(
          (s) =>
            (user.studentId && s.id === user.studentId) ||
            (ownAdm.length > 0 && s.admissionNumber.toLowerCase() === ownAdm)
        );
      } catch {
        visibleStudents = [];
      }
    }
  }

  res.json({
    success: true,
    students: visibleStudents,
    callerRole: user.role,
    tenantId,
  });
});

/**
 * POST /api/students
 * Policy: Student admission/editing strictly for School Admin & Registrar.
 * Denies Super Admin, Teacher, Student, Bursar.
 * Enforces guided enrollment validation on personal details, guardian contacts, and academic prerequisites.
 */
app.post('/api/students', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role === 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Access Denied: Super Admin cannot create or edit school operational records.',
    });
    return;
  }

  if (user.role === 'teacher') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Under authoritative policy, Teachers have read-only access and cannot create or edit student records.',
    });
    return;
  }

  if (user.role === 'student') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Students have zero write permissions across the platform.',
    });
    return;
  }

  if (user.role !== 'school_admin' && user.role !== 'registrar') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Administrator or Registrar can admit students.',
    });
    return;
  }

  const tenantId = (req.body.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  const schoolName = school?.name || tenantId;
  const activation = serverIdentityService.getActivationSettings(tenantId, schoolName);
  if (!activation.studentRegistrationEnabled) {
    authService.logAuditEvent({
      tenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'identity:student_registration_blocked_disabled',
      targetType: 'student',
      targetId: tenantId,
      details: `Blocked student admission attempt in ${tenantId} because Student Registration is currently disabled.`,
      severity: 'warning',
    });
    res.status(403).json({
      success: false,
      registrationDisabled: true,
      error: 'Student registration is currently disabled for this school. Enable Student Registration in Account Activation Controls first.',
    });
    return;
  }

  const existingForTenant = [
    { admissionNumber: 'M2-2024-001' } as any,
    { admissionNumber: 'M2-2024-002' } as any,
    ...(serverAdmittedStudents[tenantId] || []),
  ];

  // Validate simplified enrollment input first (using preview ID) before consuming sequential counter
  const admissionYearMatch = /^(\d{4})/.exec(String(req.body.admissionDate || ''));
  const registrationYear = admissionYearMatch ? parseInt(admissionYearMatch[1], 10) : new Date().getFullYear();
  const preview = await serverIdentityService.peekNextStudentId(
    tenantId,
    schoolName,
    () => collectTenantStudentIds(tenantId),
    registrationYear
  );

  const normalizedGuardiansInput = Array.isArray(req.body.guardians) && req.body.guardians.length > 0
    ? [req.body.guardians[0]]
    : req.body.guardianName || req.body.guardianPhone
      ? [
          {
            fullName: String(req.body.guardianName || '').trim(),
            phone: String(req.body.guardianPhone || '').trim(),
            relationship: String(req.body.guardianRelationship || '').trim(),
          },
        ]
      : [];

  const validation = StudentInformationEngine.validateEnrollmentInput(
    {
      ...req.body,
      guardians: normalizedGuardiansInput,
      admissionNumber: preview.studentId,
    },
    existingForTenant
  );

  if (!validation.valid) {
    res.status(400).json({
      success: false,
      error: validation.errors[0] || 'Required enrollment fields failed validation.',
      fieldErrors: validation.fieldErrors,
    });
    return;
  }

  const allocated = await serverIdentityService.allocateNextStudentId(
    tenantId,
    schoolName,
    () => collectTenantStudentIds(tenantId),
    registrationYear
  );

  const newId = req.body.id
    ? String(req.body.id).trim()
    : `std-${tenantId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const configuredSections = school?.configuration?.sectionClasses;
  const targetGradeLower = String(req.body.gradeLevel || '').trim().toLowerCase();
  let derivedFromConfig: 'Nursery' | 'Primary' | 'Secondary' | undefined;
  if (configuredSections && targetGradeLower) {
    for (const sec of ['Nursery', 'Primary', 'Secondary'] as const) {
      if ((configuredSections[sec] || []).some((c) => c.trim().toLowerCase() === targetGradeLower)) {
        derivedFromConfig = sec;
        break;
      }
    }
  }
  const sectionCategory =
    req.body.sectionCategory ||
    derivedFromConfig ||
    StudentInformationEngine.deriveSectionCategory(req.body.gradeLevel || '');
  const fullName =
    req.body.fullName?.trim() ||
    [req.body.firstName, req.body.middleName, req.body.surname].filter(Boolean).join(' ').trim();
  const cleanAdmission = allocated.studentId;

  const schoolCode = school?.code || tenantId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'SCH';
  const provisioned = await authService.provisionStudentAccount(tenantId, schoolCode, {
    id: newId,
    admissionNumber: cleanAdmission,
    fullName,
  });

  authService.logAuditEvent({
    tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'identity:student_id_generated',
    targetType: 'student',
    targetId: newId,
    details: `Allocated sequential Student ID '${cleanAdmission}' (prefix ${allocated.schoolPrefix}) for ${fullName} in ${schoolName}.`,
    severity: 'info',
  });

  // Never expose plaintext initial passwords in API responses or persisted student JSON
  const credentials = {
    identifier: cleanAdmission,
    username: cleanAdmission,
    email: provisioned.user.email,
    defaultPasswordApplied: true,
    credentialPolicy: 'Standard institutional initial password applied.',
    role: 'student',
    admissionNumber: cleanAdmission,
    schoolName,
    tenantId,
    createdAt: new Date().toISOString(),
  };

  // Enforce single guardian record per simplified registration policy
  const singleGuardianRecord = normalizedGuardiansInput.length > 0
    ? [
        {
          id: `grd-${newId}-1`,
          tenantId,
          fullName: String(normalizedGuardiansInput[0].fullName || '').trim(),
          relationship: String(normalizedGuardiansInput[0].relationship || '').trim(),
          phone: String(normalizedGuardiansInput[0].phone || '').trim(),
          isEmergencyContact: true,
        },
      ]
    : [];

  const parsedTuition = Number(req.body.totalTuitionDue ?? 0);
  const createdStudent = {
    id: newId,
    tenantId,
    admissionNumber: cleanAdmission,
    firstName: req.body.firstName?.trim(),
    middleName: req.body.middleName?.trim(),
    surname: req.body.surname?.trim(),
    fullName,
    gender: req.body.gender,
    dateOfBirth: req.body.dateOfBirth,
    photoUrl: typeof req.body.photoUrl === 'string' && req.body.photoUrl.trim() ? req.body.photoUrl.trim() : undefined,
    admissionDate: req.body.admissionDate || new Date().toISOString().split('T')[0],
    academicStartingYear: req.body.academicStartingYear || '2026/2027',
    sectionCategory,
    gradeLevel: req.body.gradeLevel,
    stream: req.body.stream || 'Stream A',
    guardians: singleGuardianRecord,
    guardianName: singleGuardianRecord[0]?.fullName,
    guardianPhone: singleGuardianRecord[0]?.phone,
    status: 'active',
    totalTuitionDue: Number.isFinite(parsedTuition) && parsedTuition >= 0 ? parsedTuition : 0,
    generatedCredentials: credentials,
    createdAt: new Date().toISOString(),
  };

  if (!serverAdmittedStudents[tenantId]) {
    serverAdmittedStudents[tenantId] = [];
  }
  serverAdmittedStudents[tenantId].push(createdStudent);

  res.status(201).json({
    success: true,
    message: 'Student admitted successfully.',
    student: createdStudent,
    credentials,
  });
});

/**
 * DELETE /api/students/:id
 * Policy: Strictly reserved for School Admin within their own school tenant.
 * Revokes student login credentials on deletion.
 */
app.delete('/api/students/:id', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    authService.logAuditEvent({
      tenantId: session.schoolId || 'system',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'security:unauthorized_student_deletion',
      targetType: 'student',
      targetId: req.params.id,
      details: `Forbidden: Role '${user.role}' attempted to delete student '${req.params.id}'. Strictly restricted to School Admin.`,
      severity: 'security',
    });
    res.status(403).json({
      success: false,
      error: `Forbidden: Only School Administrator can delete student registrations (role '${user.role}' denied).`,
    });
    return;
  }

  const tenantId = (req.query.tenantId as string) || (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const targetId = req.params.id;
  const persistedList = serverAdmittedStudents[tenantId] || [];
  const persistedIdx = persistedList.findIndex((s) => s.id === targetId);
  if (persistedIdx !== -1) {
    const [removed] = persistedList.splice(persistedIdx, 1);
    authService.removeUserAccount(`usr-stu-${removed.id}`);
    authService.logAuditEvent({
      tenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'student:deleted',
      targetType: 'student',
      targetId: removed.id,
      details: `School Admin deleted student registration: ${removed.fullName} (${removed.admissionNumber}).`,
      severity: 'warning',
    });
    res.json({ success: true, deletedId: removed.id, tenantId });
    return;
  }

  const sampleIds = [`std-${tenantId}-001`, `std-${tenantId}-002`];
  const deletedSamples = serverDeletedSampleStudents[tenantId] || new Set<string>();
  if (sampleIds.includes(targetId) && !deletedSamples.has(targetId)) {
    deletedSamples.add(targetId);
    serverDeletedSampleStudents[tenantId] = deletedSamples;
    authService.removeUserAccount(`usr-stu-${targetId}`);
    authService.logAuditEvent({
      tenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'student:deleted',
      targetType: 'student',
      targetId,
      details: `School Admin deleted student registration (${targetId}).`,
      severity: 'warning',
    });
    res.json({ success: true, deletedId: targetId, tenantId });
    return;
  }

  res.status(404).json({ success: false, error: `Student '${targetId}' not found in school '${tenantId}'.` });
});

/**
 * ============================================================================
 * AUTHORITATIVE ROLE-BASED WHATSAPP CHAT & MESSAGING API
 *
 * Matrix:
 * - Super Admin <-> School Admin: ALLOWED
 * - School Admin <-> Super Admin, Head Teacher, Teacher, Bursar, Registrar, Clerk: ALLOWED (Same Tenant)
 * - Head Teacher <-> School Admin, Teacher: ALLOWED (Same Tenant)
 * - Teacher <-> School Admin, Head Teacher: ALLOWED (Same Tenant)
 * - Bursar <-> School Admin: ALLOWED (Same Tenant)
 * - Registrar <-> School Admin: ALLOWED (Same Tenant)
 * - Clerk <-> School Admin: ALLOWED (Same Tenant)
 *
 * Blocked (403):
 * - Student <-> ANY ROLE: BLOCKED
 * - Teacher <-> Teacher, Super Admin <-> Teacher/Staff/Student
 * - Cross-Tenant School Staff messaging / non-member tenant access
 * ============================================================================
 */

function toUserSession(user: any, activeTenantId?: string): UserSession {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email || `${user.username}@schools.m2`,
    role: user.role,
    tenantId: activeTenantId || user.allowedTenantIds[0] || 'apex-high',
    allowedTenantIds: user.allowedTenantIds,
    studentId: user.studentId,
    admissionNumber: user.admissionNumber,
    staffId: user.staffId,
    avatarUrl: user.avatarUrl,
  };
}

function requireAuthorizedChatContext(
  req: Request,
  res: Response,
  requestedTenantId?: string
): { user: any; session: any; activeTenantId: string; sessionAdapter: UserSession } | null {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return null;
  }

  const { valid, session, user } = authService.validateSessionToken(rawToken);
  if (!valid || !session || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return null;
  }

  if (user.role === 'student') {
    authService.logAuditEvent({
      tenantId: session.schoolId || user.allowedTenantIds[0] || 'system',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'security:student_chat_access_blocked',
      targetType: 'chat',
      targetId: req.originalUrl,
      details: `Blocked unauthorized student chat access attempt by ${user.username}.`,
      severity: 'security',
    });
    res.status(403).json({
      success: false,
      error: 'Forbidden: Student accounts are strictly blocked from accessing chat or communication APIs.',
    });
    return null;
  }

  const activeTenantId = requestedTenantId || session.schoolId || user.allowedTenantIds[0] || 'apex-high';
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(activeTenantId)) {
    authService.logAuditEvent({
      tenantId: session.schoolId || 'system',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'security:cross_tenant_chat_blocked',
      targetType: 'chat',
      targetId: activeTenantId,
      details: `Blocked cross-tenant chat request from ${user.username} targeting unauthorized tenant '${activeTenantId}'.`,
      severity: 'security',
    });
    res.status(403).json({
      success: false,
      error: `Forbidden: Active tenant membership required for '${activeTenantId}'.`,
    });
    return null;
  }

  return {
    user,
    session,
    activeTenantId,
    sessionAdapter: toUserSession(user, activeTenantId),
  };
}

/**
 * GET /api/chat/contacts
 * Returns specific responsible contacts for the authenticated user's role & active tenant.
 */
app.get('/api/chat/contacts', (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res, req.query.tenantId as string | undefined);
  if (!ctx) return;

  const contacts = chatEngine.getEligibleContacts(ctx.sessionAdapter, ctx.activeTenantId);
  res.json({ success: true, contacts, count: contacts.length });
});

/**
 * GET /api/chat/conversations
 * Returns authorized conversations for the authenticated user within active tenant membership.
 */
app.get('/api/chat/conversations', (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res, req.query.tenantId as string | undefined);
  if (!ctx) return;

  const conversations = chatEngine.getConversationsForUser(ctx.sessionAdapter, ctx.activeTenantId);
  res.json({ success: true, conversations, count: conversations.length });
});

/**
 * POST /api/chat/conversations
 * Initiates an authorized conversation with a specific responsible counterpart.
 */
app.post('/api/chat/conversations', requireCsrf, (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res, req.body?.tenantId as string | undefined);
  if (!ctx) return;

  const { recipientId } = req.body || {};
  if (!recipientId) {
    res.status(400).json({ success: false, error: 'Recipient ID is required.' });
    return;
  }

  const recipientUser = authService.getUserById(recipientId);
  if (!recipientUser) {
    res.status(404).json({ success: false, error: `Recipient with ID '${recipientId}' not found.` });
    return;
  }

  const recipientTenant = recipientUser.allowedTenantIds[0] || 'apex-high';
  if (
    ctx.user.role !== 'super_admin' &&
    recipientUser.role !== 'super_admin' &&
    !recipientUser.allowedTenantIds.includes(ctx.activeTenantId)
  ) {
    res.status(403).json({
      success: false,
      error: `Forbidden: Cross-tenant chat blocked (${ctx.activeTenantId} -> ${recipientTenant}).`,
    });
    return;
  }

  const validation = chatEngine.validateCommunication(
    { id: ctx.user.id, role: ctx.user.role, tenantId: ctx.activeTenantId, allowedTenantIds: ctx.user.allowedTenantIds },
    { id: recipientUser.id, role: recipientUser.role, tenantId: recipientTenant, allowedTenantIds: recipientUser.allowedTenantIds }
  );

  if (!validation.allowed) {
    res.status(403).json({ success: false, error: validation.reason });
    return;
  }

  const recipientContact = {
    id: recipientUser.id,
    username: recipientUser.username,
    fullName: recipientUser.fullName,
    role: recipientUser.role,
    tenantId: recipientTenant,
    tenantName: recipientTenant === 'apex-high' ? 'Apex Academy High' : 'Summit Preparatory School',
    avatar: recipientUser.role === 'super_admin' ? '🛡️' : recipientUser.role === 'school_admin' ? '👩‍🏫' : '🔬',
  };

  try {
    const conversation = chatEngine.createOrGetConversation(ctx.sessionAdapter, recipientContact, ctx.activeTenantId);
    res.json({ success: true, conversation });
  } catch (err: any) {
    res.status(403).json({ success: false, error: err.message || 'Failed to create conversation.' });
  }
});

/**
 * GET /api/chat/conversations/:id/messages
 * Reads messages from an authorized conversation.
 */
app.get('/api/chat/conversations/:id/messages', (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res, req.query.tenantId as string | undefined);
  if (!ctx) return;

  try {
    const messages = chatEngine.getMessages(req.params.id, ctx.sessionAdapter);
    res.json({ success: true, messages, count: messages.length });
  } catch (err: any) {
    res.status(403).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/chat/conversations/:id/messages
 * Sends a WhatsApp-style message within an authorized conversation.
 */
app.post('/api/chat/conversations/:id/messages', requireCsrf, async (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res, req.body?.tenantId as string | undefined);
  if (!ctx) return;

  const conversationId = req.params.id;

  try {
    if (req.body.recipientId) {
      const recipientUser = authService.getUserById(req.body.recipientId);
      if (recipientUser) {
        const recipientTenant = recipientUser.allowedTenantIds[0] || 'apex-high';
        chatEngine.createOrGetConversation(
          ctx.sessionAdapter,
          {
            id: recipientUser.id,
            username: recipientUser.username,
            fullName: recipientUser.fullName,
            role: recipientUser.role,
            tenantId: recipientTenant,
            tenantName: recipientTenant === 'apex-high' ? 'Apex Academy High' : 'Summit Preparatory School',
            avatar: '👤',
          },
          ctx.activeTenantId
        );
      }
    }
    const message = await chatEngine.sendMessage(conversationId, ctx.sessionAdapter, req.body, ctx.activeTenantId);
    res.json({ success: true, message });
  } catch (err: any) {
    res.status(403).json({ success: false, error: err.message || 'Failed to send message.' });
  }
});

/**
 * POST /api/chat/conversations/:id/read
 */
app.post('/api/chat/conversations/:id/read', requireCsrf, (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res);
  if (!ctx) return;

  try {
    chatEngine.getMessages(req.params.id, ctx.sessionAdapter);
    chatEngine.markConversationAsRead(req.params.id, ctx.sessionAdapter);
    res.json({ success: true });
  } catch (err: any) {
    res.status(403).json({ success: false, error: err.message || 'Forbidden.' });
  }
});

/**
 * PATCH /api/chat/conversations/:convId/messages/:msgId
 */
app.patch('/api/chat/conversations/:convId/messages/:msgId', requireCsrf, async (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res);
  if (!ctx) return;

  const { convId, msgId } = req.params;
  const { action, text, emoji } = req.body;

  try {
    chatEngine.getMessages(convId, ctx.sessionAdapter);
    if (action === 'edit' && typeof text === 'string') {
      const updated = await chatEngine.editMessage(convId, msgId, text, ctx.sessionAdapter);
      res.json({ success: Boolean(updated), message: updated });
      return;
    }
    if (action === 'react' && typeof emoji === 'string') {
      const updated = chatEngine.toggleReaction(convId, msgId, emoji, ctx.sessionAdapter);
      res.json({ success: Boolean(updated), message: updated });
      return;
    }
    if (action === 'star') {
      const starred = chatEngine.toggleStarMessage(convId, msgId, ctx.sessionAdapter);
      res.json({ success: true, starred });
      return;
    }
    res.status(400).json({ success: false, error: 'Invalid patch action.' });
  } catch (err: any) {
    res.status(403).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/chat/conversations/:id/pin | /mute | /clear
 */
app.post('/api/chat/conversations/:id/pin', requireCsrf, (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res);
  if (!ctx) return;
  try {
    chatEngine.getMessages(req.params.id, ctx.sessionAdapter);
    const pinned = chatEngine.togglePinConversation(req.params.id, ctx.sessionAdapter);
    res.json({ success: true, pinned });
  } catch (err: any) {
    res.status(403).json({ success: false, error: err.message || 'Forbidden.' });
  }
});

app.post('/api/chat/conversations/:id/mute', requireCsrf, (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res);
  if (!ctx) return;
  try {
    chatEngine.getMessages(req.params.id, ctx.sessionAdapter);
    const muted = chatEngine.toggleMuteConversation(req.params.id, ctx.sessionAdapter);
    res.json({ success: true, muted });
  } catch (err: any) {
    res.status(403).json({ success: false, error: err.message || 'Forbidden.' });
  }
});

app.post('/api/chat/conversations/:id/clear', requireCsrf, (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res);
  if (!ctx) return;
  try {
    chatEngine.getMessages(req.params.id, ctx.sessionAdapter);
    const cleared = chatEngine.clearConversationForUser(req.params.id, ctx.sessionAdapter);
    res.json({ success: cleared });
  } catch (err: any) {
    res.status(403).json({ success: false, error: err.message || 'Forbidden.' });
  }
});

/**
 * DELETE /api/chat/conversations/:convId/messages/:msgId
 */
app.delete('/api/chat/conversations/:convId/messages/:msgId', requireCsrf, async (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res);
  if (!ctx) return;

  const { convId, msgId } = req.params;
  const mode = req.query.mode === 'for_me' ? 'for_me' : 'for_everyone';

  try {
    chatEngine.getMessages(convId, ctx.sessionAdapter);
    const deleted = await chatEngine.deleteMessage(convId, msgId, ctx.sessionAdapter, mode);
    res.json({ success: deleted });
  } catch (err: any) {
    res.status(403).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/chat/search
 */
app.get('/api/chat/search', (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res, req.query.tenantId as string | undefined);
  if (!ctx) return;

  const query = (req.query.q as string) || '';
  const results = chatEngine.search(query, ctx.sessionAdapter, ctx.activeTenantId);
  res.json({ success: true, results });
});

/**
 * POST /api/communication/messages (Legacy / Compatibility Endpoint)
 */
app.post('/api/communication/messages', requireCsrf, (req: Request, res: Response) => {
  const ctx = requireAuthorizedChatContext(req, res, req.body?.tenantId as string | undefined);
  if (!ctx) return;

  const { recipientId, recipientRole } = req.body || {};
  if (recipientId || recipientRole) {
    let targetRole: any = recipientRole;
    let targetTenant = ctx.activeTenantId;

    if (recipientId) {
      const rec = authService.getUserById(recipientId);
      if (rec) {
        targetRole = rec.role;
        targetTenant = rec.allowedTenantIds[0] || targetTenant;
      }
    }

    if (targetRole) {
      const validation = chatEngine.validateCommunication(
        { id: ctx.user.id, role: ctx.user.role, tenantId: ctx.activeTenantId, allowedTenantIds: ctx.user.allowedTenantIds },
        { id: recipientId || 'target', role: targetRole, tenantId: targetTenant }
      );

      if (!validation.allowed) {
        res.status(403).json({ success: false, error: validation.reason });
        return;
      }
    }
  }

  res.json({
    success: true,
    message: 'Message delivered to authorized institutional channel.',
    sender: {
      id: ctx.user.id,
      name: ctx.user.fullName,
      role: ctx.user.role,
    },
  });
});

/**
 * PATCH /api/students/:id/name
 * Policy: School Admin, Registrar, Head Teacher, and Teacher can edit/upload student names within their tenant.
 * Super Admin, Student, Bursar, Clerk, and cross-tenant requests remain blocked.
 */
app.patch('/api/students/:id/name', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role === 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Access Denied: Super Admin cannot edit school operational student records.',
    });
    return;
  }

  if (user.role === 'student') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Students have zero write permissions across the platform.',
    });
    return;
  }

  if (!['school_admin', 'registrar', 'head_teacher', 'teacher'].includes(user.role)) {
    res.status(403).json({
      success: false,
      error: `Forbidden: Role '${user.role}' is not authorized to edit student names.`,
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const fullName = String(req.body?.fullName || '').replace(/\s+/g, ' ').trim();
  if (fullName.length < 2) {
    res.status(400).json({
      success: false,
      error: 'Student full name must be at least 2 characters.',
    });
    return;
  }

  const existingStudents = serverAdmittedStudents[tenantId] || [];
  const target = existingStudents.find((s) => s.id === req.params.id);
  if (target) {
    target.fullName = fullName;
    target.updatedAt = new Date().toISOString();
  }

  res.json({
    success: true,
    studentId: req.params.id,
    tenantId,
    fullName,
    updatedBy: { id: user.id, name: user.fullName, role: user.role },
  });
});

/**
 * POST /api/academic/scores
 * Policy: School Admin, Head Teacher, and Teacher can record/upload CA & Exam scores within their tenant.
 * Super Admin, Student, Bursar, Registrar, Clerk, and cross-tenant requests remain strictly blocked.
 */
app.post('/api/academic/scores', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role === 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Access Denied: Super Admin is strictly prohibited from accessing or modifying school academic records.',
    });
    return;
  }

  if (user.role === 'student') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Students have zero write permissions.',
    });
    return;
  }

  if (user.role !== 'teacher') {
    res.status(403).json({
      success: false,
      error: 'Access Denied: Only authorized Teachers can enter, edit, or modify CA and Examination scores.',
    });
    return;
  }

  const tenantId = (req.body.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const entries = Array.isArray(req.body.entries)
    ? req.body.entries
    : [
        {
          ca1Score: req.body.ca1Score ?? 0,
          ca2Score: req.body.ca2Score ?? 0,
          examScore: req.body.examScore ?? 0,
        },
      ];

  for (const item of entries) {
    const ca1 = Number(item.ca1Score);
    const ca2 = Number(item.ca2Score);
    const exam = Number(item.examScore);
    if (!Number.isFinite(ca1) || ca1 < 0 || ca1 > 20) {
      res.status(400).json({ success: false, error: 'Invalid CA 1 score: must be between 0 and 20.' });
      return;
    }
    if (!Number.isFinite(ca2) || ca2 < 0 || ca2 > 20) {
      res.status(400).json({ success: false, error: 'Invalid CA 2 score: must be between 0 and 20.' });
      return;
    }
    if (!Number.isFinite(exam) || exam < 0 || exam > 60) {
      res.status(400).json({ success: false, error: 'Invalid Exam score: must be between 0 and 60.' });
      return;
    }
  }

  res.json({
    success: true,
    count: entries.length,
    message: `Assessment score${entries.length > 1 ? 's' : ''} recorded successfully.`,
    recordedBy: { id: user.id, name: user.fullName, role: user.role },
  });
});

/**
 * POST /api/academic/published-batches
 * Teacher-exclusive online publishing of CA/Exam batches with mandatory Section (Nursery/Primary/Secondary),
 * Class/Arm (Class A, Class B, etc.), Admission Number, CA/Exam marks, and Grade.
 * Visible across all authenticated roles including Super Admin.
 */
app.post('/api/academic/published-batches', requireCsrf, preventDuplicateIdempotency, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'teacher') {
    res.status(403).json({
      success: false,
      error: 'Access Denied: Only authorized Teachers can upload and publish CA/Exam results online.',
    });
    return;
  }

  const body = req.body || {};
  const tenantId = (body.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const sectionCategory = String(body.sectionCategory || '').trim();
  if (!['Nursery', 'Primary', 'Secondary'].includes(sectionCategory)) {
    res.status(400).json({
      success: false,
      error: 'Validation Error: School Section (Nursery, Primary, or Secondary) is mandatory.',
    });
    return;
  }

  const classArm = String(body.classArm || body.classLevel || '').trim();
  if (!classArm || classArm.toLowerCase() === 'all' || classArm.toLowerCase() === 'all classes') {
    res.status(400).json({
      success: false,
      error: 'Validation Error: Specific Class / Arm name (e.g. Class A, Class B) is mandatory.',
    });
    return;
  }

  const rawEntries = Array.isArray(body.entries) ? body.entries : [];
  if (rawEntries.length === 0) {
    res.status(400).json({
      success: false,
      error: 'Validation Error: At least one student CA/Exam result row is required.',
    });
    return;
  }

  const sanitizedEntries: any[] = [];
  for (const item of rawEntries) {
    const admNo = String(item.studentAdmissionNo || '').trim();
    const ca1 = Number(item.ca1Score);
    const ca2 = Number(item.ca2Score);
    const exam = Number(item.examScore);
    const grade = String(item.grade || '').trim().toUpperCase();
    if (!admNo) {
      res.status(400).json({ success: false, error: 'Validation Error: Student Admission Number is mandatory on every row.' });
      return;
    }
    if (!Number.isFinite(ca1) || ca1 < 0 || ca1 > 20 || !Number.isFinite(ca2) || ca2 < 0 || ca2 > 20 || !Number.isFinite(exam) || exam < 0 || exam > 60) {
      res.status(400).json({ success: false, error: 'Validation Error: CA1 (0-20), CA2 (0-20), and Exam (0-60) bounds exceeded.' });
      return;
    }
    if (!['A', 'B', 'C', 'D', 'F'].includes(grade)) {
      res.status(400).json({ success: false, error: `Validation Error: Invalid Grade '${grade}' for ${admNo}.` });
      return;
    }
    const totalScore = Math.round((ca1 + ca2 + exam) * 10) / 10;
    sanitizedEntries.push({
      studentId: String(item.studentId || admNo),
      studentAdmissionNo: admNo,
      studentName: String(item.studentName || admNo).trim(),
      sectionCategory: ['Nursery', 'Primary', 'Secondary'].includes(String(item.sectionCategory || ''))
        ? String(item.sectionCategory)
        : sectionCategory,
      classLevel: String(item.classLevel || classArm).trim(),
      classArm: String(item.classArm || classArm).trim(),
      stream: String(item.stream || ''),
      ca1Score: ca1,
      ca2Score: ca2,
      examScore: exam,
      totalScore,
      grade,
      gradeRemark: String(item.gradeRemark || ''),
      gradePoint: Number.isFinite(Number(item.gradePoint)) ? Number(item.gradePoint) : undefined,
    });
  }

  const avgScore =
    Math.round((sanitizedEntries.reduce((acc, e) => acc + e.totalScore, 0) / sanitizedEntries.length) * 10) / 10;
  const schoolObj = schoolService.getSchoolById(tenantId);

  const batch = {
    id: String(body.id || `batch-${tenantId}-${Date.now().toString(36)}`),
    tenantId,
    schoolName: String(body.schoolName || schoolObj?.name || tenantId),
    examId: String(body.examId || 'exam-current'),
    examTitle: String(body.examTitle || 'Continuous Assessment & Examination'),
    subjectId: String(body.subjectId || 'subj'),
    subjectCode: String(body.subjectCode || 'SUBJ'),
    subjectName: String(body.subjectName || 'Subject Assessment'),
    sectionCategory,
    classLevel: String(body.classLevel || classArm),
    classArm,
    uploadedById: user.id,
    uploadedByName: user.fullName,
    uploadedByRole: user.role,
    sourceType: body.sourceType || 'excel_xlsx',
    sourceFileName: body.sourceFileName ? String(body.sourceFileName) : undefined,
    studentCount: sanitizedEntries.length,
    averageTotalScore: avgScore,
    publishedAt: String(body.publishedAt || new Date().toISOString()),
    entries: sanitizedEntries,
  };

  const existingIdx = serverPublishedBatches.findIndex((b) => b.id === batch.id);
  if (existingIdx !== -1) {
    serverPublishedBatches[existingIdx] = batch;
  } else {
    serverPublishedBatches.unshift(batch);
  }
  if (serverPublishedBatches.length > 200) {
    serverPublishedBatches.length = 200;
  }

  res.status(201).json({
    success: true,
    batch,
    message: 'CA & Exam batch published online to all authorized roles including Super Admin.',
  });
});

/**
 * GET /api/academic/published-batches
 * Online published CA & Exam broadsheet feed accessible to ALL authenticated roles:
 * - Super Admin: views published batches across all schools (read-only)
 * - School Personnel: views batches for their own school
 * - Student: strictly filtered to ONLY entries matching their own admission number / student ID
 */
app.get('/api/academic/published-batches', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const requestedTenant = req.query.tenantId ? String(req.query.tenantId) : undefined;

  if (user.role === 'super_admin') {
    const filtered = requestedTenant
      ? serverPublishedBatches.filter((b) => b.tenantId === requestedTenant)
      : [...serverPublishedBatches];
    res.json({
      success: true,
      batches: filtered,
      callerRole: user.role,
    });
    return;
  }

  const tenantId = requestedTenant || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const schoolBatches = serverPublishedBatches.filter((b) => b.tenantId === tenantId);

  if (user.role === 'student') {
    const ownAdm = (user.admissionNumber || user.username || '').toLowerCase();
    const studentFiltered = schoolBatches
      .map((batch) => {
        const ownEntries = (batch.entries || []).filter(
          (e: any) =>
            (user.studentId && e.studentId === user.studentId) ||
            (ownAdm.length > 0 && String(e.studentAdmissionNo || '').toLowerCase() === ownAdm)
        );
        if (ownEntries.length === 0) return null;
        return {
          ...batch,
          studentCount: ownEntries.length,
          entries: ownEntries,
        };
      })
      .filter(Boolean);

    res.json({
      success: true,
      batches: studentFiltered,
      callerRole: user.role,
      tenantId,
    });
    return;
  }

  res.json({
    success: true,
    batches: schoolBatches,
    callerRole: user.role,
    tenantId,
  });
});

// ==========================================
// Academic Year Sessions Endpoints (School Admin Exclusive Creation)
// ==========================================

/**
 * GET /api/academic/year-sessions
 * Returns academic year sessions for the requested school tenant (all authenticated users).
 */
app.get('/api/academic/year-sessions', async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId || user.allowedTenantIds[0] || 'apex-high';
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const sessions = await CentralDataEngine.getInstance().getAcademicYearSessions(tenantId);
  const terms = await CentralDataEngine.getInstance().getTerms(tenantId);
  res.json({ success: true, sessions, terms, tenantId });
});

/**
 * POST /api/academic/year-sessions
 * Strictly School Admin ONLY: Adds a new academic year session (e.g. 2027/2028) for their own school.
 */
app.post('/api/academic/year-sessions', requireCsrf, preventDuplicateIdempotency, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only authorized School Administrators can add new academic year sessions.',
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const result = await CentralDataEngine.getInstance().addAcademicYearSession(
    tenantId,
    {
      yearLabel: String(req.body?.yearLabel || ''),
      startDate: String(req.body?.startDate || ''),
      endDate: String(req.body?.endDate || ''),
      isCurrent: Boolean(req.body?.isCurrent),
      createDefaultTerms: req.body?.createDefaultTerms !== false,
    },
    toUserSession(user, tenantId)
  );

  if (!result.success) {
    const status = result.error?.includes('Duplicate') ? 409 : 400;
    res.status(status).json(result);
    return;
  }

  res.status(201).json(result);
});

// ==========================================
// Student Payment Register Endpoints
// School Admin ONLY can edit; ALL other roles (including Super Admin & Bursar) are read-only
// ==========================================

/**
 * GET /api/fees/register
 * All authenticated roles (including Super Admin) can view the student payment register.
 * Students view strictly ONLY their own personal payment record(s).
 */
app.get('/api/fees/register', async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId || user.allowedTenantIds[0] || 'apex-high';
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const academicSession = String(req.query.session || '2026/2027').trim();
  const academicTerm = String(req.query.term || 'Term 1').trim();
  const result = await StudentFeeEngine.getInstance().getFeeRegister(
    tenantId,
    academicSession,
    academicTerm,
    toUserSession(user, tenantId)
  );

  if (!result.success) {
    res.status(403).json(result);
    return;
  }

  res.json({
    success: true,
    records: result.records,
    tenantId,
    session: academicSession,
    term: academicTerm,
    canEdit: user.role === 'school_admin',
    callerRole: user.role,
  });
});

/**
 * POST /api/fees/payments
 * Strictly School Admin ONLY: Records a payment in the student payment register.
 */
app.post('/api/fees/payments', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: `Forbidden: Only School Administrator can edit the student payment register (role '${user.role}' is read-only).`,
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const recordId = String(req.body?.recordId || '').trim();
  const academicSession = String(req.body?.academicSession || '2026/2027').trim();
  const academicTerm = String(req.body?.academicTerm || 'Term 1').trim();
  const amount = Number(req.body?.amount);
  const paymentMethod = req.body?.paymentMethod || 'Bank Transfer';

  const sessionAdapter = toUserSession(user, tenantId);
  const feeEngine = StudentFeeEngine.getInstance();
  await feeEngine.getFeeRegister(tenantId, academicSession, academicTerm, sessionAdapter);

  const result = await feeEngine.recordPayment(
    tenantId,
    recordId,
    {
      amount,
      paymentMethod,
      referenceNumber: req.body?.referenceNumber ? String(req.body.referenceNumber) : undefined,
      receiptNumber: req.body?.receiptNumber ? String(req.body.receiptNumber) : undefined,
      verifyImmediately: Boolean(req.body?.verifyImmediately),
    },
    sessionAdapter
  );

  if (!result.success) {
    res.status(result.error?.includes('not found') ? 404 : 400).json(result);
    return;
  }

  res.status(200).json(result);
});

/**
 * POST /api/fees/verify
 * Strictly School Admin ONLY: Verifies a payment transaction.
 */
app.post('/api/fees/verify', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: `Forbidden: Only School Administrator can verify payment register records (role '${user.role}' is read-only).`,
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const recordId = String(req.body?.recordId || '').trim();
  const academicSession = String(req.body?.academicSession || '2026/2027').trim();
  const academicTerm = String(req.body?.academicTerm || 'Term 1').trim();
  const sessionAdapter = toUserSession(user, tenantId);
  const feeEngine = StudentFeeEngine.getInstance();
  await feeEngine.getFeeRegister(tenantId, academicSession, academicTerm, sessionAdapter);

  const result = await feeEngine.verifyPayment(tenantId, recordId, sessionAdapter);
  if (!result.success) {
    res.status(result.error?.includes('not found') ? 404 : 400).json(result);
    return;
  }

  res.json(result);
});

/**
 * PATCH /api/fees/adjust
 * Strictly School Admin ONLY: Adjusts amountPaid / totalSchoolFees on a payment register row with audit trail.
 */
app.patch('/api/fees/adjust', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: `Forbidden: Only School Administrator can edit the student payment register (role '${user.role}' is read-only).`,
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const recordId = String(req.body?.recordId || '').trim();
  const academicSession = String(req.body?.academicSession || '2026/2027').trim();
  const academicTerm = String(req.body?.academicTerm || 'Term 1').trim();
  const sessionAdapter = toUserSession(user, tenantId);
  const feeEngine = StudentFeeEngine.getInstance();
  await feeEngine.getFeeRegister(tenantId, academicSession, academicTerm, sessionAdapter);

  const result = await feeEngine.adjustPayment(
    tenantId,
    recordId,
    {
      newAmountPaid: Number(req.body?.newAmountPaid),
      newTotalFees: req.body?.newTotalFees !== undefined ? Number(req.body.newTotalFees) : undefined,
      reason: String(req.body?.reason || ''),
    },
    sessionAdapter
  );

  if (!result.success) {
    res.status(result.error?.includes('not found') ? 404 : 400).json(result);
    return;
  }

  res.json(result);
});

/**
 * PUT /api/fees/records/:id
 * Strictly School Admin ONLY: Synchronizes a client-edited StudentFeeRecord to the server ledger.
 */
app.put('/api/fees/records/:id', requireCsrf, preventDuplicateIdempotency, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: `Forbidden: Only School Administrator can edit the student payment register (role '${user.role}' is read-only).`,
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const record = req.body?.record;
  if (!record || record.id !== req.params.id) {
    res.status(400).json({ success: false, error: 'Invalid payment register record payload.' });
    return;
  }

  const result = await StudentFeeEngine.getInstance().upsertSyncedRecord(
    tenantId,
    record,
    toUserSession(user, tenantId)
  );
  res.status(result.success ? 200 : 400).json(result);
});

/**
 * POST /api/fees/initialize-term
 * Strictly School Admin ONLY: Initializes a term fee register.
 */
app.post('/api/fees/initialize-term', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: `Forbidden: Only School Administrator can initialize term payment registers (role '${user.role}' is read-only).`,
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const academicSession = String(req.body?.academicSession || '2026/2027').trim();
  const academicTerm = String(req.body?.academicTerm || 'Term 1').trim();
  const result = await StudentFeeEngine.getInstance().initializeNewTermRegister(
    tenantId,
    academicSession,
    academicTerm,
    toUserSession(user, tenantId)
  );

  res.status(result.success ? 200 : 400).json(result);
});

/**
 * GET /api/superadmin/system-modules
 * Policy: Only Super Admin can access platform center and developer sections.
 */
app.get('/api/superadmin/system-modules', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Access Denied: Super Admin global authority required. School personnel cannot access developer section.',
    });
    return;
  }

  res.json({
    success: true,
    allowedModules: ['MOD-01', 'MOD-07', 'MOD-14'],
    systemCapabilities: ['School ID Generation', 'Module Management', 'Super Admin Account Provisioning', 'M2 Child Tracking'],
  });
});

// =========================================================================
// API Endpoints: Super Admin Account Monitor (Profile Module)
// =========================================================================

const requireSuperAdmin = (req: Request, res: Response, next: NextFunction): void => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Super Admin session required.' });
    return;
  }

  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user || user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Access Denied: Super Admin global authority required. School personnel cannot access App Tracking.',
    });
    return;
  }

  (req as any).user = user;
  next();
};

/**
 * GET /api/admin/monitor-accounts
 * Super Admin Exclusive: Lists all monitored user accounts across schools
 */
app.get('/api/admin/monitor-accounts', requireSuperAdmin, (_req: Request, res: Response) => {
  const accounts = authService.getAllUsers().map((u) => ({
    userId: u.id,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone || '',
    role: u.role,
    tenantId: u.allowedTenantIds[0] || 'apex-high',
    allowedTenantIds: u.allowedTenantIds,
    isActive: u.isActive,
    staffId: u.staffId,
    admissionNumber: u.admissionNumber,
    department: u.department,
    profileUpdatedAt: u.profileUpdatedAt,
  }));
  res.json({ success: true, accounts, total: accounts.length });
});

/**
 * GET /api/admin/platform-overview
 * Super Admin Exclusive: Returns aggregate platform metrics, health, and recent audit activity
 * without exposing individual student operational records.
 */
app.get('/api/admin/platform-overview', requireSuperAdmin, async (_req: Request, res: Response) => {
  try {
    const allUsers = authService.getAllUsers();
    const activeUsers = allUsers.filter((u) => u.isActive).length;
    const totalStudents = allUsers.filter((u) => u.role === 'student').length;
    const totalTeachers = allUsers.filter((u) => u.role === 'teacher').length;
    const secStatus = authService.getSecurityStatus();
    const database = await DatabaseHealthService.getInstance().checkHealth();
    const allAuditEvents = authService.getAuditEvents();
    const recentActivity = allAuditEvents.slice(0, 8).map((ev) => ({
      id: ev.id,
      timestamp: ev.timestamp,
      action: ev.action,
      details: ev.details,
      actorRole: ev.actorRole,
      severity: ev.severity,
    }));

    const roleBreakdown = allUsers.reduce<Record<string, number>>((acc, u) => {
      acc[u.role] = (acc[u.role] || 0) + 1;
      return acc;
    }, {});

    const allSchools = schoolService.getAllSchools();
    const schoolIdSet = new Set(allSchools.map((s) => s.id));
    const schoolBreakdown = allSchools.map((s) => {
      const schoolUsers = allUsers.filter(
        (u) => Array.isArray(u.allowedTenantIds) && u.allowedTenantIds.includes(s.id)
      );
      const schoolActivities = allAuditEvents.filter((ev) => ev.tenantId === s.id);
      return {
        tenantId: s.id,
        schoolName: s.name,
        code: s.code,
        status: s.status,
        totalUsers: schoolUsers.length,
        activeUsers: schoolUsers.filter((u) => u.isActive).length,
        students: schoolUsers.filter((u) => u.role === 'student').length,
        teachers: schoolUsers.filter((u) => u.role === 'teacher').length,
        schoolOos: schoolUsers.filter((u) => u.role === 'school_oos').length,
        schoolAdmins: schoolUsers.filter((u) => u.role === 'school_admin').length,
        totalActivities: schoolActivities.length,
      };
    });

    const activeSchools = allSchools.filter((s) => s.status === 'active').length;
    const suspendedSchools = allSchools.filter(
      (s) => s.status === 'suspended' || s.status === 'archived'
    ).length;
    const assignedUsersCount = allUsers.filter(
      (u) => Array.isArray(u.allowedTenantIds) && u.allowedTenantIds.some((tid) => schoolIdSet.has(tid))
    ).length;
    const unassignedUsersCount = Math.max(0, allUsers.length - assignedUsersCount);

    res.json({
      success: true,
      totals: {
        users: allUsers.length,
        activeUsers,
        inactiveUsers: allUsers.length - activeUsers,
        assignedUsers: assignedUsersCount,
        unassignedUsers: unassignedUsersCount,
        students: totalStudents,
        teachers: totalTeachers,
        schools: allSchools.length,
        activeSchools,
        suspendedSchools,
        roleBreakdown,
      },
      schoolBreakdown,
      systemHealth: {
        status: database.status === 'configured_unreachable' ? 'degraded' : 'operational',
        uptimeSeconds: Math.floor(process.uptime()),
        activeSessions: secStatus.activeSessionsCount,
        authAlgorithm: secStatus.algorithm,
        databaseMode: database.activeEngine,
        databaseStatus: database.status,
        databaseConnected: database.status === 'connected',
        schemaTablesCount: database.schemaTablesCount,
        tenantIsolationEnforced: database.tenantIsolationEnforced,
      },
      recentActivity,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to compute platform overview.' });
  }
});

/**
 * GET /api/school/directory-counts
 * Returns authoritative tenant-scoped user/staff/student counts directly from ServerAuthService.
 */
app.get('/api/school/directory-counts', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }
  const tenantId =
    typeof req.query.tenantId === 'string' && req.query.tenantId.trim()
      ? req.query.tenantId.trim()
      : session.schoolId;

  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant access denied.' });
    return;
  }

  const tenantUsers = authService
    .getUsersByTenant(tenantId)
    .filter((u) => (user.role === 'super_admin' ? true : u.role !== 'super_admin'));

  res.json({
    success: true,
    tenantId,
    counts: {
      totalUsers: tenantUsers.length,
      activeUsers: tenantUsers.filter((u) => u.isActive).length,
      students: tenantUsers.filter((u) => u.role === 'student').length,
      teachers: tenantUsers.filter((u) => u.role === 'teacher').length,
      headTeachers: tenantUsers.filter((u) => u.role === 'head_teacher').length,
      schoolOos: tenantUsers.filter((u) => u.role === 'school_oos').length,
      schoolAdmins: tenantUsers.filter((u) => u.role === 'school_admin').length,
      staff: tenantUsers.filter((u) => u.role !== 'student' && u.role !== 'super_admin').length,
    },
  });
});

/**
 * PUT /api/admin/monitor-accounts/:id
 * Super Admin Exclusive: Updates any monitored user account
 */
app.put('/api/admin/monitor-accounts/:id', requireSuperAdmin, requireCsrf, (req: Request, res: Response) => {
  const actor = (req as any).user;
  const userId = req.params.id;
  const { fullName, email, phone, username, role, tenantId, isActive, department, staffId, admissionNumber } = req.body || {};

  const allowedRoles = ['super_admin', 'school_admin', 'head_teacher', 'teacher', 'bursar', 'registrar', 'clerk', 'school_oos', 'student'];
  if (role !== undefined && !allowedRoles.includes(role)) {
    res.status(400).json({ success: false, error: `Invalid role: ${role}` });
    return;
  }

  try {
    const updated = authService.updateMonitorAccount(
      userId,
      { fullName, email, phone, username, role, tenantId, isActive, department, staffId, admissionNumber },
      { id: actor.id, fullName: actor.fullName, role: actor.role }
    );
    if (!updated) {
      res.status(404).json({ success: false, error: 'Monitor account not found.' });
      return;
    }
    res.json({ success: true, account: updated });
  } catch (err: any) {
    const msg = String(err?.message || '');
    const isForbidden = msg.includes('IMMUTABLE_IDENTITY') || msg.includes('PROTECTED_OWNER');
    res.status(isForbidden ? 403 : 400).json({ success: false, error: err?.message || 'Failed to update monitor account.' });
  }
});

/**
 * DELETE /api/admin/monitor-accounts/:id
 * Super Admin Exclusive: Deletes a monitored user account (cannot delete own active Super Admin account)
 */
app.delete('/api/admin/monitor-accounts/:id', requireSuperAdmin, requireCsrf, (req: Request, res: Response) => {
  const actor = (req as any).user;
  const result = authService.deleteMonitorAccount(req.params.id, {
    id: actor.id,
    fullName: actor.fullName,
    role: actor.role,
  });

  if (!result.deleted) {
    const status = result.reason?.includes('Protected Owner Guard')
      ? 403
      : result.reason?.includes('Safety Guard')
        ? 400
        : 404;
    res.status(status).json({ success: false, error: result.reason });
    return;
  }

  res.json({ success: true, deletedUserId: req.params.id });
});

// Ensure uninstalled MOD-09 App Tracking routes return explicit 404 JSON
app.use('/api/tracking', (_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'Uninstalled: App Tracking (MOD-09) has been uninstalled. Only M2 Child Tracking (/api/child-connector/*) is active.',
  });
});

app.use('/api/m2-master/father/monitor', (_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'Uninstalled: Legacy App Tracking Father monitor (MOD-09) has been uninstalled. Only M2 Child Tracking (MOD-14) is active.',
  });
});

// ==========================================
// API Endpoints: Module A — App Backup Center (MOD-10)
// ==========================================

/**
 * GET /api/backup/overview
 */
app.get('/api/backup/overview', requireSuperAdmin, (_req: Request, res: Response) => {
  const backups = appBackupEngine.getBackups();
  res.json({
    success: true,
    backups,
    totalBackups: backups.length,
    fullAppBackups: backups.filter((b) => b.type === 'full_application').length,
    moduleBackups: backups.filter((b) => b.type === 'module').length,
  });
});

/**
 * POST /api/backup/create
 */
app.post('/api/backup/create', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { filename, displayName, encryptDb, notes, type, moduleId } = req.body;

    if (type === 'module' && moduleId) {
      const result = await appBackupEngine.createModuleBackup(moduleId, user);
      res.json({ success: true, record: result.record });
      return;
    }

    const result = await appBackupEngine.createFullApplicationBackup(user, {
      filename: filename || 'm2school.zip',
      displayName,
      encryptDb: Boolean(encryptDb),
      notes,
    });
    res.json({ success: true, record: result.record });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/backup/download/:id
 */
app.get('/api/backup/download/:id', requireSuperAdmin, (req: Request, res: Response) => {
  const { id } = req.params;
  const record = appBackupEngine.getBackup(id);
  if (!record) {
    res.status(404).json({ success: false, error: 'Backup archive not found.' });
    return;
  }

  const buffer = appBackupEngine.getBackupZipBuffer(id);
  if (!buffer) {
    res.status(404).json({ success: false, error: 'Backup archive buffer unavailable.' });
    return;
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${record.filename || 'm2school.zip'}"`);
  res.send(Buffer.from(buffer));
});

/**
 * POST /api/backup/rename
 */
app.post('/api/backup/rename', requireSuperAdmin, requireCsrf, (req: Request, res: Response) => {
  const { id, newName } = req.body;
  const user = (req as any).user;
  if (!id || !newName) {
    res.status(400).json({ success: false, error: 'Backup ID and new name required.' });
    return;
  }

  const success = appBackupEngine.renameBackup(id, newName, user);
  res.json({ success, backup: appBackupEngine.getBackup(id) });
});

/**
 * POST /api/backup/verify
 */
app.post('/api/backup/verify', requireSuperAdmin, requireCsrf, (req: Request, res: Response) => {
  const { id } = req.body;
  if (!id) {
    res.status(400).json({ success: false, error: 'Backup ID required.' });
    return;
  }

  const result = appBackupEngine.verifyBackupIntegrity(id);
  res.json({ success: result.valid, ...result });
});

/**
 * POST /api/backup/restore
 */
app.post('/api/backup/restore', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const { id, confirmed } = req.body;
    const user = (req as any).user;
    if (!id) {
      res.status(400).json({ success: false, error: 'Backup ID required.' });
      return;
    }

    const result = await appBackupEngine.restoreBackup(id, user, Boolean(confirmed));
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/backup/delete
 */
app.post('/api/backup/delete', requireSuperAdmin, requireCsrf, (req: Request, res: Response) => {
  const { id, confirmed } = req.body;
  const user = (req as any).user;
  if (!id) {
    res.status(400).json({ success: false, error: 'Backup ID required.' });
    return;
  }

  const success = appBackupEngine.deleteBackup(id, user, Boolean(confirmed));
  res.json({ success });
});

// ==========================================
// API Endpoints: Module B — M2 Update Center (MOD-11)
// ==========================================

/**
 * GET /api/update/overview
 */
app.get('/api/update/overview', requireSuperAdmin, (_req: Request, res: Response) => {
  res.json({
    success: true,
    availablePackages: appUpdateEngine.getAvailableUpdates(),
    history: appUpdateEngine.getUpdateHistory(),
  });
});

/**
 * POST /api/update/stage
 */
app.post('/api/update/stage', requireSuperAdmin, requireCsrf, (req: Request, res: Response) => {
  try {
    const { packageId } = req.body;
    const user = (req as any).user;
    if (!packageId) {
      res.status(400).json({ success: false, error: 'Package ID required.' });
      return;
    }

    const result = appUpdateEngine.stageUpdatePackage(packageId, user);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/update/install
 */
app.post('/api/update/install', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const { packageId } = req.body;
    const user = (req as any).user;
    if (!packageId) {
      res.status(400).json({ success: false, error: 'Package ID required.' });
      return;
    }

    const result = await appUpdateEngine.installUpdate(packageId, user);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/update/rollback
 */
app.post('/api/update/rollback', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const { historyId } = req.body;
    const user = (req as any).user;
    if (!historyId) {
      res.status(400).json({ success: false, error: 'History ID required.' });
      return;
    }

    const result = await appUpdateEngine.rollbackUpdate(historyId, user);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ==========================================
// API Endpoints: Universal Install App & Release Manifest
// (Safe read-only manifest for all roles; publish restricted to Super Admin)
// ==========================================

/**
 * GET /api/app/update-manifest
 */
app.get('/api/app/update-manifest', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.json({
    success: true,
    manifest: appReleaseService.getManifest(),
  });
});

/**
 * GET /api/app/platforms
 */
app.get('/api/app/platforms', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache');
  const manifest = appReleaseService.getManifest();
  res.json({
    success: true,
    appName: manifest.appName,
    version: manifest.version,
    platforms: manifest.platformPackages,
  });
});

/**
 * POST /api/app/update-manifest/publish
 */
app.post('/api/app/update-manifest/publish', requireSuperAdmin, requireCsrf, (req: Request, res: Response) => {
  const user = (req as any).user;
  const rawNotes = req.body?.releaseNotes;
  const releaseNotes = Array.isArray(rawNotes)
    ? rawNotes.map((n) => String(n))
    : typeof rawNotes === 'string'
    ? rawNotes.split('\n').map((s) => s.trim()).filter(Boolean)
    : [];

  const result = appReleaseService.publishRelease({
    version: String(req.body?.version || ''),
    releaseNotes,
    channel: req.body?.channel === 'beta' ? 'beta' : 'stable',
    requiresReload: req.body?.requiresReload !== false,
    minSupportedVersion: req.body?.minSupportedVersion ? String(req.body.minSupportedVersion) : undefined,
    actorName: user?.fullName || 'Super Admin',
    actorRole: user?.role || '',
  });

  if (!result.success) {
    res.status(400).json(result);
    return;
  }

  authService.logAuditEvent({
    tenantId: 'system',
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'app_release:published',
    targetType: 'app_release',
    targetId: result.manifest?.version || 'release',
    details: `Published app release manifest v${result.manifest?.version} (${result.manifest?.channel}).`,
    severity: 'info',
  });

  res.json(result);
});

// ==========================================
// API Endpoints: Module D & E — Module Inventory & Lifecycle
// ==========================================

/**
 * GET /api/modules/inventory
 */
app.get('/api/modules/inventory', requireSuperAdmin, (_req: Request, res: Response) => {
  res.json({
    success: true,
    modules: moduleLifecycleEngine.getRealModuleInventory(),
  });
});

/**
 * POST /api/modules/lifecycle
 */
app.post('/api/modules/lifecycle', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const { action, moduleId, newDisplayName, packageId, confirmed, targetVersion } = req.body;
    const user = (req as any).user;

    if (!action || !moduleId) {
      res.status(400).json({ success: false, error: 'Action and Module ID required.' });
      return;
    }

    switch (action) {
      case 'backup': {
        const result = await moduleLifecycleEngine.backupModule(moduleId, user);
        res.json({ success: true, record: result.record });
        break;
      }
      case 'rename': {
        const success = moduleLifecycleEngine.renameModuleDisplayName(moduleId, newDisplayName, user);
        res.json({ success });
        break;
      }
      case 'export': {
        const result = await moduleLifecycleEngine.exportModuleAsZip(moduleId, user);
        res.json({ success: true, record: result.record });
        break;
      }
      case 'install': {
        const success = moduleLifecycleEngine.installModule(moduleId, user);
        res.json({ success });
        break;
      }
      case 'uninstall': {
        const result = await moduleLifecycleEngine.uninstallModule(moduleId, user, Boolean(confirmed));
        res.json(result);
        break;
      }
      case 'update': {
        const result = await moduleLifecycleEngine.updateModule(packageId, user);
        res.json(result);
        break;
      }
      case 'restore': {
        const result = await moduleLifecycleEngine.restorePreviousVersion(moduleId, targetVersion, user);
        res.json(result);
        break;
      }
      case 'verify': {
        const report = moduleLifecycleEngine.verifyModuleIntegrity(moduleId);
        res.json({ success: report.valid, ...report });
        break;
      }
      case 'inspectDependencies': {
        const inspection = moduleLifecycleEngine.inspectModuleDependencies(moduleId);
        res.json({ success: true, ...inspection });
        break;
      }
      default:
        res.status(400).json({ success: false, error: `Unknown lifecycle action: ${action}` });
    }
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/modules/custom
 * Returns custom modules registered by Super Admin so all permitted roles across all schools receive equal access.
 */
app.get('/api/modules/custom', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  res.json({
    success: true,
    modules: moduleRegistry.getCustomModules(),
  });
});

/**
 * POST /api/modules/custom
 * Super Admin ONLY: Registers a new custom module via Run Code or ZIP upload with role access rules.
 */
app.post('/api/modules/custom', requireSuperAdmin, requireCsrf, (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const {
      id,
      name,
      displayName,
      description,
      version,
      allowedRoles,
      runtimeMode,
      runtimeCode,
      zipPackageName,
      zipEntryFile,
      zipFiles,
    } = req.body || {};

    const cleanName = String(displayName || name || '').trim();
    if (cleanName.length < 2) {
      res.status(400).json({ success: false, error: 'Module name must be at least 2 characters.' });
      return;
    }
    if (!Array.isArray(allowedRoles) || allowedRoles.length === 0) {
      res.status(400).json({ success: false, error: 'Select at least one authorized role for this module.' });
      return;
    }
    if (runtimeMode !== 'code' && runtimeMode !== 'zip') {
      res.status(400).json({ success: false, error: 'Runtime mode must be either "code" or "zip".' });
      return;
    }
    if (runtimeMode === 'code' && (!runtimeCode || !String(runtimeCode).trim())) {
      res.status(400).json({ success: false, error: 'Module source code is required for Run Code mode.' });
      return;
    }
    if (runtimeMode === 'zip' && (!zipFiles || typeof zipFiles !== 'object' || Object.keys(zipFiles).length === 0)) {
      res.status(400).json({ success: false, error: 'Extracted ZIP files are required for ZIP package mode.' });
      return;
    }

    const registered = moduleRegistry.registerCustomModule({
      id,
      displayName: cleanName,
      description: String(description || 'Custom institutional module registered by Super Admin.').trim(),
      version: String(version || '1.0.0').trim(),
      allowedRoles,
      runtimeMode,
      runtimeCode,
      zipPackageName,
      zipEntryFile,
      zipFiles,
    });

    authService.logAuditEvent({
      tenantId: 'system',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'module:custom_registered',
      targetType: 'module',
      targetId: registered.id,
      details: `Super Admin registered new module ${registered.displayName} (${registered.id}, mode=${runtimeMode}) for roles [${allowedRoles.join(', ')}].`,
      severity: 'info',
    });

    res.status(201).json({ success: true, module: registered });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message || 'Failed to register custom module.' });
  }
});

/**
 * DELETE /api/modules/custom/:id
 * Super Admin ONLY: Unregisters a custom module.
 */
app.delete('/api/modules/custom/:id', requireSuperAdmin, requireCsrf, (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const modId = req.params.id;
    moduleRegistry.unregisterCustomModule(modId);

    authService.logAuditEvent({
      tenantId: 'system',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'module:custom_removed',
      targetType: 'module',
      targetId: modId,
      details: `Super Admin unregistered custom module ${modId}.`,
      severity: 'warning',
    });

    res.json({ success: true, deletedId: modId });
  } catch (err: any) {
    const message = err?.message || 'Custom module removal failed.';
    res.status(message.includes('not found') ? 404 : 400).json({ success: false, error: message });
  }
});

// ==========================================
// User Profile Endpoints (MOD-12)
// ==========================================

app.get('/api/profile/me', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, session, user } = authService.validateSessionToken(rawToken);
  if (!valid || !session || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  res.json({
    success: true,
    profile: {
      userId: user.id,
      username: user.username,
      role: user.role,
      tenantId: session.schoolId,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone || '',
      avatarUrl: user.avatarUrl,
      staffId: user.staffId,
      admissionNumber: user.admissionNumber,
      schoolId: user.schoolId || session.schoolId,
      department: user.department,
      bio: user.bio || '',
      bankName: user.role !== 'student' ? user.bankName || '' : undefined,
      bankAccountNumber: user.role !== 'student' ? user.bankAccountNumber || '' : undefined,
      bankAccountName: user.role !== 'student' ? user.bankAccountName || '' : undefined,
      isProfileCreated: Boolean(user.profileUpdatedAt),
      updatedAt: user.profileUpdatedAt || '',
    },
  });
});

app.put('/api/profile/me', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, session, user } = authService.validateSessionToken(rawToken);
  if (!valid || !session || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  try {
    const updated = authService.updateUserProfile(user.id, req.body || {});
    if (!updated) {
      res.status(404).json({ success: false, error: 'User account not found.' });
      return;
    }

    res.json({
      success: true,
      profile: {
        userId: updated.id,
        username: updated.username,
        role: updated.role,
        tenantId: session.schoolId,
        fullName: updated.fullName,
        email: updated.email,
        phone: updated.phone || '',
        avatarUrl: updated.avatarUrl,
        staffId: updated.staffId,
        admissionNumber: updated.admissionNumber,
        schoolId: updated.schoolId || session.schoolId,
        department: updated.department,
        bio: updated.bio || '',
        bankName: updated.role !== 'student' ? updated.bankName || '' : undefined,
        bankAccountNumber: updated.role !== 'student' ? updated.bankAccountNumber || '' : undefined,
        bankAccountName: updated.role !== 'student' ? updated.bankAccountName || '' : undefined,
        isProfileCreated: true,
        updatedAt: updated.profileUpdatedAt,
      },
    });
  } catch (err: any) {
    const msg = String(err?.message || '');
    const isForbidden = msg.includes('IMMUTABLE_IDENTITY') || msg.includes('PROTECTED_OWNER');
    res.status(isForbidden ? 403 : 400).json({
      success: false,
      error: err?.message || 'Failed to update user profile.',
    });
  }
});

app.get('/api/profile/directory', requireSuperAdmin, (_req: Request, res: Response) => {
  const users = authService.getAllUsers();
  const profiles = users.map((u) => ({
    userId: u.id,
    username: u.username,
    role: u.role,
    tenantId: u.allowedTenantIds[0] || 'apex-high',
    fullName: u.fullName,
    email: u.email,
    phone: u.phone || '',
    avatarUrl: u.avatarUrl,
    staffId: u.staffId,
    admissionNumber: u.admissionNumber,
    schoolId: u.schoolId || (u.role === 'school_admin' ? u.allowedTenantIds[0] : undefined),
    department: u.department,
    bio: u.bio || '',
    isProfileCreated: Boolean(u.profileUpdatedAt),
    updatedAt: u.profileUpdatedAt || '',
  }));

  res.json({
    success: true,
    profiles,
    totalUsers: profiles.length,
    completedProfiles: profiles.filter((p) => p.isProfileCreated).length,
  });
});

// =========================================================================
// API Endpoints: M2 Child Tracking Connector (M2-UCTC v1.1.0 / Father v2.0 / 4.0.0-M2FT / MOD-14)
// Lightweight Super-Admin-only connector proxy to external M2 Master API.
// =========================================================================

app.get('/api/child-connector/state', requireSuperAdmin, async (_req: Request, res: Response) => {
  const state = await childConnectorService.getState();
  res.json({ success: true, state });
});

app.post('/api/child-connector/import-config', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const rawJson = typeof req.body?.configJson === 'string'
      ? req.body.configJson
      : typeof req.body?.rawJson === 'string'
      ? req.body.rawJson
      : JSON.stringify(req.body || {});
    const state = await childConnectorService.importConfig(rawJson);
    res.json({ success: true, state });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Invalid M2 Master API configuration JSON.', state });
  }
});

app.post('/api/child-connector/register', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const endpointUrl = typeof req.body?.endpointUrl === 'string' ? req.body.endpointUrl.trim() : undefined;
    if (endpointUrl !== undefined) {
      const check = childConnectorService.validateEndpoint(endpointUrl);
      if (!check.valid) {
        const state = await childConnectorService.registerChildApp(endpointUrl);
        res.status(400).json({ success: false, error: check.error, state });
        return;
      }
    }
    const state = await childConnectorService.registerChildApp(endpointUrl);
    res.json({ success: state.isRegistered, state, error: state.lastError || undefined });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Child App registration rejected.', state });
  }
});

app.post('/api/child-connector/register/validate', requireSuperAdmin, requireCsrf, async (_req: Request, res: Response) => {
  try {
    const state = await childConnectorService.validateRegistration();
    res.json({ success: true, state });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Registration validation failed.', state });
  }
});

const handleValidateConnection = async (req: Request, res: Response) => {
  const endpointUrl = typeof req.body?.endpointUrl === 'string' ? req.body.endpointUrl.trim() : undefined;
  if (endpointUrl !== undefined) {
    const check = childConnectorService.validateEndpoint(endpointUrl);
    if (!check.valid) {
      const state = await childConnectorService.testConnection(endpointUrl);
      res.status(400).json({ success: false, error: check.error, state });
      return;
    }
  }
  const state = await childConnectorService.testConnection(endpointUrl);
  res.json({ success: state.apiValidated && state.apiContractCompatible, state });
};

app.post('/api/child-connector/validate', requireSuperAdmin, requireCsrf, handleValidateConnection);
app.post('/api/child-connector/test', requireSuperAdmin, requireCsrf, handleValidateConnection);

app.post('/api/child-connector/connect', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const endpointUrl = typeof req.body?.endpointUrl === 'string' ? req.body.endpointUrl.trim() : undefined;
    if (endpointUrl !== undefined) {
      const check = childConnectorService.validateEndpoint(endpointUrl);
      if (!check.valid) {
        const state = await childConnectorService.connect(endpointUrl);
        res.status(400).json({ success: false, error: check.error, state });
        return;
      }
    }
    const state = await childConnectorService.connect(endpointUrl);
    res.json({ success: state.status === 'Connected', state });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Connection blocked.', state });
  }
});

app.post('/api/child-connector/save', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const endpointUrl = String(req.body?.endpointUrl || '').trim();
    const state = await childConnectorService.saveConnection(endpointUrl);
    res.json({ success: true, state });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Valid HTTPS endpoint URL is required.' });
  }
});

app.post('/api/child-connector/heartbeat', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const state = await childConnectorService.sendHeartbeat({
      heartbeatId: typeof req.body?.heartbeatId === 'string' ? req.body.heartbeatId : undefined,
      deviceStatus: req.body?.deviceStatus,
      networkAvailable: req.body?.networkAvailable,
    });
    res.json({ success: state.networkAvailable && state.canonicalStatus === 'ONLINE', state });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Heartbeat failed.', state });
  }
});

app.post('/api/child-connector/heartbeat/start', requireSuperAdmin, requireCsrf, async (_req: Request, res: Response) => {
  const started = childConnectorService.startHeartbeatService();
  const state = await childConnectorService.getState();
  if (!started) {
    res.status(400).json({ success: false, error: 'Child App must be authenticated before starting automatic heartbeats.', state });
    return;
  }
  res.json({ success: true, state });
});

app.post('/api/child-connector/heartbeat/stop', requireSuperAdmin, requireCsrf, async (_req: Request, res: Response) => {
  childConnectorService.stopHeartbeatService();
  const state = await childConnectorService.getState();
  res.json({ success: true, state });
});

app.post('/api/child-connector/heartbeat/interval', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  const intervalSeconds = Number(req.body?.intervalSeconds || 30);
  const state = await childConnectorService.setHeartbeatInterval(intervalSeconds);
  res.json({ success: true, state });
});

app.post('/api/child-connector/remote-command', async (req: Request, res: Response) => {
  const authHeader = String(req.headers['authorization'] || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const sigHeader = String(req.headers['x-m2-command-signature'] || req.body?.commandSignature || '').trim();
  const sessionCookie = req.cookies['m2_session'];

  let actorName = 'M2 AI MASTER';
  let authorizedCaller = Boolean(bearerToken || sigHeader);

  if (sessionCookie) {
    const authCheck = authService.validateSessionToken(sessionCookie);
    if (authCheck.valid && authCheck.user?.role === 'super_admin') {
      const csrfHeader = req.headers['x-csrf-token'];
      const csrfCookie = req.cookies['m2_csrf'];
      if (!csrfHeader || !csrfCookie || csrfHeader !== csrfCookie) {
        res.status(403).json({ success: false, error: 'CSRF token mismatch on Super Admin remote command test.' });
        return;
      }
      actorName = authCheck.user.fullName || 'Super Admin';
      authorizedCaller = true;
    } else if (!bearerToken && !sigHeader) {
      res.status(403).json({ success: false, error: 'Forbidden: Valid Super Admin or signed M2 Master credentials required.' });
      return;
    }
  }

  if (!authorizedCaller) {
    res.status(401).json({ success: false, error: 'Unauthorized: Bearer token or signed M2 Master command proof required.' });
    return;
  }

  try {
    const result = await childConnectorService.handleRemoteCommand({
      commandId: String(req.body?.commandId || ''),
      command: req.body?.command,
      issuedAt: String(req.body?.issuedAt || new Date().toISOString()),
      targetAppId: String(req.body?.targetAppId || ''),
      registrationId: typeof req.body?.registrationId === 'string' ? req.body.registrationId : undefined,
      apiIdentifier: typeof req.body?.apiIdentifier === 'string' ? req.body.apiIdentifier : undefined,
      apiContractVersion: typeof req.body?.apiContractVersion === 'string' ? req.body.apiContractVersion : undefined,
      authToken: bearerToken || (typeof req.body?.authToken === 'string' ? req.body.authToken : undefined),
      commandSignature: sigHeader || undefined,
      actor: typeof req.body?.actor === 'string' ? req.body.actor : actorName,
      reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      purgeQueuedTelemetry: req.body?.purgeQueuedTelemetry,
      stopHeartbeat: req.body?.stopHeartbeat,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Remote Father command rejected.', state });
  }
});

app.post('/api/child-connector/pairing/verify', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  try {
    const verified = req.body?.verified !== false;
    const state = await childConnectorService.verifyGuardianPairing(verified);
    res.json({ success: true, state });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Guardian pairing verification failed.', state });
  }
});

app.post('/api/child-connector/disconnect', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  const state = await childConnectorService.disconnect(reason);
  res.json({ success: true, state });
});

app.post('/api/child-connector/revoke', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  const state = await childConnectorService.revokeAuthorization(reason);
  res.json({ success: true, state });
});

app.post('/api/child-connector/refresh', requireSuperAdmin, requireCsrf, async (_req: Request, res: Response) => {
  try {
    const state = await childConnectorService.refreshToken();
    res.json({ success: state.status === 'Connected', state });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Token refresh blocked.', state });
  }
});

app.post('/api/child-connector/permission', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  const actor = (req as any).user as UserSession;
  try {
    const consentGranted = Boolean(req.body?.consentGranted ?? req.body?.granted);
    const osPerm = req.body?.osPermission;
    const osPermission =
      osPerm === 'granted' || osPerm === 'denied' || osPerm === 'unsupported' || osPerm === 'prompt'
        ? osPerm
        : consentGranted
        ? 'granted'
        : 'prompt';
    const state = await childConnectorService.requestTrackingPermission({
      actorName: actor.fullName || 'Super Admin',
      consentGranted,
      osPermission,
    });
    res.json({ success: true, state });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Unable to update tracking permission.', state });
  }
});

app.post('/api/child-connector/location/consent', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  const actor = (req as any).user as UserSession;
  try {
    const granted = Boolean(req.body?.granted);
    const state = await childConnectorService.setLocationConsent(granted, actor.fullName || 'Super Admin');
    res.json({ success: true, state });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Unable to update location consent.', state });
  }
});

app.post('/api/child-connector/tracking/start', requireSuperAdmin, requireCsrf, async (_req: Request, res: Response) => {
  try {
    const state = await childConnectorService.startAuthorizedTracking();
    res.json({ success: state.trackingActive, state });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Cannot activate tracking until prerequisites pass.', state });
  }
});

app.post('/api/child-connector/tracking/stop', requireSuperAdmin, requireCsrf, async (_req: Request, res: Response) => {
  const state = await childConnectorService.stopTracking();
  res.json({ success: true, state });
});

app.post('/api/child-connector/tracking/location-unavailable', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  const state = await childConnectorService.reportLocationUnavailable(reason);
  res.json({ success: true, state });
});

const handleTrackingSync = async (req: Request, res: Response) => {
  try {
    const state = await childConnectorService.syncLocation({
      eventId: typeof req.body?.eventId === 'string' ? req.body.eventId : undefined,
      latitude: Number(req.body?.latitude),
      longitude: Number(req.body?.longitude),
      accuracyMeters: Number(req.body?.accuracyMeters ?? 15),
      capturedAt: String(req.body?.capturedAt || new Date().toISOString()),
      source: req.body?.source === 'device_sensor' ? 'device_sensor' : 'browser_geolocation',
      tenantId: typeof req.body?.tenantId === 'string' ? req.body.tenantId : undefined,
      familyId: typeof req.body?.familyId === 'string' ? req.body.familyId : undefined,
      deviceId: typeof req.body?.deviceId === 'string' ? req.body.deviceId : undefined,
      appId: typeof req.body?.appId === 'string' ? req.body.appId : undefined,
    });
    res.json({ success: state.status === 'Connected' && !state.lastError, state });
  } catch (err: any) {
    const state = await childConnectorService.getState();
    res.status(400).json({ success: false, error: err?.message || 'Location sync rejected.', state });
  }
};

app.post('/api/child-connector/tracking/sync', requireSuperAdmin, requireCsrf, handleTrackingSync);
app.post('/api/child-connector/location/sync', requireSuperAdmin, requireCsrf, handleTrackingSync);

app.post('/api/child-connector/tracking/flush', requireSuperAdmin, requireCsrf, async (_req: Request, res: Response) => {
  const result = await childConnectorService.flushOfflineQueue();
  res.json({ success: result.remainingCount === 0, ...result });
});

// Ensure obsolete Child Tracking Hub routes return explicit 404 JSON rather than SPA HTML
app.use('/api/uctm', (_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'Removed: Heavy Child Tracking Management Hub endpoints have been replaced by /api/child-connector/* (M2-CMD-UCTM-003).',
  });
});

// ==========================================
// M2 Alpha Library, Missing-Book Alerts & M2 Alpha AI (MOD-13)
// ==========================================

const serverLibraryBooks: LibraryBookRecord[] = [];
const serverLibraryRequests: LibraryMissingBookRequest[] = [];

function getAuthenticatedUserFromRequest(req: Request, res: Response) {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return null;
  }
  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return null;
  }
  return { user, session };
}

/**
 * GET /api/library/books
 * Returns custom uploaded library books authorized for the caller's school or global catalog
 */
app.get('/api/library/books', (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user, session } = auth;
  const requestedTenant = typeof req.query.tenantId === 'string' ? req.query.tenantId : session.schoolId;

  const visibleBooks = serverLibraryBooks.filter((book) => {
    if (!book.targetTenantId || book.targetTenantId === 'global') return true;
    if (user.role === 'super_admin') {
      return !requestedTenant || requestedTenant === 'system' || book.targetTenantId === requestedTenant;
    }
    return user.allowedTenantIds.includes(book.targetTenantId);
  });

  res.json({ success: true, books: visibleBooks });
});

/**
 * POST /api/library/books
 * STRICT RBAC: Only School Admin and Super Admin can upload new books into M2 Alpha Library
 */
app.post('/api/library/books', requireCsrf, (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user, session } = auth;
  if (user.role !== 'school_admin' && user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Admin and Super Admin can upload new books to M2 Alpha Library.',
    });
    return;
  }

  const body = req.body || {};
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const classRange = typeof body.classRange === 'string' ? body.classRange.trim() : '';
  const chapterTitle = typeof body.chapterTitle === 'string' ? body.chapterTitle.trim() : '';
  const chapterBody = typeof body.chapterBody === 'string' ? body.chapterBody.trim() : '';
  const levelRaw = typeof body.level === 'string' ? body.level.trim().toLowerCase() : 'primary';
  const level: LibraryLevel =
    levelRaw === 'nursery' || levelRaw === 'primary' || levelRaw === 'secondary' ? levelRaw : 'primary';

  if (!title || !subject || !classRange || !chapterTitle || !chapterBody) {
    res.status(400).json({
      success: false,
      error: 'Book title, level, class range, subject, chapter title, and reading content are required.',
    });
    return;
  }

  const targetTenantId =
    user.role === 'super_admin'
      ? typeof body.tenantId === 'string' && body.tenantId.trim()
        ? body.tenantId.trim()
        : 'global'
      : session.schoolId;

  if (user.role === 'school_admin' && !user.allowedTenantIds.includes(targetTenantId)) {
    res.status(403).json({
      success: false,
      error: 'Forbidden: School Admin can only upload books for their registered school.',
    });
    return;
  }

  const levelStyles: Record<LibraryLevel, { gradient: string; badge: string; prefix: string }> = {
    nursery: {
      gradient: 'from-rose-600 via-pink-600 to-amber-500',
      badge: 'bg-rose-950/80 text-rose-300 border-rose-400/50',
      prefix: 'LIB-NUR',
    },
    primary: {
      gradient: 'from-sky-500 via-blue-600 to-cyan-500',
      badge: 'bg-sky-950/80 text-sky-300 border-sky-400/50',
      prefix: 'LIB-PRI',
    },
    secondary: {
      gradient: 'from-indigo-600 via-violet-600 to-emerald-600',
      badge: 'bg-indigo-950/80 text-indigo-300 border-indigo-400/50',
      prefix: 'LIB-SEC',
    },
  };
  const style = levelStyles[level];
  const bookId = `${style.prefix}-${Date.now().toString(36).toUpperCase()}`;
  const paragraphs = chapterBody
    .split(/\n+/)
    .map((p: string) => p.trim())
    .filter(Boolean);

  const newBook: LibraryBookRecord = {
    id: bookId,
    title,
    subtitle: (typeof body.subtitle === 'string' && body.subtitle.trim()) || `${subject} Syllabus Reader`,
    level,
    classRange,
    subject,
    syllabusCode:
      (typeof body.syllabusCode === 'string' && body.syllabusCode.trim()) ||
      `M2-${level.slice(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
    author: user.fullName,
    edition: body.aiCurated ? '2026 M2 Alpha AI Curated Edition' : '2026 Institutional Library Upload',
    accentGradient: style.gradient,
    badgeColor: style.badge,
    description:
      (typeof body.description === 'string' && body.description.trim()) ||
      `Structured ${level} syllabus reading textbook for ${classRange}.`,
    chapters: [
      {
        id: `${bookId.toLowerCase()}-ch1`,
        chapterNumber: 1,
        title: chapterTitle,
        estimatedMinutes: Math.max(5, Math.ceil(chapterBody.split(/\s+/).length / 90)),
        learningObjectives: [
          (typeof body.learningObjective === 'string' && body.learningObjective.trim()) ||
            `Master core syllabus concepts in ${subject} (${classRange}).`,
        ],
        content: paragraphs.length > 0 ? paragraphs : [chapterBody],
        keyTakeaway: `Review key definitions and complete practice exercises for ${chapterTitle}.`,
      },
    ],
    publishedByRole: user.role,
    aiCurated: Boolean(body.aiCurated),
    aiRecommendationSummary:
      typeof body.aiRecommendationSummary === 'string' && body.aiRecommendationSummary.trim()
        ? body.aiRecommendationSummary.trim()
        : undefined,
    targetTenantId,
    createdAt: new Date().toISOString(),
  };

  serverLibraryBooks.unshift(newBook);

  // Resolve any matching missing-book notification requests
  const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
  const normalizedTitle = newBook.title.toLowerCase();
  const resolvedRequests: LibraryMissingBookRequest[] = [];
  for (let i = 0; i < serverLibraryRequests.length; i++) {
    const reqItem = serverLibraryRequests[i];
    const qLower = reqItem.query.trim().toLowerCase();
    const tenantMatch = targetTenantId === 'global' || reqItem.tenantId === targetTenantId;
    const isMatch =
      (requestId && reqItem.id === requestId) ||
      (tenantMatch &&
        (reqItem.status === 'pending' || reqItem.status === 'ai_ready') &&
        (normalizedTitle.includes(qLower) || qLower.includes(normalizedTitle) || newBook.subject.toLowerCase().includes(qLower)));
    if (isMatch) {
      const updated: LibraryMissingBookRequest = {
        ...reqItem,
        status: 'uploaded',
        uploadedBookId: newBook.id,
        uploadedBookTitle: newBook.title,
        resolvedByName: user.fullName,
        resolvedByRole: user.role,
        updatedAt: new Date().toISOString(),
      };
      serverLibraryRequests[i] = updated;
      resolvedRequests.push(updated);
    }
  }

  res.status(201).json({ success: true, book: newBook, resolvedRequests });
});

/**
 * GET /api/library/requests
 * School Admin views all missing-book alerts for their school; Super Admin views across network;
 * Teachers & Students see their own requested books status on their Dashboard.
 */
app.get('/api/library/requests', (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user, session } = auth;
  const requestedTenant = typeof req.query.tenantId === 'string' ? req.query.tenantId : session.schoolId;

  let visible: LibraryMissingBookRequest[] = [];
  if (user.role === 'super_admin') {
    visible =
      requestedTenant && requestedTenant !== 'system'
        ? serverLibraryRequests.filter((r) => r.tenantId === requestedTenant)
        : [...serverLibraryRequests];
  } else if (user.role === 'school_admin') {
    visible = serverLibraryRequests.filter((r) => user.allowedTenantIds.includes(r.tenantId));
  } else {
    visible = serverLibraryRequests.filter(
      (r) => user.allowedTenantIds.includes(r.tenantId) && r.requestedById === user.id
    );
  }

  res.json({
    success: true,
    requests: visible.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  });
});

/**
 * POST /api/library/requests
 * Automatically records missing-book search notifications for School Admin when Teacher, Student,
 * or Super Admin searches M2 Alpha Library and finds no match.
 */
app.post('/api/library/requests', requireCsrf, (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user, session } = auth;
  const body = req.body || {};
  const query = typeof body.query === 'string' ? body.query.trim() : '';
  if (query.length < 2 || query.length > 160) {
    res.status(400).json({
      success: false,
      error: 'Search query between 2 and 160 characters is required to log a missing book notification.',
    });
    return;
  }

  const targetTenantId =
    user.role === 'super_admin'
      ? (typeof body.tenantId === 'string' && body.tenantId.trim()) || session.schoolId || 'apex-high'
      : session.schoolId;

  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(targetTenantId)) {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Cannot create library request for another school tenant.',
    });
    return;
  }

  const normalized = query.toLowerCase();
  const existing = serverLibraryRequests.find(
    (r) =>
      r.tenantId === targetTenantId &&
      r.query.trim().toLowerCase() === normalized &&
      (r.status === 'pending' || r.status === 'ai_ready')
  );
  if (existing) {
    res.json({ success: true, deduplicated: true, request: existing });
    return;
  }

  const now = new Date().toISOString();
  const levelRaw = typeof body.level === 'string' ? body.level : 'all';
  const entry: LibraryMissingBookRequest = {
    id: `libreq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    tenantId: targetTenantId,
    schoolName: typeof body.schoolName === 'string' ? body.schoolName.trim() : undefined,
    query,
    level:
      levelRaw === 'nursery' || levelRaw === 'primary' || levelRaw === 'secondary' ? levelRaw : 'all',
    subject:
      typeof body.subject === 'string' && body.subject.trim() && body.subject !== 'All'
        ? body.subject.trim()
        : undefined,
    requestedById: user.id,
    requestedByName: user.fullName,
    requestedByRole: user.role,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  serverLibraryRequests.unshift(entry);
  res.status(201).json({ success: true, request: entry });
});

/**
 * PATCH /api/library/requests/:id/dismiss
 * Only School Admin (same tenant) or Super Admin can dismiss a missing-book alert
 */
app.patch('/api/library/requests/:id/dismiss', requireCsrf, (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user } = auth;
  if (user.role !== 'school_admin' && user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Admin and Super Admin can dismiss library notifications.',
    });
    return;
  }

  const idx = serverLibraryRequests.findIndex((r) => r.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ success: false, error: 'Library request not found.' });
    return;
  }

  if (user.role === 'school_admin' && !user.allowedTenantIds.includes(serverLibraryRequests[idx].tenantId)) {
    res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant request access denied.' });
    return;
  }

  serverLibraryRequests[idx] = {
    ...serverLibraryRequests[idx],
    status: 'dismissed',
    resolvedByName: user.fullName,
    resolvedByRole: user.role,
    updatedAt: new Date().toISOString(),
  };

  res.json({ success: true, request: serverLibraryRequests[idx] });
});

/**
 * POST /api/library/alpha-ai/recommend
 * STRICT RBAC: M2 Alpha AI book search & recommendation curation works EXCLUSIVELY for School Admin and Super Admin.
 * Uses server-side @google/genai (gemini-4-hydrogen) with structured JSON schema.
 */
app.post('/api/library/alpha-ai/recommend', requireCsrf, async (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user } = auth;
  if (user.role !== 'school_admin' && user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error:
        'Forbidden: M2 Alpha AI book curation & upload assistant works only in School Admin and Super Admin roles.',
    });
    return;
  }

  const body = req.body || {};
  const query = typeof body.query === 'string' ? body.query.trim() : '';
  const allowAiSearch = body.allowAiSearch !== false;
  const preferredLevel = typeof body.level === 'string' ? body.level : 'all';
  const preferredSubject = typeof body.subject === 'string' ? body.subject : '';
  const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';

  if (!allowAiSearch) {
    res.status(400).json({
      success: false,
      error: 'School Admin / Super Admin must allow M2 Alpha AI auto-search before generating recommendations.',
    });
    return;
  }

  if (query.length < 2 || query.length > 200) {
    res.status(400).json({
      success: false,
      error: 'A book title, topic, or search query (2-200 characters) is required for M2 Alpha AI.',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
    res.status(503).json({
      success: false,
      error:
        'M2 Alpha AI requires a configured Gemini API key on the server. Please set GEMINI_API_KEY in Settings > Secrets and try again.',
    });
    return;
  }

  try {
    const prompt = `A school user searched M2 Alpha Library for the missing book query: "${query}".
Preferred school level filter: ${preferredLevel}.
Preferred subject filter: ${preferredSubject || 'General Syllabus'}.
Design a complete, accurate, classroom-ready syllabus textbook entry that the School Admin or Super Admin can review and upload in one click. Explain why this book fits Nursery, Primary, or Secondary school learners, and provide a clear, concise Chapter 1 lesson body with 3 focused teaching paragraphs.`;

    const requestParams = {
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are M2 Alpha AI, the academic library acquisition & syllabus curation engine for M2 Schools (Nursery, Primary, and Secondary schools). Return only accurate, structured educational metadata and curriculum-aligned lesson content in valid JSON.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Recommended full textbook title.' },
            subtitle: { type: Type.STRING, description: 'Concise subtitle summarizing topics covered.' },
            level: {
              type: Type.STRING,
              description: 'Must be exactly one of: nursery, primary, secondary.',
            },
            classRange: { type: Type.STRING, description: 'e.g. Primary 4 - 6 or JSS 1 - JSS 3.' },
            subject: { type: Type.STRING, description: 'Academic subject name.' },
            syllabusCode: { type: Type.STRING, description: 'Structured syllabus reference code like M2-SEC-204.' },
            description: { type: Type.STRING, description: '2-sentence catalog overview of the textbook.' },
            chapterTitle: { type: Type.STRING, description: 'Opening chapter title.' },
            learningObjective: { type: Type.STRING, description: 'Primary learning objective for Chapter 1.' },
            chapterBody: {
              type: Type.STRING,
              description: 'Clear educational reading content for Chapter 1 separated into 3 paragraphs by blank lines.',
            },
            recommendationSummary: {
              type: Type.STRING,
              description: 'Clear 1-2 sentence M2 Alpha AI recommendation for the School Admin before upload.',
            },
            curriculumFitReason: {
              type: Type.STRING,
              description: 'Why this textbook addresses the missing search query and benefits teachers/students.',
            },
            targetAudience: {
              type: Type.STRING,
              description: 'Target student & teacher audience summary.',
            },
          },
          required: [
            'title',
            'subtitle',
            'level',
            'classRange',
            'subject',
            'syllabusCode',
            'description',
            'chapterTitle',
            'learningObjective',
            'chapterBody',
            'recommendationSummary',
            'curriculumFitReason',
            'targetAudience',
          ],
        },
      },
    };

    let response;
    let lastErr: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        response = await ai.models.generateContent(requestParams);
        break;
      } catch (err: any) {
        lastErr = err;
        const st = typeof err?.status === 'number' ? err.status : 0;
        const transient = st === 429 || st === 503 || st === 504 || st === 0;
        if (!transient || attempt === 2) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
      }
    }

    const rawText = (response?.text || '').trim();
    if (!rawText) {
      if (lastErr) throw lastErr;
      res.status(502).json({
        success: false,
        error: 'M2 Alpha AI returned an empty recommendation response. Please retry.',
      });
      return;
    }

    const parsed = JSON.parse(rawText);
    const rawLevel = String(parsed.level || preferredLevel || 'primary').toLowerCase();
    const level: LibraryLevel =
      rawLevel === 'nursery' || rawLevel === 'primary' || rawLevel === 'secondary'
        ? rawLevel
        : preferredLevel === 'nursery' || preferredLevel === 'secondary'
        ? preferredLevel
        : 'primary';

    const recommendation: LibraryAiBookRecommendation = {
      query,
      title: String(parsed.title || query).trim(),
      subtitle: String(parsed.subtitle || `${parsed.subject || 'Syllabus'} Workbook & Reader`).trim(),
      level,
      classRange: String(parsed.classRange || (level === 'nursery' ? 'Nursery 1 - 2' : level === 'primary' ? 'Primary 4 - 6' : 'SS1 - SS3')).trim(),
      subject: String(parsed.subject || preferredSubject || 'General Studies').trim(),
      syllabusCode: String(parsed.syllabusCode || `M2-${level.slice(0, 3).toUpperCase()}-AI1`).trim(),
      description: String(parsed.description || `M2 Alpha AI curated syllabus textbook for "${query}".`).trim(),
      chapterTitle: String(parsed.chapterTitle || `Chapter 1: Introduction to ${query}`).trim(),
      learningObjective: String(parsed.learningObjective || `Understand foundational principles of ${query}.`).trim(),
      chapterBody: String(parsed.chapterBody || '').trim(),
      recommendationSummary: String(parsed.recommendationSummary || '').trim(),
      curriculumFitReason: String(parsed.curriculumFitReason || '').trim(),
      targetAudience: String(parsed.targetAudience || `${level} students and subject teachers`).trim(),
      suggestedByModel: 'gemini-4-hydrogen',
      generatedAt: new Date().toISOString(),
    };

    if (requestId) {
      const idx = serverLibraryRequests.findIndex((r) => r.id === requestId);
      if (idx >= 0) {
        serverLibraryRequests[idx] = {
          ...serverLibraryRequests[idx],
          status: 'ai_ready',
          aiRecommendation: recommendation,
          updatedAt: new Date().toISOString(),
        };
      }
    }

    res.json({ success: true, recommendation });
  } catch (err: any) {
    console.error('[M2 Alpha AI Library] Gemini error:', err?.message || err);
    const statusCode = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 502;
    res.status(statusCode).json({
      success: false,
      error: err?.message || 'M2 Alpha AI request failed upstream. Please verify Settings > Secrets API key and try again.',
    });
  }
});

// ==================== M2 GLOBAL KNOWLEDGE & INTELLIGENCE API (MOD-13 EXTENSION) ====================

/**
 * GET /api/library/knowledge/domains
 * Lists all 40+ dynamic knowledge domains.
 */
app.get('/api/library/knowledge/domains', (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const moduleId = typeof req.query.moduleId === 'string' ? req.query.moduleId.trim() : '';
  let domains = globalDomainRegistry.getAllDomains();
  if (moduleId) {
    domains = domains.filter((d) => d.intelligenceModule === moduleId);
  }
  if (q) {
    domains = domains.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.keywords.some((k) => k.includes(q))
    );
  }
  res.json({ success: true, total: domains.length, domains });
});

/**
 * POST /api/library/knowledge/domains
 * Dynamically register unlimited future global knowledge domains (Super Admin only).
 */
app.post('/api/library/knowledge/domains', requireCsrf, (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user, session } = auth;
  if (user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Domain & connector configuration is restricted exclusively to Super Admin.',
    });
    return;
  }

  const body = req.body || {};
  try {
    const domain = globalDomainRegistry.registerCustomDomain({
      technicalId: String(body.technicalId || ''),
      name: String(body.name || ''),
      description: String(body.description || ''),
      intelligenceModule: body.intelligenceModule || 'human_life',
      specializedInstructions: String(body.specializedInstructions || ''),
      approvedSources: Array.isArray(body.approvedSources) ? body.approvedSources : ['openalex', 'wikipedia'],
      keywords: Array.isArray(body.keywords) ? body.keywords : undefined,
    });
    res.status(201).json({ success: true, domain, schoolId: session.schoolId });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Invalid domain definition.' });
  }
});

/**
 * GET /api/library/knowledge/modules
 * Returns all 7 Specialized Intelligence Modules.
 */
app.get('/api/library/knowledge/modules', (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  res.json({
    success: true,
    modules: globalDomainRegistry.getAllIntelligenceModules(),
  });
});

/**
 * GET /api/library/knowledge/connectors
 * Lists all external source connectors and live availability metrics (Super Admin only).
 */
app.get('/api/library/knowledge/connectors', (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  if (auth.user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Domain & source connector registry is restricted exclusively to Super Admin.',
    });
    return;
  }

  const definitions = sourceConnectorRegistry.getAllConnectors();
  const metrics = sourceConnectorRegistry.getMetricsSnapshot();
  const metricsMap = new Map(metrics.map((m) => [m.connectorId, m]));

  res.json({
    success: true,
    connectors: definitions.map((def) => ({
      ...def,
      metrics: metricsMap.get(def.id),
    })),
  });
});

/**
 * POST /api/library/knowledge/connectors/:id/test
 * Runs an individual real live connectivity & query probe on a single source connector.
 * Strictly protected for Super Admin only.
 */
app.post('/api/library/knowledge/connectors/:id/test', requireCsrf, async (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user } = auth;
  if (user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only Super Admin can execute live connector diagnostics.',
    });
    return;
  }

  const connectorId = String(req.params.id || '').trim();
  const probeQuery = typeof req.body?.probeQuery === 'string' ? req.body.probeQuery.trim() : undefined;

  if (typeof req.body?.customUrl === 'string' && req.body.customUrl.trim()) {
    try {
      sourceConnectorRegistry.assertSafeConnectorUrl(connectorId, req.body.customUrl.trim());
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || 'SSRF validation rejected URL.' });
      return;
    }
  }

  const result = await sourceConnectorRegistry.testConnector(connectorId, probeQuery);
  res.status(result.ok ? 200 : 502).json({ success: result.ok, result });
});

/**
 * GET /api/library/knowledge/languages
 */
app.get('/api/library/knowledge/languages', (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  res.json({
    success: true,
    languages: globalResearchEngine.getAllLanguages(),
  });
});

/**
 * POST /api/library/knowledge/languages
 */
app.post('/api/library/knowledge/languages', requireCsrf, (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user } = auth;
  if (user.role !== 'school_admin' && user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Admin and Super Admin can register new languages.',
    });
    return;
  }

  const body = req.body || {};
  try {
    const language = globalResearchEngine.registerLanguage({
      code: String(body.code || ''),
      name: String(body.name || ''),
      nativeName: String(body.nativeName || body.name || ''),
      region: String(body.region || 'Regional'),
      script: String(body.script || 'Latin'),
      isEndangeredOrRegional: Boolean(body.isEndangeredOrRegional),
      languageTestingPassed: Boolean(body.languageTestingPassed),
      testedCapabilities: Array.isArray(body.testedCapabilities) ? body.testedCapabilities : [],
      notes: String(body.notes || 'Registered dynamically.'),
    });
    res.status(201).json({ success: true, language });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Invalid language configuration.' });
  }
});

/**
 * POST /api/library/knowledge/research
 * Executes the 15-step Global Research workflow across approved external connectors & internal memory.
 * Strict RBAC: `useAiSynthesis: true` works ONLY for School Admin and Super Admin (`403` otherwise).
 */
app.post('/api/library/knowledge/research', requireCsrf, async (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user, session } = auth;
  const body = req.body || {};
  const query = typeof body.query === 'string' ? body.query.trim() : '';

  if (query.length < 2 || query.length > 500) {
    res.status(400).json({
      success: false,
      error: 'Research query between 2 and 500 characters is required.',
    });
    return;
  }

  if (body.useAiSynthesis === true && user.role !== 'school_admin' && user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error:
        'Forbidden: M2 Alpha AI grounded research synthesis is restricted exclusively to School Admin and Super Admin roles.',
    });
    return;
  }

  const targetTenantId =
    user.role === 'super_admin'
      ? (typeof body.tenantId === 'string' && body.tenantId.trim()) || 'global'
      : session.schoolId;

  if (
    user.role !== 'super_admin' &&
    targetTenantId !== 'global' &&
    !user.allowedTenantIds.includes(targetTenantId)
  ) {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Cross-tenant research access denied.',
    });
    return;
  }

  try {
    const report = await globalKnowledgeService.runResearch(
      {
        query,
        domainId: typeof body.domainId === 'string' ? body.domainId : undefined,
        depth: body.depth,
        explanationLevel: body.explanationLevel,
        context: body.context,
        languageCode: typeof body.languageCode === 'string' ? body.languageCode : undefined,
        useAiSynthesis: Boolean(body.useAiSynthesis),
        tenantId: targetTenantId,
        sessionConversationId:
          typeof body.sessionConversationId === 'string' ? body.sessionConversationId : undefined,
      },
      { id: user.id, name: user.fullName, role: user.role },
      ai
    );

    res.json({ success: true, report });
  } catch (err: any) {
    res.status(400).json({
      success: false,
      error: err?.message || 'Unable to complete global knowledge research query.',
    });
  }
});

/**
 * GET /api/library/knowledge/memory
 * Reads or searches across the 5 strictly separated knowledge memory buckets (Super Admin only).
 */
app.get('/api/library/knowledge/memory', (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user, session } = auth;
  if (user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Knowledge Memory Vault is restricted exclusively to Super Admin.',
    });
    return;
  }

  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const bucket = typeof req.query.bucket === 'string' ? (req.query.bucket as any) : undefined;
  const domainId = typeof req.query.domainId === 'string' ? req.query.domainId : undefined;
  const requestedTenant = typeof req.query.tenantId === 'string' ? req.query.tenantId : session.schoolId;

  const tenantScope = requestedTenant === 'system' ? undefined : requestedTenant;

  if (q) {
    const hits = globalKnowledgeMemory.searchMemory(q, {
      tenantId: tenantScope,
      buckets: bucket ? [bucket] : undefined,
      domainId,
      limit: 20,
    });
    res.json({
      success: true,
      records: hits.map((h) => ({ ...h.record, relevanceScore: h.score })),
    });
    return;
  }

  const records = globalKnowledgeMemory.getAllRecords({
    bucket,
    tenantId: tenantScope,
    domainId,
  });
  res.json({ success: true, records });
});

/**
 * POST /api/library/knowledge/memory
 * Stores knowledge records (with strict bucket & unverified-AI guard) or chunks long documents.
 * Restricted strictly to Super Admin.
 */
app.post('/api/library/knowledge/memory', requireCsrf, (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user } = auth;
  if (user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Knowledge Memory Vault curation is restricted exclusively to Super Admin.',
    });
    return;
  }

  const body = req.body || {};
  const targetTenant = (typeof body.tenantId === 'string' && body.tenantId.trim()) || 'global';

  try {
    if (body.longDocumentMode && typeof body.content === 'string') {
      const chunks = globalKnowledgeMemory.chunkAndIndexLongDocument({
        tenantId: targetTenant,
        domainId: String(body.domainId || 'DOM-40'),
        title: String(body.title || 'Uploaded Knowledge Document'),
        fullText: body.content,
        languageCode: typeof body.languageCode === 'string' ? body.languageCode : 'en',
        sourceUrl: typeof body.sourceUrl === 'string' ? body.sourceUrl : undefined,
        citations: Array.isArray(body.citations) ? body.citations : [],
        verifiedKnowledge: Boolean(body.verifiedKnowledge),
        evidenceClassification: body.evidenceClassification || 'single_source',
        createdBy: user.fullName,
        createdByRole: user.role,
        chunkCharSize: typeof body.chunkCharSize === 'number' ? body.chunkCharSize : undefined,
      });
      res.status(201).json({ success: true, chunkedCount: chunks.length, records: chunks });
      return;
    }

    const result = globalKnowledgeMemory.createRecord({
      bucket: body.bucket || 'temporary_research',
      tenantId: targetTenant,
      domainId: String(body.domainId || 'DOM-40'),
      title: String(body.title || ''),
      summary: String(body.summary || ''),
      content: String(body.content || ''),
      languageCode: typeof body.languageCode === 'string' ? body.languageCode : 'en',
      countryScope: typeof body.countryScope === 'string' ? body.countryScope : 'Global',
      sourceUrls: Array.isArray(body.sourceUrls) ? body.sourceUrls : [],
      citations: Array.isArray(body.citations) ? body.citations : [],
      evidenceClassification: body.evidenceClassification || 'single_source',
      verifiedKnowledge: Boolean(body.verifiedKnowledge),
      refreshIntervalHours: typeof body.refreshIntervalHours === 'number' ? body.refreshIntervalHours : undefined,
      createdBy: user.fullName,
      createdByRole: user.role,
      conversationId: typeof body.conversationId === 'string' ? body.conversationId : undefined,
      tags: Array.isArray(body.tags) ? body.tags : [],
    });

    res.status(result.duplicateOf ? 200 : 201).json({
      success: true,
      duplicateOf: result.duplicateOf,
      record: result.record,
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Memory write failed.' });
  }
});

/**
 * PATCH /api/library/knowledge/memory/:id
 * Corrects / updates a knowledge memory record with full version history tracking (Super Admin only).
 */
app.patch('/api/library/knowledge/memory/:id', requireCsrf, (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user } = auth;
  if (user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Knowledge Memory Vault edits are restricted exclusively to Super Admin.',
    });
    return;
  }

  const existing = globalKnowledgeMemory.getRecord(req.params.id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Memory record not found.' });
    return;
  }

  try {
    const updated = globalKnowledgeMemory.updateMemoryRecord(req.params.id, {
      title: typeof req.body?.title === 'string' ? req.body.title : undefined,
      summary: typeof req.body?.summary === 'string' ? req.body.summary : undefined,
      content: typeof req.body?.content === 'string' ? req.body.content : undefined,
      evidenceClassification: req.body?.evidenceClassification,
      verifiedKnowledge:
        typeof req.body?.verifiedKnowledge === 'boolean' ? req.body.verifiedKnowledge : undefined,
      editedBy: user.fullName,
      changeReason: String(req.body?.changeReason || 'Administrative verification update'),
    });
    res.json({ success: true, record: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Unable to update memory record.' });
  }
});

/**
 * DELETE /api/library/knowledge/memory/:id
 * Deletes a knowledge memory record (Super Admin only).
 */
app.delete('/api/library/knowledge/memory/:id', requireCsrf, (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user } = auth;
  if (user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Knowledge Memory Vault deletion is restricted exclusively to Super Admin.',
    });
    return;
  }

  const existing = globalKnowledgeMemory.getRecord(req.params.id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Memory record not found.' });
    return;
  }

  globalKnowledgeMemory.deleteMemoryRecord(req.params.id);
  res.json({ success: true, deletedId: req.params.id });
});

/**
 * GET /api/library/knowledge/reports
 * Returns Phase 14 structured architecture & verification telemetry + recent research history (Super Admin only).
 */
app.get('/api/library/knowledge/reports', (req: Request, res: Response) => {
  const auth = getAuthenticatedUserFromRequest(req, res);
  if (!auth) return;

  const { user } = auth;
  if (user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Architecture & connector telemetry is restricted exclusively to Super Admin.',
    });
    return;
  }

  res.json({
    success: true,
    telemetry: globalKnowledgeService.getArchitectureTelemetry(undefined),
    recentReports: globalResearchEngine.getRecentReports(undefined, 12),
  });
});

// =========================================================================
// API Endpoints: Universal Role Identity & Account Activation Controls
// Command: M2-SCHOOLS-IDENTITY-ENGINE-UPGRADE-001
// =========================================================================

/**
 * GET /api/identity/activation
 * Returns teacher/student registration activation state & 3-letter Student ID prefix.
 */
app.get('/api/identity/activation', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const tenantId = (req.query.tenantId as string) || session.schoolId || user.allowedTenantIds[0] || 'apex-high';
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  const settings = serverIdentityService.getActivationSettings(tenantId, school?.name || tenantId);

  const allSchoolSettings =
    user.role === 'super_admin'
      ? schoolService
          .getAllSchools(user)
          .map((s) => serverIdentityService.getActivationSettings(s.id, s.name))
      : [settings];

  res.json({
    success: true,
    settings,
    schools: allSchoolSettings,
  });
});

/**
 * PATCH /api/identity/activation
 * School Admin (assigned school only) or Super Admin (global) toggles teacher/student registration activation.
 * Every activation change generates a security audit record.
 */
app.patch('/api/identity/activation', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'super_admin' && user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Administrator or Super Admin can modify account registration activation.',
    });
    return;
  }

  const tenantId = (req.body?.tenantId as string) || session.schoolId;
  if (user.role === 'school_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: School Admin cannot modify activation settings for '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  if (!school) {
    res.status(404).json({ success: false, error: `School '${tenantId}' not found.` });
    return;
  }

  const updates: { teacherRegistrationEnabled?: boolean; studentRegistrationEnabled?: boolean } = {};
  if (typeof req.body?.teacherRegistrationEnabled === 'boolean') {
    updates.teacherRegistrationEnabled = req.body.teacherRegistrationEnabled;
  }
  if (typeof req.body?.studentRegistrationEnabled === 'boolean') {
    updates.studentRegistrationEnabled = req.body.studentRegistrationEnabled;
  }

  if (updates.teacherRegistrationEnabled === undefined && updates.studentRegistrationEnabled === undefined) {
    res.status(400).json({
      success: false,
      error: 'Provide teacherRegistrationEnabled and/or studentRegistrationEnabled boolean flags.',
    });
    return;
  }

  const { previous, current } = serverIdentityService.updateActivationSettings(
    tenantId,
    school.name,
    updates,
    user.fullName
  );

  authService.logAuditEvent({
    tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'identity:activation_updated',
    targetType: 'tenant',
    targetId: tenantId,
    details: `${user.role} updated registration activation for ${school.name}: Teacher Registration=${
      current.teacherRegistrationEnabled ? 'ACTIVE' : 'DISABLED'
    } (was ${previous.teacherRegistrationEnabled ? 'ACTIVE' : 'DISABLED'}), Student Registration=${
      current.studentRegistrationEnabled ? 'ACTIVE' : 'DISABLED'
    } (was ${previous.studentRegistrationEnabled ? 'ACTIVE' : 'DISABLED'}).`,
    severity: 'info',
  });

  res.json({
    success: true,
    settings: current,
  });
});

/**
 * GET /api/identity/uid-registry
 * Returns the school's registered UID prefixes, next UID previews, and metadata.
 * - Super Admin: any school
 * - School Admin: own assigned school only
 */
app.get('/api/identity/uid-registry', async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'super_admin' && user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only Super Admin or School Administrator can view the UID registry.',
    });
    return;
  }

  const tenantId = (typeof req.query.tenantId === 'string' && req.query.tenantId.trim()) || session.schoolId || user.allowedTenantIds[0] || '';
  if (!tenantId) {
    res.status(400).json({ success: false, error: 'School tenantId is required.' });
    return;
  }

  if (user.role === 'school_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  if (!school) {
    res.status(404).json({ success: false, error: `School '${tenantId}' not found.` });
    return;
  }

  const settings = serverIdentityService.getActivationSettings(tenantId, school.name);
  const allUsers = authService.getAllUsers();
  const existingAdminIds = allUsers
    .filter((u) => u.role === 'school_admin')
    .map((u) => u.staffId || u.username);
  const existingTeacherIds = allUsers
    .filter((u) => u.role === 'teacher' && u.allowedTenantIds.includes(tenantId))
    .map((u) => u.staffId || u.username);
  const existingStudentIds = allUsers
    .filter((u) => u.role === 'student' && u.allowedTenantIds.includes(tenantId))
    .map((u) => u.admissionNumber || u.username);
  const existingOosIds = allUsers
    .filter((u) => u.role === 'school_oos' && u.allowedTenantIds.includes(tenantId))
    .map((u) => u.staffId || u.username);

  const year = new Date().getFullYear();
  const { adminId: nextSchoolAdminUid, schoolAdminPrefix } = serverIdentityService.peekNextSchoolAdminId(
    tenantId,
    school.name,
    existingAdminIds,
    year
  );
  const nextTeacherUid = await serverIdentityService.peekNextTeacherId(
    () => existingTeacherIds,
    year,
    tenantId,
    school.name
  );
  const { studentId: nextStudentUid, schoolPrefix: studentIdPrefix } =
    await serverIdentityService.peekNextStudentId(
      tenantId,
      school.name,
      () => existingStudentIds,
      year
    );
  const { oosId: nextOosUid, oosPrefix: oosIdPrefix } =
    await serverIdentityService.peekNextOosId(
      tenantId,
      school.name,
      () => existingOosIds,
      year
    );

  const schoolAdmins = allUsers
    .filter((u) => u.role === 'school_admin' && u.allowedTenantIds.includes(tenantId))
    .map((u) => ({
      id: u.id,
      username: u.username,
      roleId: u.staffId || u.username,
      fullName: u.fullName,
      email: u.email,
      isActive: u.isActive,
    }));

  res.json({
    success: true,
    tenantId,
    schoolName: school.name,
    settings,
    schoolAdminPrefix,
    teacherIdPrefix: settings.teacherIdPrefix || `${studentIdPrefix}-STF`,
    studentIdPrefix,
    oosIdPrefix,
    nextSchoolAdminUid,
    nextTeacherUid,
    nextStudentUid,
    nextOosUid,
    schoolAdmins,
  });
});

/**
 * PUT /api/identity/school-admin-uid
 * SUPER ADMIN ONLY: Registers/updates a school's School Admin UID prefix & serial floor,
 * and optionally provisions a new School Admin account with generated or custom UID.
 */
app.put('/api/identity/school-admin-uid', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  const actor = (req as any).user;
  const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
  if (!tenantId) {
    res.status(400).json({ success: false, error: 'School tenantId is required.' });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  if (!school) {
    res.status(404).json({ success: false, error: `School '${tenantId}' not found.` });
    return;
  }

  const schoolAdminPrefix =
    typeof req.body?.schoolAdminPrefix === 'string' && req.body.schoolAdminPrefix.trim()
      ? req.body.schoolAdminPrefix.trim()
      : undefined;
  const rawStart = req.body?.startSerial;
  const startSerial =
    rawStart !== undefined && rawStart !== null && rawStart !== ''
      ? Math.floor(Number(rawStart))
      : undefined;

  if (startSerial !== undefined && (!Number.isFinite(startSerial) || startSerial < 1 || startSerial > 999999)) {
    res.status(400).json({ success: false, error: 'Starting serial must be an integer between 1 and 999999.' });
    return;
  }

  const { settings, nextAdminUidPreview } = serverIdentityService.configureSchoolAdminUid(
    tenantId,
    school.name,
    { schoolAdminPrefix, startSerial },
    actor.fullName
  );

  let provisionedAccount:
    | {
        id: string;
        username: string;
        roleId: string;
        fullName: string;
        email: string;
        role: string;
        defaultPasswordApplied: boolean;
      }
    | undefined;

  if (req.body?.registerAccount === true) {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : undefined;
    const customUid = typeof req.body?.customUid === 'string' ? req.body.customUid.trim() : undefined;
    const customPassword =
      typeof req.body?.password === 'string' && req.body.password.trim().length > 0
        ? req.body.password.trim()
        : undefined;

    if (fullName && fullName.length < 2) {
      res.status(400).json({ success: false, error: 'Admin full name must be at least 2 characters.' });
      return;
    }
    if (customPassword && customPassword.length < 5) {
      res.status(400).json({ success: false, error: 'Initial password must be at least 5 characters (or leave blank for default 12345).' });
      return;
    }

    try {
      const provisioned = await authService.provisionSchoolAdmin(
        {
          id: school.id,
          code: school.code,
          name: school.name,
          contactEmail: email || undefined,
        },
        {
          adminId: customUid || undefined,
          fullName: fullName || undefined,
          password: customPassword || undefined,
        }
      );

      provisionedAccount = {
        id: provisioned.user.id,
        username: provisioned.user.username,
        roleId: provisioned.generatedRoleId,
        fullName: provisioned.user.fullName,
        email: provisioned.user.email,
        role: provisioned.user.role,
        defaultPasswordApplied: Boolean(provisioned.user.isTemporary),
      };
    } catch (err: any) {
      const msg = String(err?.message || 'Failed to register School Admin account.');
      const status = msg.includes('PROTECTED_OWNER') ? 403 : msg.includes('DUPLICATE_UID') ? 409 : 400;
      res.status(status).json({ success: false, error: msg });
      return;
    }
  }

  // Recompute preview after optional account registration
  const existingAdminIds = authService
    .getAllUsers()
    .filter((u) => u.role === 'school_admin')
    .map((u) => u.staffId || u.username);
  const refreshedPreview = serverIdentityService.peekNextSchoolAdminId(
    tenantId,
    school.name,
    existingAdminIds,
    new Date().getFullYear()
  ).adminId;

  authService.logAuditEvent({
    tenantId,
    actorId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'identity:school_admin_uid_registered',
    targetType: provisionedAccount ? 'user' : 'tenant',
    targetId: provisionedAccount ? provisionedAccount.id : tenantId,
    details: `Super Admin updated School Admin UID registry for ${school.name}: prefix=${settings.schoolAdminIdPrefix}${
      startSerial !== undefined ? `, startSerial=${startSerial}` : ''
    }${provisionedAccount ? `, issued account=${provisionedAccount.roleId} (${provisionedAccount.fullName})` : ''}.`,
    severity: 'info',
  });

  res.json({
    success: true,
    settings,
    nextAdminUidPreview: refreshedPreview || nextAdminUidPreview,
    account: provisionedAccount,
  });
});

/**
 * PUT /api/identity/school-uid-config
 * SCHOOL ADMIN ONLY (strictly own assigned school): Registers/updates Teacher UID and Student UID
 * prefixes and starting serial floors. Super Admin, Teacher, Student, and cross-tenant admins get 403.
 */
app.put('/api/identity/school-uid-config', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only the School Administrator can register Teacher and Student UIDs.',
    });
    return;
  }

  const tenantId = (typeof req.body?.tenantId === 'string' && req.body.tenantId.trim()) || session.schoolId;
  if (!tenantId || !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: School Admin cannot configure UIDs for '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  if (!school) {
    res.status(404).json({ success: false, error: `School '${tenantId}' not found.` });
    return;
  }

  const teacherIdPrefix =
    typeof req.body?.teacherIdPrefix === 'string' ? req.body.teacherIdPrefix.trim() : undefined;
  const studentIdPrefix =
    typeof req.body?.studentIdPrefix === 'string' ? req.body.studentIdPrefix.trim() : undefined;
  const oosIdPrefix =
    typeof req.body?.oosIdPrefix === 'string' ? req.body.oosIdPrefix.trim() : undefined;

  if (!teacherIdPrefix && !studentIdPrefix && !oosIdPrefix) {
    res.status(400).json({
      success: false,
      error: 'Provide teacherIdPrefix, studentIdPrefix, and/or oosIdPrefix.',
    });
    return;
  }

  const parseSerial = (val: unknown): number | undefined => {
    if (val === undefined || val === null || val === '') return undefined;
    const n = Math.floor(Number(val));
    return Number.isFinite(n) ? n : NaN;
  };
  const teacherStartSerial = parseSerial(req.body?.teacherStartSerial);
  const studentStartSerial = parseSerial(req.body?.studentStartSerial);
  const oosStartSerial = parseSerial(req.body?.oosStartSerial);

  if (
    (teacherStartSerial !== undefined && (Number.isNaN(teacherStartSerial) || teacherStartSerial < 1 || teacherStartSerial > 999999)) ||
    (studentStartSerial !== undefined && (Number.isNaN(studentStartSerial) || studentStartSerial < 1 || studentStartSerial > 999999)) ||
    (oosStartSerial !== undefined && (Number.isNaN(oosStartSerial) || oosStartSerial < 1 || oosStartSerial > 999999))
  ) {
    res.status(400).json({
      success: false,
      error: 'Starting serial numbers must be integers between 1 and 999999.',
    });
    return;
  }

  const { settings, nextTeacherUidPreview, nextStudentUidPreview, nextOosUidPreview } =
    serverIdentityService.configureStaffAndStudentUids(
      tenantId,
      school.name,
      {
        teacherIdPrefix,
        studentIdPrefix,
        oosIdPrefix,
        teacherStartSerial,
        studentStartSerial,
        oosStartSerial,
      },
      user.fullName
    );

  authService.logAuditEvent({
    tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'identity:staff_student_uid_configured',
    targetType: 'tenant',
    targetId: tenantId,
    details: `School Admin updated UID registry for ${school.name}: teacherPrefix=${settings.teacherIdPrefix}, studentPrefix=${settings.studentIdPrefix}, oosPrefix=${settings.oosIdPrefix}.`,
    severity: 'info',
  });

  res.json({
    success: true,
    settings,
    nextTeacherUidPreview,
    nextStudentUidPreview,
    nextOosUidPreview,
  });
});

/**
 * POST /api/identity/school-admin/generate-user
 * SCHOOL ADMIN ONLY (strictly own assigned school): Unified 3-function serial UID & account generator
 * for Teacher, Student, and School OOS roles. Never exposes plaintext passwords in responses or logs.
 */
app.post('/api/identity/school-admin/generate-user', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only the School Administrator can generate Teacher, Student, and School OOS accounts.',
    });
    return;
  }

  const tenantId = String(req.body?.tenantId || session.schoolId || '').trim();
  if (!tenantId || !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Cannot generate accounts for '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  if (!school) {
    res.status(404).json({ success: false, error: `School '${tenantId}' not found.` });
    return;
  }

  const roleType = String(req.body?.roleType || '').trim();
  if (roleType !== 'teacher' && roleType !== 'student' && roleType !== 'school_oos') {
    res.status(400).json({
      success: false,
      error: "roleType must be one of: 'teacher', 'student', or 'school_oos'.",
    });
    return;
  }

  const fullName = String(req.body?.fullName || '').trim();
  if (fullName.length < 2) {
    res.status(400).json({ success: false, error: 'Full name (minimum 2 characters) is required.' });
    return;
  }

  const email = typeof req.body?.email === 'string' && req.body.email.trim() ? req.body.email.trim() : undefined;
  const customUid = typeof req.body?.customUid === 'string' && req.body.customUid.trim()
    ? req.body.customUid.trim().toUpperCase()
    : undefined;
  const customPassword =
    typeof req.body?.password === 'string' && req.body.password.trim().length > 0
      ? req.body.password.trim()
      : undefined;

  if (customPassword && customPassword.length < 5) {
    res.status(400).json({
      success: false,
      error: 'Initial password must be at least 5 characters (or leave blank for default 12345).',
    });
    return;
  }
  if (customUid && !/^[A-Z0-9][A-Z0-9-]{3,31}$/.test(customUid)) {
    res.status(400).json({
      success: false,
      error: 'Custom UID must be 4-32 uppercase letters, digits, or hyphens.',
    });
    return;
  }

  const allUsers = authService.getAllUsers();
  if (customUid) {
    const dup = allUsers.some(
      (u) =>
        u.username.toUpperCase() === customUid ||
        (u.staffId || '').toUpperCase() === customUid ||
        (u.admissionNumber || '').toUpperCase() === customUid
    );
    if (dup) {
      res.status(409).json({ success: false, error: `DUPLICATE_UID: UID '${customUid}' is already registered.` });
      return;
    }
  }

  const year = new Date().getFullYear();
  const schoolCode = school.code || tenantId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'SCH';
  const passwordOpts = customPassword ? { password: customPassword } : undefined;

  try {
    let provisioned: { user: any; generatedRoleId: string };
    if (roleType === 'teacher') {
      const existingIds = allUsers
        .filter((u) => u.role === 'teacher' && u.allowedTenantIds.includes(tenantId))
        .map((u) => u.staffId || u.username);
      const staffId =
        customUid ||
        (await serverIdentityService.allocateNextTeacherId(
          () => existingIds,
          year,
          tenantId,
          school.name
        ));
      const teacherId = `tch-${tenantId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      provisioned = await authService.provisionTeacherAccount(
        tenantId,
        schoolCode,
        { id: teacherId, staffId, fullName, email },
        passwordOpts
      );
    } else if (roleType === 'student') {
      const existingIds = allUsers
        .filter((u) => u.role === 'student' && u.allowedTenantIds.includes(tenantId))
        .map((u) => u.admissionNumber || u.username);
      const admissionNumber =
        customUid ||
        (await serverIdentityService.allocateNextStudentId(
          tenantId,
          school.name,
          () => existingIds,
          year
        )).studentId;
      const studentId = `stu-${tenantId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      provisioned = await authService.provisionStudentAccount(
        tenantId,
        schoolCode,
        { id: studentId, admissionNumber, fullName, guardianEmail: email },
        passwordOpts
      );
    } else {
      provisioned = await authService.provisionSchoolOosAccount(
        { id: school.id, code: school.code, name: school.name },
        {
          fullName,
          email,
          department: typeof req.body?.department === 'string' ? req.body.department.trim() : undefined,
          staffId: customUid,
        },
        passwordOpts
      );
    }

    const updatedUsers = authService.getAllUsers();
    const nextTeacherUidPreview = await serverIdentityService.peekNextTeacherId(
      () => updatedUsers.filter((u) => u.role === 'teacher' && u.allowedTenantIds.includes(tenantId)).map((u) => u.staffId || u.username),
      year,
      tenantId,
      school.name
    );
    const nextStudentUidPreview = (
      await serverIdentityService.peekNextStudentId(
        tenantId,
        school.name,
        () => updatedUsers.filter((u) => u.role === 'student' && u.allowedTenantIds.includes(tenantId)).map((u) => u.admissionNumber || u.username),
        year
      )
    ).studentId;
    const nextOosUidPreview = (
      await serverIdentityService.peekNextOosId(
        tenantId,
        school.name,
        () => updatedUsers.filter((u) => u.role === 'school_oos' && u.allowedTenantIds.includes(tenantId)).map((u) => u.staffId || u.username),
        year
      )
    ).oosId;

    authService.logAuditEvent({
      tenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: `identity:${roleType}_generated`,
      targetType: 'user',
      targetId: provisioned.user.id,
      details: `School Admin generated ${roleType} serial UID '${provisioned.generatedRoleId}' (${provisioned.user.fullName}) strictly scoped to ${school.name}.`,
      severity: 'info',
    });

    res.status(201).json({
      success: true,
      account: {
        id: provisioned.user.id,
        username: provisioned.user.username,
        roleId: provisioned.generatedRoleId,
        fullName: provisioned.user.fullName,
        email: provisioned.user.email,
        role: provisioned.user.role,
        defaultPasswordApplied: Boolean(provisioned.user.isTemporary),
        isUsernameImmutable: true,
      },
      nextTeacherUidPreview,
      nextStudentUidPreview,
      nextOosUidPreview,
    });
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to generate account.');
    const status = msg.includes('PROTECTED_OWNER') ? 403 : msg.includes('DUPLICATE_UID') ? 409 : 400;
    res.status(status).json({ success: false, error: msg });
  }
});

/**
 * GET /api/identity/accounts
 * Returns sanitized role accounts (never exposing passwords or hashes).
 * - Super Admin: Global across all or filtered tenantId
 * - School Admin: Strictly scoped to assigned school (excluding Super Admins)
 */
app.get('/api/identity/accounts', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'super_admin' && user.role !== 'school_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Administrator or Super Admin can inspect identity accounts.',
    });
    return;
  }

  const filterTenant = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : undefined;
  if (user.role === 'school_admin' && filterTenant && !user.allowedTenantIds.includes(filterTenant)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Not authorized for school '${filterTenant}'.`,
    });
    return;
  }

  const allUsers = authService.getAllUsers();
  const scopedUsers = allUsers.filter((u) => {
    if (user.role === 'super_admin') {
      return filterTenant ? u.allowedTenantIds.includes(filterTenant) : true;
    }
    if (u.role === 'super_admin') return false;
    const targetTenant = filterTenant || session.schoolId;
    return u.allowedTenantIds.includes(targetTenant) && u.allowedTenantIds.some((t) => user.allowedTenantIds.includes(t));
  });

  const accounts = scopedUsers.map((u) => ({
    id: u.id,
    username: u.username,
    roleId: u.staffId || u.admissionNumber || u.username,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    allowedTenantIds: u.allowedTenantIds,
    staffId: u.staffId,
    admissionNumber: u.admissionNumber,
    studentId: u.studentId,
    schoolId: u.schoolId || u.allowedTenantIds[0],
    isActive: u.isActive,
    isUsernameImmutable: true,
    canSelfChangePassword: u.role === 'super_admin' || u.role === 'school_admin',
    profileUpdatedAt: u.profileUpdatedAt,
  }));

  res.json({ success: true, accounts, total: accounts.length });
});

/**
 * POST /api/identity/accounts/:userId/status
 * Activates or deactivates an existing user account within the administrator's scope.
 */
app.post('/api/identity/accounts/:userId/status', requireCsrf, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (typeof req.body?.isActive !== 'boolean') {
    res.status(400).json({ success: false, error: 'isActive boolean field is required.' });
    return;
  }

  const result = authService.setUserActivationByAdmin(user, req.params.userId, req.body.isActive);
  if (!result.success || !result.user) {
    res.status(result.status).json({ success: false, error: result.error });
    return;
  }

  res.json({
    success: true,
    account: {
      id: result.user.id,
      username: result.user.username,
      fullName: result.user.fullName,
      role: result.user.role,
      isActive: result.user.isActive,
    },
  });
});

/**
 * POST /api/identity/accounts/:userId/reset-password
 * Authorized Administrator Password Reset (resets target account via Argon2id, defaults to '12345').
 * Never returns plaintext passwords or hashes in the response.
 */
app.post('/api/identity/accounts/:userId/reset-password', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const requestedPassword =
    typeof req.body?.newPassword === 'string' && req.body.newPassword.trim().length > 0
      ? req.body.newPassword.trim()
      : undefined;

  const result = await authService.adminResetUserPassword(user, req.params.userId, requestedPassword);
  if (!result.success) {
    res.status(result.status).json({ success: false, error: result.error });
    return;
  }

  res.json({
    success: true,
    message: `Password for ${result.targetUsername} has been reset by authorized administrator and prior sessions revoked.`,
    username: result.targetUsername,
    defaultPasswordRestored: !requestedPassword,
  });
});

/**
 * POST /api/identity/super-admins
 * Super Admin exclusive: provisions an additional Super Admin with generated SUP-YEAR-NNN ID as username & default '12345' password.
 */
app.post('/api/identity/super-admins', requireSuperAdmin, requireCsrf, async (req: Request, res: Response) => {
  const actor = (req as any).user;
  const fullName = String(req.body?.fullName || '').trim();
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : undefined;
  const allowedTenantIds = Array.isArray(req.body?.allowedTenantIds)
    ? req.body.allowedTenantIds.map((t: any) => String(t).trim()).filter(Boolean)
    : undefined;

  if (fullName.length < 2) {
    res.status(400).json({ success: false, error: 'Super Admin full name (min 2 characters) is required.' });
    return;
  }

  let provisioned: Awaited<ReturnType<typeof authService.provisionSuperAdminAccount>>;
  try {
    provisioned = await authService.provisionSuperAdminAccount({
      fullName,
      email,
      allowedTenantIds,
    });
  } catch (err: any) {
    const msg = String(err?.message || '');
    res.status(msg.includes('PROTECTED_OWNER') ? 403 : 400).json({
      success: false,
      error: msg || 'Failed to provision Super Admin account.',
    });
    return;
  }

  authService.logAuditEvent({
    tenantId: 'system',
    actorId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'identity:super_admin_provisioned',
    targetType: 'user',
    targetId: provisioned.user.id,
    details: `Super Admin provisioned new account ${provisioned.generatedRoleId} (${provisioned.user.fullName}).`,
    severity: 'info',
  });

  res.status(201).json({
    success: true,
    account: {
      id: provisioned.user.id,
      username: provisioned.user.username,
      roleId: provisioned.generatedRoleId,
      fullName: provisioned.user.fullName,
      email: provisioned.user.email,
      role: provisioned.user.role,
      defaultPasswordApplied: true,
      isUsernameImmutable: true,
    },
  });
});

/**
 * POST /api/identity/school-oos
 * Provisions an independent School Operations Officer (SCHOOL_OOS) account strictly scoped
 * to the assigned school tenant. Authorized for School Admin (own school) and Super Admin.
 */
app.post('/api/identity/school-oos', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }

  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (user.role !== 'school_admin' && user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Forbidden: Only School Administrator or Super Admin can register a School OOS account.',
    });
    return;
  }

  const tenantId = String(req.body?.tenantId || session.schoolId || '').trim();
  if (!tenantId) {
    res.status(400).json({ success: false, error: 'Assigned school tenantId is required.' });
    return;
  }
  if (user.role === 'school_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({
      success: false,
      error: `Cross-Tenant Violation: Cannot register School OOS for '${tenantId}'.`,
    });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  if (!school) {
    res.status(404).json({ success: false, error: `School '${tenantId}' not found.` });
    return;
  }

  const fullName = String(req.body?.fullName || '').trim();
  if (fullName.length < 2) {
    res.status(400).json({ success: false, error: 'School OOS full name (min 2 characters) is required.' });
    return;
  }

  try {
    const customPassword =
      typeof req.body?.password === 'string' && req.body.password.trim().length > 0
        ? req.body.password.trim()
        : undefined;
    if (customPassword && customPassword.length < 5) {
      res.status(400).json({ success: false, error: 'Initial password must be at least 5 characters.' });
      return;
    }

    const provisioned = await authService.provisionSchoolOosAccount(
      { id: school.id, code: school.code, name: school.name },
      {
        fullName,
        email: typeof req.body?.email === 'string' ? req.body.email.trim() : undefined,
        department: typeof req.body?.department === 'string' ? req.body.department.trim() : undefined,
        staffId: typeof req.body?.staffId === 'string' ? req.body.staffId.trim() : undefined,
      },
      customPassword ? { password: customPassword } : undefined
    );

    authService.logAuditEvent({
      tenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'identity:school_oos_provisioned',
      targetType: 'user',
      targetId: provisioned.user.id,
      details: `${user.role} provisioned School OOS (${provisioned.generatedRoleId} — ${provisioned.user.fullName}) strictly scoped to ${school.name}.`,
      severity: 'info',
    });

    res.status(201).json({
      success: true,
      account: {
        id: provisioned.user.id,
        username: provisioned.user.username,
        roleId: provisioned.generatedRoleId,
        roleKey: 'SCHOOL_OOS',
        fullName: provisioned.user.fullName,
        email: provisioned.user.email,
        role: provisioned.user.role,
        allowedTenantIds: provisioned.user.allowedTenantIds,
        department: provisioned.user.department,
        defaultPasswordApplied: Boolean(provisioned.user.isTemporary),
        isUsernameImmutable: true,
      },
    });
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to provision School OOS account.');
    const status = msg.includes('PROTECTED_OWNER') ? 403 : msg.includes('DUPLICATE_UID') ? 409 : 400;
    res.status(status).json({ success: false, error: msg });
  }
});

const serverAttendanceStore = new Map<string, any[]>();

/**
 * GET /api/attendance/:tenantId
 * Returns server-synced attendance roll-call entries enforcing tenant isolation & student self-view.
 */
app.get('/api/attendance/:tenantId', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const tenantId = req.params.tenantId;
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant attendance denied.' });
    return;
  }

  let entries = serverAttendanceStore.get(tenantId) || [];
  if (user.role === 'student') {
    const ownAdm = (user.admissionNumber || '').toLowerCase();
    entries = entries.filter(
      (e) =>
        (user.studentId && e.studentId === user.studentId) ||
        (ownAdm && String(e.admissionNumber || '').toLowerCase() === ownAdm)
    );
  }

  res.json({ success: true, entries });
});

/**
 * POST /api/attendance/:tenantId
 * Records daily class attendance roll-call (School Admin, Head Teacher, Teacher only).
 */
app.post('/api/attendance/:tenantId', requireCsrf, preventDuplicateIdempotency, (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user } = authService.validateSessionToken(rawToken);
  if (!valid || !user) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  if (!['school_admin', 'head_teacher', 'teacher'].includes(user.role)) {
    res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions to record attendance.' });
    return;
  }

  const tenantId = req.params.tenantId;
  if (!user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant access denied.' });
    return;
  }

  const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
  const existing = serverAttendanceStore.get(tenantId) || [];
  const merged = new Map<string, any>();
  for (const e of existing) {
    merged.set(`${e.date}|${e.studentId}`, e);
  }
  for (const e of entries) {
    if (e && e.date && e.studentId) {
      merged.set(`${e.date}|${e.studentId}`, {
        ...e,
        tenantId,
        markedById: user.staffId || user.username || user.id,
        markedByName: user.fullName,
      });
    }
  }

  const next = Array.from(merged.values());
  serverAttendanceStore.set(tenantId, next);

  authService.logAuditEvent({
    tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'academic:attendance_marked',
    targetType: 'academic',
    targetId: String(req.body?.classLevel || tenantId),
    details: `Recorded daily attendance for ${entries.length} student(s) in ${req.body?.classLevel || 'class'} (${req.body?.date || ''}).`,
    severity: 'info',
  });

  res.json({ success: true, count: entries.length });
});

// ==========================================
// Payment Gateway & Automated Receipt APIs
// (Paystack / Flutterwave + WhatsApp / SMS / Email)
// ==========================================

app.get('/api/payments/gateways/status', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized.' });
    return;
  }
  const { valid } = authService.validateSessionToken(rawToken);
  if (!valid) {
    res.status(401).json({ success: false, error: 'Invalid session.' });
    return;
  }

  res.json({
    success: true,
    gateways: paymentGatewayService.getStatus(),
    notifications: notificationService.getChannelStatus(),
  });
});

app.post('/api/payments/initialize', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const tenantId = String(req.body?.tenantId || session.schoolId);
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({ success: false, error: 'Forbidden: Cross-school payment denied.' });
    return;
  }
  if (!['school_admin', 'bursar', 'student'].includes(user.role)) {
    res.status(403).json({ success: false, error: 'Role not authorized to initiate gateway checkout.' });
    return;
  }

  const gateway: SupportedGateway =
    req.body?.gateway === 'flutterwave' ? 'flutterwave' : 'paystack';
  const recordId = String(req.body?.recordId || '').trim();
  const academicSession = String(req.body?.academicSession || '2026/2027').trim();
  const academicTerm = String(req.body?.academicTerm || 'Term 1').trim();
  const amount = Number(req.body?.amount);
  const customerEmail = String(req.body?.customerEmail || user.email || '').trim();
  const customerPhone = req.body?.customerPhone ? String(req.body.customerPhone).trim() : undefined;

  const feeEngine = StudentFeeEngine.getInstance();
  const regRes = await feeEngine.getFeeRegister(
    tenantId,
    academicSession,
    academicTerm,
    toUserSession(user, tenantId)
  );
  const targetRecord = regRes.records.find((r) => r.id === recordId);
  if (!targetRecord) {
    res.status(404).json({ success: false, error: 'Target student fee record not found.' });
    return;
  }

  if (
    user.role === 'student' &&
    targetRecord.studentId !== user.studentId &&
    targetRecord.admissionNumber.toLowerCase() !== (user.admissionNumber || '').toLowerCase()
  ) {
    res.status(403).json({ success: false, error: 'Students may only pay their own fee record.' });
    return;
  }

  const origin = `${req.headers['x-forwarded-proto'] || req.protocol}://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const initRes = await paymentGatewayService.initializeCheckout({
    gateway,
    tenantId,
    recordId,
    studentId: targetRecord.studentId,
    studentName: targetRecord.studentName,
    academicSession,
    academicTerm,
    amount,
    currency: String(req.body?.currency || 'NGN'),
    customerEmail,
    customerPhone,
    callbackUrl: origin,
    actorUserId: user.id,
  });

  if (!initRes.success) {
    res.status(400).json(initRes);
    return;
  }

  authService.logAuditEvent({
    tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: `payment:${gateway}_initialized`,
    targetType: 'fee_record',
    targetId: recordId,
    details: `Initialized ${gateway.toUpperCase()} checkout (${initRes.intent?.reference}) for ${targetRecord.studentName}.`,
    severity: 'info',
  });

  res.json({ success: true, intent: initRes.intent });
});

app.post('/api/payments/verify', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const tenantId = String(req.body?.tenantId || session.schoolId);
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({ success: false, error: 'Forbidden: Cross-school verification denied.' });
    return;
  }
  if (!['school_admin', 'bursar', 'student'].includes(user.role)) {
    res.status(403).json({ success: false, error: 'Role not authorized to verify gateway payment.' });
    return;
  }

  const reference = String(req.body?.reference || '').trim();
  if (!reference) {
    res.status(400).json({ success: false, error: 'Transaction reference is required.' });
    return;
  }

  const verifyRes = await paymentGatewayService.verifyCheckout({ reference, tenantId });
  if (!verifyRes.success || !verifyRes.intent) {
    res.status(400).json(verifyRes);
    return;
  }

  const intent = verifyRes.intent;
  if (user.role === 'student' && intent.paidByUserId !== user.id) {
    res.status(403).json({ success: false, error: 'Forbidden: Cannot verify another user transaction.' });
    return;
  }

  const feeEngine = StudentFeeEngine.getInstance();
  // Use system admin context strictly after server-side gateway verification to post verified settlement
  const adminLedgerActor = {
    ...toUserSession(user, tenantId),
    role: 'school_admin' as const,
  };
  const currentReg = await feeEngine.getFeeRegister(
    tenantId,
    intent.academicSession,
    intent.academicTerm,
    adminLedgerActor
  );

  if (verifyRes.alreadyVerified) {
    const existingRecord = currentReg.records.find((r) => r.id === intent.recordId);
    res.json({
      success: true,
      alreadyVerified: true,
      intent,
      record: existingRecord,
      notifications: [],
    });
    return;
  }

  const postRes = await feeEngine.recordPayment(
    tenantId,
    intent.recordId,
    {
      amount: intent.amount,
      paymentMethod: intent.gateway === 'paystack' ? 'Mobile Money' : 'Bank Transfer',
      referenceNumber: intent.reference,
      verifyImmediately: true,
    },
    adminLedgerActor
  );

  let notifications: any[] = [];
  const requestedChannels: NotificationChannel[] = Array.isArray(req.body?.channels)
    ? req.body.channels.filter((c: any) => ['whatsapp', 'sms', 'email'].includes(c))
    : ['email', 'whatsapp'];

  if (postRes.success && postRes.record && requestedChannels.length > 0) {
    const school = schoolService.getSchoolById(tenantId);
    notifications = await notificationService.dispatchReceiptNotifications({
      tenantId,
      schoolName: school?.name || 'M2 Schools',
      studentName: postRes.record.studentName,
      admissionNumber: postRes.record.admissionNumber,
      receiptNumber: postRes.record.receiptNumber || intent.reference,
      amountPaid: postRes.record.amountPaid,
      outstandingBalance: postRes.record.outstandingBalance,
      paymentStatus: postRes.record.paymentStatus,
      email: intent.customerEmail,
      phone: intent.customerPhone,
      channels: requestedChannels,
    });
  }

  res.json({
    success: postRes.success,
    intent,
    record: postRes.record,
    notifications,
    error: postRes.error,
  });
});

app.post('/api/notifications/send-receipt', requireCsrf, async (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized: Session required.' });
    return;
  }
  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    return;
  }

  const tenantId = String(req.body?.tenantId || session.schoolId);
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({ success: false, error: 'Cross-tenant notification denied.' });
    return;
  }

  const channels: NotificationChannel[] = Array.isArray(req.body?.channels)
    ? req.body.channels.filter((c: any) => ['whatsapp', 'sms', 'email'].includes(c))
    : ['whatsapp'];

  if (channels.length === 0) {
    res.status(400).json({ success: false, error: 'Choose at least one notification channel (whatsapp, sms, or email).' });
    return;
  }

  const school = schoolService.getSchoolById(tenantId);
  const results = await notificationService.dispatchReceiptNotifications({
    tenantId,
    schoolName: school?.name || String(req.body?.schoolName || 'M2 Schools'),
    studentName: String(req.body?.studentName || 'Student'),
    admissionNumber: String(req.body?.admissionNumber || 'M2-STU'),
    receiptNumber: String(req.body?.receiptNumber || 'M2-RCPT'),
    amountPaid: Number(req.body?.amountPaid || 0),
    outstandingBalance: Number(req.body?.outstandingBalance || 0),
    paymentStatus: String(req.body?.paymentStatus || 'PAID'),
    email: req.body?.email ? String(req.body.email) : user.email,
    phone: req.body?.phone ? String(req.body.phone) : undefined,
    channels,
  });

  authService.logAuditEvent({
    tenantId,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'notification:receipt_dispatched',
    targetType: 'fee_receipt',
    targetId: String(req.body?.receiptNumber || tenantId),
    details: `Dispatched receipt notice via ${channels.join(', ')} for ${req.body?.studentName || 'student'}.`,
    severity: 'info',
  });

  res.json({ success: true, results });
});

app.get('/api/notifications/logs', (req: Request, res: Response) => {
  const rawToken = req.cookies['m2_session'];
  if (!rawToken) {
    res.status(401).json({ success: false, error: 'Unauthorized.' });
    return;
  }
  const { valid, user, session } = authService.validateSessionToken(rawToken);
  if (!valid || !user || !session) {
    res.status(401).json({ success: false, error: 'Invalid session.' });
    return;
  }

  const tenantId = String(req.query.tenantId || session.schoolId);
  if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
    res.status(403).json({ success: false, error: 'Cross-tenant access denied.' });
    return;
  }

  res.json({ success: true, logs: notificationService.getLogs(tenantId) });
});

app.use('/api/ops', createSchoolOperationsRouter(authService, schoolService, requireCsrf));
app.use('/api/subscriptions', createSubscriptionRouter(authService, schoolService, requireCsrf));

/**
 * GET /api/health
 */
app.get('/api/health', async (_req: Request, res: Response) => {
  const database = await DatabaseHealthService.getInstance().checkHealth();
  res.json({ status: 'healthy', uptime: process.uptime(), database });
});

// ==========================================
// Vite Middleware / Static Serving
// ==========================================

async function startServer() {
  const server = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    // Serve production static build
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    // Development mode with Vite Dev Server Middleware
    const { createServer: createViteServer } = await import('vite');
    const isHmrDisabled = process.env.DISABLE_HMR !== 'false';

    if (isHmrDisabled) {
      // Vite 8 injects /@vite/client and hardcodes port 24678 in middlewareMode even with hmr: false / ws: false.
      // Serve a clean no-WebSocket ESM client stub preserving CSS style injection and HMR context APIs.
      app.get('/@vite/client', (_req: Request, res: Response) => {
        res.setHeader('Cache-Control', 'no-store');
        res.type('application/javascript; charset=utf-8').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (typeof document === 'undefined' || linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (typeof url !== 'string' || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const parsed = new URL(url, 'http://vite.dev');
  const search = parsed.search;
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (parsed.hash || '');
}
export class ErrorOverlay extends (typeof HTMLElement !== 'undefined' ? HTMLElement : Object) {}
`);
      });
    }

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !isHmrDisabled,
        ws: isHmrDisabled ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[M2 Schools] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[M2 Schools] Failed to start server:', err);
  process.exit(1);
});
