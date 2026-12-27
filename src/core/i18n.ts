/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools - Lightweight Bilingual Language Engine (English / Hausa)
 * Defaults to 'en' and persists choice locally across sessions.
 */

import { useEffect, useState } from 'react';

export type AppLanguage = 'en' | 'ha';

const STORAGE_KEY = 'm2_app_language';

const TRANSLATIONS: Record<string, { en: string; ha: string }> = {
  welcomeBack: { en: 'Welcome Back', ha: 'Barka da Dawowa' },
  usernameOrId: { en: 'Username / Role ID / Email', ha: 'Sunan Shiga / Lambar ID' },
  password: { en: 'Password', ha: 'Kalmar Sirri' },
  rememberMe: { en: 'Remember me', ha: 'Ka tuna da ni' },
  signIn: { en: 'Sign In', ha: 'Shiga Ciki' },
  profile: { en: 'Profile', ha: 'Bayani' },
  createProfile: { en: 'Create Profile', ha: 'Cika Bayani' },
  modules: { en: 'Modules', ha: 'Sassan Aiki' },
  offlineNotice: {
    en: 'Offline mode active — saved views remain available.',
    ha: 'Ba a kan layi ba — za a iya duba bayanan da aka ajiye.',
  },
  reportCard: { en: 'Report Card', ha: 'Takardar Sakamako' },
  feeReceipt: { en: 'Fee Receipt', ha: 'Rasit na Kudi' },
  printPdf: { en: 'Print / Save PDF', ha: 'Buga / Ajiye PDF' },
  close: { en: 'Close', ha: 'Rufe' },
  officialReportTitle: {
    en: 'Official Student Academic Report Card',
    ha: 'Takardar Sakamakon Jarabawa ta Dalibi',
  },
  officialReceiptTitle: {
    en: 'Official School Fee Payment Receipt',
    ha: 'Rasit na Biyan Kudin Makaranta',
  },
  verificationSeal: {
    en: 'Digital Verification Stamp',
    ha: 'Alamar Tabbatar da Sahihanci',
  },
  studentName: { en: 'Student Name', ha: 'Sunan Dalibi' },
  admissionNo: { en: 'Admission Number', ha: 'Lambar Shiga' },
  classArm: { en: 'Class / Section', ha: 'Aji / Sashe' },
  sessionTerm: { en: 'Academic Session / Term', ha: 'Zangon Karatu' },
  subject: { en: 'Subject', ha: 'Darasi' },
  total: { en: 'Total', ha: 'Jimilla' },
  grade: { en: 'Grade', ha: 'Maki' },
  remarks: { en: 'Remarks', ha: 'Sharhi' },
  amountBilled: { en: 'Total School Fees', ha: 'Jimillar Kudin Makaranta' },
  amountPaid: { en: 'Amount Paid', ha: 'Adadin da Aka Biya' },
  balanceDue: { en: 'Outstanding Balance', ha: 'Saura da Ya Rage' },
  paymentStatus: { en: 'Settlement Status', ha: 'Matsayin Biya' },
  receiptNo: { en: 'Receipt Number', ha: 'Lambar Rasit' },
  verifiedBy: { en: 'Authorized By', ha: 'Mai Tabbatarwa' },
  attendance: { en: 'Attendance', ha: 'Zuwa Makaranta' },
  dailyAttendance: { en: 'Daily Attendance', ha: 'Binciken Zuwa Makaranta' },
  promoteClass: { en: 'Promote Class', ha: 'Tura Aji Gaba' },
  installApp: { en: 'Install App', ha: 'Saka App' },
  installed: { en: 'Installed', ha: 'An Saka' },
  updateAvailable: { en: 'Update Available', ha: 'Sabon Update' },
  updating: { en: 'Updating...', ha: 'Ana Sabuntawa...' },
  upToDate: { en: 'Up to date', ha: 'Yana Sabo' },
  installYourApp: { en: 'Install Your App', ha: 'Saka Manhajar' },
  choosePlatformDesc: {
    en: 'Choose your device platform to install or download this application.',
    ha: 'Zaɓi irin na’urarka don sakawa ko sauke wannan manhajar.',
  },
  updateNow: { en: 'Update Now', ha: 'Sabunta Yanzu' },
  checkForUpdates: { en: 'Check for Updates', ha: 'Duba Update' },
  payOnline: { en: 'Pay Online', ha: 'Biya Online' },
  sendReceipt: { en: 'Send Receipt', ha: 'Tura Rasit' },
  googleSignIn: { en: 'Continue with Google', ha: 'Shiga da Google' },
  cloudSynced: { en: 'Cloud Synced', ha: 'An Haɗa Cloud' },
};

class LanguageManager {
  private static instance: LanguageManager;
  private language: AppLanguage = 'en';
  private listeners: Set<(lang: AppLanguage) => void> = new Set();

  private constructor() {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'ha' || saved === 'en') {
        this.language = saved;
      }
    }
  }

  public static getInstance(): LanguageManager {
    if (!LanguageManager.instance) {
      LanguageManager.instance = new LanguageManager();
    }
    return LanguageManager.instance;
  }

  public getLanguage(): AppLanguage {
    return this.language;
  }

  public setLanguage(lang: AppLanguage): void {
    if (this.language === lang) return;
    this.language = lang;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(STORAGE_KEY, lang);
      } catch {
        // Ignore storage quota issues
      }
    }
    this.listeners.forEach((fn) => fn(lang));
  }

  public toggleLanguage(): AppLanguage {
    const next: AppLanguage = this.language === 'en' ? 'ha' : 'en';
    this.setLanguage(next);
    return next;
  }

  public subscribe(listener: (lang: AppLanguage) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export function translateText(key: keyof typeof TRANSLATIONS | string, lang: AppLanguage): string {
  const entry = TRANSLATIONS[key];
  if (!entry) return String(key);
  return entry[lang] || entry.en;
}

export function useAppLanguage() {
  const manager = LanguageManager.getInstance();
  const [language, setLanguageState] = useState<AppLanguage>(() => manager.getLanguage());

  useEffect(() => {
    setLanguageState(manager.getLanguage());
    return manager.subscribe(setLanguageState);
  }, [manager]);

  return {
    language,
    setLanguage: (lang: AppLanguage) => manager.setLanguage(lang),
    toggleLanguage: () => manager.toggleLanguage(),
    t: (key: string) => translateText(key, language),
  };
}
