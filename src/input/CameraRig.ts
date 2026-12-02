// Switches between the overview camera and walking, and moves whichever one is active each frame.
import type { FlyCamera } from './FlyCamera';
import type { WalkController } from './WalkController';

export interface CameraRigListener {
  /** The cruise speed changed; null while walking (no speed applies). */
  speedChanged(speed: number | null): void;
  walkingChanged(walking: boolean): void;
}

type V3 = { x: number; y: number; z: number };

export class CameraRig {
  constructor(private readonly fly: FlyCamera, private readonly walk: WalkController, private readonly listener: CameraRigListener) {}

  get walking(): boolean { return this.walk.walking; }
  get speed(): number { return this.fly.speed; }

  /** Drops onto the ground where the overview camera is looking. */
  enterWalk(): void {
    if (this.walk.walking) return;
    this.walk.enter(this.fly.target);
    this.fly.speed = 0;
    this.fly.enabled = false;
    this.listener.speedChanged(null);
    this.listener.walkingChanged(true);
  }

  /** Back to the overview camera, looking where the walker was looking. */
  exitWalk(): void {
    if (!this.walk.walking) return;
    this.fly.target.copy(this.walk.exit());
    this.fly.enabled = true;
    this.listener.walkingChanged(false);
  }

  toggleWalk(): void {
    if (this.walk.walking) this.exitWalk();
    else this.enterWalk();
  }

  setSpeed(speed: number): void {
    this.exitWalk();
    this.fly.speed = speed;
    this.listener.speedChanged(speed);
  }

  /** Stops cruising (while building, or after travelling somewhere). */
  hold(): void { if (this.fly.speed > 0) this.setSpeed(0); }

  /** Moves the overview camera to `from`, looking at `to`, and holds it there. */
  showFrom(from: V3, to: V3): void {
    this.exitWalk();
    this.fly.lookFrom(from, to);
    this.hold();
  }

  update(dt: number): void {
    if (this.walk.walking) this.walk.update(dt);
    else this.fly.update(dt);
  }
}
