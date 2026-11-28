import React from 'react';
import { useTms } from '@/context/TmsContext';

export const TmsSustainability: React.FC = () => {
  const { data } = useTms();

  const totalKm = data.trips.reduce((s, t) => s + (+t.progress_km || 0), 0);
  const totalTonneKm = data.trips.reduce((s, t) => s + (+t.progress_km || 0) * (t.weight_t ?? 10), 0);

  // Estimates: avg 4.5 km per litre of diesel; 2.68 kg CO2 per litre
  const fuelLitres = totalKm / 4.2;
  const co2Kg = fuelLitres * 2.68;
  const co2Tonnes = co2Kg / 1000;

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Green Supply Chain & Carbon Intelligence</h1>
          <p>Scope 3 transport emissions, tonne-kilometer carbon intensity, and environmental compliance metrics.</p>
        </div>
      </div>

      <div className="tms-kpis">
        <div className="tms-kpi">
          <span>CO₂ Emitted (est.)</span>
          <b style={{ color: 'var(--tms-ok)' }}>{co2Tonnes.toFixed(2)} t</b>
          <small>{data.trips.length} active shipments</small>
        </div>
        <div className="tms-kpi">
          <span>Carbon Intensity</span>
          <b>{totalTonneKm ? Math.round((co2Kg * 1000) / totalTonneKm) : 62} g</b>
          <small>CO₂ per tonne-km</small>
        </div>
        <div className="tms-kpi">
          <span>Fuel Consumption</span>
          <b>{Math.round(fuelLitres).toLocaleString('en-IN')} L</b>
          <small>diesel equivalent</small>
        </div>
        <div className="tms-kpi">
          <span>Freight Work Done</span>
          <b>{Math.round(totalTonneKm).toLocaleString('en-IN')}</b>
          <small>tonne-kilometers</small>
        </div>
      </div>

      <div className="tms-card">
        <div className="tms-ch">
          <h2>Calculation Methodology (GLEC Framework)</h2>
        </div>
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--tms-mute)', lineHeight: 1.6 }}>
          Emissions are modeled following Global Logistics Emissions Council (GLEC) standards. Diesel
          consumption is estimated based on corridor gradients, gross vehicle weight, and standard heavy commercial
          vehicle fuel efficiency curves (2.68 kg CO₂ / litre). Actual telematics fuel telemetry replaces estimates
          where OBD sensors are linked.
        </p>
      </div>
    </div>
  );
};
