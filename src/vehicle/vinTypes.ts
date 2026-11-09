export interface VinInfo {
  vin: string;
  valid: boolean;
  year: number | null;
  make: string | null;
  country: string | null;
  plant?: string | null;
  source: 'offline' | 'online';
}
