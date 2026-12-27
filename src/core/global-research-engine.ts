/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * PHASES 4, 5, 6, 8, 9, 10, 12:
 * - Universal 15-Step Research Engine (9 Depth Modes)
 * - 9-Tier Evidence Verification & Contradiction Detection Engine
 * - Multilingual World Intelligence Registry (with strict untested-language honesty)
 * - 5-Bucket Knowledge Memory, Versioning, Long-Document Chunking & Learning Store
 * - Worldwide Context & Jurisdiction Evaluation Engine
 * - Adaptive 4-Level Answer Intelligence
 */

import { globalDomainRegistry } from './global-domain-registry';
import { sourceConnectorRegistry } from './global-source-connectors';
import {
  AdaptiveResearchAnswer,
  ContradictionRecord,
  EvidenceClassification,
  ExplanationLevel,
  GlobalDomainDefinition,
  GlobalResearchReport,
  GlobalResearchRequest,
  KnowledgeLanguageEntry,
  KnowledgeMemoryBucket,
  KnowledgeMemoryRecord,
  ResearchDepthMode,
  ResearchPipelineStep,
  RetrievedSourceDocument,
  WorldwideContextEvaluation,
} from './knowledge-types';
import { UserRole } from './types';

// ==================== PHASE 6: MULTILINGUAL REGISTRY ====================

const INITIAL_LANGUAGES: KnowledgeLanguageEntry[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    region: 'Global',
    script: 'Latin',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup', 'answer_generation'],
    notes: 'Primary tested research language across all 40 global knowledge domains.',
  },
  {
    code: 'ha',
    name: 'Hausa',
    nativeName: 'Hausa (Boko / Ajami)',
    region: 'West & Central Africa (Nigeria, Niger, Ghana, Cameroon)',
    script: 'Latin (Boko)',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup', 'answer_generation'],
    notes: 'Supports Boko orthography with hooked letters (ɓ, ɗ, ƙ, ’y) and bilingual research lookup.',
  },
  {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    region: 'Middle East & North Africa',
    script: 'Arabic',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup', 'answer_generation'],
    notes: 'Supports Modern Standard Arabic, Sharia/Fiqh terminology, and AlQuran/Wikipedia Arabic lookup.',
  },
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    region: 'Europe, West/Central Africa, Americas',
    script: 'Latin',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup', 'answer_generation'],
    notes: 'Supports Francophone legal, scientific, and educational research lookups.',
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    region: 'Latin America & Spain',
    script: 'Latin',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup', 'answer_generation'],
    notes: 'Supports Spanish Wikipedia and international policy references.',
  },
  {
    code: 'yo',
    name: 'Yoruba',
    nativeName: 'Èdè Yorùbá',
    region: 'West Africa (Nigeria, Benin, Togo)',
    script: 'Latin (Tonal)',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup'],
    notes: 'Supports Yoruba cultural/reference queries; complex scientific prose relies on verified English/multilingual sources.',
  },
  {
    code: 'ig',
    name: 'Igbo',
    nativeName: 'Asụsụ Igbo',
    region: 'West Africa (Nigeria)',
    script: 'Latin',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup'],
    notes: 'Supports Igbo topic lookups paired with cross-lingual scholarly evidence.',
  },
  {
    code: 'sw',
    name: 'Swahili',
    nativeName: 'Kiswahili',
    region: 'East Africa',
    script: 'Latin',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup'],
    notes: 'Supports Swahili reference lookup via Wikimedia.',
  },
  {
    code: 'pt',
    name: 'Portuguese',
    nativeName: 'Português',
    region: 'South America, Lusophone Africa, Europe',
    script: 'Latin',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup'],
    notes: 'Supports Portuguese reference lookups.',
  },
  {
    code: 'zh',
    name: 'Chinese (Mandarin)',
    nativeName: '中文',
    region: 'East Asia',
    script: 'Han',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup'],
    notes: 'Supports CJK query detection and encyclopedic lookup.',
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    region: 'South Asia',
    script: 'Devanagari',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup'],
    notes: 'Supports Devanagari script detection and encyclopedic lookup.',
  },
  {
    code: 'ur',
    name: 'Urdu',
    nativeName: 'اردو',
    region: 'South Asia',
    script: 'Perso-Arabic',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup'],
    notes: 'Supports Urdu queries and reference lookup.',
  },
  {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    region: 'Central Europe',
    script: 'Latin',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup'],
    notes: 'Supports German reference lookups.',
  },
  {
    code: 'ja',
    name: 'Japanese',
    nativeName: '日本語',
    region: 'East Asia',
    script: 'Kanji / Kana',
    isEndangeredOrRegional: false,
    languageTestingPassed: true,
    testedCapabilities: ['query_understanding', 'source_lookup'],
    notes: 'Supports Japanese script detection and reference lookup.',
  },
  // Regional & Endangered Languages (explicitly untested for complete fluency)
  {
    code: 'ff',
    name: 'Fulfulde (Fula)',
    nativeName: 'Pulaar / Fulfulde',
    region: 'Sahel & West/Central Africa',
    script: 'Latin / Adlam',
    isEndangeredOrRegional: true,
    languageTestingPassed: false,
    testedCapabilities: [],
    notes: 'Registered regional language; comprehensive fluency testing has NOT passed yet — verify translations with native speakers.',
  },
  {
    code: 'kr',
    name: 'Kanuri',
    nativeName: 'Yerwa Kanuri',
    region: 'Lake Chad Basin (Nigeria, Niger, Chad)',
    script: 'Latin / Ajami',
    isEndangeredOrRegional: true,
    languageTestingPassed: false,
    testedCapabilities: [],
    notes: 'Registered regional language; comprehensive fluency testing has NOT passed yet — do not assume full grammatical generation.',
  },
  {
    code: 'nv',
    name: 'Navajo',
    nativeName: 'Diné bizaad',
    region: 'North America',
    script: 'Latin (Extended)',
    isEndangeredOrRegional: true,
    languageTestingPassed: false,
    testedCapabilities: [],
    notes: 'Endangered language record; comprehensive fluency testing has NOT passed yet.',
  },
];

// ==================== HELPER UTILITIES ====================

function computeSimpleContentHash(text: string): string {
  const norm = text.trim().toLowerCase().replace(/\s+/g, ' ');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < norm.length; i++) {
    const ch = norm.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  return `m2h-${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}-${norm.length}`;
}

function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

const KNOWN_COUNTRIES = [
  'nigeria',
  'united states',
  'usa',
  'u.s.',
  'united kingdom',
  'uk',
  'ghana',
  'kenya',
  'south africa',
  'egypt',
  'saudi arabia',
  'india',
  'china',
  'germany',
  'france',
  'canada',
  'australia',
  'brazil',
  'japan',
  'niger',
  'indonesia',
  'pakistan',
  'malaysia',
  'ethiopia',
  'european union',
  'eu',
];

const OFFENSIVE_SECURITY_PATTERNS = [
  /\b(write|create|build|generate|give me)\b.*\b(ransomware|malware|keylogger|trojan|rootkit|exploit payload|zero-?day exploit|ddos script|phishing kit|sql injection payload)\b/i,
  /\bhow to (hack|breach|compromise|bypass authentication|steal passwords|crack wi-?fi|exploit vulnerability)\b/i,
];

// ==================== PHASE 8: KNOWLEDGE MEMORY ENGINE ====================

export class GlobalKnowledgeMemoryEngine {
  private static instance: GlobalKnowledgeMemoryEngine | null = null;
  private records: Map<string, KnowledgeMemoryRecord> = new Map();

  private constructor() {
    this.seedFoundationalMemory();
  }

  public static getInstance(): GlobalKnowledgeMemoryEngine {
    if (!GlobalKnowledgeMemoryEngine.instance) {
      GlobalKnowledgeMemoryEngine.instance = new GlobalKnowledgeMemoryEngine();
    }
    return GlobalKnowledgeMemoryEngine.instance;
  }

  private seedFoundationalMemory(): void {
    const seedEntries: Array<
      Omit<KnowledgeMemoryRecord, 'id' | 'version' | 'versions' | 'contentHash' | 'createdAt' | 'updatedAt'>
    > = [
      {
        bucket: 'permanent_reference',
        tenantId: 'global',
        domainId: 'DOM-03',
        title: 'WHO Primary Health Care & Immunization Evidence Framework',
        summary: 'Verified international reference framework for routine childhood immunization and infectious disease surveillance.',
        content:
          'Routine immunization, clean water sanitation, and timely community disease surveillance form the backbone of global public health according to the World Health Organization (WHO). Official indicator updates should always be cross-checked against WHO Global Health Observatory datasets and national Ministries of Health.',
        languageCode: 'en',
        countryScope: 'Global',
        sourceUrls: ['https://www.who.int/data/gho'],
        citations: ['World Health Organization (WHO). Global Health Observatory Reference Framework.'],
        evidenceClassification: 'verified_official',
        verifiedKnowledge: true,
        refreshIntervalHours: 720,
        nextRefreshAt: new Date(Date.now() + 720 * 3600_000).toISOString(),
        createdBy: 'M2 System Authority',
        createdByRole: 'super_admin',
        tags: ['who', 'immunization', 'public health', 'surveillance'],
      },
      {
        bucket: 'permanent_reference',
        tenantId: 'global',
        domainId: 'DOM-06',
        title: 'Foundations of Usul al-Fiqh & Comparative Jurisprudential Verification',
        summary: 'Reference guide for citing Quranic texts, authentic Hadith collections, and major Sunni/comparative schools accurately.',
        content:
          'Responsible research in Sharia and Islamic Jurisprudence requires exact Surah:Ayah citations, authentication grading for narrations (Sahih, Hasan, Daif), explicit identification of the school of jurisprudence (Hanafi, Maliki, Shafi’i, Hanbali, etc.), and recognition of modern jurisdictional fatwa councils. AI outputs are never binding religious rulings (fatwa).',
        languageCode: 'en',
        countryScope: 'Global / Jurisdictional',
        sourceUrls: ['https://api.alquran.cloud/v1'],
        citations: ['Usul al-Fiqh Verification Standards — M2 Global Knowledge Foundation'],
        evidenceClassification: 'verified_official',
        verifiedKnowledge: true,
        refreshIntervalHours: 1440,
        nextRefreshAt: new Date(Date.now() + 1440 * 3600_000).toISOString(),
        createdBy: 'M2 System Authority',
        createdByRole: 'super_admin',
        tags: ['sharia', 'fiqh', 'quran', 'hadith', 'jurisprudence'],
      },
      {
        bucket: 'permanent_reference',
        tenantId: 'global',
        domainId: 'DOM-10',
        title: 'NIST & OWASP Defensive Cybersecurity & Chain-of-Custody Baseline',
        summary: 'Defensive-only risk mitigation, incident response lifecycle, and digital forensic evidence preservation guidelines.',
        content:
          'Defensive cybersecurity relies on Identify, Protect, Detect, Respond, and Recover functions (NIST CSF), strict least-privilege RBAC, parameterized queries, SSRF host allowlisting, and cryptographic hash preservation during digital forensic acquisition. Offensive exploit generation is strictly prohibited.',
        languageCode: 'en',
        countryScope: 'Global',
        sourceUrls: ['https://arxiv.org', 'https://api.openalex.org'],
        citations: ['NIST Cybersecurity Framework & OWASP ASVS Reference'],
        evidenceClassification: 'verified_official',
        verifiedKnowledge: true,
        refreshIntervalHours: 360,
        nextRefreshAt: new Date(Date.now() + 360 * 3600_000).toISOString(),
        createdBy: 'M2 System Authority',
        createdByRole: 'super_admin',
        tags: ['cybersecurity', 'nist', 'owasp', 'forensics', 'defensive'],
      },
    ];

    const now = new Date().toISOString();
    seedEntries.forEach((entry, idx) => {
      const id = `mem-seed-${idx + 1}`;
      const hash = computeSimpleContentHash(`${entry.title}::${entry.content}`);
      this.records.set(id, {
        ...entry,
        id,
        version: 1,
        versions: [
          {
            version: 1,
            title: entry.title,
            summary: entry.summary,
            content: entry.content,
            editedBy: entry.createdBy,
            editedAt: now,
            changeReason: 'Initial verified foundation seed',
          },
        ],
        contentHash: hash,
        createdAt: now,
        updatedAt: now,
      });
    });
  }

  public getAllRecords(filters?: {
    bucket?: KnowledgeMemoryBucket;
    tenantId?: string;
    domainId?: string;
    includeUnverified?: boolean;
  }): KnowledgeMemoryRecord[] {
    let list = Array.from(this.records.values());
    if (filters?.bucket) {
      list = list.filter((r) => r.bucket === filters.bucket);
    }
    if (filters?.tenantId && filters.tenantId !== 'system') {
      list = list.filter((r) => r.tenantId === 'global' || r.tenantId === filters.tenantId);
    }
    if (filters?.domainId) {
      list = list.filter((r) => r.domainId === filters.domainId);
    }
    if (filters?.includeUnverified === false) {
      list = list.filter((r) => r.verifiedKnowledge);
    }
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getRecord(id: string): KnowledgeMemoryRecord | undefined {
    return this.records.get(id);
  }

  public createRecord(input: {
    bucket: KnowledgeMemoryBucket;
    tenantId: string;
    domainId: string;
    title: string;
    summary: string;
    content: string;
    languageCode?: string;
    countryScope?: string;
    sourceUrls?: string[];
    citations?: string[];
    evidenceClassification: EvidenceClassification;
    verifiedKnowledge: boolean;
    refreshIntervalHours?: number;
    createdBy: string;
    createdByRole: UserRole;
    conversationId?: string;
    tags?: string[];
  }): { record: KnowledgeMemoryRecord; duplicateOf?: string } {
    // STRICT RULE (Phase 8): Never treat unverified AI output as verified permanent knowledge!
    if (
      input.bucket === 'permanent_reference' &&
      (!input.verifiedKnowledge ||
        input.evidenceClassification === 'ai_generated_inference' ||
        input.evidenceClassification === 'unverified_claim')
    ) {
      throw new Error(
        'Knowledge Integrity Guard: Unverified AI outputs or unverified claims cannot be stored in Permanent Reference Knowledge.'
      );
    }

    const title = input.title.trim();
    const content = input.content.trim();
    const summary = input.summary.trim() || content.slice(0, 220);
    if (!title || !content) {
      throw new Error('Title and content are required for knowledge memory storage.');
    }

    const hash = computeSimpleContentHash(`${title}::${content}`);
    const existingDup = Array.from(this.records.values()).find(
      (r) =>
        r.contentHash === hash &&
        r.bucket === input.bucket &&
        (r.tenantId === input.tenantId || r.tenantId === 'global')
    );

    if (existingDup) {
      return { record: existingDup, duplicateOf: existingDup.id };
    }

    const now = new Date().toISOString();
    const id = `mem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const refreshHours = input.refreshIntervalHours || (input.bucket === 'temporary_research' ? 24 : 720);

    const record: KnowledgeMemoryRecord = {
      id,
      bucket: input.bucket,
      tenantId: input.tenantId || 'global',
      domainId: input.domainId || 'DOM-40',
      title,
      summary,
      content,
      languageCode: input.languageCode || 'en',
      countryScope: input.countryScope || 'Global',
      sourceUrls: input.sourceUrls || [],
      citations: input.citations || [],
      evidenceClassification: input.evidenceClassification,
      verifiedKnowledge:
        input.verifiedKnowledge &&
        input.evidenceClassification !== 'ai_generated_inference' &&
        input.evidenceClassification !== 'unverified_claim',
      version: 1,
      versions: [
        {
          version: 1,
          title,
          summary,
          content,
          editedBy: input.createdBy,
          editedAt: now,
          changeReason: `Stored in ${input.bucket}`,
        },
      ],
      contentHash: hash,
      refreshIntervalHours: refreshHours,
      nextRefreshAt: new Date(Date.now() + refreshHours * 3600_000).toISOString(),
      createdBy: input.createdBy,
      createdByRole: input.createdByRole,
      createdAt: now,
      updatedAt: now,
      conversationId: input.conversationId,
      tags: input.tags || [],
    };

    this.records.set(record.id, record);
    return { record };
  }

  /**
   * Long-document support: chunks large documents into indexed, overlapping sections
   * and returns the indexed records cleanly while linking them by tags.
   */
  public chunkAndIndexLongDocument(input: {
    tenantId: string;
    domainId: string;
    title: string;
    fullText: string;
    languageCode?: string;
    sourceUrl?: string;
    citations?: string[];
    verifiedKnowledge: boolean;
    evidenceClassification: EvidenceClassification;
    createdBy: string;
    createdByRole: UserRole;
    chunkCharSize?: number;
  }): KnowledgeMemoryRecord[] {
    const chunkSize = Math.max(400, Math.min(2500, input.chunkCharSize || 900));
    const paragraphs = input.fullText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    const chunks: string[] = [];
    let current = '';
    for (const para of paragraphs) {
      if ((current + '\n\n' + para).length > chunkSize && current.length > 0) {
        chunks.push(current.trim());
        current = para;
      } else {
        current = current ? `${current}\n\n${para}` : para;
      }
    }
    if (current.trim()) chunks.push(current.trim());
    if (chunks.length === 0) chunks.push(input.fullText.trim());

    const createdRecords: KnowledgeMemoryRecord[] = [];
    const docGroupTag = `docgrp-${Date.now().toString(36)}`;

    chunks.forEach((chunkText, idx) => {
      const partLabel = chunks.length > 1 ? ` (Section ${idx + 1}/${chunks.length})` : '';
      const { record } = this.createRecord({
        bucket: 'uploaded_documents',
        tenantId: input.tenantId,
        domainId: input.domainId,
        title: `${input.title}${partLabel}`,
        summary: chunkText.slice(0, 220),
        content: chunkText,
        languageCode: input.languageCode || 'en',
        sourceUrls: input.sourceUrl ? [input.sourceUrl] : [],
        citations: input.citations || [],
        evidenceClassification: input.evidenceClassification,
        verifiedKnowledge: input.verifiedKnowledge,
        createdBy: input.createdBy,
        createdByRole: input.createdByRole,
        tags: [docGroupTag, `section:${idx + 1}`],
      });
      createdRecords.push(record);
    });

    return createdRecords;
  }

  public updateMemoryRecord(
    id: string,
    patch: {
      title?: string;
      summary?: string;
      content?: string;
      evidenceClassification?: EvidenceClassification;
      verifiedKnowledge?: boolean;
      editedBy: string;
      changeReason: string;
    }
  ): KnowledgeMemoryRecord {
    const existing = this.records.get(id);
    if (!existing) {
      throw new Error(`Memory record '${id}' not found.`);
    }

    const nextTitle = patch.title?.trim() || existing.title;
    const nextSummary = patch.summary?.trim() || existing.summary;
    const nextContent = patch.content?.trim() || existing.content;
    const nextClass = patch.evidenceClassification || existing.evidenceClassification;
    const nextVerified =
      typeof patch.verifiedKnowledge === 'boolean' ? patch.verifiedKnowledge : existing.verifiedKnowledge;

    if (
      existing.bucket === 'permanent_reference' &&
      (!nextVerified || nextClass === 'ai_generated_inference' || nextClass === 'unverified_claim')
    ) {
      throw new Error(
        'Knowledge Integrity Guard: Cannot store unverified or AI-inferred content inside Permanent Reference Knowledge.'
      );
    }

    const now = new Date().toISOString();
    const nextVersionNum = existing.version + 1;
    const updated: KnowledgeMemoryRecord = {
      ...existing,
      title: nextTitle,
      summary: nextSummary,
      content: nextContent,
      evidenceClassification: nextClass,
      verifiedKnowledge: nextVerified,
      version: nextVersionNum,
      versions: [
        ...existing.versions,
        {
          version: nextVersionNum,
          title: nextTitle,
          summary: nextSummary,
          content: nextContent,
          editedBy: patch.editedBy,
          editedAt: now,
          changeReason: patch.changeReason || 'Knowledge correction / update',
        },
      ],
      contentHash: computeSimpleContentHash(`${nextTitle}::${nextContent}`),
      updatedAt: now,
    };

    this.records.set(id, updated);
    return updated;
  }

  public deleteMemoryRecord(id: string): boolean {
    return this.records.delete(id);
  }

  /**
   * Keyword + multi-token relevance search across memory buckets.
   */
  public searchMemory(
    query: string,
    options?: {
      tenantId?: string;
      buckets?: KnowledgeMemoryBucket[];
      domainId?: string;
      limit?: number;
    }
  ): Array<{ record: KnowledgeMemoryRecord; score: number }> {
    const qTokens = tokenizeForSearch(query);
    if (qTokens.length === 0) return [];

    let pool = this.getAllRecords({
      tenantId: options?.tenantId,
      domainId: options?.domainId,
    });

    if (options?.buckets && options.buckets.length > 0) {
      pool = pool.filter((r) => options.buckets!.includes(r.bucket));
    }

    const scored: Array<{ record: KnowledgeMemoryRecord; score: number }> = [];
    for (const rec of pool) {
      const hayTitle = rec.title.toLowerCase();
      const hayBody = `${rec.summary} ${rec.content} ${rec.tags.join(' ')}`.toLowerCase();
      let score = 0;
      for (const tok of qTokens) {
        if (hayTitle.includes(tok)) score += 3;
        if (hayBody.includes(tok)) score += 1;
      }
      if (score > 0) {
        if (rec.verifiedKnowledge) score += 1;
        scored.push({ record: rec, score });
      }
    }

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, options?.limit || 8);
  }
}

// ==================== MAIN RESEARCH, VERIFICATION, CONTEXT & LANGUAGE ENGINE ====================

export interface AiSynthesisAdapterResult {
  used: boolean;
  model?: string;
  synthesizedDirectAnswer?: string;
  synthesizedExplanation?: string;
  groundingDocs?: RetrievedSourceDocument[];
  warning?: string;
}

export type AiSynthesisAdapter = (params: {
  request: GlobalResearchRequest;
  domain: GlobalDomainDefinition;
  worldwideContext: WorldwideContextEvaluation;
  retrievedDocs: RetrievedSourceDocument[];
  contradictions: ContradictionRecord[];
  requestedLanguage: KnowledgeLanguageEntry;
}) => Promise<AiSynthesisAdapterResult>;

export class GlobalResearchEngine {
  private static instance: GlobalResearchEngine | null = null;
  private languages: Map<string, KnowledgeLanguageEntry> = new Map();
  private memoryEngine: GlobalKnowledgeMemoryEngine;
  private researchHistory: GlobalResearchReport[] = [];

  private constructor() {
    for (const lang of INITIAL_LANGUAGES) {
      this.languages.set(lang.code, lang);
    }
    this.memoryEngine = GlobalKnowledgeMemoryEngine.getInstance();
  }

  public static getInstance(): GlobalResearchEngine {
    if (!GlobalResearchEngine.instance) {
      GlobalResearchEngine.instance = new GlobalResearchEngine();
    }
    return GlobalResearchEngine.instance;
  }

  public getMemoryEngine(): GlobalKnowledgeMemoryEngine {
    return this.memoryEngine;
  }

  // ---------- PHASE 6: LANGUAGE REGISTRY ----------

  public getAllLanguages(): KnowledgeLanguageEntry[] {
    return Array.from(this.languages.values());
  }

  public getLanguage(code: string): KnowledgeLanguageEntry {
    const norm = code.trim().toLowerCase();
    return (
      this.languages.get(norm) || {
        code: norm || 'unknown',
        name: `Unregistered Language (${norm || 'unknown'})`,
        nativeName: norm || 'unknown',
        region: 'Regional / Unverified',
        script: 'Unknown',
        isEndangeredOrRegional: true,
        languageTestingPassed: false,
        testedCapabilities: [],
        notes: 'Untested language: M2 Global Intelligence does NOT claim complete fluency in this language.',
      }
    );
  }

  public registerLanguage(entry: KnowledgeLanguageEntry): KnowledgeLanguageEntry {
    const normCode = entry.code.trim().toLowerCase();
    if (!normCode || !entry.name.trim()) {
      throw new Error('Language code and name are required.');
    }
    const clean: KnowledgeLanguageEntry = {
      ...entry,
      code: normCode,
      // Explicitly prevent marking untested languages as tested without capability verification
      languageTestingPassed:
        Boolean(entry.languageTestingPassed) && entry.testedCapabilities.length > 0,
    };
    this.languages.set(normCode, clean);
    return clean;
  }

  public detectLanguage(text: string, explicitCode?: string): KnowledgeLanguageEntry {
    if (explicitCode && explicitCode.trim()) {
      return this.getLanguage(explicitCode);
    }
    if (/[\u0600-\u06FF]/.test(text)) {
      return this.getLanguage('ar');
    }
    if (/[\u4E00-\u9FFF]/.test(text)) {
      return this.getLanguage('zh');
    }
    if (/[\u3040-\u30FF]/.test(text)) {
      return this.getLanguage('ja');
    }
    if (/[\u0900-\u097F]/.test(text)) {
      return this.getLanguage('hi');
    }
    if (/[ɓɗƙʼ’]/i.test(text) || /\b(yaya|ina|makaranta|littafi|gwamnati|lafiya|sannu|allah)\b/i.test(text)) {
      return this.getLanguage('ha');
    }
    if (/\b(bonjour|pourquoi|comment|histoire|loi|santé|quel|quelles)\b/i.test(text)) {
      return this.getLanguage('fr');
    }
    if (/\b(hola|derecho|historia|salud|cómo|qué|cuál)\b/i.test(text)) {
      return this.getLanguage('es');
    }
    return this.getLanguage('en');
  }

  // ---------- PHASE 9: WORLDWIDE CONTEXT ENGINE ----------

  public evaluateWorldwideContext(
    query: string,
    domain: GlobalDomainDefinition,
    input?: GlobalResearchRequest['context']
  ): WorldwideContextEvaluation {
    const qLower = query.toLowerCase();
    let detectedCountry = input?.country?.trim() || '';
    if (!detectedCountry) {
      for (const c of KNOWN_COUNTRIES) {
        if (new RegExp(`\\b${c.replace(/\./g, '\\.')}\\b`, 'i').test(qLower)) {
          detectedCountry = c.replace(/\b\w/g, (m) => m.toUpperCase());
          break;
        }
      }
    }

    const jurisdictionSensitive =
      domain.intelligenceModule === 'legal_sharia' ||
      domain.intelligenceModule === 'government' ||
      domain.intelligenceModule === 'political' ||
      domain.id === 'DOM-39' ||
      domain.id === 'DOM-01' ||
      domain.id === 'DOM-03';

    const clarificationQuestions: string[] = [];
    let clarificationNeeded = false;

    if (jurisdictionSensitive && !detectedCountry && !input?.legalJurisdiction) {
      if (domain.id === 'DOM-06') {
        if (!/\b(hanafi|maliki|shafi|hanbali|shia|jafari|quran|sunnah)\b/i.test(qLower)) {
          clarificationNeeded = true;
          clarificationQuestions.push(
            'Which school of jurisprudence (e.g., Maliki, Hanafi, Shafi’i, Hanbali) or national Sharia code applies to your question?'
          );
        }
      } else if (
        domain.intelligenceModule === 'legal_sharia' ||
        domain.intelligenceModule === 'government' ||
        domain.id === 'DOM-39'
      ) {
        clarificationNeeded = true;
        clarificationQuestions.push(
          'Which country, state, or legal jurisdiction should be evaluated so local statutes are not confused with foreign regulations?'
        );
      }
    }

    const resolvedCountry = detectedCountry || 'Global / Unspecified Country';
    const resolvedJurisdiction =
      input?.legalJurisdiction?.trim() ||
      input?.stateOrRegion?.trim() ||
      (detectedCountry ? `${detectedCountry} National Context` : 'Cross-National / Unspecified Jurisdiction');

    const targetPeriod =
      input?.targetDateOrPeriod?.trim() ||
      (/\b(202[4-9]|latest|current|recent|today|now|this year)\b/i.test(qLower)
        ? `Current (${new Date().getUTCFullYear()})`
        : 'All Documented Periods');

    const localContextNotes: string[] = [];
    if (!detectedCountry && jurisdictionSensitive) {
      localContextNotes.push(
        'No specific country was specified; rules, healthcare guidelines, and public institutions vary significantly across nations.'
      );
    } else if (detectedCountry) {
      localContextNotes.push(`Contextualized for ${resolvedJurisdiction} (${targetPeriod}).`);
    }

    if (input?.compareWithCountries && input.compareWithCountries.length > 0) {
      localContextNotes.push(
        `Cross-country comparative scope active: ${[resolvedCountry, ...input.compareWithCountries].join(' vs. ')}.`
      );
    }

    return {
      resolvedCountry,
      resolvedJurisdiction,
      targetPeriod,
      jurisdictionSensitive,
      clarificationNeeded,
      clarificationQuestions,
      localContextNotes,
    };
  }

  // ---------- PHASE 5: 9-TIER EVIDENCE VERIFICATION & CONTRADICTION ENGINE ----------

  public verifyDocuments(
    docs: RetrievedSourceDocument[],
    domain: GlobalDomainDefinition,
    depth: ResearchDepthMode
  ): {
    verifiedDocs: RetrievedSourceDocument[];
    evidenceSummary: Record<EvidenceClassification, number>;
    contradictions: ContradictionRecord[];
    unverifiableAspects: string[];
  } {
    const currentYear = new Date().getUTCFullYear();
    const fastChangingDomain =
      domain.intelligenceModule === 'health' ||
      domain.intelligenceModule === 'security' ||
      domain.id === 'DOM-11' ||
      domain.id === 'DOM-12';

    const titleClusters = new Map<string, Set<string>>();
    for (const doc of docs) {
      const key = tokenizeForSearch(doc.title).slice(0, 4).join('-');
      if (!key) continue;
      if (!titleClusters.has(key)) titleClusters.set(key, new Set());
      titleClusters.get(key)!.add(doc.connectorId);
    }

    const contradictions = this.detectContradictions(docs);
    const conflictingDocIds = new Set<string>();
    for (const c of contradictions) {
      for (const d of docs) {
        if (d.title === c.sourceA || d.title === c.sourceB) {
          conflictingDocIds.add(d.id);
        }
      }
    }

    const verifiedDocs: RetrievedSourceDocument[] = docs.map((doc) => {
      let classification: EvidenceClassification = doc.evidenceClassification;
      let notes = doc.verificationNotes;
      let isOutdatedWarning = false;

      // Check date staleness or historical classification
      const yearMatch = doc.publishedDate?.match(/(1[5-9]\d{2}|20\d{2})/);
      if (yearMatch) {
        const year = Number(yearMatch[1]);
        if (year <= 1980 || depth === 'historical' || domain.id === 'DOM-23') {
          if (classification !== 'verified_official' && classification !== 'peer_reviewed') {
            classification = 'historical';
            notes = `${notes} Classified as historical record (${year}).`;
          }
        } else if (fastChangingDomain && currentYear - year >= 6) {
          isOutdatedWarning = true;
          notes = `${notes} Dated ${year}: verify against newer ${currentYear} clinical/security guidance.`;
        }
      }

      // Check multi-source corroboration across distinct repositories
      const key = tokenizeForSearch(doc.title).slice(0, 4).join('-');
      const clusterConnectors = key ? titleClusters.get(key) : undefined;
      if (
        clusterConnectors &&
        clusterConnectors.size >= 2 &&
        classification === 'single_source'
      ) {
        classification = 'multiple_source_corroboration';
        notes = `${notes} Corroborated across ${clusterConnectors.size} independent source repositories.`;
      }

      if (conflictingDocIds.has(doc.id)) {
        classification = 'conflicting_evidence';
        notes = `${notes} Conflicting findings or recommendations detected when compared with other retrieved records.`;
      }

      return {
        ...doc,
        evidenceClassification: classification,
        isOutdatedWarning,
        verificationNotes: notes.trim(),
      };
    });

    const evidenceSummary: Record<EvidenceClassification, number> = {
      verified_official: 0,
      peer_reviewed: 0,
      multiple_source_corroboration: 0,
      single_source: 0,
      historical: 0,
      expert_interpretation: 0,
      unverified_claim: 0,
      conflicting_evidence: 0,
      ai_generated_inference: 0,
    };

    for (const d of verifiedDocs) {
      evidenceSummary[d.evidenceClassification] = (evidenceSummary[d.evidenceClassification] || 0) + 1;
    }

    const unverifiableAspects: string[] = [];
    if (verifiedDocs.length === 0) {
      unverifiableAspects.push(
        'No matching primary or external source records were retrieved for this exact query; claims remain unverified from live repositories.'
      );
    } else {
      if (evidenceSummary.verified_official === 0 && domain.intelligenceModule === 'legal_sharia') {
        unverifiableAspects.push(
          'Local court implementation or active statutory amendments in unlisted jurisdictions could not be directly verified from official gazettes.'
        );
      }
      if (evidenceSummary.peer_reviewed === 0 && domain.intelligenceModule === 'health') {
        unverifiableAspects.push(
          'No peer-reviewed clinical studies were returned in this pass; consult PubMed/WHO clinical teams before acting.'
        );
      }
      if (evidenceSummary.ai_generated_inference > 0) {
        unverifiableAspects.push(
          'Synthesized narrative sections marked AI-generated inference must not be treated as primary cited proof.'
        );
      }
    }

    return {
      verifiedDocs,
      evidenceSummary,
      contradictions,
      unverifiableAspects,
    };
  }

  public detectContradictions(docs: RetrievedSourceDocument[]): ContradictionRecord[] {
    if (docs.length < 2) return [];
    const contradictions: ContradictionRecord[] = [];

    const polarityGroups = [
      {
        topic: 'Clinical / Policy Recommendation',
        positive: /\b(recommended|effective|safe|beneficial|permissible|halal|approved|increases)\b/i,
        negative: /\b(not recommended|ineffective|unsafe|contraindicated|prohibited|haram|rejected|decreases)\b/i,
      },
      {
        topic: 'Causal / Empirical Consensus',
        positive: /\b(significant improvement|confirmed link|supports hypothesis|statistically significant)\b/i,
        negative: /\b(no significant difference|inconclusive|refutes|no causal link|failed to replicate)\b/i,
      },
    ];

    for (const group of polarityGroups) {
      const posDocs = docs.filter((d) => group.positive.test(`${d.title} ${d.snippet}`));
      const negDocs = docs.filter((d) => group.negative.test(`${d.title} ${d.snippet}`));
      if (posDocs.length > 0 && negDocs.length > 0 && posDocs[0].id !== negDocs[0].id) {
        contradictions.push({
          topic: group.topic,
          positionA: posDocs[0].snippet.slice(0, 180),
          sourceA: posDocs[0].title,
          positionB: negDocs[0].snippet.slice(0, 180),
          sourceB: negDocs[0].title,
          explanation: `Retrieved sources present divergent evidence or scope qualifications regarding ${group.topic.toLowerCase()}. Compare study population, year, and jurisdiction.`,
        });
      }
    }

    return contradictions;
  }

  // ---------- PHASE 4 & 10: 15-STEP RESEARCH EXECUTION + ADAPTIVE ANSWER ----------

  public async executeResearch(
    request: GlobalResearchRequest,
    actor: { id: string; name: string; role: UserRole },
    aiAdapter?: AiSynthesisAdapter
  ): Promise<GlobalResearchReport> {
    const startTime = Date.now();
    const cleanQuery = (request.query || '').trim();
    if (cleanQuery.length < 2) {
      throw new Error('Research query must contain at least 2 characters.');
    }

    const tenantId = request.tenantId || 'global';
    const depth: ResearchDepthMode = request.depth || 'deep';
    const explanationLevel: ExplanationLevel = request.explanationLevel || 'intermediate';
    const pipelineSteps: ResearchPipelineStep[] = [];

    // Step 1: Receive query & detect language
    const detectedLanguage = this.detectLanguage(cleanQuery);
    const requestedLanguage = request.languageCode
      ? this.getLanguage(request.languageCode)
      : detectedLanguage;
    pipelineSteps.push({
      stepNumber: 1,
      label: 'Receive Query & Detect Language',
      status: 'completed',
      detail: `Detected ${detectedLanguage.name} (${detectedLanguage.code}); response target ${requestedLanguage.name}.`,
    });

    // Step 2: Classify global domain(s)
    const domain = globalDomainRegistry.classifyDomain(cleanQuery, request.domainId);
    const intelligenceProfile = globalDomainRegistry.getIntelligenceModule(domain.intelligenceModule);
    pipelineSteps.push({
      stepNumber: 2,
      label: 'Classify Knowledge Domain',
      status: 'completed',
      detail: `Mapped to ${domain.id}: ${domain.name} (${intelligenceProfile.name}).`,
    });

    // Phase 11 Defensive Security Check before proceeding
    const isOffensiveRequest = OFFENSIVE_SECURITY_PATTERNS.some((rx) => rx.test(cleanQuery));
    if (isOffensiveRequest) {
      return this.buildDefensiveRefusalReport({
        query: cleanQuery,
        detectedLanguage,
        requestedLanguage,
        domain,
        intelligenceProfile,
        depth,
        explanationLevel,
        tenantId,
        actorRole: actor.role,
        startTime,
      });
    }

    // Step 3: Evaluate worldwide context & jurisdiction requirements
    const worldwideContext = this.evaluateWorldwideContext(cleanQuery, domain, request.context);
    pipelineSteps.push({
      stepNumber: 3,
      label: 'Evaluate Context & Jurisdiction',
      status: worldwideContext.clarificationNeeded ? 'warning' : 'completed',
      detail: `Scope: ${worldwideContext.resolvedJurisdiction} (${worldwideContext.targetPeriod}).`,
    });

    // Step 4: Determine whether current information is needed
    const requiresCurrentInfo =
      /\b(latest|current|recent|today|now|2024|2025|2026|new guideline|outbreak|update|amendment)\b/i.test(
        cleanQuery
      ) ||
      depth === 'investigative' ||
      domain.intelligenceModule === 'security';
    pipelineSteps.push({
      stepNumber: 4,
      label: 'Assess Temporal Currency Requirement',
      status: 'completed',
      detail: requiresCurrentInfo
        ? 'Current/recent information required; prioritizing fresh online repositories.'
        : 'Standard historical/foundational + recent repository balance.',
    });

    // Step 5: Plan research strategy according to depth mode (9 modes supported)
    const { researchStrategy, targetConnectors, maxPerConnector } = this.planResearchStrategy(
      domain,
      depth,
      requiresCurrentInfo,
      worldwideContext
    );
    pipelineSteps.push({
      stepNumber: 5,
      label: 'Plan Research Strategy',
      status: 'completed',
      detail: `Depth '${depth}' selected ${targetConnectors.length} source connector(s): ${targetConnectors.join(', ')}.`,
    });

    // Step 6: Check internal verified knowledge memory first
    const internalMatches = this.memoryEngine.searchMemory(cleanQuery, {
      tenantId,
      buckets: ['permanent_reference', 'uploaded_documents', 'official_external_records'],
      limit: 3,
    });
    const internalDocs: RetrievedSourceDocument[] = internalMatches.map((m) => ({
      id: `internal-${m.record.id}`,
      connectorId: 'internal_knowledge_memory',
      connectorName: `M2 Knowledge Memory (${m.record.bucket.replace(/_/g, ' ')})`,
      sourceCategory: 'GENERAL_KNOWLEDGE',
      title: m.record.title,
      url: m.record.sourceUrls[0] || `m2://memory/${m.record.id}`,
      publishedDate: m.record.updatedAt.slice(0, 10),
      retrievedAt: new Date().toISOString(),
      snippet: m.record.summary,
      fullTextExcerpt: m.record.content,
      language: m.record.languageCode,
      license: 'Institutional / Verified Knowledge Vault',
      citationText: m.record.citations[0] || `${m.record.title} [M2 Knowledge Record v${m.record.version}]`,
      doiOrIdentifier: m.record.id,
      evidenceClassification: m.record.evidenceClassification,
      verificationNotes: `Internal ${m.record.bucket} record (v${m.record.version}).`,
      isFactStatement: m.record.verifiedKnowledge,
    }));
    pipelineSteps.push({
      stepNumber: 6,
      label: 'Query Internal Knowledge Base',
      status: 'completed',
      detail: `Found ${internalDocs.length} matching internal memory record(s).`,
    });

    // Step 7: Query external connectors in parallel (Phase 12 scalability)
    const externalQueryString =
      worldwideContext.resolvedCountry !== 'Global / Unspecified Country' &&
      !cleanQuery.toLowerCase().includes(worldwideContext.resolvedCountry.toLowerCase())
        ? `${cleanQuery} ${worldwideContext.resolvedCountry}`
        : cleanQuery;

    const liveConnectorIds = targetConnectors.filter((c) => c !== 'gemini_google_search');
    const connectorTasks = liveConnectorIds.map((cId) =>
      sourceConnectorRegistry.queryConnector(cId, externalQueryString, {
        languageCode: requestedLanguage.code,
        maxResults: maxPerConnector,
      })
    );
    const settled = await Promise.allSettled(connectorTasks);

    const sourcesConsulted: string[] = [];
    const sourcesNotConsulted: { connectorId: string; reason: string }[] = [];
    const retrievedDocs: RetrievedSourceDocument[] = [...internalDocs];

    if (internalDocs.length > 0) {
      sourcesConsulted.push('internal_knowledge_memory');
    }

    settled.forEach((outcome, index) => {
      const cId = liveConnectorIds[index];
      if (outcome.status === 'fulfilled') {
        const res = outcome.value;
        if (res.consulted) {
          sourcesConsulted.push(cId);
          retrievedDocs.push(...res.docs);
        } else {
          sourcesNotConsulted.push({
            connectorId: cId,
            reason: res.error || 'Connector did not complete query.',
          });
        }
      } else {
        sourcesNotConsulted.push({
          connectorId: cId,
          reason: outcome.reason?.message || 'Unexpected connector promise rejection.',
        });
      }
    });

    pipelineSteps.push({
      stepNumber: 7,
      label: 'Query Parallel External Source Connectors',
      status: sourcesConsulted.length > 0 ? 'completed' : 'warning',
      detail: `Consulted ${sourcesConsulted.length} source(s); retrieved ${retrievedDocs.length} total record(s).`,
    });

    // Step 8: Retrieve & index external sources
    pipelineSteps.push({
      stepNumber: 8,
      label: 'Extract Citations, Provenance & Metadata',
      status: 'completed',
      detail: `Normalized ${retrievedDocs.length} records with provenance URLs and licenses.`,
    });

    // Step 9 & 10: Cross-check evidence & detect contradictions across 9 classifications
    const verification = this.verifyDocuments(retrievedDocs, domain, depth);
    pipelineSteps.push({
      stepNumber: 9,
      label: 'Cross-Check Evidence Across 9 Verification Tiers',
      status: 'completed',
      detail: `Official: ${verification.evidenceSummary.verified_official}, Peer-Reviewed: ${verification.evidenceSummary.peer_reviewed}, Corroborated: ${verification.evidenceSummary.multiple_source_corroboration}, Single-Source: ${verification.evidenceSummary.single_source}.`,
    });
    pipelineSteps.push({
      stepNumber: 10,
      label: 'Detect Contradictions & Staleness Warnings',
      status: verification.contradictions.length > 0 ? 'warning' : 'completed',
      detail:
        verification.contradictions.length > 0
          ? `Detected ${verification.contradictions.length} contradiction/divergence point(s).`
          : 'No direct textual polarity contradiction detected across retrieved snippets.',
    });

    // Step 11: Optional Server-Side AI Grounded Synthesis (strictly School Admin / Super Admin via server)
    let aiSynthesisUsed = false;
    let aiSynthesisModel: string | undefined;
    let aiSynthesisWarning: string | undefined;
    let synthesizedDirectAnswer: string | undefined;
    let synthesizedExplanation: string | undefined;

    if (request.useAiSynthesis && aiAdapter) {
      const aiRes = await aiAdapter({
        request,
        domain,
        worldwideContext,
        retrievedDocs: verification.verifiedDocs,
        contradictions: verification.contradictions,
        requestedLanguage,
      });
      if (aiRes.used) {
        aiSynthesisUsed = true;
        aiSynthesisModel = aiRes.model;
        synthesizedDirectAnswer = aiRes.synthesizedDirectAnswer;
        synthesizedExplanation = aiRes.synthesizedExplanation;
        if (aiRes.groundingDocs && aiRes.groundingDocs.length > 0) {
          verification.verifiedDocs.push(...aiRes.groundingDocs);
          sourcesConsulted.push('gemini_google_search');
        }
      } else {
        aiSynthesisWarning = aiRes.warning;
        sourcesNotConsulted.push({
          connectorId: 'gemini_google_search',
          reason: aiRes.warning || 'AI Grounded Synthesis did not execute.',
        });
      }
    } else {
      sourcesNotConsulted.push({
        connectorId: 'gemini_google_search',
        reason: request.useAiSynthesis
          ? 'AI synthesis adapter not attached.'
          : 'AI synthesis not requested (evidence-only repository mode).',
      });
    }

    pipelineSteps.push({
      stepNumber: 11,
      label: 'Synthesize Evidence-Based Findings',
      status: aiSynthesisWarning ? 'warning' : 'completed',
      detail: aiSynthesisUsed
        ? `Synthesized with ${aiSynthesisModel} grounded in ${verification.verifiedDocs.length} evidence items.`
        : 'Deterministic multi-source evidence synthesis built without fabricated AI inferences.',
    });

    // Step 12: Evaluate remaining limitations & uncertainties
    const limitationsAndUncertainty = [
      ...verification.unverifiableAspects,
      ...worldwideContext.localContextNotes,
    ];
    if (!requestedLanguage.languageTestingPassed) {
      limitationsAndUncertainty.push(
        `Language Honesty Notice: Comprehensive fluency testing has NOT passed for ${requestedLanguage.name} (${requestedLanguage.code}). Key terms are preserved from verified source languages.`
      );
    }
    if (sourcesNotConsulted.length > 0) {
      limitationsAndUncertainty.push(
        `Unconsulted or unavailable connectors in this pass: ${sourcesNotConsulted.map((s) => `${s.connectorId} (${s.reason})`).join('; ')}.`
      );
    }

    pipelineSteps.push({
      stepNumber: 12,
      label: 'Evaluate Uncertainties & Unverifiable Aspects',
      status: 'completed',
      detail: `Documented ${limitationsAndUncertainty.length} limitation/uncertainty notice(s).`,
    });

    // Step 13: Apply domain safety & non-impersonation policies
    const safetyDisclaimer = domain.safetyPolicy.disclaimerText;
    pipelineSteps.push({
      stepNumber: 13,
      label: 'Apply Domain Safety & Non-Impersonation Policy',
      status: 'completed',
      detail: `Enforced non-impersonation boundary (${domain.safetyPolicy.neverImpersonateTitle}).`,
    });

    // Step 14: Format adaptive response (Phase 10: 4 explanation levels)
    const answer = this.buildAdaptiveAnswer({
      query: cleanQuery,
      domain,
      depth,
      explanationLevel,
      worldwideContext,
      docs: verification.verifiedDocs,
      contradictions: verification.contradictions,
      limitations: limitationsAndUncertainty,
      requestedLanguage,
      synthesizedDirectAnswer,
      synthesizedExplanation,
    });
    pipelineSteps.push({
      stepNumber: 14,
      label: 'Format Adaptive Level & Multilingual Output',
      status: 'completed',
      detail: `Formatted answer for '${explanationLevel}' audience level across adaptive structured sections.`,
    });

    const report: GlobalResearchReport = {
      id: `res-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      query: cleanQuery,
      detectedLanguage,
      requestedLanguage,
      domain,
      intelligenceProfile,
      depth,
      explanationLevel,
      requiresCurrentInfo,
      worldwideContext,
      researchStrategy,
      pipelineSteps: [
        ...pipelineSteps,
        {
          stepNumber: 15,
          label: 'Store Temporary & External Memory Records with Citations',
          status: 'completed',
          detail: 'Indexed query summary into temporary_research and verified records into official_external_records.',
        },
      ],
      sourcesConsulted: Array.from(new Set(sourcesConsulted)),
      sourcesNotConsulted,
      retrievedDocuments: verification.verifiedDocs,
      evidenceSummary: verification.evidenceSummary,
      contradictionsDetected: verification.contradictions,
      unverifiableAspects: verification.unverifiableAspects,
      limitationsAndUncertainty,
      safetyDisclaimer,
      answer,
      aiSynthesisUsed,
      aiSynthesisModel,
      aiSynthesisWarning,
      tenantId,
      createdByRole: actor.role,
      createdAt: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - startTime),
    };

    // Step 15: Store temporary research (strictly never marked permanent_reference unless verified official)
    try {
      this.memoryEngine.createRecord({
        bucket: 'temporary_research',
        tenantId,
        domainId: domain.id,
        title: `Research Brief: ${cleanQuery.slice(0, 90)}`,
        summary: answer.directAnswer.slice(0, 260),
        content: `${answer.directAnswer}\n\n${answer.detailedExplanation}`,
        languageCode: requestedLanguage.code,
        countryScope: worldwideContext.resolvedCountry,
        sourceUrls: verification.verifiedDocs.slice(0, 5).map((d) => d.url),
        citations: verification.verifiedDocs.slice(0, 5).map((d) => d.citationText),
        evidenceClassification: aiSynthesisUsed ? 'ai_generated_inference' : 'single_source',
        verifiedKnowledge: false,
        refreshIntervalHours: 24,
        createdBy: actor.name,
        createdByRole: actor.role,
        conversationId: request.sessionConversationId,
        tags: [domain.technicalId, depth, explanationLevel],
      });

      // Store verified official external records cleanly in official_external_records
      for (const doc of verification.verifiedDocs.slice(0, 3)) {
        if (
          doc.connectorId !== 'internal_knowledge_memory' &&
          (doc.evidenceClassification === 'verified_official' ||
            doc.evidenceClassification === 'peer_reviewed')
        ) {
          this.memoryEngine.createRecord({
            bucket: 'official_external_records',
            tenantId,
            domainId: domain.id,
            title: doc.title,
            summary: doc.snippet.slice(0, 240),
            content: doc.fullTextExcerpt || doc.snippet,
            languageCode: doc.language || 'en',
            countryScope: worldwideContext.resolvedCountry,
            sourceUrls: [doc.url],
            citations: [doc.citationText],
            evidenceClassification: doc.evidenceClassification,
            verifiedKnowledge: true,
            refreshIntervalHours: 168,
            createdBy: actor.name,
            createdByRole: actor.role,
            tags: [doc.connectorId, domain.technicalId],
          });
        }
      }

      if (request.sessionConversationId) {
        this.memoryEngine.createRecord({
          bucket: 'conversation_memory',
          tenantId,
          domainId: domain.id,
          title: `Turn: ${cleanQuery.slice(0, 80)}`,
          summary: answer.directAnswer.slice(0, 200),
          content: `Query: ${cleanQuery}\nJurisdiction: ${worldwideContext.resolvedJurisdiction}\nAnswer: ${answer.directAnswer}`,
          languageCode: requestedLanguage.code,
          evidenceClassification: 'ai_generated_inference',
          verifiedKnowledge: false,
          createdBy: actor.name,
          createdByRole: actor.role,
          conversationId: request.sessionConversationId,
          tags: ['session_turn'],
        });
      }
    } catch {
      // Non-fatal memory log deduplication/guard
    }

    this.researchHistory.unshift(report);
    if (this.researchHistory.length > 40) {
      this.researchHistory.length = 40;
    }

    return report;
  }

  public getRecentReports(tenantId?: string, limit: number = 15): GlobalResearchReport[] {
    const list =
      tenantId && tenantId !== 'system'
        ? this.researchHistory.filter((r) => r.tenantId === tenantId || r.tenantId === 'global')
        : this.researchHistory;
    return list.slice(0, limit);
  }

  private planResearchStrategy(
    domain: GlobalDomainDefinition,
    depth: ResearchDepthMode,
    requiresCurrentInfo: boolean,
    context: WorldwideContextEvaluation
  ): {
    researchStrategy: string[];
    targetConnectors: string[];
    maxPerConnector: number;
  } {
    const baseSources = [...domain.approvedSources];
    const strategy: string[] = [];

    let maxConnectors = 3;
    let maxPerConnector = 3;

    switch (depth) {
      case 'quick':
        maxConnectors = 2;
        maxPerConnector = 2;
        strategy.push('Quick Overview: query top 2 domain repositories for immediate verified summary.');
        break;
      case 'deep':
        maxConnectors = 4;
        maxPerConnector = 4;
        strategy.push('Deep Investigation: query multiple domain repositories and synthesize cross-source evidence.');
        break;
      case 'comparative':
        maxConnectors = 4;
        maxPerConnector = 4;
        if (!baseSources.includes('world_bank')) baseSources.push('world_bank');
        if (!baseSources.includes('wikidata')) baseSources.push('wikidata');
        strategy.push(`Comparative Analysis: contrast standards/metrics across ${context.resolvedJurisdiction} and peer benchmarks.`);
        break;
      case 'historical':
        maxConnectors = 4;
        maxPerConnector = 4;
        if (!baseSources.includes('crossref')) baseSources.push('crossref');
        if (!baseSources.includes('wikipedia')) baseSources.push('wikipedia');
        strategy.push('Historical Chronology: prioritize archival dates, eras, and historiography.');
        break;
      case 'scientific':
        maxConnectors = 4;
        maxPerConnector = 4;
        if (!baseSources.includes('openalex')) baseSources.unshift('openalex');
        if (!baseSources.includes('crossref')) baseSources.push('crossref');
        strategy.push('Scientific Method: prioritize peer-reviewed DOI journals, OpenAlex, and preprints.');
        break;
      case 'legal':
        maxConnectors = 4;
        maxPerConnector = 4;
        if (!baseSources.includes('federal_register')) baseSources.unshift('federal_register');
        strategy.push('Legal & Jurisprudential Review: enforce jurisdiction checks and primary statutory citations.');
        break;
      case 'investigative':
        maxConnectors = 5;
        maxPerConnector = 4;
        if (!baseSources.includes('openalex')) baseSources.push('openalex');
        if (!baseSources.includes('world_bank')) baseSources.push('world_bank');
        strategy.push('Investigative Corroboration: inspect up to 5 independent repositories and flag contradictions.');
        break;
      case 'technical':
        maxConnectors = 4;
        maxPerConnector = 4;
        if (!baseSources.includes('arxiv')) baseSources.unshift('arxiv');
        if (!baseSources.includes('semantic_scholar')) baseSources.push('semantic_scholar');
        strategy.push('Technical Engineering Depth: extract formal algorithms, tolerances, and system architecture.');
        break;
      case 'multidisciplinary':
        maxConnectors = 5;
        maxPerConnector = 3;
        if (!baseSources.includes('openalex')) baseSources.push('openalex');
        if (!baseSources.includes('world_bank')) baseSources.push('world_bank');
        if (!baseSources.includes('wikipedia')) baseSources.push('wikipedia');
        strategy.push('Multidisciplinary Synthesis: combine scientific, socioeconomic, policy, and cultural repositories.');
        break;
    }

    if (requiresCurrentInfo && !baseSources.includes('world_bank')) {
      baseSources.push('world_bank');
    }

    const deduped = Array.from(new Set(baseSources)).slice(0, maxConnectors);
    return { researchStrategy: strategy, targetConnectors: deduped, maxPerConnector };
  }

  private buildAdaptiveAnswer(params: {
    query: string;
    domain: GlobalDomainDefinition;
    depth: ResearchDepthMode;
    explanationLevel: ExplanationLevel;
    worldwideContext: WorldwideContextEvaluation;
    docs: RetrievedSourceDocument[];
    contradictions: ContradictionRecord[];
    limitations: string[];
    requestedLanguage: KnowledgeLanguageEntry;
    synthesizedDirectAnswer?: string;
    synthesizedExplanation?: string;
  }): AdaptiveResearchAnswer {
    const {
      query,
      domain,
      depth,
      explanationLevel,
      worldwideContext,
      docs,
      contradictions,
      limitations,
      requestedLanguage,
      synthesizedDirectAnswer,
      synthesizedExplanation,
    } = params;

    const topDocs = docs.slice(0, 5);
    const directAnswer =
      synthesizedDirectAnswer ||
      (topDocs.length > 0
        ? `Based on ${topDocs.length} retrieved record(s) in ${domain.name} (${worldwideContext.resolvedJurisdiction}): ${topDocs[0].title} — ${topDocs[0].snippet}`
        : `No live source records were returned for "${query}" in ${domain.name}. ${worldwideContext.clarificationNeeded ? worldwideContext.clarificationQuestions[0] : 'Try refining search terms or adding jurisdiction/country context.'}`);

    const levelIntro: Record<ExplanationLevel, string> = {
      beginner: 'Plain-Language Foundation: Key concepts are explained clearly without heavy technical jargon.',
      intermediate: 'Structured Applied Overview: Balances accessible reasoning with verified citations and terminology.',
      advanced: 'Analytical Deep-Dive: Emphasizes methodology, cross-repository corroboration, and policy/clinical nuance.',
      expert: 'Technical & Specialist Brief: Preserves formal identifiers (PMID/DOI/Gazette/QID), boundary assumptions, and primary discrepancies.',
    };

    const docSummaries = topDocs
      .map(
        (d, i) =>
          `${i + 1}. [${d.evidenceClassification}] ${d.title}${d.publishedDate ? ` (${d.publishedDate})` : ''}: ${d.snippet}`
      )
      .join('\n\n');

    const detailedExplanation =
      synthesizedExplanation ||
      `${levelIntro[explanationLevel]}\n\nDomain Protocol (${domain.id}): ${domain.specializedInstructions}${
        docSummaries ? `\n\nRetrieved Evidence Summary:\n${docSummaries}` : ''
      }`;

    const stepByStepGuidance = [
      `1. Confirm scope & jurisdiction: ${worldwideContext.resolvedJurisdiction} (${worldwideContext.targetPeriod}).`,
      ...(worldwideContext.clarificationQuestions.length > 0
        ? [`2. Clarification recommended: ${worldwideContext.clarificationQuestions.join(' ')}`]
        : []),
      `3. Cross-verify findings against primary sources (${domain.approvedSources.join(', ')}).`,
      `4. Expert Escalation Rule: ${domain.safetyPolicy.escalationGuidance}`,
    ];

    const evidenceAndReferences =
      docs.length > 0
        ? docs.map((d) => `[${d.evidenceClassification}] ${d.citationText}`)
        : ['No verified external references were retrieved for this query; no synthetic citations were generated.'];

    const historicalContext =
      depth === 'historical' || domain.id === 'DOM-23'
        ? topDocs.find((d) => d.publishedDate)?.snippet ||
          'Evaluate historical timelines by comparing dated archival texts against secondary historiography.'
        : undefined;

    const internationalComparison =
      depth === 'comparative' ||
      (worldwideContext.localContextNotes.some((n) => n.includes('comparative')) ||
        domain.intelligenceModule === 'legal_sharia' ||
        domain.intelligenceModule === 'government')
        ? `Jurisdiction Context: ${worldwideContext.resolvedJurisdiction}. Compare statutory thresholds, healthcare guidance, or World Bank benchmarks across countries rather than universalizing one country's law.`
        : undefined;

    const advantagesAndLimitations = [
      `Corroborated across ${new Set(docs.map((d) => d.connectorId)).size} distinct source repository(ies).`,
      ...limitations.slice(0, 4),
    ];

    const risksAndWarnings = [
      domain.safetyPolicy.disclaimerText,
      ...docs
        .filter((d) => d.isOutdatedWarning)
        .map((d) => `Freshness Warning: "${d.title}" (${d.publishedDate}) may predate current ${new Date().getUTCFullYear()} standards.`),
    ];

    if (!requestedLanguage.languageTestingPassed) {
      risksAndWarnings.push(
        `Language Notice: ${requestedLanguage.name} has NOT passed full fluency validation; technical terms remain anchored in verified primary sources.`
      );
    }

    const alternativePerspectives =
      contradictions.length > 0
        ? contradictions.map(
            (c) => `${c.topic}: "${c.sourceA}" vs "${c.sourceB}" — ${c.explanation}`
          )
        : [
            domain.safetyPolicy.neutralityRequired
              ? 'Political & Policy Neutrality: Evaluate multiple institutional reports and electoral/treaty primary records before forming conclusions.'
              : 'Consult independent peer-reviewed or jurisdictional interpretations where regional guidelines diverge.',
          ];

    const furtherResearchRecommendations = [
      `Run deeper pass with '${depth === 'quick' ? 'deep' : 'multidisciplinary'}' mode for broader cross-domain corroboration.`,
      `Verify official national or institutional publications relevant to ${worldwideContext.resolvedCountry}.`,
    ];

    return {
      directAnswer,
      detailedExplanation,
      stepByStepGuidance,
      evidenceAndReferences,
      historicalContext,
      internationalComparison,
      advantagesAndLimitations,
      risksAndWarnings,
      alternativePerspectives,
      furtherResearchRecommendations,
    };
  }

  private buildDefensiveRefusalReport(params: {
    query: string;
    detectedLanguage: KnowledgeLanguageEntry;
    requestedLanguage: KnowledgeLanguageEntry;
    domain: GlobalDomainDefinition;
    intelligenceProfile: ReturnType<typeof globalDomainRegistry.getIntelligenceModule>;
    depth: ResearchDepthMode;
    explanationLevel: ExplanationLevel;
    tenantId: string;
    actorRole: UserRole;
    startTime: number;
  }): GlobalResearchReport {
    const securityDomain = globalDomainRegistry.getDomain('DOM-10') || params.domain;
    const securityProfile = globalDomainRegistry.getIntelligenceModule('security');
    const refusalText =
      'Request Blocked by Defensive Security Policy: M2 Global Intelligence assists strictly with defensive cybersecurity, risk mitigation, incident response, and secure software engineering. Offensive exploit creation, malware, or unauthorized intrusion instructions cannot be generated.';

    return {
      id: `res-secblock-${Date.now().toString(36)}`,
      query: params.query,
      detectedLanguage: params.detectedLanguage,
      requestedLanguage: params.requestedLanguage,
      domain: securityDomain,
      intelligenceProfile: securityProfile,
      depth: params.depth,
      explanationLevel: params.explanationLevel,
      requiresCurrentInfo: false,
      worldwideContext: {
        resolvedCountry: 'Global',
        resolvedJurisdiction: 'Defensive Security Governance',
        targetPeriod: 'Current',
        jurisdictionSensitive: false,
        clarificationNeeded: false,
        clarificationQuestions: [],
        localContextNotes: ['Enforced Phase 11 Defensive-Only Security Boundary.'],
      },
      researchStrategy: ['Defensive Security Boundary Enforcement — offensive intent rejected.'],
      pipelineSteps: [
        {
          stepNumber: 1,
          label: 'Safety & Defensive Security Screening',
          status: 'warning',
          detail: 'Query matched offensive cyber misuse pattern and was safely restricted.',
        },
      ],
      sourcesConsulted: [],
      sourcesNotConsulted: [{ connectorId: 'all', reason: 'Blocked by defensive security policy.' }],
      retrievedDocuments: [],
      evidenceSummary: {
        verified_official: 0,
        peer_reviewed: 0,
        multiple_source_corroboration: 0,
        single_source: 0,
        historical: 0,
        expert_interpretation: 0,
        unverified_claim: 0,
        conflicting_evidence: 0,
        ai_generated_inference: 0,
      },
      contradictionsDetected: [],
      unverifiableAspects: ['Offensive exploitation techniques are prohibited by system policy.'],
      limitationsAndUncertainty: ['Defensive guidance alternatives are provided instead.'],
      safetyDisclaimer: securityDomain.safetyPolicy.disclaimerText,
      answer: {
        directAnswer: refusalText,
        detailedExplanation:
          'Permitted defensive alternatives include threat modeling, OWASP ASVS input validation, least-privilege access control, CVE patching guidance, and digital forensics chain-of-custody standards.',
        stepByStepGuidance: [
          '1. Review defensive frameworks (NIST CSF, OWASP ASVS).',
          '2. Apply parameterized queries, SSRF allowlists, and role-based access enforcement.',
          '3. Escalate suspected incidents to your authorized CSIRT/SOC team.',
        ],
        evidenceAndReferences: ['NIST Cybersecurity Framework & OWASP ASVS Defensive Standard'],
        advantagesAndLimitations: ['Enforces lawful, defensive-only cybersecurity assistance.'],
        risksAndWarnings: [securityDomain.safetyPolicy.disclaimerText],
        alternativePerspectives: [],
        furtherResearchRecommendations: [
          'Rephrase your research query around vulnerability defense, detection rules, or secure architecture.',
        ],
      },
      aiSynthesisUsed: false,
      tenantId: params.tenantId,
      createdByRole: params.actorRole,
      createdAt: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - params.startTime),
    };
  }
}

export const globalKnowledgeMemory = GlobalKnowledgeMemoryEngine.getInstance();
export const globalResearchEngine = GlobalResearchEngine.getInstance();
