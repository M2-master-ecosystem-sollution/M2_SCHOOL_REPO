/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: Class & Per-Class Subject Configuration Manager (School Admin Only)
 * Allows School Administrators to configure school class lists across Nursery, Primary,
 * and Secondary sections and allocate subjects to each individual class level.
 * Updates sync immediately with Student Registration (MOD-04) and Teacher Registration (MOD-08).
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AcademicSubject,
  SchoolSectionCategory,
  SubjectCategory,
} from '../../../core/types';
import { AcademicEngine } from '../../../core/academic-engine';
import { useM2Core } from '../../../hooks/useM2Core';
import { useScreenBackGuard } from '../../../hooks/useGlobalBackHandler';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';

interface ClassCurriculumManagerProps {
  subjects: AcademicSubject[];
  onCurriculumUpdated?: (subjects: AcademicSubject[]) => void;
}

const SECTION_PRESETS: Record<SchoolSectionCategory, Array<{ label: string; classes: string[] }>> = {
  Nursery: [
    { label: 'Load Nursery 1–3', classes: ['Nursery 1', 'Nursery 2', 'Nursery 3'] },
    { label: 'Load Pre-K & KG', classes: ['Pre-Kindergarten', 'Kindergarten'] },
  ],
  Primary: [
    {
      label: 'Load Primary 1–6',
      classes: ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6'],
    },
    {
      label: 'Load Class 1–6',
      classes: ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6'],
    },
  ],
  Secondary: [
    {
      label: 'Load JSS 1–3 & SSS 1–3',
      classes: ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'],
    },
    {
      label: 'Load Grade 7–12',
      classes: ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
    },
  ],
  Higher: [
    {
      label: 'Load 100–400 Level',
      classes: ['100 Level', '200 Level', '300 Level', '400 Level'],
    },
    {
      label: 'Load ND & HND',
      classes: ['ND 1', 'ND 2', 'HND 1', 'HND 2'],
    },
  ],
};

const SUBJECT_CATEGORIES: SubjectCategory[] = [
  'Core',
  'Science',
  'Arts',
  'Commercial',
  'Vocational',
  'Elective',
];

export const ClassCurriculumManager: React.FC<ClassCurriculumManagerProps> = ({
  subjects: parentSubjects,
  onCurriculumUpdated,
}) => {
  const { activeTenant, userSession, academicEngine } = useM2Core();
  const isSchoolAdmin = userSession?.role === 'school_admin';

  const [activeSection, setActiveSection] = useState<SchoolSectionCategory>('Nursery');
  const [sectionClasses, setSectionClasses] = useState<Record<SchoolSectionCategory, string[]>>(() =>
    AcademicEngine.organizeSectionClasses(
      activeTenant.configuration?.classLevels || [],
      activeTenant.configuration?.sectionClasses
    )
  );
  const [localSubjects, setLocalSubjects] = useState<AcademicSubject[]>(parentSubjects);
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);

  const [newClassInput, setNewClassInput] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  const [newSubjectCategory, setNewSubjectCategory] = useState<SubjectCategory>('Core');
  const [showOtherSectionsSubjects, setShowOtherSectionsSubjects] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [isSavingClasses, setIsSavingClasses] = useState(false);
  const [isSavingSubjects, setIsSavingSubjects] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useScreenBackGuard({
    moduleId: 'MOD-03',
    subRoute: 'class-curriculum',
    isDirty: () => Boolean(newClassInput.trim() || newSubjectName.trim()),
    isTransactionPending: () => isSavingClasses || isSavingSubjects,
    unsavedMessage: 'You have an unsaved class or subject entry. Discard and go back?',
    pendingTransactionMessage: 'Class curriculum configuration is still saving. Please wait before navigating away.',
  });

  useEffect(() => {
    if (parentSubjects.length > 0) {
      setLocalSubjects(parentSubjects);
    }
  }, [parentSubjects]);

  const loadSnapshot = useCallback(async () => {
    setIsLoading(true);
    try {
      const snapshot = await academicEngine.syncClassCurriculumFromServer(activeTenant.id);
      if (snapshot) {
        setSectionClasses(snapshot.sectionClasses);
        setLocalSubjects(snapshot.subjects);
        onCurriculumUpdated?.(snapshot.subjects);
        return;
      }
      const fallbackSubj = await academicEngine.getSubjects(activeTenant.id);
      setLocalSubjects(fallbackSubj);
      setSectionClasses(
        AcademicEngine.organizeSectionClasses(
          activeTenant.configuration?.classLevels || [],
          activeTenant.configuration?.sectionClasses
        )
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    academicEngine,
    activeTenant.configuration?.classLevels,
    activeTenant.configuration?.sectionClasses,
    activeTenant.id,
    onCurriculumUpdated,
  ]);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  // Keep selectedClass synced when activeSection or sectionClasses changes
  useEffect(() => {
    const classesInSec = sectionClasses[activeSection] || [];
    if (classesInSec.length === 0) {
      setSelectedClass('');
      return;
    }
    if (!selectedClass || !classesInSec.includes(selectedClass)) {
      setSelectedClass(classesInSec[0]);
    }
  }, [activeSection, sectionClasses, selectedClass]);

  // Sync checked subjects whenever selectedClass or localSubjects changes
  useEffect(() => {
    if (!selectedClass) {
      setSelectedSubjectIds([]);
      return;
    }
    const lowerCls = selectedClass.trim().toLowerCase();
    const matchedIds = localSubjects
      .filter(
        (s) =>
          s.status !== 'archived' &&
          Array.isArray(s.applicableGrades) &&
          s.applicableGrades.some((g) => g.trim().toLowerCase() === lowerCls)
      )
      .map((s) => s.id);
    setSelectedSubjectIds(matchedIds);
  }, [selectedClass, localSubjects]);

  const subjectsCountByClass = useMemo(() => {
    const counts: Record<string, number> = {};
    const allClasses = [
      ...sectionClasses.Nursery,
      ...sectionClasses.Primary,
      ...sectionClasses.Secondary,
      ...(sectionClasses.Higher || []),
    ];
    for (const cls of allClasses) {
      const lower = cls.trim().toLowerCase();
      counts[cls] = localSubjects.filter(
        (s) =>
          s.status !== 'archived' &&
          Array.isArray(s.applicableGrades) &&
          s.applicableGrades.some((g) => g.trim().toLowerCase() === lower)
      ).length;
    }
    return counts;
  }, [localSubjects, sectionClasses]);

  const persistSectionClasses = async (
    nextSections: Record<SchoolSectionCategory, string[]>,
    successMsg: string
  ) => {
    setFeedback(null);
    setIsSavingClasses(true);
    try {
      const res = await academicEngine.saveSchoolClassesToServer(
        activeTenant.id,
        nextSections,
        userSession
      );
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Could not update school classes.' });
        return false;
      }
      if (res.sectionClasses) {
        setSectionClasses(res.sectionClasses);
      }
      setFeedback({ type: 'success', text: successMsg });
      return true;
    } finally {
      setIsSavingClasses(false);
    }
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSchoolAdmin) return;
    const clean = newClassInput.trim();
    if (!clean) return;

    const allExisting = [
      ...sectionClasses.Nursery,
      ...sectionClasses.Primary,
      ...sectionClasses.Secondary,
      ...(sectionClasses.Higher || []),
    ];
    if (allExisting.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setFeedback({ type: 'error', text: `Class "${clean}" is already configured in this school.` });
      return;
    }

    const updated: Record<SchoolSectionCategory, string[]> = {
      ...sectionClasses,
      [activeSection]: [...sectionClasses[activeSection], clean],
    };
    setNewClassInput('');
    const ok = await persistSectionClasses(
      updated,
      `Added "${clean}" to ${activeSection} Section. Student and Teacher registration forms updated.`
    );
    if (ok) {
      setSelectedClass(clean);
    }
  };

  const handleApplyPreset = async (presetClasses: string[]) => {
    if (!isSchoolAdmin) return;
    const existingSet = new Set(
      [
        ...sectionClasses.Nursery,
        ...sectionClasses.Primary,
        ...sectionClasses.Secondary,
        ...(sectionClasses.Higher || []),
      ].map((c) => c.toLowerCase())
    );
    const additions = presetClasses.filter((c) => !existingSet.has(c.toLowerCase()));
    if (additions.length === 0) {
      setFeedback({
        type: 'success',
        text: `All classes from this preset are already present in ${activeSection} Section.`,
      });
      return;
    }

    const updated: Record<SchoolSectionCategory, string[]> = {
      ...sectionClasses,
      [activeSection]: [...sectionClasses[activeSection], ...additions],
    };
    const ok = await persistSectionClasses(
      updated,
      `Added ${additions.length} classes (${additions.join(', ')}) to ${activeSection} Section.`
    );
    if (ok && !selectedClass) {
      setSelectedClass(additions[0]);
    }
  };

  const handleRemoveClass = async (className: string) => {
    if (!isSchoolAdmin) return;
    const updated: Record<SchoolSectionCategory, string[]> = {
      ...sectionClasses,
      [activeSection]: sectionClasses[activeSection].filter((c) => c !== className),
    };
    const totalLeft =
      updated.Nursery.length +
      updated.Primary.length +
      updated.Secondary.length +
      (updated.Higher?.length || 0);
    if (totalLeft === 0) {
      setFeedback({
        type: 'error',
        text: 'At least one class must remain configured in the school.',
      });
      return;
    }

    await persistSectionClasses(
      updated,
      `Removed "${className}" from ${activeSection} Section.`
    );
  };

  const handleToggleSubjectForClass = (subjectId: string) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId]
    );
  };

  const handleSaveClassSubjects = async () => {
    if (!isSchoolAdmin || !selectedClass) return;
    setFeedback(null);
    setIsSavingSubjects(true);
    try {
      const res = await academicEngine.saveClassSubjectsToServer(
        activeTenant.id,
        {
          classLevel: selectedClass,
          sectionCategory: activeSection,
          subjectIds: selectedSubjectIds,
        },
        userSession
      );
      if (!res.success || !res.snapshot) {
        setFeedback({ type: 'error', text: res.error || 'Failed to save class subjects.' });
        return;
      }
      setLocalSubjects(res.snapshot.subjects);
      onCurriculumUpdated?.(res.snapshot.subjects);
      setFeedback({
        type: 'success',
        text: `Saved ${selectedSubjectIds.length} subject(s) for ${selectedClass} (${activeSection} Section).`,
      });
    } finally {
      setIsSavingSubjects(false);
    }
  };

  const handleAddInlineSubjectToClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSchoolAdmin || !selectedClass) return;
    const cleanName = newSubjectName.trim();
    if (cleanName.length < 2) {
      setFeedback({ type: 'error', text: 'Enter a subject name (at least 2 characters).' });
      return;
    }
    setFeedback(null);
    setIsSavingSubjects(true);
    try {
      const res = await academicEngine.saveClassSubjectsToServer(
        activeTenant.id,
        {
          classLevel: selectedClass,
          sectionCategory: activeSection,
          subjectIds: selectedSubjectIds,
          newSubjects: [
            {
              name: cleanName,
              code: newSubjectCode.trim() || undefined,
              category: newSubjectCategory,
              creditUnits: 3,
            },
          ],
        },
        userSession
      );
      if (!res.success || !res.snapshot) {
        setFeedback({ type: 'error', text: res.error || 'Failed to add subject to class.' });
        return;
      }
      setLocalSubjects(res.snapshot.subjects);
      onCurriculumUpdated?.(res.snapshot.subjects);
      setNewSubjectName('');
      setNewSubjectCode('');
      setFeedback({
        type: 'success',
        text: `Added "${cleanName}" and allocated it to ${selectedClass}.`,
      });
    } finally {
      setIsSavingSubjects(false);
    }
  };

  const handleCopyAllocationToSection = async () => {
    if (!isSchoolAdmin || !selectedClass) return;
    const classesInSec = sectionClasses[activeSection] || [];
    if (classesInSec.length <= 1) return;

    setFeedback(null);
    setIsSavingSubjects(true);
    try {
      let latestSnapshotSubjects = localSubjects;
      for (const targetClass of classesInSec) {
        const res = await academicEngine.saveClassSubjectsToServer(
          activeTenant.id,
          {
            classLevel: targetClass,
            sectionCategory: activeSection,
            subjectIds: selectedSubjectIds,
          },
          userSession
        );
        if (res.success && res.snapshot) {
          latestSnapshotSubjects = res.snapshot.subjects;
        }
      }
      setLocalSubjects(latestSnapshotSubjects);
      onCurriculumUpdated?.(latestSnapshotSubjects);
      setFeedback({
        type: 'success',
        text: `Applied ${selectedSubjectIds.length} subject(s) across all ${classesInSec.length} classes in ${activeSection} Section.`,
      });
    } finally {
      setIsSavingSubjects(false);
    }
  };

  const visibleSubjects = useMemo(() => {
    const matchingSection = localSubjects.filter((s) => s.sectionCategory === activeSection);
    if (!showOtherSectionsSubjects) {
      return matchingSection;
    }
    const others = localSubjects.filter((s) => s.sectionCategory !== activeSection);
    return [...matchingSection, ...others];
  }, [activeSection, localSubjects, showOtherSectionsSubjects]);

  const activeSectionClasses = sectionClasses[activeSection] || [];

  return (
    <div
      data-testid="class-curriculum-manager"
      className="m2-glass-card rounded-2xl border border-sky-400/25 p-5 sm:p-6 space-y-5"
    >
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400 shrink-0" />
            School Classes &amp; Class-Subject Allocation
          </h3>
        </div>
        <div className="text-xs font-mono text-slate-300 tabular-nums whitespace-nowrap shrink-0">
          {sectionClasses.Nursery.length +
            sectionClasses.Primary.length +
            sectionClasses.Secondary.length +
            (sectionClasses.Higher?.length || 0)}{' '}
          Classes · {localSubjects.length} Subjects
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(['Nursery', 'Primary', 'Secondary', 'Higher'] as SchoolSectionCategory[]).map((sec) => {
          const isActive = activeSection === sec;
          const count = (sectionClasses[sec] || []).length;
          return (
            <button
              key={sec}
              type="button"
              data-testid={`section-tab-${sec.toLowerCase()}`}
              onClick={() => setActiveSection(sec)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer ${
                isActive
                  ? 'bg-sky-600/25 border-sky-400 text-white shadow-[0_0_12px_rgba(56,189,248,0.18)]'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-sky-400/35 hover:text-white'
              }`}
            >
              <span>{sec} Section</span>
              <span className="font-mono tabular-nums text-[11px] text-sky-300">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/75 border-emerald-500/45 text-emerald-200'
              : 'bg-rose-950/75 border-rose-500/45 text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {!isSchoolAdmin && (
        <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/35 text-amber-200 text-xs">
          Read-only view.
        </div>
      )}

      {/* 2-Column Split Configurator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT: Classes in Section */}
        <div className="lg:col-span-5 space-y-3.5 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              {activeSection} Classes
            </h4>
            {isLoading && <span className="text-[11px] text-sky-400 font-mono">Syncing...</span>}
          </div>

          {isSchoolAdmin && (
            <>
              <form onSubmit={handleAddClass} className="flex gap-2">
                <input
                  type="text"
                  value={newClassInput}
                  onChange={(e) => setNewClassInput(e.target.value)}
                  data-testid="add-class-input"
                  placeholder={
                    activeSection === 'Nursery'
                      ? 'e.g. Nursery 3'
                      : activeSection === 'Primary'
                        ? 'e.g. Class 1 or Primary 1'
                        : activeSection === 'Higher'
                          ? 'e.g. 100 Level, ND 1, HND 2'
                          : 'e.g. JSS 1 or SSS 1'
                  }
                  className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  disabled={isSavingClasses || !newClassInput.trim()}
                  data-testid="add-class-btn"
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Class
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {SECTION_PRESETS[activeSection].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={isSavingClasses}
                    onClick={() => handleApplyPreset(preset.classes)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-sky-300 font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {/* Class List */}
          <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1" data-testid="configured-classes-list">
            {activeSectionClasses.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-400">
                No classes configured under {activeSection} Section yet. Add a class or load a preset above.
              </div>
            ) : (
              activeSectionClasses.map((cls) => {
                const isSelected = selectedClass === cls;
                const subjCount = subjectsCountByClass[cls] || 0;
                return (
                  <div
                    key={cls}
                    className={`rounded-xl border transition-colors flex items-center justify-between gap-2 px-3 py-2 ${
                      isSelected
                        ? 'bg-sky-600/20 border-sky-400 text-white'
                        : 'bg-slate-900/80 border-slate-800 text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`select-class-${cls}`}
                      onClick={() => setSelectedClass(cls)}
                      className="flex-1 min-w-0 text-left min-h-[36px] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-xs font-semibold truncate">{cls}</span>
                      <span className="text-[11px] font-mono tabular-nums text-sky-300 shrink-0">
                        {subjCount} {subjCount === 1 ? 'subject' : 'subjects'}
                      </span>
                    </button>

                    {isSchoolAdmin && (
                      <button
                        type="button"
                        disabled={isSavingClasses}
                        onClick={() => handleRemoveClass(cls)}
                        title={`Remove ${cls}`}
                        aria-label={`Remove ${cls}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Subjects Allocated to Selected Class */}
        <div className="lg:col-span-7 space-y-4 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
          {!selectedClass ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-6 text-slate-400 text-xs space-y-2">
              <BookOpen className="w-6 h-6 text-slate-500" />
              <p>Select or add a class in {activeSection} Section to allocate subjects.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Subjects for {selectedClass}</span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {activeSection} Section ·{' '}
                    <span className="font-mono tabular-nums text-emerald-300">
                      {selectedSubjectIds.length} selected
                    </span>
                  </p>
                </div>

                {isSchoolAdmin && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeSectionClasses.length > 1 && (
                      <button
                        type="button"
                        disabled={isSavingSubjects}
                        onClick={handleCopyAllocationToSection}
                        data-testid="copy-subjects-to-section-btn"
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200 font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Copy className="w-3.5 h-3.5 text-sky-400" />
                        Apply to All
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isSavingSubjects}
                      onClick={handleSaveClassSubjects}
                      data-testid="save-class-subjects-btn"
                      className="min-h-[40px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-md"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {isSavingSubjects ? 'Saving...' : 'Save Subjects'}
                    </button>
                  </div>
                )}
              </div>

              {/* Add New Subject Directly to Selected Class */}
              {isSchoolAdmin && (
                <form
                  onSubmit={handleAddInlineSubjectToClass}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-slate-900/70 border border-slate-800"
                >
                  <input
                    type="text"
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    data-testid="inline-subject-name-input"
                    placeholder={`Add new subject for ${selectedClass} (e.g. Phonics, Mathematics)`}
                    className="sm:col-span-5 min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                  <input
                    type="text"
                    value={newSubjectCode}
                    onChange={(e) => setNewSubjectCode(e.target.value)}
                    placeholder="Code (optional)"
                    className="sm:col-span-2 min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono uppercase text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                  <select
                    value={newSubjectCategory}
                    onChange={(e) => setNewSubjectCategory(e.target.value as SubjectCategory)}
                    aria-label="Subject Category"
                    className="sm:col-span-3 min-h-[44px] px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-400"
                  >
                    {SUBJECT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={isSavingSubjects || newSubjectName.trim().length < 2}
                    data-testid="inline-add-subject-btn"
                    className="sm:col-span-2 min-h-[44px] px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </form>
              )}

              {/* Subjects Toggle List */}
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Subjects in {selectedClass}</span>
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={showOtherSectionsSubjects}
                    onChange={(e) => setShowOtherSectionsSubjects(e.target.checked)}
                    className="accent-sky-400"
                  />
                  <span>Include subjects from other sections</span>
                </label>
              </div>

              <div
                data-testid="class-subjects-checklist"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1"
              >
                {visibleSubjects.map((subj) => {
                  const checked = selectedSubjectIds.includes(subj.id);
                  return (
                    <button
                      key={subj.id}
                      type="button"
                      disabled={!isSchoolAdmin}
                      data-testid={`toggle-class-subject-${subj.code}`}
                      onClick={() => handleToggleSubjectForClass(subj.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                        !isSchoolAdmin ? 'cursor-default' : 'cursor-pointer'
                      } ${
                        checked
                          ? 'bg-emerald-950/60 border-emerald-400/70 text-emerald-100'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                            checked
                              ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                              : 'border-slate-500 bg-slate-950'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{subj.name}</div>
                          <div className="text-[10px] font-mono text-slate-400 truncate">
                            {subj.code} · {subj.sectionCategory} · {subj.category}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
                {visibleSubjects.length === 0 && (
                  <div className="col-span-full p-4 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-400">
                    No subjects registered yet for {activeSection} Section. Add a subject above to allocate it to {selectedClass}.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
