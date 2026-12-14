export const railNames = { 'high-speed': '高速鐵路', regional: '區間鐵路', metro: '捷運', tram: '輕軌' };
const track = '<path d="M0 55h100M0 60h100" stroke="#8b9c8b" stroke-width="2"/>';
const wheels = (small = false) => `<g fill="#6f8480">${[15, 37, 66, 85].map(x => `<circle cx="${x}" cy="49" r="${small ? 4 : 5.5}"/>`).join('')}</g>`;
/** Close-ups of the operating cab: long bodies continue through the icon's cropped left edge. */
const bodies = {
  'high-speed': '<path d="M0 16h48c19 0 29 16 48 23q7 5-2 8H0Z" fill="#f8f0de"/><path d="M0 39h69l25 5H0Z" fill="#d59a64"/><path d="M7 22h29v10H7Zm48-3 13 6 5 7-19-5Z" fill="#779ba6"/><path d="M40 20h7v26h-7Z" fill="#c9cfc4"/><path d="M0 17h46" stroke="#fff8e8" stroke-width="3"/>',
  regional: '<path d="M0 16h91v31H0Z" fill="#ccd5d0"/><path d="M0 39h91v8H0Z" fill="#91b5a5"/><path d="M82 17h12v30H82Z" fill="#e4c577"/><path d="M82 21h12v15H82Z" fill="#597982"/><g fill="#7fa5ad"><path d="M6 22h10v11H6Zm15 0h10v11H21Zm15 0h10v11H36Zm15 0h8v11H51Zm20 0h7v11H71Z"/></g><path d="M61 20h8v27h-8Z" fill="#a5b6af"/><path d="M13 14h50l-7-7 15-5M52 2h24" fill="none" stroke="#7c9187" stroke-width="2.5"/>',
  metro: '<path d="M0 18h85q10 0 10 10v19H0Z" fill="#d6dfd8"/><path d="M84 18q11 0 11 12v12H84Z" fill="#3e5c69"/><path d="M0 38h84v9H0Z" fill="#8aa9bd"/><path d="M24 20h15v27H24Zm35 0h15v27H59Z" fill="#98b3b4"/><g fill="#688b98"><path d="M5 23h15v11H5Zm38 0h12v11H43Zm35 0h6v11H78Z"/></g><path d="M29 24h5v13h-5Zm35 0h5v13h-5Z" fill="#c6dbd7"/><path d="M15 11h22v6H15Zm41 0h21v6H56Z" fill="#a4b5b3"/>',
  tram: '<path d="M7 27q0-10 12-10h60q14 0 14 14v16H7Z" fill="#c3a1b5"/><path d="M48 17h7v30h-7Z" fill="#647b7c"/><path d="M13 23h18v17H13Zm47 0h17v17H60Zm20-2q10 0 10 12v9H80Z" fill="#658b98"/><path d="M34 22h10v25H34Zm-5 3h-5v14h5Z" fill="#b9d4cc"/><path d="M60 15 50 7l17-4M48 3h26" fill="none" stroke="#728a84" stroke-width="2.5"/>',
};
export const railIcons = Object.fromEntries(Object.entries(bodies).map(([kind, body]) => [kind, `<svg viewBox="0 0 100 64" aria-hidden="true">${track}${wheels(kind === 'tram')}${body}</svg>`]));
export const railArt = `<svg viewBox="0 0 560 330" aria-hidden="true">
  <rect width="560" height="330" fill="#b9dee5"/>
  <path d="M0 86Q138 14 290 75T560 40V330H0Z" fill="#8db998"/>
  <path d="M0 137h560v193H0Z" fill="#ffdfa6"/>
  <path d="M0 125h560v33H0ZM0 258h560v44H0Z" fill="#96a7a2"/>
  <path d="M0 142h560M0 160h560M0 274h560M0 296h560" stroke="#506b71" stroke-width="7"/>
  <path d="M0 56h260v18H0ZM65 74h21v55H65Zm127 0h21v55h-21Z" fill="#517783"/>
  <path d="M0 169h560M0 312h560" stroke="#fff9d9" stroke-dasharray="35 12" stroke-width="9"/>
  <g transform="translate(581 0) scale(-1 1)">
    ${railIcons.metro.replace('<svg ', '<svg x="0" y="0" width="260" height="165" ').replaceAll('#8aa9bd', '#277ca1')}
  </g>
  <g transform="translate(-44 67) scale(4.05)">
    ${wheels()}
    <path d="M0 16h48c19 0 29 16 48 23q7 5-2 8H0Z" fill="#fffbed"/>
    <path d="M0 36h76l21 8H0Z" fill="#ef7937"/>
    <path d="M0 22h16v9H0Zm19 0h16v9H19Zm35-2q12 1 25 14l-19-4Z" fill="#385c6d"/>
    <path d="M40 20h8v26h-8Z" fill="#c3d2d1"/><path d="M42 22h4v10h-4Z" fill="#56828c"/>
  </g>
  <path d="M475 193v85" stroke="#47747a" stroke-width="11"/>
  <rect x="422" y="177" width="104" height="53" rx="9" fill="#308979"/>
  <path d="M441 203h64m-16-15 17 15-17 15" stroke="#fffada" stroke-width="8" fill="none"/>
</svg>`;
