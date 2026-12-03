import { bluetoothQueue } from "./bluetoothQueue";
import {
  DeviceType,
  ServiceUUIDs,
  VentyVeazyCharacteristicUUIDs,
} from "./uuids";

const portableModelFromName = (name: string) => {
  const model = name.trim().replace(/^S\s*&\s*B\s*/i, "");
  if (/^(?:VENTY\b|VY(?=\d|\b))/i.test(model)) return DeviceType.VENTY;
  if (/^(?:VEAZY\b|VZ(?=\d|\b))/i.test(model)) return DeviceType.VEAZY;
  return DeviceType.UNKNOWN;
};

/** Match the connected device's BLE services before choosing a driver. */
export const detectBluetoothDevice = async (
  server: BluetoothRemoteGATTServer,
  advertisedName: string
): Promise<DeviceType> => {
  const findService = async (uuid: string) => {
    try {
      return await bluetoothQueue.add(() => server.getPrimaryService(uuid));
    } catch (error) {
      if (
        error instanceof DOMException &&
        ["NotFoundError", "SecurityError"].includes(error.name)
      ) {
        return undefined;
      }
      throw error;
    }
  };

  if (await findService(ServiceUUIDs.Primary)) {
    const advertisedModel = portableModelFromName(advertisedName);
    if (advertisedModel !== DeviceType.UNKNOWN) return advertisedModel;
    try {
      const access = await findService(ServiceUUIDs.GenericAccess);
      if (!access) return DeviceType.UNKNOWN;
      const characteristic = await bluetoothQueue.add(() =>
        access.getCharacteristic(VentyVeazyCharacteristicUUIDs.deviceName)
      );
      if (!characteristic) return DeviceType.UNKNOWN;
      const value = await bluetoothQueue.add(() => characteristic.readValue());
      return portableModelFromName(
        value ? new TextDecoder().decode(value) : ""
      );
    } catch (error) {
      // Some platforms restrict access to the standard Device Name characteristic.
      if (
        error instanceof DOMException &&
        ["NotFoundError", "SecurityError", "NotSupportedError"].includes(
          error.name
        )
      ) {
        return DeviceType.UNKNOWN;
      }
      throw error;
    }
  }
  if (await findService(ServiceUUIDs.Crafty1)) return DeviceType.CRAFTY;
  if (await findService(ServiceUUIDs.DeviceState)) return DeviceType.VOLCANO;
  return DeviceType.UNKNOWN;
};
