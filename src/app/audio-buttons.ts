/** The master toggle is pressed when muted; the music toggle is pressed when enabled. */
export const audioButtonsMarkup = `
  <button class="sound audio-toggle" type="button" aria-label="關閉音效" aria-pressed="false" title="總音效">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4Z"/>
      <path class="sound-waves" d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>
      <path class="muted-mark" d="m16 10 5 5m0-5-5 5"/>
    </svg>
  </button>
  <button class="music-toggle audio-toggle" type="button" aria-label="背景音樂" aria-pressed="true" title="背景音樂">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 17V7l11-3v11"/>
      <ellipse cx="5.5" cy="17.5" rx="2.5" ry="2"/>
      <ellipse cx="16.5" cy="15.5" rx="2.5" ry="2"/>
      <path class="muted-mark" d="m3 3 18 18"/>
    </svg>
  </button>`;
