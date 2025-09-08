import express from 'express';
import fs from 'fs';
import { query } from '../utils/database';
import { authenticate, AuthRequest } from '../middleware/auth';
import { asyncHandler, CustomError } from '../middleware/error';

const router = express.Router();

// Get user documents
router.get('/', authenticate, asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user!.id;

  const result = await query(`
    SELECT d.id, d.filename, d.original_name, d.file_size, d.status, 
           d.page_count, d.created_at, d.updated_at,
           COUNT(dc.id) as chunk_count
    FROM documents d
    LEFT JOIN document_chunks dc ON d.id = dc.document_id
    WHERE d.user_id = $1
    GROUP BY d.id
    ORDER BY d.created_at DESC
  `, [userId]);

  res.json({
    success: true,
    data: { documents: result.rows }
  });
}));

// Get document details
router.get('/:documentId', authenticate, asyncHandler(async (req: AuthRequest, res) => {
  const { documentId } = req.params;
  const userId = req.user!.id;

  const result = await query(`
    SELECT d.id, d.filename, d.original_name, d.file_size, d.status,
           d.page_count, d.error_message, d.created_at, d.updated_at,
           COUNT(dc.id) as chunk_count
    FROM documents d
    LEFT JOIN document_chunks dc ON d.id = dc.document_id
    WHERE d.id = $1 AND d.user_id = $2
    GROUP BY d.id
  `, [documentId, userId]);

  if (result.rows.length === 0) {
    throw new CustomError('Document not found', 404);
  }

  res.json({
    success: true,
    data: { document: result.rows[0] }
  });
}));

// Delete document
router.delete('/:documentId', authenticate, asyncHandler(async (req: AuthRequest, res) => {
  const { documentId } = req.params;
  const userId = req.user!.id;

  const result = await query(
    'SELECT upload_path FROM documents WHERE id = $1 AND user_id = $2',
    [documentId, userId]
  );

  if (result.rows.length === 0) {
    throw new CustomError('Document not found', 404);
  }

  const { upload_path } = result.rows[0];

  try {
    // Delete file from filesystem
    if (fs.existsSync(upload_path)) {
      fs.unlinkSync(upload_path);
    }

    // Delete from database (cascades to chunks and messages)
    await query('DELETE FROM documents WHERE id = $1 AND user_id = $2', [documentId, userId]);

    res.json({
      success: true,
      data: { message: 'Document deleted successfully' }
    });
  } catch (error) {
    throw new CustomError('Failed to delete document', 500);
  }
}));

// Get document chunks (for debugging)
router.get('/:documentId/chunks', authenticate, asyncHandler(async (req: AuthRequest, res) => {
  const { documentId } = req.params;
  const userId = req.user!.id;

  // Verify user owns document
  const docResult = await query(
    'SELECT id FROM documents WHERE id = $1 AND user_id = $2',
    [documentId, userId]
  );

  if (docResult.rows.length === 0) {
    throw new CustomError('Document not found', 404);
  }

  const result = await query(`
    SELECT id, chunk_index, content, metadata, created_at
    FROM document_chunks
    WHERE document_id = $1
    ORDER BY chunk_index ASC
  `, [documentId]);

  res.json({
    success: true,
    data: { chunks: result.rows }
  });
}));

export default router;
