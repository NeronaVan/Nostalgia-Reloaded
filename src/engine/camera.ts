import * as THREE from 'three';

export interface CameraBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Cross-device RTS camera controller:
 * - Desktop: WASD / Arrow keys, middle-click drag pan, scroll wheel zoom
 * - Mobile/Tablet: 2-finger drag pan, pinch zoom
 */
export class RTSCameraController {
  public camera: THREE.PerspectiveCamera;
  public target = new THREE.Vector3();
  public distance = 36;
  public minDistance = 16;
  public maxDistance = 95;
  public pitch = 0.92; // classic WC3 angled top-down
  private bounds: CameraBounds;
  private keys = new Set<string>();
  private domElement: HTMLElement;

  private isPanning = false;
  private lastPointer = { x: 0, y: 0 };
  private activeTouches = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private lastTouchCenter = { x: 0, y: 0 };

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement, bounds: CameraBounds) {
    this.camera = camera;
    this.domElement = domElement;
    this.bounds = bounds;
    this.target.set((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2);
    this.bindEvents();
    this.syncCamera();
  }

  public focusOn(x: number, z: number, distance?: number) {
    this.target.x = THREE.MathUtils.clamp(x, this.bounds.minX, this.bounds.maxX);
    this.target.z = THREE.MathUtils.clamp(z, this.bounds.minZ, this.bounds.maxZ);
    if (distance !== undefined) {
      this.distance = THREE.MathUtils.clamp(distance, this.minDistance, this.maxDistance);
    }
    this.syncCamera();
  }

  public setBounds(bounds: CameraBounds) {
    this.bounds = bounds;
  }

  public update(dt: number) {
    const panSpeed = this.distance * 0.95 * dt;
    let dx = 0;
    let dz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;

    if (dx !== 0 || dz !== 0) {
      this.target.x = THREE.MathUtils.clamp(this.target.x + dx * panSpeed, this.bounds.minX, this.bounds.maxX);
      this.target.z = THREE.MathUtils.clamp(this.target.z + dz * panSpeed, this.bounds.minZ, this.bounds.maxZ);
      this.syncCamera();
    }
  }

  private syncCamera() {
    const y = Math.sin(this.pitch) * this.distance;
    const zOff = Math.cos(this.pitch) * this.distance;
    this.camera.position.set(this.target.x, this.target.y + y, this.target.z + zOff);
    this.camera.lookAt(this.target);
  }

  private bindEvents() {
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.distance = THREE.MathUtils.clamp(this.distance + e.deltaY * 0.035, this.minDistance, this.maxDistance);
        this.syncCamera();
      },
      { passive: false }
    );

    this.domElement.addEventListener('mousedown', (e) => {
      if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
        this.isPanning = true;
        this.lastPointer = { x: e.clientX, y: e.clientY };
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.isPanning) return;
      const scale = this.distance * 0.0022;
      this.target.x = THREE.MathUtils.clamp(
        this.target.x - (e.clientX - this.lastPointer.x) * scale,
        this.bounds.minX,
        this.bounds.maxX
      );
      this.target.z = THREE.MathUtils.clamp(
        this.target.z - (e.clientY - this.lastPointer.y) * scale,
        this.bounds.minZ,
        this.bounds.maxZ
      );
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.syncCamera();
    });
    window.addEventListener('mouseup', () => {
      this.isPanning = false;
    });

    // Touch pan (2 fingers) + pinch zoom
    this.domElement.addEventListener(
      'touchstart',
      (e) => {
        for (const t of Array.from(e.changedTouches)) {
          this.activeTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
        }
        if (this.activeTouches.size === 2) {
          const pts = Array.from(this.activeTouches.values());
          this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          this.lastTouchCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        }
      },
      { passive: true }
    );

    this.domElement.addEventListener(
      'touchmove',
      (e) => {
        for (const t of Array.from(e.changedTouches)) {
          this.activeTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
        }
        if (this.activeTouches.size === 2) {
          e.preventDefault();
          const pts = Array.from(this.activeTouches.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };

          const scale = this.distance * 0.0028;
          this.target.x = THREE.MathUtils.clamp(
            this.target.x - (center.x - this.lastTouchCenter.x) * scale,
            this.bounds.minX,
            this.bounds.maxX
          );
          this.target.z = THREE.MathUtils.clamp(
            this.target.z - (center.y - this.lastTouchCenter.y) * scale,
            this.bounds.minZ,
            this.bounds.maxZ
          );
          this.distance = THREE.MathUtils.clamp(
            this.distance - (dist - this.lastPinchDist) * 0.09,
            this.minDistance,
            this.maxDistance
          );
          this.lastPinchDist = dist;
          this.lastTouchCenter = center;
          this.syncCamera();
        }
      },
      { passive: false }
    );

    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        this.activeTouches.delete(t.identifier);
      }
    };
    this.domElement.addEventListener('touchend', endTouch, { passive: true });
    this.domElement.addEventListener('touchcancel', endTouch, { passive: true });
  }
}
