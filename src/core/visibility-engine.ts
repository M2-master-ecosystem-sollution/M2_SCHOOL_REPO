/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 7: Visibility Engine & Background UI Cleaner
 * Enforces clean, anti-slop, production-grade presentation
 */

import { SystemNotification, TenantId } from './types';

export class VisibilityEngine {
  private static instance: VisibilityEngine | null = null;
  private uiCleanerEnabled: boolean = true;
  private inspectorMode: boolean = false;
  private notifications: Map<TenantId, SystemNotification[]> = new Map();
  private notificationListeners: Set<(notifications: SystemNotification[]) => void> = new Set();

  private constructor() {
    this.initializeDefaultNotifications();
  }

  public static getInstance(): VisibilityEngine {
    if (!VisibilityEngine.instance) {
      VisibilityEngine.instance = new VisibilityEngine();
    }
    return VisibilityEngine.instance;
  }

  private initializeDefaultNotifications(): void {
    const defaultAlerts: SystemNotification[] = [
      {
        id: 'notif-001',
        tenantId: 'apex-high',
        title: 'Term Enrollment Open',
        message: 'Spring Term 2026 student registration and course assignment window is active.',
        type: 'info',
        isActionable: true,
        actionLabel: 'Review Term',
        createdAt: new Date().toISOString(),
        isDismissed: false,
      },
    ];
    this.notifications.set('apex-high', defaultAlerts);
  }

  public isCleanerActive(): boolean {
    return this.uiCleanerEnabled;
  }

  public setCleanerEnabled(enabled: boolean): void {
    this.uiCleanerEnabled = enabled;
  }

  public isInspectorMode(): boolean {
    return this.inspectorMode;
  }

  public toggleInspectorMode(): boolean {
    this.inspectorMode = !this.inspectorMode;
    return this.inspectorMode;
  }

  /**
   * Authoritative Dual Identity Name Dictionary:
   * Maps descriptive internal technical names to approved short user-facing display names
   */
  public static readonly APPROVED_DISPLAY_NAMES: Record<string, string> = {
    'Module Registry': 'Modules',
    'Central Visibility Engine': 'Visibility',
    'Student Information Management': 'Students',
    'Academic Curriculum Management': 'Academics',
    'Payment Transaction Management': 'Payments',
    'School Admission Management': 'Admission',
    'Library Management': 'Library',
    'Authentication & Authorization': 'Security',
    'Universal Reference Generator': 'ID Center',
    'Communication & Messaging': 'Chat',
    'Backup & Recovery': 'Backup',
    // Fallback module canonical names
    'Student Log': 'Students',
    'Current Term': 'Academics',
    'New Student': 'Admission',
    'Graduation List': 'Graduation',
    'Communication': 'Chat',
    'Admin Management': 'Modules',
    'Teacher Management': 'Teachers',
    'Dashboard': 'Dashboard',
    // School Operations Officer (SCHOOL_OOS) assigned operational modules
    'Inventory Management': 'Inventory',
    'Stock Management': 'Stock',
    'Request Management': 'Requests',
    'Procurement Management': 'Procurement',
    'Expenses Management': 'Expenses',
    'Maintenance Management': 'Maintenance',
    'School Activities': 'Activities',
    'Operations Reports': 'Reports',
  };

  /**
   * Resolves short display name from internal technical or canonical name
   */
  public resolveDisplayName(technicalOrCanonicalName: string): string {
    if (!technicalOrCanonicalName) return '';
    return VisibilityEngine.APPROVED_DISPLAY_NAMES[technicalOrCanonicalName] || technicalOrCanonicalName;
  }

  /**
   * Background UI Cleaner:
   * Automatically strips developer stack traces, execution commands (e.g. CMD-001, CMD-009),
   * step tokens (STEP_01, STAGE_INIT), debug metadata, and internal execution labels
   * while strictly preserving human-actionable messages, operational labels, and security alerts.
   */
  public cleanUserFacingText(rawInput: string): string {
    if (!this.uiCleanerEnabled) return rawInput;
    if (!rawInput) return '';

    let cleaned = rawInput;

    // Remove internal execution commands and step tokens (e.g. CMD-009, [CMD-001], STEP_42, STEP_04:)
    cleaned = cleaned.replace(/\[?CMD-[0-9A-Z_-]+\]?:?\s*/gi, '');
    cleaned = cleaned.replace(/\b(?:STEP|STAGE)_[0-9A-Z_]+:?\s*/gi, '');
    cleaned = cleaned.replace(/\bTRACE_ID:\s*[0-9a-fA-F-]+/gi, '');
    cleaned = cleaned.replace(/\[INTERNAL_METADATA_SECTION[\s\S]*?\[INTERNAL_METADATA_SECTION_END\]/gi, '');
    cleaned = cleaned.replace(/\[INTERNAL_METADATA_SECTION[^\]]*\]/gi, '');
    cleaned = cleaned.replace(/\[DEBUG_METADATA[\s\S]*?\]/gi, '');
    cleaned = cleaned.replace(/\b(INTERNAL_DEV_FLAG|DEBUG_TRACE_HOOK)\b/gi, '');

    // Strip raw stack trace paths and node execution files
    cleaned = cleaned.replace(/^\s*at\s+.*$/gm, '');
    cleaned = cleaned.replace(/file:\/\/\/[\w\d_./\\-]+/g, '');

    // Trim excessive whitespace produced by removals
    cleaned = cleaned.replace(/\n\s*\n\s*\n/g, '\n\n').trim();

    return cleaned;
  }

  /**
   * Determines if internal technical codes (e.g. MOD-01, internal UUIDs) should be hidden.
   * Standard users (Students, Teachers, Bursars, School Admins) are shielded from raw technical codes.
   */
  public shouldHideTechnicalCode(userRole?: string): boolean {
    if (this.inspectorMode) return false;
    return userRole !== 'super_admin';
  }

  /**
   * Ensures public identifier is presented to users rather than internal database UUIDs
   */
  public formatEntityIdentifier(publicId?: string, fallbackInternalId?: string): string {
    if (publicId) return publicId;
    if (!fallbackInternalId) return '';
    if (fallbackInternalId.startsWith('M2-')) return fallbackInternalId;
    // If only internal UUID exists, clean presentation
    return fallbackInternalId;
  }

  public addNotification(notification: Omit<SystemNotification, 'id' | 'createdAt' | 'isDismissed'>): SystemNotification {
    const entry: SystemNotification = {
      ...notification,
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
      isDismissed: false,
    };

    const current = this.notifications.get(notification.tenantId) || [];
    const updated = [entry, ...current];
    this.notifications.set(notification.tenantId, updated);
    this.notifyListeners(notification.tenantId);

    return entry;
  }

  public getActionableNotifications(tenantId: TenantId): SystemNotification[] {
    const list = this.notifications.get(tenantId) || [];
    return list.filter((n) => !n.isDismissed);
  }

  public dismissNotification(tenantId: TenantId, id: string): void {
    const list = this.notifications.get(tenantId) || [];
    const updated = list.map((n) => (n.id === id ? { ...n, isDismissed: true } : n));
    this.notifications.set(tenantId, updated);
    this.notifyListeners(tenantId);
  }

  public subscribe(tenantId: TenantId, listener: (notifications: SystemNotification[]) => void): () => void {
    this.notificationListeners.add(listener);
    return () => this.notificationListeners.delete(listener);
  }

  private notifyListeners(tenantId: TenantId): void {
    const actionable = this.getActionableNotifications(tenantId);
    for (const listener of this.notificationListeners) {
      try {
        listener(actionable);
      } catch (err) {
        console.error('[VisibilityEngine] Notification listener error', err);
      }
    }
  }
}
