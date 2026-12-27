/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 GLOBAL KNOWLEDGE & INTELLIGENCE SYSTEM (Server-Side Integration Service)
 * Bridges GlobalDomainRegistryEngine, SourceConnectorRegistryEngine, GlobalResearchEngine,
 * UniversalConnectivityDriverEngine, SecurityAuditEngine, and Server-Side Gemini 4 Grounding.
 */

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { SecurityAuditEngine } from '../core/audit-engine';
import { UniversalConnectivityDriverEngine } from '../core/connectivity-driver';
import { globalDomainRegistry } from '../core/global-domain-registry';
import {
  AiSynthesisAdapter,
  globalKnowledgeMemory,
  globalResearchEngine,
} from '../core/global-research-engine';
import { sourceConnectorRegistry } from '../core/global-source-connectors';
import {
  GlobalResearchReport,
  GlobalResearchRequest,
  RetrievedSourceDocument,
} from '../core/knowledge-types';
import { UserRole } from '../core/types';

export class ServerGlobalKnowledgeService {
  private static instance: ServerGlobalKnowledgeService | null = null;
  private connectivityDriver = UniversalConnectivityDriverEngine.getInstance();
  private auditEngine = SecurityAuditEngine.getInstance();

  private constructor() {}

  public static getInstance(): ServerGlobalKnowledgeService {
    if (!ServerGlobalKnowledgeService.instance) {
      ServerGlobalKnowledgeService.instance = new ServerGlobalKnowledgeService();
    }
    return ServerGlobalKnowledgeService.instance;
  }

  public createAiSynthesisAdapter(ai: GoogleGenAI): AiSynthesisAdapter {
    return async ({
      request,
      domain,
      worldwideContext,
      retrievedDocs,
      contradictions,
      requestedLanguage,
    }) => {
      if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
        return {
          used: false,
          warning:
            'GEMINI_API_KEY is not configured on the server; returning verified source-connector findings without AI synthesis.',
        };
      }

      const sourceDigest = retrievedDocs
        .slice(0, 6)
        .map(
          (d, i) =>
            `[${i + 1}] (${d.evidenceClassification}) ${d.title} | ${d.url} | ${d.snippet}`
        )
        .join('\n');

      const contradictionDigest =
        contradictions.length > 0
          ? `Contradictions noticed:\n${contradictions
              .map((c) => `- ${c.topic}: "${c.sourceA}" vs "${c.sourceB}"`)
              .join('\n')}`
          : 'No textual contradictions noted in initial abstracts.';

      const prompt = `Research Question: "${request.query}"
Target Language: ${requestedLanguage.name} (${requestedLanguage.code}) [Fluency Validated: ${requestedLanguage.languageTestingPassed}]
Domain: ${domain.id} ${domain.name}
Jurisdiction / Worldwide Context: ${worldwideContext.resolvedJurisdiction} (${worldwideContext.targetPeriod})
Explanation Level: ${request.explanationLevel || 'intermediate'}
Depth Mode: ${request.depth || 'deep'}

Retrieved Primary & Repository Records:
${sourceDigest || 'No pre-retrieved documents; use Google Search grounding honestly and cite real URLs.'}

${contradictionDigest}

Safety & Non-Impersonation Policy:
${domain.safetyPolicy.disclaimerText}

Instructions:
1. Synthesize an accurate, evidence-based directAnswer and detailedExplanation strictly grounded in retrieved sources and real Google Search results.
2. Never invent citations, URLs, DOIs, or numeric confidence scores.
3. If jurisdiction matters or evidence is incomplete, state what cannot be verified.
4. Keep language clear and tailored to ${request.explanationLevel || 'intermediate'} level.`;

      try {
        // Call Gemini with Google Search grounding tool; avoid mixing responseSchema with googleSearch if upstream restricts JSON+tool.
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            tools: [{ googleSearch: {} }],
            systemInstruction: `You are the M2 Global Knowledge & Intelligence Engine (${domain.name}). Never impersonate a ${domain.safetyPolicy.neverImpersonateTitle}. Format response with TWO labeled sections: "DIRECT_ANSWER:" followed by concise answer, and "DETAILED_EXPLANATION:" followed by structured evidence synthesis.`,
          },
        });

        const rawText = (response?.text || '').trim();
        if (!rawText) {
          return {
            used: false,
            warning: 'AI Grounded Synthesis returned an empty payload; displaying verified repository results only.',
          };
        }

        const directMatch = rawText.match(/DIRECT_ANSWER:\s*([\s\S]*?)(?=DETAILED_EXPLANATION:|$)/i);
        const detailMatch = rawText.match(/DETAILED_EXPLANATION:\s*([\s\S]*)$/i);

        const synthesizedDirectAnswer = directMatch?.[1]?.trim() || rawText.slice(0, 480);
        const synthesizedExplanation = detailMatch?.[1]?.trim() || rawText;

        // Extract authentic groundingChunks URLs from Google Search Grounding
        const groundingChunks: any[] =
          (response as any)?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const now = new Date().toISOString();
        const groundingDocs: RetrievedSourceDocument[] = [];

        groundingChunks.forEach((chunk, idx) => {
          const web = chunk?.web;
          if (web?.uri && typeof web.uri === 'string') {
            const title = String(web.title || `Google Search Grounded Source ${idx + 1}`);
            const uri = String(web.uri);
            const isOfficial =
              /\.(gov|edu|int|mil)\b|who\.int|un\.org|worldbank\.org|nih\.gov|cdc\.gov/i.test(uri);
            groundingDocs.push({
              id: `gs-${Date.now().toString(36)}-${idx}`,
              connectorId: 'gemini_google_search',
              connectorName: 'Google Search Grounding (M2 AI Core)',
              sourceCategory: isOfficial ? 'GOVERNMENT' : 'GENERAL_KNOWLEDGE',
              title,
              url: uri,
              retrievedAt: now,
              snippet: `Grounded live web reference returned during AI research synthesis for "${request.query}".`,
              language: requestedLanguage.code,
              license: 'Live Web Grounding Reference',
              citationText: `${title} — ${uri}`,
              evidenceClassification: isOfficial ? 'verified_official' : 'single_source',
              verificationNotes: isOfficial
                ? 'Official institutional domain surfaced by Google Search grounding.'
                : 'Live web reference surfaced by Google Search grounding.',
              isFactStatement: true,
            });
          }
        });

        return {
          used: true,
          model: 'gemini-4-hydrogen',
          synthesizedDirectAnswer,
          synthesizedExplanation,
          groundingDocs,
        };
      } catch (err: any) {
        const msg = err?.message || 'AI Grounded Synthesis unavailable upstream.';
        return {
          used: false,
          warning: `AI Grounded Synthesis unavailable (${msg}); verified repository results returned without synthetic fallback.`,
        };
      }
    };
  }

  public async runResearch(
    request: GlobalResearchRequest,
    actor: { id: string; name: string; role: UserRole },
    ai?: GoogleGenAI
  ): Promise<GlobalResearchReport> {
    const canUseAi = actor.role === 'school_admin' || actor.role === 'super_admin';
    const effectiveRequest: GlobalResearchRequest = {
      ...request,
      useAiSynthesis: Boolean(request.useAiSynthesis && canUseAi),
    };

    const adapter =
      effectiveRequest.useAiSynthesis && ai ? this.createAiSynthesisAdapter(ai) : undefined;

    const report = await globalResearchEngine.executeResearch(effectiveRequest, actor, adapter);

    this.connectivityDriver.dispatchSync({
      event: 'knowledge:research_completed',
      sourceModule: 'MOD-13',
      targetModules: ['MOD-01', 'MOD-03'],
      tenantId: report.tenantId === 'global' ? 'system' : report.tenantId,
      payload: {
        reportId: report.id,
        domainId: report.domain.id,
        depth: report.depth,
        docCount: report.retrievedDocuments.length,
        aiUsed: report.aiSynthesisUsed,
      },
    });

    this.auditEngine.recordLog({
      tenantId: report.tenantId === 'global' ? 'system' : report.tenantId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'knowledge:research_executed',
      targetType: 'module',
      targetId: `MOD-13:${report.domain.id}`,
      details: `Executed ${report.depth} research across ${report.sourcesConsulted.length} source(s) (${report.retrievedDocuments.length} records).`,
      severity: 'info',
    });

    return report;
  }

  public getArchitectureTelemetry(tenantId?: string) {
    const domains = globalDomainRegistry.getAllDomains();
    const modules = globalDomainRegistry.getAllIntelligenceModules();
    const connectors = sourceConnectorRegistry.getAllConnectors();
    const connectorMetrics = sourceConnectorRegistry.getMetricsSnapshot();
    const languages = globalResearchEngine.getAllLanguages();
    const memoryAll = globalKnowledgeMemory.getAllRecords({ tenantId });

    const memoryCounts = {
      permanent_reference: memoryAll.filter((r) => r.bucket === 'permanent_reference').length,
      temporary_research: memoryAll.filter((r) => r.bucket === 'temporary_research').length,
      conversation_memory: memoryAll.filter((r) => r.bucket === 'conversation_memory').length,
      uploaded_documents: memoryAll.filter((r) => r.bucket === 'uploaded_documents').length,
      official_external_records: memoryAll.filter((r) => r.bucket === 'official_external_records').length,
    };

    return {
      version: '1.0.0-FOUNDATION',
      domainCount: domains.length,
      customDomainCount: domains.filter((d) => d.isCustom).length,
      intelligenceModuleCount: modules.length,
      connectorCount: connectors.length,
      testedOperationalConnectors: connectorMetrics.filter((m) => m.liveTestPassed).length,
      languageCount: languages.length,
      testedLanguages: languages.filter((l) => l.languageTestingPassed).length,
      untestedRegionalLanguages: languages.filter((l) => !l.languageTestingPassed).length,
      memoryCounts,
      totalMemoryRecords: memoryAll.length,
      recentReportsCount: globalResearchEngine.getRecentReports(tenantId, 40).length,
      connectivitySnapshot: this.connectivityDriver.getHealthSnapshot(),
    };
  }
}

export const globalKnowledgeService = ServerGlobalKnowledgeService.getInstance();
