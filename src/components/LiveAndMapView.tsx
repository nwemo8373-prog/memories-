import { useEffect, useMemo, useState } from 'react';
import { LocateFixed, MapPin, Radio } from 'lucide-react';
import type { Article, Language, LiveChannel } from '../types/news';

interface LiveAndMapViewProps {
  language: Language;
  articles: Article[];
  onOpenArticle: (article: Article) => void;
}

type RegionFilter = 'all' | 'mena' | 'europe' | 'americas' | 'near_me';

interface GeoCluster {
  id: string;
  x: number;
  y: number;
  articles: Article[];
  hasBreaking: boolean;
  label: string;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function LiveAndMapView({ language, articles, onOpenArticle }: LiveAndMapViewProps) {
  const isAr = language === 'ar';
  const [channels, setChannels] = useState<LiveChannel[]>([]);
  const [activeChannel, setActiveChannel] = useState<LiveChannel | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);

  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(2500);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/live-channels')
      .then((r) => r.json())
      .then((data) => {
        const list: LiveChannel[] = data.channels || [];
        setChannels(list);
        if (list.length > 0) setActiveChannel(list[0]);
      })
      .catch(() => {});
  }, []);

  function requestMyLocation() {
    if (!navigator.geolocation) {
      setGeoStatus(isAr ? 'المتصفح لا يدعم تحديد الموقع الجغرافي.' : 'Geolocation is unsupported in this browser.');
      return;
    }
    setGeoStatus(isAr ? 'جاري تحديد موقعك...' : 'Detecting your location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setRegionFilter('near_me');
        setSelectedClusterId(null);
        setGeoStatus(
          isAr
            ? `تم ربط موقعك (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`
            : `Location locked (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`
        );
      },
      (err) => {
        setGeoStatus(err.message || (isAr ? 'تم رفض إذن الموقع الجغرافي.' : 'Location permission denied.'));
      },
      { timeout: 8000 }
    );
  }

  const regionalArticles = useMemo(() => {
    const filtered = articles.filter((a) => {
      if (regionFilter === 'all') return true;
      if (regionFilter === 'mena') return a.latitude >= 12 && a.latitude <= 40 && a.longitude >= 20 && a.longitude <= 60;
      if (regionFilter === 'europe') return a.latitude >= 36 && a.latitude <= 71 && a.longitude >= -12 && a.longitude <= 40;
      if (regionFilter === 'americas') return a.longitude >= -170 && a.longitude <= -30;
      if (regionFilter === 'near_me' && userCoords) {
        return haversineKm(userCoords.lat, userCoords.lng, a.latitude, a.longitude) <= radiusKm;
      }
      return true;
    });
    if (regionFilter === 'near_me' && userCoords) {
      return [...filtered].sort(
        (a, b) =>
          haversineKm(userCoords.lat, userCoords.lng, a.latitude, a.longitude) -
          haversineKm(userCoords.lat, userCoords.lng, b.latitude, b.longitude)
      );
    }
    return filtered;
  }, [articles, regionFilter, userCoords, radiusKm]);

  // Spatial clustering in SVG projection coordinates (900 x 380)
  const clusters = useMemo<GeoCluster[]>(() => {
    const thresholdPx = 42;
    const grouped: GeoCluster[] = [];

    for (const art of regionalArticles) {
      const px = ((art.longitude + 180) / 360) * 900;
      const py = ((90 - art.latitude) / 180) * 380;

      const existing = grouped.find((c) => Math.hypot(c.x - px, c.y - py) <= thresholdPx);
      if (existing) {
        const n = existing.articles.length;
        existing.x = (existing.x * n + px) / (n + 1);
        existing.y = (existing.y * n + py) / (n + 1);
        existing.articles.push(art);
        if (art.isBreaking) existing.hasBreaking = true;
      } else {
        grouped.push({
          id: `cluster_${art.id}`,
          x: px,
          y: py,
          articles: [art],
          hasBreaking: art.isBreaking,
          label: art.locationName,
        });
      }
    }
    return grouped;
  }, [regionalArticles]);

  const displayedList = useMemo(() => {
    if (!selectedClusterId) return regionalArticles;
    const found = clusters.find((c) => c.id === selectedClusterId);
    return found ? found.articles : regionalArticles;
  }, [clusters, regionalArticles, selectedClusterId]);

  return (
    <div className="space-y-8">
      {/* Live TV Section */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden flex flex-col">
          <div className="aspect-video bg-slate-950 relative">
            {activeChannel ? (
              <video
                key={activeChannel.streamUrl}
                controls
                poster={activeChannel.thumbnailUrl || '/src/assets/images/broadcast_studio_backdrop_1796829978073.jpg'}
                onError={() =>
                  setStreamError(
                    isAr
                      ? 'متصفحك لا يدعم تشغيل HLS مباشرة؛ يعمل البث بسلاسة كاملة داخل مشغل Media3 ExoPlayer في تطبيق أندرويد.'
                      : 'Direct HLS playback requires Safari/HLS or the Android Media3 ExoPlayer app.'
                  )
                }
                className="w-full h-full object-cover"
              >
                <source src={activeChannel.streamUrl} type="application/x-mpegURL" />
              </video>
            ) : (
              <img
                src="/src/assets/images/broadcast_studio_backdrop_1796829978073.jpg"
                alt="Broadcast studio"
                className="w-full h-full object-cover"
              />
            )}
          </div>
          {activeChannel && (
            <div className="p-5 space-y-2">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Radio className="w-4 h-4 text-red-600" />
                  {activeChannel.name}
                </h2>
                <span className="text-xs font-tabular text-slate-500">HLS / M3U8</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{activeChannel.licenseAttribution}</p>
              <p className="text-xs font-tabular text-slate-400 break-all">{activeChannel.streamUrl}</p>
              {streamError && <p className="text-xs text-amber-600 dark:text-amber-400">{streamError}</p>}
            </div>
          )}
        </div>

        <div className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
          <h3 className="font-bold text-sm">
            {isAr ? 'القنوات الرسمية المرخصة' : 'Official Licensed Channels'}
          </h3>
          <div className="space-y-2">
            {channels.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setStreamError(null);
                  setActiveChannel(ch);
                }}
                className={`w-full text-start p-3 rounded-lg border transition-colors ${
                  activeChannel?.id === ch.id
                    ? 'border-amber-600 bg-amber-50/50 dark:bg-amber-950/30'
                    : 'border-stone-200 dark:border-slate-800 hover:bg-stone-50 dark:hover:bg-slate-800'
                }`}
              >
                <div className="text-sm font-semibold">{ch.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">{ch.language.toUpperCase()} · Official Stream</div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Clustered Interactive Geographic News Map */}
      <section className="border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-xl font-bold flex items-center gap-2">
              <MapPin className="w-5 h-5 text-amber-600" />
              {isAr ? 'خريطة الأخبار العنقودية وتصفية المواقع' : 'Clustered News Map & Geolocation Filter'}
            </h2>
            {geoStatus && <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">{geoStatus}</p>}
          </div>

          <button
            type="button"
            onClick={requestMyLocation}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 flex items-center gap-1.5 whitespace-nowrap"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            {isAr ? 'الأخبار القريبة من موقعي' : 'Stories Near My Location'}
          </button>
        </div>

        {/* Regional Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', ar: 'كل المناطق', en: 'All Regions' },
                { id: 'mena', ar: 'مصر والشرق الأوسط', en: 'Egypt & MENA' },
                { id: 'europe', ar: 'أوروبا', en: 'Europe' },
                { id: 'americas', ar: 'الأمريكتان', en: 'Americas' },
              ] as const
            ).map((reg) => (
              <button
                key={reg.id}
                type="button"
                onClick={() => {
                  setRegionFilter(reg.id);
                  setSelectedClusterId(null);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap ${
                  regionFilter === reg.id
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-transparent'
                    : 'border-stone-200 dark:border-slate-800 hover:bg-stone-50 dark:hover:bg-slate-800'
                }`}
              >
                {isAr ? reg.ar : reg.en}
              </button>
            ))}
            {selectedClusterId && (
              <button
                type="button"
                onClick={() => setSelectedClusterId(null)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-600 text-amber-700 dark:text-amber-400"
              >
                {isAr ? 'إلغاء تحديد العنقود' : 'Show All in Region'}
              </button>
            )}
          </div>

          {regionFilter === 'near_me' && userCoords && (
            <div className="flex items-center gap-2 text-xs">
              <span>{isAr ? 'النطاق:' : 'Radius:'}</span>
              <select
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="px-2.5 py-1 rounded-md border border-stone-300 dark:border-slate-700 bg-transparent font-tabular"
              >
                <option value={500}>500 km</option>
                <option value={1500}>1,500 km</option>
                <option value={2500}>2,500 km</option>
                <option value={6000}>6,000 km</option>
              </select>
            </div>
          )}
        </div>

        {/* SVG Clustered Map */}
        <div className="w-full overflow-hidden rounded-xl bg-slate-950 border border-slate-800">
          <svg viewBox="0 0 900 380" className="w-full h-72 md:h-96">
            {[1, 2, 3, 4].map((i) => (
              <line key={`h_${i}`} x1="0" y1={i * 76} x2="900" y2={i * 76} stroke="#1e293b" strokeWidth="1" />
            ))}
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <line key={`v_${i}`} x1={i * 112.5} y1="0" x2={i * 112.5} y2="380" stroke="#1e293b" strokeWidth="1" />
            ))}

            {/* User live geolocation pin if active */}
            {userCoords && (
              <g>
                <circle
                  cx={((userCoords.lng + 180) / 360) * 900}
                  cy={((90 - userCoords.lat) / 180) * 380}
                  r={11}
                  fill="#38bdf8"
                  fillOpacity={0.28}
                />
                <circle
                  cx={((userCoords.lng + 180) / 360) * 900}
                  cy={((90 - userCoords.lat) / 180) * 380}
                  r={5}
                  fill="#38bdf8"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {/* Clustered Story Markers */}
            {clusters.map((cluster) => {
              const count = cluster.articles.length;
              const isSelected = selectedClusterId === cluster.id;
              const radius = count > 1 ? Math.min(24, 12 + Math.sqrt(count) * 3) : 7;
              const fill = cluster.hasBreaking ? '#dc2626' : '#d97706';
              return (
                <g
                  key={cluster.id}
                  onClick={() =>
                    count === 1
                      ? onOpenArticle(cluster.articles[0])
                      : setSelectedClusterId((prev) => (prev === cluster.id ? null : cluster.id))
                  }
                  className="cursor-pointer"
                >
                  <circle cx={cluster.x} cy={cluster.y} r={radius + 6} fill={fill} fillOpacity={isSelected ? 0.45 : 0.2} />
                  <circle
                    cx={cluster.x}
                    cy={cluster.y}
                    r={radius}
                    fill={fill}
                    stroke={isSelected ? '#ffffff' : '#f8fafc'}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                  />
                  {count > 1 && (
                    <text
                      x={cluster.x}
                      y={cluster.y + 4}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="11"
                      fontWeight="700"
                      style={{ fontFamily: 'JetBrains Mono, monospace' }}
                    >
                      {count}
                    </text>
                  )}
                  <title>{`${cluster.label} (${count})`}</title>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Regional / Selected Cluster Stories */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {displayedList.slice(0, 9).map((art) => (
            <button
              key={`geo_${art.id}`}
              type="button"
              onClick={() => onOpenArticle(art)}
              className="text-start p-3.5 rounded-lg border border-stone-200 dark:border-slate-800 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-400 font-medium">
                <span>{art.locationName}</span>
                {userCoords && (
                  <span className="font-tabular text-slate-400">
                    {Math.round(haversineKm(userCoords.lat, userCoords.lng, art.latitude, art.longitude))} km
                  </span>
                )}
              </div>
              <div className="text-sm font-semibold line-clamp-2 mt-1">{art.title}</div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
