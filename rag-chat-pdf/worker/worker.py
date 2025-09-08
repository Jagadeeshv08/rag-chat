#!/usr/bin/env python3
"""
AI Worker for RAG Chat PDF
Handles PDF processing, text extraction, chunking, and embedding generation.
"""

import os
import sys
import json
import time
import traceback
from typing import List, Dict, Any
from pathlib import Path

import redis
import psycopg2
from psycopg2.extras import RealDictCursor
import openai
from openai import OpenAI
import PyPDF2
import pdfplumber
from dotenv import load_dotenv
import structlog

# Load environment variables
load_dotenv()

# Configure structured logging
structlog.configure(
    processors=[
        structlog.stdlib.filter_by_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.stdlib.PositionalArgumentsFormatter(),
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.UnicodeDecoder(),
        structlog.processors.JSONRenderer()
    ],
    context_class=dict,
    logger_factory=structlog.stdlib.LoggerFactory(),
    wrapper_class=structlog.stdlib.BoundLogger,
    cache_logger_on_first_use=True,
)

logger = structlog.get_logger()

class RAGWorker:
    def __init__(self):
        self.openai_client = OpenAI(api_key=os.getenv('OPENAI_API_KEY'))
        self.redis_client = redis.from_url(os.getenv('REDIS_URL', 'redis://localhost:6379'))
        self.db_url = os.getenv('DATABASE_URL')
        self.chunk_size = 1000
        self.chunk_overlap = 200

        logger.info("RAG Worker initialized", 
                   openai_configured=bool(os.getenv('OPENAI_API_KEY')),
                   redis_url=os.getenv('REDIS_URL'))

    def get_db_connection(self):
        """Get database connection"""
        return psycopg2.connect(self.db_url, cursor_factory=RealDictCursor)

    def process_pdf_job(self, job_data: Dict[str, Any]) -> bool:
        """Process a single PDF processing job"""
        document_id = job_data['document_id']
        file_path = job_data['file_path']
        user_id = job_data['user_id']

        logger.info("Processing PDF", document_id=document_id, file_path=file_path)

        try:
            # Update document status to processing
            with self.get_db_connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "UPDATE documents SET status = 'processing' WHERE id = %s",
                        (document_id,)
                    )
                conn.commit()

            # Extract text from PDF
            text_content = self.extract_pdf_text(file_path)
            if not text_content:
                raise ValueError("No text could be extracted from PDF")

            # Create text chunks
            chunks = self.create_text_chunks(text_content)
            logger.info("Created text chunks", document_id=document_id, chunk_count=len(chunks))

            # Generate embeddings and save chunks
            self.process_chunks(document_id, chunks)

            # Update document status to completed
            with self.get_db_connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """UPDATE documents 
                           SET status = 'completed', page_count = %s, updated_at = NOW()
                           WHERE id = %s""",
                        (len(chunks), document_id)
                    )
                conn.commit()

            logger.info("PDF processing completed", document_id=document_id)
            return True

        except Exception as e:
            logger.error("PDF processing failed", 
                        document_id=document_id, 
                        error=str(e), 
                        traceback=traceback.format_exc())

            # Update document status to failed
            try:
                with self.get_db_connection() as conn:
                    with conn.cursor() as cur:
                        cur.execute(
                            """UPDATE documents 
                               SET status = 'failed', error_message = %s, updated_at = NOW()
                               WHERE id = %s""",
                            (str(e), document_id)
                        )
                    conn.commit()
            except Exception as db_error:
                logger.error("Failed to update error status", error=str(db_error))

            return False

    def extract_pdf_text(self, file_path: str) -> str:
        """Extract text from PDF file"""
        text_content = []

        try:
            # Try pdfplumber first (better for complex layouts)
            with pdfplumber.open(file_path) as pdf:
                for page_num, page in enumerate(pdf.pages):
                    text = page.extract_text()
                    if text:
                        text_content.append(f"[Page {page_num + 1}]\n{text}")

        except Exception as e:
            logger.warning("pdfplumber failed, trying PyPDF2", error=str(e))

            # Fallback to PyPDF2
            try:
                with open(file_path, 'rb') as file:
                    pdf_reader = PyPDF2.PdfReader(file)
                    for page_num, page in enumerate(pdf_reader.pages):
                        text = page.extract_text()
                        if text:
                            text_content.append(f"[Page {page_num + 1}]\n{text}")
            except Exception as e2:
                logger.error("All PDF extraction methods failed", 
                           pdfplumber_error=str(e), 
                           pypdf2_error=str(e2))
                raise ValueError("Could not extract text from PDF")

        return "\n\n".join(text_content)

    def create_text_chunks(self, text: str) -> List[Dict[str, Any]]:
        """Split text into overlapping chunks"""
        chunks = []
        words = text.split()

        for i in range(0, len(words), self.chunk_size - self.chunk_overlap):
            chunk_words = words[i:i + self.chunk_size]
            chunk_text = " ".join(chunk_words)

            chunks.append({
                'index': len(chunks),
                'content': chunk_text,
                'word_count': len(chunk_words),
                'start_word': i,
                'end_word': min(i + self.chunk_size, len(words))
            })

        return chunks

    def process_chunks(self, document_id: str, chunks: List[Dict[str, Any]]):
        """Generate embeddings for chunks and save to database"""
        with self.get_db_connection() as conn:
            with conn.cursor() as cur:
                for chunk in chunks:
                    try:
                        # Generate embedding
                        embedding = self.generate_embedding(chunk['content'])

                        # Save chunk to database
                        cur.execute(
                            """INSERT INTO document_chunks 
                               (document_id, chunk_index, content, embedding, metadata)
                               VALUES (%s, %s, %s, %s, %s)""",
                            (
                                document_id,
                                chunk['index'],
                                chunk['content'],
                                json.dumps(embedding),
                                json.dumps({
                                    'word_count': chunk['word_count'],
                                    'start_word': chunk['start_word'],
                                    'end_word': chunk['end_word']
                                })
                            )
                        )

                    except Exception as e:
                        logger.error("Failed to process chunk", 
                                   document_id=document_id, 
                                   chunk_index=chunk['index'], 
                                   error=str(e))
                        raise

                conn.commit()

    def generate_embedding(self, text: str) -> List[float]:
        """Generate embedding for text using OpenAI"""
        try:
            response = self.openai_client.embeddings.create(
                model="text-embedding-ada-002",
                input=text
            )
            return response.data[0].embedding
        except Exception as e:
            logger.error("Failed to generate embedding", error=str(e))
            raise

    def run(self):
        """Main worker loop"""
        logger.info("Starting RAG Worker")

        while True:
            try:
                # Block and wait for jobs
                job_data = self.redis_client.brpop('pdf_processing_queue', timeout=10)

                if job_data:
                    queue_name, job_json = job_data
                    job = json.loads(job_json.decode('utf-8'))

                    logger.info("Received job", job=job)
                    success = self.process_pdf_job(job)

                    if success:
                        logger.info("Job completed successfully")
                    else:
                        logger.error("Job failed")

            except KeyboardInterrupt:
                logger.info("Received interrupt signal, shutting down...")
                break
            except Exception as e:
                logger.error("Worker error", error=str(e), traceback=traceback.format_exc())
                time.sleep(5)  # Brief pause before continuing


if __name__ == "__main__":
    worker = RAGWorker()
    worker.run()
