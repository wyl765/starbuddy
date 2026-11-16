import React from 'react';
import { Platform } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { CollectionTheme } from '../types';

const decorative = Platform.select({ web: { 'aria-hidden': true }, default: { accessible: false } });

function Face({ x = 50, y = 55 }: { x?: number; y?: number }) {
  return <G>
    <Ellipse cx={x - 17} cy={y + 8} rx="7" ry="4" fill="#EAA2A1" opacity=".65" />
    <Ellipse cx={x + 17} cy={y + 8} rx="7" ry="4" fill="#EAA2A1" opacity=".65" />
    <Ellipse cx={x - 11} cy={y} rx="2.5" ry="3.5" fill="#4F4650" />
    <Ellipse cx={x + 11} cy={y} rx="2.5" ry="3.5" fill="#4F4650" />
    <Path d={`M${x - 5} ${y + 9} Q${x} ${y + 16} ${x + 5} ${y + 9}`} stroke="#4F4650" strokeWidth="2.5" strokeLinecap="round" fill="none" />
  </G>;
}

export function StarShape() {
  return <G>
    <Path d="M50 7C55 7 60 29 65 33C70 37 93 35 94 41C96 47 78 60 77 66C76 72 83 92 78 95C72 98 56 84 50 84C44 84 27 98 22 94C17 91 25 72 23 66C22 60 4 47 6 41C8 35 30 37 35 33C40 29 45 7 50 7Z" fill="#FFD978" stroke="#E9B953" strokeWidth="2" />
    <Path d="M38 35L47 17" stroke="#FFF0BB" strokeWidth="5" strokeLinecap="round" />
    <Face />
  </G>;
}

function DinosaurShape() {
  return <G>
    <Path d="M31 42L24 33L39 32L35 20L49 24L52 11L64 24" fill="#529C84" stroke="#529C84" strokeWidth="3" strokeLinejoin="round" />
    <Path d="M31 49C25 67 22 74 11 68C11 83 26 87 34 81L37 92L50 92L54 83L67 92L80 89L77 74C95 67 96 52 82 46L84 37C83 10 43 9 37 29Z" fill="#9AD1B1" stroke="#5DA889" strokeWidth="2" strokeLinejoin="round" />
    <Ellipse cx="56" cy="74" rx="16" ry="13" fill="#D9EDD1" />
    <Path d="M28 59Q20 52 18 44M78 65Q89 68 92 60" stroke="#5DA889" strokeWidth="4" strokeLinecap="round" fill="none" />
    <Face x={61} y={43} />
  </G>;
}

export function TokenShape({ kind }: { kind: CollectionTheme }): React.ReactElement {
  switch (kind) {
    case 'star': return <StarShape />;
    case 'dinosaur': return <G><Circle cx="50" cy="50" r="48" fill="white" stroke="#C6DDCD" strokeWidth="2" /><G transform="translate(7 3) scale(.87)"><DinosaurShape /></G></G>;
    case 'heart': return <G>
      <Path d="M50 91C38 82 7 60 7 34C7 9 37 3 50 24C63 3 93 9 93 34C93 60 62 82 50 91Z" fill="#F3A8C1" stroke="#D87A9B" strokeWidth="2" />
      <Path d="M19 34Q18 20 30 20" fill="none" stroke="#FFE2ED" strokeWidth="5" strokeLinecap="round" />
      <Face y={48} />
    </G>;
    case 'gem': return <G>
      <Path d="M29 10L72 10L94 37L52 94Q50 97 48 94L6 37Z" fill="#A6C5F0" stroke="#6C93C9" strokeWidth="2" strokeLinejoin="round" />
      <Path d="M29 10L36 37L64 37L72 10M6 37L94 37M36 37L50 95L64 37" fill="#CDE2FF" stroke="#83A9DC" strokeWidth="2" strokeLinejoin="round" />
      <Path d="M36 16L47 16" stroke="white" strokeWidth="4" strokeLinecap="round" />
      <Face y={49} />
    </G>;
    case 'shell': return <G>
      <Path d="M34 91L19 91Q14 88 20 77C-1 67 5 40 19 41C10 18 31 9 39 24C40 2 61 2 62 24C73 8 91 20 81 41C98 39 101 67 80 77Q87 91 77 92Z" fill="#F8D8B8" stroke="#D7A67C" strokeWidth="2" strokeLinejoin="round" />
      <Path d="M19 44L37 72M39 27L44 67M61 27L56 67M81 44L63 72" stroke="#E8BC92" strokeWidth="3" strokeLinecap="round" />
      <Ellipse cx="50" cy="77" rx="21" ry="17" fill="#FFF2E2" />
      <G transform="translate(15 21) scale(.7)"><Face y={60} /></G>
    </G>;
    case 'flower': return <G>
      <Path d="M51 67L48 96M48 89Q17 93 24 74Q42 70 49 87M50 81Q78 87 80 67Q58 65 50 81" stroke="#71A888" strokeWidth="3" fill="#A8D0A0" strokeLinecap="round" />
      {[0, 72, 144, 216, 288].map((rotation) => <Ellipse key={rotation} cx="50" cy="24" rx="17" ry="20" fill="#EF9DAE" stroke="#DF8098" strokeWidth="1.5" transform={`rotate(${rotation} 50 45)`} />)}
      <Circle cx="50" cy="45" r="19" fill="#FFE6A0" />
      <G transform="translate(15 12) scale(.7)"><Face x={50} y={45} /></G>
    </G>;
  }
}

export function Collectible({ kind, size = 28 }: { kind: CollectionTheme; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 100 100" {...decorative}><TokenShape kind={kind} /></Svg>;
}

export function CompanionArt({ kind, size = 80 }: { kind: CollectionTheme; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 120 120" {...decorative}>
    <Ellipse cx="60" cy="110" rx="36" ry="5" fill="#D5CBE8" opacity=".45" />
    <G transform="translate(10 8)">
      {kind === 'dinosaur' ? <DinosaurShape /> : <TokenShape kind={kind} />}
    </G>
  </Svg>;
}

export function CollectionScene({ kind, balance, size = 260 }: { kind: CollectionTheme; balance: number; size?: number }) {
  const count = Math.min(12, Math.max(0, balance));
  return <Svg width={size} height={size * 0.62} viewBox="0 0 260 162" {...decorative}>
    <Ellipse cx="130" cy="151" rx="104" ry="7" fill="#C7BEDD" opacity=".22" />
    {kind === 'star' ? <>
      <Rect x="46" y="20" width="168" height="124" rx="29" fill="#FFFFFF" fillOpacity=".7" stroke="#D8B878" strokeWidth="3" />
      <Rect x="53" y="12" width="154" height="20" rx="9" fill="#E7C591" stroke="#D8B878" strokeWidth="2" />
      <Path d="M62 47L62 106" stroke="white" strokeWidth="7" strokeLinecap="round" />
    </> : kind === 'flower' ? <>
      <Path d="M64 98C46 8 214 8 196 98" fill="none" stroke="#CFA776" strokeWidth="8" />
      <Path d="M35 77L51 139Q130 155 209 139L225 77Z" fill="#F4DBB3" stroke="#D4B28C" strokeWidth="3" />
      <Path d="M44 101L215 101M48 120L211 120M73 82L82 144M113 82L115 149M153 82L151 149M193 82L184 144" stroke="#DEBF97" strokeWidth="3" />
    </> : kind === 'heart' ? <>
      <Rect x="36" y="24" width="188" height="120" rx="26" fill="#FFF9FB" stroke="#DFA4BA" strokeWidth="3" />
      <Path d="M36 91Q130 113 224 91L224 120Q224 144 200 144L60 144Q36 144 36 120Z" fill="#F7CCDC" stroke="#DFA4BA" strokeWidth="3" />
      <Path d="M130 135C125 132 111 122 115 116C119 110 127 113 130 117C133 113 141 110 145 116C149 122 135 132 130 135Z" fill="#D67D9E" />
    </> : kind === 'gem' ? <>
      <Path d="M35 73L35 52Q35 20 67 20L193 20Q225 20 225 52L225 73Z" fill="#E6EFFC" stroke="#90AACB" strokeWidth="3" />
      <Rect x="35" y="70" width="190" height="74" rx="12" fill="#ABC6EA" stroke="#7C9AC4" strokeWidth="3" />
      <Path d="M58 72L58 142M202 72L202 142M36 91L224 91" stroke="#D9E7F9" strokeWidth="6" />
      <Rect x="119" y="113" width="22" height="24" rx="5" fill="#FFE6A1" stroke="#D2B26A" strokeWidth="2" />
    </> : kind === 'shell' ? <>
      <Rect x="33" y="22" width="194" height="122" rx="27" fill="#FFF9EE" stroke="#DAB792" strokeWidth="3" />
      <Path d="M33 109Q57 96 81 109T129 109T177 109T227 109L227 117Q227 144 200 144L60 144Q33 144 33 117Z" fill="#B8DCD7" />
      <Path d="M39 120Q57 110 81 121T129 121T177 121T221 120" fill="none" stroke="#EEF9F2" strokeWidth="3" />
      <Circle cx="56" cy="134" r="3" fill="#D9AC82" /><Circle cx="204" cy="133" r="3" fill="#D9AC82" />
    </> : <>
      <Rect x="22" y="14" width="216" height="130" rx="12" fill="#FFFDF6" stroke="#AAC7B6" strokeWidth="3" />
      <Path d="M130 17L130 142M34 9L34 24M34 47L34 61M34 85L34 99M34 123L34 137" stroke="#C3CEB5" strokeWidth="3" strokeLinecap="round" />
      {Array.from({ length: 12 }, (_, i) => <Rect key={i} x={46 + (i % 4) * 43} y={29 + Math.floor(i / 4) * 34} width="32" height="28" rx="6" fill="#F0F4E9" />)}
    </>}
    {Array.from({ length: count }, (_, i) => <G key={i} transform={`translate(${kind === 'dinosaur' ? 45 + (i % 4) * 43 : 61 + (i % 4) * 35} ${kind === 'dinosaur' ? 25 + Math.floor(i / 4) * 34 : 101 - Math.floor(i / 4) * 33}) scale(.32)`}><TokenShape kind={kind} /></G>)}
  </Svg>;
}
