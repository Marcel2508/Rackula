<!--
  CableDialog Component
  Create / edit / delete a cable between two placed devices.
  Used in the visual cabling workflow (see CLAUDE.md §Features).
-->
<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import type { Cable, CableType, PlacedDevice, DeviceType } from "$lib/types";
  import {
    CABLE_TYPE_OPTIONS,
    CABLE_TYPE_LABELS,
    CABLE_TYPE_DEFAULT_COLOR,
    resolveCableColor,
  } from "$lib/constants/cables";

  interface Props {
    open: boolean;
    /** Source device (A-side) */
    deviceA: PlacedDevice | null;
    /** Destination device (B-side) */
    deviceB: PlacedDevice | null;
    /** Device type lookup for display names */
    deviceTypes: DeviceType[];
    /** If set, dialog is in edit mode for this existing cable */
    existingCable?: Cable | null;
    /** Save handler — receives full cable input */
    onsave?: (data: {
      a_device_id: string;
      a_interface: string;
      b_device_id: string;
      b_interface: string;
      type: CableType;
      color?: string;
      length?: number;
      label?: string;
    }) => void;
    /** Delete handler — only used in edit mode */
    ondelete?: () => void;
    oncancel?: () => void;
  }

  let {
    open,
    deviceA,
    deviceB,
    deviceTypes,
    existingCable = null,
    onsave,
    ondelete,
    oncancel,
  }: Props = $props();

  const DEFAULT_TYPE: CableType = "cat6";

  // Form state
  let portA = $state("");
  let portB = $state("");
  let cableType = $state<CableType>(DEFAULT_TYPE);
  let useCustomColor = $state(false);
  let color = $state<string>(CABLE_TYPE_DEFAULT_COLOR[DEFAULT_TYPE]);
  let lengthStr = $state("");
  let label = $state("");

  // Validation state
  let formError = $state<string | null>(null);

  // Reset form whenever dialog opens or its inputs change.
  $effect(() => {
    if (!open) return;

    if (existingCable) {
      portA = existingCable.a_interface;
      portB = existingCable.b_interface;
      cableType = existingCable.type ?? DEFAULT_TYPE;
      useCustomColor = existingCable.color !== undefined;
      color = resolveCableColor(existingCable.type, existingCable.color);
      lengthStr =
        existingCable.length !== undefined ? String(existingCable.length) : "";
      label = existingCable.label ?? "";
    } else {
      portA = "";
      portB = "";
      cableType = DEFAULT_TYPE;
      useCustomColor = false;
      color = CABLE_TYPE_DEFAULT_COLOR[DEFAULT_TYPE];
      lengthStr = "";
      label = "";
    }
    formError = null;
  });

  // When cable type changes, update default color unless user has explicitly overridden.
  $effect(() => {
    if (!useCustomColor) {
      color = CABLE_TYPE_DEFAULT_COLOR[cableType];
    }
  });

  function deviceDisplayName(device: PlacedDevice | null): string {
    if (!device) return "";
    if (device.name) return device.name;
    const dt = deviceTypes.find((d) => d.slug === device.device_type);
    return dt?.model ?? dt?.slug ?? device.device_type;
  }

  const aName = $derived(deviceDisplayName(deviceA));
  const bName = $derived(deviceDisplayName(deviceB));

  function handleSave() {
    formError = null;

    if (!deviceA || !deviceB) {
      formError = "Two devices are required to create a cable.";
      return;
    }

    const trimmedA = portA.trim();
    const trimmedB = portB.trim();

    if (!trimmedA) {
      formError = "From port is required.";
      return;
    }
    if (!trimmedB) {
      formError = "To port is required.";
      return;
    }

    let length: number | undefined;
    if (lengthStr.trim() !== "") {
      const parsed = parseFloat(lengthStr);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        formError = "Length must be a positive number.";
        return;
      }
      length = parsed;
    }

    onsave?.({
      a_device_id: deviceA.id,
      a_interface: trimmedA,
      b_device_id: deviceB.id,
      b_interface: trimmedB,
      type: cableType,
      color: useCustomColor ? color : undefined,
      length,
      label: label.trim() || undefined,
    });
  }

  function handleCancel() {
    oncancel?.();
  }

  function handleDelete() {
    ondelete?.();
  }

  function handleKeydown(event: KeyboardEvent) {
    if (!open) return;
    if (
      event.key === "Enter" &&
      !(event.target instanceof HTMLTextAreaElement)
    ) {
      event.preventDefault();
      handleSave();
    }
  }
</script>

<Dialog
  {open}
  title={existingCable ? "Edit Cable" : "New Cable"}
  width="440px"
  onclose={handleCancel}
>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <form
    class="cable-form"
    onsubmit={(e) => e.preventDefault()}
    onkeydown={handleKeydown}
  >
    <p class="devices-summary" data-testid="cable-devices-summary">
      <span class="device-label">From:</span>
      <strong>{aName || "—"}</strong>
      <span class="arrow" aria-hidden="true">↔</span>
      <span class="device-label">To:</span>
      <strong>{bName || "—"}</strong>
    </p>

    <div class="form-row">
      <div class="form-group">
        <label for="cable-port-a">From port</label>
        <input
          type="text"
          id="cable-port-a"
          class="input-field"
          bind:value={portA}
          placeholder="eth0, 1, A1"
          autocomplete="off"
          data-testid="cable-port-a"
        />
      </div>
      <div class="form-group">
        <label for="cable-port-b">To port</label>
        <input
          type="text"
          id="cable-port-b"
          class="input-field"
          bind:value={portB}
          placeholder="eth0, 24, IPMI"
          autocomplete="off"
          data-testid="cable-port-b"
        />
      </div>
    </div>

    <div class="form-group">
      <label for="cable-type">Cable type</label>
      <select
        id="cable-type"
        class="input-field"
        bind:value={cableType}
        data-testid="cable-type"
      >
        {#each CABLE_TYPE_OPTIONS as opt (opt)}
          <option value={opt}>{CABLE_TYPE_LABELS[opt]}</option>
        {/each}
      </select>
    </div>

    <div class="form-group">
      <label class="inline-label">
        <input
          type="checkbox"
          bind:checked={useCustomColor}
          data-testid="cable-color-override"
        />
        <span>Custom color</span>
      </label>
      <div class="colour-input-wrapper">
        <input
          type="color"
          id="cable-color"
          bind:value={color}
          disabled={!useCustomColor}
          class="colour-input"
          aria-label="Cable color"
        />
        <span class="colour-hex">{color}</span>
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label for="cable-length">Length (m)</label>
        <input
          type="number"
          id="cable-length"
          class="input-field"
          bind:value={lengthStr}
          min="0"
          step="0.1"
          placeholder="optional"
        />
      </div>
      <div class="form-group">
        <label for="cable-label">Label</label>
        <input
          type="text"
          id="cable-label"
          class="input-field"
          bind:value={label}
          placeholder="optional"
          maxlength="100"
        />
      </div>
    </div>

    {#if formError}
      <p class="error-message" role="alert" data-testid="cable-form-error">
        {formError}
      </p>
    {/if}

    <div class="actions">
      {#if existingCable}
        <button
          type="button"
          class="btn btn-destructive"
          onclick={handleDelete}
          data-testid="btn-cable-delete"
        >
          Delete
        </button>
      {/if}
      <div class="actions-right">
        <button
          type="button"
          class="btn btn-secondary"
          onclick={handleCancel}
          data-testid="btn-cable-cancel"
        >
          Cancel
        </button>
        <button
          type="button"
          class="btn btn-primary"
          onclick={handleSave}
          data-testid="btn-cable-save"
        >
          {existingCable ? "Save" : "Create"}
        </button>
      </div>
    </div>
  </form>
</Dialog>

<style>
  .cable-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .devices-summary {
    margin: 0;
    padding: var(--space-3);
    background: var(--colour-surface);
    border-radius: var(--radius-md);
    font-size: var(--font-size-sm);
    color: var(--colour-text);
    line-height: 1.5;
  }

  .devices-summary .device-label {
    color: var(--colour-text-muted);
    margin-right: var(--space-1);
  }

  .devices-summary .arrow {
    margin: 0 var(--space-2);
    color: var(--colour-text-muted);
  }

  .form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .form-group label {
    font-size: var(--font-size-sm);
    color: var(--colour-text);
    font-weight: 500;
  }

  .inline-label {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    font-weight: 500;
  }

  .colour-input-wrapper {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .colour-input {
    width: 40px;
    height: 32px;
    border: 1px solid var(--colour-border);
    border-radius: var(--radius-md);
    padding: 0;
    background: transparent;
    cursor: pointer;
  }

  .colour-input:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .colour-hex {
    font-family: var(--font-family-mono, monospace);
    font-size: var(--font-size-sm);
    color: var(--colour-text-muted);
  }

  .input-field {
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--colour-border);
    border-radius: var(--radius-md);
    background: var(--colour-surface);
    color: var(--colour-text);
    font-size: var(--font-size-sm);
    font-family: inherit;
  }

  .input-field:focus-visible {
    outline: none;
    border-color: var(--colour-selection);
    box-shadow: 0 0 0 2px var(--colour-focus-ring);
  }

  .error-message {
    margin: 0;
    color: var(--colour-error);
    font-size: var(--font-size-sm);
  }

  .actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-3);
    margin-top: var(--space-2);
  }

  .actions-right {
    display: flex;
    gap: var(--space-3);
    margin-left: auto;
  }

  .btn {
    padding: var(--space-2) var(--space-5);
    border: none;
    border-radius: var(--radius-md);
    font-size: var(--font-size-base);
    font-weight: var(--font-weight-medium);
    cursor: pointer;
    transition: all var(--transition-fast);
  }

  .btn-secondary {
    background: var(--colour-button-bg);
    color: var(--colour-text);
  }

  .btn-secondary:hover {
    background: var(--colour-button-hover);
  }

  .btn-primary {
    background: var(--colour-selection);
    color: white;
  }

  .btn-primary:hover {
    background: var(--colour-selection-hover);
  }

  .btn-destructive {
    background: var(--colour-error);
    color: white;
  }

  .btn-destructive:hover {
    background: var(--colour-error-hover);
  }

  .btn:focus-visible {
    outline: 2px solid var(--colour-selection);
    outline-offset: 2px;
  }
</style>
