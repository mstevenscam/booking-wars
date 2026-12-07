import React, { useEffect, useState } from 'react';
import type { ResolvedPortrait } from '../storyAssetResolver';

export function resolvePortraitDisplayMode(params: {
  src: string | null | undefined;
  imageFailed: boolean;
}): 'IMAGE' | 'MONOGRAM' {
  const trimmed = params.src?.trim();
  return trimmed && !params.imageFailed ? 'IMAGE' : 'MONOGRAM';
}

export interface StoryPortraitImgProps {
  portrait: ResolvedPortrait;
  alt: string;
  className: string;
  imgClassName?: string;
}

/**
 * Renders a Story Mode character portrait image with deterministic fallback
 * to the department monogram badge if the image is absent or fails to load.
 */
export const StoryPortraitImg: React.FC<StoryPortraitImgProps> = ({
  portrait,
  alt,
  className,
  imgClassName = 'w-full h-full object-cover object-[50%_18%]',
}) => {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [portrait.src]);

  const showImage =
    resolvePortraitDisplayMode({ src: portrait.src, imageFailed }) === 'IMAGE';

  return (
    <div
      className={`overflow-hidden bg-gradient-to-br ${portrait.fallbackGradient} flex items-center justify-center font-black text-amber-100 shrink-0 ${className}`}
      aria-hidden={showImage ? undefined : 'true'}
    >
      {showImage ? (
        <img
          src={portrait.src!}
          alt={alt}
          onError={() => setImageFailed(true)}
          className={imgClassName}
        />
      ) : (
        <span>{portrait.monogram}</span>
      )}
    </div>
  );
};
