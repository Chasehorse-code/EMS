import { TmsProvider } from '@/context/TmsContext';
import { TmsLayout } from '@/components/tms/TmsLayout';

export function TmsPage() {
  return (
    <TmsProvider>
      <TmsLayout />
    </TmsProvider>
  );
}

export default TmsPage;
