import { safeZoneById, type SafeZoneId } from "@/lib/editor/safe-zones";

/**
 * Sobreposição de interface com as áreas cobertas pela rede social escolhida.
 * Vive fora do canvas, então nunca é gravada no arquivo exportado.
 */
export function SafeZoneGuides({
  zoneId,
  showLabel = true,
}: {
  zoneId: SafeZoneId | null;
  showLabel?: boolean;
}) {
  const zone = safeZoneById(zoneId);
  if (!zone) return null;
  const band = "absolute border border-dashed border-primary/60 bg-background/40";
  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[inherit]"
      aria-hidden="true"
    >
      <div className={band} style={{ left: 0, right: 0, top: 0, height: `${zone.top * 100}%` }} />
      <div
        className={band}
        style={{ left: 0, right: 0, bottom: 0, height: `${zone.bottom * 100}%` }}
      />
      <div className={band} style={{ top: 0, bottom: 0, left: 0, width: `${zone.left * 100}%` }} />
      <div
        className={band}
        style={{ top: 0, bottom: 0, right: 0, width: `${zone.right * 100}%` }}
      />
      <div className="absolute inset-0 border border-primary/30" />
      {showLabel ? (
        <span className="absolute bottom-1 left-1 rounded bg-background/85 px-1.5 py-0.5 font-mono text-[0.55rem] text-primary">
          {zone.name} · zona segura
        </span>
      ) : null}
    </div>
  );
}
