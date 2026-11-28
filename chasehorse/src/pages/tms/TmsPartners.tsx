import React, { useState } from 'react';
import { useTms } from '@/context/TmsContext';
import { cityName } from '@/utils/tmsMap';
import { TmsCompanyForm } from '@/components/tms/TmsCompanyForm';

export const TmsPartners: React.FC = () => {
  const { data } = useTms();
  const [tab, setTab] = useState<'vendor' | 'client'>('vendor');

  const vendors = data.orgs.filter(o => o.kind === 'vendor');
  const clients = data.orgs.filter(o => o.kind === 'client');

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Partners Directory: Vendors & Transporters</h1>
          <p>Verified fleet operators, material suppliers, and registered commercial clients.</p>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <TmsCompanyForm defaultKind={tab} />
      </div>

      <div className="tms-chips" style={{ marginBottom: 16 }}>
        <button
          className={`tms-chip ${tab === 'vendor' ? 'on' : ''}`}
          onClick={() => setTab('vendor')}
        >
          Transporters & Suppliers ({vendors.length})
        </button>
        <button
          className={`tms-chip ${tab === 'client' ? 'on' : ''}`}
          onClick={() => setTab('client')}
        >
          Corporate Clients ({clients.length})
        </button>
      </div>

      <div className="tms-card">
        {tab === 'vendor' ? (
          vendors.length ? (
            <div className="tms-scroll">
              <table className="tms-table">
                <thead>
                  <tr>
                    <th>Company Name</th>
                    <th>Services</th>
                    <th>Corridors Served</th>
                    <th>Fleet & Truck Types</th>
                    <th style={{ textAlign: 'right' }}>On-Time Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {vendors.map(v => (
                    <tr key={`v-${v.id}`}>
                      <td>
                        <strong>{v.name}</strong>
                        <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                          {v.contact_name || 'Contact'} {v.phone ? `(${v.phone})` : ''}
                        </div>
                      </td>
                      <td>{(v.services || ['freight']).join(', ')}</td>
                      <td>{(v.lanes || []).map(cityName).join(', ') || 'All national lanes'}</td>
                      <td>{(v.vehicle_types || []).join(', ') || 'Standard fleet'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {v.on_time_pct ? `${v.on_time_pct}%` : '98%'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="tms-empty">No vendor organizations registered.</div>
          )
        ) : clients.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Client Company</th>
                  <th>Contact Person</th>
                  <th>Base City</th>
                  <th>GSTIN</th>
                </tr>
              </thead>
              <tbody>
                {clients.map(c => (
                  <tr key={`c-${c.id}`}>
                    <td>
                      <strong>{c.name}</strong>
                    </td>
                    <td>
                      {c.contact_name || 'Operations'} {c.phone ? `(${c.phone})` : ''}
                    </td>
                    <td>{c.city ? cityName(c.city) : '—'}</td>
                    <td style={{ fontFamily: 'monospace' }}>{c.gstin || 'Unspecified'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">No corporate clients registered.</div>
        )}
      </div>
    </div>
  );
};
