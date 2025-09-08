import express from 'express';
import { z } from 'zod';
import { query, redis } from '../utils/database';
import { authenticate, AuthRequest } from '../middleware/auth';
import { asyncHandler, CustomError } from '../middleware/error';
import { logger } from '../utils/logger';
import OpenAI from 'openai';

const router = express.Router();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const chatSchema = z.object({
  message: z.string().min(1),
  conversationId: z.string().uuid().optional()
});

// Send chat message
router.post('/', authenticate, asyncHandler(async (req: AuthRequest, res) => {
  const { message, conversationId } = chatSchema.parse(req.body);
  const userId = req.user!.id;

  let currentConversationId = conversationId;

  // Create new conversation if none provided
  if (!currentConversationId) {
    const convResult = await query(
      'INSERT INTO conversations (user_id, title) VALUES ($1, $2) RETURNING id',
      [userId, message.slice(0, 50) + '...']
    );
    currentConversationId = convResult.rows[0].id;
  }

  // Save user message
  await query(
    'INSERT INTO messages (conversation_id, role, content) VALUES ($1, $2, $3)',
    [currentConversationId, 'user', message]
  );

  try {
    // Get relevant document chunks using vector similarity
    const chunks = await getRelevantChunks(userId, message);

    // Build context from chunks
    const context = chunks.map((chunk: any, index: number) => 
      `[Document ${index + 1}]: ${chunk.content}`
    ).join('\n\n');

    // Get conversation history
    const historyResult = await query(`
      SELECT role, content FROM messages 
      WHERE conversation_id = $1 
      ORDER BY created_at ASC 
      LIMIT 10
    `, [currentConversationId]);

    const messages = [
      {
        role: 'system',
        content: `You are a helpful AI assistant that answers questions based on the provided document context. 
        Use the following context to answer the user's question. If the answer cannot be found in the context, 
        say so clearly. Always cite which document number you're referencing.

        Context:
        ${context}`
      },
      ...historyResult.rows.map(row => ({
        role: row.role,
        content: row.content
      })),
      {
        role: 'user', 
        content: message
      }
    ];

    // Get AI response
    const completion = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: messages as any,
      temperature: 0.7,
      max_tokens: 1000
    });

    const aiResponse = completion.choices[0]?.message?.content || 'Sorry, I could not generate a response.';

    // Save AI response
    const metadata = {
      token_count: completion.usage?.total_tokens,
      sources: chunks.map((chunk: any) => ({
        document_id: chunk.document_id,
        chunk_index: chunk.chunk_index
      }))
    };

    await query(
      'INSERT INTO messages (conversation_id, role, content, metadata) VALUES ($1, $2, $3, $4)',
      [currentConversationId, 'assistant', aiResponse, JSON.stringify(metadata)]
    );

    res.json({
      success: true,
      data: {
        message: aiResponse,
        conversationId: currentConversationId,
        sources: metadata.sources
      }
    });

  } catch (error) {
    logger.error('Chat error:', error);
    throw new CustomError('Failed to process chat message', 500);
  }
}));

// Get conversation history
router.get('/conversations', authenticate, asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user!.id;

  const result = await query(`
    SELECT c.id, c.title, c.created_at, c.updated_at,
           COUNT(m.id) as message_count
    FROM conversations c
    LEFT JOIN messages m ON c.id = m.conversation_id
    WHERE c.user_id = $1
    GROUP BY c.id, c.title, c.created_at, c.updated_at
    ORDER BY c.updated_at DESC
  `, [userId]);

  res.json({
    success: true,
    data: { conversations: result.rows }
  });
}));

// Get messages in conversation
router.get('/conversations/:conversationId/messages', authenticate, asyncHandler(async (req: AuthRequest, res) => {
  const { conversationId } = req.params;
  const userId = req.user!.id;

  // Verify user owns conversation
  const convResult = await query(
    'SELECT id FROM conversations WHERE id = $1 AND user_id = $2',
    [conversationId, userId]
  );

  if (convResult.rows.length === 0) {
    throw new CustomError('Conversation not found', 404);
  }

  const result = await query(`
    SELECT id, role, content, metadata, created_at
    FROM messages
    WHERE conversation_id = $1
    ORDER BY created_at ASC
  `, [conversationId]);

  res.json({
    success: true,
    data: { messages: result.rows }
  });
}));

// Helper function to get relevant document chunks
async function getRelevantChunks(userId: string, query_text: string, limit: number = 5) {
  try {
    // Get embedding for query
    const embedding = await openai.embeddings.create({
      model: 'text-embedding-ada-002',
      input: query_text
    });

    const queryVector = JSON.stringify(embedding.data[0].embedding);

    // Search for similar chunks
    const result = await query(`
      SELECT dc.content, dc.document_id, dc.chunk_index, dc.metadata,
             d.original_name,
             (dc.embedding <=> $1::vector) as similarity
      FROM document_chunks dc
      JOIN documents d ON dc.document_id = d.id
      WHERE d.user_id = $2 AND d.status = 'completed'
      ORDER BY dc.embedding <=> $1::vector
      LIMIT $3
    `, [queryVector, userId, limit]);

    return result.rows;
  } catch (error) {
    logger.error('Error getting relevant chunks:', error);
    return [];
  }
}

export default router;
