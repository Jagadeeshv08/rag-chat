'use client'

import { useState, useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { Upload, FileText, AlertCircle, CheckCircle, X } from 'lucide-react'
import { apiClient } from '@/lib/api'
import toast from 'react-hot-toast'

interface DocumentUploadProps {
  onUploadComplete?: () => void
}

interface UploadFile {
  file: File
  progress: number
  status: 'uploading' | 'processing' | 'completed' | 'error'
  error?: string
  documentId?: string
}

export function DocumentUpload({ onUploadComplete }: DocumentUploadProps) {
  const [uploadingFiles, setUploadingFiles] = useState<UploadFile[]>([])

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const newUploads = acceptedFiles.map(file => ({
      file,
      progress: 0,
      status: 'uploading' as const
    }))

    setUploadingFiles(prev => [...prev, ...newUploads])

    for (const upload of newUploads) {
      await uploadFile(upload)
    }
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf']
    },
    maxFiles: 5,
    maxSize: 50 * 1024 * 1024 // 50MB
  })

  const uploadFile = async (upload: UploadFile) => {
    const formData = new FormData()
    formData.append('file', upload.file)

    try {
      const response = await apiClient.post('/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        },
        onUploadProgress: (progressEvent) => {
          const progress = Math.round(
            (progressEvent.loaded * 100) / progressEvent.total!
          )
          setUploadingFiles(prev =>
            prev.map(f =>
              f.file === upload.file ? { ...f, progress } : f
            )
          )
        }
      })

      const { document } = response.data.data

      // Update status to processing
      setUploadingFiles(prev =>
        prev.map(f =>
          f.file === upload.file
            ? { ...f, status: 'processing', documentId: document.id }
            : f
        )
      )

      // Poll for processing status
      await pollProcessingStatus(upload.file, document.id)

    } catch (error: any) {
      const message = error.response?.data?.error?.message || 'Upload failed'
      setUploadingFiles(prev =>
        prev.map(f =>
          f.file === upload.file
            ? { ...f, status: 'error', error: message }
            : f
        )
      )
      toast.error(message)
    }
  }

  const pollProcessingStatus = async (file: File, documentId: string) => {
    const maxAttempts = 60 // 5 minutes with 5-second intervals
    let attempts = 0

    const poll = async () => {
      try {
        const response = await apiClient.get(`/upload/status/${documentId}`)
        const { document } = response.data.data

        if (document.status === 'completed') {
          setUploadingFiles(prev =>
            prev.map(f =>
              f.file === file ? { ...f, status: 'completed' } : f
            )
          )
          toast.success(`${file.name} processed successfully!`)
          onUploadComplete?.()
          return
        }

        if (document.status === 'failed') {
          setUploadingFiles(prev =>
            prev.map(f =>
              f.file === file
                ? { ...f, status: 'error', error: document.error_message }
                : f
            )
          )
          toast.error(`Failed to process ${file.name}`)
          return
        }

        // Continue polling if still processing
        if (attempts < maxAttempts) {
          attempts++
          setTimeout(poll, 5000)
        } else {
          throw new Error('Processing timeout')
        }
      } catch (error) {
        setUploadingFiles(prev =>
          prev.map(f =>
            f.file === file
              ? { ...f, status: 'error', error: 'Processing timeout' }
              : f
          )
        )
        toast.error(`Processing timeout for ${file.name}`)
      }
    }

    poll()
  }

  const removeFile = (fileToRemove: File) => {
    setUploadingFiles(prev => prev.filter(f => f.file !== fileToRemove))
  }

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Upload Documents</h1>
        <p className="text-gray-600">
          Upload PDF documents to chat with using AI. Maximum file size is 50MB.
        </p>
      </div>

      {/* Drop Zone */}
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
          isDragActive
            ? 'border-primary-500 bg-primary-50'
            : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'
        }`}
      >
        <input {...getInputProps()} />
        <Upload size={48} className="mx-auto mb-4 text-gray-400" />
        {isDragActive ? (
          <p className="text-lg text-primary-600 font-medium">Drop the files here...</p>
        ) : (
          <div>
            <p className="text-lg text-gray-600 mb-2">
              Drag & drop PDF files here, or click to select
            </p>
            <p className="text-sm text-gray-400">
              Support for PDF files up to 50MB
            </p>
          </div>
        )}
      </div>

      {/* Upload Progress */}
      {uploadingFiles.length > 0 && (
        <div className="mt-8 space-y-4">
          <h3 className="text-lg font-medium text-gray-900">Upload Progress</h3>
          <div className="space-y-3">
            {uploadingFiles.map((upload, index) => (
              <div key={index} className="card p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center space-x-3">
                    <FileText size={20} className="text-gray-400" />
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {upload.file.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {formatFileSize(upload.file.size)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    {upload.status === 'uploading' && (
                      <div className="text-xs text-blue-600">Uploading...</div>
                    )}
                    {upload.status === 'processing' && (
                      <div className="text-xs text-yellow-600">Processing...</div>
                    )}
                    {upload.status === 'completed' && (
                      <CheckCircle size={16} className="text-green-600" />
                    )}
                    {upload.status === 'error' && (
                      <AlertCircle size={16} className="text-red-600" />
                    )}
                    <button
                      onClick={() => removeFile(upload.file)}
                      className="p-1 hover:bg-gray-100 rounded"
                    >
                      <X size={14} className="text-gray-400" />
                    </button>
                  </div>
                </div>

                {(upload.status === 'uploading' || upload.status === 'processing') && (
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-primary-600 h-2 rounded-full transition-all"
                      style={{
                        width: upload.status === 'uploading' 
                          ? `${upload.progress}%` 
                          : '100%'
                      }}
                    ></div>
                  </div>
                )}

                {upload.status === 'error' && (
                  <p className="text-sm text-red-600 mt-2">{upload.error}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
