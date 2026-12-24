import type { VercelRequest, VercelResponse } from '@vercel/node';
import { BlobNotFoundError } from '@vercel/blob';

const COOKIE_NAME = 'admin_session';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export function checkAdminPasswordConfigured(): string | null {
  return process.env.ADMIN_PASSWORD || null;
}

export function checkBlobConfigured(): { type: 'token' | 'oidc'; value: string } | null {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return { type: 'token', value: process.env.BLOB_READ_WRITE_TOKEN };
  }
  if (process.env.BLOB_STORE_ID) {
    return { type: 'oidc', value: process.env.BLOB_STORE_ID };
  }
  return null;
}

export function requireBlobConfigured(res: VercelResponse): boolean {
  const config = checkBlobConfigured();
  if (!config) {
    res.status(503).json({ 
      error: 'Blob storage not configured. Set BLOB_READ_WRITE_TOKEN or BLOB_STORE_ID.' 
    });
    return false;
  }
  return true;
}

export function checkContentApiTokenConfigured(): string | null {
  return process.env.CONTENT_API_TOKEN || null;
}

export function requireEnvVar(
  res: VercelResponse,
  name: string,
  value: string | null
): boolean {
  if (!value) {
    res.status(503).json({ error: `${name} not configured` });
    return false;
  }
  return true;
}

function getSecretKey(): string | null {
  return process.env.ADMIN_PASSWORD || null;
}

function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

export function createSessionToken(): string | null {
  const secretKey = getSecretKey();
  if (!secretKey) return null;
  const timestamp = Date.now().toString(36);
  const payload = `${secretKey}:${timestamp}`;
  const signature = simpleHash(payload + secretKey);
  return Buffer.from(`${timestamp}:${signature}`).toString('base64');
}

export function verifySessionToken(token: string): boolean {
  try {
    const secretKey = getSecretKey();
    if (!secretKey) return false;
    
    const decoded = Buffer.from(token, 'base64').toString();
    const [timestamp, signature] = decoded.split(':');
    if (!timestamp || !signature) return false;
    
    const tokenAge = Date.now() - parseInt(timestamp, 36);
    if (tokenAge > COOKIE_MAX_AGE * 1000) return false;
    
    const expectedSignature = simpleHash(`${secretKey}:${timestamp}` + secretKey);
    return signature === expectedSignature;
  } catch {
    return false;
  }
}

export function setAuthCookie(res: VercelResponse): boolean {
  const token = createSessionToken();
  if (!token) return false;
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${token}; HttpOnly; ${secure ? 'Secure; ' : ''}SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}; Path=/`);
  return true;
}

export function clearAuthCookie(res: VercelResponse): void {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Max-Age=0; Path=/`);
}

export function isAuthenticated(req: VercelRequest): boolean {
  const cookies = req.headers.cookie || '';
  const match = cookies.match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
  if (!match) return false;
  return verifySessionToken(match[1]);
}

export function verifyPassword(password: string): boolean {
  const secretKey = getSecretKey();
  if (!secretKey) return false;
  return password === secretKey;
}

export function verifyContentApiToken(authHeader: string | undefined): boolean {
  if (!authHeader) return false;
  const token = authHeader.replace('Bearer ', '');
  const expectedToken = process.env.CONTENT_API_TOKEN;
  if (!expectedToken) return false;
  return token === expectedToken;
}

export function requireAuth(req: VercelRequest, res: VercelResponse): boolean {
  if (!isAuthenticated(req)) {
    res.status(401).json({ error: 'Unauthorized' });
    return false;
  }
  return true;
}

export function handleBlobError(error: unknown, res: VercelResponse): void {
  if (error && typeof error === 'object' && 'name' in error && error.name === 'BlobReadError') {
    const e = error as unknown as { message: string; statusCode?: number };
    res.status(e.statusCode || 503).json({ error: e.message });
  } else if (error instanceof BlobNotFoundError) {
    res.status(404).json({ error: 'File not found' });
  } else {
    console.error('Unexpected error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
