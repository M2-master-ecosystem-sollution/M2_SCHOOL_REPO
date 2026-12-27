/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-13: M2 Alpha Library
 * Universal syllabus reading hub stocked with Nursery, Primary, and Secondary
 * textbooks, interactive chapter reader, bookmarks, reading progress,
 * automatic missing-book notifications to School Admin, and M2 Alpha AI
 * curated single-click book upload exclusively for School Admin and Super Admin.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer, useIsModuleActive, useNestedTabBack } from '../../hooks/useGlobalBackHandler';
import {
  LibraryAiBookRecommendation,
  LibraryBookRecord,
  LibraryLevel,
  LibraryMissingBookRequest,
} from '../../core/types';
import {
  AlertTriangle,
  BellRing,
  BookOpen,
  Bookmark,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Globe,
  GraduationCap,
  Layers,
  Library,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  GlobalKnowledgeViewTab,
  GlobalKnowledgeWorkspace,
} from './GlobalKnowledgeWorkspace';

const LEVEL_LABELS: Record<LibraryLevel | 'all', string> = {
  all: 'All Levels',
  nursery: 'Nursery',
  primary: 'Primary',
  secondary: 'Secondary',
};

const LIBRARY_TAB_LABELS: Record<'catalog' | GlobalKnowledgeViewTab, string> = {
  catalog: 'Syllabus Textbooks',
  research: 'Global Knowledge Research',
  memory: 'Knowledge Memory Vault',
  domains: '40+ Domains & Connectors',
  architecture: 'Architecture & Verification',
};

export const M2AlphaLibraryModule: React.FC = () => {
  const { libraryEngine, userSession, activeTenant, connectivityDriver } = useM2Core();
  const isModuleActive = useIsModuleActive();

  const [books, setBooks] = useState<LibraryBookRecord[]>(() => libraryEngine.getAllBooks());
  const [missingRequests, setMissingRequests] = useState<LibraryMissingBookRequest[]>(() =>
    libraryEngine.getMissingBookRequests(
      userSession?.role === 'super_admin' ? undefined : activeTenant.id
    )
  );
  const [selectedLevel, setSelectedLevel] = useState<LibraryLevel | 'all'>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [bookmarksOnly, setBookmarksOnly] = useState<boolean>(false);
  const [activeLibraryTab, setActiveLibraryTab] = useState<'catalog' | GlobalKnowledgeViewTab>('catalog');

  // Automatic missing-book notification state
  const [autoNotifiedMessage, setAutoNotifiedMessage] = useState<string | null>(null);

  // Reader modal / panel state
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [activeChapterIdx, setActiveChapterIdx] = useState<number>(0);
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');

  // Upload book modal state (School Admin & Super Admin only)
  const [isPublishOpen, setIsPublishOpen] = useState<boolean>(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<string | null>(null);
  const [isUploadingBook, setIsUploadingBook] = useState<boolean>(false);
  const [newBookForm, setNewBookForm] = useState({
    title: '',
    subtitle: '',
    level: 'primary' as LibraryLevel,
    classRange: 'Primary 5',
    subject: 'Mathematics',
    syllabusCode: '',
    description: '',
    chapterTitle: '',
    learningObjective: '',
    chapterBody: '',
  });

  // M2 Alpha AI Auto-Search & Recommendation state (School Admin & Super Admin ONLY)
  const [allowAiAutoSearch, setAllowAiAutoSearch] = useState<boolean>(true);
  const [aiSearchQuery, setAiSearchQuery] = useState<string>('');
  const [aiTargetRequestId, setAiTargetRequestId] = useState<string | undefined>(undefined);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiRecommendation, setAiRecommendation] = useState<LibraryAiBookRecommendation | null>(null);
  const [isSingleClickUploading, setIsSingleClickUploading] = useState<boolean>(false);

  const [progressTick, setProgressTick] = useState(0);

  const canPublish = libraryEngine.canPublishBooks(userSession);
  const canUseAlphaAi = libraryEngine.canUseAlphaAi(userSession);
  const isSuperAdmin = userSession?.role === 'super_admin';

  useNestedTabBack<'catalog' | GlobalKnowledgeViewTab>({
    moduleId: 'MOD-13',
    activeTab: activeLibraryTab,
    setActiveTab: setActiveLibraryTab,
    getTabLabel: (tab) => LIBRARY_TAB_LABELS[tab] || 'Library',
  });

  useBackLayer({
    id: 'mod13-book-reader-fullscreen',
    priority: 'fullscreen',
    isOpen: Boolean(activeBookId),
    onClose: () => setActiveBookId(null),
    label: 'Book Reader',
  });

  useBackLayer({
    id: 'mod13-publish-book-modal',
    priority: 'modal',
    isOpen: isPublishOpen,
    onClose: () => setIsPublishOpen(false),
    label: 'Upload New Book',
    isDirty: () =>
      Boolean(
        newBookForm.title.trim() ||
          newBookForm.chapterTitle.trim() ||
          newBookForm.chapterBody.trim()
      ) && !isUploadingBook,
    isTransactionPending: () => isUploadingBook,
  });

  useEffect(() => {
    if (
      !isSuperAdmin &&
      (activeLibraryTab === 'domains' || activeLibraryTab === 'architecture' || activeLibraryTab === 'memory')
    ) {
      setActiveLibraryTab('catalog');
    }
  }, [isSuperAdmin, activeLibraryTab]);

  const refreshLocalState = useCallback(() => {
    setBooks(libraryEngine.getAllBooks());
    setMissingRequests(
      libraryEngine.getMissingBookRequests(
        userSession?.role === 'super_admin' ? undefined : activeTenant.id
      )
    );
    setProgressTick((t) => t + 1);
  }, [libraryEngine, userSession?.role, activeTenant.id]);

  useEffect(() => {
    if (!isModuleActive || !canPublish) return;
    const intent = connectivityDriver.consumeUiIntent('MOD-13');
    if (intent === 'open_upload') {
      setIsPublishOpen(true);
    }
  }, [isModuleActive, canPublish, connectivityDriver]);

  useEffect(() => {
    refreshLocalState();
    libraryEngine.syncCatalogAndRequestsFromServer(userSession, activeTenant.id);

    const unsubLib = libraryEngine.subscribe(refreshLocalState);
    const unsubBus = connectivityDriver.subscribeMany(
      ['library:book_requested', 'library:book_uploaded', 'library:ai_recommended'],
      () => {
        refreshLocalState();
      }
    );

    return () => {
      unsubLib();
      unsubBus();
    };
  }, [libraryEngine, connectivityDriver, userSession, activeTenant.id, refreshLocalState]);

  const userId = userSession?.id || 'guest';
  const userProgressMap = useMemo(() => {
    void progressTick;
    return libraryEngine.getUserProgressMap(userId);
  }, [libraryEngine, userId, progressTick]);

  const subjects = useMemo(() => {
    return ['All', ...libraryEngine.getSubjects(selectedLevel)];
  }, [libraryEngine, selectedLevel, books]);

  useEffect(() => {
    if (!subjects.includes(selectedSubject)) {
      setSelectedSubject('All');
    }
  }, [subjects, selectedSubject]);

  const filteredBooks = useMemo(() => {
    const base = libraryEngine.searchBooks(searchQuery, selectedLevel, selectedSubject);
    if (!bookmarksOnly) return base;
    return base.filter((b) => userProgressMap[b.id]?.isBookmarked);
  }, [libraryEngine, searchQuery, selectedLevel, selectedSubject, bookmarksOnly, userProgressMap, books]);

  // Automatic notification to School Admin when Teacher, Student, or Super Admin searches and finds 0 books
  useEffect(() => {
    const q = searchQuery.trim();
    if (!userSession || q.length < 3 || filteredBooks.length > 0 || activeBookId) {
      if (q.length === 0 || filteredBooks.length > 0) {
        setAutoNotifiedMessage(null);
      }
      return;
    }

    const shouldNotify =
      userSession.role === 'teacher' ||
      userSession.role === 'student' ||
      userSession.role === 'super_admin' ||
      userSession.role === 'head_teacher';

    if (!shouldNotify) return;

    const timer = window.setTimeout(async () => {
      const targetTenant = activeTenant.id || userSession.tenantId || 'apex-high';
      const result = await libraryEngine.reportMissingBookSearch({
        query: q,
        level: selectedLevel,
        subject: selectedSubject,
        tenantId: targetTenant,
        schoolName: activeTenant.name,
        actor: userSession,
      });

      if (result.request) {
        setAutoNotifiedMessage(
          `Book "${q}" is not yet in M2 Alpha Library. An automatic alert has been sent to your School Admin (${activeTenant.name}) to quickly upload it.`
        );
      }
    }, 550);

    return () => window.clearTimeout(timer);
  }, [searchQuery, filteredBooks.length, userSession, activeBookId, activeTenant.id, activeTenant.name, selectedLevel, selectedSubject, libraryEngine]);

  const stats = useMemo(() => libraryEngine.getStats(), [libraryEngine, books]);

  const activeBook = useMemo(
    () => (activeBookId ? books.find((b) => b.id === activeBookId) || null : null),
    [books, activeBookId]
  );

  const pendingMissingRequests = useMemo(
    () => missingRequests.filter((r) => r.status === 'pending' || r.status === 'ai_ready'),
    [missingRequests]
  );

  const handleOpenBook = (book: LibraryBookRecord) => {
    const saved = userProgressMap[book.id];
    const startIdx =
      saved && saved.lastChapterIndex >= 0 && saved.lastChapterIndex < book.chapters.length
        ? saved.lastChapterIndex
        : 0;
    setActiveBookId(book.id);
    setActiveChapterIdx(startIdx);
    const ch = book.chapters[startIdx];
    if (ch) {
      libraryEngine.markChapterRead(userId, book.id, startIdx, ch.id, false);
    }
  };

  const handleSelectChapter = (idx: number) => {
    if (!activeBook) return;
    if (idx < 0 || idx >= activeBook.chapters.length) return;
    setActiveChapterIdx(idx);
    const ch = activeBook.chapters[idx];
    if (ch) {
      libraryEngine.markChapterRead(userId, activeBook.id, idx, ch.id, false);
    }
  };

  const handleMarkChapterComplete = () => {
    if (!activeBook) return;
    const ch = activeBook.chapters[activeChapterIdx];
    if (!ch) return;
    libraryEngine.markChapterRead(userId, activeBook.id, activeChapterIdx, ch.id, true);
  };

  const handleToggleBookmark = (bookId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    libraryEngine.toggleBookmark(userId, bookId);
  };

  const handleRunAlphaAiSearch = async (queryText: string, requestId?: string, levelHint?: LibraryLevel | 'all', subjectHint?: string) => {
    if (!userSession || !canUseAlphaAi) return;
    const clean = queryText.trim();
    if (clean.length < 2) {
      setAiError('Enter at least 2 characters for M2 Alpha AI to search and recommend a book.');
      return;
    }

    setAiError(null);
    setPublishSuccess(null);
    setAiLoading(true);
    setAiTargetRequestId(requestId);
    setAiSearchQuery(clean);
    try {
      const rec = await libraryEngine.requestAlphaAiRecommendation(
        {
          query: clean,
          level: levelHint || selectedLevel,
          subject: subjectHint || selectedSubject,
          requestId,
          allowAiSearch: allowAiAutoSearch,
          tenantId: activeTenant.id,
        },
        userSession
      );
      setAiRecommendation(rec);
    } catch (err: any) {
      setAiError(err.message || 'M2 Alpha AI recommendation failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSingleClickAiUpload = async (rec: LibraryAiBookRecommendation, requestId?: string) => {
    if (!userSession || !canPublish) return;
    setAiError(null);
    setIsSingleClickUploading(true);
    try {
      const uploaded = await libraryEngine.uploadBookWithSingleClick(
        {
          title: rec.title,
          subtitle: rec.subtitle,
          level: rec.level,
          classRange: rec.classRange,
          subject: rec.subject,
          syllabusCode: rec.syllabusCode,
          description: rec.description,
          chapterTitle: rec.chapterTitle,
          learningObjective: rec.learningObjective,
          chapterBody: rec.chapterBody,
          aiCurated: true,
          aiRecommendationSummary: rec.recommendationSummary,
          targetTenantId: userSession.role === 'super_admin' ? 'global' : activeTenant.id,
        },
        userSession,
        requestId
      );
      setPublishSuccess(
        `Single-Click Upload Complete: "${uploaded.title}" (${LEVEL_LABELS[uploaded.level]}) is now live in M2 Alpha Library for Teachers & Students.`
      );
      setAiRecommendation(null);
      setAiTargetRequestId(undefined);
      setAiSearchQuery('');
    } catch (err: any) {
      setAiError(err.message || 'Unable to upload recommended book.');
    } finally {
      setIsSingleClickUploading(false);
    }
  };

  const handleOpenEditFromAi = (rec: LibraryAiBookRecommendation) => {
    setNewBookForm({
      title: rec.title,
      subtitle: rec.subtitle,
      level: rec.level,
      classRange: rec.classRange,
      subject: rec.subject,
      syllabusCode: rec.syllabusCode,
      description: rec.description,
      chapterTitle: rec.chapterTitle,
      learningObjective: rec.learningObjective,
      chapterBody: rec.chapterBody,
    });
    setIsPublishOpen(true);
  };

  const handlePublishBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishError(null);
    if (!userSession || !canPublish) return;
    setIsUploadingBook(true);
    try {
      const created = await libraryEngine.uploadBookWithSingleClick(
        {
          ...newBookForm,
          aiCurated: Boolean(aiRecommendation),
          aiRecommendationSummary: aiRecommendation?.recommendationSummary,
          targetTenantId: userSession.role === 'super_admin' ? 'global' : activeTenant.id,
        },
        userSession,
        aiTargetRequestId
      );
      setIsPublishOpen(false);
      setAiRecommendation(null);
      setAiTargetRequestId(undefined);
      setPublishSuccess(`Uploaded "${created.title}" into ${LEVEL_LABELS[created.level]} syllabus.`);
      setNewBookForm({
        title: '',
        subtitle: '',
        level: 'primary',
        classRange: 'Primary 5',
        subject: 'Mathematics',
        syllabusCode: '',
        description: '',
        chapterTitle: '',
        learningObjective: '',
        chapterBody: '',
      });
    } catch (err: any) {
      setPublishError(err.message || 'Unable to upload syllabus book.');
    } finally {
      setIsUploadingBook(false);
    }
  };

  const activeChapter = activeBook ? activeBook.chapters[activeChapterIdx] || activeBook.chapters[0] : null;
  const activeBookProgress = activeBook ? userProgressMap[activeBook.id] : undefined;
  const isChapterDone = Boolean(
    activeChapter && activeBookProgress?.completedChapterIds.includes(activeChapter.id)
  );

  const proseSizeClass =
    fontScale === 'sm' ? 'text-xs leading-relaxed' : fontScale === 'lg' ? 'text-base leading-loose' : 'text-sm leading-relaxed';

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="m2-glass-card rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            M2 Alpha Library
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canPublish && (
            <button
              type="button"
              onClick={() => {
                setPublishError(null);
                setIsPublishOpen(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#041121] font-bold text-xs border-2 border-sky-200/70 shadow-[0_8px_22px_rgba(56,189,248,0.35)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-all"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Upload New Book</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified Mode Navigation: Syllabus Textbooks vs Global Knowledge & Intelligence Foundation */}
      <div className="m2-glass-panel rounded-2xl p-1.5 flex flex-wrap gap-1.5">
        {(
          [
            { id: 'catalog', label: 'Syllabus Textbooks', icon: BookOpen, visible: true },
            { id: 'research', label: 'Global Knowledge Research', icon: Globe, visible: true },
            { id: 'memory', label: 'Knowledge Memory Vault', icon: Database, visible: isSuperAdmin },
            { id: 'domains', label: '40+ Domains & Connectors', icon: Layers, visible: isSuperAdmin },
            { id: 'architecture', label: 'Architecture & Verification', icon: ShieldCheck, visible: isSuperAdmin },
          ] as const
        )
          .filter((tab) => tab.visible)
          .map((tab) => {
            const Icon = tab.icon;
            const isActive = activeLibraryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveLibraryTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-sky-500 text-[#041121]'
                    : 'text-slate-300 hover:text-white hover:bg-slate-900/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </div>

      {/* Feedback Banner */}
      {publishSuccess && (
        <div className="m2-glass-card rounded-xl p-3.5 border-2 border-emerald-400/50 bg-emerald-950/50 text-emerald-100 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{publishSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setPublishSuccess(null)}
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeLibraryTab !== 'catalog' ? (
        <GlobalKnowledgeWorkspace
          activeTab={activeLibraryTab}
          libraryEngine={libraryEngine}
          userSession={userSession}
          activeTenantId={activeTenant.id}
          activeTenantName={activeTenant.name}
          onBookPublished={(created) => {
            setPublishSuccess(`Published "${created.title}" into ${LEVEL_LABELS[created.level]} syllabus.`);
            refreshLocalState();
          }}
        />
      ) : (
        <>
          {/* EXCLUSIVE SCHOOL ADMIN & SUPER ADMIN: M2 Alpha AI Auto-Search, Recommendations & Missing-Book Alerts */}
          {canUseAlphaAi && (
            <div className="m2-glass-card rounded-2xl p-4 sm:p-5 border-2 border-sky-500/40 bg-slate-950/75 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/20 border-2 border-sky-400/50 flex items-center justify-center text-sky-300 shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="flex items-center">
                <h2 className="text-sm sm:text-base font-bold text-white">
                  M2 Alpha AI
                </h2>
              </div>
            </div>

            <label className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700 cursor-pointer shrink-0 select-none">
              <input
                type="checkbox"
                checked={allowAiAutoSearch}
                onChange={(e) => setAllowAiAutoSearch(e.target.checked)}
                className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
              />
              <span className="text-xs font-semibold text-slate-100">
                Allow M2 Alpha AI Auto-Search
              </span>
            </label>
          </div>

          {/* Direct M2 Alpha AI Search Input */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Sparkles className="w-4 h-4 text-sky-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={aiSearchQuery}
                onChange={(e) => setAiSearchQuery(e.target.value)}
                placeholder="Ask M2 Alpha AI to search & recommend a book (e.g. Organic Chemistry Workbook SS2)..."
                className="m2-glass-input w-full pl-9 pr-3 py-2.5 rounded-xl text-xs"
              />
            </div>
            <button
              type="button"
              disabled={!allowAiAutoSearch || aiLoading || aiSearchQuery.trim().length < 2}
              onClick={() => handleRunAlphaAiSearch(aiSearchQuery)}
              className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-[#041121] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-all"
            >
              {aiLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Bot className="w-4 h-4" />
              )}
              <span>{aiLoading ? 'M2 Alpha AI Searching...' : 'M2 Alpha AI Auto-Search'}</span>
            </button>
          </div>

          {aiError && (
            <div className="p-3 rounded-xl bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{aiError}</span>
            </div>
          )}

          {/* M2 Alpha AI Recommendation Preview + Single-Click Upload */}
          {aiRecommendation && (
            <div className="rounded-xl p-4 bg-sky-950/35 border-2 border-sky-400/55 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold uppercase">
                      M2 Alpha AI Recommendation
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 uppercase">
                      {LEVEL_LABELS[aiRecommendation.level]} · {aiRecommendation.classRange}
                    </span>
                    <span className="text-sky-300">{aiRecommendation.syllabusCode}</span>
                  </div>
                  <h3 className="text-base font-bold text-white">{aiRecommendation.title}</h3>
                  <div className="text-xs text-sky-200 font-medium">{aiRecommendation.subtitle}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenEditFromAi(aiRecommendation)}
                    className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Customize
                  </button>
                  <button
                    type="button"
                    disabled={isSingleClickUploading}
                    onClick={() => handleSingleClickAiUpload(aiRecommendation, aiTargetRequestId)}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-[0_6px_18px_rgba(16,185,129,0.35)] cursor-pointer"
                  >
                    {isSingleClickUploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>{isSingleClickUploading ? 'Uploading...' : 'Single-Click Upload to Library'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-950/75 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-mono uppercase text-sky-300 font-bold">
                    AI Recommendation Summary
                  </div>
                  <p className="text-slate-200 leading-relaxed">{aiRecommendation.recommendationSummary}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-950/75 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-mono uppercase text-emerald-300 font-bold">
                    Curriculum Fit &amp; Audience
                  </div>
                  <p className="text-slate-200 leading-relaxed">
                    {aiRecommendation.curriculumFitReason} ({aiRecommendation.targetAudience})
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-950/65 border border-slate-800 text-xs space-y-1">
                <div className="font-semibold text-white">
                  Preview · {aiRecommendation.chapterTitle}
                </div>
                <p className="text-slate-300 line-clamp-3 whitespace-pre-line">
                  {aiRecommendation.chapterBody}
                </p>
              </div>
            </div>
          )}

          {/* Missing Book Alerts sent automatically by Teacher, Student, or Super Admin */}
          {pendingMissingRequests.length > 0 && (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <BellRing className="w-4 h-4 text-amber-400" />
                  Missing Book Notifications ({pendingMissingRequests.length})
                </h3>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                {pendingMissingRequests.slice(0, 6).map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-xl bg-slate-900/80 border border-amber-500/35 flex flex-col justify-between gap-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-white">“{req.query}”</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Searched by <strong className="text-slate-200">{req.requestedByName}</strong> ({req.requestedByRole.replace('_', ' ')})
                          {req.schoolName ? ` · ${req.schoolName}` : ''}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase shrink-0 border ${
                          req.status === 'ai_ready'
                            ? 'bg-sky-950/80 border-sky-400/50 text-sky-300'
                            : 'bg-amber-950/80 border-amber-400/50 text-amber-300'
                        }`}
                      >
                        {req.status === 'ai_ready' ? 'AI Ready' : 'Needs Upload'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {req.aiRecommendation ? (
                        <button
                          type="button"
                          disabled={isSingleClickUploading}
                          onClick={() => handleSingleClickAiUpload(req.aiRecommendation!, req.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Book</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!allowAiAutoSearch || aiLoading}
                          onClick={() => handleRunAlphaAiSearch(req.query, req.id, req.level, req.subject)}
                          className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Bot className="w-3.5 h-3.5" />
                          <span>Ask AI</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setAiTargetRequestId(req.id);
                          setNewBookForm((prev) => ({
                            ...prev,
                            title: req.query,
                            level: req.level && req.level !== 'all' ? req.level : prev.level,
                            subject: req.subject || prev.subject,
                          }));
                          setIsPublishOpen(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] cursor-pointer"
                      >
                        Manual Upload
                      </button>

                      <button
                        type="button"
                        onClick={() => userSession && libraryEngine.dismissMissingBookRequest(req.id, userSession)}
                        className="ml-auto text-slate-400 hover:text-white text-[11px] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Level KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setSelectedLevel('all')}
          className={`m2-glass-card rounded-2xl p-4 text-left transition-all cursor-pointer ${
            selectedLevel === 'all' ? 'border-sky-400/80 ring-2 ring-sky-400/25' : ''
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
            <span>Total Books</span>
            <BookOpen className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1.5 tabular-nums">{stats.totalBooks}</div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">{stats.totalChapters} total chapters</div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedLevel('nursery')}
          className={`m2-glass-card rounded-2xl p-4 text-left transition-all cursor-pointer ${
            selectedLevel === 'nursery' ? 'border-rose-400/80 ring-2 ring-rose-400/25' : ''
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
            <span>Nursery Syllabus</span>
            <Sparkles className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-rose-300 mt-1.5 tabular-nums">{stats.nurseryBooks}</div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedLevel('primary')}
          className={`m2-glass-card rounded-2xl p-4 text-left transition-all cursor-pointer ${
            selectedLevel === 'primary' ? 'border-sky-400/80 ring-2 ring-sky-400/25' : ''
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
            <span>Primary Syllabus</span>
            <GraduationCap className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-bold text-sky-300 mt-1.5 tabular-nums">{stats.primaryBooks}</div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedLevel('secondary')}
          className={`m2-glass-card rounded-2xl p-4 text-left transition-all cursor-pointer ${
            selectedLevel === 'secondary' ? 'border-emerald-400/80 ring-2 ring-emerald-400/25' : ''
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
            <span>Secondary Syllabus</span>
            <Library className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-300 mt-1.5 tabular-nums">{stats.secondaryBooks}</div>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="m2-glass-card rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'nursery', 'primary', 'secondary'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border-2 transition-all cursor-pointer whitespace-nowrap ${
                selectedLevel === lvl
                  ? 'bg-sky-500/20 border-sky-400 text-white shadow-[0_6px_16px_rgba(56,189,248,0.25)]'
                  : 'bg-slate-900/75 border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500'
              }`}
            >
              {LEVEL_LABELS[lvl]}
            </button>
          ))}

          <button
            type="button"
            onClick={() =>
              setSelectedSubject((prev) =>
                prev === 'English Reading & Writing' ? 'All' : 'English Reading & Writing'
              )
            }
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border-2 transition-all cursor-pointer whitespace-nowrap ${
              selectedSubject === 'English Reading & Writing'
                ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                : 'bg-slate-900/75 border-slate-700/80 text-slate-300 hover:text-white'
            }`}
          >
            English Reading &amp; Writing
          </button>

          <button
            type="button"
            onClick={() =>
              setSelectedSubject((prev) =>
                prev === 'Hausa Reading & Writing' ? 'All' : 'Hausa Reading & Writing'
              )
            }
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border-2 transition-all cursor-pointer whitespace-nowrap ${
              selectedSubject === 'Hausa Reading & Writing'
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                : 'bg-slate-900/75 border-slate-700/80 text-slate-300 hover:text-white'
            }`}
          >
            Hausa Reading &amp; Writing
          </button>

          <button
            type="button"
            onClick={() => setBookmarksOnly((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              bookmarksOnly
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-slate-900/75 border-slate-700/80 text-slate-300 hover:text-white'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Saved</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, subject, or syllabus code..."
              className="m2-glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
            />
          </div>

          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="m2-glass-input px-3 py-2 rounded-xl text-xs font-medium"
          >
            {subjects.map((subj) => (
              <option key={subj} value={subj}>
                {subj === 'All' ? 'All Subjects' : subj}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Interactive Book Reader View OR Catalog Grid */}
      {activeBook && activeChapter ? (
        <div className="m2-glass-card rounded-2xl overflow-hidden">
          {/* Reader Top Header */}
          <div className="p-4 sm:p-5 border-b-2 border-slate-800 bg-slate-950/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveBookId(null)}
                className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Library</span>
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span className={`px-2 py-0.5 rounded-lg border-2 font-bold uppercase ${activeBook.badgeColor}`}>
                    {LEVEL_LABELS[activeBook.level]}
                  </span>
                  <span className="text-slate-400">{activeBook.classRange}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-sky-400">{activeBook.syllabusCode}</span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-white truncate mt-1">
                  {activeBook.title}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center rounded-xl border-2 border-slate-700 bg-slate-900/90 p-0.5">
                {(['sm', 'md', 'lg'] as const).map((sz, i) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setFontScale(sz)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      fontScale === sz ? 'bg-sky-500 text-[#041121]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {i === 0 ? 'A-' : i === 1 ? 'A' : 'A+'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => handleToggleBookmark(activeBook.id)}
                className={`px-3 py-2 rounded-xl border-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  activeBookProgress?.isBookmarked
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{activeBookProgress?.isBookmarked ? 'Saved' : 'Save'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Chapter Sidebar */}
            <div className="lg:col-span-4 border-b-2 lg:border-b-0 lg:border-r-2 border-slate-800 bg-slate-950/60 p-4 space-y-3">
              <div className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400">
                Chapters ({activeBook.chapters.length})
              </div>
              <div className="space-y-2">
                {activeBook.chapters.map((ch, idx) => {
                  const done = activeBookProgress?.completedChapterIds.includes(ch.id);
                  const isCurrent = idx === activeChapterIdx;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => handleSelectChapter(idx)}
                      className={`w-full text-left p-3 rounded-xl border-2 transition-all cursor-pointer flex items-start justify-between gap-2 ${
                        isCurrent
                          ? 'bg-sky-500/15 border-sky-400 text-white'
                          : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{ch.title}</div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-1">
                          <Clock className="w-3 h-3" />
                          <span>{ch.estimatedMinutes} min read</span>
                        </div>
                      </div>
                      {done && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chapter Content Pane */}
            <div className="lg:col-span-8 p-5 sm:p-7 space-y-5 bg-slate-950/35">
              <div className="space-y-2 border-b-2 border-slate-800/80 pb-4">
                <div className="text-xs font-mono text-sky-400 font-semibold">
                  Chapter {activeChapter.chapterNumber} of {activeBook.chapters.length} · {activeChapter.estimatedMinutes} min study
                </div>
                <h3 className="text-xl font-bold text-white">{activeChapter.title}</h3>
              </div>

              {/* Learning Objectives */}
              <div className="rounded-xl p-4 bg-sky-950/35 border-2 border-sky-400/35 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Learning Objectives
                </div>
                <ul className="list-disc list-inside space-y-1 text-xs text-slate-200">
                  {activeChapter.learningObjectives.map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>

              {/* Lesson Paragraphs */}
              <div className={`space-y-4 text-slate-100 ${proseSizeClass}`}>
                {activeChapter.content.map((para, idx) => (
                  <p key={idx} className="bg-slate-900/55 border-2 border-slate-800/80 rounded-xl p-4 shadow-[0_8px_18px_rgba(0,0,0,0.45)]">
                    {para}
                  </p>
                ))}
              </div>

              {/* Key Takeaway */}
              <div className="rounded-xl p-4 bg-emerald-950/35 border-2 border-emerald-400/45 space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Key Syllabus Takeaway
                </div>
                <p className="text-xs sm:text-sm text-emerald-100 font-medium">
                  {activeChapter.keyTakeaway}
                </p>
              </div>

              {/* Reader Footer Controls */}
              <div className="pt-3 border-t-2 border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activeChapterIdx <= 0}
                    onClick={() => handleSelectChapter(activeChapterIdx - 1)}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer flex items-center gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeChapterIdx >= activeBook.chapters.length - 1}
                    onClick={() => handleSelectChapter(activeChapterIdx + 1)}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer flex items-center gap-1"
                  >
                    <span>Next Chapter</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleMarkChapterComplete}
                  className={`px-4 py-2 rounded-xl border-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                    isChapterDone
                      ? 'bg-emerald-600 border-emerald-300 text-white'
                      : 'bg-sky-500 hover:bg-sky-400 border-sky-200 text-[#041121]'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isChapterDone ? 'Chapter Completed' : 'Mark Chapter Complete'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : filteredBooks.length === 0 ? (
        <div className="m2-glass-card rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <BookOpen className="w-10 h-10 text-amber-400 mx-auto" />
          <h3 className="text-base font-bold text-white">No Syllabus Books Match Your Filter</h3>
          <p className="text-xs text-slate-300 max-w-lg mx-auto">
            {autoNotifiedMessage
              ? autoNotifiedMessage
              : 'Try switching between Nursery, Primary, and Secondary levels or clearing your search query.'}
          </p>

          {canUseAlphaAi && searchQuery.trim().length >= 2 && (
            <div className="pt-1">
              <button
                type="button"
                disabled={!allowAiAutoSearch || aiLoading}
                onClick={() => handleRunAlphaAiSearch(searchQuery)}
                className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-[#041121] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Bot className="w-4 h-4" />
                <span>Ask AI</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredBooks.map((book) => {
            const prog = userProgressMap[book.id];
            const completedCount = prog?.completedChapterIds.length || 0;
            const totalCount = book.chapters.length || 1;
            const pct = Math.round((completedCount / totalCount) * 100);
            const isSaved = Boolean(prog?.isBookmarked);

            return (
              <div
                key={book.id}
                onClick={() => handleOpenBook(book)}
                className="m2-glass-card rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer hover:border-sky-400/75 transition-all group"
              >
                <div>
                  {/* Stylized Syllabus Book Cover */}
                  <div className={`p-4 bg-gradient-to-br ${book.accentGradient} relative border-b-2 border-white/20`}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-950/75 border-2 border-white/25 text-[10px] font-bold uppercase tracking-wider text-white">
                        {LEVEL_LABELS[book.level]} · {book.classRange}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {book.aiCurated && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-950/85 border border-sky-300/60 text-[10px] font-mono text-sky-200 font-bold">
                            M2 Alpha AI
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => handleToggleBookmark(book.id, e)}
                          title={isSaved ? 'Remove bookmark' : 'Save book'}
                          className={`p-1.5 rounded-lg border-2 cursor-pointer transition-colors ${
                            isSaved
                              ? 'bg-amber-400 border-white text-slate-950'
                              : 'bg-slate-950/60 border-white/25 text-white hover:bg-slate-950'
                          }`}
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-5">
                      <div className="text-[11px] font-mono text-white/90 font-semibold">
                        {book.subject} · {book.syllabusCode}
                      </div>
                      <h3 className="text-base font-extrabold text-white leading-snug mt-1">
                        {book.title}
                      </h3>
                    </div>
                  </div>

                  {/* Book Metadata & Description */}
                  <div className="p-4 space-y-3">
                    <div className="text-xs font-semibold text-sky-300">{book.subtitle}</div>
                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                      {book.description}
                    </p>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                      <span className="truncate max-w-[60%]">By {book.author}</span>
                      <span className="font-mono font-semibold text-slate-300 tabular-nums">
                        {book.chapters.length} {book.chapters.length === 1 ? 'Chapter' : 'Chapters'}
                      </span>
                    </div>

                    {/* Reading Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Reading Progress</span>
                        <span className="font-mono font-bold text-emerald-300 tabular-nums">
                          {pct}% ({completedCount}/{totalCount})
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-900 border border-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Action Footer */}
                <div className="px-4 py-3 border-t-2 border-slate-800/80 bg-slate-950/50 flex items-center justify-between">
                  <span className="text-[11px] font-mono text-slate-400">{book.edition}</span>
                  <span className="px-3 py-1.5 rounded-xl bg-sky-500/20 group-hover:bg-sky-500 text-sky-300 group-hover:text-[#041121] border-2 border-sky-400/50 text-xs font-bold flex items-center gap-1 transition-all whitespace-nowrap">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Read Book</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Upload New Syllabus Book Modal (School Admin & Super Admin ONLY) */}
      {isPublishOpen && canPublish && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="m2-glass-card rounded-2xl max-w-xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-2 border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">Upload Syllabus Textbook</h3>
              <button
                type="button"
                onClick={() => setIsPublishOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {publishError && (
              <div className="p-3 rounded-xl bg-rose-950/70 border-2 border-rose-500/50 text-rose-200 text-xs">
                {publishError}
              </div>
            )}

            <form onSubmit={handlePublishBook} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-semibold text-slate-200">Book Title *</label>
                  <input
                    type="text"
                    required
                    value={newBookForm.title}
                    onChange={(e) => setNewBookForm({ ...newBookForm, title: e.target.value })}
                    placeholder="e.g. Primary Quantitative Reasoning"
                    className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-slate-200">School Level *</label>
                  <select
                    value={newBookForm.level}
                    onChange={(e) => setNewBookForm({ ...newBookForm, level: e.target.value as LibraryLevel })}
                    className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
                  >
                    <option value="nursery">Nursery</option>
                    <option value="primary">Primary</option>
                    <option value="secondary">Secondary</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block font-semibold text-slate-200">Class Range *</label>
                  <input
                    type="text"
                    required
                    value={newBookForm.classRange}
                    onChange={(e) => setNewBookForm({ ...newBookForm, classRange: e.target.value })}
                    placeholder="Primary 4 - 6"
                    className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-slate-200">Subject *</label>
                  <input
                    type="text"
                    required
                    value={newBookForm.subject}
                    onChange={(e) => setNewBookForm({ ...newBookForm, subject: e.target.value })}
                    placeholder="Mathematics"
                    className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-slate-200">Syllabus Code</label>
                  <input
                    type="text"
                    value={newBookForm.syllabusCode}
                    onChange={(e) => setNewBookForm({ ...newBookForm, syllabusCode: e.target.value })}
                    placeholder="NERDC-PRI-204"
                    className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-semibold text-slate-200">Subtitle / Overview</label>
                <input
                  type="text"
                  value={newBookForm.subtitle}
                  onChange={(e) => setNewBookForm({ ...newBookForm, subtitle: e.target.value })}
                  placeholder="Core Syllabus Workbook & Notes"
                  className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-semibold text-slate-200">Description</label>
                <textarea
                  rows={2}
                  value={newBookForm.description}
                  onChange={(e) => setNewBookForm({ ...newBookForm, description: e.target.value })}
                  placeholder="Short summary of curriculum topics covered..."
                  className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-semibold text-slate-200">Chapter 1 Title *</label>
                  <input
                    type="text"
                    required
                    value={newBookForm.chapterTitle}
                    onChange={(e) => setNewBookForm({ ...newBookForm, chapterTitle: e.target.value })}
                    placeholder="Chapter 1: Foundations"
                    className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-slate-200">Learning Objective</label>
                  <input
                    type="text"
                    value={newBookForm.learningObjective}
                    onChange={(e) => setNewBookForm({ ...newBookForm, learningObjective: e.target.value })}
                    placeholder="Understand core principles and solved examples."
                    className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-semibold text-slate-200">Lesson Reading Text *</label>
                <textarea
                  rows={5}
                  required
                  value={newBookForm.chapterBody}
                  onChange={(e) => setNewBookForm({ ...newBookForm, chapterBody: e.target.value })}
                  placeholder="Enter lesson paragraphs separated by blank lines..."
                  className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5 border-t-2 border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPublishOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-slate-200 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploadingBook}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 border-2 border-sky-200 text-[#041121] font-bold cursor-pointer"
                >
                  {isUploadingBook ? 'Uploading...' : 'Upload to M2 Alpha Library'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
