/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Test Suite: M2 SCHOOLS — AUTHORITATIVE CHAT RBAC & WHATSAPP ENGINE
 * Target: Existing M2 Schools Full-Stack Application
 *
 * Verifies exact authorized chat matrix:
 * - Super Admin <-> School Admin: ALLOWED
 * - School Admin <-> Teacher / Staff: ALLOWED
 * - Head Teacher <-> Teacher: ALLOWED
 * - Teacher <-> Teacher: BLOCKED
 * - Teacher <-> Super Admin: BLOCKED
 * - Student <-> ANY ROLE: BLOCKED (Strict Zero Chat Access)
 * - Cross-Tenant (non-super_admin): BLOCKED
 */

import { AuthoritativeChatEngine } from '../src/core/chat-engine';
import { UserPermissionEngine } from '../src/core/permission-engine';
import { UserRole, UserSession } from '../src/core/types';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${testName}${detail ? ` -> ${detail}` : ''}`);
  }
}

async function runWhatsAppChatTestSuite() {
  console.log('========================================================================');
  console.log('M2 SCHOOLS — AUTHORITATIVE CHAT RBAC & MESSAGING TEST SUITE');
  console.log('Mode: DEVELOP ONLY');
  console.log('========================================================================');

  const chatEngine = AuthoritativeChatEngine.getInstance();
  const permEngine = UserPermissionEngine.getInstance();

  const superAdminSession: UserSession = {
    id: 'usr-dev-superadmin',
    username: 'superadmin',
    fullName: 'Global System Super Admin',
    email: 'superadmin@schools.m2',
    role: 'super_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high', 'summit-prep', 'horizons-stem'],
  };

  const schoolAdminApex: UserSession = {
    id: 'usr-dev-schooladmin',
    username: 'schooladmin',
    fullName: 'Dr. Evelyn Vance',
    email: 'schooladmin@apexacademy.edu',
    role: 'school_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };

  const headTeacherApex: UserSession = {
    id: 'usr-dev-headteacher',
    username: 'headteacher',
    fullName: 'Marcus Thorne',
    email: 'headteacher@apexacademy.edu',
    role: 'head_teacher',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };

  const teacherApex: UserSession = {
    id: 'usr-dev-teacher',
    username: 'teacher',
    fullName: 'Dr. Sarah Al-Hassan',
    email: 'teacher@apexacademy.edu',
    role: 'teacher',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };

  const teacher2Apex: UserSession = {
    id: 'usr-teacher-01',
    username: 'teacher.sarah',
    fullName: 'Sarah Jenkins',
    email: 's.jenkins@apexacademy.edu',
    role: 'teacher',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };

  const teacherSummit: UserSession = {
    id: 'usr-summit-teacher',
    username: 'summit.teacher',
    fullName: 'Prof. Helen Clark',
    email: 'teacher@summitprep.edu',
    role: 'teacher',
    tenantId: 'summit-prep',
    allowedTenantIds: ['summit-prep'],
  };

  const studentApex: UserSession = {
    id: 'usr-dev-student',
    username: 'student',
    fullName: 'Ibrahim Musa (AAH-2024-001)',
    email: 'student@apexacademy.edu',
    role: 'student',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
    studentId: 'stu-AAH-101',
  };

  const student2Apex: UserSession = {
    id: 'usr-student-02',
    username: 'student.aah2024002',
    fullName: 'Amina Yusuf',
    email: 'amina@apexacademy.edu',
    role: 'student',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
    studentId: 'stu-AAH-102',
  };

  const bursarApex: UserSession = {
    id: 'usr-dev-bursar',
    username: 'bursar',
    fullName: 'Claire Daniels',
    email: 'bursar@apexacademy.edu',
    role: 'bursar',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };

  const registrarApex: UserSession = {
    id: 'usr-dev-registrar',
    username: 'registrar',
    fullName: 'David Keller',
    email: 'registrar@apexacademy.edu',
    role: 'registrar',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };

  const clerkApex: UserSession = {
    id: 'usr-clerk-01',
    username: 'clerk.david',
    fullName: 'Front Office Clerk',
    email: 'd.keller@apexacademy.edu',
    role: 'clerk',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };

  // =========================================================================
  // SECTION 1: AUTHORITATIVE ROLE COMMUNICATION MATRIX
  // =========================================================================
  console.log('\n--- SECTION 1: AUTHORITATIVE ROLE MATRIX ---');

  const allowedPairs: Array<[UserRole, UserRole]> = [
    ['super_admin', 'school_admin'],
    ['school_admin', 'super_admin'],
    ['school_admin', 'head_teacher'],
    ['school_admin', 'teacher'],
    ['school_admin', 'bursar'],
    ['school_admin', 'registrar'],
    ['school_admin', 'clerk'],
    ['head_teacher', 'school_admin'],
    ['head_teacher', 'teacher'],
    ['teacher', 'school_admin'],
    ['teacher', 'head_teacher'],
    ['bursar', 'school_admin'],
    ['registrar', 'school_admin'],
    ['clerk', 'school_admin'],
  ];

  for (const [from, to] of allowedPairs) {
    assert(
      AuthoritativeChatEngine.isRoleCommunicationAllowed(from, to) === true,
      `Allowed pair: ${from} -> ${to}`
    );
  }

  const allRoles: UserRole[] = [
    'super_admin',
    'school_admin',
    'head_teacher',
    'teacher',
    'bursar',
    'registrar',
    'clerk',
    'student',
  ];

  const blockedPairs: Array<[UserRole, UserRole]> = [
    ['teacher', 'teacher'],
    ['super_admin', 'teacher'],
    ['super_admin', 'bursar'],
    ['teacher', 'super_admin'],
    ['bursar', 'teacher'],
    ['clerk', 'teacher'],
    ...allRoles.map((r) => ['student', r] as [UserRole, UserRole]),
    ...allRoles.map((r) => [r, 'student'] as [UserRole, UserRole]),
  ];

  for (const [from, to] of blockedPairs) {
    assert(
      AuthoritativeChatEngine.isRoleCommunicationAllowed(from, to) === false,
      `Blocked pair: ${from} -> ${to}`
    );
  }

  // =========================================================================
  // SECTION 2: VALIDATION & TENANT ISOLATION BOUNDARIES
  // =========================================================================
  console.log('\n--- SECTION 2: VALIDATION & TENANT ISOLATION ---');

  assert(
    chatEngine.validateCommunication(superAdminSession, schoolAdminApex).allowed === true,
    'Super Admin <-> School Admin: 200 OK'
  );
  assert(
    chatEngine.validateCommunication(schoolAdminApex, teacherApex).allowed === true,
    'School Admin <-> Own Teacher: 200 OK'
  );
  assert(
    chatEngine.validateCommunication(clerkApex, schoolAdminApex).allowed === true,
    'Clerk <-> Own School Admin: 200 OK'
  );
  assert(
    chatEngine.validateCommunication(headTeacherApex, teacherApex).allowed === true,
    'Head Teacher <-> Own Teacher: 200 OK'
  );

  for (const target of [
    superAdminSession,
    schoolAdminApex,
    headTeacherApex,
    teacherApex,
    bursarApex,
    registrarApex,
    clerkApex,
    student2Apex,
  ]) {
    const res = chatEngine.validateCommunication(studentApex, target);
    assert(
      res.allowed === false && res.statusCode === 403,
      `Student -> ${target.role} strictly rejected with 403`
    );
  }

  const vTeacherPeer = chatEngine.validateCommunication(teacherApex, teacher2Apex);
  assert(
    vTeacherPeer.allowed === false && vTeacherPeer.statusCode === 403,
    'Teacher <-> Teacher rejected with 403'
  );

  const vCrossTenant = chatEngine.validateCommunication(schoolAdminApex, teacherSummit);
  assert(
    vCrossTenant.allowed === false && vCrossTenant.statusCode === 403,
    'Cross-tenant School Admin (Apex) -> Teacher (Summit) rejected with 403'
  );

  // =========================================================================
  // SECTION 3: DIRECTORY VISIBILITY & TENANT BOUNDARY ENFORCEMENT
  // =========================================================================
  console.log('\n--- SECTION 3: ELIGIBLE CONTACTS PER ROLE ---');

  const saContacts = chatEngine.getEligibleContacts(superAdminSession);
  assert(
    saContacts.length > 0 && saContacts.every((c) => c.role === 'school_admin'),
    'Super Admin sees ONLY School Admins'
  );

  const adminContacts = chatEngine.getEligibleContacts(schoolAdminApex, 'apex-high');
  assert(
    adminContacts.some((c) => c.role === 'super_admin') &&
      adminContacts.some((c) => c.role === 'teacher' && c.tenantId === 'apex-high') &&
      adminContacts.some((c) => c.role === 'clerk' && c.tenantId === 'apex-high') &&
      !adminContacts.some((c) => c.role === 'student') &&
      !adminContacts.some((c) => c.tenantId !== 'apex-high' && c.role !== 'super_admin'),
    'School Admin sees Super Admin + own-school staff (zero students, zero foreign staff)'
  );

  const studentContacts = chatEngine.getEligibleContacts(studentApex, 'apex-high');
  assert(
    studentContacts.length === 0 && chatEngine.getConversationsForUser(studentApex, 'apex-high').length === 0,
    'Student sees ZERO contacts and ZERO conversations'
  );

  const teacherContacts = chatEngine.getEligibleContacts(teacherApex, 'apex-high');
  assert(
    teacherContacts.some((c) => c.role === 'school_admin') &&
      teacherContacts.some((c) => c.role === 'head_teacher') &&
      !teacherContacts.some((c) => c.role === 'student') &&
      !teacherContacts.some((c) => c.role === 'teacher') &&
      !teacherContacts.some((c) => c.role === 'super_admin'),
    'Teacher sees ONLY School Admin and Head Teacher (zero students/teachers/super_admin)'
  );

  const clerkContacts = chatEngine.getEligibleContacts(clerkApex, 'apex-high');
  assert(
    clerkContacts.length > 0 && clerkContacts.every((c) => c.role === 'school_admin'),
    'Clerk sees ONLY own School Admin'
  );

  // =========================================================================
  // SECTION 4: END-TO-END MESSAGING & WHATSAPP FEATURES (AUTHORIZED STAFF)
  // =========================================================================
  console.log('\n--- SECTION 4: WHATSAPP FEATURES & MESSAGING ---');

  const adminContactForTeacher = teacherContacts.find((c) => c.id === schoolAdminApex.id)!;
  const teacherAdminConv = chatEngine.createOrGetConversation(
    teacherApex,
    adminContactForTeacher,
    'apex-high'
  );

  const msg1 = await chatEngine.sendMessage(
    teacherAdminConv.id,
    teacherApex,
    { text: 'Good afternoon Dr. Vance, Physics lab scores are finalized.' },
    'apex-high'
  );
  assert(msg1.senderRole === 'teacher' && msg1.status === 'delivered', 'Teacher message delivered to School Admin');

  const adminConvsAfter = chatEngine.getConversationsForUser(schoolAdminApex, 'apex-high');
  const adminViewConv = adminConvsAfter.find((c) => c.id === teacherAdminConv.id)!;
  assert((adminViewConv.unreadByUser?.[schoolAdminApex.id] ?? 0) >= 1, 'School Admin sees unread count badge > 0');
  assert(chatEngine.getTotalUnreadCount(schoolAdminApex, 'apex-high') >= 1, 'Sidebar unread count updates for School Admin');

  chatEngine.markConversationAsRead(teacherAdminConv.id, schoolAdminApex);
  const readMsgs = chatEngine.getMessages(teacherAdminConv.id, teacherApex);
  const readMsg1 = readMsgs.find((m) => m.id === msg1.id)!;
  assert(readMsg1.status === 'read' && Boolean(readMsg1.readAt), 'Read receipt updates message status to read');

  const replyMsg = await chatEngine.sendMessage(
    teacherAdminConv.id,
    schoolAdminApex,
    {
      text: 'Received Dr. Sarah, thank you!',
      replyTo: {
        id: msg1.id,
        senderId: msg1.senderId,
        senderName: msg1.senderName,
        text: msg1.text || '',
        type: 'text',
      },
    },
    'apex-high'
  );
  assert(replyMsg.replyTo?.id === msg1.id, 'Reply quote metadata stored accurately');

  const edited = await chatEngine.editMessage(
    teacherAdminConv.id,
    replyMsg.id,
    'Received Dr. Sarah, broadsheet approval scheduled tomorrow.',
    schoolAdminApex
  );
  assert(edited?.isEdited === true && Boolean(edited?.text?.includes('broadsheet approval')), 'Message edit marks message as Edited');

  const reacted = chatEngine.toggleReaction(teacherAdminConv.id, replyMsg.id, '👍', teacherApex);
  assert(reacted?.reactions?.some((r) => r.emoji === '👍' && r.count === 1) === true, 'Emoji reaction added cleanly');

  const starred = chatEngine.toggleStarMessage(teacherAdminConv.id, replyMsg.id, teacherApex);
  assert(starred === true, 'Message starred cleanly');

  const headContactForTeacher = teacherContacts.find((c) => c.id === headTeacherApex.id)!;
  const forwarded = await chatEngine.forwardMessage(
    teacherAdminConv.id,
    msg1.id,
    headContactForTeacher,
    teacherApex,
    'apex-high'
  );
  assert(forwarded.isForwarded === true && forwarded.recipientId === headTeacherApex.id, 'Forwarded message sent to Head Teacher');

  assert(chatEngine.togglePinConversation(teacherAdminConv.id, teacherApex) === true, 'Conversation pinned');
  assert(chatEngine.toggleMuteConversation(teacherAdminConv.id, teacherApex) === true, 'Conversation muted');

  const tempMsg = await chatEngine.sendMessage(
    teacherAdminConv.id,
    teacherApex,
    { text: 'Temporary typo message' },
    'apex-high'
  );
  await chatEngine.deleteMessage(teacherAdminConv.id, tempMsg.id, teacherApex, 'for_everyone');
  const afterDeleteEveryone = chatEngine.getMessages(teacherAdminConv.id, schoolAdminApex).find((m) => m.id === tempMsg.id);
  assert(afterDeleteEveryone?.isDeletedForEveryone === true && afterDeleteEveryone.text === 'This message was deleted', 'Delete for Everyone shows deleted placeholder');

  await chatEngine.deleteMessage(teacherAdminConv.id, tempMsg.id, teacherApex, 'for_me');
  const afterDeleteForMeTeacher = chatEngine.getMessages(teacherAdminConv.id, teacherApex).find((m) => m.id === tempMsg.id);
  const afterDeleteForMeAdmin = chatEngine.getMessages(teacherAdminConv.id, schoolAdminApex).find((m) => m.id === tempMsg.id);
  assert(!afterDeleteForMeTeacher && Boolean(afterDeleteForMeAdmin), 'Delete for Me hides message only for caller');

  // Verify Student mutation throws 403
  let studentSendBlocked = false;
  try {
    await chatEngine.sendMessage(teacherAdminConv.id, studentApex, { text: 'Unauthorized student probe' }, 'apex-high');
  } catch {
    studentSendBlocked = true;
  }
  assert(studentSendBlocked, 'Student sendMessage call strictly throws authorization error');

  // =========================================================================
  // SECTION 5: PERMISSION ENGINE POLICIES ACROSS ALL 8 ROLES
  // =========================================================================
  console.log('\n--- SECTION 5: PERMISSION ENGINE POLICIES ---');

  const nonStudentSessions = [
    superAdminSession,
    schoolAdminApex,
    headTeacherApex,
    teacherApex,
    bursarApex,
    registrarApex,
    clerkApex,
  ];

  for (const sess of nonStudentSessions) {
    assert(
      permEngine.canAccessModule('MOD-06', sess, 'apex-high') === true &&
        permEngine.canAccessChatModule(sess) === true &&
        permEngine.canSendChatMessage(sess) === true,
      `MOD-06 Chat read & send enabled for role: ${sess.role}`
    );
  }

  assert(
    permEngine.canAccessModule('MOD-06', studentApex, 'apex-high') === false &&
      permEngine.canAccessChatModule(studentApex) === false &&
      permEngine.canSendChatMessage(studentApex) === false,
    'MOD-06 Chat strictly DENIED for Student role'
  );

  console.log('\n========================================================================');
  console.log(`TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED (TOTAL: ${totalTests})`);
  console.log('========================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runWhatsAppChatTestSuite();
