export const fishingNames = ['釣魚小艇', '升網漁船', '捕蟹船', '拖網船'];
const colors = ['#eda93f', '#378f95', '#5485b0', '#d96450'];
function boat(n: number) {
  const gear = [
    '<path d="M58 41Q47 0 9 8" fill="none" stroke="#795642" stroke-width="3"/><path d="M9 8v33" stroke="#415d63"/><circle cx="9" cy="43" r="5" fill="#ec6847"/><path d="M4 43h10" stroke="#fff3ce" stroke-width="3"/><rect x="22" y="31" width="13" height="18" rx="3" fill="#415d63"/>',
    '<path d="M64 40V9L22 20M22 20L5 44h34Z" fill="none" stroke="#415d63" stroke-width="3"/><path d="M5 44Q22 64 39 44Z" fill="#6b9990" stroke="#41696b" stroke-width="2"/>',
    '<path d="M62 40L45 7L21 16v19" fill="none" stroke="#415d63" stroke-width="3"/><rect x="4" y="34" width="34" height="20" rx="6" fill="#f5bc62" stroke="#415d63" stroke-width="3"/><path d="M12 34v20m10-20v20m9-20v20M4 44h34" stroke="#415d63" stroke-width="2"/>',
    '<path d="M57 40L40 6h-5l7 34M36 6L5 46m31-40L25 46" fill="none" stroke="#415d63" stroke-width="3"/><path d="M3 44q-4 19 24 10l-2-12Z" fill="#66928b"/><circle cx="50" cy="35" r="8" fill="#edb451"/>',
  ][n];
  const passenger = n ? '<path d="M69 39V18h24l6 21Z" fill="#fff3cf"/><path d="M66 15h29v5H66Z" fill="#b66342"/><path d="M73 23h9v10h-9zm12 0h6l3 10h-9Z" fill="#619099"/><path d="M78 15V6" stroke="#3e626a" stroke-width="3"/><path d="M79 4l11 4-11 3Z" fill="#ec9c39"/>' :
    '<path d="M56 44V30h11v14" fill="#e36933"/><circle cx="61" cy="27" r="6" fill="#d29768"/><path d="M52 24h18l-5-5h-8Z" fill="#f6c050"/>';
  return gear + passenger + '<path d="M32 38h81L96 56H40Z" fill="' + colors[n] + '"/><path d="M34 42h74" stroke="#fff2d5" stroke-width="3"/><circle cx="65" cy="47" r="5" fill="#344f56"/><circle cx="88" cy="47" r="5" fill="#344f56"/>';
}
export const fishingIcons = colors.map((_, i) => '<svg viewBox="0 0 116 64" aria-hidden="true">' + boat(i) + '</svg>');
const fish = '<path d="M0 1l-15-11v22L0 5Q24 22 40 2Q20-17 0 1" fill="#eb9454"/><circle cx="30" cy="0" r="2.7" fill="#315666"/>';
export const fishingArt = '<svg viewBox="0 0 560 330" aria-hidden="true"><rect width="560" height="330" fill="#d1e6de"/><circle cx="465" cy="63" r="32" fill="#f9da95"/><path d="M0 145Q90 70 197 149Q320 65 560 140V230H0Z" fill="#93b8a0"/><path d="M0 149H560V330H0Z" fill="#85c8c7"/><path d="M25 210h82m334 59h91M40 287h58m337-101h74M167 276h92m37-15h84" stroke="#cff1e4" stroke-linecap="round" stroke-width="6"/><g class="fishing-boat"><g transform="translate(55 12) scale(4.1)">' + boat(3) + '</g></g><g transform="translate(155 218) scale(1.25)">' + fish + '</g><g transform="translate(305 292)">' + fish + '</g><g transform="translate(379 281) scale(.78)">' + fish + '</g></svg>';
