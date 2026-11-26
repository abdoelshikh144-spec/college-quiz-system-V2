const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config();

const mongoose = require('mongoose');
const Student = require('../models/Student');

const seedStudents = async () => {
  const isStandalone = require.main === module;
  let shouldDisconnect = false;

  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }

    if (mongoose.connection.readyState === 0) {
      const conn = await mongoose.connect(mongoUri);
      console.log(`[StudentSeeder] Connected to MongoDB Atlas: ${conn.connection.host} (${conn.connection.name})`);
      shouldDisconnect = true;
    }

    const initialStudents = [
      {
        studentId: 'ST2024001',
        fullName: 'Mohamed Ahmed Ibrahim',
        department: 'CS',
      },
      {
        studentId: 'ST2024002',
        fullName: 'Sara Mahmoud Ali',
        department: 'IS',
      },
      {
        studentId: 'ST2024003',
        fullName: 'Omar Khaled Hassan',
        department: 'Management',
      },
    ];

    const results = [];
    for (const stu of initialStudents) {
      const existing = await Student.findOne({ studentId: stu.studentId });

      if (existing) {
        existing.fullName = stu.fullName;
        existing.department = stu.department;
        await existing.save();
        console.log(`[StudentSeeder] Student verified & updated: ${stu.studentId} - ${stu.fullName} (${stu.department})`);
        results.push(existing);
      } else {
        const created = await Student.create(stu);
        console.log(`[StudentSeeder] Student created: ${stu.studentId} - ${stu.fullName} (${stu.department})`);
        results.push(created);
      }
    }

    return results;
  } catch (error) {
    console.error('[StudentSeeder] Error:', error.message);
    throw error;
  } finally {
    if (isStandalone && shouldDisconnect) {
      await mongoose.disconnect();
      console.log('[StudentSeeder] Disconnected from MongoDB Atlas');
    }
  }
};

if (require.main === module) {
  seedStudents();
}

module.exports = seedStudents;
