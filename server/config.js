//All server settings in one place, read from the environment(node -- env-file=.env).
//imported by server.jsand the auth middleware.importing this file checks the JWT
// secret, so the server stops before it ever listens with a weak or missing secret

export const PORT = process.env.PORT || 3000;
export const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
export const BCRYPT_COST = 12;

export const JWT_SECRET = process.env.JWT_SECRET;

if (typeof JWT_SECRET !== 'string' || JWT_SECRET.length < 32) {
  console.error(
    'JWT_SECRET is missing or shorter than 32 characters.\n' +
      'Generate one with:\n' +
      '  node -e "console.log(crypto.randomBytes(48).toString(\'base64url\'))"\n' +
      'and put it in server/.env as JWT_SECRET=...'
  );
  process.exit(1);
}

