import {GoogleGenAI, Type} from '@google/genai';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express, {NextFunction, Request, Response} from 'express';
import fs from 'fs';
import {Db, MongoClient, ObjectId} from 'mongodb';
import path from 'path';
import {createServer as createViteServer} from 'vite';

dotenv.config();

const PORT = 3000;
const MONGODB_URI = (process.env.MONGODB_URI || '').trim();
const MONGODB_DB_NAME = (process.env.MONGODB_DB_NAME || 'servora').trim() || 'servora';
const ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const RAZORPAY_KEY_ID = (process.env.RAZORPAY_KEY_ID || '').trim();
const RAZORPAY_KEY_SECRET = (process.env.RAZORPAY_KEY_SECRET || '').trim();
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const SIGNING_SECRET = (process.env.JWT_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const LOCAL_DB_PATH = path.resolve(process.cwd(), '.servora_dev_db.json');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_DAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
const WEEKDAY_FROM_GETDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LOCATION_ASSISTANCE_STATUSES = new Set([
  'Not Requested',
  'Call Requested',
  'Contacted',
  'Location Confirmed',
]);
const VALID_BOOKING_TRANSITIONS: Record<string, Set<string>> = {
  pending: new Set(['confirmed', 'rejected']),
  confirmed: new Set(['in_progress', 'completed', 'rejected']),
  in_progress: new Set(['completed']),
  completed: new Set(),
  rejected: new Set(),
  cancelled: new Set(),
};

type UserRole = 'customer' | 'merchant' | 'admin';

interface UserRecord {
  _id: string;
  full_name: string;
  email: string;
  phone: string;
  city: string;
  role: UserRole;
  password_hash: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface MerchantRecord {
  _id: string;
  user_id: string | null;
  business_name: string;
  primary_category: string;
  service_area: string;
  bio: string;
  profile_image?: string;
  is_verified: boolean;
  healthcare_credentials_verified?: boolean;
  professional_credentials?: Array<{name: string; issuing_body: string}>;
  catalog_category_slug?: string;
  created_at: string;
  updated_at: string;
}

interface CategoryRecord {
  _id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface ServiceRecord {
  _id: string;
  merchant_id: string;
  title: string;
  category_slug: string;
  category_name: string;
  short_description: string;
  description: string;
  price: number;
  currency?: 'INR';
  pricing_type?: 'fixed' | 'quote';
  price_review_required?: boolean;
  duration_minutes: number;
  service_area: string;
  availability_days: string[];
  time_slots: string[];
  images: string[];
  image_url?: string;
  animation_url?: string;
  image_alt?: string;
  rating_avg: number;
  review_count: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface BookingLocation {
  address: string;
  landmark: string;
  directions: string;
  coordinates: {latitude: number; longitude: number} | null;
}

interface BookingRecord {
  _id: string;
  booking_reference: string;
  order_id: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  merchant_id: string;
  merchant_name: string;
  service_id: string;
  service_title: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  currency?: 'INR';
  currency_review_required?: boolean;
  appointment_date: string;
  appointment_time: string;
  instructions: string;
  location: BookingLocation;
  location_assistance_status: string;
  clarified_location: string;
  payment_status: string;
  payment_mode: string;
  booking_status: string;
  created_at: string;
  updated_at: string;
}

interface AppointmentRecord {
  _id: string;
  booking_id: string;
  merchant_id: string;
  service_id: string;
  customer_id: string;
  appointment_date: string;
  appointment_time: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface PaymentRecord {
  _id: string;
  order_id: string;
  customer_id: string;
  amount: number;
  amount_cents: number;
  currency?: 'INR';
  currency_review_required?: boolean;
  mode: string;
  status: string;
  created_at: string;
  verified_at?: string;
}

interface FavouriteRecord {
  _id: string;
  customer_id: string;
  service_id: string;
  created_at: string;
}

interface ReviewRecord {
  _id: string;
  booking_id: string;
  service_id: string;
  service_title: string;
  merchant_id: string;
  customer_id: string;
  customer_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface NotificationRecord {
  _id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  related_booking_id: string;
  is_read: boolean;
  created_at: string;
}

interface ReportRecord {
  _id: string;
  service_id: string;
  service_title: string;
  reporter_id: string;
  reporter_name: string;
  reason: string;
  status: string;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

interface EventEnquiryRecord {
  _id: string;
  customer_id: string;
  customer_name: string;
  merchant_id: string;
  service_id: string;
  service_title: string;
  event_date: string;
  event_location: string;
  guest_count: number;
  requirements: string;
  starting_price: number;
  currency: 'INR';
  status: 'pending';
  created_at: string;
  updated_at: string;
}

interface LocalDbStore {
  users: UserRecord[];
  merchants: MerchantRecord[];
  categories: CategoryRecord[];
  services: ServiceRecord[];
  bookings: BookingRecord[];
  appointments: AppointmentRecord[];
  payments: PaymentRecord[];
  favourites: FavouriteRecord[];
  reviews: ReviewRecord[];
  notifications: NotificationRecord[];
  reports: ReportRecord[];
  event_enquiries: EventEnquiryRecord[];
}

interface AuthPayload {
  sub: string;
  role: UserRole;
  email: string;
  exp: number;
}

interface AuthedRequest extends Request {
  auth?: AuthPayload;
  token?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+\-\s()]{7,20}$/;
const REVOKED_TOKENS = new Set<string>();

interface CatalogCategory {
  slug: string;
  name: string;
  description: string;
  icon: string;
  image: string;
  services: CatalogService[];
}

interface CatalogService {
  name: string;
  price_inr: number;
  duration_minutes: number;
  image_url: string;
  animation_url: string;
  image_alt: string;
}

const SERVICE_CATALOG = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'shared/catalog.json'), 'utf8'),
) as {currency: 'INR'; service_area: string; categories: CatalogCategory[]};
const DEFAULT_CATEGORIES = SERVICE_CATALOG.categories.map((category) => ({
  slug: category.slug,
  name: category.name,
  description: category.description,
  icon: category.icon,
  is_active: true,
}));

let mongoClient: MongoClient | null = null;
let mongoDb: Db | null = null;
let mongoError: string | null = null;

function catalogDescription(category: CatalogCategory, title: string): string {
  if (category.slug === 'healthcare-services') {
    return `${title} is a non-emergency, at-home healthcare service. Provider qualifications must be verified by SERVORA before appointment requests are accepted. This listing is not for emergency care.`;
  }
  if (category.slug === 'events-and-celebrations') {
    return `${title} package in ${SERVICE_CATALOG.service_area}. The displayed amount is an indicative starting price; request a quote with your event date, location, guest count, and requirements for final pricing.`;
  }
  return `${category.description} This ${title.toLowerCase()} package is offered in ${SERVICE_CATALOG.service_area}. Confirm the service scope and any material costs with the provider before work begins.`;
}

function catalogServiceFields(category: CatalogCategory, service: CatalogService) {
  const {name: title, price_inr: price, duration_minutes: duration} = service;
  return {
    title,
    category_slug: category.slug,
    category_name: category.name,
    short_description: `${title} from local professionals in ${SERVICE_CATALOG.service_area}.`,
    description: catalogDescription(category, title),
    price,
    currency: 'INR' as const,
    pricing_type: category.slug === 'events-and-celebrations' ? ('quote' as const) : ('fixed' as const),
    price_review_required: false,
    duration_minutes: duration,
    service_area: SERVICE_CATALOG.service_area,
    availability_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    time_slots: ['09:00', '11:00', '14:00', '16:00'],
    image_url: service.image_url,
    animation_url: service.animation_url,
    image_alt: service.image_alt,
    images: [service.image_url],
    rating_avg: 0,
    review_count: 0,
    is_active: true,
  };
}

const LEGACY_DEMO_SERVICE_TARGETS: Record<string, {category_slug: string; title: string}> = {
  'Deep Kitchen & Living Space Clean': {category_slug: 'home-cleaning', title: 'Deep Cleaning'},
  'Home Circuit & Panel Safety Inspection': {category_slug: 'electrical-services', title: 'Wiring and Electrical Repair'},
  'Restorative At-Home Facial & Scalp Care': {category_slug: 'beauty-wellness', title: 'Facial and Skincare'},
};

async function seedMongoMarketplace(db: Db): Promise<void> {
  const now = new Date().toISOString();
  for (const category of DEFAULT_CATEGORIES) {
    await db.collection('categories').updateOne(
      {slug: category.slug},
      {
        $set: {name: category.name, description: category.description, icon: category.icon, updated_at: now},
        $setOnInsert: {is_active: true, created_at: now},
      },
      {upsert: true},
    );
  }

  const oldMerchants = await db.collection('merchants').find({user_id: null}).toArray();
  const merchantById = new Map(oldMerchants.map((merchant) => [String(merchant._id), merchant]));
  const oldServices = await db.collection('services').find().toArray();
  for (const service of oldServices) {
    const target = LEGACY_DEMO_SERVICE_TARGETS[String(service.title || '')];
    const merchant = merchantById.get(String(service.merchant_id));
    if (target && merchant && !merchant.user_id) {
      const category = SERVICE_CATALOG.categories.find((item) => item.slug === target.category_slug);
      const catalogueItem = category?.services.find((item) => item.name === target.title);
      if (category && catalogueItem) {
        await db.collection('services').updateOne(
          {_id: service._id},
          {$set: {...catalogServiceFields(category, catalogueItem), title: target.title, updated_at: now}},
        );
        await db.collection('merchants').updateOne(
          {_id: merchant._id},
          {$set: {catalog_category_slug: category.slug, service_area: SERVICE_CATALOG.service_area, updated_at: now}},
        );
        continue;
      }
    }
    if (service.currency !== 'INR' && service.price_review_required !== true) {
      await db.collection('services').updateOne({_id: service._id}, {$set: {price_review_required: true}});
    }
  }
  await db.collection('bookings').updateMany(
    {currency: {$ne: 'INR'}, currency_review_required: {$ne: true}},
    {$set: {currency_review_required: true}},
  );
  await db.collection('payments').updateMany(
    {currency: {$ne: 'INR'}, currency_review_required: {$ne: true}},
    {$set: {currency_review_required: true}},
  );

  const merchantsByCategory = new Map<string, Record<string, unknown>>();
  const merchants = await db.collection('merchants').find({user_id: null}).toArray();
  for (const merchant of merchants) {
    const slug = String(merchant.catalog_category_slug || '');
    if (slug) merchantsByCategory.set(slug, merchant);
  }
  const allServices = await db.collection('services').find({}, {projection: {category_slug: 1, title: 1}}).toArray();
  const serviceKeys = new Set(allServices.map((service) => `${service.category_slug}:${service.title}`));
  for (const category of SERVICE_CATALOG.categories) {
    let merchant = merchantsByCategory.get(category.slug);
    if (!merchant) {
      const merchantResult = await db.collection('merchants').insertOne({
        user_id: null,
        business_name: `Sample ${category.name} Provider`,
        primary_category: category.name,
        service_area: SERVICE_CATALOG.service_area,
        bio: `Sample marketplace listing for ${category.name.toLowerCase()} in ${SERVICE_CATALOG.service_area}.`,
        profile_image: category.image,
        is_verified: false,
        healthcare_credentials_verified: false,
        catalog_category_slug: category.slug,
        created_at: now,
        updated_at: now,
      });
      merchant = {_id: merchantResult.insertedId};
      merchantsByCategory.set(category.slug, merchant);
    }
    for (const item of category.services) {
      const serviceKey = `${category.slug}:${item.name}`;
      const existingDemoService = await db.collection('services').findOne({
        merchant_id: merchant._id,
        category_slug: category.slug,
        title: item.name,
      });
      if (existingDemoService) {
        if (
          existingDemoService.image_url !== item.image_url ||
          existingDemoService.animation_url !== item.animation_url ||
          !Array.isArray(existingDemoService.images) ||
          existingDemoService.images[0] !== item.image_url
        ) {
          await db.collection('services').updateOne(
            {_id: existingDemoService._id},
            {$set: {
              image_url: item.image_url,
              animation_url: item.animation_url,
              image_alt: item.image_alt,
              images: [item.image_url],
              updated_at: now,
            }},
          );
        }
        continue;
      }
      if (serviceKeys.has(serviceKey)) continue;
      await db.collection('services').insertOne({
        ...catalogServiceFields(category, item),
        merchant_id: merchant._id,
        created_at: now,
        updated_at: now,
      });
      serviceKeys.add(serviceKey);
    }
  }
}

async function initMongo(): Promise<void> {
  if (!MONGODB_URI) {
    mongoError = 'MONGODB_URI is not configured in environment secrets.';
    return;
  }
  try {
    mongoClient = new MongoClient(MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    await mongoClient.connect();
    await mongoClient.db('admin').command({ping: 1});
    mongoDb = mongoClient.db(MONGODB_DB_NAME);
    await mongoDb.collection('users').createIndex({email: 1}, {unique: true});
    await mongoDb.collection('users').createIndex({role: 1});
    await mongoDb.collection('merchants').createIndex({user_id: 1});
    await mongoDb.collection('categories').createIndex({slug: 1}, {unique: true});
    await mongoDb.collection('services').createIndex({merchant_id: 1});
    await mongoDb.collection('services').createIndex({category_slug: 1});
    await mongoDb.collection('bookings').createIndex({booking_reference: 1}, {unique: true});
    await mongoDb.collection('bookings').createIndex({customer_id: 1});
    await mongoDb.collection('bookings').createIndex({merchant_id: 1});
    await mongoDb.collection('appointments').createIndex({merchant_id: 1, appointment_date: 1});
    await mongoDb.collection('payments').createIndex({order_id: 1}, {unique: true});
    await mongoDb.collection('favourites').createIndex({customer_id: 1, service_id: 1}, {unique: true});
    await mongoDb.collection('reviews').createIndex({booking_id: 1}, {unique: true});
    await mongoDb.collection('reviews').createIndex({service_id: 1});
    await mongoDb.collection('notifications').createIndex({user_id: 1, created_at: -1});
    await mongoDb.collection('reports').createIndex({status: 1});
    await mongoDb.collection('event_enquiries').createIndex({merchant_id: 1, created_at: -1});
    await mongoDb.collection('event_enquiries').createIndex({customer_id: 1, created_at: -1});
    await seedMongoMarketplace(mongoDb);
    mongoError = null;
  } catch (err) {
    mongoClient = null;
    mongoDb = null;
    mongoError = err instanceof Error ? err.message : 'MongoDB connection error.';
  }
}

function seedLocalStoreDefaults(store: LocalDbStore): LocalDbStore {
  const now = new Date().toISOString();
  let changed = false;
  for (const category of DEFAULT_CATEGORIES) {
    const existing = store.categories.find((item) => item.slug === category.slug);
    if (!existing) {
      store.categories.push({_id: crypto.randomUUID(), ...category, created_at: now, updated_at: now});
      changed = true;
    } else if (
      existing.name !== category.name ||
      existing.description !== category.description ||
      existing.icon !== category.icon
    ) {
      Object.assign(existing, {
        name: category.name,
        description: category.description,
        icon: category.icon,
        updated_at: now,
      });
      changed = true;
    }
  }

  for (const service of store.services) {
    const target = LEGACY_DEMO_SERVICE_TARGETS[service.title];
    const merchant = store.merchants.find((item) => item._id === service.merchant_id);
    if (target && merchant && !merchant.user_id) {
      const category = SERVICE_CATALOG.categories.find((item) => item.slug === target.category_slug);
      const catalogueItem = category?.services.find((item) => item.name === target.title);
      if (category && catalogueItem) {
        Object.assign(service, {
          ...catalogServiceFields(category, catalogueItem),
          title: target.title,
          updated_at: now,
        });
        merchant.catalog_category_slug = category.slug;
        merchant.service_area = SERVICE_CATALOG.service_area;
        merchant.updated_at = now;
        changed = true;
        continue;
      }
    }
    if (service.currency !== 'INR' && !service.price_review_required) {
      service.price_review_required = true;
      changed = true;
    }
  }

  for (const booking of store.bookings) {
    if (booking.currency !== 'INR' && !booking.currency_review_required) {
      booking.currency_review_required = true;
      changed = true;
    }
  }
  for (const payment of store.payments) {
    if (payment.currency !== 'INR' && !payment.currency_review_required) {
      payment.currency_review_required = true;
      changed = true;
    }
  }

  const demoMerchants = new Map(
    store.merchants
      .filter((merchant) => !merchant.user_id && merchant.catalog_category_slug)
      .map((merchant) => [String(merchant.catalog_category_slug), merchant]),
  );
  const catalogServiceKeys = new Set(store.services.map((service) => `${service.category_slug}:${service.title}`));
  for (const category of SERVICE_CATALOG.categories) {
    let merchant = demoMerchants.get(category.slug);
    const missingItems = category.services.filter((item) => !catalogServiceKeys.has(`${category.slug}:${item.name}`));
    if (!merchant && missingItems.length) {
      merchant = {
        _id: crypto.randomUUID(),
        user_id: null,
        business_name: `Sample ${category.name} Provider`,
        primary_category: category.name,
        service_area: SERVICE_CATALOG.service_area,
        bio: `Sample marketplace listing for ${category.name.toLowerCase()} in ${SERVICE_CATALOG.service_area}.`,
        profile_image: category.image,
        is_verified: false,
        healthcare_credentials_verified: false,
        catalog_category_slug: category.slug,
        created_at: now,
        updated_at: now,
      };
      store.merchants.push(merchant);
      demoMerchants.set(category.slug, merchant);
      changed = true;
    }
    if (!merchant) continue;
    for (const item of category.services) {
      const serviceKey = `${category.slug}:${item.name}`;
      const existingDemoService = store.services.find(
        (service) =>
          service.merchant_id === merchant._id &&
          service.category_slug === category.slug &&
          service.title === item.name,
      );
      if (existingDemoService) {
        if (
          existingDemoService.image_url !== item.image_url ||
          existingDemoService.animation_url !== item.animation_url ||
          existingDemoService.images?.[0] !== item.image_url
        ) {
          Object.assign(existingDemoService, {
            image_url: item.image_url,
            animation_url: item.animation_url,
            image_alt: item.image_alt,
            images: [item.image_url],
            updated_at: now,
          });
          changed = true;
        }
        continue;
      }
      if (catalogServiceKeys.has(serviceKey)) continue;
      store.services.push({
        _id: crypto.randomUUID(),
        merchant_id: merchant._id,
        ...catalogServiceFields(category, item),
        created_at: now,
        updated_at: now,
      });
      catalogServiceKeys.add(serviceKey);
      changed = true;
    }
  }
  if (changed) {
    writeLocalDb(store);
  }
  return store;
}

function readLocalDb(): LocalDbStore {
  let store: LocalDbStore = {
    users: [],
    merchants: [],
    categories: [],
    services: [],
    bookings: [],
    appointments: [],
    payments: [],
    favourites: [],
    reviews: [],
    notifications: [],
    reports: [],
    event_enquiries: [],
  };
  if (fs.existsSync(LOCAL_DB_PATH)) {
    try {
      const raw = fs.readFileSync(LOCAL_DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalDbStore>;
      store = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        merchants: Array.isArray(parsed.merchants) ? parsed.merchants : [],
        categories: Array.isArray(parsed.categories) ? parsed.categories : [],
        services: Array.isArray(parsed.services) ? parsed.services : [],
        bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
        appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
        payments: Array.isArray(parsed.payments) ? parsed.payments : [],
        favourites: Array.isArray(parsed.favourites) ? parsed.favourites : [],
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        event_enquiries: Array.isArray(parsed.event_enquiries) ? parsed.event_enquiries : [],
      };
    } catch {
      store = {
        users: [],
        merchants: [],
        categories: [],
        services: [],
        bookings: [],
        appointments: [],
        payments: [],
        favourites: [],
        reviews: [],
        notifications: [],
        reports: [],
        event_enquiries: [],
      };
    }
  }
  return seedLocalStoreDefaults(store);
}

function writeLocalDb(store: LocalDbStore): void {
  const tempPath = `${LOCAL_DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tempPath, LOCAL_DB_PATH);
}

function cleanText(value: unknown, maxLen = 160): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function normalizeEmail(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
}

function weekdayForIsoDate(dateStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const dt = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== dateStr) return null;
  return WEEKDAY_FROM_GETDAY[dt.getUTCDay()] || null;
}

function generateBookingRef(): string {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const hex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SRV-${d}-${hex}`;
}

function signTestOrder(orderId: string, userId: string, amountCents: number): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${orderId}:${userId}:${amountCents}`)
    .digest('hex');
}

function verifyTestOrder(orderId: string, userId: string, amountCents: number, signature: string): boolean {
  const expected = signTestOrder(orderId, userId, amountCents);
  const a = Buffer.from(expected);
  const b = Buffer.from(signature || '');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifyRazorpaySig(orderId: string, paymentId: string, signature: string): boolean {
  if (!RAZORPAY_KEY_SECRET) return false;
  const expected = crypto
    .createHmac('sha256', RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature || '');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function validateLocationInput(raw: unknown): {
  location?: BookingLocation & {assistance_status: string};
  error?: string;
} {
  if (!raw || typeof raw !== 'object') {
    return {error: 'Location details are required.'};
  }
  const data = raw as Record<string, unknown>;
  const address = cleanText(data.address, 240);
  const landmark = cleanText(data.landmark, 140);
  const directions = cleanText(data.directions, 400);
  const requestCall = Boolean(data.request_call);

  let coordinates: {latitude: number; longitude: number} | null = null;
  if (data.latitude !== undefined && data.latitude !== null && data.latitude !== '' &&
      data.longitude !== undefined && data.longitude !== null && data.longitude !== '') {
    const lat = Number(data.latitude);
    const lng = Number(data.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return {error: 'Shared coordinates are invalid.'};
    }
    coordinates = {
      latitude: Math.round(lat * 1e6) / 1e6,
      longitude: Math.round(lng * 1e6) / 1e6,
    };
  }

  if (address.length < 5 && !coordinates && landmark.length < 3) {
    return {error: 'Please enter a street address, nearby landmark, or share your location.'};
  }

  return {
    location: {
      address,
      landmark,
      directions,
      coordinates,
      assistance_status: requestCall ? 'Call Requested' : 'Not Requested',
    },
  };
}

function sanitizeBooking(doc: Record<string, unknown>, includeCustomerPhone: boolean) {
  const customer: Record<string, unknown> = {
    id: String(doc.customer_id || ''),
    full_name: String(doc.customer_name || ''),
  };
  if (includeCustomerPhone) {
    customer.phone = String(doc.customer_phone || '');
  }
  return {
    id: String(doc._id),
    booking_reference: String(doc.booking_reference || ''),
    service_id: String(doc.service_id || ''),
    service_title: String(doc.service_title || ''),
    merchant_id: String(doc.merchant_id || ''),
    merchant_name: String(doc.merchant_name || ''),
    customer,
    quantity: Number(doc.quantity || 1),
    unit_price: Number(doc.unit_price || 0),
    total_amount: Number(doc.total_amount || 0),
    currency: doc.currency === 'INR' ? 'INR' : '',
    currency_review_required: doc.currency_review_required === true,
    appointment_date: String(doc.appointment_date || ''),
    appointment_time: String(doc.appointment_time || ''),
    instructions: String(doc.instructions || ''),
    location: doc.location || {},
    location_assistance_status: String(doc.location_assistance_status || 'Not Requested'),
    clarified_location: String(doc.clarified_location || ''),
    payment_status: String(doc.payment_status || 'pending'),
    payment_mode: String(doc.payment_mode || 'test-checkout'),
    booking_status: String(doc.booking_status || 'pending'),
    created_at: String(doc.created_at || ''),
    updated_at: String(doc.updated_at || ''),
  };
}

function slugifyCategory(name: string): string {
  return cleanText(name, 80)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function sanitizeReview(doc: Record<string, unknown>) {
  return {
    id: String(doc._id),
    booking_id: String(doc.booking_id || ''),
    service_id: String(doc.service_id || ''),
    service_title: String(doc.service_title || ''),
    merchant_id: String(doc.merchant_id || ''),
    customer_id: String(doc.customer_id || ''),
    customer_name: String(doc.customer_name || 'Customer'),
    rating: Number(doc.rating || 5),
    comment: String(doc.comment || ''),
    created_at: String(doc.created_at || ''),
  };
}

function sanitizeNotification(doc: Record<string, unknown>) {
  return {
    id: String(doc._id),
    user_id: String(doc.user_id || ''),
    title: String(doc.title || ''),
    message: String(doc.message || ''),
    type: String(doc.type || 'info'),
    related_booking_id: String(doc.related_booking_id || ''),
    is_read: Boolean(doc.is_read),
    created_at: String(doc.created_at || ''),
  };
}

function sanitizeReport(doc: Record<string, unknown>, svc?: Record<string, unknown> | null) {
  return {
    id: String(doc._id),
    service_id: String(doc.service_id || ''),
    service_title: svc ? String(svc.title || doc.service_title || '') : String(doc.service_title || ''),
    service_is_active: svc ? svc.is_active !== false : true,
    reporter_id: String(doc.reporter_id || ''),
    reporter_name: String(doc.reporter_name || ''),
    reason: String(doc.reason || ''),
    status: String(doc.status || 'open'),
    admin_note: String(doc.admin_note || ''),
    created_at: String(doc.created_at || ''),
    updated_at: String(doc.updated_at || ''),
  };
}

async function createMongoNotification(
  db: Db,
  userId: unknown,
  title: string,
  message: string,
  type: string,
  relatedBookingId: unknown = '',
) {
  if (!userId) return;
  await db.collection('notifications').insertOne({
    user_id: userId,
    title: cleanText(title, 120),
    message: cleanText(message, 400),
    type: cleanText(type, 40),
    related_booking_id: String(relatedBookingId || ''),
    is_read: false,
    created_at: new Date().toISOString(),
  });
}

function pushLocalNotification(
  store: LocalDbStore,
  userId: string | null | undefined,
  title: string,
  message: string,
  type: string,
  relatedBookingId = '',
) {
  if (!userId) return;
  store.notifications.push({
    _id: crypto.randomUUID(),
    user_id: userId,
    title: cleanText(title, 120),
    message: cleanText(message, 400),
    type: cleanText(type, 40),
    related_booking_id: String(relatedBookingId || ''),
    is_read: false,
    created_at: new Date().toISOString(),
  });
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signToken(payload: Omit<AuthPayload, 'exp'>): string {
  const fullPayload: AuthPayload = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): AuthPayload | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthPayload;
    if (!parsed.sub || !parsed.role || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeUser(
  user: {
    _id: unknown;
    full_name?: string;
    email?: string;
    phone?: string;
    city?: string;
    role?: UserRole;
    is_active?: boolean;
    created_at?: string;
  },
  merchant?: {
    _id: unknown;
    business_name?: string;
    primary_category?: string;
    service_area?: string;
    bio?: string;
    profile_image?: string;
    is_verified?: boolean;
  } | null,
) {
  const out: Record<string, unknown> = {
    id: String(user._id),
    full_name: user.full_name || '',
    email: user.email || '',
    phone: user.phone || '',
    city: user.city || '',
    role: user.role || 'customer',
    is_active: user.is_active !== false,
    created_at: user.created_at || '',
  };
  if (merchant) {
    out.merchant_profile = {
      id: String(merchant._id),
      business_name: merchant.business_name || '',
      primary_category: merchant.primary_category || '',
      service_area: merchant.service_area || '',
      bio: merchant.bio || '',
      profile_image: merchant.profile_image || '',
      is_verified: Boolean(merchant.is_verified),
    };
  }
  return out;
}

function getServiceEligibilityError(
  service: Record<string, unknown>,
  merchant: Record<string, unknown> | null,
): string | null {
  if (service.price_review_required === true || service.currency !== 'INR') {
    return 'This legacy service price must be confirmed in INR by its merchant before booking.';
  }
  if (service.pricing_type === 'quote' || service.category_slug === 'events-and-celebrations') {
    return 'This event listing requires a quote enquiry and cannot be paid for through standard checkout.';
  }
  if (service.category_slug === 'healthcare-services' && merchant?.healthcare_credentials_verified !== true) {
    return 'Healthcare appointment requests are unavailable until provider qualifications are verified by SERVORA.';
  }
  return null;
}

function sanitizeService(
  svc: Record<string, unknown>,
  merchant: Record<string, unknown> | null,
  category: Record<string, unknown> | null,
) {
  const images = Array.isArray(svc.images) ? svc.images : [];
  return {
    id: String(svc._id),
    merchant_id: String(svc.merchant_id || ''),
    title: String(svc.title || ''),
    category_slug: String(svc.category_slug || ''),
    category_name: String(category?.name || svc.category_name || ''),
    short_description: String(svc.short_description || ''),
    description: String(svc.description || ''),
    price: Number(svc.price || 0),
    currency: svc.currency === 'INR' ? 'INR' : '',
    pricing_type: svc.pricing_type === 'quote' ? 'quote' : 'fixed',
    price_review_required: svc.price_review_required === true,
    duration_minutes: Number(svc.duration_minutes || 60),
    service_area: String(svc.service_area || ''),
    availability_days: Array.isArray(svc.availability_days) ? svc.availability_days : [],
    time_slots: Array.isArray(svc.time_slots) ? svc.time_slots : [],
    images,
    image_url: String(svc.image_url || images[0] || ''),
    animation_url: String(svc.animation_url || ''),
    image_alt: String(svc.image_alt || svc.title || 'Service'),
    rating_avg: Number(svc.rating_avg || 0),
    review_count: Number(svc.review_count || 0),
    is_active: svc.is_active !== false,
    created_at: String(svc.created_at || ''),
    updated_at: String(svc.updated_at || ''),
    merchant: merchant
      ? {
          id: String(merchant._id),
          business_name: String(merchant.business_name || ''),
          primary_category: String(merchant.primary_category || ''),
          service_area: String(merchant.service_area || ''),
          bio: String(merchant.bio || ''),
          profile_image: String(merchant.profile_image || ''),
          is_verified: Boolean(merchant.is_verified),
          healthcare_credentials_verified: Boolean(merchant.healthcare_credentials_verified),
          professional_credentials:
            merchant.healthcare_credentials_verified === true &&
            Array.isArray(merchant.professional_credentials)
              ? merchant.professional_credentials
              : [],
        }
      : null,
  };
}

function validateServiceInput(
  data: Record<string, unknown> | undefined,
  partial: boolean,
): {cleaned?: Record<string, unknown>; error?: string} {
  if (!data || typeof data !== 'object') {
    return {error: 'Invalid service payload.'};
  }
  const cleaned: Record<string, unknown> = {};

  if (!partial || 'title' in data) {
    const title = cleanText(data.title, 120);
    if (title.length < 3) return {error: 'Service title must be at least 3 characters.'};
    cleaned.title = title;
  }

  if (!partial || 'category_slug' in data) {
    const slug = cleanText(data.category_slug, 80).toLowerCase();
    if (!slug) return {error: 'Please select a service category.'};
    cleaned.category_slug = slug;
  }

  if (!partial || 'description' in data) {
    const desc = cleanText(data.description, 1200);
    if (desc.length < 15) return {error: 'Service description must be at least 15 characters.'};
    cleaned.description = desc;
  }

  if (!partial || 'short_description' in data) {
    const shortDesc = cleanText(data.short_description, 200);
    cleaned.short_description =
      shortDesc || (typeof cleaned.description === 'string' ? cleaned.description.slice(0, 140) : '');
  }

  if (!partial || 'price' in data) {
    if (
      typeof data.price === 'boolean' ||
      data.price === null ||
      data.price === undefined ||
      (typeof data.price === 'string' && data.price.trim() === '')
    ) {
      return {error: 'Price must be a valid positive INR amount.'};
    }
    const price = Number(data.price);
    if (!Number.isFinite(price) || price <= 0 || price > 1000000) {
      return {error: 'Price must be between 1 and 1,000,000 INR.'};
    }
    cleaned.price = Math.round(price * 100) / 100;
    cleaned.currency = 'INR';
    cleaned.price_review_required = false;
  }

  if (!partial || 'pricing_type' in data) {
    const pricingType = data.pricing_type === undefined ? 'fixed' : cleanText(data.pricing_type, 20);
    if (pricingType !== 'fixed' && pricingType !== 'quote') {
      return {error: 'Pricing type must be fixed or quote.'};
    }
    cleaned.pricing_type = pricingType;
  }

  if (!partial || 'duration_minutes' in data) {
    const duration = Number(data.duration_minutes ?? 60);
    if (!Number.isInteger(duration) || duration < 15 || duration > 720) {
      return {error: 'Duration must be between 15 and 720 minutes.'};
    }
    cleaned.duration_minutes = duration;
  }

  if (!partial || 'service_area' in data) {
    const area = cleanText(data.service_area, 100);
    if (!partial && area.length < 2) return {error: 'Service area or city is required.'};
    if (area) cleaned.service_area = area;
  }

  if ('availability_days' in data || !partial) {
    const rawDays = Array.isArray(data.availability_days)
      ? data.availability_days
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const days = rawDays.filter((d): d is string => typeof d === 'string' && ALLOWED_DAYS.has(d));
    if (days.length === 0) return {error: 'Select at least one available day.'};
    cleaned.availability_days = days;
  }

  if ('time_slots' in data || !partial) {
    const rawSlots = Array.isArray(data.time_slots)
      ? data.time_slots
      : ['09:00', '11:00', '14:00', '16:00'];
    const slots = rawSlots
      .filter((s): s is string => typeof s === 'string')
      .map((s) => cleanText(s, 20))
      .filter(Boolean)
      .slice(0, 12);
    if (slots.length === 0) return {error: 'Provide at least one appointment slot.'};
    cleaned.time_slots = slots;
  }

  if ('images' in data || !partial) {
    const rawImages = Array.isArray(data.images) ? data.images : [];
    const isLocalIllustration = (url: string) =>
      /^\/src\/assets\/illustrations\/services\/[a-z0-9-]+-(?:animated|static)\.svg$/i.test(url);
    const safeImages = rawImages
      .filter((u): u is string => typeof u === 'string')
      .map((u) => u.trim())
      .filter((u) => u.startsWith('/uploads/') || u.startsWith('/src/assets/images/') || isLocalIllustration(u))
      .slice(0, 5);
    if (safeImages.length === 0) return {error: 'Upload at least one photo for this service.'};
    cleaned.images = safeImages;
    cleaned.image_url = safeImages[0] || '';
    cleaned.image_alt = cleanText(cleaned.title || data.title, 180) || 'Service';
  }

  if ('animation_url' in data || !partial) {
    const animationUrl = typeof data.animation_url === 'string' ? data.animation_url.trim() : '';
    const approvedAnimation =
      !animationUrl ||
      /^\/src\/assets\/illustrations\/services\/[a-z0-9-]+-(?:animated|static)\.svg$/i.test(animationUrl) ||
      /^\/uploads\/[a-z0-9_-]+\.webp$/i.test(animationUrl);
    if (!approvedAnimation) {
      return {error: 'Animation must be an approved local SVG illustration or uploaded WebP.'};
    }
    cleaned.animation_url = animationUrl;
  }

  if ('is_active' in data) {
    cleaned.is_active = Boolean(data.is_active);
  } else if (!partial) {
    cleaned.is_active = true;
  }

  cleaned.updated_at = new Date().toISOString();
  return {cleaned};
}

function detectImageExt(buf: Buffer): string {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return '';
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || REVOKED_TOKENS.has(token)) {
    res.status(401).json({error: 'Session expired or invalid.'});
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({error: 'Invalid or expired access token.'});
    return;
  }
  if (payload.sub !== 'env-admin') {
    if (mongoDb) {
      try {
        const userDoc = await mongoDb.collection('users').findOne({_id: new ObjectId(payload.sub)});
        if (userDoc && userDoc.is_active === false) {
          res.status(403).json({error: 'This account has been deactivated.'});
          return;
        }
      } catch {
        res.status(401).json({error: 'Invalid user session.'});
        return;
      }
    } else {
      const store = readLocalDb();
      const user = store.users.find((u) => u._id === payload.sub);
      if (user && !user.is_active) {
        res.status(403).json({error: 'This account has been deactivated.'});
        return;
      }
    }
  }
  req.auth = payload;
  req.token = token;
  next();
}

function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    requireAuth(req, res, () => {
      if (!req.auth || !allowedRoles.includes(req.auth.role)) {
        res.status(403).json({error: 'Insufficient permissions for this resource.'});
        return;
      }
      next();
    });
  };
}

async function startServer() {
  await initMongo();

  const app = express();
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
    next();
  });
  app.use(express.json({limit: '1mb'}));

  app.get('/api/health', async (_req: Request, res: Response) => {
    if (mongoDb && mongoClient) {
      try {
        await mongoClient.db('admin').command({ping: 1});
        res.json({
          service: 'SERVORA API',
          phase: 5,
          database: {
            connected: true,
            mode: 'mongodb-atlas',
            database: MONGODB_DB_NAME,
            detail: 'Connected to MongoDB Atlas.',
          },
        });
        return;
      } catch (err) {
        mongoError = err instanceof Error ? err.message : 'MongoDB ping failed.';
      }
    }

    res.json({
      service: 'SERVORA API',
      phase: 5,
      database: {
        connected: true,
        mode: 'local-preview',
        database: 'servora-local-preview',
        detail: 'Running with local preview persistence. Set MONGODB_URI to connect MongoDB Atlas.',
      },
    });
  });

  app.get('/api/auth/status', async (_req: Request, res: Response) => {
    let adminClaimed = false;
    if (mongoDb) {
      adminClaimed = (await mongoDb.collection('users').countDocuments({role: 'admin'}, {limit: 1})) > 0;
    } else {
      const store = readLocalDb();
      adminClaimed = store.users.some((u) => u.role === 'admin');
    }
    res.json({
      admin_env_configured: Boolean(ADMIN_PASSCODE),
      admin_claimed: adminClaimed,
    });
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({error: 'Invalid request payload.'});
      return;
    }

    const roleInput = cleanText(body.role || 'customer', 20).toLowerCase();
    if (roleInput !== 'customer' && roleInput !== 'merchant') {
      res.status(400).json({error: "Role must be either 'customer' or 'merchant'."});
      return;
    }
    const role: UserRole = roleInput;

    const full_name = cleanText(body.full_name, 100);
    const email = normalizeEmail(body.email);
    const phone = cleanText(body.phone, 25);
    const city = cleanText(body.city, 80);
    const password = body.password;

    if (full_name.length < 2) {
      res.status(400).json({error: 'Full name must be at least 2 characters.'});
      return;
    }
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({error: 'Please enter a valid email address.'});
      return;
    }
    if (!PHONE_RE.test(phone)) {
      res.status(400).json({error: 'Please enter a valid phone number.'});
      return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({error: 'Password must be at least 8 characters long.'});
      return;
    }

    let business_name = '';
    let primary_category = '';
    let service_area = '';
    if (role === 'merchant') {
      business_name = cleanText(body.business_name, 120);
      primary_category = cleanText(body.primary_category, 80);
      service_area = cleanText(body.service_area || city, 100);
      if (business_name.length < 2) {
        res.status(400).json({error: 'Business name is required for merchant registration.'});
        return;
      }
      if (primary_category.length < 2) {
        res.status(400).json({error: 'Primary service category is required for merchants.'});
        return;
      }
    }

    const now = new Date().toISOString();
    const password_hash = hashPassword(password);

    if (mongoDb) {
      const existing = await mongoDb.collection('users').findOne({email});
      if (existing) {
        res.status(409).json({error: 'An account with this email already exists.'});
        return;
      }
      const userDoc = {
        full_name,
        email,
        phone,
        city,
        role,
        password_hash,
        is_active: true,
        created_at: now,
        updated_at: now,
      };
      const userInsert = await mongoDb.collection('users').insertOne(userDoc);
      let merchantDoc: Record<string, unknown> | null = null;
      if (role === 'merchant') {
        const mDoc = {
          user_id: userInsert.insertedId,
          business_name,
          primary_category,
          service_area,
          bio: '',
          is_verified: false,
          created_at: now,
          updated_at: now,
        };
        const mInsert = await mongoDb.collection('merchants').insertOne(mDoc);
        merchantDoc = {_id: mInsert.insertedId, ...mDoc};
      }
      const token = signToken({sub: String(userInsert.insertedId), role, email});
      res.status(201).json({
        message: 'Account registered successfully.',
        token,
        user: sanitizeUser({_id: userInsert.insertedId, ...userDoc}, merchantDoc as never),
      });
      return;
    }

    const store = readLocalDb();
    if (store.users.some((u) => u.email === email)) {
      res.status(409).json({error: 'An account with this email already exists.'});
      return;
    }

    const userId = crypto.randomUUID();
    const newUser: UserRecord = {
      _id: userId,
      full_name,
      email,
      phone,
      city,
      role,
      password_hash,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    store.users.push(newUser);

    let newMerchant: MerchantRecord | null = null;
    if (role === 'merchant') {
      newMerchant = {
        _id: crypto.randomUUID(),
        user_id: userId,
        business_name,
        primary_category,
        service_area,
        bio: '',
        is_verified: false,
        created_at: now,
        updated_at: now,
      };
      store.merchants.push(newMerchant);
    }

    writeLocalDb(store);
    const token = signToken({sub: userId, role, email});
    res.status(201).json({
      message: 'Account registered successfully.',
      token,
      user: sanitizeUser(newUser, newMerchant),
    });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const email = normalizeEmail(body.email);
    const password = body.password;

    if (!email || typeof password !== 'string' || !password) {
      res.status(400).json({error: 'Email and password are required.'});
      return;
    }

    if (mongoDb) {
      const userDoc = await mongoDb.collection('users').findOne({email});
      if (!userDoc || typeof userDoc.password_hash !== 'string' || !verifyPassword(password, userDoc.password_hash)) {
        res.status(401).json({error: 'Invalid email or password.'});
        return;
      }
      if (userDoc.is_active === false) {
        res.status(403).json({error: 'This account has been deactivated.'});
        return;
      }
      const merchantDoc =
        userDoc.role === 'merchant' ? await mongoDb.collection('merchants').findOne({user_id: userDoc._id}) : null;
      const token = signToken({
        sub: String(userDoc._id),
        role: userDoc.role as UserRole,
        email: String(userDoc.email),
      });
      res.json({
        message: 'Signed in successfully.',
        token,
        user: sanitizeUser(userDoc as never, merchantDoc as never),
      });
      return;
    }

    const store = readLocalDb();
    const user = store.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({error: 'Invalid email or password.'});
      return;
    }
    if (!user.is_active) {
      res.status(403).json({error: 'This account has been deactivated.'});
      return;
    }
    const merchant = user.role === 'merchant' ? store.merchants.find((m) => m.user_id === user._id) || null : null;
    const token = signToken({sub: user._id, role: user.role, email: user.email});
    res.json({
      message: 'Signed in successfully.',
      token,
      user: sanitizeUser(user, merchant),
    });
  });

  app.post('/api/auth/admin-claim', async (req: Request, res: Response) => {
    if (ADMIN_PASSCODE) {
      res.status(403).json({error: 'Admin passcode is managed via environment configuration.'});
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const full_name = cleanText(body.full_name || 'Platform Administrator', 100);
    const email = normalizeEmail(body.email);
    const password = body.password;

    if (!EMAIL_RE.test(email)) {
      res.status(400).json({error: 'A valid administrator email is required.'});
      return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({error: 'Administrator password must be at least 8 characters.'});
      return;
    }

    const now = new Date().toISOString();
    const password_hash = hashPassword(password);

    if (mongoDb) {
      const existingAdmin = await mongoDb.collection('users').countDocuments({role: 'admin'}, {limit: 1});
      if (existingAdmin > 0) {
        res.status(409).json({error: 'Admin account has already been claimed.'});
        return;
      }
      const existingEmail = await mongoDb.collection('users').findOne({email});
      if (existingEmail) {
        res.status(409).json({error: 'Email is already registered.'});
        return;
      }
      const adminDoc = {
        full_name,
        email,
        phone: '',
        city: '',
        role: 'admin' as const,
        password_hash,
        is_active: true,
        created_at: now,
        updated_at: now,
      };
      const inserted = await mongoDb.collection('users').insertOne(adminDoc);
      const token = signToken({sub: String(inserted.insertedId), role: 'admin', email});
      res.status(201).json({
        message: 'Administrator account claimed and initialized.',
        token,
        user: sanitizeUser({_id: inserted.insertedId, ...adminDoc}),
      });
      return;
    }

    const store = readLocalDb();
    if (store.users.some((u) => u.role === 'admin')) {
      res.status(409).json({error: 'Admin account has already been claimed.'});
      return;
    }
    if (store.users.some((u) => u.email === email)) {
      res.status(409).json({error: 'Email is already registered.'});
      return;
    }
    const adminUser: UserRecord = {
      _id: crypto.randomUUID(),
      full_name,
      email,
      phone: '',
      city: '',
      role: 'admin',
      password_hash,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    store.users.push(adminUser);
    writeLocalDb(store);
    const token = signToken({sub: adminUser._id, role: 'admin', email});
    res.status(201).json({
      message: 'Administrator account claimed and initialized.',
      token,
      user: sanitizeUser(adminUser),
    });
  });

  app.post('/api/auth/admin-login', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const passcode = body.passcode;
    const email = normalizeEmail(body.email);
    const password = body.password;

    if (ADMIN_PASSCODE) {
      if (typeof passcode !== 'string') {
        res.status(401).json({error: 'Invalid administrator passcode.'});
        return;
      }
      const providedBuf = Buffer.from(passcode);
      const expectedBuf = Buffer.from(ADMIN_PASSCODE);
      if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
        res.status(401).json({error: 'Invalid administrator passcode.'});
        return;
      }
      const adminEmail = email || 'admin@servora.local';
      const token = signToken({sub: 'env-admin', role: 'admin', email: adminEmail});
      res.json({
        message: 'Administrator signed in.',
        token,
        user: {
          id: 'env-admin',
          full_name: 'Platform Administrator',
          email: adminEmail,
          role: 'admin',
          is_active: true,
        },
      });
      return;
    }

    if (mongoDb) {
      const query = email ? {role: 'admin', email} : {role: 'admin'};
      const adminDoc = await mongoDb.collection('users').findOne(query);
      if (!adminDoc || typeof password !== 'string' || !verifyPassword(password, String(adminDoc.password_hash || ''))) {
        res.status(401).json({error: 'Invalid administrator credentials.'});
        return;
      }
      const token = signToken({
        sub: String(adminDoc._id),
        role: 'admin',
        email: String(adminDoc.email),
      });
      res.json({
        message: 'Administrator signed in.',
        token,
        user: sanitizeUser(adminDoc as never),
      });
      return;
    }

    const store = readLocalDb();
    const adminUser = store.users.find((u) => u.role === 'admin' && (!email || u.email === email));
    if (!adminUser || typeof password !== 'string' || !verifyPassword(password, adminUser.password_hash)) {
      res.status(401).json({error: 'Invalid administrator credentials.'});
      return;
    }
    const token = signToken({sub: adminUser._id, role: 'admin', email: adminUser.email});
    res.json({
      message: 'Administrator signed in.',
      token,
      user: sanitizeUser(adminUser),
    });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    if (auth.sub === 'env-admin' && auth.role === 'admin') {
      res.json({
        user: {
          id: 'env-admin',
          full_name: 'Platform Administrator',
          email: auth.email,
          role: 'admin',
          is_active: true,
        },
      });
      return;
    }

    if (mongoDb) {
      let oid: ObjectId;
      try {
        oid = new ObjectId(auth.sub);
      } catch {
        res.status(401).json({error: 'Invalid user session.'});
        return;
      }
      const userDoc = await mongoDb.collection('users').findOne({_id: oid});
      if (!userDoc) {
        res.status(404).json({error: 'User account not found.'});
        return;
      }
      const merchantDoc =
        userDoc.role === 'merchant' ? await mongoDb.collection('merchants').findOne({user_id: userDoc._id}) : null;
      res.json({user: sanitizeUser(userDoc as never, merchantDoc as never)});
      return;
    }

    const store = readLocalDb();
    const user = store.users.find((u) => u._id === auth.sub);
    if (!user) {
      res.status(404).json({error: 'User account not found.'});
      return;
    }
    const merchant = user.role === 'merchant' ? store.merchants.find((m) => m.user_id === user._id) || null : null;
    res.json({user: sanitizeUser(user, merchant)});
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.token) {
      REVOKED_TOKENS.add(req.token);
    }
    res.json({message: 'Signed out successfully.'});
  });

  app.put('/api/users/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    if (auth.sub === 'env-admin') {
      res.status(400).json({error: 'Environment-managed admin profile cannot be modified here.'});
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const full_name = cleanText(body.full_name, 100);
    const phone = cleanText(body.phone, 25);
    const city = cleanText(body.city, 80);

    if (full_name.length < 2) {
      res.status(400).json({error: 'Full name must be at least 2 characters.'});
      return;
    }
    if (phone && !PHONE_RE.test(phone)) {
      res.status(400).json({error: 'Please provide a valid phone number.'});
      return;
    }

    const now = new Date().toISOString();

    if (mongoDb) {
      let oid: ObjectId;
      try {
        oid = new ObjectId(auth.sub);
      } catch {
        res.status(401).json({error: 'Invalid user identifier.'});
        return;
      }
      await mongoDb
        .collection('users')
        .updateOne({_id: oid}, {$set: {full_name, phone, city, updated_at: now}});
      const userDoc = await mongoDb.collection('users').findOne({_id: oid});
      if (!userDoc) {
        res.status(404).json({error: 'User not found.'});
        return;
      }
      let merchantDoc = null;
      if (userDoc.role === 'merchant') {
        const mUpdate: Record<string, string> = {updated_at: now};
        const business_name = cleanText(body.business_name, 120);
        const primary_category = cleanText(body.primary_category, 80);
        const service_area = cleanText(body.service_area, 100);
        if (business_name) mUpdate.business_name = business_name;
        if (primary_category) mUpdate.primary_category = primary_category;
        if (service_area) mUpdate.service_area = service_area;
        if (typeof body.bio === 'string') mUpdate.bio = cleanText(body.bio, 500);
        await mongoDb.collection('merchants').updateOne({user_id: oid}, {$set: mUpdate});
        merchantDoc = await mongoDb.collection('merchants').findOne({user_id: oid});
      }
      res.json({
        message: 'Profile updated successfully.',
        user: sanitizeUser(userDoc as never, merchantDoc as never),
      });
      return;
    }

    const store = readLocalDb();
    const user = store.users.find((u) => u._id === auth.sub);
    if (!user) {
      res.status(404).json({error: 'User not found.'});
      return;
    }
    user.full_name = full_name;
    user.phone = phone;
    user.city = city;
    user.updated_at = now;

    let merchant: MerchantRecord | null = null;
    if (user.role === 'merchant') {
      merchant = store.merchants.find((m) => m.user_id === user._id) || null;
      if (merchant) {
        const business_name = cleanText(body.business_name, 120);
        const primary_category = cleanText(body.primary_category, 80);
        const service_area = cleanText(body.service_area, 100);
        if (business_name) merchant.business_name = business_name;
        if (primary_category) merchant.primary_category = primary_category;
        if (service_area) merchant.service_area = service_area;
        if (typeof body.bio === 'string') merchant.bio = cleanText(body.bio, 500);
        merchant.updated_at = now;
      }
    }

    writeLocalDb(store);
    res.json({
      message: 'Profile updated successfully.',
      user: sanitizeUser(user, merchant),
    });
  });

  app.get('/api/admin/overview', requireRole('admin'), async (_req: AuthedRequest, res: Response) => {
    if (mongoDb) {
      const [
        customers,
        merchants,
        admins,
        docs,
        catDocs,
        mDocs,
        sDocs,
        bDocs,
        rDocs,
        totalServices,
        activeServices,
        totalBookings,
        openReports,
      ] = await Promise.all([
        mongoDb.collection('users').countDocuments({role: 'customer'}),
        mongoDb.collection('users').countDocuments({role: 'merchant'}),
        mongoDb.collection('users').countDocuments({role: 'admin'}),
        mongoDb.collection('users').find().sort({created_at: -1}).limit(50).toArray(),
        mongoDb.collection('categories').find().sort({name: 1}).toArray(),
        mongoDb.collection('merchants').find().toArray(),
        mongoDb.collection('services').find().sort({created_at: -1}).limit(50).toArray(),
        mongoDb.collection('bookings').find().sort({created_at: -1}).limit(30).toArray(),
        mongoDb.collection('reports').find().sort({created_at: -1}).limit(50).toArray(),
        mongoDb.collection('services').countDocuments({}),
        mongoDb.collection('services').countDocuments({is_active: true}),
        mongoDb.collection('bookings').countDocuments({}),
        mongoDb.collection('reports').countDocuments({status: 'open'}),
      ]);
      const merchantMap = new Map(mDocs.map((m) => [String(m._id), m as never]));
      const catMap = new Map(catDocs.map((c) => [String(c.slug), c as never]));
      const svcMap = new Map(sDocs.map((s) => [String(s._id), s as never]));

      const recentUsers = docs.map((doc) => {
        const mDoc =
          doc.role === 'merchant' ? mDocs.find((m) => String(m.user_id) === String(doc._id)) || null : null;
        return sanitizeUser(doc as never, mDoc as never);
      });
      const categories = await Promise.all(
        catDocs.map(async (cat) => ({
          id: String(cat._id),
          slug: String(cat.slug || ''),
          name: String(cat.name || ''),
          description: String(cat.description || ''),
          icon: String(cat.icon || 'chat'),
          is_active: cat.is_active !== false,
          service_count: await mongoDb!.collection('services').countDocuments({category_slug: cat.slug}),
        })),
      );
      const services = sDocs.map((s) =>
        sanitizeService(
          s as never,
          merchantMap.get(String(s.merchant_id || '')) || null,
          catMap.get(String(s.category_slug || '')) || null,
        ),
      );
      const bookings = bDocs.map((b) => sanitizeBooking(b as never, false));
      const reports = rDocs.map((r) => sanitizeReport(r as never, svcMap.get(String(r.service_id || '')) || null));

      res.json({
        stats: {
          customers,
          merchants,
          admins,
          total_users: customers + merchants + admins,
          total_services: totalServices,
          active_services: activeServices,
          total_bookings: totalBookings,
          total_categories: categories.length,
          open_reports: openReports,
        },
        database: {
          connected: true,
          mode: 'mongodb-atlas',
          database: MONGODB_DB_NAME,
        },
        users: recentUsers,
        categories,
        services,
        bookings,
        reports,
      });
      return;
    }

    const store = readLocalDb();
    const customers = store.users.filter((u) => u.role === 'customer').length;
    const merchants = store.users.filter((u) => u.role === 'merchant').length;
    const admins = store.users.filter((u) => u.role === 'admin').length;
    const recentUsers = [...store.users]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 50)
      .map((u) => {
        const m = u.role === 'merchant' ? store.merchants.find((item) => item.user_id === u._id) || null : null;
        return sanitizeUser(u, m);
      });
    const categories = [...store.categories]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((cat) => ({
        id: cat._id,
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        icon: cat.icon,
        is_active: cat.is_active !== false,
        service_count: store.services.filter((s) => s.category_slug === cat.slug).length,
      }));
    const merchantMap = new Map(store.merchants.map((m) => [m._id, m as never]));
    const catMap = new Map(store.categories.map((c) => [c.slug, c as never]));
    const svcMap = new Map(store.services.map((s) => [s._id, s as never]));
    const services = [...store.services]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 50)
      .map((s) =>
        sanitizeService(
          s as never,
          merchantMap.get(s.merchant_id) || null,
          catMap.get(s.category_slug) || null,
        ),
      );
    const bookings = [...store.bookings]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 30)
      .map((b) => sanitizeBooking(b as never, false));
    const reports = [...store.reports]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 50)
      .map((r) => sanitizeReport(r as never, svcMap.get(r.service_id) || null));

    res.json({
      stats: {
        customers,
        merchants,
        admins,
        total_users: store.users.length,
        total_services: store.services.length,
        active_services: store.services.filter((s) => s.is_active).length,
        total_bookings: store.bookings.length,
        total_categories: categories.length,
        open_reports: store.reports.filter((r) => r.status === 'open').length,
      },
      database: {
        connected: true,
        mode: 'local-preview',
        database: 'servora-local-preview',
      },
      users: recentUsers,
      categories,
      services,
      bookings,
      reports,
    });
  });

  app.patch('/api/admin/users/:id/status', requireRole('admin'), async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (id === req.auth!.sub) {
      res.status(400).json({error: 'You cannot deactivate your own active admin account.'});
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const isActive = Boolean(body.is_active);
    const now = new Date().toISOString();

    if (mongoDb) {
      let uOid: ObjectId;
      try {
        uOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid user identifier.'});
        return;
      }
      const target = await mongoDb.collection('users').findOne({_id: uOid});
      if (!target) {
        res.status(404).json({error: 'User account not found.'});
        return;
      }
      if (target.role === 'admin') {
        res.status(403).json({error: 'Administrator accounts cannot be deactivated here.'});
        return;
      }
      await mongoDb.collection('users').updateOne({_id: uOid}, {$set: {is_active: isActive, updated_at: now}});
      const updated = await mongoDb.collection('users').findOne({_id: uOid});
      const mDoc =
        updated?.role === 'merchant' ? await mongoDb.collection('merchants').findOne({user_id: uOid}) : null;
      res.json({
        message: `Account ${isActive ? 'activated' : 'deactivated'}.`,
        user: sanitizeUser(updated as never, mDoc as never),
      });
      return;
    }

    const store = readLocalDb();
    const user = store.users.find((u) => u._id === id);
    if (!user) {
      res.status(404).json({error: 'User account not found.'});
      return;
    }
    if (user.role === 'admin') {
      res.status(403).json({error: 'Administrator accounts cannot be deactivated here.'});
      return;
    }
    user.is_active = isActive;
    user.updated_at = now;
    writeLocalDb(store);
    const m = user.role === 'merchant' ? store.merchants.find((item) => item.user_id === user._id) || null : null;
    res.json({
      message: `Account ${isActive ? 'activated' : 'deactivated'}.`,
      user: sanitizeUser(user, m),
    });
  });

  app.post('/api/admin/categories', requireRole('admin'), async (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const name = cleanText(body.name, 80);
    const description = cleanText(body.description, 200);
    const icon = cleanText(body.icon || 'sparkles', 30);
    if (name.length < 3) {
      res.status(400).json({error: 'Category name must be at least 3 characters.'});
      return;
    }
    const slug = slugifyCategory(name);
    if (!slug) {
      res.status(400).json({error: 'Invalid category name.'});
      return;
    }
    const now = new Date().toISOString();

    if (mongoDb) {
      const exists = await mongoDb.collection('categories').findOne({slug});
      if (exists) {
        res.status(409).json({error: 'A category with this name already exists.'});
        return;
      }
      const doc = {
        slug,
        name,
        description: description || `${name} specialists and local service listings.`,
        icon,
        is_active: true,
        created_at: now,
        updated_at: now,
      };
      const ins = await mongoDb.collection('categories').insertOne(doc);
      res.status(201).json({
        message: 'Category created.',
        category: {id: String(ins.insertedId), ...doc, service_count: 0},
      });
      return;
    }

    const store = readLocalDb();
    if (store.categories.some((c) => c.slug === slug)) {
      res.status(409).json({error: 'A category with this name already exists.'});
      return;
    }
    const cat: CategoryRecord = {
      _id: crypto.randomUUID(),
      slug,
      name,
      description: description || `${name} specialists and local service listings.`,
      icon,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    store.categories.push(cat);
    writeLocalDb(store);
    res.status(201).json({
      message: 'Category created.',
      category: {
        id: cat._id,
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        icon: cat.icon,
        is_active: cat.is_active,
        service_count: 0,
      },
    });
  });

  app.patch('/api/admin/categories/:id', requireRole('admin'), async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const body = (req.body || {}) as Record<string, unknown>;
    const now = new Date().toISOString();

    if (mongoDb) {
      let cOid: ObjectId;
      try {
        cOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid category identifier.'});
        return;
      }
      const existing = await mongoDb.collection('categories').findOne({_id: cOid});
      if (!existing) {
        res.status(404).json({error: 'Category not found.'});
        return;
      }
      const updates: Record<string, unknown> = {updated_at: now};
      if ('is_active' in body) updates.is_active = Boolean(body.is_active);
      if ('name' in body && cleanText(body.name, 80)) updates.name = cleanText(body.name, 80);
      if ('description' in body) updates.description = cleanText(body.description, 200);
      await mongoDb.collection('categories').updateOne({_id: cOid}, {$set: updates});
      const updated = await mongoDb.collection('categories').findOne({_id: cOid});
      res.json({
        message: 'Category updated.',
        category: {
          id: String(updated!._id),
          slug: String(updated!.slug || ''),
          name: String(updated!.name || ''),
          description: String(updated!.description || ''),
          icon: String(updated!.icon || 'chat'),
          is_active: updated!.is_active !== false,
        },
      });
      return;
    }

    const store = readLocalDb();
    const cat = store.categories.find((c) => c._id === id);
    if (!cat) {
      res.status(404).json({error: 'Category not found.'});
      return;
    }
    if ('is_active' in body) cat.is_active = Boolean(body.is_active);
    if ('name' in body && cleanText(body.name, 80)) cat.name = cleanText(body.name, 80);
    if ('description' in body) cat.description = cleanText(body.description, 200);
    cat.updated_at = now;
    writeLocalDb(store);
    res.json({
      message: 'Category updated.',
      category: {
        id: cat._id,
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        icon: cat.icon,
        is_active: cat.is_active,
      },
    });
  });

  app.patch(
    '/api/admin/merchants/:id/healthcare-credentials',
    requireRole('admin'),
    async (req: AuthedRequest, res: Response) => {
      const merchantId = String(req.params.id || '');
      const verified = req.body?.verified === true;
      const credentials = req.body?.professional_credentials;
      let sanitizedCredentials: Array<{name: string; issuing_body: string}> = [];
      if (verified) {
        if (!Array.isArray(credentials) || credentials.length === 0 || credentials.length > 10) {
          res.status(400).json({error: 'At least one professional credential is required for verification.'});
          return;
        }
        sanitizedCredentials = [];
        for (const credential of credentials) {
          if (!credential || typeof credential !== 'object') {
            res.status(400).json({error: 'Each credential must include a name and issuing body.'});
            return;
          }
          const item = credential as Record<string, unknown>;
          const name = cleanText(item.name, 120);
          const issuing_body = cleanText(item.issuing_body, 160);
          if (name.length < 2 || issuing_body.length < 2) {
            res.status(400).json({error: 'Credential name and issuing body must each be at least 2 characters.'});
            return;
          }
          sanitizedCredentials.push({name, issuing_body});
        }
      } else if (req.body?.verified !== false) {
        res.status(400).json({error: 'Set verified to true or false.'});
        return;
      }

      const updateFields = {
        healthcare_credentials_verified: verified,
        professional_credentials: verified ? sanitizedCredentials : [],
        healthcare_credentials_verified_at: verified ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      };
      if (mongoDb) {
        let merchantOid: ObjectId;
        try {
          merchantOid = new ObjectId(merchantId);
        } catch {
          res.status(400).json({error: 'Invalid merchant identifier.'});
          return;
        }
        const result = await mongoDb.collection('merchants').updateOne({_id: merchantOid}, {$set: updateFields});
        if (!result.matchedCount) {
          res.status(404).json({error: 'Merchant profile not found.'});
          return;
        }
      } else {
        const store = readLocalDb();
        const merchant = store.merchants.find((item) => item._id === merchantId);
        if (!merchant) {
          res.status(404).json({error: 'Merchant profile not found.'});
          return;
        }
        Object.assign(merchant, updateFields);
        writeLocalDb(store);
      }
      res.json({
        message: verified
          ? 'Healthcare credentials verified by an administrator.'
          : 'Healthcare credential verification has been revoked.',
      });
    },
  );

  app.patch('/api/admin/services/:id/status', requireRole('admin'), async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const body = (req.body || {}) as Record<string, unknown>;
    const isActive = Boolean(body.is_active);
    const now = new Date().toISOString();

    if (mongoDb) {
      let sOid: ObjectId;
      try {
        sOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid service identifier.'});
        return;
      }
      const existing = await mongoDb.collection('services').findOne({_id: sOid});
      if (!existing) {
        res.status(404).json({error: 'Service listing not found.'});
        return;
      }
      await mongoDb.collection('services').updateOne({_id: sOid}, {$set: {is_active: isActive, updated_at: now}});
      res.json({message: `Service ${isActive ? 'activated' : 'deactivated'}.`});
      return;
    }

    const store = readLocalDb();
    const svc = store.services.find((s) => s._id === id);
    if (!svc) {
      res.status(404).json({error: 'Service listing not found.'});
      return;
    }
    svc.is_active = isActive;
    svc.updated_at = now;
    writeLocalDb(store);
    res.json({message: `Service ${isActive ? 'activated' : 'deactivated'}.`});
  });

  app.patch('/api/admin/reports/:id', requireRole('admin'), async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const body = (req.body || {}) as Record<string, unknown>;
    const status = cleanText(body.status, 30).toLowerCase();
    const adminNote = cleanText(body.admin_note, 300);
    const deactivateService = Boolean(body.deactivate_service);
    if (!['open', 'resolved', 'dismissed'].includes(status)) {
      res.status(400).json({error: 'Report status must be open, resolved, or dismissed.'});
      return;
    }
    const now = new Date().toISOString();

    if (mongoDb) {
      let rOid: ObjectId;
      try {
        rOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid report identifier.'});
        return;
      }
      const rep = await mongoDb.collection('reports').findOne({_id: rOid});
      if (!rep) {
        res.status(404).json({error: 'Report not found.'});
        return;
      }
      await mongoDb
        .collection('reports')
        .updateOne({_id: rOid}, {$set: {status, admin_note: adminNote, updated_at: now}});
      if (deactivateService && rep.service_id) {
        await mongoDb
          .collection('services')
          .updateOne({_id: rep.service_id}, {$set: {is_active: false, updated_at: now}});
      }
      const updated = await mongoDb.collection('reports').findOne({_id: rOid});
      const svc = rep.service_id ? await mongoDb.collection('services').findOne({_id: rep.service_id}) : null;
      res.json({message: `Report marked as ${status}.`, report: sanitizeReport(updated as never, svc as never)});
      return;
    }

    const store = readLocalDb();
    const rep = store.reports.find((r) => r._id === id);
    if (!rep) {
      res.status(404).json({error: 'Report not found.'});
      return;
    }
    rep.status = status;
    rep.admin_note = adminNote;
    rep.updated_at = now;
    const svc = store.services.find((s) => s._id === rep.service_id) || null;
    if (deactivateService && svc) {
      svc.is_active = false;
      svc.updated_at = now;
    }
    writeLocalDb(store);
    res.json({message: `Report marked as ${status}.`, report: sanitizeReport(rep as never, svc as never)});
  });

  // --- Phase 2: Categories, Uploads, Merchants, Services ---

  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const filename = path.basename(String(req.params.filename || ''));
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({error: 'Image not found.'});
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(targetPath);
  });

  app.post('/api/uploads/image', requireRole('merchant', 'admin'), (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawData = body.image_data;
    if (typeof rawData !== 'string') {
      res.status(400).json({error: 'Image data must be provided.'});
      return;
    }
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(rawData.trim());
    if (!match) {
      res.status(400).json({error: 'Only PNG, JPEG, and WebP images are supported.'});
      return;
    }
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({error: 'Image must be under 2 MB.'});
      return;
    }
    const ext = detectImageExt(buf);
    if (!ext) {
      res.status(400).json({error: 'File contents do not match a valid PNG, JPEG, or WebP image.'});
      return;
    }
    fs.mkdirSync(UPLOADS_DIR, {recursive: true});
    const filename = `${crypto.randomUUID()}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({error: 'Invalid upload destination.'});
      return;
    }
    fs.writeFileSync(targetPath, buf);
    res.status(201).json({url: `/uploads/${filename}`});
  });

  app.get('/api/categories', async (_req: Request, res: Response) => {
    if (mongoDb) {
      const cats = await mongoDb.collection('categories').find({is_active: true}).sort({name: 1}).toArray();
      const categories = await Promise.all(
        cats.map(async (cat) => ({
          id: String(cat._id),
          slug: String(cat.slug || ''),
          name: String(cat.name || ''),
          description: String(cat.description || ''),
          icon: String(cat.icon || 'chat'),
          service_count: await mongoDb!
            .collection('services')
            .countDocuments({category_slug: cat.slug, is_active: true}),
        })),
      );
      res.json({categories});
      return;
    }

    const store = readLocalDb();
    const categories = store.categories
      .filter((c) => c.is_active)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((cat) => ({
        id: cat._id,
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        icon: cat.icon,
        service_count: store.services.filter((s) => s.category_slug === cat.slug && s.is_active).length,
      }));
    res.json({categories});
  });

  app.get('/api/merchants', async (req: Request, res: Response) => {
    const category = cleanText(req.query.category, 80).toLowerCase();
    const city = cleanText(req.query.city, 80).toLowerCase();
    const q = cleanText(req.query.q, 100).toLowerCase();

    if (mongoDb) {
      const mDocs = await mongoDb.collection('merchants').find().sort({created_at: -1}).toArray();
      const sDocs = await mongoDb
        .collection('services')
        .find({is_active: true, price_review_required: {$ne: true}})
        .toArray();
      const merchants = mDocs
        .filter((m) => {
          if (category && category !== 'all' && !String(m.primary_category || '').toLowerCase().includes(category)) {
            return false;
          }
          if (city && !String(m.service_area || '').toLowerCase().includes(city)) {
            return false;
          }
          if (q) {
            const hay = `${m.business_name || ''} ${m.primary_category || ''} ${m.bio || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .map((m) => {
          const own = sDocs.filter((s) => String(s.merchant_id) === String(m._id));
          const ratings = own.map((s) => Number(s.rating_avg || 0)).filter((r) => r > 0);
          const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
          return {
            id: String(m._id),
            business_name: String(m.business_name || ''),
            primary_category: String(m.primary_category || ''),
            service_area: String(m.service_area || ''),
            bio: String(m.bio || ''),
            profile_image: String(m.profile_image || ''),
            is_verified: Boolean(m.is_verified),
            service_count: own.length,
            rating_avg: Math.round(avg * 10) / 10,
          };
        });
      res.json({merchants});
      return;
    }

    const store = readLocalDb();
    const merchants = store.merchants
      .filter((m) => {
        if (category && category !== 'all' && !m.primary_category.toLowerCase().includes(category)) {
          return false;
        }
        if (city && !m.service_area.toLowerCase().includes(city)) {
          return false;
        }
        if (q) {
          const hay = `${m.business_name} ${m.primary_category} ${m.bio}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((m) => {
        const own = store.services.filter((s) => s.merchant_id === m._id && s.is_active && !s.price_review_required);
        const ratings = own.map((s) => s.rating_avg).filter((r) => r > 0);
        const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
        return {
          id: m._id,
          business_name: m.business_name,
          primary_category: m.primary_category,
          service_area: m.service_area,
          bio: m.bio,
          profile_image: m.profile_image || '',
          is_verified: m.is_verified,
          service_count: own.length,
          rating_avg: Math.round(avg * 10) / 10,
        };
      });
    res.json({merchants});
  });

  app.get('/api/merchants/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (mongoDb) {
      let mOid: ObjectId;
      try {
        mOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid merchant identifier.'});
        return;
      }
      const m = await mongoDb.collection('merchants').findOne({_id: mOid});
      if (!m) {
        res.status(404).json({error: 'Merchant not found.'});
        return;
      }
      const cats = await mongoDb.collection('categories').find().toArray();
      const catMap = new Map(cats.map((c) => [String(c.slug), c]));
      const svcs = await mongoDb
        .collection('services')
        .find({merchant_id: mOid, is_active: true, price_review_required: {$ne: true}})
        .toArray();
      const services = svcs.map((s) => sanitizeService(s as never, m as never, (catMap.get(String(s.category_slug)) || null) as never));
      const ratings = services.map((s) => s.rating_avg).filter((r) => r > 0);
      const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
      res.json({
        merchant: {
          id: String(m._id),
          business_name: String(m.business_name || ''),
          primary_category: String(m.primary_category || ''),
          service_area: String(m.service_area || ''),
          bio: String(m.bio || ''),
          profile_image: String(m.profile_image || ''),
          is_verified: Boolean(m.is_verified),
          service_count: services.length,
          rating_avg: Math.round(avg * 10) / 10,
        },
        services,
      });
      return;
    }

    const store = readLocalDb();
    const m = store.merchants.find((item) => item._id === id);
    if (!m) {
      res.status(404).json({error: 'Merchant not found.'});
      return;
    }
    const catMap = new Map(store.categories.map((c) => [c.slug, c]));
    const services = store.services
      .filter((s) => s.merchant_id === m._id && s.is_active && !s.price_review_required)
      .map((s) => sanitizeService(s as never, m as never, (catMap.get(s.category_slug) || null) as never));
    const ratings = services.map((s) => s.rating_avg).filter((r) => r > 0);
    const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
    res.json({
      merchant: {
        id: m._id,
        business_name: m.business_name,
        primary_category: m.primary_category,
        service_area: m.service_area,
        bio: m.bio,
        profile_image: m.profile_image || '',
        is_verified: m.is_verified,
        service_count: services.length,
        rating_avg: Math.round(avg * 10) / 10,
      },
      services,
    });
  });

  app.put('/api/merchants/profile-image', requireRole('merchant'), async (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const imageUrl = cleanText(body.profile_image, 300);
    if (!imageUrl.startsWith('/uploads/') && !imageUrl.startsWith('/src/assets/images/')) {
      res.status(400).json({error: 'Invalid profile image path.'});
      return;
    }
    const now = new Date().toISOString();
    if (mongoDb) {
      const userOid = new ObjectId(req.auth!.sub);
      const update = await mongoDb
        .collection('merchants')
        .updateOne({user_id: userOid}, {$set: {profile_image: imageUrl, updated_at: now}});
      if (update.matchedCount === 0) {
        res.status(404).json({error: 'Merchant profile not found.'});
        return;
      }
      res.json({message: 'Merchant profile image updated.', profile_image: imageUrl});
      return;
    }

    const store = readLocalDb();
    const merchant = store.merchants.find((m) => m.user_id === req.auth!.sub);
    if (!merchant) {
      res.status(404).json({error: 'Merchant profile not found.'});
      return;
    }
    merchant.profile_image = imageUrl;
    merchant.updated_at = now;
    writeLocalDb(store);
    res.json({message: 'Merchant profile image updated.', profile_image: imageUrl});
  });

  app.get('/api/services', async (req: Request, res: Response) => {
    const q = cleanText(req.query.q, 100).toLowerCase();
    const category = cleanText(req.query.category, 80).toLowerCase();
    const location = cleanText(req.query.location, 80).toLowerCase();
    const availability = cleanText(req.query.availability, 40).toLowerCase();
    const merchantId = cleanText(req.query.merchant_id, 60);
    const sortBy = cleanText(req.query.sort, 30).toLowerCase();

    const minPrice = req.query.min_price ? Number(req.query.min_price) : null;
    const maxPrice = req.query.max_price ? Number(req.query.max_price) : null;
    const minRating = req.query.min_rating ? Number(req.query.min_rating) : null;
    if (
      (minPrice !== null && !Number.isFinite(minPrice)) ||
      (maxPrice !== null && !Number.isFinite(maxPrice)) ||
      (minRating !== null && !Number.isFinite(minRating))
    ) {
      res.status(400).json({error: 'Invalid numeric filter parameter.'});
      return;
    }

    let rawServices: Record<string, unknown>[] = [];
    let merchantMap = new Map<string, Record<string, unknown>>();
    let catMap = new Map<string, Record<string, unknown>>();

    if (mongoDb) {
      const [sDocs, mDocs, cDocs] = await Promise.all([
        mongoDb.collection('services').find({is_active: true, price_review_required: {$ne: true}}).toArray(),
        mongoDb.collection('merchants').find().toArray(),
        mongoDb.collection('categories').find().toArray(),
      ]);
      rawServices = sDocs as never;
      merchantMap = new Map(mDocs.map((m) => [String(m._id), m as never]));
      catMap = new Map(cDocs.map((c) => [String(c.slug), c as never]));
    } else {
      const store = readLocalDb();
      rawServices = store.services.filter((s) => s.is_active && !s.price_review_required) as never;
      merchantMap = new Map(store.merchants.map((m) => [m._id, m as never]));
      catMap = new Map(store.categories.map((c) => [c.slug, c as never]));
    }

    const filtered = rawServices
      .filter((svc) => {
        if (category && category !== 'all' && String(svc.category_slug || '').toLowerCase() !== category) {
          return false;
        }
        if (merchantId && String(svc.merchant_id || '') !== merchantId) {
          return false;
        }
        const price = Number(svc.price || 0);
        const rating = Number(svc.rating_avg || 0);
        const area = String(svc.service_area || '').toLowerCase();
        const days = Array.isArray(svc.availability_days) ? (svc.availability_days as string[]) : [];
        if (minPrice !== null && price < minPrice) return false;
        if (maxPrice !== null && price > maxPrice) return false;
        if (minRating !== null && rating < minRating) return false;
        if (location && !area.includes(location)) return false;
        if (availability === 'weekends' && !days.some((d) => d === 'Sat' || d === 'Sun')) return false;
        if (availability === 'weekdays' && !days.some((d) => d !== 'Sat' && d !== 'Sun')) return false;
        if (q) {
          const m = merchantMap.get(String(svc.merchant_id || ''));
          const c = catMap.get(String(svc.category_slug || ''));
          const hay = `${svc.title || ''} ${svc.short_description || ''} ${svc.description || ''} ${c?.name || ''} ${m?.business_name || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((svc) =>
        sanitizeService(
          svc,
          merchantMap.get(String(svc.merchant_id || '')) || null,
          catMap.get(String(svc.category_slug || '')) || null,
        ),
      );

    if (sortBy === 'price_asc') filtered.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') filtered.sort((a, b) => b.price - a.price);
    else if (sortBy === 'rating_desc') filtered.sort((a, b) => b.rating_avg - a.rating_avg);
    else filtered.sort((a, b) => b.created_at.localeCompare(a.created_at));

    res.json({services: filtered});
  });

  app.get('/api/services/mine', requireRole('merchant'), async (req: AuthedRequest, res: Response) => {
    if (mongoDb) {
      const userOid = new ObjectId(req.auth!.sub);
      const merchant = await mongoDb.collection('merchants').findOne({user_id: userOid});
      if (!merchant) {
        res.status(404).json({error: 'Merchant profile not found.'});
        return;
      }
      const [svcs, cats] = await Promise.all([
        mongoDb.collection('services').find({merchant_id: merchant._id}).sort({created_at: -1}).toArray(),
        mongoDb.collection('categories').find().toArray(),
      ]);
      const catMap = new Map(cats.map((c) => [String(c.slug), c]));
      res.json({
        services: svcs.map((s) =>
          sanitizeService(s as never, merchant as never, (catMap.get(String(s.category_slug)) || null) as never),
        ),
      });
      return;
    }

    const store = readLocalDb();
    const merchant = store.merchants.find((m) => m.user_id === req.auth!.sub);
    if (!merchant) {
      res.status(404).json({error: 'Merchant profile not found.'});
      return;
    }
    const catMap = new Map(store.categories.map((c) => [c.slug, c]));
    const services = store.services
      .filter((s) => s.merchant_id === merchant._id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((s) => sanitizeService(s as never, merchant as never, (catMap.get(s.category_slug) || null) as never));
    res.json({services});
  });

  app.get('/api/services/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (mongoDb) {
      let svcOid: ObjectId;
      try {
        svcOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid service identifier.'});
        return;
      }
      const svc = await mongoDb.collection('services').findOne({_id: svcOid});
      if (!svc || svc.price_review_required === true) {
        res.status(404).json({error: 'Service not found.'});
        return;
      }
      const [merchant, cat, rDocs] = await Promise.all([
        mongoDb.collection('merchants').findOne({_id: svc.merchant_id}),
        mongoDb.collection('categories').findOne({slug: svc.category_slug}),
        mongoDb.collection('reviews').find({service_id: svcOid}).sort({created_at: -1}).limit(20).toArray(),
      ]);
      res.json({
        service: sanitizeService(svc as never, merchant as never, cat as never),
        reviews: rDocs.map((r) => sanitizeReview(r as never)),
      });
      return;
    }

    const store = readLocalDb();
    const svc = store.services.find((s) => s._id === id);
    if (!svc || svc.price_review_required) {
      res.status(404).json({error: 'Service not found.'});
      return;
    }
    const merchant = store.merchants.find((m) => m._id === svc.merchant_id) || null;
    const cat = store.categories.find((c) => c.slug === svc.category_slug) || null;
    const reviews = store.reviews
      .filter((r) => r.service_id === svc._id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 20)
      .map((r) => sanitizeReview(r as never));
    res.json({
      service: sanitizeService(svc as never, merchant as never, cat as never),
      reviews,
    });
  });

  app.post('/api/services', requireRole('merchant'), async (req: AuthedRequest, res: Response) => {
    const {cleaned, error} = validateServiceInput(req.body as Record<string, unknown>, false);
    if (error || !cleaned) {
      res.status(400).json({error: error || 'Invalid service payload.'});
      return;
    }
    if (
      (String(cleaned.category_slug) === 'events-and-celebrations') !==
      (String(cleaned.pricing_type) === 'quote')
    ) {
      res.status(400).json({error: 'Event services must use quote pricing; other categories must use fixed pricing.'});
      return;
    }
    const now = new Date().toISOString();

    if (mongoDb) {
      const userOid = new ObjectId(req.auth!.sub);
      const merchant = await mongoDb.collection('merchants').findOne({user_id: userOid});
      if (!merchant) {
        res.status(404).json({error: 'Merchant profile not found.'});
        return;
      }
      const category = await mongoDb
        .collection('categories')
        .findOne({slug: cleaned.category_slug, is_active: true});
      if (!category) {
        res.status(400).json({error: 'Selected category does not exist.'});
        return;
      }
      const doc = {
        ...cleaned,
        merchant_id: merchant._id,
        category_name: category.name,
        rating_avg: 0,
        review_count: 0,
        created_at: now,
        updated_at: now,
      };
      const inserted = await mongoDb.collection('services').insertOne(doc);
      res.status(201).json({
        message: 'Service published successfully.',
        service: sanitizeService({_id: inserted.insertedId, ...doc}, merchant as never, category as never),
      });
      return;
    }

    const store = readLocalDb();
    const merchant = store.merchants.find((m) => m.user_id === req.auth!.sub);
    if (!merchant) {
      res.status(404).json({error: 'Merchant profile not found.'});
      return;
    }
    const category = store.categories.find((c) => c.slug === cleaned.category_slug && c.is_active);
    if (!category) {
      res.status(400).json({error: 'Selected category does not exist.'});
      return;
    }
    const newService: ServiceRecord = {
      _id: crypto.randomUUID(),
      merchant_id: merchant._id,
      title: String(cleaned.title),
      category_slug: String(cleaned.category_slug),
      category_name: category.name,
      short_description: String(cleaned.short_description),
      description: String(cleaned.description),
      price: Number(cleaned.price),
      currency: 'INR',
      pricing_type: cleaned.pricing_type === 'quote' ? 'quote' : 'fixed',
      price_review_required: false,
      duration_minutes: Number(cleaned.duration_minutes),
      service_area: String(cleaned.service_area),
      availability_days: cleaned.availability_days as string[],
      time_slots: cleaned.time_slots as string[],
      images: cleaned.images as string[],
      image_url: cleaned.image_url as string,
      animation_url: cleaned.animation_url as string,
      image_alt: cleaned.image_alt as string,
      rating_avg: 0,
      review_count: 0,
      is_active: Boolean(cleaned.is_active),
      created_at: now,
      updated_at: now,
    };
    store.services.push(newService);
    writeLocalDb(store);
    res.status(201).json({
      message: 'Service published successfully.',
      service: sanitizeService(newService as never, merchant as never, category as never),
    });
  });

  app.put('/api/services/:id', requireRole('merchant'), async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const {cleaned, error} = validateServiceInput(req.body as Record<string, unknown>, true);
    if (error || !cleaned) {
      res.status(400).json({error: error || 'Invalid service update.'});
      return;
    }

    if (mongoDb) {
      let svcOid: ObjectId;
      try {
        svcOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid service identifier.'});
        return;
      }
      const userOid = new ObjectId(req.auth!.sub);
      const merchant = await mongoDb.collection('merchants').findOne({user_id: userOid});
      if (!merchant) {
        res.status(404).json({error: 'Merchant profile not found.'});
        return;
      }
      const existing = await mongoDb.collection('services').findOne({_id: svcOid});
      if (!existing) {
        res.status(404).json({error: 'Service not found.'});
        return;
      }
      if (String(existing.merchant_id) !== String(merchant._id)) {
        res.status(403).json({error: 'You can only update your own services.'});
        return;
      }
      if (existing.price_review_required === true && typeof cleaned.price !== 'number') {
        res.status(400).json({error: 'Confirm this legacy service price in INR before making it active.'});
        return;
      }
      const nextCategorySlug = String(cleaned.category_slug || existing.category_slug || '');
      const nextPricingType = String(cleaned.pricing_type || existing.pricing_type || 'fixed');
      if ((nextCategorySlug === 'events-and-celebrations') !== (nextPricingType === 'quote')) {
        res.status(400).json({error: 'Event services must use quote pricing; other categories must use fixed pricing.'});
        return;
      }
      if (typeof cleaned.category_slug === 'string') {
        const cat = await mongoDb.collection('categories').findOne({slug: cleaned.category_slug, is_active: true});
        if (!cat) {
          res.status(400).json({error: 'Selected category does not exist.'});
          return;
        }
        cleaned.category_name = cat.name;
      }
      await mongoDb.collection('services').updateOne({_id: svcOid}, {$set: cleaned});
      const updated = await mongoDb.collection('services').findOne({_id: svcOid});
      const cat = await mongoDb.collection('categories').findOne({slug: updated?.category_slug});
      res.json({
        message: 'Service updated successfully.',
        service: sanitizeService(updated as never, merchant as never, cat as never),
      });
      return;
    }

    const store = readLocalDb();
    const merchant = store.merchants.find((m) => m.user_id === req.auth!.sub);
    if (!merchant) {
      res.status(404).json({error: 'Merchant profile not found.'});
      return;
    }
    const svc = store.services.find((s) => s._id === id);
    if (!svc) {
      res.status(404).json({error: 'Service not found.'});
      return;
    }
    if (svc.merchant_id !== merchant._id) {
      res.status(403).json({error: 'You can only update your own services.'});
      return;
    }
    if (svc.price_review_required && typeof cleaned.price !== 'number') {
      res.status(400).json({error: 'Confirm this legacy service price in INR before making it active.'});
      return;
    }
    const nextCategorySlug = String(cleaned.category_slug || svc.category_slug || '');
    const nextPricingType = String(cleaned.pricing_type || svc.pricing_type || 'fixed');
    if ((nextCategorySlug === 'events-and-celebrations') !== (nextPricingType === 'quote')) {
      res.status(400).json({error: 'Event services must use quote pricing; other categories must use fixed pricing.'});
      return;
    }
    if (typeof cleaned.category_slug === 'string') {
      const cat = store.categories.find((c) => c.slug === cleaned.category_slug && c.is_active);
      if (!cat) {
        res.status(400).json({error: 'Selected category does not exist.'});
        return;
      }
      cleaned.category_name = cat.name;
    }
    Object.assign(svc, cleaned);
    writeLocalDb(store);
    const cat = store.categories.find((c) => c.slug === svc.category_slug) || null;
    res.json({
      message: 'Service updated successfully.',
      service: sanitizeService(svc as never, merchant as never, cat as never),
    });
  });

  app.delete('/api/services/:id', requireRole('merchant'), async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (mongoDb) {
      let svcOid: ObjectId;
      try {
        svcOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid service identifier.'});
        return;
      }
      const userOid = new ObjectId(req.auth!.sub);
      const merchant = await mongoDb.collection('merchants').findOne({user_id: userOid});
      if (!merchant) {
        res.status(404).json({error: 'Merchant profile not found.'});
        return;
      }
      const existing = await mongoDb.collection('services').findOne({_id: svcOid});
      if (!existing) {
        res.status(404).json({error: 'Service not found.'});
        return;
      }
      if (String(existing.merchant_id) !== String(merchant._id)) {
        res.status(403).json({error: 'You can only delete your own services.'});
        return;
      }
      await mongoDb.collection('services').deleteOne({_id: svcOid});
      res.json({message: 'Service deleted successfully.'});
      return;
    }

    const store = readLocalDb();
    const merchant = store.merchants.find((m) => m.user_id === req.auth!.sub);
    if (!merchant) {
      res.status(404).json({error: 'Merchant profile not found.'});
      return;
    }
    const idx = store.services.findIndex((s) => s._id === id);
    if (idx === -1) {
      res.status(404).json({error: 'Service not found.'});
      return;
    }
    if (store.services[idx].merchant_id !== merchant._id) {
      res.status(403).json({error: 'You can only delete your own services.'});
      return;
    }
    store.services.splice(idx, 1);
    writeLocalDb(store);
    res.json({message: 'Service deleted successfully.'});
  });

  // --- Phase 3: Appointments, Payments, Bookings, Smart Location Assistance ---

  app.get('/api/appointments/slots', async (req: Request, res: Response) => {
    const serviceId = cleanText(req.query.service_id, 60);
    const dateStr = cleanText(req.query.date, 20);
    if (!serviceId || !dateStr) {
      res.status(400).json({error: 'service_id and date (YYYY-MM-DD) are required.'});
      return;
    }
    const weekday = weekdayForIsoDate(dateStr);
    if (!weekday) {
      res.status(400).json({error: 'Invalid date format. Use YYYY-MM-DD.'});
      return;
    }

    if (mongoDb) {
      let svcOid: ObjectId;
      try {
        svcOid = new ObjectId(serviceId);
      } catch {
        res.status(400).json({error: 'Invalid service identifier.'});
        return;
      }
      const svc = await mongoDb.collection('services').findOne({_id: svcOid, is_active: true});
      if (!svc) {
        res.status(404).json({error: 'Service not found or inactive.'});
        return;
      }
      const availDays = Array.isArray(svc.availability_days) ? (svc.availability_days as string[]) : [];
      const allSlots = Array.isArray(svc.time_slots) ? (svc.time_slots as string[]) : [];
      const isDayAvailable = availDays.includes(weekday);
      const bookedDocs = await mongoDb
        .collection('appointments')
        .find({
          merchant_id: svc.merchant_id,
          appointment_date: dateStr,
          status: {$nin: ['rejected', 'cancelled']},
        })
        .toArray();
      const bookedSet = new Set(bookedDocs.map((d) => String(d.appointment_time)));
      const availableSlots = isDayAvailable ? allSlots.filter((s) => !bookedSet.has(s)) : [];
      res.json({
        date: dateStr,
        weekday,
        is_day_available: isDayAvailable,
        all_slots: allSlots,
        booked_slots: Array.from(bookedSet).sort(),
        available_slots: availableSlots,
      });
      return;
    }

    const store = readLocalDb();
    const svc = store.services.find((s) => s._id === serviceId && s.is_active);
    if (!svc) {
      res.status(404).json({error: 'Service not found or inactive.'});
      return;
    }
    const isDayAvailable = svc.availability_days.includes(weekday);
    const bookedSet = new Set(
      store.appointments
        .filter(
          (a) =>
            a.merchant_id === svc.merchant_id &&
            a.appointment_date === dateStr &&
            a.status !== 'rejected' &&
            a.status !== 'cancelled',
        )
        .map((a) => a.appointment_time),
    );
    const availableSlots = isDayAvailable ? svc.time_slots.filter((s) => !bookedSet.has(s)) : [];
    res.json({
      date: dateStr,
      weekday,
      is_day_available: isDayAvailable,
      all_slots: svc.time_slots,
      booked_slots: Array.from(bookedSet).sort(),
      available_slots: availableSlots,
    });
  });

  app.post('/api/event-enquiries', requireRole('customer'), async (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const serviceId = cleanText(body.service_id, 60);
    const eventDate = cleanText(body.event_date, 10);
    const eventLocation = cleanText(body.event_location, 240);
    const rawGuestCount = body.guest_count;
    const guestCount =
      typeof rawGuestCount === 'number' || (typeof rawGuestCount === 'string' && /^\d+$/.test(rawGuestCount))
        ? Number(rawGuestCount)
        : NaN;
    const requirements = cleanText(body.requirements, 1200);
    const today = new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || eventDate < today || !weekdayForIsoDate(eventDate)) {
      res.status(400).json({error: 'Choose a valid future event date.'});
      return;
    }
    if (eventLocation.length < 5) {
      res.status(400).json({error: 'Enter the event location with at least 5 characters.'});
      return;
    }
    if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > 10000) {
      res.status(400).json({error: 'Expected guest count must be between 1 and 10,000.'});
      return;
    }
    const now = new Date().toISOString();
    if (mongoDb) {
      let serviceOid: ObjectId;
      try {
        serviceOid = new ObjectId(serviceId);
      } catch {
        res.status(400).json({error: 'Invalid event service identifier.'});
        return;
      }
      const service = await mongoDb.collection('services').findOne({_id: serviceOid, is_active: true});
      if (
        !service ||
        service.category_slug !== 'events-and-celebrations' ||
        service.pricing_type !== 'quote' ||
        service.currency !== 'INR' ||
        service.price_review_required === true
      ) {
        res.status(400).json({error: 'This listing is not available for event quote enquiries.'});
        return;
      }
      const [customer, merchant] = await Promise.all([
        mongoDb.collection('users').findOne({_id: new ObjectId(req.auth!.sub)}),
        mongoDb.collection('merchants').findOne({_id: service.merchant_id}),
      ]);
      if (!customer || !merchant) {
        res.status(404).json({error: 'Customer or service provider profile not found.'});
        return;
      }
      const enquiry = {
        customer_id: customer._id,
        customer_name: String(customer.full_name || ''),
        merchant_id: merchant._id,
        service_id: service._id,
        service_title: String(service.title || ''),
        event_date: eventDate,
        event_location: eventLocation,
        guest_count: guestCount,
        requirements,
        starting_price: Number(service.price),
        currency: 'INR',
        status: 'pending',
        created_at: now,
        updated_at: now,
      };
      const inserted = await mongoDb.collection('event_enquiries').insertOne(enquiry);
      if (merchant.user_id) {
        await mongoDb.collection('notifications').insertOne({
          user_id: merchant.user_id,
          title: 'New Event Quote Enquiry',
          message: `${enquiry.service_title}: ${eventDate}, ${guestCount} guests, ${eventLocation}.`,
          type: 'event-enquiry',
          related_booking_id: '',
          is_read: false,
          created_at: now,
        });
      }
      res.status(201).json({
        event_enquiry_id: String(inserted.insertedId),
        message: 'Your quote enquiry was sent to the service provider. No payment has been taken.',
      });
      return;
    }

    const store = readLocalDb();
    const service = store.services.find(
      (item) =>
        item._id === serviceId &&
        item.is_active &&
        item.category_slug === 'events-and-celebrations' &&
        item.pricing_type === 'quote' &&
        item.currency === 'INR' &&
        !item.price_review_required,
    );
    if (!service) {
      res.status(400).json({error: 'This listing is not available for event quote enquiries.'});
      return;
    }
    const customer = store.users.find((item) => item._id === req.auth!.sub);
    const merchant = store.merchants.find((item) => item._id === service.merchant_id);
    if (!customer || !merchant) {
      res.status(404).json({error: 'Customer or service provider profile not found.'});
      return;
    }
    const enquiry: EventEnquiryRecord = {
      _id: crypto.randomUUID(),
      customer_id: customer._id,
      customer_name: customer.full_name,
      merchant_id: merchant._id,
      service_id: service._id,
      service_title: service.title,
      event_date: eventDate,
      event_location: eventLocation,
      guest_count: guestCount,
      requirements,
      starting_price: service.price,
      currency: 'INR',
      status: 'pending',
      created_at: now,
      updated_at: now,
    };
    store.event_enquiries.push(enquiry);
    if (merchant.user_id) {
      store.notifications.push({
        _id: crypto.randomUUID(),
        user_id: merchant.user_id,
        title: 'New Event Quote Enquiry',
        message: `${service.title}: ${eventDate}, ${guestCount} guests, ${eventLocation}.`,
        type: 'event-enquiry',
        related_booking_id: '',
        is_read: false,
        created_at: now,
      });
    }
    writeLocalDb(store);
    res.status(201).json({
      event_enquiry_id: enquiry._id,
      message: 'Your quote enquiry was sent to the service provider. No payment has been taken.',
    });
  });

  app.post('/api/payments/create-order', requireRole('customer'), async (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const items = body.items;
    if (!Array.isArray(items) || items.length === 0 || items.length > 10) {
      res.status(400).json({error: 'Cart must contain between 1 and 10 service items.'});
      return;
    }

    let subtotal = 0;
    const seenSlots = new Set<string>();

    if (mongoDb) {
      for (const rawItem of items) {
        if (!rawItem || typeof rawItem !== 'object') {
          res.status(400).json({error: 'Invalid cart item.'});
          return;
        }
        const item = rawItem as Record<string, unknown>;
        const serviceId = cleanText(item.service_id, 60);
        const dateStr = cleanText(item.appointment_date, 20);
        const timeSlot = cleanText(item.appointment_time, 20);
        const qty = Number(item.quantity ?? 1);
        if (!Number.isInteger(qty) || qty < 1 || qty > 5) {
          res.status(400).json({error: 'Quantity must be between 1 and 5.'});
          return;
        }
        const weekday = weekdayForIsoDate(dateStr);
        if (!weekday) {
          res.status(400).json({error: 'Invalid appointment date.'});
          return;
        }
        let svcOid: ObjectId;
        try {
          svcOid = new ObjectId(serviceId);
        } catch {
          res.status(400).json({error: 'Invalid service ID in cart.'});
          return;
        }
        const svc = await mongoDb.collection('services').findOne({_id: svcOid, is_active: true});
        if (!svc) {
          res.status(404).json({error: 'One of the selected services is unavailable.'});
          return;
        }
        const serviceMerchant = await mongoDb.collection('merchants').findOne({_id: svc.merchant_id});
        const eligibilityError = getServiceEligibilityError(svc, serviceMerchant as never);
        if (eligibilityError) {
          res.status(400).json({error: eligibilityError});
          return;
        }
        const availDays = Array.isArray(svc.availability_days) ? (svc.availability_days as string[]) : [];
        const timeSlots = Array.isArray(svc.time_slots) ? (svc.time_slots as string[]) : [];
        if (!availDays.includes(weekday)) {
          res.status(400).json({error: `${svc.title} is not available on ${weekday}.`});
          return;
        }
        if (!timeSlots.includes(timeSlot)) {
          res.status(400).json({error: `Invalid time slot ${timeSlot} for ${svc.title}.`});
          return;
        }
        const slotKey = `${svc.merchant_id}:${dateStr}:${timeSlot}`;
        if (seenSlots.has(slotKey)) {
          res.status(409).json({error: `Duplicate appointment slot ${dateStr} ${timeSlot} in cart.`});
          return;
        }
        seenSlots.add(slotKey);
        const conflict = await mongoDb.collection('appointments').findOne({
          merchant_id: svc.merchant_id,
          appointment_date: dateStr,
          appointment_time: timeSlot,
          status: {$nin: ['rejected', 'cancelled']},
        });
        if (conflict) {
          res.status(409).json({error: `Slot ${dateStr} ${timeSlot} for ${svc.title} is already booked.`});
          return;
        }
        subtotal += Math.round(Number(svc.price) * qty * 100) / 100;
      }

      const platformFee = Math.round(subtotal * 0.05 * 100) / 100;
      const totalAmount = Math.round((subtotal + platformFee) * 100) / 100;
      const amountCents = Math.round(totalAmount * 100);
      const now = new Date().toISOString();

      if (RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET) {
        try {
          const authHeader = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
          const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authHeader}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              amount: amountCents,
              currency: 'INR',
              receipt: `srv_${crypto.randomBytes(6).toString('hex')}`,
            }),
          });
          if (!rzpResp.ok) {
            res.status(502).json({error: 'Failed to initialize Razorpay sandbox order.'});
            return;
          }
          const rzpJson = (await rzpResp.json()) as {id: string};
          await mongoDb.collection('payments').insertOne({
            order_id: rzpJson.id,
            customer_id: new ObjectId(req.auth!.sub),
            amount: totalAmount,
            amount_cents: amountCents,
            currency: 'INR',
            mode: 'razorpay-test',
            status: 'created',
            created_at: now,
          });
          res.status(201).json({
            order_id: rzpJson.id,
            key_id: RAZORPAY_KEY_ID,
            subtotal,
            platform_fee: platformFee,
            total_amount: totalAmount,
            amount_cents: amountCents,
            currency: 'INR',
            mode: 'razorpay-test',
          });
          return;
        } catch {
          res.status(502).json({error: 'Failed to connect to Razorpay sandbox.'});
          return;
        }
      }

      const orderId = `test_ord_${crypto.randomBytes(8).toString('hex')}`;
      const orderSignature = signTestOrder(orderId, req.auth!.sub, amountCents);
      await mongoDb.collection('payments').insertOne({
        order_id: orderId,
        customer_id: new ObjectId(req.auth!.sub),
        amount: totalAmount,
        amount_cents: amountCents,
        currency: 'INR',
        mode: 'test-checkout',
        status: 'created',
        created_at: now,
      });
      res.status(201).json({
        order_id: orderId,
        order_signature: orderSignature,
        subtotal,
        platform_fee: platformFee,
        total_amount: totalAmount,
        amount_cents: amountCents,
        currency: 'INR',
        mode: 'test-checkout',
      });
      return;
    }

    const store = readLocalDb();
    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== 'object') {
        res.status(400).json({error: 'Invalid cart item.'});
        return;
      }
      const item = rawItem as Record<string, unknown>;
      const serviceId = cleanText(item.service_id, 60);
      const dateStr = cleanText(item.appointment_date, 20);
      const timeSlot = cleanText(item.appointment_time, 20);
      const qty = Number(item.quantity ?? 1);
      if (!Number.isInteger(qty) || qty < 1 || qty > 5) {
        res.status(400).json({error: 'Quantity must be between 1 and 5.'});
        return;
      }
      const weekday = weekdayForIsoDate(dateStr);
      if (!weekday) {
        res.status(400).json({error: 'Invalid appointment date.'});
        return;
      }
      const svc = store.services.find((s) => s._id === serviceId && s.is_active);
      if (!svc) {
        res.status(404).json({error: 'One of the selected services is unavailable.'});
        return;
      }
      const eligibilityError = getServiceEligibilityError(
        svc as never,
        (store.merchants.find((merchant) => merchant._id === svc.merchant_id) || null) as never,
      );
      if (eligibilityError) {
        res.status(400).json({error: eligibilityError});
        return;
      }
      if (!svc.availability_days.includes(weekday)) {
        res.status(400).json({error: `${svc.title} is not available on ${weekday}.`});
        return;
      }
      if (!svc.time_slots.includes(timeSlot)) {
        res.status(400).json({error: `Invalid time slot ${timeSlot} for ${svc.title}.`});
        return;
      }
      const slotKey = `${svc.merchant_id}:${dateStr}:${timeSlot}`;
      if (seenSlots.has(slotKey)) {
        res.status(409).json({error: `Duplicate appointment slot ${dateStr} ${timeSlot} in cart.`});
        return;
      }
      seenSlots.add(slotKey);
      const conflict = store.appointments.find(
        (a) =>
          a.merchant_id === svc.merchant_id &&
          a.appointment_date === dateStr &&
          a.appointment_time === timeSlot &&
          a.status !== 'rejected' &&
          a.status !== 'cancelled',
      );
      if (conflict) {
        res.status(409).json({error: `Slot ${dateStr} ${timeSlot} for ${svc.title} is already booked.`});
        return;
      }
      subtotal += Math.round(svc.price * qty * 100) / 100;
    }

    const platformFee = Math.round(subtotal * 0.05 * 100) / 100;
    const totalAmount = Math.round((subtotal + platformFee) * 100) / 100;
    const amountCents = Math.round(totalAmount * 100);
    const now = new Date().toISOString();

    if (RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET) {
      try {
        const authHeader = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
        const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountCents,
            currency: 'INR',
            receipt: `srv_${crypto.randomBytes(6).toString('hex')}`,
          }),
        });
        if (!rzpResp.ok) {
          res.status(502).json({error: 'Failed to initialize Razorpay sandbox order.'});
          return;
        }
        const rzpJson = (await rzpResp.json()) as {id: string};
        store.payments.push({
          _id: crypto.randomUUID(),
          order_id: rzpJson.id,
          customer_id: req.auth!.sub,
          amount: totalAmount,
          amount_cents: amountCents,
          currency: 'INR',
          mode: 'razorpay-test',
          status: 'created',
          created_at: now,
        });
        writeLocalDb(store);
        res.status(201).json({
          order_id: rzpJson.id,
          key_id: RAZORPAY_KEY_ID,
          subtotal,
          platform_fee: platformFee,
          total_amount: totalAmount,
          amount_cents: amountCents,
          currency: 'INR',
          mode: 'razorpay-test',
        });
        return;
      } catch {
        res.status(502).json({error: 'Failed to connect to Razorpay sandbox.'});
        return;
      }
    }

    const orderId = `test_ord_${crypto.randomBytes(8).toString('hex')}`;
    const orderSignature = signTestOrder(orderId, req.auth!.sub, amountCents);
    store.payments.push({
      _id: crypto.randomUUID(),
      order_id: orderId,
      customer_id: req.auth!.sub,
      amount: totalAmount,
      amount_cents: amountCents,
      currency: 'INR',
      mode: 'test-checkout',
      status: 'created',
      created_at: now,
    });
    writeLocalDb(store);
    res.status(201).json({
      order_id: orderId,
      order_signature: orderSignature,
      subtotal,
      platform_fee: platformFee,
      total_amount: totalAmount,
      amount_cents: amountCents,
      currency: 'INR',
      mode: 'test-checkout',
    });
  });

  app.post('/api/bookings/checkout', requireRole('customer'), async (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const items = body.items;
    if (!Array.isArray(items) || items.length === 0 || items.length > 10) {
      res.status(400).json({error: 'Cart must include at least one service.'});
      return;
    }

    const {location, error: locErr} = validateLocationInput(body.location);
    if (locErr || !location) {
      res.status(400).json({error: locErr || 'Invalid service location.'});
      return;
    }

    const orderId = cleanText(body.order_id, 100);
    if (!orderId) {
      res.status(400).json({error: 'Payment order ID is required.'});
      return;
    }

    if (mongoDb) {
      const customerOid = new ObjectId(req.auth!.sub);
      const paymentDoc = await mongoDb.collection('payments').findOne({order_id: orderId, customer_id: customerOid});
      if (!paymentDoc) {
        res.status(404).json({error: 'Payment order record not found.'});
        return;
      }
      if (paymentDoc.status === 'paid' || paymentDoc.status === 'test_paid') {
        res.status(409).json({error: 'Payment order has already been completed.'});
        return;
      }
      const customerDoc = await mongoDb.collection('users').findOne({_id: customerOid});
      if (!customerDoc) {
        res.status(404).json({error: 'Customer account not found.'});
        return;
      }

      const prepared: Array<{
        svc: Record<string, unknown>;
        merchant: Record<string, unknown> | null;
        qty: number;
        lineSubtotal: number;
        dateStr: string;
        timeSlot: string;
        instructions: string;
      }> = [];
      const seenSlots = new Set<string>();
      let subtotal = 0;

      for (const rawItem of items) {
        if (!rawItem || typeof rawItem !== 'object') {
          res.status(400).json({error: 'Invalid cart item.'});
          return;
        }
        const item = rawItem as Record<string, unknown>;
        const serviceId = cleanText(item.service_id, 60);
        const dateStr = cleanText(item.appointment_date, 20);
        const timeSlot = cleanText(item.appointment_time, 20);
        const instructions = cleanText(item.instructions || body.instructions, 400);
        const qty = Number(item.quantity ?? 1);
        if (!Number.isInteger(qty) || qty < 1 || qty > 5) {
          res.status(400).json({error: 'Quantity must be between 1 and 5.'});
          return;
        }
        const weekday = weekdayForIsoDate(dateStr);
        if (!weekday) {
          res.status(400).json({error: 'Invalid appointment date.'});
          return;
        }
        let svcOid: ObjectId;
        try {
          svcOid = new ObjectId(serviceId);
        } catch {
          res.status(400).json({error: 'Invalid service identifier.'});
          return;
        }
        const svc = await mongoDb.collection('services').findOne({_id: svcOid, is_active: true});
        if (!svc) {
          res.status(404).json({error: 'Selected service is no longer active.'});
          return;
        }
        const merchant = await mongoDb.collection('merchants').findOne({_id: svc.merchant_id});
        const eligibilityError = getServiceEligibilityError(svc, merchant as never);
        if (eligibilityError) {
          res.status(400).json({error: eligibilityError});
          return;
        }
        const availDays = Array.isArray(svc.availability_days) ? (svc.availability_days as string[]) : [];
        const timeSlots = Array.isArray(svc.time_slots) ? (svc.time_slots as string[]) : [];
        if (!availDays.includes(weekday) || !timeSlots.includes(timeSlot)) {
          res.status(400).json({error: `Slot ${dateStr} ${timeSlot} is not offered for ${svc.title}.`});
          return;
        }
        const slotKey = `${svc.merchant_id}:${dateStr}:${timeSlot}`;
        if (seenSlots.has(slotKey)) {
          res.status(409).json({error: `Duplicate appointment slot ${dateStr} ${timeSlot} in cart.`});
          return;
        }
        seenSlots.add(slotKey);
        const conflict = await mongoDb.collection('appointments').findOne({
          merchant_id: svc.merchant_id,
          appointment_date: dateStr,
          appointment_time: timeSlot,
          status: {$nin: ['rejected', 'cancelled']},
        });
        if (conflict) {
          res.status(409).json({error: `Slot ${dateStr} ${timeSlot} is already reserved.`});
          return;
        }
        const lineSubtotal = Math.round(Number(svc.price) * qty * 100) / 100;
        subtotal += lineSubtotal;
        prepared.push({svc: svc as never, merchant: merchant as never, qty, lineSubtotal, dateStr, timeSlot, instructions});
      }

      const platformFee = Math.round(subtotal * 0.05 * 100) / 100;
      const expectedTotal = Math.round((subtotal + platformFee) * 100) / 100;
      const expectedCents = Math.round(expectedTotal * 100);
      if (expectedCents !== Number(paymentDoc.amount_cents || 0)) {
        res.status(400).json({error: 'Cart totals changed since payment order creation.'});
        return;
      }

      const mode = String(paymentDoc.mode || 'test-checkout');
      let paymentStatus = 'test_paid';
      if (mode === 'razorpay-test') {
        const rzpPayId = cleanText(body.razorpay_payment_id, 100);
        const rzpSig = cleanText(body.razorpay_signature, 200);
        if (!verifyRazorpaySig(orderId, rzpPayId, rzpSig)) {
          res.status(400).json({error: 'Razorpay payment verification failed.'});
          return;
        }
        paymentStatus = 'paid';
      } else {
        const orderSig = cleanText(body.order_signature, 200);
        if (!verifyTestOrder(orderId, req.auth!.sub, expectedCents, orderSig)) {
          res.status(400).json({error: 'Test checkout verification signature is invalid.'});
          return;
        }
      }

      const now = new Date().toISOString();
      await mongoDb
        .collection('payments')
        .updateOne({_id: paymentDoc._id}, {$set: {status: paymentStatus, verified_at: now}});

      const createdBookings: ReturnType<typeof sanitizeBooking>[] = [];
      for (const entry of prepared) {
        const lineFee = Math.round(entry.lineSubtotal * 0.05 * 100) / 100;
        const lineTotal = Math.round((entry.lineSubtotal + lineFee) * 100) / 100;
        const bDoc = {
          booking_reference: generateBookingRef(),
          order_id: orderId,
          customer_id: customerOid,
          customer_name: String(customerDoc.full_name || ''),
          customer_phone: String(customerDoc.phone || ''),
          merchant_id: entry.svc.merchant_id,
          merchant_name: String(entry.merchant?.business_name || ''),
          service_id: entry.svc._id,
          service_title: String(entry.svc.title || ''),
          quantity: entry.qty,
          unit_price: Number(entry.svc.price || 0),
          total_amount: lineTotal,
          currency: 'INR',
          appointment_date: entry.dateStr,
          appointment_time: entry.timeSlot,
          instructions: entry.instructions,
          location: {
            address: location.address,
            landmark: location.landmark,
            directions: location.directions,
            coordinates: location.coordinates,
          },
          location_assistance_status: location.assistance_status,
          clarified_location: '',
          payment_status: paymentStatus,
          payment_mode: mode,
          booking_status: 'pending',
          created_at: now,
          updated_at: now,
        };
        const bRes = await mongoDb.collection('bookings').insertOne(bDoc);
        await mongoDb.collection('appointments').insertOne({
          booking_id: bRes.insertedId,
          merchant_id: entry.svc.merchant_id,
          service_id: entry.svc._id,
          customer_id: customerOid,
          appointment_date: entry.dateStr,
          appointment_time: entry.timeSlot,
          status: 'pending',
          created_at: now,
          updated_at: now,
        });
        if (entry.merchant?.user_id) {
          const callNote = location.assistance_status === 'Call Requested' ? ' Location call requested.' : '';
          await createMongoNotification(
            mongoDb,
            entry.merchant.user_id,
            'New Booking Request',
            `${bDoc.booking_reference} for ${entry.svc.title} on ${entry.dateStr} at ${entry.timeSlot}.${callNote}`,
            'booking',
            bRes.insertedId,
          );
        }
        createdBookings.push(sanitizeBooking({_id: bRes.insertedId, ...bDoc}, true));
      }

      res.status(201).json({message: 'Booking confirmed successfully.', bookings: createdBookings});
      return;
    }

    const store = readLocalDb();
    const paymentDoc = store.payments.find((p) => p.order_id === orderId && p.customer_id === req.auth!.sub);
    if (!paymentDoc) {
      res.status(404).json({error: 'Payment order record not found.'});
      return;
    }
    if (paymentDoc.status === 'paid' || paymentDoc.status === 'test_paid') {
      res.status(409).json({error: 'Payment order has already been completed.'});
      return;
    }
    const customer = store.users.find((u) => u._id === req.auth!.sub);
    if (!customer) {
      res.status(404).json({error: 'Customer account not found.'});
      return;
    }

    const prepared: Array<{
      svc: ServiceRecord;
      merchant: MerchantRecord | null;
      qty: number;
      lineSubtotal: number;
      dateStr: string;
      timeSlot: string;
      instructions: string;
    }> = [];
    const seenSlots = new Set<string>();
    let subtotal = 0;

    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== 'object') {
        res.status(400).json({error: 'Invalid cart item.'});
        return;
      }
      const item = rawItem as Record<string, unknown>;
      const serviceId = cleanText(item.service_id, 60);
      const dateStr = cleanText(item.appointment_date, 20);
      const timeSlot = cleanText(item.appointment_time, 20);
      const instructions = cleanText(item.instructions || body.instructions, 400);
      const qty = Number(item.quantity ?? 1);
      if (!Number.isInteger(qty) || qty < 1 || qty > 5) {
        res.status(400).json({error: 'Quantity must be between 1 and 5.'});
        return;
      }
      const weekday = weekdayForIsoDate(dateStr);
      if (!weekday) {
        res.status(400).json({error: 'Invalid appointment date.'});
        return;
      }
      const svc = store.services.find((s) => s._id === serviceId && s.is_active);
      if (!svc) {
        res.status(404).json({error: 'Selected service is no longer active.'});
        return;
      }
      const merchant = store.merchants.find((m) => m._id === svc.merchant_id) || null;
      const eligibilityError = getServiceEligibilityError(svc as never, merchant as never);
      if (eligibilityError) {
        res.status(400).json({error: eligibilityError});
        return;
      }
      if (!svc.availability_days.includes(weekday) || !svc.time_slots.includes(timeSlot)) {
        res.status(400).json({error: `Slot ${dateStr} ${timeSlot} is not offered for ${svc.title}.`});
        return;
      }
      const slotKey = `${svc.merchant_id}:${dateStr}:${timeSlot}`;
      if (seenSlots.has(slotKey)) {
        res.status(409).json({error: `Duplicate appointment slot ${dateStr} ${timeSlot} in cart.`});
        return;
      }
      seenSlots.add(slotKey);
      const conflict = store.appointments.find(
        (a) =>
          a.merchant_id === svc.merchant_id &&
          a.appointment_date === dateStr &&
          a.appointment_time === timeSlot &&
          a.status !== 'rejected' &&
          a.status !== 'cancelled',
      );
      if (conflict) {
        res.status(409).json({error: `Slot ${dateStr} ${timeSlot} is already reserved.`});
        return;
      }
      const lineSubtotal = Math.round(svc.price * qty * 100) / 100;
      subtotal += lineSubtotal;
      prepared.push({svc, merchant, qty, lineSubtotal, dateStr, timeSlot, instructions});
    }

    const platformFee = Math.round(subtotal * 0.05 * 100) / 100;
    const expectedTotal = Math.round((subtotal + platformFee) * 100) / 100;
    const expectedCents = Math.round(expectedTotal * 100);
    if (expectedCents !== paymentDoc.amount_cents) {
      res.status(400).json({error: 'Cart totals changed since payment order creation.'});
      return;
    }

    let paymentStatus = 'test_paid';
    if (paymentDoc.mode === 'razorpay-test') {
      const rzpPayId = cleanText(body.razorpay_payment_id, 100);
      const rzpSig = cleanText(body.razorpay_signature, 200);
      if (!verifyRazorpaySig(orderId, rzpPayId, rzpSig)) {
        res.status(400).json({error: 'Razorpay payment verification failed.'});
        return;
      }
      paymentStatus = 'paid';
    } else {
      const orderSig = cleanText(body.order_signature, 200);
      if (!verifyTestOrder(orderId, req.auth!.sub, expectedCents, orderSig)) {
        res.status(400).json({error: 'Test checkout verification signature is invalid.'});
        return;
      }
    }

    const now = new Date().toISOString();
    paymentDoc.status = paymentStatus;
    paymentDoc.verified_at = now;

    const createdBookings: ReturnType<typeof sanitizeBooking>[] = [];
    for (const entry of prepared) {
      const lineFee = Math.round(entry.lineSubtotal * 0.05 * 100) / 100;
      const lineTotal = Math.round((entry.lineSubtotal + lineFee) * 100) / 100;
      const bId = crypto.randomUUID();
      const bRec: BookingRecord = {
        _id: bId,
        booking_reference: generateBookingRef(),
        order_id: orderId,
        customer_id: customer._id,
        customer_name: customer.full_name,
        customer_phone: customer.phone,
        merchant_id: entry.svc.merchant_id,
        merchant_name: entry.merchant?.business_name || '',
        service_id: entry.svc._id,
        service_title: entry.svc.title,
        quantity: entry.qty,
        unit_price: entry.svc.price,
        total_amount: lineTotal,
        currency: 'INR',
        appointment_date: entry.dateStr,
        appointment_time: entry.timeSlot,
        instructions: entry.instructions,
        location: {
          address: location.address,
          landmark: location.landmark,
          directions: location.directions,
          coordinates: location.coordinates,
        },
        location_assistance_status: location.assistance_status,
        clarified_location: '',
        payment_status: paymentStatus,
        payment_mode: paymentDoc.mode,
        booking_status: 'pending',
        created_at: now,
        updated_at: now,
      };
      store.bookings.push(bRec);
      store.appointments.push({
        _id: crypto.randomUUID(),
        booking_id: bId,
        merchant_id: entry.svc.merchant_id,
        service_id: entry.svc._id,
        customer_id: customer._id,
        appointment_date: entry.dateStr,
        appointment_time: entry.timeSlot,
        status: 'pending',
        created_at: now,
        updated_at: now,
      });
      if (entry.merchant?.user_id) {
        const callNote = location.assistance_status === 'Call Requested' ? ' Location call requested.' : '';
        pushLocalNotification(
          store,
          entry.merchant.user_id,
          'New Booking Request',
          `${bRec.booking_reference} for ${entry.svc.title} on ${entry.dateStr} at ${entry.timeSlot}.${callNote}`,
          'booking',
          bId,
        );
      }
      createdBookings.push(sanitizeBooking(bRec as never, true));
    }

    writeLocalDb(store);
    res.status(201).json({message: 'Booking confirmed successfully.', bookings: createdBookings});
  });

  app.get('/api/bookings/mine', requireRole('customer'), async (req: AuthedRequest, res: Response) => {
    if (mongoDb) {
      const docs = await mongoDb
        .collection('bookings')
        .find({customer_id: new ObjectId(req.auth!.sub)})
        .sort({created_at: -1})
        .toArray();
      const bIds = docs.map((d) => d._id);
      const rDocs = bIds.length
        ? await mongoDb.collection('reviews').find({booking_id: {$in: bIds}}).toArray()
        : [];
      const rMap = new Map(rDocs.map((r) => [String(r.booking_id), sanitizeReview(r as never)]));
      const bookings = docs.map((d) => ({
        ...sanitizeBooking(d as never, true),
        review: rMap.get(String(d._id)) || null,
      }));
      res.json({bookings});
      return;
    }

    const store = readLocalDb();
    const rMap = new Map(store.reviews.map((r) => [r.booking_id, sanitizeReview(r as never)]));
    const bookings = store.bookings
      .filter((b) => b.customer_id === req.auth!.sub)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((b) => ({
        ...sanitizeBooking(b as never, true),
        review: rMap.get(b._id) || null,
      }));
    res.json({bookings});
  });

  app.get('/api/bookings/merchant', requireRole('merchant'), async (req: AuthedRequest, res: Response) => {
    if (mongoDb) {
      const userOid = new ObjectId(req.auth!.sub);
      const merchant = await mongoDb.collection('merchants').findOne({user_id: userOid});
      if (!merchant) {
        res.status(404).json({error: 'Merchant profile not found.'});
        return;
      }
      const docs = await mongoDb
        .collection('bookings')
        .find({merchant_id: merchant._id})
        .sort({created_at: -1})
        .toArray();
      const bookings = docs.map((d) => sanitizeBooking(d as never, true));
      const revenue = bookings
        .filter(
          (b) =>
            (b.booking_status === 'confirmed' || b.booking_status === 'in_progress' || b.booking_status === 'completed') &&
            b.currency === 'INR' &&
            !b.currency_review_required,
        )
        .reduce((acc, b) => acc + b.total_amount, 0);
      res.json({
        bookings,
        stats: {
          total_bookings: bookings.length,
          pending_bookings: bookings.filter((b) => b.booking_status === 'pending').length,
          completed_bookings: bookings.filter((b) => b.booking_status === 'completed').length,
          call_requests: bookings.filter((b) => b.location_assistance_status === 'Call Requested').length,
          revenue: Math.round(revenue * 100) / 100,
        },
      });
      return;
    }

    const store = readLocalDb();
    const merchant = store.merchants.find((m) => m.user_id === req.auth!.sub);
    if (!merchant) {
      res.status(404).json({error: 'Merchant profile not found.'});
      return;
    }
    const bookings = store.bookings
      .filter((b) => b.merchant_id === merchant._id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((b) => sanitizeBooking(b as never, true));
    const revenue = bookings
      .filter(
        (b) =>
          (b.booking_status === 'confirmed' || b.booking_status === 'in_progress' || b.booking_status === 'completed') &&
          b.currency === 'INR' &&
          !b.currency_review_required,
      )
      .reduce((acc, b) => acc + b.total_amount, 0);
    res.json({
      bookings,
      stats: {
        total_bookings: bookings.length,
        pending_bookings: bookings.filter((b) => b.booking_status === 'pending').length,
        completed_bookings: bookings.filter((b) => b.booking_status === 'completed').length,
        call_requests: bookings.filter((b) => b.location_assistance_status === 'Call Requested').length,
        revenue: Math.round(revenue * 100) / 100,
      },
    });
  });

  app.patch('/api/bookings/:id/status', requireRole('merchant'), async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const body = (req.body || {}) as Record<string, unknown>;
    const nextStatus = cleanText(body.status, 30).toLowerCase();

    if (mongoDb) {
      let bOid: ObjectId;
      try {
        bOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid booking identifier.'});
        return;
      }
      const userOid = new ObjectId(req.auth!.sub);
      const merchant = await mongoDb.collection('merchants').findOne({user_id: userOid});
      if (!merchant) {
        res.status(404).json({error: 'Merchant profile not found.'});
        return;
      }
      const booking = await mongoDb.collection('bookings').findOne({_id: bOid});
      if (!booking) {
        res.status(404).json({error: 'Booking not found.'});
        return;
      }
      if (String(booking.merchant_id) !== String(merchant._id)) {
        res.status(403).json({error: 'You can only manage bookings assigned to your business.'});
        return;
      }
      const currentStatus = String(booking.booking_status || 'pending');
      if (!VALID_BOOKING_TRANSITIONS[currentStatus]?.has(nextStatus)) {
        res.status(400).json({error: `Cannot transition booking from '${currentStatus}' to '${nextStatus}'.`});
        return;
      }
      const now = new Date().toISOString();
      await mongoDb.collection('bookings').updateOne({_id: bOid}, {$set: {booking_status: nextStatus, updated_at: now}});
      await mongoDb.collection('appointments').updateOne({booking_id: bOid}, {$set: {status: nextStatus, updated_at: now}});
      await createMongoNotification(
        mongoDb,
        booking.customer_id,
        'Booking Status Updated',
        `Booking ${booking.booking_reference} (${booking.service_title}) is now ${nextStatus.replace('_', ' ')}.`,
        'booking',
        bOid,
      );
      const updated = await mongoDb.collection('bookings').findOne({_id: bOid});
      res.json({
        message: `Booking marked as ${nextStatus}.`,
        booking: sanitizeBooking(updated as never, true),
      });
      return;
    }

    const store = readLocalDb();
    const merchant = store.merchants.find((m) => m.user_id === req.auth!.sub);
    if (!merchant) {
      res.status(404).json({error: 'Merchant profile not found.'});
      return;
    }
    const booking = store.bookings.find((b) => b._id === id);
    if (!booking) {
      res.status(404).json({error: 'Booking not found.'});
      return;
    }
    if (booking.merchant_id !== merchant._id) {
      res.status(403).json({error: 'You can only manage bookings assigned to your business.'});
      return;
    }
    if (!VALID_BOOKING_TRANSITIONS[booking.booking_status]?.has(nextStatus)) {
      res.status(400).json({
        error: `Cannot transition booking from '${booking.booking_status}' to '${nextStatus}'.`,
      });
      return;
    }
    const now = new Date().toISOString();
    booking.booking_status = nextStatus;
    booking.updated_at = now;
    const appt = store.appointments.find((a) => a.booking_id === booking._id);
    if (appt) {
      appt.status = nextStatus;
      appt.updated_at = now;
    }
    pushLocalNotification(
      store,
      booking.customer_id,
      'Booking Status Updated',
      `Booking ${booking.booking_reference} (${booking.service_title}) is now ${nextStatus.replace('_', ' ')}.`,
      'booking',
      booking._id,
    );
    writeLocalDb(store);
    res.json({
      message: `Booking marked as ${nextStatus}.`,
      booking: sanitizeBooking(booking as never, true),
    });
  });

  app.patch('/api/bookings/:id/location-assistance', requireRole('merchant'), async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const body = (req.body || {}) as Record<string, unknown>;
    const status = cleanText(body.location_assistance_status, 40);
    const clarified = cleanText(body.clarified_location, 260);
    if (!LOCATION_ASSISTANCE_STATUSES.has(status)) {
      res.status(400).json({error: 'Invalid location assistance status.'});
      return;
    }

    if (mongoDb) {
      let bOid: ObjectId;
      try {
        bOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid booking identifier.'});
        return;
      }
      const userOid = new ObjectId(req.auth!.sub);
      const merchant = await mongoDb.collection('merchants').findOne({user_id: userOid});
      if (!merchant) {
        res.status(404).json({error: 'Merchant profile not found.'});
        return;
      }
      const booking = await mongoDb.collection('bookings').findOne({_id: bOid});
      if (!booking) {
        res.status(404).json({error: 'Booking not found.'});
        return;
      }
      if (String(booking.merchant_id) !== String(merchant._id)) {
        res.status(403).json({error: 'Access denied for this booking.'});
        return;
      }
      const updateFields: Record<string, string> = {
        location_assistance_status: status,
        updated_at: new Date().toISOString(),
      };
      if ('clarified_location' in body) updateFields.clarified_location = clarified;
      await mongoDb.collection('bookings').updateOne({_id: bOid}, {$set: updateFields});
      const noteSuffix = clarified ? ` Note: ${clarified}` : '';
      await createMongoNotification(
        mongoDb,
        booking.customer_id,
        'Location Assistance Update',
        `Location status for ${booking.booking_reference} updated to ${status}.${noteSuffix}`,
        'location',
        bOid,
      );
      const updated = await mongoDb.collection('bookings').findOne({_id: bOid});
      res.json({message: 'Location assistance updated.', booking: sanitizeBooking(updated as never, true)});
      return;
    }

    const store = readLocalDb();
    const merchant = store.merchants.find((m) => m.user_id === req.auth!.sub);
    if (!merchant) {
      res.status(404).json({error: 'Merchant profile not found.'});
      return;
    }
    const booking = store.bookings.find((b) => b._id === id);
    if (!booking) {
      res.status(404).json({error: 'Booking not found.'});
      return;
    }
    if (booking.merchant_id !== merchant._id) {
      res.status(403).json({error: 'Access denied for this booking.'});
      return;
    }
    booking.location_assistance_status = status;
    if ('clarified_location' in body) booking.clarified_location = clarified;
    booking.updated_at = new Date().toISOString();
    const noteSuffix = clarified ? ` Note: ${clarified}` : '';
    pushLocalNotification(
      store,
      booking.customer_id,
      'Location Assistance Update',
      `Location status for ${booking.booking_reference} updated to ${status}.${noteSuffix}`,
      'location',
      booking._id,
    );
    writeLocalDb(store);
    res.json({message: 'Location assistance updated.', booking: sanitizeBooking(booking as never, true)});
  });

  app.post('/api/bookings/:id/request-call', requireRole('customer'), async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (mongoDb) {
      let bOid: ObjectId;
      try {
        bOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid booking identifier.'});
        return;
      }
      const booking = await mongoDb.collection('bookings').findOne({_id: bOid});
      if (!booking) {
        res.status(404).json({error: 'Booking not found.'});
        return;
      }
      if (String(booking.customer_id) !== req.auth!.sub) {
        res.status(403).json({error: 'You can only request assistance for your own bookings.'});
        return;
      }
      await mongoDb
        .collection('bookings')
        .updateOne({_id: bOid}, {$set: {location_assistance_status: 'Call Requested', updated_at: new Date().toISOString()}});
      const mDoc = await mongoDb.collection('merchants').findOne({_id: booking.merchant_id});
      if (mDoc?.user_id) {
        await createMongoNotification(
          mongoDb,
          mDoc.user_id,
          'Location Call Requested',
          `${booking.customer_name || 'Customer'} requested a call for ${booking.booking_reference}.`,
          'location',
          bOid,
        );
      }
      const updated = await mongoDb.collection('bookings').findOne({_id: bOid});
      res.json({
        message: 'Call request sent to your assigned merchant.',
        booking: sanitizeBooking(updated as never, true),
      });
      return;
    }

    const store = readLocalDb();
    const booking = store.bookings.find((b) => b._id === id);
    if (!booking) {
      res.status(404).json({error: 'Booking not found.'});
      return;
    }
    if (booking.customer_id !== req.auth!.sub) {
      res.status(403).json({error: 'You can only request assistance for your own bookings.'});
      return;
    }
    booking.location_assistance_status = 'Call Requested';
    booking.updated_at = new Date().toISOString();
    const m = store.merchants.find((item) => item._id === booking.merchant_id);
    if (m?.user_id) {
      pushLocalNotification(
        store,
        m.user_id,
        'Location Call Requested',
        `${booking.customer_name || 'Customer'} requested a call for ${booking.booking_reference}.`,
        'location',
        booking._id,
      );
    }
    writeLocalDb(store);
    res.json({
      message: 'Call request sent to your assigned merchant.',
      booking: sanitizeBooking(booking as never, true),
    });
  });

  // --- Phase 4: Favourites, Reviews, Notifications, Reports & Gemini AI Service Assistant ---

  app.get('/api/favourites', requireRole('customer'), async (req: AuthedRequest, res: Response) => {
    if (mongoDb) {
      const custOid = new ObjectId(req.auth!.sub);
      const [favDocs, mDocs, cDocs] = await Promise.all([
        mongoDb.collection('favourites').find({customer_id: custOid}).sort({created_at: -1}).toArray(),
        mongoDb.collection('merchants').find().toArray(),
        mongoDb.collection('categories').find().toArray(),
      ]);
      const merchantMap = new Map(mDocs.map((m) => [String(m._id), m as never]));
      const catMap = new Map(cDocs.map((c) => [String(c.slug), c as never]));
      const favourites = [];
      const service_ids = [];
      for (const fav of favDocs) {
        const svc = await mongoDb.collection('services').findOne({_id: fav.service_id, is_active: true});
        if (!svc) continue;
        service_ids.push(String(svc._id));
        favourites.push(
          sanitizeService(
            svc as never,
            merchantMap.get(String(svc.merchant_id || '')) || null,
            catMap.get(String(svc.category_slug || '')) || null,
          ),
        );
      }
      res.json({favourites, service_ids});
      return;
    }

    const store = readLocalDb();
    const merchantMap = new Map(store.merchants.map((m) => [m._id, m as never]));
    const catMap = new Map(store.categories.map((c) => [c.slug, c as never]));
    const favs = store.favourites
      .filter((f) => f.customer_id === req.auth!.sub)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const favourites = [];
    const service_ids = [];
    for (const f of favs) {
      const svc = store.services.find((s) => s._id === f.service_id && s.is_active);
      if (!svc) continue;
      service_ids.push(svc._id);
      favourites.push(
        sanitizeService(svc as never, merchantMap.get(svc.merchant_id) || null, catMap.get(svc.category_slug) || null),
      );
    }
    res.json({favourites, service_ids});
  });

  app.post('/api/favourites', requireRole('customer'), async (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const serviceId = cleanText(body.service_id, 60);
    if (!serviceId) {
      res.status(400).json({error: 'service_id is required.'});
      return;
    }
    const now = new Date().toISOString();

    if (mongoDb) {
      let sOid: ObjectId;
      try {
        sOid = new ObjectId(serviceId);
      } catch {
        res.status(400).json({error: 'Invalid service identifier.'});
        return;
      }
      const svc = await mongoDb.collection('services').findOne({_id: sOid, is_active: true});
      if (!svc) {
        res.status(404).json({error: 'Service not found or inactive.'});
        return;
      }
      const custOid = new ObjectId(req.auth!.sub);
      await mongoDb
        .collection('favourites')
        .updateOne({customer_id: custOid, service_id: sOid}, {$setOnInsert: {created_at: now}}, {upsert: true});
      const all = await mongoDb.collection('favourites').find({customer_id: custOid}).toArray();
      res.status(201).json({
        message: 'Service saved to favourites.',
        service_ids: all.map((f) => String(f.service_id)),
      });
      return;
    }

    const store = readLocalDb();
    const svc = store.services.find((s) => s._id === serviceId && s.is_active);
    if (!svc) {
      res.status(404).json({error: 'Service not found or inactive.'});
      return;
    }
    if (!store.favourites.some((f) => f.customer_id === req.auth!.sub && f.service_id === serviceId)) {
      store.favourites.push({
        _id: crypto.randomUUID(),
        customer_id: req.auth!.sub,
        service_id: serviceId,
        created_at: now,
      });
      writeLocalDb(store);
    }
    res.status(201).json({
      message: 'Service saved to favourites.',
      service_ids: store.favourites.filter((f) => f.customer_id === req.auth!.sub).map((f) => f.service_id),
    });
  });

  app.delete('/api/favourites/:service_id', requireRole('customer'), async (req: AuthedRequest, res: Response) => {
    const serviceId = String(req.params.service_id || '');
    if (mongoDb) {
      let sOid: ObjectId;
      try {
        sOid = new ObjectId(serviceId);
      } catch {
        res.status(400).json({error: 'Invalid service identifier.'});
        return;
      }
      const custOid = new ObjectId(req.auth!.sub);
      await mongoDb.collection('favourites').deleteOne({customer_id: custOid, service_id: sOid});
      const all = await mongoDb.collection('favourites').find({customer_id: custOid}).toArray();
      res.json({
        message: 'Service removed from favourites.',
        service_ids: all.map((f) => String(f.service_id)),
      });
      return;
    }

    const store = readLocalDb();
    store.favourites = store.favourites.filter((f) => !(f.customer_id === req.auth!.sub && f.service_id === serviceId));
    writeLocalDb(store);
    res.json({
      message: 'Service removed from favourites.',
      service_ids: store.favourites.filter((f) => f.customer_id === req.auth!.sub).map((f) => f.service_id),
    });
  });

  app.get('/api/reviews', async (req: Request, res: Response) => {
    const serviceId = cleanText(req.query.service_id, 60);
    if (!serviceId) {
      res.status(400).json({error: 'service_id query parameter is required.'});
      return;
    }
    if (mongoDb) {
      let sOid: ObjectId;
      try {
        sOid = new ObjectId(serviceId);
      } catch {
        res.status(400).json({error: 'Invalid service identifier.'});
        return;
      }
      const docs = await mongoDb.collection('reviews').find({service_id: sOid}).sort({created_at: -1}).limit(50).toArray();
      res.json({reviews: docs.map((d) => sanitizeReview(d as never))});
      return;
    }

    const store = readLocalDb();
    const reviews = store.reviews
      .filter((r) => r.service_id === serviceId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 50)
      .map((r) => sanitizeReview(r as never));
    res.json({reviews});
  });

  app.get('/api/reviews/merchant', requireRole('merchant'), async (req: AuthedRequest, res: Response) => {
    if (mongoDb) {
      const m = await mongoDb.collection('merchants').findOne({user_id: new ObjectId(req.auth!.sub)});
      if (!m) {
        res.status(404).json({error: 'Merchant profile not found.'});
        return;
      }
      const docs = await mongoDb.collection('reviews').find({merchant_id: m._id}).sort({created_at: -1}).limit(50).toArray();
      const reviews = docs.map((d) => sanitizeReview(d as never));
      const ratingAvg = reviews.length
        ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 100) / 100
        : 0;
      res.json({reviews, rating_avg: ratingAvg, review_count: reviews.length});
      return;
    }

    const store = readLocalDb();
    const m = store.merchants.find((item) => item.user_id === req.auth!.sub);
    if (!m) {
      res.status(404).json({error: 'Merchant profile not found.'});
      return;
    }
    const reviews = store.reviews
      .filter((r) => r.merchant_id === m._id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 50)
      .map((r) => sanitizeReview(r as never));
    const ratingAvg = reviews.length
      ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 100) / 100
      : 0;
    res.json({reviews, rating_avg: ratingAvg, review_count: reviews.length});
  });

  app.post('/api/reviews', requireRole('customer'), async (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const bookingId = cleanText(body.booking_id, 60);
    const comment = cleanText(body.comment, 600);
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({error: 'Rating must be a whole number from 1 to 5.'});
      return;
    }
    if (comment.length < 5) {
      res.status(400).json({error: 'Review comment must be at least 5 characters.'});
      return;
    }
    const now = new Date().toISOString();

    if (mongoDb) {
      let bOid: ObjectId;
      try {
        bOid = new ObjectId(bookingId);
      } catch {
        res.status(400).json({error: 'Invalid booking identifier.'});
        return;
      }
      const booking = await mongoDb.collection('bookings').findOne({_id: bOid});
      if (!booking) {
        res.status(404).json({error: 'Booking not found.'});
        return;
      }
      if (String(booking.customer_id) !== req.auth!.sub) {
        res.status(403).json({error: 'You can only review your own bookings.'});
        return;
      }
      if (booking.booking_status !== 'completed') {
        res.status(400).json({error: 'You can only review a completed booking.'});
        return;
      }
      if (await mongoDb.collection('reviews').findOne({booking_id: bOid})) {
        res.status(409).json({error: 'You have already submitted a review for this booking.'});
        return;
      }
      const revDoc = {
        booking_id: bOid,
        service_id: booking.service_id,
        service_title: String(booking.service_title || ''),
        merchant_id: booking.merchant_id,
        customer_id: new ObjectId(req.auth!.sub),
        customer_name: String(booking.customer_name || 'Customer'),
        rating,
        comment,
        created_at: now,
      };
      const ins = await mongoDb.collection('reviews').insertOne(revDoc);
      const svcReviews = await mongoDb.collection('reviews').find({service_id: booking.service_id}).toArray();
      const reviewCount = svcReviews.length;
      const ratingAvg = reviewCount
        ? Math.round((svcReviews.reduce((s, r) => s + Number(r.rating || 5), 0) / reviewCount) * 100) / 100
        : 0;
      await mongoDb
        .collection('services')
        .updateOne({_id: booking.service_id}, {$set: {rating_avg: ratingAvg, review_count: reviewCount, updated_at: now}});
      const mDoc = await mongoDb.collection('merchants').findOne({_id: booking.merchant_id});
      if (mDoc?.user_id) {
        await createMongoNotification(
          mongoDb,
          mDoc.user_id,
          'New Customer Review',
          `${booking.customer_name || 'A customer'} rated ${booking.service_title} ${rating}/5.`,
          'review',
          bOid,
        );
      }
      res.status(201).json({
        message: 'Review submitted successfully.',
        review: sanitizeReview({_id: ins.insertedId, ...revDoc}),
        rating_avg: ratingAvg,
        review_count: reviewCount,
      });
      return;
    }

    const store = readLocalDb();
    const booking = store.bookings.find((b) => b._id === bookingId);
    if (!booking) {
      res.status(404).json({error: 'Booking not found.'});
      return;
    }
    if (booking.customer_id !== req.auth!.sub) {
      res.status(403).json({error: 'You can only review your own bookings.'});
      return;
    }
    if (booking.booking_status !== 'completed') {
      res.status(400).json({error: 'You can only review a completed booking.'});
      return;
    }
    if (store.reviews.some((r) => r.booking_id === bookingId)) {
      res.status(409).json({error: 'You have already submitted a review for this booking.'});
      return;
    }
    const rev: ReviewRecord = {
      _id: crypto.randomUUID(),
      booking_id: booking._id,
      service_id: booking.service_id,
      service_title: booking.service_title,
      merchant_id: booking.merchant_id,
      customer_id: req.auth!.sub,
      customer_name: booking.customer_name || 'Customer',
      rating,
      comment,
      created_at: now,
    };
    store.reviews.push(rev);
    const svcReviews = store.reviews.filter((r) => r.service_id === booking.service_id);
    const reviewCount = svcReviews.length;
    const ratingAvg = reviewCount
      ? Math.round((svcReviews.reduce((s, r) => s + r.rating, 0) / reviewCount) * 100) / 100
      : 0;
    const svc = store.services.find((s) => s._id === booking.service_id);
    if (svc) {
      svc.rating_avg = ratingAvg;
      svc.review_count = reviewCount;
      svc.updated_at = now;
    }
    const m = store.merchants.find((item) => item._id === booking.merchant_id);
    if (m?.user_id) {
      pushLocalNotification(
        store,
        m.user_id,
        'New Customer Review',
        `${booking.customer_name || 'A customer'} rated ${booking.service_title} ${rating}/5.`,
        'review',
        booking._id,
      );
    }
    writeLocalDb(store);
    res.status(201).json({
      message: 'Review submitted successfully.',
      review: sanitizeReview(rev as never),
      rating_avg: ratingAvg,
      review_count: reviewCount,
    });
  });

  app.get('/api/notifications', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (mongoDb) {
      const userKey = req.auth!.sub;
      const matchIds: Array<string | ObjectId> = [userKey];
      try {
        matchIds.push(new ObjectId(userKey));
      } catch {
        // non-ObjectId key such as env-admin
      }
      const docs = await mongoDb
        .collection('notifications')
        .find({user_id: {$in: matchIds}})
        .sort({created_at: -1})
        .limit(50)
        .toArray();
      const notifications = docs.map((d) => sanitizeNotification(d as never));
      res.json({notifications, unread_count: notifications.filter((n) => !n.is_read).length});
      return;
    }

    const store = readLocalDb();
    const notifications = store.notifications
      .filter((n) => n.user_id === req.auth!.sub)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 50)
      .map((n) => sanitizeNotification(n as never));
    res.json({notifications, unread_count: notifications.filter((n) => !n.is_read).length});
  });

  app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (mongoDb) {
      let nOid: ObjectId;
      try {
        nOid = new ObjectId(id);
      } catch {
        res.status(400).json({error: 'Invalid notification identifier.'});
        return;
      }
      const doc = await mongoDb.collection('notifications').findOne({_id: nOid});
      if (!doc) {
        res.status(404).json({error: 'Notification not found.'});
        return;
      }
      if (String(doc.user_id) !== req.auth!.sub) {
        res.status(403).json({error: 'Access denied.'});
        return;
      }
      await mongoDb.collection('notifications').updateOne({_id: nOid}, {$set: {is_read: true}});
      const updated = await mongoDb.collection('notifications').findOne({_id: nOid});
      res.json({notification: sanitizeNotification(updated as never)});
      return;
    }

    const store = readLocalDb();
    const doc = store.notifications.find((n) => n._id === id);
    if (!doc) {
      res.status(404).json({error: 'Notification not found.'});
      return;
    }
    if (doc.user_id !== req.auth!.sub) {
      res.status(403).json({error: 'Access denied.'});
      return;
    }
    doc.is_read = true;
    writeLocalDb(store);
    res.json({notification: sanitizeNotification(doc as never)});
  });

  app.post('/api/notifications/read-all', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (mongoDb) {
      const userKey = req.auth!.sub;
      const matchIds: Array<string | ObjectId> = [userKey];
      try {
        matchIds.push(new ObjectId(userKey));
      } catch {
        // ignore
      }
      await mongoDb
        .collection('notifications')
        .updateMany({user_id: {$in: matchIds}, is_read: false}, {$set: {is_read: true}});
      res.json({message: 'All notifications marked as read.'});
      return;
    }

    const store = readLocalDb();
    store.notifications.forEach((n) => {
      if (n.user_id === req.auth!.sub) n.is_read = true;
    });
    writeLocalDb(store);
    res.json({message: 'All notifications marked as read.'});
  });

  app.post('/api/reports', requireRole('customer', 'merchant'), async (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const serviceId = cleanText(body.service_id, 60);
    const reason = cleanText(body.reason, 400);
    if (reason.length < 5) {
      res.status(400).json({error: 'Please provide a clear reason (at least 5 characters).'});
      return;
    }
    const now = new Date().toISOString();

    if (mongoDb) {
      let sOid: ObjectId;
      try {
        sOid = new ObjectId(serviceId);
      } catch {
        res.status(400).json({error: 'Invalid service identifier.'});
        return;
      }
      const svc = await mongoDb.collection('services').findOne({_id: sOid});
      if (!svc) {
        res.status(404).json({error: 'Service listing not found.'});
        return;
      }
      const reporter = await mongoDb.collection('users').findOne({_id: new ObjectId(req.auth!.sub)});
      const repDoc = {
        service_id: sOid,
        service_title: String(svc.title || ''),
        reporter_id: new ObjectId(req.auth!.sub),
        reporter_name: String(reporter?.full_name || 'User'),
        reason,
        status: 'open',
        admin_note: '',
        created_at: now,
        updated_at: now,
      };
      const ins = await mongoDb.collection('reports').insertOne(repDoc);
      res.status(201).json({
        message: 'Listing report submitted for administrator review.',
        report: sanitizeReport({_id: ins.insertedId, ...repDoc}, svc as never),
      });
      return;
    }

    const store = readLocalDb();
    const svc = store.services.find((s) => s._id === serviceId);
    if (!svc) {
      res.status(404).json({error: 'Service listing not found.'});
      return;
    }
    const reporter = store.users.find((u) => u._id === req.auth!.sub);
    const rep: ReportRecord = {
      _id: crypto.randomUUID(),
      service_id: svc._id,
      service_title: svc.title,
      reporter_id: req.auth!.sub,
      reporter_name: reporter?.full_name || 'User',
      reason,
      status: 'open',
      admin_note: '',
      created_at: now,
      updated_at: now,
    };
    store.reports.push(rep);
    writeLocalDb(store);
    res.status(201).json({
      message: 'Listing report submitted for administrator review.',
      report: sanitizeReport(rep as never, svc as never),
    });
  });

  app.post('/api/assistant/recommend', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const prompt = cleanText(body.prompt, 400);
    if (prompt.length < 3) {
      res.status(400).json({error: 'Please enter at least 3 characters describing the service you need.'});
      return;
    }

    let activeServices: ReturnType<typeof sanitizeService>[] = [];
    if (mongoDb) {
      const [sDocs, mDocs, cDocs] = await Promise.all([
        mongoDb.collection('services').find({is_active: true, price_review_required: {$ne: true}}).limit(40).toArray(),
        mongoDb.collection('merchants').find().toArray(),
        mongoDb.collection('categories').find().toArray(),
      ]);
      const merchantMap = new Map(mDocs.map((m) => [String(m._id), m as never]));
      const catMap = new Map(cDocs.map((c) => [String(c.slug), c as never]));
      activeServices = sDocs.map((s) =>
        sanitizeService(
          s as never,
          merchantMap.get(String(s.merchant_id || '')) || null,
          catMap.get(String(s.category_slug || '')) || null,
        ),
      );
    } else {
      const store = readLocalDb();
      const merchantMap = new Map(store.merchants.map((m) => [m._id, m as never]));
      const catMap = new Map(store.categories.map((c) => [c.slug, c as never]));
      activeServices = store.services
        .filter((s) => s.is_active && !s.price_review_required)
        .slice(0, 40)
        .map((s) =>
          sanitizeService(
            s as never,
            merchantMap.get(s.merchant_id) || null,
            catMap.get(s.category_slug) || null,
          ),
        );
    }

    const keywordMatch = () => {
      const tokens = prompt
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 3);
      const scored = activeServices
        .map((svc) => {
          const hay = `${svc.title} ${svc.category_name} ${svc.short_description} ${svc.description} ${svc.service_area}`.toLowerCase();
          const score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
          return {score, svc};
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score || b.svc.rating_avg - a.svc.rating_avg)
        .slice(0, 3)
        .map((item) => item.svc);
      if (scored.length) return scored;
      return [...activeServices].sort((a, b) => b.rating_avg - a.rating_avg).slice(0, 3);
    };

    if (!GEMINI_API_KEY) {
      const matched = keywordMatch();
      res.json({
        mode: 'catalog-match',
        gemini_configured: false,
        notice: 'Running in catalog keyword matching mode because GEMINI_API_KEY is not configured in environment secrets.',
        reply: matched.length
          ? `Found ${matched.length} active service(s) matching your request.`
          : 'No active services are currently listed.',
        recommended_services: matched,
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey: GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const catalogSummary = activeServices.map((s) => ({
        id: s.id,
        title: s.title,
        category: s.category_name,
        price: s.price,
        area: s.service_area,
        summary: s.short_description,
      }));
      const generateWithRetry = async () => {
        const delays = [0, 700];
        let lastErr: unknown = null;
        for (let i = 0; i < delays.length; i++) {
          if (delays[i] > 0) {
            await new Promise((r) => setTimeout(r, delays[i]));
          }
          try {
            return await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: `User request: ${prompt}\n\nAvailable catalog:\n${JSON.stringify(catalogSummary)}`,
              config: {
                systemInstruction:
                  'You are the SERVORA Service Finder Assistant. Recommend up to 3 active services from the provided catalog JSON that best address the user request.',
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    reply: {
                      type: Type.STRING,
                      description: 'Helpful 1-2 sentence explanation recommending the selected services.',
                    },
                    service_ids: {
                      type: Type.ARRAY,
                      items: {type: Type.STRING},
                      description: 'IDs of up to 3 matching services from the catalog.',
                    },
                  },
                },
              },
            });
          } catch (err) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            if (!msg.includes('503') && !msg.includes('UNAVAILABLE')) {
              throw err;
            }
          }
        }
        throw lastErr;
      };
      const response = await generateWithRetry();
      const parsed = JSON.parse((response.text ?? '{}').trim()) as {reply?: string; service_ids?: string[]};
      const idSet = new Set(Array.isArray(parsed.service_ids) ? parsed.service_ids : []);
      let recommended = activeServices.filter((s) => idSet.has(s.id)).slice(0, 3);
      if (!recommended.length) recommended = keywordMatch();
      res.json({
        mode: 'gemini',
        gemini_configured: true,
        reply: cleanText(parsed.reply, 500) || 'Here are the best matching services for your request.',
        recommended_services: recommended,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini assistant request failed.';
      res.status(502).json({error: `Gemini assistant error: ${message}`});
    }
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({error: 'Requested API endpoint was not found.'});
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SERVORA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
