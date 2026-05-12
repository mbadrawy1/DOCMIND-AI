'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from '@/components/Sidebar';
import Header from '@/components/Header';
import ChatArea from '@/components/ChatArea';
import UploadModal from '@/components/UploadModal';
import EmptyState from '@/components/EmptyState';
import { Document, ChatMessage } from '@/lib/supabase';

interface HomeClientProps {
  userEmail: string;
}

export default function HomeClient({ userEmail }: HomeClientProps) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [sidebarView, setSidebarView] = useState<'library' | 'recent' | 'collections' | 'trash'>('library');

  const fetchDocuments = useCallback(async () => {
    try {
      const res = await fetch('/api/documents');
      const data = await res.json();
      setDocuments(data.documents || []);
    } catch (error) {
      console.error('Failed to fetch documents:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const handleSelectDocument = async (doc: Document) => {
    setSelectedDocument(doc);
    try {
      const res = await fetch(`/api/documents/${doc.id}`);
      const data = await res.json();
      setMessages(data.messages || []);
    } catch (error) {
      console.error('Failed to fetch document details:', error);
    }
  };

  const handleUploadComplete = (doc: Document) => {
    setDocuments((prev) => [doc, ...prev]);
    setSelectedDocument(doc);
    setIsUploadModalOpen(false);
    handleSelectDocument(doc);
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      await fetch(`/api/documents/${docId}`, { method: 'DELETE' });
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      if (selectedDocument?.id === docId) {
        setSelectedDocument(null);
        setMessages([]);
      }
    } catch (error) {
      console.error('Failed to delete document:', error);
    }
  };

  const handleNewMessage = (message: ChatMessage) => {
    setMessages((prev) => [...prev, message]);
  };

  const filteredDocuments = documents.filter((doc) => {
    if (sidebarView === 'library') return doc.status === 'ready';
    if (sidebarView === 'recent') return true;
    return true;
  });

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar
        documents={filteredDocuments}
        selectedDocument={selectedDocument}
        onSelectDocument={handleSelectDocument}
        onUploadClick={() => setIsUploadModalOpen(true)}
        onDeleteDocument={handleDeleteDocument}
        isLoading={isLoading}
        activeView={sidebarView}
        onViewChange={setSidebarView}
        userEmail={userEmail}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {selectedDocument ? (
          <>
            <Header document={selectedDocument} />
            <ChatArea
              document={selectedDocument}
              messages={messages}
              onNewMessage={handleNewMessage}
            />
          </>
        ) : (
          <EmptyState onUploadClick={() => setIsUploadModalOpen(true)} />
        )}
      </div>

      {isUploadModalOpen && (
        <UploadModal
          onClose={() => setIsUploadModalOpen(false)}
          onUploadComplete={handleUploadComplete}
        />
      )}
    </div>
  );
}
