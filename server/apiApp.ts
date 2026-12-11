import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Express, NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT
);

function resolveProjectRoot(): string {
  const candidates = [process.cwd(), path.resolve(__dirname, '..')];
  for (const dir of candidates) {
    if (fs.existsSync(path.resolve(dir, 'firebase-applet-config.json'))) {
      return dir;
    }
  }
  return process.cwd();
}

const ROOT_DIR = resolveProjectRoot();
const DATA_DIR = IS_SERVERLESS
  ? path.resolve(os.tmpdir(), 'dss-portal-data')
  : path.resolve(ROOT_DIR, '.data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const AUTH_STORE_PATH = path.resolve(DATA_DIR, 'admin-auth.json');
const CMS_STORE_PATH = path.resolve(DATA_DIR, 'cms-state.json');
const PORTAL_STORE_PATH = path.resolve(DATA_DIR, 'portal-state.json');
const SAFE_UPLOAD_FILENAME_REGEX = /^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/;
const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;

const BOOTSTRAPPED_ADMIN_EMAIL = 'safix532@gmail.com';
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function isProtectedAdminUsername(username: string): boolean {
  const lower = username.trim().toLowerCase();
  return lower === 'safix' || lower === BOOTSTRAPPED_ADMIN_EMAIL;
}

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const ADMIN_COOKIE_NAME = 'dss_admin_session';

interface AdminAccountEntry {
  username: string;
  passwordHash: string;
  salt: string;
  updatedAt: string;
}

interface StoredAdminAuthStore {
  accounts: AdminAccountEntry[];
  tokenVersion: number;
  disableEnvBootstrap?: boolean;
  updatedAt: string;
}

interface LegacyStoredAdminCredential {
  username: string;
  passwordHash: string;
  salt: string;
  tokenVersion: number;
  updatedAt: string;
}

interface ServerCmsState {
  siteContent?: Record<string, unknown>;
  services?: Record<string, unknown>[];
  offices?: Record<string, unknown>[];
  notices?: Record<string, unknown>[];
  statistics?: Record<string, unknown>[];
  updatedAt: string;
}

interface ServerApplicationFormDetails {
  fatherName: string;
  motherName: string;
  spouseName?: string;
  dateOfBirth: string;
  ageYears?: number;
  gender: 'male' | 'female' | 'other';
  religion: 'islam' | 'hindu' | 'buddhist' | 'christian' | 'other';
  maritalStatus: 'unmarried' | 'married' | 'widowed' | 'divorced' | 'destitute';
  identityType: 'nid' | 'birth_reg';
  nidOrBirthReg: string;
  mobileNumber: string;
  email?: string;
  nomineeName?: string;
  nomineeRelation?: string;
  upazilaThana: string;
  unionWard: string;
  villageHouse: string;
  postOfficeCode?: string;
  sameAsPresent: boolean;
  permanentAddress: string;
  occupation: string;
  monthlyIncome: number;
  familyMembers: number;
  housingLandStatus: 'own' | 'rented' | 'khas' | 'landless';
  otherGovtAllowance: boolean;
  disabilityCardNo?: string;
  paymentMethod: 'bkash' | 'nagad' | 'rocket' | 'upay' | 'bank';
  accountNumber: string;
  bankNameBranch?: string;
  nidDocName?: string;
  photoDocName?: string;
  supportingDocName?: string;
  declarationAccepted: boolean;
}

interface ServerApplicationRecord {
  applicationId: string;
  trackingCode: string;
  applicantUid: string;
  serviceId: string;
  officeId: string;
  applicantName: string;
  division: string;
  district: string;
  status: 'submitted' | 'under_review' | 'approved' | 'rejected';
  remarks: string;
  submittedDateLabel: string;
  formDetails?: ServerApplicationFormDetails;
  createdAt: string;
  updatedAt: string;
}

interface ServerComplaintRecord {
  complaintId: string;
  citizenUid: string;
  officeId: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  createdDateLabel: string;
  createdAt: string;
  updatedAt: string;
}

interface ServerDocumentRecord {
  documentId: string;
  ownerUid: string;
  applicationId: string;
  docType: 'nid_copy' | 'birth_cert' | 'income_cert' | 'medical_cert' | 'photo';
  fileName: string;
  verifiedStatus: 'pending' | 'verified' | 'rejected';
  uploadedDateLabel: string;
  createdAt: string;
  updatedAt: string;
}

interface ServerContactInquiry {
  inquiryId: string;
  name: string;
  email: string;
  message: string;
  createdAt: string;
}

interface ServerPortalState {
  applications: ServerApplicationRecord[];
  complaints: ServerComplaintRecord[];
  documents: ServerDocumentRecord[];
  contacts: ServerContactInquiry[];
  updatedAt: string;
}

interface AdminTokenPayload {
  sub: 'admin';
  username: string;
  ver: number;
  jti: string;
  iat: number;
  exp: number;
}

interface AuthResult {
  authorized: boolean;
  via: 'bearer' | 'firebase';
  username: string;
}

type PortalRole = 'citizen' | 'office_staff' | 'researcher' | 'central_admin';

interface PortalActor {
  uid: string;
  username: string;
  email?: string;
  role: PortalRole;
  officeId?: string;
  isAdmin: boolean;
  via: 'bearer' | 'firebase';
}

interface AuthedRequest extends Request {
  adminAuth?: AuthResult;
  portalActor?: PortalActor;
}

function readFirebaseConfig(): { projectId: string; databaseId: string } {
  const fallbackProjectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    'gen-lang-client-0827508615';
  const fallbackDatabaseId =
    process.env.FIRESTORE_DATABASE_ID ||
    'ai-studio-63259be1-2b75-496a-8c9d-debf142bca1f';
  const candidates = [
    path.resolve(ROOT_DIR, 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', '..', 'firebase-applet-config.json'),
  ];
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const raw = fs.readFileSync(candidate, 'utf8');
      const parsed = JSON.parse(raw) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        return {
          projectId: parsed.projectId.trim(),
          databaseId:
            typeof parsed.firestoreDatabaseId === 'string' &&
            parsed.firestoreDatabaseId.trim()
              ? parsed.firestoreDatabaseId.trim()
              : fallbackDatabaseId,
        };
      }
    } catch {
      // Try next candidate path
    }
  }
  return { projectId: fallbackProjectId, databaseId: fallbackDatabaseId };
}

const { projectId: FIREBASE_PROJECT_ID, databaseId: FIREBASE_DATABASE_ID } =
  readFirebaseConfig();

const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET ||
  crypto
    .createHmac('sha256', 'dss-portal-session-key')
    .update(`${FIREBASE_PROJECT_ID}:${process.env.ADMIN_PASSWORD || 'local-dev'}`)
    .digest('hex');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function ensureUploadsDir(): void {
  ensureDataDir();
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true, mode: 0o700 });
  }
}

function detectImageFormatFromBuffer(
  buf: Buffer
): { ext: 'png' | 'jpg' | 'webp' | 'gif'; mime: string } | null {
  if (buf.length < 12) return null;
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  const header6 = buf.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return { ext: 'gif', mime: 'image/gif' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function extToImageMime(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function isSafeImageUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed === '') return true;
  if (trimmed.length > 500) return false;
  return (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

function isValidEntityId(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[a-zA-Z0-9_-]{2,64}$/.test(raw);
}

function sanitizeMediaPayload(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  const cleanUrl = (v: unknown) => (isSafeImageUrl(v) ? v.trim() : '');
  const cleanStr = (v: unknown, max: number) =>
    typeof v === 'string' ? v.trim().slice(0, max) : '';

  const newsEvents = Array.isArray(m.newsEvents)
    ? m.newsEvents
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .slice(0, 50)
        .map((item, idx) => ({
          id: isValidEntityId(item.id) ? item.id : `news-${Date.now()}-${idx}`,
          date: cleanStr(item.date, 32),
          titleBn: cleanStr(item.titleBn, 200),
          titleEn: cleanStr(item.titleEn, 200),
          summaryBn: cleanStr(item.summaryBn, 600),
          summaryEn: cleanStr(item.summaryEn, 600),
          image: cleanUrl(item.image),
        }))
    : [];

  const galleryItems = Array.isArray(m.galleryItems)
    ? m.galleryItems
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .slice(0, 80)
        .map((item, idx) => ({
          id: isValidEntityId(item.id) ? item.id : `gal-${Date.now()}-${idx}`,
          image: cleanUrl(item.image),
          fit: item.fit === 'contain' ? 'contain' : 'cover',
          date: cleanStr(item.date, 32),
          tagBn: cleanStr(item.tagBn, 80),
          tagEn: cleanStr(item.tagEn, 80),
          titleBn: cleanStr(item.titleBn, 200),
          titleEn: cleanStr(item.titleEn, 200),
          captionBn: cleanStr(item.captionBn, 600),
          captionEn: cleanStr(item.captionEn, 600),
        }))
    : [];

  const noticeBanners = Array.isArray(m.noticeBanners)
    ? m.noticeBanners
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .slice(0, 30)
        .map((item, idx) => ({
          id: isValidEntityId(item.id) ? item.id : `banner-${Date.now()}-${idx}`,
          image: cleanUrl(item.image),
          altBn: cleanStr(item.altBn, 200),
          altEn: cleanStr(item.altEn, 200),
        }))
    : [];

  const leadershipOfficials = Array.isArray(m.leadershipOfficials)
    ? m.leadershipOfficials
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .slice(0, 20)
        .map((item, idx) => ({
          id: isValidEntityId(item.id) ? item.id : `leader-${Date.now()}-${idx}`,
          nameBn: cleanStr(item.nameBn, 200),
          nameEn: cleanStr(item.nameEn, 200),
          roleBn: cleanStr(item.roleBn, 200),
          roleEn: cleanStr(item.roleEn, 200),
          bioBn: cleanStr(item.bioBn, 600),
          bioEn: cleanStr(item.bioEn, 600),
          image: cleanUrl(item.image),
        }))
    : undefined;

  return {
    brandLogoUrl: cleanUrl(m.brandLogoUrl),
    heroImageUrl: cleanUrl(m.heroImageUrl),
    elderlyImageUrl: cleanUrl(m.elderlyImageUrl),
    digitalImageUrl: cleanUrl(m.digitalImageUrl),
    officerAvatarUrl: cleanUrl(m.officerAvatarUrl),
    newsEvents,
    galleryItems,
    noticeBanners,
    ...(leadershipOfficials !== undefined ? { leadershipOfficials } : {}),
  };
}

function readAdminStore(): StoredAdminAuthStore | null {
  try {
    if (!fs.existsSync(AUTH_STORE_PATH)) return null;
    const raw = fs.readFileSync(AUTH_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<
      StoredAdminAuthStore & LegacyStoredAdminCredential
    >;

    if (Array.isArray(parsed.accounts)) {
      const validAccounts = parsed.accounts.filter(
        (acc): acc is AdminAccountEntry =>
          Boolean(
            acc &&
              typeof acc.username === 'string' &&
              typeof acc.passwordHash === 'string' &&
              typeof acc.salt === 'string'
          )
      );
      if (validAccounts.length === 0 && parsed.disableEnvBootstrap !== true) {
        return null;
      }
      return {
        accounts: validAccounts,
        tokenVersion:
          typeof parsed.tokenVersion === 'number' ? parsed.tokenVersion : 1,
        disableEnvBootstrap: parsed.disableEnvBootstrap === true,
        updatedAt:
          typeof parsed.updatedAt === 'string'
            ? parsed.updatedAt
            : new Date().toISOString(),
      };
    }

    if (
      typeof parsed.username === 'string' &&
      typeof parsed.passwordHash === 'string' &&
      typeof parsed.salt === 'string'
    ) {
      const updatedAt =
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString();
      return {
        accounts: [
          {
            username: parsed.username,
            passwordHash: parsed.passwordHash,
            salt: parsed.salt,
            updatedAt,
          },
        ],
        tokenVersion:
          typeof parsed.tokenVersion === 'number' ? parsed.tokenVersion : 1,
        disableEnvBootstrap: true,
        updatedAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeAdminStore(data: StoredAdminAuthStore): void {
  ensureDataDir();
  const tmpPath = `${AUTH_STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  fs.renameSync(tmpPath, AUTH_STORE_PATH);
}

function listEffectiveAdminUsernames(stored: StoredAdminAuthStore | null): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  if (stored) {
    for (const acc of stored.accounts) {
      const lower = acc.username.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        names.push(acc.username);
      }
    }
  }
  if (isEnvConfigured() && !stored?.disableEnvBootstrap) {
    const envUser = getEnvUsername();
    if (!seen.has(envUser.toLowerCase())) {
      names.push(envUser);
    }
  }
  return names;
}

function readCmsStore(): ServerCmsState {
  try {
    if (!fs.existsSync(CMS_STORE_PATH)) {
      return { updatedAt: new Date(0).toISOString() };
    }
    const raw = fs.readFileSync(CMS_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as ServerCmsState;
    return parsed && typeof parsed === 'object'
      ? parsed
      : { updatedAt: new Date(0).toISOString() };
  } catch {
    return { updatedAt: new Date(0).toISOString() };
  }
}

function writeCmsStore(data: ServerCmsState): void {
  ensureDataDir();
  const tmpPath = `${CMS_STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  fs.renameSync(tmpPath, CMS_STORE_PATH);
}

function emptyPortalState(): ServerPortalState {
  return {
    applications: [],
    complaints: [],
    documents: [],
    contacts: [],
    updatedAt: new Date(0).toISOString(),
  };
}

function readPortalStore(): ServerPortalState {
  try {
    if (!fs.existsSync(PORTAL_STORE_PATH)) return emptyPortalState();
    const raw = fs.readFileSync(PORTAL_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerPortalState>;
    return {
      applications: Array.isArray(parsed.applications) ? parsed.applications : [],
      complaints: Array.isArray(parsed.complaints) ? parsed.complaints : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date(0).toISOString(),
    };
  } catch {
    return emptyPortalState();
  }
}

function writePortalStore(data: ServerPortalState): void {
  ensureDataDir();
  const tmpPath = `${PORTAL_STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  fs.renameSync(tmpPath, PORTAL_STORE_PATH);
}

function hashPasswordScrypt(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key.toString('hex'));
    });
  });
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

async function verifyScryptPassword(
  password: string,
  salt: string,
  expectedHashHex: string
): Promise<boolean> {
  const derivedHex = await hashPasswordScrypt(password, salt);
  const derivedBuf = Buffer.from(derivedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHashHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function isEnvConfigured(): boolean {
  return Boolean(
    process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0
  );
}

function getEnvUsername(): string {
  const envUser = process.env.ADMIN_USERNAME?.trim();
  return envUser && envUser.length > 0 ? envUser : 'admin';
}

function signAdminToken(username: string, tokenVersion: number): {
  token: string;
  expiresAt: number;
} {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const payload: AdminTokenPayload = {
    sub: 'admin',
    username,
    ver: tokenVersion,
    jti: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp: expiresAt,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return { token: `${encodedPayload}.${sig}`, expiresAt };
}

const revokedTokenJtis = new Set<string>();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const forwarded = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || forwarded.includes('https');
}

function setAdminSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearAdminSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractAdminToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer && bearer !== 'cookie') return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[ADMIN_COOKIE_NAME];
  return cookieToken && cookieToken.trim().length > 0 ? cookieToken.trim() : null;
}

function verifyAdminToken(token: string): AdminTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  if (!timingSafeEqualStrings(sig, expectedSig)) {
    return null;
  }

  try {
    const raw = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    const payload = JSON.parse(raw) as Partial<AdminTokenPayload>;
    if (
      payload.sub !== 'admin' ||
      typeof payload.username !== 'string' ||
      typeof payload.ver !== 'number' ||
      typeof payload.jti !== 'string' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > payload.exp) return null;
    if (revokedTokenJtis.has(payload.jti)) return null;

    const stored = readAdminStore();
    if (stored) {
      if (payload.ver !== stored.tokenVersion) return null;
      const matchesStored = stored.accounts.some((acc) =>
        timingSafeEqualStrings(
          payload.username!.toLowerCase(),
          acc.username.toLowerCase()
        )
      );
      const matchesEnv =
        isEnvConfigured() &&
        !stored.disableEnvBootstrap &&
        timingSafeEqualStrings(
          payload.username.toLowerCase(),
          getEnvUsername().toLowerCase()
        );
      if (!matchesStored && !matchesEnv) {
        return null;
      }
      return payload as AdminTokenPayload;
    }

    if (IS_SERVERLESS) {
      return payload as AdminTokenPayload;
    }

    if (isEnvConfigured()) {
      if (payload.ver !== 0) return null;
      if (!timingSafeEqualStrings(payload.username.toLowerCase(), getEnvUsername().toLowerCase())) {
        return null;
      }
      return payload as AdminTokenPayload;
    }

    return null;
  } catch {
    return null;
  }
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const resp = await fetch(FIREBASE_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase public certificates');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = {
    certs,
    expiresAt: Date.now() + maxAgeMs,
  };
  return certs;
}

async function verifyFirebaseUserToken(
  idToken: string
): Promise<{ email: string; uid: string; emailVerified: boolean; name?: string } | null> {
  if (!FIREBASE_PROJECT_ID || !idToken || idToken.length > 8192) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(
      Buffer.from(headerB64, 'base64url').toString('utf8')
    ) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

    const certs = await getFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, sigBuf)) return null;

    const claims = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (claims.aud !== FIREBASE_PROJECT_ID) return null;
    if (
      claims.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`
    ) {
      return null;
    }
    if (!claims.sub || typeof claims.sub !== 'string') return null;
    if (typeof claims.exp !== 'number' || claims.exp <= nowSec) return null;
    if (typeof claims.iat !== 'number' || claims.iat > nowSec + 300) return null;
    if (claims.email_verified !== true || typeof claims.email !== 'string') {
      return null;
    }

    return {
      email: claims.email,
      uid: claims.sub,
      emailVerified: true,
      name: typeof claims.name === 'string' ? claims.name : undefined,
    };
  } catch {
    return null;
  }
}

const firebaseRoleCache = new Map<
  string,
  { role: PortalRole; officeId?: string; expiresAt: number }
>();

async function lookupFirebaseRole(
  uid: string,
  idToken: string
): Promise<{ role: PortalRole; officeId?: string }> {
  const now = Date.now();
  const cached = firebaseRoleCache.get(uid);
  if (cached && now < cached.expiresAt) {
    return { role: cached.role, officeId: cached.officeId };
  }
  if (!FIREBASE_PROJECT_ID) {
    return { role: 'citizen' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents/roles/${encodeURIComponent(uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { role: 'citizen' };
    }
    const docJson = (await resp.json()) as {
      fields?: {
        role?: { stringValue?: string };
        officeId?: { stringValue?: string };
      };
    };
    const rawRole = docJson?.fields?.role?.stringValue;
    const resolvedRole: PortalRole =
      rawRole === 'central_admin' ||
      rawRole === 'office_staff' ||
      rawRole === 'researcher' ||
      rawRole === 'citizen'
        ? rawRole
        : 'citizen';
    const rawOffice = docJson?.fields?.officeId?.stringValue;
    const officeId =
      typeof rawOffice === 'string' && isValidEntityId(rawOffice)
        ? rawOffice
        : undefined;
    firebaseRoleCache.set(uid, {
      role: resolvedRole,
      officeId,
      expiresAt: now + 30_000,
    });
    return { role: resolvedRole, officeId };
  } catch {
    return { role: 'citizen' };
  } finally {
    clearTimeout(timer);
  }
}

const authAttempts = new Map<string, number[]>();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 20;

function checkAuthRateLimited(ip: string): boolean {
  const now = Date.now();
  const list = (authAttempts.get(ip) || []).filter((ts) => now - ts < AUTH_WINDOW_MS);
  authAttempts.set(ip, list);
  return list.length >= AUTH_MAX_ATTEMPTS;
}

function recordFailedAuthAttempt(ip: string): void {
  const now = Date.now();
  const list = (authAttempts.get(ip) || []).filter((ts) => now - ts < AUTH_WINDOW_MS);
  list.push(now);
  authAttempts.set(ip, list);
}

function clearAuthAttempts(ip: string): void {
  authAttempts.delete(ip);
}

function isRateLimited(ip: string): boolean {
  if (checkAuthRateLimited(ip)) return true;
  recordFailedAuthAttempt(ip);
  return false;
}

function validateUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9._@-]{3,64}$/.test(trimmed)) return null;
  return trimmed;
}

function validatePassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length < 6 || raw.length > 128) return null;
  return raw;
}

async function resolvePortalActor(req: Request): Promise<PortalActor | null> {
  const token = extractAdminToken(req);
  if (token) {
    const verified = verifyAdminToken(token);
    if (verified) {
      return {
        uid: `admin:${verified.username}`,
        username: verified.username,
        role: 'central_admin',
        isAdmin: true,
        via: 'bearer',
      };
    }
  }

  const firebaseHeader = req.headers['x-firebase-id-token'];
  if (typeof firebaseHeader === 'string' && firebaseHeader.trim().length > 0) {
    const idToken = firebaseHeader.trim();
    const fbUser = await verifyFirebaseUserToken(idToken);
    if (fbUser) {
      if (fbUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
        return {
          uid: fbUser.uid,
          username: fbUser.name || fbUser.email,
          email: fbUser.email,
          role: 'central_admin',
          isAdmin: true,
          via: 'firebase',
        };
      }
      const assigned = await lookupFirebaseRole(fbUser.uid, idToken);
      return {
        uid: fbUser.uid,
        username: fbUser.name || fbUser.email,
        email: fbUser.email,
        role: assigned.role,
        ...(assigned.officeId ? { officeId: assigned.officeId } : {}),
        isAdmin: assigned.role === 'central_admin',
        via: 'firebase',
      };
    }
  }

  return null;
}

async function requireUserOrAdminAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const actor = await resolvePortalActor(req);
  if (!actor) {
    res.status(401).json({ error: 'Unauthorized: Valid sign-in required.' });
    return;
  }
  req.portalActor = actor;
  if (actor.isAdmin) {
    req.adminAuth = {
      authorized: true,
      via: actor.via,
      username: actor.username,
    };
  }
  next();
}

async function requireAdminAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const actor = await resolvePortalActor(req);
  if (!actor) {
    res.status(401).json({ error: 'Unauthorized: Admin authentication required.' });
    return;
  }
  if (!actor.isAdmin) {
    res.status(403).json({ error: 'Forbidden: Central admin privileges required.' });
    return;
  }
  req.portalActor = actor;
  req.adminAuth = {
    authorized: true,
    via: actor.via,
    username: actor.username,
  };
  next();
}

async function requireResearchOrAdminAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const actor = await resolvePortalActor(req);
  if (!actor) {
    res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    return;
  }
  if (!actor.isAdmin && actor.role !== 'researcher') {
    res.status(403).json({ error: 'Forbidden: Researcher or admin privileges required.' });
    return;
  }
  req.portalActor = actor;
  if (actor.isAdmin) {
    req.adminAuth = {
      authorized: true,
      via: actor.via,
      username: actor.username,
    };
  }
  next();
}

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  const jsonParserDefault = express.json({ limit: '512kb' });
  const jsonParserUpload = express.json({ limit: '8mb' });

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/api/cms/media/upload') {
      next();
      return;
    }
    jsonParserDefault(req, res, next);
  });

  // -------------------------------------------------------
  // Admin Username & Password Auth Endpoints
  // -------------------------------------------------------

  app.get('/api/admin-auth/status', (_req: Request, res: Response) => {
    const envConfigured = isEnvConfigured();
    const stored = readAdminStore();
    const usernames = listEffectiveAdminUsernames(stored);

    if (stored && usernames.length > 0) {
      res.json({
        configured: true,
        setupRequired: false,
        envConfigured,
        usingEnvBootstrap: envConfigured && !stored.disableEnvBootstrap,
        serverless: IS_SERVERLESS,
        username: usernames[0],
        usernames,
      });
      return;
    }

    if (envConfigured) {
      const envUser = getEnvUsername();
      res.json({
        configured: true,
        setupRequired: false,
        envConfigured: true,
        usingEnvBootstrap: true,
        serverless: IS_SERVERLESS,
        username: envUser,
        usernames: [envUser],
      });
      return;
    }

    res.json({
      configured: false,
      setupRequired: true,
      envConfigured: false,
      usingEnvBootstrap: false,
      serverless: IS_SERVERLESS,
      username: null,
      usernames: [],
    });
  });

  app.get('/api/admin-auth/session', (req: Request, res: Response) => {
    const token = extractAdminToken(req);
    if (!token) {
      res.json({ authenticated: false });
      return;
    }
    const verified = verifyAdminToken(token);
    if (!verified) {
      clearAdminSessionCookie(req, res);
      res.json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      username: verified.username,
      expiresAt: verified.exp,
    });
  });

  app.post('/api/admin-auth/setup', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (checkAuthRateLimited(clientIp)) {
      res.status(429).json({ error: 'Too many requests. Please try again later.' });
      return;
    }

    if (isEnvConfigured()) {
      res.status(409).json({
        error:
          'Admin credentials are configured via environment secrets; initial setup is locked.',
      });
      return;
    }

    const existingStore = readAdminStore();
    if (existingStore && existingStore.accounts.length > 0) {
      res.status(409).json({
        error:
          'Admin credentials are already configured. Please sign in to change them.',
      });
      return;
    }

    const username = validateUsername(req.body?.username);
    const password = validatePassword(req.body?.password);
    if (!username) {
      recordFailedAuthAttempt(clientIp);
      res.status(400).json({
        error:
          'Username must be 3-64 characters (letters, numbers, dot, underscore, hyphen, or @).',
      });
      return;
    }
    if (!password) {
      recordFailedAuthAttempt(clientIp);
      res.status(400).json({
        error: 'Password must be between 6 and 128 characters.',
      });
      return;
    }

    try {
      const nowIso = new Date().toISOString();
      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = await hashPasswordScrypt(password, salt);
      const record: StoredAdminAuthStore = {
        accounts: [
          {
            username,
            passwordHash,
            salt,
            updatedAt: nowIso,
          },
        ],
        tokenVersion: 1,
        disableEnvBootstrap: true,
        updatedAt: nowIso,
      };
      writeAdminStore(record);
      clearAuthAttempts(clientIp);

      const { token, expiresAt } = signAdminToken(username, record.tokenVersion);
      setAdminSessionCookie(req, res, token);
      res.status(201).json({
        token,
        username,
        usernames: [username],
        expiresAt,
        serverless: IS_SERVERLESS,
      });
    } catch {
      res.status(500).json({ error: 'Failed to store admin credentials.' });
    }
  });

  app.post('/api/admin-auth/login', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (checkAuthRateLimited(clientIp)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait.' });
      return;
    }

    const username =
      typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const stored = readAdminStore();
    if (stored && stored.accounts.length > 0) {
      const matchedAccount = stored.accounts.find((acc) =>
        timingSafeEqualStrings(username.toLowerCase(), acc.username.toLowerCase())
      );
      if (matchedAccount) {
        const passOk = await verifyScryptPassword(
          password,
          matchedAccount.salt,
          matchedAccount.passwordHash
        );
        if (!passOk) {
          recordFailedAuthAttempt(clientIp);
          res.status(401).json({ error: 'Invalid username or password.' });
          return;
        }

        clearAuthAttempts(clientIp);
        const { token, expiresAt } = signAdminToken(
          matchedAccount.username,
          stored.tokenVersion
        );
        setAdminSessionCookie(req, res, token);
        res.json({ token, username: matchedAccount.username, expiresAt });
        return;
      }
    }

    if (isEnvConfigured() && !stored?.disableEnvBootstrap) {
      const expectedUser = getEnvUsername();
      const expectedPass = process.env.ADMIN_PASSWORD || '';
      const userOk = timingSafeEqualStrings(
        username.toLowerCase(),
        expectedUser.toLowerCase()
      );
      const trimmedExpectedPass = expectedPass.trim();
      const passOk =
        timingSafeEqualStrings(password, expectedPass) ||
        (trimmedExpectedPass.length > 0 &&
          expectedPass !== trimmedExpectedPass &&
          timingSafeEqualStrings(password, trimmedExpectedPass));
      if (!userOk || !passOk) {
        recordFailedAuthAttempt(clientIp);
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }
      clearAuthAttempts(clientIp);
      const tokenVer = stored ? stored.tokenVersion : 0;
      const { token, expiresAt } = signAdminToken(expectedUser, tokenVer);
      setAdminSessionCookie(req, res, token);
      res.json({ token, username: expectedUser, expiresAt });
      return;
    }

    if (stored && stored.accounts.length > 0) {
      recordFailedAuthAttempt(clientIp);
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    res.status(409).json({
      error: 'Admin credentials have not been set up yet.',
      setupRequired: true,
    });
  });

  app.get(
    '/api/admin-auth/me',
    requireAdminAuth,
    (req: AuthedRequest, res: Response) => {
      res.json({
        authenticated: true,
        via: req.adminAuth?.via,
        username: req.adminAuth?.username,
      });
    }
  );

  app.post('/api/admin-auth/logout', (req: Request, res: Response) => {
    const token = extractAdminToken(req);
    if (token) {
      const verified = verifyAdminToken(token);
      if (verified) {
        revokedTokenJtis.add(verified.jti);
      }
    }
    clearAdminSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post(
    '/api/admin-auth/admins',
    requireAdminAuth,
    async (req: AuthedRequest, res: Response) => {
      const clientIp = req.ip || 'unknown';
      if (checkAuthRateLimited(clientIp)) {
        res.status(429).json({ error: 'Too many requests. Please wait before trying again.' });
        return;
      }

      const username = validateUsername(req.body?.username);
      const password = validatePassword(req.body?.password);
      if (!username) {
        res.status(400).json({
          error:
            'Username must be 3-64 characters (letters, numbers, dot, underscore, hyphen, or @).',
        });
        return;
      }
      if (!password) {
        res.status(400).json({
          error: 'Password must be between 6 and 128 characters.',
        });
        return;
      }

      const stored = readAdminStore();
      const existingUsernames = listEffectiveAdminUsernames(stored);
      if (
        existingUsernames.some(
          (u) => u.toLowerCase() === username.toLowerCase()
        )
      ) {
        res.status(409).json({
          error: 'Admin username already exists.',
        });
        return;
      }

      try {
        const nowIso = new Date().toISOString();
        const salt = crypto.randomBytes(16).toString('hex');
        const passwordHash = await hashPasswordScrypt(password, salt);
        const nextAccounts: AdminAccountEntry[] = [
          ...(stored?.accounts || []),
          {
            username,
            passwordHash,
            salt,
            updatedAt: nowIso,
          },
        ];
        const nextStore: StoredAdminAuthStore = {
          accounts: nextAccounts,
          tokenVersion: stored?.tokenVersion ?? 0,
          disableEnvBootstrap: stored?.disableEnvBootstrap ?? false,
          updatedAt: nowIso,
        };
        writeAdminStore(nextStore);
        clearAuthAttempts(clientIp);
        res.status(201).json({
          ok: true,
          username,
          usernames: listEffectiveAdminUsernames(nextStore),
          serverless: IS_SERVERLESS,
        });
      } catch {
        res.status(500).json({ error: 'Failed to add admin account.' });
      }
    }
  );

  app.delete(
    '/api/admin-auth/admins/:username',
    requireAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const targetUsername = validateUsername(
        decodeURIComponent(req.params.username || '')
      );
      if (!targetUsername) {
        res.status(400).json({ error: 'Invalid username.' });
        return;
      }
      if (isProtectedAdminUsername(targetUsername)) {
        res.status(403).json({
          error: 'Protected primary admin "safix" cannot be removed.',
        });
        return;
      }

      const stored = readAdminStore();
      const envActive = isEnvConfigured() && !stored?.disableEnvBootstrap;
      const isEnvTarget =
        envActive &&
        targetUsername.toLowerCase() === getEnvUsername().toLowerCase();

      if (isEnvTarget && (!stored || stored.accounts.length === 0)) {
        res.status(400).json({
          error: 'Cannot remove the last remaining admin account.',
        });
        return;
      }

      const nextAccounts = (stored?.accounts || []).filter(
        (acc) => acc.username.toLowerCase() !== targetUsername.toLowerCase()
      );
      const nextDisableEnv = isEnvTarget
        ? true
        : (stored?.disableEnvBootstrap ?? false);
      const envStillActive = isEnvConfigured() && !nextDisableEnv;

      if (nextAccounts.length === 0 && !envStillActive) {
        res.status(400).json({
          error: 'Cannot remove the last remaining admin account.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const nextStore: StoredAdminAuthStore = {
        accounts: nextAccounts,
        tokenVersion: (stored?.tokenVersion ?? 1) + 1,
        disableEnvBootstrap: nextDisableEnv,
        updatedAt: nowIso,
      };
      writeAdminStore(nextStore);

      res.json({
        ok: true,
        usernames: listEffectiveAdminUsernames(nextStore),
        serverless: IS_SERVERLESS,
      });
    }
  );

  app.put(
    '/api/admin-auth/credentials',
    requireAdminAuth,
    async (req: AuthedRequest, res: Response) => {
      const clientIp = req.ip || 'unknown';
      if (checkAuthRateLimited(clientIp)) {
        res.status(429).json({ error: 'Too many requests. Please wait before trying again.' });
        return;
      }

      const newUsername = validateUsername(req.body?.newUsername);
      const newPassword = validatePassword(req.body?.newPassword);
      const currentPassword =
        typeof req.body?.currentPassword === 'string'
          ? req.body.currentPassword
          : '';

      if (!newUsername) {
        res.status(400).json({
          error:
            'New username must be 3-64 characters (letters, numbers, dot, underscore, hyphen, or @).',
        });
        return;
      }
      if (!newPassword) {
        res.status(400).json({
          error: 'New password must be between 6 and 128 characters.',
        });
        return;
      }

      let isVerifiedFirebaseAdmin = req.adminAuth?.via === 'firebase';
      if (!isVerifiedFirebaseAdmin) {
        const fbHeader = req.headers['x-firebase-id-token'];
        if (typeof fbHeader === 'string' && fbHeader.trim().length > 0) {
          const fbUser = await verifyFirebaseUserToken(fbHeader.trim());
          if (fbUser) {
            if (fbUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
              isVerifiedFirebaseAdmin = true;
            } else {
              const assigned = await lookupFirebaseRole(fbUser.uid, fbHeader.trim());
              if (assigned.role === 'central_admin') {
                isVerifiedFirebaseAdmin = true;
              }
            }
          }
        }
      }

      const stored = readAdminStore();
      const actorUsername = req.adminAuth?.username || '';
      if (
        isProtectedAdminUsername(actorUsername) &&
        !isProtectedAdminUsername(newUsername)
      ) {
        res.status(403).json({
          error: 'Protected primary admin "safix" cannot be removed.',
        });
        return;
      }
      const matchedActorAccount = stored?.accounts.find(
        (acc) => acc.username.toLowerCase() === actorUsername.toLowerCase()
      );

      if (!isVerifiedFirebaseAdmin && req.adminAuth?.via === 'bearer') {
        if (!currentPassword) {
          res.status(400).json({
            error: 'Current password is required to update credentials.',
          });
          return;
        }
        if (matchedActorAccount) {
          const passOk = await verifyScryptPassword(
            currentPassword,
            matchedActorAccount.salt,
            matchedActorAccount.passwordHash
          );
          if (!passOk) {
            recordFailedAuthAttempt(clientIp);
            res.status(401).json({ error: 'Current password is incorrect.' });
            return;
          }
        } else if (isEnvConfigured() && !stored?.disableEnvBootstrap) {
          const expectedPass = process.env.ADMIN_PASSWORD || '';
          const trimmedExpectedPass = expectedPass.trim();
          const passOk =
            timingSafeEqualStrings(currentPassword, expectedPass) ||
            (trimmedExpectedPass.length > 0 &&
              expectedPass !== trimmedExpectedPass &&
              timingSafeEqualStrings(currentPassword, trimmedExpectedPass));
          if (!passOk) {
            recordFailedAuthAttempt(clientIp);
            res.status(401).json({ error: 'Current password is incorrect.' });
            return;
          }
        } else {
          res.status(401).json({ error: 'Current credentials not found.' });
          return;
        }
      }

      try {
        const nowIso = new Date().toISOString();
        const salt = crypto.randomBytes(16).toString('hex');
        const passwordHash = await hashPasswordScrypt(newPassword, salt);
        const nextVersion = (stored?.tokenVersion ?? 0) + 1;

        const existingAccounts = stored?.accounts || [];
        const otherAccounts = existingAccounts.filter((acc) => {
          const lower = acc.username.toLowerCase();
          if (lower === newUsername.toLowerCase()) return false;
          if (matchedActorAccount && lower === matchedActorAccount.username.toLowerCase()) {
            return false;
          }
          return true;
        });

        const nextAccounts: AdminAccountEntry[] = [
          {
            username: newUsername,
            passwordHash,
            salt,
            updatedAt: nowIso,
          },
          ...otherAccounts,
        ];

        const nextRecord: StoredAdminAuthStore = {
          accounts: nextAccounts,
          tokenVersion: nextVersion,
          disableEnvBootstrap:
            matchedActorAccount !== undefined
              ? Boolean(stored?.disableEnvBootstrap)
              : true,
          updatedAt: nowIso,
        };
        writeAdminStore(nextRecord);
        clearAuthAttempts(clientIp);

        const { token, expiresAt } = signAdminToken(newUsername, nextVersion);
        setAdminSessionCookie(req, res, token);
        res.json({
          ok: true,
          token,
          username: newUsername,
          usernames: listEffectiveAdminUsernames(nextRecord),
          expiresAt,
          serverless: IS_SERVERLESS,
        });
      } catch {
        res.status(500).json({ error: 'Failed to update admin credentials.' });
      }
    }
  );

  // -------------------------------------------------------
  // Server-Persisted CMS Endpoints
  // -------------------------------------------------------

  app.get('/api/cms/state', (_req: Request, res: Response) => {
    const state = readCmsStore();
    res.json(state);
  });

  app.put(
    '/api/cms/site-content',
    requireAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      if (
        !body ||
        typeof body !== 'object' ||
        !body.contact ||
        typeof body.contact !== 'object' ||
        !body.bn ||
        typeof body.bn !== 'object' ||
        !body.en ||
        typeof body.en !== 'object'
      ) {
        res.status(400).json({ error: 'Invalid site content payload.' });
        return;
      }

      const contact = body.contact as Record<string, unknown>;
      if (
        typeof contact.phone !== 'string' ||
        contact.phone.trim().length < 3 ||
        typeof contact.email !== 'string' ||
        contact.email.trim().length < 5
      ) {
        res.status(400).json({ error: 'Valid phone and email are required.' });
        return;
      }

      const current = readCmsStore();
      const sanitizedMedia =
        body.media !== undefined
          ? sanitizeMediaPayload(body.media)
          : (current.siteContent?.media as Record<string, unknown> | undefined);
      if (body.media !== undefined && !sanitizedMedia) {
        res.status(400).json({ error: 'Invalid media configuration payload.' });
        return;
      }

      const next: ServerCmsState = {
        ...current,
        siteContent: {
          docId: 'main',
          contact: body.contact,
          bn: body.bn,
          en: body.en,
          ...(sanitizedMedia ? { media: sanitizedMedia } : {}),
          updatedBy: req.adminAuth?.username || 'admin',
          updatedAt: new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
      };
      writeCmsStore(next);
      res.json({ ok: true, siteContent: next.siteContent });
    }
  );

  // -------------------------------------------------------
  // Admin Media Upload, Serving & Deletion
  // -------------------------------------------------------

  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const filename = req.params.filename || '';
    if (!SAFE_UPLOAD_FILENAME_REGEX.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    ensureUploadsDir();
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', extToImageMime(filename));
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  app.post(
    '/api/cms/media/upload',
    requireAdminAuth,
    jsonParserUpload,
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const rawData = typeof body?.dataUrl === 'string' ? body.dataUrl.trim() : '';
      if (!rawData) {
        res.status(400).json({ error: 'Image payload is required.' });
        return;
      }

      const match = rawData.match(
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i
      );
      const base64Str = match ? match[2] : rawData;
      if (!/^[A-Za-z0-9+/=]+$/.test(base64Str) || base64Str.length > 7_500_000) {
        res.status(400).json({ error: 'Invalid or oversized image data.' });
        return;
      }

      const buf = Buffer.from(base64Str, 'base64');
      if (buf.length === 0 || buf.length > MAX_UPLOAD_IMAGE_BYTES) {
        res.status(400).json({
          error: 'Image size must be between 1 byte and 5 MB.',
        });
        return;
      }

      const detected = detectImageFormatFromBuffer(buf);
      if (!detected) {
        res.status(400).json({
          error: 'Unsupported image format. Only PNG, JPG, WEBP, and GIF are allowed.',
        });
        return;
      }

      ensureUploadsDir();
      const savedName = `img-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, savedName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid target path.' });
        return;
      }

      fs.writeFileSync(targetPath, buf, { mode: 0o600 });
      res.status(201).json({
        ok: true,
        fileName: savedName,
        url: `/uploads/${savedName}`,
        size: buf.length,
        mime: detected.mime,
      });
    }
  );

  app.delete(
    '/api/cms/media/:filename',
    requireAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const filename = req.params.filename || '';
      if (!SAFE_UPLOAD_FILENAME_REGEX.test(filename)) {
        res.status(400).json({ error: 'Invalid filename.' });
        return;
      }
      ensureUploadsDir();
      const targetPath = path.resolve(UPLOADS_DIR, filename);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file path.' });
        return;
      }
      let deleted = false;
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
        deleted = true;
      }
      res.json({ ok: true, deleted, fileName: filename });
    }
  );

  app.put(
    '/api/cms/services',
    requireAdminAuth,
    (req: Request, res: Response) => {
      const item = req.body as Record<string, unknown>;
      if (
        !item ||
        !isValidEntityId(item.serviceId) ||
        typeof item.titleBn !== 'string' ||
        item.titleBn.trim().length < 2 ||
        typeof item.titleEn !== 'string' ||
        item.titleEn.trim().length < 2 ||
        typeof item.summaryBn !== 'string' ||
        item.summaryBn.trim().length < 4 ||
        typeof item.summaryEn !== 'string' ||
        item.summaryEn.trim().length < 4
      ) {
        res.status(400).json({ error: 'Invalid service payload.' });
        return;
      }
      const current = readCmsStore();
      const existingList = Array.isArray(current.services) ? current.services : [];
      const exists = existingList.some((s) => s.serviceId === item.serviceId);
      const nextServices = exists
        ? existingList.map((s) => (s.serviceId === item.serviceId ? item : s))
        : [...existingList, item];
      writeCmsStore({
        ...current,
        services: nextServices,
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true, services: nextServices });
    }
  );

  app.delete(
    '/api/cms/services/:serviceId',
    requireAdminAuth,
    (req: Request, res: Response) => {
      const serviceId = req.params.serviceId;
      if (!isValidEntityId(serviceId)) {
        res.status(400).json({ error: 'Invalid serviceId.' });
        return;
      }
      const current = readCmsStore();
      const existingList = Array.isArray(current.services) ? current.services : [];
      const nextServices = existingList.filter((s) => s.serviceId !== serviceId);
      writeCmsStore({
        ...current,
        services: nextServices,
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true, services: nextServices });
    }
  );

  app.put(
    '/api/cms/offices',
    requireAdminAuth,
    (req: Request, res: Response) => {
      const item = req.body as Record<string, unknown>;
      if (
        !item ||
        !isValidEntityId(item.officeId) ||
        typeof item.nameBn !== 'string' ||
        item.nameBn.trim().length < 2 ||
        typeof item.nameEn !== 'string' ||
        item.nameEn.trim().length < 2 ||
        typeof item.division !== 'string' ||
        item.division.trim().length < 2 ||
        typeof item.district !== 'string' ||
        item.district.trim().length < 2
      ) {
        res.status(400).json({ error: 'Invalid office payload.' });
        return;
      }
      const current = readCmsStore();
      const existingList = Array.isArray(current.offices) ? current.offices : [];
      const exists = existingList.some((o) => o.officeId === item.officeId);
      const nextOffices = exists
        ? existingList.map((o) => (o.officeId === item.officeId ? item : o))
        : [...existingList, item];
      writeCmsStore({
        ...current,
        offices: nextOffices,
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true, offices: nextOffices });
    }
  );

  app.delete(
    '/api/cms/offices/:officeId',
    requireAdminAuth,
    (req: Request, res: Response) => {
      const officeId = req.params.officeId;
      if (!isValidEntityId(officeId)) {
        res.status(400).json({ error: 'Invalid officeId.' });
        return;
      }
      const current = readCmsStore();
      const existingList = Array.isArray(current.offices) ? current.offices : [];
      const nextOffices = existingList.filter((o) => o.officeId !== officeId);
      writeCmsStore({
        ...current,
        offices: nextOffices,
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true, offices: nextOffices });
    }
  );

  app.put(
    '/api/cms/notices',
    requireAdminAuth,
    (req: Request, res: Response) => {
      const item = req.body as Record<string, unknown>;
      if (
        !item ||
        !isValidEntityId(item.noticeId) ||
        typeof item.titleBn !== 'string' ||
        item.titleBn.trim().length < 3 ||
        typeof item.titleEn !== 'string' ||
        item.titleEn.trim().length < 3 ||
        typeof item.publishedDate !== 'string' ||
        item.publishedDate.trim().length < 8
      ) {
        res.status(400).json({ error: 'Invalid notice payload.' });
        return;
      }
      const current = readCmsStore();
      const existingList = Array.isArray(current.notices) ? current.notices : [];
      const exists = existingList.some((n) => n.noticeId === item.noticeId);
      const nextNotices = exists
        ? existingList.map((n) => (n.noticeId === item.noticeId ? item : n))
        : [item, ...existingList];
      writeCmsStore({
        ...current,
        notices: nextNotices,
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true, notices: nextNotices });
    }
  );

  app.delete(
    '/api/cms/notices/:noticeId',
    requireAdminAuth,
    (req: Request, res: Response) => {
      const noticeId = req.params.noticeId;
      if (!isValidEntityId(noticeId)) {
        res.status(400).json({ error: 'Invalid noticeId.' });
        return;
      }
      const current = readCmsStore();
      const existingList = Array.isArray(current.notices) ? current.notices : [];
      const nextNotices = existingList.filter((n) => n.noticeId !== noticeId);
      writeCmsStore({
        ...current,
        notices: nextNotices,
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true, notices: nextNotices });
    }
  );

  app.post(
    '/api/cms/seed',
    requireAdminAuth,
    (req: Request, res: Response) => {
      const body = req.body as {
        services?: Record<string, unknown>[];
        offices?: Record<string, unknown>[];
        notices?: Record<string, unknown>[];
      };
      const current = readCmsStore();
      writeCmsStore({
        ...current,
        services: Array.isArray(body.services)
          ? body.services.slice(0, 100)
          : current.services,
        offices: Array.isArray(body.offices)
          ? body.offices.slice(0, 100)
          : current.offices,
        notices: Array.isArray(body.notices)
          ? body.notices.slice(0, 100)
          : current.notices,
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true });
    }
  );

  app.put(
    '/api/cms/catalog',
    requireAdminAuth,
    (req: Request, res: Response) => {
      const body = req.body as {
        services?: Record<string, unknown>[];
        offices?: Record<string, unknown>[];
        notices?: Record<string, unknown>[];
      };
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid catalog payload.' });
        return;
      }
      const current = readCmsStore();
      const next: ServerCmsState = {
        ...current,
        services: Array.isArray(body.services)
          ? body.services.slice(0, 100)
          : current.services,
        offices: Array.isArray(body.offices)
          ? body.offices.slice(0, 100)
          : current.offices,
        notices: Array.isArray(body.notices)
          ? body.notices.slice(0, 100)
          : current.notices,
        updatedAt: new Date().toISOString(),
      };
      writeCmsStore(next);
      res.json({ ok: true });
    }
  );

  app.put(
    '/api/cms/statistics',
    requireResearchOrAdminAuth,
    (req: Request, res: Response) => {
      const body = req.body as { statistics?: unknown };
      if (!body || !Array.isArray(body.statistics)) {
        res.status(400).json({ error: 'Invalid statistics array payload.' });
        return;
      }
      const sanitized: Record<string, unknown>[] = [];
      for (const raw of body.statistics.slice(0, 50)) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
        const item = raw as Record<string, unknown>;
        if (!isValidEntityId(item.statId)) continue;
        const scope = String(item.scope || '');
        if (!['national', 'division', 'district'].includes(scope)) continue;
        const regionNameBn =
          typeof item.regionNameBn === 'string' ? item.regionNameBn.trim().slice(0, 100) : '';
        const regionNameEn =
          typeof item.regionNameEn === 'string' ? item.regionNameEn.trim().slice(0, 100) : '';
        if (regionNameBn.length < 2 || regionNameEn.length < 2) continue;
        const totalApplications = Math.max(0, Math.round(Number(item.totalApplications) || 0));
        const activeBeneficiaries = Math.max(0, Math.round(Number(item.activeBeneficiaries) || 0));
        const pct =
          totalApplications > 0 ? Math.round((activeBeneficiaries / totalApplications) * 100) : 0;
        sanitized.push({
          statId: item.statId,
          scope,
          regionNameBn,
          regionNameEn,
          totalApplications,
          activeBeneficiaries,
          coverageRateLabel: `${pct}%`,
        });
      }

      if (sanitized.length === 0) {
        res.status(400).json({ error: 'At least one valid statistic record is required.' });
        return;
      }

      const current = readCmsStore();
      writeCmsStore({
        ...current,
        statistics: sanitized,
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true, statistics: sanitized });
    }
  );

  // -------------------------------------------------------
  // Portal Operational Endpoints
  // -------------------------------------------------------

  app.get(
    '/api/applications',
    requireUserOrAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const actor = req.portalActor!;
      const store = readPortalStore();
      const officeFilter =
        typeof req.query.officeId === 'string' && isValidEntityId(req.query.officeId)
          ? req.query.officeId
          : null;

      let rows: ServerApplicationRecord[] = [];
      if (actor.isAdmin) {
        rows = officeFilter
          ? store.applications.filter((a) => a.officeId === officeFilter)
          : store.applications;
      } else if (actor.role === 'office_staff') {
        if (!actor.officeId || (officeFilter && officeFilter !== actor.officeId)) {
          rows = [];
        } else {
          rows = store.applications.filter((a) => a.officeId === actor.officeId);
        }
      } else if (actor.role === 'researcher') {
        const filtered = officeFilter
          ? store.applications.filter((a) => a.officeId === officeFilter)
          : store.applications;
        rows = filtered.map((a) => ({
          ...a,
          applicantUid: 'protected',
          applicantName: 'Research Record',
          remarks: '',
          formDetails: undefined,
        }));
      } else {
        rows = store.applications.filter((a) => a.applicantUid === actor.uid);
        if (officeFilter) {
          rows = rows.filter((a) => a.officeId === officeFilter);
        }
      }

      res.json({ applications: rows });
    }
  );

  app.post(
    '/api/applications',
    requireUserOrAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const actor = req.portalActor!;
      const body = req.body as Record<string, unknown>;
      const applicationId = isValidEntityId(body?.applicationId)
        ? body.applicationId
        : `app-${Date.now()}-${crypto.randomInt(100, 999)}`;
      const trackingCode =
        typeof body?.trackingCode === 'string' &&
        /^[A-Z0-9-]{6,32}$/.test(body.trackingCode.trim().toUpperCase())
          ? body.trackingCode.trim().toUpperCase()
          : `DSS-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;

      if (
        !isValidEntityId(body?.serviceId) ||
        !isValidEntityId(body?.officeId) ||
        typeof body?.applicantName !== 'string' ||
        body.applicantName.trim().length < 2 ||
        body.applicantName.trim().length > 100 ||
        typeof body?.division !== 'string' ||
        body.division.trim().length < 2 ||
        body.division.trim().length > 60 ||
        typeof body?.district !== 'string' ||
        body.district.trim().length < 2 ||
        body.district.trim().length > 60
      ) {
        res.status(400).json({ error: 'Invalid application submission fields.' });
        return;
      }

      const remarks =
        typeof body?.remarks === 'string'
          ? body.remarks.trim().slice(0, 300)
          : '';

      let sanitizedFormDetails: ServerApplicationFormDetails | undefined;
      if (body?.formDetails !== undefined) {
        if (!body.formDetails || typeof body.formDetails !== 'object' || Array.isArray(body.formDetails)) {
          res.status(400).json({ error: 'Invalid formDetails structure.' });
          return;
        }
        const fd = body.formDetails as Record<string, unknown>;
        const reqStr = (key: string, min: number, max: number): string | null => {
          const val = fd[key];
          if (typeof val !== 'string') return null;
          const trimmed = val.trim();
          if (trimmed.length < min || trimmed.length > max) return null;
          return trimmed;
        };
        const optStr = (key: string, max: number): string | undefined => {
          const val = fd[key];
          if (typeof val !== 'string') return undefined;
          const trimmed = val.trim().slice(0, max);
          return trimmed.length > 0 ? trimmed : undefined;
        };

        const normalizeBnDigits = (raw: string): string =>
          raw.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));

        const fatherName = reqStr('fatherName', 2, 100);
        const motherName = reqStr('motherName', 2, 100);
        const dateOfBirth = reqStr('dateOfBirth', 8, 16);
        const nidOrBirthReg =
          typeof fd.nidOrBirthReg === 'string'
            ? normalizeBnDigits(fd.nidOrBirthReg).trim().replace(/\s+/g, '')
            : '';
        const rawMobileNormalized =
          typeof fd.mobileNumber === 'string'
            ? normalizeBnDigits(fd.mobileNumber).trim().replace(/[\s-]/g, '')
            : '';
        const mobileNumber = /^(?:\+?88)(01[3-9]\d{8})$/.test(rawMobileNormalized)
          ? rawMobileNormalized.replace(/^(?:\+?88)/, '')
          : rawMobileNormalized;
        const upazilaThana = reqStr('upazilaThana', 2, 80);
        const unionWard = reqStr('unionWard', 1, 80);
        const villageHouse = reqStr('villageHouse', 2, 160);
        const permanentAddress = reqStr('permanentAddress', 2, 240);
        const occupation = reqStr('occupation', 2, 80);
        const accountNumber =
          typeof fd.accountNumber === 'string'
            ? normalizeBnDigits(fd.accountNumber).trim()
            : '';

        const gender = String(fd.gender || '');
        const religion = String(fd.religion || '');
        const maritalStatus = String(fd.maritalStatus || '');
        const identityType = String(fd.identityType || '');
        const housingLandStatus = String(fd.housingLandStatus || '');
        const paymentMethod = String(fd.paymentMethod || '');
        const monthlyIncome = Number(normalizeBnDigits(String(fd.monthlyIncome ?? '')));
        const familyMembers = Number(normalizeBnDigits(String(fd.familyMembers ?? '')));

        if (
          !fatherName ||
          !motherName ||
          !dateOfBirth ||
          !/^(\d{10}|\d{13}|\d{17})$/.test(nidOrBirthReg) ||
          !/^01[3-9]\d{8}$/.test(mobileNumber) ||
          !upazilaThana ||
          !unionWard ||
          !villageHouse ||
          !permanentAddress ||
          !occupation ||
          !accountNumber ||
          !['male', 'female', 'other'].includes(gender) ||
          !['islam', 'hindu', 'buddhist', 'christian', 'other'].includes(religion) ||
          !['unmarried', 'married', 'widowed', 'divorced', 'destitute'].includes(maritalStatus) ||
          !['nid', 'birth_reg'].includes(identityType) ||
          !['own', 'rented', 'khas', 'landless'].includes(housingLandStatus) ||
          !['bkash', 'nagad', 'rocket', 'upay', 'bank'].includes(paymentMethod) ||
          !Number.isFinite(monthlyIncome) || monthlyIncome < 0 || monthlyIncome > 10000000 ||
          !Number.isFinite(familyMembers) || familyMembers < 1 || familyMembers > 50 ||
          fd.declarationAccepted !== true
        ) {
          res.status(400).json({
            error: 'Please complete all required government application fields with valid NID/Birth Reg (10/13/17 digits), 11-digit BD mobile number, and declaration.',
          });
          return;
        }

        const ageYearsRaw = Number(fd.ageYears);
        sanitizedFormDetails = {
          fatherName,
          motherName,
          ...(optStr('spouseName', 100) ? { spouseName: optStr('spouseName', 100) } : {}),
          dateOfBirth,
          ...(Number.isFinite(ageYearsRaw) && ageYearsRaw >= 0 && ageYearsRaw <= 130
            ? { ageYears: Math.floor(ageYearsRaw) }
            : {}),
          gender: gender as ServerApplicationFormDetails['gender'],
          religion: religion as ServerApplicationFormDetails['religion'],
          maritalStatus: maritalStatus as ServerApplicationFormDetails['maritalStatus'],
          identityType: identityType as ServerApplicationFormDetails['identityType'],
          nidOrBirthReg,
          mobileNumber,
          ...(optStr('email', 150) ? { email: optStr('email', 150) } : {}),
          ...(optStr('nomineeName', 100) ? { nomineeName: optStr('nomineeName', 100) } : {}),
          ...(optStr('nomineeRelation', 60) ? { nomineeRelation: optStr('nomineeRelation', 60) } : {}),
          upazilaThana,
          unionWard,
          villageHouse,
          ...(optStr('postOfficeCode', 20) ? { postOfficeCode: optStr('postOfficeCode', 20) } : {}),
          sameAsPresent: Boolean(fd.sameAsPresent),
          permanentAddress,
          occupation,
          monthlyIncome: Math.round(monthlyIncome),
          familyMembers: Math.round(familyMembers),
          housingLandStatus: housingLandStatus as ServerApplicationFormDetails['housingLandStatus'],
          otherGovtAllowance: Boolean(fd.otherGovtAllowance),
          ...(optStr('disabilityCardNo', 40) ? { disabilityCardNo: optStr('disabilityCardNo', 40) } : {}),
          paymentMethod: paymentMethod as ServerApplicationFormDetails['paymentMethod'],
          accountNumber,
          ...(optStr('bankNameBranch', 120) ? { bankNameBranch: optStr('bankNameBranch', 120) } : {}),
          ...(optStr('nidDocName', 120) ? { nidDocName: optStr('nidDocName', 120) } : {}),
          ...(optStr('photoDocName', 120) ? { photoDocName: optStr('photoDocName', 120) } : {}),
          ...(optStr('supportingDocName', 120) ? { supportingDocName: optStr('supportingDocName', 120) } : {}),
          declarationAccepted: true,
        };
      }

      const nowIso = new Date().toISOString();
      const record: ServerApplicationRecord = {
        applicationId,
        trackingCode,
        applicantUid: actor.uid,
        serviceId: body.serviceId,
        officeId: body.officeId,
        applicantName: body.applicantName.trim(),
        division: body.division.trim(),
        district: body.district.trim(),
        status: 'submitted',
        remarks: remarks || 'Online government application submission',
        submittedDateLabel: nowIso.slice(0, 10),
        ...(sanitizedFormDetails ? { formDetails: sanitizedFormDetails } : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const store = readPortalStore();
      const filtered = store.applications.filter(
        (a) => a.applicationId !== record.applicationId
      );
      writePortalStore({
        ...store,
        applications: [record, ...filtered].slice(0, 500),
        updatedAt: nowIso,
      });

      res.status(201).json({ ok: true, application: record });
    }
  );

  app.patch(
    '/api/applications/:applicationId',
    requireUserOrAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const actor = req.portalActor!;
      const applicationId = req.params.applicationId;
      if (!isValidEntityId(applicationId)) {
        res.status(400).json({ error: 'Invalid applicationId.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const store = readPortalStore();
      let idx = store.applications.findIndex(
        (a) => a.applicationId === applicationId
      );

      if (idx === -1) {
        const fb = body?.fallbackRecord as Record<string, unknown> | undefined;
        const canUpsertFromClient =
          fb &&
          typeof fb === 'object' &&
          fb.applicationId === applicationId &&
          isValidEntityId(fb.officeId) &&
          isValidEntityId(fb.serviceId) &&
          typeof fb.applicantName === 'string' &&
          (actor.isAdmin || (actor.role === 'office_staff' && actor.officeId === fb.officeId));

        if (!canUpsertFromClient) {
          res.status(404).json({ error: 'Application not found.' });
          return;
        }

        const nowIso = new Date().toISOString();
        const fbStatus = ['submitted', 'under_review', 'approved', 'rejected'].includes(
          String(fb.status)
        )
          ? (String(fb.status) as ServerApplicationRecord['status'])
          : 'submitted';
        const seeded: ServerApplicationRecord = {
          applicationId,
          trackingCode:
            typeof fb.trackingCode === 'string' && /^[A-Z0-9-]{6,32}$/.test(fb.trackingCode)
              ? fb.trackingCode
              : `DSS-${new Date().getFullYear()}-SYNC`,
          applicantUid: isValidEntityId(fb.applicantUid) ? fb.applicantUid : 'firestore-sync',
          serviceId: fb.serviceId as string,
          officeId: fb.officeId as string,
          applicantName: (fb.applicantName as string).trim().slice(0, 100) || 'Applicant',
          division:
            typeof fb.division === 'string' && fb.division.trim().length >= 2
              ? fb.division.trim().slice(0, 60)
              : 'Dhaka',
          district:
            typeof fb.district === 'string' && fb.district.trim().length >= 2
              ? fb.district.trim().slice(0, 60)
              : 'Dhaka',
          status: fbStatus,
          remarks: typeof fb.remarks === 'string' ? fb.remarks.trim().slice(0, 300) : '',
          submittedDateLabel:
            typeof fb.submittedDateLabel === 'string' && fb.submittedDateLabel.length >= 8
              ? fb.submittedDateLabel.slice(0, 16)
              : nowIso.slice(0, 10),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.applications = [seeded, ...store.applications].slice(0, 500);
        idx = 0;
      }

      const existing = store.applications[idx];
      const nextRemarks =
        typeof body?.remarks === 'string'
          ? body.remarks.trim().slice(0, 300)
          : existing.remarks;
      const nextStatus = body?.status;
      const validStatuses = ['submitted', 'under_review', 'approved', 'rejected'];
      if (
        nextStatus !== undefined &&
        (typeof nextStatus !== 'string' || !validStatuses.includes(nextStatus))
      ) {
        res.status(400).json({ error: 'Invalid application status.' });
        return;
      }

      if (actor.isAdmin) {
        const updated: ServerApplicationRecord = {
          ...existing,
          status:
            (nextStatus as ServerApplicationRecord['status'] | undefined) ||
            existing.status,
          remarks: nextRemarks,
          updatedAt: new Date().toISOString(),
        };
        const nextApps = [...store.applications];
        nextApps[idx] = updated;
        writePortalStore({ ...store, applications: nextApps, updatedAt: updated.updatedAt });
        res.json({ ok: true, application: updated });
        return;
      }

      if (
        actor.role === 'office_staff' &&
        actor.officeId &&
        existing.officeId === actor.officeId
      ) {
        if (existing.status === 'approved' || existing.status === 'rejected') {
          res.status(403).json({
            error: 'Finalized applications cannot be modified by field staff.',
          });
          return;
        }
        const resolvedStatus =
          (nextStatus as ServerApplicationRecord['status'] | undefined) ||
          existing.status;
        if (
          nextStatus !== undefined &&
          !['under_review', 'approved', 'rejected'].includes(resolvedStatus)
        ) {
          res.status(403).json({
            error: 'Office staff can only move applications to under_review, approved, or rejected.',
          });
          return;
        }
        const updated: ServerApplicationRecord = {
          ...existing,
          status: resolvedStatus,
          remarks: nextRemarks,
          updatedAt: new Date().toISOString(),
        };
        const nextApps = [...store.applications];
        nextApps[idx] = updated;
        writePortalStore({ ...store, applications: nextApps, updatedAt: updated.updatedAt });
        res.json({ ok: true, application: updated });
        return;
      }

      if (
        existing.applicantUid === actor.uid &&
        existing.status === 'submitted' &&
        (nextStatus === undefined || nextStatus === 'submitted')
      ) {
        const updated: ServerApplicationRecord = {
          ...existing,
          remarks: nextRemarks,
          updatedAt: new Date().toISOString(),
        };
        const nextApps = [...store.applications];
        nextApps[idx] = updated;
        writePortalStore({ ...store, applications: nextApps, updatedAt: updated.updatedAt });
        res.json({ ok: true, application: updated });
        return;
      }

      res.status(403).json({ error: 'Forbidden: Insufficient permissions.' });
    }
  );

  app.get('/api/applications/track/:code', async (req: Request, res: Response) => {
    const rawCode = typeof req.params.code === 'string' ? req.params.code.trim().toUpperCase() : '';
    if (!/^[A-Z0-9-]{4,32}$/.test(rawCode)) {
      res.status(400).json({ error: 'Invalid tracking code format.' });
      return;
    }

    const store = readPortalStore();
    const match = store.applications.find(
      (a) => a.trackingCode.toUpperCase() === rawCode
    );
    if (!match) {
      res.status(404).json({ error: 'Tracking record not found.' });
      return;
    }

    const actor = await resolvePortalActor(req);
    const canViewName = Boolean(
      actor &&
        (actor.isAdmin ||
          actor.uid === match.applicantUid ||
          (actor.role === 'office_staff' && actor.officeId === match.officeId))
    );

    res.json({
      application: {
        applicationId: match.applicationId,
        trackingCode: match.trackingCode,
        applicantUid: canViewName ? match.applicantUid : 'protected',
        serviceId: match.serviceId,
        officeId: match.officeId,
        applicantName: canViewName ? match.applicantName : 'Verified Applicant',
        division: match.division,
        district: match.district,
        status: match.status,
        remarks: match.remarks,
        submittedDateLabel: match.submittedDateLabel,
        ...(canViewName && match.formDetails ? { formDetails: match.formDetails } : {}),
        updatedAt: match.updatedAt,
      },
    });
  });

  app.get(
    '/api/complaints',
    requireUserOrAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const actor = req.portalActor!;
      const store = readPortalStore();
      let rows: ServerComplaintRecord[];
      if (actor.isAdmin) {
        rows = store.complaints;
      } else if (actor.role === 'office_staff') {
        rows = actor.officeId
          ? store.complaints.filter((c) => c.officeId === actor.officeId)
          : [];
      } else {
        rows = store.complaints.filter((c) => c.citizenUid === actor.uid);
      }
      res.json({ complaints: rows });
    }
  );

  app.post(
    '/api/complaints',
    requireUserOrAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const actor = req.portalActor!;
      const body = req.body as Record<string, unknown>;
      if (
        !isValidEntityId(body?.officeId) ||
        typeof body?.subject !== 'string' ||
        body.subject.trim().length < 3 ||
        body.subject.trim().length > 140 ||
        typeof body?.description !== 'string' ||
        body.description.trim().length < 10 ||
        body.description.trim().length > 1000
      ) {
        res.status(400).json({ error: 'Valid office, subject (3-140), and description (10-1000) required.' });
        return;
      }

      const complaintId = isValidEntityId(body?.complaintId)
        ? body.complaintId
        : `cmp-${Date.now()}-${crypto.randomInt(100, 999)}`;
      const nowIso = new Date().toISOString();
      const record: ServerComplaintRecord = {
        complaintId,
        citizenUid: actor.uid,
        officeId: body.officeId,
        subject: body.subject.trim(),
        description: body.description.trim(),
        status: 'open',
        createdDateLabel: nowIso.slice(0, 10),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const store = readPortalStore();
      writePortalStore({
        ...store,
        complaints: [record, ...store.complaints.filter((c) => c.complaintId !== complaintId)].slice(0, 500),
        updatedAt: nowIso,
      });
      res.status(201).json({ ok: true, complaint: record });
    }
  );

  app.patch(
    '/api/complaints/:complaintId',
    requireUserOrAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const actor = req.portalActor!;
      const complaintId = req.params.complaintId;
      if (!isValidEntityId(complaintId)) {
        res.status(400).json({ error: 'Invalid complaintId.' });
        return;
      }
      const nextStatus = req.body?.status;
      if (!['open', 'in_progress', 'resolved'].includes(String(nextStatus))) {
        res.status(400).json({ error: 'Invalid complaint status.' });
        return;
      }

      const store = readPortalStore();
      let idx = store.complaints.findIndex((c) => c.complaintId === complaintId);
      if (idx === -1) {
        const fb = req.body?.fallbackRecord as Record<string, unknown> | undefined;
        const canUpsert =
          fb &&
          typeof fb === 'object' &&
          fb.complaintId === complaintId &&
          isValidEntityId(fb.officeId) &&
          typeof fb.subject === 'string' &&
          (actor.isAdmin || (actor.role === 'office_staff' && actor.officeId === fb.officeId));
        if (!canUpsert) {
          res.status(404).json({ error: 'Complaint not found.' });
          return;
        }
        const nowIso = new Date().toISOString();
        const seeded: ServerComplaintRecord = {
          complaintId,
          citizenUid: isValidEntityId(fb.citizenUid) ? fb.citizenUid : 'firestore-sync',
          officeId: fb.officeId as string,
          subject: (fb.subject as string).trim().slice(0, 140) || 'Complaint',
          description:
            typeof fb.description === 'string'
              ? fb.description.trim().slice(0, 1000)
              : 'Synced complaint record',
          status: ['open', 'in_progress', 'resolved'].includes(String(fb.status))
            ? (String(fb.status) as ServerComplaintRecord['status'])
            : 'open',
          createdDateLabel:
            typeof fb.createdDateLabel === 'string' && fb.createdDateLabel.length >= 8
              ? fb.createdDateLabel.slice(0, 16)
              : nowIso.slice(0, 10),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.complaints = [seeded, ...store.complaints].slice(0, 500);
        idx = 0;
      }

      const existing = store.complaints[idx];
      if (!actor.isAdmin) {
        const staffAllowed =
          actor.role === 'office_staff' &&
          Boolean(actor.officeId) &&
          existing.officeId === actor.officeId &&
          existing.status !== 'resolved' &&
          ['in_progress', 'resolved'].includes(String(nextStatus));
        if (!staffAllowed) {
          res.status(403).json({ error: 'Forbidden: Insufficient permissions to update complaint.' });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const nextList = [...store.complaints];
      nextList[idx] = {
        ...existing,
        status: nextStatus as ServerComplaintRecord['status'],
        updatedAt: nowIso,
      };
      writePortalStore({ ...store, complaints: nextList, updatedAt: nowIso });
      res.json({ ok: true, complaint: nextList[idx] });
    }
  );

  app.get(
    '/api/documents',
    requireUserOrAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const actor = req.portalActor!;
      const store = readPortalStore();
      const rows =
        actor.isAdmin || actor.role === 'office_staff'
          ? store.documents
          : store.documents.filter((d) => d.ownerUid === actor.uid);
      res.json({ documents: rows });
    }
  );

  app.post(
    '/api/documents',
    requireUserOrAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const actor = req.portalActor!;
      const body = req.body as Record<string, unknown>;
      const validTypes = ['nid_copy', 'birth_cert', 'income_cert', 'medical_cert', 'photo'];
      if (
        !isValidEntityId(body?.applicationId) ||
        !validTypes.includes(String(body?.docType)) ||
        typeof body?.fileName !== 'string' ||
        body.fileName.trim().length < 3 ||
        body.fileName.trim().length > 120
      ) {
        res.status(400).json({ error: 'Valid applicationId, docType, and fileName required.' });
        return;
      }

      const documentId = isValidEntityId(body?.documentId)
        ? body.documentId
        : `doc-${Date.now()}-${crypto.randomInt(100, 999)}`;
      const nowIso = new Date().toISOString();
      const record: ServerDocumentRecord = {
        documentId,
        ownerUid: actor.uid,
        applicationId: body.applicationId,
        docType: body.docType as ServerDocumentRecord['docType'],
        fileName: body.fileName.trim(),
        verifiedStatus: 'pending',
        uploadedDateLabel: nowIso.slice(0, 10),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const store = readPortalStore();
      writePortalStore({
        ...store,
        documents: [record, ...store.documents.filter((d) => d.documentId !== documentId)].slice(0, 500),
        updatedAt: nowIso,
      });
      res.status(201).json({ ok: true, document: record });
    }
  );

  app.patch(
    '/api/documents/:documentId',
    requireUserOrAdminAuth,
    (req: AuthedRequest, res: Response) => {
      const actor = req.portalActor!;
      if (!actor.isAdmin && actor.role !== 'office_staff') {
        res.status(403).json({ error: 'Forbidden: Staff or admin permission required.' });
        return;
      }
      const documentId = req.params.documentId;
      if (!isValidEntityId(documentId)) {
        res.status(400).json({ error: 'Invalid documentId.' });
        return;
      }
      const nextStatus = req.body?.verifiedStatus;
      if (!['pending', 'verified', 'rejected'].includes(String(nextStatus))) {
        res.status(400).json({ error: 'Invalid verifiedStatus.' });
        return;
      }

      const store = readPortalStore();
      let idx = store.documents.findIndex((d) => d.documentId === documentId);
      if (idx === -1) {
        const fb = req.body?.fallbackRecord as Record<string, unknown> | undefined;
        const validTypes = ['nid_copy', 'birth_cert', 'income_cert', 'medical_cert', 'photo'];
        const canUpsert =
          fb &&
          typeof fb === 'object' &&
          fb.documentId === documentId &&
          isValidEntityId(fb.applicationId) &&
          typeof fb.fileName === 'string';
        if (!canUpsert) {
          res.status(404).json({ error: 'Document not found.' });
          return;
        }
        const nowIso = new Date().toISOString();
        const seeded: ServerDocumentRecord = {
          documentId,
          ownerUid: isValidEntityId(fb.ownerUid) ? fb.ownerUid : 'firestore-sync',
          applicationId: fb.applicationId as string,
          docType: validTypes.includes(String(fb.docType))
            ? (String(fb.docType) as ServerDocumentRecord['docType'])
            : 'nid_copy',
          fileName: (fb.fileName as string).trim().slice(0, 120) || 'document',
          verifiedStatus: 'pending',
          uploadedDateLabel:
            typeof fb.uploadedDateLabel === 'string' && fb.uploadedDateLabel.length >= 8
              ? fb.uploadedDateLabel.slice(0, 16)
              : nowIso.slice(0, 10),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.documents = [seeded, ...store.documents].slice(0, 500);
        idx = 0;
      }

      const nowIso = new Date().toISOString();
      const nextList = [...store.documents];
      nextList[idx] = {
        ...nextList[idx],
        verifiedStatus: nextStatus as ServerDocumentRecord['verifiedStatus'],
        updatedAt: nowIso,
      };
      writePortalStore({ ...store, documents: nextList, updatedAt: nowIso });
      res.json({ ok: true, document: nextList[idx] });
    }
  );

  app.post('/api/contact', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({ error: 'Too many submissions. Please wait a moment.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (
      name.length < 2 ||
      name.length > 100 ||
      email.length < 5 ||
      email.length > 150 ||
      !email.includes('@') ||
      message.length < 5 ||
      message.length > 800
    ) {
      res.status(400).json({ error: 'Valid name, email, and message (5-800 chars) are required.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const inquiry: ServerContactInquiry = {
      inquiryId: `inq-${Date.now()}-${crypto.randomInt(100, 999)}`,
      name,
      email,
      message,
      createdAt: nowIso,
    };

    const store = readPortalStore();
    writePortalStore({
      ...store,
      contacts: [inquiry, ...store.contacts].slice(0, 300),
      updatedAt: nowIso,
    });
    res.status(201).json({ ok: true, inquiryId: inquiry.inquiryId });
  });

  app.get('/api/contact', requireAdminAuth, (_req: Request, res: Response) => {
    const store = readPortalStore();
    res.json({ contacts: store.contacts });
  });

  app.delete(
    '/api/contact/:inquiryId',
    requireAdminAuth,
    (req: Request, res: Response) => {
      const inquiryId = req.params.inquiryId;
      if (!isValidEntityId(inquiryId)) {
        res.status(400).json({ error: 'Invalid inquiryId.' });
        return;
      }
      const store = readPortalStore();
      const nextContacts = store.contacts.filter((c) => c.inquiryId !== inquiryId);
      writePortalStore({
        ...store,
        contacts: nextContacts,
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true, contacts: nextContacts });
    }
  );

  // Ensure unknown API endpoints always return JSON rather than HTML fallback
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Express JSON error handler for malformed payloads, oversized uploads, or unexpected faults
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err && typeof err === 'object' && 'type' in err) {
      const errType = String((err as { type?: string }).type || '');
      if (errType === 'entity.too.large') {
        res.status(413).json({ error: 'Request payload is too large.' });
        return;
      }
      if (errType === 'entity.parse.failed') {
        res.status(400).json({ error: 'Invalid JSON request payload.' });
        return;
      }
    }
    console.error('[apiApp] Unhandled middleware error:', err);
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
      res.status(500).json({ error: 'Internal server error.' });
      return;
    }
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  return app;
}
