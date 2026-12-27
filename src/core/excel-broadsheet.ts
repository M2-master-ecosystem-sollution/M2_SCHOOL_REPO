/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Utility: Excel & CSV Broadsheet Parser and Template Generator
 * Supports .xlsx, .xls, .csv, .tsv uploaded directly from teacher device/computer.
 */

import * as XLSX from 'xlsx';
import { GradeLetter, SchoolSectionCategory, StudentRecord } from './types';

export type AssessmentFocusMode = 'all' | 'ca1' | 'ca2' | 'exam';

export interface ParsedBroadsheetUploadRow {
  rowNumber: number;
  identifier: string;
  matchedStudentId?: string;
  currentName?: string;
  newName: string;
  sectionCategory?: SchoolSectionCategory;
  classArm: string;
  ca1: number;
  ca2: number;
  exam: number;
  totalScore: number;
  grade: GradeLetter;
  hasCa1Column: boolean;
  hasCa2Column: boolean;
  hasExamColumn: boolean;
  error?: string;
}

export interface ParsedSpreadsheetResult {
  sheetNames: string[];
  activeSheet: string;
  detectedColumns: {
    section: boolean;
    classArm: boolean;
    admissionNo: boolean;
    studentName: boolean;
    ca1: boolean;
    ca2: boolean;
    exam: boolean;
    grade: boolean;
  };
  rows: ParsedBroadsheetUploadRow[];
  sourceType: 'excel_xlsx' | 'excel_xls' | 'csv';
}

export interface ParseBroadsheetOptions {
  defaultSection?: SchoolSectionCategory | '';
  defaultClassArm?: string;
  requireSectionAndClass?: boolean;
}

function computeGradeLetter(totalScore: number): GradeLetter {
  const clamped = Math.min(100, Math.max(0, Math.round(totalScore)));
  if (clamped >= 75) return 'A';
  if (clamped >= 65) return 'B';
  if (clamped >= 50) return 'C';
  if (clamped >= 40) return 'D';
  return 'F';
}

export function normalizeSchoolSection(raw: unknown): SchoolSectionCategory | undefined {
  const val = String(raw ?? '').trim().toLowerCase();
  if (!val) return undefined;
  if (val.startsWith('nur')) return 'Nursery';
  if (val.startsWith('pri')) return 'Primary';
  if (val.startsWith('sec')) return 'Secondary';
  if (val.startsWith('hig') || val.startsWith('ter') || val.startsWith('col') || val.startsWith('uni')) return 'Higher';
  return undefined;
}

function normalizeGradeLetter(raw: unknown): GradeLetter | undefined {
  const val = String(raw ?? '').trim().toUpperCase();
  if (val === 'A' || val === 'B' || val === 'C' || val === 'D' || val === 'F') {
    return val;
  }
  return undefined;
}

function sanitizeCellText(raw: unknown): string {
  const str = String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Neutralize Excel formula injection prefixes if someone pasted unsafe formulas as student names
  return str.replace(/^[=+\-@]+/, '').trim();
}

function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const cand of candidates) {
    const exactIdx = normalized.indexOf(cand);
    if (exactIdx !== -1) return exactIdx;
  }
  for (const cand of candidates) {
    const partialIdx = normalized.findIndex((h) => h.includes(cand));
    if (partialIdx !== -1) return partialIdx;
  }
  return -1;
}

/**
 * Generates a ready-to-edit Excel (.xlsx) workbook buffer pre-populated with Section, Class, AdmissionNumber, Name, CA1, CA2, Exam, Total, and Grade.
 */
export function generateBroadsheetXlsxBuffer(
  students: StudentRecord[],
  scoresMap: Record<string, { ca1: number; ca2: number; exam: number }>,
  namesMap: Record<string, string>,
  meta?: {
    subjectCode?: string;
    schoolCode?: string;
    examTitle?: string;
    sectionCategory?: SchoolSectionCategory | '';
    classArm?: string;
  }
): Uint8Array {
  const rows = students.map((s) => {
    const sc = scoresMap[s.id] || { ca1: 18, ca2: 17, exam: 50 };
    const total = Math.min(100, Math.max(0, (Number(sc.ca1) || 0) + (Number(sc.ca2) || 0) + (Number(sc.exam) || 0)));
    const grade = computeGradeLetter(total);
    const defaultArm = s.stream ? `Class ${s.stream.replace(/^class\s+/i, '')}` : s.gradeLevel;
    return {
      Section: meta?.sectionCategory || s.sectionCategory || 'Secondary',
      Class: meta?.classArm?.trim() || `${s.gradeLevel} (${defaultArm})`,
      AdmissionNumber: s.admissionNumber,
      StudentName: namesMap[s.id] ?? s.fullName,
      CA1: sc.ca1,
      CA2: sc.ca2,
      Exam: sc.exam,
      Total: total,
      Grade: grade,
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 13 },
    { wch: 18 },
    { wch: 18 },
    { wch: 26 },
    { wch: 8 },
    { wch: 8 },
    { wch: 8 },
    { wch: 9 },
    { wch: 8 },
  ];

  const workbook = XLSX.utils.book_new();
  const sheetTitle = (meta?.subjectCode || 'CA_Exam_Sheet').replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'CA_Exam_Sheet';
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetTitle);

  const output = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(output);
}

/**
 * Generates clean CSV text from students & current scores including Section, Class, AdmissionNumber, Name, CA1, CA2, Exam, Total, Grade.
 */
export function generateBroadsheetCsvText(
  students: StudentRecord[],
  scoresMap: Record<string, { ca1: number; ca2: number; exam: number }>,
  namesMap: Record<string, string>,
  meta?: { sectionCategory?: SchoolSectionCategory | ''; classArm?: string }
): string {
  const lines = ['Section,Class,AdmissionNumber,StudentName,CA1,CA2,Exam,Total,Grade'];
  for (const s of students) {
    const sc = scoresMap[s.id] || { ca1: 18, ca2: 17, exam: 50 };
    const total = Math.min(100, Math.max(0, (Number(sc.ca1) || 0) + (Number(sc.ca2) || 0) + (Number(sc.exam) || 0)));
    const grade = computeGradeLetter(total);
    const safeName = (namesMap[s.id] ?? s.fullName).replace(/,/g, ' ');
    const section = meta?.sectionCategory || s.sectionCategory || 'Secondary';
    const classArm = (meta?.classArm?.trim() || `${s.gradeLevel} Class ${s.stream || 'A'}`).replace(/,/g, ' ');
    lines.push(`${section},${classArm},${s.admissionNumber},${safeName},${sc.ca1},${sc.ca2},${sc.exam},${total},${grade}`);
  }
  return lines.join('\n');
}

/**
 * Parses an uploaded Excel (.xlsx / .xls) ArrayBuffer or CSV/TSV string directly from a teacher's device.
 */
export function parseBroadsheetSpreadsheet(
  input: ArrayBuffer | Uint8Array | string,
  fileName: string,
  studentsList: StudentRecord[],
  existingScores: Record<string, { ca1: number; ca2: number; exam: number }>,
  assessmentFocus: AssessmentFocusMode = 'all',
  preferredSheetName?: string,
  options?: ParseBroadsheetOptions
): ParsedSpreadsheetResult {
  const lowerName = fileName.toLowerCase();
  const sourceType: 'excel_xlsx' | 'excel_xls' | 'csv' = lowerName.endsWith('.xlsx')
    ? 'excel_xlsx'
    : lowerName.endsWith('.xls')
    ? 'excel_xls'
    : 'csv';

  let workbook: XLSX.WorkBook;
  if (typeof input === 'string') {
    workbook = XLSX.read(input, { type: 'string' });
  } else {
    const buffer = input instanceof Uint8Array ? input : new Uint8Array(input);
    workbook = XLSX.read(buffer, { type: 'array' });
  }

  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    return {
      sheetNames: [],
      activeSheet: '',
      detectedColumns: {
        section: false,
        classArm: false,
        admissionNo: false,
        studentName: false,
        ca1: false,
        ca2: false,
        exam: false,
        grade: false,
      },
      rows: [],
      sourceType,
    };
  }

  const activeSheet =
    preferredSheetName && sheetNames.includes(preferredSheetName)
      ? preferredSheetName
      : sheetNames[0];

  const sheet = workbook.Sheets[activeSheet];
  const matrix = XLSX.utils.sheet_to_json<any[]>(sheet, {
    header: 1,
    raw: true,
    defval: '',
    blankrows: false,
  });

  if (matrix.length === 0) {
    return {
      sheetNames,
      activeSheet,
      detectedColumns: {
        section: false,
        classArm: false,
        admissionNo: false,
        studentName: false,
        ca1: false,
        ca2: false,
        exam: false,
        grade: false,
      },
      rows: [],
      sourceType,
    };
  }

  // Locate header row (first row containing header-like text within first 5 rows)
  let headerRowIdx = -1;
  let sectionIdx = -1;
  let classIdx = -1;
  let admIdx = -1;
  let nameIdx = -1;
  let ca1Idx = -1;
  let ca2Idx = -1;
  let examIdx = -1;
  let gradeIdx = -1;

  for (let i = 0; i < Math.min(5, matrix.length); i++) {
    const rowStrings = (matrix[i] || []).map((cell) => sanitizeCellText(cell));
    const foundSection = findColumnIndex(rowStrings, [
      'section',
      'schoolsection',
      'sectioncategory',
      'schooltype',
      'division',
    ]);
    const foundClass = findColumnIndex(rowStrings, [
      'class',
      'classname',
      'classarm',
      'classlevel',
      'arm',
      'gradelevel',
    ]);
    const foundAdm = findColumnIndex(rowStrings, [
      'admissionnumber',
      'admissionno',
      'admno',
      'regno',
      'registrationnumber',
      'studentid',
      'id',
    ]);
    const foundName = findColumnIndex(rowStrings, [
      'studentname',
      'fullname',
      'name',
      'learnername',
    ]);
    const foundCa1 = findColumnIndex(rowStrings, ['ca1', 'firstca', '1stca', 'test1', 'continuousassessment1']);
    const foundCa2 = findColumnIndex(rowStrings, ['ca2', 'secondca', '2ndca', 'test2', 'continuousassessment2']);
    const foundExam = findColumnIndex(rowStrings, ['exam', 'examscore', 'examination', 'finalexam']);
    const foundGrade = findColumnIndex(rowStrings, ['grade', 'lettergrade', 'resultgrade']);

    if (
      foundAdm !== -1 ||
      foundName !== -1 ||
      foundCa1 !== -1 ||
      foundCa2 !== -1 ||
      foundExam !== -1
    ) {
      headerRowIdx = i;
      sectionIdx = foundSection;
      classIdx = foundClass;
      admIdx = foundAdm;
      nameIdx = foundName;
      ca1Idx = foundCa1;
      ca2Idx = foundCa2;
      examIdx = foundExam;
      gradeIdx = foundGrade;
      break;
    }
  }

  // Positional fallback when no header row exists
  const startRow = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;
  if (headerRowIdx === -1) {
    admIdx = 0;
    nameIdx = 1;
    if (assessmentFocus === 'ca1') {
      ca1Idx = 2;
    } else if (assessmentFocus === 'ca2') {
      ca2Idx = 2;
    } else if (assessmentFocus === 'exam') {
      examIdx = 2;
    } else {
      ca1Idx = 2;
      ca2Idx = 3;
      examIdx = 4;
    }
  }

  const hasCa1Column = ca1Idx !== -1;
  const hasCa2Column = ca2Idx !== -1;
  const hasExamColumn = examIdx !== -1;

  const rows: ParsedBroadsheetUploadRow[] = [];

  for (let r = startRow; r < matrix.length; r++) {
    const rawRow = matrix[r] || [];
    const nonEmpty = rawRow.some((cell) => sanitizeCellText(cell) !== '');
    if (!nonEmpty) continue;

    const identifier = admIdx !== -1 ? sanitizeCellText(rawRow[admIdx]) : '';
    const uploadedName = nameIdx !== -1 ? sanitizeCellText(rawRow[nameIdx]) : '';
    const rawSectionText = sectionIdx !== -1 ? sanitizeCellText(rawRow[sectionIdx]) : '';
    const rawClassText = classIdx !== -1 ? sanitizeCellText(rawRow[classIdx]) : '';
    const rawGradeText = gradeIdx !== -1 ? sanitizeCellText(rawRow[gradeIdx]) : '';

    // Match student by admission number, internal ID, or exact normalized full name
    let matched = identifier
      ? studentsList.find(
          (s) =>
            s.admissionNumber.toLowerCase() === identifier.toLowerCase() ||
            s.id.toLowerCase() === identifier.toLowerCase()
        )
      : undefined;

    if (!matched && uploadedName) {
      matched = studentsList.find(
        (s) => s.fullName.trim().toLowerCase() === uploadedName.toLowerCase()
      );
    }

    const existing = matched
      ? existingScores[matched.id] || { ca1: 0, ca2: 0, exam: 0 }
      : { ca1: 0, ca2: 0, exam: 0 };

    const parseNumericCell = (idx: number, fallback: number): { value: number; provided: boolean; valid: boolean } => {
      if (idx === -1) return { value: fallback, provided: false, valid: true };
      const rawVal = rawRow[idx];
      if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
        return { value: fallback, provided: false, valid: true };
      }
      const num = typeof rawVal === 'number' ? rawVal : Number(String(rawVal).trim());
      if (!Number.isFinite(num)) {
        return { value: NaN, provided: true, valid: false };
      }
      return { value: Math.round(num * 10) / 10, provided: true, valid: true };
    };

    const ca1Parsed = parseNumericCell(ca1Idx, existing.ca1);
    const ca2Parsed = parseNumericCell(ca2Idx, existing.ca2);
    const examParsed = parseNumericCell(examIdx, existing.exam);

    const ca1 = ca1Parsed.value;
    const ca2 = ca2Parsed.value;
    const exam = examParsed.value;
    const totalScore =
      Number.isFinite(ca1) && Number.isFinite(ca2) && Number.isFinite(exam)
        ? Math.round((ca1 + ca2 + exam) * 10) / 10
        : 0;
    const computedGrade = computeGradeLetter(totalScore);
    const parsedGrade = rawGradeText ? normalizeGradeLetter(rawGradeText) : computedGrade;
    const effectiveName = uploadedName || matched?.fullName || '';

    const normalizedRowSection = rawSectionText ? normalizeSchoolSection(rawSectionText) : undefined;
    const fallbackSection = options?.defaultSection
      ? normalizeSchoolSection(options.defaultSection)
      : undefined;
    const resolvedSection = normalizedRowSection || fallbackSection;

    const fallbackClass = options?.defaultClassArm?.trim() || '';
    const resolvedClassArm = rawClassText || fallbackClass;

    let error: string | undefined;
    if (!matched) {
      error = identifier
        ? `Unknown Admission No '${identifier}'`
        : `Unknown Student '${uploadedName || 'Row ' + (r + 1)}'`;
    } else if (!identifier) {
      error = 'Admission Number is required';
    } else if (effectiveName.length < 2) {
      error = 'Student name must be >= 2 characters';
    } else if (rawSectionText && !normalizedRowSection) {
      error = `Invalid Section '${rawSectionText}' (must be Nursery, Primary, Secondary, or Higher)`;
    } else if (options?.requireSectionAndClass && !resolvedSection) {
      error = 'School Section (Nursery, Primary, Secondary, or Higher) is required';
    } else if (
      options?.requireSectionAndClass &&
      (!resolvedClassArm || resolvedClassArm.toLowerCase() === 'all' || resolvedClassArm.toLowerCase() === 'all classes')
    ) {
      error = 'Class name (e.g. Class A, Class B) is required';
    } else if (rawGradeText && !parsedGrade) {
      error = `Invalid Grade '${rawGradeText}' (must be A, B, C, D, or F)`;
    } else if (!ca1Parsed.valid || ca1 < 0 || ca1 > 20) {
      error = 'CA 1 must be 0–20';
    } else if (!ca2Parsed.valid || ca2 < 0 || ca2 > 20) {
      error = 'CA 2 must be 0–20';
    } else if (!examParsed.valid || exam < 0 || exam > 60) {
      error = 'Exam must be 0–60';
    } else if (!hasCa1Column && !hasCa2Column && !hasExamColumn) {
      error = 'No CA1, CA2, or Exam columns found in sheet';
    }

    rows.push({
      rowNumber: r + 1,
      identifier: identifier || matched?.admissionNumber || '',
      matchedStudentId: matched?.id,
      currentName: matched?.fullName,
      newName: effectiveName,
      sectionCategory: resolvedSection,
      classArm: resolvedClassArm || (matched?.stream ? `Class ${matched.stream}` : matched?.gradeLevel || ''),
      ca1,
      ca2,
      exam,
      totalScore,
      grade: parsedGrade || computedGrade,
      hasCa1Column,
      hasCa2Column,
      hasExamColumn,
      error,
    });
  }

  return {
    sheetNames,
    activeSheet,
    detectedColumns: {
      section: sectionIdx !== -1 || Boolean(options?.defaultSection),
      classArm: classIdx !== -1 || Boolean(options?.defaultClassArm?.trim()),
      admissionNo: admIdx !== -1,
      studentName: nameIdx !== -1,
      ca1: hasCa1Column,
      ca2: hasCa2Column,
      exam: hasExamColumn,
      grade: gradeIdx !== -1,
    },
    rows,
    sourceType,
  };
}
