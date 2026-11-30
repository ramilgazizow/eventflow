import {readLocal, writeLocal} from './data';
import config from './analytics-config.json';

const measurementId = String(import.meta.env.VITE_GA_MEASUREMENT_ID || config.measurementId).trim();
const analyticsOrigin = import.meta.env.VITE_GA_ORIGIN || config.origin;
export const analyticsConfigured = /^G-[A-Z0-9]+$/.test(measurementId) && location.origin === analyticsOrigin;
export const analyticsPreferenceKey = 'eventflow-usage-analytics-v1';

export type AnalyticsChoice = 'granted' | 'denied' | null;

const pages = {
  home: ['/', 'Мой день'],
  calendar: ['/calendar', 'Календарь'],
  kai: ['/kai', 'Расписание КАИ'],
  upcoming: ['/upcoming', 'Предстоящие'],
  search: ['/search', 'Поиск событий'],
  notifications: ['/notifications', 'Напоминания'],
  settings: ['/settings', 'Настройки'],
} as const;

type Page = keyof typeof pages;
type ScheduleType = 'group' | 'teacher';
type FunnelEvent = 'kai_schedule_opened' | 'kai_schedule_pinned' | 'google_calendar_sync_succeeded';
type ConsentStatus = Exclude<AnalyticsChoice, null>;
type GoogleAnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

const browser = window as GoogleAnalyticsWindow;
const disableKey = `ga-disable-${measurementId}` as const;
let collectionAllowed = false;
let started = false;
let lastPage: Page | null = null;
const consentSettings = (analytics_storage: ConsentStatus) => ({
  analytics_storage, ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
});

export function readAnalyticsPreference(): AnalyticsChoice {
  const value = readLocal<unknown>(analyticsPreferenceKey, null);
  return value === 'granted' || value === 'denied' ? value : null;
}

export function saveAnalyticsPreference(choice: ConsentStatus) {
  try {
    writeLocal(analyticsPreferenceKey, choice);
  } catch {
    // The preference still applies to this page when storage is unavailable.
  }
}

function dropAnalyticsCookies() {
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.trim().split('=', 1)[0];
    if (name.startsWith('eventflow_ga')) document.cookie = name + '=; Max-Age=0; Path=/; Secure';
  }
}

export function applyAnalyticsPreference(choice: AnalyticsChoice) {
  if (!analyticsConfigured) return;
  const next = choice === 'granted';
  Reflect.set(browser, disableKey, !next);
  if (!next) {
    if (collectionAllowed) {
      browser.gtag?.('consent', 'update', consentSettings('denied'));
      dropAnalyticsCookies();
    }
    collectionAllowed = false;
    lastPage = null;
    return;
  }

  if (collectionAllowed) return;
  collectionAllowed = true;
  if (started) {
    browser.gtag?.('consent', 'update', consentSettings('granted'));
    return;
  }

  // Basic consent mode: this is the only point at which the tag can load.
  started = true;
  browser.dataLayer ??= [];
  browser.gtag ??= function (..._args: unknown[]) { browser.dataLayer!.push(arguments); };
  browser.gtag('consent', 'default', consentSettings('denied'));
  browser.gtag('consent', 'update', consentSettings('granted'));
  browser.gtag('set', {
    page_location: location.origin + '/',
    page_referrer: location.origin + '/',
    page_title: 'Твои планы',
  });
  browser.gtag('js', new Date());
  browser.gtag('config', measurementId, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    ignore_referrer: true,
    cookie_prefix: 'eventflow',
    cookie_domain: 'none',
    cookie_expires: 90 * 86400,
  });
  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId);
  document.head.append(script);
}

function send(event: 'page_view' | FunnelEvent, page: Page, scheduleType?: ScheduleType, previous?: Page | null) {
  if (!collectionAllowed) return;
  // Only known screen paths. Never send the document URL, fragment or query string.
  browser.gtag?.('event', event, {
    send_to: measurementId,
    page_location: location.origin + pages[page][0],
    page_referrer: location.origin + pages[previous ?? 'home'][0],
    page_title: pages[page][1],
    ...(scheduleType ? {schedule_type: scheduleType} : {}),
  });
}

export function recordAnalyticsPage(page: Page) {
  if (!collectionAllowed || lastPage === page) return;
  browser.gtag?.('set', {
    page_location: location.origin + pages[page][0],
    page_referrer: location.origin + pages[lastPage ?? 'home'][0],
    page_title: pages[page][1],
  });
  send('page_view', page, undefined, lastPage);
  lastPage = page;
  if (page === 'kai') send('kai_schedule_opened', page);
}

export function recordSchedulePin(type: ScheduleType) {
  send('kai_schedule_pinned', 'kai', type);
}

export function recordCalendarSync(type?: ScheduleType) {
  send('google_calendar_sync_succeeded', 'settings', type);
}
