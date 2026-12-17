import { detectDevice, parseIdList, type DeviceInfo } from '../../domain/device/detectDevice';

export function identifyDevices(idsTexto: string): DeviceInfo[] {
  return parseIdList(idsTexto).slice(0, 500).map(detectDevice);
}
