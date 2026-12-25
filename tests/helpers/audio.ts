// Silent output for session tests that inject their own unlock, play and release.
export const silentOutput = { musicContext: () => undefined, setHidden() {}, voiceStatus() {}, stop() {} };
