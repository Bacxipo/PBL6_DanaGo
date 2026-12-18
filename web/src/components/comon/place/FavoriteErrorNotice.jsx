import { AlertCircle, RotateCw } from 'lucide-react';

export default function FavoriteErrorNotice({ error, onRetry }) {
    if (!error) return null;

    return (
        <div
            role="alert"
            className="flex items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-5 text-red-800"
        >
            <div className="flex min-w-0 items-start gap-2">
                <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                    aria-hidden="true"
                />
                <span className="min-w-0">{error}</span>
            </div>
            <button
                type="button"
                onClick={onRetry}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
            >
                <RotateCw className="h-3 w-3" aria-hidden="true" />
                Thử lại
            </button>
        </div>
    );
}
