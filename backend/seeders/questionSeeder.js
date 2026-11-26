const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config();

const mongoose = require('mongoose');
const Subject = require('../models/Subject');
const Question = require('../models/Question');
const AdminUser = require('../models/AdminUser');

const seedQuestions = async () => {
  const isStandalone = require.main === module;
  let shouldDisconnect = false;

  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }

    if (mongoose.connection.readyState === 0) {
      const conn = await mongoose.connect(mongoUri);
      console.log(`[QuestionSeeder] Connected to MongoDB Atlas: ${conn.connection.host} (${conn.connection.name})`);
      shouldDisconnect = true;
    }

    const admin = await AdminUser.findOne();

    // Fetch Subjects
    const csSubject = await Subject.findOne({ department: 'CS', code: 'CS101' });
    const isSubject = await Subject.findOne({ department: 'IS', code: 'IS101' });
    const mgtSubject = await Subject.findOne({ department: 'Management', code: 'MGT101' });

    if (!csSubject || !isSubject || !mgtSubject) {
      throw new Error('Required subjects (CS101, IS101, MGT101) not found. Run subjectSeeder first.');
    }

    const questionBanks = [
      {
        subject: csSubject._id,
        subjectCode: csSubject.code,
        questions: [
          {
            text: 'What is the time complexity of binary search in sorted array?',
            options: ['O(1)', 'O(log n)', 'O(n)', 'O(n^2)'],
            correctIndex: 1,
          },
          {
            text: 'Which data structure follows the LIFO principle?',
            options: ['Queue', 'Stack', 'Linked List', 'Tree'],
            correctIndex: 1,
          },
          {
            text: 'Which data structure follows the FIFO principle?',
            options: ['Queue', 'Stack', 'Graph', 'Hash Map'],
            correctIndex: 0,
          },
          {
            text: 'What is the base case in a recursive function?',
            options: ['Condition to stop recursion', 'The first line of code', 'An infinite loop', 'A syntax error'],
            correctIndex: 0,
          },
          {
            text: 'Which sorting algorithm has the best average-case performance?',
            options: ['Bubble Sort', 'Insertion Sort', 'Merge Sort', 'Selection Sort'],
            correctIndex: 2,
          },
          {
            text: 'In JavaScript, which operator compares value without type coercion?',
            options: ['==', '===', '!=', '='],
            correctIndex: 1,
          },
          {
            text: 'What does CSS stand for in web technologies?',
            options: ['Computer Style Sheets', 'Cascading Style Sheets', 'Creative Style System', 'Coded Style Syntax'],
            correctIndex: 1,
          },
          {
            text: 'What does RAM stand for in computer hardware?',
            options: ['Random Access Memory', 'Read Only Memory', 'Rapid Action Module', 'Run Application Main'],
            correctIndex: 0,
          },
          {
            text: 'What is the primary key in a relational database?',
            options: ['A unique identifier for each record', 'Any text column', 'A foreign key from another table', 'A nullable field'],
            correctIndex: 0,
          },
          {
            text: 'Which protocol is used for secure web browsing?',
            options: ['HTTP', 'FTP', 'HTTPS', 'SMTP'],
            correctIndex: 2,
          },
          {
            text: 'Which tag is used to create an unordered list in HTML?',
            options: ['<ol>', '<ul>', '<li>', '<list>'],
            correctIndex: 1,
          },
          {
            text: 'What is a boolean data type?',
            options: ['A number', 'A string of characters', 'A value that can be true or false', 'An array of items'],
            correctIndex: 2,
          },
        ],
      },
      {
        subject: isSubject._id,
        subjectCode: isSubject.code,
        questions: [
          {
            text: 'What does SQL stand for in database management?',
            options: ['Structured Query Language', 'Simple Question Language', 'Standard Quality Logic', 'Server Query Link'],
            correctIndex: 0,
          },
          {
            text: 'Which key establishes a relationship between two database tables?',
            options: ['Primary Key', 'Foreign Key', 'Candidate Key', 'Composite Key'],
            correctIndex: 1,
          },
          {
            text: 'What is the main purpose of database normalization?',
            options: ['Increase data redundancy', 'Reduce data redundancy and anomalies', 'Make tables larger', 'Slow down query execution'],
            correctIndex: 1,
          },
          {
            text: 'Which SQL command is used to retrieve data from a database table?',
            options: ['UPDATE', 'INSERT', 'SELECT', 'DELETE'],
            correctIndex: 2,
          },
          {
            text: 'What does DBMS stand for?',
            options: ['Database Management System', 'Data Basic Module Software', 'Digital Business Management Server', 'Direct Base Memory Storage'],
            correctIndex: 0,
          },
        ],
      },
      {
        subject: mgtSubject._id,
        subjectCode: mgtSubject.code,
        questions: [
          {
            text: 'What are the four primary functions of management?',
            options: ['Planning, Organizing, Leading, Controlling', 'Buying, Selling, Accounting, Marketing', 'Hiring, Firing, Promoting, Training', 'Designing, Coding, Testing, Deploying'],
            correctIndex: 0,
          },
          {
            text: 'In a SWOT analysis, what do the letters stand for?',
            options: ['Strengths, Weaknesses, Opportunities, Threats', 'Sales, Work, Operations, Tasks', 'Skills, Wisdom, Objectives, Tactics', 'Strategy, Workflow, Output, Time'],
            correctIndex: 0,
          },
          {
            text: 'What does SMART stand for in goal-setting?',
            options: ['Specific, Measurable, Achievable, Relevant, Time-bound', 'Simple, Modern, Actionable, Real, Tested', 'Strict, Monitored, Accurate, Reliable, Tracked', 'Strategic, Meaningful, Applicable, Reasonable, True'],
            correctIndex: 0,
          },
          {
            text: 'What is the primary difference between a manager and a leader?',
            options: ['Managers focus on processes and systems, while leaders inspire and guide people', 'Managers only work with finances', 'Leaders do not have teams', 'There is no difference'],
            correctIndex: 0,
          },
          {
            text: 'What is organizational culture?',
            options: ['The shared values, beliefs, and behaviors within an organization', 'The company dress code only', 'The physical building architecture', 'The legal registration documents'],
            correctIndex: 0,
          },
        ],
      },
    ];

    let totalCreated = 0;
    let totalUpdated = 0;

    for (const bank of questionBanks) {
      console.log(`[QuestionSeeder] Processing questions for ${bank.subjectCode}...`);
      for (const q of bank.questions) {
        const existing = await Question.findOne({
          subject: bank.subject,
          text: q.text,
        });

        if (existing) {
          existing.options = q.options;
          existing.correctIndex = q.correctIndex;
          if (admin && !existing.createdBy) existing.createdBy = admin._id;
          await existing.save();
          totalUpdated++;
        } else {
          await Question.create({
            subject: bank.subject,
            text: q.text,
            options: q.options,
            correctIndex: q.correctIndex,
            createdBy: admin ? admin._id : null,
          });
          totalCreated++;
        }
      }
    }

    console.log(`[QuestionSeeder] Completed: ${totalCreated} questions created, ${totalUpdated} questions verified/updated.`);
    return { totalCreated, totalUpdated };
  } catch (error) {
    console.error('[QuestionSeeder] Error:', error.message);
    throw error;
  } finally {
    if (isStandalone && shouldDisconnect) {
      await mongoose.disconnect();
      console.log('[QuestionSeeder] Disconnected from MongoDB Atlas');
    }
  }
};

if (require.main === module) {
  seedQuestions();
}

module.exports = seedQuestions;
