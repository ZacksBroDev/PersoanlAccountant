import * as argon2 from 'argon2';
import { cookies } from 'next/headers';
import { prisma } from './db';
import crypto from 'crypto';

const SESSION_COOKIE_NAME = 'session_token';
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Rate limiting constants
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536, // 64 MB
    timeCost: 3,
    parallelism: 4,
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export async function createSession(
  userId: string,
  ipAddress?: string,
  userAgent?: string
): Promise<string> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await prisma.session.create({
    data: {
      userId,
      token,
      expiresAt,
      ipAddress,
      userAgent,
    },
  });

  return token;
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DURATION_MS / 1000,
  });
}

export async function getSessionToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function validateSession(): Promise<{
  user: { id: string; email: string } | null;
  session: { id: string; expiresAt: Date } | null;
}> {
  const token = await getSessionToken();
  
  if (!token) {
    return { user: null, session: null };
  }

  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: { select: { id: true, email: true } } },
  });

  if (!session || session.expiresAt < new Date()) {
    // Clean up expired session
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    }
    return { user: null, session: null };
  }

  // Extend session if it's more than halfway through
  const halfwayPoint = new Date(session.expiresAt.getTime() - SESSION_DURATION_MS / 2);
  if (new Date() > halfwayPoint) {
    await prisma.session.update({
      where: { id: session.id },
      data: { expiresAt: new Date(Date.now() + SESSION_DURATION_MS) },
    });
  }

  return {
    user: session.user,
    session: { id: session.id, expiresAt: session.expiresAt },
  };
}

export async function destroySession(): Promise<void> {
  const token = await getSessionToken();
  
  if (token) {
    await prisma.session.deleteMany({ where: { token } });
  }

  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function recordLoginAttempt(
  ipAddress: string,
  email: string,
  success: boolean
): Promise<void> {
  await prisma.loginAttempt.create({
    data: { ipAddress, email, success },
  });

  // Clean up old attempts (older than 24 hours)
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  await prisma.loginAttempt.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
}

export async function checkRateLimitByIP(ipAddress: string): Promise<{
  allowed: boolean;
  remainingAttempts: number;
  lockoutEndsAt?: Date;
}> {
  const windowStart = new Date(Date.now() - LOCKOUT_DURATION_MS);

  const recentAttempts = await prisma.loginAttempt.findMany({
    where: {
      ipAddress,
      createdAt: { gte: windowStart },
      success: false,
    },
    orderBy: { createdAt: 'desc' },
  });

  const failedCount = recentAttempts.length;

  if (failedCount >= MAX_LOGIN_ATTEMPTS) {
    const oldestAttempt = recentAttempts[recentAttempts.length - 1];
    const lockoutEndsAt = new Date(oldestAttempt.createdAt.getTime() + LOCKOUT_DURATION_MS);
    
    return {
      allowed: false,
      remainingAttempts: 0,
      lockoutEndsAt,
    };
  }

  return {
    allowed: true,
    remainingAttempts: MAX_LOGIN_ATTEMPTS - failedCount,
  };
}

export async function clearLoginAttemptsForIP(ipAddress: string): Promise<void> {
  await prisma.loginAttempt.deleteMany({
    where: { ipAddress, success: false },
  });
}

// Cleanup old sessions (call periodically)
export async function cleanupExpiredSessions(): Promise<number> {
  const result = await prisma.session.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  return result.count;
}
