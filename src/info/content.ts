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
      'A small OBD2 adapter, plugged into the car\'s diagnostic port. It is usually under the dashboard on the driver\'s side, near your knees. Turn the ignition on, then tap Start vehicle scan on Home. Second Look works with Bluetooth LE and Wi-Fi adapters.',
  },
  {
    question: 'My adapter is not in the list, or the scan fails',
    answer:
      'Check that the adapter is plugged in and its light is on, and that the ignition is on. Unplug it, plug it back in and try again. Some cheap adapters use older "Bluetooth Classic", which Second Look cannot connect to; choose a Bluetooth LE or Wi-Fi adapter instead.',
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
      'Clearing turns the check-engine light off and erases the saved snapshot the car took when the problem happened. If the problem is still there, the light comes back. It also resets the car\'s emissions readiness, so you may not pass a PUC test straight away. Only clear codes after the problem is fixed.',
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
