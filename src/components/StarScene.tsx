import React from 'react';
import { t } from '../i18n';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

export function StarScene({ size = 250 }: { size?: number }) {
  return <Svg width={size} height={size * 0.8} viewBox="0 0 300 240" accessibilityLabel={t('一颗微笑的小星星坐在云朵上', 'A smiling little star sitting on a cloud')}>
    <Ellipse cx="151" cy="210" rx="100" ry="12" fill="#D9D0F5" opacity=".45" />
    <Circle cx="156" cy="113" r="85" fill="#E4DDF8" opacity=".65" />
    <Circle cx="156" cy="113" r="67" fill="#EEE8FD" opacity=".75" />
    <Path d="M37 139C10 84 78 30 134 30M203 34C275 48 299 110 259 156" stroke="#C9BBEC" strokeDasharray="4 7" strokeWidth="1.5" fill="none" />
    <Path d="M66 183C48 178 44 153 65 144C65 118 109 116 118 139C143 132 159 158 145 179Z" fill="#fff" opacity=".85" />
    <Path d="M154 186C133 176 141 153 160 152C169 124 211 122 222 149C246 140 263 169 245 184Z" fill="#fff" opacity=".9" />
    <G transform="translate(82 48) rotate(-8 70 70)">
      <Path d="M72 2C78 1 88 34 95 39C102 45 136 43 138 51C140 60 115 79 112 88C109 97 120 127 113 132C105 139 80 119 71 119C62 119 36 138 29 132C22 126 34 97 31 88C28 79 2 61 5 52C8 43 39 44 46 39C53 34 63 2 72 2Z" fill="#EDB751" />
      <Path d="M72 0C78 0 86 31 93 36C100 41 132 39 134 47C136 55 112 74 109 83C106 92 116 122 109 127C102 132 79 113 70 113C61 113 37 132 30 126C24 120 35 92 32 83C29 74 5 56 8 48C11 40 41 41 48 36C55 31 64 0 72 0Z" fill="#FFDC7B" />
      <Path d="M49 40C56 34 63 12 68 10" stroke="#FFEAB1" strokeWidth="6" strokeLinecap="round" fill="none" />
      <Ellipse cx="49" cy="77" rx="7" ry="4" fill="#F2AF8C" opacity=".7" />
      <Ellipse cx="94" cy="77" rx="7" ry="4" fill="#F2AF8C" opacity=".7" />
      <Ellipse cx="56" cy="66" rx="3" ry="4" fill="#74563C" />
      <Path d="M85 65L91 68L85 70" stroke="#74563C" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M65 78Q72 86 79 78" stroke="#74563C" strokeWidth="2.7" strokeLinecap="round" fill="none" />
    </G>
    <Path d="M60 51L63 59L72 61L63 64L61 73L58 65L50 62L58 59Z" fill="#B5A2E3" />
    <Path d="M243 100L247 111L258 115L247 118L243 129L240 118L229 115L239 111Z" fill="#C5B3EF" />
    <Path d="M225 33L227 39L234 41L227 43L225 50L223 43L217 41L223 39Z" fill="#E8BE68" />
    <Circle cx="38" cy="109" r="3" fill="#C3B3E8" /><Circle cx="263" cy="72" r="3" fill="#D6C7EC" />
    <Rect x="94" y="185" width="72" height="9" rx="4.5" fill="#fff" opacity=".6" />
  </Svg>;
}
