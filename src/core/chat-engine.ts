/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: Authoritative Role-Based WhatsApp-Style Chat & Messaging Engine
 * Target: M2 Schools Application
 *
 * Responsible-Specific Communication Matrix:
 * - SUPER ADMIN <-> SCHOOL ADMIN (Platform Governance)
 * - SCHOOL ADMIN <-> SUPER ADMIN, HEAD TEACHER, TEACHER, BURSAR, REGISTRAR, CLERK (Same Tenant)
 * - HEAD TEACHER <-> SCHOOL ADMIN, TEACHER (Same Tenant)
 * - TEACHER <-> SCHOOL ADMIN, HEAD TEACHER (Same Tenant)
 * - BURSAR <-> SCHOOL ADMIN (Same Tenant)
 * - REGISTRAR <-> SCHOOL ADMIN (Same Tenant)
 * - CLERK <-> SCHOOL ADMIN (Same Tenant)
 *
 * Blocked Paths:
 * - Student <-> ANY ROLE: BLOCKED
 * - Teacher <-> Teacher: BLOCKED
 * - Super Admin <-> Teacher / Staff / Student: BLOCKED (Route via School Admin)
 * - Cross-Tenant Communication (except Super Admin <-> School Admin): BLOCKED
 */

import {
  ChatContact,
  ChatConversation,
  ChatMessage,
  ChatReplyPreview,
  MessageContentType,
  TenantId,
  UserRole,
  UserSession,
} from './types';
import { SecurityAuditEngine } from './audit-engine';
import { UserPermissionEngine } from './permission-engine';

export interface CommunicationValidationResult {
  allowed: boolean;
  statusCode: 403 | 200;
  reason?: string;
}

export interface DirectoryUserRecord {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  allowedTenantIds: string[];
  isActive?: boolean;
  assignedGrades?: string[];
  admissionNumber?: string;
  staffId?: string;
}

const STORAGE_KEY = 'm2_whatsapp_chat_state_v2';
const BROADCAST_CHANNEL_NAME = 'm2_whatsapp_chat_sync';

const ROLE_AVATAR_MAP: Record<UserRole, string> = {
  super_admin: '🛡️',
  school_admin: '👩‍🏫',
  head_teacher: '📘',
  teacher: '🔬',
  bursar: '💳',
  registrar: '📋',
  clerk: '🗂️',
  school_oos: '📦',
  student: '🎓',
};

const ROLE_RESPONSIBILITY_MAP: Record<UserRole, string> = {
  super_admin: 'Platform Governance',
  school_admin: 'School Administration',
  head_teacher: 'Academic Supervision',
  teacher: 'Subject Instruction',
  bursar: 'Tuition & Finance',
  registrar: 'Admissions & Records',
  clerk: 'Front Office Support',
  school_oos: 'School Operations Officer',
  student: 'Student Portal',
};

const TENANT_NAME_MAP: Record<string, string> = {
  'apex-high': 'Apex Academy High',
  'summit-prep': 'Summit Preparatory School',
  'horizons-stem': 'Horizons STEM Academy',
};

export class AuthoritativeChatEngine {
  private static instance: AuthoritativeChatEngine | null = null;
  private auditEngine: SecurityAuditEngine;

  // In-memory conversation and message repositories
  private conversations: Map<string, ChatConversation> = new Map();
  private messages: Map<string, ChatMessage[]> = new Map();
  private listeners: Set<() => void> = new Set();
  private userDirectoryProvider: (() => DirectoryUserRecord[]) | null = null;
  private channel: BroadcastChannel | null = null;

  private constructor() {
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.loadOrSeedState();
    this.initBroadcastChannel();
  }

  public static getInstance(): AuthoritativeChatEngine {
    if (!AuthoritativeChatEngine.instance) {
      AuthoritativeChatEngine.instance = new AuthoritativeChatEngine();
    }
    return AuthoritativeChatEngine.instance;
  }

  public registerUserDirectoryProvider(provider: () => DirectoryUserRecord[]): void {
    this.userDirectoryProvider = provider;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange(broadcast = true): void {
    this.persistState();
    if (broadcast && this.channel) {
      try {
        this.channel.postMessage({ type: 'CHAT_STATE_UPDATED', ts: Date.now() });
      } catch {
        // Ignore broadcast errors in restricted frames
      }
    }
    this.listeners.forEach((fn) => fn());
  }

  private initBroadcastChannel(): void {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    try {
      this.channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      this.channel.onmessage = () => {
        this.reloadFromStorage();
        this.listeners.forEach((fn) => fn());
      };
    } catch {
      this.channel = null;
    }
  }

  private persistState(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const payload = {
        conversations: Array.from(this.conversations.entries()),
        messages: Array.from(this.messages.entries()),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }

  private reloadFromStorage(): boolean {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.conversations) && Array.isArray(parsed.messages)) {
        const filteredConvs = (parsed.conversations as [string, ChatConversation][]).filter(
          ([, conv]) => !conv.participants?.some((p) => p.role === 'student')
        );
        const validConvIds = new Set(filteredConvs.map(([id]) => id));
        const filteredMsgs = (parsed.messages as [string, ChatMessage[]][]).filter(([id]) =>
          validConvIds.has(id)
        );
        this.conversations = new Map(filteredConvs);
        this.messages = new Map(filteredMsgs);
        return true;
      }
    } catch {
      // Ignore malformed storage
    }
    return false;
  }

  private loadOrSeedState(): void {
    if (!this.reloadFromStorage() || this.conversations.size === 0) {
      this.seedAuthorizedConversations();
      this.persistState();
    }
  }

  // ============================================================================
  // 1. AUTHORIZED CHAT MATRIX & POLICY VALIDATORS
  // ============================================================================

  public static isRoleCommunicationAllowed(senderRole: UserRole, recipientRole: UserRole): boolean {
    return UserPermissionEngine.isChatCommunicationAllowed(senderRole, recipientRole);
  }

  public static isTenantCommunicationAllowed(
    sender: { role: UserRole; tenantId: string; allowedTenantIds?: string[] },
    recipient: { role: UserRole; tenantId: string; allowedTenantIds?: string[] }
  ): boolean {
    if (sender.role === 'super_admin' || recipient.role === 'super_admin') {
      return true;
    }

    if (sender.tenantId && recipient.tenantId && sender.tenantId === recipient.tenantId) {
      return true;
    }

    if (
      sender.allowedTenantIds &&
      recipient.tenantId &&
      sender.allowedTenantIds.includes(recipient.tenantId)
    ) {
      return true;
    }

    if (
      recipient.allowedTenantIds &&
      sender.tenantId &&
      recipient.allowedTenantIds.includes(sender.tenantId)
    ) {
      return true;
    }

    return false;
  }

  public validateCommunication(
    sender: { id: string; role: UserRole; tenantId: string; allowedTenantIds?: string[] },
    recipient: { id: string; role: UserRole; tenantId: string; allowedTenantIds?: string[] }
  ): CommunicationValidationResult {
    if (sender.id === recipient.id) {
      return {
        allowed: false,
        statusCode: 403,
        reason: 'Forbidden: Cannot initiate a direct chat with yourself.',
      };
    }

    if (sender.role === 'student' || recipient.role === 'student') {
      return {
        allowed: false,
        statusCode: 403,
        reason: 'Forbidden: Student accounts are strictly blocked from accessing or participating in chat communication.',
      };
    }

    if (sender.role === 'teacher' && recipient.role === 'teacher') {
      return {
        allowed: false,
        statusCode: 403,
        reason: 'Forbidden: Direct Teacher-to-Teacher communication is strictly blocked under authoritative policy.',
      };
    }

    if (sender.role === 'teacher' && recipient.role === 'super_admin') {
      return {
        allowed: false,
        statusCode: 403,
        reason: 'Forbidden: Direct Teacher-to-Super-Admin communication is strictly blocked. Route escalations via School Admin.',
      };
    }

    if (sender.role === 'super_admin' && recipient.role !== 'school_admin') {
      return {
        allowed: false,
        statusCode: 403,
        reason: `Forbidden: Super Admin can communicate directly with School Admins only (blocked path to ${recipient.role}).`,
      };
    }

    if (!AuthoritativeChatEngine.isRoleCommunicationAllowed(sender.role, recipient.role)) {
      return {
        allowed: false,
        statusCode: 403,
        reason: `Forbidden: ${sender.role.replace('_', ' ')} can only message their designated responsible counterparts, not ${recipient.role.replace('_', ' ')}.`,
      };
    }

    if (!AuthoritativeChatEngine.isTenantCommunicationAllowed(sender, recipient)) {
      return {
        allowed: false,
        statusCode: 403,
        reason: `Forbidden: Tenant Isolation Violation. Communication across school boundaries (${sender.tenantId} -> ${recipient.tenantId}) is strictly prohibited.`,
      };
    }

    return { allowed: true, statusCode: 200 };
  }

  // ============================================================================
  // 2. ELIGIBLE CONTACTS DIRECTORY (ALL ROLES -> RESPONSIBLE COUNTERPARTS)
  // ============================================================================

  private getSeedDirectoryContacts(): ChatContact[] {
    return [
      {
        id: 'usr-dev-superadmin',
        username: 'superadmin',
        fullName: 'Global System Super Admin',
        role: 'super_admin',
        tenantId: 'apex-high',
        tenantName: 'M2 Master Governance',
        avatar: ROLE_AVATAR_MAP.super_admin,
        isOnline: true,
        lastSeen: 'online',
        statusText: 'Central Platform Operations Online',
        responsibilityLabel: ROLE_RESPONSIBILITY_MAP.super_admin,
      },
      {
        id: 'usr-dev-schooladmin',
        username: 'schooladmin',
        fullName: 'Dr. Evelyn Vance',
        role: 'school_admin',
        tenantId: 'apex-high',
        tenantName: 'Apex Academy High',
        avatar: ROLE_AVATAR_MAP.school_admin,
        isOnline: true,
        lastSeen: 'online',
        statusText: 'School Administration & Operations',
        responsibilityLabel: ROLE_RESPONSIBILITY_MAP.school_admin,
      },
      {
        id: 'usr-dev-headteacher',
        username: 'headteacher',
        fullName: 'Marcus Thorne',
        role: 'head_teacher',
        tenantId: 'apex-high',
        tenantName: 'Apex Academy High',
        avatar: ROLE_AVATAR_MAP.head_teacher,
        isOnline: true,
        lastSeen: 'online',
        statusText: 'Dean of Academics & Curriculum',
        responsibilityLabel: ROLE_RESPONSIBILITY_MAP.head_teacher,
      },
      {
        id: 'usr-dev-teacher',
        username: 'teacher',
        fullName: 'Dr. Sarah Al-Hassan',
        role: 'teacher',
        tenantId: 'apex-high',
        tenantName: 'Apex Academy High',
        avatar: ROLE_AVATAR_MAP.teacher,
        isOnline: true,
        lastSeen: 'online',
        statusText: 'Physics & STEM Faculty Lead',
        responsibilityLabel: ROLE_RESPONSIBILITY_MAP.teacher,
      },
      {
        id: 'usr-teacher-01',
        username: 'teacher.sarah',
        fullName: 'Sarah Jenkins',
        role: 'teacher',
        tenantId: 'apex-high',
        tenantName: 'Apex Academy High',
        avatar: '📚',
        isOnline: false,
        lastSeen: 'last seen today at 1:15 PM',
        statusText: 'English & Literature Coordinator',
        responsibilityLabel: ROLE_RESPONSIBILITY_MAP.teacher,
      },
      {
        id: 'usr-dev-bursar',
        username: 'bursar',
        fullName: 'Claire Daniels',
        role: 'bursar',
        tenantId: 'apex-high',
        tenantName: 'Apex Academy High',
        avatar: ROLE_AVATAR_MAP.bursar,
        isOnline: true,
        lastSeen: 'online',
        statusText: 'Tuition, Receipts & Fee Clearance',
        responsibilityLabel: ROLE_RESPONSIBILITY_MAP.bursar,
      },
      {
        id: 'usr-dev-registrar',
        username: 'registrar',
        fullName: 'David Keller',
        role: 'registrar',
        tenantId: 'apex-high',
        tenantName: 'Apex Academy High',
        avatar: ROLE_AVATAR_MAP.registrar,
        isOnline: true,
        lastSeen: 'online',
        statusText: 'Admissions, Transcripts & Enrollment',
        responsibilityLabel: ROLE_RESPONSIBILITY_MAP.registrar,
      },
      {
        id: 'usr-clerk-01',
        username: 'clerk.david',
        fullName: 'Front Office Clerk',
        role: 'clerk',
        tenantId: 'apex-high',
        tenantName: 'Apex Academy High',
        avatar: ROLE_AVATAR_MAP.clerk,
        isOnline: false,
        lastSeen: 'last seen today at 12:40 PM',
        statusText: 'Records & Front Desk Dispatch',
        responsibilityLabel: ROLE_RESPONSIBILITY_MAP.clerk,
      },
      {
        id: 'usr-summit-admin',
        username: 'summit.admin',
        fullName: 'Principal Arthur Vance',
        role: 'school_admin',
        tenantId: 'summit-prep',
        tenantName: 'Summit Preparatory School',
        avatar: '👨‍💼',
        isOnline: false,
        lastSeen: 'last seen today at 11:20 AM',
        statusText: 'Summit Prep Administration',
        responsibilityLabel: ROLE_RESPONSIBILITY_MAP.school_admin,
      },
      {
        id: 'usr-summit-teacher',
        username: 'summit.teacher',
        fullName: 'Prof. Helen Clark',
        role: 'teacher',
        tenantId: 'summit-prep',
        tenantName: 'Summit Preparatory School',
        avatar: '🧪',
        isOnline: false,
        lastSeen: 'last seen yesterday at 5:10 PM',
        statusText: 'Chemistry Faculty Lead',
        responsibilityLabel: ROLE_RESPONSIBILITY_MAP.teacher,
      },
    ];
  }

  private getCombinedDirectory(): ChatContact[] {
    const map = new Map<string, ChatContact>();
    for (const c of this.getSeedDirectoryContacts()) {
      map.set(c.id, c);
    }

    if (this.userDirectoryProvider) {
      try {
        const dynamicUsers = this.userDirectoryProvider();
        for (const u of dynamicUsers) {
          if (u.isActive === false) continue;
          if (map.has(u.id)) continue;
          const tId = u.allowedTenantIds[0] || 'apex-high';
          const detailParts: string[] = [];
          if (u.admissionNumber) detailParts.push(`Adm: ${u.admissionNumber}`);
          if (u.staffId) detailParts.push(`Staff: ${u.staffId}`);
          if (u.assignedGrades?.length) detailParts.push(u.assignedGrades.join(', '));
          map.set(u.id, {
            id: u.id,
            username: u.username,
            fullName: u.fullName,
            role: u.role,
            tenantId: tId,
            tenantName: TENANT_NAME_MAP[tId] || tId,
            avatar: ROLE_AVATAR_MAP[u.role] || '👤',
            isOnline: true,
            lastSeen: 'online',
            statusText: detailParts.join(' · ') || ROLE_RESPONSIBILITY_MAP[u.role],
            responsibilityLabel: ROLE_RESPONSIBILITY_MAP[u.role],
          });
        }
      } catch {
        // Ignore directory provider errors
      }
    }

    return Array.from(map.values());
  }

  private hasTenantMembership(session: UserSession, targetTenantId?: TenantId): boolean {
    if (session.role === 'super_admin') return true;
    const allowed = session.allowedTenantIds?.length ? session.allowedTenantIds : [session.tenantId];
    if (!targetTenantId) return allowed.length > 0;
    return allowed.includes(targetTenantId);
  }

  public getEligibleContacts(
    session: UserSession | null,
    activeTenantId?: TenantId
  ): ChatContact[] {
    if (!session || session.role === 'student') return [];

    const tenant = activeTenantId || session.tenantId || 'apex-high';
    if (!this.hasTenantMembership(session, tenant)) {
      return [];
    }

    const directoryContacts = this.getCombinedDirectory();

    return directoryContacts.filter((c) => {
      if (c.id === session.id || c.username === session.username) return false;
      if (c.role === 'student') return false;

      const check = this.validateCommunication(
        {
          id: session.id,
          role: session.role,
          tenantId: tenant,
          allowedTenantIds: session.allowedTenantIds,
        },
        {
          id: c.id,
          role: c.role,
          tenantId: c.tenantId,
        }
      );

      return check.allowed;
    });
  }

  // ============================================================================
  // 3. CONVERSATION MANAGEMENT
  // ============================================================================

  public static isSchoolChatGroupMember(session: UserSession | null, targetTenantId: TenantId): boolean {
    if (!session) return false;
    if (session.role !== 'school_admin' && session.role !== 'teacher') {
      return false;
    }
    const allowed = session.allowedTenantIds?.length ? session.allowedTenantIds : [session.tenantId];
    return allowed.includes(targetTenantId);
  }

  public ensureSchoolChatGroup(tenantId: TenantId): ChatConversation {
    const convId = `group-school-${tenantId}`;
    const directory = this.getCombinedDirectory();
    const members = directory
      .filter(
        (c) =>
          (c.role === 'school_admin' || c.role === 'teacher') &&
          c.tenantId === tenantId
      )
      .map((c) => ({
        id: c.id,
        fullName: c.fullName,
        role: c.role,
        tenantId: c.tenantId,
        avatar: c.avatar || ROLE_AVATAR_MAP[c.role] || '👤',
      }));

    const memberIds = Array.from(new Set(members.map((m) => m.id)));
    const existing = this.conversations.get(convId);
    const schoolLabel = TENANT_NAME_MAP[tenantId] || tenantId;

    if (existing) {
      const mergedUnread: Record<string, number> = { ...(existing.unreadByUser || {}) };
      for (const pid of memberIds) {
        if (mergedUnread[pid] === undefined) mergedUnread[pid] = 0;
      }
      const updated: ChatConversation = {
        ...existing,
        type: 'group',
        groupName: existing.groupName || `${schoolLabel} · School Chat Group`,
        groupDescription: existing.groupDescription || 'Official School Chat Group (School Admin & Teachers Only)',
        allowedRoles: ['school_admin', 'teacher'],
        participantIds: memberIds,
        participants: members,
        unreadByUser: mergedUnread,
      };
      this.conversations.set(convId, updated);
      return updated;
    }

    const nowIso = new Date().toISOString();
    const groupConv: ChatConversation = {
      id: convId,
      tenantId,
      type: 'group',
      groupName: `${schoolLabel} · School Chat Group`,
      groupDescription: 'Official School Chat Group (School Admin & Teachers Only)',
      allowedRoles: ['school_admin', 'teacher'],
      participantIds: memberIds,
      participants: members,
      unreadCount: 0,
      unreadByUser: Object.fromEntries(memberIds.map((id) => [id, 0])),
      pinnedByUser: {},
      mutedByUser: {},
      typingByUser: {},
      clearedAtByUser: {},
      createdAt: nowIso,
      updatedAt: nowIso,
      lastMessage: undefined,
    };
    this.conversations.set(convId, groupConv);
    if (!this.messages.has(convId)) {
      this.messages.set(convId, []);
    }
    return groupConv;
  }

  private canAccessConversation(conv: ChatConversation, session: UserSession): boolean {
    if (!session || session.role === 'student') return false;
    if (conv.type === 'group') {
      return AuthoritativeChatEngine.isSchoolChatGroupMember(session, conv.tenantId);
    }
    if (!conv.participantIds.includes(session.id)) return false;
    if (!this.hasTenantMembership(session, conv.tenantId)) return false;
    const otherParticipant = conv.participants.find((p) => p.id !== session.id);
    if (!otherParticipant || otherParticipant.role === 'student') return false;
    if (!AuthoritativeChatEngine.isRoleCommunicationAllowed(session.role, otherParticipant.role)) return false;
    if (
      !AuthoritativeChatEngine.isTenantCommunicationAllowed(
        { role: session.role, tenantId: session.tenantId || conv.tenantId, allowedTenantIds: session.allowedTenantIds },
        { role: otherParticipant.role, tenantId: otherParticipant.tenantId }
      )
    ) {
      return false;
    }
    return true;
  }

  public upsertServerConversations(serverConvs: ChatConversation[]): void {
    let changed = false;
    for (const sc of serverConvs) {
      const existing = this.conversations.get(sc.id);
      if (!existing || sc.updatedAt >= existing.updatedAt) {
        this.conversations.set(sc.id, sc);
        if (!this.messages.has(sc.id)) {
          this.messages.set(sc.id, []);
        }
        changed = true;
      }
    }
    if (changed) {
      this.emitChange();
    }
  }

  public upsertServerMessages(conversationId: string, serverMsgs: ChatMessage[]): void {
    const existing = this.messages.get(conversationId) || [];
    const byId = new Map<string, ChatMessage>();
    for (const m of existing) byId.set(m.id, m);
    let changed = false;
    for (const m of serverMsgs) {
      const prev = byId.get(m.id);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(m)) {
        byId.set(m.id, m);
        changed = true;
      }
    }
    if (changed) {
      const merged = Array.from(byId.values()).sort((a, b) =>
        (a.createdAt || a.timestamp).localeCompare(b.createdAt || b.timestamp)
      );
      this.messages.set(conversationId, merged);
      this.emitChange();
    }
  }

  public getConversationsForUser(
    session: UserSession | null,
    activeTenantId?: TenantId
  ): ChatConversation[] {
    if (!session || session.role === 'student') return [];

    const userTenant = activeTenantId || session.tenantId || 'apex-high';
    if (!this.hasTenantMembership(session, userTenant)) {
      return [];
    }

    if (AuthoritativeChatEngine.isSchoolChatGroupMember(session, userTenant)) {
      this.ensureSchoolChatGroup(userTenant);
    }

    const userConversations: ChatConversation[] = [];

    for (const conv of this.conversations.values()) {
      if (conv.type === 'group') {
        if (conv.tenantId !== userTenant) continue;
        if (!AuthoritativeChatEngine.isSchoolChatGroupMember(session, conv.tenantId)) {
          continue;
        }
        const refreshed = this.ensureSchoolChatGroup(conv.tenantId);
        if (!refreshed.participantIds.includes(session.id)) {
          refreshed.participantIds = [...refreshed.participantIds, session.id];
          refreshed.participants = [
            ...refreshed.participants,
            {
              id: session.id,
              fullName: session.fullName,
              role: session.role,
              tenantId: userTenant,
              avatar: ROLE_AVATAR_MAP[session.role] || '👤',
            },
          ];
          this.conversations.set(refreshed.id, refreshed);
        }
        const viewerUnread = refreshed.unreadByUser?.[session.id] ?? 0;
        userConversations.push({
          ...refreshed,
          unreadCount: viewerUnread,
        });
        continue;
      }

      if (!conv.participantIds.includes(session.id)) {
        continue;
      }

      if (session.role !== 'super_admin' && conv.tenantId && !this.hasTenantMembership(session, conv.tenantId)) {
        continue;
      }

      const otherParticipant = conv.participants.find((p) => p.id !== session.id);
      if (!otherParticipant || otherParticipant.role === 'student') continue;

      const matrixValid = AuthoritativeChatEngine.isRoleCommunicationAllowed(
        session.role,
        otherParticipant.role
      );
      if (!matrixValid) continue;

      const tenantValid = AuthoritativeChatEngine.isTenantCommunicationAllowed(
        { role: session.role, tenantId: userTenant, allowedTenantIds: session.allowedTenantIds },
        { role: otherParticipant.role, tenantId: otherParticipant.tenantId }
      );
      if (!tenantValid) continue;

      // Compute viewer-specific unread count
      const viewerUnread = conv.unreadByUser?.[session.id] ?? 0;
      userConversations.push({
        ...conv,
        unreadCount: viewerUnread,
      });
    }

    // Sort pinned conversations first, then most recently updated
    return userConversations.sort((a, b) => {
      const aPinned = Boolean(a.pinnedByUser?.[session.id]);
      const bPinned = Boolean(b.pinnedByUser?.[session.id]);
      if (aPinned !== bPinned) return aPinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }

  public getTotalUnreadCount(session: UserSession | null, activeTenantId?: TenantId): number {
    if (!session || session.role === 'student') return 0;
    const convs = this.getConversationsForUser(session, activeTenantId);
    return convs.reduce((sum, c) => {
      if (c.mutedByUser?.[session.id]) return sum;
      return sum + (c.unreadByUser?.[session.id] ?? 0);
    }, 0);
  }

  public createOrGetConversation(
    session: UserSession,
    recipientContact: ChatContact,
    activeTenantId?: TenantId
  ): ChatConversation {
    if (!session || session.role === 'student') {
      throw new Error('Forbidden: Student accounts are strictly blocked from initiating chat conversations.');
    }
    const tenant = activeTenantId || session.tenantId || 'apex-high';
    if (!this.hasTenantMembership(session, tenant)) {
      throw new Error(`Forbidden: Active tenant membership required for '${tenant}'.`);
    }

    const validation = this.validateCommunication(
      { id: session.id, role: session.role, tenantId: tenant, allowedTenantIds: session.allowedTenantIds },
      { id: recipientContact.id, role: recipientContact.role, tenantId: recipientContact.tenantId }
    );

    if (!validation.allowed) {
      throw new Error(validation.reason || 'Unauthorized conversation creation.');
    }

    const sortedIds = [session.id, recipientContact.id].sort();
    const convId = `conv-${sortedIds[0]}-${sortedIds[1]}`;

    if (this.conversations.has(convId)) {
      const existing = this.conversations.get(convId)!;
      return {
        ...existing,
        unreadCount: existing.unreadByUser?.[session.id] ?? 0,
      };
    }

    const newConversation: ChatConversation = {
      id: convId,
      tenantId: tenant,
      type: 'direct',
      participantIds: [session.id, recipientContact.id],
      participants: [
        {
          id: session.id,
          fullName: session.fullName,
          role: session.role,
          tenantId: tenant,
          avatar: ROLE_AVATAR_MAP[session.role] || '👤',
        },
        {
          id: recipientContact.id,
          fullName: recipientContact.fullName,
          role: recipientContact.role,
          tenantId: recipientContact.tenantId,
          avatar: recipientContact.avatar || ROLE_AVATAR_MAP[recipientContact.role] || '👤',
        },
      ],
      unreadCount: 0,
      unreadByUser: {
        [session.id]: 0,
        [recipientContact.id]: 0,
      },
      pinnedByUser: {},
      mutedByUser: {},
      typingByUser: {},
      clearedAtByUser: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastMessage: undefined,
    };

    this.conversations.set(convId, newConversation);
    this.messages.set(convId, []);
    this.emitChange();

    return newConversation;
  }

  public markConversationAsRead(conversationId: string, session: UserSession): void {
    if (!session || session.role === 'student') return;
    const conv = this.conversations.get(conversationId);
    if (!conv || !this.canAccessConversation(conv, session)) return;

    let changed = false;

    if ((conv.unreadByUser?.[session.id] ?? 0) > 0) {
      conv.unreadByUser = { ...(conv.unreadByUser || {}), [session.id]: 0 };
      conv.unreadCount = 0;
      changed = true;
    }

    const msgs = this.messages.get(conversationId) || [];
    const nowIso = new Date().toISOString();
    const updatedMsgs = msgs.map((m) => {
      const targeted =
        conv.type === 'group' ? m.senderId !== session.id : m.recipientId === session.id;
      if (targeted && m.status !== 'read') {
        changed = true;
        return { ...m, status: 'read' as const, readAt: nowIso };
      }
      return m;
    });

    if (changed) {
      this.messages.set(conversationId, updatedMsgs);
      if (conv.lastMessage && conv.lastMessage.senderId !== session.id) {
        conv.lastMessage = { ...conv.lastMessage, status: 'read' };
      }
      this.conversations.set(conversationId, conv);
      this.emitChange();
    }
  }

  public togglePinConversation(conversationId: string, session: UserSession): boolean {
    if (!session || session.role === 'student') return false;
    const conv = this.conversations.get(conversationId);
    if (!conv || !this.canAccessConversation(conv, session)) return false;
    const nextVal = !conv.pinnedByUser?.[session.id];
    conv.pinnedByUser = { ...(conv.pinnedByUser || {}), [session.id]: nextVal };
    this.conversations.set(conversationId, conv);
    this.emitChange();
    return nextVal;
  }

  public toggleMuteConversation(conversationId: string, session: UserSession): boolean {
    if (!session || session.role === 'student') return false;
    const conv = this.conversations.get(conversationId);
    if (!conv || !this.canAccessConversation(conv, session)) return false;
    const nextVal = !conv.mutedByUser?.[session.id];
    conv.mutedByUser = { ...(conv.mutedByUser || {}), [session.id]: nextVal };
    this.conversations.set(conversationId, conv);
    this.emitChange();
    return nextVal;
  }

  public setTypingStatus(conversationId: string, session: UserSession, isTyping: boolean): void {
    if (!session || session.role === 'student') return;
    const conv = this.conversations.get(conversationId);
    if (!conv || !this.canAccessConversation(conv, session)) return;
    conv.typingByUser = {
      ...(conv.typingByUser || {}),
      [session.id]: isTyping ? Date.now() : 0,
    };
    this.conversations.set(conversationId, conv);
    this.emitChange();
  }

  public clearConversationForUser(conversationId: string, session: UserSession): boolean {
    if (!session || session.role === 'student') return false;
    const conv = this.conversations.get(conversationId);
    if (!conv || !this.canAccessConversation(conv, session)) return false;
    conv.clearedAtByUser = {
      ...(conv.clearedAtByUser || {}),
      [session.id]: new Date().toISOString(),
    };
    conv.unreadByUser = { ...(conv.unreadByUser || {}), [session.id]: 0 };
    this.conversations.set(conversationId, conv);
    this.emitChange();
    return true;
  }

  // ============================================================================
  // 4. MESSAGES MANAGEMENT (WHATSAPP FEATURE PARITY)
  // ============================================================================

  public getMessages(conversationId: string, session: UserSession): ChatMessage[] {
    if (!session || session.role === 'student') {
      throw new Error('Forbidden: Student accounts are blocked from accessing chat messages.');
    }

    if (conversationId.startsWith('group-school-') && !this.conversations.has(conversationId)) {
      const targetTenant = conversationId.replace(/^group-school-/, '');
      if (!AuthoritativeChatEngine.isSchoolChatGroupMember(session, targetTenant)) {
        throw new Error('Forbidden: School Chat Group is accessible exclusively to School Admin and Teachers of this school.');
      }
      this.ensureSchoolChatGroup(targetTenant);
    }

    const conv = this.conversations.get(conversationId);
    if (!conv) {
      return [];
    }

    if (conv.type === 'group') {
      if (!AuthoritativeChatEngine.isSchoolChatGroupMember(session, conv.tenantId)) {
        throw new Error('Forbidden: School Chat Group is accessible exclusively to School Admin and Teachers of this school.');
      }
    } else {
      if (!conv.participantIds.includes(session.id)) {
        throw new Error('Forbidden: You are not a participant in this conversation.');
      }

      if (!this.hasTenantMembership(session, conv.tenantId)) {
        throw new Error('Forbidden: Active tenant membership required to access this conversation.');
      }

      const otherParticipant = conv.participants.find((p) => p.id !== session.id);
      if (otherParticipant && !AuthoritativeChatEngine.isRoleCommunicationAllowed(session.role, otherParticipant.role)) {
        throw new Error('Forbidden: Communication between these roles is unauthorized.');
      }
    }

    const clearedAt = conv.clearedAtByUser?.[session.id];
    const allMsgs = this.messages.get(conversationId) || [];

    return allMsgs
      .filter((m) => {
        if (m.deletedForUserIds?.includes(session.id)) return false;
        if (clearedAt && m.createdAt && m.createdAt <= clearedAt) return false;
        return true;
      })
      .map((m) => ({
        ...m,
        reactions: (m.reactions || []).map((r) => ({
          ...r,
          byMe: r.userIds ? r.userIds.includes(session.id) : r.byMe,
        })),
      }));
  }

  public async sendMessage(
    conversationId: string,
    session: UserSession,
    payload: {
      id?: string;
      text?: string;
      type?: MessageContentType;
      caption?: string;
      mediaUrl?: string;
      mediaName?: string;
      mediaSize?: string;
      duration?: string;
      waveform?: number[];
      replyTo?: ChatReplyPreview;
      isForwarded?: boolean;
    },
    activeTenantId?: TenantId
  ): Promise<ChatMessage> {
    if (!session) {
      throw new Error('Unauthorized: Session required.');
    }
    if (session.role === 'student') {
      throw new Error('Forbidden: Student accounts are blocked from sending chat messages.');
    }

    if (conversationId.startsWith('group-school-') && !this.conversations.has(conversationId)) {
      const targetTenant = conversationId.replace(/^group-school-/, '');
      if (!AuthoritativeChatEngine.isSchoolChatGroupMember(session, targetTenant)) {
        throw new Error('Forbidden: School Chat Group is restricted strictly to School Admin and Teachers of this school.');
      }
      this.ensureSchoolChatGroup(targetTenant);
    }

    const conv = this.conversations.get(conversationId);
    if (!conv) {
      throw new Error(`Conversation not found: ${conversationId}`);
    }

    const tenant = activeTenantId || session.tenantId || conv.tenantId;
    const msgId = payload.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const nowIso = new Date().toISOString();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const messageType: MessageContentType = payload.type || 'text';

    if (conv.type === 'group') {
      if (!AuthoritativeChatEngine.isSchoolChatGroupMember(session, conv.tenantId) || tenant !== conv.tenantId) {
        throw new Error('Forbidden: School Chat Group is restricted strictly to School Admin and Teachers of this school.');
      }

      const refreshedConv = this.ensureSchoolChatGroup(conv.tenantId);
      if (!refreshedConv.participantIds.includes(session.id)) {
        refreshedConv.participantIds = [...refreshedConv.participantIds, session.id];
        refreshedConv.participants = [
          ...refreshedConv.participants,
          {
            id: session.id,
            fullName: session.fullName,
            role: session.role,
            tenantId: conv.tenantId,
            avatar: ROLE_AVATAR_MAP[session.role] || '👤',
          },
        ];
      }

      const groupMsg: ChatMessage = {
        id: msgId,
        conversationId,
        tenantId: conv.tenantId,
        senderId: session.id,
        senderName: session.fullName,
        senderRole: session.role,
        recipientId: refreshedConv.id,
        recipientName: refreshedConv.groupName || 'School Chat Group',
        recipientRole: 'school_admin',
        text: payload.text,
        type: messageType,
        caption: payload.caption,
        mediaUrl: payload.mediaUrl,
        mediaName: payload.mediaName,
        mediaSize: payload.mediaSize,
        duration: payload.duration,
        waveform: payload.waveform,
        timestamp: nowTime,
        createdAt: nowIso,
        status: 'delivered',
        replyTo: payload.replyTo,
        isForwarded: payload.isForwarded,
        reactions: [],
        deletedForUserIds: [],
        starredByUserIds: [],
      };

      const msgList = this.messages.get(conversationId) || [];
      msgList.push(groupMsg);
      this.messages.set(conversationId, msgList);

      const previewFallback =
        messageType === 'image'
          ? '📷 Photo'
          : messageType === 'video'
          ? '🎥 Video'
          : messageType === 'voice'
          ? `🎤 Voice message (${payload.duration || '0:05'})`
          : messageType === 'document'
          ? `📄 ${payload.mediaName || 'Document'}`
          : 'Message';

      const nextUnread: Record<string, number> = { ...(refreshedConv.unreadByUser || {}) };
      for (const pid of refreshedConv.participantIds) {
        if (pid === session.id) {
          nextUnread[pid] = 0;
        } else {
          nextUnread[pid] = (nextUnread[pid] ?? 0) + 1;
        }
      }

      refreshedConv.updatedAt = nowIso;
      refreshedConv.typingByUser = { ...(refreshedConv.typingByUser || {}), [session.id]: 0 };
      refreshedConv.unreadByUser = nextUnread;
      refreshedConv.unreadCount = 0;
      refreshedConv.lastMessage = {
        id: groupMsg.id,
        senderId: groupMsg.senderId,
        senderName: groupMsg.senderName,
        senderRole: groupMsg.senderRole,
        text: groupMsg.text || groupMsg.caption || previewFallback,
        type: groupMsg.type,
        timestamp: groupMsg.timestamp,
        status: groupMsg.status,
      };
      this.conversations.set(conversationId, refreshedConv);
      this.emitChange();

      await this.auditEngine.logEvent(
        conv.tenantId,
        { id: session.id, name: session.fullName, role: session.role },
        'CHAT_GROUP_MESSAGE_SENT',
        'chat',
        msgId,
        `School Chat Group message sent by ${session.role} (${session.fullName}) in ${refreshedConv.id}`,
        'info'
      );

      return groupMsg;
    }

    if (!conv.participantIds.includes(session.id)) {
      throw new Error('Forbidden: You are not authorized to send messages in this conversation.');
    }

    if (!this.hasTenantMembership(session, tenant) || !this.hasTenantMembership(session, conv.tenantId)) {
      throw new Error(`Forbidden: Active tenant membership required for '${tenant}'.`);
    }

    const recipient = conv.participants.find((p) => p.id !== session.id);
    if (!recipient) {
      throw new Error('Invalid conversation: Recipient missing.');
    }

    const validation = this.validateCommunication(
      { id: session.id, role: session.role, tenantId: tenant, allowedTenantIds: session.allowedTenantIds },
      { id: recipient.id, role: recipient.role, tenantId: recipient.tenantId }
    );

    if (!validation.allowed) {
      throw new Error(validation.reason);
    }

    const message: ChatMessage = {
      id: msgId,
      conversationId,
      tenantId: tenant,
      senderId: session.id,
      senderName: session.fullName,
      senderRole: session.role,
      recipientId: recipient.id,
      recipientName: recipient.fullName,
      recipientRole: recipient.role,
      text: payload.text,
      type: messageType,
      caption: payload.caption,
      mediaUrl: payload.mediaUrl,
      mediaName: payload.mediaName,
      mediaSize: payload.mediaSize,
      duration: payload.duration,
      waveform: payload.waveform,
      timestamp: nowTime,
      createdAt: nowIso,
      status: 'delivered',
      replyTo: payload.replyTo,
      isForwarded: payload.isForwarded,
      reactions: [],
      deletedForUserIds: [],
      starredByUserIds: [],
    };

    const msgList = this.messages.get(conversationId) || [];
    msgList.push(message);
    this.messages.set(conversationId, msgList);

    const previewFallback =
      messageType === 'image'
        ? '📷 Photo'
        : messageType === 'video'
        ? '🎥 Video'
        : messageType === 'voice'
        ? `🎤 Voice message (${payload.duration || '0:05'})`
        : messageType === 'document'
        ? `📄 ${payload.mediaName || 'Document'}`
        : 'Message';

    conv.updatedAt = nowIso;
    conv.typingByUser = { ...(conv.typingByUser || {}), [session.id]: 0 };
    conv.unreadByUser = {
      ...(conv.unreadByUser || {}),
      [session.id]: 0,
      [recipient.id]: (conv.unreadByUser?.[recipient.id] ?? 0) + 1,
    };
    conv.unreadCount = conv.unreadByUser[recipient.id];
    conv.lastMessage = {
      id: message.id,
      senderId: message.senderId,
      senderName: message.senderName,
      senderRole: message.senderRole,
      text: message.text || message.caption || previewFallback,
      type: message.type,
      timestamp: message.timestamp,
      status: message.status,
    };
    this.conversations.set(conversationId, conv);
    this.emitChange();

    await this.auditEngine.logEvent(
      tenant,
      { id: session.id, name: session.fullName, role: session.role },
      'CHAT_MESSAGE_SENT',
      'chat',
      msgId,
      `Chat message sent from ${session.role} (${session.fullName}) to ${recipient.role} (${recipient.fullName}) in ${conv.id}`,
      'info'
    );

    return message;
  }

  public async editMessage(
    conversationId: string,
    messageId: string,
    newText: string,
    session: UserSession
  ): Promise<ChatMessage | null> {
    if (!session || session.role === 'student') {
      throw new Error('Forbidden: Unauthorized message edit.');
    }
    const conv = this.conversations.get(conversationId);
    if (!conv || !this.canAccessConversation(conv, session)) {
      throw new Error('Forbidden: Unauthorized conversation access.');
    }
    const msgs = this.messages.get(conversationId);
    if (!msgs) return null;

    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) return null;

    const target = msgs[idx];
    if (target.senderId !== session.id) {
      throw new Error('Forbidden: You can only edit your own messages.');
    }
    if (target.isDeletedForEveryone) {
      throw new Error('Cannot edit a deleted message.');
    }

    const updated: ChatMessage = {
      ...target,
      text: newText.trim(),
      isEdited: true,
      editedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    msgs[idx] = updated;
    this.messages.set(conversationId, msgs);

    if (conv.lastMessage?.id === messageId) {
      conv.lastMessage = { ...conv.lastMessage, text: updated.text || '' };
      this.conversations.set(conversationId, conv);
    }

    this.emitChange();
    return updated;
  }

  public async deleteMessage(
    conversationId: string,
    messageId: string,
    session: UserSession,
    mode: 'for_me' | 'for_everyone' = 'for_everyone'
  ): Promise<boolean> {
    if (!session || session.role === 'student') return false;
    const conv = this.conversations.get(conversationId);
    if (!conv || !this.canAccessConversation(conv, session)) {
      return false;
    }
    const msgs = this.messages.get(conversationId);
    if (!msgs) return false;

    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) return false;

    const targetMsg = msgs[idx];

    if (mode === 'for_me') {
      const deletedIds = new Set(targetMsg.deletedForUserIds || []);
      deletedIds.add(session.id);
      msgs[idx] = { ...targetMsg, deletedForUserIds: Array.from(deletedIds) };
      this.messages.set(conversationId, msgs);
      this.emitChange();
      return true;
    }

    if (targetMsg.senderId !== session.id && session.role !== 'school_admin' && session.role !== 'super_admin') {
      throw new Error('Forbidden: You can only delete messages sent by you for everyone.');
    }

    msgs[idx] = {
      ...targetMsg,
      text: 'This message was deleted',
      caption: undefined,
      mediaUrl: undefined,
      mediaName: undefined,
      type: 'text',
      isDeletedForEveryone: true,
    };
    this.messages.set(conversationId, msgs);

    if (conv.lastMessage?.id === messageId) {
      conv.lastMessage = {
        ...conv.lastMessage,
        text: 'This message was deleted',
        type: 'text',
      };
      this.conversations.set(conversationId, conv);
    }

    this.emitChange();
    return true;
  }

  public toggleReaction(
    conversationId: string,
    messageId: string,
    emoji: string,
    session: UserSession
  ): ChatMessage | null {
    if (!session || session.role === 'student') return null;
    const conv = this.conversations.get(conversationId);
    if (!conv || !this.canAccessConversation(conv, session)) {
      return null;
    }
    const msgs = this.messages.get(conversationId);
    if (!msgs) return null;

    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) return null;

    const msg = msgs[idx];
    const currentReactions = [...(msg.reactions || [])];
    const existingIdx = currentReactions.findIndex((r) => r.emoji === emoji);

    if (existingIdx >= 0) {
      const existing = currentReactions[existingIdx];
      const userIds = new Set(existing.userIds || []);
      if (userIds.has(session.id)) {
        userIds.delete(session.id);
      } else {
        userIds.add(session.id);
      }
      if (userIds.size === 0) {
        currentReactions.splice(existingIdx, 1);
      } else {
        currentReactions[existingIdx] = {
          emoji,
          count: userIds.size,
          userIds: Array.from(userIds),
          byMe: userIds.has(session.id),
        };
      }
    } else {
      currentReactions.push({
        emoji,
        count: 1,
        userIds: [session.id],
        byMe: true,
      });
    }

    msgs[idx] = { ...msg, reactions: currentReactions };
    this.messages.set(conversationId, msgs);
    this.emitChange();
    return msgs[idx];
  }

  public toggleStarMessage(
    conversationId: string,
    messageId: string,
    session: UserSession
  ): boolean {
    if (!session || session.role === 'student') return false;
    const conv = this.conversations.get(conversationId);
    if (!conv || !this.canAccessConversation(conv, session)) {
      return false;
    }
    const msgs = this.messages.get(conversationId);
    if (!msgs) return false;
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) return false;

    const starred = new Set(msgs[idx].starredByUserIds || []);
    const isNowStarred = !starred.has(session.id);
    if (isNowStarred) starred.add(session.id);
    else starred.delete(session.id);

    msgs[idx] = { ...msgs[idx], starredByUserIds: Array.from(starred) };
    this.messages.set(conversationId, msgs);
    this.emitChange();
    return isNowStarred;
  }

  public async forwardMessage(
    sourceConversationId: string,
    messageId: string,
    targetContact: ChatContact,
    session: UserSession,
    activeTenantId?: TenantId
  ): Promise<ChatMessage> {
    const sourceMsgs = this.getMessages(sourceConversationId, session);
    const original = sourceMsgs.find((m) => m.id === messageId);
    if (!original || original.isDeletedForEveryone) {
      throw new Error('Cannot forward unavailable or deleted message.');
    }

    const targetConv = this.createOrGetConversation(session, targetContact, activeTenantId);
    return this.sendMessage(
      targetConv.id,
      session,
      {
        text: original.text,
        type: original.type,
        caption: original.caption,
        mediaUrl: original.mediaUrl,
        mediaName: original.mediaName,
        mediaSize: original.mediaSize,
        duration: original.duration,
        waveform: original.waveform,
        isForwarded: true,
      },
      activeTenantId
    );
  }

  public search(
    query: string,
    session: UserSession | null,
    activeTenantId?: TenantId
  ): {
    contacts: ChatContact[];
    conversations: ChatConversation[];
    messages: ChatMessage[];
  } {
    if (!session || !query.trim()) {
      return { contacts: [], conversations: [], messages: [] };
    }

    const q = query.toLowerCase();

    const eligibleContacts = this.getEligibleContacts(session, activeTenantId);
    const matchedContacts = eligibleContacts.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        c.tenantName.toLowerCase().includes(q)
    );

    const userConversations = this.getConversationsForUser(session, activeTenantId);
    const matchedConversations = userConversations.filter((conv) => {
      if (conv.type === 'group') {
        return (
          conv.groupName?.toLowerCase().includes(q) ||
          conv.lastMessage?.text.toLowerCase().includes(q)
        );
      }
      const other = conv.participants.find((p) => p.id !== session.id);
      return (
        other?.fullName.toLowerCase().includes(q) ||
        conv.lastMessage?.text.toLowerCase().includes(q)
      );
    });

    const matchedMessages: ChatMessage[] = [];
    for (const conv of userConversations) {
      const convMsgs = this.getMessages(conv.id, session);
      for (const m of convMsgs) {
        if (m.text && m.text.toLowerCase().includes(q)) {
          matchedMessages.push(m);
        }
      }
    }

    return {
      contacts: matchedContacts,
      conversations: matchedConversations,
      messages: matchedMessages,
    };
  }

  // ============================================================================
  // 5. INITIAL AUTHORIZED SEED DATA ACROSS ALL RESPONSIBLE ROLE CHANNELS
  // ============================================================================

  private seedAuthorizedConversations(): void {
    const seedPairs: Array<{
      id: string;
      tenantId: string;
      p1: { id: string; fullName: string; role: UserRole; tenantId: string; avatar: string };
      p2: { id: string; fullName: string; role: UserRole; tenantId: string; avatar: string };
      createdAt: string;
      updatedAt: string;
      msgs: Array<{
        id: string;
        from: 'p1' | 'p2';
        text: string;
        timestamp: string;
        createdAt: string;
        status: 'sent' | 'delivered' | 'read';
      }>;
    }> = [
      {
        id: 'conv-usr-dev-schooladmin-usr-dev-superadmin',
        tenantId: 'apex-high',
        p1: { id: 'usr-dev-superadmin', fullName: 'Global System Super Admin', role: 'super_admin', tenantId: 'apex-high', avatar: '🛡️' },
        p2: { id: 'usr-dev-schooladmin', fullName: 'Dr. Evelyn Vance', role: 'school_admin', tenantId: 'apex-high', avatar: '👩‍🏫' },
        createdAt: '2026-11-12T08:00:00Z',
        updatedAt: '2026-11-13T09:32:00Z',
        msgs: [
          {
            id: 'msg-seed-001',
            from: 'p1',
            text: 'Good morning Dr. Vance. Please confirm Term 1 broadsheet compilation across all Apex High classes.',
            timestamp: '09:15 AM',
            createdAt: '2026-11-13T09:15:00Z',
            status: 'read',
          },
          {
            id: 'msg-seed-002',
            from: 'p2',
            text: 'Confirmed, Super Admin. All Term 1 broadsheets and GPA transcripts have been compiled and verified.',
            timestamp: '09:32 AM',
            createdAt: '2026-11-13T09:32:00Z',
            status: 'read',
          },
        ],
      },
      {
        id: 'conv-usr-dev-schooladmin-usr-dev-teacher',
        tenantId: 'apex-high',
        p1: { id: 'usr-dev-schooladmin', fullName: 'Dr. Evelyn Vance', role: 'school_admin', tenantId: 'apex-high', avatar: '👩‍🏫' },
        p2: { id: 'usr-dev-teacher', fullName: 'Dr. Sarah Al-Hassan', role: 'teacher', tenantId: 'apex-high', avatar: '🔬' },
        createdAt: '2026-11-12T09:00:00Z',
        updatedAt: '2026-11-13T10:45:00Z',
        msgs: [
          {
            id: 'msg-seed-101',
            from: 'p1',
            text: 'Dr. Sarah, please finalize the SS2 Physics laboratory practical timetable before Friday.',
            timestamp: '10:30 AM',
            createdAt: '2026-11-13T10:30:00Z',
            status: 'read',
          },
          {
            id: 'msg-seed-102',
            from: 'p2',
            text: 'Yes Dr. Vance, SS2 Physics lab preparations are ready and uploaded to the academic schedule.',
            timestamp: '10:45 AM',
            createdAt: '2026-11-13T10:45:00Z',
            status: 'read',
          },
        ],
      },
      {
        id: 'conv-usr-dev-headteacher-usr-dev-teacher',
        tenantId: 'apex-high',
        p1: { id: 'usr-dev-headteacher', fullName: 'Marcus Thorne', role: 'head_teacher', tenantId: 'apex-high', avatar: '📘' },
        p2: { id: 'usr-dev-teacher', fullName: 'Dr. Sarah Al-Hassan', role: 'teacher', tenantId: 'apex-high', avatar: '🔬' },
        createdAt: '2026-11-12T13:00:00Z',
        updatedAt: '2026-11-13T08:50:00Z',
        msgs: [
          {
            id: 'msg-seed-401',
            from: 'p1',
            text: 'Please share the updated STEM scheme of work for the midterm academic review.',
            timestamp: '08:50 AM',
            createdAt: '2026-11-13T08:50:00Z',
            status: 'read',
          },
        ],
      },
      {
        id: 'conv-usr-dev-registrar-usr-dev-schooladmin',
        tenantId: 'apex-high',
        p1: { id: 'usr-dev-schooladmin', fullName: 'Dr. Evelyn Vance', role: 'school_admin', tenantId: 'apex-high', avatar: '👩‍🏫' },
        p2: { id: 'usr-dev-registrar', fullName: 'David Keller', role: 'registrar', tenantId: 'apex-high', avatar: '📋' },
        createdAt: '2026-11-12T14:00:00Z',
        updatedAt: '2026-11-13T09:10:00Z',
        msgs: [
          {
            id: 'msg-seed-501',
            from: 'p2',
            text: 'All new transfer admission files for Term 1 have been indexed and issued admission numbers.',
            timestamp: '09:10 AM',
            createdAt: '2026-11-13T09:10:00Z',
            status: 'read',
          },
        ],
      },
    ];

    for (const pair of seedPairs) {
      const chatMessages: ChatMessage[] = pair.msgs.map((m) => {
        const sender = m.from === 'p1' ? pair.p1 : pair.p2;
        const recipient = m.from === 'p1' ? pair.p2 : pair.p1;
        return {
          id: m.id,
          conversationId: pair.id,
          tenantId: pair.tenantId,
          senderId: sender.id,
          senderName: sender.fullName,
          senderRole: sender.role,
          recipientId: recipient.id,
          recipientName: recipient.fullName,
          recipientRole: recipient.role,
          text: m.text,
          type: 'text',
          timestamp: m.timestamp,
          createdAt: m.createdAt,
          status: m.status,
          reactions: [],
          deletedForUserIds: [],
          starredByUserIds: [],
        };
      });

      const last = chatMessages[chatMessages.length - 1];
      const conv: ChatConversation = {
        id: pair.id,
        tenantId: pair.tenantId,
        type: 'direct',
        participantIds: [pair.p1.id, pair.p2.id],
        participants: [pair.p1, pair.p2],
        unreadCount: 0,
        unreadByUser: { [pair.p1.id]: 0, [pair.p2.id]: 0 },
        pinnedByUser: {},
        mutedByUser: {},
        typingByUser: {},
        clearedAtByUser: {},
        createdAt: pair.createdAt,
        updatedAt: pair.updatedAt,
        lastMessage: last
          ? {
              id: last.id,
              senderId: last.senderId,
              senderName: last.senderName,
              senderRole: last.senderRole,
              text: last.text || '',
              type: last.type,
              timestamp: last.timestamp,
              status: last.status,
            }
          : undefined,
      };

      this.conversations.set(pair.id, conv);
      this.messages.set(pair.id, chatMessages);
    }

    // Seed official School Chat Group for Apex Academy High (School Admin & Teachers ONLY)
    const apexGroup = this.ensureSchoolChatGroup('apex-high');
    const welcomeMsg: ChatMessage = {
      id: 'msg-group-seed-001',
      conversationId: apexGroup.id,
      tenantId: 'apex-high',
      senderId: 'usr-dev-schooladmin',
      senderName: 'Dr. Evelyn Vance',
      senderRole: 'school_admin',
      recipientId: apexGroup.id,
      recipientName: apexGroup.groupName || 'Apex Academy High · School Chat Group',
      recipientRole: 'school_admin',
      text: 'Welcome to the Apex Academy School Chat Group. This private staff channel connects School Admin and Teachers only.',
      type: 'text',
      timestamp: '08:30 AM',
      createdAt: '2026-11-13T08:30:00Z',
      status: 'delivered',
      reactions: [],
      deletedForUserIds: [],
      starredByUserIds: [],
    };
    this.messages.set(apexGroup.id, [welcomeMsg]);
    apexGroup.updatedAt = welcomeMsg.createdAt!;
    apexGroup.lastMessage = {
      id: welcomeMsg.id,
      senderId: welcomeMsg.senderId,
      senderName: welcomeMsg.senderName,
      senderRole: welcomeMsg.senderRole,
      text: welcomeMsg.text!,
      type: 'text',
      timestamp: welcomeMsg.timestamp,
      status: 'delivered',
    };
    this.conversations.set(apexGroup.id, apexGroup);
  }
}

export const chatEngine = AuthoritativeChatEngine.getInstance();
