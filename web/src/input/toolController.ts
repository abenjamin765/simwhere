import {
  DesignationKind,
  EntityRef,
  SimBridge,
  TileCoord,
} from '../bridge/types';
import { DioramaAudio } from '../platform/audio';
import { DioramaRenderer } from '../render/dioramaRenderer';

export type ActiveTool = 'look' | 'road' | 'homes' | 'work' | 'green' | 'clear';

export interface CursorFeedback {
  visible: boolean;
  x: number;
  y: number;
  label: string;
  valid: boolean;
}

export interface ToolControllerCallbacks {
  onInspect(ref: EntityRef | null): void;
  onCursorFeedback(fb: CursorFeedback): void;
  onToolChanged(tool: ActiveTool): void;
}

export class ToolController {
  private tool: ActiveTool = 'look';
  private pointerDown = false;
  private dragMode: 'none' | 'pan' | 'orbit' | 'road' | 'paint' = 'none';
  private lastPointer = { x: 0, y: 0 };
  private downPointer = { x: 0, y: 0 };
  private roadStartTile: TileCoord | null = null;
  private paintTiles = new Map<string, TileCoord>();

  private readonly dom: HTMLElement;

  constructor(
    private readonly renderer: DioramaRenderer,
    private readonly bridge: SimBridge,
    private readonly audio: DioramaAudio,
    private readonly callbacks: ToolControllerCallbacks,
  ) {
    this.dom = renderer.renderer.domElement;
    this.bindEvents();
  }

  public get activeTool(): ActiveTool {
    return this.tool;
  }

  public setTool(next: ActiveTool): void {
    this.tool = next;
    this.renderer.clearPreview();
    this.callbacks.onCursorFeedback({ visible: false, x: 0, y: 0, label: '', valid: true });
    this.callbacks.onToolChanged(next);
    this.dom.style.cursor = next === 'look' ? 'grab' : 'crosshair';
  }

  private bindEvents(): void {
    this.dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.dom.addEventListener('wheel', this.onWheel, { passive: false });
    this.dom.addEventListener('contextmenu', this.onContextMenu);
  }

  public dispose(): void {
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.dom.removeEventListener('wheel', this.onWheel);
    this.dom.removeEventListener('contextmenu', this.onContextMenu);
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    // Trackpad pinch sets ctrlKey; regular wheel zooms; trackpad two-finger scroll pans smoothly
    const isPinchOrMouseWheel = e.ctrlKey || Math.abs(e.deltaY) >= 50 || e.deltaMode !== 0;
    if (isPinchOrMouseWheel && Math.abs(e.deltaX) < 10) {
      const factor = e.deltaY > 0 ? 0.9 : 1.11;
      this.renderer.camera.zoomBy(factor);
    } else {
      // Smooth two-finger trackpad pan
      this.renderer.camera.panScreenDelta(-e.deltaX * 1.15, -e.deltaY * 1.15, this.dom.clientHeight);
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.ensureStarted();
    this.pointerDown = true;
    this.lastPointer = { x: e.clientX, y: e.clientY };
    this.downPointer = { x: e.clientX, y: e.clientY };

    // Right-click or Alt+drag orbits continuously; middle-click always pans
    if (e.button === 2 || (e.button === 0 && e.altKey)) {
      this.dragMode = 'orbit';
      this.dom.style.cursor = 'ew-resize';
      return;
    }
    if (e.button === 1) {
      this.dragMode = 'pan';
      this.dom.style.cursor = 'grabbing';
      return;
    }
    if (e.button !== 0) return;

    if (this.tool === 'look') {
      this.dragMode = 'pan';
      this.dom.style.cursor = 'grabbing';
      return;
    }

    const tile = this.renderer.pickTile(e.clientX, e.clientY);
    if (!tile) return;

    if (this.tool === 'road') {
      this.dragMode = 'road';
      this.roadStartTile = tile;
      this.updateRoadPreview(tile, e.clientX, e.clientY);
    } else {
      this.dragMode = 'paint';
      this.paintTiles.clear();
      this.addPaintTile(tile, e.clientX, e.clientY);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };

    if (this.pointerDown) {
      if (this.dragMode === 'pan') {
        this.renderer.camera.panScreenDelta(dx, dy, this.dom.clientHeight);
        return;
      }
      if (this.dragMode === 'orbit') {
        this.renderer.camera.orbitDelta(-dx * 0.0075);
        return;
      }
      if (this.dragMode === 'road' && this.roadStartTile) {
        const tile = this.renderer.pickTile(e.clientX, e.clientY);
        if (tile) this.updateRoadPreview(tile, e.clientX, e.clientY);
        return;
      }
      if (this.dragMode === 'paint') {
        const tile = this.renderer.pickTile(e.clientX, e.clientY);
        if (tile) this.addPaintTile(tile, e.clientX, e.clientY);
        return;
      }
    }

    // Hover feedback when not dragging
    const tile = this.renderer.pickTile(e.clientX, e.clientY);
    this.renderer.setHoverTile(tile);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    const moved = Math.hypot(e.clientX - this.downPointer.x, e.clientY - this.downPointer.y);

    if (this.dragMode === 'pan' && moved < 6 && this.tool === 'look') {
      const entity = this.renderer.pickEntity(e.clientX, e.clientY);
      this.callbacks.onInspect(entity);
      if (entity) this.audio.playWoodClick();
    } else if (this.dragMode === 'road' && this.roadStartTile) {
      const endTile = this.renderer.pickTile(e.clientX, e.clientY) ?? this.roadStartTile;
      const preview = this.bridge.previewRoad(this.roadStartTile, endTile);
      if (preview.valid) {
        const res = this.bridge.apply({
          type: 'BuildRoad',
          path: [this.roadStartTile, endTile],
        });
        if (res.accepted) {
          this.audio.playRoadCrunch(preview.tiles.filter((t) => !t.alreadyRoad).length);
        }
      }
      this.renderer.clearPreview();
      this.callbacks.onCursorFeedback({ visible: false, x: 0, y: 0, label: '', valid: true });
    } else if (this.dragMode === 'paint' && this.paintTiles.size > 0) {
      const tiles = Array.from(this.paintTiles.values());
      if (this.tool === 'clear') {
        const res = this.bridge.apply({ type: 'Clear', tiles });
        if (res.accepted) this.audio.playWoodClick();
      } else if (this.tool === 'homes' || this.tool === 'work' || this.tool === 'green') {
        const res = this.bridge.apply({
          type: 'Designate',
          tiles,
          kind: this.tool as DesignationKind,
        });
        if (res.accepted) this.audio.playWoodClick();
      }
      this.paintTiles.clear();
      this.renderer.clearPreview();
      this.callbacks.onCursorFeedback({ visible: false, x: 0, y: 0, label: '', valid: true });
    }

    this.pointerDown = false;
    this.dragMode = 'none';
    this.roadStartTile = null;
    this.dom.style.cursor = this.tool === 'look' ? 'grab' : 'crosshair';
  };

  private updateRoadPreview(endTile: TileCoord, clientX: number, clientY: number): void {
    if (!this.roadStartTile) return;
    const preview = this.bridge.previewRoad(this.roadStartTile, endTile);
    this.renderer.setRoadPreview(preview);
    const label = preview.valid
      ? `Road · −${preview.cost}`
      : preview.reason ?? 'Connect to a road';
    this.callbacks.onCursorFeedback({
      visible: true,
      x: clientX + 18,
      y: clientY - 12,
      label,
      valid: preview.valid,
    });
  }

  private addPaintTile(tile: TileCoord, clientX: number, clientY: number): void {
    this.paintTiles.set(`${tile.x},${tile.z}`, tile);
    const list = Array.from(this.paintTiles.values());
    if (this.tool === 'clear') {
      this.renderer.setDesignatePreview(
        {
          tiles: list.map((t) => ({ x: t.x, z: t.z, valid: true, hasRoadAccess: true })),
          validCount: list.length,
          cost: 0,
        },
        'clear',
      );
      this.callbacks.onCursorFeedback({
        visible: true,
        x: clientX + 18,
        y: clientY - 12,
        label: `Clear (${list.length})`,
        valid: true,
      });
      return;
    }

    const kind = this.tool as DesignationKind;
    const preview = this.bridge.previewDesignate(list, kind);
    this.renderer.setDesignatePreview(preview, kind as 'homes' | 'work' | 'green');

    let label = '';
    if (kind === 'green') {
      label = preview.validCount > 0 ? `Green · −${preview.cost}` : 'Cannot plant here';
    } else if (preview.validCount > 0) {
      label = `${kind === 'homes' ? 'Homes' : 'Work'} · ${preview.validCount} lot${preview.validCount > 1 ? 's' : ''}`;
    } else {
      label = 'Paint next to a road';
    }

    this.callbacks.onCursorFeedback({
      visible: true,
      x: clientX + 18,
      y: clientY - 12,
      label,
      valid: preview.validCount > 0,
    });
  }
}
