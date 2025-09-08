'use client'

import { X, MessageSquare, FileText, Upload, Menu } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

interface SidebarProps {
  isOpen: boolean
  onClose: () => void
  currentView: 'chat' | 'documents' | 'upload'
  onViewChange: (view: 'chat' | 'documents' | 'upload') => void
}

const navigation = [
  { name: 'Chat', view: 'chat' as const, icon: MessageSquare },
  { name: 'Documents', view: 'documents' as const, icon: FileText },
  { name: 'Upload', view: 'upload' as const, icon: Upload },
]

export function Sidebar({ isOpen, onClose, currentView, onViewChange }: SidebarProps) {
  return (
    <>
      {/* Mobile overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black bg-opacity-25 lg:hidden z-20"
            onClick={onClose}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.div
        initial={false}
        animate={{
          x: isOpen ? 0 : -320,
        }}
        className="fixed left-0 top-0 bottom-0 w-64 bg-white border-r border-gray-200 lg:translate-x-0 lg:static lg:inset-0 z-30"
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-gray-200">
            <div className="flex items-center space-x-2">
              <FileText className="text-primary-600" size={24} />
              <h1 className="text-lg font-semibold text-gray-900">RAG Chat PDF</h1>
            </div>
            <button
              onClick={onClose}
              className="lg:hidden p-1 rounded-lg hover:bg-gray-100"
            >
              <X size={20} />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-6">
            <ul className="space-y-2">
              {navigation.map((item) => {
                const isActive = currentView === item.view
                const Icon = item.icon

                return (
                  <li key={item.name}>
                    <button
                      onClick={() => {
                        onViewChange(item.view)
                        onClose()
                      }}
                      className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg text-left transition-colors ${
                        isActive
                          ? 'bg-primary-50 text-primary-600 border border-primary-200'
                          : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                      }`}
                    >
                      <Icon size={20} />
                      <span className="font-medium">{item.name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>

          {/* Footer */}
          <div className="p-6 border-t border-gray-200">
            <div className="text-xs text-gray-500 text-center">
              <p>RAG Chat PDF v1.0</p>
              <p>AI-Powered Document Chat</p>
            </div>
          </div>
        </div>
      </motion.div>
    </>
  )
}
