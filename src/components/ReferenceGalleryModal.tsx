import React, { useEffect, useState } from 'react';
import { Download, FolderArchive, Image as ImageIcon, X } from 'lucide-react';

interface ReferenceImageItem {
  id: string;
  label: string;
  category: 'Vehicles' | 'Weapons & Character' | 'Street & Arena Props' | 'Trees & Biomes';
  sourceFile: string;
  downloadName: string;
  targetGlb: string;
}

const CATEGORIES = [
  'All',
  'Vehicles',
  'Weapons & Character',
  'Street & Arena Props',
  'Trees & Biomes',
] as const;

type CategoryFilter = (typeof CATEGORIES)[number];

interface ReferenceGalleryModalProps {
  onClose: () => void;
}

export const ReferenceGalleryModal: React.FC<ReferenceGalleryModalProps> = ({ onClose }) => {
  const [items, setItems] = useState<ReferenceImageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<CategoryFilter>('All');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/reference-images')
      .then((res) => res.json())
      .then((data: { images?: ReferenceImageItem[] }) => {
        if (!cancelled) {
          setItems(Array.isArray(data.images) ? data.images : []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleItems =
    filter === 'All' ? items : items.filter((item) => item.category === filter);

  return (
    <div className="absolute inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 @2xl:p-4 pointer-events-auto">
      <div className="w-full max-w-4xl h-[92dvh] @2xl:h-[85dvh] bg-zinc-950 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 @2xl:px-4 py-2.5 border-b border-zinc-800 bg-zinc-900/80 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ImageIcon className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-sm @2xl:text-base font-bold text-zinc-100 truncate">
                3D Reference Photos ({items.length})
              </h2>
              <p className="text-[11px] text-zinc-400 hidden @2xl:block">
                Convert to .glb (Y-up, front -Z, bottom at Y=0) and drop into public/models/
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/api/reference-images/all.zip"
              download="vanguard-arena-3d-reference-images.zip"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-xs transition-colors whitespace-nowrap"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>Download All (.zip)</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reference gallery"
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="flex items-center gap-1.5 px-3 @2xl:px-4 py-2 border-b border-zinc-800 bg-zinc-900/40 overflow-x-auto tactical-scroll shrink-0">
          {CATEGORIES.map((cat) => {
            const count =
              cat === 'All'
                ? items.length
                : items.filter((item) => item.category === cat).length;
            const active = filter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        {/* Grid Body */}
        <div className="flex-1 overflow-y-auto tactical-scroll p-3 @2xl:p-4">
          {loading ? (
            <div className="py-12 text-center text-sm text-zinc-400">
              Loading reference gallery...
            </div>
          ) : (
            <div className="grid grid-cols-2 @xl:grid-cols-3 @3xl:grid-cols-4 gap-2.5 @2xl:gap-3">
              {visibleItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-zinc-900/90 border border-zinc-800 rounded-lg overflow-hidden flex flex-col"
                >
                  <div className="aspect-square bg-zinc-900 overflow-hidden">
                    <img
                      src={`/api/reference-images/file/${encodeURIComponent(item.id)}?inline=1`}
                      alt={item.label}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-2 flex flex-col gap-1.5 flex-1 justify-between">
                    <div>
                      <div className="text-xs font-semibold text-zinc-100 truncate">
                        {item.label}
                      </div>
                      <div className="text-[10px] font-mono-tabular text-cyan-400 truncate">
                        {item.targetGlb}
                      </div>
                    </div>
                    <a
                      href={`/api/reference-images/file/${encodeURIComponent(item.id)}`}
                      download={item.downloadName}
                      className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded-md bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-zinc-100 text-xs font-semibold transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Save JPG</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
