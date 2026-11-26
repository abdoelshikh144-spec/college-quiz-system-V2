const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config();

const mongoose = require('mongoose');
const Subject = require('../models/Subject');
const AdminUser = require('../models/AdminUser');

const seedSubjects = async () => {
  const isStandalone = require.main === module;
  let shouldDisconnect = false;

  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }

    if (mongoose.connection.readyState === 0) {
      const conn = await mongoose.connect(mongoUri);
      console.log(`[SubjectSeeder] Connected to MongoDB Atlas: ${conn.connection.host} (${conn.connection.name})`);
      shouldDisconnect = true;
    }

    const admin = await AdminUser.findOne();

    const initialSubjects = [
      {
        department: 'CS',
        code: 'CS101',
        name: 'Algorithms & Problem Solving',
        passingPercentage: 60,
        createdBy: admin ? admin._id : null,
      },
      {
        department: 'IS',
        code: 'IS101',
        name: 'Database Management Systems',
        passingPercentage: 50,
        createdBy: admin ? admin._id : null,
      },
      {
        department: 'Management',
        code: 'MGT101',
        name: 'Principles of Management',
        passingPercentage: 50,
        createdBy: admin ? admin._id : null,
      },
    ];

    const results = [];
    for (const sub of initialSubjects) {
      const existing = await Subject.findOne({
        department: sub.department,
        code: sub.code,
      });

      if (existing) {
        existing.name = sub.name;
        existing.passingPercentage = sub.passingPercentage;
        if (admin && !existing.createdBy) existing.createdBy = admin._id;
        await existing.save();
        console.log(`[SubjectSeeder] Subject verified & updated: [${sub.department}] ${sub.code} - ${sub.name}`);
        results.push(existing);
      } else {
        const created = await Subject.create(sub);
        console.log(`[SubjectSeeder] Subject created: [${sub.department}] ${sub.code} - ${sub.name}`);
        results.push(created);
      }
    }

    return results;
  } catch (error) {
    console.error('[SubjectSeeder] Error:', error.message);
    throw error;
  } finally {
    if (isStandalone && shouldDisconnect) {
      await mongoose.disconnect();
      console.log('[SubjectSeeder] Disconnected from MongoDB Atlas');
    }
  }
};

if (require.main === module) {
  seedSubjects();
}

module.exports = seedSubjects;
