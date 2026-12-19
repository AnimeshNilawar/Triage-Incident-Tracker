// Makes a user an admin.
//
//   npm run make-admin -- <email>                       promote an existing account
//   npm run make-admin -- <email> <password> "<name>"   create a new admin account
//
// Promoting is the safer route: register in the app first, then promote, so
// the password never appears in your shell history.
const dns = require('dns');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const User = require('../src/models/User');

// Same DNS override as src/server.js, so the Atlas SRV lookup works here too.
dns.setServers(['8.8.8.8', '8.8.4.4']);

async function main() {
  const [rawEmail, password, name = 'Admin'] = process.argv.slice(2);
  if (!rawEmail) {
    throw new Error('Usage: npm run make-admin -- <email> [<password> "<name>"]');
  }
  const email = rawEmail.trim().toLowerCase();

  await connectDB();

  const existing = await User.findOne({ email });
  if (existing) {
    existing.globalRole = 'admin';
    existing.isActive = true;
    await existing.save();
    console.log(`Promoted ${email} to admin.`);
    return;
  }

  if (!password) {
    throw new Error(`No account for ${email}. Register it in the app first, or pass a password to create it.`);
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Password must be at least 8 characters and at most 72 bytes.');
  }

  await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 10),
    globalRole: 'admin',
  });
  console.log(`Created admin account ${email}.`);
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
