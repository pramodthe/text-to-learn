export type Scene3DObject = {
  id: string;
  shape: "cube" | "sphere" | "cylinder";
  color: string;
  size: number;
  position: [number, number, number];
};

export type Scene3DState = {
  title: string;
  objects: Scene3DObject[];
  updated?: number;
};
