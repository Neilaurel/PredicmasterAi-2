import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';
import { DecodedIdToken } from 'firebase-admin/auth';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: any;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // Allow guest mode for analysis & search without forcing Firebase token
    return next();
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;

    // Softly attempt to sync with Cloud SQL if available
    try {
      const email = decodedToken.email || 'unknown@domain.com';
      const dbUser = await getOrCreateUser(decodedToken.uid, email);
      req.dbUser = dbUser;
    } catch (dbError) {
      console.warn('Cloud SQL user sync bypassed (database unavailable or not configured):', dbError instanceof Error ? dbError.message : dbError);
    }

    next();
  } catch (error: any) {
    console.warn('Token verification warning (proceeding as guest):', error.message);
    next();
  }
};
