// Prints a token for <userId> that expired one minute ago, signed with the real secret.
// Used by curl-tests.sh for the "expired token" request.
//   node --env-file=.env scripts/make-expired-token.js <userId> [role]
// Setting "exp" in the past is the same as a token whose expiresIn has run out; the other
// way is to start the server with JWT_EXPIRES_IN=10s, log in, and wait 10 seconds.
import jwt from 'jsonwebtoken';

const [userId, role = 'user'] = process.argv.slice(2);
if (!userId || !process.env.JWT_SECRET) {
  console.error('usage: node --env-file=.env scripts/make-expired-token.js <userId> [role]');
  process.exit(1);
}
const expiredOneMinuteAgo = Math.floor(Date.now() / 1000) - 60;
console.log(
  jwt.sign({ role, exp: expiredOneMinuteAgo }, process.env.JWT_SECRET, { algorithm: 'HS256', subject: userId })
);
