import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { X, Check } from 'lucide-react';

interface CoordinatePickerModalProps {
  initialLat: number;
  initialLng: number;
  onSelect: (lat: number, lng: number) => void;
  onClose: () => void;
}

export const CoordinatePickerModal: React.FC<CoordinatePickerModalProps> = ({
  initialLat,
  initialLng,
  onSelect,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState({ lat: initialLat, lng: initialLng });

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current).setView([initialLat, initialLng], 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const marker = L.circleMarker([initialLat, initialLng], {
      radius: 9,
      color: '#007AFF',
      fillColor: '#00C7BE',
      fillOpacity: 0.9,
      weight: 3,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      marker.setLatLng([lat, lng]);
      setCoords({ lat, lng });
    });

    return () => {
      map.remove();
    };
  }, [initialLat, initialLng]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-panel rounded-2xl w-full max-w-2xl overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between border-b border-white/10">
          <div>
            <h3 className="text-sm font-semibold">Pilih Koordinat Turbin di Peta</h3>
            <p className="text-[11px] text-slate-400">Klik pada peta untuk menentukan Latitude & Longitude.</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div ref={containerRef} className="h-[380px] w-full" />
        <div className="px-4 py-3 flex items-center justify-between border-t border-white/10 text-xs">
          <span className="tabular-nums text-slate-300">
            Lat: <strong>{coords.lat}</strong> · Lng: <strong>{coords.lng}</strong>
          </span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-3 py-1.5 rounded-xl border border-white/15 hover:bg-white/10">
              Batal
            </button>
            <button
              onClick={() => onSelect(coords.lat, coords.lng)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-appleBlue text-white font-medium hover:bg-blue-600"
            >
              <Check className="w-4 h-4" /> Gunakan Koordinat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
