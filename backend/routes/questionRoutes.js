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

// Ensure Multer errors always return structured JSON instead of plain text
const handleUploadSingle = (fieldName) => (req, res, next) => {
  const middleware = upload.single(fieldName);
  middleware(req, res, (err) => {
    if (err) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({
        success: false,
        message: 'File upload failed',
        error: err.message || 'Invalid file upload request',
      });
    }
    return next();
  });
};

// All question management routes are admin protected
router.use(requireAdminAuth);

router.get('/', getAdminQuestions);
router.post('/', createQuestion);
router.delete('/:id', deleteQuestion);
router.post('/import', handleUploadSingle('file'), importQuestionsJson);
router.post('/extract-image', handleUploadSingle('image'), extractQuestionsFromImage);

module.exports = router;
