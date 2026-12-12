import type { VercelRequest, VercelResponse } from '@vercel/node';

const COOKIE_NAME = 'admin_session';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function getSecretKey(): string {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    throw new Error('ADMIN_PASSWORD environment variable is not set');
  }
  return password;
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

export function createSessionToken(): string {
  const timestamp = Date.now().toString(36);
  const payload = `${getSecretKey()}:${timestamp}`;
  const signature = simpleHash(payload + getSecretKey());
  return Buffer.from(`${timestamp}:${signature}`).toString('base64');
}

export function verifySessionToken(token: string): boolean {
  try {
    const decoded = Buffer.from(token, 'base64').toString();
    const [timestamp, signature] = decoded.split(':');
    if (!timestamp || !signature) return false;
    
    const tokenAge = Date.now() - parseInt(timestamp, 36);
    if (tokenAge > COOKIE_MAX_AGE * 1000) return false;
    
    const expectedSignature = simpleHash(`${getSecretKey()}:${timestamp}` + getSecretKey());
    return signature === expectedSignature;
  } catch {
    return false;
  }
}

export function setAuthCookie(res: VercelResponse): void {
  const token = createSessionToken();
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${token}; HttpOnly; ${secure ? 'Secure; ' : ''}SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}; Path=/`);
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
  return password === getSecretKey();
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
