import { Truck } from 'lucide-react';
import { isNativeApp, postToApp } from '@/utils/nativeApp';

/**
 * Shown on the sign-in screen only inside the ChaseHorse app: truck drivers have no account, they
 * open Driver mode and use the trip link their transporter sent them.
 */
export function AppDriverButton() {
  if (!isNativeApp()) return null;
  return (
    <button
      type="button"
      onClick={() => postToApp({ type: 'open-driver' })}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, width: '100%',
        padding: '0.85rem 1rem', marginTop: '1rem', borderRadius: 10, cursor: 'pointer',
        border: '1.5px solid #D9531E', background: '#FFF4EE', color: '#B8410F',
        fontWeight: 700, fontSize: '0.95rem',
      }}
    >
      <Truck size={18} aria-hidden />
      <span>I'm a driver: open Driver mode</span>
    </button>
  );
}
