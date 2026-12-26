// One instance per connection. Consume the first crossing even if audio is muted.
export function oncePerDrag<State extends { action: string }, Cue extends string>(
  sound: (s: State, next: State) => Cue | undefined, rolling: NoInfer<Cue>,
) {
  let rolled = false;
  return (s: State, next: State) => {
    if (s.action !== 'dragging' || next.action !== 'dragging') rolled = false;
    const cue = sound(s, next);
    if (cue !== rolling) return cue;
    if (rolled) return;
    rolled = true;
    return cue;
  };
}
