import { ICON_SVG, L_VIEWBOX, lArtFlat } from "./brand-art";

const L_INNER = lArtFlat("currentColor");

/**
 * Launchevo logo: a wordmark whose "L" is a launch tower with a rocket lifting off it.
 * The rest of the name is live text in the site font, so it stays crisp and selectable-free.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={`lv-logo ${className ?? ""}`} role="img" aria-label="Launchevo">
      <svg className="lv-l" viewBox={L_VIEWBOX} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: L_INNER }} />
      <span aria-hidden="true">aunch<span className="wordmark-evo">evo</span></span>
    </span>
  );
}

/** Square icon (tab icon, badge, app icon). */
export function BrandIcon({ size = 32, className }: { size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: ICON_SVG }} />;
}

export const BRAND = { name: "Launchevo", tagline: "Launch. Evolve. Grow.", promise: "The Startup Launch & Growth Platform" } as const;
