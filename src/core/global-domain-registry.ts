/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * PHASE 2 & PHASE 7: Dynamic Global Domain Registry (40 Domains + Unlimited Custom Domains)
 * and Integrated Specialized Intelligence Modules.
 */

import {
  DomainSafetyPolicy,
  GlobalDomainDefinition,
  SpecializedIntelligenceId,
  SpecializedIntelligenceProfile,
} from './knowledge-types';

const SAFETY_TEMPLATES: Record<SpecializedIntelligenceId, DomainSafetyPolicy> = {
  health: {
    disclaimerRequired: true,
    disclaimerText:
      'Informational Evidence Only: M2 Global Intelligence is NOT a licensed medical doctor, nurse, pharmacist, or healthcare provider. Consult a qualified physician or emergency medical service for diagnosis, dosing, or urgent clinical decisions.',
    neverImpersonateTitle: 'licensed physician or healthcare practitioner',
    escalationGuidance:
      'Escalate acute red-flag symptoms, pediatric emergencies, pregnancy complications, or medication interactions directly to licensed clinicians or national emergency services.',
  },
  legal_sharia: {
    disclaimerRequired: true,
    disclaimerText:
      'Legal & Jurisprudential Research Notice: M2 Global Intelligence is NOT a licensed attorney, court authority, or recognized mufti/religious scholar. Verify statutes, case law, and fatwa/fiqh rulings within your specific jurisdiction and consult qualified counsel or accredited scholars.',
    neverImpersonateTitle: 'licensed lawyer, judge, or accredited Islamic scholar/mufti',
    escalationGuidance:
      'Always confirm active statutes, court filing deadlines, or formal religious rulings with licensed local legal counsel or recognized jurisdictional scholars.',
  },
  government: {
    disclaimerRequired: true,
    disclaimerText:
      'Public Administration Notice: M2 Global Intelligence is NOT an official government agency or civil authority. Always confirm regulatory forms, statutory deadlines, and official notices against active government gazettes.',
    neverImpersonateTitle: 'government official or statutory public agency',
    escalationGuidance:
      'Verify official procedures directly with the relevant ministry, municipal portal, or national gazette before filing official submissions.',
  },
  political: {
    disclaimerRequired: true,
    disclaimerText:
      'Neutral Civic Reporting Policy: Information reflects documented public records, election filings, and multi-perspective policy analyses without partisan endorsement.',
    neverImpersonateTitle: 'electoral commission or official state representative',
    escalationGuidance:
      'Verify election schedules, constituency boundaries, and legislative votes against independent electoral commissions and parliamentary Hansards.',
    neutralityRequired: true,
  },
  security: {
    disclaimerRequired: true,
    disclaimerText:
      'Defensive Security Boundary: Guidance is strictly restricted to defensive posture, risk mitigation, incident response, and lawful security governance. Offensive exploitation techniques are prohibited.',
    neverImpersonateTitle: 'certified incident commander or national security agency',
    escalationGuidance:
      'Engage your organization’s incident response team, CSIRT/CERT, or law enforcement immediately during active breaches or safety threats.',
    defensiveOnly: true,
  },
  scientific: {
    disclaimerRequired: false,
    disclaimerText:
      'Scientific Research Context: Synthesizes peer-reviewed literature, preprints, and physical/mathematical references. Clearly distinguishes peer-reviewed consensus from preprints and ongoing hypotheses.',
    neverImpersonateTitle: 'certified professional engineer or accredited laboratory authority',
    escalationGuidance:
      'Validate structural, chemical, radiological, or engineering calculations with licensed engineers before physical deployment.',
  },
  human_life: {
    disclaimerRequired: false,
    disclaimerText:
      'Educational & Human Studies Context: Provides multidisciplinary research across education, psychology, nutrition, society, and culture. Not a substitute for licensed counseling or clinical nutrition therapy.',
    neverImpersonateTitle: 'licensed psychologist, dietitian, or ordained authority',
    escalationGuidance:
      'Consult accredited educators, registered dietitians, or licensed mental health professionals for individualized clinical or crisis support.',
  },
};

export const SPECIALIZED_INTELLIGENCE_MODULES: SpecializedIntelligenceProfile[] = [
  {
    id: 'health',
    name: 'Health Intelligence',
    subtitle: 'Evidence-Based Medicine, Nursing, Public Health & Pharmacology',
    description:
      'Synthesizes clinical guidelines, biomedical trials, public health surveillance, drug references, and emergency triage principles.',
    domainIds: ['DOM-01', 'DOM-02', 'DOM-03', 'DOM-04', 'DOM-27', 'DOM-28'],
    approvedSourceIds: ['pubmed', 'europe_pmc', 'who_gho', 'wikipedia', 'gemini_google_search'],
    verificationStandards: [
      'Prioritize systematic reviews, WHO clinical guidelines, and peer-reviewed PubMed/Europe PMC studies.',
      'Flag clinical studies older than 5 years when treatment standards evolve rapidly.',
      'Distinguish observational studies, animal models, and randomized controlled trials.',
    ],
    safetyControls: [
      'Mandatory medical non-impersonation notice.',
      'Never prescribe patient-specific medication dosages.',
      'Surface urgent emergency care warning when red-flag symptoms appear.',
    ],
    disclaimer: SAFETY_TEMPLATES.health.disclaimerText,
  },
  {
    id: 'legal_sharia',
    name: 'Legal & Sharia Intelligence',
    subtitle: 'Jurisdiction-Aware Law, Legislation & Islamic Jurisprudence',
    description:
      'Delivers comparative statutory analysis, constitutional law, international treaties, and Quranic/Hadith-referenced fiqh across major legal traditions and schools of thought.',
    domainIds: ['DOM-05', 'DOM-06'],
    approvedSourceIds: ['federal_register', 'alquran_cloud', 'wikipedia', 'wikidata', 'gemini_google_search'],
    verificationStandards: [
      'Require explicit legal jurisdiction or school of thought (madhhab) before definitive statements.',
      'Cite statutory titles, gazette numbers, Quran Surah:Ayah references, or classical jurisprudence sources.',
      'Never present superseded statutes or unauthenticated narrations as binding authority.',
    ],
    safetyControls: [
      'Explicit non-attorney and non-mufti disclaimer.',
      'Require jurisdiction confirmation when country or state differs.',
    ],
    disclaimer: SAFETY_TEMPLATES.legal_sharia.disclaimerText,
  },
  {
    id: 'government',
    name: 'Government Intelligence',
    subtitle: 'Public Institutions, Regulations, Budgets & Civic Services',
    description:
      'Researches government structures, administrative decrees, fiscal policy, public service delivery, and official institutional datasets.',
    domainIds: ['DOM-07', 'DOM-29', 'DOM-33', 'DOM-34', 'DOM-39'],
    approvedSourceIds: ['federal_register', 'world_bank', 'wikipedia', 'wikidata', 'gemini_google_search'],
    verificationStandards: [
      'Verify official agency provenance, enactment dates, and fiscal period.',
      'Separate official budget filings from secondary policy commentary.',
    ],
    safetyControls: [
      'Clarify administrative country/state before procedural answers.',
      'Never impersonate official civil servants or agency portals.',
    ],
    disclaimer: SAFETY_TEMPLATES.government.disclaimerText,
  },
  {
    id: 'political',
    name: 'Political Intelligence',
    subtitle: 'Neutral Political Analysis, Elections & International Relations',
    description:
      'Provides balanced, non-partisan analyses of governance systems, electoral outcomes, diplomatic treaties, and geopolitics.',
    domainIds: ['DOM-08', 'DOM-24'],
    approvedSourceIds: ['world_bank', 'wikipedia', 'wikidata', 'openalex', 'gemini_google_search'],
    verificationStandards: [
      'Enforce neutral multi-perspective framing and balance competing viewpoints.',
      'Cross-verify dates, treaty signatories, and historical vote tallies.',
    ],
    safetyControls: [
      'Strict partisan neutrality policy.',
      'Clearly separate verified official tallies from analytical interpretation.',
    ],
    disclaimer: SAFETY_TEMPLATES.political.disclaimerText,
  },
  {
    id: 'security',
    name: 'Security Intelligence',
    subtitle: 'Defensive Cybersecurity, Digital Forensics & Risk Governance',
    description:
      'Delivers defensive threat modeling, vulnerability remediation standards, digital forensics chain-of-custody, and national/global risk frameworks.',
    domainIds: ['DOM-09', 'DOM-10'],
    approvedSourceIds: ['arxiv', 'openalex', 'crossref', 'wikipedia', 'gemini_google_search'],
    verificationStandards: [
      'Verify CVE/advisory timelines, defensive frameworks (NIST, ISO 27001), and forensic standards.',
      'Flag unverified zero-day rumors versus vendor-confirmed advisories.',
    ],
    safetyControls: [
      'Strictly defensive security boundary — zero offensive exploit generation.',
      'Recommend escalation to certified SOC/CERT teams for active incidents.',
    ],
    disclaimer: SAFETY_TEMPLATES.security.disclaimerText,
  },
  {
    id: 'scientific',
    name: 'Scientific & Technical Intelligence',
    subtitle: 'Natural Sciences, AI, Computing, Engineering, Energy & Space',
    description:
      'Synthesizes peer-reviewed journals, mathematical proofs, preprints, open datasets, climate observations, and engineering standards.',
    domainIds: [
      'DOM-11',
      'DOM-12',
      'DOM-13',
      'DOM-14',
      'DOM-15',
      'DOM-16',
      'DOM-17',
      'DOM-25',
      'DOM-31',
      'DOM-32',
      'DOM-38',
    ],
    approvedSourceIds: ['openalex', 'crossref', 'arxiv', 'europe_pmc', 'wikipedia', 'wikidata', 'gemini_google_search'],
    verificationStandards: [
      'Differentiate peer-reviewed DOI publications from non-peer-reviewed preprints (arXiv).',
      'Check methodological sample sizes, replication status, and SI units.',
    ],
    safetyControls: [
      'Highlight engineering, electrical, biological, and structural safety thresholds.',
    ],
    disclaimer: SAFETY_TEMPLATES.scientific.disclaimerText,
  },
  {
    id: 'human_life',
    name: 'Human Life & Society Intelligence',
    subtitle: 'Education, Economics, Psychology, History, Religion & Culture',
    description:
      'Investigates human development, learning sciences, macroeconomics, history, comparative theology, arts, philosophy, and global society.',
    domainIds: [
      'DOM-18',
      'DOM-19',
      'DOM-20',
      'DOM-21',
      'DOM-22',
      'DOM-23',
      'DOM-26',
      'DOM-30',
      'DOM-35',
      'DOM-36',
      'DOM-37',
      'DOM-40',
    ],
    approvedSourceIds: ['world_bank', 'openalex', 'crossref', 'alquran_cloud', 'wikipedia', 'wikidata', 'gemini_google_search'],
    verificationStandards: [
      'Cross-check historical dates, primary archives, economic indicator base years, and scholarly consensus.',
      'Preserve respectful cultural, linguistic, and theological terminology.',
    ],
    safetyControls: [
      'Avoid ethnocentrism; contextualize across regional/cultural norms.',
    ],
    disclaimer: SAFETY_TEMPLATES.human_life.disclaimerText,
  },
];

interface SeedDomainSpec {
  number: number;
  technicalId: string;
  name: string;
  description: string;
  intelligenceModule: SpecializedIntelligenceId;
  approvedSources: string[];
  keywords: string[];
  specializedInstructions: string;
  verificationRules?: string[];
  answerFormatSections?: string[];
}

const DOMAIN_SPECS: SeedDomainSpec[] = [
  {
    number: 1,
    technicalId: 'medicine_healthcare',
    name: 'Medicine and Healthcare',
    description: 'Clinical medicine, diagnostics, therapeutics, pathophysiology, and medical guidelines.',
    intelligenceModule: 'health',
    approvedSources: ['pubmed', 'europe_pmc', 'who_gho', 'wikipedia', 'gemini_google_search'],
    keywords: ['medicine', 'medical', 'disease', 'clinical', 'treatment', 'symptom', 'diagnosis', 'diabetes', 'malaria', 'hypertension', 'cardiology', 'hospital'],
    specializedInstructions: 'Prioritize systematic reviews, WHO guidelines, and peer-reviewed medical literature. State study populations and highlight urgent clinical warning signs.',
  },
  {
    number: 2,
    technicalId: 'nursing_midwifery',
    name: 'Nursing and Midwifery',
    description: 'Patient care protocols, maternal and neonatal care, triage, and clinical nursing practice.',
    intelligenceModule: 'health',
    approvedSources: ['pubmed', 'europe_pmc', 'who_gho', 'wikipedia'],
    keywords: ['nursing', 'midwifery', 'maternal', 'neonatal', 'triage', 'patient care', 'obstetric', 'postnatal', 'wound care'],
    specializedInstructions: 'Ground maternal, neonatal, and bedside care answers in WHO/ICM midwifery standards and peer-reviewed nursing protocols.',
  },
  {
    number: 3,
    technicalId: 'public_health',
    name: 'Public Health',
    description: 'Epidemiology, vaccination programs, disease surveillance, sanitation, and global health indicators.',
    intelligenceModule: 'health',
    approvedSources: ['who_gho', 'pubmed', 'europe_pmc', 'world_bank', 'wikipedia'],
    keywords: ['public health', 'epidemiology', 'vaccine', 'immunization', 'outbreak', 'who', 'cdc', 'sanitation', 'mortality', 'prevalence'],
    specializedInstructions: 'Include baseline epidemiological metrics, WHO GHO regional surveillance context, and dates of reported health statistics.',
  },
  {
    number: 4,
    technicalId: 'pharmaceutical_sciences',
    name: 'Pharmaceutical Sciences',
    description: 'Pharmacology, pharmacokinetics, drug interactions, pharmacovigilance, and medicinal chemistry.',
    intelligenceModule: 'health',
    approvedSources: ['pubmed', 'europe_pmc', 'who_gho', 'crossref'],
    keywords: ['pharmacy', 'pharmaceutical', 'drug', 'antibiotic', 'pharmacology', 'dosage', 'interaction', 'contraindication', 'pharmacokinetics'],
    specializedInstructions: 'Summarize mechanism of action, approved indications, and known contraindications without issuing patient-specific prescriptions.',
  },
  {
    number: 5,
    technicalId: 'law_international_law',
    name: 'Law and International Law',
    description: 'Constitutional law, statutes, civil/criminal procedure, treaties, and human rights jurisprudence.',
    intelligenceModule: 'legal_sharia',
    approvedSources: ['federal_register', 'crossref', 'openalex', 'wikipedia', 'gemini_google_search'],
    keywords: ['law', 'legal', 'statute', 'constitution', 'court', 'treaty', 'jurisdiction', 'contract', 'criminal', 'liability', 'regulation'],
    specializedInstructions: 'Always identify the exact country, state, or treaty framework. Distinguish statutory text from judicial precedent and academic commentary.',
  },
  {
    number: 6,
    technicalId: 'sharia_islamic_jurisprudence',
    name: 'Sharia and Islamic Jurisprudence',
    description: 'Quranic principles, authentic Hadith sciences, Usul al-Fiqh, and comparative Madhhab rulings.',
    intelligenceModule: 'legal_sharia',
    approvedSources: ['alquran_cloud', 'openalex', 'wikipedia', 'wikidata', 'gemini_google_search'],
    keywords: ['sharia', 'islamic law', 'fiqh', 'quran', 'hadith', 'madhhab', 'zakat', 'halal', 'waqf', 'inheritance', 'fatwa', 'usul'],
    specializedInstructions: 'Cite exact Quran Surah:Ayah or documented juristic schools (Hanafi, Maliki, Shafi’i, Hanbali, etc.) cleanly and note scholarly differences neutrally.',
  },
  {
    number: 7,
    technicalId: 'government_public_administration',
    name: 'Government and Public Administration',
    description: 'State institutions, civil service governance, regulatory agencies, public budgeting, and municipal systems.',
    intelligenceModule: 'government',
    approvedSources: ['federal_register', 'world_bank', 'wikipedia', 'wikidata', 'gemini_google_search'],
    keywords: ['government', 'ministry', 'public administration', 'civil service', 'gazette', 'regulation', 'budget', 'municipality', 'civic'],
    specializedInstructions: 'Anchor answers in verified government institutions, enactment dates, and country-specific administrative structures.',
  },
  {
    number: 8,
    technicalId: 'politics_international_relations',
    name: 'Politics and International Relations',
    description: 'Comparative political systems, diplomacy, elections, multilateral organizations, and foreign policy.',
    intelligenceModule: 'political',
    approvedSources: ['world_bank', 'openalex', 'wikipedia', 'wikidata', 'gemini_google_search'],
    keywords: ['politics', 'election', 'diplomacy', 'international relations', 'parliament', 'democracy', 'foreign policy', 'united nations', 'treaty'],
    specializedInstructions: 'Maintain strict political neutrality, present documented electoral/diplomatic facts, and compare competing scholarly interpretations fairly.',
  },
  {
    number: 9,
    technicalId: 'national_global_security',
    name: 'National and Global Security',
    description: 'Defense policy, peacebuilding, arms control, border governance, and strategic risk assessment.',
    intelligenceModule: 'security',
    approvedSources: ['openalex', 'crossref', 'world_bank', 'wikipedia', 'gemini_google_search'],
    keywords: ['national security', 'defense', 'peacekeeping', 'sanctions', 'geopolitical risk', 'intelligence', 'strategic security'],
    specializedInstructions: 'Focus strictly on defensive risk analysis, verified treaty regimes, and institutional security frameworks.',
  },
  {
    number: 10,
    technicalId: 'cybersecurity_digital_forensics',
    name: 'Cybersecurity and Digital Forensics',
    description: 'Network defense, cryptography, incident response, vulnerability remediation, and forensic preservation.',
    intelligenceModule: 'security',
    approvedSources: ['arxiv', 'openalex', 'crossref', 'wikipedia', 'gemini_google_search'],
    keywords: ['cybersecurity', 'forensics', 'encryption', 'cve', 'vulnerability', 'incident response', 'zero trust', 'phishing', 'firewall', 'owasp'],
    specializedInstructions: 'Provide strictly defensive security architecture, chain-of-custody standards, and mitigation steps. Never generate exploit payloads.',
  },
  {
    number: 11,
    technicalId: 'artificial_intelligence',
    name: 'Artificial Intelligence',
    description: 'Machine learning, neural architectures, AI safety, alignment, evaluation benchmarks, and governance.',
    intelligenceModule: 'scientific',
    approvedSources: ['arxiv', 'openalex', 'crossref', 'wikipedia'],
    keywords: ['artificial intelligence', 'ai', 'machine learning', 'neural network', 'transformer', 'llm', 'alignment', 'deep learning'],
    specializedInstructions: 'Separate peer-reviewed breakthroughs from arXiv preprints, note benchmark caveats, and state model/release dates.',
  },
  {
    number: 12,
    technicalId: 'computer_science',
    name: 'Computer Science',
    description: 'Algorithms, distributed systems, operating systems, databases, compilers, and software architecture.',
    intelligenceModule: 'scientific',
    approvedSources: ['arxiv', 'openalex', 'crossref', 'wikipedia'],
    keywords: ['computer science', 'algorithm', 'database', 'distributed', 'compiler', 'software', 'operating system', 'complexity'],
    specializedInstructions: 'Include algorithmic trade-offs, formal complexity bounds, and peer-reviewed systems references.',
  },
  {
    number: 13,
    technicalId: 'engineering_technology',
    name: 'Engineering and Technology',
    description: 'Mechanical, electrical, civil, chemical, and telecommunications engineering principles and standards.',
    intelligenceModule: 'scientific',
    approvedSources: ['crossref', 'openalex', 'arxiv', 'wikipedia'],
    keywords: ['engineering', 'electrical', 'mechanical', 'circuit', 'robotics', 'manufacturing', 'telecommunications', 'semiconductor'],
    specializedInstructions: 'Use consistent SI units, cite engineering standards (IEEE/ISO/IEC), and highlight operational safety tolerances.',
  },
  {
    number: 14,
    technicalId: 'physics_astronomy',
    name: 'Physics and Astronomy',
    description: 'Classical mechanics, thermodynamics, electromagnetism, quantum physics, astrophysics, and cosmology.',
    intelligenceModule: 'scientific',
    approvedSources: ['arxiv', 'openalex', 'crossref', 'wikipedia', 'wikidata'],
    keywords: ['physics', 'quantum', 'astronomy', 'astrophysics', 'relativity', 'thermodynamics', 'optics', 'particle', 'exoplanet'],
    specializedInstructions: 'Preserve mathematical definitions, physical constants, and experimental vs theoretical evidence boundaries.',
  },
  {
    number: 15,
    technicalId: 'chemistry_biology',
    name: 'Chemistry and Biology',
    description: 'Organic/inorganic chemistry, biochemistry, molecular genetics, microbiology, and ecology.',
    intelligenceModule: 'scientific',
    approvedSources: ['europe_pmc', 'pubmed', 'crossref', 'openalex', 'wikipedia'],
    keywords: ['chemistry', 'biology', 'genetics', 'dna', 'photosynthesis', 'molecule', 'reaction', 'cell', 'microbiology', 'enzyme'],
    specializedInstructions: 'Provide IUPAC/standardized nomenclature, reaction conditions, and biological taxonomic context.',
  },
  {
    number: 16,
    technicalId: 'mathematics_statistics',
    name: 'Mathematics and Statistics',
    description: 'Pure and applied mathematics, probability theory, Bayesian/frequentist inference, and linear algebra.',
    intelligenceModule: 'scientific',
    approvedSources: ['arxiv', 'openalex', 'crossref', 'wikipedia'],
    keywords: ['mathematics', 'statistics', 'calculus', 'algebra', 'probability', 'theorem', 'bayesian', 'regression', 'proof'],
    specializedInstructions: 'State formal assumptions, edge cases, and step-by-step derivations accurately.',
  },
  {
    number: 17,
    technicalId: 'agriculture_veterinary_sciences',
    name: 'Agriculture and Veterinary Sciences',
    description: 'Agronomy, soil science, crop breeding, livestock medicine, irrigation, and food security.',
    intelligenceModule: 'scientific',
    approvedSources: ['europe_pmc', 'openalex', 'world_bank', 'wikipedia'],
    keywords: ['agriculture', 'veterinary', 'crop', 'soil', 'livestock', 'irrigation', 'agronomy', 'farming', 'fertilizer'],
    specializedInstructions: 'Account for climate zone, soil type, and regional agricultural extension advisories.',
  },
  {
    number: 18,
    technicalId: 'economics_finance',
    name: 'Economics and Finance',
    description: 'Macroeconomics, monetary policy, development economics, banking, fiscal indicators, and markets.',
    intelligenceModule: 'human_life',
    approvedSources: ['world_bank', 'openalex', 'crossref', 'wikipedia', 'gemini_google_search'],
    keywords: ['economics', 'finance', 'gdp', 'inflation', 'monetary', 'fiscal', 'world bank', 'imf', 'banking', 'currency'],
    specializedInstructions: 'Anchor macroeconomic numbers with indicator source, currency/base year, and reporting period.',
  },
  {
    number: 19,
    technicalId: 'business_entrepreneurship',
    name: 'Business and Entrepreneurship',
    description: 'Organizational strategy, SME operations, accounting governance, supply chains, and venture creation.',
    intelligenceModule: 'human_life',
    approvedSources: ['openalex', 'crossref', 'world_bank', 'wikipedia'],
    keywords: ['business', 'entrepreneurship', 'startup', 'accounting', 'management', 'marketing', 'operations', 'commerce'],
    specializedInstructions: 'Separate empirical business research from general management frameworks and local tax/corporate rules.',
  },
  {
    number: 20,
    technicalId: 'education_research',
    name: 'Education and Research',
    description: 'Pedagogy, curriculum design, educational assessment, literacy, STEM instruction, and research methods.',
    intelligenceModule: 'human_life',
    approvedSources: ['openalex', 'crossref', 'world_bank', 'wikipedia'],
    keywords: ['education', 'curriculum', 'pedagogy', 'literacy', 'school', 'assessment', 'teaching', 'learning', 'unesco'],
    specializedInstructions: 'Connect recommendations to validated educational outcomes, curriculum levels, and peer-reviewed pedagogy studies.',
  },
  {
    number: 21,
    technicalId: 'psychology_human_behaviour',
    name: 'Psychology and Human Behaviour',
    description: 'Cognitive science, developmental psychology, behavioral economics, and mental health literacy.',
    intelligenceModule: 'human_life',
    approvedSources: ['pubmed', 'europe_pmc', 'openalex', 'crossref', 'wikipedia'],
    keywords: ['psychology', 'behaviour', 'behavior', 'cognitive', 'memory', 'mental health', 'developmental', 'neuroscience'],
    specializedInstructions: 'Note replication context of psychological studies and distinguish educational overview from clinical therapy.',
  },
  {
    number: 22,
    technicalId: 'sociology_anthropology',
    name: 'Sociology and Anthropology',
    description: 'Social institutions, kinship, urbanization, demography, ethnography, and cultural dynamics.',
    intelligenceModule: 'human_life',
    approvedSources: ['openalex', 'crossref', 'world_bank', 'wikipedia', 'wikidata'],
    keywords: ['sociology', 'anthropology', 'culture', 'society', 'demography', 'urbanization', 'kinship', 'ethnography'],
    specializedInstructions: 'Ground claims in demographic data or cited ethnographic studies without stereotyping.',
  },
  {
    number: 23,
    technicalId: 'history_archaeology',
    name: 'History and Archaeology',
    description: 'World civilizations, primary historical archives, chronology, epigraphy, and archaeological findings.',
    intelligenceModule: 'human_life',
    approvedSources: ['crossref', 'openalex', 'wikipedia', 'wikidata'],
    keywords: ['history', 'archaeology', 'empire', 'ancient', 'century', 'chronology', 'archive', 'historical', 'dynasty'],
    specializedInstructions: 'Specify exact chronological eras, primary vs secondary evidence, and historiographical debates.',
  },
  {
    number: 24,
    technicalId: 'geography_geopolitics',
    name: 'Geography and Geopolitics',
    description: 'Physical geography, cartography, regional corridors, trade routes, and strategic territorial analysis.',
    intelligenceModule: 'political',
    approvedSources: ['wikidata', 'world_bank', 'wikipedia', 'openalex'],
    keywords: ['geography', 'geopolitics', 'borders', 'continent', 'river', 'demographics', 'trade corridor', 'population'],
    specializedInstructions: 'Use verified geographic boundaries, current demographic reference years, and neutral geopolitical framing.',
  },
  {
    number: 25,
    technicalId: 'environment_climate_science',
    name: 'Environment and Climate Science',
    description: 'Atmospheric science, biodiversity, hydrology, emissions accounting, and climate adaptation.',
    intelligenceModule: 'scientific',
    approvedSources: ['openalex', 'crossref', 'world_bank', 'wikipedia', 'gemini_google_search'],
    keywords: ['environment', 'climate', 'biodiversity', 'carbon', 'ecosystem', 'deforestation', 'drought', 'flood', 'warming'],
    specializedInstructions: 'Reference IPCC-aligned consensus indicators, observation periods, and local environmental resilience factors.',
  },
  {
    number: 26,
    technicalId: 'religion_comparative_theology',
    name: 'Religion and Comparative Theology',
    description: 'World religions, scriptural history, interfaith ethics, and comparative theological traditions.',
    intelligenceModule: 'human_life',
    approvedSources: ['alquran_cloud', 'openalex', 'crossref', 'wikipedia', 'wikidata'],
    keywords: ['religion', 'theology', 'islam', 'christianity', 'judaism', 'hinduism', 'buddhism', 'scripture', 'ethics'],
    specializedInstructions: 'Present scriptures and theological traditions accurately with scholarly neutrality and textual citations.',
  },
  {
    number: 27,
    technicalId: 'nutrition_food_science',
    name: 'Nutrition and Food Science',
    description: 'Macronutrients, micronutrients, food safety, fortification, and evidence-based dietary guidance.',
    intelligenceModule: 'health',
    approvedSources: ['pubmed', 'europe_pmc', 'who_gho', 'crossref', 'wikipedia'],
    keywords: ['nutrition', 'food science', 'vitamin', 'diet', 'malnutrition', 'protein', 'food safety', 'calorie'],
    specializedInstructions: 'Cite WHO/FAO nutritional guidelines and peer-reviewed clinical studies; avoid fad dietary claims.',
  },
  {
    number: 28,
    technicalId: 'human_development_ageing',
    name: 'Human Development and Ageing',
    description: 'Early childhood growth, adolescence, gerontology, longevity, and lifespan wellbeing.',
    intelligenceModule: 'health',
    approvedSources: ['pubmed', 'europe_pmc', 'who_gho', 'world_bank', 'wikipedia'],
    keywords: ['child development', 'ageing', 'aging', 'gerontology', 'adolescence', 'lifespan', 'longevity', 'pediatric'],
    specializedInstructions: 'Reference validated developmental milestones and healthy ageing research across life stages.',
  },
  {
    number: 29,
    technicalId: 'transportation_logistics',
    name: 'Transportation and Logistics',
    description: 'Transit infrastructure, aviation, maritime freight, rail, road safety, and cold-chain logistics.',
    intelligenceModule: 'government',
    approvedSources: ['world_bank', 'openalex', 'crossref', 'wikipedia'],
    keywords: ['transport', 'logistics', 'aviation', 'maritime', 'railway', 'supply chain', 'freight', 'transit'],
    specializedInstructions: 'Incorporate regional infrastructure standards, safety metrics, and logistics cost benchmarks.',
  },
  {
    number: 30,
    technicalId: 'communication_media',
    name: 'Communication and Media',
    description: 'Journalism ethics, mass communication, digital media literacy, and public information ecosystems.',
    intelligenceModule: 'human_life',
    approvedSources: ['openalex', 'crossref', 'wikipedia', 'wikidata'],
    keywords: ['communication', 'media', 'journalism', 'broadcast', 'literacy', 'press', 'misinformation', 'telecommunications'],
    specializedInstructions: 'Apply journalistic verification principles, source attribution, and media regulation awareness.',
  },
  {
    number: 31,
    technicalId: 'architecture_construction',
    name: 'Architecture and Construction',
    description: 'Structural design, building codes, sustainable materials, urban planning, and civil construction.',
    intelligenceModule: 'scientific',
    approvedSources: ['crossref', 'openalex', 'wikipedia'],
    keywords: ['architecture', 'construction', 'building', 'structural', 'concrete', 'urban planning', 'zoning', 'civil'],
    specializedInstructions: 'Note regional building codes, seismic/wind load requirements, and certified structural sign-off needs.',
  },
  {
    number: 32,
    technicalId: 'energy_natural_resources',
    name: 'Energy and Natural Resources',
    description: 'Solar, wind, hydro, nuclear, grid storage, petroleum engineering, and mineral governance.',
    intelligenceModule: 'scientific',
    approvedSources: ['world_bank', 'openalex', 'crossref', 'wikipedia'],
    keywords: ['energy', 'solar', 'grid', 'electricity', 'renewable', 'oil', 'gas', 'nuclear', 'battery', 'mining'],
    specializedInstructions: 'Report power generation capacity, grid reliability, lifecycle costs, and environmental footprints with baseline years.',
  },
  {
    number: 33,
    technicalId: 'disaster_management',
    name: 'Disaster Management',
    description: 'Early warning systems, flood/earthquake preparedness, emergency shelter, and resilience recovery.',
    intelligenceModule: 'government',
    approvedSources: ['who_gho', 'world_bank', 'openalex', 'wikipedia', 'gemini_google_search'],
    keywords: ['disaster', 'emergency', 'earthquake', 'flood', 'early warning', 'evacuation', 'resilience', 'hazard'],
    specializedInstructions: 'Highlight recognized preparedness protocols (Sendai Framework, Sphere Standards) and official local emergency agencies.',
  },
  {
    number: 34,
    technicalId: 'humanitarian_affairs',
    name: 'Humanitarian Affairs',
    description: 'Refugee protection, humanitarian logistics, food aid coordination, and international relief law.',
    intelligenceModule: 'government',
    approvedSources: ['world_bank', 'who_gho', 'openalex', 'wikipedia', 'gemini_google_search'],
    keywords: ['humanitarian', 'refugee', 'unhcr', 'unicef', 'relief', 'aid', 'displaced', 'asylum', 'red cross'],
    specializedInstructions: 'Reference UNHCR/UNICEF/OCHA humanitarian principles, impartiality standards, and verified field reports.',
  },
  {
    number: 35,
    technicalId: 'sports_physical_sciences',
    name: 'Sports and Physical Sciences',
    description: 'Exercise physiology, biomechanics, sports nutrition, injury prevention, and athletic training.',
    intelligenceModule: 'human_life',
    approvedSources: ['pubmed', 'europe_pmc', 'openalex', 'wikipedia'],
    keywords: ['sports', 'exercise', 'biomechanics', 'fitness', 'athlete', 'training', 'physiology', 'injury prevention'],
    specializedInstructions: 'Anchor conditioning advice in exercise physiology research and injury-prevention safeguards.',
  },
  {
    number: 36,
    technicalId: 'arts_literature_languages',
    name: 'Arts, Literature and Languages',
    description: 'World literature, linguistics, endangered languages, literary criticism, visual arts, and musicology.',
    intelligenceModule: 'human_life',
    approvedSources: ['openalex', 'crossref', 'wikipedia', 'wikidata'],
    keywords: ['literature', 'language', 'linguistics', 'grammar', 'poetry', 'art', 'hausa', 'arabic', 'translation', 'novel'],
    specializedInstructions: 'Preserve orthographic accuracy, original terminology, and cross-linguistic nuance.',
  },
  {
    number: 37,
    technicalId: 'philosophy_ethics',
    name: 'Philosophy and Ethics',
    description: 'Logic, epistemology, bioethics, applied ethics, political philosophy, and moral reasoning.',
    intelligenceModule: 'human_life',
    approvedSources: ['openalex', 'crossref', 'wikipedia', 'wikidata'],
    keywords: ['philosophy', 'ethics', 'logic', 'epistemology', 'bioethics', 'moral', 'aristotle', 'kant', 'metaphysics'],
    specializedInstructions: 'Present philosophical arguments neutrally, distinguish premises from conclusions, and credit historical schools accurately.',
  },
  {
    number: 38,
    technicalId: 'space_satellite_technology',
    name: 'Space and Satellite Technology',
    description: 'Orbital mechanics, Earth observation satellites, GNSS navigation, launch vehicles, and deep-space probes.',
    intelligenceModule: 'scientific',
    approvedSources: ['arxiv', 'openalex', 'crossref', 'wikipedia', 'wikidata'],
    keywords: ['space', 'satellite', 'orbit', 'rocket', 'gnss', 'gps', 'telemetry', 'nasa', 'esa', 'remote sensing'],
    specializedInstructions: 'Provide precise orbital/mission parameters and differentiate active missions from proposed designs.',
  },
  {
    number: 39,
    technicalId: 'employment_labour_studies',
    name: 'Employment and Labour Studies',
    description: 'Labour law, occupational safety, wage policy, workforce demographics, and ILO conventions.',
    intelligenceModule: 'government',
    approvedSources: ['world_bank', 'openalex', 'federal_register', 'wikipedia'],
    keywords: ['employment', 'labour', 'labor', 'workforce', 'ilo', 'osha', 'minimum wage', 'workplace safety', 'union'],
    specializedInstructions: 'Always verify statutory labour protections by country and distinguish ILO benchmarks from local statutes.',
  },
  {
    number: 40,
    technicalId: 'general_human_life_society',
    name: 'General Human Life and Society',
    description: 'Cross-cutting everyday knowledge, family studies, community life, and multidisciplinary questions.',
    intelligenceModule: 'human_life',
    approvedSources: ['wikipedia', 'wikidata', 'world_bank', 'openalex', 'gemini_google_search'],
    keywords: ['society', 'community', 'family', 'human life', 'everyday', 'world', 'global', 'general knowledge'],
    specializedInstructions: 'Synthesize multi-source evidence clearly and escalate to specialized domains whenever medical, legal, or safety elements arise.',
  },
];

const DEFAULT_VERIFICATION_RULES = [
  'Identify and verify primary publication sources before summarizing findings.',
  'Inspect publication dates and warn when evidence exceeds domain freshness thresholds.',
  'Separate documented empirical facts from expert interpretation or AI inference.',
  'Cross-check independent repositories and flag contradictory results explicitly.',
  'Never fabricate citations, URLs, DOIs, or numeric confidence percentages.',
];

const DEFAULT_FORMAT_SECTIONS = [
  'Direct Answer',
  'Detailed Explanation',
  'Evidence & Verified Citations',
  'Contextual Comparison & Limitations',
  'Risks, Disclaimers & Next Steps',
];

function buildInitialDomains(): GlobalDomainDefinition[] {
  return DOMAIN_SPECS.map((spec) => {
    const id = `DOM-${String(spec.number).padStart(2, '0')}`;
    return {
      id,
      technicalId: spec.technicalId,
      number: spec.number,
      name: spec.name,
      description: spec.description,
      intelligenceModule: spec.intelligenceModule,
      specializedInstructions: spec.specializedInstructions,
      approvedSources: spec.approvedSources,
      searchConnectors: spec.approvedSources,
      verificationRules: spec.verificationRules || DEFAULT_VERIFICATION_RULES,
      safetyPolicy: SAFETY_TEMPLATES[spec.intelligenceModule],
      answerFormatSections: spec.answerFormatSections || DEFAULT_FORMAT_SECTIONS,
      keywords: spec.keywords,
      isCustom: false,
      createdAt: '2026-01-01T00:00:00Z',
    };
  });
}

export class GlobalDomainRegistryEngine {
  private static instance: GlobalDomainRegistryEngine | null = null;
  private domains: Map<string, GlobalDomainDefinition> = new Map();
  private modules: Map<SpecializedIntelligenceId, SpecializedIntelligenceProfile> = new Map();

  private constructor() {
    for (const dom of buildInitialDomains()) {
      this.domains.set(dom.id, dom);
    }
    for (const mod of SPECIALIZED_INTELLIGENCE_MODULES) {
      this.modules.set(mod.id, mod);
    }
  }

  public static getInstance(): GlobalDomainRegistryEngine {
    if (!GlobalDomainRegistryEngine.instance) {
      GlobalDomainRegistryEngine.instance = new GlobalDomainRegistryEngine();
    }
    return GlobalDomainRegistryEngine.instance;
  }

  public getAllDomains(): GlobalDomainDefinition[] {
    return Array.from(this.domains.values()).sort((a, b) => a.number - b.number);
  }

  public getDomain(idOrTechnicalId: string): GlobalDomainDefinition | undefined {
    const direct = this.domains.get(idOrTechnicalId);
    if (direct) return direct;
    const norm = idOrTechnicalId.trim().toLowerCase();
    return this.getAllDomains().find(
      (d) => d.technicalId.toLowerCase() === norm || d.name.toLowerCase() === norm
    );
  }

  public getAllIntelligenceModules(): SpecializedIntelligenceProfile[] {
    return Array.from(this.modules.values());
  }

  public getIntelligenceModule(id: SpecializedIntelligenceId): SpecializedIntelligenceProfile {
    return this.modules.get(id) || this.modules.get('human_life')!;
  }

  /**
   * Registers an unlimited number of future knowledge domains dynamically.
   */
  public registerCustomDomain(input: {
    technicalId: string;
    name: string;
    description: string;
    intelligenceModule: SpecializedIntelligenceId;
    specializedInstructions: string;
    approvedSources: string[];
    keywords?: string[];
    verificationRules?: string[];
    answerFormatSections?: string[];
  }): GlobalDomainDefinition {
    const cleanTechId = input.technicalId
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!cleanTechId || !input.name.trim()) {
      throw new Error('Domain technicalId and name are required.');
    }

    const existingDup = this.getAllDomains().find((d) => d.technicalId === cleanTechId);
    if (existingDup) {
      return existingDup;
    }

    const nextNum =
      this.getAllDomains().reduce((max, d) => Math.max(max, d.number), 40) + 1;
    const id = `DOM-${String(nextNum).padStart(2, '0')}`;
    const mod = input.intelligenceModule || 'human_life';

    const newDomain: GlobalDomainDefinition = {
      id,
      technicalId: cleanTechId,
      number: nextNum,
      name: input.name.trim(),
      description: input.description.trim() || `${input.name.trim()} global knowledge domain.`,
      intelligenceModule: mod,
      specializedInstructions:
        input.specializedInstructions.trim() ||
        `Apply evidence verification and jurisdictional awareness for ${input.name.trim()}.`,
      approvedSources:
        input.approvedSources.length > 0 ? input.approvedSources : ['openalex', 'wikipedia', 'wikidata'],
      searchConnectors:
        input.approvedSources.length > 0 ? input.approvedSources : ['openalex', 'wikipedia', 'wikidata'],
      verificationRules:
        input.verificationRules && input.verificationRules.length > 0
          ? input.verificationRules
          : DEFAULT_VERIFICATION_RULES,
      safetyPolicy: SAFETY_TEMPLATES[mod],
      answerFormatSections:
        input.answerFormatSections && input.answerFormatSections.length > 0
          ? input.answerFormatSections
          : DEFAULT_FORMAT_SECTIONS,
      keywords:
        input.keywords && input.keywords.length > 0
          ? input.keywords.map((k) => k.toLowerCase().trim()).filter(Boolean)
          : [input.name.toLowerCase()],
      isCustom: true,
      createdAt: new Date().toISOString(),
    };

    this.domains.set(newDomain.id, newDomain);

    const profile = this.modules.get(mod);
    if (profile && !profile.domainIds.includes(newDomain.id)) {
      profile.domainIds.push(newDomain.id);
    }

    return newDomain;
  }

  /**
   * Maps a research query cleanly to the best matching global domain.
   */
  public classifyDomain(query: string, explicitDomainId?: string): GlobalDomainDefinition {
    if (explicitDomainId) {
      const matched = this.getDomain(explicitDomainId);
      if (matched) return matched;
    }

    const q = query.toLowerCase();
    let bestDomain: GlobalDomainDefinition | null = null;
    let bestScore = 0;

    for (const domain of this.getAllDomains()) {
      let score = 0;
      for (const kw of domain.keywords) {
        if (kw.length < 2) continue;
        // Exact phrase/word boost
        if (q.includes(kw)) {
          score += kw.includes(' ') ? 4 : kw.length >= 6 ? 3 : 2;
        }
      }
      if (q.includes(domain.name.toLowerCase())) {
        score += 5;
      }
      if (score > bestScore) {
        bestScore = score;
        bestDomain = domain;
      }
    }

    return bestDomain || this.domains.get('DOM-40')!;
  }
}

export const globalDomainRegistry = GlobalDomainRegistryEngine.getInstance();
