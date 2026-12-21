/**
 * Launchevo "rise" chime: three quick ascending notes (Launch → Evolve → Grow), synthesised with
 * Web Audio, so no file to download. Only call it from a user gesture. Off when localStorage.sound === "off".
 */
let ctx: AudioContext | null = null;

export function playChime(kind: "rise" | "win" = "rise") {
  if (typeof window === "undefined") return;
  try {
    if (localStorage.getItem("sound") === "off") return;
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const notes = kind === "win" ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 783.99, 1046.5]; // C major arpeggio
    const t0 = ctx.currentTime;
    notes.forEach((freq, i) => {
      const start = t0 + i * 0.07;
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.07, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(start);
      osc.stop(start + 0.4);
    });
  } catch {
    /* audio unavailable: stay silent */
  }
}
