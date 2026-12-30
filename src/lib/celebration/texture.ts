import { CanvasTexture } from "three";

export function drawTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  return new CanvasTexture(canvas);
}
