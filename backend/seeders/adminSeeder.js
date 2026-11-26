const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from backend/.env or root .env
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config();

const mongoose = require('mongoose');
const AdminUser = require('../models/AdminUser');
const { hashPassword } = require('../utils/authUtils');

const seedAdmin = async () => {
  const isStandalone = require.main === module;
  let shouldDisconnect = false;

  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }

    if (mongoose.connection.readyState === 0) {
      const conn = await mongoose.connect(mongoUri);
      console.log(`[AdminSeeder] Connected to MongoDB Atlas: ${conn.connection.host} (${conn.connection.name})`);
      shouldDisconnect = true;
    }

    const email = (
      process.env.INITIAL_ADMIN_EMAIL ||
      'admin@college.com'
    ).trim().toLowerCase();

    const rawPassword =
      process.env.INITIAL_ADMIN_PASSWORD || 'Admin@12345';

    let admin = await AdminUser.findOne({ email });
    const passwordHash = await hashPassword(rawPassword);

    if (admin) {
      admin.email = email;
      admin.passwordHash = passwordHash;
      await admin.save();
      console.log(`[AdminSeeder] Admin account verified & updated for ${email}`);
    } else {
      admin = await AdminUser.create({
        email,
        passwordHash,
      });
      console.log(`[AdminSeeder] Initial admin account created successfully for ${email}`);
    }

    return admin;
  } catch (error) {
    console.error('[AdminSeeder] Error:', error.message);
    throw error;
  } finally {
    if (isStandalone && shouldDisconnect) {
      await mongoose.disconnect();
      console.log('[AdminSeeder] Disconnected from MongoDB Atlas');
    }
  }
};

if (require.main === module) {
  seedAdmin();
}

module.exports = seedAdmin;
