import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Vector2, type WebGLRenderer } from 'three';
import { drawPage, PAGE_ASPECT, type PageDrawState } from './page-canvas';
import type { BookPage, Hotspot } from './types';

/*
 * Paints book pages into GPU textures a narrow band at a time. A whole page is a 4–12 MB upload: done in one go it holds
 * the main thread for several frames, which is seen as a stall in the middle of a page turn. A band takes a few
 * milliseconds, so painting fits between the frames; the page is shown once its last band is there.
 * Painted pages stay on the GPU (the ones used longest ago are reused first), so turning back paints nothing.
 */
const BANDS = 16;

export interface PaintedPage {
  texture: DataTexture;
  hotspots: Hotspot[];
  key: string;
}
export interface PaintJob {
  page: BookPage;
  key: string;
  state: PageDrawState;
}

export class PagePainter {
  private pages = new Map<number, PaintedPage>();
  private spare: DataTexture[] = [];
  private queue: PaintJob[] = [];
  private keep = new Set<number>();
  private current: (PaintJob & { texture: DataTexture; band: number }) | null = null;
  private ctx: CanvasRenderingContext2D;
  private height: number;
  private bandHeight: number;

  constructor(
    private gl: WebGLRenderer,
    private width: number,
    private options: { max: number; mipmaps: boolean; anisotropy: number; folioOf: (page: number) => number | null },
  ) {
    this.bandHeight = Math.round((width * PAGE_ASPECT) / BANDS);
    this.height = this.bandHeight * BANDS;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = this.bandHeight;
    // Kept in main memory: every band is read back for the upload.
    this.ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  }

  get(index: number) {
    return this.pages.get(index);
  }

  /** The pages to paint, most urgent first, and the pages that must not be given up for them. */
  want(queue: PaintJob[], keep: Set<number>) {
    this.queue = queue;
    this.keep = keep;
    for (const index of keep) {
      const page = this.pages.get(index);
      if (!page) continue;
      this.pages.delete(index);
      this.pages.set(index, page);
    }
    const job = this.current;
    if (!job) return;
    const at = queue.findIndex((q) => q.page.index === job.page.index && q.key === job.key);
    // A half-painted page is finished first, unless it is not needed any more.
    if (at >= 0) queue.splice(at, 1);
    else {
      this.spare.push(job.texture);
      this.current = null;
    }
  }

  get busy() {
    return !!this.current || this.queue.length > 0;
  }

  /** Paints bands for about `budget` ms (at least one). Returns the pages completed. */
  step(budget: number): number[] {
    const end = performance.now() + budget;
    const done: number[] = [];
    do {
      if (!this.current) {
        const job = this.queue.shift();
        if (!job) break;
        this.current = { ...job, texture: this.texture(), band: 0 };
        // Making the texture is this step's work when time is short.
        if (performance.now() >= end) break;
      }
      const job = this.current;
      const y = job.band * this.bandHeight;
      const hotspots = drawPage(this.ctx, this.width, this.height, job.page, job.state, this.options.folioOf, y);
      const pixels = this.ctx.getImageData(0, 0, this.width, this.bandHeight);
      const last = ++job.band === BANDS;
      job.texture.generateMipmaps = last && this.options.mipmaps;
      const band = new DataTexture(new Uint8Array(pixels.data.buffer), this.width, this.bandHeight);
      this.gl.copyTextureToTexture(band, job.texture, null, new Vector2(0, y));
      if (!last) continue;
      const index = job.page.index;
      const old = this.pages.get(index);
      if (old) this.spare.push(old.texture);
      this.pages.delete(index);
      const side = job.state.side === 'left' ? -1 : 1;
      // Bands are stored top row first; back faces see the plane's UVs mirrored.
      job.texture.repeat.set(side, -1);
      job.texture.offset.set(side < 0 ? 1 : 0, 1);
      this.pages.set(index, { texture: job.texture, hotspots, key: job.key });
      this.current = null;
      done.push(index);
    } while (performance.now() < end);
    return done;
  }

  private texture() {
    const free = this.spare.pop();
    if (free) return free;
    if (this.pages.size >= this.options.max)
      for (const [index, page] of this.pages)
        if (!this.keep.has(index)) {
          this.pages.delete(index);
          return page.texture;
        }
    const texture = new DataTexture(null, this.width, this.height);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = this.options.anisotropy;
    texture.magFilter = LinearFilter;
    texture.minFilter = this.options.mipmaps ? LinearMipmapLinearFilter : LinearFilter;
    texture.generateMipmaps = this.options.mipmaps;
    // Only the storage is made here; the bands fill it.
    texture.source.dataReady = false;
    texture.needsUpdate = true;
    this.gl.initTexture(texture);
    return texture;
  }

  dispose() {
    this.pages.forEach((p) => p.texture.dispose());
    this.spare.forEach((t) => t.dispose());
    this.current?.texture.dispose();
    this.pages.clear();
    this.spare = [];
    this.queue = [];
    this.current = null;
  }
}
