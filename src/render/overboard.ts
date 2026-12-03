import {
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  type PerspectiveCamera,
} from 'three';

const ORANGE = 0xe07a2f;
const FLAG = 0xe10600;
const POLE = 0xf4f7f2;

/**
 * The fender that fell off, a hint arrow on the water, and a small chevron
 * at the screen edge when the fender is off-screen. Drawing only.
 */
export class OverboardView {
  readonly group = new Group();
  private readonly fender = new Group();
  private readonly arrow: Mesh;
  private readonly mark: HTMLElement;
  private readonly ndc = new Vector3();

  constructor(parent: HTMLElement) {
    const rubber = new MeshStandardMaterial({ color: ORANGE, roughness: 0.72 });
    const body = new Mesh(new CylinderGeometry(0.16, 0.16, 0.62, 10), rubber);
    body.rotation.z = Math.PI / 2;
    body.castShadow = true;
    const end = new Mesh(new SphereGeometry(0.16, 10, 8), rubber);
    end.position.x = 0.31;
    const end2 = end.clone();
    end2.position.x = -0.31;
    this.fender.add(body, end, end2);
    const pole = new Mesh(
      new CylinderGeometry(0.012, 0.012, 0.72, 6),
      new MeshStandardMaterial({ color: POLE, roughness: 0.4 }),
    );
    pole.position.y = 0.46;
    const flag = new Mesh(
      new ConeGeometry(0.16, 0.28, 3),
      new MeshStandardMaterial({ color: FLAG, roughness: 0.55 }),
    );
    flag.position.set(0.1, 0.78, 0);
    flag.rotation.z = -Math.PI / 2;
    this.fender.add(pole, flag);
    this.group.add(this.fender);

    this.arrow = new Mesh(
      new ConeGeometry(0.16, 1.15, 4),
      new MeshStandardMaterial({ color: ORANGE, roughness: 0.45, transparent: true, opacity: 0.62 }),
    );
    this.arrow.rotation.z = -Math.PI / 2;
    this.arrow.visible = false;
    this.group.add(this.arrow);

    const mark = document.createElement('div');
    mark.id = 'mob-mark';
    mark.textContent = '▲';
    mark.hidden = true;
    parent.appendChild(mark);
    this.mark = mark;
  }

  /** World position of the fender. Pass null to hide it. */
  setFender(x: number | null, z: number | null, time: number): void {
    const on = x != null && z != null;
    this.fender.visible = on;
    if (!on || x == null || z == null) return;
    this.fender.position.set(x, 0.2 + Math.sin(time * 1.7) * 0.04, z);
    this.fender.rotation.y = time * 0.15;
  }

  /** Assisted hint. Points along the water a few metres ahead of the boat. */
  setHint(boatX: number, boatZ: number, hintX: number | null, hintZ: number | null): void {
    if (hintX == null || hintZ == null) {
      this.arrow.visible = false;
      return;
    }
    const dx = hintX - boatX;
    const dz = hintZ - boatZ;
    const len = Math.hypot(dx, dz) || 1;
    this.arrow.visible = true;
    this.arrow.position.set(boatX + (dx / len) * 4.2, 0.35, boatZ + (dz / len) * 4.2);
    this.arrow.rotation.y = -Math.atan2(dz, dx);
  }

  /**
   * A chevron at the screen edge when the fender is outside the view.
   * Not a HUD panel: it stays out of the lesson strip and the dial.
   */
  placeMark(camera: PerspectiveCamera, x: number | null, z: number | null, menu: boolean): void {
    if (x == null || z == null || menu) {
      this.mark.hidden = true;
      return;
    }
    this.ndc.set(x, 0.6, z).project(camera);
    const behind = this.ndc.z > 1;
    const nx = behind ? -this.ndc.x : this.ndc.x;
    const ny = behind ? -this.ndc.y : this.ndc.y;
    const onScreen = !behind && Math.abs(nx) < 0.78 && Math.abs(ny) < 0.68;
    if (onScreen) {
      this.mark.hidden = true;
      return;
    }
    const ang = Math.atan2(ny, nx);
    const cx = Math.cos(ang);
    const cy = Math.sin(ang);
    this.mark.hidden = false;
    this.mark.style.left = `${50 + cx * 46}%`;
    this.mark.style.top = `${50 - cy * 44}%`;
    this.mark.style.transform = `translate(-50%, -50%) rotate(${-ang}rad)`;
  }
}
