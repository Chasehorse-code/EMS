import React, { useState } from 'react';
import { TmsFileButton } from '@/components/tms/TmsFileButton';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { CheckCircle } from 'lucide-react';

export const TmsPODs: React.FC = () => {
  const { data, verifyPod } = useTms();
  const { notify } = useToast();
  const [verifying, setVerifying] = useState<number | null>(null);

  // Trips that reached destination and have a POD doc uploaded
  const podQueue = data.trips.filter(
    t => t.status === 'arrived' && data.docs.some(d => d.trip_id === t.id && d.kind === 'pod')
  );

  const handleVerify = async (tripId: number) => {
    if (!window.confirm('Verify this POD and close the trip? Client invoice & vendor payable will be generated.')) return;
    try {
      setVerifying(tripId);
      await verifyPod(tripId);
      notify('POD verified! Trip closed and invoices raised.', 'success');
    } catch (err: any) {
      notify(err.message || 'Verification failed', 'danger');
    } finally {
      setVerifying(null);
    }
  };

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Proof of Delivery (POD) Verification Desk</h1>
          <p>Verify signed proof of delivery to finalize shipments and generate billing invoices.</p>
        </div>
      </div>

      <div className="tms-card">
        <div className="tms-ch">
          <h2>PODs Awaiting Verification</h2>
          <span>{podQueue.length} pending verification</span>
        </div>

        {podQueue.length ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {podQueue.map(t => {
              const podDoc = data.docs.find(d => d.trip_id === t.id && d.kind === 'pod');
              return (
                <div
                  key={`pod-${t.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    border: '1px solid var(--tms-line2)',
                    borderRadius: 8,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong>{t.ref}</strong>
                      <span>{t.from_name} → {t.to_name}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--tms-mute)', marginTop: 4 }}>
                      Client: {t.client_name} · Vendor: {t.vendor_name} · Truck: {t.vehicle_no || 'N/A'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {podDoc && (
                      <TmsFileButton path={podDoc.storage_path} label="View Uploaded POD" />
                    )}
                    <button
                      className="tms-btn ok"
                      style={{ minHeight: 32, fontSize: 13 }}
                      onClick={() => handleVerify(t.id)}
                      disabled={verifying === t.id}
                    >
                      <CheckCircle size={14} /> Verify & Close Trip
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="tms-empty">No pending PODs waiting for verification.</div>
        )}
      </div>
    </div>
  );
};
