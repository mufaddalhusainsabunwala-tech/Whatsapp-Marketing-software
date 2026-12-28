export type NavSection =
  | 'dashboard'
  | 'create-template'
  | 'template-library'
  | 'campaigns'
  | 'contacts'
  | 'reports'
  | 'whatsapp-settings'
  | 'account-settings';

export type TemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
export type TemplateHeaderType = 'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';
export type TemplateStatus = 'draft' | 'pending' | 'approved' | 'rejected';

export type TemplateButtonType = 'PHONE_NUMBER' | 'URL' | 'QUICK_REPLY';

export interface TemplateButton {
  type: TemplateButtonType;
  text: string;
  phoneNumber?: string;
  url?: string;
}

export interface WhatsappTemplate {
  id: string;
  ownerId: string;
  name: string;
  metaName: string;
  category: TemplateCategory;
  language: string;
  description: string;
  headerType: TemplateHeaderType;
  headerText: string;
  headerMediaUrl: string;
  headerMediaName: string;
  bodyText: string;
  footerText: string;
  buttons: TemplateButton[];
  variableSamples: string[];
  status: TemplateStatus;
  metaTemplateId: string;
  rejectionReason: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtIso?: string;
}

export type OptInStatus = 'opted_in' | 'opted_out' | 'pending';

export interface Contact {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  email: string;
  tags: string[];
  optInStatus: OptInStatus;
  optInSource: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CampaignStatus =
  | 'draft'
  | 'queued'
  | 'sending'
  | 'completed'
  | 'failed'
  | 'demo_completed';

export type RecipientStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'skipped_opt_out'
  | 'invalid'
  | 'demo_simulated';

export interface Campaign {
  id: string;
  ownerId: string;
  name: string;
  templateId: string;
  templateName: string;
  templateCategory: string;
  templateLanguage: string;
  mode: 'live' | 'demo';
  status: CampaignStatus;
  totalRecipients: number;
  validCount: number;
  invalidCount: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  jobId: string;
  scheduledAt: string;
  startedAt: string;
  completedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CampaignRecipient {
  id: string;
  ownerId: string;
  campaignId: string;
  contactName: string;
  phone: string;
  variables: string[];
  status: RecipientStatus;
  wamid: string;
  errorCode: string;
  errorMessage: string;
  attempts: number;
  updatedAt?: unknown;
}

export type MessageLogEvent =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'webhook_received'
  | 'retry'
  | 'demo_simulated';

export interface MessageLog {
  id: string;
  ownerId: string;
  campaignId: string;
  campaignName: string;
  phone: string;
  templateName: string;
  event: MessageLogEvent;
  detail: string;
  wamid: string;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  companyName: string;
  businessPhone: string;
  photoUrl: string;
  timezone: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WhatsappSettings {
  ownerId: string;
  wabaId: string;
  phoneNumberId: string;
  verifiedName: string;
  displayPhoneNumber: string;
  qualityRating: string;
  tokenConfigured: boolean;
  tokenLastFour: string;
  connectionStatus: 'connected' | 'disconnected' | 'error' | 'demo';
  webhookConfigured: boolean;
  lastTestedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApiStatusResponse {
  configured: boolean;
  source: 'env' | 'session' | 'none';
  mode: 'live' | 'demo';
  wabaId: string;
  phoneNumberId: string;
  tokenConfigured: boolean;
  tokenLastFour: string;
  verifiedName: string;
  displayPhoneNumber: string;
  qualityRating: string;
  webhookVerifyConfigured: boolean;
  webhookSignatureConfigured: boolean;
  webhookUrl: string;
  lastTestedAt: string;
}

export interface CampaignJobRecipientResult {
  recipientId: string;
  phone: string;
  contactName: string;
  status: RecipientStatus;
  wamid: string;
  errorCode: string;
  errorMessage: string;
  attempts: number;
}

export interface CampaignJobState {
  jobId: string;
  campaignId: string;
  mode: 'live' | 'demo';
  status: 'queued' | 'sending' | 'completed' | 'failed' | 'demo_completed';
  total: number;
  processed: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  skipped: number;
  startedAt: string;
  completedAt: string;
  results: CampaignJobRecipientResult[];
  logs: Array<{
    phone: string;
    event: MessageLogEvent;
    detail: string;
    wamid: string;
    timestamp: string;
  }>;
}

export const GENERATED_IMAGES = {
  woolCare: '/src/assets/images/template_wool_care_1797957623941.jpg',
  specialOffer: '/src/assets/images/template_special_offer_1797957622815.jpg',
  newCollection: '/src/assets/images/template_new_collection_1797957623677.jpg',
  welcomeStudio: '/src/assets/images/template_welcome_studio_1797957623686.jpg',
  avatarOwner: '/src/assets/images/avatar_workspace_owner_1797957624420.jpg',
} as const;

export const SUPPORTED_LANGUAGES = [
  { code: 'en_US', label: 'English (US)' },
  { code: 'en_GB', label: 'English (UK)' },
  { code: 'hi', label: 'Hindi' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ar', label: 'Arabic' },
  { code: 'pt_BR', label: 'Portuguese (BR)' },
] as const;
