import {
  VentyVeazyCharacteristicUUIDs,
  VentyVeazyServiceUUIDs,
} from "../src/utils/uuids";
import { expect, test } from "./helpers/fixtures";

test("the Android bridge identifies a Venty with a generic scan name", async ({
  page,
}) => {
  await page.addInitScript(
    ({ primary, genericAccess, control, deviceName }) => {
      const emit = (event: object) =>
        window.__craftyAndroidBleEvent?.(JSON.stringify(event));
      window.CraftyAndroidBle = {
        postMessage(raw) {
          const request = JSON.parse(raw);
          let value: unknown;
          switch (request.action) {
            case "scan":
              value = { id: "test-venty", name: "Appareil Bluetooth" };
              break;
            case "getDevices":
              value = { devices: [] };
              break;
            case "snapshot":
              value = { sessions: [], cycles: [] };
              break;
            case "hasService":
              value = [primary, genericAccess].includes(request.serviceUuid);
              break;
            case "hasCharacteristic":
              value =
                (request.serviceUuid === primary &&
                  request.characteristicUuid === control) ||
                (request.serviceUuid === genericAccess &&
                  request.characteristicUuid === deviceName);
              break;
            case "read":
              value = [...new TextEncoder().encode("S&B VY123456")];
              break;
            default:
              value = true;
          }
          queueMicrotask(() => {
            emit({ kind: "response", id: request.id, ok: true, value });
            if (request.action === "write" && request.value?.[0] === 1) {
              emit({
                kind: "notification",
                serviceUuid: primary,
                characteristicUuid: control,
                value: [1, 0, 0, 128, 58, 7, 15, 15, 52, 0, 0, 1, 0, 0, 0],
              });
            }
          });
        },
      };
    },
    {
      primary: VentyVeazyServiceUUIDs.Primary,
      genericAccess: VentyVeazyServiceUUIDs.GenericAccess,
      control: VentyVeazyCharacteristicUUIDs.control,
      deviceName: VentyVeazyCharacteristicUUIDs.deviceName,
    }
  );
  await page.goto("/");
  await page.getByRole("button", { name: /connect device/i }).click();
  await expect(page.getByRole("banner")).toContainText("Venty");
  await expect(page.getByRole("img", { name: "Battery: 52 %" })).toBeVisible();
  await expect(page.getByRole("progressbar")).toContainText("185");
});

test.describe("Venty Gerät - Verbindung", () => {
  test.beforeEach(async ({ page, bluetoothDevice }) => {
    await bluetoothDevice("VENTY");
    await page.goto("/");
  });

  test("sollte Verbindung zu Venty-Gerät herstellen", async ({ page }) => {
    const connectButton = page.locator('button:has-text("Connect")').first();
    await connectButton.click();

    // Nach erfolgreicher Verbindung sollte zur Venty/Veazy-View navigiert werden
    await page.waitForURL(/.*venty|veazy.*/i, { timeout: 5000 });
  });

  test("sollte zur Venty-Ansicht navigieren", async ({ page }) => {
    const connectButton = page.locator('button:has-text("Connect")').first();
    await connectButton.click();

    // Prüfe ob die URL zur Venty/Veazy-View wechselt
    await page.waitForURL(/.*venty|veazy.*/i, { timeout: 5000 });
  });

  test("sollte Temperatur anzeigen", async ({ page }) => {
    const connectButton = page.locator('button:has-text("Connect")').first();
    await connectButton.click();

    await page.waitForURL(/.*venty|veazy.*/i, { timeout: 5000 });

    // Warte etwas länger auf die Temperaturanzeige, da Venty/Veazy async Daten laden
    await page.waitForTimeout(2000);

    // Die gemockte Current Temperature ist 200°C - prüfe ob irgendeine Temperatur angezeigt wird
    await expect(page.locator("text=/\\d+/").first()).toBeVisible({
      timeout: 5000,
    });
  });
});

test.describe("Veazy Gerät - Verbindung", () => {
  test.beforeEach(async ({ page, bluetoothDevice }) => {
    await bluetoothDevice("VEAZY");
    await page.goto("/");
  });

  test("sollte Verbindung zu Veazy-Gerät herstellen", async ({ page }) => {
    const connectButton = page.locator('button:has-text("Connect")').first();
    await connectButton.click();

    // Nach erfolgreicher Verbindung sollte zur Veazy-View navigiert werden
    await page.waitForURL(/.*venty|veazy.*/i, { timeout: 5000 });
  });

  test("sollte zur Veazy-Ansicht navigieren", async ({ page }) => {
    const connectButton = page.locator('button:has-text("Connect")').first();
    await connectButton.click();

    await page.waitForURL(/.*venty|veazy.*/i, { timeout: 5000 });
  });
});

test.describe("Venty/Veazy - Boost Control", () => {
  test.beforeEach(async ({ page, bluetoothDevice }) => {
    await bluetoothDevice("VENTY");
    await page.goto("/");

    const connectButton = page.locator('button:has-text("Connect")').first();
    await connectButton.click();
    await page.waitForURL(/.*venty|veazy.*/i, { timeout: 10000 });
  });

  test("sollte Boost-Steuerung anzeigen", async ({ page }) => {
    // Venty/Veazy haben eine Boost-Funktion
    const boostControl = page.locator("text=/boost/i").first();
    await expect(boostControl).toBeVisible({ timeout: 5000 });
  });
});

test.describe("Venty - Temperaturanzeige", () => {
  test("sollte ohne Messwert die Zieltemperatur zeigen", async ({
    page,
    bluetoothDevice,
  }) => {
    // The device reports 0x8000 instead of a current temperature
    await bluetoothDevice("VENTY");
    await page.goto("/");
    await page.locator('button:has-text("Connect")').first().click();
    await page.waitForURL(/.*venty|veazy.*/i, { timeout: 5000 });

    const gauge = page.getByRole("progressbar");
    await expect(gauge).toContainText("Target Temperature");
    await expect(gauge).toContainText("185");
    await expect(page.getByText("3277")).toHaveCount(0);
    await expect(page.getByText("Cooling down")).toHaveCount(0);
  });
});
