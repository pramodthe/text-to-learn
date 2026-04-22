import { Suspense, useMemo, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { normalizeScene3DState } from "./scene3dNormalize";
import type { Scene3DObject, Scene3DState } from "./scene3dTypes";

export type { Scene3DObject, Scene3DState } from "./scene3dTypes";

type Props = {
  scene: Scene3DState | null | undefined;
};

type ShapeProps = {
  object: Scene3DObject;
  selected: boolean;
  onSelect: (id: string) => void;
};

function ShapeMesh({ object, selected, onSelect }: ShapeProps) {
  const geometry = useMemo(() => {
    if (object.shape === "sphere") return <sphereGeometry args={[object.size / 2, 24, 24]} />;
    if (object.shape === "cylinder")
      return <cylinderGeometry args={[object.size / 2, object.size / 2, object.size, 24]} />;
    return <boxGeometry args={[object.size, object.size, object.size]} />;
  }, [object.shape, object.size]);

  return (
    <mesh position={object.position} castShadow receiveShadow onClick={() => onSelect(object.id)}>
      {geometry}
      <meshStandardMaterial
        color={object.color}
        roughness={0.45}
        metalness={0.1}
        emissive={selected ? "#ffffff" : "#000000"}
        emissiveIntensity={selected ? 0.2 : 0}
      />
    </mesh>
  );
}

type SceneContentProps = {
  scene: Scene3DState;
  selectedId: string | null;
  onSelect: (id: string) => void;
};

function SceneContent({ scene, selectedId, onSelect }: SceneContentProps) {
  return (
    <>
      <color attach="background" args={["#0f172a"]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[6, 10, 4]} intensity={1.1} castShadow />
      <pointLight position={[-5, 6, -4]} intensity={0.45} />
      <gridHelper args={[20, 20, "#64748b", "#334155"]} position={[0, 0, 0]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      {scene.objects.map((obj) => (
        <ShapeMesh
          key={obj.id}
          object={obj}
          selected={selectedId === obj.id}
          onSelect={onSelect}
        />
      ))}
      <OrbitControls makeDefault enableDamping minDistance={2} maxDistance={40} />
    </>
  );
}

type CanvasShellProps = {
  children: ReactNode;
};

/**
 * Canvas mounts in the main document so R3F’s ResizeObserver gets a real size (iframe + portal often yields 0×0 WebGL).
 */
function SceneCanvasShell({ children }: CanvasShellProps) {
  return (
    <Canvas
      camera={{ position: [6, 5, 8], fov: 50, near: 0.1, far: 200 }}
      shadows
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      dpr={[1, 2]}
      style={{ width: "100%", height: "100%", display: "block", touchAction: "none" }}
    >
      <Suspense fallback={null}>{children}</Suspense>
    </Canvas>
  );
}

export function Scene3DPanel({ scene }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const normalized = useMemo(() => normalizeScene3DState(scene), [scene]);

  if (normalized == null) {
    return (
      <section className="scene3d-panel" aria-label="3D scene">
        <h2>3D Scene</h2>
        <p className="scene3d-empty">
          Ask for a 3D builder (or click Run 3D Builder). Shapes come from shared <code>scene_3d</code> state — add
          them with A2UI buttons or the agent.
        </p>
      </section>
    );
  }

  const empty = normalized.objects.length === 0;

  return (
    <section className="scene3d-panel" aria-label="3D scene">
      <h2>{normalized.title || "3D Scene"}</h2>
      <p className="scene3d-meta">
        {empty ? "No shapes yet — use A2UI controls or ask the agent to add objects." : null}
        {!empty ? (
          <>
            {normalized.objects.length} object(s)
            {selectedId ? ` • selected: ${selectedId}` : ""}
          </>
        ) : null}
      </p>
      <div className="scene3d-canvas-wrap">
        <SceneCanvasShell>
          <SceneContent scene={normalized} selectedId={selectedId} onSelect={setSelectedId} />
        </SceneCanvasShell>
      </div>
    </section>
  );
}
