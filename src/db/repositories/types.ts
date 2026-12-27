/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Repository Interfaces for Centralized Data Access
 * Strict school_id enforcement on all write and read queries.
 */

export interface RepositoryContext {
  schoolId: string;
  userId?: string;
  userRole?: string;
}

export interface StudentEntity {
  id: string;
  schoolId: string;
  admissionNumber: string;
  nationalIdNumber?: string;
  fullName: string;
  gender: 'Female' | 'Male' | 'Other';
  dateOfBirth: string;
  status: 'active' | 'graduated' | 'transferred' | 'suspended';
  enrolledDate: string;
  graduatedDate?: string;
}

export interface TeacherEntity {
  id: string;
  schoolId: string;
  staffId: string;
  fullName: string;
  email: string;
  phone: string;
  specialization: string;
  status: 'active' | 'on_leave' | 'terminated';
  hiredDate: string;
}

export interface PaymentEntity {
  id: string;
  schoolId: string;
  studentId: string;
  academicTermId: string;
  amount: number;
  paymentDate: string;
  paymentMethod: 'Bank Transfer' | 'Cash' | 'Mobile Money' | 'POS';
  referenceNumber: string;
  purpose: 'Tuition' | 'Uniform' | 'Books' | 'Examination' | 'Transport';
  recordedBy: string;
  receiptNumber: string;
  isReversed?: boolean;
}

export interface AcademicTermEntity {
  id: string;
  schoolId: string;
  sessionId: string;
  name: string;
  startDate: string;
  endDate: string;
  instructionalDays: number;
  isCurrent: boolean;
  status: string;
}

export interface AuthUserEntity {
  id: string;
  schoolId: string;
  username: string;
  email: string;
  fullName: string;
  roleId: string;
  isActive: boolean;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthCredentialEntity {
  id: string;
  userId: string;
  passwordHash: string;
  salt: string;
  algorithm: string;
  failedAttempts: number;
  lockedUntil?: string;
  lastLoginAt?: string;
}

export interface UserSessionEntity {
  id: string;
  userId: string;
  schoolId: string;
  sessionToken: string;
  ipAddress?: string;
  userAgent?: string;
  expiresAt: string;
  createdAt: string;
}

export interface UserTenantEntity {
  id: string;
  userId: string;
  schoolId: string;
  roleId: string;
  isPrimary: boolean;
  createdAt: string;
}

