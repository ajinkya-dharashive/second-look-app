/**
 * The three checks an owner often does by registration number. None of them can be read by the app: the
 * government pages ask for a captcha, and a FASTag balance sits with the bank that issued the tag. So the app
 * only opens the official page (after copying the number) and lets the owner note what they found.
 */
export type CheckId = 'challan' | 'puc' | 'fastag';

export interface VehicleCheck {
  id: CheckId;
  title: string;
  /** Official page to open; null when there is no single reliable page. */
  url: string | null;
  action: string;
  help: string;
}

export const VEHICLE_CHECKS: readonly VehicleCheck[] = [
  {
    id: 'challan',
    title: 'Traffic fines (e-challan)',
    url: 'https://echallan.parivahan.gov.in/index/challan-services',
    action: 'Check on the government site',
    help: 'Opens the official e-challan site. Your number is copied, so paste it there.',
  },
  {
    id: 'puc',
    title: 'Pollution certificate (PUC)',
    url: 'https://puc.parivahan.gov.in/puc/',
    action: 'Check on the government site',
    help: 'Opens the official pollution-certificate site. Your number is copied, so paste it there.',
  },
  {
    id: 'fastag',
    title: 'FASTag balance',
    url: null,
    action: 'Copy my number',
    help: "The balance is held by the bank that gave you the FASTag, so check it in that bank's app or website. Your number is copied for you.",
  },
];

export const CHECKS_PRIVACY = 'These open official websites. Your number stays on your phone until you paste it there.';

export const CHALLAN_STATUS_LABEL = { none: 'No fines', pending: 'Fines pending' } as const;

/** "Last noted: ₹ 450 on 02/11/2026" or null when nothing was noted. */
export function lastNoted(value: string, checkedOn: string): string | null {
  if (!value) return null;
  return checkedOn ? `Last noted: ${value} on ${checkedOn}` : `Last noted: ${value}`;
}
