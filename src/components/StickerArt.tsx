import React from 'react';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

const ink = '#423353', cream = '#fff3ce', gold = '#ffce48', coral = '#ff785f', pink = '#ff9bc1';
const mint = '#64dcbc', blue = '#76cbff', lilac = '#af97ff', orange = '#ffac54';
const oval = 'M50 25C10 25 2 83 50 83S90 25 50 25Z';
const star = 'M50 10L62 34L89 39L69 58L73 85L50 73L26 85L31 58L11 39L38 34Z';
type Design = [x: number, y: number, ...layers: [string, string][]];
const art: Record<string, Design> = {
  rocket: [50,51,[gold,'M39 65Q32 78 50 93Q68 78 61 65Z'],[coral,'M36 44Q12 49 17 78L50 66L83 78Q88 50 64 44Z'],[cream,'M32 69Q18 32 50 7Q82 32 68 69Z'],[coral,'M33 28Q39 15 50 7Q61 15 67 28Z'],[blue,'M42 39a8 8 0 1 0 16 0a8 8 0 1 0-16 0']],
  moon: [39,58,[gold,'M60 10C3 7 -5 85 50 88Q80 89 90 58C52 73 31 34 60 10Z'],[orange,'M22 36a5 5 0 1 0 10 0a5 5 0 1 0-10 0M53 75a4 4 0 1 0 8 0a4 4 0 1 0-8 0'],[pink,'M73 14L78 25L89 29L78 34L73 46L68 34L57 29L68 25Z']],
  planet: [47,40,[pink,'M16 50a34 34 0 1 0 68 0a34 34 0 1 0-68 0'],[coral,'M26 26Q49 33 64 19Q45 10 26 26M43 83Q68 78 82 61Q73 86 43 83'],[gold,'M17 46C-28 99 122 54 81 34L84 43C85 52 11 74 16 55Z']],
  ufo: [50,38,[mint,'M22 54C18 5 82 5 78 54Z'],[lilac,'M10 57Q49 32 90 57C102 86 -2 86 10 57Z'],[gold,'M26 64h5v5h-5ZM48 66h5v5h-5ZM70 64h5v5h-5Z']],
  comet: [41,59,[coral,'M14 58Q31 9 92 9L59 58Z'],[gold,'M25 61L90 20L66 68Z'],[mint,'M30 69L91 33L59 77Z'],[cream,'M39 24L50 45L74 48L57 65L60 88L39 77L18 87L22 64L7 47L30 44Z']],
  cosmo: [50,52,[gold,'M50 26V10M44 11a6 6 0 1 0 12 0a6 6 0 1 0-12 0'],[blue,'M10 54a40 36 0 1 0 80 0a40 36 0 1 0-80 0'],[cream,'M24 54L25 30L41 40Q50 37 59 40L75 30L76 54Q79 76 50 77Q21 76 24 54Z'],[pink,'M11 47H6V65H15ZM89 47H94V65H85Z']],
  long: [40,33,[gold,'M57 20L76 29L63 40L77 49L62 59L75 74H48Z'],[mint,'M30 46C-4 41 18 9 47 14C78 16 50 80 88 61Q90 89 39 86L35 73Q47 45 30 46Z'],[cream,'M35 85Q43 78 45 53Q58 56 57 86Z']],
  egg: [50,40,[mint,'M21 63Q15 20 50 18Q85 20 79 63Z'],[cream,'M15 51L33 63L46 50L61 63L85 49Q85 89 50 89Q15 89 15 51ZM26 24Q38 6 63 14L57 24L45 20L37 30Z'],[pink,'M34 74a4 4 0 1 0 8 0a4 4 0 1 0-8 0M57 70h8v8h-8Z']],
  rex: [51,38,[coral,'M24 24L17 9L36 15L44 6L52 19L67 12L65 32Z'],[orange,'M25 33C29 3 92 15 88 48L57 49L74 60L55 66L61 86H24L28 74Q8 72 9 53Q29 66 25 33Z'],[cream,'M61 49L68 57L74 49L79 56L85 49ZM42 86Q40 69 54 66L61 86Z']],
  plate: [69,56,[coral,'M11 56L16 32L29 38L33 17L49 29L62 14L70 41L85 34L80 55Z'],[mint,'M8 54Q20 64 29 48Q42 30 61 44Q85 32 91 59Q91 73 72 72L70 84H56V74H42L39 84H25L24 73Z'],[gold,'M32 56l5 6l5-6M44 48l4 6l4-6']],
  horn: [50,58,[lilac,'M25 70Q-3 49 19 36Q13 12 37 23Q50 3 63 23Q90 14 81 38Q105 51 75 70Z'],[pink,oval],[cream,'M27 48L21 17L42 41ZM73 48L79 17L58 41ZM46 52L50 39L54 52Z']],
  wing: [50,41,[orange,'M44 43Q27 26 6 31L20 68L29 58L40 75H60L72 58L80 68L94 31Q70 26 56 43Z'],[coral,'M31 19L55 26Q78 40 60 67L50 87L40 67Q23 48 41 32Z'],[gold,'M37 53L63 53L50 72Z']],
  fox: [50,54,[orange,'M14 14L39 32H61L86 14L81 54L91 64L50 86L9 64L19 54Z'],[cream,'M10 64Q31 52 50 69Q69 52 90 64L50 86Z'],[coral,'M23 30L33 38L25 42ZM77 30L67 38L75 42Z']],
  bunny: [50,59,[cream,'M32 49C-3 1 42 -12 47 40H53C58 -12 103 1 68 49Q90 88 50 88Q10 88 32 49Z'],[pink,'M36 35L29 17M64 35L71 17'],[mint,'M58 77L70 70L82 80L70 88Z']],
  bear: [50,52,[orange,'M11 33a16 16 0 1 0 32 0a16 16 0 1 0-32 0M57 33a16 16 0 1 0 32 0a16 16 0 1 0-32 0'],[orange,oval],[cream,'M36 62a14 11 0 1 0 28 0a14 11 0 1 0-28 0'],[gold,'M39 24Q32 16 46 16Q50 5 58 18Q70 23 61 31H50V38Q43 39 43 30Z']],
  frog: [50,46,[mint,'M14 47Q10 16 37 23L50 30L63 23Q90 16 86 47Q103 82 50 82Q-3 82 14 47Z'],[cream,'M23 70Q50 56 77 70Q50 93 23 70Z'],[gold,'M38 29L34 10L45 18L50 7L56 18L66 10L62 29Z']],
  owl: [50,49,[lilac,'M17 13L39 29H61L83 13L81 48Q96 87 50 87Q4 87 19 48Z'],[cream,'M50 40C8 10 15 79 50 62C85 79 92 10 50 40Z'],[gold,'M44 61H56L50 69ZM34 74L40 78L46 74M54 74L60 78L66 74']],
  deer: [50,54,[orange,'M39 41L23 21V8M23 21L10 18M61 41L77 21V8M77 21L90 18M35 52Q5 58 7 34Q25 31 35 52M65 52Q95 58 93 34Q75 31 65 52'],[orange,oval],[cream,'M32 76Q50 52 68 76Q50 91 32 76Z'],[pink,'M35 31Q25 22 39 21Q47 7 51 22Q66 24 55 33Q48 45 43 34Q32 42 35 31Z']],
  book: [50,53,[lilac,'M10 22L50 30L90 22V80L50 87L10 80Z'],[cream,'M16 16Q35 12 50 24Q65 12 84 16V71Q65 68 50 78Q35 68 16 71ZM50 24V39'],[coral,'M60 19L72 16V42L66 36L60 42Z']],
  ball: [50,55,[cream,'M11 50a39 39 0 1 0 78 0a39 39 0 1 0-78 0'],[blue,'M39 13L50 30L61 13ZM12 42L27 33L20 58L12 54ZM88 42L73 33L80 58L88 54ZM24 78L39 72L43 88ZM76 78L61 72L57 88ZM50 30L62 37L58 44H42L38 37Z']],
  juice: [50,58,[mint,'M47 39L59 9H80V17H65L56 39Z'],[orange,'M21 33H79L70 87H30Z'],[cream,'M18 28H82V40H18ZM29 76H71L70 87H30Z'],[gold,'M12 29a14 14 0 1 0 28 0a14 14 0 1 0-28 0M26 16V42M13 29H39']],
  bag: [50,44,[mint,'M34 30V16Q50 3 66 16V30M11 56H89V80H11Z'],[coral,'M18 83V43Q18 20 50 20Q82 20 82 43V83Q50 92 18 83Z'],[gold,'M28 62H72V79H28ZM35 69H65M60 69V74']],
  skate: [45,47,[pink,'M18 20H58V48Q90 48 90 70H18Z'],[cream,'M15 16H60V29H15ZM13 66H92V74H13Z'],[gold,'M20 82a8 8 0 1 0 16 0a8 8 0 1 0-16 0M62 82a8 8 0 1 0 16 0a8 8 0 1 0-16 0M60 36H76L69 45H80L62 61L65 50H56Z']],
  music: [50,57,[lilac,'M12 65V49C12 1 88 1 88 49V65H78V47C78 13 22 13 22 47V65Z'],[blue,oval],[pink,'M8 48Q8 42 25 44V77Q8 79 8 73ZM92 48Q92 42 75 44V77Q92 79 92 73Z'],[gold,'M46 39a6 5 0 1 1-5-5V23L58 27V34L46 30Z']],
  gift: [50,65,[coral,'M50 34C-1 33 29 -13 50 29C71 -13 101 33 50 34Z'],[gold,'M16 39H84V85H16Z'],[coral,'M43 39H57V85H43Z'],[pink,'M9 30H91V48H9Z'],[gold,'M42 30H58V48H42Z']],
};

export function StickerArt({ id, size, shade }: { id: string; size: number; shade?: string }) {
  const [x, y, ...layers] = art[id];
  return <Svg width={size} height={size} viewBox="0 0 100 100">
    <G strokeLinejoin="round" strokeLinecap="round">
      {layers.map(([, d], i) => <Path key={i} d={d} stroke="white" strokeWidth={10} fill="white"/>)}
      {layers.map(([color, d], i) => <Path key={i} d={d} stroke={shade ?? ink} strokeWidth={2.8} fill={shade ?? color}/>)}
    </G>
    {!shade && <G>
      {[-1, 1].map(side => <G key={side}>
        <Ellipse cx={x + side * 13} cy={y + 5} rx={4} ry={2.6} fill="#ff7086"/>
        <Ellipse cx={x + side * 9} cy={y} rx={2.6} ry={3.8} fill={ink}/>
        <Circle cx={x + side * 9 - 0.6} cy={y - 1.5} r={1} fill="white"/>
      </G>)}
      <Path d={`M${x - 3} ${y + 4}q3 4 6 0`} stroke={ink} strokeWidth={2} strokeLinecap="round" fill="none"/>
      <G transform="translate(70 4) scale(.27)"><Path d={star} stroke="white" strokeWidth={8} fill={gold}/></G>
    </G>}
  </Svg>;
}
