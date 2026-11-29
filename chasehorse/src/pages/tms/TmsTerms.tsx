import React from 'react';
import { useTms } from '@/context/TmsContext';

export const TmsTerms: React.FC = () => {
  const { data } = useTms();

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Terms of Carriage & Service Agreements</h1>
          <p>Standard terms of transport, transit insurance clauses, and vendor commitments.</p>
        </div>
      </div>

      {data.terms.length ? (
        data.terms.map(t => (
          <div key={`term-${t.id}`} className="tms-card">
            <div className="tms-ch">
              <h2>{t.title}</h2>
              <span>Version: {t.version}</span>
            </div>
            <div
              style={{
                whiteSpace: 'pre-wrap',
                fontSize: 13.5,
                lineHeight: 1.6,
                color: 'var(--tms-ink)',
                maxHeight: 300,
                overflowY: 'auto',
                padding: '12px',
                background: 'var(--tms-panel)',
                borderRadius: 8,
              }}
            >
              {t.body}
            </div>
          </div>
        ))
      ) : (
        <div className="tms-card">
          <div className="tms-ch">
            <h2>Standard Terms of Transport Carriage</h2>
            <span>v1.0</span>
          </div>
          <div style={{ fontSize: 13.5, color: 'var(--tms-mute)', lineHeight: 1.6 }}>
            1. All consignments booked via Chasehorse Logistics must comply with national motor vehicle and GST regulations.
            <br />
            2. Valid E-Way Bills must accompany every commercial freight vehicle exceeding standard statutory valuation limits.
            <br />
            3. Proof of Delivery (POD) endorsed by the consignee is mandatory for payment release.
          </div>
        </div>
      )}
    </div>
  );
};
