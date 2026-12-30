import os from 'os';
import QRCode from 'qrcode';

export interface NetworkInterfaceOption {
  name: string;
  address: string;
  isPreferred: boolean;
}

const VIRTUAL_ADAPTER_PATTERNS = [
  /vethernet/i,
  /wsl/i,
  /hyper-v/i,
  /vmware/i,
  /virtualbox/i,
  /vbox/i,
  /docker/i,
  /tailscale/i,
  /zerotier/i,
  /nordlynx/i,
  /wireguard/i,
  /radmin/i,
  /hamachi/i,
  /cloudflare/i,
  /warp/i,
  /bluetooth/i,
  /wi-?fi direct/i,
  /tap-?windows/i,
  /loopback/i,
];

const PREFERRED_ADAPTER_PATTERNS = [/wi-?fi/i, /wlan/i, /ethernet/i, /lan/i];

export function listLanInterfaces(): NetworkInterfaceOption[] {
  const interfaces = os.networkInterfaces();
  const candidates: NetworkInterfaceOption[] = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;

      const isVirtual = VIRTUAL_ADAPTER_PATTERNS.some((re) => re.test(name));
      const isPrivateLan =
        addr.address.startsWith('192.168.') ||
        addr.address.startsWith('10.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(addr.address);

      if (!isPrivateLan) continue;

      const matchesPreferredName = PREFERRED_ADAPTER_PATTERNS.some((re) =>
        re.test(name)
      );

      candidates.push({
        name,
        address: addr.address,
        isPreferred: !isVirtual && matchesPreferredName,
      });
    }
  }

  candidates.sort((a, b) => {
    if (a.isPreferred !== b.isPreferred) return a.isPreferred ? -1 : 1;
    if (a.address.startsWith('192.168.') && !b.address.startsWith('192.168.')) return -1;
    if (!a.address.startsWith('192.168.') && b.address.startsWith('192.168.')) return 1;
    return a.name.localeCompare(b.name);
  });

  return candidates;
}

export function getPrimaryLanIp(): string {
  const interfaces = listLanInterfaces();
  return interfaces[0]?.address || '127.0.0.1';
}

export async function generateQrDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
  });
}
