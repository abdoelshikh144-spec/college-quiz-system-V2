const express = require('express');
const router = express.Router();
const multer = require('multer');
const {
  getAdminQuestions,
  createQuestion,
  deleteQuestion,
  importQuestionsJson,
  extractQuestionsFromImage,
} = require('../controllers/questionController');
const { requireAdminAuth } = require('../middleware/authMiddleware');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB limit for images and JSON
});

// All question management routes are admin protected
router.use(requireAdminAuth);

router.get('/', getAdminQuestions);
router.post('/', createQuestion);
router.delete('/:id', deleteQuestion);
router.post('/import', upload.single('file'), importQuestionsJson);
router.post('/extract-image', upload.single('image'), extractQuestionsFromImage);

module.exports = router;
