'use client'

import { useState, useEffect } from 'react'
import { ChatInterface } from '@/components/ChatInterface'
import { DocumentUpload } from '@/components/DocumentUpload'
import { DocumentList } from '@/components/DocumentList'
import { Header } from '@/components/Header'
import { Sidebar } from '@/components/Sidebar'
import { useAuth } from '@/hooks/useAuth'
import { LoginForm } from '@/components/LoginForm'

export default function Home() {
  const { user, loading } = useAuth()
  const [currentView, setCurrentView] = useState<'chat' | 'documents' | 'upload'>('chat')
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <LoginForm />
  }

  return (
    <div className="min-h-screen flex bg-gray-50">
      {/* Sidebar */}
      <Sidebar 
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        currentView={currentView}
        onViewChange={setCurrentView}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col lg:ml-64">
        <Header 
          user={user}
          onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)}
        />

        <main className="flex-1 overflow-hidden">
          {currentView === 'chat' && (
            <div className="h-full">
              <ChatInterface />
            </div>
          )}

          {currentView === 'documents' && (
            <div className="p-6">
              <DocumentList />
            </div>
          )}

          {currentView === 'upload' && (
            <div className="p-6">
              <DocumentUpload onUploadComplete={() => setCurrentView('documents')} />
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
