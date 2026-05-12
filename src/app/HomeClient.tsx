'use client';

import React, { useState } from 'react';
import Sidebar from '@/components/Sidebar';
import Header from '@/components/Header';
import ChatArea from '@/components/ChatArea';
import UploadModal from '@/components/UploadModal';
import EmptyState from '@/components/EmptyState';
import { Document, ChatMessage, DocumentChunk } from '@/lib/types';

interface SessionDocument {
  document: Document;
  chunks: DocumentChunk[];
  messages: ChatMessage[];
}

export default function HomeClient() {
  const [docs, setDocs] = useState<Record<string, SessionDocument>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [sidebarView, setSidebarView] =
    useState<'library' | 'recent' | 'collections' | 'trash'>('library');

  const documents = Object.values(docs).map((d) => d.document);
  const selected = selectedId ? docs[selectedId] : null;

  const handleSelectDocument = (doc: Document) => {
    setSelectedId(doc.id);
  };

  const handleUploadComplete = (
    document: Document,
    chunks: DocumentChunk[],
    summary: unknown
  ) => {
    const initialMessages: ChatMessage[] = [];
    if (summary) {
      initialMessages.push({
        id: crypto.randomUUID(),
        document_id: document.id,
        role: 'assistant',
        content: JSON.stringify(summary),
        sources: [],
        created_at: new Date().toISOString(),
      });
    }
    setDocs((prev) => ({
      ...prev,
      [document.id]: { document, chunks, messages: initialMessages },
    }));
    setSelectedId(document.id);
    setIsUploadModalOpen(false);
  };

  const handleDeleteDocument = (docId: string) => {
    setDocs((prev) => {
      const next = { ...prev };
      delete next[docId];
      return next;
    });
    if (selectedId === docId) setSelectedId(null);
  };

  const handleNewMessage = (message: ChatMessage) => {
    setDocs((prev) => {
      const entry = prev[message.document_id];
      if (!entry) return prev;
      return {
        ...prev,
        [message.document_id]: {
          ...entry,
          messages: [...entry.messages, message],
        },
      };
    });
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
        selectedDocument={selected?.document ?? null}
        onSelectDocument={handleSelectDocument}
        onUploadClick={() => setIsUploadModalOpen(true)}
        onDeleteDocument={handleDeleteDocument}
        isLoading={false}
        activeView={sidebarView}
        onViewChange={setSidebarView}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {selected ? (
          <>
            <Header document={selected.document} />
            <ChatArea
              document={selected.document}
              chunks={selected.chunks}
              messages={selected.messages}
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
