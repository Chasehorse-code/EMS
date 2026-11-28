import React from 'react';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { fmtT } from '@/api/tmsData';
import { MapPin } from 'lucide-react';

export const TmsFieldTasks: React.FC = () => {
  const { data, refresh } = useTms();
  const { notify } = useToast();

  const handleTick = async (taskId: number, index: number, done: boolean) => {
    try {
      const { tmsRpc } = await import('@/api/tmsData');
      await tmsRpc('task_tick', { p_task: taskId, p_index: index, p_done: done });
      await refresh();
    } catch (err: any) {
      notify(err.message || 'Failed to update item', 'danger');
    }
  };

  const handleCheckin = async (taskId: number) => {
    try {
      const { tmsRpc } = await import('@/api/tmsData');
      await tmsRpc('task_checkin', { p_task: taskId });
      notify('Checked in on-site!', 'success');
      await refresh();
    } catch (err: any) {
      notify(err.message || 'Checkin failed', 'danger');
    }
  };

  const handleComplete = async (taskId: number) => {
    try {
      const { tmsRpc } = await import('@/api/tmsData');
      await tmsRpc('task_complete', { p_task: taskId });
      notify('Supervision task signed off and completed!', 'success');
      await refresh();
    } catch (err: any) {
      notify(err.message || 'Completion failed', 'danger');
    }
  };

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>CH Deploy On-Field Marshals</h1>
          <p>Location check-in, container stowage inspection, cargo lashing, and loading checklist sign-off.</p>
        </div>
      </div>

      {data.tasks.length ? (
        data.tasks.map(k => {
          const allDone = k.checklist.every(c => c.done);
          return (
            <div key={`task-${k.id}`} className="tms-card" style={{ maxWidth: 700 }}>
              <div className="tms-ch">
                <div>
                  <h2>
                    {k.ref}: {k.type}
                  </h2>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                    <MapPin size={13} /> {k.site || 'Site Location'}
                  </span>
                </div>
                <div>
                  <span
                    className={`tms-pill ${
                      k.status === 'done'
                        ? 'tms-p-ok'
                        : k.status === 'onsite'
                        ? 'tms-p-ac'
                        : ''
                    }`}
                  >
                    {k.status === 'done' ? 'Signed off' : k.status === 'onsite' ? 'On Site' : 'Scheduled'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: '14px 0' }}>
                {k.checklist.map((c, i) => (
                  <label
                    key={`chk-${i}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      fontSize: 14,
                      cursor: k.status === 'onsite' ? 'pointer' : 'default',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={c.done}
                      disabled={k.status !== 'onsite'}
                      onChange={e => handleTick(k.id, i, e.target.checked)}
                      style={{ width: 18, height: 18 }}
                    />
                    <span style={{ textDecoration: c.done ? 'line-through' : 'none' }}>{c.item}</span>
                  </label>
                ))}
              </div>

              <div style={{ marginTop: 14 }}>
                {k.status === 'scheduled' && (
                  <button className="tms-btn lg" onClick={() => handleCheckin(k.id)}>
                    I Am At The Loading Site (Check-in)
                  </button>
                )}
                {k.status === 'onsite' && (
                  <button
                    className="tms-btn ok lg"
                    disabled={!allDone}
                    onClick={() => handleComplete(k.id)}
                  >
                    Sign Off & Complete {k.type}
                  </button>
                )}
                {k.status === 'done' && (
                  <div style={{ fontSize: 13, color: 'var(--tms-ok)', fontWeight: 600 }}>
                    ✓ Inspection signed off at {fmtT(k.completed_at)}
                  </div>
                )}
              </div>
            </div>
          );
        })
      ) : (
        <div className="tms-card">
          <div className="tms-empty">No field supervision tasks assigned to your queue.</div>
        </div>
      )}
    </div>
  );
};
