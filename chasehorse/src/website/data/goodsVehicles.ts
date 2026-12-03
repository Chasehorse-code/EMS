// ============================================================================
// Goods vehicle types in India, from public/India_Goods_Vehicle_Types_Guide.xlsx
// (sheet "Goods Vehicle Types" and "Key Selection Factors").
// Used by the Book Truck form. To change the list, edit it here.
// ============================================================================

export interface GoodsVehicle {
  /** Stored with the booking, e.g. "32 ft Multi-Axle (MXL)". Keep these unique. */
  name: string;
  category: string;
  models?: string;
  wheels: string;
  /** Cargo body size, L × W × H. */
  size: string;
  payload: string;
  uses: string;
}

export const VEHICLE_CATEGORIES = [
  'Small & Light Commercial Vehicles',
  'Intermediate & Medium Commercial Vehicles',
  'Heavy Commercial Vehicles & Multi-Axle Trucks',
  'Closed Containers & Articulated Trailers',
] as const;

const [SMALL, MEDIUM, HEAVY, CONTAINER] = VEHICLE_CATEGORIES;

export const GOODS_VEHICLES: GoodsVehicle[] = [
  { category: SMALL, name: 'Mini Truck', models: 'Tata Ace, Mahindra Jeeto, Maruti Super Carry', wheels: '4', size: '7 × 4.5 × 4.8 ft', payload: '750 kg – 1 tonne', uses: 'E-commerce, parcels, local grocery restocking' },
  { category: SMALL, name: 'Pickup Truck', models: 'Mahindra Bolero Pickup, Ashok Leyland Dost, Tata Intra', wheels: '4', size: '8–9.5 × 5–5.5 × 5 ft', payload: '1.2 – 1.7 tonnes', uses: 'Hardware, tiles, cement bags, local shifting' },
  { category: SMALL, name: 'Small LCV', models: 'Tata 407', wheels: '6', size: '9–10 × 5.5–6 × 5 ft', payload: '2.2 – 3 tonnes', uses: '1–2 BHK shifting, FMCG distribution' },
  { category: SMALL, name: '14 ft LCV', models: 'Eicher Pro 2049, Tata 709', wheels: '6', size: '14 × 6 × 6.5 ft', payload: '3.5 – 4 tonnes', uses: 'Office furniture, part-load intercity freight' },
  { category: MEDIUM, name: '17 ft Truck', models: 'Eicher 17 ft, Tata 909', wheels: '6', size: '17 × 6–7 × 7 ft', payload: '5 – 5.5 tonnes', uses: '3 BHK shifting, textiles, light industrial goods' },
  { category: MEDIUM, name: '19–20 ft Truck', models: 'Eicher 19 ft, Tata 1109', wheels: '6', size: '19–20 × 7–7.5 × 7 ft', payload: '7 – 9 tonnes', uses: 'Agricultural produce, bulk cartons, regional full loads' },
  { category: MEDIUM, name: '22–24 ft Truck', models: 'Tata 1512, BharatBenz 1617R', wheels: '6', size: '22–24 × 7.5–8 × 7–8 ft', payload: '9 – 12 tonnes', uses: 'Factory goods, full-load wholesale consignments' },
  { category: HEAVY, name: '10-Wheeler (Taurus)', wheels: '10', size: '21–24 × 7.2–8 × 7 ft', payload: '15 – 16 tonnes', uses: 'Steel, cement, grain, construction material' },
  { category: HEAVY, name: '12-Wheeler', wheels: '12', size: '24 × 7.3–8 × 7 ft', payload: '20 – 21 tonnes', uses: 'Dense industrial goods, heavy bulk cargo' },
  { category: HEAVY, name: '14-Wheeler', wheels: '14', size: '24–28 × 7.8–8 × 7 ft', payload: '24 – 25 tonnes', uses: 'Heavy minerals, steel coils, bulk cement' },
  { category: HEAVY, name: '16-Wheeler', wheels: '16', size: '28–30 × 8 × 7 ft', payload: '30 – 35 tonnes', uses: 'Heavy infrastructure materials, long-haul bulk' },
  { category: CONTAINER, name: '20 ft Closed Container', wheels: '6', size: '20 × 8 × 8 ft', payload: '6.5 – 7 tonnes', uses: 'FMCG, electronics, retail inventory' },
  { category: CONTAINER, name: '32 ft Single Axle (SXL)', wheels: '6 or 10', size: '32 × 8 × 8 ft', payload: '7 – 9 tonnes', uses: 'Light but bulky goods (foam, pipes, e-commerce, appliances)' },
  { category: CONTAINER, name: '32 ft Multi-Axle (MXL)', wheels: '10 or 14', size: '32 × 8 × 8 ft', payload: '14 – 18 tonnes', uses: 'Heavy automotive parts, packaged industrial goods' },
  { category: CONTAINER, name: '40 ft Flatbed / Container Trailer', wheels: '18 – 22', size: '40 × 8 × 8–8.5 ft', payload: '25 – 32 tonnes', uses: 'ISO shipping containers, export/import cargo, machinery' },
];

/** Names in display order: the Book Truck form's vehicle options. */
export const GOODS_VEHICLE_NAMES = GOODS_VEHICLES.map((v) => v.name);

export const vehicleByName = (name: string) => GOODS_VEHICLES.find((v) => v.name === name);

/** "Key Selection Factors" sheet: shown as tips beside the vehicle picker. */
export const VEHICLE_SELECTION_TIPS: { title: string; text: string }[] = [
  {
    title: 'Weight vs. volume',
    text: 'Dense items like cement or steel hit the weight limit first and need multi-axle trucks (10 to 16 wheelers). Bulky, light goods like packaging or appliances run out of floor space first, so a 32 ft SXL container is more economical.',
  },
  {
    title: 'Permissible passing weight',
    text: "The legal payload depends on the vehicle's Registration Certificate (RC) and unladen (tare) weight. Exceeding MoRTH axle-load limits brings heavy penalties.",
  },
  {
    title: 'Open vs. closed body',
    text: 'Open-body trucks allow crane loading from the top and sides for construction material or machinery. Closed containers are needed for weather-sensitive freight.',
  },
];

/** The source spreadsheet, served from /public for download. */
export const VEHICLE_GUIDE_URL = '/India_Goods_Vehicle_Types_Guide.xlsx';
