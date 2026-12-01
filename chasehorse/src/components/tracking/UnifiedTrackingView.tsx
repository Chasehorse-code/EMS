import React, { useState, useMemo } from 'react';
import {
  Compass,
  Map as MapIcon,
  Search,
  RefreshCw,
  Layers,
} from 'lucide-react';
import { useTms } from '@/context/TmsContext';
import { IndiaOrangeNetworkMap } from './IndiaOrangeNetworkMap';
import { LiveTruckRouteMap } from './LiveTruckRouteMap';
import { tstatus, ago, type TmsTrip } from '@/api/tmsData';

export type TrackingViewMode = 'corridor' | 'network' | 'split';

interface UnifiedTrackingViewProps {
  initialTripId?: number | null;
  onSelectTrip?: (tripId: number) => void;
  showTripSelector?: boolean;
}

export const UnifiedTrackingView: React.FC<UnifiedTrackingViewProps> = ({
  initialTripId,
  onSelectTrip,
  showTripSelector = true,
}) => {
  const { data, refresh } = useTms();
  const [viewMode, setViewMode] = useState<TrackingViewMode>('corridor');
  const [selectedTripId, setSelectedTripId] = useState<number | null>(initialTripId || null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter] = useState<'all' | 'in_transit' | 'scheduled' | 'delivered'>('all');

  const trips = useMemo(() => {
    return (data.trips || []).slice().sort((a, b) =>
      (b.last_ping_at || b.pickup_at || '').localeCompare(a.last_ping_at || a.pickup_at || '')
    );
  }, [data.trips]);

  const filteredTrips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trips.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.ref.toLowerCase().includes(q) ||
        (t.vehicle_no && t.vehicle_no.toLowerCase().includes(q)) ||
        (t.driver_name && t.driver_name.toLowerCase().includes(q)) ||
        (t.from_name && t.from_name.toLowerCase().includes(q)) ||
        (t.to_name && t.to_name.toLowerCase().includes(q))
      );
    });
  }, [trips, searchQuery, statusFilter]);

  // Selected trip or default to first
  const selectedTrip = useMemo(() => {
    if (selectedTripId) {
      const found = trips.find((t) => t.id === selectedTripId);
      if (found) return found;
    }
    return filteredTrips[0] || trips[0] || null;
  }, [selectedTripId, trips, filteredTrips]);

  const handleTripSelect = (t: TmsTrip) => {
    setSelectedTripId(t.id);
    if (onSelectTrip) onSelectTrip(t.id);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* View Switcher & Action Toolbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          padding: '0.85rem 1.25rem',
          backgroundColor: '#FFFFFF',
          borderRadius: 14,
          border: '1px solid var(--ch-border, #E2DED5)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
        }}
      >
        {/* Mode Toggle Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, backgroundColor: 'var(--ch-surface-2, #F4F1EA)', padding: 4, borderRadius: 10 }}>
          <button
            type="button"
            onClick={() => setViewMode('corridor')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 8,
              border: 'none',
              backgroundColor: viewMode === 'corridor' ? '#FFFFFF' : 'transparent',
              color: viewMode === 'corridor' ? '#D9531E' : 'var(--ch-muted, #625E58)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              boxShadow: viewMode === 'corridor' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 0.15s ease',
            }}
          >
            <Compass size={15} />
            Live Delivery Corridor (2 Locations)
          </button>

          <button
            type="button"
            onClick={() => setViewMode('network')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 8,
              border: 'none',
              backgroundColor: viewMode === 'network' ? '#141412' : 'transparent',
              color: viewMode === 'network' ? '#D9531E' : 'var(--ch-muted, #625E58)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              boxShadow: viewMode === 'network' ? '0 2px 6px rgba(0,0,0,0.15)' : 'none',
              transition: 'all 0.15s ease',
            }}
          >
            <MapIcon size={15} />
            Pan-India Network (Orange Map)
          </button>

          <button
            type="button"
            onClick={() => setViewMode('split')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 8,
              border: 'none',
              backgroundColor: viewMode === 'split' ? '#FFFFFF' : 'transparent',
              color: viewMode === 'split' ? '#151515' : 'var(--ch-muted, #625E58)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              boxShadow: viewMode === 'split' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 0.15s ease',
            }}
          >
            <Layers size={15} />
            Dual View
          </button>
        </div>

        {/* Search & Refresh */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ position: 'relative', minWidth: 240 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--ch-muted, #625E58)' }} />
            <input
              type="search"
              placeholder="Filter truck (AP 03 2026), ref, driver…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 10px 6px 32px',
                borderRadius: 8,
                border: '1px solid var(--ch-border, #E2DED5)',
                fontSize: '0.82rem',
                backgroundColor: 'var(--ch-surface-2, #FAF8F5)',
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => refresh()}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid var(--ch-border, #E2DED5)',
              backgroundColor: '#FFFFFF',
              color: '#151515',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <RefreshCw size={13} />
            Sync
          </button>
        </div>
      </div>

      {/* Main Map Views Container */}
      {viewMode === 'corridor' && (
        <div style={{ display: 'grid', gridTemplateColumns: showTripSelector ? 'minmax(0, 1.8fr) minmax(0, 1fr)' : '1fr', gap: '1.25rem' }}>
          <div>
            <LiveTruckRouteMap
              trip={selectedTrip}
              onRefresh={refresh}
              height={520}
              showDetailsCard={true}
            />
          </div>

          {/* Quick Active Trips Selector Sidebar */}
          {showTripSelector && (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: 16,
                border: '1px solid var(--ch-border, #E2DED5)',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                maxHeight: 640,
                overflowY: 'auto',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#151515' }}>
                  Live Dispatches
                </h4>
                <span
                  style={{
                    fontSize: '0.74rem',
                    fontFamily: 'var(--ch-font-mono, monospace)',
                    fontWeight: 700,
                    color: '#2F7D5B',
                    backgroundColor: 'rgba(47,125,91,0.1)',
                    padding: '2px 8px',
                    borderRadius: 9999,
                  }}
                >
                  {filteredTrips.length} active
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filteredTrips.map((t) => {
                  const isSelected = selectedTrip?.id === t.id;
                  const [statusText] = tstatus(t);

                  return (
                    <div
                      key={t.id}
                      onClick={() => handleTripSelect(t)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: isSelected ? '1.5px solid #D9531E' : '1px solid var(--ch-border, #E2DED5)',
                        backgroundColor: isSelected ? 'rgba(217,83,30,0.04)' : '#FFFFFF',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <strong style={{ fontSize: '0.88rem', color: isSelected ? '#D9531E' : '#151515' }}>
                          {t.vehicle_no || 'AP 03 2026'}
                        </strong>
                        <span style={{ fontSize: '0.7rem', color: 'var(--ch-muted, #625E58)', fontFamily: 'var(--ch-font-mono, monospace)' }}>
                          {t.ref}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.78rem', color: '#151515', fontWeight: 500, marginBottom: 4 }}>
                        {t.from_name} → {t.to_name}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', color: 'var(--ch-muted, #625E58)' }}>
                        <span>● {statusText}</span>
                        <span>{t.last_ping_at ? ago(t.last_ping_at) : 'Waiting'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {viewMode === 'network' && (
        <div style={{ width: '100%', height: 600 }}>
          <IndiaOrangeNetworkMap
            selectedTrip={selectedTrip}
            onSelectTrip={(t) => handleTripSelect(t)}
            showCorridors={true}
            height={600}
          />
        </div>
      )}

      {viewMode === 'split' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
          <div>
            <LiveTruckRouteMap
              trip={selectedTrip}
              onRefresh={refresh}
              height={500}
              showDetailsCard={true}
            />
          </div>
          <div>
            <IndiaOrangeNetworkMap
              selectedTrip={selectedTrip}
              onSelectTrip={(t) => handleTripSelect(t)}
              showCorridors={true}
              height={500}
            />
          </div>
        </div>
      )}
    </div>
  );
};
