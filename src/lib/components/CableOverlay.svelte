<!--
  CableOverlay Component
  Renders cable connections as an SVG overlay above the canvas.
  Cables are drawn as smooth cubic Béziers between device rects.

  Design:
  - Overlay is a sibling of the panzoom container inside .canvas, positioned
    absolutely in screen-space (no SVG transforms).
  - Endpoints are read each animation frame from `[data-placed-device-id]`
    rects on the rendered devices, so panning, zooming, and dragging are
    handled naturally by just re-reading DOM rects.
  - Cables route through an imaginary vertical cable channel to the right of
    the source rack so they don't cross device faces.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import type { Cable } from "$lib/types";
  import { getLayoutStore } from "$lib/stores/layout.svelte";
  import { getCableStore } from "$lib/stores/cables.svelte";
  import { getCableModeStore } from "$lib/stores/cableMode.svelte";
  import { resolveCableColor, formatCableType } from "$lib/constants/cables";

  interface Endpoint {
    x: number;
    y: number;
    /** Screen-space width of the device — used to route to the rack edge */
    deviceRight: number;
    deviceLeft: number;
  }

  interface RenderedCable {
    cable: Cable;
    a: Endpoint;
    b: Endpoint;
    color: string;
  }

  interface Props {
    /** The shared canvas element (we align our SVG to this) */
    canvasElement: HTMLElement | null;
    /** Called when user clicks a cable (outside cable mode — edit) */
    oncableclick?: (cableId: string) => void;
  }

  let { canvasElement, oncableclick }: Props = $props();

  const layoutStore = getLayoutStore();
  const cableStore = getCableStore();
  const cableModeStore = getCableModeStore();

  let hoveredCableId = $state<string | null>(null);
  let rendered = $state<RenderedCable[]>([]);
  let overlayWidth = $state(0);
  let overlayHeight = $state(0);

  let rafHandle: number | null = null;

  // Keep a reactive dependency on cables + device positions so we wake up and
  // re-measure whenever the layout changes, not only while rAF is looping.
  const reactiveTrigger = $derived.by(() => {
    const cables = cableStore.cables;
    const racks = layoutStore.racks;
    // Read fields that affect geometry to establish a reactive dep.
    let signature = `${cables.length}`;
    for (const r of racks) {
      signature += `|${r.id}:${r.devices.length}`;
      for (const d of r.devices) {
        signature += `:${d.id}@${d.position}:${d.slot_position ?? "f"}`;
      }
    }
    return signature;
  });

  function measure(): void {
    if (!canvasElement) {
      rendered = [];
      return;
    }

    const canvasRect = canvasElement.getBoundingClientRect();
    overlayWidth = canvasRect.width;
    overlayHeight = canvasRect.height;

    const cables = cableStore.cables;
    if (cables.length === 0) {
      if (rendered.length !== 0) rendered = [];
      return;
    }

    const next: RenderedCable[] = [];
    for (const cable of cables) {
      const aEl = canvasElement.querySelector<SVGGraphicsElement>(
        `[data-placed-device-id="${cssEscape(cable.a_device_id)}"]`,
      );
      const bEl = canvasElement.querySelector<SVGGraphicsElement>(
        `[data-placed-device-id="${cssEscape(cable.b_device_id)}"]`,
      );
      if (!aEl || !bEl) continue;

      const aRect = aEl.getBoundingClientRect();
      const bRect = bEl.getBoundingClientRect();

      const a: Endpoint = {
        x: aRect.right - canvasRect.left,
        y: aRect.top - canvasRect.top + aRect.height / 2,
        deviceRight: aRect.right - canvasRect.left,
        deviceLeft: aRect.left - canvasRect.left,
      };
      const b: Endpoint = {
        x: bRect.right - canvasRect.left,
        y: bRect.top - canvasRect.top + bRect.height / 2,
        deviceRight: bRect.right - canvasRect.left,
        deviceLeft: bRect.left - canvasRect.left,
      };

      next.push({
        cable,
        a,
        b,
        color: resolveCableColor(cable.type, cable.color),
      });
    }

    rendered = next;
  }

  function tick(): void {
    measure();
    rafHandle = requestAnimationFrame(tick);
  }

  $effect(() => {
    // Touch the trigger so Svelte re-runs this effect on layout changes.
    void reactiveTrigger;
    if (!canvasElement) return;

    // Initial sync measurement so cables appear on mount without a frame gap.
    measure();

    // Drive continuous measurement via rAF so cables follow dragged devices
    // and panzoom transforms without having to subscribe to every source.
    rafHandle = requestAnimationFrame(tick);

    return () => {
      if (rafHandle !== null) {
        cancelAnimationFrame(rafHandle);
        rafHandle = null;
      }
    };
  });

  onDestroy(() => {
    if (rafHandle !== null) {
      cancelAnimationFrame(rafHandle);
      rafHandle = null;
    }
  });

  /**
   * Build a curved cubic Bézier from a → b. Route through a cable channel
   * offset to the right of whichever endpoint is further right. For two
   * endpoints on the same vertical line, add a subtle horizontal bulge.
   */
  function pathFor(a: Endpoint, b: Endpoint): string {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);

    // Control-point offset scales with distance, clamped to a readable range.
    const offset = Math.max(40, Math.min(160, dist * 0.35));

    // For same-rack (small dx) cables, route out to the right so the path
    // doesn't lay flat on top of the rack.
    const minBulge = Math.abs(dx) < 40 ? 80 : 0;

    const c1x = a.x + offset + minBulge;
    const c1y = a.y;
    const c2x = b.x + offset + minBulge;
    const c2y = b.y;

    return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  }

  function cssEscape(value: string): string {
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
      return CSS.escape(value);
    }
    // Minimal fallback for test environments without CSS.escape — our device
    // IDs are UUIDs so this path is effectively unused in production.
    return value.replace(/["\\]/g, "\\$&");
  }

  function handleCableClick(event: MouseEvent, cable: Cable): void {
    if (cableModeStore.isActive) return; // cable mode ignores existing cables
    event.stopPropagation();
    oncableclick?.(cable.id);
  }

  function tooltipText(cable: Cable): string {
    const parts = [`${cable.a_interface} ↔ ${cable.b_interface}`];
    parts.push(formatCableType(cable.type));
    if (cable.length !== undefined) {
      parts.push(`${cable.length}${cable.length_unit ?? "m"}`);
    }
    if (cable.label) parts.push(cable.label);
    return parts.join(" · ");
  }
</script>

{#if overlayWidth > 0 && overlayHeight > 0}
  <svg
    class="cable-overlay"
    width={overlayWidth}
    height={overlayHeight}
    viewBox="0 0 {overlayWidth} {overlayHeight}"
    aria-hidden="true"
  >
    {#each rendered as r (r.cable.id)}
      {@const isHovered = hoveredCableId === r.cable.id}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <g
        class="cable"
        class:hovered={isHovered}
        role="button"
        tabindex="-1"
        aria-label={tooltipText(r.cable)}
      >
        <!-- Wide invisible path for easier hit-testing -->
        <path
          d={pathFor(r.a, r.b)}
          stroke="transparent"
          stroke-width="14"
          fill="none"
          style="cursor: pointer; pointer-events: stroke;"
          onclick={(e) => handleCableClick(e, r.cable)}
          onpointerenter={() => (hoveredCableId = r.cable.id)}
          onpointerleave={() => (hoveredCableId = null)}
          data-testid="cable-hit-target"
          data-cable-id={r.cable.id}
        >
          <title>{tooltipText(r.cable)}</title>
        </path>
        <!-- Visible cable -->
        <path
          d={pathFor(r.a, r.b)}
          stroke={r.color}
          stroke-width={isHovered ? 3.5 : 2}
          stroke-linecap="round"
          fill="none"
          data-testid="cable-path"
          data-cable-id={r.cable.id}
        />
      </g>
    {/each}
  </svg>
{/if}

<style>
  .cable-overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: visible;
    z-index: 5;
  }

  .cable-overlay :global(.cable) {
    pointer-events: auto;
  }

  .cable-overlay :global(.cable.hovered path:last-child) {
    filter: drop-shadow(0 0 3px currentColor);
  }
</style>
