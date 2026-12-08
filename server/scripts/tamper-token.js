// Prints <token> with the role in its payload changed to "admin", keeping the ORIGINAL
// header and signature. The signature no longer matches, so the server must answer 401.
//   node scripts/tamper-token.js <token>
const [header, payload, signature] = (process.argv[2] ?? '').split('.');
if (!signature) {
  console.error('usage: node scripts/tamper-token.js <token>');
  process.exit(1);
}
const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
claims.role = 'admin';
const tampered = Buffer.from(JSON.stringify(claims)).toString('base64url');
console.log([header, tampered, signature].join('.'));