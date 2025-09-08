#!/bin/bash

# RAG Chat PDF - Development Setup Script

echo "🚀 Setting up RAG Chat PDF for development..."

# Check prerequisites
echo "Checking prerequisites..."

if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18 or later."
    exit 1
fi

if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed. Please install Python 3.11 or later."
    exit 1
fi

if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker."
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose."
    exit 1
fi

echo "✅ Prerequisites check passed!"

# Setup environment file
if [ ! -f .env ]; then
    echo "📝 Creating .env file..."
    cp .env.example .env
    echo "⚠️  Please edit .env and add your OpenAI API key!"
else
    echo "✅ .env file already exists"
fi

# Install frontend dependencies
echo "📦 Installing frontend dependencies..."
cd app && npm install && cd ..

# Install backend dependencies  
echo "📦 Installing backend dependencies..."
cd server && npm install && cd ..

# Install Python dependencies
echo "📦 Installing Python dependencies..."
cd worker && pip install -r requirements.txt && cd ..

echo "🎉 Setup complete!"
echo ""
echo "Next steps:"
echo "1. Edit .env and add your OpenAI API key"
echo "2. Run: docker-compose up -d db redis"
echo "3. Run: npm run dev (in ./server)"
echo "4. Run: npm run dev (in ./app)"
echo "5. Run: python worker.py (in ./worker)"
echo ""
echo "Or run everything with Docker:"
echo "docker-compose up --build"
