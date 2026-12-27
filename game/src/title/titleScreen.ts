// The first screen: the logo over the geologist at work, a button, and behind it the choice of scenarios, with
// one tune over both. The logo and the button are there at once; the 3D scene comes in when it is ready, or not at all where
// there is no WebGL.

import { Sound } from "../audio/sound";
import { gunzip } from "../format/loader";
import { loadAvatar } from "../state/avatar";
import { icon } from "../ui/icons";
import { logoCanvas } from "../ui/logo";
import landscapeUrl from "./landscape.bin?url";
import { readLandscape } from "./landscape";
import { TitleScene } from "./scene";

/** The address of the choice of scenarios, for the way back from a scenario. */
const PICKING = "#escenarios";

export class TitleScreen {
  private readonly sound = new Sound();
  private scene: TitleScene | null = null;

  constructor(private readonly root: HTMLElement, list: HTMLElement) {
    this.sound.theme = true;
    const el = (id: string) => root.querySelector<HTMLElement>(id)!;
    el("#title-pick").append(list);
    el("#title-logo").append(logoCanvas(true));
    el("#title-play").onclick = () => {
      location.hash = PICKING;
      this.show();
    };
    el("#title-back").onclick = () => {
      history.replaceState(null, "", location.pathname + location.search);
      this.show();
    };
    this.music(el("#title-sound"));
    window.addEventListener("hashchange", () => this.show());
    root.hidden = false;
    this.show();
    void this.build(el("#title-canvas") as HTMLCanvasElement);
  }

  /**
   * One tune from the logo to the choice of scenarios. It tries to begin at once, which some browsers allow; phones
   * keep it silent until the first tap, so that tap, wherever it falls, begins it, and the button says so meanwhile.
   */
  private music(button: HTMLElement): void {
    const { sound } = this;
    const draw = () => {
      const waiting = sound.enabled && !sound.playing;
      button.innerHTML = icon(sound.enabled ? "soundOn" : "soundOff") + (waiting ? "<span>Toca para oír la música</span>" : "");
      button.classList.toggle("waiting", waiting);
      button.title = button.ariaLabel = waiting ? "Toca para oír la música" : sound.enabled ? "Apagar la música" : "Encender la música";
    };
    // Sound wakes up on any touch, before the click arrives: the button must know how things were when it was pressed.
    let playing = false;
    for (const type of ["pointerdown", "keydown"]) button.addEventListener(type, () => (playing = sound.playing));
    button.onclick = () => {
      if (sound.enabled && !playing) sound.start();
      else sound.setEnabled(!sound.enabled);
      playing = sound.enabled;
      draw();
    };
    for (const type of ["touchend", "click"]) {
      this.root.addEventListener(type, (e) => {
        if (!button.contains(e.target as Node) && !sound.playing) sound.start();
      });
    }
    sound.onState = draw;
    sound.start();
    draw();
  }

  private get picking(): boolean {
    return location.hash === PICKING;
  }

  private show(): void {
    const on = this.picking, el = (id: string) => this.root.querySelector<HTMLElement>(id)!;
    this.root.classList.toggle("picking", on);
    el("#title-front").hidden = on;
    el("#title-pick").hidden = el("#title-back").hidden = !on;
    if (on) el("#title-pick h2").focus({ preventScroll: true });
    this.scene?.setPicking(on);
  }

  private async build(canvas: HTMLCanvasElement): Promise<void> {
    // Without the land the geologist still digs.
    const land = await fetch(landscapeUrl)
      .then(async (r) => readLandscape(await gunzip(new Uint8Array(await r.arrayBuffer()))))
      .catch(() => null);
    try {
      this.scene = new TitleScene(canvas, loadAvatar(), land);
      this.scene.setPicking(this.picking);
      canvas.classList.add("ready");
    } catch (error) {
      console.warn("The title is shown without its 3D scene:", error);
    }
    Object.assign(window, { __title: { scene: this.scene, sound: this.sound } });
  }
}
