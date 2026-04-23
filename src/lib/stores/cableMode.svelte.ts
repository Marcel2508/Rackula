/**
 * Cable Mode Store
 * Manages the interactive "click two devices to create a cable" workflow.
 * Follows the same pattern as placement.svelte.ts.
 */

let isActive = $state(false);
let pendingSourceDeviceId = $state<string | null>(null);
let editingCableId = $state<string | null>(null);
let lastError = $state<string | null>(null);

function resetInteraction(): void {
  pendingSourceDeviceId = null;
  lastError = null;
}

function activate(): void {
  isActive = true;
  resetInteraction();
}

function deactivate(): void {
  isActive = false;
  resetInteraction();
  editingCableId = null;
}

function toggle(): void {
  if (isActive) {
    deactivate();
  } else {
    activate();
  }
}

function setSource(deviceId: string): void {
  pendingSourceDeviceId = deviceId;
  lastError = null;
}

function clearSource(): void {
  pendingSourceDeviceId = null;
}

function setError(message: string | null): void {
  lastError = message;
}

function startEditing(cableId: string): void {
  editingCableId = cableId;
}

function stopEditing(): void {
  editingCableId = null;
}

/**
 * Reset cable mode store state (for testing).
 */
export function resetCableModeStore(): void {
  isActive = false;
  pendingSourceDeviceId = null;
  editingCableId = null;
  lastError = null;
}

export function getCableModeStore() {
  return {
    get isActive() {
      return isActive;
    },
    get pendingSourceDeviceId() {
      return pendingSourceDeviceId;
    },
    get editingCableId() {
      return editingCableId;
    },
    get lastError() {
      return lastError;
    },
    activate,
    deactivate,
    toggle,
    setSource,
    clearSource,
    setError,
    startEditing,
    stopEditing,
  };
}
