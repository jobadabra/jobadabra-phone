// TCP connections that leave this phone over mobile data only, never Wi-Fi (ios/). The shape lib/phone-end.mjs asks for.
import {requireNativeModule} from 'expo';

const native = requireNativeModule('MobileSocket');

export async function openSocket(host, port) {
  const {id, address} = await native.open(host, port);
  return {
    remoteAddress: address,
    read: async max => (await native.read(id, max)) ?? null,
    write: bytes => native.write(id, bytes),
    finish: () => { native.finish(id).catch(() => {}); },
    close: () => native.close(id),
  };
}
