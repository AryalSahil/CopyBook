export type NotebookTemplate = 'ruled' | 'blank' | 'grid' | 'dotted' | 'cornell';
export type PaperSize = 'A4' | 'Letter' | 'B5';
export type CoverStyle = 'classic' | 'minimal' | 'academic' | 'banded';
export type ThemePreference = 'light' | 'dark' | 'system';
export type PaperAppearance = 'white' | 'dark' | 'follow';

export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'SUPPORT';
export type UserAccountStatus = 'active' | 'suspended' | 'disabled' | 'deleted';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  institution?: string;
  semester?: string;
  academicYear?: string;
  theme: ThemePreference;
  paperAppearance?: PaperAppearance;
  defaultTemplate: NotebookTemplate;
  defaultFontFamily?: string;
  defaultFontSize: number;
  defaultPaperSize: PaperSize;
  photoUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName?: string;
  role: AdminRole;
  assignedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserSummary {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  emailVerified: boolean;
  status: UserAccountStatus;
  notebookCount: number;
  pageCount: number;
  pdfExportCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  lastActiveAt?: unknown;
}

export interface NotebookIndexRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  title: string;
  subject: string;
  template: NotebookTemplate;
  paperSize: PaperSize;
  pageCount: number;
  archived: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppSettings {
  appName: string;
  appDescription: string;
  landingAnnouncement: string;
  globalBanner: string;
  maintenanceMode: boolean;
  registrationEnabled: boolean;
  supportEmail: string;
  supportUrl: string;
  logoUrl?: string;
  faviconUrl?: string;
  defaultTheme?: ThemePreference;
  appVersion?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface MaintenanceScopes {
  entireApp: boolean;
  studentDashboard: boolean;
  notebookEditor: boolean;
  registrations: boolean;
  pdfExports: boolean;
  landingPage: boolean;
}

export interface MaintenanceConfig {
  entireApp: boolean;
  emergencyEnabled: boolean;
  scheduledEnabled: boolean;
  scheduledStartAt: string;
  scheduledEndAt: string;
  durationMinutes: number;
  heading: string;
  description: string;
  announcement: string;
  supportEmail: string;
  supportUrl: string;
  allowReadOnlyNotebooks: boolean;
  bypassEmails: string[];
  scopes: MaintenanceScopes;
  reason: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface MaintenanceHistoryEntry {
  id: string;
  action: 'ENABLED' | 'DISABLED' | 'SCHEDULED' | 'CANCELLED' | 'EMERGENCY_ENABLED' | 'UPDATED';
  actorUid: string;
  actorEmail: string;
  reason: string;
  summary: string;
  startTime: string;
  endTime: string;
  createdAt?: unknown;
}

export interface FeatureFlagsConfig {
  newUserRegistration: boolean;
  googleSignIn: boolean;
  notebookCreation: boolean;
  notebookEditing: boolean;
  pdfExports: boolean;
  imageUploads: boolean;
  offlineSync: boolean;
  pwaInstallPrompts: boolean;
  publicSharing: boolean;
  announcements: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export type FeedbackCategory = 'bug' | 'feature' | 'account' | 'pdf' | 'sync' | 'other';
export type FeedbackPriority = 'low' | 'medium' | 'high' | 'urgent';
export type FeedbackStatus = 'new' | 'in_progress' | 'resolved' | 'closed';

export interface FeedbackTicket {
  id: string;
  ownerId: string;
  userEmail: string;
  userName: string;
  subject: string;
  message: string;
  category: FeedbackCategory;
  priority: FeedbackPriority;
  status: FeedbackStatus;
  internalNotes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SecurityLogEvent {
  id: string;
  action:
    | 'ADMIN_SETUP'
    | 'ADMIN_LOGIN'
    | 'ADMIN_LOGIN_FAILED'
    | 'ADMIN_LOGIN_LOCKED'
    | 'ADMIN_LOGOUT'
    | 'ADMIN_PASSWORD_CHANGED'
    | 'ADMIN_SESSION_REVOKED'
    | 'MAINTENANCE_UPDATED'
    | 'MAINTENANCE_AUTO_ENDED'
    | 'FEATURE_FLAGS_UPDATED'
    | 'FEATURE_BLOCKED';
  summary: string;
  ip: string;
  userAgent: string;
  createdAt: number;
}

export interface ActiveAdminSessionInfo {
  idPrefix: string;
  createdAt: number;
  lastActivityAt: number;
  expiresAt: number;
  ip: string;
  userAgent: string;
  current: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'success';
  published: boolean;
  audience: 'all' | 'students';
  scheduledFor?: string;
  expiresAt?: string;
  important?: boolean;
  authorUid: string;
  authorName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AnalyticsDailyRecord {
  date: string;
  registrations: number;
  notebooksCreated: number;
  pagesAdded: number;
  pdfExports: number;
  activeUsers: number;
  templateRuled: number;
  templateBlank: number;
  templateGrid: number;
  templateDotted: number;
  templateCornell: number;
  updatedAt?: unknown;
}

export interface AdminLogEntry {
  id: string;
  adminUid: string;
  adminEmail: string;
  adminRole: AdminRole;
  action: string;
  targetType:
    | 'user'
    | 'notebook'
    | 'settings'
    | 'announcement'
    | 'admin'
    | 'system'
    | 'maintenance'
    | 'feature'
    | 'feedback'
    | 'security';
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface Notebook {
  id: string;
  ownerId: string;
  title: string;
  subject: string;
  description?: string;
  coverColor: string;
  coverAccent: string;
  coverStyle: CoverStyle;
  template: NotebookTemplate;
  paperSize: PaperSize;
  includeCover: boolean;
  studentName?: string;
  institution?: string;
  semester?: string;
  academicYear?: string;
  fontFamily: string;
  fontSize: number;
  pageCount: number;
  archived: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  lastOpenedAt?: unknown;
}

export interface NotebookPage {
  id: string;
  ownerId: string;
  notebookId: string;
  pageNumber: number;
  contentHtml: string;
  cueHtml: string;
  summaryHtml: string;
  headerDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttachmentNote {
  id: string;
  ownerId: string;
  notebookId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  summaryText: string;
  createdAt?: unknown;
}

export type SaveStatus = 'saved' | 'saving' | 'offline' | 'error';

export const PAPER_DIMENSIONS: Record<
  PaperSize,
  {
    label: string;
    widthPx: number;
    heightPx: number;
    mmWidth: number;
    mmHeight: number;
    detail: string;
  }
> = {
  A4: {
    label: 'A4',
    widthPx: 794,
    heightPx: 1123,
    mmWidth: 210,
    mmHeight: 297,
    detail: '210 × 297 mm',
  },
  Letter: {
    label: 'US Letter',
    widthPx: 816,
    heightPx: 1056,
    mmWidth: 215.9,
    mmHeight: 279.4,
    detail: '8.5 × 11 in',
  },
  B5: {
    label: 'B5 Study',
    widthPx: 665,
    heightPx: 945,
    mmWidth: 176,
    mmHeight: 250,
    detail: '176 × 250 mm',
  },
};

export const NOTEBOOK_TEMPLATES: {
  id: NotebookTemplate;
  name: string;
  description: string;
}[] = [
  { id: 'ruled', name: 'Standard Ruled', description: 'Blue lines with red left margin' },
  { id: 'blank', name: 'Blank Paper', description: 'Unlined white sheet for sketches' },
  { id: 'grid', name: 'Grid Paper', description: 'Graph squares for math & diagrams' },
  { id: 'dotted', name: 'Dotted Grid', description: 'Subtle dot matrix for planning' },
  { id: 'cornell', name: 'Cornell Notes', description: 'Cue column, notes & summary' },
];

export const COVER_PALETTES: {
  name: string;
  color: string;
  accent: string;
}[] = [
  { name: 'Oxford Navy', color: '#1E3A5F', accent: '#93C5FD' },
  { name: 'Forest Cloth', color: '#1F4E3D', accent: '#86EFAC' },
  { name: 'Burgundy Press', color: '#6B2232', accent: '#FDBA74' },
  { name: 'Slate Graphite', color: '#334155', accent: '#CBD5E1' },
  { name: 'Cobalt Ink', color: '#1D4ED8', accent: '#BFDBFE' },
  { name: 'Terracotta Linen', color: '#8C3B2B', accent: '#FDE68A' },
  { name: 'Teal Ledger', color: '#115E59', accent: '#99F6E4' },
  { name: 'Plum Folio', color: '#4C2A63', accent: '#DDD6FE' },
];

export const FONT_FAMILIES: { label: string; value: string }[] = [
  { label: 'Plus Jakarta Sans', value: "'Plus Jakarta Sans', system-ui, sans-serif" },
  { label: 'Lora Serif', value: "'Lora', Georgia, serif" },
  { label: 'Handwritten (Caveat)', value: "'Caveat', cursive" },
  { label: 'JetBrains Mono', value: "'JetBrains Mono', monospace" },
  { label: 'Georgia', value: "Georgia, serif" },
  { label: 'Arial', value: "Arial, sans-serif" },
  { label: 'Times New Roman', value: "'Times New Roman', serif" },
];

export const ASPECT_RATIOS = [
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
  '21:9',
] as const;

export type ImageAspectRatio = (typeof ASPECT_RATIOS)[number];
