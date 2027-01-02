import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  CloudOff,
  Download,
  FileDown,
  FolderKanban,
  Layers,
  Menu,
  Save,
  Smartphone,
  Type,
  X,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeToggle } from './ThemeToggle';
import { AppSettings } from '../types/notebook';

const MOBILE_DESK_IMG = '/src/assets/images/landing_student_mobile_1798823425710.jpg';
const PDF_EXPORT_IMG = '/src/assets/images/landing_pdf_export_1798823426033.jpg';
const HERO_DESK_IMG = '/src/assets/images/hero_copybook_desk_1798822073492.jpg';

interface Props {
  isAuthenticated: boolean;
  appSettings?: AppSettings | null;
  onGetStarted: () => void;
  onLogin: () => void;
  onOpenDashboard: () => void;
  onAdminLogin?: () => void;
}

type PreviewTab = 'dashboard' | 'create' | 'editor' | 'mobile' | 'pdf';
type LegalModalType = 'about' | 'privacy' | 'terms' | 'contact' | null;

const FEATURES = [
  {
    icon: BookOpen,
    title: 'Real Notebook Experience',
    description:
      'Write on digital ruled pages with crisp blue horizontal lines, a traditional red left margin, and natural line-by-line baseline alignment.',
    wide: true,
  },
  {
    icon: FolderKanban,
    title: 'Multiple Notebooks',
    description:
      'Create separate cloth-bound copies for every subject, semester, lab course, and personal study track.',
    wide: false,
  },
  {
    icon: Type,
    title: 'Smart Text Editor',
    description:
      'Format notes with headings, bold, italic, underline, highlights, bullet and numbered lists, indentation, tables, links, and resized images.',
    wide: false,
  },
  {
    icon: FileDown,
    title: 'PDF Export',
    description:
      'Export your complete notebook as a sharp vector PDF matching your exact ruled paper, margins, page breaks, tables, and images.',
    wide: true,
  },
  {
    icon: Save,
    title: 'Auto Save',
    description:
      'Every paragraph, heading, image, and table saves automatically as you write so progress is never lost.',
    wide: false,
  },
  {
    icon: Smartphone,
    title: 'Write Anywhere',
    description:
      'Open CopyBook on your laptop, tablet, or smartphone with a responsive workspace built for both keyboards and thumbs.',
    wide: false,
  },
  {
    icon: CloudOff,
    title: 'Offline Support',
    description:
      'Keep editing previously opened notebooks without internet access. Changes queue locally and sync safely once reconnected.',
    wide: false,
  },
  {
    icon: Download,
    title: 'Installable PWA',
    description:
      'Install CopyBook to your home screen or desktop dock and launch it in its own standalone app window.',
    wide: false,
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Create Your Copy',
    description:
      'Choose a paper template (Ruled, Blank, Grid, Dotted, or Cornell), pick a cover color, select A4, Letter, or B5, and name your subject.',
  },
  {
    num: '02',
    title: 'Start Writing',
    description:
      'Type naturally line-by-line on realistic notebook pages that automatically continue onto the next sheet when full.',
  },
  {
    num: '03',
    title: 'Export Your Notes',
    description:
      'Download your finished notebook—with optional cover page and page numbers—as a print-ready vector PDF in one click.',
  },
];

const BENEFITS = [
  {
    topic: 'Writing Surface',
    copybook: 'Realistic ruled, grid, dotted & Cornell sheets with red margin',
    ordinary: 'Blank endless document with no page structure',
  },
  {
    topic: 'Study Organization',
    copybook: 'Dedicated notebooks grouped by subject, semester & year',
    ordinary: 'Dozens of scattered Word or plain-text files',
  },
  {
    topic: 'Line Alignment',
    copybook: 'Text, headings, images & tables stay snapped to horizontal rules',
    ordinary: 'Floating lines and awkward print breaks',
  },
  {
    topic: 'PDF Creation',
    copybook: 'One-click vector PDF matching editor pages 1:1',
    ordinary: 'Manual print previews and broken margins',
  },
  {
    topic: 'Offline & Mobile',
    copybook: 'Installable PWA with offline editing and phone camera uploads',
    ordinary: 'Clunky desktop toolbars shrunk onto small screens',
  },
];

const FAQS = [
  {
    q: 'What is CopyBook?',
    a: 'CopyBook is a digital exercise-book web application built for students. It combines the familiarity of physical ruled, grid, dotted, and Cornell notebooks with automatic multi-page pagination, cloud sync, offline editing, and crisp vector PDF export.',
  },
  {
    q: 'Is CopyBook free?',
    a: 'Yes. Students can create notebooks, write unlimited study notes, organize subjects, work offline, and export complete PDFs for free.',
  },
  {
    q: 'Can I create multiple notebooks?',
    a: 'Yes. You can create separate notebooks for every subject, semester, or project—each with its own cover color, template, paper size, font, and optional printed cover page.',
  },
  {
    q: 'Can I download notes as PDF?',
    a: 'Yes. Every notebook exports as a sharp vector PDF (not a blurry screenshot) preserving blue horizontal lines, red margins, page breaks, tables, images, highlights, and page numbers.',
  },
  {
    q: 'Can I use CopyBook on mobile?',
    a: 'Yes. CopyBook includes a dedicated mobile layout with bottom navigation, touch-friendly controls, proportional ruled-page scaling, phone gallery uploads, and direct camera photo insertion.',
  },
  {
    q: 'Can I use CopyBook offline?',
    a: 'Yes. Previously opened notebooks are cached securely on your device using IndexedDB. You can keep writing without internet access, and edits synchronize automatically when connectivity returns.',
  },
  {
    q: 'Can I install CopyBook?',
    a: 'Yes. CopyBook is a Progressive Web App (PWA) you can install on Windows, macOS, Android, iPhone, iPad, and supported tablets for standalone app launch.',
  },
  {
    q: 'Are my notes automatically saved?',
    a: 'Yes. CopyBook saves edits automatically in the background while you type, backed by both local offline drafts and private user-isolated Firebase Firestore storage.',
  },
];

export const LandingPage: React.FC<Props> = ({
  isAuthenticated,
  appSettings,
  onGetStarted,
  onLogin,
  onOpenDashboard,
  onAdminLogin,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('editor');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);

  const primaryAction = isAuthenticated ? onOpenDashboard : onGetStarted;
  const primaryLabel = isAuthenticated ? 'Open Dashboard' : 'Start Writing for Free';

  return (
    <div id="home" className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 overflow-x-clip">
      {appSettings?.landingAnnouncement?.trim() && (
        <div className="bg-[#1E3A5F] text-white text-xs sm:text-[13px] font-medium px-4 py-2 text-center">
          {appSettings.landingAnnouncement}
        </div>
      )}
      {/* Top Bar Contract: Single-line Wordmark — 4 concise links — primary CTA */}
      <header className="sticky top-0 z-40 h-16 bg-white/90 dark:bg-[#0F141B]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          <a
            href="#home"
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </span>
            CopyBook
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#home" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <ThemeToggle variant="icon" />
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="h-9 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Dashboard
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onLogin}
                  className="text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white px-2.5 py-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="h-9 px-4 rounded-lg bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  Get Started
                </button>
              </>
            )}
          </div>

          <div className="md:hidden flex items-center gap-2 shrink-0">
            <ThemeToggle variant="icon" />
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <div className="md:hidden bg-white dark:bg-[#11161D] border-b border-slate-200 dark:border-slate-800 px-5 py-4 space-y-3 shadow-lg">
            {[
              { label: 'Home', href: '#home' },
              { label: 'Features', href: '#features' },
              { label: 'How It Works', href: '#how-it-works' },
              { label: 'FAQ', href: '#faq' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className="block py-2 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {item.label}
              </a>
            ))}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2.5">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    onOpenDashboard();
                  }}
                  className="w-full h-11 rounded-lg bg-[#1E3A5F] text-white text-sm font-medium"
                >
                  Open Dashboard
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      onLogin();
                    }}
                    className="w-full h-11 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      onGetStarted();
                    }}
                    className="w-full h-11 rounded-lg bg-[#1E3A5F] text-white text-sm font-medium"
                  >
                    Get Started
                  </button>
                </>
              )}
              <div className="pt-1">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Appearance
                </div>
                <ThemeToggle variant="segmented" className="w-full justify-between" />
              </div>
              <PWAInstallButton variant="outline" label="Install CopyBook App" className="w-full h-10" />
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative bg-white dark:bg-[#0F141B] border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24 grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <h1
              className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
              style={{ fontSize: 'clamp(2.35rem, 4.4vw, 3.85rem)', textWrap: 'balance' }}
            >
              Your Notes. Your Notebook. Your Way.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Turn your laptop or smartphone into a digital notebook. Create beautiful study notes, organize every subject and download your notebooks as PDFs whenever you need.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={primaryAction}
                className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-semibold transition-colors shadow-sm whitespace-nowrap"
              >
                {primaryLabel}
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#features"
                className="inline-flex items-center justify-center h-12 px-5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors whitespace-nowrap"
              >
                Explore Features
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-3 text-xs text-slate-500 dark:text-slate-400">
              <span>Ruled, Grid, Dotted &amp; Cornell</span>
              <span aria-hidden="true">·</span>
              <span>Offline-ready PWA</span>
              <span aria-hidden="true">·</span>
              <span>Vector PDF export</span>
              <PWAInstallButton variant="outline" label="Install App" />
            </div>
          </div>

          {/* Realistic CopyBook Ruled Notebook Mockup */}
          <div className="lg:col-span-6">
            <div className="relative rounded-2xl bg-[#E8ECF2] dark:bg-[#161D26] p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-[0_20px_50px_rgba(15,23,42,0.08)]">
              {/* Mockup Mini Toolbar */}
              <div className="mb-3 px-3 py-2 rounded-lg bg-white dark:bg-[#11161D] border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <div className="flex items-center gap-2 truncate">
                  <span className="w-2.5 h-4 rounded-[2px] bg-[#1E3A5F] shrink-0" />
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    Cell Biology · Lecture 04
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono-num shrink-0 text-[10px]">
                  <span className="font-bold text-slate-800 dark:text-slate-200">B</span>
                  <span className="italic">I</span>
                  <span className="underline">U</span>
                  <span className="text-emerald-600 dark:text-emerald-400">Saved</span>
                </div>
              </div>

              {/* Ruled Sheet Preview */}
              <div className="paper-sheet rounded-[4px] overflow-hidden bg-white text-slate-900 relative">
                {/* Header double red border */}
                <div className="h-14 px-5 pl-14 sm:pl-16 flex items-end justify-between pb-2 border-b-[3px] border-double border-red-400/80 text-[11px] text-slate-500">
                  <span className="truncate pr-2">Biology 201 — Cellular Respiration</span>
                  <span className="font-mono-num shrink-0">Oct 14</span>
                </div>

                {/* Vertical red margin line */}
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-10 sm:left-12 w-[1.5px] bg-red-400/70 pointer-events-none"
                />

                {/* Ruled Writing Area matching 28px exact lines */}
                <div className="paper-ruled-bg pl-14 sm:pl-16 pr-5 sm:pr-7 pb-0 text-[13px] sm:text-[14px] leading-[28px] text-slate-800">
                  <p className="font-display font-bold text-slate-900 text-[16px] sm:text-[17px] leading-[28px]">
                    ATP Synthesis &amp; Oxidative Phosphorylation
                  </p>
                  <p className="leading-[28px] text-slate-700">
                    Cells convert glucose into usable energy through three main stages:
                  </p>
                  <p className="leading-[28px]">
                    <strong className="text-[#1E3A5F]">1. Glycolysis</strong> — happens in the cytosol, yielding 2 net ATP.
                  </p>
                  <p className="leading-[28px]">
                    <strong className="text-[#1E3A5F]">2. Citric Acid Cycle</strong> — produces NADH &amp; FADH₂ carriers.
                  </p>
                  <p className="leading-[28px]">
                    <strong className="text-[#1E3A5F]">3. Electron Transport</strong> —{' '}
                    <span className="bg-yellow-200/80 px-1">~28–32 ATP</span> generated via gradient.
                  </p>
                  <p className="leading-[28px] text-slate-400 select-none">&nbsp;</p>
                  <p className="leading-[28px] font-semibold text-slate-900">
                    Key Formula:
                  </p>
                  <p className="leading-[28px] font-mono-num text-[12px] sm:text-[13px] text-[#1D4ED8]">
                    C₆H₁₂O₆ + 6 O₂ → 6 CO₂ + 6 H₂O + ATP
                  </p>
                  <p className="leading-[28px] text-slate-400 select-none">&nbsp;</p>
                </div>

                <div className="h-9 px-6 flex items-center justify-between text-[10px] font-mono-num text-slate-400 border-t border-slate-100">
                  <span>A4</span>
                  <span>Page 1 of 4</span>
                  <span className="w-4" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section — Asymmetric Editorial Bento Grid */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24">
        <div className="max-w-2xl mb-12">
          <h2
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-4"
            style={{ textWrap: 'balance' }}
          >
            Built to feel like a real copybook, engineered for modern study.
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Every feature focuses on helping students capture clean lecture notes, stay organized across semesters, and export polished PDFs from any device.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {FEATURES.map(({ icon: Icon, title, description, wide }) => (
            <div
              key={title}
              className={`bg-white dark:bg-[#11161D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between transition-colors hover:border-slate-300 dark:hover:border-slate-700 ${
                wide ? 'lg:col-span-2' : ''
              }`}
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#1E3A5F] dark:text-blue-400 flex items-center justify-center mb-5">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                  {title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works Section */}
      <section
        id="how-it-works"
        className="bg-white dark:bg-[#0F141B] border-y border-slate-200/80 dark:border-slate-800/80 py-20 sm:py-24"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-3">
              How CopyBook works
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-400">
              Three straightforward steps from blank notebook to print-ready PDF.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {STEPS.map((step) => (
              <div
                key={step.num}
                className="flex flex-col gap-3 pb-6 border-b border-slate-200 dark:border-slate-800 md:border-b-0 md:pb-0"
              >
                <span className="font-mono-num text-sm font-semibold text-[#1E3A5F] dark:text-blue-400">
                  Step {step.num}
                </span>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {step.description}
                </p>
              </div>
            ))}
          </div>

          {/* Editorial Photography Pair */}
          <div className="mt-14 grid md:grid-cols-2 gap-6 items-stretch">
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex flex-col">
              <div className="aspect-[4/3] w-full overflow-hidden">
                <img
                  src={MOBILE_DESK_IMG}
                  alt="Student studying with laptop and smartphone beside a navy notebook"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 bg-white dark:bg-[#11161D]">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Laptop or smartphone, synced together
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Start lecture notes on your phone during class and refine diagrams on your laptop at home.
                </p>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex flex-col">
              <div className="aspect-[4/3] w-full overflow-hidden">
                <img
                  src={PDF_EXPORT_IMG}
                  alt="Printed A4 ruled notebook sheets next to a cloth-bound navy notebook"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 bg-white dark:bg-[#11161D]">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Print-ready vector PDF exports
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Share study packs or print crisp A4 ruled sheets with exact margins, headers, and page numbers.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Product Preview Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
              Inside CopyBook
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Preview the dashboard, notebook creator, ruled editor, mobile workspace, and PDF output.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl overflow-x-auto max-w-full">
            {(
              [
                { id: 'dashboard', label: 'Dashboard' },
                { id: 'create', label: 'Create Copy' },
                { id: 'editor', label: 'Ruled Editor' },
                { id: 'mobile', label: 'Mobile' },
                { id: 'pdf', label: 'PDF Export' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreviewTab(tab.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  previewTab === tab.id
                    ? 'bg-white dark:bg-[#161B22] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#11161D] border border-slate-200 dark:border-slate-800 p-5 sm:p-8 shadow-sm">
          {previewTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Welcome back, Student
                  </div>
                  <div className="text-xs text-slate-500">4 notebooks · 38 pages written</div>
                </div>
                <span className="h-9 px-4 rounded-lg bg-[#1E3A5F] text-white text-xs font-medium inline-flex items-center">
                  + Create New Copy
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
                {[
                  { title: 'Organic Chemistry', subject: 'CHEM 204', color: '#1E3A5F', pages: '14 pages' },
                  { title: 'World History II', subject: 'HIST 112', color: '#6B2232', pages: '9 pages' },
                  { title: 'Linear Algebra', subject: 'MATH 221', color: '#1F4E3D', pages: '11 pages' },
                  { title: 'Macroeconomics', subject: 'ECON 105', color: '#334155', pages: '4 pages' },
                ].map((bk) => (
                  <div key={bk.title} className="space-y-2">
                    <div
                      className="cover-linen aspect-[3/4] rounded-r-xl rounded-l-[4px] p-4 flex flex-col justify-between text-white shadow-md relative overflow-hidden"
                      style={{ backgroundColor: bk.color }}
                    >
                      <div className="absolute inset-y-0 left-0 w-3 bg-black/20" />
                      <div className="pl-2 text-[10px] uppercase tracking-wider opacity-80">{bk.subject}</div>
                      <div className="ml-2 bg-white text-slate-900 rounded p-2.5 text-center shadow-sm">
                        <div className="font-editorial text-xs font-bold leading-snug">{bk.title}</div>
                      </div>
                      <div className="pl-2 text-[10px] font-mono-num opacity-80">{bk.pages}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {previewTab === 'create' && (
            <div className="grid md:grid-cols-12 gap-8 items-center">
              <div className="md:col-span-7 space-y-4">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Customize every notebook before you write
                </h3>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  {['Standard Ruled', 'Blank Paper', 'Grid Paper', 'Dotted Grid', 'Cornell Notes'].map((tpl) => (
                    <div
                      key={tpl}
                      className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-blue-400" />
                      {tpl}
                    </div>
                  ))}
                  <div className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-mono-num">
                    A4 · US Letter · B5
                  </div>
                </div>
              </div>
              <div className="md:col-span-5 flex justify-center">
                <div className="w-48 aspect-[3/4] rounded-r-xl rounded-l-[4px] bg-[#1F4E3D] cover-linen shadow-xl p-5 flex flex-col justify-between relative text-white">
                  <div className="absolute inset-y-0 left-0 w-4 bg-black/22" />
                  <span className="pl-3 text-[10px] uppercase tracking-widest text-emerald-200">Physics</span>
                  <div className="ml-3 bg-white text-slate-900 rounded-md p-3 text-center">
                    <div className="font-editorial text-sm font-bold">Quantum Mechanics</div>
                    <div className="text-[10px] text-slate-500 mt-1">Semester IV · A4</div>
                  </div>
                  <span className="pl-3 text-[10px] text-emerald-100/80">Standard Ruled</span>
                </div>
              </div>
            </div>
          )}

          {previewTab === 'editor' && (
            <div className="grid md:grid-cols-12 gap-8 items-center">
              <div className="md:col-span-5 space-y-3">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Full-page ruled paper that stays aligned
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Headings, inline fonts, highlights, bullet lists, tables, and resized images automatically snap back onto the 28px ruled grid so text never floats between lines.
                </p>
              </div>
              <div className="md:col-span-7 paper-sheet rounded-lg overflow-hidden border border-slate-200 bg-white text-slate-900 relative">
                <div className="h-11 px-5 pl-14 flex items-end justify-between pb-1.5 border-b-[3px] border-double border-red-400/80 text-[11px] text-slate-500">
                  <span>Linear Algebra — Eigenvalues</span>
                  <span className="font-mono-num">Page 3</span>
                </div>
                <div aria-hidden="true" className="absolute inset-y-0 left-10 w-[1.5px] bg-red-400/70" />
                <div className="paper-ruled-bg pl-14 pr-6 text-[13px] leading-[28px] text-slate-800">
                  <p className="font-bold text-slate-900">Characteristic Equation</p>
                  <p>For square matrix A, find scalars λ satisfying:</p>
                  <p className="font-mono-num text-[#1D4ED8]">det(A − λI) = 0</p>
                  <p>Each non-zero vector v with Av = λv is an eigenvector.</p>
                  <p className="text-slate-400">&nbsp;</p>
                </div>
              </div>
            </div>
          )}

          {previewTab === 'mobile' && (
            <div className="grid md:grid-cols-12 gap-8 items-center">
              <div className="md:col-span-6 space-y-3">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Dedicated smartphone notebook experience
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Preserves full A4 proportions while scaling smoothly to your phone width, adding a touch-friendly formatting bar, focus writing mode, gallery upload, and camera capture.
                </p>
              </div>
              <div className="md:col-span-6 flex justify-center">
                <div className="w-[260px] rounded-[28px] border-[6px] border-slate-900 bg-[#E9ECF1] overflow-hidden shadow-2xl">
                  <div className="bg-white px-3 py-2 flex items-center justify-between text-[10px] font-semibold text-slate-800 border-b border-slate-200">
                    <span>← History Notes</span>
                    <span className="text-emerald-600">Saved</span>
                  </div>
                  <div className="p-2.5">
                    <div className="bg-white rounded shadow relative overflow-hidden">
                      <div className="h-7 pl-7 pr-2 border-b-2 border-double border-red-400/75 flex items-end pb-1 text-[8px] text-slate-500">
                        Modern Europe — Ch. 5
                      </div>
                      <div aria-hidden="true" className="absolute inset-y-0 left-5 w-[1px] bg-red-400/65" />
                      <div className="paper-ruled-bg pl-7 pr-2 text-[9px] leading-[28px] text-slate-800">
                        <p className="font-bold">Industrial Shift</p>
                        <p>Steam power reshaped</p>
                        <p>transit &amp; urban growth.</p>
                        <p>&nbsp;</p>
                      </div>
                    </div>
                  </div>
                  <div className="bg-white border-t border-slate-200 px-3 py-2 flex items-center justify-around text-[10px] font-semibold text-slate-600">
                    <span>B</span>
                    <span className="italic">I</span>
                    <span className="underline">U</span>
                    <span>List</span>
                    <span>Img</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {previewTab === 'pdf' && (
            <div className="grid md:grid-cols-12 gap-8 items-center">
              <div className="md:col-span-6 aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                <img
                  src={HERO_DESK_IMG}
                  alt="Open ruled student exercise book ready for PDF printing"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="md:col-span-6 space-y-4">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Sharp vector PDFs — never blurry screenshots
                </h3>
                <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                  {[
                    'Select all pages or custom page ranges',
                    'Optional hardcover-style cover page with student details',
                    'Exact millimeter match for blue rules and red margin line',
                    'Crisp selectable text, embedded images, and tables',
                  ].map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#1E3A5F] dark:text-blue-400 shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Benefits Section */}
      <section className="bg-white dark:bg-[#0F141B] border-y border-slate-200/80 dark:border-slate-800/80 py-20 sm:py-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-3">
              Why students choose CopyBook
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-400">
              Built around how students actually take notes instead of forcing study materials into office documents.
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#161B22] border-b border-slate-200 dark:border-slate-800">
                  <th className="py-3.5 px-5 font-semibold text-slate-700 dark:text-slate-200">
                    What matters
                  </th>
                  <th className="py-3.5 px-5 font-semibold text-[#1E3A5F] dark:text-blue-400">
                    CopyBook
                  </th>
                  <th className="py-3.5 px-5 font-semibold text-slate-500 dark:text-slate-400">
                    Ordinary text editors
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {BENEFITS.map((row) => (
                  <tr key={row.topic} className="bg-white dark:bg-[#0F141B]">
                    <td className="py-3.5 px-5 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {row.topic}
                    </td>
                    <td className="py-3.5 px-5 text-slate-800 dark:text-slate-200">
                      <span className="inline-flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{row.copybook}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-slate-500 dark:text-slate-400">
                      {row.ordinary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24">
        <div className="text-center mb-12">
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-3">
            Frequently asked questions
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-400">
            Everything you need to know about writing, syncing, installing, and exporting with CopyBook.
          </p>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
          {FAQS.map((item, idx) => {
            const open = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : idx)}
                  aria-expanded={open}
                  className="w-full py-5 flex items-center justify-between gap-4 text-left"
                >
                  <span className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                      open ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {open && (
                  <p className="pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed pr-6">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Final CTA Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 sm:pb-24">
        <div className="rounded-3xl bg-[#1E3A5F] text-white px-6 py-14 sm:px-14 sm:py-16 text-center space-y-5 shadow-xl">
          <h2
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Your Next Notebook Is Just One Click Away.
          </h2>
          <p className="text-base text-blue-100 max-w-xl mx-auto">
            Start creating your digital notebooks today.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-xl bg-white hover:bg-slate-100 text-[#1E3A5F] text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Create Your First Notebook'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-white dark:bg-[#0F141B] border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center">
              <BookOpen className="w-3.5 h-3.5" />
            </span>
            <span className="font-display text-base font-bold text-slate-900 dark:text-white">
              CopyBook
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-400">
            <button type="button" onClick={() => setLegalModal('about')} className="hover:text-slate-900 dark:hover:text-white">
              About
            </button>
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white">
              Features
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-white">
              FAQ
            </a>
            <button type="button" onClick={() => setLegalModal('privacy')} className="hover:text-slate-900 dark:hover:text-white">
              Privacy Policy
            </button>
            <button type="button" onClick={() => setLegalModal('terms')} className="hover:text-slate-900 dark:hover:text-white">
              Terms and Conditions
            </button>
            <button type="button" onClick={() => setLegalModal('contact')} className="hover:text-slate-900 dark:hover:text-white">
              Contact
            </button>
          </div>

          <div className="flex flex-col items-start md:items-end gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <p>© {new Date().getFullYear()} CopyBook. All rights reserved.</p>
            <a
              href="/admin/login"
              onClick={(e) => {
                if (onAdminLogin) {
                  e.preventDefault();
                  onAdminLogin();
                }
              }}
              className="text-[11px] text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 transition-colors"
            >
              Admin Login
            </a>
          </div>
        </div>
      </footer>

      {/* Informational Modal for Footer Links */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {legalModal === 'about'
                  ? 'About CopyBook'
                  : legalModal === 'privacy'
                  ? 'Privacy Policy'
                  : legalModal === 'terms'
                  ? 'Terms and Conditions'
                  : 'Contact CopyBook'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed space-y-3">
              {legalModal === 'about' && (
                <p>
                  CopyBook gives students a calm, structured digital exercise book that works across laptops, tablets, and smartphones—complete with ruled, grid, dotted, and Cornell templates, offline support, and print-ready vector PDF export.
                </p>
              )}
              {legalModal === 'privacy' && (
                <p>
                  Your notebooks, pages, and preferences are stored strictly under your authenticated Firebase account. Offline copies cached on your device via IndexedDB are scoped per user and cleared on explicit sign-out. Authentication credentials and private database requests are never cached in shared service worker caches.
                </p>
              )}
              {legalModal === 'terms' && (
                <p>
                  CopyBook is provided for personal and educational note-taking. You retain full ownership of all content you write, upload, and export. Please keep backups of critical exam notes by exporting PDF copies regularly.
                </p>
              )}
              {legalModal === 'contact' && (
                <p>
                  For feedback, accessibility requests, or support questions, reach out through your institution account or copy a PDF summary of any issue directly from the notebook editor.
                </p>
              )}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-2 rounded-lg bg-[#1E3A5F] text-white text-sm font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
