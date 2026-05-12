'use client';

import React from 'react';

interface EmptyStateProps {
  onUploadClick: () => void;
}

export default function EmptyState({ onUploadClick }: EmptyStateProps) {
  return (
    <div className="flex-1 flex items-center justify-center bg-gray-50">
      <div className="text-center max-w-md mx-auto px-6 animate-fade-in">
        {/* Animated Icon */}
        <div className="relative mx-auto w-24 h-24 mb-8">
          <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-indigo-100 to-purple-100 animate-pulse" />
          <div className="relative w-full h-full rounded-3xl bg-gradient-to-br from-indigo-50 to-purple-50 flex items-center justify-center border border-indigo-100">
            <svg className="w-10 h-10 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
            </svg>
          </div>
        </div>

        <h2 className="text-xl font-bold text-gray-900 mb-2">
          Welcome to DocMind AI
        </h2>
        <p className="text-sm text-gray-500 mb-8 leading-relaxed">
          Upload a PDF document and start asking questions. Our AI will analyze your document, extract key insights, and help you find the information you need.
        </p>

        <button
          onClick={onUploadClick}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl py-3 px-6 text-sm font-medium transition-all duration-200 shadow-lg shadow-indigo-200 hover:shadow-xl hover:shadow-indigo-300 active:scale-[0.98]"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
          </svg>
          Upload Your First Document
        </button>

        {/* Feature Cards */}
        <div className="grid grid-cols-3 gap-3 mt-10">
          {[
            { icon: '🔍', title: 'Smart Search', desc: 'Semantic search across pages' },
            { icon: '💬', title: 'AI Chat', desc: 'Ask questions naturally' },
            { icon: '📊', title: 'Summaries', desc: 'Auto-generated insights' },
          ].map((f, i) => (
            <div key={i} className="p-3 rounded-xl bg-white border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
              <div className="text-2xl mb-2">{f.icon}</div>
              <p className="text-xs font-semibold text-gray-800">{f.title}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
