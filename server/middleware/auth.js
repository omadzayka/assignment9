import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { JWT_SECRET, JWT_EXPIRES_IN } from '../config.js';

const ALGORITHM = 'HS256';

// The payload holds only the user's id (as the standard "sub" claim) and the role.
// jsonwebtoken adds the standard time claims "iat" (issued at) and "exp" (expires).
export function signToken(user) {
  return jwt.sign({ role: user.role }, JWT_SECRET, {
    algorithm: ALGORITHM,
    subject: String(user._id),
    expiresIn: JWT_EXPIRES_IN,
  });
}

// Every 401 looks the same: the client learns only "you are not authenticated", never
// which check failed. WWW-Authenticate tells the client which scheme the API expects.
export function sendUnauthorized(res, message = 'Authentication required') {
  return res
    .set('WWW-Authenticate', 'Bearer realm="reading-list"')
    .status(401)
    .json({ error: message });
}

// "Authorization: Bearer <token>" -> the token, or null. The scheme name is case-insensitive.
function readBearerToken(req) {
  const match = /^Bearer +([^\s]+)$/i.exec(req.get('Authorization') ?? '');
  return match ? match[1] : null;
}

// Authentication: who is calling? Sets req.user, or answers 401.
export async function requireAuth(req, res, next) {
  const token = readBearerToken(req);
  if (!token) return sendUnauthorized(res);

  let payload;
  try {
    // algorithms is pinned: a token signed with any other algorithm (or "none") is rejected.
    payload = jwt.verify(token, JWT_SECRET, { algorithms: [ALGORITHM] });
  } catch (err) {
    // TokenExpiredError and NotBeforeError are subclasses of JsonWebTokenError:
    // malformed, tampered, wrong signature, expired -> all the client's fault -> 401.
    if (err instanceof jwt.JsonWebTokenError) return sendUnauthorized(res);
    return next(err); // anything else is our problem -> 500
  }

  if (typeof payload.sub !== 'string' || !mongoose.isObjectIdOrHexString(payload.sub)) {
    return sendUnauthorized(res);
  }

  let user;
  try {
    user = await User.findById(payload.sub); // passwordHash is not selected (select: false)
  } catch (err) {
    return next(err); // the database failed: NOT a 401, the error handler answers 500
  }
  if (!user) return sendUnauthorized(res); // valid token, but the account was deleted

  // The role comes from the database, not from the token: a role change takes effect
  // at once, and a token can never claim more than the account really has.
  req.user = user;
  next();
}

// Authorization: is this user allowed? A function that RETURNS a middleware.
// Must run after requireAuth.
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      // A programming mistake (requireAuth missing), not the client's fault -> 500.
      return next(new Error('requireRole used without requireAuth'));
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `This action requires the role: ${roles.join(' or ')}`,
      });
    }
    next();
  };
}
