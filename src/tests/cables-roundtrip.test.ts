/**
 * Cable Round-trip Tests
 * Ensures cables survive YAML serialize → parse (the backbone of .Rackula.zip
 * export/import) and that layouts without a cables field load as empty.
 */

import { describe, it, expect } from "vitest";
import { serializeLayoutToYaml, parseLayoutYaml } from "$lib/utils/yaml";
import type { Cable, Layout } from "$lib/types";
import {
  createTestLayout,
  createTestRack,
  createTestDevice,
} from "./factories";

function makeCable(overrides: Partial<Cable> = {}): Cable {
  return {
    id: "cbl_01HGTEST0000000000000001",
    a_device_id: "dev-a",
    a_interface: "eth0",
    b_device_id: "dev-b",
    b_interface: "24",
    type: "cat6a",
    color: "#4A90E2",
    label: "uplink",
    length: 1.5,
    length_unit: "m",
    status: "connected",
    ...overrides,
  };
}

describe("cable YAML round-trip", () => {
  it("round-trips a layout with one cable", async () => {
    const layout: Layout = createTestLayout({
      racks: [
        createTestRack({
          id: "rack-1",
          devices: [
            createTestDevice({
              id: "dev-a",
              device_type: "test-device",
              position: 10,
            }),
            createTestDevice({
              id: "dev-b",
              device_type: "test-device",
              position: 5,
            }),
          ],
        }),
      ],
      cables: [makeCable()],
    });

    const yamlString = await serializeLayoutToYaml(layout);
    expect(yamlString).toContain("cables:");
    expect(yamlString).toContain("cbl_01HGTEST0000000000000001");

    const parsed = await parseLayoutYaml(yamlString);
    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: round-trip preserves exactly 1 cable
    expect(parsed.cables).toHaveLength(1);
    const cable = parsed.cables![0]!;
    expect(cable.id).toBe("cbl_01HGTEST0000000000000001");
    expect(cable.a_device_id).toBe("dev-a");
    expect(cable.b_device_id).toBe("dev-b");
    expect(cable.type).toBe("cat6a");
    // eslint-disable-next-line no-restricted-syntax -- verifying the exact color we wrote round-trips, not a design token
    expect(cable.color).toBe("#4A90E2");
    expect(cable.label).toBe("uplink");
    expect(cable.length).toBe(1.5);
    expect(cable.length_unit).toBe("m");
  });

  it("omits cables key from YAML when the array is empty", async () => {
    const layout = createTestLayout({
      racks: [createTestRack({ id: "rack-1" })],
      cables: [],
    });

    const yamlString = await serializeLayoutToYaml(layout);
    expect(yamlString).not.toContain("cables:");
  });

  it("loads a layout YAML with no cables field as empty", async () => {
    const layout = createTestLayout({
      racks: [createTestRack({ id: "rack-1" })],
    });

    const yamlString = await serializeLayoutToYaml(layout);
    // Sanity: the serializer did not add a cables key.
    expect(yamlString).not.toContain("cables:");

    const parsed = await parseLayoutYaml(yamlString);
    // Undefined or empty array both satisfy "loads as empty cable set".
    expect(parsed.cables ?? []).toEqual([]);
  });

  it("round-trips multiple cables of varying types", async () => {
    const layout = createTestLayout({
      racks: [
        createTestRack({
          id: "rack-1",
          devices: [
            createTestDevice({
              id: "dev-a",
              device_type: "test-device",
              position: 10,
            }),
            createTestDevice({
              id: "dev-b",
              device_type: "test-device",
              position: 5,
            }),
          ],
        }),
      ],
      cables: [
        makeCable({ id: "cbl_01", type: "cat5e", color: undefined }),
        makeCable({
          id: "cbl_02",
          type: "mmf-om4",
          color: "#FFB86C",
          length: undefined,
          length_unit: undefined,
        }),
        makeCable({ id: "cbl_03", type: "power", label: undefined }),
      ],
    });

    const yamlString = await serializeLayoutToYaml(layout);
    const parsed = await parseLayoutYaml(yamlString);

    // eslint-disable-next-line no-restricted-syntax -- behavioral invariant: round-trip preserves all 3 cables created above
    expect(parsed.cables).toHaveLength(3);
    expect(parsed.cables!.map((c) => c.id).sort()).toEqual([
      "cbl_01",
      "cbl_02",
      "cbl_03",
    ]);
    expect(parsed.cables!.find((c) => c.id === "cbl_02")?.type).toBe("mmf-om4");
  });
});
