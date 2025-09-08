import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { query, redis } from '../utils/database';
import { authenticate, AuthRequest } from '../middleware/auth';
import { asyncHandler, CustomError } from '../middleware/error';
import { logger } from '../utils/logger';

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new CustomError('Only PDF files are allowed', 400));
    }
  }
});

// Upload PDF
router.post('/', authenticate, upload.single('file'), asyncHandler(async (req: AuthRequest, res) => {
  if (!req.file) {
    throw new CustomError('No file uploaded', 400);
  }

  const { originalname, filename, size, mimetype, path: filePath } = req.file;
  const userId = req.user!.id;

  try {
    // Save document to database
    const result = await query(`
      INSERT INTO documents (user_id, filename, original_name, file_size, mime_type, upload_path, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'processing')
      RETURNING id, filename, original_name, file_size, status, created_at
    `, [userId, filename, originalname, size, mimetype, filePath]);

    const document = result.rows[0];

    // Queue processing job
    await redis.lPush('pdf_processing_queue', JSON.stringify({
      document_id: document.id,
      file_path: filePath,
      user_id: userId
    }));

    logger.info('Document uploaded and queued for processing', {
      documentId: document.id,
      originalName: originalname,
      userId
    });

    res.status(201).json({
      success: true,
      data: { document }
    });

  } catch (error) {
    // Clean up file if database operation failed
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    throw error;
  }
}));

// Get upload status
router.get('/status/:documentId', authenticate, asyncHandler(async (req: AuthRequest, res) => {
  const { documentId } = req.params;
  const userId = req.user!.id;

  const result = await query(`
    SELECT d.id, d.filename, d.original_name, d.status, d.error_message, d.page_count,
           d.created_at, d.updated_at,
           pj.progress, pj.job_type, pj.started_at, pj.completed_at
    FROM documents d
    LEFT JOIN processing_jobs pj ON d.id = pj.document_id
    WHERE d.id = $1 AND d.user_id = $2
  `, [documentId, userId]);

  if (result.rows.length === 0) {
    throw new CustomError('Document not found', 404);
  }

  res.json({
    success: true,
    data: { document: result.rows[0] }
  });
}));

export default router;
