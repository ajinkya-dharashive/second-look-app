/** Words for the Help, Privacy and About pages, kept apart from the screens so they are easy to read and check. */

/** Set these before the app goes to a store: both stores ask for a support address and a public privacy policy link. */
export const SUPPORT_EMAIL = '';
export const PRIVACY_POLICY_URL = '';

export interface Faq {
  question: string;
  answer: string;
}

export const FAQ: readonly Faq[] = [
  {
    question: 'What do I need to scan my car?',
    answer:
      'A small OBD2 adapter, plugged into the car\'s diagnostic port. It is usually under the dashboard on the driver\'s side, near your knees. Turn the ignition on, then tap Start vehicle scan on Home. Second Look works with Wi-Fi scanners and with Bluetooth scanners of the newer kind, often labelled BLE or Bluetooth 4.0 on the box.',
  },
  {
    question: 'My adapter is not in the list, or the scan fails',
    answer:
      'Check that the adapter is plugged in and its light is on, and that the ignition is on. Unplug it, plug it back in and try again. Some cheap scanners use an older kind of Bluetooth that Second Look cannot connect to. Choose one labelled BLE or Bluetooth 4.0, or a Wi-Fi one.',
  },
  {
    question: 'How do I use a Wi-Fi adapter?',
    answer:
      'Join the adapter\'s Wi-Fi network in your phone\'s settings first, then choose Wi-Fi on Home. The adapter has no internet, so on Android the phone may switch to mobile data and the connection can fail. If it does, turn mobile data off while you scan.',
  },
  {
    question: 'What does the health score mean?',
    answer:
      'It is an estimate from the fault codes found. A serious code keeps the score at 40 or lower, and a moderate one at 80 or lower. It is a guide, not a diagnosis, and no code does not always mean no problem.',
  },
  {
    question: 'Is it safe to clear the codes?',
    answer:
      'Clearing turns the check-engine light off and erases the saved snapshot the car took when the problem happened. If the problem is still there, the light comes back. It also restarts the car\'s own health tests, so you may not pass a PUC test straight away. Only clear codes after the problem is fixed.',
  },
  {
    question: 'What are "possible problems building up"?',
    answer:
      'The car noticed something once but has not confirmed it, so there is no warning light yet. If it happens again, it becomes a real code. They do not change your health score.',
  },
  {
    question: 'How do reminders work?',
    answer:
      'PUC, insurance and service dates send a notification 15 days before they are due. A service due by distance shows on Home 500 km before, because a distance cannot be scheduled. Keep your odometer up to date in Vehicle details.',
  },
  {
    question: 'Does it work without internet?',
    answer:
      'Yes. Scanning, history, the service log and the code library all work offline. The AI assistant needs a one-time download of its model. After that it answers on your phone with no internet.',
  },
  {
    question: 'Which AI model should I choose?',
    answer:
      'The one marked Recommended suits your phone. A smaller model is faster and uses less memory but answers less well; the biggest answers best but is slower and needs a phone with plenty of memory. Only one is kept on your phone. To switch, delete it in Settings, Manage AI, and choose another.',
  },
  {
    question: 'Why can the AI assistant be wrong?',
    answer:
      'It is a small model that runs on your phone, so it is fast and private, but it makes mistakes. Use it to understand a code, and have serious faults checked by a mechanic.',
  },
  {
    question: 'How do I move to a new phone?',
    answer:
      'Open Settings, then Backup and restore, and save a backup file. Move it to the new phone and restore it there. Your vehicles, scans, service log, documents and photos come with it. The AI model does not; download it again.',
  },
];

export interface Term {
  /** The plain words the app uses. */
  plain: string;
  /** The standard name a mechanic or a scan tool uses. */
  standard: string;
  /** What it is, in one sentence. */
  meaning: string;
}

/** The app says things in plain words and shows the standard name beside them. This explains each pair. */
export const GLOSSARY: readonly Term[] = [
  { plain: 'Check-engine light', standard: 'MIL (malfunction indicator lamp)', meaning: 'The engine-shaped warning light on your dashboard.' },
  { plain: 'Problem the car has saved', standard: 'Stored DTC (diagnostic trouble code)', meaning: 'A short code, such as P0171, that the car keeps when it confirms a problem.' },
  { plain: 'Possible problem', standard: 'Pending DTC', meaning: 'The car noticed something once but has not confirmed it yet.' },
  { plain: 'Problem that stays until fixed', standard: 'Permanent DTC', meaning: 'It stays on the car\'s list until the car checks and sees the repair worked. Erasing codes does not remove it.' },
  { plain: 'What the car recorded at that moment', standard: 'Freeze frame', meaning: 'The engine readings the car saved when it stored a problem.' },
  { plain: 'The car\'s own health tests', standard: 'Readiness monitors', meaning: 'Checks the car runs by itself while you drive. They need to be finished before a PUC test.' },
  { plain: 'Fuel mixture correction', standard: 'Fuel trim (short term and long term)', meaning: 'How much the engine adds or cuts fuel to keep the mix right. A big number can point to a leak or a dirty sensor.' },
  { plain: 'Exhaust cleaner', standard: 'Catalytic converter (catalyst)', meaning: 'The part that cleans the exhaust gases.' },
  { plain: 'Exhaust sensor', standard: 'Oxygen (O2) sensor', meaning: 'Measures what is left in the exhaust so the engine can set the fuel mix.' },
  { plain: 'Car computer', standard: 'Control unit (ECU)', meaning: 'A small computer that runs one part of the car, such as the engine, brakes or airbags.' },
  { plain: 'Sensor readings', standard: 'Live data (PIDs)', meaning: 'Numbers the car reports right now, such as engine temperature and speed.' },
  { plain: 'Chassis number', standard: 'VIN (vehicle identification number)', meaning: 'The 17-character number that identifies your car.' },
  { plain: 'Car software number', standard: 'Calibration ID', meaning: 'Identifies the version of the engine computer\'s software.' },
];

export interface InfoSection {
  heading: string;
  /** One short paragraph or bullet per entry. */
  lines: readonly string[];
}

export const PRIVACY: readonly InfoSection[] = [
  {
    heading: 'What stays on your phone',
    lines: [
      'Your vehicles, including number plate and odometer, your scans, service log, documents and bill photos, your name and email, and your saved AI chats.',
      'There is no account, no advertising, no analytics and no tracking. We do not have a server that receives your data.',
    ],
  },
  {
    heading: 'What leaves your phone, only when you choose',
    lines: [
      'The AI model. When you tap Download model, the phone downloads one file from huggingface.co. Your questions and car data are not sent.',
      'A report or a backup file. They are created on your phone, and go only where you send them with the share sheet. A backup file also holds your name and email, so keep it private.',
      'Fines and PUC checks. These buttons copy your number plate and open a government website in your browser. Second Look does not send it.',
    ],
  },
  {
    heading: 'The AI assistant',
    lines: ['After the model is downloaded, it runs on your phone with no internet. Your chats are saved on your phone and can be deleted below.'],
  },
  {
    heading: 'What the app asks to use',
    lines: [
      'Bluetooth, to find and talk to your OBD2 adapter.',
      'Camera and photos, only when you add a picture of a bill or document.',
      'Notifications, only for the reminders you set.',
      'Android 11 and older ask for location because Android requires it for Bluetooth scanning. Second Look never reads your location.',
    ],
  },
];

export interface Licence {
  name: string;
  use: string;
  licence: string;
}

/** Credits for what ships inside the app. Check each licence's current wording before a store release. */
export const LICENCES: readonly Licence[] = [
  { name: 'OBDex', use: 'Fault code descriptions', licence: 'CC0' },
  { name: 'llama.cpp and llama.rn', use: 'Runs the AI model on the phone', licence: 'MIT' },
  { name: 'Gemma 3 1B', use: 'AI model (your choice of three)', licence: 'Gemma Terms of Use' },
  { name: 'Qwen 2.5 0.5B and 1.5B', use: 'AI models (your choice of three)', licence: 'Apache 2.0' },
  { name: 'Manrope and DM Mono', use: 'Typefaces', licence: 'SIL Open Font License' },
  { name: 'React Native and Expo', use: 'App framework', licence: 'MIT' },
];

/** An email draft to support with the app version and phone model filled in, and nothing personal. */
export function supportMailto(address: string, appVersion: string, device: string): string | null {
  if (!address.trim()) return null;
  const subject = encodeURIComponent('Second Look support');
  const body = encodeURIComponent(`\n\n---\nSecond Look ${appVersion}\n${device}`);
  return `mailto:${address.trim()}?subject=${subject}&body=${body}`;
}
