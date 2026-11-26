const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config();

const mongoose = require('mongoose');
const seedAdmin = require('./adminSeeder');
const seedSubjects = require('./subjectSeeder');
const seedStudents = require('./studentSeeder');
const seedQuestions = require('./questionSeeder');

const runAllSeeders = async () => {
  const isStandalone = require.main === module;
  let shouldDisconnect = false;

  console.log('========================================================');
  console.log('STARTING DATABASE INITIALIZATION / SEEDING (MONGODB ATLAS)');
  console.log('========================================================');

  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }

    if (mongoose.connection.readyState === 0) {
      const conn = await mongoose.connect(mongoUri);
      console.log(`[SeedAll] Connected to MongoDB Atlas: ${conn.connection.host} (${conn.connection.name})`);
      shouldDisconnect = true;
    }

    console.log('\n[1/4] Seeding Admin Account...');
    await seedAdmin();

    console.log('\n[2/4] Seeding Subjects...');
    await seedSubjects();

    console.log('\n[3/4] Seeding Students...');
    await seedStudents();

    console.log('\n[4/4] Seeding Questions...');
    await seedQuestions();

    console.log('\n========================================================');
    console.log('DATABASE INITIALIZATION COMPLETED SUCCESSFULLY 100%!');
    console.log('========================================================\n');
  } catch (error) {
    console.error('\n[SeedAll] Seeding process failed:', error.message);
    throw error;
  } finally {
    if (isStandalone && shouldDisconnect) {
      await mongoose.disconnect();
      console.log('[SeedAll] Disconnected from MongoDB Atlas');
    }
  }
};

if (require.main === module) {
  runAllSeeders();
}

module.exports = runAllSeeders;
