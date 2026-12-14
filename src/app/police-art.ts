const wheels = '<circle cx="19" cy="49" r="10" fill="#526a70"/><circle cx="92" cy="49" r="10" fill="#526a70"/><circle cx="19" cy="49" r="4" fill="#becac1"/><circle cx="92" cy="49" r="4" fill="#becac1"/>';
export const patrolIcon = `<svg viewBox="0 0 116 64" aria-hidden="true"><path d="M4 27h108v22H4Z M27 8h48l20 25H18Z" fill="#eee8d5"/><path d="M33 12h18v17H26Z M56 12h16l14 17H56Z" fill="#b4d6d4"/><path d="M4 37h108" stroke="#7195a4" stroke-width="7"/><path d="M44 5h25" stroke="#d88f7d" stroke-width="7"/>${wheels}</svg>`;
export const bikeIcon = `<svg viewBox="0 0 100 70" aria-hidden="true"><g fill="#526a70"><circle cx="20" cy="53" r="12"/><circle cx="80" cy="53" r="12"/></g><path d="M20 53 45 35 66 38 80 53M48 36 41 53H20" fill="none" stroke="#9caca4" stroke-width="5"/><path d="M10 31h28v15H10Z M49 24h20v21H47Z" fill="#eee8d5"/><path d="M10 38h28M50 36h19" stroke="#7195a4" stroke-width="5"/><path d="M63 10h13l-6 19H60Z" fill="#b3d5d5"/><path d="M34 29h18" stroke="#596f76" stroke-width="7"/><circle cx="45" cy="13" r="9" fill="#eee8d5"/><path d="M44 23 37 36 53 41" fill="none" stroke="#7195a4" stroke-width="9"/><path d="M8 27v-6" stroke="#d88f7d" stroke-width="6"/></svg>`;
export const vanIcon = `<svg viewBox="0 0 116 64" aria-hidden="true"><path d="M3 9h74l12 20h23v20H3Z" fill="#627c8e"/><path d="M10 14h26v17H10Z M41 14h24v17H41Z M70 14h5l10 17H70Z" fill="#b4d6d4"/><path d="M39 12v33m29-33v33" stroke="#a5b8bd" stroke-width="2"/><path d="M56 36h8" stroke="#e6d9b3" stroke-width="3"/>${wheels}</svg>`;
export const policeArt = `<svg viewBox="0 0 560 330" aria-hidden="true">
  <rect width="560" height="330" fill="#c9e5e9"/>
  <path d="M0 109Q114 42 260 99T560 67V330H0Z" fill="#93bf97"/>
  <path d="M0 166L560 111V330H0Z" fill="#7e979b"/>
  <path d="M0 155L560 100" stroke="#ffefd0" stroke-width="12"/>
  <path d="M0 245L560 194" stroke="#fff4d0" stroke-width="6" stroke-dasharray="31 20"/>
  <path d="M56 50h165v87H56Z" fill="#fff2ce"/><path d="M42 41h194v19H42Z" fill="#68949d"/>
  <path d="M77 78h39v32H77ZM159 78h38v59h-38Z" fill="#8ac3c4"/>
  <path d="M261 50v68" stroke="#946848" stroke-width="11"/><circle cx="261" cy="52" r="33" fill="#649a76"/>
  <ellipse cx="184" cy="282" rx="163" ry="14" fill="#647f83"/>
  <ellipse cx="411" cy="177" rx="108" ry="11" fill="#647f83"/>
  ${patrolIcon.replace('<svg ', '<svg x="9" y="99" width="354" height="200" ')}
  <path d="M23 213h330" stroke="#376791" stroke-width="23"/>
  <path d="M49 226h83m136 0h31" stroke="#f7d76f" stroke-width="6"/>
  <path d="M142 116h38" stroke="#ec5d48" stroke-width="23"/><path d="M180 116h39" stroke="#3c80a6" stroke-width="23"/>
  ${bikeIcon.replace('<svg ', '<svg x="295" y="20" width="238" height="172" ')}
  <path d="M442 47h31l-14 38h-29Z" fill="#68acbd" stroke="#466b77" stroke-width="5"/>
  <path d="M381 51q2-28 21-28t22 28Z" fill="#3e6f91"/><path d="M391 58h25" stroke="#c78a5e" stroke-width="13"/>
  <path d="M421 290l20-63h12l23 63Z" fill="#eb7343"/><path d="M432 262h31M412 292h73" stroke="#fff0cf" stroke-width="12"/>
</svg>`;
