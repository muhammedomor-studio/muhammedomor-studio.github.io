export type Lang = 'en' | 'bn';
export type AnimationLevel = 'rich' | 'subtle' | 'off';

export interface BilingualText {
  en: string;
  bn: string;
}

export interface BilingualList {
  en: string[];
  bn: string[];
}

export interface SalamSettings {
  enabled: boolean;
  showOncePerSession: boolean;
  arabicText: string;
  englishText: string;
  bengaliText: string;
  durationMs: number;
}

export interface SectionToggles {
  projectsEnabled: boolean;
  writingsEnabled: boolean;
  storeEnabled: boolean;
  aboutEnabled: boolean;
  contactEnabled: boolean;
  whatsappOrdersEnabled: boolean;
  cartEnabled: boolean;
  hireMeEnabled?: boolean;
  paymentMethodsEnabled?: boolean;
}

export interface TimelineEntry {
  id: string;
  year: string;
  title: BilingualText;
  description: BilingualText;
}

export type AnimatablePageKey = 'home' | 'projects' | 'writings' | 'store' | 'about' | 'contact';

export interface AnimationTimings {
  roleRotationSec: number;
  pageTransitionSec: number;
  scrollRevealSec: number;
  headlineWordSec: number;
  marqueeSec: number;
  perPageSec?: Partial<Record<AnimatablePageKey, number>>;
}

export interface AnalyticsDomainProfile {
  id: string;
  label: string;
  hostname: string;
  measurementId: string;
  propertyId: string;
}

export interface AnalyticsConfig {
  enabled: boolean;
  measurementId: string;
  propertyId: string;
  oauthClientId: string;
  profiles: AnalyticsDomainProfile[];
}

export interface SiteConfig {
  name: string;
  brandMark: string;
  photo: string;
  heroBackground: string;
  defaultLang: Lang;
  animationLevel: AnimationLevel;
  animationTimings?: AnimationTimings;
  email: string;
  whatsapp: string;
  github: string;
  linkedin: string;
  youtube: string;
  roles: BilingualText[];
  tagline: BilingualText;
  bismillahQuote: {
    arabic: string;
    en: string;
    bn: string;
  };
  about: {
    headline: BilingualText;
    paragraphs: BilingualText[];
    location: BilingualText;
    focus: BilingualText;
    availability: BilingualText;
  };
  skills: string[];
  timeline: TimelineEntry[];
  salam: SalamSettings;
  sections: SectionToggles;
  analytics?: AnalyticsConfig;
  paymentInstructions?: BilingualText;
  footerNote: BilingualText;
}

export interface ProjectItem {
  id: string;
  slug?: string;
  legacyIds?: string[];
  title: string;
  category: string;
  featured: boolean;
  tags: string[];
  image: string;
  videoUrl?: string;
  link: string;
  repoLink?: string;
  year?: string;
  desc: BilingualText;
  details?: BilingualText;
}

export type WritingCategory = 'story' | 'poem' | 'article';
export type PublishStatus = 'published' | 'draft';

export interface WritingItem {
  id: string;
  slug?: string;
  legacyIds?: string[];
  title: BilingualText;
  category: WritingCategory;
  folder?: string;
  primaryLang: Lang;
  status: PublishStatus;
  featured: boolean;
  coverImage: string;
  videoUrl?: string;
  publishedAt: string;
  tags: string[];
  excerpt: BilingualText;
  content: BilingualText;
}

export type ProductStatus = 'available' | 'coming_soon' | 'sold_out' | 'hidden';

export interface StoreChannels {
  whatsapp: boolean;
  whatsappMessage?: string;
  directLink: boolean;
  directUrl?: string;
  directLabel?: BilingualText;
  emailInquiry: boolean;
}

export interface StoreProduct {
  id: string;
  slug?: string;
  legacyIds?: string[];
  title: BilingualText;
  category: string;
  featured: boolean;
  status: ProductStatus;
  priceBDT: number;
  originalPriceBDT?: number;
  priceUSD?: number;
  image: string;
  videoUrl?: string;
  summary: BilingualText;
  description: BilingualText;
  highlights: BilingualList | string[];
  channels: StoreChannels;
}

export interface ExtraPageFolder {
  id: string;
  name: string;
  parentId?: string | null;
  description?: string;
}

export type ExtraPageFormat = 'markdown' | 'html';

export interface ExtraPageItem {
  id: string;
  folderId: string;
  slug: string;
  title: string;
  format?: ExtraPageFormat;
  appName?: string;
  effectiveDate: string;
  status: PublishStatus;
  contactEmail?: string;
  bannerImage?: string;
  body: string;
}

export interface ExtraPagesData {
  folders: ExtraPageFolder[];
  pages: ExtraPageItem[];
}

export type CustomSectionTemplate = 'editorial' | 'showcase' | 'catalog';

export interface CustomSectionDefinition {
  id: string;
  slug: string;
  title: BilingualText;
  subtitle: BilingualText;
  template: CustomSectionTemplate;
  enabled: boolean;
  showInNavbar: boolean;
  showInFooter?: boolean;
  showOnHome: boolean;
  order: number;
}

export interface CustomSectionItem {
  id: string;
  sectionId: string;
  slug: string;
  legacyIds?: string[];
  title: BilingualText;
  category: string;
  folder?: string;
  primaryLang: Lang;
  status: PublishStatus;
  featured: boolean;
  publishedAt: string;
  coverImage: string;
  videoUrl?: string;
  tags: string[];
  excerpt: BilingualText;
  content: BilingualText;
  actionLabel?: BilingualText;
  actionUrl?: string;
  priceBDT?: number;
}

export interface CustomSectionsData {
  sections: CustomSectionDefinition[];
  items: CustomSectionItem[];
}

export interface PortfolioBundle {
  site: SiteConfig;
  projects: ProjectItem[];
  writings: WritingItem[];
  store: StoreProduct[];
  extraPages: ExtraPagesData;
  customSections: CustomSectionsData;
}
