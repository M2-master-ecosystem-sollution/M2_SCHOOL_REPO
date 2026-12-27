/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Global Knowledge & Intelligence Workspace (MOD-13 Extension)
 * Tabs: Research | Domains & Connectors | Knowledge Memory Vault | Architecture & Verification
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  CheckCircle2,
  Compass,
  Database,
  ExternalLink,
  FileText,
  Globe,
  Languages,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ConnectorAvailabilityMetrics,
  EvidenceClassification,
  ExplanationLevel,
  GlobalDomainDefinition,
  GlobalResearchReport,
  KnowledgeLanguageEntry,
  KnowledgeMemoryBucket,
  KnowledgeMemoryRecord,
  ResearchDepthMode,
  SourceConnectorDefinition,
  SpecializedIntelligenceId,
  SpecializedIntelligenceProfile,
} from '../../core/knowledge-types';
import { LibraryBookRecord, LibraryLevel, TenantId, UserSession } from '../../core/types';
import { M2AlphaLibraryEngine } from '../../core/library-engine';
import { useBackLayer } from '../../hooks/useGlobalBackHandler';

export type GlobalKnowledgeViewTab = 'research' | 'domains' | 'memory' | 'architecture';

interface GlobalKnowledgeWorkspaceProps {
  activeTab: GlobalKnowledgeViewTab;
  libraryEngine: M2AlphaLibraryEngine;
  userSession: UserSession | null;
  activeTenantId: TenantId;
  activeTenantName: string;
  onBookPublished?: (book: LibraryBookRecord) => void;
}

const DEPTH_MODES: Array<{ value: ResearchDepthMode; label: string }> = [
  { value: 'quick', label: 'Quick Overview' },
  { value: 'deep', label: 'Deep Investigation' },
  { value: 'comparative', label: 'Comparative Analysis' },
  { value: 'historical', label: 'Historical Analysis' },
  { value: 'scientific', label: 'Scientific Research' },
  { value: 'legal', label: 'Legal Research' },
  { value: 'investigative', label: 'Investigative Verification' },
  { value: 'technical', label: 'Technical Deep-Dive' },
  { value: 'multidisciplinary', label: 'Multidisciplinary Synthesis' },
];

const EXPLANATION_LEVELS: Array<{ value: ExplanationLevel; label: string }> = [
  { value: 'beginner', label: 'Beginner (Plain Language)' },
  { value: 'intermediate', label: 'Intermediate (Applied)' },
  { value: 'advanced', label: 'Advanced (Methodological)' },
  { value: 'expert', label: 'Expert (Specialist Brief)' },
];

const EVIDENCE_LABELS: Record<EvidenceClassification, string> = {
  verified_official: 'Verified Official Record',
  peer_reviewed: 'Peer-Reviewed Research',
  multiple_source_corroboration: 'Multi-Source Corroboration',
  single_source: 'Single-Source Record',
  historical: 'Historical Record',
  expert_interpretation: 'Expert Interpretation',
  unverified_claim: 'Unverified Claim',
  conflicting_evidence: 'Conflicting Evidence',
  ai_generated_inference: 'AI-Generated Inference',
};

const BUCKET_LABELS: Record<KnowledgeMemoryBucket, string> = {
  permanent_reference: 'Permanent Reference',
  official_external_records: 'Official External Records',
  uploaded_documents: 'Uploaded Documents',
  temporary_research: 'Temporary Research',
  conversation_memory: 'Conversation Memory',
};

type ConnectorWithMetrics = SourceConnectorDefinition & {
  metrics?: ConnectorAvailabilityMetrics;
};

export const GlobalKnowledgeWorkspace: React.FC<GlobalKnowledgeWorkspaceProps> = ({
  activeTab,
  libraryEngine,
  userSession,
  activeTenantId,
  activeTenantName,
  onBookPublished,
}) => {
  const isSuperAdmin = userSession?.role === 'super_admin';
  const canManage = userSession?.role === 'school_admin' || isSuperAdmin;

  // Core metadata fetched from backend registries
  const [domains, setDomains] = useState<GlobalDomainDefinition[]>([]);
  const [modules, setModules] = useState<SpecializedIntelligenceProfile[]>([]);
  const [connectors, setConnectors] = useState<ConnectorWithMetrics[]>([]);
  const [languages, setLanguages] = useState<KnowledgeLanguageEntry[]>([]);
  const [telemetry, setTelemetry] = useState<any>(null);
  const [recentReports, setRecentReports] = useState<GlobalResearchReport[]>([]);
  const [loadingRegistry, setLoadingRegistry] = useState<boolean>(false);

  // Research workspace state
  const [query, setQuery] = useState<string>('');
  const [domainId, setDomainId] = useState<string>('auto');
  const [depth, setDepth] = useState<ResearchDepthMode>('deep');
  const [explanationLevel, setExplanationLevel] = useState<ExplanationLevel>('intermediate');
  const [languageCode, setLanguageCode] = useState<string>('en');
  const [country, setCountry] = useState<string>('');
  const [targetPeriod, setTargetPeriod] = useState<string>('');
  const [useAiSynthesis, setUseAiSynthesis] = useState<boolean>(false);
  const [researchLoading, setResearchLoading] = useState<boolean>(false);
  const [researchError, setResearchError] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<GlobalResearchReport | null>(null);
  const [showPipelineTrace, setShowPipelineTrace] = useState<boolean>(false);
  const [publishingBrief, setPublishingBrief] = useState<boolean>(false);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);

  // Domains & Connectors tab state
  const [domainSearch, setDomainSearch] = useState<string>('');
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [testingConnectorId, setTestingConnectorId] = useState<string | null>(null);
  const [connectorProbeNote, setConnectorProbeNote] = useState<string | null>(null);
  const [showNewDomainForm, setShowNewDomainForm] = useState<boolean>(false);
  const [newDomainForm, setNewDomainForm] = useState({
    technicalId: '',
    name: '',
    description: '',
    intelligenceModule: 'scientific' as SpecializedIntelligenceId,
    specializedInstructions: '',
    approvedSources: 'openalex, crossref, wikipedia',
  });
  const [domainSaveMsg, setDomainSaveMsg] = useState<string | null>(null);

  // Memory vault tab state
  const [memoryBucket, setMemoryBucket] = useState<KnowledgeMemoryBucket | 'all'>('all');
  const [memorySearch, setMemorySearch] = useState<string>('');
  const [memoryRecords, setMemoryRecords] = useState<KnowledgeMemoryRecord[]>([]);
  const [memoryLoading, setMemoryLoading] = useState<boolean>(false);
  const [memoryError, setMemoryError] = useState<string | null>(null);
  const [showMemoryForm, setShowMemoryForm] = useState<boolean>(false);
  const [memoryForm, setMemoryForm] = useState({
    bucket: 'permanent_reference' as KnowledgeMemoryBucket,
    domainId: 'DOM-20',
    title: '',
    summary: '',
    content: '',
    evidenceClassification: 'verified_official' as EvidenceClassification,
    verifiedKnowledge: true,
    longDocumentMode: false,
    sourceUrl: '',
  });
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editContentDraft, setEditContentDraft] = useState<string>('');

  useBackLayer({
    id: 'gk-new-domain-form',
    priority: 'nested',
    isOpen: activeTab === 'domains' && showNewDomainForm,
    label: 'Close new domain form',
    isDirty: () => Boolean(newDomainForm.name.trim() || newDomainForm.description.trim()),
    onClose: () => setShowNewDomainForm(false),
  });

  useBackLayer({
    id: 'gk-new-memory-form',
    priority: 'nested',
    isOpen: activeTab === 'memory' && showMemoryForm,
    label: 'Close memory entry form',
    isDirty: () => Boolean(memoryForm.title.trim() || memoryForm.content.trim()),
    onClose: () => setShowMemoryForm(false),
  });

  useBackLayer({
    id: 'gk-edit-memory-form',
    priority: 'nested',
    isOpen: activeTab === 'memory' && editingMemoryId !== null,
    label: 'Close memory editor',
    isDirty: () => Boolean(editContentDraft.trim()),
    onClose: () => setEditingMemoryId(null),
  });

  useBackLayer({
    id: 'gk-pipeline-trace',
    priority: 'nested',
    isOpen: activeTab === 'research' && showPipelineTrace,
    label: 'Hide pipeline trace',
    onClose: () => setShowPipelineTrace(false),
  });

  const loadMetadata = useCallback(async () => {
    setLoadingRegistry(true);
    try {
      const [domRes, modRes, langRes] = await Promise.all([
        libraryEngine.fetchGlobalKnowledge<{ domains: GlobalDomainDefinition[] }>('/api/library/knowledge/domains'),
        libraryEngine.fetchGlobalKnowledge<{ modules: SpecializedIntelligenceProfile[] }>('/api/library/knowledge/modules'),
        libraryEngine.fetchGlobalKnowledge<{ languages: KnowledgeLanguageEntry[] }>('/api/library/knowledge/languages'),
      ]);
      setDomains(domRes.domains || []);
      setModules(modRes.modules || []);
      setLanguages(langRes.languages || []);

      if (isSuperAdmin) {
        const [conRes, repRes] = await Promise.all([
          libraryEngine.fetchGlobalKnowledge<{ connectors: ConnectorWithMetrics[] }>('/api/library/knowledge/connectors'),
          libraryEngine.fetchGlobalKnowledge<{ telemetry: any; recentReports: GlobalResearchReport[] }>(
            '/api/library/knowledge/reports'
          ),
        ]);
        setConnectors(conRes.connectors || []);
        setTelemetry(repRes.telemetry || null);
        setRecentReports(repRes.recentReports || []);
      } else {
        setConnectors([]);
        setTelemetry(null);
        setRecentReports([]);
      }
    } catch (err: any) {
      setResearchError(err?.message || 'Unable to load Global Knowledge registries.');
    } finally {
      setLoadingRegistry(false);
    }
  }, [libraryEngine, isSuperAdmin]);

  const loadMemory = useCallback(async () => {
    setMemoryLoading(true);
    setMemoryError(null);
    try {
      const params = new URLSearchParams();
      if (memoryBucket !== 'all') params.set('bucket', memoryBucket);
      if (memorySearch.trim()) params.set('q', memorySearch.trim());
      if (userSession?.role !== 'super_admin') params.set('tenantId', activeTenantId);
      const res = await libraryEngine.fetchGlobalKnowledge<{ records: KnowledgeMemoryRecord[] }>(
        `/api/library/knowledge/memory?${params.toString()}`
      );
      setMemoryRecords(res.records || []);
    } catch (err: any) {
      setMemoryError(err?.message || 'Unable to load Knowledge Memory Vault.');
    } finally {
      setMemoryLoading(false);
    }
  }, [libraryEngine, memoryBucket, memorySearch, userSession?.role, activeTenantId]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    if (isSuperAdmin && activeTab === 'memory') {
      loadMemory();
    }
    if (isSuperAdmin && (activeTab === 'architecture' || activeTab === 'domains')) {
      loadMetadata();
    }
  }, [activeTab, loadMemory, loadMetadata, isSuperAdmin]);

  const selectedLangEntry = useMemo(
    () => languages.find((l) => l.code === languageCode),
    [languages, languageCode]
  );

  const filteredDomains = useMemo(() => {
    const q = domainSearch.trim().toLowerCase();
    return domains.filter((d) => {
      if (moduleFilter !== 'all' && d.intelligenceModule !== moduleFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.keywords.some((k) => k.includes(q))
      );
    });
  }, [domains, domainSearch, moduleFilter]);

  const handleRunResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) {
      setResearchError('Enter a research question (at least 2 characters).');
      return;
    }
    setResearchLoading(true);
    setResearchError(null);
    setPublishNotice(null);

    try {
      const res = await libraryEngine.fetchGlobalKnowledge<{ report: GlobalResearchReport }>(
        '/api/library/knowledge/research',
        {
          method: 'POST',
          body: {
            query: query.trim(),
            domainId: domainId === 'auto' ? undefined : domainId,
            depth,
            explanationLevel,
            languageCode,
            context: {
              country: country.trim() || undefined,
              targetDateOrPeriod: targetPeriod.trim() || undefined,
            },
            useAiSynthesis: canManage && useAiSynthesis,
            tenantId: userSession?.role === 'super_admin' ? 'global' : activeTenantId,
          },
        }
      );
      setActiveReport(res.report);
      loadMetadata();
    } catch (err: any) {
      setResearchError(err?.message || 'Research request failed.');
    } finally {
      setResearchLoading(false);
    }
  };

  const handlePublishResearchToCatalog = async () => {
    if (!activeReport || !userSession || !canManage) return;
    setPublishingBrief(true);
    setPublishNotice(null);
    try {
      const level: LibraryLevel =
        explanationLevel === 'beginner'
          ? 'primary'
          : 'secondary';
      const created = await libraryEngine.uploadBookWithSingleClick(
        {
          title: `Research Brief: ${activeReport.query.slice(0, 72)}`,
          subtitle: `${activeReport.domain.name} (${activeReport.worldwideContext.resolvedJurisdiction})`,
          level,
          classRange: explanationLevel === 'beginner' ? 'Primary 4 - 6' : 'SSS 1 - Staff Reference',
          subject: activeReport.domain.name,
          syllabusCode: `M2-${activeReport.domain.id}-${activeReport.depth.slice(0, 3).toUpperCase()}`,
          description: activeReport.answer.directAnswer.slice(0, 260),
          chapterTitle: `${activeReport.domain.name} — Evidence Summary`,
          learningObjective: `Examine verified findings across ${activeReport.sourcesConsulted.join(', ') || 'internal references'}.`,
          chapterBody: [
            activeReport.answer.directAnswer,
            activeReport.answer.detailedExplanation,
            `Verified References:\n${activeReport.answer.evidenceAndReferences.slice(0, 6).join('\n')}`,
            `Safety Notice: ${activeReport.safetyDisclaimer}`,
          ].join('\n\n'),
          aiCurated: activeReport.aiSynthesisUsed,
          aiRecommendationSummary: `${activeReport.retrievedDocuments.length} source record(s) verified across ${activeReport.domain.name}.`,
        },
        userSession
      );
      setPublishNotice(`Published "${created.title}" into M2 Alpha Library syllabus catalog.`);
      onBookPublished?.(created);
    } catch (err: any) {
      setPublishNotice(err?.message || 'Unable to publish research brief to catalog.');
    } finally {
      setPublishingBrief(false);
    }
  };

  const handleTestConnector = async (connectorId: string) => {
    if (!canManage) return;
    setTestingConnectorId(connectorId);
    setConnectorProbeNote(null);
    try {
      const res = await libraryEngine.fetchGlobalKnowledge<{
        result: { name: string; ok: boolean; latencyMs?: number; sampleCount: number; error?: string };
      }>(`/api/library/knowledge/connectors/${encodeURIComponent(connectorId)}/test`, {
        method: 'POST',
        body: {},
      });
      setConnectorProbeNote(
        `${res.result.name}: Operational (${res.result.sampleCount} live record(s) returned in ${res.result.latencyMs || 0} ms).`
      );
    } catch (err: any) {
      setConnectorProbeNote(`${connectorId} probe note: ${err?.message || 'Endpoint unreachable.'}`);
    } finally {
      setTestingConnectorId(null);
      loadMetadata();
    }
  };

  const handleRegisterCustomDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setDomainSaveMsg(null);
    try {
      const sourcesList = newDomainForm.approvedSources
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await libraryEngine.fetchGlobalKnowledge<{ domain: GlobalDomainDefinition }>(
        '/api/library/knowledge/domains',
        {
          method: 'POST',
          body: {
            technicalId: newDomainForm.technicalId,
            name: newDomainForm.name,
            description: newDomainForm.description,
            intelligenceModule: newDomainForm.intelligenceModule,
            specializedInstructions: newDomainForm.specializedInstructions,
            approvedSources: sourcesList,
          },
        }
      );
      setDomainSaveMsg(`Registered ${res.domain.id}: ${res.domain.name}.`);
      setNewDomainForm({
        technicalId: '',
        name: '',
        description: '',
        intelligenceModule: 'scientific',
        specializedInstructions: '',
        approvedSources: 'openalex, crossref, wikipedia',
      });
      setShowNewDomainForm(false);
      loadMetadata();
    } catch (err: any) {
      setDomainSaveMsg(err?.message || 'Failed to register custom domain.');
    }
  };

  const handleCreateMemoryRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setMemoryError(null);
    try {
      await libraryEngine.fetchGlobalKnowledge('/api/library/knowledge/memory', {
        method: 'POST',
        body: {
          bucket: memoryForm.longDocumentMode ? 'uploaded_documents' : memoryForm.bucket,
          domainId: memoryForm.domainId,
          title: memoryForm.title,
          summary: memoryForm.summary,
          content: memoryForm.content,
          evidenceClassification: memoryForm.evidenceClassification,
          verifiedKnowledge: memoryForm.verifiedKnowledge,
          longDocumentMode: memoryForm.longDocumentMode,
          sourceUrl: memoryForm.sourceUrl.trim() || undefined,
          sourceUrls: memoryForm.sourceUrl.trim() ? [memoryForm.sourceUrl.trim()] : [],
          tenantId: userSession?.role === 'super_admin' ? 'global' : activeTenantId,
        },
      });
      setMemoryForm({
        bucket: 'permanent_reference',
        domainId: 'DOM-20',
        title: '',
        summary: '',
        content: '',
        evidenceClassification: 'verified_official',
        verifiedKnowledge: true,
        longDocumentMode: false,
        sourceUrl: '',
      });
      setShowMemoryForm(false);
      loadMemory();
      loadMetadata();
    } catch (err: any) {
      setMemoryError(err?.message || 'Memory write rejected.');
    }
  };

  const handleSaveMemoryEdit = async (id: string) => {
    if (!canManage || !editContentDraft.trim()) return;
    setMemoryError(null);
    try {
      await libraryEngine.fetchGlobalKnowledge(`/api/library/knowledge/memory/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: {
          content: editContentDraft.trim(),
          changeReason: 'Verified factual correction via Knowledge Memory Vault',
        },
      });
      setEditingMemoryId(null);
      setEditContentDraft('');
      loadMemory();
    } catch (err: any) {
      setMemoryError(err?.message || 'Failed to update record.');
    }
  };

  const handleDeleteMemoryRecord = async (id: string) => {
    if (!canManage) return;
    try {
      await libraryEngine.fetchGlobalKnowledge(`/api/library/knowledge/memory/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      loadMemory();
      loadMetadata();
    } catch (err: any) {
      setMemoryError(err?.message || 'Failed to delete memory record.');
    }
  };

  // ==================== TAB 1: GLOBAL RESEARCH ENGINE ====================
  if (activeTab === 'research') {
    return (
      <div className="space-y-6">
        <form onSubmit={handleRunResearch} className="m2-glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-sky-500/20 pb-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Globe className="w-5 h-5 text-sky-400" />
                M2 Global Knowledge &amp; Evidence Research
              </h2>
            </div>
            <div className="text-[11px] font-mono text-sky-300">
              {isSuperAdmin
                ? `${domains.length || 40} Domains · ${connectors.length || 13} Connectors · ${activeTenantName}`
                : activeTenantName}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-8 relative">
              <Search className="w-4 h-4 text-sky-400 absolute left-3.5 top-3.5 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Investigate medicine, law, Sharia, public policy, science, history, cybersecurity, or society..."
                className="m2-glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
              />
            </div>

            <div className="lg:col-span-4">
              <button
                type="submit"
                disabled={researchLoading || query.trim().length < 2}
                className="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-[#041121] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {researchLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Compass className="w-4 h-4" />}
                <span>{researchLoading ? 'Searching...' : 'Investigate'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[11px] font-mono uppercase text-slate-400">Knowledge Domain</span>
              <select
                value={domainId}
                onChange={(e) => setDomainId(e.target.value)}
                className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
              >
                <option value="auto">Auto-Classify Domain</option>
                {domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.id} · {d.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-[11px] font-mono uppercase text-slate-400">Research Depth</span>
              <select
                value={depth}
                onChange={(e) => setDepth(e.target.value as ResearchDepthMode)}
                className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
              >
                {DEPTH_MODES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-[11px] font-mono uppercase text-slate-400">Explanation Level</span>
              <select
                value={explanationLevel}
                onChange={(e) => setExplanationLevel(e.target.value as ExplanationLevel)}
                className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
              >
                {EXPLANATION_LEVELS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-[11px] font-mono uppercase text-slate-400">Language</span>
              <select
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
                className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.code}){lang.languageTestingPassed ? '' : ' — Untested'}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-[11px] font-mono uppercase text-slate-400">Country / Jurisdiction</span>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="e.g. Nigeria, UK, Global"
                className="m2-glass-input w-full px-3 py-2 rounded-xl text-xs"
              />
            </label>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <input
                type="text"
                value={targetPeriod}
                onChange={(e) => setTargetPeriod(e.target.value)}
                placeholder="Target year or period (optional)"
                className="m2-glass-input px-3 py-1.5 rounded-lg text-xs w-56"
              />
              {selectedLangEntry && !selectedLangEntry.languageTestingPassed && (
                <span className="text-amber-300 text-xs flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Untested language ({selectedLangEntry.name}) — full fluency is not guaranteed.
                </span>
              )}
            </div>

            {canManage ? (
              <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-sky-500/35 cursor-pointer select-none text-xs">
                <input
                  type="checkbox"
                  checked={useAiSynthesis}
                  onChange={(e) => setUseAiSynthesis(e.target.checked)}
                  className="w-4 h-4 accent-sky-400 cursor-pointer"
                />
                <Bot className="w-4 h-4 text-sky-400" />
                <span className="text-slate-100 font-semibold">
                  Include AI Grounded Synthesis
                </span>
              </label>
            ) : (
              <span className="text-[11px] font-mono text-slate-400">
                Repository Research
              </span>
            )}
          </div>
        </form>

        {researchError && (
          <div className="p-3.5 rounded-xl bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{researchError}</span>
          </div>
        )}

        {activeReport && (
          <div className="space-y-4">
            {/* Non-Impersonation & Safety Boundary Header */}
            <div className="p-4 rounded-xl bg-amber-950/35 border border-amber-500/40 text-xs text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-amber-200">
                    {activeReport.domain.id} · {activeReport.domain.name} · {activeReport.intelligenceProfile.name}
                  </div>
                  <p className="mt-0.5 leading-relaxed">{activeReport.safetyDisclaimer}</p>
                </div>
              </div>

              {canManage && (
                <button
                  type="button"
                  disabled={publishingBrief}
                  onClick={handlePublishResearchToCatalog}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {publishingBrief ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>Publish Brief</span>
                </button>
              )}
            </div>

            {publishNotice && (
              <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/45 text-emerald-200 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{publishNotice}</span>
              </div>
            )}

            {activeReport.worldwideContext.clarificationNeeded && (
              <div className="p-3.5 rounded-xl bg-sky-950/50 border border-sky-400/50 text-sky-100 text-xs space-y-1">
                <div className="font-bold text-sky-300">Jurisdiction Clarification Recommended</div>
                {activeReport.worldwideContext.clarificationQuestions.map((q, i) => (
                  <p key={i}>{q}</p>
                ))}
              </div>
            )}

            {activeReport.aiSynthesisWarning && (
              <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/45 text-amber-200 text-xs">
                {activeReport.aiSynthesisWarning}
              </div>
            )}

            {/* Main Answer Sections */}
            <div className="m2-glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 text-[11px] font-mono text-slate-400">
                <span>
                  Depth: {activeReport.depth} · Level: {activeReport.explanationLevel} · Jurisdiction:{' '}
                  {activeReport.worldwideContext.resolvedJurisdiction}
                </span>
                <span>
                  {activeReport.retrievedDocuments.length} Evidence Record(s) · {activeReport.durationMs} ms ·{' '}
                  {activeReport.aiSynthesisUsed ? `AI Grounded (${activeReport.aiSynthesisModel})` : 'Repository Direct'}
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-sky-300 font-bold">Direct Answer</h3>
                <p className="text-sm text-white leading-relaxed">{activeReport.answer.directAnswer}</p>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                <h3 className="text-xs font-mono uppercase tracking-wider text-sky-300 font-bold">
                  Detailed Explanation
                </h3>
                <div className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                  {activeReport.answer.detailedExplanation}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
                <div className="space-y-1.5">
                  <h4 className="text-[11px] font-mono uppercase text-emerald-300 font-bold">
                    Step-by-Step Verification Guidance
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {activeReport.answer.stepByStepGuidance.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1.5">
                  <h4 className="text-[11px] font-mono uppercase text-amber-300 font-bold">
                    Unverifiable Aspects &amp; Limitations
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {activeReport.limitationsAndUncertainty.map((lim, i) => (
                      <li key={i}>• {lim}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {activeReport.contradictionsDetected.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/40 space-y-2">
                  <h4 className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-rose-400" />
                    Conflicting / Divergent Evidence Detected ({activeReport.contradictionsDetected.length})
                  </h4>
                  {activeReport.contradictionsDetected.map((c, idx) => (
                    <div key={idx} className="text-xs text-slate-200 border-t border-rose-500/20 pt-2">
                      <div className="font-semibold text-white">{c.topic}</div>
                      <p className="text-slate-300 mt-0.5">{c.explanation}</p>
                      <div className="text-[11px] text-rose-200 mt-1">
                        Source A: {c.sourceA} · Source B: {c.sourceB}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Evidence Classification Tally */}
              <div className="pt-2 border-t border-slate-800/80 space-y-2">
                <h4 className="text-[11px] font-mono uppercase text-slate-400">
                  Evidence Classification
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
                  {(Object.keys(EVIDENCE_LABELS) as EvidenceClassification[]).map((key) => (
                    <div key={key} className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                      <div className="text-[10px] font-mono text-slate-400 truncate">{EVIDENCE_LABELS[key]}</div>
                      <div className="text-sm font-bold text-white">{activeReport.evidenceSummary[key] || 0}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Citations & Provenance List */}
              <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
                <h4 className="text-[11px] font-mono uppercase text-sky-300 font-bold">
                  Citations &amp; Sources ({activeReport.retrievedDocuments.length})
                </h4>
                {activeReport.retrievedDocuments.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No matching records found.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeReport.retrievedDocuments.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-white">{doc.title}</span>
                          <span className="text-[11px] font-mono text-sky-300">
                            {EVIDENCE_LABELS[doc.evidenceClassification]} · {doc.connectorName}
                            {doc.publishedDate ? ` · ${doc.publishedDate}` : ''}
                          </span>
                        </div>
                        <p className="text-slate-300 leading-relaxed">{doc.snippet}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-1">
                          <span>{doc.verificationNotes}</span>
                          {doc.url.startsWith('https://') && (
                            <a
                              href={doc.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sky-400 hover:text-sky-300 flex items-center gap-1 font-semibold"
                            >
                              <span>Verify Source</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Sources Consulted vs Not Consulted + 15-Step Pipeline Trace (Super Admin only) */}
              {isSuperAdmin && (
                <>
                  <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="text-slate-400">
                      Consulted: <span className="text-emerald-300">{activeReport.sourcesConsulted.join(', ') || 'None'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPipelineTrace((v) => !v)}
                      className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer text-left sm:text-right"
                    >
                      {showPipelineTrace ? 'Hide Trace' : 'Workflow Trace'}
                    </button>
                  </div>

                  {showPipelineTrace && (
                    <div className="p-3 rounded-xl bg-slate-950/85 border border-slate-800 space-y-1.5 text-xs">
                      {activeReport.pipelineSteps.map((step) => (
                        <div key={step.stepNumber} className="flex items-start gap-2">
                          <span className="font-mono text-sky-400 shrink-0">
                            {String(step.stepNumber).padStart(2, '0')}.
                          </span>
                          <div>
                            <span className="font-semibold text-white">{step.label}: </span>
                            <span className="text-slate-300">{step.detail}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== TAB 2: DOMAINS & SOURCE CONNECTORS (SUPER ADMIN ONLY) ====================
  if (activeTab === 'domains' && isSuperAdmin) {
    return (
      <div className="space-y-6">
        {/* 7 Specialized Intelligence Modules */}
        <section className="m2-glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-sky-400" />
                7 Specialized Intelligence Modules
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {modules.map((mod) => (
              <div key={mod.id} className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white text-sm">{mod.name}</span>
                  <span className="text-[11px] font-mono text-sky-300">{mod.domainIds.length} Domains</span>
                </div>
                <div className="text-[11px] text-sky-200">{mod.subtitle}</div>
                <p className="text-slate-300 leading-relaxed">{mod.description}</p>
                <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                  Sources: {mod.approvedSourceIds.join(', ')}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Dynamic 40+ Domain Registry */}
        <section className="m2-glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">
                Global Domain Registry ({domains.length} Domains)
              </h2>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => setShowNewDomainForm((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#041121] font-bold text-xs flex items-center gap-1.5 cursor-pointer self-start"
              >
                <Plus className="w-4 h-4" />
                <span>Register New Domain</span>
              </button>
            )}
          </div>

          {domainSaveMsg && (
            <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs">
              {domainSaveMsg}
            </div>
          )}

          {showNewDomainForm && canManage && (
            <form
              onSubmit={handleRegisterCustomDomain}
              className="p-4 rounded-xl bg-slate-950/85 border border-sky-500/40 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs"
            >
              <input
                type="text"
                required
                value={newDomainForm.technicalId}
                onChange={(e) => setNewDomainForm((p) => ({ ...p, technicalId: e.target.value }))}
                placeholder="Technical ID (e.g. marine_oceanography)"
                className="m2-glass-input px-3 py-2 rounded-lg"
              />
              <input
                type="text"
                required
                value={newDomainForm.name}
                onChange={(e) => setNewDomainForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Display Name (e.g. Marine & Ocean Sciences)"
                className="m2-glass-input px-3 py-2 rounded-lg"
              />
              <select
                value={newDomainForm.intelligenceModule}
                onChange={(e) =>
                  setNewDomainForm((p) => ({
                    ...p,
                    intelligenceModule: e.target.value as SpecializedIntelligenceId,
                  }))
                }
                className="m2-glass-input px-3 py-2 rounded-lg"
              >
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newDomainForm.approvedSources}
                onChange={(e) => setNewDomainForm((p) => ({ ...p, approvedSources: e.target.value }))}
                placeholder="Comma-separated connector IDs"
                className="m2-glass-input px-3 py-2 rounded-lg"
              />
              <input
                type="text"
                required
                value={newDomainForm.description}
                onChange={(e) => setNewDomainForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Domain coverage description"
                className="m2-glass-input px-3 py-2 rounded-lg md:col-span-2"
              />
              <textarea
                rows={2}
                value={newDomainForm.specializedInstructions}
                onChange={(e) =>
                  setNewDomainForm((p) => ({ ...p, specializedInstructions: e.target.value }))
                }
                placeholder="Specialized domain research instructions"
                className="m2-glass-input px-3 py-2 rounded-lg md:col-span-2"
              />
              <div className="md:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewDomainForm(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                >
                  Save Domain
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={domainSearch}
              onChange={(e) => setDomainSearch(e.target.value)}
              placeholder="Filter 40+ domains by keyword or name..."
              className="m2-glass-input flex-1 px-3.5 py-2 rounded-xl text-xs"
            />
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="m2-glass-input px-3 py-2 rounded-xl text-xs"
            >
              <option value="all">All Intelligence Modules</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredDomains.map((dom) => (
              <div key={dom.id} className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{dom.name}</span>
                  <span className="font-mono text-[11px] text-sky-300 shrink-0">{dom.id}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{dom.description}</p>
                <div className="text-[11px] font-mono text-slate-400 pt-1">
                  Module: {dom.intelligenceModule} · Sources: {dom.approvedSources.join(', ')}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Unified External Source Connector Registry */}
        <section className="m2-glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Database className="w-5 h-5 text-emerald-400" />
                Source Connectors ({connectors.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={loadMetadata}
              className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer self-start"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRegistry ? 'animate-spin' : ''}`} />
              <span>Refresh Status</span>
            </button>
          </div>

          {connectorProbeNote && (
            <div className="p-3 rounded-xl bg-sky-950/55 border border-sky-400/45 text-sky-100 text-xs">
              {connectorProbeNote}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {connectors.map((c) => {
              const status = c.metrics?.status || 'untested';
              const statusColor =
                status === 'operational'
                  ? 'text-emerald-300'
                  : status === 'degraded'
                  ? 'text-amber-300'
                  : status === 'unavailable'
                  ? 'text-rose-300'
                  : 'text-slate-400';

              return (
                <div key={c.id} className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">{c.name}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {c.category} · {c.id} · {c.rateLimitPerMinute} req/min
                      </div>
                    </div>
                    <span className={`text-[11px] font-mono uppercase font-bold ${statusColor}`}>
                      {status}
                    </span>
                  </div>

                  <p className="text-slate-300">{c.description}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800 text-[11px] text-slate-400">
                    <span>
                      License: {c.licenseType}
                      {c.metrics?.lastLatencyMs ? ` · ${c.metrics.lastLatencyMs} ms` : ''}
                    </span>

                    {canManage && (
                      <button
                        type="button"
                        disabled={testingConnectorId === c.id}
                        onClick={() => handleTestConnector(c.id)}
                        className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-semibold cursor-pointer flex items-center gap-1"
                      >
                        {testingConnectorId === c.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        <span>Run Live Probe</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // ==================== TAB 3: 5-BUCKET KNOWLEDGE MEMORY VAULT (SUPER ADMIN ONLY) ====================
  if (activeTab === 'memory' && isSuperAdmin) {
    return (
      <div className="space-y-5">
        <div className="m2-glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-sky-400" />
                Knowledge Memory Vault
              </h2>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => setShowMemoryForm((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer self-start"
              >
                <Plus className="w-4 h-4" />
                <span>Add Record</span>
              </button>
            )}
          </div>

          {memoryError && (
            <div className="p-3 rounded-xl bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs">
              {memoryError}
            </div>
          )}

          {showMemoryForm && canManage && (
            <form
              onSubmit={handleCreateMemoryRecord}
              className="p-4 rounded-xl bg-slate-950/85 border border-sky-500/40 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={memoryForm.bucket}
                  onChange={(e) =>
                    setMemoryForm((p) => ({ ...p, bucket: e.target.value as KnowledgeMemoryBucket }))
                  }
                  className="m2-glass-input px-3 py-2 rounded-lg"
                >
                  {(Object.keys(BUCKET_LABELS) as KnowledgeMemoryBucket[]).map((b) => (
                    <option key={b} value={b}>
                      {BUCKET_LABELS[b]}
                    </option>
                  ))}
                </select>
                <select
                  value={memoryForm.domainId}
                  onChange={(e) => setMemoryForm((p) => ({ ...p, domainId: e.target.value }))}
                  className="m2-glass-input px-3 py-2 rounded-lg"
                >
                  {domains.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.id} · {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={memoryForm.evidenceClassification}
                  onChange={(e) =>
                    setMemoryForm((p) => ({
                      ...p,
                      evidenceClassification: e.target.value as EvidenceClassification,
                    }))
                  }
                  className="m2-glass-input px-3 py-2 rounded-lg"
                >
                  {(Object.keys(EVIDENCE_LABELS) as EvidenceClassification[]).map((ev) => (
                    <option key={ev} value={ev}>
                      {EVIDENCE_LABELS[ev]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={memoryForm.title}
                  onChange={(e) => setMemoryForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Record or Document Title"
                  className="m2-glass-input px-3 py-2 rounded-lg"
                />
                <input
                  type="text"
                  value={memoryForm.sourceUrl}
                  onChange={(e) => setMemoryForm((p) => ({ ...p, sourceUrl: e.target.value }))}
                  placeholder="Reference Source URL (optional)"
                  className="m2-glass-input px-3 py-2 rounded-lg"
                />
              </div>

              <textarea
                required
                rows={4}
                value={memoryForm.content}
                onChange={(e) => setMemoryForm((p) => ({ ...p, content: e.target.value }))}
                placeholder="Knowledge text (enable Long Document Mode to auto-chunk multi-paragraph documents into searchable indexed sections)..."
                className="m2-glass-input w-full px-3 py-2 rounded-lg"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memoryForm.verifiedKnowledge}
                      onChange={(e) => setMemoryForm((p) => ({ ...p, verifiedKnowledge: e.target.checked }))}
                      className="accent-emerald-400"
                    />
                    <span className="text-slate-200">Verified Knowledge Source</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memoryForm.longDocumentMode}
                      onChange={(e) => setMemoryForm((p) => ({ ...p, longDocumentMode: e.target.checked }))}
                      className="accent-sky-400"
                    />
                    <span className="text-slate-200">Long Document Chunking Mode</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                >
                  Store Record
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={memoryBucket}
              onChange={(e) => setMemoryBucket(e.target.value as KnowledgeMemoryBucket | 'all')}
              className="m2-glass-input px-3 py-2 rounded-xl text-xs"
            >
              <option value="all">All 5 Memory Buckets</option>
              {(Object.keys(BUCKET_LABELS) as KnowledgeMemoryBucket[]).map((b) => (
                <option key={b} value={b}>
                  {BUCKET_LABELS[b]}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={memorySearch}
              onChange={(e) => setMemorySearch(e.target.value)}
              placeholder="Semantic/keyword retrieval across memory buckets..."
              className="m2-glass-input flex-1 px-3.5 py-2 rounded-xl text-xs"
            />
            <button
              type="button"
              onClick={loadMemory}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#041121] font-bold text-xs cursor-pointer"
            >
              Search Memory
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {memoryLoading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading knowledge memory records...</div>
          ) : memoryRecords.length === 0 ? (
            <div className="m2-glass-panel rounded-2xl p-8 text-center text-xs text-slate-400">
              No records matched this memory bucket filter.
            </div>
          ) : (
            memoryRecords.map((rec) => (
              <div key={rec.id} className="m2-glass-panel rounded-xl p-4 space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-white text-sm">{rec.title}</div>
                    <div className="text-[11px] font-mono text-sky-300">
                      {BUCKET_LABELS[rec.bucket]} · {rec.domainId} · v{rec.version} ·{' '}
                      {rec.verifiedKnowledge ? 'Verified' : 'Unverified / Working'} ·{' '}
                      {EVIDENCE_LABELS[rec.evidenceClassification]}
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMemoryId(rec.id);
                          setEditContentDraft(rec.content);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
                      >
                        Correct / Update
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMemoryRecord(rec.id)}
                        className="p-1.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-300 cursor-pointer"
                        aria-label="Delete memory record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {editingMemoryId === rec.id ? (
                  <div className="space-y-2 pt-1">
                    <textarea
                      rows={3}
                      value={editContentDraft}
                      onChange={(e) => setEditContentDraft(e.target.value)}
                      className="m2-glass-input w-full px-3 py-2 rounded-lg text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingMemoryId(null)}
                        className="px-3 py-1 rounded bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveMemoryEdit(rec.id)}
                        className="px-3 py-1 rounded bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                      >
                        Save v{rec.version + 1}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-300 leading-relaxed whitespace-pre-line">{rec.content}</p>
                )}

                <div className="text-[11px] text-slate-400 flex flex-wrap justify-between gap-2 pt-1 border-t border-slate-800/80">
                  <span>Updated {rec.updatedAt.slice(0, 10)} by {rec.createdBy}</span>
                  <span>Hash: {rec.contentHash}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // ==================== TAB 4: ARCHITECTURE, MULTILINGUAL HONESTY & VERIFICATION (SUPER ADMIN ONLY) ====================
  if (!isSuperAdmin) {
    return (
      <div className="m2-glass-panel rounded-2xl p-6 text-xs text-slate-300">
        Super Admin access required.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="m2-glass-panel rounded-2xl p-5 space-y-4">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          Architecture &amp; Verification
        </h2>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800">
            <div className="text-[11px] font-mono uppercase text-slate-400">Knowledge Domains</div>
            <div className="text-2xl font-extrabold text-white mt-1">{telemetry?.domainCount ?? domains.length}</div>
            <div className="text-[11px] text-sky-300 mt-0.5">
              {telemetry?.intelligenceModuleCount ?? 7} Intelligence Modules
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800">
            <div className="text-[11px] font-mono uppercase text-slate-400">Source Connectors</div>
            <div className="text-2xl font-extrabold text-white mt-1">
              {telemetry?.connectorCount ?? connectors.length}
            </div>
            <div className="text-[11px] text-emerald-300 mt-0.5">
              {telemetry?.testedOperationalConnectors ?? 0} Live-Probed Operational
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800">
            <div className="text-[11px] font-mono uppercase text-slate-400">World Languages</div>
            <div className="text-2xl font-extrabold text-white mt-1">
              {telemetry?.languageCount ?? languages.length}
            </div>
            <div className="text-[11px] text-amber-300 mt-0.5">
              {telemetry?.untestedRegionalLanguages ?? 0} Regional Untested Marked
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800">
            <div className="text-[11px] font-mono uppercase text-slate-400">Memory Vault Records</div>
            <div className="text-2xl font-extrabold text-white mt-1">
              {telemetry?.totalMemoryRecords ?? 0}
            </div>
            <div className="text-[11px] text-sky-300 mt-0.5">
              {telemetry?.recentReportsCount ?? recentReports.length} Recent Investigations
            </div>
          </div>
        </div>
      </section>

      <section className="m2-glass-panel rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Languages className="w-4 h-4 text-sky-400" />
          Supported Languages
        </h3>
        <p className="text-xs text-slate-300">
          Languages marked <strong className="text-amber-300">Untested</strong> may have limited accuracy.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {languages.map((lang) => (
            <div key={lang.code} className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">
                  {lang.name} ({lang.nativeName})
                </span>
                <span
                  className={`font-mono text-[10px] uppercase ${
                    lang.languageTestingPassed ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {lang.languageTestingPassed ? 'Tested' : 'Untested'}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Code: {lang.code} · {lang.region} · Script: {lang.script}
              </div>
              <p className="text-[11px] text-slate-300">{lang.notes}</p>
            </div>
          ))}
        </div>
      </section>

      {recentReports.length > 0 && (
        <section className="m2-glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-sky-400" />
            Recent Research Audit Log ({recentReports.length})
          </h3>
          <div className="space-y-2 text-xs">
            {recentReports.slice(0, 6).map((rep) => (
              <div
                key={rep.id}
                className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="font-semibold text-white">{rep.query}</div>
                  <div className="text-[11px] text-slate-400">
                    {rep.domain.id} · {rep.depth} · {rep.worldwideContext.resolvedJurisdiction} ·{' '}
                    {rep.retrievedDocuments.length} citations
                  </div>
                </div>
                <span className="text-[11px] font-mono text-sky-300">{rep.createdAt.slice(0, 19).replace('T', ' ')}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
