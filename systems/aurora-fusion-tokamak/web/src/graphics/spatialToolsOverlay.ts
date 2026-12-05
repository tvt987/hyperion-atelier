import * as THREE from 'three';

export type Vec3Tuple = readonly [number, number, number];

export interface ProjectedPoint2D {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
  readonly behindCamera: boolean;
  readonly distanceM: number;
}

export function projectWorldToViewport(
  worldPos: Vec3Tuple,
  camera: THREE.Camera,
  viewportWidth: number,
  viewportHeight: number,
  scratch: THREE.Vector3,
  marginPx = 16,
): ProjectedPoint2D {
  scratch.set(worldPos[0], worldPos[1], worldPos[2]);
  const distanceM = camera.position.distanceTo(scratch);
  scratch.project(camera);

  const behindCamera = scratch.z > 1 || scratch.z < -1;
  const x = (scratch.x * 0.5 + 0.5) * viewportWidth;
  const y = (-scratch.y * 0.5 + 0.5) * viewportHeight;
  const inBounds =
    !behindCamera &&
    x >= -marginPx &&
    x <= viewportWidth + marginPx &&
    y >= -marginPx &&
    y <= viewportHeight + marginPx;

  return {
    x,
    y,
    visible: inBounds,
    behindCamera,
    distanceM,
  };
}

export interface CalloutAnchor {
  readonly id: string;
  readonly worldPos: Vec3Tuple;
  readonly title: string;
  readonly subtitle: string;
  readonly badge: string;
}

export interface ProjectedCalloutPin {
  readonly id: string;
  readonly cardX: number;
  readonly cardY: number;
  readonly visible: boolean;
  readonly title: string;
  readonly subtitle: string;
  readonly badge: string;
}

export class HoverCalloutManager {
  private readonly scratch = new THREE.Vector3();

  public projectActivePin(
    anchor: CalloutAnchor | null,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
    cardW = 224,
    cardH = 62,
    pad = 12,
  ): ProjectedCalloutPin | null {
    if (!anchor) return null;
    const proj = projectWorldToViewport(
      anchor.worldPos,
      camera,
      viewportWidth,
      viewportHeight,
      this.scratch,
    );
    if (!proj.visible) return null;

    const cardX = Math.min(
      Math.max(proj.x + 14, pad),
      Math.max(pad, viewportWidth - cardW - pad),
    );
    const cardY = Math.min(
      Math.max(proj.y - cardH - 12, pad),
      Math.max(pad, viewportHeight - cardH - pad),
    );

    return {
      id: anchor.id,
      cardX,
      cardY,
      visible: true,
      title: anchor.title,
      subtitle: anchor.subtitle,
      badge: anchor.badge,
    };
  }
}
