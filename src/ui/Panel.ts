// The control panel: turns button presses, checkboxes and sliders into calls, and shows which options are on.
import type { SkyName } from '../render/uniforms';
import type { Tool } from '../input/BuildTool';

export interface PanelHandlers {
  speed(speed: number): void;
  walk(): void;
  sky(name: SkyName): void;
  travel(dest: number): void;
  tool(tool: Tool): void;
  material(m: number): void;
  tint(on: boolean): void;
  skirts(on: boolean): void;
  stitch(on: boolean): void;
  wireframe(on: boolean): void;
  bounds(on: boolean): void;
  levels(n: number): void;
  split(k: number): void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const all = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel));

/** Marks the one pressed button of a group (or none). */
function press(sel: string, pressed: (b: HTMLElement) => boolean): void {
  for (const b of all(sel)) b.setAttribute('aria-pressed', String(pressed(b)));
}

export class Panel {
  private readonly hintEl: HTMLElement;
  /** The stage hint shown while looking around. */
  readonly defaultHint: string;

  constructor(private readonly stage: HTMLElement, h: PanelHandlers) {
    this.hintEl = stage.querySelector('.hint') as HTMLElement;
    this.defaultHint = this.hintEl.textContent || '';
    for (const b of all('[data-speed]')) b.addEventListener('click', () => h.speed(+b.dataset.speed!));
    $('cam-walk').addEventListener('click', () => h.walk());
    for (const b of all('[data-tod]')) b.addEventListener('click', () => {
      h.sky(b.dataset.tod as SkyName);
      press('[data-tod]', x => x === b);
    });
    for (const b of all('[data-travel]')) b.addEventListener('click', () => h.travel(+b.dataset.travel!));
    for (const b of all('[data-tool]')) b.addEventListener('click', () => {
      press('[data-tool]', x => x === b);
      h.tool(b.dataset.tool as Tool);
    });
    for (const b of all('[data-mat]')) b.addEventListener('click', () => {
      h.material(+b.dataset.mat!);
      press('[data-mat]', x => x === b);
    });
    const check = (id: string, fn: (on: boolean) => void) => $<HTMLInputElement>(id).addEventListener('change', e => fn((e.target as HTMLInputElement).checked));
    check('chk-tint', h.tint);
    check('chk-skirts', h.skirts);
    check('chk-stitch', h.stitch);
    check('chk-wire', h.wireframe);
    check('chk-bounds', h.bounds);
    $<HTMLInputElement>('rng-levels').addEventListener('input', e => {
      const n = +(e.target as HTMLInputElement).value;
      $('out-levels').textContent = String(n);
      h.levels(n);
    });
    $<HTMLInputElement>('rng-detail').addEventListener('input', e => {
      const k = +(e.target as HTMLInputElement).value;
      $('out-detail').textContent = k.toFixed(2).replace(/0$/, '') + '×';
      h.split(k);
    });
  }

  /** Shows the cruise speed as pressed (none while walking). */
  showSpeed(speed: number | null): void { press('[data-speed]', b => speed !== null && +b.dataset.speed! === speed); }
  showWalking(on: boolean): void {
    $('cam-walk').setAttribute('aria-pressed', String(on));
    this.stage.classList.toggle('walking', on);
  }
  showBuilding(on: boolean): void { this.stage.classList.toggle('building', on); }
  set hint(text: string) { this.hintEl.textContent = text; }
  set travelNote(text: string) { $('travel-note').textContent = text; }
  set reachNote(text: string) { $('reach-note').textContent = text; }
}
