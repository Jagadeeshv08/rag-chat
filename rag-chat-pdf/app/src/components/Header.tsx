'use client'

import { Menu, LogOut, User, FileText } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'

interface HeaderProps {
  user: { name: string; email: string }
  onMenuClick: () => void
}

export function Header({ user, onMenuClick }: HeaderProps) {
  const { logout } = useAuth()

  return (
    <header className="bg-white border-b border-gray-200 px-6 py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-lg hover:bg-gray-100"
          >
            <Menu size={20} />
          </button>
          <div className="hidden lg:flex items-center space-x-2">
            <FileText className="text-primary-600" size={24} />
            <h1 className="text-xl font-semibold text-gray-900">RAG Chat PDF</h1>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className="hidden sm:block text-right">
            <p className="text-sm font-medium text-gray-900">{user.name}</p>
            <p className="text-xs text-gray-500">{user.email}</p>
          </div>
          <div className="relative">
            <button
              onClick={logout}
              className="flex items-center space-x-2 p-2 rounded-lg hover:bg-gray-100 text-gray-600 hover:text-gray-900"
            >
              <LogOut size={18} />
              <span className="hidden sm:block">Logout</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}
