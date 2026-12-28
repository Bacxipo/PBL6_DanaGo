'use client';

import React from 'react';
import PostImagePreview from './PostImagePreview';
import { Store, Layers, Clock, Moon, Camera, ChevronDown, Utensils, BedDouble, MapPin } from 'lucide-react';

const PLACE_KINDS = [
  { id: 'destination', label: 'Điểm tham quan', icon: MapPin },
  { id: 'dining', label: 'Ẩm thực', icon: Utensils },
  { id: 'lodging', label: 'Lưu trú', icon: BedDouble },
];

const DISTRICTS = [
  'Hải Châu',
  'Sơn Trà',
  'Ngũ Hành Sơn',
  'Thanh Khê',
  'Liên Chiểu',
  'Cẩm Lệ',
  'Hòa Vang',
  'Hội An',
  'Điện Bàn',
  'Duy Xuyên',
  'Tam Kỳ',
  'Núi Thành',
];

export default function NewPlacePostForm({ placeData, onChangeField, categories = [], files = [], onRemoveImage, isSubmitting = false }) {
  const {
    placeKind = 'destination',
    placeName = '',
    diningType = 'quan_an',
    lodgingType = 'Khách sạn',
    dishes = '',
    address = '',
    maxGuests = 2,
    pricePerNight = '500000',
    openTime = '',
    closeTime = '',
    isFree = false,
    priceFrom = '',
    priceTo = '',
    description = '',
  } = placeData;

  return (
    <div className="space-y-4 pt-1">
      {/* Chọn loại đề xuất: Điểm tham quan / Ẩm thực / Lưu trú */}
      <div>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-800 mb-1.5">
          <Layers className="w-4 h-4 text-[#006971]" />
          <span>Loại hình đề xuất</span>
        </label>
        <div className="grid grid-cols-3 gap-2">
          {PLACE_KINDS.map(({ id, label, icon: Icon }) => {
            const active = placeKind === id;
            return (
              <button
                key={id}
                type="button"
                disabled={isSubmitting}
                onClick={() => onChangeField('placeKind', id)}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? 'bg-[#006971] text-white border-[#006971]'
                    : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tên địa điểm */}
      <div>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-800 mb-1.5">
          <Store className="w-4 h-4 text-[#006971]" />
          <span>Tên địa điểm mới</span>
          <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={placeName}
          onChange={(e) => onChangeField('placeName', e.target.value)}
          placeholder="VD: Tiệm Cà Phê Rừng Dừa Cẩm Lệ, Bánh Mì Bà Lan CS2..."
          className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971] focus:bg-white transition"
        />
      </div>

      {/* Danh mục / Phân loại riêng theo loại hình */}
      {placeKind === 'destination' && (
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-800 mb-1.5">
            <Layers className="w-4 h-4 text-[#006971]" />
            <span>Danh mục</span>
          </label>
          <div className="relative">
            <select
              value={placeData.categoryId ?? ''}
              onChange={(e) =>
                onChangeField('categoryId', e.target.value)
              }
              className="w-full appearance-none px-3.5 py-2.5 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971] focus:bg-white transition cursor-pointer"
            >
              <option value="">Chưa chọn danh mục</option>

              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-3 pointer-events-none" />
          </div>
        </div>
      )}

      {placeKind === 'dining' && (
        <div className="space-y-3">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-800 mb-1.5">
              <Utensils className="w-4 h-4 text-[#006971]" />
              <span>Loại hình ẩm thực</span>
            </label>
            <div className="relative">
              <select
                value={diningType}
                onChange={(e) => onChangeField('diningType', e.target.value)}
                className="w-full appearance-none px-3.5 py-2.5 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971] focus:bg-white transition cursor-pointer"
              >
                <option value="quan_an">Quán ăn</option>
                <option value="nha_hang">Nhà hàng</option>
                <option value="ca_phe">Cà phê / Trà</option>
              </select>
              <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-3 pointer-events-none" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={address}
              onChange={(e) => onChangeField('address', e.target.value)}
              placeholder="Địa chỉ cụ thể"
              className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971]"
            />
            <input
              type="text"
              value={dishes}
              onChange={(e) => onChangeField('dishes', e.target.value)}
              placeholder="Món nổi bật (VD: Mì Quảng)"
              className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971]"
            />
          </div>
        </div>
      )}

      {placeKind === 'lodging' && (
        <div className="grid grid-cols-3 gap-3">
          <div>
            <span className="text-[11px] text-gray-500 block mb-1">Loại lưu trú</span>
            <div className="relative">
              <select
                value={lodgingType}
                onChange={(e) => onChangeField('lodgingType', e.target.value)}
                className="w-full appearance-none px-3 py-2 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971]"
              >
                <option value="Khách sạn">Khách sạn</option>
                <option value="Homestay">Homestay</option>
                <option value="Resort">Resort</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>
          <div>
            <span className="text-[11px] text-gray-500 block mb-1">Giá/đêm (VNĐ)</span>
            <input
              type="number"
              min="0"
              value={pricePerNight}
              onChange={(e) => onChangeField('pricePerNight', e.target.value)}
              placeholder="500000"
              className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971]"
            />
          </div>
          <div>
            <span className="text-[11px] text-gray-500 block mb-1">Số khách tối đa</span>
            <input
              type="number"
              min="1"
              max="50"
              value={maxGuests}
              onChange={(e) => onChangeField('maxGuests', e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971]"
            />
          </div>
        </div>
      )}

      {/* Giờ mở cửa & Chi phí */}
      <div className="space-y-2.5">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
          <Clock className="w-4 h-4 text-[#006971]" />
          <span>Giờ mở cửa & Chi phí</span>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="text-[11px] text-gray-500 block mb-1">Mở cửa</span>
            <div className="relative">
              <input
                type="time"
                value={openTime}
                onChange={(e) => onChangeField('openTime', e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971]"
              />
              <Clock className="w-3.5 h-3.5 text-gray-400 absolute right-3 top-2.5" />
            </div>
          </div>

          <div>
            <span className="text-[11px] text-gray-500 block mb-1">Đóng cửa</span>
            <div className="relative">
              <input
                type="time"
                value={closeTime}
                onChange={(e) => onChangeField('closeTime', e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971]"
              />
              <Moon className="w-3.5 h-3.5 text-gray-400 absolute right-3 top-2.5" />
            </div>
          </div>
        </div>

        {/* Khoảng giá */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] text-gray-500">Khoảng giá tham khảo (VNĐ)</span>
            <label className="flex items-center gap-1.5 text-xs text-[#006971] cursor-pointer">
              <input
                type="checkbox"
                checked={isFree}
                onChange={(e) => onChangeField('isFree', e.target.checked)}
                className="rounded accent-[#006971] cursor-pointer"
              />
              <span className="text-[11px] font-medium">Miễn phí vé / trải nghiệm</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              disabled={isFree}
              value={isFree ? 'Miễn phí' : priceFrom}
              onChange={(e) => onChangeField('priceFrom', e.target.value)}
              placeholder="Từ: 25.000"
              className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 disabled:bg-gray-100 disabled:text-gray-400 focus:outline-none focus:border-[#006971]"
            />
            <input
              type="text"
              disabled={isFree}
              value={isFree ? 'Miễn phí' : priceTo}
              onChange={(e) => onChangeField('priceTo', e.target.value)}
              placeholder="Đến: 65.000"
              className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 disabled:bg-gray-100 disabled:text-gray-400 focus:outline-none focus:border-[#006971]"
            />
          </div>
        </div>
      </div>

      {/* Mô tả */}
      <div>
        <label className="block text-xs font-semibold text-gray-800 mb-1.5">
          Mô tả địa điểm
        </label>
        <textarea
          value={description}
          onChange={(e) => onChangeField('description', e.target.value)}
          rows={3}
          className="w-full p-3 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971] focus:bg-white resize-none"
        />
      </div>

      <div>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-800 mb-1.5">
          <MapPin className="w-4 h-4 text-[#006971]" />
          <span>Quận/Huyện</span>
          <span className="text-red-500">*</span>
        </label>

        <div className="relative">
          <select
            value={placeData.district ?? ''}
            onChange={(e) => onChangeField('district', e.target.value)}
            disabled={isSubmitting}
            className="w-full appearance-none px-3.5 py-2.5 text-xs rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:outline-none focus:border-[#006971] focus:bg-white transition cursor-pointer"
          >
            <option value="">Chọn quận/huyện</option>
            {DISTRICTS.map((district) => (
              <option key={district} value={district}>
                {district}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-3 pointer-events-none" />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">
          Đường dẫn bản đồ
        </label>

        <input
          type="url"
          maxLength={4096}
          value={placeData.addressUrl}
          onChange={(e) =>
            onChangeField('addressUrl', e.target.value)
          }
          placeholder="https://..."
          className="w-full rounded-xl border p-3"
        />
      </div>
      {/* Ảnh thực tế */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="flex items-center gap-1 text-xs font-semibold text-gray-800">
            <Camera className="w-4 h-4 text-[#006971]" />
            <span>Ảnh thực tế</span>
            <span className="text-red-500">*</span>
          </label>
          <span className="text-[11px] text-gray-400">Tối đa 5 ảnh</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <PostImagePreview files={files} onRemoveImage={onRemoveImage} disabled={isSubmitting} />
          {files.length === 0 && (
            <p className="text-xs text-gray-500">
              Nhấn nút hình ảnh bên dưới để chọn từ 1 đến 5 ảnh thực tế.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
