import React, { useEffect, useId, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

const driver = Platform.OS !== 'web';
const sparkle = 'M0 -8 Q1 -1 7 0 Q1 1 0 8 Q-1 1 -7 0 Q-1 -1 0 -8';

const skies = {
  star: ['#4054ac','#748ce3','#ffc7ac'],
  dinosaur: ['#277579','#72c6b1','#ffe5a9'],
  flower: ['#885490','#ee96ac','#ffdbad'],
  heart: ['#a44275','#eb84a0','#ffccbb'],
  gem: ['#493999','#8c81e5','#aeeafa'],
  shell: ['#176ca0','#54bace','#ffdaaf'],
};

export function Sky({kind = 'star'}: {kind?: keyof typeof skies}) {
  const id = useId().replace(/\W/g, '');
  const [night,dusk,horizon] = skies[kind];
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 400 172" preserveAspectRatio="none">
      <Defs><LinearGradient id={id} x2="0%" y2="100%">
        <Stop stopColor={night}/><Stop offset=".55" stopColor={dusk}/><Stop offset="1" stopColor={horizon}/>
      </LinearGradient></Defs>
      <Rect width="400" height="172" fill={`url(#${id})`}/>
      <Path d="M-10 116 Q44 15 258 3 M220 171 Q310 99 424 90" stroke="#ffffff55" strokeDasharray="3 6" fill="none"/>
      {Array.from({length: 47}, (_, n) => <Circle key={n} cx={(n*97+8)%400} cy={(n*n*13+14)%142} r={n%3*.55+.5} fill="#fff" opacity={.45+n%4*.15}/>)}
      {[[20,67],[100,17],[143,104],[179,13],[323,15],[382,86],[30,114],[362,125]].map(([x,y]) =>
        <Path key={x} d={sparkle} transform={`translate(${x} ${y})`} fill="#fff6ae"/>)}
      <G transform="translate(35 28) rotate(-26)">
        <Circle r="13" fill="#f29b90"/><Ellipse cy="-4" rx="12" ry="9" fill="#ffd1a4"/>
        <Ellipse rx="24" ry="4" stroke="#fff1c8" strokeWidth="3" fill="none"/>
      </G>
      <Path d="M0 112 Q18 108 28 131 Q50 114 76 147 Q124 111 167 146 Q198 127 224 150 Q250 112 307 140 Q325 99 366 124 Q372 97 400 100 V172 H0Z" fill="#ffdfdc"/>
      <Path d="M0 134 Q24 124 42 152 Q69 141 85 157 Q103 141 126 152 Q159 130 193 161 Q218 146 256 165 Q286 133 317 152 Q339 123 365 144 Q380 121 400 124 V172 H0Z" fill="#fff9ee"/>
    </Svg>
  </View>;
}

export function StarBuddy({size, level = 0, reduced = true, happy = false}: {
  size: number; level?: number; reduced?: boolean; happy?: boolean;
}) {
  const id = useId().replace(/\W/g, '');
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (reduced) return;
    let open: ReturnType<typeof setTimeout>;
    const timer = setInterval(() => {
      setBlink(true);
      open = setTimeout(() => setBlink(false), 140);
    }, 3600);
    return () => { clearInterval(timer); clearTimeout(open); };
  }, [reduced]);
  return <Svg width={size} height={size} viewBox="0 0 150 150">
    <Defs><LinearGradient id={id} x2="10%" y2="100%">
      <Stop stopColor="#fffdd2"/><Stop offset=".52" stopColor="#ffdf56"/><Stop offset="1" stopColor="#ff9c3e"/>
    </LinearGradient></Defs>
    <G transform="rotate(-7 75 75)">
      {level >= 1 && <Path d="M55 74 Q17 82 4 126 Q40 112 68 134 L105 92Z" fill="#ff6869" stroke="#fff0dd" strokeWidth="4"/>}
      <Path d="M61 28 Q75 -1 90 28 L101 49 L128 54 Q151 59 134 79 L115 98 L118 122 Q120 144 97 134 L75 123 L49 135 Q28 143 32 119 L36 97 L16 77 Q-1 56 25 53 L49 49Z" fill={`url(#${id})`} stroke="#fff6d1" strokeWidth="5"/>
      <Path d="M61 46 L70 30 Q75 22 80 30 M26 63 L40 61" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none"/>
      {[55,95].map(x => <G key={x}>
        <Ellipse cx={x<75?43:107} cy="89" rx="11" ry="6" fill="#ff8b72"/>
        {happy || (blink && !reduced) ? <Path d={`M${x-6} 78 q6 -10 12 0`} stroke="#492e47" strokeWidth="4" strokeLinecap="round" fill="none"/> :
          <><Ellipse cx={x} cy="76" rx="6.5" ry="9" fill="#442c45"/><Circle cx={x-2} cy="72" r="2.6" fill="white"/><Circle cx={x+2} cy="80" r="1.3" fill="#ffdbb3"/></>}
        {level>=2 && <Circle cx={x} cy="76" r="17" stroke="#585092" strokeWidth="3" fill="none"/>}
      </G>)}
      {level>=2 && <Path d="M72 76 H78" stroke="#585092" strokeWidth="3"/>}
      <Path d="M66 86 Q75 89 84 86 C84 104 66 104 66 86" fill="#542840"/>
      <Ellipse cx="75" cy="96" rx="5" ry="3" fill="#ff8891"/>
      <Path d="M57 111 Q74 100 74 111 Q71 122 57 111 M76 111 Q91 100 94 112 Q80 122 76 111" fill="#308fa6" stroke="#166983" strokeWidth="2"/>
      <Circle cx="75" cy="111" r="5" fill="#7de9d3"/>
      {level>=3 && <Path d="M58 27 L53 6 L67 15 L76 2 L86 15 L99 6 L94 27Z" fill="#f58bac" stroke="white" strokeWidth="3"/>}
    </G>
  </Svg>;
}

export function Floating({children, reduced, jump}: {children: React.ReactNode; reduced: boolean; jump: number}) {
  const [lift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const move = (toValue: number, duration: number) => Animated.timing(lift, {toValue, duration, useNativeDriver: driver, isInteraction: false});
    const idle = Animated.loop(Animated.sequence([move(-5,1450),move(0,1450)]));
    const bounce = Animated.sequence([move(4,80),move(-15,155),move(0,220)]);
    if (jump) bounce.start(({finished}) => { if (finished) idle.start(); });
    else idle.start();
    return () => { bounce.stop(); idle.stop(); lift.setValue(0); };
  }, [lift, reduced, jump]);
  return <Animated.View style={{transform: [{translateY:lift}]}}>{children}</Animated.View>;
}

export function Burst({hearts = false}: {hearts?: boolean}) {
  const [time] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const run = Animated.timing(time, {toValue:1, duration:950, useNativeDriver:driver});
    run.start();
    return () => run.stop();
  }, [time]);
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center'}]}>
    {Array.from({length: hearts ? 5 : 22}, (_, i) => {
      const angle = i * 2.4;
      const radius = hearts ? 68 : 70 + i%4*24;
      const color = ['#ff7290','#ffbf38','#6e67ec','#24c5af','#ff844a'][i%5];
      return <Animated.View key={i} style={{position:'absolute',opacity:time.interpolate({inputRange:[0,.62,1],outputRange:[1,1,0]}),transform:[
        {translateX:Animated.multiply(time,Math.cos(angle)*radius)},
        {translateY:time.interpolate({inputRange:[0,.6,1],outputRange:[0, hearts ? -44 : Math.sin(angle)*60-45, hearts ? -72 : Math.sin(angle)*80+25]})},
        {rotate:time.interpolate({inputRange:[0,1],outputRange:['0deg',hearts?'16deg':`${i*50}deg`]})},
      ]}}>
        <Svg width="18" height="18" viewBox="-10 -10 20 20">
          <Path d={hearts?'M0 9 C-19 -4 -5 -13 0 -5 C6 -14 18 -3 0 9': i%2?sparkle:'M-3 -6 H3 V6 H-3Z'} fill={hearts?'#ff6184':color} stroke="white" strokeWidth="1"/>
        </Svg>
      </Animated.View>;
    })}
  </View>;
}
