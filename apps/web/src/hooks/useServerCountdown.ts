import { useEffect, useState } from 'react';

export function useServerCountdown(
  endsAt: number | undefined,
  serverNow: number | undefined,
  isActive: boolean
): number {
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    if (!isActive || !endsAt) {
      setRemainingSec(0);
      return;
    }

    const offsetMs = serverNow ? serverNow - Date.now() : 0;

    const update = () => {
      const approxServerNow = Date.now() + offsetMs;
      const diff = Math.max(0, Math.ceil((endsAt - approxServerNow) / 1000));
      setRemainingSec(diff);
    };

    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [endsAt, serverNow, isActive]);

  return remainingSec;
}
