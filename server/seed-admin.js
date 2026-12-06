// npm run seed-admin: creates (or replaces) ONE administrator from ADMIN_EMAIL and
// ADMIN_PASSWORD in .env. The only way to get an admin account: the API never makes one.
// If an account with this email already exists, its password is replaced and it
// becomes an admin; its books are kept. Nothing else in the database is touched.
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import User from './models/User.js';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;

if (!email) {
  console.error('ADMIN_EMAIL is missing. Set it in server/.env.');
  process.exit(1);
}
if (!password) {
  console.error('ADMIN_PASSWORD is missing. Set it in server/.env (8 characters to 72 bytes).');
  process.exit(1);
}
if (password.length < 8 || Buffer.byteLength(password) > 72) {
  console.error('ADMIN_PASSWORD must have at least 8 characters and at most 72 bytes.');
  process.exit(1);
}

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  await User.init(); // the unique email index exists

  const passwordHash = await bcrypt.hash(password, 12);
  let admin = await User.findOne({ email: email.trim().toLowerCase() });
  const existed = Boolean(admin);
  if (admin) {
    admin.set({ passwordHash, role: 'admin' });
  } else {
    admin = new User({ email, passwordHash, role: 'admin' });
  }
  await admin.save(); // validates the email format too

  console.log(`${existed ? 'Replaced' : 'Created'} administrator ${admin.email}.`);
} catch (err) {
  console.error('seed-admin failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
