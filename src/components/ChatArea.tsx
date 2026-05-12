'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Document, ChatMessage, DocumentChunk } from '@/lib/types';

interface ChatAreaProps {
  document: Document;
  chunks: DocumentChunk[];
  messages: ChatMessage[];
  onNewMessage: (message: ChatMessage) => void;
}

interface SummaryData {
  summary: string;
  keyFindings: { type: string; text: string }[];
  suggestedQuestions: string[];
}

export default function ChatArea({ document, chunks, messages, onNewMessage }: ChatAreaProps) {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (text?: string) => {
    const question = text || input.trim();
    if (!question || isLoading) return;
    setInput('');

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      document_id: document.id,
      role: 'user',
      content: question,
      sources: [],
      created_at: new Date().toISOString(),
    };
    onNewMessage(userMsg);
    setIsLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, chunks }),
      });
      const data = await res.json();
      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        document_id: document.id,
        role: 'assistant',
        content: data.answer || 'Sorry, I could not generate an answer.',
        sources: data.sources || [],
        created_at: new Date().toISOString(),
      };
      onNewMessage(assistantMsg);
    } catch {
      onNewMessage({
        id: crypto.randomUUID(),
        document_id: document.id,
        role: 'assistant',
        content: 'An error occurred. Please try again.',
        sources: [],
        created_at: new Date().toISOString(),
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-gray-50">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        <div className="max-w-3xl mx-auto space-y-4">
          {/* Analysis started pill */}
          <div className="flex justify-center">
            <span className="text-xs text-gray-400 bg-white border border-gray-200 rounded-full px-4 py-1.5 shadow-sm">
              Analysis started • {new Date(document.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>

          {messages.map((msg, idx) => (
            <div key={msg.id || idx} className={`animate-fade-in ${msg.role === 'user' ? 'flex justify-end' : ''}`}>
              {msg.role === 'assistant' ? (
                <AssistantMessage message={msg} onSuggestedQuestion={handleSend} />
              ) : (
                <div className="max-w-md">
                  <div className="bg-indigo-600 text-white rounded-2xl rounded-br-md px-4 py-3 text-sm leading-relaxed shadow-md">
                    {msg.content}
                  </div>
                </div>
              )}
            </div>
          ))}

          {isLoading && <TypingIndicator />}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input */}
      <div className="border-t border-gray-200 bg-white px-6 py-4">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-xl px-4 py-2 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100 transition-all">
            <button className="text-gray-400 hover:text-gray-600 transition-colors shrink-0">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
              </svg>
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask a question about your documents..."
              className="flex-1 bg-transparent text-sm text-gray-700 placeholder-gray-400 outline-none"
              disabled={isLoading}
            />
            <button
              onClick={() => handleSend()}
              disabled={!input.trim() || isLoading}
              className="w-8 h-8 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white flex items-center justify-center transition-all shrink-0"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
              </svg>
            </button>
          </div>
          <p className="text-center text-xs text-gray-400 mt-2">
            DocMind AI can make mistakes. Consider verifying important information.
          </p>
        </div>
      </div>
    </div>
  );
}

function AssistantMessage({ message, onSuggestedQuestion }: { message: ChatMessage; onSuggestedQuestion: (q: string) => void }) {
  let summaryData: SummaryData | null = null;
  try {
    const parsed = JSON.parse(message.content);
    if (parsed.summary && parsed.keyFindings) summaryData = parsed;
  } catch { /* not JSON, render as text */ }

  return (
    <div className="flex items-start gap-3">
      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shrink-0 mt-0.5">
        <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
        </svg>
      </div>
      <div className="flex-1 min-w-0">
        {summaryData ? (
          <SummaryCard data={summaryData} onSuggestedQuestion={onSuggestedQuestion} />
        ) : (
          <div className="bg-white rounded-2xl rounded-tl-md border border-gray-100 px-4 py-3 shadow-sm">
            <div className="markdown-content text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{message.content}</div>
            {message.sources && message.sources.length > 0 && (
              <div className="mt-3 pt-3 border-t border-gray-100">
                {message.sources.map((s, i) => (
                  <span key={i} className="inline-flex items-center gap-1 text-xs text-indigo-600 mr-3">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                    </svg>
                    View source (Page {s.page_number})
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryCard({ data, onSuggestedQuestion }: { data: SummaryData; onSuggestedQuestion: (q: string) => void }) {
  const iconMap: Record<string, React.ReactNode> = {
    positive: <svg className="w-4 h-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
    negative: <svg className="w-4 h-4 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
    warning: <svg className="w-4 h-4 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" /></svg>,
    neutral: <svg className="w-4 h-4 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" /></svg>,
  };

  return (
    <div className="bg-white rounded-2xl rounded-tl-md border border-gray-100 px-5 py-4 shadow-sm">
      <h3 className="text-base font-semibold text-indigo-700 mb-2">Document Summary</h3>
      <p className="text-sm text-gray-600 mb-4">{data.summary}</p>
      <div className="space-y-2 mb-4">
        {data.keyFindings.map((f, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="mt-0.5">{iconMap[f.type] || iconMap.neutral}</span>
            <span className="text-sm text-gray-700">{f.text}</span>
          </div>
        ))}
      </div>
      {data.suggestedQuestions && data.suggestedQuestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {data.suggestedQuestions.map((q, i) => (
            <button key={i} onClick={() => onSuggestedQuestion(q)} className="text-xs border border-gray-200 rounded-full px-3 py-1.5 text-gray-600 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 transition-all">
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 animate-fade-in">
      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shrink-0">
        <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
        </svg>
      </div>
      <div className="bg-white rounded-2xl rounded-tl-md border border-gray-100 px-4 py-3 shadow-sm">
        <div className="flex gap-1.5">
          <div className="w-2 h-2 bg-indigo-400 rounded-full typing-dot" />
          <div className="w-2 h-2 bg-indigo-400 rounded-full typing-dot" />
          <div className="w-2 h-2 bg-indigo-400 rounded-full typing-dot" />
        </div>
      </div>
    </div>
  );
}
