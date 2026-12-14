import { describe, it, expect, vi, beforeEach } from 'vitest';
import { requireAuth, AuthRequest } from '../middleware/auth.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

// Mock adminAuth
vi.mock('../lib/firebase-admin.ts', () => ({
  adminAuth: {
    verifyIdToken: vi.fn(),
  },
}));

// Mock getOrCreateUser
vi.mock('../db/users.ts', () => ({
  getOrCreateUser: vi.fn().mockResolvedValue({ id: 'user-123', email: 'test@example.com' }),
}));

describe('requireAuth Middleware Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should proceed in guest mode when Authorization header is missing', async () => {
    const req = {
      headers: {},
    } as unknown as AuthRequest;

    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as any;

    const next = vi.fn();

    await requireAuth(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.user).toBeUndefined();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('should proceed in guest mode for non-Bearer Authorization header format', async () => {
    const req = {
      headers: {
        authorization: 'Basic dXNlcjpwYXNz',
      },
    } as unknown as AuthRequest;

    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as any;

    const next = vi.fn();

    await requireAuth(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.user).toBeUndefined();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('should fall back to guest mode when token verification fails', async () => {
    (adminAuth.verifyIdToken as any).mockRejectedValue(new Error('Firebase ID token has expired'));

    const req = {
      headers: {
        authorization: 'Bearer invalid_or_expired_token',
      },
    } as unknown as AuthRequest;

    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as any;

    const next = vi.fn();

    await requireAuth(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.user).toBeUndefined();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('should authenticate valid Bearer token and attach user to request object', async () => {
    const mockDecodedToken = {
      uid: 'firebase-user-123',
      email: 'verified@example.com',
    };
    (adminAuth.verifyIdToken as any).mockResolvedValue(mockDecodedToken);

    const req = {
      headers: {
        authorization: 'Bearer valid_jwt_token',
      },
    } as unknown as AuthRequest;

    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as any;

    const next = vi.fn();

    await requireAuth(req, res, next);

    expect(adminAuth.verifyIdToken).toHaveBeenCalledWith('valid_jwt_token');
    expect(req.user).toEqual(mockDecodedToken);
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });
});
