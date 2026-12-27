/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 GLOBAL KNOWLEDGE & INTELLIGENCE SYSTEM (FOUNDATION V1.0.0)
 * Core Types & Contracts extending M2 Alpha Library (MOD-13)
 */

import { UserRole } from './types';

export type ResearchDepthMode =
  | 'quick'
  | 'deep'
  | 'comparative'
  | 'historical'
  | 'scientific'
  | 'legal'
  | 'investigative'
  | 'technical'
  | 'multidisciplinary';

export type ExplanationLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export type SourceCategory =
  | 'HEALTH'
  | 'SCIENCE'
  | 'GOVERNMENT'
  | 'INTERNATIONAL'
  | 'LAW'
  | 'RELIGION'
  | 'GENERAL_KNOWLEDGE';

export type EvidenceClassification =
  | 'verified_official'
  | 'peer_reviewed'
  | 'multiple_source_corroboration'
  | 'single_source'
  | 'historical'
  | 'expert_interpretation'
  | 'unverified_claim'
  | 'conflicting_evidence'
  | 'ai_generated_inference';

export type SpecializedIntelligenceId =
  | 'health'
  | 'legal_sharia'
  | 'government'
  | 'political'
  | 'security'
  | 'scientific'
  | 'human_life';

export type KnowledgeMemoryBucket =
  | 'permanent_reference'
  | 'temporary_research'
  | 'conversation_memory'
  | 'uploaded_documents'
  | 'official_external_records';

export interface DomainSafetyPolicy {
  disclaimerRequired: boolean;
  disclaimerText: string;
  neverImpersonateTitle: string;
  escalationGuidance: string;
  defensiveOnly?: boolean;
  neutralityRequired?: boolean;
}

export interface GlobalDomainDefinition {
  id: string; // e.g. 'DOM-01'
  technicalId: string; // e.g. 'medicine_healthcare'
  number: number;
  name: string;
  description: string;
  intelligenceModule: SpecializedIntelligenceId;
  specializedInstructions: string;
  approvedSources: string[]; // Connector IDs
  searchConnectors: string[];
  verificationRules: string[];
  safetyPolicy: DomainSafetyPolicy;
  answerFormatSections: string[];
  keywords: string[];
  isCustom?: boolean;
  createdAt?: string;
}

export interface SpecializedIntelligenceProfile {
  id: SpecializedIntelligenceId;
  name: string;
  subtitle: string;
  description: string;
  domainIds: string[];
  approvedSourceIds: string[];
  verificationStandards: string[];
  safetyControls: string[];
  disclaimer: string;
}

export interface SourceConnectorDefinition {
  id: string;
  name: string;
  category: SourceCategory;
  baseUrl: string;
  allowedHosts: string[];
  authType: 'none' | 'server_env_key' | 'polite_email_header';
  authEnvVar?: string;
  licenseType: string;
  rateLimitPerMinute: number;
  defaultTtlMs: number;
  supportsMultilingual: boolean;
  description: string;
  liveEndpointSupported: boolean;
}

export interface ConnectorAvailabilityMetrics {
  connectorId: string;
  name: string;
  category: SourceCategory;
  status: 'operational' | 'degraded' | 'unavailable' | 'untested';
  lastCheckedAt?: string;
  lastSuccessAt?: string;
  lastError?: string;
  lastLatencyMs?: number;
  requestsInWindow: number;
  rateLimitPerMinute: number;
  cacheHits: number;
  totalQueries: number;
  liveTestPassed: boolean;
}

export interface RetrievedSourceDocument {
  id: string;
  connectorId: string;
  connectorName: string;
  sourceCategory: SourceCategory;
  title: string;
  url: string;
  authors?: string[];
  publishedDate?: string;
  retrievedAt: string;
  snippet: string;
  fullTextExcerpt?: string;
  language: string;
  license: string;
  citationText: string;
  doiOrIdentifier?: string;
  isOutdatedWarning?: boolean;
  evidenceClassification: EvidenceClassification;
  verificationNotes: string;
  isFactStatement: boolean;
}

export interface ContradictionRecord {
  topic: string;
  positionA: string;
  sourceA: string;
  positionB: string;
  sourceB: string;
  explanation: string;
}

export interface KnowledgeLanguageEntry {
  code: string;
  name: string;
  nativeName: string;
  region: string;
  script: string;
  isEndangeredOrRegional: boolean;
  languageTestingPassed: boolean;
  testedCapabilities: ('query_understanding' | 'source_lookup' | 'answer_generation')[];
  notes: string;
}

export interface WorldwideContextInput {
  country?: string;
  stateOrRegion?: string;
  legalJurisdiction?: string;
  targetDateOrPeriod?: string;
  languageCode?: string;
  compareWithCountries?: string[];
}

export interface WorldwideContextEvaluation {
  resolvedCountry: string;
  resolvedJurisdiction: string;
  targetPeriod: string;
  jurisdictionSensitive: boolean;
  clarificationNeeded: boolean;
  clarificationQuestions: string[];
  localContextNotes: string[];
}

export interface ResearchPipelineStep {
  stepNumber: number;
  label: string;
  status: 'completed' | 'skipped' | 'warning';
  detail: string;
}

export interface GlobalResearchRequest {
  query: string;
  domainId?: string;
  depth?: ResearchDepthMode;
  explanationLevel?: ExplanationLevel;
  context?: WorldwideContextInput;
  languageCode?: string;
  useAiSynthesis?: boolean;
  tenantId?: string;
  sessionConversationId?: string;
}

export interface AdaptiveResearchAnswer {
  directAnswer: string;
  detailedExplanation: string;
  stepByStepGuidance: string[];
  evidenceAndReferences: string[];
  historicalContext?: string;
  internationalComparison?: string;
  advantagesAndLimitations: string[];
  risksAndWarnings: string[];
  alternativePerspectives: string[];
  furtherResearchRecommendations: string[];
}

export interface GlobalResearchReport {
  id: string;
  query: string;
  detectedLanguage: KnowledgeLanguageEntry;
  requestedLanguage: KnowledgeLanguageEntry;
  domain: GlobalDomainDefinition;
  intelligenceProfile: SpecializedIntelligenceProfile;
  depth: ResearchDepthMode;
  explanationLevel: ExplanationLevel;
  requiresCurrentInfo: boolean;
  worldwideContext: WorldwideContextEvaluation;
  researchStrategy: string[];
  pipelineSteps: ResearchPipelineStep[];
  sourcesConsulted: string[];
  sourcesNotConsulted: { connectorId: string; reason: string }[];
  retrievedDocuments: RetrievedSourceDocument[];
  evidenceSummary: Record<EvidenceClassification, number>;
  contradictionsDetected: ContradictionRecord[];
  unverifiableAspects: string[];
  limitationsAndUncertainty: string[];
  safetyDisclaimer: string;
  answer: AdaptiveResearchAnswer;
  aiSynthesisUsed: boolean;
  aiSynthesisModel?: string;
  aiSynthesisWarning?: string;
  tenantId: string;
  createdByRole: UserRole;
  createdAt: string;
  durationMs: number;
}

export interface KnowledgeMemoryVersion {
  version: number;
  title: string;
  summary: string;
  content: string;
  editedBy: string;
  editedAt: string;
  changeReason: string;
}

export interface KnowledgeMemoryRecord {
  id: string;
  bucket: KnowledgeMemoryBucket;
  tenantId: string;
  domainId: string;
  title: string;
  summary: string;
  content: string;
  languageCode: string;
  countryScope?: string;
  sourceUrls: string[];
  citations: string[];
  evidenceClassification: EvidenceClassification;
  verifiedKnowledge: boolean;
  version: number;
  versions: KnowledgeMemoryVersion[];
  contentHash: string;
  refreshIntervalHours?: number;
  nextRefreshAt?: string;
  createdBy: string;
  createdByRole: UserRole;
  createdAt: string;
  updatedAt: string;
  conversationId?: string;
  tags: string[];
}
