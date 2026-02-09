import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { 
  verifyPassword, 
  createSession, 
  setSessionCookie,
  recordLoginAttempt,
  checkRateLimitByIP,
  clearLoginAttemptsForIP
} from '@/lib/auth';
import { loginSchema } from '@/lib/validations';

export async function POST(request: NextRequest) {
  try {
    // Get IP address for rate limiting
    const forwarded = request.headers.get('x-forwarded-for');
    const ipAddress = forwarded?.split(',')[0]?.trim() || 
                      request.headers.get('x-real-ip') || 
                      'unknown';

    // Check rate limit
    const rateLimit = await checkRateLimitByIP(ipAddress);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { 
          error: 'Too many login attempts. Please try again later.',
          lockoutEndsAt: rateLimit.lockoutEndsAt,
        },
        { status: 429 }
      );
    }

    // Parse and validate request body
    const body = await request.json();
    const validation = loginSchema.safeParse(body);
    
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.errors[0].message },
        { status: 400 }
      );
    }

    const { email, password } = validation.data;

    // Find user
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      await recordLoginAttempt(ipAddress, email, false);
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    // Verify password
    const isValid = await verifyPassword(user.passwordHash, password);
    
    if (!isValid) {
      await recordLoginAttempt(ipAddress, email, false);
      return NextResponse.json(
        { 
          error: 'Invalid email or password',
          remainingAttempts: rateLimit.remainingAttempts - 1,
        },
        { status: 401 }
      );
    }

    // Success - clear failed attempts and create session
    await clearLoginAttemptsForIP(ipAddress);
    await recordLoginAttempt(ipAddress, email, true);
    
    const userAgent = request.headers.get('user-agent') || undefined;
    const sessionToken = await createSession(user.id, ipAddress, userAgent);
    await setSessionCookie(sessionToken);

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { error: 'An unexpected error occurred' },
      { status: 500 }
    );
  }
}
