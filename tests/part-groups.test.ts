import { describe, expect, it } from "vitest";
import { kindOf } from "@/lib/part-groups";

describe("kindOf", () => {
  it("sorts common FRC parts by kind", () => {
    expect(kindOf("Part 23")).toBe("Custom parts (not renamed)");
    expect(kindOf('#10-32 x 3/8" L BHCS (Steel, Black Oxide)')).toBe("Fasteners");
    expect(kindOf('1/2" Rounded Hex (13.75mm) ID Bearing (1.125" OD)')).toBe("Bearings and bushings");
    expect(kindOf('1.625" Flex Wheel (30A, 1/2" Wide)')).toBe("Wheels");
    expect(kindOf("24t Custom HTD 5mm Pulley")).toBe("Pulleys and belts");
    expect(kindOf("Gear, 50T, 20DP, .375Hex")).toBe("Gears and sprockets");
    expect(kindOf("Kraken X60 Brushless Motor")).toBe("Motors and electronics");
    expect(kindOf("MK4i Steering Shaft Tall")).toBe("Swerve modules");
    expect(kindOf('Tube 1.969"x0.984"x19.5"')).toBe("Tubes and extrusions");
    expect(kindOf("Intake side plate")).toBe("Other parts");
  });
});
