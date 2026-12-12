export const farmNames = ['收割機', '稻穀貨車', '曳引機', '夾草機', '平板貨車'];
const wheel = (x: number, y = 47, r = 10) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#42585a"/><circle cx="${x}" cy="${y}" r="${r * 0.5}" fill="#eed09a"/>`;
const bale = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><circle r="13" fill="#f9da86" stroke="#c99449" stroke-width="1.5"/><path d="M-4 9C-17 1-5-15 5-8S5 10-2 6S-3-4 1-2" fill="none" stroke="#d59940" stroke-width="2.5" stroke-linecap="round"/></g>`;
const cab =
  '<path d="M6 43V24L13 13H33V45Z" fill="#669e8e"/><path d="M11 29L16 17H28V29Z" fill="#bfe0df"/><path d="M7 36H14" stroke="#fff2b9" stroke-width="4"/><path d="M6 43H94" stroke="#587575" stroke-width="6"/>';
const bodies = [
  `<rect x="12" y="35" width="55" height="22" rx="11" fill="#465d60"/>${[23, 39, 55].map((x) => wheel(x, 46, 8)).join('')}
  <path d="M9 37V15H39V8H60L65 37Z" fill="#e67555"/><path d="M12 18H36V31H12Z" fill="#ffe8c0"/><path d="M43 12H57L60 28H43Z" fill="#aed7d5"/>
  <path d="M40 6H62M30 14V6H4V12" fill="none" stroke="#ffedc8" stroke-width="5"/><path d="M62 39L93 54H65Z" fill="#ca573e"/>
  <g stroke="#526760" fill="none"><circle cx="80" cy="37" r="12" stroke-width="4"/><path d="M80 24V50M69 31L91 43M69 43L91 31" stroke-width="2"/></g>`,
  `${cab}<path d="M38 24Q62 2 93 24" fill="#efbc4c"/><path d="M36 20H96V40H41Z" fill="#ae785d"/><path d="M49 24V37M65 24V37M81 24V37" stroke="#e4b982" stroke-width="4"/>${
    wheel(21)
  }${wheel(70)}`,
  `<path d="M9 42V23Q22 6 36 21L43 39H52V9H73L78 23H95V44Z" fill="#79a655"/><rect x="52" y="12" width="17" height="18" fill="#b8dbd6"/><path d="M46 8H76" stroke="#fff2d4" stroke-width="6"/><rect x="6" y="12" width="35" height="33" rx="8" fill="#e99447"/>${
    bale(23, 28)
  }${wheel(20, 48, 8)}${wheel(56, 42, 16)}${wheel(88, 48, 9)}`,
  `<path d="M9 42V21H21V7H48L53 32H57L63 42Z" fill="#e8aa47"/><path d="M25 11H45L50 29H25Z" fill="#5b7879"/><path d="M32 12V28M40 12V28" stroke="#b3d3cd" stroke-width="4"/>${
    wheel(19)
  }${wheel(49)}${bale(79, 32)}<path d="M91 42C62 54 59 16 89 21" stroke="#50867f" stroke-width="5" fill="none"/>`,
  `${cab}${bale(49, 26)}${bale(79, 26)}<path d="M34 40H97" stroke="#cd9565" stroke-width="5"/>${wheel(20)}${wheel(62)}${wheel(84)}`,
];
export const farmIcons = bodies.map((body) => `<svg viewBox="0 0 100 64" aria-hidden="true">${body}</svg>`);
export const farmArt = `<svg viewBox="0 0 560 330" aria-hidden="true">
<rect width="560" height="330" fill="#daebdf"/><circle cx="441" cy="64" r="35" fill="#ffedaf"/>
<path d="M0 160Q75 35 231 109Q379 13 560 132V300H0Z" fill="#abc994"/>
<path d="M360 119V71L410 44L456 73V119Z" fill="#fff0cf"/><path d="M346 78L406 35L466 78Z" fill="#c87053"/><path d="M394 118V90H425V118" fill="#729891"/>
<path d="M0 142L560 105V330H0Z" fill="#edc16a"/><path d="M0 179L560 135M0 212L560 164M0 253L560 200" stroke="#ffde88" stroke-width="18"/>
<path d="M0 294L560 239V330H0Z" fill="#d5a569"/>
<g transform="translate(40 78) scale(3.55)">${bodies[0]}</g>
<g transform="translate(390 135) scale(2.65)">${bale(23, 26)}${bale(46, 40)}</g>
</svg>`;
