import { Clock, MapPin } from 'lucide-react';
import type { TmsDocument } from '@/api/tmsData';

const fullTime = (t: string) =>
  new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Shows where and when a POD photo was taken (from the driver's phone). Renders nothing for other files. */
export function TmsPhotoStamp({ doc, compact }: { doc: TmsDocument; compact?: boolean }) {
  const hasLoc = doc.photo_lat != null && doc.photo_lon != null;
  if (!doc.photo_taken_at && !hasLoc) return null;
  const mapUrl = hasLoc ? `https://www.google.com/maps/search/?api=1&query=${doc.photo_lat},${doc.photo_lon}` : '';
  const where = doc.photo_place || (hasLoc ? `${doc.photo_lat!.toFixed(5)}, ${doc.photo_lon!.toFixed(5)}` : '');
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 8 : 12, fontSize: 12, color: 'var(--tms-mute, #64748b)', marginTop: 4 }}>
      {doc.photo_taken_at && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Clock size={12} aria-hidden /> Photo taken {fullTime(doc.photo_taken_at)}
        </span>
      )}
      {hasLoc && (
        <a href={mapUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'inherit' }}>
          <MapPin size={12} aria-hidden /> {where}
          {doc.photo_acc_m != null && !compact ? ` (±${Math.round(doc.photo_acc_m)} m)` : ''}
        </a>
      )}
    </div>
  );
}
