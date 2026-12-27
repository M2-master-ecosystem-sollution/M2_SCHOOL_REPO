/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools — Persistent Tenant-Scoped Operations Store
 * Backs MOD-15 through MOD-23 (Parents, Expenses, Payroll, CBT, Timetable,
 * WhatsApp Alerts, Inventory, and Hostel Booking & Receipts).
 * Strictly isolated by tenantId and persisted atomically to disk.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface OpsGuardianLink {
  id: string;
  tenantId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  classLevel: string;
  guardianName: string;
  relationship: string;
  phone: string;
  email?: string;
  address?: string;
  isEmergencyContact: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OpsExpenseRecord {
  id: string;
  reference: string;
  tenantId: string;
  title: string;
  category: 'Utilities' | 'Maintenance' | 'Supplies' | 'Salaries' | 'Academic' | 'Events' | 'Other';
  amount: number;
  vendor: string;
  date: string;
  status: 'approved' | 'pending' | 'rejected';
  paymentMethod: 'Cash' | 'Bank Transfer' | 'POS' | 'Mobile Money';
  notes?: string;
  recordedBy: string;
  recordedById?: string;
  recordedByRole?: string;
  onBehalfOfName?: string;
  department?: string;
  submittedForApprovalAt?: string;
  approvedById?: string;
  approvedByName?: string;
  approvedAt?: string;
  updatedAt?: string;
  createdAt: string;
}

export interface OpsPayrollRecord {
  id: string;
  reference: string;
  tenantId: string;
  staffId: string;
  staffName: string;
  staffUserId?: string;
  roleLabel: string;
  month: string; // e.g., '2026-12'
  basicSalary: number;
  allowances: number;
  deductions: number;
  netPay: number;
  status: 'paid' | 'pending';
  paidAt?: string;
  notes?: string;
  bankName?: string;
  bankAccountNumber?: string;
  paymentDate?: string;
  createdBy: string;
  createdAt: string;
}

export interface OpsPayrollSheetRow {
  id: string;
  staffUserId?: string;
  staffId?: string;
  staffName: string;
  jobTitle: string;
  role: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName?: string;
  salary: string; // Intentionally starts empty ('') until School Admin sets it
  paymentDate: string; // YYYY-MM-DD or ''
  isCustom?: boolean;
  updatedAt: string;
}

export interface OpsLeaveRequest {
  id: string;
  tenantId: string;
  staffUserId: string;
  staffId: string;
  staffName: string;
  leaveType: 'Annual' | 'Sick' | 'Personal' | 'Emergency' | 'Study';
  startDate: string;
  endDate: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
}

export interface OpsCbtQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  marks: number;
}

export interface OpsCbtExam {
  id: string;
  reference: string;
  tenantId: string;
  title: string;
  examKind: 'CBT Exam' | 'Quiz' | 'Homework';
  subject: string;
  classLevel: string;
  durationMinutes: number;
  dueDate: string;
  instructions?: string;
  isPublished: boolean;
  questions: OpsCbtQuestion[];
  totalMarks: number;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

export interface OpsCbtSubmission {
  id: string;
  examId: string;
  tenantId: string;
  studentUserId: string;
  studentId: string;
  studentName: string;
  answers: Record<string, number>;
  score: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  submittedAt: string;
}

export interface OpsTimetableSlot {
  id: string;
  tenantId: string;
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  startTime: string;
  endTime: string;
  classLevel: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  room: string;
  createdBy: string;
  createdAt: string;
}

export interface OpsWhatsAppLog {
  id: string;
  reference: string;
  tenantId: string;
  recipientName: string;
  recipientPhone: string;
  recipientRole: string;
  category: 'Absence Alert' | 'Fee Reminder' | 'Result Published' | 'Announcement' | 'Hostel Receipt' | 'General';
  message: string;
  targetStudentId?: string;
  sentById: string;
  sentByName: string;
  sentByRole: string;
  status: 'prepared' | 'opened';
  createdAt: string;
}

export interface OpsInventoryItem {
  id: string;
  reference: string;
  tenantId: string;
  name: string;
  category: 'Furniture' | 'Electronics' | 'Lab Equipment' | 'Textbooks' | 'Uniforms' | 'Sports' | 'Stationery' | 'Other';
  quantity: number;
  minStock: number;
  unitValue: number;
  condition: 'New' | 'Good' | 'Fair' | 'Needs Repair';
  location: string;
  onBehalfOfName?: string;
  department?: string;
  updatedBy: string;
  updatedByRole?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OpsInventoryLog {
  id: string;
  tenantId: string;
  itemId: string;
  itemName: string;
  action: 'in' | 'out' | 'created' | 'updated';
  quantityDelta: number;
  resultingQuantity: number;
  reason: string;
  onBehalfOfName?: string;
  department?: string;
  actorName: string;
  actorRole?: string;
  createdAt: string;
}

export interface OpsRequestRecord {
  id: string;
  reference: string;
  tenantId: string;
  title: string;
  requestType: 'Supplies' | 'Equipment' | 'Repair' | 'Logistics' | 'Funding' | 'Other';
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  quantity?: number;
  estimatedCost?: number;
  description: string;
  status: 'draft' | 'submitted' | 'approved' | 'fulfilled' | 'rejected';
  onBehalfOfName: string;
  department: string;
  recordedById: string;
  recordedByName: string;
  recordedByRole: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OpsProcurementRecord {
  id: string;
  reference: string;
  tenantId: string;
  itemName: string;
  vendor: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  expectedDate?: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'ordered' | 'received' | 'rejected';
  notes?: string;
  onBehalfOfName?: string;
  department?: string;
  recordedById: string;
  recordedByName: string;
  recordedByRole: string;
  approvedById?: string;
  approvedByName?: string;
  approvedAt?: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OpsMaintenanceRecord {
  id: string;
  reference: string;
  tenantId: string;
  title: string;
  location: string;
  category: 'Electrical' | 'Plumbing' | 'Furniture' | 'IT / Equipment' | 'Building' | 'Grounds' | 'Other';
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  estimatedCost?: number;
  assignedTo?: string;
  status: 'reported' | 'in_progress' | 'pending_approval' | 'approved' | 'rejected' | 'completed';
  description: string;
  onBehalfOfName?: string;
  department?: string;
  recordedById: string;
  recordedByName: string;
  recordedByRole: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OpsSchoolActivity {
  id: string;
  reference: string;
  tenantId: string;
  title: string;
  category: 'Assembly' | 'Sports' | 'Exam Logistics' | 'PTA / Meeting' | 'Ceremony' | 'Facility' | 'Other';
  activityDate: string;
  venue: string;
  status: 'planned' | 'submitted' | 'approved' | 'rejected' | 'in_progress' | 'completed' | 'cancelled';
  estimatedBudget?: number;
  notes?: string;
  onBehalfOfName?: string;
  department?: string;
  recordedById: string;
  recordedByName: string;
  recordedByRole: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OpsSubmittedReport {
  id: string;
  reference: string;
  tenantId: string;
  title: string;
  periodLabel: string;
  notes?: string;
  summary: Record<string, any>;
  status: 'submitted' | 'approved' | 'rejected';
  recordedById: string;
  recordedByName: string;
  recordedByRole: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OpsHostelRoom {
  id: string;
  tenantId: string;
  hostelName: string;
  roomNumber: string;
  gender: 'Male' | 'Female' | 'Mixed';
  capacity: number;
  feePerTerm: number;
  amenities: string;
  status: 'available' | 'maintenance';
  createdAt: string;
}

export interface OpsHostelBooking {
  id: string;
  receiptNumber: string;
  tenantId: string;
  schoolName: string;
  roomId: string;
  hostelName: string;
  roomNumber: string;
  bedNumber: string;
  studentUserId: string;
  studentId: string;
  studentName: string;
  classLevel: string;
  termLabel: string;
  amountDue: number;
  amountPaid: number;
  paymentMethod: 'Bank Transfer' | 'Card' | 'Mobile Money' | 'Cash';
  paymentReference: string;
  paymentStatus: 'paid' | 'pending';
  bookingStatus: 'confirmed' | 'cancelled';
  bookedAt: string;
  paidAt?: string;
}

export interface TenantOpsState {
  guardians: OpsGuardianLink[];
  expenses: OpsExpenseRecord[];
  expenseBudgetMonthly: number;
  payroll: OpsPayrollRecord[];
  payrollSheet?: OpsPayrollSheetRow[];
  leaveRequests: OpsLeaveRequest[];
  cbtExams: OpsCbtExam[];
  cbtSubmissions: OpsCbtSubmission[];
  timetable: OpsTimetableSlot[];
  whatsappLogs: OpsWhatsAppLog[];
  inventory: OpsInventoryItem[];
  inventoryLogs: OpsInventoryLog[];
  hostelRooms: OpsHostelRoom[];
  hostelBookings: OpsHostelBooking[];
  requests?: OpsRequestRecord[];
  procurement?: OpsProcurementRecord[];
  maintenance?: OpsMaintenanceRecord[];
  activities?: OpsSchoolActivity[];
  submittedReports?: OpsSubmittedReport[];
  serialCounters?: Record<string, number>;
}

const STORE_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(STORE_DIR, 'school-ops-store.json');

export function makeOpsRef(prefix: string): string {
  const num = crypto.randomInt(100000, 999999);
  return `M2-${prefix}-${num}`;
}

export function gradeFromPct(pct: number): string {
  if (pct >= 75) return 'A';
  if (pct >= 65) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
}

function emptyTenantState(): TenantOpsState {
  return {
    guardians: [],
    expenses: [],
    expenseBudgetMonthly: 500000,
    payroll: [],
    payrollSheet: [],
    leaveRequests: [],
    cbtExams: [],
    cbtSubmissions: [],
    timetable: [],
    whatsappLogs: [],
    inventory: [],
    inventoryLogs: [],
    hostelRooms: [],
    hostelBookings: [],
    requests: [],
    procurement: [],
    maintenance: [],
    activities: [],
    submittedReports: [],
    serialCounters: {},
  };
}

export class SchoolOperationsStore {
  private static instance: SchoolOperationsStore | null = null;
  private tenants: Record<string, TenantOpsState> = {};

  private constructor() {
    this.loadFromDisk();
  }

  public static getInstance(): SchoolOperationsStore {
    if (!SchoolOperationsStore.instance) {
      SchoolOperationsStore.instance = new SchoolOperationsStore();
    }
    return SchoolOperationsStore.instance;
  }

  private loadFromDisk(): void {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.tenants = parsed;
        }
      }
    } catch (err) {
      console.warn('[SchoolOperationsStore] Failed to load store file, initializing empty state:', err);
      this.tenants = {};
    }
  }

  public save(): void {
    try {
      if (!fs.existsSync(STORE_DIR)) {
        fs.mkdirSync(STORE_DIR, { recursive: true });
      }
      const tmpPath = `${STORE_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.tenants, null, 2), 'utf8');
      fs.renameSync(tmpPath, STORE_FILE);
    } catch (err) {
      console.warn('[SchoolOperationsStore] Failed to persist store file:', err);
    }
  }

  public getTenant(tenantId: string): TenantOpsState {
    if (!this.tenants[tenantId]) {
      this.tenants[tenantId] = emptyTenantState();
    }
    const st = this.tenants[tenantId];
    // Backfill newly added keys defensively
    if (!Array.isArray(st.guardians)) st.guardians = [];
    if (!Array.isArray(st.expenses)) st.expenses = [];
    if (typeof st.expenseBudgetMonthly !== 'number') st.expenseBudgetMonthly = 500000;
    if (!Array.isArray(st.payroll)) st.payroll = [];
    if (!Array.isArray(st.payrollSheet)) st.payrollSheet = [];
    if (!Array.isArray(st.leaveRequests)) st.leaveRequests = [];
    if (!Array.isArray(st.cbtExams)) st.cbtExams = [];
    if (!Array.isArray(st.cbtSubmissions)) st.cbtSubmissions = [];
    if (!Array.isArray(st.timetable)) st.timetable = [];
    if (!Array.isArray(st.whatsappLogs)) st.whatsappLogs = [];
    if (!Array.isArray(st.inventory)) st.inventory = [];
    if (!Array.isArray(st.inventoryLogs)) st.inventoryLogs = [];
    if (!Array.isArray(st.hostelRooms)) st.hostelRooms = [];
    if (!Array.isArray(st.hostelBookings)) st.hostelBookings = [];
    if (!Array.isArray(st.requests)) st.requests = [];
    if (!Array.isArray(st.procurement)) st.procurement = [];
    if (!Array.isArray(st.maintenance)) st.maintenance = [];
    if (!Array.isArray(st.activities)) st.activities = [];
    if (!Array.isArray(st.submittedReports)) st.submittedReports = [];
    if (!st.serialCounters || typeof st.serialCounters !== 'object') st.serialCounters = {};
    return st;
  }

  /**
   * Generates the next persistent, school-scoped sequential UID:
   * Format: {SCH}-{ENTITY}-{YEAR}-{NNN} (e.g. APX-EXP-2026-001)
   */
  public nextSerialUid(
    tenantId: string,
    schoolPrefix: string,
    entityCode: string,
    year = new Date().getFullYear(),
    padDigits = 3
  ): string {
    const state = this.getTenant(tenantId);
    const counters = state.serialCounters!;
    const cleanPrefix = String(schoolPrefix || 'SCH')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3)
      .padEnd(3, 'X');
    const cleanCode = String(entityCode || 'REC')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    const key = `${cleanCode}:${year}`;
    const next = (Number(counters[key]) || 0) + 1;
    counters[key] = next;
    return `${cleanPrefix}-${cleanCode}-${year}-${String(next).padStart(padDigits, '0')}`;
  }

  public getSerialSummary(tenantId: string): Record<string, number> {
    const state = this.getTenant(tenantId);
    return { ...(state.serialCounters || {}) };
  }

  public getAllTenantIds(): string[] {
    return Object.keys(this.tenants);
  }
}
