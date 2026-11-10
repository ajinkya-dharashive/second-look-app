import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'activity'
  | 'arrow'
  | 'backup'
  | 'battery'
  | 'calendar'
  | 'file'
  | 'back'
  | 'book'
  | 'car'
  | 'check'
  | 'close'
  | 'copy'
  | 'chevron'
  | 'clock'
  | 'engine'
  | 'gauge'
  | 'history'
  | 'help'
  | 'home'
  | 'info'
  | 'lock'
  | 'scan'
  | 'search'
  | 'send'
  | 'settings'
  | 'share'
  | 'spark'
  | 'stop'
  | 'trash'
  | 'user'
  | 'warning'
  | 'wifi';

/** Icon set ported from the reference design (24x24 stroke icons). */
export function Icon({ name, size = 20, color = '#171915' }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      {paths(name, color)}
    </Svg>
  );
}

function paths(name: IconName, color: string) {
  switch (name) {
    case 'activity':
      return <Path d="M3 12h4l2.2-6 4.2 12 2.4-6H21" />;
    case 'arrow':
      return <Path d="M5 12h14M14 7l5 5-5 5" />;
    case 'back':
      return <Path d="m15 18-6-6 6-6" />;
    case 'book':
      return <Path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2zM4 20a2 2 0 0 1 2-2h13v3H6a2 2 0 0 1-2-1zM9 7h6" />;
    case 'car':
      return (
        <>
          <Path d="M5 17h14M6 17v2M18 17v2M4 13l2-5h12l2 5v4H4z" />
          <Circle cx="7" cy="14.5" r=".8" fill={color} />
          <Circle cx="17" cy="14.5" r=".8" fill={color} />
        </>
      );
    case 'check':
      return <Path d="m5 12 4 4L19 6" />;
    case 'copy':
      return (
        <>
          <Rect x={8.5} y={8.5} width={12} height={12} rx={2.5} />
          <Path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" />
        </>
      );
    case 'close':
      return <Path d="M6 6l12 12M18 6 6 18" />;
    case 'chevron':
      return <Path d="m9 18 6-6-6-6" />;
    case 'clock':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M12 7v5l3 2" />
        </>
      );
    case 'engine':
      return <Path d="M5 9h3l2-2h5l2 2h2v2h2v6h-3l-2 2H8l-2-2H3v-6h2zM10 4h5M12.5 4v3" />;
    case 'gauge':
      return (
        <>
          <Path d="M4.2 17a9 9 0 1 1 15.6 0" />
          <Path d="m12 14 4-5" />
          <Circle cx="12" cy="14" r="1.5" />
        </>
      );
    case 'help':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M9.6 9.4a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1.1 1-1.1 1.8M12 17h.01" />
        </>
      );
    case 'info':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M12 11v5M12 8h.01" />
        </>
      );
    case 'lock':
      return (
        <>
          <Rect x={5} y={11} width={14} height={9.5} rx={2.5} />
          <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </>
      );
    case 'history':
      return (
        <>
          <Path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <Path d="M3 3v5h5M12 7v5l3 2" />
        </>
      );
    case 'home':
      return <Path d="m3 11 9-7 9 7M5 10v10h14V10M9 20v-6h6v6" />;
    case 'scan':
      return <Path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4M7 12h10" />;
    case 'search':
      return (
        <>
          <Circle cx="11" cy="11" r="7" />
          <Path d="m20 20-4-4" />
        </>
      );
    case 'send':
      return <Path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />;
    case 'settings':
      return (
        <>
          <Circle cx="12" cy="12" r="3" />
          <Path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1a7 7 0 0 0-1.7-1L14.5 3h-5l-.4 3a7 7 0 0 0-1.7 1L5 6.1 3 9.5 5.1 11a7 7 0 0 0 0 2L3 14.5 5 18l2.4-1a7 7 0 0 0 1.7 1l.4 3h5l.4-3a7 7 0 0 0 1.7-1l2.4 1 2-3.5-2.1-1.5a7 7 0 0 0 .1-1Z" />
        </>
      );
    case 'share':
      return <Path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />;
    case 'spark':
      return <Path d="m13 2-1 7h6l-9 13 2-9H5z" />;
    case 'stop':
      return <Rect x={6.5} y={6.5} width={11} height={11} rx={2.5} fill={color} />;
    case 'user':
      return (
        <>
          <Circle cx="12" cy="8" r="4" />
          <Path d="M4 21c0-4 3.5-6 8-6s8 2 8 6" />
        </>
      );
    case 'trash':
      return <Path d="M4 7h16M9 7V4h6v3M6 7l1 12.2A2 2 0 0 0 9 21h6a2 2 0 0 0 2-1.8L18 7M10 11v6M14 11v6" />;
    case 'warning':
      return (
        <>
          <Path d="M12 3 2.8 20h18.4z" />
          <Path d="M12 9v5M12 17h.01" />
        </>
      );
    case 'wifi':
      return <Path d="M4 9a12 12 0 0 1 16 0M7 12a8 8 0 0 1 10 0M10 15a4 4 0 0 1 4 0M12 19h.01" />;
    case 'backup':
      return <Path d="M12 3v12M7 10l5 5 5-5M4 19h16" />;
    case 'battery':
      return (
        <>
          <Rect x={2.5} y={7} width={16} height={10} rx={2} />
          <Path d="M21.5 10.5v3M8 12h5M10.5 9.5v5" />
        </>
      );
    case 'calendar':
      return (
        <>
          <Rect x={3.5} y={5} width={17} height={15.5} rx={2.5} />
          <Path d="M3.5 10h17M8 3v4M16 3v4" />
        </>
      );
    case 'file':
      return (
        <>
          <Path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <Path d="M14 3v5h5M9 13h6M9 17h6" />
        </>
      );
  }
}

export { Rect };
