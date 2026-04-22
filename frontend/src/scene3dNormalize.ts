import type { Scene3DObject, Scene3DState } from "./scene3dTypes";

const SHAPES = new Set(["cube", "sphere", "cylinder"]);

function normalizeObject(raw: unknown): Scene3DObject | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id =
    typeof o.id === "string" && o.id.trim() ? o.id : `obj-${Math.random().toString(36).slice(2, 9)}`;
  const shape = typeof o.shape === "string" ? o.shape.toLowerCase().trim() : "";
  if (!SHAPES.has(shape)) return null;
  const color = typeof o.color === "string" && o.color.trim() ? o.color : "#64748b";
  const size = typeof o.size === "number" && Number.isFinite(o.size) ? o.size : 1;
  let position: [number, number, number] = [0, 0.5, 0];
  const p = o.position;
  if (Array.isArray(p) && p.length === 3) {
    const [x, y, z] = p.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : 0));
    position = [x, y, z];
  }
  return {
    id,
    shape: shape as Scene3DObject["shape"],
    color,
    size: Math.max(0.15, size),
    position,
  };
}

/** Normalize snapshot objects from AG-UI (strings, loose types). Empty `objects` is valid (grid only). */
export function normalizeScene3DState(scene: Scene3DState | null | undefined): Scene3DState | null {
  if (scene == null) return null;
  if (!Array.isArray(scene.objects)) return null;
  const objects = scene.objects.map(normalizeObject).filter(Boolean) as Scene3DObject[];
  return {
    title: typeof scene.title === "string" ? scene.title : "3D Scene",
    objects,
    updated: scene.updated,
  };
}
