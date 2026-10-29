export type LightColor = 'red' | 'amber' | 'green' | 'blue';
/** How to react: stop safely, get it checked soon, or just informational. */
export type LightLevel = 'stop' | 'soon' | 'info';

export interface DashboardLight {
  id: string;
  name: string;
  color: LightColor;
  level: LightLevel;
  meaning: string;
  action: string;
}

/** Common warning lights. Symbols and colors vary a little between makes, so the app says to check the owner's manual. */
export const DASHBOARD_LIGHTS: DashboardLight[] = [
  {
    id: 'check-engine',
    name: 'Check engine',
    color: 'amber',
    level: 'soon',
    meaning: 'The engine computer has stored a fault code. This is the light the scanner reads.',
    action: 'Steady: get it scanned within a few days. Flashing: a misfire is damaging the catalytic converter, so reduce speed and stop driving soon.',
  },
  {
    id: 'oil-pressure',
    name: 'Oil pressure',
    color: 'red',
    level: 'stop',
    meaning: 'Engine oil pressure is too low. Running like this can destroy the engine within minutes.',
    action: 'Pull over safely and switch the engine off. Check the oil level. Do not continue driving until it is fixed.',
  },
  {
    id: 'coolant-temp',
    name: 'Coolant temperature',
    color: 'red',
    level: 'stop',
    meaning: 'The engine is overheating.',
    action: 'Pull over and switch off. Let it cool before checking coolant, and never open the radiator cap while hot.',
  },
  {
    id: 'battery',
    name: 'Battery / charging',
    color: 'red',
    level: 'soon',
    meaning: 'The charging system is not working. The battery is running down.',
    action: 'Turn off unneeded electrics and drive to a workshop. The car may stop when the battery runs out. Common causes are the alternator or belt.',
  },
  {
    id: 'brake-system',
    name: 'Brake system',
    color: 'red',
    level: 'stop',
    meaning: 'The parking brake is on, or brake fluid is low, or the brake system has a fault.',
    action: 'Release the parking brake first. If the light stays on, stop safely and do not drive. Check the brake fluid and get it inspected.',
  },
  {
    id: 'transmission-temp',
    name: 'Transmission temperature',
    color: 'red',
    level: 'stop',
    meaning: 'The automatic transmission fluid is too hot.',
    action: 'Pull over, put the car in Park or Neutral and let it cool. Heavy towing or a fluid problem is the usual cause.',
  },
  {
    id: 'airbag',
    name: 'Airbag / SRS',
    color: 'red',
    level: 'soon',
    meaning: 'A fault in the airbag or seat belt pretensioner system. The airbags may not deploy in a crash.',
    action: 'The car still drives, but have it checked promptly because your protection is reduced.',
  },
  {
    id: 'power-steering',
    name: 'Power steering',
    color: 'red',
    level: 'soon',
    meaning: 'The power steering assist has failed or is limited, so steering feels heavy.',
    action: 'You can still steer with more effort. Drive carefully to a workshop. Low fluid is a cause on hydraulic systems.',
  },
  {
    id: 'abs',
    name: 'ABS',
    color: 'amber',
    level: 'soon',
    meaning: 'The anti-lock braking system has a fault.',
    action: 'Normal braking still works but wheels can lock in a hard stop. Drive gently and get it checked.',
  },
  {
    id: 'traction',
    name: 'Traction / stability control',
    color: 'amber',
    level: 'info',
    meaning: 'Flashing: the system is actively helping grip, which is normal on slippery roads. Steady: the system is off or has a fault.',
    action: 'If it stays on steadily when you did not switch it off, have it checked. Drive more carefully until then.',
  },
  {
    id: 'tire-pressure',
    name: 'Tire pressure (TPMS)',
    color: 'amber',
    level: 'soon',
    meaning: 'One or more tires are under-inflated, or the pressure sensor has a fault.',
    action: 'Check and inflate all tires to the pressure on the door sticker. Flashing then steady usually means a sensor fault.',
  },
  {
    id: 'master-warning',
    name: 'Master warning',
    color: 'amber',
    level: 'soon',
    meaning: 'A general alert. A message on the instrument display explains what it is about.',
    action: 'Read the message on the display. Red means act now, amber means check soon.',
  },
  {
    id: 'low-fuel',
    name: 'Low fuel',
    color: 'amber',
    level: 'soon',
    meaning: 'The fuel level is low, usually with 40 to 80 km of range left.',
    action: 'Refuel soon. Running the tank dry can damage the fuel pump.',
  },
  {
    id: 'glow-plug',
    name: 'Glow plug (diesel)',
    color: 'amber',
    level: 'info',
    meaning: 'On at start-up: the diesel engine is pre-heating. Flashing while driving: an engine management fault.',
    action: 'Wait for it to go out before starting. If it flashes while driving, get the engine scanned.',
  },
  {
    id: 'dpf',
    name: 'Diesel particulate filter',
    color: 'amber',
    level: 'soon',
    meaning: 'The diesel soot filter is getting full and needs to burn off.',
    action: 'Drive at a steady speed for 15 to 20 minutes on a main road to clean it. If the light stays on, see a workshop.',
  },
  {
    id: 'washer-fluid',
    name: 'Washer fluid',
    color: 'amber',
    level: 'info',
    meaning: 'The windshield washer fluid is low.',
    action: 'Top up the washer reservoir when convenient.',
  },
  {
    id: 'service',
    name: 'Service due',
    color: 'amber',
    level: 'info',
    meaning: 'A routine service or oil change reminder.',
    action: 'Book a service. The reminder usually needs to be reset after the work is done.',
  },
  {
    id: 'seat-belt',
    name: 'Seat belt',
    color: 'red',
    level: 'info',
    meaning: 'A seat belt is not fastened.',
    action: 'Buckle up. A chime usually accompanies it.',
  },
  {
    id: 'door-open',
    name: 'Door open',
    color: 'red',
    level: 'info',
    meaning: 'A door, the trunk or the hood is not fully closed.',
    action: 'Stop and close it properly before driving.',
  },
  {
    id: 'high-beam',
    name: 'High beam',
    color: 'blue',
    level: 'info',
    meaning: 'The high beam headlights are on.',
    action: 'Switch back to low beam when other vehicles approach.',
  },
];

const hay = (l: DashboardLight) => `${l.name} ${l.meaning} ${l.action}`.toLowerCase();

export function filterLights(lights: DashboardLight[], query: string): DashboardLight[] {
  const q = query.trim().toLowerCase();
  return q ? lights.filter((l) => hay(l).includes(q)) : lights;
}
