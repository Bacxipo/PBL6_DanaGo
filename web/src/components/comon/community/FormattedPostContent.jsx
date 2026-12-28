'use client';

import React from 'react';

function renderInline(text, keyPrefix, onHashtagClick) {
  // Tách **in đậm** và #hashtag (chỉ khớp # theo sau bởi chữ/số/_, không có khoảng trắng)
  const parts = text.split(/(\*\*[^*\n]+\*\*|#[\p{L}\p{N}_]+)/gu);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-bold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('#') && part.length > 1) {
      if (onHashtagClick) {
        return (
          <button
            key={`${keyPrefix}-h-${idx}`}
            type="button"
            onClick={() => onHashtagClick(part)}
            className="font-bold text-slate-950 hover:text-[#006971] hover:underline cursor-pointer"
          >
            {part}
          </button>
        );
      }
      return (
        <span key={`${keyPrefix}-h-${idx}`} className="font-bold text-slate-950">
          {part}
        </span>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

export default function FormattedPostContent({ content, className = '', onHashtagClick }) {
  if (!content) return null;
  const lines = String(content).replace(/\r\n/g, '\n').split('\n');

  return (
    <div className={`space-y-1.5 ${className}`}>
      {lines.map((line, index) => {
        if (line.trim() === '') {
          return <div key={`sp-${index}`} className="h-1.5" aria-hidden="true" />;
        }
        if (line.startsWith('## ')) {
          return (
            <h2 key={`h2-${index}`} className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              {renderInline(line.slice(3), `h2-${index}`, onHashtagClick)}
            </h2>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h1 key={`h1-${index}`} className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">
              {renderInline(line.slice(2), `h1-${index}`, onHashtagClick)}
            </h1>
          );
        }
        return (
          <p key={`p-${index}`} className="text-gray-800 text-sm md:text-base leading-relaxed font-normal whitespace-pre-wrap break-words">
            {renderInline(line, `p-${index}`, onHashtagClick)}
          </p>
        );
      })}
    </div>
  );
}
