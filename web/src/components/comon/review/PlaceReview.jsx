import Image from "next/image";
import Link from "next/link";
import Rating from "../ui/Rating";
import { Clock, Pencil, Trash2 } from "lucide-react";

export default function PlaceReview({
    userId,
    avataUrl,
    name,
    stars,
    comment,
    createdAt,
    images = [],
    canManage = false,
    onEdit,
    onDelete,
}) {
    // 🌟 Tránh lỗi crash: Nếu user chưa có avatar thì dùng ảnh mặc định
    const displayAvatar = avataUrl || '/default-avatar.svg';
    const profileHref = userId ? `/personal/${userId}` : null;

    const avatarNode = (
        <div className="relative w-10 h-10 rounded-full overflow-hidden shrink-0 border border-gray-100">
            <Image
                src={displayAvatar}
                alt={name}
                fill
                unoptimized
                sizes="40px"
                className="object-cover"
            />
        </div>
    );

    const nameNode = (
        <h4 className={`font-semibold text-gray-800 text-sm ${profileHref ? 'hover:text-[#006971] transition-colors' : ''}`}>
            {name}
        </h4>
    );

    return (
        <div className='flex flex-col border border-gray-100 p-4 rounded-xl gap-y-2.5 w-full bg-white shadow-xs'>
            <div className='flex items-start justify-between gap-2'>
                <div className='flex items-center gap-x-3'>
                    {profileHref ? (
                        <Link href={profileHref} className="shrink-0 hover:opacity-90 transition-opacity">
                            {avatarNode}
                        </Link>
                    ) : (
                        avatarNode
                    )}
                    <div>
                        {profileHref ? (
                            <Link href={profileHref}>
                                {nameNode}
                            </Link>
                        ) : (
                            nameNode
                        )}
                        <Rating rating={stars} />
                    </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                    {createdAt && (
                        <div className="flex items-center gap-1 text-xs text-gray-400">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{new Date(createdAt).toLocaleDateString('vi-VN')}</span>
                        </div>
                    )}
                    {canManage && (
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={onEdit}
                                aria-label="Sửa đánh giá"
                                title="Sửa đánh giá"
                                className="p-1 rounded-lg text-slate-500 hover:bg-teal-50 hover:text-[#006971] transition cursor-pointer"
                            >
                                <Pencil className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={onDelete}
                                aria-label="Xóa đánh giá"
                                title="Xóa đánh giá"
                                className="p-1 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition cursor-pointer"
                            >
                                <Trash2 className="w-4 h-4" />
                            </button>
                        </div>
                    )}
                </div>
            </div>
            
            <p className="text-gray-600 text-sm w-full break-words leading-relaxed">{comment}</p>
            {images && images.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                    {images.map((img, idx) => {
                        const imgUrl = typeof img === 'string' ? img : img?.imageUrl;
                        if (!imgUrl) return null;
                        return (
                            <a 
                                key={idx} 
                                href={imgUrl} 
                                target="_blank" 
                                rel="noreferrer" 
                                className="relative w-16 h-16 rounded-lg overflow-hidden border border-gray-200 hover:opacity-90 transition-opacity"
                            >
                                <Image
                                    src={imgUrl}
                                    alt={`Ảnh review ${idx + 1}`}
                                    fill
                                    unoptimized
                                    sizes="64px"
                                    className="object-cover"
                                />
                            </a>
                        );
                    })}
                </div>
            )}
        </div>
    );
}