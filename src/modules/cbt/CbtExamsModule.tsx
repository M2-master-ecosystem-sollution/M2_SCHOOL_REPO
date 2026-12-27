/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-19: CBT Exams, Quizzes & Homework Center (Visible to ALL roles)
 */

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Eye, EyeOff, Laptop, Plus, Trash2 } from 'lucide-react';
import { useM2Core } from '../../hooks/useM2Core';
import { opsRequest } from '../../lib/ops-api';

interface CbtQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  marks: number;
}

interface CbtExam {
  id: string;
  reference: string;
  title: string;
  examKind: 'CBT Exam' | 'Quiz' | 'Homework';
  subject: string;
  classLevel: string;
  durationMinutes: number;
  dueDate: string;
  instructions?: string;
  isPublished: boolean;
  questions: CbtQuestion[];
  totalMarks: number;
  createdByName: string;
  createdAt: string;
}

interface CbtSubmission {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  score: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  submittedAt: string;
}

export const CbtExamsModule: React.FC = () => {
  const { activeTenant, userSession } = useM2Core();
  const canAuthor = Boolean(
    userSession && ['school_admin', 'teacher', 'head_teacher'].includes(userSession.role)
  );
  const isStudent = userSession?.role === 'student';

  const [exams, setExams] = useState<CbtExam[]>([]);
  const [submissions, setSubmissions] = useState<CbtSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);

  // Builder state
  const [title, setTitle] = useState('');
  const [examKind, setExamKind] = useState<'CBT Exam' | 'Quiz' | 'Homework'>('CBT Exam');
  const [subject, setSubject] = useState('');
  const [classLevel, setClassLevel] = useState('JSS 1');
  const [durationMinutes, setDurationMinutes] = useState('20');
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [draftQuestions, setDraftQuestions] = useState<Array<{
    prompt: string;
    options: [string, string, string, string];
    correctIndex: number;
    marks: number;
  }>>([
    { prompt: '', options: ['', '', '', ''], correctIndex: 0, marks: 5 },
  ]);

  // Student runner state
  const [activeExam, setActiveExam] = useState<CbtExam | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<CbtSubmission | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await opsRequest<{ exams: CbtExam[]; submissions: CbtSubmission[] }>(
        `/api/ops/cbt?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setExams(data.exams || []);
      setSubmissions(data.submissions || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load CBT exams.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Countdown timer for active exam
  useEffect(() => {
    if (!activeExam || secondsLeft <= 0) return;
    const t = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [activeExam, secondsLeft]);

  const handleAddQuestion = () => {
    setDraftQuestions((prev) => [
      ...prev,
      { prompt: '', options: ['', '', '', ''], correctIndex: 0, marks: 5 },
    ]);
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await opsRequest<{ exam: CbtExam }>('/api/ops/cbt', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          title,
          examKind,
          subject,
          classLevel,
          durationMinutes: Number(durationMinutes) || 20,
          dueDate,
          isPublished: true,
          questions: draftQuestions,
        },
      });
      setExams((prev) => [res.exam, ...prev]);
      setTitle('');
      setSubject('');
      setDraftQuestions([{ prompt: '', options: ['', '', '', ''], correctIndex: 0, marks: 5 }]);
      setShowBuilder(false);
    } catch (err: any) {
      setError(err.message || 'Failed to publish exam.');
    }
  };

  const handleTogglePublish = async (exam: CbtExam) => {
    try {
      const res = await opsRequest<{ exam: CbtExam }>(`/api/ops/cbt/${exam.id}/publish`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, isPublished: !exam.isPublished },
      });
      setExams((prev) => prev.map((x) => (x.id === exam.id ? res.exam : x)));
    } catch (err: any) {
      setError(err.message || 'Failed to update publish status.');
    }
  };

  const handleDeleteExam = async (id: string) => {
    try {
      await opsRequest(`/api/ops/cbt/${id}?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        method: 'DELETE',
      });
      setExams((prev) => prev.filter((x) => x.id !== id));
      setSubmissions((prev) => prev.filter((s) => s.examId !== id));
    } catch (err: any) {
      setError(err.message || 'Failed to delete exam.');
    }
  };

  const handleStartExam = (exam: CbtExam) => {
    setActiveExam(exam);
    setAnswers({});
    setSecondsLeft(exam.durationMinutes * 60);
    setLastResult(null);
  };

  const handleSubmitExam = async () => {
    if (!activeExam || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await opsRequest<{ submission: CbtSubmission; exam: CbtExam }>(
        `/api/ops/cbt/${activeExam.id}/submit`,
        {
          method: 'POST',
          body: { tenantId: activeTenant.id, answers },
        }
      );
      setLastResult(res.submission);
      setSubmissions((prev) => [res.submission, ...prev]);
      setActiveExam(null);
      void loadData();
    } catch (err: any) {
      setError(err.message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-4 sm:p-5 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Laptop className="w-5 h-5 text-cyan-400" />
            CBT Exams &amp; Homework Center
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Online computer-based tests, quizzes, and auto-graded homework visible across all roles.
          </p>
        </div>
        {canAuthor && !activeExam && (
          <button
            type="button"
            onClick={() => setShowBuilder((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" /> {showBuilder ? 'Close Builder' : 'Create CBT / Homework'}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {lastResult && (
        <div className="rounded-2xl bg-emerald-950/80 border-2 border-emerald-400/60 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5 text-emerald-100">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <div>
              <div className="text-sm font-bold">Assessment Auto-Graded Successfully!</div>
              <div className="text-xs text-emerald-200">
                Score: {lastResult.score} / {lastResult.totalMarks} ({lastResult.percentage}%) · Grade {lastResult.grade}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastResult(null)}
            className="px-3 py-1 rounded-lg bg-emerald-900 border border-emerald-400/50 text-xs text-emerald-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeExam && (
        <div className="m2-glass-card rounded-2xl p-5 border-2 border-cyan-400/60 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-bold text-white">{activeExam.title}</h3>
              <p className="text-xs text-slate-400">{activeExam.subject} · {activeExam.classLevel} · {activeExam.totalMarks} marks</p>
            </div>
            <div className={`px-3 py-1.5 rounded-xl border-2 text-xs font-mono font-bold inline-flex items-center gap-1.5 ${
              secondsLeft < 60 ? 'bg-rose-950 border-rose-400 text-rose-200' : 'bg-slate-950 border-cyan-400/70 text-cyan-200'
            }`}>
              <Clock className="w-4 h-4" /> {mm}:{ss}
            </div>
          </div>

          <div className="space-y-4">
            {activeExam.questions.map((q, idx) => (
              <div key={q.id} className="rounded-xl bg-slate-950/80 border border-slate-700/80 p-4 space-y-2.5">
                <div className="text-xs sm:text-sm font-semibold text-white">
                  {idx + 1}. {q.prompt} <span className="text-slate-400 text-xs">({q.marks} pts)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = answers[q.id] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className={`text-left px-3 py-2 rounded-xl border-2 text-xs cursor-pointer transition-colors ${
                          selected
                            ? 'bg-blue-600/90 border-cyan-300 text-white font-semibold'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        <span className="font-mono mr-2">{String.fromCharCode(65 + optIdx)}.</span>
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActiveExam(null)}
              className="px-4 py-2 rounded-xl bg-slate-900 border-2 border-slate-600 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitExam}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 border-2 border-emerald-300/70 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit & Auto-Grade'}
            </button>
          </div>
        </div>
      )}

      {showBuilder && canAuthor && (
        <form onSubmit={handleCreateExam} className="m2-glass-card rounded-2xl p-4 sm:p-5 border border-cyan-500/40 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <input
              required
              placeholder="Title (e.g. Midterm Math CBT)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="lg:col-span-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <select
              value={examKind}
              onChange={(e) => setExamKind(e.target.value as any)}
              className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            >
              <option>CBT Exam</option>
              <option>Quiz</option>
              <option>Homework</option>
            </select>
            <input
              required
              placeholder="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <input
              placeholder="Class (e.g. JSS 1)"
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <input
              type="number"
              min={1}
              placeholder="Minutes"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>

          <div className="space-y-3">
            {draftQuestions.map((dq, qIdx) => (
              <div key={qIdx} className="rounded-xl bg-slate-950/75 border border-slate-700 p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    required
                    placeholder={`Question ${qIdx + 1}`}
                    value={dq.prompt}
                    onChange={(e) => {
                      const next = [...draftQuestions];
                      next[qIdx].prompt = e.target.value;
                      setDraftQuestions(next);
                    }}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    value={dq.marks}
                    onChange={(e) => {
                      const next = [...draftQuestions];
                      next[qIdx].marks = Number(e.target.value) || 1;
                      setDraftQuestions(next);
                    }}
                    className="w-16 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                    title="Marks"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {dq.options.map((opt, optIdx) => (
                    <div key={optIdx} className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        name={`correct-${qIdx}`}
                        checked={dq.correctIndex === optIdx}
                        onChange={() => {
                          const next = [...draftQuestions];
                          next[qIdx].correctIndex = optIdx;
                          setDraftQuestions(next);
                        }}
                        title="Mark as correct answer"
                      />
                      <input
                        required
                        placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                        value={opt}
                        onChange={(e) => {
                          const next = [...draftQuestions];
                          next[qIdx].options[optIdx] = e.target.value;
                          setDraftQuestions(next);
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleAddQuestion}
              className="px-3.5 py-2 rounded-xl bg-slate-900 border-2 border-cyan-400/60 text-cyan-100 text-xs font-semibold cursor-pointer"
            >
              + Add Question
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer"
            >
              Publish to All Roles
            </button>
          </div>
        </form>
      )}

      {!activeExam && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
            <h3 className="text-sm font-bold text-white">Published CBT &amp; Homework ({exams.length})</h3>
            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">Loading assessments...</div>
            ) : exams.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No CBT exams or homework posted yet. Once created by a teacher or admin, everyone can view them here.
              </div>
            ) : (
              <div className="space-y-2.5">
                {exams.map((exam) => {
                  const mySub = isStudent ? submissions.find((s) => s.examId === exam.id) : undefined;
                  const subCount = submissions.filter((s) => s.examId === exam.id).length;
                  return (
                    <div
                      key={exam.id}
                      className="rounded-xl bg-slate-950/75 border border-slate-700/80 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-bold text-white truncate">
                          {exam.title}
                        </div>
                        <div className="text-[11px] text-cyan-300">
                          {exam.examKind} · {exam.subject} · {exam.classLevel} · {exam.questions.length} Qs ({exam.totalMarks} marks)
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {exam.durationMinutes} min · Due {exam.dueDate} · By {exam.createdByName}
                          {!exam.isPublished && <span className="text-amber-300 font-semibold"> · Draft</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isStudent ? (
                          mySub ? (
                            <span className="px-3 py-1.5 rounded-xl bg-emerald-950 border border-emerald-400/50 text-emerald-200 text-xs font-bold">
                              {mySub.score}/{mySub.totalMarks} ({mySub.grade})
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStartExam(exam)}
                              className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer"
                            >
                              Start Exam
                            </button>
                          )
                        ) : (
                          <>
                            <span className="text-[11px] text-slate-300">{subCount} submitted</span>
                            {canAuthor && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleTogglePublish(exam)}
                                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
                                  title={exam.isPublished ? 'Unpublish' : 'Publish'}
                                >
                                  {exam.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteExam(exam.id)}
                                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 border border-slate-700 text-rose-300 cursor-pointer"
                                  title="Delete"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
            <h3 className="text-sm font-bold text-white">
              {isStudent ? 'My CBT Results' : 'Recent Submissions'} ({submissions.length})
            </h3>
            {submissions.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No submissions recorded yet.</div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {submissions.map((s) => (
                  <div key={s.id} className="rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2 flex items-center justify-between text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{s.studentName}</div>
                      <div className="text-[11px] text-slate-400">{s.studentId}</div>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <div className="font-bold text-emerald-300">{s.score}/{s.totalMarks}</div>
                      <div className="text-[10px] text-cyan-300">{s.percentage}% · {s.grade}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
