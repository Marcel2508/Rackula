/**
 * Cable Store Tests
 * Covers CRUD, validation, cascade on device/rack delete, and undo/redo
 * restoration of cables removed via cascade.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { getLayoutStore, resetLayoutStore } from "$lib/stores/layout.svelte";
import { getCableStore } from "$lib/stores/cables.svelte";
import { resetHistoryStore } from "$lib/stores/history.svelte";
import {
  resetCableModeStore,
  getCableModeStore,
} from "$lib/stores/cableMode.svelte";
import { setupStoreWithRack } from "./factories";

/**
 * Helper: add two placed devices to a rack and return their ids.
 */
function seedTwoDevices() {
  const { store, rack } = setupStoreWithRack();
  store.addDeviceTypeRecorded({
    name: "Test Server",
    u_height: 1,
    category: "server",
    colour: "#336699",
  });
  store.addDeviceTypeRecorded({
    name: "Test Switch",
    u_height: 1,
    category: "network",
    colour: "#50FA7B",
  });
  const [dtA, dtB] = store.device_types;
  store.placeDeviceRecorded(rack.id, dtA!.slug, 5);
  store.placeDeviceRecorded(rack.id, dtB!.slug, 10);
  // Clear setup history so tests focus on cable operations.
  store.clearHistory();
  const devices = store.getRackById(rack.id)!.devices;
  return {
    store,
    rackId: rack.id,
    deviceAId: devices[0]!.id,
    deviceBId: devices[1]!.id,
  };
}

describe("cable store — CRUD", () => {
  beforeEach(() => {
    resetLayoutStore();
    resetHistoryStore();
    resetCableModeStore();
  });

  it("starts with no cables", () => {
    getLayoutStore();
    const cableStore = getCableStore();
    expect(cableStore.cables).toEqual([]);
  });

  it("addCable creates a cable with a generated id and marks layout dirty", () => {
    const { store, deviceAId, deviceBId } = seedTwoDevices();
    const cableStore = getCableStore();

    const result = cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6",
    });

    expect(result.errors).toBeNull();
    expect(result.cable).toBeTruthy();
    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: exactly 1 cable added
    expect(cableStore.cables).toHaveLength(1);
    expect(result.cable!.id).toBeTruthy();
    expect(store.isDirty).toBe(true);
  });

  it("updateCable modifies fields and preserves id", () => {
    const { deviceAId, deviceBId } = seedTwoDevices();
    const cableStore = getCableStore();

    const added = cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6",
    });
    const cableId = added.cable!.id;

    const update = cableStore.updateCable(cableId, {
      type: "cat6a",
      label: "uplink",
    });
    expect(update.success).toBe(true);
    const after = cableStore.getCableById(cableId);
    expect(after?.type).toBe("cat6a");
    expect(after?.label).toBe("uplink");
    expect(after?.id).toBe(cableId);
  });

  it("removeCable deletes the cable", () => {
    const { deviceAId, deviceBId } = seedTwoDevices();
    const cableStore = getCableStore();

    const added = cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6",
    });
    cableStore.removeCable(added.cable!.id);
    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: cable fully removed
    expect(cableStore.cables).toHaveLength(0);
  });

  it("getCablesByDevice returns cables on either endpoint", () => {
    const { deviceAId, deviceBId } = seedTwoDevices();
    const cableStore = getCableStore();
    const { cable } = cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6",
    });
    expect(cableStore.getCablesByDevice(deviceAId)).toEqual([cable]);
    expect(cableStore.getCablesByDevice(deviceBId)).toEqual([cable]);
  });
});

describe("cable store — validation", () => {
  beforeEach(() => {
    resetLayoutStore();
    resetHistoryStore();
  });

  it("rejects a cable referencing a non-existent device", () => {
    const { deviceAId } = seedTwoDevices();
    const cableStore = getCableStore();

    const result = cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: "missing-id",
      b_interface: "1",
      type: "cat6",
    });

    expect(result.errors).toBeTruthy();
    expect(result.errors!.join(" ")).toContain("B-side device not found");
  });

  it("rejects self-connecting cable (same endpoint on both sides)", () => {
    const { deviceAId } = seedTwoDevices();
    const cableStore = getCableStore();

    const result = cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceAId,
      b_interface: "eth0",
      type: "cat6",
    });

    expect(result.errors).toBeTruthy();
    expect(result.errors!.join(" ")).toContain(
      "cannot connect an interface to itself",
    );
  });

  it("rejects duplicate cable between the same endpoints", () => {
    const { deviceAId, deviceBId } = seedTwoDevices();
    const cableStore = getCableStore();

    const first = cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6",
    });
    expect(first.errors).toBeNull();

    const duplicate = cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6a",
    });
    expect(duplicate.errors).toBeTruthy();
    expect(duplicate.errors!.join(" ")).toContain("already exists");
  });

  it("treats A↔B and B↔A as duplicates", () => {
    const { deviceAId, deviceBId } = seedTwoDevices();
    const cableStore = getCableStore();

    cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6",
    });

    const reversed = cableStore.addCable({
      a_device_id: deviceBId,
      a_interface: "1",
      b_device_id: deviceAId,
      b_interface: "eth0",
      type: "cat6",
    });
    expect(reversed.errors).toBeTruthy();
  });
});

describe("cable store — cascade on device removal", () => {
  beforeEach(() => {
    resetLayoutStore();
    resetHistoryStore();
  });

  it("removing a device cascades its attached cables", () => {
    const { store, rackId, deviceAId, deviceBId } = seedTwoDevices();
    const cableStore = getCableStore();

    cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6",
    });
    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: exactly 1 cable added in this test
    expect(cableStore.cables).toHaveLength(1);

    const rack = store.getRackById(rackId)!;
    const indexOfA = rack.devices.findIndex((d) => d.id === deviceAId);
    store.removeDeviceFromRack(rackId, indexOfA);

    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: cascade removes all attached cables
    expect(cableStore.cables).toHaveLength(0);
  });

  it("undo after device removal restores attached cables", () => {
    const { store, rackId, deviceAId, deviceBId } = seedTwoDevices();
    const cableStore = getCableStore();

    cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6",
    });

    const rack = store.getRackById(rackId)!;
    const indexOfA = rack.devices.findIndex((d) => d.id === deviceAId);
    store.removeDeviceFromRack(rackId, indexOfA);
    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: cascade removed all cables
    expect(cableStore.cables).toHaveLength(0);

    store.undo();

    // Device restored and cable restored.
    const rackAfter = store.getRackById(rackId)!;
    expect(rackAfter.devices.some((d) => d.id === deviceAId)).toBe(true);
    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: undo restores exactly the 1 cable we created
    expect(cableStore.cables).toHaveLength(1);
    expect(cableStore.cables[0]?.a_device_id).toBe(deviceAId);
  });

  it("deleting a rack cascades cables for all its devices", () => {
    const { store, rackId, deviceAId, deviceBId } = seedTwoDevices();
    const cableStore = getCableStore();

    cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6",
    });

    store.deleteRack(rackId);

    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: rack cascade removes all cables
    expect(cableStore.cables).toHaveLength(0);
    expect(store.racks.find((r) => r.id === rackId)).toBeUndefined();
  });

  it("undo after rack deletion restores cables", () => {
    const { store, rackId, deviceAId, deviceBId } = seedTwoDevices();
    const cableStore = getCableStore();

    cableStore.addCable({
      a_device_id: deviceAId,
      a_interface: "eth0",
      b_device_id: deviceBId,
      b_interface: "1",
      type: "cat6",
    });

    store.deleteRack(rackId);
    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: rack cascade removed all cables
    expect(cableStore.cables).toHaveLength(0);

    store.undo();

    expect(store.racks.find((r) => r.id === rackId)).toBeTruthy();
    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: undo restores exactly the 1 cable
    expect(cableStore.cables).toHaveLength(1);
  });
});

describe("cable mode store", () => {
  beforeEach(() => {
    resetCableModeStore();
  });

  it("activate + toggle + clearSource behave as expected", () => {
    const mode = getCableModeStore();
    expect(mode.isActive).toBe(false);

    mode.activate();
    expect(mode.isActive).toBe(true);
    expect(mode.pendingSourceDeviceId).toBeNull();

    mode.setSource("dev-1");
    expect(mode.pendingSourceDeviceId).toBe("dev-1");

    mode.clearSource();
    expect(mode.pendingSourceDeviceId).toBeNull();
    expect(mode.isActive).toBe(true);

    mode.toggle();
    expect(mode.isActive).toBe(false);
  });

  it("deactivate clears pending source and editing id", () => {
    const mode = getCableModeStore();
    mode.activate();
    mode.setSource("dev-1");
    mode.startEditing("cable-1");

    mode.deactivate();

    expect(mode.isActive).toBe(false);
    expect(mode.pendingSourceDeviceId).toBeNull();
    expect(mode.editingCableId).toBeNull();
  });
});
