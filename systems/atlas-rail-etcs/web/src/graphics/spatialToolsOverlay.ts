import * as THREE from 'three';

export type Vec3Tuple = readonly [number, number, number];

export interface ProjectedPoint2D {
  readonly x: number;
  readonly y: number;
  readonly ndcX: number;
  readonly ndcY: number;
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
  marginPx = 24,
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
    ndcX: scratch.x,
    ndcY: scratch.y,
    visible: inBounds,
    behindCamera,
    distanceM,
  };
}

export interface CalloutAnchor {
  readonly id: string;
  readonly worldPos: Vec3Tuple;
  readonly title: string;
  readonly subtitle?: string;
  readonly badge?: string;
  readonly widthPx?: number;
  readonly heightPx?: number;
}

export interface ProjectedCalloutPin {
  readonly id: string;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly cardX: number;
  readonly cardY: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly role: 'hovered' | 'selected';
  readonly title: string;
  readonly subtitle?: string;
  readonly badge?: string;
}

export interface CalloutFilterState {
  readonly hoveredId: string | null;
  readonly selectedId: string | null;
}

export class HoverCalloutManager {
  private readonly scratch = new THREE.Vector3();

  public projectVisiblePins(
    anchors: readonly CalloutAnchor[],
    filter: CalloutFilterState,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
    paddingPx = 14,
  ): ProjectedCalloutPin[] {
    const candidates: Array<{
      anchor: CalloutAnchor;
      role: 'hovered' | 'selected';
      proj: ProjectedPoint2D;
      w: number;
      h: number;
      cx: number;
      cy: number;
    }> = [];

    for (const anchor of anchors) {
      let role: 'hovered' | 'selected' | null = null;
      if (filter.hoveredId === anchor.id) {
        role = 'hovered';
      } else if (filter.selectedId === anchor.id) {
        role = 'selected';
      }
      if (!role) continue;

      const proj = projectWorldToViewport(
        anchor.worldPos,
        camera,
        viewportWidth,
        viewportHeight,
        this.scratch,
      );
      if (!proj.visible) continue;

      const w = anchor.widthPx ?? 216;
      const h = anchor.heightPx ?? 52;
      const cx = Math.min(
        Math.max(proj.x + 16, paddingPx),
        Math.max(paddingPx, viewportWidth - w - paddingPx),
      );
      const cy = Math.min(
        Math.max(proj.y - h - 14, paddingPx),
        Math.max(paddingPx, viewportHeight - h - paddingPx),
      );

      candidates.push({ anchor, role, proj, w, h, cx, cy });
    }

    const gap = 8;
    for (let iter = 0; iter < 4; iter++) {
      for (let i = 0; i < candidates.length; i++) {
        for (let j = i + 1; j < candidates.length; j++) {
          const a = candidates[i];
          const b = candidates[j];
          const overlapX = Math.min(a.cx + a.w, b.cx + b.w) - Math.max(a.cx, b.cx) + gap;
          const overlapY = Math.min(a.cy + a.h, b.cy + b.h) - Math.max(a.cy, b.cy) + gap;
          if (overlapX > 0 && overlapY > 0) {
            const push = overlapY * 0.55;
            if (a.cy <= b.cy) {
              a.cy = Math.max(paddingPx, a.cy - push);
              b.cy = Math.min(Math.max(paddingPx, viewportHeight - b.h - paddingPx), b.cy + push);
            } else {
              b.cy = Math.max(paddingPx, b.cy - push);
              a.cy = Math.min(Math.max(paddingPx, viewportHeight - a.h - paddingPx), a.cy + push);
            }
          }
        }
      }
    }

    return candidates.map((item) => ({
      id: item.anchor.id,
      anchorX: item.proj.x,
      anchorY: item.proj.y,
      cardX: item.cx,
      cardY: item.cy,
      widthPx: item.w,
      heightPx: item.h,
      role: item.role,
      title: item.anchor.title,
      subtitle: item.anchor.subtitle,
      badge: item.anchor.badge,
    }));
  }
}
