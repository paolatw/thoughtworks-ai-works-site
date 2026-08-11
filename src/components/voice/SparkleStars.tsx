'use client';

import { assetPath } from '@/lib/utils';

export function SparkleStars() {
  return (
    <div className="relative shrink-0 w-4 h-[11px] md:w-[33px] md:h-[22px]">
      <img
        src={assetPath('/images/icons/thinking-star-sm.svg')}
        alt=""
        aria-hidden="true"
        className="thinking-star-1 absolute left-0 top-[5px] w-[5px] h-[5px] md:top-[11px] md:w-[10px] md:h-[10px]"
      />
      <img
        src={assetPath('/images/icons/thinking-star-md.svg')}
        alt=""
        aria-hidden="true"
        className="thinking-star-2 absolute left-1 top-0 w-[6px] h-[6px] md:left-2 md:w-3 md:h-[13px]"
      />
      <img
        src={assetPath('/images/icons/thinking-star-lg.svg')}
        alt=""
        aria-hidden="true"
        className="thinking-star-3 absolute left-2 top-[3px] w-2 h-2 md:left-[17px] md:top-[6px] md:w-4 md:h-4"
      />
    </div>
  );
}
