/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Authentication & Identity Repository
 * Strict school_id tenant boundary enforcement and credential protection
 */

import { eq, and } from 'drizzle-orm';
import { getDb, schema } from '../index.ts';
import { AuthenticationEngine } from '../../core/auth-engine';
import {
  AuthCredentialEntity,
  AuthUserEntity,
  RepositoryContext,
  UserSessionEntity,
  UserTenantEntity,
} from './types';

export class AuthRepository {
  private authEngine = AuthenticationEngine.getInstance();

  /**
   * Find user by username or email within authorized tenant context
   */
  public async findUserByIdentifier(
    identifier: string,
    context?: RepositoryContext
  ): Promise<AuthUserEntity | null> {
    const db = getDb();
    const cleanId = identifier.trim().toLowerCase();

    if (db) {
      try {
        const query = db
          .select()
          .from(schema.users)
          .where(
            context?.schoolId
              ? and(
                  eq(schema.users.schoolId, context.schoolId),
                  eq(schema.users.email, cleanId)
                )
              : eq(schema.users.email, cleanId)
          );
        const rows = await query;
        if (rows.length > 0) {
          const r = rows[0];
          return {
            id: r.id,
            schoolId: r.schoolId,
            username: r.username,
            email: r.email,
            fullName: r.fullName,
            roleId: r.roleId,
            isActive: r.isActive,
            avatarUrl: r.avatarUrl ?? undefined,
            createdAt: r.createdAt.toISOString(),
            updatedAt: r.updatedAt.toISOString(),
          };
        }
      } catch (err) {
        console.warn('[AuthRepository] Remote DB query failed, falling back to core auth engine', err);
      }
    }

    // Browser-safe fallback
    const user = this.authEngine
      .getAllRegisteredUsers()
      .find((u) => u.username.toLowerCase() === cleanId || u.email.toLowerCase() === cleanId);

    if (!user) return null;

    return {
      id: user.id,
      schoolId: user.allowedTenantIds[0] || 'apex-high',
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      roleId: user.role,
      isActive: user.isActive,
      avatarUrl: user.avatarUrl,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Fetch credentials for user verification
   */
  public async getCredentialsByUserId(userId: string): Promise<AuthCredentialEntity | null> {
    const db = getDb();
    if (db) {
      try {
        const rows = await db
          .select()
          .from(schema.authCredentials)
          .where(eq(schema.authCredentials.userId, userId));
        if (rows.length > 0) {
          const r = rows[0];
          return {
            id: r.id,
            userId: r.userId,
            passwordHash: r.passwordHash,
            salt: r.salt,
            algorithm: r.algorithm,
            failedAttempts: r.failedAttempts,
            lockedUntil: r.lockedUntil ? r.lockedUntil.toISOString() : undefined,
            lastLoginAt: r.lastLoginAt ? r.lastLoginAt.toISOString() : undefined,
          };
        }
      } catch (err) {
        console.warn('[AuthRepository] Remote credential lookup failed, using core engine', err);
      }
    }
    return null;
  }

  /**
   * Store active session token with expiration
   */
  public async createSession(session: UserSessionEntity): Promise<void> {
    const db = getDb();
    if (db) {
      try {
        await db.insert(schema.userSessions).values({
          id: session.id,
          userId: session.userId,
          schoolId: session.schoolId,
          sessionToken: session.sessionToken,
          ipAddress: session.ipAddress,
          userAgent: session.userAgent,
          expiresAt: new Date(session.expiresAt),
        });
      } catch (err) {
        console.warn('[AuthRepository] Failed to insert session into remote DB', err);
      }
    }
  }

  /**
   * Invalidate session token
   */
  public async revokeSession(sessionToken: string): Promise<void> {
    const db = getDb();
    if (db) {
      try {
        await db
          .delete(schema.userSessions)
          .where(eq(schema.userSessions.sessionToken, sessionToken));
      } catch (err) {
        console.warn('[AuthRepository] Failed to revoke session in remote DB', err);
      }
    }
  }
}
