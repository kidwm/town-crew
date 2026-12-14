import { icons } from './traffic-vehicle-art.ts';
const truck = (color: string, body: string) => `<svg viewBox="0 0 64 48" aria-hidden="true"><path d="M4 34h55v5H4Z" fill="#68817a"/><path d="M43 17h13l7 12v10H43Z" fill="${color}"/><path d="M46 20h8l5 9H46Z" fill="#b4d5d2"/>${body}<g fill="#435f59"><circle cx="15" cy="39" r="6"/><circle cx="51" cy="39" r="6"/></g><g fill="#b9c8b7"><circle cx="15" cy="39" r="3"/><circle cx="51" cy="39" r="3"/></g></svg>`;
export const sanitationIcons = {
  garbage: truck('#e9bc60', '<path d="M6 10h35v25H6Z" fill="#edc574"/><path d="M6 15H1v17h9V15Z" fill="#a8ac94"/><path d="M14 16v13m8-13v13m8-13v13" stroke="#d5aa5d" stroke-width="2"/><path d="M10 30h30" stroke="#f5e7c5" stroke-width="3"/>'),
  recycle: truck('#7ca296', '<path d="M3 24h37v12H3Z" fill="#81a394"/><path d="M7 15h14v11H7Z" fill="#cfab7c"/><path d="M29 17v11m7-12v12" stroke="#b9d7ca" stroke-width="6"/><path d="m18 29 5-4 4 5-5 3Z" fill="none" stroke="#f7efd0" stroke-width="2"/>'),
  food: truck('#a6b987', '<path d="M5 14h35v22H5Z" fill="#bac69d"/><path d="M12 10h20v5H12Z" fill="#8ba17a"/><path d="m19 21 8 3-7 9Z" fill="#d59a65"/><path d="m25 20 3-5m-2 5 6-1" stroke="#6e9069" stroke-width="2"/>'),
  sweeper: icons.sweeper,
};
export const sanitationArt = `<svg viewBox="0 0 560 330" aria-hidden="true">
  <rect width="560" height="330" fill="#d6ebe0"/>
  <path d="M0 146Q200 42 344 136T560 122V330H0Z" fill="#a4c990"/>
  <path d="M0 220h560v110H0Z" fill="#8ca6a3"/>
  <path d="M0 311h560" stroke="#fff2cc" stroke-width="8" stroke-dasharray="49 29"/>
  <path d="M378 71h99v116h-99Z" fill="#ffe1b4"/><path d="M355 77l74-57 68 57Z" fill="#d97b5e"/>
  <path d="M393 91h26v27h-26Zm40 0h27v27h-27Z" fill="#75b1b3"/>
  <path d="M58 107v110m470-96v97" stroke="#a88053" stroke-width="14"/>
  <g fill="#64a78a"><circle cx="58" cy="86" r="47"/><circle cx="528" cy="107" r="37"/></g>
  <ellipse cx="333" cy="274" rx="202" ry="16" fill="#72928e"/>
  ${sanitationIcons.garbage.replace('<svg ', '<svg x="136" y="4" width="397" height="298" ')}
  <path d="M172 69h218v24H172ZM411 111h70l12 21h-82Z" fill="#ef9928"/>
  <path d="M400 186h122v18H400Z" fill="#f7ab3f"/>
  <path d="M147 102h52v107h-52Z" fill="#617c77"/>
  <g class="bin-lift">
    <path d="M176 165l-69-34" stroke="#3a595b" stroke-width="17"/>
    <g transform="translate(96 133) rotate(-28)">
      <path d="M-40 0h80l-7 89h-66Z" fill="#288578"/>
      <path d="M-48 2h96" stroke="#235959" stroke-width="18"/>
      <path d="M-14 22v50m26-50v50" stroke="#60b49a" stroke-width="9"/>
      <g fill="#344f56"><circle cx="-25" cy="89" r="10"/><circle cx="25" cy="89" r="10"/></g>
    </g>
  </g>
  <circle cx="176" cy="165" r="13" fill="#ffedbb"/>
</svg>`;
