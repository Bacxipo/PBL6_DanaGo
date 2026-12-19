'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { X } from 'lucide-react';

export function PhotoPreview({ file, index, onRemove, disabled }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    if (typeof file === 'string') {
      setSrc(file);
      return;
    }
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="relative h-24 w-24 overflow-hidden rounded-xl border border-gray-200">
      {src && (
        <Image
          src={src}
          alt={`Ảnh bài viết ${index + 1}${typeof file === 'string' ? '' : `: ${file.name}`}`}
          fill
          unoptimized
          sizes="96px"
          className="object-cover"
        />
      )}
      {onRemove && <button
        type="button"
        aria-label={`Xóa ảnh ${index + 1}: ${file.name}`}
        onClick={onRemove}
        disabled={disabled}
        className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white hover:bg-black/80 disabled:opacity-50"
      >
        <X className="h-4 w-4" />
      </button>}
    </div>
  );
}

export default function PostImagePreview({ files = [], onRemoveImage, disabled = false }) {
  return (
    <div className="flex flex-wrap gap-3" aria-label="Ảnh đã chọn cho bài viết">
      {files.map((file, index) => (
        <PhotoPreview key={`${typeof file === 'string' ? file : `${file.name}-${file.lastModified}`}-${index}`} file={file} index={index} onRemove={onRemoveImage ? () => onRemoveImage(index) : undefined} disabled={disabled} />
      ))}
    </div>
  );
}
