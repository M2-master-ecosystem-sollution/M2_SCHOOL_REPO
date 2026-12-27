/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools - Cross-Device Firestore Cloud Sync Engine
 * Syncs verified user profile, students, fee ledger, daily attendance,
 * and receipt dispatch logs across devices via Enterprise Firestore.
 */

import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { StudentRecord } from './types';
import { StudentFeeRecord } from './fee-engine';
import { DailyAttendanceEntry } from './attendance-engine';

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const s = String(val ?? fallback).trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function sanitizeId(val: string, maxLen = 64): string {
  const clean = val.replace(/[^a-zA-Z0-9_-]/g, '-');
  return clean.slice(0, maxLen) || 'default-id';
}

export class FirebaseCloudSync {
  private static instance: FirebaseCloudSync | null = null;

  private constructor() {}

  public static getInstance(): FirebaseCloudSync {
    if (!FirebaseCloudSync.instance) {
      FirebaseCloudSync.instance = new FirebaseCloudSync();
    }
    return FirebaseCloudSync.instance;
  }

  private getVerifiedUid(): string | null {
    const u = auth.currentUser;
    if (!u || !u.emailVerified) return null;
    return u.uid;
  }

  public async syncUserProfile(params: {
    displayName: string;
    role: string;
    tenantId: string;
    email?: string;
    phone?: string;
    photoUrl?: string;
  }): Promise<void> {
    const uid = this.getVerifiedUid();
    if (!uid) return;

    const validRoles = [
      'school_admin',
      'head_teacher',
      'teacher',
      'bursar',
      'registrar',
      'clerk',
      'school_oos',
      'student',
    ];
    const safeRole = validRoles.includes(params.role) ? params.role : 'school_admin';
    const userPath = `users/${uid}`;

    try {
      const ref = doc(db, 'users', uid);
      const existing = await getDoc(ref);
      const payload: Record<string, unknown> = {
        uid,
        displayName: clampString(params.displayName, 120, 'M2 User'),
        role: existing.exists() ? existing.data().role : safeRole,
        tenantId: sanitizeId(params.tenantId, 64),
        updatedAt: serverTimestamp(),
      };
      if (params.photoUrl) {
        payload.photoUrl = clampString(params.photoUrl, 500);
      }
      if (!existing.exists()) {
        payload.createdAt = serverTimestamp();
        await setDoc(ref, payload);
      } else {
        payload.createdAt = existing.data().createdAt;
        await setDoc(ref, payload, { merge: true });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }

    if (params.email) {
      const privatePath = `users/${uid}/private/info`;
      try {
        const privRef = doc(db, 'users', uid, 'private', 'info');
        const privData: Record<string, unknown> = {
          uid,
          email: clampString(params.email, 160),
          updatedAt: serverTimestamp(),
        };
        if (params.phone) {
          privData.phone = clampString(params.phone, 32);
        }
        await setDoc(privRef, privData, { merge: true });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, privatePath);
      }
    }
  }

  public async ensureSchoolRoot(tenantId: string, schoolName: string): Promise<void> {
    const uid = this.getVerifiedUid();
    if (!uid) return;
    const safeSchoolId = sanitizeId(tenantId, 64);
    const schoolPath = `schools/${safeSchoolId}`;
    try {
      const ref = doc(db, 'schools', safeSchoolId);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          schoolId: safeSchoolId,
          name: clampString(schoolName, 120, 'M2 School'),
          ownerUid: uid,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, schoolPath);
    }
  }

  public async pushStudent(tenantId: string, schoolName: string, student: StudentRecord): Promise<void> {
    const uid = this.getVerifiedUid();
    if (!uid) return;
    const safeSchoolId = sanitizeId(tenantId, 64);
    const safeStuId = sanitizeId(student.id, 64);
    await this.ensureSchoolRoot(safeSchoolId, schoolName);

    const path = `schools/${safeSchoolId}/students/${safeStuId}`;
    try {
      const ref = doc(db, 'schools', safeSchoolId, 'students', safeStuId);
      const snap = await getDoc(ref);
      const allowedStatus = ['active', 'graduated', 'transferred', 'suspended', 'withdrawn'];
      const payload = {
        id: safeStuId,
        tenantId: safeSchoolId,
        ownerUid: snap.exists() ? snap.data().ownerUid : uid,
        admissionNumber: clampString(student.admissionNumber, 40, safeStuId),
        fullName: clampString(student.fullName, 120, 'Student'),
        gradeLevel: clampString(student.gradeLevel, 40, 'Class 1'),
        stream: clampString(student.stream, 20, 'A'),
        status: allowedStatus.includes(student.status) ? student.status : 'active',
        createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async pushFeeRecord(
    tenantId: string,
    schoolName: string,
    record: StudentFeeRecord,
    gateway?: string
  ): Promise<void> {
    const uid = this.getVerifiedUid();
    if (!uid) return;
    const safeSchoolId = sanitizeId(tenantId, 64);
    const safeFeeId = sanitizeId(record.id, 80);
    await this.ensureSchoolRoot(safeSchoolId, schoolName);

    const path = `schools/${safeSchoolId}/fees/${safeFeeId}`;
    try {
      const ref = doc(db, 'schools', safeSchoolId, 'fees', safeFeeId);
      const snap = await getDoc(ref);
      const payload: Record<string, unknown> = {
        id: safeFeeId,
        tenantId: safeSchoolId,
        ownerUid: snap.exists() ? snap.data().ownerUid : uid,
        studentId: sanitizeId(record.studentId, 64),
        studentName: clampString(record.studentName, 120, 'Student'),
        totalSchoolFees: Math.max(0, Number(record.totalSchoolFees || 0)),
        amountPaid: Math.max(0, Number(record.amountPaid || 0)),
        paymentStatus: record.paymentStatus,
        isVerified: Boolean(record.isVerified),
        createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (gateway) payload.gateway = clampString(gateway, 32);
      if (record.receiptNumber) payload.receiptNumber = clampString(record.receiptNumber, 64);
      if (record.referenceNumber) payload.referenceNumber = clampString(record.referenceNumber, 80);

      await setDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async pushAttendanceEntry(
    tenantId: string,
    schoolName: string,
    entry: DailyAttendanceEntry
  ): Promise<void> {
    const uid = this.getVerifiedUid();
    if (!uid) return;
    const safeSchoolId = sanitizeId(tenantId, 64);
    const safeEntryId = sanitizeId(entry.id, 80);
    await this.ensureSchoolRoot(safeSchoolId, schoolName);

    const path = `schools/${safeSchoolId}/attendance/${safeEntryId}`;
    try {
      const ref = doc(db, 'schools', safeSchoolId, 'attendance', safeEntryId);
      const snap = await getDoc(ref);
      const payload: Record<string, unknown> = {
        id: safeEntryId,
        tenantId: safeSchoolId,
        ownerUid: snap.exists() ? snap.data().ownerUid : uid,
        studentId: sanitizeId(entry.studentId, 64),
        classLevel: clampString(entry.classLevel, 40, 'Class 1'),
        date: clampString(entry.date, 10, new Date().toISOString().slice(0, 10)),
        status: entry.status,
        createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (entry.note) payload.note = clampString(entry.note, 120);

      await setDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public async pushNotificationLog(
    tenantId: string,
    schoolName: string,
    entry: {
      id: string;
      channel: 'whatsapp' | 'sms' | 'email';
      recipientLabel: string;
      subject: string;
      deliveryStatus: 'sent' | 'queued' | 'manual_link' | 'failed';
    }
  ): Promise<void> {
    const uid = this.getVerifiedUid();
    if (!uid) return;
    const safeSchoolId = sanitizeId(tenantId, 64);
    const safeLogId = sanitizeId(entry.id, 80);
    await this.ensureSchoolRoot(safeSchoolId, schoolName);

    const path = `schools/${safeSchoolId}/notifications/${safeLogId}`;
    try {
      const ref = doc(db, 'schools', safeSchoolId, 'notifications', safeLogId);
      await setDoc(ref, {
        id: safeLogId,
        tenantId: safeSchoolId,
        ownerUid: uid,
        channel: entry.channel,
        recipientLabel: clampString(entry.recipientLabel, 120, 'Recipient'),
        subject: clampString(entry.subject, 160, 'M2 School Notification'),
        deliveryStatus: entry.deliveryStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  public subscribeTenantCollections(
    tenantId: string,
    callbacks: {
      onStudents?: (docs: Array<Record<string, unknown>>) => void;
      onFees?: (docs: Array<Record<string, unknown>>) => void;
      onAttendance?: (docs: Array<Record<string, unknown>>) => void;
    }
  ): () => void {
    const uid = this.getVerifiedUid();
    if (!uid) return () => {};
    const safeSchoolId = sanitizeId(tenantId, 64);
    const unsubs: Array<() => void> = [];

    if (callbacks.onStudents) {
      const path = `schools/${safeSchoolId}/students`;
      const q = query(
        collection(db, 'schools', safeSchoolId, 'students'),
        where('ownerUid', '==', uid),
        limit(50)
      );
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            callbacks.onStudents?.(snap.docs.map((d) => d.data() as Record<string, unknown>));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, path)
        )
      );
    }

    if (callbacks.onFees) {
      const path = `schools/${safeSchoolId}/fees`;
      const q = query(
        collection(db, 'schools', safeSchoolId, 'fees'),
        where('ownerUid', '==', uid),
        limit(50)
      );
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            callbacks.onFees?.(snap.docs.map((d) => d.data() as Record<string, unknown>));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, path)
        )
      );
    }

    if (callbacks.onAttendance) {
      const path = `schools/${safeSchoolId}/attendance`;
      const q = query(
        collection(db, 'schools', safeSchoolId, 'attendance'),
        where('ownerUid', '==', uid),
        limit(50)
      );
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            callbacks.onAttendance?.(snap.docs.map((d) => d.data() as Record<string, unknown>));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, path)
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }
}
