'use client';

import { assetPath } from '@/lib/utils';

export function SparkleStars() {
  return (
    <div className="relative shrink-0" style={{ width: 33, height: 22 }}>
      <img
        src={assetPath('/images/icons/thinking-star-sm.svg')}
        alt=""
        aria-hidden="true"
        className="thinking-star-1 absolute"
        style={{ left: 0, top: 11, width: 10, height: 10 }}
      />
      <img
        src={assetPath('/images/icons/thinking-star-md.svg')}
        alt=""
        aria-hidden="true"
        className="thinking-star-2 absolute"
        style={{ left: 8, top: 0, width: 12, height: 13 }}
      />
      <img
        src={assetPath('/images/icons/thinking-star-lg.svg')}
        alt=""
        aria-hidden="true"
        className="thinking-star-3 absolute"
        style={{ left: 17, top: 6, width: 16, height: 16 }}
      />
    </div>
  );
}
