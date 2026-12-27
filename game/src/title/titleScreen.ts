// The first screen: the logo over the geologist at work, a button, and behind it the choice of scenarios with its
// music. The logo and the button are there at once; the 3D scene comes in when it is ready, or not at all where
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
      this.sound.start(); // inside the tap, the only moment a phone lets the music begin
      location.hash = PICKING;
      this.show();
    };
    el("#title-back").onclick = () => {
      history.replaceState(null, "", location.pathname + location.search);
      this.show();
    };
    const button = el("#title-sound");
    const showSound = () => {
      button.innerHTML = icon(this.sound.enabled ? "soundOn" : "soundOff");
      button.title = button.ariaLabel = this.sound.enabled ? "Apagar la música" : "Encender la música";
    };
    button.onclick = () => (this.sound.setEnabled(!this.sound.enabled), showSound());
    showSound();
    window.addEventListener("hashchange", () => this.show());
    // Coming back from a scenario there has been no tap yet: the first one, wherever it falls, begins the music.
    root.addEventListener("click", (e) => {
      if (this.picking && !button.contains(e.target as Node) && !this.sound.playing) this.sound.start();
    });
    root.hidden = false;
    this.show();
    void this.build(el("#title-canvas") as HTMLCanvasElement);
  }

  private get picking(): boolean {
    return location.hash === PICKING;
  }

  private show(): void {
    const on = this.picking, el = (id: string) => this.root.querySelector<HTMLElement>(id)!;
    this.root.classList.toggle("picking", on);
    el("#title-front").hidden = on;
    el("#title-pick").hidden = el("#title-back").hidden = el("#title-sound").hidden = !on;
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
