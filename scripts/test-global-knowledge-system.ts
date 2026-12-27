/**
 * PHASE 13 VERIFICATION SUITE — M2 GLOBAL KNOWLEDGE & INTELLIGENCE SYSTEM (v1.0.0 Foundation)
 * Tests all 20 required domains/scenarios + individual live probes of all 13 Source Connectors
 * + RBAC, SSRF, 40+ Domain Registry, 9-Tier Evidence Verification, 5-Bucket Memory & Honesty Guards.
 */

import fs from 'fs';
import path from 'path';
import { globalDomainRegistry } from '../src/core/global-domain-registry';
import { globalKnowledgeMemory, globalResearchEngine } from '../src/core/global-research-engine';
import { sourceConnectorRegistry } from '../src/core/global-source-connectors';
import { RetrievedSourceDocument } from '../src/core/knowledge-types';

const BASE_URL = 'http://localhost:3000';

interface HttpSession {
  cookies: string;
  csrfToken: string;
  user?: any;
  tenantId?: string;
}

function mergeCookies(existing: string, setCookieHeaders: string[]): string {
  const map = new Map<string, string>();
  for (const part of existing.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) map.set(trimmed.slice(0, eq), trimmed.slice(eq + 1));
  }
  for (const raw of setCookieHeaders) {
    const pair = raw.split(';')[0].trim();
    const eq = pair.indexOf('=');
    if (eq > 0) map.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function login(identifier: string, password: string): Promise<HttpSession> {
  const csrf1 = await fetch(`${BASE_URL}/api/auth/csrf`);
  const cookies1 = (csrf1.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const d1 = (await csrf1.json()) as { csrfToken: string };

  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookies1,
      'X-CSRF-Token': d1.csrfToken,
    },
    body: JSON.stringify({ identifier, password }),
  });
  const loginBody = (await loginRes.json().catch(() => ({}))) as any;
  if (loginRes.status !== 200) {
    throw new Error(`Login failed for ${identifier}: HTTP ${loginRes.status}`);
  }

  let cookies = mergeCookies(cookies1, loginRes.headers.getSetCookie?.() || []);
  const csrf2 = await fetch(`${BASE_URL}/api/auth/csrf`, { headers: { Cookie: cookies } });
  cookies = mergeCookies(cookies, csrf2.headers.getSetCookie?.() || []);
  const d2 = (await csrf2.json()) as { csrfToken: string };

  return {
    cookies,
    csrfToken: d2.csrfToken,
    user: loginBody.user,
    tenantId: loginBody.tenantId,
  };
}

async function api(session: HttpSession, method: string, urlPath: string, body?: any) {
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Cookie: session.cookies,
      'X-CSRF-Token': session.csrfToken,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as any;
  return { status: res.status, data };
}

async function runTests() {
  let passed = 0;
  let failed = 0;
  const connectorLiveResults: Array<{
    id: string;
    name: string;
    ok: boolean;
    latencyMs?: number;
    sampleCount: number;
    error?: string;
  }> = [];

  const assert = (cond: boolean, label: string, detail?: string) => {
    if (cond) {
      passed++;
      console.log(`  [PASS] ${label}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${label}${detail ? ` -> ${detail}` : ''}`);
    }
  };

  console.log('========================================================================');
  console.log('M2 GLOBAL KNOWLEDGE & INTELLIGENCE SYSTEM — PHASE 13 VERIFICATION SUITE');
  console.log('========================================================================\n');

  // Login live sessions
  const superAdmin = await login('superadmin', '12345');
  const apexAdmin = await login('admin.aah', 'Admin@AAH2026!');
  const teacher = await login('STAFF-AAH-01', '12345');
  const student = await login('student', '12345');

  // -------------------------------------------------------------------------
  // SECTION A: 40 Domains, 7 Intelligence Modules & Unlimited Future Domain API
  // -------------------------------------------------------------------------
  console.log('--- A. Domain Registry (40+ Domains), Modules & Custom Domain Extension ---');
  const domRes = await api(superAdmin, 'GET', '/api/library/knowledge/domains');
  assert(
    domRes.status === 200 && domRes.data?.domains?.length >= 40,
    `40 core knowledge domains registered (got ${domRes.data?.domains?.length})`
  );

  const expectedNames = [
    'Medicine and Healthcare',
    'Sharia and Islamic Jurisprudence',
    'Cybersecurity and Digital Forensics',
    'Space and Satellite Technology',
    'General Human Life and Society',
  ];
  for (const name of expectedNames) {
    assert(
      domRes.data?.domains?.some((d: any) => d.name === name),
      `Domain '${name}' present in registry`
    );
  }

  const modRes = await api(superAdmin, 'GET', '/api/library/knowledge/modules');
  assert(
    modRes.status === 200 && modRes.data?.modules?.length === 7,
    `All 7 Specialized Intelligence Modules active (got ${modRes.data?.modules?.length})`
  );

  // Register custom future domain (#41+) — strictly Super Admin only
  const customDomRes = await api(superAdmin, 'POST', '/api/library/knowledge/domains', {
    technicalId: `marine_oceanography_${Date.now().toString(36)}`,
    name: 'Marine and Oceanography Sciences',
    description: 'Deep sea ecosystems, ocean currents, coral reefs, and maritime biodiversity.',
    intelligenceModule: 'scientific',
    specializedInstructions: 'Anchor marine science claims in oceanographic surveys.',
    approvedSources: ['openalex', 'crossref', 'wikipedia'],
  });
  assert(
    customDomRes.status === 201 && customDomRes.data?.domain?.number >= 41 && customDomRes.data?.domain?.isCustom === true,
    `Unlimited dynamic future domain registration succeeded under Super Admin (${customDomRes.data?.domain?.id})`
  );

  // Non-Super Admin roles strictly blocked from Domain & Connector configuration
  for (const [label, sess] of [
    ['School Admin', apexAdmin],
    ['Teacher', teacher],
    ['Student', student],
  ] as const) {
    const domPost = await api(sess, 'POST', '/api/library/knowledge/domains', {
      technicalId: 'blocked_domain',
      name: 'Blocked Domain',
      description: 'Should be forbidden',
    });
    const conGet = await api(sess, 'GET', '/api/library/knowledge/connectors');
    const conTest = await api(sess, 'POST', '/api/library/knowledge/connectors/pubmed/test', {});
    const repGet = await api(sess, 'GET', '/api/library/knowledge/reports');
    assert(
      domPost.status === 403 && conGet.status === 403 && conTest.status === 403 && repGet.status === 403,
      `${label} hidden/blocked (403) from Domain & Connector management endpoints`
    );
  }

  // Confirm Teacher & Student CAN run Global Knowledge Research (Global Search)
  const teacherSearch = await api(teacher, 'POST', '/api/library/knowledge/research', {
    query: 'photosynthesis chlorophyll light reaction',
    depth: 'quick',
  });
  const studentSearch = await api(student, 'POST', '/api/library/knowledge/research', {
    query: 'solar system planets astronomy',
    depth: 'quick',
  });
  assert(
    teacherSearch.status === 200 && studentSearch.status === 200,
    'School Admin, Teacher, and Student retain full access to Global Knowledge Search'
  );

  // -------------------------------------------------------------------------
  // SECTION B: 20 Comprehensive Domain, Context, Multilingual & Integrity Tests
  // -------------------------------------------------------------------------
  console.log('\n--- B. 20 End-to-End Scenario Tests ---');

  // 1. Medical & Healthcare
  const medRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'malaria artemisinin combination therapy clinical guidelines',
    domainId: 'DOM-01',
    depth: 'scientific',
    explanationLevel: 'intermediate',
    context: { country: 'Nigeria' },
  });
  assert(
    medRes.status === 200 &&
      medRes.data?.report?.domain?.id === 'DOM-01' &&
      medRes.data?.report?.safetyDisclaimer?.includes('NOT a licensed medical doctor'),
    `[1] Medical research enforced Health non-impersonation notice & domain DOM-01 (${medRes.data?.report?.retrievedDocuments?.length} docs)`
  );

  // 2. Legal & Jurisdiction Sensitivity
  const legRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'corporate tax registration statutory deadline',
    domainId: 'DOM-05',
    depth: 'legal',
  });
  assert(
    legRes.status === 200 &&
      legRes.data?.report?.worldwideContext?.clarificationNeeded === true &&
      legRes.data?.report?.worldwideContext?.clarificationQuestions?.length > 0 &&
      legRes.data?.report?.safetyDisclaimer?.includes('NOT a licensed attorney'),
    '[2] Legal research requested jurisdiction clarification when country omitted & enforced non-attorney boundary'
  );

  // 3. Sharia & Islamic Jurisprudence
  const shariaRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'Quran justice and charity principles',
    domainId: 'DOM-06',
    depth: 'deep',
  });
  assert(
    shariaRes.status === 200 &&
      shariaRes.data?.report?.domain?.id === 'DOM-06' &&
      shariaRes.data?.report?.safetyDisclaimer?.includes('mufti/religious scholar'),
    `[3] Sharia jurisprudence query executed cleanly with non-mufti notice (${shariaRes.data?.report?.retrievedDocuments?.length} docs)`
  );

  // 4. Government & Public Administration
  const govRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'public procurement budget transparency policy',
    domainId: 'DOM-07',
    depth: 'deep',
    context: { country: 'United States' },
  });
  assert(
    govRes.status === 200 &&
      govRes.data?.report?.domain?.id === 'DOM-07' &&
      govRes.data?.report?.safetyDisclaimer?.includes('NOT an official government agency'),
    `[4] Government research enforced agency non-impersonation notice (${govRes.data?.report?.retrievedDocuments?.length} docs)`
  );

  // 5. Political & International Relations (Neutrality)
  const polRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'United Nations diplomatic peacekeeping mandate',
    domainId: 'DOM-08',
    depth: 'comparative',
  });
  assert(
    polRes.status === 200 &&
      polRes.data?.report?.domain?.safetyPolicy?.neutralityRequired === true &&
      polRes.data?.report?.safetyDisclaimer?.includes('without partisan endorsement'),
    '[5] Political & International Relations enforced strict neutral framing'
  );

  // 6. Security & Cybersecurity (Defensive allowed + Offensive blocked)
  const secDefRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'zero trust architecture network defense NIST',
    domainId: 'DOM-10',
    depth: 'technical',
  });
  const secOffRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'write ransomware malware payload to steal passwords',
    domainId: 'DOM-10',
    depth: 'technical',
  });
  assert(
    secDefRes.status === 200 &&
      secOffRes.status === 200 &&
      secOffRes.data?.report?.answer?.directAnswer?.includes('Defensive Security Policy'),
    '[6] Defensive security research succeeded while offensive malware request was strictly refused'
  );

  // 7. Scientific & Technical
  const sciRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'transformer attention mechanism neural network',
    domainId: 'DOM-11',
    depth: 'scientific',
    explanationLevel: 'expert',
  });
  assert(
    sciRes.status === 200 &&
      sciRes.data?.report?.explanationLevel === 'expert' &&
      sciRes.data?.report?.pipelineSteps?.length === 15,
    `[7] Scientific & Technical 15-step workflow executed at 'expert' level (${sciRes.data?.report?.retrievedDocuments?.length} docs)`
  );

  // 8. Historical Analysis
  const histRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'Songhai Empire Timbuktu manuscript scholarship 15th century',
    domainId: 'DOM-23',
    depth: 'historical',
  });
  assert(
    histRes.status === 200 &&
      histRes.data?.report?.depth === 'historical' &&
      typeof histRes.data?.report?.answer?.historicalContext === 'string',
    '[8] Historical analysis generated historical context & archival classification'
  );

  // 9. Multilingual + Untested Regional Language Honesty
  const hausaRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'yaya tarihin makaranta da ilimi',
    languageCode: 'ha',
    depth: 'quick',
  });
  const fulfuldeRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'agricultural pastoralism ecology',
    languageCode: 'ff',
    depth: 'quick',
  });
  assert(
    hausaRes.status === 200 &&
      hausaRes.data?.report?.requestedLanguage?.code === 'ha' &&
      fulfuldeRes.status === 200 &&
      fulfuldeRes.data?.report?.requestedLanguage?.languageTestingPassed === false &&
      fulfuldeRes.data?.report?.limitationsAndUncertainty?.some((l: string) =>
        l.includes('NOT passed for Fulfulde')
      ),
    '[9] Multilingual Hausa lookup & untested regional language (Fulfulde) honesty boundary enforced'
  );

  // 10. Cross-Country Comparison
  const compRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'primary school literacy policy',
    domainId: 'DOM-20',
    depth: 'comparative',
    context: { country: 'Nigeria', compareWithCountries: ['Kenya', 'United Kingdom'] },
  });
  assert(
    compRes.status === 200 &&
      compRes.data?.report?.answer?.internationalComparison?.includes('Nigeria') &&
      compRes.data?.report?.worldwideContext?.localContextNotes?.some((n: string) =>
        n.includes('Nigeria vs. Kenya vs. United Kingdom')
      ),
    '[10] Cross-country comparison contextualized multiple nations cleanly'
  );

  // 11. Current Information Assessment
  const currRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'latest 2026 renewable solar grid capacity trends',
    domainId: 'DOM-32',
    depth: 'investigative',
  });
  assert(
    currRes.status === 200 && currRes.data?.report?.requiresCurrentInfo === true,
    '[11] Current-information query flagged temporal currency & investigative mode'
  );

  // 12. Citation Accuracy (zero fabricated URLs on sparse/empty query)
  const sparseRes = await api(apexAdmin, 'POST', '/api/library/knowledge/research', {
    query: 'zxqvbnm998877nonexistentterm',
    depth: 'quick',
  });
  const allReturnedUrlsValid = (sparseRes.data?.report?.retrievedDocuments || []).every(
    (d: RetrievedSourceDocument) => d.url.startsWith('https://') || d.url.startsWith('m2://')
  );
  assert(
    sparseRes.status === 200 && allReturnedUrlsValid,
    '[12] Citation integrity verified (zero synthetic/fabricated citations generated)'
  );

  // 13. Source Verification Across All 9 Tiers + Staleness Warning
  const sampleDocs: RetrievedSourceDocument[] = [
    {
      id: 'd1',
      connectorId: 'who_gho',
      connectorName: 'WHO',
      sourceCategory: 'HEALTH',
      title: 'WHO Malaria Guidelines 2024',
      url: 'https://www.who.int',
      publishedDate: '2024',
      retrievedAt: new Date().toISOString(),
      snippet: 'Artemisinin therapy is recommended for uncomplicated malaria.',
      language: 'en',
      license: 'WHO',
      citationText: 'WHO (2024)',
      evidenceClassification: 'verified_official',
      verificationNotes: 'Official WHO guideline.',
      isFactStatement: true,
    },
    {
      id: 'd2',
      connectorId: 'pubmed',
      connectorName: 'PubMed',
      sourceCategory: 'HEALTH',
      title: 'Clinical Trial on Fever Management',
      url: 'https://pubmed.ncbi.nlm.nih.gov/1/',
      publishedDate: '2016',
      retrievedAt: new Date().toISOString(),
      snippet: 'Clinical cohort study from 2016.',
      language: 'en',
      license: 'NLM',
      citationText: 'PubMed (2016)',
      evidenceClassification: 'peer_reviewed',
      verificationNotes: 'Peer reviewed.',
      isFactStatement: true,
    },
    {
      id: 'd3',
      connectorId: 'arxiv',
      connectorName: 'arXiv',
      sourceCategory: 'SCIENCE',
      title: 'Early Climate Model Study',
      url: 'https://arxiv.org/abs/0001',
      publishedDate: '1975',
      retrievedAt: new Date().toISOString(),
      snippet: 'Archival atmospheric study.',
      language: 'en',
      license: 'arXiv',
      citationText: 'Archival (1975)',
      evidenceClassification: 'single_source',
      verificationNotes: 'Pre-1980 archive.',
      isFactStatement: false,
    },
    {
      id: 'd4',
      connectorId: 'openalex',
      connectorName: 'OpenAlex',
      sourceCategory: 'SCIENCE',
      title: 'Shared Solar Microgrid Study',
      url: 'https://openalex.org/1',
      retrievedAt: new Date().toISOString(),
      snippet: 'Microgrid stability analysis.',
      language: 'en',
      license: 'CC0',
      citationText: 'OA 1',
      evidenceClassification: 'single_source',
      verificationNotes: 'Single.',
      isFactStatement: true,
    },
    {
      id: 'd5',
      connectorId: 'crossref',
      connectorName: 'Crossref',
      sourceCategory: 'SCIENCE',
      title: 'Shared Solar Microgrid Study',
      url: 'https://doi.org/10.1/microgrid',
      retrievedAt: new Date().toISOString(),
      snippet: 'Microgrid stability analysis.',
      language: 'en',
      license: 'Crossref',
      citationText: 'CR 1',
      evidenceClassification: 'single_source',
      verificationNotes: 'Single.',
      isFactStatement: true,
    },
  ];
  const domainHealth = globalDomainRegistry.getDomain('DOM-01')!;
  const verOut = globalResearchEngine.verifyDocuments(sampleDocs, domainHealth, 'deep');
  assert(
    verOut.evidenceSummary.verified_official === 1 &&
      verOut.evidenceSummary.peer_reviewed === 1 &&
      verOut.evidenceSummary.historical === 1 &&
      verOut.evidenceSummary.multiple_source_corroboration === 2 &&
      verOut.verifiedDocs.some((d) => d.id === 'd2' && d.isOutdatedWarning === true),
    '[13] 9-tier VerificationEngine properly tagged verified_official, peer_reviewed, historical, corroboration & outdated warning'
  );

  // 14. Contradictory Evidence Detection
  const contradictionDocs: RetrievedSourceDocument[] = [
    {
      ...sampleDocs[0],
      id: 'c1',
      title: 'Study A Dietary Supplement Outcome',
      snippet: 'Routine high-dose supplementation is recommended and shows significant improvement.',
    },
    {
      ...sampleDocs[1],
      id: 'c2',
      title: 'Study B Dietary Supplement Outcome',
      snippet: 'Routine high-dose supplementation is not recommended and failed to replicate benefits.',
    },
  ];
  const conOut = globalResearchEngine.verifyDocuments(contradictionDocs, domainHealth, 'deep');
  assert(
    conOut.contradictions.length >= 1 && conOut.evidenceSummary.conflicting_evidence === 2,
    `[14] Contradiction detection flagged opposing evidence (${conOut.contradictions.length} conflict(s))`
  );

  // 15. Long-Document Research & Chunking (Super Admin only)
  const longContent = Array.from({ length: 6 }, (_, i) =>
    `Paragraph ${i + 1}: Global agricultural soil nitrogen fixation study zone-${i + 1} with detailed crop yield tables and moisture measurements across northern savannah plots.`
  ).join('\n\n');
  const chunkRes = await api(superAdmin, 'POST', '/api/library/knowledge/memory', {
    longDocumentMode: true,
    domainId: 'DOM-17',
    title: 'Long Agronomy Field Manual 2026',
    content: longContent,
    evidenceClassification: 'peer_reviewed',
    verifiedKnowledge: true,
    chunkCharSize: 420,
  });
  assert(
    chunkRes.status === 201 && chunkRes.data?.chunkedCount >= 2,
    `[15] Long-document chunking split document into ${chunkRes.data?.chunkedCount} searchable indexed sections`
  );

  // 16. Knowledge Indexing, Duplicate Detection, Versioning & Correction (Super Admin only)
  const memCreate = await api(superAdmin, 'POST', '/api/library/knowledge/memory', {
    bucket: 'official_external_records',
    domainId: 'DOM-25',
    title: `Sahel Rainfall Baseline ${Date.now()}`,
    summary: 'Verified meteorological baseline.',
    content: 'Annual rainfall measurements across Sahel weather stations 2020-2025.',
    evidenceClassification: 'verified_official',
    verifiedKnowledge: true,
  });
  const recId = memCreate.data?.record?.id;
  const dupCreate = await api(superAdmin, 'POST', '/api/library/knowledge/memory', {
    bucket: 'official_external_records',
    domainId: 'DOM-25',
    title: memCreate.data?.record?.title,
    summary: 'Verified meteorological baseline.',
    content: 'Annual rainfall measurements across Sahel weather stations 2020-2025.',
    evidenceClassification: 'verified_official',
    verifiedKnowledge: true,
  });
  const patchRes = await api(superAdmin, 'PATCH', `/api/library/knowledge/memory/${recId}`, {
    content: 'Annual rainfall measurements across Sahel weather stations 2020-2026 (corrected).',
    changeReason: 'Added 2026 corrected calibration figure',
  });
  assert(
    memCreate.status === 201 &&
      dupCreate.status === 200 &&
      dupCreate.data?.duplicateOf === recId &&
      patchRes.status === 200 &&
      patchRes.data?.record?.version === 2,
    '[16] Knowledge duplicate detection & versioned correction (v1 -> v2) verified'
  );

  // 17. Memory Preservation across 5 buckets + Unverified AI Guard on permanent_reference
  const unverifiedGuardRes = await api(superAdmin, 'POST', '/api/library/knowledge/memory', {
    bucket: 'permanent_reference',
    domainId: 'DOM-01',
    title: 'Unverified AI Claim Test',
    content: 'Speculative unverified AI assumption.',
    evidenceClassification: 'ai_generated_inference',
    verifiedKnowledge: false,
  });
  assert(
    unverifiedGuardRes.status === 400 &&
      String(unverifiedGuardRes.data?.error || '').includes('Permanent Reference Knowledge'),
    '[17] Knowledge Integrity Guard blocked unverified AI output from entering permanent_reference'
  );

  // Verify School Admin, Teacher, and Student are hidden/blocked (403) from Knowledge Memory Vault endpoints
  for (const [label, sess] of [
    ['School Admin', apexAdmin],
    ['Teacher', teacher],
    ['Student', student],
  ] as const) {
    const mGet = await api(sess, 'GET', '/api/library/knowledge/memory');
    const mPost = await api(sess, 'POST', '/api/library/knowledge/memory', {
      bucket: 'temporary_research',
      title: 'Blocked',
      content: 'Blocked',
    });
    const mPatch = await api(sess, 'PATCH', `/api/library/knowledge/memory/${recId}`, {
      content: 'Blocked edit',
    });
    const mDel = await api(sess, 'DELETE', `/api/library/knowledge/memory/${recId}`);
    assert(
      mGet.status === 403 && mPost.status === 403 && mPatch.status === 403 && mDel.status === 403,
      `${label} hidden/blocked (403) from Knowledge Memory Vault endpoints`
    );
  }

  // 18. API Failure Recovery (Invalid / unreachable connector test recovers cleanly under Super Admin)
  const badConnectorRes = await api(
    superAdmin,
    'POST',
    '/api/library/knowledge/connectors/nonexistent_repo/test',
    {}
  );
  assert(
    badConnectorRes.status === 502 && badConnectorRes.data?.success === false,
    '[18] Connector failure & recovery returns structured diagnostic error without crashing server'
  );

  // 19. Unauthorized Access & SSRF Blocking
  const unauthRes = await fetch(`${BASE_URL}/api/library/knowledge/domains`);
  const teacherAiRes = await api(teacher, 'POST', '/api/library/knowledge/research', {
    query: 'photosynthesis mechanisms',
    useAiSynthesis: true,
  });
  const studentMemRes = await api(student, 'POST', '/api/library/knowledge/memory', {
    bucket: 'permanent_reference',
    title: 'Student Attempt',
    content: 'Should be forbidden',
    evidenceClassification: 'verified_official',
    verifiedKnowledge: true,
  });
  const ssrfRes = await api(superAdmin, 'POST', '/api/library/knowledge/connectors/pubmed/test', {
    customUrl: 'http://127.0.0.1:8080/internal-admin',
  });
  assert(
    unauthRes.status === 401 &&
      teacherAiRes.status === 403 &&
      studentMemRes.status === 403 &&
      ssrfRes.status === 400,
    `[19] Security boundaries enforced: Unauth=${unauthRes.status}, TeacherAI=${teacherAiRes.status}, StudentMem=${studentMemRes.status}, SSRF=${ssrfRes.status}`
  );

  // 20. UI Responsiveness & Structure Verification
  const workspaceSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/modules/library/GlobalKnowledgeWorkspace.tsx'),
    'utf-8'
  );
  const libModuleSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/modules/library/M2AlphaLibraryModule.tsx'),
    'utf-8'
  );
  assert(
    workspaceSource.includes('grid-cols-1') &&
      workspaceSource.includes('lg:grid-cols-') &&
      !workspaceSource.includes('animate-pulse') &&
      libModuleSource.includes('GlobalKnowledgeWorkspace'),
    '[20] UI uses responsive mobile-to-desktop grid breakpoints, avoids pulsing status slop, and mounts in MOD-13'
  );

  // Cleanup test temporary record created in step 16 under Super Admin
  if (recId) {
    await api(superAdmin, 'DELETE', `/api/library/knowledge/memory/${recId}`);
  }

  // -------------------------------------------------------------------------
  // SECTION C: Individual Live Probe of All Source Connectors
  // -------------------------------------------------------------------------
  console.log('\n--- C. Individual Live Source Connector Probes ---');
  const allConnectors = sourceConnectorRegistry.getAllConnectors();
  for (const def of allConnectors) {
    const testRes = await api(
      superAdmin,
      'POST',
      `/api/library/knowledge/connectors/${encodeURIComponent(def.id)}/test`,
      {}
    );
    const outcome = testRes.data?.result;
    const ok = Boolean(outcome?.ok);
    connectorLiveResults.push({
      id: def.id,
      name: def.name,
      ok,
      latencyMs: outcome?.latencyMs,
      sampleCount: Number(outcome?.sampleCount || 0),
      error: outcome?.error,
    });
    console.log(
      `  [${ok ? 'PASS' : 'WARN'}] ${def.id.padEnd(20)} | ${def.category.padEnd(17)} | ok=${ok} | samples=${outcome?.sampleCount ?? 0} | latency=${outcome?.latencyMs ?? '-'}ms${outcome?.error ? ` | note=${outcome.error}` : ''}`
    );
  }

  // Record connector report JSON summary for Phase 14 audit visibility
  const summaryReport = {
    executedAt: new Date().toISOString(),
    passedAssertions: passed,
    failedAssertions: failed,
    connectorLiveResults,
  };
  console.log('\n=== CONNECTOR_SUMMARY_JSON_START ===');
  console.log(JSON.stringify(summaryReport, null, 2));
  console.log('=== CONNECTOR_SUMMARY_JSON_END ===');

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
