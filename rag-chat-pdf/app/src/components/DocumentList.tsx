'use client'

import { useState, useEffect } from 'react'
import { FileText, Trash2, Eye, AlertCircle, Clock, CheckCircle } from 'lucide-react'
import { apiClient } from '@/lib/api'
import toast from 'react-hot-toast'
import { useQuery, useMutation, useQueryClient } from 'react-query'

interface Document {
  id: string
  filename: string
  original_name: string
  file_size: number
  status: 'processing' | 'completed' | 'failed'
  page_count?: number
  chunk_count: number
  created_at: string
  error_message?: string
}

export function DocumentList() {
  const queryClient = useQueryClient()

  const { data: documents = [], isLoading } = useQuery(
    'documents',
    async () => {
      const response = await apiClient.get('/documents')
      return response.data.data.documents as Document[]
    },
    {
      refetchInterval: 5000, // Refresh every 5 seconds for processing status
    }
  )

  const deleteDocumentMutation = useMutation(
    async (documentId: string) => {
      await apiClient.delete(`/documents/${documentId}`)
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries('documents')
        toast.success('Document deleted successfully')
      },
      onError: (error: any) => {
        toast.error(error.response?.data?.error?.message || 'Failed to delete document')
      }
    }
  )

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle size={16} className="text-green-600" />
      case 'processing':
        return <Clock size={16} className="text-yellow-600" />
      case 'failed':
        return <AlertCircle size={16} className="text-red-600" />
      default:
        return <Clock size={16} className="text-gray-400" />
    }
  }

  const getStatusText = (status: string) => {
    switch (status) {
      case 'completed':
        return 'Ready'
      case 'processing':
        return 'Processing...'
      case 'failed':
        return 'Failed'
      default:
        return 'Unknown'
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto">
        <div className="animate-pulse space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="card p-6">
              <div className="flex items-center space-x-4">
                <div className="w-10 h-10 bg-gray-200 rounded-lg"></div>
                <div className="flex-1">
                  <div className="h-4 bg-gray-200 rounded w-1/3 mb-2"></div>
                  <div className="h-3 bg-gray-200 rounded w-1/4"></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Your Documents</h1>
        <p className="text-gray-600">
          Manage your uploaded documents. Documents must be processed before you can chat with them.
        </p>
      </div>

      {documents.length === 0 ? (
        <div className="text-center py-12">
          <FileText size={48} className="mx-auto mb-4 text-gray-400" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No documents uploaded</h3>
          <p className="text-gray-600">Upload your first PDF to get started with AI chat.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {documents.map((document) => (
            <div key={document.id} className="card p-6 hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4 flex-1 min-w-0">
                  <div className="flex-shrink-0">
                    <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center">
                      <FileText size={24} className="text-red-600" />
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2 mb-1">
                      <h3 className="text-sm font-medium text-gray-900 truncate">
                        {document.original_name}
                      </h3>
                      {getStatusIcon(document.status)}
                      <span className="text-xs text-gray-500">
                        {getStatusText(document.status)}
                      </span>
                    </div>

                    <div className="flex items-center space-x-4 text-xs text-gray-500">
                      <span>{formatFileSize(document.file_size)}</span>
                      {document.page_count && (
                        <span>{document.page_count} pages</span>
                      )}
                      {document.chunk_count > 0 && (
                        <span>{document.chunk_count} chunks</span>
                      )}
                      <span>
                        Uploaded {new Date(document.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    {document.status === 'failed' && document.error_message && (
                      <p className="text-xs text-red-600 mt-1">
                        Error: {document.error_message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center space-x-2 ml-4">
                  <button
                    onClick={() => deleteDocumentMutation.mutate(document.id)}
                    disabled={deleteDocumentMutation.isLoading}
                    className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Delete document"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
