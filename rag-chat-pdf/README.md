# RAG Chat over PDFs

A production-ready AI-powered chat application that allows users to upload PDFs and ask questions about their content using Retrieval-Augmented Generation (RAG).

## Features

- 📄 PDF upload and processing
- 🤖 AI-powered question answering using OpenAI GPT
- 🔍 Semantic search with vector embeddings
- 💬 Real-time chat interface
- 📊 Document management dashboard
- 🔒 User authentication
- 🐳 Docker deployment ready
- 📈 Background processing with Redis queues

## Tech Stack

### Frontend (Next.js)
- Next.js 14 with App Router
- TypeScript
- Tailwind CSS
- NextAuth.js for authentication
- Real-time updates with Server-Sent Events

### Backend (Node.js)
- Express.js API server
- TypeScript
- PostgreSQL with pgvector extension
- Redis for job queues
- Multer for file uploads

### AI Worker (Python)
- Python 3.11
- LangChain for document processing
- OpenAI embeddings and chat models
- PyPDF2 for PDF parsing
- Celery for background tasks

## Quick Start

### Prerequisites
- Docker & Docker Compose
- OpenAI API key

### Setup

1. Clone and navigate to project:
```bash
git clone <your-repo-url>
cd rag-chat-pdf
```

2. Copy environment file and add your OpenAI API key:
```bash
cp .env.example .env
# Edit .env and add your OPENAI_API_KEY
```

3. Start all services:
```bash
docker-compose up --build
```

4. Open your browser to http://localhost:3000

### Development Setup

For local development without Docker:

1. Install dependencies:
```bash
# Frontend
cd app && npm install

# Backend
cd ../server && npm install

# Worker
cd ../worker && pip install -r requirements.txt
```

2. Start PostgreSQL and Redis locally

3. Run migrations:
```bash
cd db && psql $DATABASE_URL -f migrations/001_initial.sql
```

4. Start services:
```bash
# Terminal 1 - API
cd server && npm run dev

# Terminal 2 - Frontend  
cd app && npm run dev

# Terminal 3 - Worker
cd worker && python worker.py
```

## Usage

1. **Upload PDFs**: Click "Upload Document" and select PDF files
2. **Wait for Processing**: Documents are processed in the background
3. **Ask Questions**: Type questions about your documents in the chat
4. **Get AI Answers**: Receive contextual answers with source citations

## API Endpoints

- `POST /api/upload` - Upload PDF files
- `POST /api/chat` - Send chat messages
- `GET /api/documents` - List uploaded documents  
- `DELETE /api/documents/:id` - Delete documents
- `GET /api/health` - Health check

## Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Next.js App   │◄──►│   Node.js API   │◄──►│  PostgreSQL DB  │
│   (Frontend)    │    │   (Backend)     │    │   (Vector DB)   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                │
                                ▼
                       ┌─────────────────┐    ┌─────────────────┐
                       │   Redis Queue   │◄──►│  Python Worker  │
                       │   (Job Queue)   │    │  (AI Processing) │
                       └─────────────────┘    └─────────────────┘
```

## Deployment

### Docker Production
```bash
docker-compose -f docker-compose.prod.yml up -d
```

### Cloud Deployment
- Deploy to AWS ECS, Google Cloud Run, or Azure Container Instances
- Use managed PostgreSQL with pgvector extension
- Use Redis Cloud or ElastiCache
- Set up proper environment variables

## Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch  
5. Create a Pull Request

## License

MIT License - see LICENSE file for details.
