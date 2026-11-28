import React from 'react';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { cityName } from '@/utils/tmsMap';

export const TmsDeploy: React.FC = () => {
  const { data, refresh } = useTms();
  const { notify } = useToast();
  const fieldStaff = data.profiles.filter(p => p.role === 'field');

  const handleAssign = async (taskId: number, userId: string) => {
    try {
      const { tmsRpc } = await import('@/api/tmsData');
      await tmsRpc('task_assign', { p_task: taskId, p_user: userId });
      await refresh();
    } catch (err: any) {
      notify(err.message || 'Assignment failed', 'danger');
    }
  };

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>CH Deploy Supervision</h1>
          <p>On-site loading and unloading physical marshals, container verification, and digital sign-off.</p>
        </div>
      </div>

      <div className="tms-card">
        {data.tasks.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Task Ref</th>
                  <th>Site Location</th>
                  <th>Assigned Professional</th>
                  <th>Checklist Progress</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.tasks.map(k => {
                  const doneCount = k.checklist.filter(c => c.done).length;
                  const assignee = data.profiles.find(p => p.id === k.assignee_id);

                  return (
                    <tr key={`task-${k.id}`}>
                      <td>
                        <strong>{k.ref}</strong>
                        <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>{k.type}</div>
                      </td>
                      <td>{k.site || 'Site pending'}</td>
                      <td>
                        {k.status === 'done' ? (
                          assignee?.full_name || 'Assigned'
                        ) : (
                          <select
                            value={k.assignee_id || ''}
                            onChange={e => handleAssign(k.id, e.target.value)}
                            style={{ minHeight: 32, fontSize: 12, padding: '4px 8px', width: 'auto' }}
                          >
                            <option value="">Unassigned</option>
                            {fieldStaff.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.full_name || p.email} ({cityName(p.base_city || '')})
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td>
                        {doneCount} / {k.checklist.length} items
                      </td>
                      <td>
                        <span
                          className={`tms-pill ${
                            k.status === 'done'
                              ? 'tms-p-ok'
                              : k.status === 'onsite'
                              ? 'tms-p-ac'
                              : ''
                          }`}
                        >
                          {k.status === 'done' ? 'Signed off' : k.status === 'onsite' ? 'On site' : 'Scheduled'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">Supervision tasks will automatically appear when loads requiring CH Deploy are scheduled.</div>
        )}
      </div>
    </div>
  );
};
