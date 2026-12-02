import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'home'
  | 'book'
  | 'manga'
  | 'comic'
  | 'user'
  | 'search'
  | 'scan'
  | 'plus'
  | 'back'
  | 'check'
  | 'more'
  | 'chevron'
  | 'download'
  | 'shuffle'
  | 'trash'
  | 'list'
  | 'close'
  | 'quote'
  | 'archive'
  | 'minus'
  | 'camera'
  | 'image'
  | 'edit';

type Props = { name: IconName; size?: number; color: string; strokeWidth?: number };

/** Icone a tratto, disegnate a mano (niente emoji né font di icone). */
export function Icon({ name, size = 22, color, strokeWidth = 1.8 }: Props) {
  const p = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {name === 'home' && <Path {...p} d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />}
      {name === 'book' && <Path {...p} d="M4 19.5V4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5 1.5 1.5 0 0 0 5.5 21H20v-3" />}
      {name === 'manga' && (
        <>
          {/* Tre volumi uguali: i primi due dritti, il terzo inclinato appoggiato a terra. */}
          {[2.2, 7.4, 12.6].map((x, i) => (
            <G key={x} transform={i === 2 ? `rotate(16 ${x} 20)` : undefined}>
              <Rect {...p} x={x} y={5} width={4.2} height={15} rx={0.9} />
              <Path {...p} d={`M${x} 8.5h4.2`} />
            </G>
          ))}
        </>
      )}
      {name === 'comic' && (
        <>
          {/* Nuvoletta da fumetto. */}
          <Path {...p} d="M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
          <Path {...p} d="M8 9h8M8 12.5h5" />
        </>
      )}
      {name === 'user' && (
        <>
          <Circle {...p} cx={12} cy={8} r={4} />
          <Path {...p} d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle {...p} cx={11} cy={11} r={7} />
          <Path {...p} d="m20 20-4-4" />
        </>
      )}
      {name === 'scan' && <Path {...p} d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 8v8M11 8v8M14 8v8M17 8v8" />}
      {name === 'plus' && <Path {...p} d="M12 5v14M5 12h14" />}
      {name === 'camera' && (
        <>
          <Path {...p} d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.8l1.6-2.5h6.2L16.7 7h2.8A1.5 1.5 0 0 1 21 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />
          <Circle {...p} cx={12} cy={13} r={3.6} />
        </>
      )}
      {name === 'image' && (
        <>
          <Rect {...p} x={3} y={4} width={18} height={16} rx={2} />
          <Circle {...p} cx={9} cy={9.5} r={1.8} />
          <Path {...p} d="m21 16-5-5-9 9" />
        </>
      )}
      {name === 'edit' && <Path {...p} d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z M13.5 6.5l4 4" />}
      {name === 'minus' && <Path {...p} d="M5 12h14" />}
      {name === 'back' && <Path {...p} d="M15 5l-7 7 7 7" />}
      {name === 'check' && <Path {...p} d="m5 12.5 4.5 4.5L19 7.5" />}
      {name === 'chevron' && <Path {...p} d="m9 5 7 7-7 7" />}
      {name === 'close' && <Path {...p} d="M6 6l12 12M18 6 6 18" />}
      {name === 'download' && <Path {...p} d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />}
      {name === 'shuffle' && <Path {...p} d="M4 7h11l-3-3M20 17H9l3 3" />}
      {name === 'trash' && <Path {...p} d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />}
      {name === 'list' && <Path {...p} d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />}
      {name === 'quote' && <Path {...p} d="M7 7h4v4c0 3-2 5-4 6M14 7h4v4c0 3-2 5-4 6" />}
      {name === 'archive' && <Path {...p} d="M3 5h18v4H3zM5 9v10h14V9M10 13h4" />}
      {name === 'more' && (
        <>
          <Circle cx={5} cy={12} r={1.8} fill={color} />
          <Circle cx={12} cy={12} r={1.8} fill={color} />
          <Circle cx={19} cy={12} r={1.8} fill={color} />
        </>
      )}
    </Svg>
  );
}
