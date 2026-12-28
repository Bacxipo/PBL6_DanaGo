'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Bold, Hash, Heading1, Heading2, MapPin, Search, X } from 'lucide-react';
import PostImagePreview from './PostImagePreview';

export default function ExperiencePostForm({ postType, content, onChangeContent, files = [], onRemoveImage, isSubmitting = false, destinations = [], selectedDestination, onSelectDestination }) {
  const [searchTerm, setSearchTerm] = useState('');
  const textareaRef = useRef(null);
  const filteredDestinations = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase('vi');
    if (!query) return destinations.slice(0, 8);
    return destinations.filter((place) => `${place.name} ${place.district} ${place.address}`.toLocaleLowerCase('vi').includes(query)).slice(0, 8);
  }, [destinations, searchTerm]);

  const insertSnippet = (snippet, prefixNewLine = false) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? content.length;
    const end = el?.selectionEnd ?? content.length;
    const before = content.slice(0, start);
    const after = content.slice(end);
    const needsNewLine = prefixNewLine && before.length > 0 && !before.endsWith('\n');
    const inserted = `${needsNewLine ? '\n' : ''}${snippet}`;
    onChangeContent(`${before}${inserted}${after}`);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = before.length + inserted.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className="space-y-4">
    <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200/80 pb-2">
        <button type="button" onClick={() => insertSnippet('# ', true)} disabled={isSubmitting} className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-xs font-bold text-slate-700 hover:border-[#006971] hover:text-[#006971] cursor-pointer" title="Tiêu đề lớn (# )">
          <Heading1 size={13} /> H1
        </button>
        <button type="button" onClick={() => insertSnippet('## ', true)} disabled={isSubmitting} className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-xs font-bold text-slate-700 hover:border-[#006971] hover:text-[#006971] cursor-pointer" title="Tiêu đề nhỏ (## )">
          <Heading2 size={13} /> H2
        </button>
        <button type="button" onClick={() => insertSnippet('**in đậm**')} disabled={isSubmitting} className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-xs font-bold text-slate-700 hover:border-[#006971] hover:text-[#006971] cursor-pointer" title="Chữ in đậm">
          <Bold size={13} /> Đậm
        </button>
        <button type="button" onClick={() => insertSnippet('#')} disabled={isSubmitting} className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-xs font-bold text-slate-700 hover:border-[#006971] hover:text-[#006971] cursor-pointer" title="Thêm hashtag">
          <Hash size={13} /> Hashtag
        </button>
        <span className="ml-auto text-[11px] text-slate-400">Hỗ trợ xuống dòng &amp; #hashtag</span>
      </div>
      <textarea
        ref={textareaRef}
        value={content}
        onChange={(e) => onChangeContent(e.target.value)}
        placeholder={
          postType === 'hoi-dap'
            ? 'Bạn muốn đặt câu hỏi gì về du lịch Đà Nẵng nào?'
            : 'Chia sẻ trải nghiệm của bạn... (gõ # Tiêu đề, xuống dòng, hoặc #DaNang)'
        }
        rows={5}
        className="w-full text-left border-none focus:outline-none resize-y text-sm sm:text-base font-normal text-gray-800 placeholder-gray-400 bg-transparent leading-relaxed min-h-[130px]"
      />
    </div>
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700"><MapPin size={16} className="text-[#006971]" /> Gắn địa điểm <span className="font-normal text-slate-400">(không bắt buộc)</span></span>
        {selectedDestination && <button type="button" onClick={() => onSelectDestination(null)} disabled={isSubmitting} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-red-600"><X size={14} /> Bỏ chọn</button>}
      </div>
      {selectedDestination ? (
        <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-white px-3 py-2.5">
          <div className="min-w-0"><p className="truncate text-sm font-semibold text-[#006971]">{selectedDestination.name}</p><p className="truncate text-xs text-slate-500">{selectedDestination.address || selectedDestination.district || 'Đà Nẵng'}</p></div>
          <MapPin size={17} className="ml-3 shrink-0 text-[#006971]" />
        </div>
      ) : (
        <>
          <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} disabled={isSubmitting} placeholder="Tìm địa điểm (Sơn Trà, Mỹ Khê...)" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#006971]" /></div>
          {searchTerm.trim() && <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white">{filteredDestinations.length ? filteredDestinations.map((place) => <button type="button" key={place.id} onClick={() => { onSelectDestination(place); setSearchTerm(''); }} className="flex w-full items-start gap-2 border-b border-slate-100 px-3 py-2.5 text-left last:border-0 hover:bg-teal-50"><MapPin size={15} className="mt-0.5 shrink-0 text-[#006971]" /><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-700">{place.name}</span><span className="block truncate text-xs text-slate-500">{place.address || place.district || 'Đà Nẵng'}</span></span></button>) : <p className="px-3 py-3 text-sm text-slate-500">Không tìm thấy địa điểm.</p>}</div>}
        </>
      )}
    </div>
    {files.length > 0 && <PostImagePreview files={files} onRemoveImage={onRemoveImage} disabled={isSubmitting} />}
    </div>
  );
}
