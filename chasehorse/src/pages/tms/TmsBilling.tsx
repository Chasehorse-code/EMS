import React from 'react';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { inr } from '@/api/tmsData';

export const TmsBilling: React.FC = () => {
  const { data, refresh } = useTms();
  const { notify } = useToast();

  const handleMarkPaid = async (invoiceId: number) => {
    try {
      const { tmsRpc } = await import('@/api/tmsData');
      await tmsRpc('mark_invoice_paid', { p_invoice: invoiceId });
      await refresh();
    } catch (err: any) {
      notify(err.message || 'Action failed', 'danger');
    }
  };

  const handleAdvancePayable = async (payableId: number) => {
    try {
      const { tmsRpc } = await import('@/api/tmsData');
      await tmsRpc('advance_payable', { p_payable: payableId });
      await refresh();
    } catch (err: any) {
      notify(err.message || 'Action failed', 'danger');
    }
  };

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Invoicing & Financial Desk</h1>
          <p>Client invoices generated upon POD delivery verification and vendor disbursements.</p>
        </div>
      </div>

      <div className="tms-grid2">
        {/* Client Invoices */}
        <div className="tms-card">
          <div className="tms-ch">
            <h2>Client Invoices</h2>
            <span>{data.invoices.length} invoices</span>
          </div>
          {data.invoices.length ? (
            <div className="tms-scroll">
              <table className="tms-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Client</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.invoices.map(inv => {
                    const client = data.orgs.find(o => o.id === inv.client_id);
                    return (
                      <tr key={`inv-${inv.id}`}>
                        <td>
                          <strong>{inv.ref}</strong>
                        </td>
                        <td>{client?.name || 'Client'}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{inr(inv.amount)}</td>
                        <td>
                          <span className={`tms-pill ${inv.status === 'paid' ? 'tms-p-ok' : 'tms-p-ac'}`}>
                            {inv.status === 'paid' ? 'Paid' : 'Sent'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {inv.status !== 'paid' && (
                            <button
                              className="tms-btn s"
                              style={{ minHeight: 28, fontSize: 12 }}
                              onClick={() => handleMarkPaid(inv.id)}
                            >
                              Mark Paid
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="tms-empty">No invoices generated yet.</div>
          )}
        </div>

        {/* Vendor Payables */}
        <div className="tms-card">
          <div className="tms-ch">
            <h2>Transporter Payables</h2>
            <span>{data.payables.length} disbursements</span>
          </div>
          {data.payables.length ? (
            <div className="tms-scroll">
              <table className="tms-table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Vendor</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.payables.map(p => {
                    const vendor = data.orgs.find(o => o.id === p.vendor_id);
                    return (
                      <tr key={`pay-${p.id}`}>
                        <td>
                          <strong>{p.ref}</strong>
                        </td>
                        <td>{vendor?.name || 'Transporter'}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{inr(p.amount)}</td>
                        <td>
                          <span
                            className={`tms-pill ${
                              p.status === 'paid'
                                ? 'tms-p-ok'
                                : p.status === 'approved'
                                ? 'tms-p-ac'
                                : ''
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {p.status !== 'paid' && (
                            <button
                              className="tms-btn s"
                              style={{ minHeight: 28, fontSize: 12 }}
                              onClick={() => handleAdvancePayable(p.id)}
                            >
                              {p.status === 'pending' ? 'Approve' : 'Mark Paid'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="tms-empty">No vendor payments pending.</div>
          )}
        </div>
      </div>
    </div>
  );
};
