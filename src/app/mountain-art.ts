import { icons as road } from './road-vehicle-art.ts';
import { icons as traffic } from './traffic-vehicle-art.ts';
export const dozerIcon = `<svg viewBox="0 0 48 40" aria-hidden="true"><rect x="3" y="29" width="30" height="8" rx="4" fill="#536665"/><path d="M5 20h28v10H5Z M8 8h15v16H8Z" fill="#edb84f"/><path d="M11 11h9v9h-9Z" fill="#b6e0e1"/><path d="M6 6h20v4H6Z" fill="#ffda7e"/><path d="M27 29h11" stroke="#bf8d39" stroke-width="4"/><path d="M37 19h8v18h-8Z" fill="#e5ad4b"/><path d="M36 36h10" stroke="#e2dfbd" stroke-width="3"/></svg>`;
export const loaderIcon = `<svg viewBox="0 0 48 40" aria-hidden="true"><path d="M5 20h26v12H5Z M11 8h15v16H11Z" fill="#e4a54c"/><path d="M13 11h10v11H13Z" fill="#a6c8c4" stroke="#425757" stroke-width="2"/><path d="M9 7h19v4H9Z" fill="#edbd6a"/><path d="m7 25 9-9 19 4" fill="none" stroke="#e4a54c" stroke-width="4"/><path d="m33 18 3 13h10V23l-10 1" fill="#e2ae5c"/><circle cx="11" cy="31" r="7" fill="#39423e"/><circle cx="27" cy="31" r="7" fill="#39423e"/><g fill="#bcc9c7"><circle cx="11" cy="31" r="3"/><circle cx="27" cy="31" r="3"/></g></svg>`;
export const mountainIcons = [dozerIcon, loaderIcon, road.excavator, road['haul-away'].replace('#535f65', '#a49e86'), traffic.sweeper];
export const mountainArt = `<svg viewBox="0 0 560 330" aria-hidden="true">
  <rect width="560" height="330" fill="#d4e7e3"/>
  <path d="M0 187 81 49 166 145 264 26 383 168 481 65 560 156V330H0Z" fill="#759f77"/>
  <path d="m166 145 98-119 53 106-60-26Z" fill="#afc78f"/>
  <path d="M0 241 164 188 405 212 560 176V330H0Z" fill="#879996"/>
  <path d="M0 291 168 237 413 261 560 226" fill="none" stroke="#f4e9ca" stroke-width="5" stroke-dasharray="27 23"/>
  <g fill="#ab805a" stroke="#916950" stroke-width="2">
  <path d="m327 189 17-23 27 4 12 23-15 17-29-5Z"/>
  <path d="m395 197 16-20 25 3 11 22-18 15-24-5Z"/>
  <path d="m365 236 13-15 22 4 8 19-18 11-22-7Z"/>
  </g>
  <path d="M289 274q62-88 115-14l35 25H292Z" fill="#d79d60"/>
  <g transform="translate(41 137) scale(1.44)">
  <rect x="-9" y="67" width="148" height="36" rx="17" fill="#39474b"/>
  <g fill="#8c998c">
  <circle cx="14" cy="85" r="10"/>
  <circle cx="45" cy="85" r="10"/>
  <circle cx="77" cy="85" r="10"/>
  <circle cx="111" cy="85" r="10"/>
  </g>
  <path d="M0 43h130v25H0Z M12-18h68v66H12Z" fill="#ffbd32"/>
  <path d="M22-7h48v35H22Z" fill="#73b5bc"/>
  <path d="M7-24h79v12H7Z" fill="#ffda7e"/>
  <path d="M80 16h43v37H80Z" fill="#ec9131"/>
  <path d="m104 66 55 11" stroke="#bf8d39" stroke-width="12"/>
  <path d="M153 24h26v78h-26Z" fill="#e5ad4b"/>
  <path d="M151 99h33" stroke="#e2dfbd" stroke-width="8"/>
  </g>
  <path d="M29 318 556 300" stroke="#d5d6ba" stroke-width="9"/>
  <path d="M44 315v15m112-23v23m112-31v31m112-39v39m112-47v47" stroke="#899b8c" stroke-width="7"/>
</svg>`;
