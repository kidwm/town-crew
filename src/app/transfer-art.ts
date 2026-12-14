import type { Vehicle } from '../missions/passenger-transfer/domain/terminal.ts';
const wheels = '<g fill="#435b58"><circle cx="24" cy="47" r="8"/><circle cx="91" cy="47" r="8"/></g><g fill="#bcc9b6"><circle cx="24" cy="47" r="3.5"/><circle cx="91" cy="47" r="3.5"/></g>';
export const transferIcons: Record<Vehicle, string> = {
  bus: `<svg viewBox="0 0 116 64" aria-hidden="true"><rect x="7" y="11" width="103" height="36" rx="5" fill="#8bb5a6"/><path d="M12 17h63v15H12Z" fill="#bddcd3"/><path d="M32 16v17m21-17v17" stroke="#8bb5a6" stroke-width="4"/><path d="M82 16h21v30H82Z" fill="#b8d6cd" stroke="#638b7d" stroke-width="3"/><path d="M9 37h69" stroke="#f2e6c3" stroke-width="5"/><path d="M92 16v30" stroke="#638b7d" stroke-width="2"/>${wheels}</svg>`,
  taxi: `<svg viewBox="0 0 116 64" aria-hidden="true"><path d="m30 20 13-9h31l16 14 16 5v17H9V32Z" fill="#e2b65d"/><path d="m42 16-9 12h48L71 16Z" fill="#bad7cd"/><path d="M57 16v12" stroke="#e2b65d" stroke-width="4"/><path d="M50 5h18v7H50Z" fill="#fff0c4"/><path d="M36 35h47" stroke="#66877b" stroke-width="4" stroke-dasharray="5 4"/>${wheels}</svg>`,
  school: `<svg viewBox="0 0 116 64" aria-hidden="true"><path d="M8 11h78v17h17l8 8v12H8Z" fill="#e4bb65"/><path d="M14 17h48v14H14Z M70 16h12v28H70Z" fill="#b5d4cc"/><path d="M29 16v16m17-16v16" stroke="#e4bb65" stroke-width="4"/><path d="M9 35h55m-55 6h55" stroke="#71857a" stroke-width="3"/>${wheels}</svg>`,
  coach: `<svg viewBox="0 0 116 64" aria-hidden="true"><path d="M7 10h91l11 9v29H7Z" fill="#a2aec6"/><path d="M13 15h77l12 8v8H13Z" fill="#c4dcd9"/><path d="M33 15v17m24-17v17m24-17v17" stroke="#a2aec6" stroke-width="3"/><path d="M46 36h29v11H46Z" fill="#8999b4" stroke="#e7dfc8" stroke-width="1.5"/><path d="m14 37 22 4m42-3 22-7" stroke="#f2e4c7" stroke-width="3"/>${wheels}</svg>`,
};
export const transferArt = `<svg viewBox="0 0 560 330" aria-hidden="true">
  <rect width="560" height="330" fill="#c5e6e6"/>
  <path d="M0 143Q79 27 257 93T560 98V330H0Z" fill="#abc995"/>
  <path d="M0 176h560v154H0Z" fill="#84999e"/>
  <path d="M0 272h560v58H0Z" fill="#f7daa4"/>
  <path d="M308 69h197v111H308Z" fill="#ffdfaa"/><path d="M292 55h227v22H292Z" fill="#da805a"/>
  <path d="M326 98h37v29h-37Zm119 0h37v29h-37Z" fill="#78b1b8"/>
  <circle cx="406" cy="65" r="33" fill="#fff7d5" stroke="#448881" stroke-width="7"/>
  <path d="M406 44v21l14 9" stroke="#3c5e66" stroke-width="6" fill="none"/>
  <path d="M311 124v125" stroke="#315c66" stroke-width="10"/><rect x="284" y="94" width="54" height="52" rx="10" fill="#3f8a9e"/>
  <path d="M296 111h31v17h-31Z" fill="#fff4d2"/>
  ${transferIcons.bus.replace('<svg ', '<svg x="-50" y="41" width="345" height="192" ').replaceAll('#8bb5a6', '#298a79')}
  ${transferIcons.taxi.replace('<svg ', '<svg x="233" y="131" width="319" height="174" ').replaceAll('#e2b65d', '#ffbd30')}
  <path d="M31 249h47m31 0h47" stroke="#fff2ce" stroke-width="8"/>
  <circle cx="184" cy="230" r="19" fill="#ae6846"/><circle cx="239" cy="241" r="16" fill="#e9a573"/>
  <path d="M166 255h36v42h-36Z" fill="#a1607c"/><path d="M222 262h33v35h-33Z" fill="#5087a2"/>
  <path d="M176 297v22m16-22v22m39-22v22m15-22v22" stroke="#3f5862" stroke-width="8"/>
</svg>`;
